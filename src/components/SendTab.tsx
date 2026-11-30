import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeftRight, ArrowRight, CheckCircle2, Clock, Lightbulb, Sparkles, X, XCircle } from 'lucide-react';
import { useWallet } from '../context/WalletContext';
import { COUNTRY_CURRENCY, COUNTRY_FLAG, COUNTRY_NAME, QUICK_PAIRS, SAMPLE_AMOUNT, lookupReputation } from '../data/mockScenarios';
import { analyzeContent, fallbackIntent, parseIntent } from '../services/geminiService';
import { fmt, liveRate } from '../services/ratesEngine';
import { evaluateTransfer } from '../services/riskEngine';
import type { Approval, ContentAnalysis, CountryCode, RiskReport } from '../types';
import { AssistedLink } from './AssistedLink';
import { CognitiveChallenge } from './CognitiveChallenge';
import { PinPad } from './PinPad';
import { RiskSemaphore } from './RiskSemaphore';
import { Button, Card, SectionTitle, SourceBadge, Spinner } from './ui';

type Step = 'intent' | 'quote' | 'review' | 'done' | 'cancelled';

const EXAMPLES = ['Mandar 150.000 COP a mi mamá en Cali desde Argentina', 'Cobrar 120 USD de cliente en México', 'Mandar 5.000.000 VES a $tio.vzla desde Argentina'];

const nf = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 });
/** Redondea a una cifra "linda" (2 cifras significativas) para montos sugeridos. */
const nice = (n: number) => {
  if (n <= 0) return 1;
  const p = 10 ** Math.max(0, Math.floor(Math.log10(n)) - 1);
  return Math.max(1, Math.round(n / p) * p);
};

function composeIntent(from: CountryCode, to: CountryCode, amount: number, recipient: string): string {
  const cur = COUNTRY_CURRENCY[to];
  return `Mandar ${nf.format(amount)} ${cur}${recipient ? ' ' + recipient : ''} desde ${COUNTRY_NAME[from]} a ${COUNTRY_NAME[to]}`;
}

export function SendTab() {
  const { state, draft, setDraft, contentAnalysis, clearChat, executeTransfer, blockedAttempt, setTab } = useWallet();
  const [step, setStep] = useState<Step>('intent');
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<RiskReport | null>(null);
  const [content, setContent] = useState<ContentAnalysis | null>(null);
  const [challengeDone, setChallengeDone] = useState(false);
  const [showPin, setShowPin] = useState(false);
  const autoRan = useRef(false);

  const quote = draft.quote;

  const doQuote = async (text = draft.intentText) => {
    if (!text.trim()) return;
    setBusy(true);
    const q = await parseIntent(text, state.country);
    // Aislamiento de contexto: un destinatario limpio nunca hereda un chat sospechoso previo.
    const rep = lookupReputation(q.recipientTag);
    if (rep.known && rep.reports === 0 && rep.p2pTriangulationFlags === 0 && (rep.verified || rep.cleanTransfers >= 5) && (draft.chatText || contentAnalysis)) clearChat();
    setDraft({ quote: q, intentText: text });
    setStep('quote');
    setBusy(false);
  };

  // Auto-cotiza al cargar un escenario de demo.
  useEffect(() => {
    if (!autoRan.current && state.activeScenario && draft.intentText && !draft.quote) {
      autoRan.current = true;
      void doQuote();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const doReview = async () => {
    if (!quote) return;
    setBusy(true);
    const ca = draft.chatText.trim() ? await analyzeContent(draft.chatText) : contentAnalysis;
    setContent(ca);
    const r = evaluateTransfer({
      reputation: lookupReputation(quote.recipientTag),
      amountUsdc: quote.usdcAmount,
      hour: state.simulatedHour ?? new Date().getHours(),
      avgAmountUsdc: state.avgTxUsdc,
      balanceUsdc: state.balanceUsdc,
      pressureText: `${draft.note} ${draft.chatText}`,
      content: ca,
    });
    setReport(r);
    setChallengeDone(r.level !== 'red');
    setStep('review');
    setBusy(false);
  };

  const approved = (a: Approval) => {
    if (quote) executeTransfer(a, quote);
    setShowPin(false);
    setStep('done');
  };

  const cancelBlocked = () => {
    if (quote) blockedAttempt(`Envío bloqueado a ${quote.recipientTag}`, quote.usdcAmount);
    setStep('cancelled');
  };

  const reset = () => {
    setDraft({ intentText: '', quote: null, note: '', chatText: '' });
    clearChat();
    setReport(null);
    setContent(null);
    setStep('intent');
  };

  const applyPair = (from: CountryCode, to: CountryCode) => {
    const cur = parseTextParts(draft.intentText);
    const amount = cur ? nice(cur.amountUsdcEq * liveRate(COUNTRY_CURRENCY[to])) : SAMPLE_AMOUNT[COUNTRY_CURRENCY[to]];
    const text = composeIntent(from, to, amount, cur?.recipient ?? '');
    setDraft({ intentText: text, quote: null });
    void doQuote(text);
  };

  function parseTextParts(text: string) {
    if (!text.trim()) return null;
    const p = fallbackIntent(text, state.country);
    if (p.amount <= 0) return null;
    const recipient = /\$[a-z0-9_.]+/i.test(text) ? (text.match(/\$[a-z0-9_.]+/i) as RegExpMatchArray)[0] : /mam[aá]|madre/i.test(text) ? 'a mi mamá' : '';
    return { ...p, recipient, amountUsdcEq: p.amount / liveRate(p.amountCurrency) };
  }

  /** Invierte el corredor (⇄): origen ↔ destino, conservando el valor equivalente. */
  const invert = () => {
    const p = parseTextParts(draft.intentText);
    if (!p) return;
    const from = p.destCountry;
    const to = p.originCountry;
    const amount = nice(p.amountUsdcEq * liveRate(COUNTRY_CURRENCY[to]));
    const text = composeIntent(from, to, amount, p.recipient);
    setDraft({ intentText: text, quote: null });
    if (step === 'quote') void doQuote(text);
  };

  const hasChat = !!draft.chatText.trim() || !!contentAnalysis;
  const insufficient = !!quote && quote.mode === 'send' && quote.usdcAmount > state.balanceUsdc;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Enviar y cobrar</h1>
        <p className="text-xs text-slate-500">Contá qué querés hacer en tus palabras. Nosotros nos encargamos de la parte técnica.</p>
      </div>

      {(step === 'intent' || step === 'quote') && (
        <Card>
          <label htmlFor="intent" className="text-xs text-slate-500">¿Qué querés hacer?</label>
          <textarea
            id="intent"
            rows={3}
            value={draft.intentText}
            onChange={(e) => setDraft({ intentText: e.target.value, quote: null })}
            placeholder="Ej: Mandar 150.000 COP a mi mamá en Cali desde Argentina"
            className="w-full mt-1 rounded-xl bg-slate-100 border border-slate-200 p-3 text-sm outline-none focus:border-brand2 transition resize-none"
          />
          <div className="flex items-center gap-2 mt-2">
            <p className="text-[11px] text-slate-500 flex-1">Corredores rápidos</p>
            <button onClick={invert} disabled={!draft.intentText.trim()} aria-label="Invertir monedas" title="Invertir monedas" className="rounded-full bg-indigo-50 text-indigo-700 border border-indigo-100 px-3 py-1 text-xs font-medium flex items-center gap-1 active:scale-95 transition disabled:opacity-40">
              <ArrowLeftRight size={12} /> Invertir ⇄
            </button>
          </div>
          <div className="flex gap-2 mt-2 overflow-x-auto no-scrollbar pb-1">
            {QUICK_PAIRS.map((p) => (
              <button key={`${p.from}${p.to}`} onClick={() => applyPair(p.from, p.to)} className="shrink-0 rounded-full bg-white border border-slate-300 px-3 py-1.5 text-xs text-slate-700 active:scale-95 transition hover:border-indigo-400">
                {COUNTRY_FLAG[p.from]} {COUNTRY_NAME[p.from].split(' ')[0]} → {COUNTRY_FLAG[p.to]} {COUNTRY_NAME[p.to].split(' ')[0]}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2 mt-2">
            {EXAMPLES.map((e) => (
              <button key={e} onClick={() => { setDraft({ intentText: e, quote: null }); void doQuote(e); }} className="text-[11px] rounded-full bg-slate-100 border border-slate-200 px-3 py-1 text-slate-700 active:scale-95 transition hover:border-brand2/60">
                {e.length > 38 ? e.slice(0, 36) + '…' : e}
              </button>
            ))}
          </div>
          <Button full className="mt-3" disabled={busy || !draft.intentText.trim()} onClick={() => void doQuote()}>
            {busy ? <Spinner /> : <Sparkles size={16} />} Cotizar con IA
          </Button>
        </Card>
      )}

      {step === 'quote' && quote && (
        <>
          <Card>
            <div className="flex items-center justify-between">
              <p className="text-xs text-slate-500">{quote.mode === 'send' ? 'Cotización transparente' : 'Cobro · cotización transparente'}</p>
              <div className="flex items-center gap-1.5">
                <span className={`text-[10px] px-2 py-0.5 rounded-full border font-medium ${quote.rateSource === 'live' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-800 border-amber-200'}`}>
                  {quote.rateSource === 'live' ? '● En vivo (API pública)' : '◌ Simulada'}
                </span>
                <SourceBadge source={quote.source} />
              </div>
            </div>
            <div className="mt-3 flex items-center justify-between gap-2">
              <div>
                <p className="text-[11px] text-slate-500">{quote.mode === 'send' ? 'Vos pagás' : 'Tu cliente paga'}</p>
                <p className="text-lg font-semibold">{fmt(quote.sendAmount, quote.sendCurrency)}</p>
              </div>
              <ArrowRight className="text-brand2" size={18} />
              <div className="text-right">
                <p className="text-[11px] text-slate-500">{quote.mode === 'send' ? `${quote.recipientLabel} recibe` : 'Vos recibís'}</p>
                <p className="text-lg font-semibold text-emerald-700">{fmt(quote.receiveAmount, quote.receiveCurrency)}</p>
              </div>
            </div>
            <div className="flex items-center justify-center gap-1 text-[11px] text-slate-500 my-3">
              {quote.route.map((r, i) => (
                <span key={i} className="flex items-center gap-1">
                  <span className="px-2 py-0.5 rounded-full bg-slate-100">{r}</span>
                  {i < quote.route.length - 1 && <ArrowRight size={10} />}
                </span>
              ))}
            </div>
            <dl className="text-xs space-y-1.5 border-t border-slate-200 pt-3">
              <Row k="Tasa real aplicada" v={`1 ${quote.sendCurrency} = ${quote.effectiveRate < 1 ? quote.effectiveRate.toFixed(5) : quote.effectiveRate.toFixed(3)} ${quote.receiveCurrency}`} />
              <Row k="En dólares digitales" v={`${quote.usdcAmount.toFixed(2)} USDC`} />
              <Row k="Comisiones" v="0 USD · sin cargos ocultos" good />
              <Row k="Tiempo estimado" v={`~${quote.etaMinutes} min`} icon={<Clock size={12} />} />
              <Row k="Destinatario" v={quote.recipientTag} />
            </dl>
            <label htmlFor="note" className="text-xs text-slate-500 block mt-3">Nota (opcional)</label>
            <input id="note" value={draft.note} onChange={(e) => setDraft({ note: e.target.value })} placeholder="Ej: para el mercado" className="w-full mt-1 rounded-xl bg-slate-100 border border-slate-200 p-3 text-sm outline-none focus:border-brand2 transition" />
            {hasChat && (
              <div className="mt-2 flex items-center justify-between gap-2 rounded-xl bg-amber-50 border border-amber-200 px-3 py-2">
                <p className="text-[11px] text-amber-800">📎 Hay un chat adjunto que el Escudo auditará antes de firmar.</p>
                <button onClick={clearChat} className="shrink-0 text-[11px] font-medium text-amber-800 rounded-full border border-amber-300 bg-white px-2 py-1 flex items-center gap-1 active:scale-95 transition">
                  <X size={10} /> Quitar chat adjunto
                </button>
              </div>
            )}
            {insufficient && <p className="text-xs text-red-700 mt-2">Saldo insuficiente ({state.balanceUsdc.toFixed(2)} USDC).</p>}
            <Button full className="mt-3" disabled={busy || insufficient} onClick={() => void doReview()}>
              {busy ? <Spinner /> : null} Analizar con el Escudo y continuar
            </Button>
          </Card>
          <p className="text-[11px] text-slate-500 flex gap-1"><Lightbulb size={12} className="shrink-0 mt-0.5" /> Tasas y montos los calcula el motor local; la IA solo interpreta tu frase.</p>
        </>
      )}

      {step === 'review' && quote && report && (
        <>
          <RiskSemaphore report={report} />
          {content && content.riskScore >= 30 && (
            <Card>
              <div className="flex justify-between items-center"><p className="text-xs text-slate-500">Auditor de chat</p><SourceBadge source={content.source} /></div>
              <p className="text-sm mt-2">{content.summary}</p>
              <p className="text-xs text-slate-600 mt-1">{content.recommendation}</p>
            </Card>
          )}
          {report.level === 'red' && !challengeDone && <CognitiveChallenge onPassed={() => setChallengeDone(true)} />}

          <Card>
            <p className="text-xs text-slate-500">Resumen a firmar</p>
            <p className="font-semibold mt-1">{quote.mode === 'send' ? 'Enviar' : 'Generar cobro de'} {fmt(quote.receiveAmount, quote.receiveCurrency)} · {quote.recipientTag}</p>
            <p className="text-xs text-slate-500">Se debitan {quote.usdcAmount.toFixed(2)} USDC · comisión 0</p>
            <div className="flex gap-2 mt-3">
              <Button variant="ghost" className="flex-1" onClick={report.level === 'red' ? cancelBlocked : reset}>
                {report.level === 'red' ? 'Cancelar (recomendado)' : 'Cancelar'}
              </Button>
              <Button className="flex-1" variant={report.level === 'red' ? 'danger' : report.level === 'yellow' ? 'primary' : 'ok'} disabled={!challengeDone} onClick={() => setShowPin(true)}>
                {report.level === 'red' ? 'Firmar igual' : 'Firmar con PIN'}
              </Button>
            </div>
            {!challengeDone && <p className="text-[11px] text-slate-500 mt-2 text-center">La firma se habilita al terminar el enfriamiento y el reto.</p>}
          </Card>
        </>
      )}

      {step === 'cancelled' && (
        <Card className="text-center">
          <XCircle className="mx-auto text-emerald-700 animate-pop" size={40} />
          <p className="font-semibold mt-2">Operación cancelada y registrada</p>
          <p className="text-xs text-slate-600 mt-1">No se movió dinero. Podés reportar la cuenta desde el Escudo IA.</p>
          <Button full className="mt-3" onClick={() => { reset(); setTab('home'); }}>Volver al inicio</Button>
        </Card>
      )}

      {step === 'done' && quote && (
        <>
          <Card className="text-center">
            <CheckCircle2 className="mx-auto text-emerald-700 animate-pop" size={44} />
            <p className="font-semibold mt-2">{quote.mode === 'send' ? 'Envío firmado y en camino' : 'Enlace de cobro creado'}</p>
            <p className="text-xs text-slate-600 mt-1">Saldo actual: {state.balanceUsdc.toFixed(2)} USDC</p>
          </Card>
          <SectionTitle>Envío asistido</SectionTitle>
          <AssistedLink quote={quote} senderName={state.tag} />
          <Button full variant="ghost" onClick={reset}>Nueva operación</Button>
        </>
      )}

      {showPin && quote && (
        <PinPad
          title={quote.mode === 'send' ? 'Confirmá tu envío' : 'Confirmá el enlace de cobro'}
          summary={`${fmt(quote.receiveAmount, quote.receiveCurrency)} · ${quote.recipientTag} · ${quote.usdcAmount.toFixed(2)} USDC`}
          onApproved={approved}
          onCancel={() => setShowPin(false)}
        />
      )}
    </div>
  );
}

function Row({ k, v, good, icon }: { k: string; v: string; good?: boolean; icon?: ReactNode }) {
  return (
    <div className="flex justify-between gap-2">
      <dt className="text-slate-500 flex items-center gap-1">{icon}{k}</dt>
      <dd className={`text-right ${good ? 'text-emerald-700' : ''}`}>{v}</dd>
    </div>
  );
}
