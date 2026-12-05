import { useCallback, useEffect, useState } from 'react';
import { DEFAULT_PINNED_QUOTES } from '../data/instrumentCatalog';
import type {
  PaymentMethodType,
  PayoutRailId,
  RemittanceTransfer,
  SavedBeneficiary,
  SavedPaymentMethod,
  SettlementReceipt,
  TradingAccount,
  TradingDeskType,
  TransferPurpose,
} from '../types/rmt';

const GUEST_STORAGE_KEYS = {
  PINNED: 'rmt_pinned_quotes_v1',
  BENEFICIARIES: 'rmt_beneficiaries_v1',
};

function readGuestJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function useRmtStore(options: {
  isAuthenticated: boolean;
  authFetch: (url: string, init?: RequestInit) => Promise<Response>;
}) {
  const { isAuthenticated, authFetch } = options;

  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [pinnedQuotes, setPinnedQuotes] = useState<string[]>(() =>
    readGuestJson(GUEST_STORAGE_KEYS.PINNED, DEFAULT_PINNED_QUOTES)
  );
  const [beneficiaries, setBeneficiaries] = useState<SavedBeneficiary[]>([]);
  const [autoSaveBeneficiary, setAutoSaveBeneficiaryState] = useState<boolean>(true);
  const [transfers, setTransfers] = useState<RemittanceTransfer[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<SavedPaymentMethod[]>([]);
  const [settlements, setSettlements] = useState<SettlementReceipt[]>([]);
  const [tradingAccounts, setTradingAccounts] = useState<TradingAccount[]>([]);
  const [activeTradingAccountId, setActiveTradingAccountIdState] = useState<string>('');

  const applyWorkspacePayload = useCallback((data: any) => {
    if (Array.isArray(data.pinnedQuotes)) setPinnedQuotes(data.pinnedQuotes);
    if (typeof data.autoSaveBeneficiary === 'boolean') {
      setAutoSaveBeneficiaryState(data.autoSaveBeneficiary);
    }
    if (Array.isArray(data.beneficiaries)) setBeneficiaries(data.beneficiaries);
    if (Array.isArray(data.paymentMethods)) setPaymentMethods(data.paymentMethods);
    if (Array.isArray(data.transfers)) setTransfers(data.transfers);
    if (Array.isArray(data.settlements)) setSettlements(data.settlements);
    if (Array.isArray(data.tradingAccounts)) setTradingAccounts(data.tradingAccounts);
    if (typeof data.activeTradingAccountId === 'string') {
      setActiveTradingAccountIdState(data.activeTradingAccountId);
    }
  }, []);

  const loadWorkspace = useCallback(async () => {
    if (!isAuthenticated) return;
    setWorkspaceLoading(true);
    try {
      const res = await authFetch('/api/rmt/workspace');
      if (res.ok) {
        const data = await res.json();
        applyWorkspacePayload(data);
      }
    } finally {
      setWorkspaceLoading(false);
    }
  }, [isAuthenticated, authFetch, applyWorkspacePayload]);

  useEffect(() => {
    if (isAuthenticated) {
      loadWorkspace();
    } else {
      setBeneficiaries([]);
      setTransfers([]);
      setPaymentMethods([]);
      setSettlements([]);
      setTradingAccounts([]);
      setActiveTradingAccountIdState('');
      setPinnedQuotes(readGuestJson(GUEST_STORAGE_KEYS.PINNED, DEFAULT_PINNED_QUOTES));
    }
  }, [isAuthenticated, loadWorkspace]);

  const togglePinnedQuote = useCallback(
    async (code: string) => {
      const next = pinnedQuotes.includes(code)
        ? pinnedQuotes.filter((c) => c !== code)
        : [...pinnedQuotes, code];
      setPinnedQuotes(next);

      if (!isAuthenticated) {
        try {
          localStorage.setItem(GUEST_STORAGE_KEYS.PINNED, JSON.stringify(next));
        } catch {
          // ignore
        }
        return;
      }

      await authFetch('/api/rmt/preferences', {
        method: 'PUT',
        body: JSON.stringify({ pinnedQuotes: next }),
      });
    },
    [pinnedQuotes, isAuthenticated, authFetch]
  );

  const setAutoSaveBeneficiary = useCallback(
    async (val: boolean) => {
      setAutoSaveBeneficiaryState(val);
      if (!isAuthenticated) return;
      await authFetch('/api/rmt/preferences', {
        method: 'PUT',
        body: JSON.stringify({ autoSaveBeneficiary: val }),
      });
    },
    [isAuthenticated, authFetch]
  );

  const setActiveTradingAccountId = useCallback(
    async (id: string) => {
      setActiveTradingAccountIdState(id);
      if (!isAuthenticated) return;
      await authFetch('/api/rmt/preferences', {
        method: 'PUT',
        body: JSON.stringify({ activeTradingAccountId: id }),
      });
    },
    [isAuthenticated, authFetch]
  );

  const removeBeneficiary = useCallback(
    async (id: string) => {
      setBeneficiaries((prev) => prev.filter((b) => b.id !== id));
      await authFetch(`/api/rmt/beneficiaries/${id}`, { method: 'DELETE' });
    },
    [authFetch]
  );

  const createRemittance = useCallback(
    async (payload: {
      beneficiaryName: string;
      beneficiaryRef: string;
      beneficiaryCountry: string;
      destinationCurrency: string;
      sourceAmountUsd: number;
      rail: PayoutRailId;
      purpose: TransferPurpose;
      fundingKind: 'PAYMENT_METHOD' | 'TRADING_ACCOUNT';
      fundingId: string;
    }): Promise<{ ok: boolean; error?: string; transfer?: RemittanceTransfer }> => {
      const res = await authFetch('/api/rmt/remittances', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        return { ok: false, error: data?.error || 'Transfer failed.' };
      }
      await loadWorkspace();
      return { ok: true, transfer: data.transfer };
    },
    [authFetch, loadWorkspace]
  );

  const advanceTransferStep = useCallback(
    async (id: string) => {
      const res = await authFetch(`/api/rmt/remittances/${id}/advance`, {
        method: 'PATCH',
      });
      if (res.ok) {
        const data = await res.json();
        setTransfers((prev) =>
          prev.map((t) => (t.id === id ? { ...t, step: data.step } : t))
        );
      }
    },
    [authFetch]
  );

  const addPaymentMethod = useCallback(
    async (input: {
      type: PaymentMethodType;
      label: string;
      holderName: string;
      rawIdentifier: string;
      expiry?: string;
    }): Promise<SavedPaymentMethod | null> => {
      const res = await authFetch('/api/rmt/payment-methods', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      if (!res.ok) return null;
      const data = await res.json();
      await loadWorkspace();
      return data.paymentMethod || null;
    },
    [authFetch, loadWorkspace]
  );

  const setDefaultPaymentMethod = useCallback(
    async (id: string) => {
      await authFetch(`/api/rmt/payment-methods/${id}/default`, { method: 'PATCH' });
      await loadWorkspace();
    },
    [authFetch, loadWorkspace]
  );

  const removePaymentMethod = useCallback(
    async (id: string) => {
      await authFetch(`/api/rmt/payment-methods/${id}`, { method: 'DELETE' });
      await loadWorkspace();
    },
    [authFetch, loadWorkspace]
  );

  const depositToTradingAccount = useCallback(
    async (
      paymentMethodId: string,
      tradingAccountId: string,
      amountUsd: number
    ): Promise<{ ok: boolean; receipt?: SettlementReceipt; error?: string }> => {
      const res = await authFetch('/api/rmt/settlements/deposit', {
        method: 'POST',
        body: JSON.stringify({ paymentMethodId, tradingAccountId, amountUsd }),
      });
      const data = await res.json();
      if (!res.ok) {
        return { ok: false, error: data?.error || 'Deposit failed.' };
      }
      await loadWorkspace();
      return { ok: true, receipt: data.receipt };
    },
    [authFetch, loadWorkspace]
  );

  const createTradingAccount = useCallback(
    async (name: string, deskType: TradingDeskType, startingEquityUsd: number) => {
      const res = await authFetch('/api/rmt/trading/accounts', {
        method: 'POST',
        body: JSON.stringify({ name, deskType, startingEquityUsd }),
      });
      if (res.ok) {
        await loadWorkspace();
      }
    },
    [authFetch, loadWorkspace]
  );

  const resetTradingAccount = useCallback(
    async (accountId: string) => {
      const res = await authFetch(`/api/rmt/trading/accounts/${accountId}/reset`, {
        method: 'POST',
      });
      if (res.ok) {
        await loadWorkspace();
      }
    },
    [authFetch, loadWorkspace]
  );

  const executePaperOrder = useCallback(
    async (payload: {
      accountId: string;
      side: 'BUY' | 'SELL';
      instrumentCode: string;
      units: number;
    }): Promise<{ ok: boolean; error?: string }> => {
      const res = await authFetch('/api/rmt/trading/orders', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        return { ok: false, error: data?.error || 'Order failed.' };
      }
      await loadWorkspace();
      return { ok: true };
    },
    [authFetch, loadWorkspace]
  );

  const hasGuestLocalData = (() => {
    try {
      const ben = localStorage.getItem(GUEST_STORAGE_KEYS.BENEFICIARIES);
      return Boolean(ben && JSON.parse(ben).length > 0);
    } catch {
      return false;
    }
  })();

  const importGuestLocalData = useCallback(async () => {
    try {
      const guestBeneficiaries = readGuestJson<SavedBeneficiary[]>(
        GUEST_STORAGE_KEYS.BENEFICIARIES,
        []
      );
      const guestPinned = readGuestJson<string[]>(GUEST_STORAGE_KEYS.PINNED, []);
      const res = await authFetch('/api/rmt/import-guest', {
        method: 'POST',
        body: JSON.stringify({
          beneficiaries: guestBeneficiaries,
          pinnedQuotes: guestPinned,
        }),
      });
      if (!res.ok) return { ok: false, error: 'Could not import guest items.' };
      const data = await res.json();
      applyWorkspacePayload(data);
      localStorage.removeItem(GUEST_STORAGE_KEYS.BENEFICIARIES);
      return { ok: true };
    } catch {
      return { ok: false, error: 'Import failed.' };
    }
  }, [authFetch, applyWorkspacePayload]);

  return {
    workspaceLoading,
    pinnedQuotes,
    togglePinnedQuote,
    beneficiaries,
    autoSaveBeneficiary,
    setAutoSaveBeneficiary,
    removeBeneficiary,
    transfers,
    createRemittance,
    advanceTransferStep,
    paymentMethods,
    addPaymentMethod,
    setDefaultPaymentMethod,
    removePaymentMethod,
    settlements,
    depositToTradingAccount,
    tradingAccounts,
    activeTradingAccountId,
    setActiveTradingAccountId,
    createTradingAccount,
    resetTradingAccount,
    executePaperOrder,
    hasGuestLocalData,
    importGuestLocalData,
  };
}
