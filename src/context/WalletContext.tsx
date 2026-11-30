import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { COERCION_PIN, REAL_PIN, SCENARIOS, baseWallet, decoyWallet, emptyDraft } from '../data/mockScenarios';
import { advanceQuote } from '../services/scoreEngine';
import type { Approval, ContentAnalysis, Draft, Quote, Tab, Tx, Vault, WalletState } from '../types';

export type PinResult =
  | { ok: true; approval: Approval }
  | { ok: false; attemptsLeft: number; lockedUntil: number };

const MAX_FAILS = 3;
const BASE_LOCK_MS = 30_000;

interface WalletApi {
  state: WalletState;
  tab: Tab;
  setTab: (t: Tab) => void;
  draft: Draft;
  setDraft: (d: Partial<Draft>) => void;
  contentAnalysis: ContentAnalysis | null;
  setContentAnalysis: (c: ContentAnalysis | null) => void;
  /** Aísla el contexto del Escudo: borra chat adjunto y su análisis previo. */
  clearChat: () => void;
  loadScenario: (id: 'A' | 'B' | 'C') => void;
  resetDemo: () => void;
  /** Valida el PIN y emite una aprobación de un solo uso. Único camino hacia las funciones que mueven fondos. */
  verifyPin: (pin: string) => PinResult;
  /** Epoch ms hasta el que el PIN está bloqueado (0 = libre). */
  getPinLockedUntil: () => number;
  executeTransfer: (a: Approval, q: Quote) => void;
  createVault: (name: string, emoji: string, targetUsd: number) => void;
  toggleInflationShield: (id: string) => void;
  depositToVault: (a: Approval, id: string, amount: number) => void;
  takeAdvance: (a: Approval, amount: number, installments: number) => void;
  blockedAttempt: (title: string, amount: number) => void;
}

const Ctx = createContext<WalletApi | null>(null);

const uid = () => Math.random().toString(36).slice(2, 9);

export function WalletProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<WalletState>(baseWallet);
  const [tab, setTab] = useState<Tab>('home');
  const [draft, setDraftState] = useState<Draft>(emptyDraft);
  const [contentAnalysis, setContentAnalysis] = useState<ContentAnalysis | null>(null);
  const approvals = useRef(new Map<string, Approval>());

  const addTx = (s: WalletState, tx: Omit<Tx, 'id'>): Tx[] => [{ ...tx, id: uid() }, ...s.txs].slice(0, 12);

  /** Consume la aprobación (un solo uso, vigencia 2 min). */
  const consume = useCallback((a: Approval): boolean => {
    const stored = approvals.current.get(a.nonce);
    approvals.current.delete(a.nonce);
    return !!stored && Date.now() - stored.issuedAt < 120_000;
  }, []);

  // Bloqueo progresivo: 3 fallos = 30 s; cada nuevo bloqueo duplica la espera (60 s, 120 s…).
  // Vive en el contexto (no en el componente) para que cerrar/abrir el teclado no lo reinicie.
  const pinGuard = useRef({ fails: 0, lockouts: 0, lockedUntil: 0 });

  const getPinLockedUntil = useCallback(() => (pinGuard.current.lockedUntil > Date.now() ? pinGuard.current.lockedUntil : 0), []);

  const verifyPin = useCallback((pin: string): PinResult => {
    const g = pinGuard.current;
    const now = Date.now();
    if (g.lockedUntil > now) return { ok: false, attemptsLeft: 0, lockedUntil: g.lockedUntil };
    const kind = pin === REAL_PIN ? 'real' : pin === COERCION_PIN ? 'coercion' : null;
    if (!kind) {
      g.fails += 1;
      if (g.fails >= MAX_FAILS) {
        g.lockedUntil = now + BASE_LOCK_MS * 2 ** g.lockouts;
        g.lockouts += 1;
        g.fails = 0;
        return { ok: false, attemptsLeft: 0, lockedUntil: g.lockedUntil };
      }
      return { ok: false, attemptsLeft: MAX_FAILS - g.fails, lockedUntil: 0 };
    }
    g.fails = 0;
    g.lockouts = 0;
    const approval: Approval = { kind, nonce: uid() + uid(), issuedAt: now };
    approvals.current.set(approval.nonce, approval);
    return { ok: true, approval };
  }, []);

  const loadScenario = useCallback((id: 'A' | 'B' | 'C') => {
    const sc = SCENARIOS.find((s) => s.id === id);
    if (!sc) return;
    setState({ ...baseWallet, ...sc.state, activeScenario: id });
    setDraftState({ ...sc.draft });
    setContentAnalysis(null);
    setTab(sc.tab);
  }, []);

  const resetDemo = useCallback(() => {
    setState(baseWallet);
    setDraftState(emptyDraft);
    setContentAnalysis(null);
    setTab('home');
  }, []);

  const executeTransfer = useCallback(
    (a: Approval, q: Quote) => {
      if (!consume(a)) return;
      if (a.kind === 'coercion') {
        // Billetera señuelo: parece éxito, pero los fondos reales no se tocan y se activa alerta silenciosa.
        setState((s) => ({
          ...s,
          decoy: true,
          silentAlert: true,
          ...decoyWallet,
          balanceUsdc: Math.max(0, 12.4 - Math.min(12.4, q.usdcAmount)),
          txs: [{ id: uid(), kind: 'send', title: `Envío a ${q.recipientTag}`, amountUsdc: Math.min(12.4, q.usdcAmount), date: 'Ahora', status: 'completed' }, ...(decoyWallet.txs ?? [])],
        }));
        return;
      }
      setState((s) => {
        if (q.mode === 'send' && q.usdcAmount > s.balanceUsdc) return s;
        return {
          ...s,
          balanceUsdc: q.mode === 'send' ? s.balanceUsdc - q.usdcAmount : s.balanceUsdc,
          txs: addTx(s, { kind: q.mode === 'send' ? 'send' : 'receive', title: `${q.mode === 'send' ? 'Envío a' : 'Enlace de cobro a'} ${q.recipientTag}`, amountUsdc: q.usdcAmount, date: 'Ahora', status: 'completed' }),
        };
      });
    },
    [consume],
  );

  const blockedAttempt = useCallback((title: string, amount: number) => {
    setState((s) => ({ ...s, txs: addTx(s, { kind: 'send', title, amountUsdc: amount, date: 'Ahora', status: 'blocked' }) }));
  }, []);

  const createVault = useCallback((name: string, emoji: string, targetUsd: number) => {
    const v: Vault = { id: uid(), name: name.trim().slice(0, 30), emoji, targetUsd, savedUsd: 0, stamps: 0, inflationShield: true };
    setState((s) => ({ ...s, vaults: [...s.vaults, v] }));
  }, []);

  const toggleInflationShield = useCallback((id: string) => {
    setState((s) => ({ ...s, vaults: s.vaults.map((v) => (v.id === id ? { ...v, inflationShield: !v.inflationShield } : v)) }));
  }, []);

  const depositToVault = useCallback(
    (a: Approval, id: string, amount: number) => {
      if (!consume(a) || a.kind === 'coercion') return;
      setState((s) => {
        if (amount <= 0 || amount > s.balanceUsdc) return s;
        return {
          ...s,
          balanceUsdc: s.balanceUsdc - amount,
          streak: s.depositedToday ? s.streak : s.streak + 1,
          depositedToday: true,
          depositsCount: s.depositsCount + 1,
          vaults: s.vaults.map((v) => (v.id === id ? { ...v, savedUsd: v.savedUsd + amount, stamps: s.depositedToday ? v.stamps : v.stamps + 1 } : v)),
          txs: addTx(s, { kind: 'vault', title: `Depósito · ${s.vaults.find((v) => v.id === id)?.name ?? 'Bóveda'}`, amountUsdc: amount, date: 'Ahora', status: 'completed' }),
        };
      });
    },
    [consume],
  );

  const takeAdvance = useCallback(
    (a: Approval, amount: number, installments: number) => {
      if (!consume(a) || a.kind === 'coercion') return;
      const q = advanceQuote(amount, installments);
      setState((s) =>
        s.advance
          ? s
          : {
              ...s,
              balanceUsdc: s.balanceUsdc + amount,
              advance: { amountUsdc: amount, installments, totalRepay: q.total, takenAt: 'Hoy' },
              txs: addTx(s, { kind: 'advance', title: `Micro-adelanto · ${installments} cuotas`, amountUsdc: amount, date: 'Ahora', status: 'completed' }),
            },
      );
    },
    [consume],
  );

  const clearChat = useCallback(() => {
    setDraftState((prev) => ({ ...prev, chatText: '' }));
    setContentAnalysis(null);
  }, []);

  const setDraft = useCallback((d: Partial<Draft>) => setDraftState((prev) => ({ ...prev, ...d })), []);

  const value = useMemo<WalletApi>(
    () => ({
      state, tab, setTab, draft, setDraft, contentAnalysis, setContentAnalysis, clearChat, loadScenario, resetDemo, verifyPin, getPinLockedUntil,
      executeTransfer, createVault, toggleInflationShield, depositToVault, takeAdvance, blockedAttempt,
    }),
    [state, tab, draft, setDraft, contentAnalysis, clearChat, loadScenario, resetDemo, verifyPin, getPinLockedUntil, executeTransfer, createVault, toggleInflationShield, depositToVault, takeAdvance, blockedAttempt],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useWallet(): WalletApi {
  const c = useContext(Ctx);
  if (!c) throw new Error('useWallet debe usarse dentro de WalletProvider');
  return c;
}
