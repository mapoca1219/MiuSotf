import { ArrowDownLeft, ArrowUpRight, Ban, PiggyBank, Rocket, ShieldCheck, Sparkles } from 'lucide-react';
import { useWallet } from '../context/WalletContext';
import { COUNTRY_CURRENCY, SCENARIOS } from '../data/mockScenarios';
import { fmt, liveRate } from '../services/ratesEngine';
import { Card, SectionTitle } from './ui';

const ICONS = { send: ArrowUpRight, receive: ArrowDownLeft, vault: PiggyBank, advance: Rocket } as const;
const SC_ICON = { A: '👩‍👧', B: '🚨', C: '🏪' } as const;

export function HomeTab() {
  const { state, loadScenario, setTab } = useWallet();
  const cur = COUNTRY_CURRENCY[state.country];
  return (
    <div className="space-y-4">
      <Card className="bg-gradient-to-br from-indigo-600 to-violet-700 border-0 text-white shadow-lg">
        <p className="text-xs text-indigo-100">Saldo disponible</p>
        <p className="text-4xl font-bold mt-1">{state.balanceUsdc.toFixed(2)} <span className="text-lg font-medium text-indigo-200">USDC</span></p>
        <p className="text-xs text-indigo-100 mt-1">≈ {fmt(state.balanceUsdc * liveRate(cur), cur)} · tasa en vivo simulada</p>
        <div className="flex gap-2 mt-4">
          <button onClick={() => setTab('send')} className="flex-1 rounded-xl bg-white text-indigo-700 font-semibold py-2.5 text-sm shadow-sm hover:bg-indigo-50 active:scale-95 transition">Enviar</button>
          <button onClick={() => setTab('vaults')} className="flex-1 rounded-xl bg-white text-indigo-700 font-semibold py-2.5 text-sm shadow-sm hover:bg-indigo-50 active:scale-95 transition">Ahorrar</button>
          <button onClick={() => setTab('shield')} className="flex-1 rounded-xl bg-white text-indigo-700 font-semibold py-2.5 text-sm shadow-sm hover:bg-indigo-50 active:scale-95 transition">Escudo</button>
        </div>
      </Card>

      <div className="flex items-center gap-2 text-xs rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 px-3 py-2">
        <ShieldCheck size={16} /> Escudo activo · cada movimiento requiere tu PIN
      </div>

      <SectionTitle><Sparkles size={12} className="inline -mt-0.5 mr-1" />Escenarios de demo · 1 clic</SectionTitle>
      <div className="space-y-2">
        {SCENARIOS.map((s) => (
          <button
            key={s.id}
            onClick={() => loadScenario(s.id)}
            className={`w-full text-left rounded-2xl p-3 flex items-center gap-3 border transition active:scale-[0.98] ${state.activeScenario === s.id ? 'bg-indigo-50 border-brand2' : 'bg-white shadow-sm border-slate-200 hover:border-brand2/50'}`}
          >
            <span className="text-2xl">{SC_ICON[s.id]}</span>
            <span className="flex-1">
              <span className="block text-sm font-semibold">Caso {s.id} · {s.title}</span>
              <span className="block text-xs text-slate-500">{s.subtitle}</span>
            </span>
            <span className="text-xs text-brand2">Cargar</span>
          </button>
        ))}
      </div>

      <SectionTitle>Actividad reciente</SectionTitle>
      <Card className="divide-y divide-slate-200 !p-0">
        {state.txs.length === 0 && <p className="p-4 text-sm text-slate-500">Sin movimientos.</p>}
        {state.txs.slice(0, 6).map((t) => {
          const Icon = t.status === 'blocked' ? Ban : ICONS[t.kind];
          const incoming = t.kind === 'receive' || t.kind === 'advance';
          return (
            <div key={t.id} className="flex items-center gap-3 p-3">
              <span className={`h-9 w-9 rounded-xl flex items-center justify-center ${t.status === 'blocked' ? 'bg-red-50 text-red-700' : incoming ? 'bg-emerald-50 text-emerald-700' : 'bg-indigo-50 text-brand2'}`}>
                <Icon size={16} />
              </span>
              <div className="flex-1 min-w-0">
                <p className="text-sm truncate">{t.title}</p>
                <p className="text-[11px] text-slate-500">{t.status === 'blocked' ? 'Bloqueado por el Escudo' : t.date}</p>
              </div>
              <p className={`text-sm font-medium ${t.status === 'blocked' ? 'text-red-700 line-through' : incoming ? 'text-emerald-700' : ''}`}>
                {incoming ? '+' : '-'}{t.amountUsdc.toFixed(2)}
              </p>
            </div>
          );
        })}
      </Card>
    </div>
  );
}
