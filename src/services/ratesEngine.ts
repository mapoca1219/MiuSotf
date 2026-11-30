import { BASE_RATES, COUNTRY_CURRENCY, PAYOUT_METHODS } from '../data/mockScenarios';
import type { AnalysisSource, CountryCode, Currency, Quote } from '../types';

export const ALL_CURRENCIES = Object.keys(BASE_RATES) as Currency[];
export const STABLES: Currency[] = ['USD', 'USDC', 'USDT'];
export const isStable = (c: Currency) => STABLES.includes(c);

const RATES_URL = 'https://open.er-api.com/v6/latest/USD';
const CACHE_MS = 5 * 60 * 1000;
const RETRY_MS = 60 * 1000;
const FETCH_TIMEOUT_MS = 4000;

interface RateCache {
  rates: Partial<Record<Currency, number>>;
  at: number;
  live: boolean;
}
let cache: RateCache = { rates: {}, at: 0, live: false };
let inflight: Promise<void> | null = null;

export type RateSource = 'live' | 'simulated';
export const getRateSource = (): RateSource => (cache.live ? 'live' : 'simulated');

/**
 * Refresca tasas desde la API pública (sin API key) con caché en memoria de 5 min.
 * Si no hay red o la respuesta es inválida, cae a las tasas locales simuladas
 * (y reintenta pasado 1 min para no martillar la red).
 */
export async function refreshRates(): Promise<RateSource> {
  const now = Date.now();
  const ttl = cache.live ? CACHE_MS : RETRY_MS;
  if (cache.at && now - cache.at < ttl) return getRateSource();
  if (!inflight) {
    inflight = (async () => {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
      try {
        const res = await fetch(RATES_URL, { signal: ctrl.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
        if (!res.ok) throw new Error('http');
        const json = (await res.json()) as { result?: string; rates?: Record<string, unknown> };
        if (json.result !== 'success' || !json.rates) throw new Error('bad');
        const rates: Partial<Record<Currency, number>> = {};
        for (const c of ALL_CURRENCIES) {
          const v = json.rates[c];
          if (typeof v === 'number' && Number.isFinite(v) && v > 0) rates[c] = v;
        }
        // Se exige un mínimo de monedas válidas; si no, se descarta la respuesta completa.
        if (Object.keys(rates).length < 6) throw new Error('incomplete');
        cache = { rates, at: Date.now(), live: true };
      } catch {
        cache = { rates: {}, at: Date.now(), live: false };
      } finally {
        clearTimeout(t);
        inflight = null;
      }
    })();
  }
  await inflight;
  return getRateSource();
}

/** Unidades de moneda por 1 USD/USDC. Usa API en vivo si hay caché; si no, simulada con deriva determinista. */
export function liveRate(c: Currency, at = Date.now()): number {
  if (isStable(c)) return 1;
  const live = cache.live ? cache.rates[c] : undefined;
  if (live) return live;
  const minute = Math.floor(at / 60000);
  const drift = 1 + 0.0015 * Math.sin(minute / 7 + ALL_CURRENCIES.indexOf(c));
  return BASE_RATES[c] * drift;
}

export interface IntentParams {
  mode: 'send' | 'collect';
  amount: number;
  amountCurrency: Currency;
  originCountry: CountryCode;
  destCountry: CountryCode;
  recipientLabel: string;
  recipientTag: string;
}

export function etaFor(origin: CountryCode, dest: CountryCode): number {
  return origin === dest ? 1 : dest === 'VE' || dest === 'BO' ? 4 : 2;
}

/**
 * Las cifras SIEMPRE se calculan localmente a partir de parámetros validados;
 * el LLM nunca produce montos ni tasas.
 */
export function buildQuote(p: IntentParams, source: AnalysisSource): Quote {
  const originCur = COUNTRY_CURRENCY[p.originCountry];
  const rateSource = getRateSource();
  if (p.mode === 'send') {
    // El monto indicado es lo que RECIBE el destinatario.
    const receiveCurrency: Currency = p.amountCurrency;
    const usdc = p.amount / liveRate(receiveCurrency);
    const sendAmount = usdc * liveRate(originCur);
    return {
      mode: 'send',
      sendCurrency: originCur,
      sendAmount,
      receiveCurrency,
      receiveAmount: p.amount,
      usdcAmount: usdc,
      effectiveRate: p.amount / sendAmount,
      feeUsd: 0,
      etaMinutes: etaFor(p.originCountry, p.destCountry),
      route: [originCur, 'USDC', isStable(receiveCurrency) ? 'USDC' : receiveCurrency],
      originCountry: p.originCountry,
      destCountry: p.destCountry,
      recipientLabel: p.recipientLabel,
      recipientTag: p.recipientTag,
      payoutMethods: PAYOUT_METHODS[p.destCountry],
      source,
      rateSource,
    };
  }
  // Cobro: el usuario recibe `amount` (USD/USDC) y el cliente paga en su moneda local.
  const payerCur = originCur;
  const usdc = p.amount;
  const payAmount = usdc * liveRate(payerCur);
  return {
    mode: 'collect',
    sendCurrency: payerCur,
    sendAmount: payAmount,
    receiveCurrency: 'USD',
    receiveAmount: p.amount,
    usdcAmount: usdc,
    effectiveRate: p.amount / payAmount,
    feeUsd: 0,
    etaMinutes: etaFor(p.originCountry, p.destCountry),
    route: [payerCur, 'USDC', 'USDC'],
    originCountry: p.originCountry,
    destCountry: p.destCountry,
    recipientLabel: p.recipientLabel,
    recipientTag: p.recipientTag,
    payoutMethods: PAYOUT_METHODS[p.originCountry],
    source,
    rateSource,
  };
}

const ZERO_DIGITS: Currency[] = ['COP', 'ARS', 'VES', 'CLP'];
const fmtCache = new Map<number, Intl.NumberFormat>();
export function fmt(n: number, currency: Currency, digits?: number): string {
  const d = digits ?? (ZERO_DIGITS.includes(currency) ? 0 : 2);
  let f = fmtCache.get(d);
  if (!f) {
    f = new Intl.NumberFormat('es-AR', { minimumFractionDigits: d, maximumFractionDigits: d });
    fmtCache.set(d, f);
  }
  return `${f.format(n)} ${currency}`;
}
