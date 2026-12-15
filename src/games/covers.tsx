// Capas da Arena — EMBLEMAS/LOGOS em SVG desenhados em código, a partir das referências de dan:
// xadrez em silhueta imponente, dama como logo coroado com nome dourado, bola 8 gigante coroada,
// ficha de poker gigante com nome no centro, cartas pretas de luxo (21/truco sem fichas) e
// tabuleiro da velha com discos X/O dourados. Sistema: fundo preto, anel dourado, coroa-assinatura,
// um elemento clássico gigante e o nome do jogo em letras douradas. Só preto, dourado e branco.
import { useId } from 'react';

const GOLD = '#d9b66d';
const GOLD_D = '#9c7a26';
const WHITE = '#f7f1e1';
const BLACK = '#060606';
const INK = '#101010';

/* ---------------- peças do sistema ---------------- */

function Crown({ x, y, w = 46, fill = GOLD }: { x: number; y: number; w?: number; fill?: string }) {
  const h = w * 0.52;
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d={`M${-w / 2} ${h} L${-w * 0.56} ${h * 0.12} L${-w * 0.27} ${h * 0.52} L${-w * 0.13} ${h * 0.02} L0 ${h * 0.44} L${w * 0.13} ${h * 0.02} L${w * 0.27} ${h * 0.52} L${w * 0.56} ${h * 0.12} L${w / 2} ${h} Z`}
        fill={fill} stroke={BLACK} strokeWidth="2" strokeLinejoin="round" />
      {[-0.56, -0.13, 0.13, 0.56].map((k, i) => (
        <circle key={i} cx={w * k} cy={i % 2 ? h * 0.02 : h * 0.12} r={w * 0.075} fill={fill} stroke={BLACK} strokeWidth="1.6" />
      ))}
      <rect x={-w / 2} y={h} width={w} height={h * 0.24} rx={h * 0.1} fill={fill} stroke={BLACK} strokeWidth="2" />
      <path d={`M0 ${h * 0.58} l${w * 0.07} ${h * 0.2} l${-w * 0.07} ${h * 0.2} l${-w * 0.07} ${-h * 0.2} Z`} fill={BLACK} />
    </g>
  );
}

function Ring({ cx = 100, cy = 63, r = 55 }: { cx?: number; cy?: number; r?: number }) {
  return (<g fill="none">
    <circle cx={cx} cy={cy} r={r} stroke={GOLD} strokeWidth="3.6" />
    <circle cx={cx} cy={cy} r={r - 5.5} stroke={GOLD} strokeOpacity="0.4" strokeWidth="1.2" />
  </g>);
}

function NameBanner({ p, text, y = 106, w = 200 }: { p: string; text: string; y?: number; w?: number }) {
  const len = text.length;
  const size = Math.min(len <= 3 ? 30 : len <= 5 ? 28 : len <= 6 ? 26 : len <= 8 ? 22.5 : len <= 10 ? 19.5 : 16.5, (w - 34) / (len * 0.74));
  const bw = Math.min(w - 16, Math.max(96, len * size * 0.78 + 34));
  const x = (w - bw) / 2;
  return (
    <g>
      <path d={`M${x} ${y + 4} L${x + 12} ${y} H${x + bw - 12} L${x + bw} ${y + 4} L${x + bw - 7} ${y + 15} L${x + bw} ${y + 26} L${x + bw - 12} ${y + 30} H${x + 12} L${x} ${y + 26} L${x + 7} ${y + 15} Z`}
        fill="#0b0b0b" stroke={GOLD} strokeWidth="2" strokeLinejoin="round" />
      <text x={w / 2} y={y + 15 + size * 0.36} textAnchor="middle"
        fontFamily="Georgia, 'Times New Roman', serif" fontWeight="bold" fontSize={size} letterSpacing="1.5"
        fill={`url(#${p}-goldtext)`} stroke={BLACK} strokeWidth="0.6">{text}</text>
    </g>
  );
}

function Suit({ kind, x, y, s, color, outline = false }: { kind: string; x: number; y: number; s: number; color: string; outline?: boolean }) {
  const paths: Record<string, string> = {
    spade: 'M0 -17 C-12 -3 -20 3 -20 11 a9.5 9.5 0 0 0 15 6.5 C-6 24 -8 29 -13 34 h26 c-5-5-7-10-8-16.5 a9.5 9.5 0 0 0 15-6.5 c0-8-8-14-20-28z',
    heart: 'M0 19 C-18 4 -22 -2 -22 -10 a11 11 0 0 1 22-4 a11 11 0 0 1 22 4 c0 8-4 14-22 29z',
    diamond: 'M0 -21 L16 0 L0 21 L-16 0 Z',
    club: 'M0 -21 a10.5 10.5 0 1 1 -1.5 20.8 a10.5 10.5 0 1 1 -13 9.5 a10.5 10.5 0 1 1 13-9.5 C-2 5-1 1 0-2 c1 3 2 7 1 11.8 a10.5 10.5 0 1 1 13 9.5 a10.5 10.5 0 1 1 -13-9.5 a10.5 10.5 0 1 1 -1.5-20.8z',
  };
  return <path d={paths[kind]} transform={`translate(${x} ${y}) scale(${s})`}
    fill={outline ? 'none' : color} stroke={color} strokeWidth={outline ? 2.4 / s : 0} strokeLinejoin="round" />;
}

/* carta preta de luxo: fundo preto, contorno dourado, naipe grande em contorno */
function BlackCard({ x, y, w = 58, h = 84, rotate = 0, rank, suit, accent = GOLD }:
  { x: number; y: number; w?: number; h?: number; rotate?: number; rank: string; suit: string; accent?: string }) {
  const cx = x + w / 2, cy = y + h / 2;
  return (
    <g transform={`rotate(${rotate} ${cx} ${cy})`}>
      <rect x={x} y={y} width={w} height={h} rx="7" fill={INK} stroke={accent} strokeWidth="2.4" />
      <rect x={x + 4.5} y={y + 4.5} width={w - 9} height={h - 9} rx="5" fill="none" stroke={WHITE} strokeOpacity="0.55" strokeWidth="1.2" />
      <text x={x + 8} y={y + 22} fontFamily="Georgia, serif" fontWeight="bold" fontSize="19" fill={WHITE}>{rank}</text>
      <Suit kind={suit} x={x + 14.5} y={y + 32} s={0.3} color={accent} />
      <Suit kind={suit} x={cx + 3} y={cy + 6} s={0.95} color={accent} outline />
    </g>
  );
}

/* carta branca de luxo: fundo marfim, contorno dourado, naipe gigante no centro (Paciência) */
function WhiteCard({ x, y, w = 58, h = 84, rotate = 0, suit, accent, suitDx = 0 }:
  { x: number; y: number; w?: number; h?: number; rotate?: number; suit: string; accent: string; suitDx?: number }) {
  const cx = x + w / 2, cy = y + h / 2;
  const sx = cx + suitDx;
  return (
    <g transform={`rotate(${rotate} ${cx} ${cy})`}>
      <rect x={x + 3} y={y + 4} width={w} height={h} rx="7" fill={BLACK} opacity="0.75" />
      <rect x={x} y={y} width={w} height={h} rx="7" fill={WHITE} stroke={GOLD} strokeWidth="2.6" />
      <rect x={x + 4.5} y={y + 4.5} width={w - 9} height={h - 9} rx="5" fill="none" stroke={GOLD_D} strokeOpacity="0.65" strokeWidth="1.2" />
      {suit === 'club' ? (
        <g fill={accent}>
          <circle cx={sx} cy={cy - 13.5} r="13.5" />
          <circle cx={sx - 13} cy={cy + 3} r="13.5" />
          <circle cx={sx + 13} cy={cy + 3} r="13.5" />
          <path d={`M${sx - 4.5} ${cy + 6} C${sx - 5.5} ${cy + 16} ${sx - 9} ${cy + 23} ${sx - 13} ${cy + 27} H${sx + 13} C${sx + 9} ${cy + 23} ${sx + 5.5} ${cy + 16} ${sx + 4.5} ${cy + 6} Z`} />
        </g>
      ) : (<>
        <Suit kind={suit} x={sx} y={cy} s={1.24} color={BLACK} />
        <Suit kind={suit} x={sx} y={cy} s={1.14} color={accent} />
      </>)}
    </g>
  );
}

/* ---------------- xadrez: silhuetas Staunton ---------------- */

function Queen({ x, y, s = 1, fill }: { x: number; y: number; s?: number; fill: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} fill={fill}>
      <path d="M-24 27 L-28 2 L-13 17 L-6 -1 L0 15 L6 -1 L13 17 L28 2 L24 27 C14 32 -14 32 -24 27 Z" />
      <path d="M-15 31 H15 L12 43 H-12 Z" />
      <rect x="-26" y="43" width="52" height="7.5" rx="3.7" />
      <path d="M-13 50.5 H13 C15 65 18 77 23 87 H-23 C-18 77 -15 65 -13 50.5 Z" />
      <rect x="-27" y="87" width="54" height="7" rx="3" />
      <rect x="-30" y="94" width="60" height="6.5" rx="3" />
      <path d="M-26 47 H26" stroke={BLACK} strokeWidth="2" />
    </g>
  );
}

function King({ x, y, s = 1, fill }: { x: number; y: number; s?: number; fill: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} fill={fill}>
      <path d="M-4.5 -4 H4.5 V4 H13.5 V13 H4.5 V23 H-4.5 V13 H-13.5 V4 H-4.5 Z" />
      <path d="M-20 47 C-22 28 -12 19 0 19 C12 19 22 28 20 47 Z" />
      <path d="M-15 47 H15 L12.5 55 H-12.5 Z" />
      <rect x="-26" y="55" width="52" height="7.5" rx="3.7" />
      <path d="M-13 62.5 H13 C15 74 18 82 23 89 H-23 C-18 82 -15 74 -13 62.5 Z" />
      <rect x="-27" y="89" width="54" height="6.5" rx="3" />
      <rect x="-30" y="95.5" width="60" height="6.5" rx="3" />
      <path d="M-26 59 H26" stroke={BLACK} strokeWidth="2" />
    </g>
  );
}

function Knight({ x, y, s = 1, fill, stroke }: { x: number; y: number; s?: number; fill: string; stroke?: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M-26 74 L26 74 L24 62 C14 58 9 50 13 41 L31 36 C36 34.5 36.5 27.5 31 25 L13 17 L19 -2 L3 7 C-7 2 -19 9 -23 24 C-27 39 -26 53 -23 62 Z"
        fill={fill} stroke={stroke} strokeWidth={stroke ? 2.4 : 0} strokeLinejoin="round" />
      <path d="M-14 20 C-20 34 -20 50 -15 62" fill="none" stroke={stroke || BLACK} strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="7" cy="19" r="2.6" fill={stroke || BLACK} />
      <circle cx="24" cy="29" r="1.8" fill={stroke || BLACK} />
      <rect x="-27" y="74" width="54" height="6.5" rx="3" fill={fill} stroke={stroke} strokeWidth={stroke ? 2.2 : 0} />
    </g>
  );
}

/* ---------------- tabuleiros em perspectiva ---------------- */

function CheckerBoard({ pieces = true }: { pieces?: boolean }) {
  // trapézio: topo y=40 (x 58..142), base y=104 (x 36..164); 6 colunas x 4 fileiras
  const cols = 6, rows = 4;
  const top = 40, bottom = 104;
  const edge = (t: number) => ({ y: top + (bottom - top) * t, l: 58 - 22 * t, r: 142 + 22 * t });
  const cells = [];
  for (let r = 0; r < rows; r++) {
    const a = edge(r / rows), b = edge((r + 1) / rows);
    for (let c = 0; c < cols; c++) {
      const x = (e: { l: number; r: number }, k: number) => e.l + (e.r - e.l) * (k / cols);
      cells.push(<polygon key={`${r}-${c}`}
        points={`${x(a, c)},${a.y} ${x(a, c + 1)},${a.y} ${x(b, c + 1)},${b.y} ${x(b, c)},${b.y}`}
        fill={(r + c) % 2 ? '#1c1c1c' : WHITE} />);
    }
  }
  const discs: [number, number, number, string][] = [
    [0.18, 0.16, 7.5, GOLD], [0.5, 0.16, 7.5, GOLD], [0.82, 0.16, 7.5, GOLD],
    [0.34, 0.4, 9, GOLD], [0.66, 0.4, 9, GOLD],
    [0.18, 0.68, 10.5, WHITE], [0.5, 0.68, 10.5, WHITE], [0.82, 0.68, 10.5, WHITE],
    [0.34, 0.93, 12, WHITE], [0.66, 0.93, 12, WHITE],
  ];
  return (
    <g>
      <polygon points="58,40 142,40 164,104 36,104" fill="#0d0d0d" stroke={GOLD} strokeWidth="3" strokeLinejoin="round" />
      {cells}
      <polygon points="58,40 142,40 164,104 36,104" fill="none" stroke={GOLD} strokeWidth="3" strokeLinejoin="round" />
      {pieces && discs.map(([tx, ty, r, fill], i) => {
        const e = edge(ty);
        const cx = e.l + (e.r - e.l) * tx;
        return (
          <g key={i}>
            <ellipse cx={cx} cy={e.y + 2.2} rx={r} ry={r * 0.42} fill={BLACK} opacity="0.65" />
            <ellipse cx={cx} cy={e.y} rx={r} ry={r * 0.44} fill={fill} stroke={BLACK} strokeWidth="1.6" />
            <ellipse cx={cx} cy={e.y - 1} rx={r * 0.55} ry={r * 0.24} fill="none" stroke={BLACK} strokeOpacity="0.55" strokeWidth="1.6" />
          </g>
        );
      })}
    </g>
  );
}

function VelhaBoard() {
  // tabuleiro escuro em perspectiva com grade dourada e discos X/O
  const top = 36, bottom = 106;
  const edge = (t: number) => ({ y: top + (bottom - top) * t, l: 62 - 26 * t, r: 138 + 26 * t });
  const pt = (tx: number, ty: number) => {
    const e = edge(ty);
    return [e.l + (e.r - e.l) * tx, e.y] as const;
  };
  const line = (x1: number, y1: number, x2: number, y2: number) => {
    const [ax, ay] = pt(x1, y1); const [bx, by] = pt(x2, y2);
    return <line x1={ax} y1={ay} x2={bx} y2={by} stroke={GOLD} strokeWidth="3.4" strokeLinecap="round" />;
  };
  const disc = (tx: number, ty: number, mark: 'X' | 'O') => {
    const [cx, cy] = pt(tx, ty);
    const r = 11 + ty * 6;
    return (
      <g key={`${tx}-${ty}`}>
        <ellipse cx={cx} cy={cy + 3} rx={r} ry={r * 0.46} fill={BLACK} />
        <ellipse cx={cx} cy={cy} rx={r} ry={r * 0.48} fill="#161616" stroke={GOLD} strokeWidth="2.2" />
        {mark === 'X' ? (
          <path d={`M${cx - r * 0.42} ${cy - r * 0.2} L${cx + r * 0.42} ${cy + r * 0.2} M${cx + r * 0.42} ${cy - r * 0.2} L${cx - r * 0.42} ${cy + r * 0.2}`}
            stroke={GOLD} strokeWidth="4.4" strokeLinecap="round" />
        ) : (
          <ellipse cx={cx} cy={cy} rx={r * 0.48} ry={r * 0.24} fill="none" stroke={GOLD} strokeWidth="4.2" />
        )}
      </g>
    );
  };
  return (
    <g>
      <polygon points="62,36 138,36 164,106 36,106" fill="#141414" stroke={GOLD} strokeWidth="3" strokeLinejoin="round" />
      {line(1 / 3, 0, 1 / 3, 1)}{line(2 / 3, 0, 2 / 3, 1)}
      {line(0, 1 / 3, 1, 1 / 3)}{line(0, 2 / 3, 1, 2 / 3)}
      {disc(1 / 6, 0.17, 'O')}{disc(0.5, 0.17, 'X')}{disc(5 / 6, 0.17, 'O')}
      {disc(1 / 6, 0.5, 'X')}{disc(0.5, 0.5, 'O')}{disc(5 / 6, 0.5, 'X')}
      {disc(1 / 6, 0.84, 'X')}{disc(0.5, 0.84, 'O')}{disc(5 / 6, 0.84, 'X')}
    </g>
  );
}

/* bloco dourado metálico com chanfro/relevo (Tetris) */
function GoldBlock({ x, y, s = 12 }: { x: number; y: number; s?: number }) {
  const i = s * 0.16;
  return (
    <g>
      <rect x={x + 1.4} y={y + 2} width={s} height={s} rx="1.6" fill={BLACK} opacity="0.8" />
      <rect x={x} y={y} width={s} height={s} rx="1.6" fill={GOLD_D} stroke={BLACK} strokeWidth="1.1" />
      <rect x={x + i} y={y + i} width={s - i * 2} height={s - i * 2} rx="1" fill={GOLD} />
      <path d={`M${x + i} ${y + s - i} L${x + i} ${y + i} L${x + s - i} ${y + i}`}
        fill="none" stroke={WHITE} strokeOpacity="0.9" strokeWidth="1.5" strokeLinecap="round" />
      <path d={`M${x + i} ${y + s - i} L${x + s - i} ${y + s - i} L${x + s - i} ${y + i}`}
        fill="none" stroke={GOLD_D} strokeWidth="1.5" strokeLinecap="round" />
      <rect x={x + i * 1.7} y={y + i * 1.7} width={s - i * 3.4} height={(s - i * 3.4) * 0.42} rx="0.8" fill={WHITE} opacity="0.38" />
    </g>
  );
}

function TetrisPiece({ cells, ox, oy, s = 12 }: { cells: [number, number][]; ox: number; oy: number; s?: number }) {
  return (<>{cells.map(([c, r], i) => <GoldBlock key={i} x={ox + c * s} y={oy + r * s} s={s} />)}</>);
}

/* ---------------- cenas dos jogos ---------------- */

function Scene({ id, p }: { id: string; p: string }) {
  switch (id) {
    case 'chess': return (<g>
      <Ring />
      <Queen x={70} y={16} s={0.92} fill={WHITE} />
      <King x={130} y={12} s={0.92} fill={GOLD} />
      <Knight x={100} y={44} s={0.86} fill={BLACK} stroke={WHITE} />
      <NameBanner p={p} text="XADREZ" />
    </g>);
    case 'checkers': return (<g>
      <Ring />
      <CheckerBoard />
      <Crown x={100} y={2} w={52} />
      <NameBanner p={p} text="DAMAS" />
    </g>);
    case 'domino': return (<g>
      <Ring />
      <g transform="rotate(14 126 62)">
        <rect x="102" y="18" width="48" height="90" rx="9" fill={INK} stroke={WHITE} strokeWidth="2.4" />
        <line x1="106" y1="63" x2="146" y2="63" stroke={WHITE} strokeWidth="3" />
        {[[116, 32], [136, 32], [126, 45], [116, 56], [136, 56]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="5.2" fill={WHITE} />)}
        {[[116, 76], [136, 76], [116, 94], [136, 94]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="5.2" fill={WHITE} />)}
      </g>
      <g transform="rotate(-6 74 62)">
        <rect x="48" y="14" width="54" height="98" rx="9" fill={GOLD} stroke={BLACK} strokeWidth="2.8" />
        <path d="M52 18 L86 18 L60 108 L52 108 Z" fill={WHITE} opacity="0.35" />
        <line x1="53" y1="63" x2="97" y2="63" stroke={BLACK} strokeWidth="3.4" />
        <circle cx="75" cy="63" r="4.8" fill={BLACK} />
        {[[62, 28], [88, 28], [75, 40], [62, 52], [88, 52]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="5.8" fill={BLACK} />)}
        {[[62, 77], [88, 77], [75, 89], [62, 101], [88, 101]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="5.8" fill={BLACK} />)}
      </g>
      <Crown x={100} y={0} w={42} />
      <NameBanner p={p} text="DOMINÓ" />
    </g>);
    case 'velha': return (<g>
      <Ring />
      <VelhaBoard />
      <Crown x={100} y={0} w={44} />
      <NameBanner p={p} text="JOGO DA VELHA" />
    </g>);
    case 'blackjack': return (<g>
      <Ring />
      <BlackCard x={34} y={26} rotate={-16} rank="A" suit="spade" accent={WHITE} />
      <BlackCard x={62} y={18} rotate={-5} rank="A" suit="diamond" accent={GOLD} />
      <BlackCard x={94} y={16} rotate={7} rank="A" suit="heart" accent={GOLD} />
      {/* fichas pretas/douradas na base */}
      <g>
        <ellipse cx="58" cy="104" rx="24" ry="9" fill={INK} stroke={GOLD} strokeWidth="3" strokeDasharray="7 6" />
        <ellipse cx="58" cy="98" rx="24" ry="9" fill={INK} stroke={WHITE} strokeWidth="3" strokeDasharray="7 6" />
        <ellipse cx="140" cy="106" rx="19" ry="7.5" fill={INK} stroke={GOLD} strokeWidth="3" strokeDasharray="6 5" />
      </g>
      <NameBanner p={p} text="21" />
    </g>);
    case 'poker': return (<g>
      {/* ficha gigante preto/dourada com naipes na borda, coroa e POKER no centro */}
      <circle cx="100" cy="68" r="63" fill={INK} stroke={GOLD} strokeWidth="4" />
      <circle cx="100" cy="68" r="63" fill="none" stroke={GOLD} strokeWidth="17" strokeDasharray="24.7 24.7" strokeDashoffset="12.4" />
      <circle cx="100" cy="68" r="71.5" fill="none" stroke={GOLD} strokeWidth="2.4" />
      <circle cx="100" cy="68" r="45" fill={BLACK} stroke={GOLD} strokeWidth="2.6" />
      <Suit kind="heart" x={100} y={13} s={0.42} color={BLACK} />
      <Suit kind="diamond" x={100} y={123} s={0.42} color={BLACK} />
      <Suit kind="spade" x={37} y={68} s={0.36} color={BLACK} />
      <Suit kind="club" x={163} y={68} s={0.36} color={BLACK} />
      <Crown x={100} y={34} w={34} />
      <text x="100" y="88" textAnchor="middle" fontFamily="Georgia, serif" fontWeight="bold" fontSize="27"
        letterSpacing="1.5" fill={`url(#${p}-goldtext)`}>POKER</text>
      <path d="M72 97 H128" stroke={GOLD} strokeWidth="2" strokeLinecap="round" />
      {[84, 100, 116].map((x, i) => (
        <path key={i} d={`M${x} 100 l2 4.2 4.6.6-3.3 3.2.8 4.6-4.1-2.2-4.1 2.2.8-4.6-3.3-3.2 4.6-.6z`} fill={GOLD} />
      ))}
    </g>);
    case 'truco': return (<g>
      <Ring />
      {/* cartas pretas de luxo, SEM fichas: manilhas 3 e 7 */}
      <BlackCard x={40} y={22} rotate={-13} rank="7" suit="spade" accent={WHITE} />
      <BlackCard x={74} y={15} rotate={0} rank="3" suit="diamond" accent={GOLD} />
      <BlackCard x={108} y={22} rotate={13} rank="7" suit="heart" accent={GOLD} />
      <Crown x={100} y={-2} w={34} />
      <NameBanner p={p} text="TRUCO" />
    </g>);
    case 'sinuca': return (<g>
      {/* bola 8 gigante coroada */}
      <circle cx="100" cy="76" r="50" fill="#0a0a0a" stroke={GOLD} strokeWidth="3" />
      <ellipse cx="70" cy="58" rx="15" ry="7" fill={WHITE} opacity="0.92" transform="rotate(-32 70 58)" />
      <path d="M60 108 A50 50 0 0 0 128 118" fill="none" stroke={WHITE} strokeOpacity="0.5" strokeWidth="3.4" strokeLinecap="round" />
      <circle cx="114" cy="84" r="26" fill={WHITE} />
      <text x="114" y="99" textAnchor="middle" fontFamily="Georgia, serif" fontWeight="bold" fontSize="42" fill={BLACK}>8</text>
      <Crown x={100} y={0} w={74} />
      <NameBanner p={p} text="SINUCA" />
    </g>);
    case 'snake': return (<g>
      <Ring />
      {/* serpente em S vertical: corpo preto, rede de escamas dourada, contorno luminoso */}
      <path d="M98 30 C128 22 148 42 136 60 C124 78 84 76 68 88 C52 100 64 117 92 115 C112 113 126 104 119 93"
        fill="none" stroke={GOLD} strokeWidth="22" strokeLinecap="round" />
      <path d="M98 30 C128 22 148 42 136 60 C124 78 84 76 68 88 C52 100 64 117 92 115 C112 113 126 104 119 93"
        fill="none" stroke="#0c0c0c" strokeWidth="16.5" strokeLinecap="round" />
      <path d="M98 30 C128 22 148 42 136 60 C124 78 84 76 68 88 C52 100 64 117 92 115 C112 113 126 104 119 93"
        fill="none" stroke={GOLD} strokeWidth="13" strokeDasharray="1 11" strokeLinecap="round" opacity="0.5" />
      <path d="M98 30 C128 22 148 42 136 60 C124 78 84 76 68 88 C52 100 64 117 92 115 C112 113 126 104 119 93"
        fill="none" stroke={GOLD_D} strokeWidth="13" strokeDasharray="1 11" strokeDashoffset="5" strokeLinecap="round" opacity="0.45" />
      <ellipse cx="90" cy="27" rx="18" ry="10.5" fill="#0c0c0c" stroke={GOLD} strokeWidth="2.8" transform="rotate(-18 90 27)" />
      <path d="M80 21 C88 16 100 16 105 21" fill="none" stroke={WHITE} strokeWidth="2.6" strokeLinecap="round" />
      <ellipse cx="88" cy="27" rx="3" ry="4.4" fill={GOLD} transform="rotate(-18 88 27)" />
      <path d="M74 33 L58 42 M58 42 L50 40 M58 42 L52 48" stroke={WHITE} strokeWidth="2.8" strokeLinecap="round" fill="none" />
      <Crown x={42} y={2} w={32} />
      <NameBanner p={p} text="SNAKE" />
    </g>);
    case 'paciencia': return (<g>
      <Ring />
      {/* leque de 3 cartas brancas com naipe gigante: ouros, paus no centro, copas */}
      <WhiteCard x={26} y={26} rotate={-20} suit="diamond" accent={GOLD_D} suitDx={-9} />
      <WhiteCard x={116} y={26} rotate={20} suit="heart" accent={GOLD_D} suitDx={9} />
      <WhiteCard x={70} y={16} w={60} h={86} rotate={0} suit="club" accent={BLACK} />
      <Crown x={100} y={4} w={34} />
      <NameBanner p={p} text="PACIÊNCIA" />
    </g>);
    case 'minado': return (<g>
      {/* mina preta gigante com espinhos de ponta dourada e brilho branco */}
      <g stroke={GOLD} strokeWidth="10" strokeLinecap="round">
        <line x1="100" y1="8" x2="100" y2="112" />
        <line x1="44" y1="60" x2="156" y2="60" />
        <line x1="60" y1="20" x2="140" y2="100" />
        <line x1="140" y1="20" x2="60" y2="100" />
      </g>
      <circle cx="100" cy="60" r="45" fill="#080808" stroke={GOLD} strokeWidth="3.6" />
      {[[100, 14], [100, 106], [50, 60], [150, 60], [65, 25], [135, 25], [65, 95], [135, 95]].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="6" fill={GOLD} stroke={BLACK} strokeWidth="2" />
      ))}
      <ellipse cx="80" cy="40" rx="15" ry="7.5" fill={WHITE} opacity="0.95" transform="rotate(-28 80 40)" />
      <g>
        <line x1="152" y1="14" x2="152" y2="50" stroke={WHITE} strokeWidth="4" strokeLinecap="round" />
        <path d="M152 15 L178 22 L152 32 Z" fill={GOLD} stroke={BLACK} strokeWidth="2" strokeLinejoin="round" />
      </g>
      <NameBanner p={p} text="CAMPO MINADO" />
    </g>);
    case 'tetris': return (<g>
      {/* todas as peças clássicas em blocos dourados metálicos, espaçadas em moldura arredondada */}
      <rect x="13" y="9" width="174" height="99" rx="20" fill="#0b0b0b" stroke={GOLD} strokeWidth="2.2" />
      <rect x="16.5" y="12.5" width="167" height="92" rx="17" fill="none" stroke={WHITE} strokeOpacity="0.16" strokeWidth="1" />
      {/* barra horizontal no topo */}
      <TetrisPiece ox={72} oy={14} s={14} cells={[[0, 0], [1, 0], [2, 0], [3, 0]]} />
      {/* I vertical à esquerda */}
      <TetrisPiece ox={22} oy={34} s={14} cells={[[0, 0], [0, 1], [0, 2], [0, 3]]} />
      {/* T no centro */}
      <TetrisPiece ox={86} oy={34} s={14} cells={[[0, 0], [1, 0], [2, 0], [1, 1]]} />
      {/* L no meio-esquerda */}
      <TetrisPiece ox={48} oy={50} s={14} cells={[[0, 0], [0, 1], [1, 1], [2, 1]]} />
      {/* J à direita */}
      <TetrisPiece ox={144} oy={34} s={14} cells={[[1, 0], [1, 1], [1, 2], [0, 2]]} />
      {/* O embaixo */}
      <TetrisPiece ox={48} oy={80} s={12} cells={[[0, 0], [1, 0], [0, 1], [1, 1]]} />
      {/* S embaixo à direita */}
      <TetrisPiece ox={108} oy={80} s={12} cells={[[1, 0], [2, 0], [0, 1], [1, 1]]} />
      <Crown x={40} y={7} w={30} />
      <NameBanner p={p} text="TETRIS" />
    </g>);
    case 'pinball': return (<g>
      <Ring />
      <circle cx="100" cy="34" r="17" fill={GOLD} stroke={BLACK} strokeWidth="2.6" />
      <path d="M100 24 l3 6.4 7 .8-5.1 4.8 1.4 6.9-6.3-3.5-6.3 3.5 1.4-6.9-5.1-4.8 7-.8z" fill={BLACK} />
      <circle cx="64" cy="62" r="15" fill={WHITE} stroke={BLACK} strokeWidth="2.6" />
      <circle cx="64" cy="62" r="6.5" fill={BLACK} />
      <circle cx="136" cy="62" r="15" fill={WHITE} stroke={BLACK} strokeWidth="2.6" />
      <circle cx="136" cy="62" r="6.5" fill={BLACK} />
      <circle cx="100" cy="76" r="9" fill={WHITE} stroke={BLACK} strokeWidth="2.2" />
      <path d="M46 72 L70 84 L48 92 Z" fill="none" stroke={GOLD} strokeWidth="3.4" strokeLinejoin="round" />
      <path d="M154 72 L130 84 L152 92 Z" fill="none" stroke={GOLD} strokeWidth="3.4" strokeLinejoin="round" />
      <path d="M52 98 L86 88 L90 97 L58 108 Z" fill={GOLD} stroke={BLACK} strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M148 98 L114 88 L110 97 L142 108 Z" fill={GOLD} stroke={BLACK} strokeWidth="2.4" strokeLinejoin="round" />
      <NameBanner p={p} text="PINBALL" />
    </g>);
    case 'racing': return (<g>
      <Ring />
      <g stroke={WHITE} strokeWidth="5" strokeLinecap="round" opacity="0.85">
        <line x1="18" y1="48" x2="48" y2="48" />
        <line x1="12" y1="64" x2="44" y2="64" />
        <line x1="20" y1="80" x2="46" y2="80" />
      </g>
      <path d="M34 92 L40 74 C42 68 48 65 58 64 L78 44 C83 39 90 37 100 37 L118 37 C128 37 134 41 142 52 L162 60 C172 63 178 69 178 78 L178 92 L162 92 A17 17 0 0 0 128 92 L84 92 A17 17 0 0 0 50 92 Z"
        fill={GOLD} stroke={BLACK} strokeWidth="2.8" strokeLinejoin="round" />
      <path d="M84 60 L96 44 L112 44 L126 60 Z" fill={BLACK} />
      <path d="M44 66 L28 50 L52 52 L54 64 Z" fill={GOLD} stroke={BLACK} strokeWidth="2.4" strokeLinejoin="round" />
      <circle cx="67" cy="92" r="15" fill={BLACK} stroke={WHITE} strokeWidth="3" />
      <circle cx="67" cy="92" r="5.5" fill={GOLD} />
      <circle cx="145" cy="92" r="15" fill={BLACK} stroke={WHITE} strokeWidth="3" />
      <circle cx="145" cy="92" r="5.5" fill={GOLD} />
      <Crown x={100} y={2} w={42} />
      <NameBanner p={p} text="TURBO RUN" />
    </g>);
    case 'basket': return (<g>
      <Ring />
      <rect x="58" y="14" width="84" height="52" rx="4" fill={WHITE} stroke={BLACK} strokeWidth="2.8" />
      <rect x="82" y="34" width="36" height="26" fill="none" stroke={BLACK} strokeWidth="3.4" />
      <ellipse cx="100" cy="68" rx="21" ry="5.5" fill="none" stroke={GOLD} strokeWidth="5" />
      <path d="M82 70 L90 96 M118 70 L110 96 M90 96 H110 M84 82 H116 M88 70 L100 96 M112 70 L100 96"
        stroke={WHITE} strokeWidth="2.6" fill="none" />
      <circle cx="144" cy="88" r="20" fill={GOLD} stroke={BLACK} strokeWidth="2.8" />
      <path d="M124 88 H164 M144 68 V108 M131 73 C138 83 138 93 131 103 M157 73 C150 83 150 93 157 103"
        stroke={BLACK} strokeWidth="2.6" fill="none" />
      <NameBanner p={p} text="STREET BASKET" />
    </g>);
    case 'space': return (<g>
      <Ring />
      <circle cx="56" cy="92" r="19" fill="#141414" stroke={GOLD} strokeWidth="2.6" />
      <ellipse cx="56" cy="92" rx="34" ry="9" fill="none" stroke={GOLD} strokeWidth="4" transform="rotate(-16 56 92)" />
      <g transform="rotate(28 116 58)">
        <path d="M116 6 C132 24 137 46 134 70 L98 70 C95 46 100 24 116 6 Z" fill={WHITE} stroke={BLACK} strokeWidth="2.8" strokeLinejoin="round" />
        <circle cx="116" cy="42" r="10" fill={BLACK} stroke={GOLD} strokeWidth="3" />
        <path d="M99 58 L82 84 L100 78 Z" fill={GOLD} stroke={BLACK} strokeWidth="2.4" strokeLinejoin="round" />
        <path d="M133 58 L150 84 L132 78 Z" fill={GOLD} stroke={BLACK} strokeWidth="2.4" strokeLinejoin="round" />
        <path d="M104 74 L116 102 L128 74 Z" fill={GOLD} stroke={BLACK} strokeWidth="2.4" strokeLinejoin="round" />
        <path d="M110 74 L116 90 L122 74 Z" fill={WHITE} />
      </g>
      {[[40, 26], [164, 22], [176, 58], [28, 58]].map(([x, y], i) => (
        <path key={i} d={`M${x} ${y - 6} L${x + 1.8} ${y - 1.8} L${x + 6} ${y} L${x + 1.8} ${y + 1.8} L${x} ${y + 6} L${x - 1.8} ${y + 1.8} L${x - 6} ${y} L${x - 1.8} ${y - 1.8} Z`} fill={WHITE} />
      ))}
      <NameBanner p={p} text="SPACE ATTACK" />
    </g>);
    default: return (<g>
      <Ring />
      <Crown x={100} y={34} w={70} />
      <NameBanner p={p} text="ARENA" />
    </g>);
  }
}

/* ---------------- produtos: mesmo emblema, menor ---------------- */

function ProductScene({ id, p }: { id: string; p: string }) {
  const banner = (text: string) => <NameBanner p={p} text={text} y={58} w={120} />;
  switch (id) {
    case 'dragao': return (<g>
      <Ring cx={60} cy={36} r={31} />
      <path d="M24 34 L8 30 L20 44 L6 46 L20 56" fill="none" stroke={GOLD} strokeWidth="5" strokeLinejoin="round" strokeLinecap="round" />
      <path d="M30 18 L14 6 L32 12 L26 0 L42 12 C54 7 68 11 76 20 L90 27 C94 29 93 35 88 36 L76 37 L86 44 C88 48 84 51 79 49 L68 45 C69 54 64 61 55 64 L61 72 L45 66 C32 68 23 61 22 50 C21 36 24 24 30 18 Z"
        fill={GOLD} stroke={BLACK} strokeWidth="2.4" strokeLinejoin="round" transform="translate(2 2) scale(0.92)" />
      <circle cx="66" cy="30" r="3.6" fill={BLACK} />
      <path d="M78 40 l2.4 6 3.4-5 M72 47 l2 6 4-5" fill={WHITE} stroke={BLACK} strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M58 24 L72 28" stroke={BLACK} strokeWidth="3.4" strokeLinecap="round" />
      <circle cx="94" cy="58" r="9" fill={WHITE} stroke={GOLD_D} strokeWidth="2" />
      {banner('DRAGÃO')}
    </g>);
    case 'moldura': return (<g>
      <rect x="28" y="6" width="64" height="56" rx="8" fill={BLACK} stroke={GOLD} strokeWidth="6" />
      <rect x="37" y="15" width="46" height="38" rx="5" fill="none" stroke={GOLD} strokeOpacity="0.55" strokeWidth="2" />
      <path d="M60 22 l4.4 10 10.8 1.1-8 7.3 2.2 10.6L60 45.8l-9.4 5.2 2.2-10.6-8-7.3 10.8-1.1z"
        fill={GOLD} stroke={BLACK} strokeWidth="1.8" strokeLinejoin="round" />
      {banner('MOLDURA')}
    </g>);
    case 'tabuleiro': return (<g>
      <Ring cx={60} cy={36} r={31} />
      <g transform="translate(13 -6) scale(0.47)"><CheckerBoard pieces /></g>
      <Crown x={60} y={4} w={40} />
      {banner('TABULEIRO')}
    </g>);
    case 'ninja': return (<g>
      <Ring cx={60} cy={36} r={31} />
      <g transform="rotate(26 96 30)">
        <rect x="92" y="0" width="7" height="44" rx="3.5" fill={WHITE} stroke={BLACK} strokeWidth="1.6" />
        <rect x="89" y="43" width="13" height="6" rx="2.5" fill={GOLD} stroke={BLACK} strokeWidth="1.4" />
        <rect x="91.5" y="49" width="8" height="15" rx="3.5" fill={BLACK} stroke={GOLD} strokeWidth="1.4" />
      </g>
      <path d="M58 4 C76 4 87 17 87 34 C87 52 74 65 58 65 C42 65 29 52 29 34 C29 17 40 4 58 4 Z"
        fill="#111111" stroke={GOLD} strokeWidth="2.8" />
      <rect x="34" y="26" width="48" height="17" rx="6" fill={WHITE} stroke={BLACK} strokeWidth="1.8" />
      <path d="M39 31 L52 35 M77 31 L64 35" stroke={BLACK} strokeWidth="3.6" strokeLinecap="round" />
      <ellipse cx="46" cy="38" rx="4.4" ry="2.7" fill={BLACK} />
      <ellipse cx="70" cy="38" rx="4.4" ry="2.7" fill={BLACK} />
      <path d="M40 52 q18 8 36 0" stroke={GOLD} strokeWidth="2.8" fill="none" strokeLinecap="round" />
      {banner('NINJA')}
    </g>);
    default: return (<g>
      <Ring cx={60} cy={36} r={31} />
      <Crown x={60} y={22} w={46} />
      {banner('ARENA')}
    </g>);
  }
}

/* ---------------- moldura e exportações ---------------- */

function Defs({ p }: { p: string }) {
  return (
    <defs>
      <radialGradient id={`${p}-bg`} cx="50%" cy="42%" r="78%">
        <stop offset="0%" stopColor="#181818" />
        <stop offset="62%" stopColor="#0a0a0a" />
        <stop offset="100%" stopColor="#040404" />
      </radialGradient>
      <linearGradient id={`${p}-goldtext`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#fff3cf" />
        <stop offset="45%" stopColor="#e9c979" />
        <stop offset="100%" stopColor="#a37c22" />
      </linearGradient>
    </defs>
  );
}

function Frame({ w, h }: { w: number; h: number }) {
  return (
    <g fill="none">
      <rect x="3" y="3" width={w - 6} height={h - 6} stroke={GOLD} strokeOpacity="0.8" strokeWidth="2" />
      <rect x="7" y="7" width={w - 14} height={h - 14} stroke={GOLD} strokeOpacity="0.28" strokeWidth="1" />
    </g>
  );
}

export function GameCover({ id, name }: { id: string; name: string }) {
  const p = useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <svg className="game-cover" viewBox="0 0 200 140" role="img" aria-label={`Capa de ${name}`} preserveAspectRatio="xMidYMid slice">
      <Defs p={p} />
      <rect width="200" height="140" fill={`url(#${p}-bg)`} />
      <Scene id={id} p={p} />
      <Frame w={200} h={140} />
    </svg>
  );
}

export function ProductIcon({ id }: { id: string }) {
  const p = useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <svg className="product-svg" viewBox="0 0 120 90" role="img" aria-hidden="true">
      <Defs p={p} />
      <rect width="120" height="90" rx="8" fill={`url(#${p}-bg)`} />
      <ProductScene id={id} p={p} />
      <Frame w={120} h={90} />
    </svg>
  );
}
