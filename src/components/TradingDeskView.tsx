import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, Plus, RotateCcw, X } from 'lucide-react';
import { getInstrument } from '../data/instrumentCatalog';
import type {
  HistoricalSeries,
  MarketSnapshot,
  TradingAccount,
  TradingDeskType,
} from '../types/rmt';
import {
  formatInstrumentAmount,
  formatRateValue,
  formatUsd,
  getBidAskSpreadBps,
  getUsdPricePerUnit,
} from '../utils/formatters';
import { InstrumentPickerModal } from './InstrumentPickerModal';
import { InteractiveTrendChart } from './InteractiveTrendChart';

interface TradingDeskViewProps {
  snapshot: MarketSnapshot | null;
  tradingAccounts: TradingAccount[];
  activeAccountId: string;
  onSelectAccount: (id: string) => Promise<void> | void;
  onCreateAccount: (
    name: string,
    deskType: TradingDeskType,
    startingEquityUsd: number
  ) => Promise<void>;
  onResetAccount: (id: string) => Promise<void>;
  onExecuteOrder: (payload: {
    accountId: string;
    side: 'BUY' | 'SELL';
    instrumentCode: string;
    units: number;
  }) => Promise<{ ok: boolean; error?: string }>;
  selectedInstrumentCode: string;
  onSelectInstrumentCode: (code: string) => void;
  fetchHistory: (base: string, quote: string, days: number) => Promise<HistoricalSeries | null>;
}

const DESK_DEFAULT_INSTRUMENTS: Record<TradingDeskType, string[]> = {
  FX_SPOT: ['EUR', 'GBP', 'JPY', 'CHF', 'KES', 'NGN'],
  BULLION_VAULT: ['XAU', 'XAG', 'XPT', 'XPD'],
  CRYPTO_DESK: ['BTC', 'ETH', 'SOL', 'BNB', 'XRP', 'AVAX'],
};

export const TradingDeskView: React.FC<TradingDeskViewProps> = ({
  snapshot,
  tradingAccounts,
  activeAccountId,
  onSelectAccount,
  onCreateAccount,
  onResetAccount,
  onExecuteOrder,
  selectedInstrumentCode,
  onSelectInstrumentCode,
  fetchHistory,
}) => {
  const rates = snapshot?.ratesPerUsd || { USD: 1 };
  const activeAccount =
    tradingAccounts.find((a) => a.id === activeAccountId) || tradingAccounts[0];

  const [side, setSide] = useState<'BUY' | 'SELL'>('BUY');
  const [usdOrderAmount, setUsdOrderAmount] = useState<string>('1000');
  const [orderMessage, setOrderMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

  // Create account modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDeskType, setNewDeskType] = useState<TradingDeskType>('FX_SPOT');
  const [newEquity, setNewEquity] = useState('25000');

  // Pair Chart state
  const [timeframe, setTimeframe] = useState<'24H' | '7D' | '30D'>('7D');
  const [historySeries, setHistorySeries] = useState<HistoricalSeries | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);

  const instrumentCode = selectedInstrumentCode === 'USD' ? 'EUR' : selectedInstrumentCode;
  const inst = getInstrument(instrumentCode);

  const midPriceUsd = getUsdPricePerUnit(instrumentCode, rates) || 0;
  const spreadBps = getBidAskSpreadBps(instrumentCode);
  const halfSpreadRatio = spreadBps / 20000;
  const bidPriceUsd = midPriceUsd * (1 - halfSpreadRatio);
  const askPriceUsd = midPriceUsd * (1 + halfSpreadRatio);

  const currentPosition = activeAccount?.positions.find(
    (p) => p.instrumentCode === instrumentCode
  );
  const heldUnits = currentPosition?.units || 0;
  const heldValueAtBidUsd = heldUnits * bidPriceUsd;

  // Portfolio metrics
  const openPositionsMarketValue = useMemo(() => {
    if (!activeAccount) return 0;
    return activeAccount.positions.reduce((acc, pos) => {
      const mark = getUsdPricePerUnit(pos.instrumentCode, rates) || pos.avgEntryUsd;
      return acc + pos.units * mark;
    }, 0);
  }, [activeAccount, rates]);

  const unrealizedPnlUsd = useMemo(() => {
    if (!activeAccount) return 0;
    return activeAccount.positions.reduce((acc, pos) => {
      const mark = getUsdPricePerUnit(pos.instrumentCode, rates) || pos.avgEntryUsd;
      return acc + (mark - pos.avgEntryUsd) * pos.units;
    }, 0);
  }, [activeAccount, rates]);

  const totalEquityUsd = (activeAccount?.cashBalanceUsd || 0) + openPositionsMarketValue;
  const totalReturnPct =
    activeAccount && activeAccount.startingEquityUsd > 0
      ? ((totalEquityUsd - activeAccount.startingEquityUsd) / activeAccount.startingEquityUsd) *
        100
      : 0;

  useEffect(() => {
    let active = true;
    const days = timeframe === '24H' ? 1 : timeframe === '7D' ? 7 : 30;
    setHistoryLoading(true);
    fetchHistory(instrumentCode, 'USD', days).then((res) => {
      if (!active) return;
      setHistorySeries(res);
      setHistoryLoading(false);
    });
    return () => {
      active = false;
    };
  }, [instrumentCode, timeframe, fetchHistory]);

  const numericUsdInput = useMemo(() => {
    const parsed = parseFloat(usdOrderAmount);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  }, [usdOrderAmount]);

  const executionPrice = side === 'BUY' ? askPriceUsd : bidPriceUsd;
  const estimatedUnits = executionPrice > 0 ? numericUsdInput / executionPrice : 0;

  const handleSizeFraction = (fraction: number) => {
    if (!activeAccount) return;
    if (side === 'BUY') {
      const targetUsd = activeAccount.cashBalanceUsd * fraction;
      setUsdOrderAmount(targetUsd.toFixed(2));
    } else {
      const targetUsd = heldValueAtBidUsd * fraction;
      setUsdOrderAmount(targetUsd.toFixed(2));
    }
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setOrderMessage(null);
    if (!activeAccount) return;

    if (estimatedUnits <= 0 || executionPrice <= 0) {
      setOrderMessage({ type: 'err', text: 'Enter a valid order notional amount.' });
      return;
    }

    setSubmittingOrder(true);
    try {
      const res = await onExecuteOrder({
        accountId: activeAccount.id,
        side,
        instrumentCode,
        units: estimatedUnits,
      });

      if (res.ok) {
        setOrderMessage({
          type: 'ok',
          text: `${side} ${formatInstrumentAmount(estimatedUnits, instrumentCode)} ${instrumentCode} filled @ ~$${formatRateValue(executionPrice)}`,
        });
      } else {
        setOrderMessage({ type: 'err', text: res.error || 'Order rejected.' });
      }
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handleClosePosition = async (code: string, units: number) => {
    if (!activeAccount) return;
    setSubmittingOrder(true);
    setOrderMessage(null);
    try {
      const res = await onExecuteOrder({
        accountId: activeAccount.id,
        side: 'SELL',
        instrumentCode: code,
        units,
      });
      if (!res.ok) {
        setOrderMessage({ type: 'err', text: res.error || `Could not close ${code}.` });
      } else {
        setOrderMessage({
          type: 'ok',
          text: `Closed ${formatInstrumentAmount(units, code)} ${code} position.`,
        });
      }
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handleCreateAccountSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const eq = parseFloat(newEquity);
    if (!Number.isFinite(eq) || eq < 100 || eq > 10_000_000) return;
    await onCreateAccount(newName, newDeskType, eq);
    setNewName('');
    setNewEquity('25000');
    setCreateOpen(false);
  };

  const deskQuickTickers = activeAccount
    ? DESK_DEFAULT_INSTRUMENTS[activeAccount.deskType]
    : DESK_DEFAULT_INSTRUMENTS.FX_SPOT;

  return (
    <div className="space-y-6">
      {/* Trading Account Switcher & Summary */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {tradingAccounts.map((acct) => {
              const isActive = acct.id === activeAccount?.id;
              return (
                <button
                  key={acct.id}
                  type="button"
                  onClick={() => onSelectAccount(acct.id)}
                  className={`px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'border-teal-600 bg-teal-700 text-white'
                      : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {acct.name}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => activeAccount && onResetAccount(activeAccount.id)}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap shrink-0"
              title="Reset paper account to starting equity"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Desk
            </button>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90 flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              New Account
            </button>
          </div>
        </div>

        {/* Account Equity KPIs */}
        {activeAccount && (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 pt-3 border-t border-slate-200 dark:border-slate-800">
            <div>
              <span className="text-xs text-slate-500 dark:text-slate-400 block">Total Equity</span>
              <span className="font-mono text-base font-bold text-slate-900 dark:text-slate-100 mt-0.5 block">
                {formatUsd(totalEquityUsd)}
              </span>
            </div>
            <div>
              <span className="text-xs text-slate-500 dark:text-slate-400 block">Cash Balance</span>
              <span className="font-mono text-base font-semibold text-slate-900 dark:text-slate-100 mt-0.5 block">
                {formatUsd(activeAccount.cashBalanceUsd)}
              </span>
            </div>
            <div>
              <span className="text-xs text-slate-500 dark:text-slate-400 block">
                Open Positions
              </span>
              <span className="font-mono text-base font-semibold text-slate-900 dark:text-slate-100 mt-0.5 block">
                {formatUsd(openPositionsMarketValue)}
              </span>
            </div>
            <div>
              <span className="text-xs text-slate-500 dark:text-slate-400 block">
                Unrealized P&L
              </span>
              <span
                className={`font-mono text-base font-semibold mt-0.5 block ${
                  unrealizedPnlUsd >= 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-red-600 dark:text-red-400'
                }`}
              >
                {unrealizedPnlUsd >= 0 ? '+' : ''}
                {formatUsd(unrealizedPnlUsd)}
              </span>
            </div>
            <div>
              <span className="text-xs text-slate-500 dark:text-slate-400 block">
                Net Return
              </span>
              <span
                className={`font-mono text-base font-semibold mt-0.5 block ${
                  totalReturnPct >= 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-red-600 dark:text-red-400'
                }`}
              >
                {totalReturnPct >= 0 ? '+' : ''}
                {totalReturnPct.toFixed(2)}%
              </span>
            </div>
          </div>
        )}
      </section>

      {/* Main Trading Grid: Interactive Pair Chart + Live Bid/Ask Order Ticket */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Pair Selector + Chart */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {deskQuickTickers.map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => onSelectInstrumentCode(code)}
                  className={`px-2.5 py-1 text-xs font-mono font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                    instrumentCode === code
                      ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300'
                      : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {code}/USD
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setPickerOpen(true)}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <span>{instrumentCode}/USD</span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            </button>
          </div>

          <InteractiveTrendChart
            pairLabel={`${instrumentCode} / USD (${inst.name})`}
            sourceLabel={historySeries?.source}
            points={historySeries?.points || []}
            loading={historyLoading}
            timeframe={timeframe}
            onTimeframeChange={setTimeframe}
            bidLine={bidPriceUsd}
            askLine={askPriceUsd}
            height={250}
          />
        </div>

        {/* Live Bid/Ask Spread Boxes + Order Ticket */}
        <form
          onSubmit={handleSubmitOrder}
          className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5"
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                Paper Order Ticket
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {inst.name} · Spread {spreadBps} bps
              </p>
            </div>
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
              Held: {formatInstrumentAmount(heldUnits, instrumentCode)} {instrumentCode}
            </span>
          </div>

          {/* Live Bid / Ask Spread Boxes */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setSide('SELL')}
              className={`p-3.5 rounded-xl border text-left transition-colors ${
                side === 'SELL'
                  ? 'border-red-600 bg-red-50/70 dark:bg-red-950/30'
                  : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
              }`}
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-red-700 dark:text-red-400">BID (SELL)</span>
                <span className="text-slate-400">USD</span>
              </div>
              <div className="font-mono text-base font-bold text-slate-900 dark:text-slate-100 mt-1">
                ${bidPriceUsd > 0 ? formatRateValue(bidPriceUsd) : '—'}
              </div>
            </button>

            <button
              type="button"
              onClick={() => setSide('BUY')}
              className={`p-3.5 rounded-xl border text-left transition-colors ${
                side === 'BUY'
                  ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/30'
                  : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
              }`}
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                  ASK (BUY)
                </span>
                <span className="text-slate-400">USD</span>
              </div>
              <div className="font-mono text-base font-bold text-slate-900 dark:text-slate-100 mt-1">
                ${askPriceUsd > 0 ? formatRateValue(askPriceUsd) : '—'}
              </div>
            </button>
          </div>

          {/* Order Notional Input + 10% / 25% / 50% / MAX */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-600 dark:text-slate-400">
                Order Size (USD Notional)
              </span>
              <span className="font-mono text-slate-500 dark:text-slate-400">
                {side === 'BUY'
                  ? `Avail: ${formatUsd(activeAccount?.cashBalanceUsd || 0)}`
                  : `Max Sell: ${formatUsd(heldValueAtBidUsd)}`}
              </span>
            </div>

            <input
              type="number"
              step="any"
              min="0"
              value={usdOrderAmount}
              onChange={(e) => setUsdOrderAmount(e.target.value)}
              className="w-full px-3.5 py-2.5 text-right font-mono text-lg font-semibold rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600/40"
            />

            <div className="grid grid-cols-4 gap-1.5 pt-1">
              {[
                { label: '10%', frac: 0.1 },
                { label: '25%', frac: 0.25 },
                { label: '50%', frac: 0.5 },
                { label: 'MAX', frac: 1 },
              ].map((btn) => (
                <button
                  key={btn.label}
                  type="button"
                  onClick={() => handleSizeFraction(btn.frac)}
                  className="py-1.5 text-xs font-mono font-medium rounded-md border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  {btn.label}
                </button>
              ))}
            </div>
          </div>

          {/* Execution Preview */}
          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">Fill Price ({side})</span>
              <span className="font-mono font-medium text-slate-900 dark:text-slate-100">
                ${executionPrice > 0 ? formatRateValue(executionPrice) : '—'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">Estimated Units</span>
              <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                {formatInstrumentAmount(estimatedUnits, instrumentCode)} {instrumentCode}
              </span>
            </div>
          </div>

          {orderMessage && (
            <div
              className={`p-3 rounded-lg text-xs border ${
                orderMessage.type === 'ok'
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-300'
                  : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-700 dark:text-red-300'
              }`}
            >
              {orderMessage.text}
            </div>
          )}

          <button
            type="submit"
            disabled={submittingOrder}
            className={`w-full py-2.5 px-4 rounded-lg text-sm font-semibold text-white transition-colors disabled:opacity-60 ${
              side === 'BUY'
                ? 'bg-emerald-700 hover:bg-emerald-800'
                : 'bg-red-600 hover:bg-red-700'
            }`}
          >
            {submittingOrder
              ? 'Executing...'
              : side === 'BUY'
              ? `Buy ${instrumentCode}`
              : `Sell ${instrumentCode}`}
          </button>
        </form>
      </div>

      {/* Open Positions & Order Blotter */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Open Positions
            </h3>
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
              Realized P&L: {formatUsd(activeAccount?.realizedPnlUsd || 0)}
            </span>
          </div>

          <div className="overflow-x-auto mt-2">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 text-left font-medium">Asset</th>
                  <th className="py-2.5 text-right font-medium">Units</th>
                  <th className="py-2.5 text-right font-medium">Avg Entry</th>
                  <th className="py-2.5 text-right font-medium">Mark Price</th>
                  <th className="py-2.5 text-right font-medium">Unrealized P&L</th>
                  <th className="py-2.5 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {activeAccount?.positions.map((pos) => {
                  const mark = getUsdPricePerUnit(pos.instrumentCode, rates) || pos.avgEntryUsd;
                  const pnl = (mark - pos.avgEntryUsd) * pos.units;
                  const pnlPct =
                    pos.avgEntryUsd > 0 ? ((mark - pos.avgEntryUsd) / pos.avgEntryUsd) * 100 : 0;

                  return (
                    <tr key={pos.instrumentCode} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-3 pr-3 font-mono font-semibold text-slate-900 dark:text-slate-100">
                        {pos.instrumentCode}
                      </td>
                      <td className="py-3 pr-3 text-right font-mono text-xs text-slate-800 dark:text-slate-200">
                        {formatInstrumentAmount(pos.units, pos.instrumentCode)}
                      </td>
                      <td className="py-3 pr-3 text-right font-mono text-xs text-slate-600 dark:text-slate-400">
                        ${formatRateValue(pos.avgEntryUsd)}
                      </td>
                      <td className="py-3 pr-3 text-right font-mono text-xs text-slate-900 dark:text-slate-100">
                        ${formatRateValue(mark)}
                      </td>
                      <td
                        className={`py-3 pr-3 text-right font-mono text-xs font-semibold ${
                          pnl >= 0
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {pnl >= 0 ? '+' : ''}
                        {formatUsd(pnl)} ({pnlPct >= 0 ? '+' : ''}
                        {pnlPct.toFixed(2)}%)
                      </td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          disabled={submittingOrder}
                          onClick={() => handleClosePosition(pos.instrumentCode, pos.units)}
                          className="text-xs font-medium text-red-600 dark:text-red-400 hover:underline disabled:opacity-50 whitespace-nowrap"
                        >
                          Close
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {(!activeAccount || activeAccount.positions.length === 0) && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-xs text-slate-500">
                      No open positions in {activeAccount?.name}. Execute a Buy order above to open a position.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Order Execution Blotter */}
        <section className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Execution Blotter
            </h3>
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
              {activeAccount?.orders.length || 0} fills
            </span>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800/70 max-h-64 overflow-y-auto mt-1">
            {activeAccount?.orders.map((ord) => (
              <div key={ord.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <div>
                  <span
                    className={`font-mono font-semibold ${
                      ord.side === 'BUY'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {ord.side}
                  </span>{' '}
                  <span className="font-mono font-medium text-slate-900 dark:text-slate-100">
                    {formatInstrumentAmount(ord.units, ord.instrumentCode)} {ord.instrumentCode}
                  </span>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    @ ${formatRateValue(ord.executionPriceUsd)} ·{' '}
                    {new Date(ord.timestamp).toLocaleTimeString()}
                  </div>
                </div>
                <div className="text-right font-mono">
                  <div className="font-medium text-slate-900 dark:text-slate-100">
                    {formatUsd(ord.totalUsd)}
                  </div>
                  {typeof ord.realizedPnlUsd === 'number' && (
                    <div
                      className={`text-[11px] ${
                        ord.realizedPnlUsd >= 0
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      P&L {ord.realizedPnlUsd >= 0 ? '+' : ''}
                      {formatUsd(ord.realizedPnlUsd)}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {(!activeAccount || activeAccount.orders.length === 0) && (
              <p className="py-8 text-center text-xs text-slate-500">
                No paper fills yet for this desk.
              </p>
            )}
          </div>
        </section>
      </div>

      {/* Instrument Picker Modal */}
      <InstrumentPickerModal
        open={pickerOpen}
        title="Select Instrument to Trade (vs USD)"
        selectedCode={instrumentCode}
        ratesPerUsd={rates}
        onSelect={(item) => {
          if (item.code !== 'USD') onSelectInstrumentCode(item.code);
        }}
        onClose={() => setPickerOpen(false)}
      />

      {/* Create Custom Account Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Create Paper Trading Account
              </h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateAccountSubmit} className="p-5 space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block">
                  Account Name
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Zurich FX Arbitrage"
                  className="w-full px-3.5 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block">
                  Desk Classification
                </label>
                <select
                  value={newDeskType}
                  onChange={(e) => setNewDeskType(e.target.value as TradingDeskType)}
                  className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100"
                >
                  <option value="FX_SPOT">FX_SPOT — Sovereign Currencies</option>
                  <option value="BULLION_VAULT">BULLION_VAULT — Precious Metals</option>
                  <option value="CRYPTO_DESK">CRYPTO_DESK — Digital Assets</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block">
                  Starting Paper Equity ($100 – $10,000,000)
                </label>
                <input
                  type="number"
                  min={100}
                  max={10000000}
                  step="any"
                  required
                  value={newEquity}
                  onChange={(e) => setNewEquity(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm font-mono rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-400"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white"
                >
                  Create Account
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
