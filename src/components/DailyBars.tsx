import { useState } from 'react';

export interface DayPoint {
  /** Short label for the axis and tooltip, e.g. "Sat 26 Dec". */
  label: string;
  value: number;
  /** Second tooltip line, e.g. "4 paid reads". */
  detail?: string;
}

function niceMax(v: number) {
  if (v <= 0) return 100;
  const half = v / 2;
  const mag = 10 ** Math.floor(Math.log10(half));
  const step = [1, 2, 2.5, 5, 10].map((f) => f * mag).find((s) => s >= half) ?? 10 * mag;
  return step * 2;
}

/**
 * One series of daily columns. Single series, so no legend; callers keep a table
 * of the same numbers nearby. Colours come from --chart-bar, which is checked to
 * hold 3:1 against the surface in both themes.
 */
export function DailyBars({
  points,
  format,
  ariaLabel,
  lastLabel,
  height = 188,
}: {
  points: DayPoint[];
  format: (v: number) => string;
  ariaLabel: string;
  lastLabel?: string;
  height?: number;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const n = points.length;
  const max = niceMax(Math.max(0, ...points.map((p) => p.value)));
  const tick = (v: number) => (v >= 10_000 ? `₦${Math.round(v / 1000)}K` : format(v));
  if (n === 0) return null;

  return (
    <>
      <div className="relative pl-14" style={{ height }} role="img" aria-label={ariaLabel} onMouseLeave={() => setHover(null)}>
        {[0, 0.5, 1].map((f) => (
          <div key={f} className="absolute left-14 right-0 border-t border-line" style={{ bottom: `${f * 100}%` }} aria-hidden="true">
            <span className="absolute -left-14 -translate-y-1/2 w-12 text-right font-mono text-[10.5px] text-ink-3 tabular-nums">{tick(max * f)}</span>
          </div>
        ))}

        <div className="relative h-full flex items-end gap-[2px]">
          {points.map((p, i) => {
            const h = p.value > 0 ? Math.max(2, (p.value / max) * 100) : 0;
            return (
              <div key={i} className="relative flex-1 h-full flex items-end justify-center" onMouseEnter={() => setHover(i)}>
                {hover === i && <span className="absolute inset-0 rounded-sm bg-surface-2/70" aria-hidden="true" />}
                {h > 0 && (
                  <span
                    className={`relative w-full max-w-[24px] rounded-t-[4px] bg-chart-bar transition-opacity ${hover === null || hover === i ? '' : 'opacity-45'}`}
                    style={{ height: `${h}%` }}
                  />
                )}
              </div>
            );
          })}
        </div>

        {hover !== null && (
          <div
            className="absolute z-10 -top-2 pointer-events-none rounded-md border border-line bg-surface px-3 py-2 shadow-lg text-xs whitespace-nowrap"
            style={{
              left: `calc(3.5rem + (100% - 3.5rem) * ${(hover + 0.5) / n})`,
              transform: `translate(${hover < n * 0.15 ? '-15%' : hover > n * 0.85 ? '-85%' : '-50%'}, -100%)`,
            }}
          >
            <div className="text-ink-3">{points[hover].label}</div>
            <div className="mt-0.5 font-semibold text-ink">{format(points[hover].value)}</div>
            {points[hover].detail && <div className="text-ink-3">{points[hover].detail}</div>}
          </div>
        )}
      </div>
      <div className="mt-2 pl-14 flex justify-between font-mono text-[10.5px] text-ink-3" aria-hidden="true">
        <span>{points[0].label}</span>
        {n > 2 && <span>{points[Math.floor(n / 2)].label}</span>}
        <span>{lastLabel ?? points[n - 1].label}</span>
      </div>
    </>
  );
}
