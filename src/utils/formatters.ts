import type { PayoutRailId, SpreadMode } from '../types/rmt';
import { getInstrument } from '../data/instrumentCatalog';

export function getSpreadRate(mode: SpreadMode): number {
  switch (mode) {
    case 'INTERBANK':
      return 0;
    case 'WIRE':
      return 0.015;
    case 'DESK_CASH':
      return 0.025;
  }
}

export function getSpreadLabel(mode: SpreadMode): string {
  switch (mode) {
    case 'INTERBANK':
      return 'Interbank (0.0%)';
    case 'WIRE':
      return 'Wire (1.5%)';
    case 'DESK_CASH':
      return 'Desk Cash (2.5%)';
  }
}

export function convertRate(
  fromCode: string,
  toCode: string,
  ratesPerUsd: Record<string, number>
): number | null {
  if (fromCode === toCode) return 1;
  const fromPerUsd = fromCode === 'USD' ? 1 : ratesPerUsd[fromCode];
  const toPerUsd = toCode === 'USD' ? 1 : ratesPerUsd[toCode];
  if (!fromPerUsd || !toPerUsd || fromPerUsd <= 0 || toPerUsd <= 0) {
    return null;
  }
  return toPerUsd / fromPerUsd;
}

export function getUsdPricePerUnit(
  code: string,
  ratesPerUsd: Record<string, number>
): number | null {
  if (code === 'USD') return 1;
  const perUsd = ratesPerUsd[code];
  if (!perUsd || perUsd <= 0) return null;
  return 1 / perUsd;
}

export function formatInstrumentAmount(value: number, code: string, compact = false): string {
  if (!Number.isFinite(value)) return '—';
  const inst = getInstrument(code);

  if (compact && Math.abs(value) >= 1_000_000_000) {
    return `${(value / 1_000_000_000).toFixed(2)}B`;
  }
  if (compact && Math.abs(value) >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(2)}M`;
  }

  let maxDecimals = inst.decimals;
  if (inst.category === 'CRYPTO' || inst.category === 'METAL') {
    if (Math.abs(value) < 0.01 && value !== 0) {
      maxDecimals = 6;
    } else if (Math.abs(value) < 1 && value !== 0) {
      maxDecimals = 4;
    } else {
      maxDecimals = Math.max(inst.decimals, 2);
    }
  } else if (Math.abs(value) > 0 && Math.abs(value) < 0.1) {
    maxDecimals = 4;
  }

  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: Math.min(2, maxDecimals),
    maximumFractionDigits: maxDecimals,
  }).format(value);
}

export function formatRateValue(rate: number): string {
  if (!Number.isFinite(rate) || rate <= 0) return '—';
  if (rate >= 1000) {
    return new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(rate);
  }
  if (rate >= 1) {
    return new Intl.NumberFormat('en-US', { minimumFractionDigits: 4, maximumFractionDigits: 4 }).format(rate);
  }
  if (rate >= 0.01) {
    return new Intl.NumberFormat('en-US', { minimumFractionDigits: 5, maximumFractionDigits: 5 }).format(rate);
  }
  return rate.toFixed(8);
}

export function formatUsd(value: number): string {
  if (!Number.isFinite(value)) return '$0.00';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export interface PayoutRailSpec {
  id: PayoutRailId;
  name: string;
  shortName: string;
  pctFee: number;
  flatFeeUsd: number;
  eta: string;
  dailyLimitUsd: number;
  corridorNote: string;
}

export const PAYOUT_RAILS: PayoutRailSpec[] = [
  {
    id: 'PAYPAL',
    name: 'PayPal Global Wallet',
    shortName: 'PayPal',
    pctFee: 0.018,
    flatFeeUsd: 0.99,
    eta: 'Instant',
    dailyLimitUsd: 25000,
    corridorNote: '200+ markets · Email / wallet ID',
  },
  {
    id: 'VISA_CARD',
    name: 'Visa Direct Push',
    shortName: 'Visa Card',
    pctFee: 0.015,
    flatFeeUsd: 0,
    eta: 'Under 30 mins',
    dailyLimitUsd: 50000,
    corridorNote: 'Direct to eligible 16-digit Visa debit/credit',
  },
  {
    id: 'WISE_PLATFORM',
    name: 'Wise Borderless Rail',
    shortName: 'Wise Platform',
    pctFee: 0.0065,
    flatFeeUsd: 1.25,
    eta: '1 – 4 hours',
    dailyLimitUsd: 100000,
    corridorNote: 'Local clearing house payout',
  },
  {
    id: 'SWIFT_IBAN',
    name: 'SWIFT / IBAN Wire',
    shortName: 'SWIFT / IBAN',
    pctFee: 0.004,
    flatFeeUsd: 12.0,
    eta: '1 – 2 business days',
    dailyLimitUsd: 500000,
    corridorNote: 'High-value institutional bank settlement',
  },
  {
    id: 'MPESA_MOBILE',
    name: 'M-Pesa & Mobile Money',
    shortName: 'M-Pesa / Mobile',
    pctFee: 0.009,
    flatFeeUsd: 0.5,
    eta: 'Instant',
    dailyLimitUsd: 10000,
    corridorNote: 'KE, TZ, UG, RW, GH mobile wallets',
  },
  {
    id: 'MASTERCARD',
    name: 'Mastercard Send',
    shortName: 'Mastercard',
    pctFee: 0.016,
    flatFeeUsd: 0,
    eta: 'Under 30 mins',
    dailyLimitUsd: 50000,
    corridorNote: 'Real-time card-to-card settlement',
  },
];

export function calculateRailFeeUsd(amountUsd: number, railId: PayoutRailId): number {
  const rail = PAYOUT_RAILS.find((r) => r.id === railId) || PAYOUT_RAILS[0];
  if (amountUsd <= 0) return 0;
  return Number((amountUsd * rail.pctFee + rail.flatFeeUsd).toFixed(2));
}

export function getBidAskSpreadBps(code: string): number {
  const inst = getInstrument(code);
  switch (inst.category) {
    case 'FIAT_MAJOR':
      return 2.5; // 2.5 bps
    case 'FIAT_GLOBAL':
      return 12; // 12 bps
    case 'METAL':
      return 18; // 18 bps
    case 'CRYPTO':
      return 22; // 22 bps
  }
}
