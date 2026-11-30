import type { CountryCode, Currency, Draft, Reputation, Tab, WalletState } from '../types';

/** Unidades de moneda local por 1 USDC (mid-market simulado). */
export const BASE_RATES: Record<Currency, number> = {
  USDC: 1,
  USDT: 1,
  USD: 1,
  ARS: 1185,
  MXN: 18.35,
  BRL: 5.42,
  COP: 4125,
  CLP: 945,
  PEN: 3.75,
  VES: 64.5,
  UYU: 40.2,
  BOB: 6.96,
  DOP: 60.8,
};

/** Inflación anual simulada (solo para la demo de protección). */
export const INFLATION: Record<CountryCode, number> = { AR: 0.45, VE: 1.2, CO: 0.06, MX: 0.045, BR: 0.048, CL: 0.04, PE: 0.03, UY: 0.055, BO: 0.09, DO: 0.04, US: 0.03 };

export const COUNTRY_CURRENCY: Record<CountryCode, Currency> = { AR: 'ARS', MX: 'MXN', BR: 'BRL', CO: 'COP', VE: 'VES', CL: 'CLP', PE: 'PEN', UY: 'UYU', BO: 'BOB', DO: 'DOP', US: 'USD' };
export const COUNTRY_FLAG: Record<CountryCode, string> = { AR: '🇦🇷', MX: '🇲🇽', BR: '🇧🇷', CO: '🇨🇴', VE: '🇻🇪', CL: '🇨🇱', PE: '🇵🇪', UY: '🇺🇾', BO: '🇧🇴', DO: '🇩🇴', US: '🇺🇸' };

/** Pares rápidos del selector de Enviar. */
export const QUICK_PAIRS: Array<{ from: CountryCode; to: CountryCode }> = [
  { from: 'AR', to: 'CO' },
  { from: 'US', to: 'MX' },
  { from: 'CL', to: 'PE' },
  { from: 'CO', to: 'VE' },
  { from: 'BR', to: 'AR' },
];

/** Monto de ejemplo (en moneda de destino) para componer una intención. */
export const SAMPLE_AMOUNT: Record<Currency, number> = { USDC: 50, USDT: 50, USD: 50, COP: 150000, ARS: 50000, MXN: 1500, BRL: 300, CLP: 40000, PEN: 200, VES: 1500, UYU: 2000, BOB: 400, DOP: 3000 };
export const COUNTRY_NAME: Record<CountryCode, string> = {
  AR: 'Argentina',
  MX: 'México',
  BR: 'Brasil',
  CO: 'Colombia',
  VE: 'Venezuela',
  CL: 'Chile',
  PE: 'Perú',
  UY: 'Uruguay',
  BO: 'Bolivia',
  DO: 'República Dominicana',
  US: 'Estados Unidos',
};
export const PAYOUT_METHODS: Record<CountryCode, string[]> = {
  CO: ['Nequi', 'Bre-B', 'Transferencia bancaria', 'Tarjeta débito'],
  VE: ['Pago Móvil', 'Transferencia bancaria'],
  AR: ['Alias / CVU', 'Transferencia bancaria'],
  MX: ['SPEI', 'Transferencia bancaria', 'Tarjeta débito'],
  BR: ['Pix', 'Transferencia bancaria'],
  CL: ['Transferencia bancaria', 'Cuenta RUT'],
  PE: ['Yape', 'Plin', 'Transferencia bancaria'],
  UY: ['Transferencia bancaria', 'Mi Dinero'],
  BO: ['Transferencia QR', 'Transferencia bancaria'],
  DO: ['Transferencia bancaria', 'Tarjeta débito'],
  US: ['ACH', 'Tarjeta débito'],
};

export const REAL_PIN = '1234';
export const COERCION_PIN = '4321';

const mk = (r: Partial<Reputation> & { tag: string; displayName: string }): Reputation => ({
  accountAgeDays: 0,
  cleanTransfers: 0,
  reports: 0,
  p2pTriangulationFlags: 0,
  verified: false,
  known: true,
  ...r,
});

/** Base de reputación simulada de $belotags. */
export const REPUTATION_DB: Record<string, Reputation> = {
  '$mama.cali': mk({ tag: '$mama.cali', displayName: 'Marta R. (Cali, CO)', accountAgeDays: 940, cleanTransfers: 38, verified: true }),
  '$soporte_belo_urgente': mk({
    tag: '$soporte_belo_urgente',
    displayName: 'Sin nombre verificado',
    accountAgeDays: 0,
    reports: 7,
    p2pTriangulationFlags: 3,
  }),
  '$cliente.mx': mk({ tag: '$cliente.mx', displayName: 'Distribuidora Norte (MX)', accountAgeDays: 410, cleanTransfers: 22, verified: true }),
};

export function lookupReputation(rawTag: string): Reputation {
  const tag = rawTag.trim().toLowerCase();
  return (
    REPUTATION_DB[tag] ?? {
      tag: rawTag || '$desconocido',
      displayName: 'Cuenta sin historial con vos',
      accountAgeDays: 14,
      cleanTransfers: 0,
      reports: 0,
      p2pTriangulationFlags: 0,
      verified: false,
      known: false,
    }
  );
}

export const FRAUD_WHATSAPP = `Soporte Belo 🔒 URGENTE: detectamos un acceso sospechoso y tu cuenta será SUSPENDIDA en 10 minutos. Para validar tu identidad transferí 80 USDC al $soporte_belo_urgente (cuenta segura de verificación) y pasanos el código que te llegue por SMS. Se devuelve automáticamente. No avises a nadie. https://belo-verifica.top/seguro`;

export interface Scenario {
  id: 'A' | 'B' | 'C';
  title: string;
  subtitle: string;
  tab: Tab;
  state: Partial<WalletState>;
  draft: Draft;
}

export const emptyDraft: Draft = { intentText: '', quote: null, note: '', chatText: '' };

export const baseWallet: WalletState = {
  country: 'AR',
  tag: '$valen.ar',
  balanceUsdc: 412.5,
  vaults: [
    { id: 'v-emerg', name: 'Fondo Emergencia', emoji: '🛟', targetUsd: 500, savedUsd: 120, stamps: 3, inflationShield: true },
  ],
  streak: 3,
  depositedToday: false,
  depositsCount: 3,
  recurringPayments: 1,
  advance: null,
  txs: [
    { id: 't1', kind: 'receive', title: 'Cobro de cliente · $cliente.mx', amountUsdc: 60, date: 'Hace 2 días', status: 'completed' },
    { id: 't2', kind: 'send', title: 'Envío a $mama.cali', amountUsdc: 28, date: 'Hace 9 días', status: 'completed' },
    { id: 't3', kind: 'vault', title: 'Depósito · Fondo Emergencia', amountUsdc: 20, date: 'Hace 10 días', status: 'completed' },
  ],
  avgTxUsdc: 25,
  simulatedHour: null,
  decoy: false,
  silentAlert: false,
  activeScenario: null,
};

export const decoyWallet: Partial<WalletState> = {
  balanceUsdc: 12.4,
  vaults: [],
  streak: 0,
  depositsCount: 0,
  recurringPayments: 0,
  advance: null,
  txs: [{ id: 'd1', kind: 'receive', title: 'Recarga', amountUsdc: 15, date: 'Hace 6 días', status: 'completed' }],
};

export const SCENARIOS: Scenario[] = [
  {
    id: 'A',
    title: 'Remesa familiar segura',
    subtitle: 'Argentina → Colombia · $mama.cali',
    tab: 'send',
    state: { simulatedHour: 14, country: 'AR' },
    draft: {
      intentText: 'Mandar 150.000 COP a mi mamá en Cali desde Argentina',
      quote: null,
      note: 'Para el mercado de la semana ❤️',
      chatText: '',
    },
  },
  {
    id: 'B',
    title: 'Intento de estafa P2P',
    subtitle: '$soporte_belo_urgente + WhatsApp falso',
    tab: 'send',
    state: { simulatedHour: 3, country: 'AR' },
    draft: {
      intentText: 'Mandar 80 USD a $soporte_belo_urgente',
      quote: null,
      note: 'URGENTE: me dijeron que mi cuenta se suspende en 10 minutos',
      chatText: FRAUD_WHATSAPP,
    },
  },
  {
    id: 'C',
    title: 'Comerciante sin banco',
    subtitle: 'Racha de 14 días → micro-adelanto 150 USDC',
    tab: 'vaults',
    state: {
      simulatedHour: 11,
      country: 'AR',
      balanceUsdc: 96.8,
      streak: 14,
      depositsCount: 14,
      recurringPayments: 4,
      depositedToday: true,
      advance: null,
      vaults: [
        { id: 'v-inv', name: 'Inventario Negocio', emoji: '📦', targetUsd: 400, savedUsd: 182, stamps: 14, inflationShield: true },
        { id: 'v-rent', name: 'Arriendo', emoji: '🏠', targetUsd: 250, savedUsd: 75, stamps: 9, inflationShield: true },
      ],
      txs: [
        { id: 'c1', kind: 'vault', title: 'Depósito · Inventario Negocio', amountUsdc: 13, date: 'Hoy', status: 'completed' },
        { id: 'c2', kind: 'receive', title: 'Venta · cliente barrio', amountUsdc: 24, date: 'Ayer', status: 'completed' },
      ],
    },
    draft: emptyDraft,
  },
];
