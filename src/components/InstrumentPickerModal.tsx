import React, { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { INSTRUMENT_CATALOG } from '../data/instrumentCatalog';
import type { AssetCategory, Instrument } from '../types/rmt';
import { formatRateValue, getUsdPricePerUnit } from '../utils/formatters';

interface InstrumentPickerModalProps {
  open: boolean;
  title: string;
  selectedCode?: string;
  ratesPerUsd: Record<string, number>;
  allowedCategories?: AssetCategory[];
  onSelect: (instrument: Instrument) => void;
  onClose: () => void;
}

export const InstrumentPickerModal: React.FC<InstrumentPickerModalProps> = ({
  open,
  title,
  selectedCode,
  ratesPerUsd,
  allowedCategories,
  onSelect,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | AssetCategory>('ALL');

  const baseList = useMemo(() => {
    if (!allowedCategories) return INSTRUMENT_CATALOG;
    return INSTRUMENT_CATALOG.filter((i) => allowedCategories.includes(i.category));
  }, [allowedCategories]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return baseList.filter((item) => {
      if (categoryFilter !== 'ALL' && item.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        item.code.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q) ||
        item.regionOrUnit.toLowerCase().includes(q)
      );
    });
  }, [baseList, categoryFilter, query]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4">
      <div className="w-full max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl overflow-hidden flex flex-col max-h-[82vh]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {baseList.length} instruments available
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label="Close instrument picker"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search code, currency, metal, or crypto..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600/40"
            />
          </div>

          {!allowedCategories && (
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg">
              {(
                [
                  { id: 'ALL', label: 'All (122)' },
                  { id: 'FIAT_MAJOR', label: 'Major Fiat' },
                  { id: 'FIAT_GLOBAL', label: 'Global Fiat' },
                  { id: 'METAL', label: 'Metals' },
                  { id: 'CRYPTO', label: 'Crypto' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCategoryFilter(tab.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    categoryFilter === tab.id
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">
              No matching instruments found.
            </div>
          ) : (
            filtered.map((item) => {
              const usdPrice = getUsdPricePerUnit(item.code, ratesPerUsd);
              const isSelected = selectedCode === item.code;
              return (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => {
                    onSelect(item);
                    onClose();
                  }}
                  className={`w-full flex items-center justify-between px-5 py-3 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/60 ${
                    isSelected ? 'bg-teal-50/60 dark:bg-teal-950/30' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {item.code}
                      </span>
                      <span className="text-sm text-slate-700 dark:text-slate-300 truncate">
                        {item.name}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {item.regionOrUnit} · {item.symbol}
                    </div>
                  </div>
                  <div className="text-right shrink-0 ml-4">
                    <div className="font-mono text-xs font-medium text-slate-900 dark:text-slate-100">
                      {usdPrice ? `$${formatRateValue(usdPrice)}` : '—'}
                    </div>
                    <div className="text-[11px] text-slate-400">per 1 {item.code}</div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
