import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Link2, Smartphone, UserCheck, Wallet } from 'lucide-react';
import type { Quote } from '../types';
import { Button, Card } from './ui';

const SEALS = ['🟣', '🌿', '🔶', '🌊', '⭐', '🔺', '🍀', '🔷'];

/** Vista previa del Enlace de Cobro Seguro que recibe el familiar + guía de 3 pasos sin jerga crypto. */
export function AssistedLink({ quote, senderName }: { quote: Quote; senderName: string }) {
  const [step, setStep] = useState(0);
  const [method, setMethod] = useState<string | null>(null);
  const [verified, setVerified] = useState(false);
  const seal = useMemo(() => Array.from({ length: 3 }, () => SEALS[Math.floor(Math.random() * SEALS.length)]).join(' '), []);
  const code = useMemo(() => Math.random().toString(36).slice(2, 8), []);

  useEffect(() => {
    setMethod(null);
    setVerified(false);
  }, [quote]);

  const steps = [
    { Icon: UserCheck, title: '1 · Verificá quién te envía' },
    { Icon: Wallet, title: '2 · Elegí cómo retirar' },
    { Icon: Smartphone, title: '3 · Recibí en tu moneda' },
  ];
  const local = `${new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 }).format(quote.receiveAmount)} ${quote.receiveCurrency}`;

  return (
    <Card className="mt-4">
      <p className="text-xs text-slate-500 flex items-center gap-1 mb-3"><Link2 size={12} /> Vista previa · Enlace de Cobro Seguro para {quote.recipientLabel}</p>
      <div className="rounded-3xl border border-slate-200 bg-slate-50 p-4">
        <p className="text-[10px] text-emerald-700 truncate">🔒 belo.app/c/{code}</p>
        <div className="flex gap-1.5 my-3">
          {steps.map((s, i) => (
            <button key={i} onClick={() => setStep(i)} className={`h-1.5 flex-1 rounded-full transition-all ${i <= step ? 'bg-brand2' : 'bg-slate-100'}`} aria-label={s.title} />
          ))}
        </div>
        <p className="font-semibold flex items-center gap-2">{(() => { const I = steps[step].Icon; return <I size={18} className="text-brand2" />; })()} {steps[step].title}</p>

        {step === 0 && (
          <div className="mt-3 space-y-3 text-sm">
            <p className="text-slate-700"><b>{senderName}</b> te envía <b className="text-emerald-700">{local}</b>. Confirmá que el sello visual coincide con el que te dijo por llamada o mensaje:</p>
            <div className="text-2xl text-center py-3 rounded-2xl bg-slate-100 tracking-widest">{seal}</div>
            <Button variant={verified ? 'ok' : 'ghost'} full onClick={() => { setVerified(true); setStep(1); }}>
              {verified ? <><CheckCircle2 size={16} /> Verificado</> : 'Sí, coincide'}
            </Button>
          </div>
        )}
        {step === 1 && (
          <div className="mt-3 space-y-2">
            <p className="text-sm text-slate-700">Tocá donde querés recibir tu plata. No necesitás saber de crypto.</p>
            <div className="grid grid-cols-2 gap-2">
              {quote.payoutMethods.map((m) => (
                <button key={m} onClick={() => { setMethod(m); setStep(2); }} className={`rounded-2xl p-3 text-sm border transition active:scale-95 ${method === m ? 'bg-indigo-50 border-brand2' : 'bg-slate-100 border-slate-200'}`}>
                  {m}
                </button>
              ))}
            </div>
          </div>
        )}
        {step === 2 && (
          <div className="mt-3 text-sm space-y-2">
            <p className="text-slate-700">Te llegan <b className="text-emerald-700">{local}</b> {method ? `por ${method}` : ''} en aproximadamente <b>{quote.etaMinutes} min</b>. Sin comisiones ocultas.</p>
            <Button variant="ok" full onClick={() => setStep(0)}>Entendido ✓</Button>
          </div>
        )}
      </div>
    </Card>
  );
}
