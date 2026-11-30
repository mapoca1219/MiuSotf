export type Currency = 'USDC' | 'USDT' | 'USD' | 'COP' | 'ARS' | 'MXN' | 'BRL' | 'CLP' | 'PEN' | 'VES' | 'UYU' | 'BOB' | 'DOP';
export type CountryCode = 'AR' | 'MX' | 'BR' | 'CO' | 'VE' | 'CL' | 'PE' | 'UY' | 'BO' | 'DO' | 'US';
export type Tab = 'home' | 'send' | 'vaults' | 'shield';
export type RiskLevel = 'green' | 'yellow' | 'red';
export type AnalysisSource = 'gemini' | 'fallback';

export interface Reputation {
  tag: string;
  displayName: string;
  accountAgeDays: number;
  cleanTransfers: number;
  reports: number;
  p2pTriangulationFlags: number;
  verified: boolean;
  known: boolean;
}

export interface RiskFactor {
  layer: 'reputation' | 'behavior' | 'content';
  label: string;
  detail: string;
  /** 0-100 aporte de riesgo de esa capa */
  score: number;
}

export interface RiskReport {
  level: RiskLevel;
  score: number;
  headline: string;
  explanation: string;
  factors: RiskFactor[];
  actions: string[];
  layers: { reputation: number; behavior: number; content: number };
}

export interface ContentAnalysis {
  riskScore: number;
  tactics: string[];
  summary: string;
  recommendation: string;
  editedProofSuspected: boolean;
  source: AnalysisSource;
}

export interface Quote {
  mode: 'send' | 'collect';
  sendCurrency: Currency;
  sendAmount: number;
  receiveCurrency: Currency;
  receiveAmount: number;
  usdcAmount: number;
  effectiveRate: number;
  feeUsd: number;
  etaMinutes: number;
  route: string[];
  originCountry: CountryCode;
  destCountry: CountryCode;
  recipientLabel: string;
  recipientTag: string;
  payoutMethods: string[];
  source: AnalysisSource;
  /** Origen de la tasa: API pública en vivo o simulada local. */
  rateSource: 'live' | 'simulated';
}

export interface Draft {
  intentText: string;
  quote: Quote | null;
  note: string;
  chatText: string;
}

export interface Vault {
  id: string;
  name: string;
  emoji: string;
  targetUsd: number;
  savedUsd: number;
  stamps: number;
  inflationShield: boolean;
}

export interface Advance {
  amountUsdc: number;
  installments: number;
  totalRepay: number;
  takenAt: string;
}

export interface Tx {
  id: string;
  kind: 'send' | 'receive' | 'vault' | 'advance';
  title: string;
  amountUsdc: number;
  date: string;
  status: 'completed' | 'blocked';
}

export interface Approval {
  kind: 'real' | 'coercion';
  nonce: string;
  issuedAt: number;
}

export interface WalletState {
  country: CountryCode;
  tag: string;
  balanceUsdc: number;
  vaults: Vault[];
  streak: number;
  depositedToday: boolean;
  depositsCount: number;
  recurringPayments: number;
  advance: Advance | null;
  txs: Tx[];
  avgTxUsdc: number;
  simulatedHour: number | null;
  decoy: boolean;
  silentAlert: boolean;
  activeScenario: string | null;
}
