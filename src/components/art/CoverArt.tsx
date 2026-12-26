import { useMemo, type ReactNode } from 'react';
import type { ArticleCategory } from '../../types/mms.ts';

/**
 * Generated cover art for stories without a cover image. Each category has its
 * own motif and palette; the story id seeds the details, so every story gets a
 * distinct cover that never changes.
 */

const VW = 400;
const VH = 250;

function hash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function rng(seed: number) {
  let a = seed || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const CATEGORY_CODE: Record<ArticleCategory, string> = {
  'Single story': 'SS',
  'Research/business intelligence': 'RBI',
  'Special reports': 'SR',
  Opinions: 'OP',
  'Conference papers': 'CP',
};

const PALETTES: Record<ArticleCategory, { a: string; b: string; accent: string; line: string }> = {
  'Single story': { a: '#3E1810', b: '#7A3121', accent: '#F2B38A', line: '#F7DCC8' },
  'Research/business intelligence': { a: '#081D36', b: '#14406B', accent: '#86D3E8', line: '#CFE6F2' },
  'Special reports': { a: '#0A1A33', b: '#1A3460', accent: '#E2BC4C', line: '#EDE3CC' },
  Opinions: { a: '#25102A', b: '#562448', accent: '#F2C7B4', line: '#F4DCE8' },
  'Conference papers': { a: '#0B241D', b: '#1D4A3A', accent: '#D2E6A6', line: '#DCEBD2' },
};

const f = (n: number) => Math.round(n * 10) / 10;

/**
 * Single stories: a scene on the water. The seed picks one of four scenes (dusk
 * with a ship, night with a lighthouse, a port skyline at sunset, a channel buoy)
 * so neighbouring cards rarely look alike.
 */
function Horizon({ r, p }: { r: () => number; p: (typeof PALETTES)['Single story'] }) {
  const variant = Math.floor(r() * 4);
  const horizon = 112 + r() * 30;
  const waves = Array.from({ length: 9 }, (_, i) => {
    const y = horizon + 10 + i * (14 + i * 1.6);
    const amp = 2 + i * 0.9 + r() * 2;
    const freq = 0.018 + r() * 0.02;
    const ph = r() * Math.PI * 2;
    let d = `M0,${f(y)}`;
    for (let x = 0; x <= VW; x += 10) d += ` L${x},${f(y + Math.sin(x * freq + ph) * amp)}`;
    return <path key={i} d={d} fill="none" stroke={p.line} strokeOpacity={0.5 - i * 0.04} strokeWidth={1 + i * 0.12} />;
  });
  const sea = (
    <>
      <rect x="0" y={horizon} width={VW} height={VH - horizon} fill={p.a} opacity="0.55" />
      <line x1="0" y1={horizon} x2={VW} y2={horizon} stroke={p.line} strokeOpacity="0.7" />
    </>
  );
  // A path of light on the water under a sun or moon.
  const glitter = (x: number, colour: string, n = 7) =>
    Array.from({ length: n }, (_, i) => {
      const y = horizon + 8 + i * 11;
      const w = 30 - i * 3 + r() * 8;
      return <line key={`g${i}`} x1={f(x - w / 2)} y1={f(y)} x2={f(x + w / 2)} y2={f(y)} stroke={colour} strokeOpacity={0.55 - i * 0.06} strokeWidth="2" strokeLinecap="round" />;
    });

  if (variant === 1) {
    // Night: stars, a crescent moon and a lighthouse on a headland.
    const moonX = 90 + r() * 220;
    const moonY = 44 + r() * 26;
    const R = 16 + r() * 6;
    const left = r() < 0.5;
    const hx = left ? 54 + r() * 30 : VW - 54 - r() * 30;
    const top = horizon - 58;
    const dir = left ? 1 : -1;
    const stars = Array.from({ length: 34 }, (_, i) => (
      <circle key={`s${i}`} cx={f(r() * VW)} cy={f(r() * (horizon - 20))} r={f(0.5 + r() * 1.1)} fill={p.line} opacity={f(0.25 + r() * 0.6)} />
    ));
    return (
      <>
        <rect x="0" y="0" width={VW} height={horizon} fill={p.a} opacity="0.55" />
        {stars}
        <path d={`M${f(moonX)},${f(moonY - R)} A${f(R)},${f(R)} 0 1 1 ${f(moonX)},${f(moonY + R)} A${f(R * 0.72)},${f(R)} 0 1 0 ${f(moonX)},${f(moonY - R)} Z`} fill={p.accent} />
        <polygon points={`${f(hx)},${f(top - 6)} ${f(hx + dir * 120)},${f(top - 26)} ${f(hx + dir * 120)},${f(top + 14)}`} fill={p.accent} opacity="0.16" />
        {sea}
        {glitter(moonX, p.accent, 6)}
        <path
          d={`M${left ? 0 : VW},${f(horizon + 6)} L${left ? 0 : VW},${f(horizon - 22)} Q${f(hx - dir * 30)},${f(horizon - 30)} ${f(hx + dir * 40)},${f(horizon - 6)} L${f(hx + dir * 70)},${f(horizon + 6)} Z`}
          fill={p.a}
        />
        <polygon points={`${f(hx - 7)},${f(horizon - 26)} ${f(hx + 7)},${f(horizon - 26)} ${f(hx + 4.5)},${f(top + 6)} ${f(hx - 4.5)},${f(top + 6)}`} fill={p.line} opacity="0.85" />
        <rect x={f(hx - 6)} y={f(top - 4)} width="12" height="10" fill={p.accent} />
        <path d={`M${f(hx - 8)},${f(top - 4)} L${f(hx)},${f(top - 12)} L${f(hx + 8)},${f(top - 4)} Z`} fill={p.a} />
        {[0.35, 0.6].map((t) => (
          <line key={t} x1={f(hx - 6)} y1={f(horizon - 26 - t * (horizon - 32 - top))} x2={f(hx + 6)} y2={f(horizon - 26 - t * (horizon - 32 - top))} stroke={p.b} strokeWidth="3" />
        ))}
        {waves}
      </>
    );
  }

  if (variant === 2) {
    // Port skyline: gantry cranes and container stacks against a low sun.
    const sunX = 80 + r() * 240;
    const sunR = 30 + r() * 18;
    const cranes = 3 + Math.floor(r() * 3);
    const span = VW / cranes;
    const skyline = Array.from({ length: cranes }, (_, i) => {
      const x = span * i + span * (0.25 + r() * 0.4);
      const h = 52 + r() * 26;
      const reach = 22 + r() * 16;
      const yTop = horizon - h;
      return (
        <g key={`c${i}`} fill="none" stroke={p.a} strokeWidth="2.4" strokeLinejoin="round">
          <path d={`M${f(x - 9)},${f(horizon)} L${f(x - 9)},${f(yTop + 10)} M${f(x + 9)},${f(horizon)} L${f(x + 9)},${f(yTop + 10)} M${f(x - 9)},${f(horizon - h * 0.45)} L${f(x + 9)},${f(horizon - h * 0.45)}`} />
          <path d={`M${f(x - 28)},${f(yTop + 10)} L${f(x + 9 + reach)},${f(yTop + 10)} M${f(x)},${f(yTop + 10)} L${f(x)},${f(yTop - 4)} L${f(x - 22)},${f(yTop + 10)} M${f(x)},${f(yTop - 4)} L${f(x + 9 + reach)},${f(yTop + 10)}`} strokeWidth="1.6" />
          <line x1={f(x + reach * 0.7)} y1={f(yTop + 10)} x2={f(x + reach * 0.7)} y2={f(yTop + 26)} strokeWidth="1" />
        </g>
      );
    });
    const stacks: ReactNode[] = [];
    for (let x = 0; x < VW; x += 18 + Math.floor(r() * 10)) {
      const tiers = 1 + Math.floor(r() * 3);
      for (let t = 0; t < tiers; t++) stacks.push(<rect key={`k${x}-${t}`} x={x} y={f(horizon - 8 - t * 8)} width="16" height="7" fill={p.a} />);
    }
    return (
      <>
        <circle cx={f(sunX)} cy={f(horizon - 4)} r={f(sunR)} fill={p.accent} opacity="0.9" />
        {skyline}
        {stacks}
        {sea}
        {glitter(sunX, p.accent)}
        {waves}
      </>
    );
  }

  if (variant === 3) {
    // A channel buoy in the foreground, sun high over the water.
    const sunX = 60 + r() * 280;
    const sunY = horizon - 46 - r() * 20;
    const bx = 70 + r() * 260;
    const by = horizon + 64 + r() * 18;
    return (
      <>
        <circle cx={f(sunX)} cy={f(sunY)} r="20" fill={p.accent} opacity="0.9" />
        {sea}
        {glitter(sunX, p.accent, 5)}
        {waves}
        {[0, 1, 2].map((i) => (
          <ellipse key={`r${i}`} cx={f(bx)} cy={f(by + 2)} rx={22 + i * 16} ry={4 + i * 3} fill="none" stroke={p.line} strokeOpacity={0.45 - i * 0.12} />
        ))}
        <path d={`M${f(bx - 16)},${f(by)} L${f(bx - 9)},${f(by - 34)} L${f(bx + 9)},${f(by - 34)} L${f(bx + 16)},${f(by)} Z`} fill={p.accent} />
        <rect x={f(bx - 12.5)} y={f(by - 20)} width="25" height="7" fill={p.a} opacity="0.75" />
        <path d={`M${f(bx - 7)},${f(by - 34)} L${f(bx)},${f(by - 50)} L${f(bx + 7)},${f(by - 34)}`} fill="none" stroke={p.line} strokeWidth="1.6" />
        <circle cx={f(bx)} cy={f(by - 53)} r="3.2" fill={p.line} />
        <circle cx={f(bx)} cy={f(by - 53)} r="9" fill={p.line} opacity="0.15" />
      </>
    );
  }

  // Dusk: a low sun and a coaster on the horizon.
  const sunX = 70 + r() * 260;
  const sunR = 26 + r() * 22;
  const shipX = 40 + r() * 300;
  return (
    <>
      <circle cx={sunX} cy={horizon} r={sunR} fill={p.accent} opacity="0.92" />
      {sea}
      <path d={`M${f(shipX)},${f(horizon)} l3,-6 h26 l2,-7 h5 v7 h6 l-4,6 z`} fill={p.a} />
      {waves}
    </>
  );
}

function Bars({ r, p }: { r: () => number; p: (typeof PALETTES)['Single story'] }) {
  const n = 12 + Math.floor(r() * 5);
  const left = 34;
  const base = 212;
  const gap = (VW - left - 28) / n;
  let v = 40 + r() * 40;
  const vals = Array.from({ length: n }, () => (v = Math.max(18, Math.min(150, v + (r() - 0.42) * 38))));
  const hi = vals.indexOf(Math.max(...vals));
  const pts = vals.map((h, i) => [left + i * gap + gap / 2, base - h - 18 - r() * 14]);
  return (
    <>
      {[0, 1, 2, 3, 4].map((i) => (
        <line key={i} x1={left} x2={VW - 20} y1={base - i * 38} y2={base - i * 38} stroke={p.line} strokeOpacity={i === 0 ? 0.55 : 0.12} />
      ))}
      {vals.map((h, i) => (
        <rect key={i} x={f(left + i * gap + gap * 0.18)} y={f(base - h)} width={f(gap * 0.64)} height={f(h)} fill={i === hi ? '#E2BC4C' : p.accent} opacity={i === hi ? 0.95 : 0.28 + (i / n) * 0.35} />
      ))}
      <polyline points={pts.map(([x, y]) => `${f(x)},${f(y)}`).join(' ')} fill="none" stroke={p.line} strokeWidth="1.6" strokeLinejoin="round" />
      {pts.map(([x, y], i) => (i % 3 === 0 || i === pts.length - 1 ? <circle key={i} cx={f(x)} cy={f(y)} r="2.6" fill={p.a} stroke={p.line} strokeWidth="1.4" /> : null))}
      {[0, 1, 2, 3, 4].map((i) => (
        <line key={`t${i}`} x1={left - 6} x2={left} y1={base - i * 38} y2={base - i * 38} stroke={p.line} strokeOpacity="0.5" />
      ))}
    </>
  );
}

function Containers({ r, p }: { r: () => number; p: (typeof PALETTES)['Single story'] }) {
  const colors = ['#A6452A', '#1F6F78', '#C99A2E', '#E9E1CF', '#2E4E85', '#6B2D3A', '#3D7A5A'];
  const cw = 44;
  const ch = 17;
  const base = 222;
  const cols = 8;
  const startX = 12 + r() * 20;
  const boxes: ReactNode[] = [];
  for (let c = 0; c < cols; c++) {
    const height = 2 + Math.floor(r() * 6);
    for (let k = 0; k < height; k++) {
      const x = startX + c * (cw + 2);
      const y = base - (k + 1) * (ch + 1.5);
      const col = colors[Math.floor(r() * colors.length)];
      boxes.push(
        <g key={`${c}-${k}`}>
          <rect x={f(x)} y={f(y)} width={cw} height={ch} fill={col} opacity={col === '#E9E1CF' ? 0.85 : 0.92} />
          {[1, 2, 3, 4, 5, 6, 7].map((i) => (
            <line key={i} x1={f(x + i * (cw / 8))} x2={f(x + i * (cw / 8))} y1={f(y + 2)} y2={f(y + ch - 2)} stroke="#000" strokeOpacity="0.16" />
          ))}
        </g>,
      );
    }
  }
  const craneX = 250 + r() * 90;
  return (
    <>
      <g stroke={p.line} strokeOpacity="0.55" strokeWidth="2" fill="none">
        <path d={`M${f(craneX)},${base} V40 M${f(craneX + 34)},${base} V40 M${f(craneX - 70)},48 H${f(craneX + 70)} M${f(craneX)},40 L${f(craneX + 17)},18 L${f(craneX + 34)},40`} />
        <path d={`M${f(craneX)},${base - 60} L${f(craneX + 34)},${base - 110} M${f(craneX + 34)},${base - 60} L${f(craneX)},${base - 110}`} strokeOpacity="0.3" strokeWidth="1.2" />
        <path d={`M${f(craneX - 42)},48 v34`} strokeWidth="1" />
      </g>
      <rect x={f(craneX - 50)} y="82" width="16" height="8" fill={p.accent} />
      {boxes}
      <rect x="0" y={base} width={VW} height={VH - base} fill={p.a} />
      <line x1="0" x2={VW} y1={base} y2={base} stroke={p.line} strokeOpacity="0.5" />
      {[0, 1, 2].map((i) => (
        <line key={i} x1="0" x2={VW} y1={base + 8 + i * 7} y2={base + 8 + i * 7} stroke={p.line} strokeOpacity={0.12 - i * 0.03} strokeDasharray="10 6" />
      ))}
    </>
  );
}

function Quote({ r, p }: { r: () => number; p: (typeof PALETTES)['Single story'] }) {
  const lines = Array.from({ length: 7 }, (_, i) => ({ y: 80 + i * 20, w: 90 + r() * 140 }));
  return (
    <>
      <text x="22" y="196" fontSize="250" fontFamily="Newsreader Variable, Georgia, serif" fontStyle="italic" fill={p.accent} opacity="0.95">
        “
      </text>
      {lines.map((l, i) => (
        <rect key={i} x={VW - 26 - l.w} y={l.y} width={f(l.w)} height="5" rx="2.5" fill={p.line} opacity={i === 0 ? 0.75 : 0.22} />
      ))}
      <circle cx={VW - 40} cy="40" r="10" fill="none" stroke={p.line} strokeOpacity="0.5" />
      <circle cx={VW - 40} cy="40" r="3" fill={p.accent} />
    </>
  );
}

function Rings({ r, p }: { r: () => number; p: (typeof PALETTES)['Single story'] }) {
  const cx = 90 + r() * 220;
  const cy = 150 + r() * 60;
  const rings = Array.from({ length: 9 }, (_, i) => 18 + i * 26);
  const dots = Array.from({ length: 14 }, () => {
    const ring = rings[1 + Math.floor(r() * 6)];
    const a = -Math.PI * (0.1 + r() * 0.8);
    return [cx + Math.cos(a) * ring, cy + Math.sin(a) * ring];
  });
  return (
    <>
      {rings.map((rad, i) => (
        <circle key={i} cx={f(cx)} cy={f(cy)} r={rad} fill="none" stroke={p.line} strokeOpacity={0.42 - i * 0.04} strokeDasharray={i % 3 === 2 ? '3 5' : undefined} />
      ))}
      {[0.15, 0.35, 0.5, 0.65, 0.85].map((t) => {
        const a = -Math.PI * t;
        return <line key={t} x1={f(cx)} y1={f(cy)} x2={f(cx + Math.cos(a) * 260)} y2={f(cy + Math.sin(a) * 260)} stroke={p.line} strokeOpacity="0.1" />;
      })}
      <path d={`M${f(cx)},${f(cy)} L${f(cx + Math.cos(-0.9) * 240)},${f(cy + Math.sin(-0.9) * 240)} A240,240 0 0,0 ${f(cx + Math.cos(-0.45) * 240)},${f(cy + Math.sin(-0.45) * 240)} Z`} fill={p.accent} opacity="0.16" />
      {dots.map(([x, y], i) => (
        <circle key={i} cx={f(x)} cy={f(y)} r={i % 4 === 0 ? 4 : 2.6} fill={i % 4 === 0 ? p.accent : p.line} opacity={i % 4 === 0 ? 1 : 0.7} />
      ))}
      <circle cx={f(cx)} cy={f(cy)} r="6" fill={p.accent} />
    </>
  );
}

const MOTIFS: Record<ArticleCategory, typeof Horizon> = {
  'Single story': Horizon,
  'Research/business intelligence': Bars,
  'Special reports': Containers,
  Opinions: Quote,
  'Conference papers': Rings,
};

export function CoverArt({ seed, category, className = '', label = true }: { seed: string; category: ArticleCategory; className?: string; label?: boolean }) {
  const p = PALETTES[category] ?? PALETTES['Special reports'];
  const Motif = MOTIFS[category] ?? Containers;
  const h = hash(seed);
  const content = useMemo(() => <Motif r={rng(h)} p={p} />, [h, category]);
  const code = `MMS · ${CATEGORY_CODE[category] ?? 'MMS'} · ${String(h % 10000).padStart(4, '0')}`;
  // Same story and category always give the same id, so repeats on a page are harmless.
  const gid = `cover-${CATEGORY_CODE[category] ?? 'X'}-${h.toString(36)}`;

  return (
    <svg viewBox={`0 0 ${VW} ${VH}`} preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={p.b} />
          <stop offset="1" stopColor={p.a} />
        </linearGradient>
      </defs>
      <rect width={VW} height={VH} fill={`url(#${gid})`} />
      {content}
      {label && (
        <text x="14" y={VH - 12} fontSize="9" letterSpacing="1.5" fontFamily="IBM Plex Mono, monospace" fill={p.line} opacity="0.7">
          {code}
        </text>
      )}
    </svg>
  );
}
