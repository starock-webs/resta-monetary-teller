import React, { useEffect, useMemo, useState } from 'react';
import { ArrowUpDown, ChevronDown, Pin, Plus, Trash2 } from 'lucide-react';
import { getInstrument, PULSE_CODES } from '../data/instrumentCatalog';
import type { HistoricalSeries, MarketSnapshot, SpreadMode } from '../types/rmt';
import {
  convertRate,
  formatInstrumentAmount,
  formatRateValue,
  getSpreadRate,
} from '../utils/formatters';
import { InstrumentPickerModal } from './InstrumentPickerModal';
import { InteractiveTrendChart } from './InteractiveTrendChart';

interface ConverterViewProps {
  snapshot: MarketSnapshot | null;
  fromCode: string;
  toCode: string;
  onFromCodeChange: (code: string) => void;
  onToCodeChange: (code: string) => void;
  pinnedQuotes: string[];
  onTogglePinnedQuote: (code: string) => void;
  onInspectInstrument: (code: string) => void;
  fetchHistory: (base: string, quote: string, days: number) => Promise<HistoricalSeries | null>;
}

export const ConverterView: React.FC<ConverterViewProps> = ({
  snapshot,
  fromCode,
  toCode,
  onFromCodeChange,
  onToCodeChange,
  pinnedQuotes,
  onTogglePinnedQuote,
  onInspectInstrument,
  fetchHistory,
}) => {
  const [fromInput, setFromInput] = useState<string>('1000');
  const [lastEditedSide, setLastEditedSide] = useState<'FROM' | 'TO'>('FROM');
  const [toInputManual, setToInputManual] = useState<string>('');
  const [spreadMode, setSpreadMode] = useState<SpreadMode>('INTERBANK');
  const [swapRotated, setSwapRotated] = useState(false);

  const [pickerTarget, setPickerTarget] = useState<'FROM' | 'TO' | 'PIN' | null>(null);
  const [timeframe, setTimeframe] = useState<'24H' | '7D' | '30D'>('30D');
  const [historySeries, setHistorySeries] = useState<HistoricalSeries | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);

  const rates = snapshot?.ratesPerUsd || { USD: 1 };
  const fromInst = getInstrument(fromCode);
  const toInst = getInstrument(toCode);

  const rawRate = convertRate(fromCode, toCode, rates);
  const spreadPct = getSpreadRate(spreadMode);
  const effectiveRate = rawRate !== null ? rawRate * (1 - spreadPct) : null;
  const inverseRate = effectiveRate && effectiveRate > 0 ? 1 / effectiveRate : null;

  const numericFrom = useMemo(() => {
    if (lastEditedSide === 'FROM') {
      const parsed = parseFloat(fromInput);
      return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
    }
    const parsedTo = parseFloat(toInputManual);
    if (!Number.isFinite(parsedTo) || parsedTo < 0 || !effectiveRate || effectiveRate <= 0) {
      return 0;
    }
    return parsedTo / effectiveRate;
  }, [lastEditedSide, fromInput, toInputManual, effectiveRate]);

  const numericTo = useMemo(() => {
    if (lastEditedSide === 'TO') {
      const parsed = parseFloat(toInputManual);
      return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
    }
    if (!effectiveRate) return 0;
    return numericFrom * effectiveRate;
  }, [lastEditedSide, toInputManual, effectiveRate, numericFrom]);

  const handleFromInputChange = (val: string) => {
    setLastEditedSide('FROM');
    setFromInput(val);
  };

  const handleToInputChange = (val: string) => {
    setLastEditedSide('TO');
    setToInputManual(val);
    const parsedTo = parseFloat(val);
    if (Number.isFinite(parsedTo) && effectiveRate && effectiveRate > 0) {
      setFromInput((parsedTo / effectiveRate).toFixed(fromInst.category === 'CRYPTO' ? 6 : 2));
    }
  };

  const handleSwap = () => {
    setSwapRotated((prev) => !prev);
    const prevFrom = fromCode;
    const prevTo = toCode;
    onFromCodeChange(prevTo);
    onToCodeChange(prevFrom);
    setLastEditedSide('FROM');
  };

  const presets = useMemo(() => {
    if (fromInst.category === 'CRYPTO' || fromInst.category === 'METAL') {
      return [0.1, 0.5, 1, 5, 10];
    }
    return [100, 500, 1000, 5000, 10000];
  }, [fromInst.category]);

  // Fetch historical series whenever pair or timeframe changes
  useEffect(() => {
    let active = true;
    const days = timeframe === '24H' ? 1 : timeframe === '7D' ? 7 : 30;
    setHistoryLoading(true);
    fetchHistory(fromCode, toCode, days).then((series) => {
      if (!active) return;
      setHistorySeries(series);
      setHistoryLoading(false);
    });
    return () => {
      active = false;
    };
  }, [fromCode, toCode, timeframe, fetchHistory]);

  return (
    <div className="space-y-6">
      {/* Live Market Pulse Strip */}
      <section aria-label="Live Market Pulse">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {PULSE_CODES.map((code) => {
            const inst = getInstrument(code);
            const priceInQuote = convertRate(code, toCode, rates);
            const change24h = snapshot?.meta[code]?.change24hPct;
            const hasChange = typeof change24h === 'number';
            const positive = hasChange ? change24h >= 0 : true;

            return (
              <button
                key={code}
                type="button"
                onClick={() => onInspectInstrument(code)}
                className="text-left px-4 py-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-teal-600/50 dark:hover:border-teal-500/50 transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {code} / {toCode}
                  </span>
                  {hasChange && (
                    <span
                      className={`font-mono text-xs font-medium ${
                        positive
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {positive ? '+' : ''}
                      {change24h.toFixed(2)}%
                    </span>
                  )}
                </div>
                <div className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100 mt-1 truncate">
                  {priceInQuote !== null
                    ? `${toInst.symbol}${formatInstrumentAmount(priceInQuote, toCode)}`
                    : '—'}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {inst.name}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Main 2-Column Workspace: Bidirectional Converter + HD Trend Chart */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Converter Desk */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                Currency & Asset Converter
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Bidirectional 122-instrument desk
              </p>
            </div>
            <button
              type="button"
              onClick={handleSwap}
              className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              title="Swap base and target currencies"
              aria-label="Swap base and target currencies"
            >
              <ArrowUpDown
                className={`w-4 h-4 transition-transform duration-200 ${
                  swapRotated ? 'rotate-180' : ''
                }`}
              />
            </button>
          </div>

          {/* FROM Input */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-600 dark:text-slate-400">From</span>
              <span className="text-slate-500 dark:text-slate-400">
                {fromInst.name} · {fromInst.regionOrUnit}
              </span>
            </div>
            <div className="flex items-stretch gap-2">
              <button
                type="button"
                onClick={() => setPickerTarget('FROM')}
                className="flex items-center gap-2 px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 transition-colors shrink-0"
              >
                <span className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {fromInst.code}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              </button>
              <input
                type="number"
                step="any"
                min="0"
                value={lastEditedSide === 'FROM' ? fromInput : numericFrom ? String(Number(numericFrom.toFixed(6))) : ''}
                onChange={(e) => handleFromInputChange(e.target.value)}
                aria-label="From amount"
                className="w-full px-3.5 py-2.5 text-right font-mono text-lg font-semibold rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600/40"
              />
            </div>
            {/* Quick Amount Presets */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              {presets.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => handleFromInputChange(String(amt))}
                  className={`px-2.5 py-1 text-xs font-mono rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                    numericFrom === amt
                      ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300'
                      : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {amt.toLocaleString('en-US')}
                </button>
              ))}
            </div>
          </div>

          {/* TO Input */}
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-600 dark:text-slate-400">Converted To</span>
              <span className="text-slate-500 dark:text-slate-400">
                {toInst.name} · {toInst.regionOrUnit}
              </span>
            </div>
            <div className="flex items-stretch gap-2">
              <button
                type="button"
                onClick={() => setPickerTarget('TO')}
                className="flex items-center gap-2 px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 transition-colors shrink-0"
              >
                <span className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {toInst.code}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              </button>
              <input
                type="number"
                step="any"
                min="0"
                value={
                  lastEditedSide === 'TO'
                    ? toInputManual
                    : effectiveRate !== null
                    ? Number(numericTo.toFixed(toInst.category === 'CRYPTO' ? 6 : 4)).toString()
                    : ''
                }
                onChange={(e) => handleToInputChange(e.target.value)}
                aria-label="Converted amount"
                className="w-full px-3.5 py-2.5 text-right font-mono text-lg font-semibold rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-teal-700 dark:text-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-600/40"
              />
            </div>
          </div>

          {/* Spread Mode Selector */}
          <div className="space-y-2 pt-1">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400 block">
              Execution Spread Mode
            </span>
            <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg">
              {(
                [
                  { id: 'INTERBANK', label: 'Interbank 0%' },
                  { id: 'WIRE', label: 'Wire 1.5%' },
                  { id: 'DESK_CASH', label: 'Desk 2.5%' },
                ] as const
              ).map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setSpreadMode(mode.id)}
                  className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    spreadMode === mode.id
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>
          </div>

          {/* Unit & Inverse Rates */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-500 dark:text-slate-400">Unit Rate</span>
              <span className="font-mono font-medium text-slate-900 dark:text-slate-100">
                1 {fromCode} = {effectiveRate ? formatRateValue(effectiveRate) : '—'} {toCode}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500 dark:text-slate-400">Inverse Rate</span>
              <span className="font-mono font-medium text-slate-900 dark:text-slate-100">
                1 {toCode} = {inverseRate ? formatRateValue(inverseRate) : '—'} {fromCode}
              </span>
            </div>
            {spreadPct > 0 && rawRate && (
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">Spread Deduction</span>
                <span className="font-mono font-medium text-amber-700 dark:text-amber-400">
                  -{formatInstrumentAmount(numericFrom * rawRate * spreadPct, toCode)} {toCode}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Interactive HD Trend Chart */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <InteractiveTrendChart
            pairLabel={`${fromCode} / ${toCode}`}
            sourceLabel={historySeries?.source}
            points={historySeries?.points || []}
            loading={historyLoading}
            timeframe={timeframe}
            onTimeframeChange={setTimeframe}
            height={270}
          />
        </div>
      </section>

      {/* Multi-Currency Quote Board */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Multi-Currency Quote Board
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Simultaneous payouts for{' '}
              <span className="font-mono font-medium text-slate-700 dark:text-slate-300">
                {formatInstrumentAmount(numericFrom, fromCode)} {fromCode}
              </span>{' '}
              at {spreadMode === 'INTERBANK' ? 'Interbank 0%' : spreadMode === 'WIRE' ? 'Wire 1.5%' : 'Desk Cash 2.5%'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setPickerTarget('PIN')}
            className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Pin Instrument
          </button>
        </div>

        <div className="overflow-x-auto mt-2">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                <th className="py-2.5 text-left font-medium">Instrument</th>
                <th className="py-2.5 text-left font-medium">Region / Class</th>
                <th className="py-2.5 text-right font-medium">Cross Rate</th>
                <th className="py-2.5 text-right font-medium">Converted Payout</th>
                <th className="py-2.5 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {pinnedQuotes.map((code) => {
                const inst = getInstrument(code);
                const r = convertRate(fromCode, code, rates);
                const eff = r !== null ? r * (1 - spreadPct) : null;
                const payout = eff !== null ? numericFrom * eff : null;

                return (
                  <tr
                    key={code}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3 pr-4">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                          {inst.code}
                        </span>
                        <span className="text-slate-600 dark:text-slate-400">{inst.name}</span>
                      </div>
                    </td>
                    <td className="py-3 pr-4 text-xs text-slate-500 dark:text-slate-400">
                      {inst.regionOrUnit}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono text-xs text-slate-700 dark:text-slate-300">
                      {eff !== null ? formatRateValue(eff) : '—'}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono font-semibold text-slate-900 dark:text-slate-100">
                      {payout !== null
                        ? `${inst.symbol} ${formatInstrumentAmount(payout, code)}`
                        : '—'}
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onToCodeChange(code)}
                          className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap"
                        >
                          Use Target
                        </button>
                        <button
                          type="button"
                          onClick={() => onInspectInstrument(code)}
                          className="text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 whitespace-nowrap"
                        >
                          Inspect
                        </button>
                        <button
                          type="button"
                          onClick={() => onTogglePinnedQuote(code)}
                          className="p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400 transition-colors"
                          aria-label={`Unpin ${code}`}
                          title="Remove from Quote Board"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {pinnedQuotes.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-xs text-slate-500">
                    No pinned quotes. Click "Pin Instrument" to track currencies, metals, or crypto simultaneously.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <InstrumentPickerModal
        open={pickerTarget !== null}
        title={
          pickerTarget === 'FROM'
            ? 'Select Source Instrument'
            : pickerTarget === 'TO'
            ? 'Select Target Instrument'
            : 'Pin Instrument to Quote Board'
        }
        selectedCode={
          pickerTarget === 'FROM' ? fromCode : pickerTarget === 'TO' ? toCode : undefined
        }
        ratesPerUsd={rates}
        onSelect={(inst) => {
          if (pickerTarget === 'FROM') onFromCodeChange(inst.code);
          else if (pickerTarget === 'TO') onToCodeChange(inst.code);
          else if (pickerTarget === 'PIN' && !pinnedQuotes.includes(inst.code)) {
            onTogglePinnedQuote(inst.code);
          }
        }}
        onClose={() => setPickerTarget(null)}
      />
    </div>
  );
};
