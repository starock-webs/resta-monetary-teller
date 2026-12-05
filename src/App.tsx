import React, { useEffect, useMemo, useRef, useState } from 'react';
import { LogIn, LogOut, Moon, RefreshCw, Search, ShieldAlert, Sun, X } from 'lucide-react';
import { INSTRUMENT_CATALOG } from './data/instrumentCatalog';
import { useAuthSession } from './hooks/useAuthSession';
import { useMarketRepository } from './hooks/useMarketRepository';
import { useRmtStore } from './hooks/useRmtStore';
import type { RefreshIntervalSetting } from './types/rmt';
import { formatRateValue, getUsdPricePerUnit } from './utils/formatters';
import { AccountView } from './components/AccountView';
import { AdminView } from './components/AdminView';
import { AuthGateView } from './components/AuthGateView';
import { ConverterView } from './components/ConverterView';
import { InstrumentInspectorModal } from './components/InstrumentInspectorModal';
import { RemittanceView } from './components/RemittanceView';
import { SettlementView } from './components/SettlementView';
import { TradingDeskView } from './components/TradingDeskView';

type AppTab = 'CONVERTER' | 'REMITTANCE' | 'SETTLEMENT' | 'TRADING' | 'ACCOUNT' | 'ADMIN';

const TAB_TITLES: Record<AppTab, string> = {
  CONVERTER: 'Currency Converter',
  REMITTANCE: 'Remittance Desk',
  SETTLEMENT: 'Settlement Rails',
  TRADING: 'Paper Trading Desk',
  ACCOUNT: 'Account Management',
  ADMIN: 'Admin Console',
};

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('CONVERTER');
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('rmt_theme_dark') === 'true';
    } catch {
      return false;
    }
  });

  // Converter & Trading pair state
  const [fromCode, setFromCode] = useState<string>('USD');
  const [toCode, setToCode] = useState<string>('EUR');
  const [tradingCode, setTradingCode] = useState<string>('EUR');
  const [inspectCode, setInspectCode] = useState<string | null>(null);

  // Global Instant Search state
  const [globalQuery, setGlobalQuery] = useState<string>('');
  const [searchFocused, setSearchFocused] = useState<boolean>(false);
  const [feedDetailsOpen, setFeedDetailsOpen] = useState<boolean>(false);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);

  const auth = useAuthSession();
  const market = useMarketRepository();
  const store = useRmtStore({
    isAuthenticated: auth.isAuthenticated,
    authFetch: auth.authFetch,
  });

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem('rmt_theme_dark', String(darkMode));
    } catch {
      // ignore
    }
  }, [darkMode]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const navItems = useMemo(() => {
    const base: Array<{ id: AppTab; label: string }> = [
      { id: 'CONVERTER', label: 'Converter' },
      { id: 'REMITTANCE', label: 'Remittance' },
      { id: 'SETTLEMENT', label: 'Settlement' },
      { id: 'TRADING', label: 'Trading Desk' },
      { id: 'ACCOUNT', label: auth.isAuthenticated ? 'Account' : 'Sign In' },
    ];
    if (auth.user?.role === 'ADMIN') {
      base.push({ id: 'ADMIN', label: 'Admin' });
    }
    return base;
  }, [auth.isAuthenticated, auth.user?.role]);

  const searchResults = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    if (!q) return INSTRUMENT_CATALOG.slice(0, 8);
    return INSTRUMENT_CATALOG.filter(
      (item) =>
        item.code.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q) ||
        item.regionOrUnit.toLowerCase().includes(q)
    ).slice(0, 12);
  }, [globalQuery]);

  const rates = market.snapshot?.ratesPerUsd || { USD: 1 };
  const healthyCount = market.snapshot?.feeds.filter((f) => f.status !== 'error').length || 0;
  const totalFeeds = market.snapshot?.feeds.length || 4;

  const statusTone =
    market.status === 'LIVE'
      ? 'text-emerald-700 dark:text-emerald-400'
      : market.status === 'SYNCING'
      ? 'text-teal-700 dark:text-teal-400'
      : market.status === 'CACHED'
      ? 'text-amber-700 dark:text-amber-400'
      : 'text-red-600 dark:text-red-400';

  const dotColor =
    market.status === 'LIVE'
      ? 'bg-emerald-500'
      : market.status === 'SYNCING'
      ? 'bg-teal-500 animate-pulse'
      : market.status === 'CACHED'
      ? 'bg-amber-500'
      : 'bg-red-500';

  const renderProtectedOrAuth = (tab: Exclude<AppTab, 'CONVERTER'>) => {
    if (auth.initializing) {
      return (
        <div className="py-16 text-center text-sm text-slate-500 dark:text-slate-400">
          Checking session...
        </div>
      );
    }

    if (!auth.isAuthenticated || !auth.user) {
      return (
        <AuthGateView
          featureTitle={tab === 'ACCOUNT' ? undefined : TAB_TITLES[tab]}
          hasUsers={auth.hasUsers}
          blockedNotice={auth.blockedNotice}
          onDismissBlocked={auth.clearBlockedNotice}
          onLogin={auth.loginWithPassword}
          onRegister={auth.registerWithPassword}
          onGoogleSignIn={auth.signInWithGoogle}
        />
      );
    }

    if (tab === 'REMITTANCE') {
      return (
        <RemittanceView
          snapshot={market.snapshot}
          beneficiaries={store.beneficiaries}
          autoSaveBeneficiary={store.autoSaveBeneficiary}
          onToggleAutoSave={store.setAutoSaveBeneficiary}
          onRemoveBeneficiary={store.removeBeneficiary}
          transfers={store.transfers}
          onCreateRemittance={store.createRemittance}
          onAdvanceTransferStep={store.advanceTransferStep}
          paymentMethods={store.paymentMethods}
          tradingAccounts={store.tradingAccounts}
        />
      );
    }

    if (tab === 'SETTLEMENT') {
      return (
        <SettlementView
          paymentMethods={store.paymentMethods}
          onAddPaymentMethod={store.addPaymentMethod}
          onSetDefaultPaymentMethod={store.setDefaultPaymentMethod}
          onRemovePaymentMethod={store.removePaymentMethod}
          tradingAccounts={store.tradingAccounts}
          activeTradingAccountId={store.activeTradingAccountId}
          settlements={store.settlements}
          onDepositToTradingAccount={store.depositToTradingAccount}
        />
      );
    }

    if (tab === 'TRADING') {
      return (
        <TradingDeskView
          snapshot={market.snapshot}
          tradingAccounts={store.tradingAccounts}
          activeAccountId={store.activeTradingAccountId}
          onSelectAccount={store.setActiveTradingAccountId}
          onCreateAccount={store.createTradingAccount}
          onResetAccount={store.resetTradingAccount}
          onExecuteOrder={store.executePaperOrder}
          selectedInstrumentCode={tradingCode}
          onSelectInstrumentCode={setTradingCode}
          fetchHistory={market.fetchHistory}
        />
      );
    }

    if (tab === 'ACCOUNT') {
      return (
        <AccountView
          user={auth.user}
          authFetch={auth.authFetch}
          onUserUpdated={auth.setUser}
          onAccountDeactivated={() => {
            auth.clearSession();
            setActiveTab('CONVERTER');
          }}
          onLogout={async () => {
            await auth.logout();
            setActiveTab('CONVERTER');
          }}
          hasGuestLocalData={store.hasGuestLocalData}
          onImportGuestLocalData={store.importGuestLocalData}
        />
      );
    }

    if (tab === 'ADMIN') {
      if (auth.user.role !== 'ADMIN') {
        return (
          <div className="max-w-md mx-auto my-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 text-center space-y-2">
            <ShieldAlert className="w-7 h-7 text-red-600 mx-auto" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Administrator Access Required
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Your account role does not permit access to the platform administration console.
            </p>
          </div>
        );
      }

      return <AdminView currentUser={auth.user} authFetch={auth.authFetch} />;
    }

    return null;
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Strict 3-Zone Top Header */}
      <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
          {/* Zone 1: Single-element Brand Wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('CONVERTER');
            }}
            className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0"
          >
            Resta Monetary Teller
          </a>

          {/* Zone 2: Single-line Navigation Links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {navItems.map((nav) => {
              const active = activeTab === nav.id;
              return (
                <button
                  key={nav.id}
                  type="button"
                  onClick={() => setActiveTab(nav.id)}
                  className={`py-5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-teal-700 dark:border-teal-400 text-slate-900 dark:text-slate-100'
                      : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {nav.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary Auth Action */}
          <div className="flex items-center shrink-0">
            {auth.isAuthenticated && auth.user ? (
              <button
                type="button"
                onClick={async () => {
                  await auth.logout();
                  setActiveTab('CONVERTER');
                }}
                className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setActiveTab('ACCOUNT')}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5" />
                Sign In
              </button>
            )}
          </div>
        </div>

        {/* Mobile Tab Row */}
        <div className="md:hidden border-t border-slate-200 dark:border-slate-800 px-4 flex items-center gap-4 overflow-x-auto">
          {navItems.map((nav) => {
            const active = activeTab === nav.id;
            return (
              <button
                key={nav.id}
                type="button"
                onClick={() => setActiveTab(nav.id)}
                className={`py-2.5 text-xs font-medium border-b-2 whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-teal-700 dark:border-teal-400 text-slate-900 dark:text-slate-100'
                    : 'border-transparent text-slate-500 dark:text-slate-400'
                }`}
              >
                {nav.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Workspace Control Bar: Global 122-Instrument Search + Live Feed Status + Sync + Refresh + Theme */}
      <div className="bg-white/70 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-4">
          {/* Global Instant Search */}
          <div ref={searchBoxRef} className="relative flex-1 min-w-[260px] max-w-lg">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={globalQuery}
              onFocus={() => setSearchFocused(true)}
              onChange={(e) => {
                setGlobalQuery(e.target.value);
                setSearchFocused(true);
              }}
              placeholder="Search 122 instruments (fiat, metals, crypto)..."
              className="w-full pl-9 pr-8 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600/40"
            />
            {globalQuery && (
              <button
                type="button"
                onClick={() => setGlobalQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}

            {/* Instant Search Dropdown with 1-tap From / To / Inspect */}
            {searchFocused && (
              <div className="absolute left-0 right-0 mt-1.5 z-40 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl overflow-hidden max-h-96 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
                {searchResults.length === 0 ? (
                  <div className="p-4 text-center text-xs text-slate-500">
                    No instruments match "{globalQuery}".
                  </div>
                ) : (
                  searchResults.map((item) => {
                    const usdPrice = getUsdPricePerUnit(item.code, rates);
                    return (
                      <div
                        key={item.code}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-bold text-slate-900 dark:text-slate-100">
                              {item.code}
                            </span>
                            <span className="text-xs font-medium text-slate-700 dark:text-slate-300 truncate">
                              {item.name}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {item.regionOrUnit} ·{' '}
                            <span className="font-mono">
                              {usdPrice ? `$${formatRateValue(usdPrice)}` : '—'}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setFromCode(item.code);
                              setActiveTab('CONVERTER');
                              setSearchFocused(false);
                            }}
                            className="px-2 py-1 text-[11px] font-medium rounded border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            From
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setToCode(item.code);
                              setActiveTab('CONVERTER');
                              setSearchFocused(false);
                            }}
                            className="px-2 py-1 text-[11px] font-medium rounded border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            To
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setInspectCode(item.code);
                              setSearchFocused(false);
                            }}
                            className="px-2 py-1 text-[11px] font-medium rounded bg-teal-700 text-white hover:bg-teal-800"
                          >
                            Inspect
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>

          {/* Live Feed Status + Sync + Auto-Refresh + Theme */}
          <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-xs">
            <div className="relative">
              <button
                type="button"
                onClick={() => setFeedDetailsOpen((prev) => !prev)}
                className="flex items-center gap-2 text-left hover:opacity-80 transition-opacity"
              >
                <span className={`w-2 h-2 rounded-full ${dotColor}`} />
                <span className={`font-mono font-semibold ${statusTone}`}>{market.status}</span>
                <span className="text-slate-500 dark:text-slate-400">
                  · {healthyCount}/{totalFeeds} feeds
                  {market.snapshot?.timestamp
                    ? ` · ${new Date(market.snapshot.timestamp).toLocaleTimeString()}`
                    : ''}
                </span>
              </button>

              {feedDetailsOpen && market.snapshot && (
                <div className="absolute right-0 mt-2 w-72 z-40 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl p-4 space-y-2.5">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      Aggregated Feed Health
                    </span>
                    <button
                      type="button"
                      onClick={() => setFeedDetailsOpen(false)}
                      className="text-slate-400 hover:text-slate-700"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {market.snapshot.feeds.map((f) => (
                    <div key={f.id} className="flex items-center justify-between text-xs">
                      <span className="text-slate-700 dark:text-slate-300">{f.label}</span>
                      <span
                        className={`font-mono ${
                          f.status === 'ok'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : f.status === 'fallback'
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {f.status.toUpperCase()} ({f.count})
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => market.refreshNow()}
              className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${market.status === 'SYNCING' ? 'animate-spin' : ''}`}
              />
              Sync Quotes
            </button>

            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 dark:text-slate-400">Refresh:</span>
              <select
                value={market.refreshInterval}
                onChange={(e) =>
                  market.setRefreshInterval(e.target.value as RefreshIntervalSetting)
                }
                aria-label="Auto refresh cadence"
                className="px-2 py-1 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-xs text-slate-800 dark:text-slate-200"
              >
                <option value="15">15s</option>
                <option value="30">30s</option>
                <option value="60">60s</option>
                <option value="MANUAL">Manual</option>
              </select>
              {market.secondsToNextRefresh !== null && (
                <span className="font-mono text-[11px] text-slate-400 w-7">
                  {market.secondsToNextRefresh}s
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => setDarkMode((prev) => !prev)}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              aria-label="Toggle color theme"
              title="Toggle Light / Dark theme"
            >
              {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Main Content Viewport */}
      <main className="flex-1 max-w-[1400px] w-full mx-auto px-4 sm:px-6 py-6">
        {activeTab === 'CONVERTER' ? (
          <ConverterView
            snapshot={market.snapshot}
            fromCode={fromCode}
            toCode={toCode}
            onFromCodeChange={setFromCode}
            onToCodeChange={setToCode}
            pinnedQuotes={store.pinnedQuotes}
            onTogglePinnedQuote={store.togglePinnedQuote}
            onInspectInstrument={(code) => setInspectCode(code)}
            fetchHistory={market.fetchHistory}
          />
        ) : (
          renderProtectedOrAuth(activeTab)
        )}
      </main>

      {/* Instrument Inspector Modal */}
      <InstrumentInspectorModal
        code={inspectCode}
        snapshot={market.snapshot}
        isPinned={inspectCode ? store.pinnedQuotes.includes(inspectCode) : false}
        onClose={() => setInspectCode(null)}
        onSetFrom={(code) => {
          setFromCode(code);
          setActiveTab('CONVERTER');
        }}
        onSetTo={(code) => {
          setToCode(code);
          setActiveTab('CONVERTER');
        }}
        onTogglePin={store.togglePinnedQuote}
        onTradeInstrument={(code) => {
          if (code !== 'USD') setTradingCode(code);
          setActiveTab('TRADING');
        }}
      />
    </div>
  );
}
