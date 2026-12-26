import { useEffect, useId, useState } from 'react';

/**
 * A stylised nautical chart of the Bights of Benin and Biafra: real coastline
 * coordinates, depth contours, the ports MMS PLUS covers and the main trade lanes.
 * Pure SVG, drawn in code, so it stays sharp and weighs a few kilobytes.
 */

const LON_MIN = -1.2;
const LON_MAX = 11.2;
const LAT_MIN = 0.6;
const LAT_MAX = 8.6;
const S = 46; // px per degree
const M = 34; // frame margin
const W = (LON_MAX - LON_MIN) * S;
const H = (LAT_MAX - LAT_MIN) * S;
const VW = W + M * 2;
const VH = H + M * 2;

type LL = [number, number];
const P = ([lon, lat]: LL): [number, number] => [M + (lon - LON_MIN) * S, M + (LAT_MAX - lat) * S];
const f = (n: number) => n.toFixed(1);

const COAST: LL[] = [
  [-1.2, 5.1], [-0.85, 5.22], [-0.6, 5.35], [-0.2, 5.53], [0.0, 5.62], [0.35, 5.72], [0.65, 5.78], [0.95, 5.95],
  [1.22, 6.12], [1.63, 6.22], [2.0, 6.3], [2.42, 6.35], [2.75, 6.37], [3.1, 6.4], [3.38, 6.43], [3.7, 6.44],
  [4.0, 6.42], [4.4, 6.37], [4.7, 6.24], [4.92, 6.04], [5.1, 5.84], [5.25, 5.6], [5.36, 5.38], [5.5, 5.12],
  [5.7, 4.82], [5.9, 4.52], [6.1, 4.3], [6.4, 4.31], [6.75, 4.34], [7.05, 4.4], [7.3, 4.45], [7.6, 4.52],
  [7.95, 4.55], [8.25, 4.6], [8.55, 4.48], [8.8, 4.3], [9.0, 4.08], [9.25, 3.98], [9.5, 3.9], [9.65, 3.72],
  [9.82, 3.45], [9.9, 3.05], [9.86, 2.55], [9.8, 2.1], [9.75, 1.75], [9.62, 1.3], [9.48, 0.9], [9.35, 0.6],
];
const BIOKO: LL[] = [[8.45, 3.72], [8.62, 3.8], [8.85, 3.75], [8.97, 3.55], [8.9, 3.3], [8.68, 3.22], [8.5, 3.36], [8.42, 3.55]];

/** Smooth path through points (Catmull-Rom converted to cubic Béziers). */
function smooth(points: LL[], closed = false): string {
  const pts = points.map(P);
  if (closed) pts.push(pts[0], pts[1]);
  let d = `M${f(pts[0][0])},${f(pts[0][1])}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${f(c1[0])},${f(c1[1])} ${f(c2[0])},${f(c2[1])} ${f(p2[0])},${f(p2[1])}`;
  }
  return d;
}

const coastPath = smooth(COAST);
const [ne] = [P([LON_MAX, LAT_MAX])];
const landPath = `${coastPath} L${f(P([LON_MAX, LAT_MIN])[0])},${f(P([LON_MAX, LAT_MIN])[1])} L${f(ne[0])},${f(ne[1])} L${f(P([LON_MIN, LAT_MAX])[0])},${f(P([LON_MIN, LAT_MAX])[1])} Z`;
const biokoPath = smooth(BIOKO, true) + ' Z';

const LANES = {
  coastal: smooth([[-1.2, 4.72], [-0.2, 5.12], [1.1, 5.68], [2.4, 5.98], [3.38, 6.16], [4.2, 6.04], [5.0, 5.28], [5.85, 4.12], [7.1, 4.04], [8.0, 4.2], [8.7, 3.98], [9.4, 3.8], [9.62, 3.92]]),
  europe: smooth([[3.3, 6.16], [2.1, 5.05], [0.6, 4.0], [-1.2, 3.3]]),
  asia: smooth([[4.05, 6.22], [4.35, 4.6], [4.55, 2.6], [4.7, 0.6]]),
};

const PORTS: Array<{ name: string; at: LL; dx: number; dy: number; anchor: 'start' | 'middle' | 'end'; hub?: boolean }> = [
  { name: 'TEMA', at: [0.0, 5.62], dx: -6, dy: -9, anchor: 'end' },
  { name: 'LOMÉ', at: [1.22, 6.12], dx: 0, dy: -11, anchor: 'middle' },
  { name: 'COTONOU', at: [2.42, 6.35], dx: -4, dy: -10, anchor: 'middle' },
  { name: 'LAGOS', at: [3.38, 6.43], dx: -2, dy: -18, anchor: 'end', hub: true },
  { name: 'LEKKI', at: [4.0, 6.42], dx: 3, dy: -18, anchor: 'start', hub: true },
  { name: 'WARRI', at: [5.75, 5.52], dx: 8, dy: 3, anchor: 'start' },
  { name: 'ONNE', at: [7.15, 4.72], dx: 7, dy: -4, anchor: 'start' },
  { name: 'CALABAR', at: [8.32, 4.95], dx: 7, dy: -3, anchor: 'start' },
  { name: 'DOUALA', at: [9.7, 4.05], dx: 8, dy: 3, anchor: 'start' },
];

const COUNTRIES: Array<{ name: string; at: LL }> = [
  { name: 'GHANA', at: [-0.4, 7.4] },
  { name: 'TOGO', at: [1.1, 7.9] },
  { name: 'BENIN', at: [2.45, 7.4] },
  { name: 'NIGERIA', at: [6.6, 7.35] },
  { name: 'CAMEROON', at: [10.15, 5.4] },
];

// Chart-style depth soundings (metres), purely decorative.
const SOUNDINGS: Array<[number, number, string]> = [
  [1.0, 4.5, '38'], [2.9, 4.9, '46'], [3.5, 3.7, '1840'], [1.8, 3.25, '2210'], [5.8, 3.4, '1270'],
  [6.3, 2.5, '2950'], [8.2, 2.6, '1650'], [5.6, 1.5, '3480'], [3.95, 1.3, '3920'], [6.9, 3.7, '640'],
  [7.8, 3.95, '55'], [1.85, 2.3, '2760'], [8.75, 1.35, '1980'], [2.6, 5.55, '32'],
];

/** Navy chart for dark mode; a paper Admiralty-style chart for the light theme. */
const DARK = {
  frame: '#0A1730',
  sea1: '#10244A',
  sea2: '#0A1730',
  land: '#132A52',
  portFill: '#0A1730',
  gold: '#D4AF37',
  goldLight: '#ECD48A',
  mist: '#A9B5C9',
  text: '#F4F1E9',
  vessel: '#F4F1E9',
};
const LIGHT = {
  frame: '#FFFDF8',
  sea1: '#F6F9FC',
  sea2: '#E3ECF5',
  land: '#F1E8CF',
  portFill: '#FFFFFF',
  gold: '#A9842A',
  goldLight: '#8C6A1C',
  mist: '#3F5675',
  text: '#0B1933',
  vessel: '#0B1933',
};

/** Follows the site theme, which is a `dark` class on the root element. */
function useIsDark() {
  const [dark, setDark] = useState(() => typeof document !== 'undefined' && document.documentElement.classList.contains('dark'));
  useEffect(() => {
    const root = document.documentElement;
    const obs = new MutationObserver(() => setDark(root.classList.contains('dark')));
    obs.observe(root, { attributes: true, attributeFilter: ['class'] });
    return () => obs.disconnect();
  }, []);
  return dark;
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!mq) return;
    setReduced(mq.matches);
    const on = () => setReduced(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return reduced;
}

export function HeroChart({ className = '' }: { className?: string }) {
  const uid = useId().replace(/:/g, '');
  const reduced = useReducedMotion();
  const c = useIsDark() ? DARK : LIGHT;
  const id = (s: string) => `${s}-${uid}`;

  const lonTicks: number[] = [];
  for (let l = Math.ceil(LON_MIN * 2) / 2; l <= LON_MAX; l += 0.5) lonTicks.push(l);
  const latTicks: number[] = [];
  for (let l = Math.ceil(LAT_MIN * 2) / 2; l <= LAT_MAX; l += 0.5) latTicks.push(l);
  const lonLabel = (l: number) => (l === 0 ? '0°' : `${Math.abs(l)}°${l > 0 ? 'E' : 'W'}`);

  const [cx, cy] = P([-0.75, 1.95]);
  const scale100nm = (100 / 60) * S; // 100 nautical miles in px (1° ≈ 60 NM)
  const [rx, ry] = P([7.35, 2.75]);

  return (
    <svg viewBox={`0 0 ${f(VW)} ${f(VH)}`} className={className} role="img" aria-labelledby={id('t')}>
      <title id={id('t')}>Chart of the Gulf of Guinea showing ports from Tema to Douala and the main shipping lanes</title>
      <defs>
        <linearGradient id={id('sea')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={c.sea1} />
          <stop offset="1" stopColor={c.sea2} />
        </linearGradient>
        <pattern id={id('dots')} width="7" height="7" patternUnits="userSpaceOnUse">
          <circle cx="1.5" cy="1.5" r="0.75" fill={c.goldLight} opacity="0.16" />
        </pattern>
        <clipPath id={id('area')}>
          <rect x={M} y={M} width={W} height={H} />
        </clipPath>
        <radialGradient id={id('glow')} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor={c.gold} stopOpacity="0.35" />
          <stop offset="1" stopColor={c.gold} stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Frame and graduated border */}
      <rect x="0.5" y="0.5" width={VW - 1} height={VH - 1} fill={c.frame} stroke={c.gold} strokeOpacity="0.35" />
      <rect x={M - 8} y={M - 8} width={W + 16} height={H + 16} fill="none" stroke={c.goldLight} strokeOpacity="0.5" />
      {lonTicks.slice(0, -1).map((l, i) => {
        const x = P([l, 0])[0];
        const w = 0.5 * S;
        return i % 2 === 0 ? (
          <g key={`lx${l}`} fill={c.gold} opacity="0.55">
            <rect x={x} y={M - 8} width={Math.min(w, M + W - x)} height="8" />
            <rect x={x} y={M + H} width={Math.min(w, M + W - x)} height="8" />
          </g>
        ) : null;
      })}
      {latTicks.slice(0, -1).map((l, i) => {
        const y = P([0, l + 0.5])[1];
        return i % 2 === 0 ? (
          <g key={`ly${l}`} fill={c.gold} opacity="0.55">
            <rect x={M - 8} y={Math.max(y, M)} width="8" height={0.5 * S} />
            <rect x={M + W} y={Math.max(y, M)} width="8" height={0.5 * S} />
          </g>
        ) : null;
      })}

      <g clipPath={`url(#${id('area')})`}>
        <rect x={M} y={M} width={W} height={H} fill={`url(#${id('sea')})`} />

        {/* Graticule */}
        <g stroke={c.mist} strokeOpacity="0.09" strokeWidth="1">
          {[0, 2, 4, 6, 8, 10].map((l) => (
            <line key={`gx${l}`} x1={P([l, 0])[0]} y1={M} x2={P([l, 0])[0]} y2={M + H} />
          ))}
          {[2, 4, 6, 8].map((l) => (
            <line key={`gy${l}`} x1={M} y1={P([0, l])[1]} x2={M + W} y2={P([0, l])[1]} />
          ))}
        </g>

        {/* Depth contours */}
        {[
          [9, 0.22],
          [20, 0.15],
          [34, 0.11],
          [54, 0.07],
          [80, 0.05],
        ].map(([k, o]) => (
          <path key={k} d={coastPath} fill="none" stroke={c.mist} strokeOpacity={o} strokeWidth="1" strokeDasharray={k > 40 ? '2 4' : undefined} transform={`translate(${-k * 0.55} ${k})`} />
        ))}

        {SOUNDINGS.map(([lon, lat, d]) => {
          const [x, y] = P([lon, lat]);
          return (
            <text key={`${lon}${lat}`} x={x} y={y} fill={c.mist} fillOpacity="0.32" fontSize="7.5" fontFamily="IBM Plex Mono, monospace" fontStyle="italic" textAnchor="middle">
              {d}
            </text>
          );
        })}

        {/* Land */}
        <path d={landPath} fill={c.land} />
        <path d={landPath} fill={`url(#${id('dots')})`} />
        <path d={biokoPath} fill={c.land} stroke={c.gold} strokeWidth="1" strokeOpacity="0.8" />
        <ellipse cx={P([7.4, 1.62])[0]} cy={P([7.4, 1.62])[1]} rx="4" ry="5" fill={c.land} stroke={c.gold} strokeOpacity="0.8" />
        <path d={coastPath} fill="none" stroke={c.gold} strokeWidth="1.4" strokeLinejoin="round" />

        {COUNTRIES.map((country) => {
          const [x, y] = P(country.at);
          return (
            <text key={country.name} x={x} y={y} fill={c.goldLight} fillOpacity="0.32" fontSize="11" letterSpacing="4.5" textAnchor="middle" fontFamily="Newsreader Variable, Georgia, serif" fontStyle="italic">
              {country.name}
            </text>
          );
        })}

        {/* Trade lanes */}
        <g fill="none" stroke={c.goldLight} strokeLinecap="round">
          <path d={LANES.coastal} strokeOpacity="0.75" strokeWidth="1.3" strokeDasharray="1 5" className="animate-route" />
          <path id={id('eu')} d={LANES.europe} strokeOpacity="0.55" strokeWidth="1.1" strokeDasharray="6 6" className="animate-route" />
          <path id={id('as')} d={LANES.asia} strokeOpacity="0.55" strokeWidth="1.1" strokeDasharray="6 6" className="animate-route" />
          <path id={id('co')} d={LANES.coastal} stroke="none" />
        </g>

        {/* Vessels moving along the lanes */}
        {!reduced &&
          [
            { path: 'co', dur: '38s', begin: '0s', inbound: false },
            { path: 'co', dur: '44s', begin: '-19s', inbound: true },
            { path: 'eu', dur: '22s', begin: '-6s', inbound: true },
            { path: 'as', dur: '26s', begin: '-12s', inbound: false },
          ].map((v, i) => (
            <g key={i}>
              <path d="M-5,-2.4 L4,-2.4 L6.5,0 L4,2.4 L-5,2.4 Z" fill={c.vessel} opacity="0.9">
                <animateMotion dur={v.dur} begin={v.begin} repeatCount="indefinite" rotate={v.inbound ? 'auto-reverse' : 'auto'} keyPoints={v.inbound ? '1;0' : undefined} keyTimes={v.inbound ? '0;1' : undefined} calcMode="linear">
                  <mpath href={`#${id(v.path)}`} />
                </animateMotion>
              </path>
            </g>
          ))}

        {/* Ports */}
        {PORTS.map((p) => {
          const [x, y] = P(p.at);
          return (
            <g key={p.name}>
              {p.hub && (
                <>
                  <circle cx={x} cy={y} r="16" fill={`url(#${id('glow')})`} />
                  {!reduced && <circle cx={x} cy={y} r="4.5" fill="none" stroke={c.goldLight} strokeWidth="1" className="animate-ping-slow" style={{ transformBox: 'fill-box', transformOrigin: 'center' }} />}
                </>
              )}
              <circle cx={x} cy={y} r={p.hub ? 4 : 3} fill={c.portFill} stroke={c.goldLight} strokeWidth="1.3" />
              <circle cx={x} cy={y} r={p.hub ? 1.6 : 1.1} fill={c.goldLight} />
              <text x={x + p.dx} y={y + p.dy} fill={c.text} fillOpacity={p.hub ? 0.95 : 0.78} fontSize={p.hub ? 10 : 9} fontWeight={p.hub ? 600 : 500} letterSpacing="1.2" textAnchor={p.anchor} fontFamily="IBM Plex Mono, monospace">
                {p.name}
              </text>
            </g>
          );
        })}

        {/* Lane destinations */}
        <text x={M + 8} y={P([0, 3.05])[1]} fill={c.goldLight} fillOpacity="0.75" fontSize="8.5" letterSpacing="1.2" fontFamily="IBM Plex Mono, monospace">
          ← EUROPE · AMERICAS
        </text>
        <text x={P([4.85, 0])[0]} y={M + H - 10} fill={c.goldLight} fillOpacity="0.75" fontSize="8.5" letterSpacing="1.2" fontFamily="IBM Plex Mono, monospace">
          ↓ CAPE · ASIA
        </text>

        {/* Compass rose */}
        <g transform={`translate(${rx} ${ry})`} opacity="0.75">
          <circle r="19" fill="none" stroke={c.mist} strokeOpacity="0.35" />
          <circle r="13" fill="none" stroke={c.mist} strokeOpacity="0.2" strokeDasharray="1 3" />
          <path d="M0,-24 L3.2,-3.2 L0,0 L-3.2,-3.2 Z" fill={c.goldLight} />
          <path d="M0,24 L3.2,3.2 L0,0 L-3.2,3.2 Z" fill={c.mist} fillOpacity="0.5" />
          <path d="M-24,0 L-3.2,-3.2 L0,0 L-3.2,3.2 Z M24,0 L3.2,-3.2 L0,0 L3.2,3.2 Z" fill={c.mist} fillOpacity="0.5" />
          <text y="-28" fill={c.goldLight} fontSize="8.5" textAnchor="middle" fontFamily="IBM Plex Mono, monospace">
            N
          </text>
        </g>

        {/* Cartouche */}
        <g transform={`translate(${cx} ${cy})`}>
          <text fill={c.text} fontSize="21" fontFamily="Newsreader Variable, Georgia, serif" fontStyle="italic">
            Gulf of Guinea
          </text>
          <text y="16" fill={c.mist} fontSize="8" letterSpacing="1.4" fontFamily="IBM Plex Mono, monospace">
            PORTS &amp; TRADE LANES WE COVER
          </text>
          <g transform="translate(0 30)">
            <rect width={scale100nm / 2} height="4" fill={c.goldLight} fillOpacity="0.8" />
            <rect x={scale100nm / 2} width={scale100nm / 2} height="4" fill="none" stroke={c.goldLight} strokeOpacity="0.8" strokeWidth="0.8" />
            <text y="15" fill={c.mist} fontSize="7.5" fontFamily="IBM Plex Mono, monospace">
              0
            </text>
            <text x={scale100nm} y="15" fill={c.mist} fontSize="7.5" textAnchor="end" fontFamily="IBM Plex Mono, monospace">
              100 NM
            </text>
          </g>
        </g>
      </g>

      {/* Graduation labels */}
      <g fill={c.mist} fillOpacity="0.75" fontSize="8.5" fontFamily="IBM Plex Mono, monospace">
        {[0, 2, 4, 6, 8, 10].map((l) => (
          <g key={`tl${l}`}>
            <text x={P([l, 0])[0]} y={M - 13} textAnchor="middle">
              {lonLabel(l)}
            </text>
            <text x={P([l, 0])[0]} y={M + H + 21} textAnchor="middle">
              {lonLabel(l)}
            </text>
          </g>
        ))}
        {[2, 4, 6, 8].map((l) => (
          <g key={`tn${l}`}>
            <text x={M - 13} y={P([0, l])[1] + 3} textAnchor="end">
              {l}°N
            </text>
            <text x={M + W + 13} y={P([0, l])[1] + 3}>
              {l}°N
            </text>
          </g>
        ))}
      </g>
    </svg>
  );
}
