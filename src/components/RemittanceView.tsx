import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronRight,
  Copy,
  Globe,
  Send,
  Share2,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { getInstrument, REMITTANCE_CORRIDORS } from '../data/instrumentCatalog';
import type {
  MarketSnapshot,
  PayoutRailId,
  RemittanceTransfer,
  SavedBeneficiary,
  SavedPaymentMethod,
  TradingAccount,
  TransferPurpose,
} from '../types/rmt';
import {
  calculateRailFeeUsd,
  convertRate,
  formatInstrumentAmount,
  formatRateValue,
  formatUsd,
  PAYOUT_RAILS,
} from '../utils/formatters';
import { InstrumentPickerModal } from './InstrumentPickerModal';

const PURPOSES: TransferPurpose[] = [
  'Family & Friends',
  'Business & Trade',
  'Tuition & Education',
  'Property & Assets',
  'Travel & Living',
];

interface RemittanceViewProps {
  snapshot: MarketSnapshot | null;
  beneficiaries: SavedBeneficiary[];
  autoSaveBeneficiary: boolean;
  onToggleAutoSave: (val: boolean) => void;
  onRemoveBeneficiary: (id: string) => void;
  transfers: RemittanceTransfer[];
  onCreateRemittance: (payload: {
    beneficiaryName: string;
    beneficiaryRef: string;
    beneficiaryCountry: string;
    destinationCurrency: string;
    sourceAmountUsd: number;
    rail: PayoutRailId;
    purpose: TransferPurpose;
    fundingKind: 'PAYMENT_METHOD' | 'TRADING_ACCOUNT';
    fundingId: string;
  }) => Promise<{ ok: boolean; error?: string; transfer?: RemittanceTransfer }>;
  onAdvanceTransferStep: (id: string) => Promise<void> | void;
  paymentMethods: SavedPaymentMethod[];
  tradingAccounts: TradingAccount[];
}

export const RemittanceView: React.FC<RemittanceViewProps> = ({
  snapshot,
  beneficiaries,
  autoSaveBeneficiary,
  onToggleAutoSave,
  onRemoveBeneficiary,
  transfers,
  onCreateRemittance,
  onAdvanceTransferStep,
  paymentMethods,
  tradingAccounts,
}) => {
  const rates = snapshot?.ratesPerUsd || { USD: 1 };

  const [destCurrency, setDestCurrency] = useState<string>('GBP');
  const [destCountry, setDestCountry] = useState<string>('United Kingdom');
  const [recipientName, setRecipientName] = useState<string>('');
  const [recipientRef, setRecipientRef] = useState<string>('');
  const [amountInput, setAmountInput] = useState<string>('500');
  const [rail, setRail] = useState<PayoutRailId>('WISE_PLATFORM');
  const [purpose, setPurpose] = useState<TransferPurpose>('Family & Friends');

  const [fundingKind, setFundingKind] = useState<'PAYMENT_METHOD' | 'TRADING_ACCOUNT'>(
    'PAYMENT_METHOD'
  );
  const [selectedPmId, setSelectedPmId] = useState<string>(
    () => paymentMethods.find((p) => p.isDefault)?.id || paymentMethods[0]?.id || ''
  );
  const [selectedAcctId, setSelectedAcctId] = useState<string>(
    () => tradingAccounts[0]?.id || ''
  );

  const [fiatPickerOpen, setFiatPickerOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [receiptTransfer, setReceiptTransfer] = useState<RemittanceTransfer | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const activePmId =
    paymentMethods.some((p) => p.id === selectedPmId)
      ? selectedPmId
      : paymentMethods.find((p) => p.isDefault)?.id || paymentMethods[0]?.id || '';
  const activeAcctId =
    tradingAccounts.some((a) => a.id === selectedAcctId)
      ? selectedAcctId
      : tradingAccounts[0]?.id || '';

  const sourceUsd = useMemo(() => {
    const parsed = parseFloat(amountInput);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  }, [amountInput]);

  const feeUsd = useMemo(() => calculateRailFeeUsd(sourceUsd, rail), [sourceUsd, rail]);
  const fxRate = useMemo(() => convertRate('USD', destCurrency, rates) || 0, [destCurrency, rates]);
  const netRecipientPayout = sourceUsd * fxRate;
  const totalDebitUsd = sourceUsd + feeUsd;
  const destInst = getInstrument(destCurrency);
  const selectedRailSpec = PAYOUT_RAILS.find((r) => r.id === rail) || PAYOUT_RAILS[0];

  const handleSelectCorridor = (code: string, country: string) => {
    setDestCurrency(code);
    setDestCountry(country);
  };

  const handlePrefillBeneficiary = (b: SavedBeneficiary) => {
    setRecipientName(b.name);
    setRecipientRef(b.accountRef);
    setDestCurrency(b.currency);
    setDestCountry(b.country);
    setRail(b.rail);
    setFormError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!recipientName.trim() || !recipientRef.trim()) {
      setFormError('Enter both recipient name and account, IBAN, card, or wallet reference.');
      return;
    }
    if (sourceUsd <= 0) {
      setFormError('Enter a valid USD transfer amount greater than 0.');
      return;
    }
    if (!fxRate || fxRate <= 0) {
      setFormError(`Live FX rate unavailable for ${destCurrency}. Try syncing market feeds.`);
      return;
    }

    const fundingId = fundingKind === 'PAYMENT_METHOD' ? activePmId : activeAcctId;
    if (!fundingId) {
      setFormError('Select a valid funding source before dispatching.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await onCreateRemittance({
        beneficiaryName: recipientName.trim(),
        beneficiaryRef: recipientRef.trim(),
        beneficiaryCountry: destCountry,
        destinationCurrency: destCurrency,
        sourceAmountUsd: sourceUsd,
        rail,
        purpose,
        fundingKind,
        fundingId,
      });

      if (!result.ok) {
        setFormError(result.error || 'Transfer could not be dispatched.');
        return;
      }

      if (result.transfer) {
        setReceiptTransfer(result.transfer);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const buildReceiptText = (t: RemittanceTransfer) => {
    const railName = PAYOUT_RAILS.find((r) => r.id === t.rail)?.name || t.rail;
    const stepLabel =
      t.step === 1
        ? 'Clearing FX Desk'
        : t.step === 2
        ? 'Intercontinental Transit'
        : 'Delivered';
    return [
      `RESTA MONETARY TELLER — SIMULATED REMITTANCE RECEIPT`,
      `Reference: ${t.referenceCode}`,
      `Status: ${stepLabel}`,
      `Recipient: ${t.beneficiaryName} (${t.beneficiaryRef})`,
      `Payout Rail: ${railName}`,
      `Purpose: ${t.purpose}`,
      `Funding Source: ${t.fundingSourceLabel}`,
      `Sent Principal: ${formatUsd(t.sourceAmountUsd)}`,
      `Platform Fee: ${formatUsd(t.feeUsd)}`,
      `FX Rate: 1 USD = ${formatRateValue(t.fxRate)} ${t.destinationCurrency}`,
      `Net Recipient Payout: ${formatInstrumentAmount(t.netRecipientPayout, t.destinationCurrency)} ${t.destinationCurrency}`,
      `Timestamp: ${new Date(t.createdAt).toLocaleString()}`,
    ].join('\n');
  };

  const handleCopyReceipt = async (t: RemittanceTransfer) => {
    try {
      await navigator.clipboard.writeText(buildReceiptText(t));
      setCopiedId(t.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleShareReceipt = async (t: RemittanceTransfer) => {
    const text = buildReceiptText(t);
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `RMT Receipt ${t.referenceCode}`,
          text,
        });
        return;
      } catch {
        // fallback to copy
      }
    }
    await handleCopyReceipt(t);
  };

  return (
    <div className="space-y-6">
      {/* Saved Beneficiaries Strip */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Saved Beneficiaries
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              1-tap corridor and payout prefill ({beneficiaries.length}/20 saved locally)
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={autoSaveBeneficiary}
              onChange={(e) => onToggleAutoSave(e.target.checked)}
              className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
            />
            <UserPlus className="w-3.5 h-3.5 text-slate-500" />
            Auto-save new recipients
          </label>
        </div>

        <div className="flex items-stretch gap-3 overflow-x-auto pt-3 pb-1">
          {beneficiaries.map((b) => (
            <div
              key={b.id}
              className="group min-w-[210px] max-w-[240px] shrink-0 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3 flex flex-col justify-between hover:border-teal-600/50 transition-colors"
            >
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => handlePrefillBeneficiary(b)}
                  className="text-left min-w-0 flex-1"
                >
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {b.name}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {b.country} · {b.currency}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onRemoveBeneficiary(b.id)}
                  className="p-1 text-slate-400 hover:text-red-600 transition-colors"
                  aria-label={`Remove ${b.name}`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => handlePrefillBeneficiary(b)}
                className="mt-2 pt-2 border-t border-slate-200/70 dark:border-slate-800 text-left text-[11px] font-mono text-slate-600 dark:text-slate-400 truncate hover:text-teal-700 dark:hover:text-teal-400"
              >
                {b.accountRef}
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Main Remittance Desk + Ledger */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Send Money Worldwide Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5"
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                Send Money Worldwide
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                20 instant corridors + 106 global fiat currencies
              </p>
            </div>
            <button
              type="button"
              onClick={() => setFiatPickerOpen(true)}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Globe className="w-3.5 h-3.5" />
              All 106 Fiat
            </button>
          </div>

          {/* 20 Quick-Select Corridors */}
          <div className="space-y-2">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400 block">
              Destination Corridor ({destCountry} · {destCurrency})
            </span>
            <div className="grid grid-cols-4 sm:grid-cols-5 gap-1.5">
              {REMITTANCE_CORRIDORS.map((c) => {
                const active = destCurrency === c.code;
                return (
                  <button
                    key={c.code}
                    type="button"
                    onClick={() => handleSelectCorridor(c.code, c.country)}
                    className={`px-2 py-1.5 text-xs font-mono font-medium rounded-md border transition-colors whitespace-nowrap ${
                      active
                        ? 'border-teal-600 bg-teal-700 text-white'
                        : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                    title={c.label}
                  >
                    {c.code}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Recipient Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block">
                Recipient Full Name
              </label>
              <input
                type="text"
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                placeholder="e.g. Wanjiku Kamau"
                className="w-full px-3.5 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600/40"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block">
                IBAN / Card / Mobile Wallet
              </label>
              <input
                type="text"
                value={recipientRef}
                onChange={(e) => setRecipientRef(e.target.value)}
                placeholder="e.g. +254 712 884 310"
                className="w-full px-3.5 py-2 text-sm font-mono rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600/40"
              />
            </div>
          </div>

          {/* Amount & Purpose */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block">
                Send Amount (USD)
              </label>
              <input
                type="number"
                step="any"
                min="1"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                className="w-full px-3.5 py-2 text-sm font-mono font-semibold rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600/40"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block">
                Transfer Purpose
              </label>
              <select
                value={purpose}
                onChange={(e) => setPurpose(e.target.value as TransferPurpose)}
                className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600/40"
              >
                {PURPOSES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* 6 Payout Rails */}
          <div className="space-y-2">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400 block">
              Payout Rail
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {PAYOUT_RAILS.map((r) => {
                const active = rail === r.id;
                const estFee = calculateRailFeeUsd(sourceUsd, r.id);
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setRail(r.id)}
                    className={`text-left p-2.5 rounded-lg border transition-colors ${
                      active
                        ? 'border-teal-600 bg-teal-50/70 dark:bg-teal-950/40'
                        : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {r.shortName}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {r.eta} · <span className="font-mono">{formatUsd(estFee)}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Dual Funding Source */}
          <div className="space-y-2.5 pt-1">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Funding Source
              </span>
              <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-md">
                <button
                  type="button"
                  onClick={() => setFundingKind('PAYMENT_METHOD')}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors ${
                    fundingKind === 'PAYMENT_METHOD'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Saved Card / Wallet
                </button>
                <button
                  type="button"
                  onClick={() => setFundingKind('TRADING_ACCOUNT')}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors ${
                    fundingKind === 'TRADING_ACCOUNT'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Trading Cash Balance
                </button>
              </div>
            </div>

            {fundingKind === 'PAYMENT_METHOD' ? (
              <select
                value={activePmId}
                onChange={(e) => setSelectedPmId(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100"
              >
                {paymentMethods.map((pm) => (
                  <option key={pm.id} value={pm.id}>
                    {pm.label} · {pm.maskedIdentifier}
                  </option>
                ))}
              </select>
            ) : (
              <select
                value={activeAcctId}
                onChange={(e) => setSelectedAcctId(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100"
              >
                {tradingAccounts.map((acct) => (
                  <option key={acct.id} value={acct.id}>
                    {acct.name} — Available: {formatUsd(acct.cashBalanceUsd)}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Fee & Payout Summary */}
          <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">
                {selectedRailSpec.name} Fee
              </span>
              <span className="font-mono font-medium text-slate-900 dark:text-slate-100">
                {formatUsd(feeUsd)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">Total Debit (Principal + Fee)</span>
              <span className="font-mono font-medium text-slate-900 dark:text-slate-100">
                {formatUsd(totalDebitUsd)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">FX Spot Rate</span>
              <span className="font-mono font-medium text-slate-900 dark:text-slate-100">
                1 USD = {fxRate ? formatRateValue(fxRate) : '—'} {destCurrency}
              </span>
            </div>
            <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-slate-800 text-sm">
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                Net Recipient Payout
              </span>
              <span className="font-mono font-bold text-teal-700 dark:text-teal-400">
                {destInst.symbol} {formatInstrumentAmount(netRecipientPayout, destCurrency)}{' '}
                {destCurrency}
              </span>
            </div>
          </div>

          {formError && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
              {formError}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2"
          >
            <Send className="w-4 h-4" />
            {submitting ? 'Dispatching...' : 'Dispatch Simulated Remittance'}
          </button>
        </form>

        {/* Worldwide Transfer Ledger */}
        <section className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                Worldwide Transfer Ledger (Simulated)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {transfers.length}/40 dispatches · 3-step live settlement tracker
              </p>
            </div>
          </div>

          {transfers.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                No remittance dispatches yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                Select a saved beneficiary or enter recipient details on the left to dispatch a tracked transfer.
              </p>
            </div>
          ) : (
            <div className="space-y-4 max-h-[680px] overflow-y-auto pr-1">
              {transfers.map((tx) => {
                const railSpec = PAYOUT_RAILS.find((r) => r.id === tx.rail);
                const steps = [
                  '1. Clearing FX Desk',
                  '2. Intercontinental Transit',
                  '3. Delivered',
                ];
                return (
                  <div
                    key={tx.id}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {tx.beneficiaryName}
                          </span>
                          <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                            {tx.referenceCode}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {railSpec?.shortName || tx.rail} · {tx.purpose} · {tx.fundingSourceLabel}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono text-sm font-bold text-slate-900 dark:text-slate-100">
                          {formatInstrumentAmount(tx.netRecipientPayout, tx.destinationCurrency)}{' '}
                          {tx.destinationCurrency}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          Sent {formatUsd(tx.sourceAmountUsd)} (+{formatUsd(tx.feeUsd)} fee)
                        </div>
                      </div>
                    </div>

                    {/* 3-Step Live Tracker */}
                    <div className="grid grid-cols-3 gap-2 pt-1">
                      {steps.map((label, idx) => {
                        const stepNum = idx + 1;
                        const completed = tx.step >= stepNum;
                        const current = tx.step === stepNum;
                        return (
                          <div key={label} className="space-y-1">
                            <div
                              className={`h-1.5 rounded-full transition-colors ${
                                completed
                                  ? tx.step === 3
                                    ? 'bg-emerald-600'
                                    : 'bg-teal-600'
                                  : 'bg-slate-200 dark:bg-slate-800'
                              }`}
                            />
                            <div
                              className={`text-[11px] truncate ${
                                current
                                  ? 'font-semibold text-slate-900 dark:text-slate-100'
                                  : completed
                                  ? 'text-slate-700 dark:text-slate-300'
                                  : 'text-slate-400 dark:text-slate-500'
                              }`}
                            >
                              {label}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/80 dark:border-slate-800">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        {new Date(tx.createdAt).toLocaleString()}
                      </span>
                      <div className="flex items-center gap-2">
                        {tx.step < 3 && (
                          <button
                            type="button"
                            onClick={() => onAdvanceTransferStep(tx.id)}
                            className="px-2.5 py-1 text-xs font-medium rounded-md border border-teal-600/40 text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/40 transition-colors flex items-center gap-1 whitespace-nowrap"
                          >
                            Advance Step
                            <ChevronRight className="w-3 h-3" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setReceiptTransfer(tx)}
                          className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors flex items-center gap-1 whitespace-nowrap"
                        >
                          <Share2 className="w-3 h-3" />
                          Receipt
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* All 106 Fiat Picker Modal */}
      <InstrumentPickerModal
        open={fiatPickerOpen}
        title="Select Destination Fiat Currency (106 Supported)"
        selectedCode={destCurrency}
        ratesPerUsd={rates}
        allowedCategories={['FIAT_MAJOR', 'FIAT_GLOBAL']}
        onSelect={(inst) => {
          setDestCurrency(inst.code);
          setDestCountry(inst.regionOrUnit);
        }}
        onClose={() => setFiatPickerOpen(false)}
      />

      {/* Shareable Receipt Modal */}
      {receiptTransfer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Simulated Remittance Receipt
                </h3>
                <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                  {receiptTransfer.referenceCode}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReceiptTransfer(null)}
                className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Close receipt modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs">
              <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-center">
                <span className="text-slate-500 dark:text-slate-400 block">
                  Net Recipient Payout
                </span>
                <span className="font-mono text-xl font-bold text-teal-700 dark:text-teal-400 mt-1 block">
                  {formatInstrumentAmount(
                    receiptTransfer.netRecipientPayout,
                    receiptTransfer.destinationCurrency
                  )}{' '}
                  {receiptTransfer.destinationCurrency}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 block">
                  Stage:{' '}
                  {receiptTransfer.step === 1
                    ? 'Clearing FX Desk'
                    : receiptTransfer.step === 2
                    ? 'Intercontinental Transit'
                    : 'Delivered'}
                </span>
              </div>

              <div className="space-y-2 pt-1">
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Recipient</span>
                  <span className="font-medium text-slate-900 dark:text-slate-100">
                    {receiptTransfer.beneficiaryName}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Account / Ref</span>
                  <span className="font-mono text-slate-900 dark:text-slate-100">
                    {receiptTransfer.beneficiaryRef}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Payout Rail</span>
                  <span className="text-slate-900 dark:text-slate-100">
                    {PAYOUT_RAILS.find((r) => r.id === receiptTransfer.rail)?.name}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Funding Source</span>
                  <span className="text-slate-900 dark:text-slate-100 text-right max-w-[60%] truncate">
                    {receiptTransfer.fundingSourceLabel}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">Principal / Fee</span>
                  <span className="font-mono text-slate-900 dark:text-slate-100">
                    {formatUsd(receiptTransfer.sourceAmountUsd)} + {formatUsd(receiptTransfer.feeUsd)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">FX Conversion Rate</span>
                  <span className="font-mono text-slate-900 dark:text-slate-100">
                    1 USD = {formatRateValue(receiptTransfer.fxRate)} {receiptTransfer.destinationCurrency}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => handleCopyReceipt(receiptTransfer)}
                  className="py-2 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 font-medium hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors flex items-center justify-center gap-1.5"
                >
                  {copiedId === receiptTransfer.id ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy Receipt
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => handleShareReceipt(receiptTransfer)}
                  className="py-2 px-3 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-medium transition-colors flex items-center justify-center gap-1.5"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  Share Receipt
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
