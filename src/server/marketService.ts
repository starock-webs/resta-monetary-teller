export interface FeedHealth {
  id: 'fawaz' | 'frankfurter' | 'coinbase' | 'coingecko';
  label: string;
  status: 'ok' | 'fallback' | 'error';
  count: number;
  latencyMs: number;
}

export interface MarketMeta {
  change24hPct?: number;
  high24hUsd?: number;
  low24hUsd?: number;
  marketCapUsd?: number;
  sparkline7dUsd?: number[];
  sourceFeed: string;
}

export interface CachedSnapshot {
  timestamp: number;
  base: 'USD';
  ratesPerUsd: Record<string, number>;
  meta: Record<string, MarketMeta>;
  feeds: FeedHealth[];
}

const COINGECKO_ID_TO_CODE: Record<string, string> = {
  bitcoin: 'BTC',
  ethereum: 'ETH',
  solana: 'SOL',
  binancecoin: 'BNB',
  ripple: 'XRP',
  cardano: 'ADA',
  dogecoin: 'DOGE',
  litecoin: 'LTC',
  'avalanche-2': 'AVAX',
  chainlink: 'LINK',
  polkadot: 'DOT',
  tron: 'TRX',
  'pax-gold': 'XAU',
};

export const CODE_TO_COINGECKO_ID: Record<string, string> = Object.fromEntries(
  Object.entries(COINGECKO_ID_TO_CODE).map(([id, code]) => [code, id])
);

export const ECB_CODES = new Set([
  'USD', 'EUR', 'GBP', 'JPY', 'CHF', 'CAD', 'AUD', 'NZD', 'CNY', 'HKD',
  'SGD', 'SEK', 'NOK', 'DKK', 'PLN', 'CZK', 'HUF', 'RON', 'BGN', 'TRY',
  'ILS', 'INR', 'IDR', 'KRW', 'MYR', 'PHP', 'THB', 'ZAR', 'BRL', 'MXN', 'ISK',
]);

let snapshotCache: CachedSnapshot | null = null;
let coingeckoLastData: { timestamp: number; data: any[] } | null = null;
const historyCache = new Map<string, { timestamp: number; payload: any }>();

export async function fetchJsonWithTimeout(url: string, timeoutMs = 6500): Promise<any> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'RestaMonetaryTeller/1.0',
      },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function fetchFawazFeed(): Promise<{
  rates: Record<string, number>;
  health: FeedHealth;
}> {
  const start = Date.now();
  try {
    const data = await fetchJsonWithTimeout(
      'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json'
    );
    const usdMap = data?.usd || {};
    const rates: Record<string, number> = { USD: 1 };
    for (const [k, v] of Object.entries(usdMap)) {
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
        rates[k.toUpperCase()] = v;
      }
    }
    return {
      rates,
      health: {
        id: 'fawaz',
        label: 'Fawaz Currency CDN',
        status: 'ok',
        count: Object.keys(rates).length,
        latencyMs: Date.now() - start,
      },
    };
  } catch {
    try {
      const data = await fetchJsonWithTimeout(
        'https://latest.currency-api.pages.dev/v1/currencies/usd.json'
      );
      const usdMap = data?.usd || {};
      const rates: Record<string, number> = { USD: 1 };
      for (const [k, v] of Object.entries(usdMap)) {
        if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
          rates[k.toUpperCase()] = v;
        }
      }
      return {
        rates,
        health: {
          id: 'fawaz',
          label: 'Fawaz Currency Pages',
          status: 'fallback',
          count: Object.keys(rates).length,
          latencyMs: Date.now() - start,
        },
      };
    } catch {
      return {
        rates: {},
        health: {
          id: 'fawaz',
          label: 'Fawaz Currency API',
          status: 'error',
          count: 0,
          latencyMs: Date.now() - start,
        },
      };
    }
  }
}

async function fetchFrankfurterFeed(): Promise<{
  rates: Record<string, number>;
  health: FeedHealth;
}> {
  const start = Date.now();
  try {
    const data = await fetchJsonWithTimeout('https://api.frankfurter.app/latest?from=USD');
    const raw = data?.rates || {};
    const rates: Record<string, number> = { USD: 1 };
    for (const [k, v] of Object.entries(raw)) {
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
        rates[k.toUpperCase()] = v;
      }
    }
    return {
      rates,
      health: {
        id: 'frankfurter',
        label: 'Frankfurter ECB',
        status: 'ok',
        count: Object.keys(rates).length,
        latencyMs: Date.now() - start,
      },
    };
  } catch {
    return {
      rates: {},
      health: {
        id: 'frankfurter',
        label: 'Frankfurter ECB',
        status: 'error',
        count: 0,
        latencyMs: Date.now() - start,
      },
    };
  }
}

async function fetchCoinbaseFeed(): Promise<{
  rates: Record<string, number>;
  health: FeedHealth;
}> {
  const start = Date.now();
  try {
    const data = await fetchJsonWithTimeout('https://api.coinbase.com/v2/exchange-rates?currency=USD');
    const raw = data?.data?.rates || {};
    const rates: Record<string, number> = {};
    for (const [k, v] of Object.entries(raw)) {
      const parsed = Number(v);
      if (Number.isFinite(parsed) && parsed > 0) {
        rates[k.toUpperCase()] = parsed;
      }
    }
    return {
      rates,
      health: {
        id: 'coinbase',
        label: 'Coinbase Spot',
        status: 'ok',
        count: Object.keys(rates).length,
        latencyMs: Date.now() - start,
      },
    };
  } catch {
    return {
      rates: {},
      health: {
        id: 'coinbase',
        label: 'Coinbase Spot',
        status: 'error',
        count: 0,
        latencyMs: Date.now() - start,
      },
    };
  }
}

async function fetchCoinGeckoFeed(): Promise<{
  items: any[];
  health: FeedHealth;
}> {
  const start = Date.now();
  if (coingeckoLastData && Date.now() - coingeckoLastData.timestamp < 20000) {
    return {
      items: coingeckoLastData.data,
      health: {
        id: 'coingecko',
        label: 'CoinGecko Markets',
        status: 'ok',
        count: coingeckoLastData.data.length,
        latencyMs: 1,
      },
    };
  }

  try {
    const ids = Object.keys(COINGECKO_ID_TO_CODE).join(',');
    const url = `https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=${ids}&order=market_cap_desc&sparkline=true&price_change_percentage=24h`;
    const data = await fetchJsonWithTimeout(url);
    if (Array.isArray(data) && data.length > 0) {
      coingeckoLastData = { timestamp: Date.now(), data };
      return {
        items: data,
        health: {
          id: 'coingecko',
          label: 'CoinGecko Markets',
          status: 'ok',
          count: data.length,
          latencyMs: Date.now() - start,
        },
      };
    }
    throw new Error('Empty CoinGecko payload');
  } catch {
    if (coingeckoLastData) {
      return {
        items: coingeckoLastData.data,
        health: {
          id: 'coingecko',
          label: 'CoinGecko Markets',
          status: 'fallback',
          count: coingeckoLastData.data.length,
          latencyMs: Date.now() - start,
        },
      };
    }
    return {
      items: [],
      health: {
        id: 'coingecko',
        label: 'CoinGecko Markets',
        status: 'error',
        count: 0,
        latencyMs: Date.now() - start,
      },
    };
  }
}

export async function buildAggregatedSnapshot(force = false): Promise<CachedSnapshot> {
  if (!force && snapshotCache && Date.now() - snapshotCache.timestamp < 10000) {
    return snapshotCache;
  }

  const [fawaz, frankfurter, coinbase, coingecko] = await Promise.all([
    fetchFawazFeed(),
    fetchFrankfurterFeed(),
    fetchCoinbaseFeed(),
    fetchCoinGeckoFeed(),
  ]);

  const ratesPerUsd: Record<string, number> = { USD: 1 };
  const meta: Record<string, MarketMeta> = {
    USD: { sourceFeed: 'USD Anchor', change24hPct: 0 },
  };

  for (const [code, rate] of Object.entries(coinbase.rates)) {
    ratesPerUsd[code] = rate;
    meta[code] = { sourceFeed: 'Coinbase Spot' };
  }

  for (const [code, rate] of Object.entries(fawaz.rates)) {
    ratesPerUsd[code] = rate;
    meta[code] = { sourceFeed: 'Fawaz Currency API' };
  }

  for (const [code, rate] of Object.entries(frankfurter.rates)) {
    ratesPerUsd[code] = rate;
    meta[code] = { sourceFeed: 'Frankfurter ECB' };
  }

  const cryptoCodes = new Set(['BTC', 'ETH', 'SOL', 'BNB', 'XRP', 'ADA', 'DOGE', 'LTC', 'AVAX', 'LINK', 'DOT', 'TRX']);
  for (const code of cryptoCodes) {
    if (coinbase.rates[code]) {
      ratesPerUsd[code] = coinbase.rates[code];
      meta[code] = { ...meta[code], sourceFeed: 'Coinbase Spot' };
    }
  }

  for (const coin of coingecko.items) {
    const code = COINGECKO_ID_TO_CODE[coin.id];
    if (!code) continue;

    const currentPriceUsd = Number(coin.current_price);
    const sparklineRaw: number[] = Array.isArray(coin.sparkline_in_7d?.price)
      ? coin.sparkline_in_7d.price.filter((n: unknown) => typeof n === 'number' && Number.isFinite(n))
      : [];

    if (code === 'XAU') {
      if (!ratesPerUsd.XAU && currentPriceUsd > 0) {
        ratesPerUsd.XAU = 1 / currentPriceUsd;
      }
      meta.XAU = {
        ...meta.XAU,
        change24hPct: typeof coin.price_change_percentage_24h === 'number' ? coin.price_change_percentage_24h : undefined,
        high24hUsd: typeof coin.high_24h === 'number' ? coin.high_24h : undefined,
        low24hUsd: typeof coin.low_24h === 'number' ? coin.low_24h : undefined,
        marketCapUsd: typeof coin.market_cap === 'number' ? coin.market_cap : undefined,
        sparkline7dUsd: sparklineRaw,
        sourceFeed: ratesPerUsd.XAU ? 'Fawaz Metals + CoinGecko XAU' : 'CoinGecko PAX-Gold',
      };
    } else {
      if (currentPriceUsd > 0) {
        ratesPerUsd[code] = 1 / currentPriceUsd;
      }
      meta[code] = {
        change24hPct: typeof coin.price_change_percentage_24h === 'number' ? coin.price_change_percentage_24h : undefined,
        high24hUsd: typeof coin.high_24h === 'number' ? coin.high_24h : undefined,
        low24hUsd: typeof coin.low_24h === 'number' ? coin.low_24h : undefined,
        marketCapUsd: typeof coin.market_cap === 'number' ? coin.market_cap : undefined,
        sparkline7dUsd: sparklineRaw,
        sourceFeed: 'CoinGecko Markets',
      };
    }
  }

  const allFailed = [fawaz.health, frankfurter.health, coinbase.health, coingecko.health].every(
    (f) => f.status === 'error'
  );

  if (allFailed && snapshotCache) {
    return {
      ...snapshotCache,
      feeds: [fawaz.health, frankfurter.health, coinbase.health, coingecko.health],
    };
  }

  const snapshot: CachedSnapshot = {
    timestamp: Date.now(),
    base: 'USD',
    ratesPerUsd,
    meta,
    feeds: [fawaz.health, frankfurter.health, coinbase.health, coingecko.health],
  };

  if (!allFailed) {
    snapshotCache = snapshot;
  }

  return snapshot;
}

export async function getMarketHistory(base: string, quote: string, days: number) {
  const cacheKey = `${base}_${quote}_${days}`;
  const cached = historyCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < 60000) {
    return cached.payload;
  }

  if (base === quote) {
    const now = Date.now();
    const points = Array.from({ length: 24 }, (_, idx) => {
      const ts = now - (23 - idx) * 3600 * 1000;
      return {
        dateLabel: new Date(ts).toISOString().slice(0, 10),
        timestamp: ts,
        value: 1,
      };
    });
    return { pair: `${base}/${quote}`, source: 'Parity Anchor', points };
  }

  if (ECB_CODES.has(base) && ECB_CODES.has(quote)) {
    const end = new Date();
    const start = new Date(end.getTime() - days * 86400 * 1000);
    const startStr = start.toISOString().slice(0, 10);
    const url = `https://api.frankfurter.app/${startStr}..?from=${base}&to=${quote}`;
    const data = await fetchJsonWithTimeout(url, 6500);
    const entries = Object.entries(data?.rates || {}).sort(([a], [b]) => a.localeCompare(b));
    const points = entries
      .map(([dateStr, obj]: [string, any]) => ({
        dateLabel: dateStr,
        timestamp: new Date(dateStr).getTime(),
        value: Number(obj?.[quote]),
      }))
      .filter((p) => Number.isFinite(p.value) && p.value > 0);

    if (points.length > 1) {
      const payload = { pair: `${base}/${quote}`, source: 'Frankfurter ECB Time Series', points };
      historyCache.set(cacheKey, { timestamp: Date.now(), payload });
      return payload;
    }
  }

  const baseCg = CODE_TO_COINGECKO_ID[base];
  const quoteCg = CODE_TO_COINGECKO_ID[quote];
  const snapshot = await buildAggregatedSnapshot(false);
  const baseUsdRate = snapshot.ratesPerUsd[base] || 1;
  const quoteUsdRate = snapshot.ratesPerUsd[quote] || 1;

  if (baseCg && !quoteCg) {
    const url = `https://api.coingecko.com/api/v3/coins/${baseCg}/market_chart?vs_currency=usd&days=${days}`;
    const cgData = await fetchJsonWithTimeout(url, 6500);
    const prices: [number, number][] = Array.isArray(cgData?.prices) ? cgData.prices : [];
    if (prices.length > 2) {
      const points = prices.map(([ts, usdPrice]) => ({
        dateLabel: new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        timestamp: ts,
        value: usdPrice * quoteUsdRate,
      }));
      const payload = { pair: `${base}/${quote}`, source: 'CoinGecko Market Chart', points };
      historyCache.set(cacheKey, { timestamp: Date.now(), payload });
      return payload;
    }
  }

  if (quoteCg && !baseCg) {
    const url = `https://api.coingecko.com/api/v3/coins/${quoteCg}/market_chart?vs_currency=usd&days=${days}`;
    const cgData = await fetchJsonWithTimeout(url, 6500);
    const prices: [number, number][] = Array.isArray(cgData?.prices) ? cgData.prices : [];
    if (prices.length > 2) {
      const baseUsdValue = 1 / baseUsdRate;
      const points = prices
        .filter(([, usdPrice]) => usdPrice > 0)
        .map(([ts, usdPrice]) => ({
          dateLabel: new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
          timestamp: ts,
          value: baseUsdValue / usdPrice,
        }));
      const payload = { pair: `${base}/${quote}`, source: 'CoinGecko Market Chart', points };
      historyCache.set(cacheKey, { timestamp: Date.now(), payload });
      return payload;
    }
  }

  const spotCross = quoteUsdRate / baseUsdRate;
  const baseSpark = snapshot.meta[base]?.sparkline7dUsd;
  const quoteSpark = snapshot.meta[quote]?.sparkline7dUsd;

  if (baseSpark && baseSpark.length > 5) {
    const now = Date.now();
    const step = (7 * 86400 * 1000) / baseSpark.length;
    const points = baseSpark.map((usdPrice, idx) => ({
      dateLabel: new Date(now - (baseSpark.length - 1 - idx) * step).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
      }),
      timestamp: now - (baseSpark.length - 1 - idx) * step,
      value: usdPrice * quoteUsdRate,
    }));
    return { pair: `${base}/${quote}`, source: 'CoinGecko 7D Sparkline', points };
  }

  if (quoteSpark && quoteSpark.length > 5) {
    const now = Date.now();
    const step = (7 * 86400 * 1000) / quoteSpark.length;
    const baseUsdVal = 1 / baseUsdRate;
    const points = quoteSpark
      .filter((p) => p > 0)
      .map((usdPrice, idx) => ({
        dateLabel: new Date(now - (quoteSpark.length - 1 - idx) * step).toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
        }),
        timestamp: now - (quoteSpark.length - 1 - idx) * step,
        value: baseUsdVal / usdPrice,
      }));
    return { pair: `${base}/${quote}`, source: 'CoinGecko 7D Sparkline', points };
  }

  const dates: string[] = [];
  const now = Date.now();
  const numPoints = Math.min(days, 14);
  for (let i = numPoints - 1; i >= 0; i--) {
    dates.push(new Date(now - i * 86400 * 1000).toISOString().slice(0, 10));
  }
  const fawazDailyResults = await Promise.allSettled(
    dates.map((d) =>
      fetchJsonWithTimeout(`https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@${d}/v1/currencies/usd.json`, 4000)
    )
  );
  const fawazPoints: { dateLabel: string; timestamp: number; value: number }[] = [];
  fawazDailyResults.forEach((resItem, idx) => {
    if (resItem.status === 'fulfilled') {
      const usdMap = resItem.value?.usd || {};
      const b = base === 'USD' ? 1 : Number(usdMap[base.toLowerCase()]);
      const q = quote === 'USD' ? 1 : Number(usdMap[quote.toLowerCase()]);
      if (b > 0 && q > 0) {
        fawazPoints.push({
          dateLabel: dates[idx],
          timestamp: new Date(dates[idx]).getTime(),
          value: q / b,
        });
      }
    }
  });

  if (fawazPoints.length > 1) {
    const payload = { pair: `${base}/${quote}`, source: 'Fawaz Historical Archive', points: fawazPoints };
    historyCache.set(cacheKey, { timestamp: Date.now(), payload });
    return payload;
  }

  return {
    pair: `${base}/${quote}`,
    source: 'Spot Snapshot Reference',
    points: [
      { dateLabel: 'Prev', timestamp: now - 86400 * 1000, value: spotCross },
      { dateLabel: 'Spot', timestamp: now, value: spotCross },
    ],
  };
}
