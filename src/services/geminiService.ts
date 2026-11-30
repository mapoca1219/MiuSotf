import { COUNTRY_CURRENCY } from '../data/mockScenarios';
import type { ContentAnalysis, CountryCode, Currency, Quote } from '../types';
import { ALL_CURRENCIES, buildQuote, isStable, refreshRates, type IntentParams } from './ratesEngine';
import { localContentAnalysis } from './riskEngine';

const CURRENCIES: Currency[] = ALL_CURRENCIES;
const COUNTRIES = Object.keys(COUNTRY_CURRENCY) as CountryCode[];

/* ───────── Defensa contra inyección de prompts ───────── */

/** Limpia caracteres de control, delimitadores y recorta la entrada no confiable. */
export function sanitizeUntrusted(text: string, max = 2000): string {
  return text
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u202A-\u202E]/g, '')
    .replace(/<\/?\s*untrusted[^>]*>/gi, '[tag-removido]')
    .slice(0, max);
}

/**
 * La API Key vive SOLO en el backend serverless (/api/analyze). El cliente jamás la ve.
 * Si el endpoint no existe (dev local) o falla la red, cada función cae al motor determinista local.
 */
const ENDPOINT = '/api/analyze';
const TIMEOUT_MS = 8000;

async function callApi(body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: ctrl.signal,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    });
    if (!res.ok || !(res.headers.get('content-type') ?? '').includes('application/json')) throw new Error('api unavailable');
    const json: unknown = await res.json();
    const data = (json as { data?: unknown } | null)?.data;
    if (typeof data !== 'object' || data === null || Array.isArray(data)) throw new Error('bad payload');
    return data as Record<string, unknown>;
  } finally {
    clearTimeout(t);
  }
}

export async function fetchAiStatus(): Promise<boolean> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(ENDPOINT, { method: 'GET', signal: ctrl.signal, credentials: 'omit' });
    if (!res.ok) return false;
    const j = (await res.json()) as { enabled?: boolean };
    return j.enabled === true;
  } catch {
    return false;
  } finally {
    clearTimeout(t);
  }
}

const str = (v: unknown, max = 300): string => (typeof v === 'string' ? sanitizeUntrusted(v, max) : '');

/* ───────── 1. Traductor de intención natural ───────── */

const NUM_RE = /(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d+)?)/;
const CUR_PATTERNS: Array<[RegExp, Currency]> = [
  [/\bcop\b|colombian/i, 'COP'],
  [/\bves\b|bol[ií]var/i, 'VES'],
  [/\bmxn\b|mexican/i, 'MXN'],
  [/\bbrl\b|reales?\b/i, 'BRL'],
  [/\bars\b|pesos? argentin/i, 'ARS'],
  [/\bclp\b|pesos? chilen/i, 'CLP'],
  [/\bpen\b|\bsoles?\b/i, 'PEN'],
  [/\buyu\b|pesos? uruguay/i, 'UYU'],
  [/\bbob\b|boliviano/i, 'BOB'],
  [/\bdop\b|pesos? dominican/i, 'DOP'],
  [/\busdt\b|tether/i, 'USDT'],
  [/\busdc\b/i, 'USDC'],
  [/\busd\b|d[oó]lar/i, 'USD'],
];
const COUNTRY_PATTERNS: Array<[RegExp, CountryCode]> = [
  [/colombia|cali\b|bogot|medell|barranquilla/i, 'CO'],
  [/venezuela|caracas|maracaibo/i, 'VE'],
  [/m[eé]xico|cdmx|guadalajara|monterrey/i, 'MX'],
  [/brasil|brazil|s[aã]o paulo|rio de/i, 'BR'],
  [/argentina|buenos aires|c[oó]rdoba|rosario/i, 'AR'],
  [/chile|santiago|valpara/i, 'CL'],
  [/\bper[uú](?![a-z])|\blima\b/i, 'PE'],
  [/uruguay|montevideo/i, 'UY'],
  [/bolivia|la paz|santa cruz/i, 'BO'],
  [/dominicana|santo domingo/i, 'DO'],
  [/\busa\b|estados unidos|eeuu|miami/i, 'US'],
];

function parseAmount(raw: string): number {
  const compact = /^\d{1,3}([.,]\d{3})+$/.test(raw) ? raw.replace(/[.,]/g, '') : raw.replace(',', '.');
  return Number(compact);
}

/** Parser determinista (modo Fallback). */
export function fallbackIntent(text: string, userCountry: CountryCode): IntentParams {
  const m = text.match(NUM_RE);
  const amount = m ? parseAmount(m[1]) : 0;
  const amountCurrency = CUR_PATTERNS.find(([re]) => re.test(text))?.[1] ?? 'USD';
  const collect = /\bcobr(ar|o|e)\b|me (pagan|deben)/i.test(text);

  const fromMatch = text.match(/desde\s+([a-záéíóúñ ]+?)(?:\s+(?:a|para|con)\b|$|[.,])/i);
  const fromCountry = fromMatch ? COUNTRY_PATTERNS.find(([re]) => re.test(fromMatch[1]))?.[1] : undefined;
  const afterEn = text.match(/\ben\s+([a-záéíóúñ ]+)/i);
  const enCountry = afterEn ? COUNTRY_PATTERNS.find(([re]) => re.test(afterEn[1]))?.[1] : undefined;

  const tagMatch = text.match(/\$[a-z0-9_.]+/i);
  const mama = /mam[aá]|madre/i.test(text);
  const cali = /cali\b/i.test(text);

  let originCountry: CountryCode;
  let destCountry: CountryCode;
  if (collect) {
    originCountry = enCountry ?? fromCountry ?? 'MX'; // país del cliente que paga
    destCountry = userCountry;
  } else {
    originCountry = fromCountry ?? userCountry;
    destCountry =
      enCountry ??
      COUNTRY_PATTERNS.find(([re]) => re.test(text.replace(fromMatch?.[0] ?? '', '')))?.[1] ??
      (isStable(amountCurrency) ? originCountry : (Object.keys(COUNTRY_CURRENCY) as CountryCode[]).find((c) => COUNTRY_CURRENCY[c] === amountCurrency) ?? originCountry);
  }

  const recipientTag = tagMatch ? tagMatch[0].toLowerCase() : mama ? (cali ? '$mama.cali' : '$mama') : collect ? '$cliente.mx' : '$destinatario';
  const recipientLabel = mama ? 'Mamá' : collect ? 'Cliente' : tagMatch ? tagMatch[0] : 'Destinatario';
  return { mode: collect ? 'collect' : 'send', amount, amountCurrency, originCountry, destCountry, recipientLabel, recipientTag };
}

function validateIntent(o: Record<string, unknown>, fb: IntentParams): IntentParams | null {
  const amount = typeof o.amount === 'number' ? o.amount : Number(o.amount);
  const cur = String(o.amountCurrency ?? '').toUpperCase() as Currency;
  const origin = String(o.originCountry ?? '').toUpperCase() as CountryCode;
  const dest = String(o.destCountry ?? '').toUpperCase() as CountryCode;
  const mode = o.mode === 'collect' ? 'collect' : 'send';
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1e9) return null;
  if (!CURRENCIES.includes(cur) || !COUNTRIES.includes(origin) || !COUNTRIES.includes(dest)) return null;
  const tagRaw = str(o.recipientTag, 40).toLowerCase();
  return {
    mode,
    amount,
    amountCurrency: cur,
    originCountry: origin,
    destCountry: dest,
    recipientLabel: str(o.recipientLabel, 40) || fb.recipientLabel,
    // El tag solo se acepta si tiene formato válido; si no, usamos el del parser local.
    recipientTag: /^\$[a-z0-9_.]{2,32}$/.test(tagRaw) ? tagRaw : fb.recipientTag,
  };
}

export async function parseIntent(text: string, userCountry: CountryCode): Promise<Quote> {
  const fb = fallbackIntent(text, userCountry);
  await refreshRates(); // tasa en vivo (API pública, caché 5 min) o fallback simulado
  {
    try {
      const o = await callApi({ task: 'intent', text: sanitizeUntrusted(text), userCountry });
      const v = validateIntent(o, fb);
      if (v && v.amount > 0) return buildQuote(v, 'gemini');
    } catch {
      /* cae al fallback */
    }
  }
  return buildQuote(fb, 'fallback');
}

/* ───────── 2. Auditor de chats / comprobantes ───────── */

export interface ImageInput {
  mimeType: string;
  base64: string;
}

function validateContent(o: Record<string, unknown>): ContentAnalysis | null {
  const s = typeof o.riskScore === 'number' ? o.riskScore : Number(o.riskScore);
  if (!Number.isFinite(s)) return null;
  return {
    riskScore: Math.max(0, Math.min(100, Math.round(s))),
    tactics: Array.isArray(o.tactics) ? o.tactics.map((t) => str(t, 120)).filter(Boolean).slice(0, 6) : [],
    summary: str(o.summary, 400),
    recommendation: str(o.recommendation, 300),
    editedProofSuspected: o.editedProofSuspected === true,
    source: 'gemini',
  };
}

export async function analyzeContent(text: string, image?: ImageInput | null): Promise<ContentAnalysis> {
  const local = localContentAnalysis(text);
  if (!text.trim() && !image) return local;
  try {
    const o = await callApi({ task: 'content', text: sanitizeUntrusted(text), image: image ?? undefined });
    const v = validateContent(o);
    if (v) {
      // Piso de seguridad: la heurística local nunca puede ser "rebajada" por el modelo.
      v.riskScore = Math.max(v.riskScore, Math.round(local.riskScore * 0.8));
      return v;
    }
  } catch {
    /* fallback */
  }
  if (image && !text.trim()) {
    return {
      riskScore: 35,
      tactics: ['Captura sin texto: no se pudo auditar sin el servicio de IA'],
      summary: 'El modo sin conexión no puede leer imágenes. Reintentá cuando el servicio de IA esté disponible.',
      recommendation: 'Mientras tanto, verificá el comprobante directamente en tu app bancaria.',
      editedProofSuspected: false,
      source: 'fallback',
    };
  }
  return local;
}

/* ───────── 3. Explicación del Belo Score y micro-adelanto ───────── */

export interface ScoreFacts {
  score: number;
  streak: number;
  depositsCount: number;
  recurringPayments: number;
  totalSavedUsd: number;
  unlocked: boolean;
}

export function fallbackScoreExplanation(f: ScoreFacts): string {
  const base = `Tu Belo Score es ${f.score} sobre 850. Sube porque ahorraste ${f.depositsCount} veces, mantenés una racha de ${f.streak} días y tenés ${f.recurringPayments} pagos recurrentes puntuales, con ${f.totalSavedUsd.toFixed(0)} USD guardados. No usamos tu historial bancario.`;
  return f.unlocked
    ? `${base} Por tu constancia desbloqueaste un micro-adelanto: ves el costo total y cada cuota antes de aceptar, y nada se envía sin tu PIN.`
    : `${base} Llegá a 14 días seguidos de ahorro para desbloquear un micro-adelanto.`;
}

export async function explainScore(f: ScoreFacts): Promise<{ text: string; source: 'gemini' | 'fallback' }> {
  {
    try {
      const o = await callApi({ task: 'score', facts: f });
      const text = str(o.explanation, 600);
      if (text) return { text, source: 'gemini' };
    } catch {
      /* fallback */
    }
  }
  return { text: fallbackScoreExplanation(f), source: 'fallback' };
}
