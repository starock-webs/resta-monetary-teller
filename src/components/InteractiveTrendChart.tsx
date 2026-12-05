import React, { useMemo, useRef, useState } from 'react';
import type { HistoricalPoint } from '../types/rmt';
import { formatRateValue } from '../utils/formatters';

interface InteractiveTrendChartProps {
  pairLabel: string;
  sourceLabel?: string;
  points: HistoricalPoint[];
  loading?: boolean;
  timeframe: '24H' | '7D' | '30D';
  onTimeframeChange: (tf: '24H' | '7D' | '30D') => void;
  bidLine?: number;
  askLine?: number;
  height?: number;
}

export const InteractiveTrendChart: React.FC<InteractiveTrendChartProps> = ({
  pairLabel,
  sourceLabel,
  points,
  loading = false,
  timeframe,
  onTimeframeChange,
  bidLine,
  askLine,
  height = 240,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);

  const width = 680;
  const padLeft = 14;
  const padRight = 14;
  const padTop = 18;
  const padBottom = 28;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;

  const stats = useMemo(() => {
    if (!points || points.length === 0) {
      return null;
    }
    const values = points.map((p) => p.value);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const first = values[0];
    const last = values[values.length - 1];
    const changePct = first > 0 ? ((last - first) / first) * 100 : 0;
    const range = max - min;
    const yMin = range === 0 ? min * 0.995 : min - range * 0.12;
    const yMax = range === 0 ? max * 1.005 : max + range * 0.12;

    return {
      min,
      max,
      first,
      last,
      changePct,
      yMin,
      yMax: yMax === yMin ? yMin + 1 : yMax,
    };
  }, [points]);

  const coords = useMemo(() => {
    if (!stats || points.length === 0) return [];
    const denom = Math.max(1, points.length - 1);
    return points.map((pt, idx) => {
      const x = padLeft + (idx / denom) * innerW;
      const ratio = (pt.value - stats.yMin) / (stats.yMax - stats.yMin);
      const y = padTop + innerH - ratio * innerH;
      return { x, y, point: pt };
    });
  }, [points, stats, innerW, innerH]);

  const linePath = useMemo(() => {
    if (coords.length === 0) return '';
    return coords
      .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(2)} ${c.y.toFixed(2)}`)
      .join(' ');
  }, [coords]);

  const areaPath = useMemo(() => {
    if (coords.length === 0) return '';
    const last = coords[coords.length - 1];
    const first = coords[0];
    const bottomY = padTop + innerH;
    return `${linePath} L ${last.x.toFixed(2)} ${bottomY.toFixed(2)} L ${first.x.toFixed(2)} ${bottomY.toFixed(2)} Z`;
  }, [coords, linePath, innerH]);

  const handlePointer = (clientX: number) => {
    if (!svgRef.current || coords.length === 0) return;
    const rect = svgRef.current.getBoundingClientRect();
    if (rect.width <= 0) return;
    const relX = ((clientX - rect.left) / rect.width) * width;
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < coords.length; i++) {
      const d = Math.abs(coords[i].x - relX);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    setHoverIndex(bestIdx);
  };

  const activeCoord =
    hoverIndex !== null && coords[hoverIndex]
      ? coords[hoverIndex]
      : coords.length > 0
      ? coords[coords.length - 1]
      : null;

  const isPositive = stats ? stats.changePct >= 0 : true;
  const strokeColor = isPositive ? '#0D9488' : '#DC2626';

  return (
    <div className="flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
        <div>
          <div className="flex items-baseline gap-2.5">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {pairLabel}
            </h3>
            {stats && (
              <span
                className={`font-mono text-xs font-medium ${
                  isPositive
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-red-600 dark:text-red-400'
                }`}
              >
                {isPositive ? '+' : ''}
                {stats.changePct.toFixed(2)}% ({timeframe})
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {sourceLabel || 'Historical Spot Series'}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg">
          {(['24H', '7D', '30D'] as const).map((tf) => (
            <button
              key={tf}
              type="button"
              onClick={() => onTimeframeChange(tf)}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                timeframe === tf
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {tf}
            </button>
          ))}
        </div>
      </div>

      {/* Scrubbed Value & High/Low Strip */}
      <div className="grid grid-cols-3 gap-4 py-3 text-xs">
        <div>
          <span className="text-slate-500 dark:text-slate-400 block">
            {hoverIndex !== null && activeCoord ? activeCoord.point.dateLabel : 'Latest Rate'}
          </span>
          <span className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100 mt-0.5 block">
            {activeCoord ? formatRateValue(activeCoord.point.value) : '—'}
          </span>
        </div>
        <div>
          <span className="text-slate-500 dark:text-slate-400 block">Period High</span>
          <span className="font-mono text-sm font-medium text-slate-900 dark:text-slate-100 mt-0.5 block">
            {stats ? formatRateValue(stats.max) : '—'}
          </span>
        </div>
        <div>
          <span className="text-slate-500 dark:text-slate-400 block">Period Low</span>
          <span className="font-mono text-sm font-medium text-slate-900 dark:text-slate-100 mt-0.5 block">
            {stats ? formatRateValue(stats.min) : '—'}
          </span>
        </div>
      </div>

      {/* Interactive SVG Canvas */}
      <div className="relative select-none touch-none">
        {loading && points.length === 0 ? (
          <div
            style={{ height }}
            className="w-full rounded-lg bg-slate-100/70 dark:bg-slate-800/40 animate-pulse flex items-center justify-center text-xs text-slate-500"
          >
            Loading market series...
          </div>
        ) : points.length === 0 ? (
          <div
            style={{ height }}
            className="w-full rounded-lg border border-dashed border-slate-200 dark:border-slate-800 flex items-center justify-center text-xs text-slate-500"
          >
            Historical data unavailable for this pair.
          </div>
        ) : (
          <svg
            ref={svgRef}
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-auto overflow-visible cursor-crosshair"
            onPointerMove={(e) => handlePointer(e.clientX)}
            onPointerDown={(e) => handlePointer(e.clientX)}
            onPointerLeave={() => setHoverIndex(null)}
          >
            <defs>
              <linearGradient id={`areaGrad-${pairLabel.replace(/[^a-zA-Z0-9]/g, '')}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={strokeColor} stopOpacity="0.20" />
                <stop offset="100%" stopColor={strokeColor} stopOpacity="0.01" />
              </linearGradient>
            </defs>

            {/* Subtle horizontal guide lines */}
            {[0.2, 0.5, 0.8].map((frac) => {
              const y = padTop + innerH * frac;
              return (
                <line
                  key={frac}
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="currentColor"
                  className="text-slate-200 dark:text-slate-800"
                  strokeDasharray="3 4"
                  strokeWidth="1"
                />
              );
            })}

            {/* Optional Bid/Ask lines for Trading Desk */}
            {stats && typeof bidLine === 'number' && bidLine >= stats.yMin && bidLine <= stats.yMax && (
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={padTop + innerH - ((bidLine - stats.yMin) / (stats.yMax - stats.yMin)) * innerH}
                y2={padTop + innerH - ((bidLine - stats.yMin) / (stats.yMax - stats.yMin)) * innerH}
                stroke="#16A34A"
                strokeWidth="1"
                strokeDasharray="4 3"
              />
            )}
            {stats && typeof askLine === 'number' && askLine >= stats.yMin && askLine <= stats.yMax && (
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={padTop + innerH - ((askLine - stats.yMin) / (stats.yMax - stats.yMin)) * innerH}
                y2={padTop + innerH - ((askLine - stats.yMin) / (stats.yMax - stats.yMin)) * innerH}
                stroke="#DC2626"
                strokeWidth="1"
                strokeDasharray="4 3"
              />
            )}

            <path
              d={areaPath}
              fill={`url(#areaGrad-${pairLabel.replace(/[^a-zA-Z0-9]/g, '')})`}
            />
            <path
              d={linePath}
              fill="none"
              stroke={strokeColor}
              strokeWidth="2.25"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Crosshair & Active Point */}
            {activeCoord && hoverIndex !== null && (
              <g>
                <line
                  x1={activeCoord.x}
                  y1={padTop}
                  x2={activeCoord.x}
                  y2={padTop + innerH}
                  stroke="currentColor"
                  className="text-slate-400 dark:text-slate-500"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
                <circle
                  cx={activeCoord.x}
                  cy={activeCoord.y}
                  r="4.5"
                  fill={strokeColor}
                  stroke="#FFFFFF"
                  strokeWidth="2"
                />
              </g>
            )}

            {/* X-Axis Endpoint Dates */}
            {coords.length > 1 && (
              <g className="text-[11px] fill-slate-400 dark:fill-slate-500 font-mono">
                <text x={padLeft} y={height - 6} textAnchor="start">
                  {coords[0].point.dateLabel}
                </text>
                <text x={width / 2} y={height - 6} textAnchor="middle">
                  {coords[Math.floor(coords.length / 2)].point.dateLabel}
                </text>
                <text x={width - padRight} y={height - 6} textAnchor="end">
                  {coords[coords.length - 1].point.dateLabel}
                </text>
              </g>
            )}
          </svg>
        )}
      </div>
    </div>
  );
};
