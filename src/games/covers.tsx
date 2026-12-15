// Capas próprias da Arena, desenhadas em SVG — nenhum emoji genérico.
// Cada jogo tem cena e paleta próprias sobre a identidade preto/dourado da casa.

const PALETTES: Record<string, [string, string, string]> = {
  chess: ['#2b2113', '#171106', '#d9b66d'],
  checkers: ['#3a2415', '#1c1108', '#e0aa6e'],
  domino: ['#0d3b2e', '#07231b', '#e9dcbc'],
  velha: ['#2e2a24', '#171410', '#f2e6c8'],
  pinball: ['#2a1038', '#12071e', '#ff5fd2'],
  racing: ['#33150d', '#180a06', '#ff8a3d'],
  basket: ['#2e1c0d', '#170e06', '#ff9f43'],
  snake: ['#0a2e22', '#051812', '#3ddc97'],
  tetris: ['#12263d', '#08131f', '#5ec8ff'],
  paciencia: ['#0d3b2e', '#07231b', '#e7c77f'],
  minado: ['#3a3a3a', '#1c1c1c', '#d23b2e'],
  space: ['#171238', '#0a0720', '#9d8cff'],
  blackjack: ['#0d3b2e', '#07231b', '#e7c77f'],
  poker: ['#33101c', '#1a0810', '#ff5f7a'],
  truco: ['#123524', '#081c12', '#ffd23d'],
  sinuca: ['#0d3b2e', '#06231a', '#e7c77f'],
};

function Motif({ id, accent }: { id: string; accent: string }) {
  const gold = '#e7c77f';
  switch (id) {
    case 'chess': // cavalo clássico
      return <g fill="#f2e6c8" stroke="#171106" strokeWidth="2.5" strokeLinejoin="round">
        <path d="M72 108 L78 84 C74 76 76 66 84 58 L96 34 C98 29 105 28 108 33 L112 24 L118 34 C130 40 138 52 137 66 L136 76 L118 72 C112 78 110 86 112 94 L118 108 Z" />
        <rect x="64" y="108" width="62" height="9" rx="3" fill={gold} />
        <circle cx="104" cy="48" r="3.4" fill="#171106" stroke="none" />
        <path d="M84 58 C92 64 94 74 90 84" fill="none" stroke="#b3965c" strokeWidth="3" />
      </g>;
    case 'checkers': // peças de madeira empilhadas
      return <g>
        <ellipse cx="86" cy="102" rx="34" ry="12" fill="#5a3a1e" />
        <ellipse cx="86" cy="94" rx="34" ry="13" fill="#c99a5b" stroke="#7a5227" strokeWidth="2" />
        <ellipse cx="86" cy="94" rx="22" ry="8" fill="none" stroke="#8a5f30" strokeWidth="2.5" />
        <ellipse cx="122" cy="78" rx="30" ry="11" fill="#241407" />
        <ellipse cx="122" cy="70" rx="30" ry="12" fill="#4a2c14" stroke="#1c0f04" strokeWidth="2" />
        <ellipse cx="122" cy="70" rx="19" ry="7" fill="none" stroke="#8a5f30" strokeWidth="2.5" />
        <path d="M112 66 l4-7 5 6 5-6 4 7 z" fill={gold} />
      </g>;
    case 'domino': // pedra de marfim sobre o feltro
      return <g transform="rotate(-14 100 72)">
        <rect x="52" y="46" width="96" height="52" rx="9" fill="#f7efdb" stroke="#a8894f" strokeWidth="2.5" />
        <line x1="100" y1="50" x2="100" y2="94" stroke="#b3965c" strokeWidth="2.5" />
        <circle cx="100" cy="72" r="3.5" fill="#8a6d35" />
        {[[66, 60], [86, 60], [66, 84], [86, 84], [76, 72], [114, 58], [132, 72], [114, 86]].map(([x, y], i) =>
          <circle key={i} cx={x} cy={y} r="5" fill="#241a08" />)}
      </g>;
    case 'velha': // grade clássica com X e O
      return <g strokeLinecap="round">
        <path d="M78 30 V114 M122 30 V114 M56 52 H144 M56 92 H144" stroke="#c9b489" strokeWidth="5" />
        <path d="M62 34 L74 48 M74 34 L62 48" stroke={accent} strokeWidth="6" />
        <circle cx="100" cy="72" r="12" fill="none" stroke={gold} strokeWidth="6" />
        <path d="M128 96 L140 110 M140 96 L128 110" stroke={accent} strokeWidth="6" />
      </g>;
    case 'pinball':
      return <g>
        <circle cx="100" cy="52" r="17" fill="#f4f6ff" stroke={accent} strokeWidth="3" />
        <circle cx="72" cy="86" r="8" fill="none" stroke={gold} strokeWidth="3" />
        <circle cx="128" cy="86" r="8" fill="none" stroke={gold} strokeWidth="3" />
        <path d="M58 112 L88 100 M142 112 L112 100" stroke={accent} strokeWidth="7" strokeLinecap="round" />
        <path d="M100 22 v-8 M64 34 l-6-6 M136 34 l6-6" stroke={gold} strokeWidth="3.5" strokeLinecap="round" />
      </g>;
    case 'racing':
      return <g>
        <path d="M34 96 C50 74 72 66 96 64 L118 46 C124 41 134 42 140 48 L152 64 C164 68 170 78 168 96 L156 96 A13 13 0 0 0 130 96 L78 96 A13 13 0 0 0 52 96 Z" fill={accent} stroke="#180a06" strokeWidth="2.5" />
        <path d="M96 64 L116 50 L132 64 Z" fill="#bfe9ff" />
        <circle cx="65" cy="96" r="12" fill="#141414" stroke="#e7c77f" strokeWidth="3" />
        <circle cx="143" cy="96" r="12" fill="#141414" stroke="#e7c77f" strokeWidth="3" />
        <path d="M20 58 H52 M14 74 H44" stroke={gold} strokeWidth="4" strokeLinecap="round" />
      </g>;
    case 'basket':
      return <g>
        <rect x="66" y="26" width="68" height="44" rx="4" fill="#f2e6c8" stroke="#8a5f30" strokeWidth="3" />
        <rect x="86" y="42" width="28" height="20" fill="none" stroke={accent} strokeWidth="3.5" />
        <ellipse cx="100" cy="70" rx="17" ry="5" fill="none" stroke={accent} strokeWidth="4" />
        <path d="M86 73 L92 96 M114 73 L108 96 M92 96 H108 M86 82 H114" stroke="#e8e2d2" strokeWidth="2.5" fill="none" />
        <circle cx="52" cy="98" r="17" fill="#e07b2a" stroke="#7a3c10" strokeWidth="2.5" />
        <path d="M35 98 H69 M52 81 V115 M40 86 C48 94 48 102 40 110 M64 86 C56 94 56 102 64 110" stroke="#7a3c10" strokeWidth="2" fill="none" />
      </g>;
    case 'snake': // cobrinha pixel
      return <g fill={accent}>
        {[[46, 92], [62, 92], [78, 92], [78, 76], [78, 60], [94, 60], [110, 60], [110, 44], [126, 44]].map(([x, y], i) =>
          <rect key={i} x={x} y={y} width="15" height="15" rx="3" opacity={0.55 + i * 0.055} />)}
        <circle cx="136" cy="48" r="2.6" fill="#051812" />
        <circle cx="150" cy="92" r="8" fill="#ff5f7a" />
        <path d="M150 84 q3-7 9-7" stroke="#3ddc97" strokeWidth="3" fill="none" strokeLinecap="round" />
      </g>;
    case 'tetris':
      return <g stroke="#08131f" strokeWidth="2">
        <rect x="62" y="86" width="24" height="24" fill="#5ec8ff" /><rect x="86" y="86" width="24" height="24" fill="#ffd23d" />
        <rect x="110" y="86" width="24" height="24" fill="#ff5f7a" /><rect x="86" y="62" width="24" height="24" fill="#3ddc97" />
        <rect x="110" y="38" width="24" height="24" fill="#9d8cff" /><rect x="134" y="38" width="24" height="24" fill="#9d8cff" />
        <rect x="38" y="62" width="24" height="24" fill="#ff8a3d" />
      </g>;
    case 'space':
      return <g>
        <path d="M100 24 C112 44 116 66 112 88 L88 88 C84 66 88 44 100 24 Z" fill="#e8ecff" stroke="#3a3670" strokeWidth="2.5" />
        <circle cx="100" cy="56" r="9" fill={accent} stroke="#3a3670" strokeWidth="2.5" />
        <path d="M88 76 L66 104 L88 98 M112 76 L134 104 L112 98" fill="#ff5f7a" stroke="#5c1224" strokeWidth="2" />
        <path d="M92 92 C94 104 97 112 100 120 C103 112 106 104 108 92 Z" fill="#ffb03d" />
        {[[40, 36], [160, 30], [150, 76], [48, 84]].map(([x, y], i) =>
          <path key={i} d={`M${x} ${y - 6} L${x + 2} ${y - 2} L${x + 6} ${y} L${x + 2} ${y + 2} L${x} ${y + 6} L${x - 2} ${y + 2} L${x - 6} ${y} L${x - 2} ${y - 2} Z`} fill={gold} />)}
      </g>;
    case 'blackjack': // ás e rei, 21
      return <g fontFamily="Georgia, serif" fontWeight="bold">
        <g transform="rotate(-10 82 74)">
          <rect x="56" y="34" width="54" height="78" rx="7" fill="#fdfaf2" stroke="#b9a678" strokeWidth="2" />
          <text x="64" y="56" fontSize="22" fill="#1c1c1c">A</text>
          <path d="M83 62 c-9 12-16 17-16 24 a8 8 0 0 0 13 6 c-1 4-3 7-6 9 h18 c-3-2-5-5-6-9 a8 8 0 0 0 13-6 c0-7-7-12-16-24z" fill="#1c1c1c" />
        </g>
        <g transform="rotate(10 122 74)">
          <rect x="96" y="34" width="54" height="78" rx="7" fill="#fdfaf2" stroke="#b9a678" strokeWidth="2" />
          <text x="104" y="56" fontSize="22" fill="#c0272d">K</text>
          <path d="M123 64 c6-8 18-3 14 7 c-3 8-10 9-14 16 c-4-7-11-8-14-16 c-4-10 8-15 14-7z M123 86 l-4 12 h8z" fill="#c0272d" />
        </g>
      </g>;
    case 'poker': // fichas e cartas
      return <g>
        <g transform="rotate(-12 78 66)">
          <rect x="54" y="28" width="50" height="72" rx="7" fill="#fdfaf2" stroke="#b9a678" strokeWidth="2" />
          <path d="M79 46 c6-8 18-3 14 7 c-3 8-10 9-14 16 c-4-7-11-8-14-16 c-4-10 8-15 14-7z" fill="#c0272d" />
        </g>
        <g transform="rotate(12 124 66)">
          <rect x="100" y="28" width="50" height="72" rx="7" fill="#fdfaf2" stroke="#b9a678" strokeWidth="2" />
          <path d="M125 44 L140 64 L125 84 L110 64 Z" fill="#c0272d" />
        </g>
        <circle cx="76" cy="104" r="17" fill="#1c1c1c" stroke="#f2e6c8" strokeWidth="4" strokeDasharray="7 6" />
        <circle cx="108" cy="110" r="17" fill="#c0272d" stroke="#f2e6c8" strokeWidth="4" strokeDasharray="7 6" />
        <circle cx="136" cy="102" r="15" fill="#2456a6" stroke="#f2e6c8" strokeWidth="4" strokeDasharray="6 5" />
      </g>;
    case 'truco': // três de ouros e manilha
      return <g fontFamily="Georgia, serif" fontWeight="bold">
        <g transform="rotate(-9 84 74)">
          <rect x="58" y="34" width="54" height="78" rx="7" fill="#fdfaf2" stroke="#b9a678" strokeWidth="2" />
          <text x="66" y="56" fontSize="22" fill="#c0272d">3</text>
          <path d="M85 62 L100 82 L85 102 L70 82 Z" fill="#c0272d" />
        </g>
        <g transform="rotate(11 124 74)">
          <rect x="98" y="34" width="54" height="78" rx="7" fill="#fdfaf2" stroke="#b9a678" strokeWidth="2" />
          <text x="106" y="56" fontSize="20" fill="#1c1c1c">7</text>
          <path d="M125 64 c-8 11-14 15-14 21 a7 7 0 0 0 11 5 c-1 4-2 6-5 8 h16 c-3-2-4-4-5-8 a7 7 0 0 0 11-5 c0-6-6-10-14-21z" fill="#1c1c1c" />
        </g>
      </g>;
    case 'sinuca': // mesa verde clássica, triângulo e taco
      return <g>
        <rect x="22" y="34" width="156" height="78" rx="14" fill="#5a3a1e" stroke="#2e1a08" strokeWidth="3" />
        <rect x="34" y="44" width="132" height="58" rx="8" fill="#0e5c3c" />
        {[[34,44],[100,44],[166,44],[34,102],[100,102],[166,102]].map(([x,y],i) =>
          <circle key={i} cx={x} cy={y} r="7" fill="#0a0a0a" stroke={gold} strokeWidth="2" />)}
        <circle cx="62" cy="73" r="8" fill="#fdfaf2" stroke="#00000055" />
        <circle cx="64" cy="70" r="2" fill="#d23b2e" />
        {[[128,73,'#f2c230'],[142,65,'#2456c8'],[142,81,'#d23b2e'],[154,57,'#6b3fa0'],[154,73,'#171717'],[154,89,'#e07b2a']].map(([x,y,c],i) =>
          <g key={i}><circle cx={x as number} cy={y as number} r="7.5" fill={c as string} stroke="#00000055" />
          <circle cx={(x as number)-2.5} cy={(y as number)-3} r="2.2" fill="#ffffff" opacity="0.75" /></g>)}
        <path d="M30 122 L96 84" stroke="#c99a5b" strokeWidth="5" strokeLinecap="round" />
        <path d="M30 122 L52 110" stroke="#3a2410" strokeWidth="7" strokeLinecap="round" />
      </g>;
    case 'paciencia': // leque de cartas e fundação
      return <g fontFamily="Georgia, serif" fontWeight="bold">
        <g transform="rotate(-14 70 78)"><rect x="44" y="40" width="52" height="74" rx="7" fill="#fdfaf2" stroke="#b9a678" strokeWidth="2" />
          <text x="52" y="62" fontSize="20" fill="#1c1c1c">K</text><path d="M70 66 c-8 11-14 15-14 21 a7 7 0 0 0 11 5 c-1 4-2 6-5 8 h16 c-3-2-4-4-5-8 a7 7 0 0 0 11-5 c0-6-6-10-14-21z" fill="#1c1c1c" /></g>
        <g transform="rotate(0 104 74)"><rect x="78" y="36" width="52" height="74" rx="7" fill="#fdfaf2" stroke="#b9a678" strokeWidth="2" />
          <text x="86" y="58" fontSize="20" fill="#c0272d">Q</text><path d="M104 62 c6-8 18-3 14 7 c-3 8-10 9-14 16 c-4-7-11-8-14-16 c-4-10 8-15 14-7z" fill="#c0272d" /></g>
        <g transform="rotate(14 138 78)"><rect x="112" y="40" width="52" height="74" rx="7" fill="#fdfaf2" stroke="#b9a678" strokeWidth="2" />
          <text x="120" y="62" fontSize="20" fill="#c0272d">A</text><path d="M138 66 L153 86 L138 106 L123 86 Z" fill="#c0272d" /></g>
      </g>;
    case 'minado': // grade clássica, mina e bandeira
      return <g>
        {[0,1,2,3].map(r => [0,1,2,3,4].map(c =>
          <rect key={`${r}-${c}`} x={40 + c * 24} y={30 + r * 24} width="22" height="22" rx="3"
            fill={(r + c) % 2 ? '#c9c9c9' : '#e4e4e4'} stroke="#8a8a8a" strokeWidth="1.5" />))}
        <text x="52" y="48" fontFamily="Georgia, serif" fontWeight="bold" fontSize="17" fill="#2456c8">1</text>
        <text x="76" y="72" fontFamily="Georgia, serif" fontWeight="bold" fontSize="17" fill="#1e7d32">2</text>
        <text x="124" y="48" fontFamily="Georgia, serif" fontWeight="bold" fontSize="17" fill="#d23b2e">3</text>
        <g stroke="#1c1c1c" strokeWidth="3.5" strokeLinecap="round">
          <path d="M112 78 V118 M92 98 H132 M98 84 L126 112 M126 84 L98 112" />
        </g>
        <circle cx="112" cy="98" r="13" fill="#1c1c1c" />
        <circle cx="107" cy="93" r="3.5" fill="#ffffff" opacity="0.8" />
        <path d="M148 58 V86" stroke="#5a3a1e" strokeWidth="3.5" strokeLinecap="round" />
        <path d="M148 58 L168 65 L148 73 Z" fill={accent} />
      </g>;
    default:
      return <circle cx="100" cy="72" r="30" fill="none" stroke={accent} strokeWidth="5" />;
  }
}

export function GameCover({ id, name }: { id: string; name: string }) {
  const [from, to, accent] = PALETTES[id] ?? PALETTES.chess;
  const gid = `cover-${id}`;
  return (
    <svg className="game-cover" viewBox="0 0 200 140" role="img" aria-label={`Capa de ${name}`} preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={from} /><stop offset="100%" stopColor={to} />
        </linearGradient>
        <pattern id={`${gid}-dots`} width="18" height="18" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1.3" fill="#ffffff" opacity="0.14" />
        </pattern>
      </defs>
      <rect width="200" height="140" fill={`url(#${gid})`} />
      <rect width="200" height="140" fill={`url(#${gid}-dots)`} />
      <circle cx="168" cy="18" r="52" fill={accent} opacity="0.16" />
      <circle cx="18" cy="128" r="44" fill={accent} opacity="0.12" />
      <Motif id={id} accent={accent} />
      <rect x="1" y="1" width="198" height="138" fill="none" stroke="#d9b66d" strokeOpacity="0.35" strokeWidth="2" />
    </svg>
  );
}

export function ProductIcon({ id }: { id: string }) {
  const gold = '#e7c77f';
  return (
    <svg className="product-svg" viewBox="0 0 120 90" role="img" aria-hidden="true">
      {id === 'dragao' && <g fill="none" stroke={gold} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M28 66 C24 44 38 26 58 24 L50 12 L66 20 C82 20 94 32 94 46 L78 42 C84 54 78 68 64 72 L70 82 L54 76 C40 78 30 74 28 66Z" fill="#2c2110" />
        <circle cx="72" cy="38" r="3.5" fill={gold} stroke="none" />
        <path d="M88 52 q10 2 14-6 M34 58 q-12 0-16-10" />
      </g>}
      {id === 'moldura' && <g fill="none" stroke={gold} strokeWidth="4">
        <rect x="26" y="14" width="68" height="62" rx="8" />
        <rect x="38" y="26" width="44" height="38" rx="5" strokeOpacity="0.6" />
        <path d="M60 34 l3.5 8 8.5 1-6 6 1.5 8.5L60 53l-7.5 4.5L54 49l-6-6 8.5-1z" fill={gold} stroke="none" />
      </g>}
      {id === 'tabuleiro' && <g stroke="#171106" strokeWidth="1.5">
        {[0, 1, 2, 3].map(r => [0, 1, 2, 3].map(c =>
          <rect key={`${r}-${c}`} x={28 + c * 16} y={13 + r * 16} width="16" height="16" fill={(r + c) % 2 ? '#4a3a20' : '#efe3c2'} />))}
        <path d="M60 20 l3 7 7 1-5 5 1.5 7L60 36l-6.5 4L55 33l-5-5 7-1z" fill={gold} stroke="none" />
      </g>}
      {id === 'ninja' && <g>
        <path d="M60 10 C82 10 94 26 94 46 C94 68 80 82 60 82 C40 82 26 68 26 46 C26 26 38 10 60 10Z" fill="#1c1c22" stroke={gold} strokeWidth="3" />
        <path d="M34 40 H86 V54 H34 Z" fill="#f2d7b6" />
        <path d="M42 47 q7-5 14 0 M64 47 q7-5 14 0" stroke="#1c1c22" strokeWidth="3.5" fill="none" strokeLinecap="round" />
        <path d="M60 10 q4-8 14-8 M60 10 q-2-8-12-9" stroke="#c0272d" strokeWidth="4" fill="none" strokeLinecap="round" />
      </g>}
    </svg>
  );
}
