export type AssetCategory = 'FIAT_MAJOR' | 'FIAT_GLOBAL' | 'METAL' | 'CRYPTO';

export interface Instrument {
  code: string;
  name: string;
  symbol: string;
  category: AssetCategory;
  regionOrUnit: string;
  decimals: number;
  ecbSupported?: boolean;
  coingeckoId?: string;
}

export type FeedConnectionStatus = 'LIVE' | 'SYNCING' | 'CACHED' | 'OFFLINE';

export type RefreshIntervalSetting = '15' | '30' | '60' | 'MANUAL';

export type SpreadMode = 'INTERBANK' | 'WIRE' | 'DESK_CASH';

export interface FeedSourceHealth {
  id: 'fawaz' | 'frankfurter' | 'coinbase' | 'coingecko';
  label: string;
  status: 'ok' | 'fallback' | 'error';
  count: number;
  latencyMs: number;
}

export interface InstrumentMarketMeta {
  change24hPct?: number;
  high24hUsd?: number;
  low24hUsd?: number;
  marketCapUsd?: number;
  sparkline7dUsd?: number[];
  sourceFeed: string;
}

export interface MarketSnapshot {
  timestamp: number;
  base: 'USD';
  /** Units of instrument per 1 USD (e.g., EUR = 0.92, BTC = 0.0000105, XAU = 0.00038) */
  ratesPerUsd: Record<string, number>;
  meta: Record<string, InstrumentMarketMeta>;
  feeds: FeedSourceHealth[];
  isFromCache?: boolean;
}

export interface HistoricalPoint {
  dateLabel: string;
  timestamp: number;
  value: number;
}

export interface HistoricalSeries {
  pair: string;
  source: string;
  points: HistoricalPoint[];
}

export type PayoutRailId =
  | 'PAYPAL'
  | 'VISA_CARD'
  | 'WISE_PLATFORM'
  | 'SWIFT_IBAN'
  | 'MPESA_MOBILE'
  | 'MASTERCARD';

export type TransferPurpose =
  | 'Family & Friends'
  | 'Business & Trade'
  | 'Tuition & Education'
  | 'Property & Assets'
  | 'Travel & Living';

export type TransferStepStatus = 1 | 2 | 3;

export interface SavedBeneficiary {
  id: string;
  name: string;
  country: string;
  currency: string;
  rail: PayoutRailId;
  accountRef: string;
  createdAt: number;
}

export type PaymentMethodType = 'VISA' | 'MASTERCARD' | 'PAYPAL' | 'WISE' | 'SWIFT' | 'MPESA';

export interface SavedPaymentMethod {
  id: string;
  type: PaymentMethodType;
  label: string;
  holderName: string;
  maskedIdentifier: string;
  expiry?: string;
  currency: string;
  isDefault: boolean;
  addedAt: number;
}

export interface RemittanceTransfer {
  id: string;
  referenceCode: string;
  beneficiaryName: string;
  beneficiaryRef: string;
  destinationCurrency: string;
  sourceAmountUsd: number;
  feeUsd: number;
  fxRate: number;
  netRecipientPayout: number;
  rail: PayoutRailId;
  purpose: TransferPurpose;
  fundingSourceLabel: string;
  fundingTradingAccountId?: string;
  step: TransferStepStatus;
  createdAt: number;
  updatedAt: number;
}

export interface SettlementReceipt {
  id: string;
  referenceCode: string;
  paymentMethodId: string;
  paymentMethodLabel: string;
  tradingAccountId: string;
  tradingAccountName: string;
  amountUsd: number;
  railType: PaymentMethodType;
  createdAt: number;
}

export type TradingDeskType = 'FX_SPOT' | 'BULLION_VAULT' | 'CRYPTO_DESK';

export interface TradingPosition {
  instrumentCode: string;
  units: number;
  avgEntryUsd: number;
}

export interface TradeOrderRecord {
  id: string;
  accountId: string;
  side: 'BUY' | 'SELL';
  instrumentCode: string;
  units: number;
  executionPriceUsd: number;
  totalUsd: number;
  realizedPnlUsd?: number;
  timestamp: number;
}

export interface TradingAccount {
  id: string;
  name: string;
  deskType: TradingDeskType;
  startingEquityUsd: number;
  cashBalanceUsd: number;
  realizedPnlUsd: number;
  positions: TradingPosition[];
  orders: TradeOrderRecord[];
  createdAt: number;
}

export type UserRole = 'USER' | 'ADMIN';
export type AccountStatus = 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED';

export interface AuthUser {
  id: number;
  email: string;
  fullName: string;
  role: UserRole;
  status: AccountStatus;
  statusReason: string | null;
  hasPassword: boolean;
  hasGoogleLink: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface SessionInfo {
  id: number;
  authProvider: string;
  userAgent: string | null;
  ipAddress: string | null;
  isCurrent: boolean;
  expiresAt: string;
  createdAt: string;
}

export interface UnifiedTransaction {
  id: string;
  kind: 'SIMULATED_REMITTANCE' | 'SIMULATED_DEPOSIT' | 'PAPER_TRADE';
  reference: string;
  summary: string;
  amountUsd: number;
  feeUsd?: number;
  status: string;
  userEmail?: string;
  createdAt: string;
}

export interface AdminUserRecord extends AuthUser {
  deskCount: number;
  totalCashUsd: number;
  remittanceCount: number;
}

export interface AuditLogRecord {
  id: number;
  eventType: string;
  severity: 'INFO' | 'WARN' | 'CRITICAL';
  summary: string;
  actorEmail: string;
  targetEmail: string | null;
  ipAddress: string | null;
  createdAt: string;
}
