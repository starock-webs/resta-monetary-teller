import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  FeedConnectionStatus,
  HistoricalSeries,
  MarketSnapshot,
  RefreshIntervalSetting,
} from '../types/rmt';

const SNAPSHOT_STORAGE_KEY = 'rmt_last_market_snapshot_v1';
const REFRESH_SETTING_KEY = 'rmt_refresh_interval_v1';

function loadPersistedSnapshot(): MarketSnapshot | null {
  try {
    const raw = localStorage.getItem(SNAPSHOT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as MarketSnapshot;
    if (parsed && parsed.ratesPerUsd && typeof parsed.timestamp === 'number') {
      return { ...parsed, isFromCache: true };
    }
    return null;
  } catch {
    return null;
  }
}

function loadRefreshSetting(): RefreshIntervalSetting {
  try {
    const val = localStorage.getItem(REFRESH_SETTING_KEY);
    if (val === '15' || val === '30' || val === '60' || val === 'MANUAL') {
      return val;
    }
  } catch {
    // ignore
  }
  return '30';
}

export function useMarketRepository() {
  const initialCached = useRef<MarketSnapshot | null>(loadPersistedSnapshot());
  const [snapshot, setSnapshot] = useState<MarketSnapshot | null>(initialCached.current);
  const [status, setStatus] = useState<FeedConnectionStatus>(
    initialCached.current ? 'CACHED' : 'SYNCING'
  );
  const [refreshInterval, setRefreshIntervalState] = useState<RefreshIntervalSetting>(
    loadRefreshSetting
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [secondsToNextRefresh, setSecondsToNextRefresh] = useState<number | null>(null);

  const isFetchingRef = useRef(false);

  const setRefreshInterval = useCallback((setting: RefreshIntervalSetting) => {
    setRefreshIntervalState(setting);
    try {
      localStorage.setItem(REFRESH_SETTING_KEY, setting);
    } catch {
      // ignore
    }
  }, []);

  const fetchSnapshot = useCallback(async (force = false) => {
    if (isFetchingRef.current) return;
    isFetchingRef.current = true;
    setStatus('SYNCING');
    setErrorMessage(null);

    try {
      const res = await fetch(`/api/market/snapshot${force ? '?force=1' : ''}`);
      if (!res.ok) {
        throw new Error(`Feed HTTP ${res.status}`);
      }
      const data = (await res.json()) as MarketSnapshot;
      const normalized: MarketSnapshot = {
        ...data,
        isFromCache: false,
      };
      setSnapshot(normalized);

      const healthyFeeds = normalized.feeds.filter((f) => f.status !== 'error').length;
      setStatus(healthyFeeds > 0 ? 'LIVE' : 'CACHED');

      try {
        localStorage.setItem(SNAPSHOT_STORAGE_KEY, JSON.stringify(normalized));
      } catch {
        // ignore quota errors
      }
    } catch (err) {
      const fallback = loadPersistedSnapshot();
      if (fallback) {
        setSnapshot(fallback);
        setStatus(typeof navigator !== 'undefined' && !navigator.onLine ? 'OFFLINE' : 'CACHED');
      } else {
        setStatus('OFFLINE');
      }
      setErrorMessage(err instanceof Error ? err.message : 'Unable to reach market feeds');
    } finally {
      isFetchingRef.current = false;
    }
  }, []);

  const fetchHistory = useCallback(
    async (base: string, quote: string, days: number): Promise<HistoricalSeries | null> => {
      try {
        const res = await fetch(
          `/api/market/history?base=${encodeURIComponent(base)}&quote=${encodeURIComponent(
            quote
          )}&days=${days}`
        );
        if (!res.ok) return null;
        return (await res.json()) as HistoricalSeries;
      } catch {
        return null;
      }
    },
    []
  );

  // Initial fetch + online/offline listeners
  useEffect(() => {
    fetchSnapshot(false);

    const handleOnline = () => fetchSnapshot(true);
    const handleOffline = () => {
      setStatus((prev) => (prev === 'LIVE' ? 'CACHED' : 'OFFLINE'));
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [fetchSnapshot]);

  // Auto-refresh interval & countdown
  useEffect(() => {
    if (refreshInterval === 'MANUAL') {
      setSecondsToNextRefresh(null);
      return;
    }
    const intervalSec = Number(refreshInterval);
    let remaining = intervalSec;
    setSecondsToNextRefresh(remaining);

    const ticker = window.setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        remaining = intervalSec;
        fetchSnapshot(false);
      }
      setSecondsToNextRefresh(remaining);
    }, 1000);

    return () => window.clearInterval(ticker);
  }, [refreshInterval, fetchSnapshot]);

  return {
    snapshot,
    status,
    errorMessage,
    refreshInterval,
    setRefreshInterval,
    secondsToNextRefresh,
    refreshNow: () => fetchSnapshot(true),
    fetchHistory,
  };
}
