import { useEffect, useMemo, useState } from 'react';
import { BadgeCheck, Flame, Lock, Plus, Rocket, ShieldPlus, Stamp, TrendingDown } from 'lucide-react';
import { useWallet } from '../context/WalletContext';
import { COUNTRY_CURRENCY, INFLATION } from '../data/mockScenarios';
import type { Currency } from '../types';
import { explainScore } from '../services/geminiService';
import { fmt, liveRate, refreshRates } from '../services/ratesEngine';
import { ADVANCE_FEE, MAX_ADVANCE, UNLOCK_STREAK, advanceQuote, computeScore } from '../services/scoreEngine';
import type { Approval, Vault } from '../types';
import { PinPad } from './PinPad';
import { Button, Card, SectionTitle, SourceBadge, Spinner } from './ui';

type Pending = { kind: 'deposit'; vault: Vault; amount: number } | { kind: 'advance'; amount: number; n: number };
const LOCAL_CURRENCIES: Currency[] = ['COP', 'ARS', 'MXN', 'BRL', 'CLP', 'PEN', 'VES', 'UYU', 'BOB', 'DOP'];
const EMOJIS = ['🎯', '📦', '🏠', '🛟', '🎓', '🚲'];

function ScoreGauge({ score }: { score: number }) {
  const pct = (score - 300) / 550;
  const R = 52;
  const C = Math.PI * R;
  return (
    <svg viewBox="0 0 140 84" className="w-44 mx-auto">
      <path d="M18 74 A52 52 0 0 1 122 74" fill="none" stroke="rgba(255,255,255,.1)" strokeWidth="10" strokeLinecap="round" />
      <path d="M18 74 A52 52 0 0 1 122 74" fill="none" stroke="url(#g)" strokeWidth="10" strokeLinecap="round" strokeDasharray={`${C * pct} ${C}`} style={{ transition: 'stroke-dasharray .8s ease' }} />
      <defs>
        <linearGradient id="g" x1="0" x2="1">
          <stop offset="0" stopColor="#7C3AED" />
          <stop offset="1" stopColor="#10B981" />
        </linearGradient>
      </defs>
      <text x="70" y="64" textAnchor="middle" fontSize="26" fontWeight="700" fill="#fff">{score}</text>
      <text x="70" y="80" textAnchor="middle" fontSize="8" fill="rgba(255,255,255,.5)">de 850</text>
    </svg>
  );
}

function VaultCard({ v, onDeposit, onToggle, country, localCur }: { v: Vault; onDeposit: (amt: number) => void; onToggle: () => void; country: keyof typeof INFLATION; localCur: Currency }) {
  const pct = Math.min(100, (v.savedUsd / v.targetUsd) * 100);
  const cur = COUNTRY_CURRENCY[country];
  const lost = v.savedUsd * INFLATION[country];
  const stamps = Math.max(14, Math.ceil(v.stamps / 7) * 7);
  return (
    <Card>
      <div className="flex items-center justify-between">
        <p className="font-semibold">{v.emoji} {v.name}</p>
        <p className="text-xs text-slate-500">{v.savedUsd.toFixed(0)} / {v.targetUsd} USDC</p>
      </div>
      <p className="text-[11px] text-slate-600 mt-1">
        ≈ <b>{fmt(v.savedUsd, 'USDC')}</b> · ≈ <b>{fmt(v.savedUsd * liveRate(localCur), localCur)}</b> <span className="text-slate-500">(meta {fmt(v.targetUsd * liveRate(localCur), localCur)})</span>
      </p>
      <div className="h-2 rounded-full bg-slate-100 mt-3 overflow-hidden">
        <div className="h-full bg-gradient-to-r from-brand to-ok transition-all duration-700" style={{ width: `${Math.max(2, pct)}%` }} />
      </div>
      <div className="grid grid-cols-7 gap-1.5 mt-3" aria-label={`${v.stamps} sellos`}>
        {Array.from({ length: stamps }).map((_, i) => (
          <span key={i} className={`aspect-square rounded-full flex items-center justify-center text-[10px] border ${i < v.stamps ? 'bg-indigo-50 border-brand2 text-brand2 animate-pop' : 'border-slate-200 text-slate-500'}`}>
            {i < v.stamps ? <Stamp size={12} /> : i + 1}
          </span>
        ))}
      </div>
      <button onClick={onToggle} className={`mt-3 w-full text-left text-xs rounded-xl p-2.5 border transition active:scale-[0.98] ${v.inflationShield ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-slate-200 bg-slate-100 text-slate-500'}`}>
        <span className="flex items-center gap-1.5 font-medium"><TrendingDown size={12} /> Protección contra inflación {v.inflationShield ? 'ACTIVA' : 'desactivada'}</span>
        <span className="block text-[11px] mt-0.5 text-slate-600">
          {v.inflationShield
            ? `En ${cur} perderías ~${fmt(lost * liveRate(cur), cur)} de poder de compra en 12 meses. En dólares digitales, no.`
            : 'Tocá para proteger este ahorro en dólares digitales.'}
        </span>
      </button>
      <div className="flex gap-2 mt-3">
        {[5, 10, 25].map((a) => (
          <Button key={a} variant="ghost" className="flex-1 !py-2" onClick={() => onDeposit(a)}>+{a} USDC</Button>
        ))}
      </div>
    </Card>
  );
}

export function VaultsTab() {
  const { state, createVault, toggleInflationShield, depositToVault, takeAdvance } = useWallet();
  const [pending, setPending] = useState<Pending | null>(null);
  const [name, setName] = useState('');
  const [target, setTarget] = useState('200');
  const [emoji, setEmoji] = useState(EMOJIS[0]);
  const [creating, setCreating] = useState(false);
  const [amount, setAmount] = useState(MAX_ADVANCE);
  const [n, setN] = useState(3);
  const [localCur, setLocalCur] = useState<Currency>(COUNTRY_CURRENCY[state.country]);
  const [, setRatesTick] = useState(0);
  useEffect(() => {
    void refreshRates().then(() => setRatesTick((n) => n + 1));
  }, []);
  const [explain, setExplain] = useState<{ text: string; source: 'gemini' | 'fallback' } | null>(null);

  const sb = useMemo(() => computeScore(state), [state.streak, state.depositsCount, state.recurringPayments, state.vaults, state.advance]); // eslint-disable-line react-hooks/exhaustive-deps
  const q = advanceQuote(amount, n);

  useEffect(() => {
    let alive = true;
    setExplain(null);
    void explainScore({ score: sb.score, streak: state.streak, depositsCount: state.depositsCount, recurringPayments: state.recurringPayments, totalSavedUsd: sb.totalSavedUsd, unlocked: sb.unlocked }).then((r) => alive && setExplain(r));
    return () => {
      alive = false;
    };
  }, [sb.score, sb.unlocked, sb.totalSavedUsd, state.streak, state.depositsCount, state.recurringPayments]);

  const approved = (a: Approval) => {
    if (pending?.kind === 'deposit') depositToVault(a, pending.vault.id, pending.amount);
    if (pending?.kind === 'advance') takeAdvance(a, pending.amount, pending.n);
    setPending(null);
  };

  const submitVault = () => {
    const t = Number(target);
    if (!name.trim() || !Number.isFinite(t) || t <= 0) return;
    createVault(name, emoji, Math.min(t, 100000));
    setName('');
    setCreating(false);
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Bóvedas & Score</h1>
        <p className="text-xs text-slate-500">Ahorrá en dólares digitales y construí crédito sin banco.</p>
      </div>

      <Card>
        <div className="flex items-center justify-between">
          <p className="text-xs text-slate-500">Belo Score alternativo</p>
          <span className="text-xs text-emerald-700 flex items-center gap-1"><BadgeCheck size={12} /> {sb.band}</span>
        </div>
        <ScoreGauge score={sb.score} />
        <div className="flex items-center justify-center gap-1 text-sm text-amber-800 mt-1"><Flame size={16} /> Racha: {state.streak} días</div>
        <ul className="mt-3 space-y-2">
          {sb.parts.map((p) => (
            <li key={p.label} className="text-xs">
              <div className="flex justify-between text-slate-600"><span>{p.label}</span><span>+{p.points}/{p.max}</span></div>
              <div className="h-1.5 rounded-full bg-slate-100 mt-1 overflow-hidden"><div className="h-full bg-brand2 transition-all duration-700" style={{ width: `${(p.points / p.max) * 100}%` }} /></div>
            </li>
          ))}
        </ul>
        <div className="mt-3 rounded-xl bg-slate-100 p-3 text-xs text-slate-700 min-h-[64px]">
          {explain ? (<><p>{explain.text}</p><div className="mt-2"><SourceBadge source={explain.source} /></div></>) : <span className="flex items-center gap-2 text-slate-500"><Spinner /> La IA está explicando tu puntaje…</span>}
        </div>
      </Card>

      {sb.unlocked && !state.advance && (
        <Card className="border-emerald-200 bg-emerald-50">
          <p className="font-semibold flex items-center gap-2 text-emerald-700"><Rocket size={18} /> ¡Desbloqueaste tu primer micro-adelanto!</p>
          <p className="text-xs text-slate-600 mt-1">Por tu racha de {UNLOCK_STREAK} días. Sin papeleo bancario. Máximo {MAX_ADVANCE} USDC.</p>
          <label htmlFor="adv" className="text-xs text-slate-500 mt-3 block">Monto: <b className="text-slate-900">{amount} USDC</b></label>
          <input id="adv" type="range" min={50} max={MAX_ADVANCE} step={10} value={amount} onChange={(e) => setAmount(Number(e.target.value))} className="w-full accent-[#10B981]" />
          <div className="flex gap-2 mt-2">
            {[2, 3, 4].map((k) => (
              <button key={k} onClick={() => setN(k)} className={`flex-1 rounded-xl py-2 text-xs border transition active:scale-95 ${n === k ? 'bg-emerald-50 border-ok text-emerald-700' : 'border-slate-200 bg-slate-100'}`}>{k} cuotas</button>
            ))}
          </div>
          <dl className="text-xs space-y-1 mt-3">
            <div className="flex justify-between"><dt className="text-slate-500">Recibís hoy</dt><dd>{amount.toFixed(2)} USDC</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Costo fijo ({(ADVANCE_FEE * 100).toFixed(0)}%, único)</dt><dd>{q.fee.toFixed(2)} USDC</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Total a devolver</dt><dd className="font-semibold">{q.total.toFixed(2)} USDC</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Cuota semanal</dt><dd className="font-semibold text-emerald-700">{q.perInstallment.toFixed(2)} USDC × {n}</dd></div>
          </dl>
          <Button variant="ok" full className="mt-3" onClick={() => setPending({ kind: 'advance', amount, n })}><Lock size={14} /> Aceptar con PIN</Button>
        </Card>
      )}
      {!sb.unlocked && !state.advance && (
        <Card><p className="text-xs text-slate-600">🔒 Micro-adelanto: llegá a {UNLOCK_STREAK} días de racha ({state.streak}/{UNLOCK_STREAK}) para desbloquearlo.</p>
          <div className="h-1.5 rounded-full bg-slate-100 mt-2 overflow-hidden"><div className="h-full bg-amber-500 transition-all" style={{ width: `${Math.min(100, (state.streak / UNLOCK_STREAK) * 100)}%` }} /></div></Card>
      )}
      {state.advance && (
        <Card className="border-emerald-200"><p className="text-sm text-emerald-700 font-semibold">✅ Micro-adelanto activo</p>
          <p className="text-xs text-slate-600 mt-1">{state.advance.amountUsdc} USDC recibidos · devolvés {state.advance.totalRepay.toFixed(2)} USDC en {state.advance.installments} cuotas semanales.</p></Card>
      )}

      <SectionTitle>Mis bóvedas</SectionTitle>
      <div className="flex items-center gap-2 -mt-1">
        <label htmlFor="localcur" className="text-[11px] text-slate-500 shrink-0">Ver equivalente en</label>
        <select id="localcur" value={localCur} onChange={(e) => setLocalCur(e.target.value as Currency)} className="flex-1 rounded-xl bg-white border border-slate-300 text-slate-700 px-3 py-2 text-xs outline-none focus:border-indigo-500">
          {LOCAL_CURRENCIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
      </div>
      {state.vaults.length === 0 && <p className="text-sm text-slate-500">Aún no tenés bóvedas.</p>}
      {state.vaults.map((v) => (
        <VaultCard key={v.id} v={v} country={state.country} onToggle={() => toggleInflationShield(v.id)} localCur={localCur} onDeposit={(a) => setPending({ kind: 'deposit', vault: v, amount: a })} />
      ))}

      {creating ? (
        <Card>
          <p className="text-sm font-semibold mb-2 flex items-center gap-2"><ShieldPlus size={16} /> Nueva meta</p>
          <div className="flex gap-2 mb-2">
            {EMOJIS.map((e) => (
              <button key={e} onClick={() => setEmoji(e)} className={`h-10 w-10 rounded-xl text-lg transition active:scale-90 ${emoji === e ? 'bg-indigo-50 border border-brand2' : 'bg-slate-100'}`}>{e}</button>
            ))}
          </div>
          <input aria-label="Nombre de la meta" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej: Inventario Negocio" maxLength={30} className="w-full rounded-xl bg-slate-100 border border-slate-200 p-3 text-sm outline-none focus:border-brand2 transition" />
          <input aria-label="Meta en USDC" value={target} onChange={(e) => setTarget(e.target.value.replace(/[^\d.]/g, ''))} inputMode="decimal" className="w-full mt-2 rounded-xl bg-slate-100 border border-slate-200 p-3 text-sm outline-none focus:border-brand2 transition" />
          <div className="flex gap-2 mt-3">
            <Button variant="ghost" className="flex-1" onClick={() => setCreating(false)}>Cancelar</Button>
            <Button className="flex-1" disabled={!name.trim()} onClick={submitVault}>Crear bóveda</Button>
          </div>
        </Card>
      ) : (
        <Button variant="ghost" full onClick={() => setCreating(true)}><Plus size={16} /> Crear meta de ahorro</Button>
      )}

      {pending && (
        <PinPad
          title={pending.kind === 'deposit' ? `Depositar en ${pending.vault.name}` : 'Aceptar micro-adelanto'}
          summary={pending.kind === 'deposit' ? `${pending.amount} USDC salen de tu saldo a tu bóveda` : `Recibís ${pending.amount} USDC y devolvés ${advanceQuote(pending.amount, pending.n).total.toFixed(2)} USDC en ${pending.n} cuotas`}
          onApproved={approved}
          onCancel={() => setPending(null)}
        />
      )}
    </div>
  );
}
