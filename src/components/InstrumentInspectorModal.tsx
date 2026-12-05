import React from 'react';
import { ArrowRightLeft, Pin, TrendingUp, X } from 'lucide-react';
import { getInstrument } from '../data/instrumentCatalog';
import type { MarketSnapshot } from '../types/rmt';
import { formatInstrumentAmount, formatRateValue, getUsdPricePerUnit } from '../utils/formatters';

interface InstrumentInspectorModalProps {
  code: string | null;
  snapshot: MarketSnapshot | null;
  isPinned: boolean;
  onClose: () => void;
  onSetFrom: (code: string) => void;
  onSetTo: (code: string) => void;
  onTogglePin: (code: string) => void;
  onTradeInstrument: (code: string) => void;
}

export const InstrumentInspectorModal: React.FC<InstrumentInspectorModalProps> = ({
  code,
  snapshot,
  isPinned,
  onClose,
  onSetFrom,
  onSetTo,
  onTogglePin,
  onTradeInstrument,
}) => {
  if (!code) return null;

  const inst = getInstrument(code);
  const rates = snapshot?.ratesPerUsd || {};
  const meta = snapshot?.meta[code];
  const usdValuePerUnit = getUsdPricePerUnit(code, rates);
  const unitsPerUsd = code === 'USD' ? 1 : rates[code];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4">
      <div className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl overflow-hidden">
        <div className="flex items-start justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <div className="flex items-baseline gap-2.5">
              <span className="font-mono text-lg font-bold text-slate-900 dark:text-slate-100">
                {inst.code}
              </span>
              <h3 className="text-base font-semibold text-slate-800 dark:text-slate-200">
                {inst.name}
              </h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {inst.regionOrUnit} · {inst.category.replace('_', ' ')} · {meta?.sourceFeed || 'Multi-Feed Consensus'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label="Close inspector"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="grid grid-cols-2 gap-4">
            <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800">
              <span className="text-xs text-slate-500 dark:text-slate-400 block">
                USD Valuation (1 {inst.code})
              </span>
              <span className="font-mono text-lg font-semibold text-slate-900 dark:text-slate-100 mt-1 block">
                {usdValuePerUnit ? `$${formatRateValue(usdValuePerUnit)}` : '—'}
              </span>
            </div>
            <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800">
              <span className="text-xs text-slate-500 dark:text-slate-400 block">
                Units per 1 USD
              </span>
              <span className="font-mono text-lg font-semibold text-slate-900 dark:text-slate-100 mt-1 block">
                {unitsPerUsd ? `${formatRateValue(unitsPerUsd)} ${inst.code}` : '—'}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs border-y border-slate-200 dark:border-slate-800 py-3.5">
            <div>
              <span className="text-slate-500 dark:text-slate-400 block">24h Change</span>
              <span
                className={`font-mono font-semibold mt-0.5 block ${
                  typeof meta?.change24hPct === 'number'
                    ? meta.change24hPct >= 0
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-red-600 dark:text-red-400'
                    : 'text-slate-700 dark:text-slate-300'
                }`}
              >
                {typeof meta?.change24hPct === 'number'
                  ? `${meta.change24hPct >= 0 ? '+' : ''}${meta.change24hPct.toFixed(2)}%`
                  : 'Spot Ref'}
              </span>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400 block">24h High (USD)</span>
              <span className="font-mono font-medium text-slate-900 dark:text-slate-100 mt-0.5 block">
                {meta?.high24hUsd ? `$${formatRateValue(meta.high24hUsd)}` : '—'}
              </span>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400 block">24h Low (USD)</span>
              <span className="font-mono font-medium text-slate-900 dark:text-slate-100 mt-0.5 block">
                {meta?.low24hUsd ? `$${formatRateValue(meta.low24hUsd)}` : '—'}
              </span>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400 block">Market Cap</span>
              <span className="font-mono font-medium text-slate-900 dark:text-slate-100 mt-0.5 block">
                {meta?.marketCapUsd
                  ? `$${formatInstrumentAmount(meta.marketCapUsd, 'USD', true)}`
                  : '—'}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                onSetFrom(inst.code);
                onClose();
              }}
              className="px-3.5 py-2 text-xs font-medium rounded-lg bg-teal-700 hover:bg-teal-800 text-white transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <ArrowRightLeft className="w-3.5 h-3.5" />
              Set as From
            </button>
            <button
              type="button"
              onClick={() => {
                onSetTo(inst.code);
                onClose();
              }}
              className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              Set as To
            </button>
            <button
              type="button"
              onClick={() => {
                onTradeInstrument(inst.code);
                onClose();
              }}
              className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <TrendingUp className="w-3.5 h-3.5" />
              Trade in Desk
            </button>
            <button
              type="button"
              onClick={() => onTogglePin(inst.code)}
              className={`px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                isPinned
                  ? 'border-teal-600/40 bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300'
                  : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Pin className="w-3.5 h-3.5" />
              {isPinned ? 'Pinned to Board' : 'Pin to Board'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
