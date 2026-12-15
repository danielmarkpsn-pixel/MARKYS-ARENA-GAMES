// Capas da Arena — pôsteres em SVG desenhados em código. Nenhum emoji, nenhuma imagem externa.
// Paleta definida por dan: SOMENTE preto, dourado e branco (tons e degradês das três).
// Composição: UM elemento-herói grande por capa sobre fundo preto profundo, halo dourado,
// sombra projetada e reflexo no chão. Assinatura da casa: filete dourado duplo com cantos.
import { useId } from 'react';

const GOLD = '#e9c979';
const GOLD_D = '#8a6414';

/* ---------------- utilidades de cena ---------------- */

function Sparkle({ x, y, s = 1, o = 0.9 }: { x: number; y: number; s?: number; o?: number }) {
  return <path transform={`translate(${x} ${y}) scale(${s})`} opacity={o}
    d="M0 -9 L2.2 -2.2 L9 0 L2.2 2.2 L0 9 L-2.2 2.2 L-9 0 L-2.2 -2.2 Z" fill="#fff6dc" />;
}

/* fundo de pôster: arco dourado fino atrás do herói + chão com reflexo */
function Stage({ p, cx = 100, cy = 66, r = 56, floorY = 124 }: { p: string; cx?: number; cy?: number; r?: number; floorY?: number }) {
  return (<g>
    <circle cx={cx} cy={cy} r={r} fill={`url(#${p}-halo)`} />
    <circle cx={cx} cy={cy} r={r} fill="none" stroke={GOLD} strokeOpacity="0.35" strokeWidth="1.4" />
    <circle cx={cx} cy={cy} r={r - 5} fill="none" stroke={GOLD} strokeOpacity="0.16" strokeWidth="1" />
    <ellipse cx="100" cy={floorY} rx="86" ry="11" fill={`url(#${p}-floor)`} />
    <ellipse cx="100" cy={floorY} rx="62" ry="6.5" fill="#000000" opacity="0.55" />
  </g>);
}

function Suit({ kind, x, y, s, color }: { kind: string; x: number; y: number; s: number; color: string }) {
  const paths: Record<string, string> = {
    spade: 'M0 -16 C-12 -2 -20 4 -20 12 a9 9 0 0 0 15 6 C-6 24 -8 29 -13 33 h26 c-5-4-7-9-8-15 a9 9 0 0 0 15-6 c0-8-8-14-20-28z',
    heart: 'M0 18 C-17 3 -21 -3 -21 -11 a10.5 10.5 0 0 1 21-3.5 a10.5 10.5 0 0 1 21 3.5 c0 8-4 14-21 29z',
    diamond: 'M0 -20 L15 0 L0 20 L-15 0 Z',
    club: 'M0 -20 a10 10 0 1 1 -1.5 19.8 a10 10 0 1 1 -12.5 9 a10 10 0 1 1 12.5-9 C-2 5-1 1 0-2 c1 3 2 7 1 11 a10 10 0 1 1 12.5 9 a10 10 0 1 1 -12.5-9 a10 10 0 1 1 -1.5-19.8z',
  };
  return <path d={paths[kind]} transform={`translate(${x} ${y}) scale(${s})`} fill={color} />;
}

/* carta grande de baralho clássico: marfim polido, índice no canto, naipe-herói no centro */
function Card({ p, x, y, w = 68, h = 96, rotate = 0, rank, suit, gold = false, face = false }:
  { p: string; x: number; y: number; w?: number; h?: number; rotate?: number; rank: string; suit: string; gold?: boolean; face?: boolean }) {
  const c = gold ? '#96690f' : '#111111';
  const cx = x + w / 2, cy = y + h / 2;
  return (
    <g transform={`rotate(${rotate} ${cx} ${cy})`}>
      <rect x={x + 5} y={y + 8} width={w} height={h} rx="9" fill="#000000" opacity="0.55" />
      <rect x={x} y={y} width={w} height={h} rx="9" fill={`url(#${p}-card)`} stroke="#a37c22" strokeWidth="1.6" />
      <rect x={x + 4} y={y + 4} width={w - 8} height={h - 8} rx="6" fill="none" stroke={c} strokeOpacity="0.22" strokeWidth="1.2" />
      <text x={x + 8} y={y + 23} fontFamily="Georgia, 'Times New Roman', serif" fontWeight="bold" fontSize="21" fill={c}>{rank}</text>
      <Suit kind={suit} x={x + 15} y={y + 35} s={0.36} color={c} />
      <g transform={`rotate(180 ${cx} ${cy})`}>
        <text x={x + 8} y={y + 23} fontFamily="Georgia, 'Times New Roman', serif" fontWeight="bold" fontSize="21" fill={c}>{rank}</text>
        <Suit kind={suit} x={x + 15} y={y + 35} s={0.36} color={c} />
      </g>
      {face ? (<g>
        <rect x={x + 17} y={y + 16} width={w - 34} height={h - 32} rx="5" fill={gold ? '#171106' : '#f3e5bd'} stroke="#a37c22" strokeWidth="1.6" />
        <path d={`M${cx - 15} ${y + 44} l3.4-18 11.6 13 11.6-13 3.4 18 z`} fill={`url(#${p}-gold)`} stroke={GOLD_D} strokeWidth="1.5" strokeLinejoin="round" />
        <circle cx={cx - 11.6} cy={y + 24} r="3.4" fill={GOLD} /><circle cx={cx + 11.6} cy={y + 24} r="3.4" fill={GOLD} />
        <rect x={cx - 15} y={y + 44} width="30" height="6" rx="2.5" fill="#8a6414" />
        <Suit kind={suit} x={cx} y={y + h - 27} s={0.66} color={gold ? '#f3e5bd' : '#171106'} />
        <path d={`M${cx - 14} ${y + h - 18} H${cx + 14}`} stroke={gold ? '#f3e5bd' : '#171106'} strokeWidth="3" strokeLinecap="round" />
      </g>) : <Suit kind={suit} x={cx} y={cy - 4} s={1.15} color={c} />}
      <path d={`M${x + 2} ${y + 10} a9 9 0 0 1 9-9 h${w - 34} l-${w * 0.42} ${h - 4} h-${w * 0.34} a9 9 0 0 1 -9-9 z`} fill="#ffffff" opacity="0.16" />
    </g>
  );
}

function CardBack({ p, x, y, w = 62, h = 88, rotate = 0 }: { p: string; x: number; y: number; w?: number; h?: number; rotate?: number }) {
  const cx = x + w / 2, cy = y + h / 2;
  return (
    <g transform={`rotate(${rotate} ${cx} ${cy})`}>
      <rect x={x + 5} y={y + 8} width={w} height={h} rx="9" fill="#000000" opacity="0.55" />
      <rect x={x} y={y} width={w} height={h} rx="9" fill="#0c0c0c" stroke={GOLD} strokeWidth="2" />
      <rect x={x + 6} y={y + 6} width={w - 12} height={h - 12} rx="6" fill={`url(#${p}-back)`} stroke={GOLD} strokeOpacity="0.6" />
      <circle cx={cx} cy={cy} r="14" fill="#0c0c0c" stroke={GOLD} strokeWidth="1.8" />
      <path d={`M${cx} ${cy - 9} l2.8 6.2 6.7.8-4.9 4.6 1.3 6.6-5.9-3.3-5.9 3.3 1.3-6.6-4.9-4.6 6.7-.8z`} fill={`url(#${p}-gold)`} />
    </g>
  );
}

/* ficha de cassino vista de cima, com borda tracejada clássica */
function Chip({ x, y, r, face, edge }: { x: number; y: number; r: number; face: string; edge: string }) {
  return (<g>
    <ellipse cx={x + 2} cy={y + r * 0.62} rx={r} ry={r * 0.4} fill="#000000" opacity="0.5" />
    <ellipse cx={x} cy={y + r * 0.3} rx={r} ry={r * 0.44} fill={face} stroke="#000000" strokeOpacity="0.5" />
    <ellipse cx={x} cy={y} rx={r} ry={r * 0.44} fill={face} stroke={edge} strokeWidth={r * 0.34} strokeDasharray={`${r * 0.56} ${r * 0.5}`} />
    <ellipse cx={x} cy={y} rx={r * 0.56} ry={r * 0.25} fill="#ffffff" opacity="0.14" stroke="#000000" strokeOpacity="0.25" />
    <path d={`M${x} ${y - r * 0.17} l${r * 0.1} ${r * 0.13} ${r * 0.17} ${r * 0.02} -${r * 0.12} ${r * 0.11} ${r * 0.03} ${r * 0.16} -${r * 0.18} -${r * 0.09} -${r * 0.18} ${r * 0.09} ${r * 0.03} -${r * 0.16} -${r * 0.12} -${r * 0.11} ${r * 0.17} -${r * 0.02} z`} fill={edge} opacity="0.9" />
  </g>);
}

function ChipStack({ x, y, r, colors }: { x: number; y: number; r: number; colors: [string, string][] }) {
  return <g>{colors.map(([f, e], i) => <Chip key={i} x={x} y={y - i * r * 0.34} r={r} face={f} edge={e} />)}</g>;
}

function Ball({ x, y, r, color, n, stripe = false }: { x: number; y: number; r: number; color: string; n?: number; stripe?: boolean }) {
  const id = `b${Math.round(x)}-${Math.round(y)}-${r}`;
  return (<g>
    <defs><clipPath id={id}><circle cx={x} cy={y} r={r} /></clipPath></defs>
    <ellipse cx={x + 2} cy={y + r * 0.88} rx={r * 0.95} ry={r * 0.32} fill="#000000" opacity="0.5" />
    <circle cx={x} cy={y} r={r} fill={stripe ? '#fdf6e0' : color} />
    {stripe && <rect x={x - r} y={y - r * 0.46} width={2 * r} height={r * 0.92} fill={color} clipPath={`url(#${id})`} />}
    <circle cx={x} cy={y} r={r} fill="none" stroke="#000000" strokeOpacity="0.35" />
    {n !== undefined && (<g>
      <circle cx={x} cy={y} r={r * 0.54} fill="#fdf6e0" stroke="#000000" strokeOpacity="0.18" />
      <text x={x} y={y + r * 0.32} textAnchor="middle" fontFamily="Georgia, serif" fontWeight="bold" fontSize={r * 0.86} fill="#111111">{n}</text>
    </g>)}
    <ellipse cx={x - r * 0.38} cy={y - r * 0.44} rx={r * 0.32} ry={r * 0.18} fill="#ffffff" opacity="0.95" transform={`rotate(-28 ${x - r * 0.38} ${y - r * 0.44})`} />
    <path d={`M${x - r * 0.7} ${y + r * 0.62} a${r} ${r} 0 0 0 ${r * 1.4} 0`} fill="none" stroke="#ffffff" strokeOpacity="0.35" strokeWidth={r * 0.14} strokeLinecap="round" />
  </g>);
}

/* chão quadriculado em perspectiva, casas grandes */
function CheckerFloor({ top = 102, bottom = 140, cols = 6, rows = 2 }: { top?: number; bottom?: number; cols?: number; rows?: number }) {
  const quads = [];
  const edge = (t: number) => ({ y: top + (bottom - top) * t, l: 26 - 46 * t, r: 174 + 46 * t });
  for (let r = 0; r < rows; r++) {
    const a = edge(r / rows), b = edge((r + 1) / rows);
    for (let c = 0; c < cols; c++) {
      const x = (e: { l: number; r: number }, k: number) => e.l + (e.r - e.l) * (k / cols);
      quads.push(<polygon key={`${r}-${c}`}
        points={`${x(a, c)},${a.y} ${x(a, c + 1)},${a.y} ${x(b, c + 1)},${b.y} ${x(b, c)},${b.y}`}
        fill={(r + c) % 2 ? '#101010' : '#f4ead2'} stroke="#000000" strokeOpacity="0.35" />);
    }
  }
  return (<g>{quads}
    <polygon points={`26,${top} 174,${top} ${174 + 46},${bottom} ${26 - 46},${bottom}`} fill="#000000" opacity="0.18" />
    <line x1="26" y1={top} x2="174" y2={top} stroke={GOLD} strokeWidth="2.4" />
  </g>);
}

/* peças de xadrez clássicas (Staunton) desenhadas como silhueta com luz */
function King({ p, x, y, s, dark }: { p: string; x: number; y: number; s: number; dark?: boolean }) {
  const fill = dark ? `url(#${p}-ebony)` : `url(#${p}-ivory)`;
  const line = dark ? GOLD : '#7a5a10';
  return (<g transform={`translate(${x} ${y}) scale(${s})`} strokeLinejoin="round">
    <ellipse cx="0" cy="2" rx="30" ry="6" fill="#000000" opacity="0.55" />
    <path d="M0 -118 v26 M-11 -108 h22" stroke={dark ? `url(#${p}-gold)` : '#a37c22'} strokeWidth="7" strokeLinecap="round" fill="none" />
    <path d="M-19 -62 C-19 -84 -10 -94 0 -94 C10 -94 19 -84 19 -62 L15 -52 H-15 Z" fill={fill} stroke={line} strokeWidth="2" />
    <path d="M-11 -84 C-6 -89 2 -90 8 -86" fill="none" stroke={dark ? GOLD : '#ffffff'} strokeOpacity={dark ? 0.85 : 0.9} strokeWidth="3.4" strokeLinecap="round" />
    <path d="M-12 -66 v9 M0 -70 v13 M12 -66 v9" stroke={dark ? GOLD : '#c49a3a'} strokeOpacity="0.75" strokeWidth="2.6" strokeLinecap="round" />
    <rect x="-21" y="-52" width="42" height="10" rx="4" fill={`url(#${p}-gold)`} stroke={GOLD_D} strokeWidth="1.6" />
    <path d="M-15 -42 C-13 -28 -11 -18 -17 -8 H17 C11 -18 13 -28 15 -42 Z" fill={fill} stroke={line} strokeWidth="2" />
    <path d="M-8 -38 C-7 -28 -6 -19 -9 -11" fill="none" stroke={dark ? GOLD : '#c49a3a'} strokeOpacity="0.65" strokeWidth="2.6" />
    <path d="M-24 0 L-19 -8 H19 L24 0 Z" fill={fill} stroke={line} strokeWidth="2" />
    <rect x="-24" y="-3" width="48" height="4" fill={`url(#${p}-gold)`} opacity="0.9" />
  </g>);
}

function Queen({ p, x, y, s, dark }: { p: string; x: number; y: number; s: number; dark?: boolean }) {
  const fill = dark ? `url(#${p}-ebony)` : `url(#${p}-ivory)`;
  const line = dark ? GOLD : '#7a5a10';
  return (<g transform={`translate(${x} ${y}) scale(${s})`} strokeLinejoin="round">
    <ellipse cx="0" cy="2" rx="28" ry="6" fill="#000000" opacity="0.55" />
    <path d="M-20 -56 L-24 -88 L-9 -70 L0 -94 L9 -70 L24 -88 L20 -56 Z" fill={fill} stroke={line} strokeWidth="2" />
    <circle cx="-24" cy="-92" r="5" fill={`url(#${p}-gold)`} stroke={GOLD_D} strokeWidth="1.4" />
    <circle cx="0" cy="-99" r="5.6" fill={`url(#${p}-gold)`} stroke={GOLD_D} strokeWidth="1.4" />
    <circle cx="24" cy="-92" r="5" fill={`url(#${p}-gold)`} stroke={GOLD_D} strokeWidth="1.4" />
    <rect x="-21" y="-56" width="42" height="10" rx="4" fill={`url(#${p}-gold)`} stroke={GOLD_D} strokeWidth="1.6" />
    <path d="M-15 -46 C-13 -30 -12 -18 -18 -8 H18 C12 -18 13 -30 15 -46 Z" fill={fill} stroke={line} strokeWidth="2" />
    <path d="M-7 -42 C-6 -30 -6 -19 -9 -11 M7 -42 C6 -30 6 -19 9 -11" fill="none" stroke={dark ? GOLD : '#c49a3a'} strokeOpacity="0.6" strokeWidth="2.4" />
    <path d="M-24 0 L-19 -8 H19 L24 0 Z" fill={fill} stroke={line} strokeWidth="2" />
    <rect x="-24" y="-3" width="48" height="4" fill={`url(#${p}-gold)`} opacity="0.9" />
  </g>);
}

function Knight({ p, x, y, s, dark }: { p: string; x: number; y: number; s: number; dark?: boolean }) {
  const fill = dark ? `url(#${p}-ebony)` : `url(#${p}-ivory)`;
  const line = dark ? GOLD : '#7a5a10';
  return (<g transform={`translate(${x} ${y}) scale(${s})`} strokeLinejoin="round">
    <ellipse cx="0" cy="2" rx="28" ry="6" fill="#000000" opacity="0.55" />
    <path d="M-20 0 L-17 -18 C-24 -24 -28 -30 -27 -37 L-38 -40 C-42 -41 -42 -50 -38 -53 L-24 -60 L-15 -84 L-4 -68 C12 -62 23 -46 24 -26 L24 -6 L5 -13 C-1 -8 -3 -4 -2 0 Z"
      fill={fill} stroke={line} strokeWidth="2.2" />
    <path d="M0 -66 C12 -58 18 -44 19 -27 M-8 -72 C6 -64 14 -48 15 -29" fill="none" stroke={dark ? GOLD : '#c49a3a'} strokeOpacity="0.85" strokeWidth="3" />
    <path d="M12 -54 q6 1 9 5 M14 -42 q6 1 9 4 M15 -30 q5 1 8 3" fill="none" stroke={dark ? GOLD : '#c49a3a'} strokeOpacity="0.85" strokeWidth="2.6" strokeLinecap="round" />
    <circle cx="-17" cy="-55" r="3.4" fill={dark ? GOLD : '#111111'} />
    <circle cx="-34" cy="-47" r="2.2" fill={dark ? GOLD : '#7a5a10'} />
    <path d="M-38 -41 q10 3 18 0 M-22 -34 q5 7 13 8" fill="none" stroke={line} strokeWidth="2.6" strokeLinecap="round" />
    <rect x="-22" y="-6" width="52" height="8" rx="3" fill={`url(#${p}-gold)`} stroke={GOLD_D} strokeWidth="1.4" />
  </g>);
}

function Rook({ p, x, y, s, dark }: { p: string; x: number; y: number; s: number; dark?: boolean }) {
  const fill = dark ? `url(#${p}-ebony)` : `url(#${p}-ivory)`;
  const line = dark ? GOLD : '#7a5a10';
  return (<g transform={`translate(${x} ${y}) scale(${s})`} strokeLinejoin="round">
    <ellipse cx="0" cy="2" rx="27" ry="6" fill="#000000" opacity="0.55" />
    <path d="M-20 -58 V-84 h11 v10 h6 v-10 h6 v10 h6 v-10 h11 V-58 Z" fill={fill} stroke={line} strokeWidth="2" />
    <rect x="-22" y="-58" width="44" height="9" rx="3.5" fill={`url(#${p}-gold)`} stroke={GOLD_D} strokeWidth="1.5" />
    <path d="M-16 -49 L-13 -10 H13 L16 -49 Z" fill={fill} stroke={line} strokeWidth="2" />
    <path d="M-7 -44 V-16 M7 -44 V-16" stroke={dark ? GOLD : '#c49a3a'} strokeOpacity="0.6" strokeWidth="2.6" />
    <path d="M-23 0 L-18 -10 H18 L23 0 Z" fill={fill} stroke={line} strokeWidth="2" />
  </g>);
}

/* ---------------- cenas: um herói por capa ---------------- */

function Scene({ id, p }: { id: string; p: string }) {
  switch (id) {
    case 'chess': return (<g>
      <Stage p={p} cy={62} r={58} floorY={128} />
      <CheckerFloor top={104} bottom={140} cols={6} rows={2} />
      <Rook p={p} x={34} y={122} s={0.72} dark />
      <Queen p={p} x={72} y={126} s={1.02} />
      <King p={p} x={118} y={128} s={1.04} dark />
      <Knight p={p} x={163} y={126} s={0.94} />
      <Sparkle x={26} y={26} s={0.8} /><Sparkle x={178} y={20} s={0.6} o={0.7} />
    </g>);
    case 'checkers': {
      const disc = (x: number, y: number, rx: number, dark: boolean, crown: boolean) => {
        const top = dark ? '#2b2b2b' : '#fdf6e0';
        const side = dark ? '#0a0a0a' : '#d9c491';
        const ring = dark ? GOLD : '#a37c22';
        return (<g>
          <ellipse cx={x} cy={y + rx * 0.52} rx={rx * 1.04} ry={rx * 0.3} fill="#000000" opacity="0.55" />
          {[0.34, 0.17, 0].map((dy, i) => (
            <g key={i}>
              <path d={`M${x - rx} ${y + rx * dy} v${rx * 0.17} a${rx} ${rx * 0.46} 0 0 0 ${2 * rx} 0 v-${rx * 0.17} a${rx} ${rx * 0.46} 0 0 1 -${2 * rx} 0z`} fill={side} stroke={ring} strokeWidth="2" />
              <ellipse cx={x} cy={y + rx * dy} rx={rx} ry={rx * 0.46} fill={top} stroke={ring} strokeWidth="2.4" />
            </g>
          ))}
          <ellipse cx={x} cy={y} rx={rx * 0.68} ry={rx * 0.3} fill="none" stroke={ring} strokeWidth="3" />
          <ellipse cx={x} cy={y} rx={rx * 0.4} ry={rx * 0.17} fill="none" stroke={ring} strokeWidth="2.4" opacity="0.8" />
          <ellipse cx={x - rx * 0.42} cy={y - rx * 0.2} rx={rx * 0.34} ry={rx * 0.11} fill="#ffffff" opacity={dark ? 0.35 : 0.75} transform={`rotate(-16 ${x - rx * 0.42} ${y - rx * 0.2})`} />
          {crown && (<g transform={`translate(${x} ${y - rx * 0.62 + 8})`}>
            <path d="M-17 10 L-20 -12 L-7 0 L0 -17 L7 0 L20 -12 L17 10 Z" fill={`url(#${p}-gold)`} stroke={GOLD_D} strokeWidth="1.8" strokeLinejoin="round" />
            <circle cx="-20" cy="-15" r="3.6" fill={GOLD} stroke={GOLD_D} /><circle cx="0" cy="-20" r="4" fill={GOLD} stroke={GOLD_D} /><circle cx="20" cy="-15" r="3.6" fill={GOLD} stroke={GOLD_D} />
            <rect x="-17" y="10" width="34" height="5" rx="2" fill="#8a6414" />
          </g>)}
        </g>);
      };
      return (<g>
        <Stage p={p} cy={60} r={58} floorY={130} />
        <CheckerFloor top={98} bottom={140} cols={6} rows={2} />
        {disc(58, 92, 40, false, true)}
        {disc(144, 96, 36, true, true)}
        <Sparkle x={100} y={22} s={0.9} />
      </g>);
    }
    case 'domino': {
      const tile = (x: number, y: number, rot: number, l: number, r: number, s = 1) => {
        const spots: Record<number, [number, number][]> = {
          1: [[0, 0]], 2: [[-11, -14], [11, 14]], 3: [[-11, -14], [0, 0], [11, 14]],
          4: [[-11, -14], [11, -14], [-11, 14], [11, 14]],
          5: [[-11, -14], [11, -14], [0, 0], [-11, 14], [11, 14]],
          6: [[-11, -16], [11, -16], [-11, 0], [11, 0], [-11, 16], [11, 16]],
        };
        const half = (n: number, cy: number) => spots[n].map(([dx, dy], k) => (
          <g key={k}>
            <circle cx={dx} cy={cy + dy} r="6" fill="#141414" />
            <circle cx={dx - 2} cy={cy + dy - 2} r="1.9" fill="#ffffff" opacity="0.5" />
          </g>));
        return (
          <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
            <rect x="-27" y="-49" width="62" height="110" rx="12" fill="#000000" opacity="0.55" />
            <rect x="-31" y="-55" width="62" height="110" rx="12" fill={`url(#${p}-ivory)`} stroke="#a37c22" strokeWidth="2.2" />
            <rect x="-26" y="-50" width="52" height="100" rx="9" fill="none" stroke="#a37c22" strokeOpacity="0.5" strokeWidth="1.4" />
            <line x1="-24" y1="0" x2="24" y2="0" stroke="#a37c22" strokeWidth="3" />
            <circle cx="0" cy="0" r="5" fill={`url(#${p}-gold)`} stroke={GOLD_D} strokeWidth="1.4" />
            {half(l, -27)}{half(r, 27)}
            <path d="M-31 -43 a12 12 0 0 1 12-12 h20 l-26 110 h-6 z" fill="#ffffff" opacity="0.18" />
          </g>
        );
      };
      return (<g>
        <Stage p={p} cy={68} r={58} floorY={130} />
        {tile(52, 76, -17, 3, 5, 0.92)}
        {tile(148, 76, 17, 2, 4, 0.92)}
        {tile(100, 72, -3, 6, 6, 1.08)}
        <Sparkle x={182} y={24} s={0.7} o={0.8} />
      </g>);
    }
    case 'velha': return (<g>
      <Stage p={p} cy={68} r={60} floorY={130} />
      <g stroke="#ffffff" strokeOpacity="0.28" strokeWidth="4" strokeLinecap="round">
        <path d="M72 18 V118 M128 18 V118 M26 52 H174 M26 92 H174" />
      </g>
      <g strokeLinecap="round" fill="none">
        <path d="M40 30 L84 74 M84 30 L40 74" stroke="#000000" strokeOpacity="0.55" strokeWidth="17" transform="translate(3 5)" />
        <path d="M40 30 L84 74 M84 30 L40 74" stroke={`url(#${p}-gold)`} strokeWidth="15" />
        <path d="M44 33 L78 67" stroke="#fff6dc" strokeWidth="4" opacity="0.85" />
      </g>
      <circle cx="140" cy="94" r="27" fill="none" stroke="#000000" strokeOpacity="0.55" strokeWidth="16" transform="translate(3 5)" />
      <circle cx="140" cy="94" r="27" fill="none" stroke="#fdf6e0" strokeWidth="14" />
      <path d="M121 76 a27 27 0 0 1 16-9" fill="none" stroke="#ffffff" strokeWidth="4.5" strokeLinecap="round" />
      <path d="M30 104 L176 30" stroke={GOLD} strokeWidth="3.4" strokeDasharray="1 9" strokeLinecap="round" opacity="0.85" />
      <Sparkle x={172} y={116} s={0.8} />
    </g>);
    case 'blackjack': return (<g>
      <Stage p={p} cy={66} r={60} floorY={132} />
      <CardBack p={p} x={14} y={26} rotate={-15} />
      <Card p={p} x={48} y={18} rotate={-6} rank="A" suit="spade" />
      <Card p={p} x={102} y={18} rotate={8} rank="K" suit="heart" gold face />
      <ChipStack x={30} y={124} r={17} colors={[['#111111', '#f4ead2'], ['#8a6414', '#fff6dc']]} />
      <g>
        <circle cx="164" cy="112" r="24" fill="#000000" opacity="0.5" transform="translate(3 5)" />
        <circle cx="164" cy="112" r="24" fill={`url(#${p}-gold)`} stroke={GOLD_D} strokeWidth="2.4" />
        <circle cx="164" cy="112" r="18.5" fill="none" stroke="#7a5a10" strokeWidth="1.8" strokeDasharray="4 3.4" />
        <text x="164" y="121" textAnchor="middle" fontFamily="Georgia, serif" fontWeight="bold" fontSize="24" fill="#2a1c03">21</text>
        <ellipse cx="154" cy="99" rx="8" ry="4" fill="#ffffff" opacity="0.65" transform="rotate(-30 154 99)" />
      </g>
    </g>);
    case 'poker': return (<g>
      <Stage p={p} cy={64} r={60} floorY={132} />
      <Card p={p} x={40} y={14} rotate={-10} rank="A" suit="heart" gold />
      <Card p={p} x={94} y={14} rotate={10} rank="A" suit="spade" />
      <ChipStack x={34} y={126} r={19} colors={[['#111111', '#f4ead2'], ['#f4ead2', '#8a6414'], ['#8a6414', '#fff6dc']]} />
      <ChipStack x={100} y={130} r={21} colors={[['#8a6414', '#fff6dc'], ['#111111', '#f4ead2']]} />
      <ChipStack x={166} y={126} r={19} colors={[['#f4ead2', '#8a6414'], ['#111111', '#f4ead2']]} />
      <Sparkle x={100} y={12} s={0.8} />
    </g>);
    case 'truco': return (<g>
      <Stage p={p} cy={64} r={60} floorY={132} />
      <Card p={p} x={38} y={14} rotate={-10} rank="3" suit="diamond" gold />
      <Card p={p} x={96} y={14} rotate={10} rank="7" suit="spade" />
      <g transform="rotate(-4 100 122)">
        <rect x="52" y="108" width="96" height="30" rx="8" fill="#000000" opacity="0.55" transform="translate(3 4)" />
        <rect x="52" y="108" width="96" height="30" rx="8" fill="#171106" stroke={`url(#${p}-gold)`} strokeWidth="2.6" />
        <text x="100" y="130" textAnchor="middle" fontFamily="Georgia, serif" fontWeight="bold" fontSize="21" letterSpacing="3" fill={GOLD}>TRUCO</text>
      </g>
      {[[24, 118], [38, 128]].map(([x, y], i) => (
        <g key={i}><ellipse cx={x} cy={y} rx="10" ry="7" fill="#e9c979" stroke="#8a6414" strokeWidth="1.6" transform={`rotate(${i * 45 - 20} ${x} ${y})`} />
          <path d={`M${x - 6} ${y} q6-4 12 0`} stroke="#8a6414" strokeWidth="1.8" fill="none" /></g>
      ))}
    </g>);
    case 'sinuca': return (<g>
      <Stage p={p} cy={66} r={62} floorY={132} />
      <polygon points="8,30 192,30 200,124 0,124" fill="#000000" opacity="0.55" transform="translate(0 6)" />
      <polygon points="8,30 192,30 200,124 0,124" fill={`url(#${p}-wood)`} stroke={GOLD_D} strokeWidth="2.4" />
      <polygon points="24,43 176,43 183,111 17,111" fill="#0b0b0b" stroke={GOLD} strokeOpacity="0.75" strokeWidth="2" />
      <polygon points="24,43 176,43 183,111 17,111" fill={`url(#${p}-felt)`} />
      <line x1="64" y1="44" x2="59" y2="110" stroke="#ffffff" strokeOpacity="0.4" strokeWidth="2" />
      <path d="M61 96 a20 20 0 0 1 1-38" fill="none" stroke="#ffffff" strokeOpacity="0.4" strokeWidth="2" />
      {[[58, 36.5], [100, 36.5], [142, 36.5], [54, 117.5], [100, 117.5], [146, 117.5]].map(([x, y], i) => (
        <path key={i} d={`M${x} ${y - 4} L${x + 4} ${y} L${x} ${y + 4} L${x - 4} ${y} z`} fill={GOLD} />
      ))}
      {[[24, 43], [100, 41], [176, 43], [17, 111], [100, 113], [183, 111]].map(([x, y], i) => (
        <g key={i}><circle cx={x} cy={y} r="10" fill="#050505" stroke={`url(#${p}-gold)`} strokeWidth="3" />
          <circle cx={x} cy={y} r="5.5" fill="#000000" /></g>
      ))}
      <Ball x={118} y={77} r={11.5} color="#c49a3a" n={1} />
      <Ball x={138} y={65.5} r={11.5} color="#1c1c1c" n={9} stripe />
      <Ball x={138} y={88.5} r={11.5} color="#f4ead2" n={3} />
      <Ball x={158} y={54} r={11.5} color="#a37c22" n={11} stripe />
      <Ball x={158} y={77} r={11.5} color="#050505" n={8} />
      <Ball x={158} y={100} r={11.5} color="#3d3d3d" n={5} />
      <path d="M56 76 L104 77" stroke="#ffffff" strokeWidth="2.2" strokeDasharray="5 5" opacity="0.9" />
      <Ball x={44} y={77} r={11} color="#ffffff" />
      <circle cx="48" cy="72" r="2" fill="#a37c22" />
      <g strokeLinecap="round">
        <path d="M2 138 L34 88" stroke="#e9c979" strokeWidth="6.5" />
        <path d="M2 138 L18 112" stroke="#171106" strokeWidth="9.5" />
        <path d="M28 97 L34 88" stroke="#fdf6e0" strokeWidth="6.5" />
      </g>
    </g>);
    case 'snake': return (<g>
      <Stage p={p} cy={68} r={60} floorY={132} />
      {[0, 1, 2, 3, 4, 5].map(r => [0, 1, 2, 3, 4, 5, 6, 7].map(c => (
        <rect key={`${r}-${c}`} x={c * 25} y={r * 24 - 4} width="25" height="24" fill={(r + c) % 2 ? '#ffffff' : '#000000'} opacity="0.045" />
      )))}
      <g>
        <circle cx="168" cy="106" r="27" fill={GOLD} opacity="0.16" />
        <ellipse cx="168" cy="126" rx="17" ry="5" fill="#000000" opacity="0.55" />
        <path d="M168 88 c-3.4-5-15-5-18.6 3.6 c-3.6 9.8 5 23.6 12.6 23.6 c2.4 0 3.6-1.2 6-1.2 s3.6 1.2 6 1.2 c7.6 0 16.2-13.8 12.6-23.6 C183 83 171.4 83 168 88z"
          fill={`url(#${p}-ivory)`} stroke="#8a6414" strokeWidth="2.2" />
        <ellipse cx="158" cy="100" rx="5" ry="8.6" fill="#ffffff" opacity="0.85" transform="rotate(18 158 100)" />
        <path d="M168 88 q1-10 9-14" stroke="#5c430c" strokeWidth="3.6" fill="none" strokeLinecap="round" />
        <path d="M177 74 q14-7.4 20 2.6 q-11 8.6-20-2.6z" fill={`url(#${p}-gold)`} stroke={GOLD_D} strokeWidth="1.5" />
      </g>
      <path d="M16 126 C54 132 68 108 54 90 C40 72 62 54 90 58 C116 62 118 40 142 34" fill="none" stroke="#000000" strokeOpacity="0.55" strokeWidth="23" strokeLinecap="round" transform="translate(0 6)" />
      <path d="M8 134 L32 116 L36 138 z" fill="#8a6414" stroke="#5c430c" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M16 126 C54 132 68 108 54 90 C40 72 62 54 90 58 C116 62 118 40 142 34" fill="none" stroke="#5c430c" strokeWidth="25" strokeLinecap="round" />
      <path d="M16 126 C54 132 68 108 54 90 C40 72 62 54 90 58 C116 62 118 40 142 34" fill="none" stroke={`url(#${p}-gold)`} strokeWidth="22" strokeLinecap="round" />
      <path d="M16 126 C54 132 68 108 54 90 C40 72 62 54 90 58 C116 62 118 40 142 34" fill="none" stroke="#5c430c" strokeOpacity="0.8" strokeWidth="22" strokeDasharray="2.6 9.4" />
      <path d="M16 126 C54 132 68 108 54 90 C40 72 62 54 90 58 C116 62 118 40 142 34" fill="none" stroke="#fff6dc" strokeOpacity="0.7" strokeWidth="6" strokeLinecap="round" transform="translate(-3 -4.5)" />
      <g transform="rotate(-13 152 32)">
        <ellipse cx="152" cy="32" rx="25" ry="14.5" fill={`url(#${p}-gold)`} stroke="#5c430c" strokeWidth="2.2" />
        <path d="M132 25 q10-7 22-6 M134 40 q11 6 23 3" fill="none" stroke="#8a6414" strokeWidth="2.2" opacity="0.85" />
        <ellipse cx="143" cy="24" rx="8.5" ry="4" fill="#fff6dc" opacity="0.85" transform="rotate(-18 143 24)" />
        <circle cx="159" cy="26" r="5.4" fill="#ffffff" stroke="#5c430c" strokeWidth="1.6" />
        <ellipse cx="160.6" cy="26" rx="2" ry="4" fill="#0a0a0a" />
        <circle cx="171" cy="35" r="2" fill="#5c430c" />
        <path d="M161 42 q10 2 15-3" fill="none" stroke="#5c430c" strokeWidth="2.4" strokeLinecap="round" />
      </g>
      <path d="M174 36 q11 3 18-1 M192 35 l6-6 M192 35 l7 2" fill="none" stroke="#fdf6e0" strokeWidth="3.2" strokeLinecap="round" />
    </g>);
    case 'paciencia': return (<g>
      <Stage p={p} cy={68} r={60} floorY={132} />
      <CardBack p={p} x={6} y={20} w={54} h={78} rotate={-13} />
      <Card p={p} x={38} y={24} w={62} h={88} rotate={-7} rank="K" suit="spade" face />
      <Card p={p} x={80} y={28} w={62} h={88} rotate={1} rank="Q" suit="heart" gold face />
      <Card p={p} x={122} y={24} w={62} h={88} rotate={9} rank="J" suit="club" face />
    </g>);
    case 'minado': return (<g>
      <Stage p={p} cy={68} r={60} floorY={132} />
      <g>
        {[0, 1, 2].map(r => [0, 1, 2, 3, 4, 5].map(c => (
          <rect key={`${r}-${c}`} x={16 + c * 28.6} y={22 + r * 36} width="26" height="33" rx="4"
            fill={(r + c) % 3 === 0 ? '#d8d8d8' : '#8f8f8f'} stroke="#2b2b2b" strokeWidth="1.6" opacity="0.9" />
        )))}
        <rect x="16" y="22" width="168" height="105" rx="6" fill="#000000" opacity="0.34" />
      </g>
      <text x="29" y="46" textAnchor="middle" fontFamily="Georgia, serif" fontWeight="bold" fontSize="21" fill="#5c430c">1</text>
      <text x="143" y="46" textAnchor="middle" fontFamily="Georgia, serif" fontWeight="bold" fontSize="21" fill="#111111">2</text>
      <text x="29" y="118" textAnchor="middle" fontFamily="Georgia, serif" fontWeight="bold" fontSize="21" fill="#8a6414">3</text>
      <g>
        <ellipse cx="100" cy="122" rx="42" ry="8" fill="#000000" opacity="0.6" />
        <g stroke={GOLD} strokeWidth="11" strokeLinecap="round" opacity="0.9">
          <path d="M100 35 V107 M64 71 H136 M75 46 L125 96 M125 46 L75 96" />
        </g>
        <g stroke="#0a0a0a" strokeWidth="9" strokeLinecap="round">
          <path d="M100 35 V107 M64 71 H136 M75 46 L125 96 M125 46 L75 96" />
        </g>
        <g stroke={GOLD} strokeWidth="2.4" strokeLinecap="round" opacity="0.85">
          <path d="M100 32 V46 M141 71 H127 M129 42 L119 52" />
        </g>
        <circle cx="100" cy="71" r="34" fill={`url(#${p}-ebony)`} stroke={GOLD} strokeOpacity="0.55" strokeWidth="2" />
        <ellipse cx="86" cy="56" rx="13" ry="7.5" fill="#ffffff" opacity="0.9" transform="rotate(-32 86 56)" />
        <path d="M76 92 a30 30 0 0 0 44 4" fill="none" stroke={GOLD} strokeOpacity="0.7" strokeWidth="4" strokeLinecap="round" />
      </g>
      <g>
        <path d="M158 52 V104" stroke="#3a2a06" strokeWidth="5" strokeLinecap="round" />
        <path d="M158 52 L192 62 L158 74 Z" fill={`url(#${p}-gold)`} stroke={GOLD_D} strokeWidth="2" strokeLinejoin="round" />
        <ellipse cx="158" cy="107" rx="11" ry="4" fill="#111111" stroke={GOLD} strokeOpacity="0.6" />
      </g>
    </g>);
    case 'tetris': {
      const block = (x: number, y: number, s: number, fill: string, key: string) => (
        <g key={key}>
          <rect x={x} y={y} width={s} height={s} rx="3.5" fill={fill} stroke="#050505" strokeWidth="2" />
          <path d={`M${x + 3} ${y + s - 3} V${y + 3} H${x + s - 3}`} stroke="#ffffff" strokeOpacity="0.75" strokeWidth="3.4" fill="none" />
          <path d={`M${x + s - 3} ${y + 3} V${y + s - 3} H${x + 3}`} stroke="#000000" strokeOpacity="0.4" strokeWidth="3.4" fill="none" />
          <rect x={x + s * 0.3} y={y + s * 0.3} width={s * 0.4} height={s * 0.4} rx="2.5" fill="#ffffff" opacity="0.2" />
        </g>
      );
      const s = 24, ox = 28, oy = 14;
      const stack: [number, number, string][] = [
        [0, 4, '#fdf6e0'], [1, 4, '#c49a3a'], [2, 4, '#fdf6e0'], [3, 4, '#2b2b2b'], [4, 4, '#c49a3a'], [5, 4, '#fdf6e0'],
        [0, 3, '#c49a3a'], [1, 3, '#fdf6e0'], [3, 3, '#2b2b2b'], [4, 3, '#8a6414'], [5, 3, '#8a6414'],
        [0, 2, '#8a6414'], [4, 2, '#fdf6e0'], [5, 2, '#c49a3a'],
      ];
      return (<g>
        <Stage p={p} cy={68} r={62} floorY={136} />
        <rect x={ox - 9} y={oy - 9} width={6 * s + 18} height={5 * s + 18} rx="10" fill="#080808" fillOpacity="0.82" stroke={GOLD} strokeOpacity="0.55" strokeWidth="2.2" />
        {[0, 1, 2, 3, 4, 5].map(i => <line key={`v${i}`} x1={ox + i * s} y1={oy} x2={ox + i * s} y2={oy + 5 * s} stroke="#ffffff" strokeOpacity="0.07" />)}
        {[0, 1, 2, 3, 4].map(i => <line key={`h${i}`} x1={ox} y1={oy + i * s} x2={ox + 6 * s} y2={oy + i * s} stroke="#ffffff" strokeOpacity="0.07" />)}
        {stack.map(([c, r, f], i) => block(ox + c * s, oy + r * s, s, f, `s${i}`))}
        <g opacity="0.32">{[[2, 3], [2, 2]].map(([c, r], i) => block(ox + c * s, oy + r * s, s, '#e9c979', `g${i}`))}</g>
        {[[1, 0], [2, 0], [3, 0], [2, 1]].map(([c, r], i) => block(ox + c * s, oy + r * s, s, `url(#${p}-gold)`, `t${i}`))}
        <path d="M88 6 v5 M82 8 l6 5 6-5" stroke={GOLD} strokeWidth="3" fill="none" strokeLinecap="round" opacity="0" />
      </g>);
    }
    case 'pinball': return (<g>
      <Stage p={p} cy={68} r={62} floorY={134} />
      <polygon points="46,4 154,4 184,136 16,136" fill="#080808" fillOpacity="0.88" stroke={GOLD} strokeOpacity="0.6" strokeWidth="2.4" />
      <polygon points="56,13 144,13 168,127 32,127" fill="#111111" />
      {[[64, 34], [136, 34], [50, 76], [150, 76], [70, 108], [130, 108]].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="3.4" fill={i % 2 ? GOLD : '#fdf6e0'} opacity="0.95" />
      ))}
      <rect x="70" y="15" width="60" height="18" rx="4" fill="#050505" stroke={GOLD} strokeOpacity="0.7" />
      <text x="100" y="29" textAnchor="middle" fontFamily="'Courier New', monospace" fontWeight="bold" fontSize="14" fill={GOLD}>250000</text>
      {([[66, 58], [134, 58], [100, 88]] as const).map(([x, y], i) => (
        <g key={i}>
          <circle cx={x} cy={y} r="21" fill={GOLD} opacity="0.22" />
          <circle cx={x} cy={y + 3} r="16.5" fill="#5c430c" />
          <circle cx={x} cy={y} r="16.5" fill="#fdf6e0" stroke={`url(#${p}-gold)`} strokeWidth="5.5" />
          <circle cx={x} cy={y} r="7" fill={`url(#${p}-gold)`} stroke={GOLD_D} strokeWidth="1.6" />
          <ellipse cx={x - 6} cy={y - 8} rx="5.5" ry="3" fill="#ffffff" transform={`rotate(-30 ${x - 6} ${y - 8})`} />
        </g>
      ))}
      <path d="M42 46 q-7 40 5 68 M158 46 q7 40-5 68" stroke={GOLD} strokeWidth="3.6" fill="none" strokeLinecap="round" opacity="0.85" />
      <g>
        <circle cx="122" cy="112" r="11" fill={`url(#${p}-chrome)`} stroke="#4a4a4a" strokeWidth="1.6" />
        <ellipse cx="117.5" cy="107.5" rx="4" ry="2.5" fill="#ffffff" transform="rotate(-30 117.5 107.5)" />
        <path d="M112 102 q-16-10-28-5 M114 120 q-18 3-30-7" stroke="#fdf6e0" strokeWidth="3" fill="none" strokeLinecap="round" opacity="0.75" />
      </g>
      <g strokeLinecap="round">
        <path d="M48 130 L84 116" stroke="#fdf6e0" strokeWidth="9" />
        <path d="M152 130 L116 116" stroke="#fdf6e0" strokeWidth="9" />
        <path d="M48 130 L84 116" stroke={GOLD} strokeWidth="4" />
        <path d="M152 130 L116 116" stroke={GOLD} strokeWidth="4" />
      </g>
      <circle cx="48" cy="130" r="6" fill={`url(#${p}-gold)`} stroke={GOLD_D} />
      <circle cx="152" cy="130" r="6" fill={`url(#${p}-gold)`} stroke={GOLD_D} />
    </g>);
    case 'racing': return (<g>
      <Stage p={p} cx={112} cy={56} r={58} floorY={126} />
      <circle cx="182" cy="22" r="13" fill={`url(#${p}-gold)`} opacity="0.95" />
      <circle cx="182" cy="22" r="21" fill={GOLD} opacity="0.18" />
      <g stroke={GOLD} strokeWidth="5" strokeLinecap="round" opacity="0.9">
        <path d="M4 40 H40 M0 58 H28 M10 23 H34" />
      </g>
      <polygon points="0,140 200,140 200,118 0,118" fill="#0a0a0a" />
      <path d="M0 118 H200" stroke={GOLD} strokeWidth="3" />
      {[0, 1, 2, 3, 4, 5, 6, 7].map(i => <rect key={i} x={i * 26} y="129" width="13" height="9" fill={i % 2 ? '#fdf6e0' : '#0a0a0a'} />)}
      <ellipse cx="100" cy="118" rx="84" ry="9" fill="#000000" opacity="0.6" />
      {/* esportivo baixo, nariz à esquerda, aerofólio atrás */}
      <g strokeLinejoin="round">
        <path d="M168 52 L156 74" stroke={GOLD} strokeWidth="6" strokeLinecap="round" />
        <rect x="144" y="44" width="50" height="9" rx="4.5" fill="#0a0a0a" stroke={GOLD} strokeWidth="2" transform="rotate(-5 169 48)" />
        <path d="M8 104 C14 92 34 85 58 81 L86 56 C95 47 112 45 125 52 L144 68 C166 72 184 85 190 99 L191 108 L164 108 A17 17 0 0 0 130 108 L76 108 A17 17 0 0 0 42 108 L10 108 Z"
          fill={`url(#${p}-car)`} stroke="#050505" strokeWidth="2.6" />
        <path d="M68 80 L90 58 C97 51 110 50 119 54 L135 68 C116 63 88 66 68 80 Z" fill="#fdf6e0" stroke="#050505" strokeWidth="2.2" />
        <path d="M104 54 L102 68" stroke="#050505" strokeWidth="3" />
        <path d="M18 94 C62 83 142 83 184 96" fill="none" stroke="#fff6dc" strokeWidth="3.6" opacity="0.9" />
        <path d="M84 84 q4 12 2 22 M132 82 q6 12 5 24" fill="none" stroke="#5c430c" strokeWidth="2.6" opacity="0.75" />
        <rect x="42" y="102" width="106" height="6" fill="#0a0a0a" opacity="0.85" />
        <path d="M12 97 h18 M168 97 h17" stroke="#fff6dc" strokeWidth="6" strokeLinecap="round" />
      </g>
      {[[59, 108], [147, 108]].map(([x, y], i) => (
        <g key={i}>
          <circle cx={x} cy={y} r="17" fill="#050505" stroke="#000000" strokeWidth="2.6" />
          <circle cx={x} cy={y} r="9.5" fill="#161616" stroke={GOLD} strokeWidth="2.8" />
          <path d={`M${x - 8.5} ${y} H${x + 8.5} M${x} ${y - 8.5} V${y + 8.5} M${x - 6} ${y - 6} L${x + 6} ${y + 6} M${x + 6} ${y - 6} L${x - 6} ${y + 6}`} stroke={GOLD} strokeWidth="2.4" />
          <circle cx={x} cy={y} r="2.8" fill="#fdf6e0" />
        </g>
      ))}
      <path d="M10 112 q-9 1-13 6 q10 4 18 0z" fill={GOLD} opacity="0.95" />
    </g>);
    case 'basket': return (<g>
      <Stage p={p} cy={64} r={60} floorY={132} />
      {[[26, 14], [174, 14]].map(([x, y], i) => (
        <g key={i}><polygon points={`${x},${y} ${x - 30},110 ${x + 34},110`} fill="#fff6dc" opacity="0.09" />
          <circle cx={x} cy={y} r="5" fill="#fff6dc" /></g>
      ))}
      <polygon points="0,140 200,140 200,120 0,120" fill={`url(#${p}-wood)`} />
      <path d="M0 120 H200" stroke={GOLD} strokeWidth="3" />
      <ellipse cx="100" cy="130" rx="48" ry="7.5" fill="none" stroke="#fdf6e0" strokeWidth="2.8" opacity="0.85" />
      <rect x="95" y="2" width="10" height="24" fill="#111111" stroke={GOLD} strokeOpacity="0.6" />
      <rect x="54" y="22" width="92" height="58" rx="7" fill="#fdf6e0" fillOpacity="0.16" stroke="#fdf6e0" strokeWidth="4" />
      <rect x="80" y="44" width="40" height="30" fill="none" stroke={GOLD} strokeWidth="4" />
      <ellipse cx="100" cy="84" rx="23" ry="6.5" fill="none" stroke={`url(#${p}-gold)`} strokeWidth="5.5" />
      <g stroke="#fdf6e0" strokeWidth="2.6" fill="none" opacity="0.97">
        <path d="M79 86 L88 118 M121 86 L112 118 M90 87 L94 118 M110 87 L106 118 M100 88 V119" />
        <path d="M82 97 H118 M85 108 H115 M88 118 H112" />
        <path d="M79 86 L112 118 M121 86 L88 118" opacity="0.5" />
      </g>
      <path d="M22 126 C34 88 56 64 84 68" stroke={GOLD} strokeWidth="3.2" strokeDasharray="1 10" fill="none" strokeLinecap="round" />
      <g>
        <ellipse cx="46" cy="126" rx="24" ry="6" fill="#000000" opacity="0.55" />
        <circle cx="46" cy="100" r="26" fill={`url(#${p}-ball)`} stroke="#5c430c" strokeWidth="2.8" />
        <path d="M20 100 H72 M46 74 V126 M27 82 C39 94 39 106 27 118 M65 82 C53 94 53 106 65 118" stroke="#3a2a06" strokeWidth="2.8" fill="none" />
        <ellipse cx="36" cy="88" rx="7.5" ry="4.4" fill="#fff6dc" opacity="0.9" transform="rotate(-32 36 88)" />
      </g>
      <Sparkle x={168} y={104} s={0.8} />
    </g>);
    case 'space': return (<g>
      <Stage p={p} cx={92} cy={66} r={60} floorY={134} />
      {[[20, 24, 1], [52, 12, 0.65], [158, 18, 0.8], [184, 58, 0.6], [26, 76, 0.6], [176, 122, 0.85], [40, 124, 0.55]].map(([x, y, s], i) => (
        <Sparkle key={i} x={x} y={y} s={s} o={0.95} />
      ))}
      <g>
        <circle cx="162" cy="104" r="25" fill={`url(#${p}-planet)`} stroke="#050505" strokeWidth="2.2" />
        <path d="M142 94 q20-9 40 0 M140 108 q22 10 44 0" stroke="#ffffff" strokeOpacity="0.4" strokeWidth="3.6" fill="none" />
        <ellipse cx="162" cy="107" rx="41" ry="10.5" fill="none" stroke={`url(#${p}-gold)`} strokeWidth="4.4" transform="rotate(-14 162 107)" />
        <ellipse cx="152" cy="90" rx="8" ry="4.4" fill="#ffffff" opacity="0.75" transform="rotate(-28 152 90)" />
      </g>
      <g transform="rotate(16 88 72)">
        <path d="M74 108 C66 74 70 38 88 6 C106 38 110 74 102 108 L88 98 Z" fill="#000000" opacity="0.5" transform="translate(5 6)" />
        <path d="M72 92 L40 128 L74 116 M104 92 L136 128 L102 116" fill={`url(#${p}-gold)`} stroke="#5c430c" strokeWidth="2.4" strokeLinejoin="round" />
        <path d="M74 108 C66 74 70 38 88 6 C106 38 110 74 102 108 L88 98 Z" fill={`url(#${p}-hull)`} stroke="#111111" strokeWidth="2.6" strokeLinejoin="round" />
        <path d="M76 78 C84 84 92 84 100 78" fill="none" stroke={GOLD} strokeWidth="5" strokeLinecap="round" />
        <circle cx="88" cy="48" r="13.5" fill="#171106" stroke={`url(#${p}-gold)`} strokeWidth="4" />
        <ellipse cx="83" cy="42" rx="5.5" ry="3.4" fill="#ffffff" transform="rotate(-32 83 42)" />
        <path d="M76 108 h24 l-5 12 H81 z" fill="#111111" stroke={GOLD} strokeOpacity="0.7" />
        <path d="M80 120 C82 132 85 138 88 142 C91 138 94 132 96 120 Z" fill={GOLD} />
        <path d="M84 120 C85 128 86 132 88 136 C90 132 91 128 92 120 Z" fill="#fff6dc" />
      </g>
    </g>);
    default: return <circle cx="100" cy="70" r="32" fill="none" stroke={GOLD} strokeWidth="6" />;
  }
}

/* ---------------- moldura, fundos e materiais ---------------- */

function Defs({ p }: { p: string }) {
  return (
    <defs>
      <radialGradient id={`${p}-bg`} cx="0.5" cy="0.38" r="0.95">
        <stop offset="0%" stopColor="#262626" /><stop offset="52%" stopColor="#0d0d0d" /><stop offset="100%" stopColor="#000000" />
      </radialGradient>
      <radialGradient id={`${p}-halo`} cx="0.5" cy="0.5" r="0.5">
        <stop offset="0%" stopColor={GOLD} stopOpacity="0.34" /><stop offset="62%" stopColor={GOLD} stopOpacity="0.1" /><stop offset="100%" stopColor={GOLD} stopOpacity="0" />
      </radialGradient>
      <radialGradient id={`${p}-floor`} cx="0.5" cy="0.5" r="0.5">
        <stop offset="0%" stopColor={GOLD} stopOpacity="0.34" /><stop offset="100%" stopColor={GOLD} stopOpacity="0" />
      </radialGradient>
      <radialGradient id={`${p}-vig`} cx="0.5" cy="0.46" r="0.8">
        <stop offset="64%" stopColor="#000000" stopOpacity="0" /><stop offset="100%" stopColor="#000000" stopOpacity="0.55" />
      </radialGradient>
      {/* dourado metálico: banda especular clara, corpo quente, sombra profunda */}
      <linearGradient id={`${p}-gold`} x1="0" y1="0" x2="0.85" y2="1">
        <stop offset="0%" stopColor="#fff3cf" /><stop offset="26%" stopColor="#f0d48a" />
        <stop offset="52%" stopColor="#c49a3a" /><stop offset="76%" stopColor="#8a6414" /><stop offset="100%" stopColor="#e9c979" />
      </linearGradient>
      <linearGradient id={`${p}-ivory`} x1="0" y1="0" x2="0.75" y2="1">
        <stop offset="0%" stopColor="#ffffff" /><stop offset="48%" stopColor="#fdf6e0" />
        <stop offset="82%" stopColor="#e8d5a4" /><stop offset="100%" stopColor="#cbb273" />
      </linearGradient>
      <linearGradient id={`${p}-ebony`} x1="0" y1="0" x2="0.75" y2="1">
        <stop offset="0%" stopColor="#5c5c5c" /><stop offset="34%" stopColor="#232323" />
        <stop offset="72%" stopColor="#0a0a0a" /><stop offset="100%" stopColor="#000000" />
      </linearGradient>
      <linearGradient id={`${p}-wood`} x1="0" y1="0" x2="1" y2="0.35">
        <stop offset="0%" stopColor="#7a5a10" /><stop offset="42%" stopColor="#4a3608" />
        <stop offset="78%" stopColor="#2e2104" /><stop offset="100%" stopColor="#171106" />
      </linearGradient>
      <linearGradient id={`${p}-card`} x1="0" y1="0" x2="0.7" y2="1">
        <stop offset="0%" stopColor="#ffffff" /><stop offset="58%" stopColor="#fdf6e0" /><stop offset="100%" stopColor="#ecd9a8" />
      </linearGradient>
      <pattern id={`${p}-back`} width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="10" height="10" fill="#111111" /><path d="M0 0 H10 M0 0 V10" stroke={GOLD} strokeOpacity="0.42" strokeWidth="1.5" />
      </pattern>
      <pattern id={`${p}-felt`} width="8" height="8" patternUnits="userSpaceOnUse">
        <circle cx="2" cy="2" r="1" fill="#ffffff" opacity="0.09" /><circle cx="6" cy="6" r="1" fill="#000000" opacity="0.2" />
      </pattern>
      <pattern id={`${p}-grain`} width="30" height="30" patternUnits="userSpaceOnUse">
        <circle cx="4" cy="6" r="1.1" fill="#ffffff" opacity="0.09" /><circle cx="20" cy="17" r="0.9" fill="#ffffff" opacity="0.06" />
        <circle cx="11" cy="25" r="0.8" fill="#000000" opacity="0.2" />
      </pattern>
      <radialGradient id={`${p}-chrome`} cx="0.34" cy="0.28" r="0.95">
        <stop offset="0%" stopColor="#ffffff" /><stop offset="42%" stopColor="#e8e2d2" />
        <stop offset="78%" stopColor="#8f8f8f" /><stop offset="100%" stopColor="#2b2b2b" />
      </radialGradient>
      <linearGradient id={`${p}-car`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#f0d48a" /><stop offset="42%" stopColor="#c49a3a" />
        <stop offset="78%" stopColor="#7a5a10" /><stop offset="100%" stopColor="#2e2104" />
      </linearGradient>
      <radialGradient id={`${p}-ball`} cx="0.35" cy="0.28" r="0.98">
        <stop offset="0%" stopColor="#f0d48a" /><stop offset="55%" stopColor="#c49a3a" /><stop offset="100%" stopColor="#7a5a10" />
      </radialGradient>
      <radialGradient id={`${p}-planet`} cx="0.35" cy="0.28" r="0.98">
        <stop offset="0%" stopColor="#f7e3ae" /><stop offset="55%" stopColor="#c49a3a" /><stop offset="100%" stopColor="#171106" />
      </radialGradient>
      <linearGradient id={`${p}-hull`} x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stopColor="#ffffff" /><stop offset="52%" stopColor="#f4ead2" /><stop offset="100%" stopColor="#b8a06a" />
      </linearGradient>
    </defs>
  );
}

function Frame({ p, w, h }: { p: string; w: number; h: number }) {
  return (<g>
    <rect width={w} height={h} fill={`url(#${p}-vig)`} />
    <rect x="3" y="3" width={w - 6} height={h - 6} fill="none" stroke={`url(#${p}-gold)`} strokeOpacity="0.85" strokeWidth="2.2" />
    <rect x="7.5" y="7.5" width={w - 15} height={h - 15} fill="none" stroke={GOLD} strokeOpacity="0.32" />
    {([[3, 3, 1, 1], [w - 3, 3, -1, 1], [3, h - 3, 1, -1], [w - 3, h - 3, -1, -1]] as const).map(([x, y, sx, sy], i) => (
      <path key={i} d={`M${x + 15 * sx} ${y} H${x} V${y + 15 * sy}`} fill="none" stroke={GOLD} strokeWidth="3.6" strokeLinecap="round" />
    ))}
  </g>);
}

export function GameCover({ id, name }: { id: string; name: string }) {
  const p = useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <svg className="game-cover" viewBox="0 0 200 140" role="img" aria-label={`Capa de ${name}`} preserveAspectRatio="xMidYMid slice">
      <Defs p={p} />
      <rect width="200" height="140" fill={`url(#${p}-bg)`} />
      <rect width="200" height="140" fill={`url(#${p}-grain)`} />
      <Scene id={id} p={p} />
      <Frame p={p} w={200} h={140} />
    </svg>
  );
}

/* ---------------- produtos da loja: mesma coleção ---------------- */

function ProductScene({ id, p }: { id: string; p: string }) {
  switch (id) {
    case 'dragao': return (<g>
      <circle cx="58" cy="44" r="40" fill={`url(#${p}-halo)`} />
      <circle cx="58" cy="44" r="40" fill="none" stroke={GOLD} strokeOpacity="0.32" strokeWidth="1.3" />
      <ellipse cx="58" cy="84" rx="44" ry="6" fill="#000000" opacity="0.55" />
      {/* dragão dourado de perfil: chifres, crista, boca aberta com presas */}
      <path d="M40 24 L14 8 L36 16 L26 -4 L48 14 C62 8 78 13 87 25 L102 33 C106 35 105 42 100 43 L86 45 L98 53 C100 57 96 61 91 59 L77 54 C79 65 73 75 62 79 L70 89 L50 82 C34 85 22 77 20 63 C18 45 26 30 40 24 Z"
        fill={`url(#${p}-gold)`} stroke="#5c430c" strokeWidth="2.4" strokeLinejoin="round" transform="translate(-2 4)" />
      <path d="M24 44 L8 38 L22 54 L10 56 L26 66" fill="none" stroke={GOLD} strokeWidth="4" strokeLinejoin="round" strokeLinecap="round" />
      <path d="M30 62 C28 46 36 34 48 29 M40 73 C38 59 44 47 55 42" fill="none" stroke="#5c430c" strokeOpacity="0.7" strokeWidth="2.6" />
      {[[36, 50], [48, 42], [60, 50], [44, 63], [58, 65]].map(([x, y], i) => (
        <path key={i} d={`M${x - 7} ${y} a7.5 7.5 0 0 1 14 0`} fill="none" stroke="#5c430c" strokeOpacity="0.75" strokeWidth="2" />
      ))}
      <path d="M62 28 q10-7 20-3" fill="none" stroke="#5c430c" strokeWidth="3.6" strokeLinecap="round" />
      <circle cx="73" cy="35" r="4.8" fill="#fff6dc" stroke="#5c430c" strokeWidth="1.6" />
      <ellipse cx="74.6" cy="35" rx="1.8" ry="3.4" fill="#0a0a0a" />
      <circle cx="96" cy="40" r="2.4" fill="#5c430c" />
      <path d="M88 48 L104 52 L90 58 Z" fill="#171106" />
      <path d="M90 49 l3 7 4-6 M84 57 l2.4 7 5-6" fill="#fdf6e0" stroke="#8a6414" strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M100 46 q13 0 17-10 M94 56 q13 5 20-2" fill="none" stroke={GOLD} strokeWidth="3" strokeLinecap="round" />
      <g>
        <circle cx="104" cy="78" r="11" fill={`url(#${p}-ivory)`} stroke={GOLD_D} strokeWidth="2" />
        <ellipse cx="100" cy="73" rx="4.2" ry="2.4" fill="#ffffff" transform="rotate(-30 100 73)" />
      </g>
      <Sparkle x={14} y={24} s={0.7} />
    </g>);
    case 'moldura': return (<g>
      <circle cx="60" cy="45" r="41" fill={`url(#${p}-halo)`} />
      {[[14, 14], [106, 12], [104, 78], [14, 76]].map(([x, y], i) => <Sparkle key={i} x={x} y={y} s={i % 2 ? 0.55 : 0.8} />)}
      <ellipse cx="60" cy="84" rx="42" ry="5.5" fill="#000000" opacity="0.55" />
      <rect x="24" y="10" width="72" height="70" rx="10" fill="#0a0a0a" fillOpacity="0.72" stroke={`url(#${p}-gold)`} strokeWidth="5" />
      <rect x="33" y="19" width="54" height="52" rx="7" fill="none" stroke={GOLD} strokeOpacity="0.6" strokeWidth="2" />
      {([[24, 10], [96, 10], [24, 80], [96, 80]] as const).map(([x, y], i) => (
        <g key={i}><circle cx={x} cy={y} r="6" fill={`url(#${p}-gold)`} stroke={GOLD_D} strokeWidth="1.6" />
          <circle cx={x - 2} cy={y - 2} r="1.8" fill="#ffffff" opacity="0.85" /></g>
      ))}
      <path d="M60 26 l5.4 12.4 13.4 1.4-10 9 2.8 13.2L60 55.4l-11.6 6.6 2.8-13.2-10-9 13.4-1.4z"
        fill={`url(#${p}-gold)`} stroke={GOLD_D} strokeWidth="2" strokeLinejoin="round" />
      <ellipse cx="50" cy="36" rx="7" ry="3.6" fill="#ffffff" opacity="0.55" transform="rotate(-28 50 36)" />
    </g>);
    case 'tabuleiro': return (<g>
      <circle cx="60" cy="42" r="40" fill={`url(#${p}-halo)`} />
      <g transform="translate(5 0) scale(0.5 1)"><CheckerFloor top={58} bottom={90} cols={6} rows={2} /></g>
      <g transform="translate(-40 -38) scale(0.6)"><King p={p} x={167} y={178} s={0.82} /></g>
      <g transform="translate(-40 -38) scale(0.6)"><Knight p={p} x={105} y={180} s={0.66} dark /></g>
      <g transform="translate(-40 -38) scale(0.6)"><Rook p={p} x={228} y={180} s={0.66} dark /></g>
      <Sparkle x={16} y={16} s={0.7} /><Sparkle x={106} y={14} s={0.55} o={0.8} />
    </g>);
    case 'ninja': return (<g>
      <circle cx="56" cy="45" r="41" fill={`url(#${p}-halo)`} />
      <ellipse cx="56" cy="85" rx="38" ry="5.5" fill="#000000" opacity="0.55" />
      {/* katana atrás do ombro */}
      <g transform="rotate(24 100 45)">
        <rect x="95" y="2" width="9" height="62" rx="4" fill={`url(#${p}-chrome)`} stroke="#4a4a4a" strokeWidth="1.6" />
        <rect x="91" y="62" width="17" height="7" rx="3" fill={`url(#${p}-gold)`} stroke={GOLD_D} />
        <rect x="94.5" y="69" width="10" height="20" rx="4" fill="#111111" stroke={GOLD} strokeOpacity="0.7" />
      </g>
      {/* capuz */}
      <path d="M56 4 C80 4 94 21 94 45 C94 69 78 86 56 86 C34 86 18 69 18 45 C18 21 32 4 56 4 Z"
        fill={`url(#${p}-ebony)`} stroke={GOLD} strokeWidth="2.8" />
      <path d="M28 26 C38 13 74 13 84 26" fill="none" stroke="#ffffff" strokeOpacity="0.35" strokeWidth="3.4" strokeLinecap="round" />
      {/* faixa dourada com nó e pontas */}
      <path d="M56 6 q6-8 18-8 M56 6 q-4-8-16-9" fill="none" stroke={GOLD} strokeWidth="5" strokeLinecap="round" transform="translate(0 7)" />
      <circle cx="56" cy="13" r="5.4" fill={`url(#${p}-gold)`} stroke={GOLD_D} strokeWidth="1.6" />
      {/* olhos: faixa de pele marfim, olhar feroz */}
      <rect x="24" y="34" width="64" height="22" rx="7" fill={`url(#${p}-ivory)`} stroke="#8a6414" strokeWidth="1.8" />
      <path d="M31 40 L47 45 M81 40 L65 45" stroke="#111111" strokeWidth="4.4" strokeLinecap="round" />
      <ellipse cx="40" cy="49" rx="5.4" ry="3.2" fill="#111111" />
      <ellipse cx="72" cy="49" rx="5.4" ry="3.2" fill="#111111" />
      <circle cx="41.6" cy="48" r="1.4" fill="#ffffff" /><circle cx="73.6" cy="48" r="1.4" fill="#ffffff" />
      {/* máscara inferior com dobras */}
      <path d="M30 64 q26 11 52 0 M36 74 q20 8 40 0" stroke={GOLD} strokeOpacity="0.55" strokeWidth="3" fill="none" strokeLinecap="round" />
    </g>);
    default: return <circle cx="60" cy="45" r="24" fill="none" stroke={GOLD} strokeWidth="5" />;
  }
}

export function ProductIcon({ id }: { id: string }) {
  const p = useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <svg className="product-svg" viewBox="0 0 120 90" role="img" aria-hidden="true">
      <Defs p={p} />
      <rect width="120" height="90" rx="8" fill={`url(#${p}-bg)`} />
      <rect width="120" height="90" rx="8" fill={`url(#${p}-grain)`} />
      <ProductScene id={id} p={p} />
      <Frame p={p} w={120} h={90} />
    </svg>
  );
}
