import type { WalletState } from '../types';

export interface ScoreBreakdown {
  score: number;
  band: string;
  parts: Array<{ label: string; points: number; max: number }>;
  totalSavedUsd: number;
  unlocked: boolean;
}

export const MAX_ADVANCE = 150;
export const ADVANCE_FEE = 0.03;
export const UNLOCK_STREAK = 14;
export const UNLOCK_SCORE = 560;

export function computeScore(s: Pick<WalletState, 'streak' | 'depositsCount' | 'recurringPayments' | 'vaults' | 'advance'>): ScoreBreakdown {
  const totalSavedUsd = s.vaults.reduce((a, v) => a + v.savedUsd, 0);
  const parts = [
    { label: 'Racha de ahorro', points: Math.min(s.streak, 30) * 8, max: 240 },
    { label: 'Constancia de micro-ahorros', points: Math.min(s.depositsCount, 20) * 5, max: 100 },
    { label: 'Pagos recurrentes puntuales', points: Math.min(s.recurringPayments, 6) * 15, max: 90 },
    { label: 'Capital ahorrado', points: Math.round(Math.min(totalSavedUsd / 150, 1) * 60), max: 60 },
  ];
  const score = Math.min(850, 300 + parts.reduce((a, p) => a + p.points, 0));
  const band = score >= 740 ? 'Excelente' : score >= 640 ? 'Muy bueno' : score >= 560 ? 'Bueno' : score >= 440 ? 'En construcción' : 'Inicial';
  const unlocked = s.streak >= UNLOCK_STREAK && score >= UNLOCK_SCORE && !s.advance;
  return { score, band, parts, totalSavedUsd, unlocked };
}

export function advanceQuote(amount: number, installments: number) {
  const fee = Math.round(amount * ADVANCE_FEE * 100) / 100;
  const total = amount + fee;
  return { fee, total, perInstallment: total / installments };
}
