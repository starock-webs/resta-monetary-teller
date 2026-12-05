import React, { useState } from 'react';
import { ArrowDownToLine, Check, CreditCard, Plus, Trash2 } from 'lucide-react';
import type {
  PaymentMethodType,
  SavedPaymentMethod,
  SettlementReceipt,
  TradingAccount,
} from '../types/rmt';
import { formatUsd, PAYOUT_RAILS } from '../utils/formatters';

interface SettlementViewProps {
  paymentMethods: SavedPaymentMethod[];
  onAddPaymentMethod: (input: {
    type: PaymentMethodType;
    label: string;
    holderName: string;
    rawIdentifier: string;
    expiry?: string;
  }) => Promise<SavedPaymentMethod | null>;
  onSetDefaultPaymentMethod: (id: string) => Promise<void> | void;
  onRemovePaymentMethod: (id: string) => Promise<void> | void;
  tradingAccounts: TradingAccount[];
  activeTradingAccountId: string;
  settlements: SettlementReceipt[];
  onDepositToTradingAccount: (
    paymentMethodId: string,
    tradingAccountId: string,
    amountUsd: number
  ) => Promise<{ ok: boolean; receipt?: SettlementReceipt; error?: string }>;
}

export const SettlementView: React.FC<SettlementViewProps> = ({
  paymentMethods,
  onAddPaymentMethod,
  onSetDefaultPaymentMethod,
  onRemovePaymentMethod,
  tradingAccounts,
  activeTradingAccountId,
  settlements,
  onDepositToTradingAccount,
}) => {
  const defaultPm = paymentMethods.find((p) => p.isDefault) || paymentMethods[0];
  const [selectedPmId, setSelectedPmId] = useState<string>(defaultPm?.id || '');
  const [targetAccountId, setTargetAccountId] = useState<string>(
    activeTradingAccountId || tradingAccounts[0]?.id || ''
  );
  const [depositAmount, setDepositAmount] = useState<string>('2500');
  const [depositFeedback, setDepositFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [submittingDeposit, setSubmittingDeposit] = useState(false);

  // Add payment method state
  const [showAddForm, setShowAddForm] = useState(false);
  const [newType, setNewType] = useState<PaymentMethodType>('VISA');
  const [newLabel, setNewLabel] = useState('');
  const [newHolder, setNewHolder] = useState('');
  const [newIdentifier, setNewIdentifier] = useState('');
  const [newExpiry, setNewExpiry] = useState('11/29');
  const [savingMethod, setSavingMethod] = useState(false);

  const activeCard =
    paymentMethods.find((p) => p.id === selectedPmId) || defaultPm || paymentMethods[0];
  const activeTargetAccountId = tradingAccounts.some((a) => a.id === targetAccountId)
    ? targetAccountId
    : tradingAccounts.find((a) => a.id === activeTradingAccountId)?.id ||
      tradingAccounts[0]?.id ||
      '';

  const handleDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(depositAmount);
    if (!activeCard || !activeTargetAccountId || !Number.isFinite(amt) || amt <= 0) {
      return;
    }
    setSubmittingDeposit(true);
    setDepositFeedback(null);
    try {
      const result = await onDepositToTradingAccount(activeCard.id, activeTargetAccountId, amt);
      if (result.ok && result.receipt) {
        setDepositFeedback({
          type: 'ok',
          text: `Simulated deposit of ${formatUsd(result.receipt.amountUsd)} credited to ${result.receipt.tradingAccountName} (${result.receipt.referenceCode})`,
        });
        setTimeout(() => setDepositFeedback(null), 4500);
      } else {
        setDepositFeedback({
          type: 'err',
          text: result.error || 'Could not process simulated deposit.',
        });
      }
    } finally {
      setSubmittingDeposit(false);
    }
  };

  const handleLinkMethod = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newHolder.trim() || !newIdentifier.trim()) return;
    setSavingMethod(true);
    try {
      const created = await onAddPaymentMethod({
        type: newType,
        label: newLabel.trim() || `${newType} Settlement Rail`,
        holderName: newHolder,
        rawIdentifier: newIdentifier,
        expiry: newType === 'VISA' || newType === 'MASTERCARD' ? newExpiry : undefined,
      });
      if (created) {
        setSelectedPmId(created.id);
        setNewLabel('');
        setNewHolder('');
        setNewIdentifier('');
        setShowAddForm(false);
      }
    } finally {
      setSavingMethod(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top 2-Column Section: HD Virtual Payment Card + Instant Account Deposit */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Virtual Card Showcase + Linked Methods */}
        <section className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                Settlement Cards & Wallets
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Select or link Visa, PayPal, Wise, or SWIFT rails
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddForm((prev) => !prev)}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Link Rail
            </button>
          </div>

          {/* HD Virtual Payment Card Graphic */}
          {activeCard && (
            <div className="relative overflow-hidden rounded-2xl p-6 text-white bg-gradient-to-br from-slate-900 via-slate-800 to-teal-950 border border-slate-700/80 shadow-md">
              {/* Geometric metallic sheen */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-12 -top-12 w-56 h-56 rounded-full bg-teal-500/10 blur-2xl"
              />
              <div className="relative flex items-center justify-between">
                <span className="text-xs font-medium tracking-wide text-slate-300">
                  Resta Monetary Teller · Virtual (Simulated)
                </span>
                <span className="font-mono text-sm font-bold tracking-wider text-teal-300">
                  {activeCard.type}
                </span>
              </div>

              {/* EMV Metallic Chip SVG */}
              <div className="relative mt-6 mb-5 flex items-center justify-between">
                <svg
                  width="42"
                  height="30"
                  viewBox="0 0 42 30"
                  fill="none"
                  aria-hidden="true"
                  className="opacity-90"
                >
                  <rect
                    x="0.5"
                    y="0.5"
                    width="41"
                    height="29"
                    rx="5"
                    fill="#D4AF37"
                    fillOpacity="0.22"
                    stroke="#E5C158"
                  />
                  <path
                    d="M14 1V29M28 1V29M1 10H14M1 20H14M28 10H41M28 20H41"
                    stroke="#E5C158"
                    strokeOpacity="0.65"
                  />
                </svg>
                <span className="text-xs text-slate-300">{activeCard.label}</span>
              </div>

              <div className="relative font-mono text-lg sm:text-xl tracking-widest text-white">
                {activeCard.maskedIdentifier}
              </div>

              <div className="relative mt-6 flex items-end justify-between text-xs">
                <div>
                  <span className="text-[10px] text-slate-400 block">Account Holder</span>
                  <span className="font-mono font-medium text-slate-100">
                    {activeCard.holderName}
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-slate-400 block">
                    {activeCard.expiry ? 'Expires' : 'Settlement Currency'}
                  </span>
                  <span className="font-mono font-medium text-slate-100">
                    {activeCard.expiry || activeCard.currency}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Add Custom Payment Method Form */}
          {showAddForm && (
            <form
              onSubmit={handleLinkMethod}
              className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-3"
            >
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-slate-600 dark:text-slate-400 block mb-1">
                    Rail Type
                  </label>
                  <select
                    value={newType}
                    onChange={(e) => setNewType(e.target.value as PaymentMethodType)}
                    className="w-full px-3 py-1.5 text-sm rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                  >
                    <option value="VISA">Visa Card</option>
                    <option value="MASTERCARD">Mastercard</option>
                    <option value="PAYPAL">PayPal Wallet</option>
                    <option value="WISE">Wise Account</option>
                    <option value="SWIFT">SWIFT / IBAN</option>
                    <option value="MPESA">M-Pesa Mobile</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs text-slate-600 dark:text-slate-400 block mb-1">
                    Nickname
                  </label>
                  <input
                    type="text"
                    value={newLabel}
                    onChange={(e) => setNewLabel(e.target.value)}
                    placeholder="Corporate Reserve"
                    className="w-full px-3 py-1.5 text-sm rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-slate-600 dark:text-slate-400 block mb-1">
                    Holder / Email
                  </label>
                  <input
                    type="text"
                    required
                    value={newHolder}
                    onChange={(e) => setNewHolder(e.target.value)}
                    placeholder="Alex Morgan"
                    className="w-full px-3 py-1.5 text-sm rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-600 dark:text-slate-400 block mb-1">
                    Card Number / Wallet ID
                  </label>
                  <input
                    type="text"
                    required
                    value={newIdentifier}
                    onChange={(e) => setNewIdentifier(e.target.value)}
                    placeholder="4532 8910 2231 4409"
                    className="w-full px-3 py-1.5 text-sm font-mono rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                  />
                </div>
              </div>
              {(newType === 'VISA' || newType === 'MASTERCARD') && (
                <div className="w-32">
                  <label className="text-xs text-slate-600 dark:text-slate-400 block mb-1">
                    Expiry (MM/YY)
                  </label>
                  <input
                    type="text"
                    value={newExpiry}
                    onChange={(e) => setNewExpiry(e.target.value)}
                    placeholder="11/29"
                    className="w-full px-3 py-1.5 text-sm font-mono rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                  />
                </div>
              )}
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-400"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingMethod}
                  className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white"
                >
                  {savingMethod ? 'Saving...' : 'Save Payment Method'}
                </button>
              </div>
            </form>
          )}

          {/* Saved Methods List */}
          <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
            {paymentMethods.map((pm) => {
              const isSelected = activeCard?.id === pm.id;
              return (
                <div
                  key={pm.id}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <button
                    type="button"
                    onClick={() => setSelectedPmId(pm.id)}
                    className="text-left min-w-0 flex-1 flex items-center gap-3"
                  >
                    <CreditCard
                      className={`w-4 h-4 shrink-0 ${
                        isSelected ? 'text-teal-600' : 'text-slate-400'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {pm.label}
                        {pm.isDefault && (
                          <span className="ml-2 text-[11px] font-normal text-teal-700 dark:text-teal-400">
                            · Default
                          </span>
                        )}
                      </div>
                      <div className="font-mono text-xs text-slate-500 dark:text-slate-400 truncate">
                        {pm.maskedIdentifier}
                      </div>
                    </div>
                  </button>
                  <div className="flex items-center gap-2 shrink-0">
                    {!pm.isDefault && (
                      <button
                        type="button"
                        onClick={() => onSetDefaultPaymentMethod(pm.id)}
                        className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline"
                      >
                        Set Default
                      </button>
                    )}
                    {paymentMethods.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onRemovePaymentMethod(pm.id)}
                        className="p-1 text-slate-400 hover:text-red-600"
                        aria-label={`Remove ${pm.label}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* 1-Tap Deposit into Trading Account + Settlement Receipts */}
        <section className="lg:col-span-6 space-y-6">
          <form
            onSubmit={handleDeposit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
          >
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                1-Tap Desk Settlement Deposit
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Fund any RMT paper trading desk from your selected payment rail
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block">
                  Destination Trading Account
                </label>
                <select
                  value={activeTargetAccountId}
                  onChange={(e) => setTargetAccountId(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100"
                >
                  {tradingAccounts.map((acct) => (
                    <option key={acct.id} value={acct.id}>
                      {acct.name} ({formatUsd(acct.cashBalanceUsd)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block">
                  Deposit Amount (USD)
                </label>
                <input
                  type="number"
                  min="10"
                  step="any"
                  value={depositAmount}
                  onChange={(e) => setDepositAmount(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm font-mono font-semibold rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {[500, 1000, 2500, 5000, 10000].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setDepositAmount(String(amt))}
                  className="px-2.5 py-1 text-xs font-mono rounded-md border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  ${amt.toLocaleString('en-US')}
                </button>
              ))}
            </div>

            {depositFeedback && (
              <div
                className={`p-3 rounded-lg border text-xs flex items-center gap-2 ${
                  depositFeedback.type === 'ok'
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-300'
                    : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-700 dark:text-red-300'
                }`}
              >
                {depositFeedback.type === 'ok' && <Check className="w-4 h-4 shrink-0" />}
                {depositFeedback.text}
              </div>
            )}

            <button
              type="submit"
              disabled={submittingDeposit}
              className="w-full py-2.5 px-4 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2"
            >
              <ArrowDownToLine className="w-4 h-4" />
              {submittingDeposit
                ? 'Processing...'
                : 'Simulate Deposit to Paper Trading Desk'}
            </button>
          </form>

          {/* Simulated Settlement Receipts */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Settlement Receipts (Simulated)
              </h3>
              <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                {settlements.length}/30 stored
              </span>
            </div>

            {settlements.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">
                No settlement deposits recorded yet. Use 1-Tap Desk Settlement Deposit above.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800/70 max-h-64 overflow-y-auto">
                {settlements.map((s) => (
                  <div key={s.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                        {s.tradingAccountName}
                      </div>
                      <div className="text-slate-500 dark:text-slate-400 truncate">
                        {s.paymentMethodLabel} · <span className="font-mono">{s.referenceCode}</span>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                        +{formatUsd(s.amountUsd)}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {new Date(s.createdAt).toLocaleTimeString()}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Intercontinental Rail Comparison Matrix */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
        <div className="pb-4 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Intercontinental Settlement Rail Comparison
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Transparent clearing fees, speed benchmarks, and per-transfer limits
          </p>
        </div>

        <div className="overflow-x-auto mt-2">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                <th className="py-2.5 text-left font-medium">Settlement Rail</th>
                <th className="py-2.5 text-left font-medium">Clearing Window</th>
                <th className="py-2.5 text-left font-medium">Coverage</th>
                <th className="py-2.5 text-right font-medium">Fee Schedule</th>
                <th className="py-2.5 text-right font-medium">Daily Cap</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {PAYOUT_RAILS.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="py-3 pr-4 font-medium text-slate-900 dark:text-slate-100">
                    {r.name}
                  </td>
                  <td className="py-3 pr-4 text-xs text-slate-700 dark:text-slate-300">{r.eta}</td>
                  <td className="py-3 pr-4 text-xs text-slate-500 dark:text-slate-400">
                    {r.corridorNote}
                  </td>
                  <td className="py-3 pr-4 text-right font-mono text-xs text-slate-900 dark:text-slate-100">
                    {(r.pctFee * 100).toFixed(2)}%
                    {r.flatFeeUsd > 0 ? ` + ${formatUsd(r.flatFeeUsd)}` : ''}
                  </td>
                  <td className="py-3 text-right font-mono text-xs text-slate-700 dark:text-slate-300">
                    {formatUsd(r.dailyLimitUsd)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
