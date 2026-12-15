// Capas premium da Arena, desenhadas em SVG em código — nenhum emoji, nenhuma imagem externa.
// Paleta definida por dan: SOMENTE preto, dourado e branco (tons e degradês das três).
// Cada capa é uma cena em camadas sobre fundo preto profundo: elementos em branco/marfim
// com luz e sombra, detalhes em dourado metálico, profundidade e reflexo.
// Assinatura da casa: filete dourado duplo com cantos ornamentais em todas as capas.
import { useId } from 'react';

const GOLD = '#e7c77f';
const GOLD_D = '#9c7a26';
const INK = '#332507';

const PALETTES: Record<string, [string, string, string]> = {
  chess: ['#1c1c1c', '#070707', '#d9b66d'],
  checkers: ['#1c1c1c', '#070707', '#e7c77f'],
  domino: ['#141414', '#0d0d0d', '#f0d48a'],
  velha: ['#141414', '#0d0d0d', '#f7e3ae'],
  blackjack: ['#141414', '#0d0d0d', '#e7c77f'],
  poker: ['#141414', '#070707', '#e7c77f'],
  truco: ['#141414', '#070707', '#d9b66d'],
  sinuca: ['#141414', '#070707', '#e7c77f'],
  pinball: ['#141414', '#070707', '#e7c77f'],
  racing: ['#141414', '#070707', '#d9b66d'],
  basket: ['#1c1c1c', '#070707', '#d9b66d'],
  snake: ['#141414', '#070707', '#e7c77f'],
  paciencia: ['#141414', '#0d0d0d', '#e7c77f'],
  minado: ['#1c1c1c', '#0d0d0d', '#d9b66d'],
  tetris: ['#141414', '#070707', '#e7c77f'],
  space: ['#141414', '#070707', '#f0d48a'],
};

/* ---------- peças reutilizáveis ---------- */

function Suit({ kind, x, y, s, color }: { kind: string; x: number; y: number; s: number; color: string }) {
  const paths: Record<string, string> = {
    spade: 'M0 -14 C-11 0 -19 6 -19 13 a8.5 8.5 0 0 0 14 6 C-6 24 -8 28 -12 31 h24 c-4-3-6-7-7-12 a8.5 8.5 0 0 0 14-6 c0-7-8-13-19-27z',
    heart: 'M0 16 C-16 2 -20 -4 -20 -11 a10 10 0 0 1 20-3 a10 10 0 0 1 20 3 c0 7-4 13-20 27z',
    diamond: 'M0 -18 L14 0 L0 18 L-14 0 Z',
    club: 'M0 -18 a9.5 9.5 0 1 1 -1 19 a9.5 9.5 0 1 1 -13 8 a9.5 9.5 0 1 1 13-8 C-2 6-1 2 0-1 c1 3 2 7 1 10 a9.5 9.5 0 1 1 13-8 a9.5 9.5 0 1 1 -13-8 a9.5 9.5 0 1 1 -1-19z',
  };
  return <path d={paths[kind]} transform={`translate(${x} ${y}) scale(${s})`} fill={color} />;
}

function PlayingCard({ p, x, y, w = 54, h = 78, rotate = 0, rank, suit, red = false, face = false }:
  { p: string; x: number; y: number; w?: number; h?: number; rotate?: number; rank: string; suit: string; red?: boolean; face?: boolean }) {
  const c = red ? '#86651a' : '#0d0d0d';
  return (
    <g transform={`rotate(${rotate} ${x + w / 2} ${y + h / 2})`}>
      <rect x={x + 3} y={y + 5} width={w} height={h} rx="7" fill="#000000" opacity="0.38" />
      <rect x={x} y={y} width={w} height={h} rx="7" fill={`url(#${p}-card)`} stroke="#b08d35" strokeWidth="1.4" />
      <rect x={x + 3.5} y={y + 3.5} width={w - 7} height={h - 7} rx="5" fill="none" stroke={c} strokeOpacity="0.28" />
      <text x={x + 7} y={y + 19} fontFamily="Georgia, 'Times New Roman', serif" fontWeight="bold" fontSize="17" fill={c}>{rank}</text>
      <Suit kind={suit} x={x + 12.5} y={y + 29} s={0.34} color={c} />
      <g transform={`rotate(180 ${x + w / 2} ${y + h / 2})`}>
        <text x={x + 7} y={y + 19} fontFamily="Georgia, 'Times New Roman', serif" fontWeight="bold" fontSize="17" fill={c}>{rank}</text>
        <Suit kind={suit} x={x + 12.5} y={y + 29} s={0.34} color={c} />
      </g>
      {face ? (
        <g>
          <rect x={x + 15} y={y + 18} width={w - 30} height={h - 36} rx="4" fill={red ? '#f7e3ae' : '#efe7d2'} stroke={GOLD_D} strokeWidth="1.2" />
          <path d={`M${x + w / 2 - 11} ${y + 34} l4-10 7 8 7-8 4 10 z`} fill={GOLD} stroke={GOLD_D} strokeWidth="1" />
          <circle cx={x + w / 2} cy={y + 44} r="7.5" fill="#f0d48a" stroke="#c4a24a" />
          <path d={`M${x + w / 2 - 10} ${y + h - 20} c2-9 18-9 20 0 z`} fill={red ? '#1c1c1c' : '#141414'} />
          <Suit kind={suit} x={x + w / 2} y={y + h - 27} s={0.3} color={GOLD} />
        </g>
      ) : (
        <Suit kind={suit} x={x + w / 2} y={y + h / 2 - 2} s={0.92} color={c} />
      )}
      <path d={`M${x} ${y + 7} a7 7 0 0 1 7-7 h${w - 20} l-24 ${h} h-${w - 27} a7 7 0 0 1 -7-7 z`} fill="#ffffff" opacity="0.13" />
    </g>
  );
}

function CardBack({ p, x, y, w = 46, h = 66, rotate = 0 }: { p: string; x: number; y: number; w?: number; h?: number; rotate?: number }) {
  return (
    <g transform={`rotate(${rotate} ${x + w / 2} ${y + h / 2})`}>
      <rect x={x + 3} y={y + 4} width={w} height={h} rx="6" fill="#000000" opacity="0.38" />
      <rect x={x} y={y} width={w} height={h} rx="6" fill="#141414" stroke="#f0d48a" strokeWidth="2.4" />
      <rect x={x + 5} y={y + 5} width={w - 10} height={h - 10} rx="4" fill={`url(#${p}-back)`} stroke={GOLD} strokeOpacity="0.65" />
      <circle cx={x + w / 2} cy={y + h / 2} r="9" fill="none" stroke={GOLD} strokeWidth="1.6" />
      <path d={`M${x + w / 2} ${y + h / 2 - 6} l2 4 4.4.6-3.2 3 .8 4.4-4-2.1-4 2.1.8-4.4-3.2-3 4.4-.6z`} fill={GOLD} />
    </g>
  );
}

function Chip({ x, y, r, color, edge = '#f7e3ae' }: { x: number; y: number; r: number; color: string; edge?: string }) {
  return (
    <g>
      <ellipse cx={x} cy={y + r * 0.32} rx={r} ry={r * 0.42} fill="#000000" opacity="0.35" />
      <ellipse cx={x} cy={y + r * 0.22} rx={r} ry={r * 0.42} fill={color} stroke="#00000066" />
      <ellipse cx={x} cy={y} rx={r} ry={r * 0.42} fill={color} stroke={edge} strokeWidth={r * 0.3} strokeDasharray={`${r * 0.52} ${r * 0.44}`} />
      <ellipse cx={x} cy={y} rx={r * 0.58} ry={r * 0.25} fill="#ffffff22" stroke="#00000033" />
    </g>
  );
}

function PoolBall({ x, y, r, color, n, stripe = false }: { x: number; y: number; r: number; color: string; n?: number; stripe?: boolean }) {
  return (
    <g>
      <ellipse cx={x + 1.5} cy={y + r * 0.82} rx={r * 0.95} ry={r * 0.34} fill="#000000" opacity="0.4" />
      <circle cx={x} cy={y} r={r} fill={stripe ? '#fff3cf' : color} stroke="#00000055" />
      {stripe && <path d={`M${x - r} ${y - r * 0.42} h${2 * r} v${r * 0.84} h-${2 * r} z`} fill={color} clipPath={`circle(${r}px at ${x}px ${y}px)`} />}
      {n !== undefined && <>
        <circle cx={x} cy={y} r={r * 0.52} fill="#fff3cf" stroke="#00000030" />
        <text x={x} y={y + r * 0.3} textAnchor="middle" fontFamily="Georgia, serif" fontWeight="bold" fontSize={r * 0.82} fill="#0d0d0d">{n}</text>
      </>}
      <ellipse cx={x - r * 0.36} cy={y - r * 0.42} rx={r * 0.3} ry={r * 0.18} fill="#ffffff" opacity="0.85" transform={`rotate(-28 ${x - r * 0.36} ${y - r * 0.42})`} />
      <circle cx={x} cy={y} r={r} fill="none" stroke="#00000038" strokeWidth="0.8" />
    </g>
  );
}

/* Tabuleiro em perspectiva (chão da cena): quads interpolados entre borda distante e próxima. */
function PerspectiveBoard({ light, dark, top = 84, bottom = 140, insetTop = 34, insetBottom = -16, rows = 5, cols = 8 }:
  { light: string; dark: string; top?: number; bottom?: number; insetTop?: number; insetBottom?: number; rows?: number; cols?: number }) {
  const quads = [];
  const edge = (t: number) => ({ y: top + (bottom - top) * t, l: insetTop + (insetBottom - insetTop) * t, r: 200 - insetTop - (insetBottom - insetTop) * t });
  for (let r = 0; r < rows; r++) {
    const a = edge(r / rows), b = edge((r + 1) / rows);
    for (let c = 0; c < cols; c++) {
      const x = (e: { l: number; r: number }, k: number) => e.l + (e.r - e.l) * (k / cols);
      quads.push(<polygon key={`${r}-${c}`}
        points={`${x(a, c)},${a.y} ${x(a, c + 1)},${a.y} ${x(b, c + 1)},${b.y} ${x(b, c)},${b.y}`}
        fill={(r + c) % 2 ? dark : light} stroke="#00000030" strokeWidth="0.6" />);
    }
  }
  return <g>{quads}</g>;
}

function WoodVeins({ d, opacity = 0.35 }: { d: string[]; opacity?: number }) {
  return <g fill="none" stroke="#332507" strokeWidth="1.3" opacity={opacity} strokeLinecap="round">
    {d.map((p, i) => <path key={i} d={p} />)}
  </g>;
}

/* ---------- cenas dos jogos ---------- */

function Scene({ id, p, accent }: { id: string; p: string; accent: string }) {
  switch (id) {
    case 'chess': return (<g>
      <polygon points="58,0 142,0 186,140 14,140" fill="#f7e3ae" opacity="0.1" />
      <PerspectiveBoard light="#f7f1de" dark="#262626" top={92} />
      <rect y="88" width="200" height="5" fill="#332507" opacity="0.55" />
      {/* rei claro, protagonista */}
      <g stroke={INK} strokeWidth="2" strokeLinejoin="round">
        <ellipse cx="76" cy="122" rx="30" ry="7" fill="#000000" opacity="0.45" stroke="none" />
        <path d="M52 122 h48 l-4-10 H56 z" fill={`url(#${p}-ivory)`} />
        <path d="M58 112 c-2-16 4-24 10-32 h16 c6 8 12 16 10 32 z" fill={`url(#${p}-ivory)`} />
        <rect x="60" y="74" width="32" height="8" rx="3" fill={GOLD} />
        <path d="M62 74 c-4-12 2-20 8-24 l6 7 6-7 c6 4 12 12 8 24 z" fill={`url(#${p}-ivory)`} />
        <path d="M76 30 v16 M68 37 h16" stroke={GOLD_D} strokeWidth="4.5" strokeLinecap="round" fill="none" />
        <path d="M64 84 c3 8 3 16 1 24" fill="none" stroke="#b08d35" strokeWidth="2.4" />
      </g>
      {/* cavalo escuro */}
      <g stroke="#241a04" strokeWidth="2" strokeLinejoin="round">
        <ellipse cx="140" cy="124" rx="26" ry="6" fill="#000000" opacity="0.5" stroke="none" />
        <path d="M120 124 l5-20 c-4-7-2-16 5-22 l11-22 c2-5 9-6 12-1 l4-9 6 10 c11 6 18 17 17 30 l-1 9-16-4 c-5 6-7 13-5 19 l5 10 z" fill={`url(#${p}-ebony)`} />
        <rect x="114" y="122" width="54" height="8" rx="3" fill={GOLD_D} />
        <circle cx="147" cy="66" r="3" fill={GOLD} stroke="none" />
        <path d="M130 82 c7 5 9 14 5 22 M152 58 c6 6 9 14 8 23" fill="none" stroke={GOLD} strokeOpacity="0.55" strokeWidth="2.4" />
      </g>
      {/* peão ao fundo */}
      <g stroke={INK} strokeWidth="1.8" opacity="0.92">
        <circle cx="112" cy="66" r="8" fill={`url(#${p}-ivory)`} />
        <path d="M103 92 c1-10 4-14 9-14 s8 4 9 14 z" fill={`url(#${p}-ivory)`} />
        <rect x="100" y="92" width="24" height="5" rx="2" fill={GOLD_D} />
      </g>
    </g>);
    case 'checkers': return (<g>
      <PerspectiveBoard light="#efe7d2" dark="#333333" top={80} />
      <WoodVeins d={['M8 104 C60 98 140 108 194 100', 'M4 124 C70 116 130 128 198 120', 'M30 88 C80 84 130 90 176 86']} opacity={0.28} />
      {([['#fffaf0', '#e6dfcc', '#86651a', 62, 108, 27, true], ['#262626', '#141414', '#b08d35', 132, 100, 25, false],
         ['#fffaf0', '#e6dfcc', '#86651a', 98, 76, 19, false], ['#262626', '#141414', '#b08d35', 158, 66, 16, true]] as const).map(([a, b, s, x, y, r, crown], i) => (
        <g key={i}>
          <ellipse cx={x} cy={y + r * 0.42} rx={r * 1.06} ry={r * 0.4} fill="#000000" opacity="0.45" />
          <ellipse cx={x} cy={y + r * 0.3} rx={r} ry={r * 0.44} fill={b} stroke={s} strokeWidth="1.6" />
          <ellipse cx={x} cy={y + r * 0.16} rx={r} ry={r * 0.44} fill={b} stroke={s} strokeWidth="1.2" opacity="0.85" />
          <ellipse cx={x} cy={y} rx={r} ry={r * 0.46} fill={a} stroke={s} strokeWidth="2" />
          <ellipse cx={x} cy={y} rx={r * 0.68} ry={r * 0.3} fill="none" stroke={s} strokeWidth="2" opacity="0.75" />
          <ellipse cx={x} cy={y} rx={r * 0.4} ry={r * 0.17} fill="none" stroke={s} strokeWidth="1.6" opacity="0.6" />
          <ellipse cx={x - r * 0.34} cy={y - r * 0.2} rx={r * 0.34} ry={r * 0.13} fill="#ffffff" opacity="0.4" />
          {crown && <path d={`M${x - 9} ${y + 3} l3-9 6 7 6-7 3 9 z`} fill={GOLD} stroke={GOLD_D} strokeWidth="1" />}
        </g>
      ))}
    </g>);
    case 'domino': return (<g>
      <ellipse cx="100" cy="72" rx="96" ry="58" fill="#ffffff" opacity="0.07" />
      <path d="M0 128 h200 v12 H0 z" fill={`url(#${p}-wood)`} />
      <WoodVeins d={['M6 134 C60 130 140 138 196 133']} opacity={0.5} />
      {([[-16, 34, 52, [5, 3]], [6, 78, 44, [6, 6]], [20, 118, 58, [2, 4]]] as const).map(([rot, x, y, [l, r]], i) => {
        const pips = (n: number, cx: number) => {
          const spots: Record<number, [number, number][]> = {
            2: [[-9, -11], [9, 11]], 3: [[-9, -11], [0, 0], [9, 11]],
            4: [[-9, -11], [9, -11], [-9, 11], [9, 11]],
            5: [[-9, -11], [9, -11], [0, 0], [-9, 11], [9, 11]],
            6: [[-9, -12], [9, -12], [-9, 0], [9, 0], [-9, 12], [9, 12]],
          };
          return spots[n].map(([dx, dy], k) => (
            <g key={k}><circle cx={cx + dx} cy={y + 24 + dy} r="4.6" fill="#332507" />
              <circle cx={cx + dx - 1.4} cy={y + 22.6 + dy} r="1.4" fill="#ffffff" opacity="0.35" /></g>));
        };
        return (
          <g key={i} transform={`rotate(${rot} ${x + 42} ${y + 24})`}>
            <rect x={x + 4} y={y + 6} width="84" height="48" rx="9" fill="#000000" opacity="0.4" />
            <rect x={x} y={y} width="84" height="48" rx="9" fill={`url(#${p}-ivory)`} stroke="#b08d35" strokeWidth="2" />
            <rect x={x + 3} y={y + 3} width="78" height="42" rx="7" fill="none" stroke="#b08d35" strokeOpacity="0.55" />
            <line x1={x + 42} y1={y + 5} x2={x + 42} y2={y + 43} stroke="#b08d35" strokeWidth="2.4" />
            <circle cx={x + 42} cy={y + 24} r="3.6" fill={`url(#${p}-gold)`} stroke={GOLD_D} />
            {pips(l, x + 21)}{pips(r, x + 63)}
            <path d={`M${x} ${y + 9} a9 9 0 0 1 9-9 h40 l-30 48 h-${19} a9 9 0 0 1 -9-9 z`} fill="#ffffff" opacity="0.16" />
          </g>
        );
      })}
    </g>);
    case 'velha': return (<g>
      <rect x="30" y="14" width="140" height="112" rx="8" fill={`url(#${p}-wood)`} stroke="#332507" strokeWidth="2.5" />
      <rect x="40" y="23" width="120" height="94" rx="4" fill="#141414" stroke="#070707" strokeWidth="2" />
      <g stroke="#ffffff" strokeLinecap="round" opacity="0.9">
        <path d="M80 30 V110 M121 30 V110 M47 54 H154 M47 86 H154" strokeWidth="3.4" />
        <path d="M81.5 30 V110 M47 55.5 H154" strokeWidth="1.2" opacity="0.5" />
      </g>
      <g stroke="#e7c77f" strokeWidth="6" strokeLinecap="round">
        <path d="M53 33 L74 51 M74 33 L53 51" /><path d="M54.5 34 L73 49.5" stroke="#e6dfcc" strokeWidth="2" />
        <path d="M127 89 L148 107 M148 89 L127 107" /><path d="M128.5 90 L147 105.5" stroke="#e6dfcc" strokeWidth="2" />
      </g>
      <circle cx="100.5" cy="70" r="13" fill="none" stroke="#ffffff" strokeWidth="6" />
      <path d="M91 61 a13 13 0 0 1 10-4" fill="none" stroke="#f7f1de" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="60" cy="101" r="8" fill="none" stroke="#ffffff" strokeWidth="4.6" opacity="0.75" />
      <g transform="rotate(-8 150 124)"><rect x="134" y="119" width="32" height="10" rx="3" fill="#86651a" stroke="#57400c" />
        <rect x="134" y="126" width="32" height="4" fill="#141414" /></g>
      <rect x="44" y="120" width="20" height="5" rx="2.5" fill="#f7e3ae" transform="rotate(6 54 122)" />
    </g>);
    case 'blackjack': return (<g>
      <ellipse cx="100" cy="66" rx="98" ry="60" fill="#ffffff" opacity="0.07" />
      <CardBack p={p} x={18} y={34} rotate={-16} />
      <PlayingCard p={p} x={52} y={26} rotate={-7} rank="A" suit="spade" />
      <PlayingCard p={p} x={104} y={26} rotate={8} rank="K" suit="heart" red face />
      <Chip x={34} y={116} r={16} color="#0d0d0d" /><Chip x={62} y={122} r={15} color="#86651a" />
      <Chip x={168} y={114} r={16} color="#f7f1de" edge="#86651a" /><Chip x={168} y={104} r={16} color="#1c1c1c" />
      <circle cx="100" cy="118" r="15" fill={`url(#${p}-gold)`} stroke={GOLD_D} strokeWidth="2" />
      <text x="100" y="124" textAnchor="middle" fontFamily="Georgia, serif" fontWeight="bold" fontSize="15" fill="#45320a">21</text>
    </g>);
    case 'poker': return (<g>
      <ellipse cx="100" cy="64" rx="98" ry="60" fill="#e6dfcc" opacity="0.08" />
      <PlayingCard p={p} x={44} y={22} rotate={-9} rank="A" suit="heart" red />
      <PlayingCard p={p} x={102} y={22} rotate={9} rank="A" suit="spade" />
      <Chip x={46} y={118} r={17} color="#0d0d0d" /><Chip x={46} y={108} r={17} color="#f7f1de" edge="#86651a" /><Chip x={46} y={98} r={17} color="#86651a" />
      <Chip x={100} y={124} r={18} color="#9c7a26" /><Chip x={128} y={118} r={16} color="#1c1c1c" />
      <Chip x={158} y={120} r={17} color="#f7f1de" edge="#86651a" /><Chip x={158} y={110} r={17} color="#0d0d0d" />
      <path d="M100 8 l2.4 5.4 5.9.7-4.3 4 1.1 5.8-5.1-2.9-5.1 2.9 1.1-5.8-4.3-4 5.9-.7z" fill={GOLD} />
    </g>);
    case 'truco': return (<g>
      <ellipse cx="100" cy="66" rx="98" ry="60" fill="#ffffff" opacity="0.07" />
      <path d="M0 130 h200 v10 H0 z" fill={`url(#${p}-wood)`} />
      <PlayingCard p={p} x={46} y={24} rotate={-8} rank="3" suit="diamond" red />
      <PlayingCard p={p} x={104} y={24} rotate={9} rank="7" suit="spade" />
      <g fontFamily="Georgia, serif" fontWeight="bold">
        <rect x="146" y="96" width="46" height="26" rx="6" fill="#332507" stroke={GOLD} strokeWidth="1.6" transform="rotate(-4 169 109)" />
        <text x="169" y="114" textAnchor="middle" fontSize="14" fill={GOLD} transform="rotate(-4 169 109)">TRUCO</text>
      </g>
      {[[26, 112], [40, 120], [24, 124]].map(([x, y], i) => (
        <g key={i}><ellipse cx={x} cy={y} rx="8" ry="5.6" fill="#f0d48a" stroke="#b08d35" transform={`rotate(${i * 40} ${x} ${y})`} />
          <path d={`M${x - 5} ${y} q5-3 10 0`} stroke="#b08d35" fill="none" /></g>
      ))}
    </g>);
    case 'sinuca': return (<g>
      <polygon points="16,38 184,38 198,122 2,122" fill={`url(#${p}-wood)`} stroke="#332507" strokeWidth="2.5" />
      <polygon points="30,48 170,48 180,112 20,112" fill="#141414" stroke="#141414" strokeWidth="2" />
      <polygon points="30,48 170,48 180,112 20,112" fill={`url(#${p}-felt)`} />
      <line x1="62" y1="50" x2="56" y2="110" stroke="#ffffff55" strokeWidth="1.6" />
      <path d="M56 80 a24 24 0 0 1 4-30" fill="none" stroke="#ffffff55" strokeWidth="1.6" />
      {[[26, 46], [100, 45], [174, 46], [18, 114], [100, 115], [182, 114]].map(([x, y], i) => (
        <g key={i}><circle cx={x} cy={y} r="8" fill="#070707" stroke={GOLD} strokeWidth="2.2" />
          <circle cx={x} cy={y} r="4.6" fill="#0d0d0d" /></g>
      ))}
      <PoolBall x={66} y={80} r={9} color="#ffffff" />
      <circle cx="69" cy="76" r="1.8" fill="#9c7a26" />
      <PoolBall x={126} y={80} r={9} color="#c4a24a" n={1} />
      <PoolBall x={143} y={70} r={9} color="#262626" n={10} stripe />
      <PoolBall x={143} y={90} r={9} color="#f7f1de" n={3} />
      <PoolBall x={159} y={60} r={9} color="#b08d35" n={12} stripe />
      <PoolBall x={159} y={80} r={9} color="#070707" n={8} />
      <PoolBall x={159} y={100} r={9} color="#454545" n={13} stripe />
      <g strokeLinecap="round">
        <path d="M6 132 L58 88" stroke="#d9b66d" strokeWidth="5" />
        <path d="M6 132 L30 112" stroke="#45320a" strokeWidth="7.5" />
        <path d="M52 93 L58 88" stroke="#f7e3ae" strokeWidth="5" />
      </g>
      <path d="M74 78 L118 79" stroke="#ffffff" strokeWidth="1.6" strokeDasharray="4 4" opacity="0.75" />
    </g>);
    case 'snake': return (<g>
      {[0, 1, 2, 3, 4, 5].map(r => [0, 1, 2, 3, 4, 5, 6, 7].map(c => (
        <rect key={`${r}-${c}`} x={c * 25} y={r * 24 - 2} width="25" height="24" fill={(r + c) % 2 ? '#1c1c1c' : '#0d0d0d'} />
      )))}
      <ellipse cx="100" cy="66" rx="100" ry="62" fill="#efe7d2" opacity="0.08" />
      {[[30, 112], [52, 112], [74, 112], [74, 90], [74, 68], [96, 68], [118, 68], [118, 46], [140, 46]].map(([x, y], i, a) => (
        <g key={i}>
          <circle cx={x} cy={y + 4} r={13 - (a.length - i) * 0.55} fill="#000000" opacity="0.3" />
          <circle cx={x} cy={y} r={13 - (a.length - i) * 0.55} fill={i % 2 ? '#9c7a26' : '#86651a'} stroke="#141414" strokeWidth="1.6" />
          <ellipse cx={x - 3.5} cy={y - 4} rx="4.6" ry="2.8" fill="#efe7d2" opacity="0.65" transform={`rotate(-30 ${x - 3.5} ${y - 4})`} />
        </g>
      ))}
      <g>
        <circle cx="152" cy="42" r="14.5" fill="#9c7a26" stroke="#141414" strokeWidth="2" />
        <ellipse cx="147" cy="36" rx="5.4" ry="3.2" fill="#f7f1de" opacity="0.8" transform="rotate(-30 147 36)" />
        <circle cx="157" cy="37" r="3.6" fill="#ffffff" /><circle cx="158" cy="37.6" r="1.9" fill="#0d0d0d" />
        <circle cx="147" cy="33" r="3.2" fill="#ffffff" /><circle cx="148" cy="33.6" r="1.7" fill="#0d0d0d" />
        <path d="M166 46 q9 1 12-4 M178 42 l5-4 M178 42 l6 1" stroke="#e7c77f" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      </g>
      <g>
        <ellipse cx="164" cy="106" rx="14" ry="4.6" fill="#000000" opacity="0.35" />
        <path d="M164 88 c-3-4-12-4-15 3 c-3 8 4 19 10 19 c2 0 3-1 5-1 s3 1 5 1 c6 0 13-11 10-19 c-3-7-12-7-15-3z" fill="#fffaf0" stroke="#86651a" strokeWidth="1.8" />
        <ellipse cx="156" cy="97" rx="4" ry="7" fill="#e6dfcc" opacity="0.75" transform="rotate(18 156 97)" />
        <path d="M164 88 q1-8 7-11" stroke="#57400c" strokeWidth="3" fill="none" strokeLinecap="round" />
        <path d="M171 77 q11-6 16 2 q-9 7-16-2z" fill="#d9b66d" stroke="#86651a" />
      </g>
      {[[18, 128], [186, 22], [96, 128]].map(([x, y], i) => (
        <path key={i} d={`M${x} ${y} q-2-10-7-13 M${x} ${y} q0-11 3-15 M${x} ${y} q3-9 9-12`} stroke="#9c7a26" strokeWidth="2.4" fill="none" strokeLinecap="round" opacity="0.8" />
      ))}
    </g>);
    case 'paciencia': return (<g>
      <ellipse cx="100" cy="66" rx="98" ry="60" fill="#ffffff" opacity="0.07" />
      <CardBack p={p} x={14} y={18} w={40} h={57} rotate={-5} />
      <PlayingCard p={p} x={58} y={18} w={40} h={57} rotate={3} rank="7" suit="club" />
      {([['A', 'heart', true], ['A', 'spade', false]] as const).map(([rank, suit, red], i) => (
        <g key={i} opacity={i ? 0.55 : 1}>
          <rect x={116 + i * 42} y={18} width="38" height="54" rx="6" fill="none" stroke={GOLD} strokeOpacity="0.7" strokeDasharray="4 4" />
          <Suit kind={suit} x={135 + i * 42} y={45} s={0.62} color={red ? '#f0d48a' : '#e6dfcc'} />
          <text x={121 + i * 42} y={33} fontFamily="Georgia, serif" fontWeight="bold" fontSize="13" fill={GOLD}>{rank}</text>
        </g>
      ))}
      {([['K', 'spade', false, 16], ['Q', 'heart', true, 64], ['J', 'club', false, 112]] as const).map(([rank, suit, red, x], i) => (
        <g key={i}>
          <CardBack p={p} x={x} y={76} w={42} h={58} rotate={i - 1} />
          <PlayingCard p={p} x={x + 3} y={88} w={42} h={58} rotate={i - 1} rank={rank} suit={suit} red={red} face />
        </g>
      ))}
      <PlayingCard p={p} x={158} y={88} w={42} h={58} rotate={2} rank="10" suit="diamond" red />
    </g>);
    case 'minado': return (<g>
      <rect x="18" y="12" width="164" height="116" rx="10" fill="#141414" stroke="#070707" strokeWidth="2.5" />
      <rect x="26" y="19" width="52" height="24" rx="4" fill="#070707" stroke="#000000" />
      <text x="52" y="37" textAnchor="middle" fontFamily="'Courier New', monospace" fontWeight="bold" fontSize="17" fill="#b08d35">010</text>
      <rect x="122" y="19" width="52" height="24" rx="4" fill="#070707" stroke="#000000" />
      <text x="148" y="37" textAnchor="middle" fontFamily="'Courier New', monospace" fontWeight="bold" fontSize="17" fill="#b08d35">042</text>
      <g>
        <rect x="88" y="17" width="26" height="26" rx="5" fill="#b5b5b5" stroke="#454545" strokeWidth="2" />
        <circle cx="101" cy="30" r="9.5" fill="#d9b66d" stroke="#86651a" strokeWidth="1.6" />
        <circle cx="97.5" cy="27.5" r="1.7" fill="#0d0d0d" /><circle cx="104.5" cy="27.5" r="1.7" fill="#0d0d0d" />
        <path d="M96 33 q5 4 10 0" stroke="#0d0d0d" strokeWidth="1.8" fill="none" strokeLinecap="round" />
      </g>
      {[0, 1, 2].map(r => [0, 1, 2, 3, 4, 5].map(c => {
        const open = (r * 6 + c) % 3 === 0;
        return open
          ? <rect key={`${r}-${c}`} x={28 + c * 24.6} y={50 + r * 24.6} width="22.6" height="22.6" rx="3" fill="#d6d6d6" stroke="#777777" />
          : <g key={`${r}-${c}`}>
              <rect x={28 + c * 24.6} y={50 + r * 24.6} width="22.6" height="22.6" rx="3" fill="#999999" stroke="#333333" strokeWidth="1.4" />
              <path d={`M${30 + c * 24.6} ${70 + r * 24.6} V${52 + r * 24.6} H${48 + c * 24.6}`} stroke="#ededed" strokeWidth="2.6" fill="none" />
            </g>;
      }))}
      <text x="39" y="67" textAnchor="middle" fontFamily="Georgia, serif" fontWeight="bold" fontSize="16" fill="#57400c">1</text>
      <text x="88" y="92" textAnchor="middle" fontFamily="Georgia, serif" fontWeight="bold" fontSize="16" fill="#141414">2</text>
      <text x="137" y="67" textAnchor="middle" fontFamily="Georgia, serif" fontWeight="bold" fontSize="16" fill="#86651a">3</text>
      <g stroke="#070707" strokeWidth="3.4" strokeLinecap="round">
        <path d="M112 96 V122 M99 109 H125 M103 100 L121 118 M121 100 L103 118" />
      </g>
      <circle cx="112" cy="109" r="10.5" fill="#070707" />
      <circle cx="108" cy="105" r="3" fill="#ffffff" opacity="0.85" />
      <path d="M158 76 V98" stroke="#45320a" strokeWidth="3.4" strokeLinecap="round" />
      <path d="M158 76 L178 82 L158 89 Z" fill="#9c7a26" stroke="#141414" />
      <ellipse cx="158" cy="100" rx="7" ry="2.6" fill="#141414" />
    </g>);
    case 'tetris': {
      const block = (x: number, y: number, s: number, color: string, key: string) => (
        <g key={key}>
          <rect x={x} y={y} width={s} height={s} rx="2.5" fill={color} stroke="#070707" strokeWidth="1.6" />
          <path d={`M${x + 2} ${y + s - 2} V${y + 2} H${x + s - 2}`} stroke="#ffffff" strokeOpacity="0.55" strokeWidth="2.6" fill="none" />
          <path d={`M${x + s - 2} ${y + 2} V${y + s - 2} H${x + 2}`} stroke="#000000" strokeOpacity="0.35" strokeWidth="2.6" fill="none" />
          <rect x={x + s * 0.28} y={y + s * 0.28} width={s * 0.44} height={s * 0.44} rx="2" fill="#ffffff" opacity="0.16" />
        </g>
      );
      const s = 19, ox = 44, oy = 24;
      const stack: [number, number, string][] = [
        [0, 5, '#ffffff'], [1, 5, '#ffffff'], [2, 5, '#d9b66d'], [3, 5, '#d9b66d'], [4, 5, '#262626'], [5, 5, '#b08d35'],
        [0, 4, '#b08d35'], [1, 4, '#ffffff'], [2, 4, '#d9b66d'], [4, 4, '#262626'], [5, 4, '#777777'],
        [0, 3, '#b08d35'], [2, 3, '#f0d48a'], [3, 3, '#f0d48a'], [5, 3, '#777777'],
        [2, 2, '#f0d48a'],
      ];
      return (<g>
        <rect x={ox - 8} y={oy - 8} width={6 * s + 16} height={6 * s + 16} rx="8" fill="#0d0d0d" stroke="#1c1c1c" strokeWidth="2.5" />
        {[0, 1, 2, 3, 4, 5].map(i => <line key={`v${i}`} x1={ox + i * s} y1={oy} x2={ox + i * s} y2={oy + 6 * s} stroke="#ffffff" strokeOpacity="0.06" />)}
        {[0, 1, 2, 3, 4, 5].map(i => <line key={`h${i}`} x1={ox} y1={oy + i * s} x2={ox + 6 * s} y2={oy + i * s} stroke="#ffffff" strokeOpacity="0.06" />)}
        {stack.map(([c, r, color], i) => block(ox + c * s, oy + r * s, s, color, `s${i}`))}
        <g opacity="0.35">{[[3, 4], [4, 3]].map(([c, r], i) => block(ox + c * s, oy + r * s, s, '#e7c77f', `g${i}`))}</g>
        {[[3, 0], [4, 0], [5, 0], [4, 1]].map(([c, r], i) => block(ox + c * s, oy + r * s, s, '#e7c77f', `t${i}`))}
        <path d="M100 16 v6 M92 19 l8 5 8-5" stroke={GOLD} strokeWidth="2.6" fill="none" strokeLinecap="round" opacity="0" />
        <g>
          <rect x="164" y="26" width="30" height="46" rx="6" fill="#0d0d0d" stroke="#1c1c1c" strokeWidth="2" />
          {[[0, 0], [1, 0], [0, 1], [1, 1]].map(([c, r], i) => block(169 + c * 11, 34 + r * 11, 11, '#d9b66d', `n${i}`))}
          <text x="179" y="68" textAnchor="middle" fontFamily="Georgia, serif" fontSize="8.5" fill={GOLD}>NEXT</text>
        </g>
        <path d="M14 44 l14 8-14 8 4-8z M14 84 l14 8-14 8 4-8z" fill={accent} opacity="0.8" />
      </g>);
    }
    case 'pinball': return (<g>
      <polygon points="52,6 148,6 176,134 24,134" fill="#0d0d0d" stroke="#1c1c1c" strokeWidth="2.5" />
      <polygon points="60,14 140,14 164,126 36,126" fill="#141414" />
      {[[70, 30], [100, 22], [130, 30], [58, 62], [142, 62], [76, 96], [124, 96]].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="3" fill={i % 2 ? '#d9b66d' : accent} opacity="0.9" />
      ))}
      <rect x="76" y="16" width="48" height="15" rx="3" fill="#070707" stroke={accent} strokeOpacity="0.6" />
      <text x="100" y="27.5" textAnchor="middle" fontFamily="'Courier New', monospace" fontWeight="bold" fontSize="11" fill="#e7c77f">250000</text>
      {([[72, 52, '#e7c77f'], [128, 52, '#e7c77f'], [100, 76, '#d9b66d']] as const).map(([x, y, c], i) => (
        <g key={i}>
          <circle cx={x} cy={y} r="16" fill={c} opacity="0.22" />
          <circle cx={x} cy={y} r="12.5" fill="#fffaf0" stroke={c} strokeWidth="4" />
          <circle cx={x} cy={y} r="5.5" fill={c} />
          <ellipse cx={x - 4} cy={y - 5} rx="4" ry="2.4" fill="#ffffff" opacity="0.9" transform={`rotate(-30 ${x - 4} ${y - 5})`} />
        </g>
      ))}
      <path d="M48 44 q-6 34 4 58 M152 44 q6 34-4 58" stroke={GOLD} strokeWidth="3" fill="none" strokeLinecap="round" opacity="0.8" />
      <path d="M52 102 l16 12-4 8-16-8z M148 102 l-16 12 4 8 16-8z" fill="#b08d35" stroke="#141414" strokeWidth="1.6" />
      <g>
        <circle cx="104" cy="98" r="9" fill={`url(#${p}-chrome)`} stroke="#5c5c5c" />
        <ellipse cx="100.5" cy="94.5" rx="3.2" ry="2" fill="#ffffff" transform="rotate(-30 100.5 94.5)" />
        <path d="M96 90 q-14-8-24-4 M98 104 q-16 2-26-6" stroke="#efe7d2" strokeWidth="2.4" fill="none" strokeLinecap="round" opacity="0.7" />
      </g>
      <g stroke="#fffaf0" strokeWidth="7" strokeLinecap="round">
        <path d="M56 124 L86 112" /><path d="M144 124 L114 112" />
      </g>
      <g stroke={accent} strokeWidth="3" strokeLinecap="round"><path d="M56 124 L86 112" /><path d="M144 124 L114 112" /></g>
      <circle cx="56" cy="124" r="4.6" fill={GOLD} /><circle cx="144" cy="124" r="4.6" fill={GOLD} />
    </g>);
    case 'racing': return (<g>
      <circle cx="162" cy="30" r="17" fill="#d9b66d" opacity="0.9" />
      <circle cx="162" cy="30" r="26" fill="#d9b66d" opacity="0.25" />
      <polygon points="0,140 74,84 126,84 200,140" fill="#0d0d0d" />
      <polygon points="0,140 74,84 82,84 34,140" fill="#f7e3ae" opacity="0.85" />
      <polygon points="200,140 126,84 118,84 166,140" fill="#9c7a26" opacity="0.9" />
      <path d="M100 90 v10 M100 108 v14 M100 130 v10" stroke="#d9b66d" strokeWidth="4" strokeLinecap="round" />
      {[0, 1, 2, 3, 4, 5].map(i => <rect key={i} x={i * 34} y="132" width="17" height="8" fill={i % 2 ? '#f7e3ae' : '#0d0d0d'} opacity="0.9" />)}
      <g stroke={GOLD} strokeWidth="4" strokeLinecap="round" opacity="0.85">
        <path d="M8 52 H46 M2 68 H34 M14 36 H40" /><path d="M192 58 H160 M196 74 H168" opacity="0.6" />
      </g>
      <ellipse cx="100" cy="112" rx="62" ry="9" fill="#000000" opacity="0.5" />
      <g stroke="#070707" strokeWidth="2.4" strokeLinejoin="round">
        <path d="M34 104 C40 84 58 74 80 71 L98 50 C104 43 116 42 124 48 L140 66 C156 70 166 84 166 104 L152 104 A15 15 0 0 0 122 104 L80 104 A15 15 0 0 0 50 104 Z" fill={`url(#${p}-car)`} />
        <path d="M84 70 L100 52 L120 52 L134 70 Z" fill="#efe7d2" />
        <path d="M104 52 L104 70" stroke="#070707" strokeWidth="2.4" />
        <path d="M40 88 C70 80 130 80 160 90" fill="none" stroke="#f0d48a" strokeWidth="3" opacity="0.8" />
        <rect x="128" y="40" width="42" height="8" rx="3" fill="#0d0d0d" transform="rotate(-7 149 44)" />
        <path d="M146 48 L142 64" stroke="#0d0d0d" strokeWidth="5" />
        <path d="M36 96 h14 M152 96 h13" stroke="#f7e3ae" strokeWidth="5" strokeLinecap="round" />
      </g>
      {[[65, 104], [137, 104]].map(([x, y], i) => (
        <g key={i}>
          <circle cx={x} cy={y} r="15" fill="#070707" stroke="#000000" strokeWidth="2.4" />
          <circle cx={x} cy={y} r="8" fill="#141414" stroke={GOLD} strokeWidth="2.4" />
          <path d={`M${x - 7} ${y} H${x + 7} M${x} ${y - 7} V${y + 7} M${x - 5} ${y - 5} L${x + 5} ${y + 5} M${x + 5} ${y - 5} L${x - 5} ${y + 5}`} stroke={GOLD} strokeWidth="2" />
        </g>
      ))}
      <path d="M30 108 q-14 2-20 8 q12 4 22 0z" fill="#d9b66d" opacity="0.9" />
      <path d="M28 108 q-8 1-12 5 q7 2 13 0z" fill="#c4a24a" />
    </g>);
    case 'basket': return (<g>
      {[[30, 18], [70, 10], [130, 10], [170, 18]].map(([x, y], i) => (
        <g key={i}><polygon points={`${x},${y} ${x - 26},96 ${x + 26},96`} fill="#f7e3ae" opacity="0.1" />
          <circle cx={x} cy={y} r="4.6" fill="#f7e3ae" /></g>
      ))}
      <polygon points="0,140 200,140 200,112 0,112" fill="#86651a" />
      <WoodVeins d={['M4 122 C60 118 140 126 196 121', 'M4 133 C70 129 130 136 196 132']} opacity={0.45} />
      <ellipse cx="100" cy="124" rx="42" ry="8" fill="none" stroke="#f7e3ae" strokeWidth="2.6" opacity="0.8" />
      <rect x="96" y="6" width="8" height="26" fill="#141414" />
      <rect x="62" y="28" width="76" height="48" rx="5" fill="#efe7d2" fillOpacity="0.32" stroke="#f7f1de" strokeWidth="3.4" />
      <rect x="84" y="46" width="32" height="24" fill="none" stroke="#c4a24a" strokeWidth="3.4" />
      <ellipse cx="100" cy="78" rx="19" ry="5.6" fill="none" stroke="#9c7a26" strokeWidth="4.6" />
      <g stroke="#ededed" strokeWidth="2.2" fill="none" opacity="0.95">
        <path d="M83 80 L90 106 M117 80 L110 106 M92 81 L95 106 M108 81 L105 106 M100 82 V107" />
        <path d="M85 90 H115 M88 98 H112 M90 106 H110" />
        <path d="M83 80 L110 106 M117 80 L90 106" opacity="0.55" />
      </g>
      <path d="M28 118 C44 84 66 62 92 66" stroke={GOLD} strokeWidth="2.6" strokeDasharray="5 6" fill="none" strokeLinecap="round" opacity="0.9" />
      <g>
        <circle cx="52" cy="92" r="21" fill={`url(#${p}-ball)`} stroke="#6e5212" strokeWidth="2.4" />
        <path d="M31 92 H73 M52 71 V113 M37 77 C47 87 47 97 37 107 M67 77 C57 87 57 97 67 107" stroke="#57400c" strokeWidth="2.2" fill="none" />
        <ellipse cx="44" cy="82" rx="6" ry="3.6" fill="#f0d48a" opacity="0.8" transform="rotate(-32 44 82)" />
      </g>
    </g>);
    case 'space': return (<g>
      <ellipse cx="156" cy="34" rx="52" ry="30" fill="#9c7a26" opacity="0.35" />
      <ellipse cx="36" cy="112" rx="58" ry="32" fill="#86651a" opacity="0.3" />
      {[[22, 26, 1], [52, 14, 0.7], [84, 30, 0.55], [150, 66, 0.8], [182, 96, 0.65], [30, 70, 0.6], [168, 118, 0.9], [64, 122, 0.6]].map(([x, y, s], i) => (
        <path key={i} transform={`translate(${x} ${y}) scale(${s})`}
          d="M0 -8 L2 -2 L8 0 L2 2 L0 8 L-2 2 L-8 0 L-2 -2 Z" fill={i % 3 ? '#fffaf0' : GOLD} opacity="0.95" />
      ))}
      <g>
        <circle cx="164" cy="106" r="21" fill={`url(#${p}-planet)`} stroke="#141414" strokeWidth="2" />
        <ellipse cx="164" cy="108" rx="34" ry="9" fill="none" stroke={GOLD} strokeWidth="3.4" opacity="0.9" transform="rotate(-14 164 108)" />
        <path d="M148 98 q16-7 32 0 M146 110 q18 8 36 0" stroke="#ffffff55" strokeWidth="3" fill="none" />
      </g>
      <g>
        <path d="M36 44 l7 12-9 3-6-8z" fill="#262626" stroke="#57400c" strokeWidth="1.8" />
        <circle cx="37" cy="50" r="2.6" fill="#1c1c1c" />
      </g>
      <g stroke="#141414" strokeWidth="2.4" strokeLinejoin="round">
        <path d="M92 104 C84 76 88 44 104 16 C120 44 124 76 116 104 L104 96 Z" fill={`url(#${p}-hull)`} />
        <path d="M90 82 L64 114 L90 106 M118 82 L144 114 L118 106" fill="#9c7a26" />
        <path d="M92 104 h24 l-4 10 H96 z" fill="#1c1c1c" />
      </g>
      <circle cx="104" cy="52" r="11" fill="#f0d48a" stroke="#141414" strokeWidth="3" />
      <ellipse cx="100" cy="47" rx="4.4" ry="2.8" fill="#ffffff" transform="rotate(-32 100 47)" />
      <path d="M96 76 h16" stroke={GOLD} strokeWidth="4" strokeLinecap="round" />
      <path d="M97 114 C99 126 101 132 104 138 C107 132 109 126 111 114 Z" fill="#d9b66d" />
      <path d="M100 114 C101 121 102 125 104 129 C106 125 107 121 108 114 Z" fill="#c4a24a" />
      <path d="M78 34 q-16 4-24 16 M130 34 q16 4 24 16" stroke={accent} strokeWidth="2.6" fill="none" strokeLinecap="round" opacity="0.8" />
    </g>);
    default: return <circle cx="100" cy="70" r="30" fill="none" stroke={accent} strokeWidth="5" />;
  }
}

export function GameCover({ id, name }: { id: string; name: string }) {
  const [from, to, accent] = PALETTES[id] ?? PALETTES.chess;
  const p = useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <svg className="game-cover" viewBox="0 0 200 140" role="img" aria-label={`Capa de ${name}`} preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id={`${p}-bg`} x1="0" y1="0" x2="0.7" y2="1">
          <stop offset="0%" stopColor={from} /><stop offset="55%" stopColor={to} /><stop offset="100%" stopColor="#000000" stopOpacity="0.55" />
        </linearGradient>
        <radialGradient id={`${p}-glow`} cx="0.5" cy="0.34" r="0.85">
          <stop offset="0%" stopColor={accent} stopOpacity="0.34" /><stop offset="55%" stopColor={accent} stopOpacity="0.08" /><stop offset="100%" stopColor={accent} stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${p}-vig`} cx="0.5" cy="0.46" r="0.78">
          <stop offset="62%" stopColor="#000000" stopOpacity="0" /><stop offset="100%" stopColor="#000000" stopOpacity="0.52" />
        </radialGradient>
        <linearGradient id={`${p}-gold`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#f0d48a" /><stop offset="45%" stopColor={GOLD} /><stop offset="100%" stopColor={GOLD_D} />
        </linearGradient>
        <linearGradient id={`${p}-ivory`} x1="0" y1="0" x2="0.8" y2="1">
          <stop offset="0%" stopColor="#fff3cf" /><stop offset="55%" stopColor="#f7e3ae" /><stop offset="100%" stopColor="#e7c77f" />
        </linearGradient>
        <linearGradient id={`${p}-ebony`} x1="0" y1="0" x2="0.8" y2="1">
          <stop offset="0%" stopColor="#57400c" /><stop offset="55%" stopColor="#332507" /><stop offset="100%" stopColor="#241a04" />
        </linearGradient>
        <linearGradient id={`${p}-wood`} x1="0" y1="0" x2="1" y2="0.4">
          <stop offset="0%" stopColor="#6e5212" /><stop offset="45%" stopColor="#57400c" /><stop offset="100%" stopColor="#45320a" />
        </linearGradient>
        <linearGradient id={`${p}-card`} x1="0" y1="0" x2="0.7" y2="1">
          <stop offset="0%" stopColor="#ffffff" /><stop offset="60%" stopColor="#fff3cf" /><stop offset="100%" stopColor="#f7e3ae" />
        </linearGradient>
        <pattern id={`${p}-back`} width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="9" height="9" fill="#1c1c1c" /><path d="M0 0 H9 M0 0 V9" stroke={GOLD} strokeOpacity="0.4" strokeWidth="1.4" />
        </pattern>
        <pattern id={`${p}-felt`} width="7" height="7" patternUnits="userSpaceOnUse">
          <circle cx="1.6" cy="1.6" r="0.9" fill="#ffffff" opacity="0.1" /><circle cx="5" cy="5" r="0.9" fill="#000000" opacity="0.14" />
        </pattern>
        <pattern id={`${p}-grain`} width="26" height="26" patternUnits="userSpaceOnUse">
          <circle cx="3" cy="5" r="1.1" fill="#ffffff" opacity="0.1" /><circle cx="17" cy="15" r="0.9" fill="#ffffff" opacity="0.07" />
          <circle cx="9" cy="21" r="0.8" fill="#000000" opacity="0.16" />
        </pattern>
        <radialGradient id={`${p}-chrome`} cx="0.35" cy="0.3" r="0.9">
          <stop offset="0%" stopColor="#ffffff" /><stop offset="45%" stopColor="#e6dfcc" /><stop offset="100%" stopColor="#333333" />
        </radialGradient>
        <linearGradient id={`${p}-car`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#d9b66d" /><stop offset="55%" stopColor="#9c7a26" /><stop offset="100%" stopColor="#1c1c1c" />
        </linearGradient>
        <radialGradient id={`${p}-ball`} cx="0.36" cy="0.3" r="0.95">
          <stop offset="0%" stopColor="#d9b66d" /><stop offset="60%" stopColor="#b08d35" /><stop offset="100%" stopColor="#86651a" />
        </radialGradient>
        <radialGradient id={`${p}-planet`} cx="0.36" cy="0.3" r="0.95">
          <stop offset="0%" stopColor="#f0d48a" /><stop offset="60%" stopColor="#b08d35" /><stop offset="100%" stopColor="#141414" />
        </radialGradient>
        <linearGradient id={`${p}-hull`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#fffaf0" /><stop offset="55%" stopColor="#e6dfcc" /><stop offset="100%" stopColor="#b08d35" />
        </linearGradient>
      </defs>
      <rect width="200" height="140" fill={`url(#${p}-bg)`} />
      <rect width="200" height="140" fill={`url(#${p}-grain)`} />
      <rect width="200" height="140" fill={`url(#${p}-glow)`} />
      <Scene id={id} p={p} accent={accent} />
      <rect width="200" height="140" fill={`url(#${p}-vig)`} />
      {/* assinatura da casa: filete dourado duplo com cantos */}
      <rect x="3" y="3" width="194" height="134" fill="none" stroke={`url(#${p}-gold)`} strokeOpacity="0.75" strokeWidth="2" />
      <rect x="7" y="7" width="186" height="126" fill="none" stroke={GOLD} strokeOpacity="0.3" />
      {([[3, 3, 1, 1], [197, 3, -1, 1], [3, 137, 1, -1], [197, 137, -1, -1]] as const).map(([x, y, sx, sy], i) => (
        <path key={i} d={`M${x + 14 * sx} ${y} H${x} V${y + 14 * sy}`} fill="none" stroke={GOLD} strokeWidth="3.4" strokeLinecap="round" />
      ))}
    </svg>
  );
}

/* ---------- produtos da loja: mesma coleção premium ---------- */

export function ProductIcon({ id }: { id: string }) {
  const p = useId().replace(/[^a-zA-Z0-9]/g, '');
  const bg: Record<string, [string, string]> = {
    dragao: ['#1c1c1c', '#070707'], moldura: ['#141414', '#070707'],
    tabuleiro: ['#1c1c1c', '#070707'], ninja: ['#141414', '#070707'],
  };
  const [from, to] = bg[id] ?? bg.dragao;
  return (
    <svg className="product-svg" viewBox="0 0 120 90" role="img" aria-hidden="true">
      <defs>
        <linearGradient id={`${p}-bg`} x1="0" y1="0" x2="0.7" y2="1">
          <stop offset="0%" stopColor={from} /><stop offset="100%" stopColor={to} />
        </linearGradient>
        <radialGradient id={`${p}-glow`} cx="0.5" cy="0.36" r="0.85">
          <stop offset="0%" stopColor={GOLD} stopOpacity="0.3" /><stop offset="100%" stopColor={GOLD} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${p}-gold`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#f0d48a" /><stop offset="50%" stopColor={GOLD} /><stop offset="100%" stopColor={GOLD_D} />
        </linearGradient>
        <linearGradient id={`${p}-ivory`} x1="0" y1="0" x2="0.8" y2="1">
          <stop offset="0%" stopColor="#fff3cf" /><stop offset="100%" stopColor="#e7c77f" />
        </linearGradient>
      </defs>
      <rect width="120" height="90" rx="8" fill={`url(#${p}-bg)`} />
      <rect width="120" height="90" rx="8" fill={`url(#${p}-glow)`} />
      {id === 'dragao' && <g strokeLinejoin="round">
        <path d="M22 74 C16 50 30 28 52 24 L42 8 L60 18 C78 16 94 28 96 44 L80 40 C88 52 82 68 66 74 L74 86 L56 79 C40 83 25 82 22 74Z"
          fill="#57400c" stroke={GOLD_D} strokeWidth="2.6" />
        <path d="M34 62 C32 46 42 34 56 31 M44 72 C42 58 48 46 60 42" fill="none" stroke={GOLD} strokeOpacity="0.55" strokeWidth="2.2" />
        {[[40, 52], [52, 44], [64, 52], [48, 62], [62, 64]].map(([x, y], i) => (
          <path key={i} d={`M${x - 6} ${y} a6.5 6.5 0 0 1 12 0`} fill="none" stroke={GOLD} strokeOpacity="0.7" strokeWidth="1.8" />
        ))}
        <path d="M52 24 q-6-12-16-14 M60 18 q0-13-8-19" fill="none" stroke={`url(#${p}-gold)`} strokeWidth="4" strokeLinecap="round" />
        <circle cx="76" cy="36" r="4" fill="#d9b66d" stroke="#6e5212" strokeWidth="1.4" />
        <circle cx="77" cy="36" r="1.8" fill="#332507" />
        <path d="M92 48 q12 0 17-9 M88 56 q11 4 18-2" fill="none" stroke={GOLD} strokeWidth="2.6" strokeLinecap="round" />
        <path d="M80 52 l3 7 4-6 M70 56 l2 7 5-6" fill="#f7e3ae" stroke={GOLD_D} />
        <circle cx="102" cy="72" r="9" fill="#f0d48a" stroke={GOLD_D} strokeWidth="2" />
        <ellipse cx="99" cy="68" rx="3.4" ry="2" fill="#ffffff" transform="rotate(-30 99 68)" />
      </g>}
      {id === 'moldura' && <g>
        {[[18, 16], [102, 12], [96, 76], [16, 72], [60, 8]].map(([x, y], i) => (
          <path key={i} transform={`translate(${x} ${y}) scale(${i % 2 ? 0.55 : 0.8})`}
            d="M0 -8 L2 -2 L8 0 L2 2 L0 8 L-2 2 L-8 0 L-2 -2 Z" fill={i % 2 ? '#e6dfcc' : GOLD} />
        ))}
        <rect x="24" y="12" width="72" height="66" rx="9" fill="#141414" fillOpacity="0.55" stroke={`url(#${p}-gold)`} strokeWidth="4" />
        <rect x="33" y="21" width="54" height="48" rx="6" fill="none" stroke={GOLD} strokeOpacity="0.55" strokeWidth="2" />
        {([[24, 12], [96, 12], [24, 78], [96, 78]] as const).map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r="4.6" fill={`url(#${p}-gold)`} stroke={GOLD_D} />
        ))}
        <path d="M60 30 l4.6 10.6 11.4 1.2-8.4 7.8 2.3 11.2L60 55.2l-9.9 5.6 2.3-11.2-8.4-7.8 11.4-1.2z"
          fill={`url(#${p}-gold)`} stroke={GOLD_D} strokeWidth="1.6" strokeLinejoin="round" />
        <ellipse cx="46" cy="30" rx="16" ry="8" fill="#f0d48a" opacity="0.28" transform="rotate(-24 46 30)" />
      </g>}
      {id === 'tabuleiro' && <g>
        <polygon points="16,70 104,70 114,86 6,86" fill="#45320a" stroke={GOLD_D} strokeWidth="1.6" />
        {[0, 1, 2, 3].map(r => [0, 1, 2, 3, 4, 5].map(c => {
          const t0 = r / 4, t1 = (r + 1) / 4;
          const y0 = 34 + 36 * t0, y1 = 34 + 36 * t1, l0 = 34 - 18 * t0, l1 = 34 - 18 * t1, r0 = 86 + 18 * t0, r1 = 86 + 18 * t1;
          const x = (l: number, rr: number, k: number) => l + (rr - l) * (k / 6);
          return <polygon key={`${r}-${c}`}
            points={`${x(l0, r0, c)},${y0} ${x(l0, r0, c + 1)},${y0} ${x(l1, r1, c + 1)},${y1} ${x(l1, r1, c)},${y1}`}
            fill={(r + c) % 2 ? '#57400c' : '#f7e3ae'} stroke="#00000040" strokeWidth="0.7" />;
        }))}
        <g stroke={INK} strokeWidth="1.8" strokeLinejoin="round">
          <ellipse cx="60" cy="66" rx="17" ry="4" fill="#000000" opacity="0.45" stroke="none" />
          <path d="M46 66 h28 l-2.4-6 H48.4 z" fill={`url(#${p}-gold)`} />
          <path d="M50 60 c-1-10 2-15 6-20 h8 c4 5 7 10 6 20 z" fill={`url(#${p}-ivory)`} />
          <rect x="51" y="36" width="18" height="5" rx="2" fill={GOLD} />
          <path d="M52 36 c-2.4-8 1-13 5-16 l3 4.4 3-4.4 c4 3 7.4 8 5 16 z" fill={`url(#${p}-ivory)`} />
          <path d="M60 10 v10 M55 14.5 h10" stroke={GOLD_D} strokeWidth="3.2" strokeLinecap="round" fill="none" />
        </g>
        <circle cx="34" cy="58" r="6.5" fill="#332507" stroke={GOLD_D} strokeWidth="1.6" />
        <circle cx="88" cy="56" r="6.5" fill={`url(#${p}-ivory)`} stroke={GOLD_D} strokeWidth="1.6" />
      </g>}
      {id === 'ninja' && <g>
        <path d="M96 78 L112 16 l5 2 L104 82z" fill="#e6dfcc" stroke="#333333" strokeWidth="1.6" />
        <rect x="92" y="76" width="16" height="5" rx="2" fill={GOLD_D} transform="rotate(76 100 78)" />
        <path d="M60 8 C84 8 97 25 97 47 C97 70 82 85 60 85 C38 85 23 70 23 47 C23 25 36 8 60 8Z"
          fill="#141414" stroke={GOLD} strokeWidth="2.6" />
        <path d="M30 30 C40 16 80 16 90 30 L90 40 H30 Z" fill="#141414" />
        <rect x="29" y="39" width="62" height="17" rx="4" fill="#f0d48a" stroke="#c4a24a" />
        <path d="M38 47.5 q8-6 16 0 M66 47.5 q8-6 16 0" stroke="#0d0d0d" strokeWidth="4" fill="none" strokeLinecap="round" />
        <circle cx="46" cy="47" r="2.2" fill="#0d0d0d" /><circle cx="74" cy="47" r="2.2" fill="#0d0d0d" />
        <path d="M34 62 q26 10 52 0 M38 72 q22 8 44 0" stroke="#141414" strokeWidth="3" fill="none" strokeLinecap="round" />
        <path d="M60 8 q5-9 17-9 M60 8 q-3-9-15-10" stroke="#9c7a26" strokeWidth="4.6" fill="none" strokeLinecap="round" transform="translate(0 6)" />
        <circle cx="60" cy="14" r="4.4" fill={GOLD} stroke={GOLD_D} />
        <ellipse cx="42" cy="24" rx="11" ry="5" fill="#ffffff" opacity="0.14" transform="rotate(-28 42 24)" />
      </g>}
      <rect x="2.5" y="2.5" width="115" height="85" rx="7" fill="none" stroke={`url(#${p}-gold)`} strokeOpacity="0.7" strokeWidth="2" />
    </svg>
  );
}
