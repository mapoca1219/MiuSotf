import { AlertTriangle, CheckCircle2, ShieldAlert } from 'lucide-react';
import type { RiskLevel, RiskReport } from '../types';

export const LEVEL_STYLE: Record<RiskLevel, { text: string; bg: string; border: string; label: string }> = {
  green: { text: 'text-emerald-700', bg: 'bg-emerald-50', border: 'border-emerald-200', label: 'Verificado' },
  yellow: { text: 'text-amber-800', bg: 'bg-amber-50', border: 'border-amber-200', label: 'Precaución' },
  red: { text: 'text-red-700', bg: 'bg-red-50', border: 'border-red-200', label: 'Alto riesgo' },
};

export function Traffic({ level }: { level: RiskLevel }) {
  const lights: RiskLevel[] = ['red', 'yellow', 'green'];
  const on = { red: 'bg-red-600 shadow-[0_0_14px_#EF4444]', yellow: 'bg-amber-500 shadow-[0_0_14px_#F59E0B]', green: 'bg-emerald-600 shadow-[0_0_14px_#10B981]' };
  return (
    <div className="flex flex-col gap-1.5 p-2 rounded-xl bg-slate-100 border border-slate-200" aria-label={`Semáforo ${LEVEL_STYLE[level].label}`}>
      {lights.map((l) => (
        <span key={l} className={`h-4 w-4 rounded-full transition-all duration-500 ${l === level ? on[l] : 'bg-slate-300'}`} />
      ))}
    </div>
  );
}

const LAYER_NAME = { reputation: 'Reputación del destino', behavior: 'Tu comportamiento', content: 'Chat / comprobante' } as const;

export function RiskSemaphore({ report }: { report: RiskReport }) {
  const st = LEVEL_STYLE[report.level];
  const Icon = report.level === 'green' ? CheckCircle2 : report.level === 'yellow' ? AlertTriangle : ShieldAlert;
  return (
    <div className={`rounded-2xl border p-4 ${st.bg} ${st.border} animate-fadeUp`}>
      <div className="flex gap-3">
        <Traffic level={report.level} />
        <div className="flex-1">
          <div className={`flex items-center gap-2 font-semibold ${st.text}`}>
            <Icon size={18} /> {report.headline}
          </div>
          <p className="text-sm text-slate-700 mt-1">{report.explanation}</p>
          <p className="text-[11px] text-slate-500 mt-1">Puntaje de riesgo: {report.score}/100</p>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 mt-4">
        {(Object.keys(LAYER_NAME) as Array<keyof typeof LAYER_NAME>).map((k) => {
          const v = report.layers[k];
          const c = v >= 60 ? 'bg-red-600' : v >= 30 ? 'bg-amber-500' : 'bg-emerald-600';
          return (
            <div key={k} className="rounded-xl bg-slate-100 p-2">
              <p className="text-[10px] text-slate-500 leading-tight h-6">{LAYER_NAME[k]}</p>
              <div className="h-1.5 rounded-full bg-slate-100 mt-1 overflow-hidden">
                <div className={`h-full ${c} transition-all duration-700`} style={{ width: `${Math.max(4, v)}%` }} />
              </div>
            </div>
          );
        })}
      </div>

      {report.factors.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {report.factors.slice(0, 5).map((f, i) => (
            <li key={i} className="text-xs text-slate-700">
              <span className="font-medium text-slate-700">{f.label}.</span> {f.detail}
            </li>
          ))}
        </ul>
      )}
      <ul className="mt-3 space-y-1 list-disc list-inside text-xs text-slate-600">
        {report.actions.map((a, i) => (
          <li key={i}>{a}</li>
        ))}
      </ul>
    </div>
  );
}
