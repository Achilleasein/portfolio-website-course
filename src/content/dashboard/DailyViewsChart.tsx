import React, { useEffect, useRef, useState } from 'react';

export interface DayPoint {
  date: string; // YYYY-MM-DD
  views: number;
}

const HEIGHT = 180;
const PAD = { top: 12, right: 8, bottom: 24, left: 36 };
const MAX_BAR = 24;
const GAP = 2;

const niceMax = (v: number) => {
  if (v <= 4) return 4;
  const step = 10 ** Math.floor(Math.log10(v));
  return Math.ceil(v / step) * step;
};

const shortDate = (d: string) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/** Bar path with 4px rounded top corners, square on the baseline. */
function barPath(x: number, y: number, w: number, h: number) {
  const r = Math.min(4, w / 2, h);
  return `M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + h} Z`;
}

/** Page views per day: one bar per day, hover (or focus) a day for its count. */
const DailyViewsChart: React.FC<{ data: DayPoint[] }> = ({ data }) => {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [active, setActive] = useState<number | null>(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(280, e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const max = niceMax(Math.max(0, ...data.map((d) => d.views)));
  const plotW = width - PAD.left - PAD.right;
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const slot = plotW / Math.max(1, data.length);
  const barW = Math.max(1, Math.min(MAX_BAR, slot - GAP));
  const y = (v: number) => PAD.top + plotH - (v / max) * plotH;
  const ticks = [0, max / 2, max];
  const labelEvery = Math.ceil(data.length / Math.max(1, Math.floor(plotW / 64)));
  const total = data.reduce((n, d) => n + d.views, 0);

  return (
    <div className="dv-chart" ref={wrapRef}>
      <svg
        width={width}
        height={HEIGHT}
        role="img"
        aria-label={`Page views per day, ${data.length} days, ${total} in total. The table below has every value.`}
        onMouseLeave={() => setActive(null)}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line className="dv-grid" x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} />
            <text className="dv-tick" x={PAD.left - 6} y={y(t)} dy="0.32em" textAnchor="end">
              {t}
            </text>
          </g>
        ))}
        {data.map((d, i) => {
          const x = PAD.left + i * slot + (slot - barW) / 2;
          const h = (d.views / max) * plotH;
          return (
            <g key={d.date}>
              {h > 0 && <path className={`dv-bar${active === i ? ' is-active' : ''}`} d={barPath(x, y(d.views), barW, h)} />}
              {i % labelEvery === 0 && (
                <text className="dv-tick" x={x + barW / 2} y={HEIGHT - 6} textAnchor="middle">
                  {shortDate(d.date)}
                </text>
              )}
              {/* Hit area: the whole column, bigger than the bar */}
              <rect
                className="dv-hit"
                x={PAD.left + i * slot}
                y={PAD.top}
                width={slot}
                height={plotH}
                onMouseEnter={() => setActive(i)}
              />
            </g>
          );
        })}
      </svg>
      {active !== null && (
        <div
          className="dv-tooltip"
          style={{
            left: Math.min(width - 120, Math.max(0, PAD.left + active * slot + slot / 2 - 60)),
            top: Math.max(0, y(data[active].views) - 44),
          }}
        >
          <span className="dv-tooltip-date">{shortDate(data[active].date)}</span>
          <strong>{data[active].views.toLocaleString('en-GB')}</strong> views
        </div>
      )}
    </div>
  );
};

export default DailyViewsChart;
