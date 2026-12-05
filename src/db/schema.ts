import {
  boolean,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  email: text('email').notNull().unique(),
  firebaseUid: text('firebase_uid').unique(),
  passwordHash: text('password_hash'),
  fullName: text('full_name').notNull(),
  role: text('role').notNull().default('USER'), // 'USER' | 'ADMIN'
  status: text('status').notNull().default('ACTIVE'), // 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED'
  statusReason: text('status_reason'),
  statusUpdatedAt: timestamp('status_updated_at'),
  statusUpdatedBy: integer('status_updated_by'),
  failedLoginAttempts: integer('failed_login_attempts').notNull().default(0),
  lockedUntil: timestamp('locked_until'),
  lastLoginAt: timestamp('last_login_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const userSessions = pgTable('user_sessions', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  tokenHash: text('token_hash').notNull().unique(),
  authProvider: text('auth_provider').notNull(), // 'PASSWORD' | 'GOOGLE'
  userAgent: text('user_agent'),
  ipAddress: text('ip_address'),
  expiresAt: timestamp('expires_at').notNull(),
  revokedAt: timestamp('revoked_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const userPreferences = pgTable('user_preferences', {
  userId: integer('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  pinnedQuotes: jsonb('pinned_quotes').$type<string[]>().notNull(),
  autoSaveBeneficiary: boolean('auto_save_beneficiary').notNull().default(true),
  activeTradingAccountId: integer('active_trading_account_id'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const tradingAccounts = pgTable('trading_accounts', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  deskType: text('desk_type').notNull(), // 'FX_SPOT' | 'BULLION_VAULT' | 'CRYPTO_DESK'
  startingEquityUsd: doublePrecision('starting_equity_usd').notNull(),
  cashBalanceUsd: doublePrecision('cash_balance_usd').notNull(),
  realizedPnlUsd: doublePrecision('realized_pnl_usd').notNull().default(0),
  isSimulated: boolean('is_simulated').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const tradingPositions = pgTable(
  'trading_positions',
  {
    id: serial('id').primaryKey(),
    accountId: integer('account_id')
      .references(() => tradingAccounts.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    instrumentCode: text('instrument_code').notNull(),
    units: doublePrecision('units').notNull(),
    avgEntryUsd: doublePrecision('avg_entry_usd').notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('trading_positions_account_instrument_idx').on(
      table.accountId,
      table.instrumentCode
    ),
  ]
);

export const tradeOrders = pgTable('trade_orders', {
  id: serial('id').primaryKey(),
  accountId: integer('account_id')
    .references(() => tradingAccounts.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  side: text('side').notNull(), // 'BUY' | 'SELL'
  instrumentCode: text('instrument_code').notNull(),
  units: doublePrecision('units').notNull(),
  executionPriceUsd: doublePrecision('execution_price_usd').notNull(),
  totalUsd: doublePrecision('total_usd').notNull(),
  realizedPnlUsd: doublePrecision('realized_pnl_usd'),
  isSimulated: boolean('is_simulated').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const beneficiaries = pgTable('beneficiaries', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  country: text('country').notNull(),
  currency: text('currency').notNull(),
  rail: text('rail').notNull(),
  accountRef: text('account_ref').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const paymentMethods = pgTable('payment_methods', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  methodType: text('method_type').notNull(),
  label: text('label').notNull(),
  holderName: text('holder_name').notNull(),
  maskedIdentifier: text('masked_identifier').notNull(),
  expiry: text('expiry'),
  currency: text('currency').notNull().default('USD'),
  isDefault: boolean('is_default').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const remittanceTransfers = pgTable('remittance_transfers', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  referenceCode: text('reference_code').notNull().unique(),
  beneficiaryName: text('beneficiary_name').notNull(),
  beneficiaryRef: text('beneficiary_ref').notNull(),
  destinationCurrency: text('destination_currency').notNull(),
  sourceAmountUsd: doublePrecision('source_amount_usd').notNull(),
  feeUsd: doublePrecision('fee_usd').notNull(),
  fxRate: doublePrecision('fx_rate').notNull(),
  netRecipientPayout: doublePrecision('net_recipient_payout').notNull(),
  rail: text('rail').notNull(),
  purpose: text('purpose').notNull(),
  fundingSourceLabel: text('funding_source_label').notNull(),
  fundingTradingAccountId: integer('funding_trading_account_id'),
  step: integer('step').notNull().default(1),
  isSimulated: boolean('is_simulated').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const settlementReceipts = pgTable('settlement_receipts', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  referenceCode: text('reference_code').notNull().unique(),
  paymentMethodId: integer('payment_method_id'),
  paymentMethodLabel: text('payment_method_label').notNull(),
  tradingAccountId: integer('trading_account_id')
    .references(() => tradingAccounts.id, { onDelete: 'cascade' })
    .notNull(),
  tradingAccountName: text('trading_account_name').notNull(),
  amountUsd: doublePrecision('amount_usd').notNull(),
  railType: text('rail_type').notNull(),
  isSimulated: boolean('is_simulated').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  actorUserId: integer('actor_user_id'),
  targetUserId: integer('target_user_id'),
  eventType: text('event_type').notNull(),
  severity: text('severity').notNull().default('INFO'), // 'INFO' | 'WARN' | 'CRITICAL'
  summary: text('summary').notNull(),
  metadata: jsonb('metadata').$type<Record<string, unknown>>(),
  ipAddress: text('ip_address'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});
