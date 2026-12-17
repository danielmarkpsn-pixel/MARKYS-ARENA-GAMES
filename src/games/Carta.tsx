import type { Card, Suit } from './pokerEngine';
import { RANK_LABEL } from './pokerEngine';

// Carta clássica reutilizável (Poker agora; 21 depois): índices nos cantos,
// pips nos lugares tradicionais, figuras com moldura dupla e verso
// preto/dourado da casa. Tamanho controlado por CSS (.carta width/height).

export const SUIT_SYMBOL: Record<Suit, string> = {
  espadas: '♠', copas: '♥', ouros: '♦', paus: '♣',
};
const SUIT_NAME: Record<Suit, string> = {
  espadas: 'espadas', copas: 'copas', ouros: 'ouros', paus: 'paus',
};

// Posições dos pips numa grade 3×5 (x: 0..2, y: 0..4), padrão clássico.
// Pips da metade inferior aparecem de cabeça para baixo, como no baralho real.
const PIPS: Record<number, [number, number][]> = {
  2: [[1, 0], [1, 4]],
  3: [[1, 0], [1, 2], [1, 4]],
  4: [[0, 0], [2, 0], [0, 4], [2, 4]],
  5: [[0, 0], [2, 0], [1, 2], [0, 4], [2, 4]],
  6: [[0, 0], [2, 0], [0, 2], [2, 2], [0, 4], [2, 4]],
  7: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2], [0, 4], [2, 4]],
  8: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2], [1, 3], [0, 4], [2, 4]],
  9: [[0, 0], [2, 0], [0, 1.5], [2, 1.5], [1, 2], [0, 2.5], [2, 2.5], [0, 4], [2, 4]],
  10: [[0, 0], [2, 0], [1, 0.75], [0, 1.5], [2, 1.5], [0, 2.5], [2, 2.5], [1, 3.25], [0, 4], [2, 4]],
};

function FaceArt({ rank, suit }: { rank: number; suit: Suit }) {
  // Figura digna sem desenho genérico: moldura dupla, letra serifada grande,
  // naipe e coroa estilizada, espelhada na metade inferior como no clássico.
  const label = RANK_LABEL[rank];
  const half = (flip: boolean) => (
    <span className={flip ? 'carta-face-half flip' : 'carta-face-half'} aria-hidden="true">
      <svg viewBox="0 0 60 44" className="carta-crown" aria-hidden="true">
        <path d="M6 36 L12 14 L22 28 L30 8 L38 28 L48 14 L54 36 Z" />
        <rect x="6" y="38" width="48" height="4" rx="2" />
      </svg>
      <span className="carta-face-letter">{label}</span>
      <span className="carta-face-suit">{SUIT_SYMBOL[suit]}</span>
    </span>
  );
  return (
    <span className="carta-face" aria-hidden="true">
      {half(false)}
      {half(true)}
    </span>
  );
}

export default function Carta({
  card, hidden = false, className = '',
}: {
  card?: Card;
  hidden?: boolean;
  className?: string;
}) {
  if (hidden || !card) {
    return (
      <span className={`carta carta-back ${className}`} role="img" aria-label="Carta virada">
        <span className="carta-back-inner" aria-hidden="true">
          <span className="carta-back-emblem">♠</span>
        </span>
      </span>
    );
  }
  const red = card.suit === 'copas' || card.suit === 'ouros';
  const label = RANK_LABEL[card.rank];
  return (
    <span
      className={`carta${red ? ' carta-red' : ''} ${className}`}
      role="img"
      aria-label={`${label} de ${SUIT_NAME[card.suit]}`}
    >
      <span className="carta-corner top" aria-hidden="true">{label}<i>{SUIT_SYMBOL[card.suit]}</i></span>
      {card.rank === 14 && (
        <span className="carta-ace" aria-hidden="true">{SUIT_SYMBOL[card.suit]}</span>
      )}
      {card.rank >= 2 && card.rank <= 10 && (
        <span className="carta-pips" aria-hidden="true">
          {PIPS[card.rank].map(([x, y], i) => (
            <span
              key={i}
              className={y > 2 ? 'carta-pip flip' : 'carta-pip'}
              style={{ left: `${18 + x * 32}%`, top: `${10 + y * 20}%` }}
            >
              {SUIT_SYMBOL[card.suit]}
            </span>
          ))}
        </span>
      )}
      {card.rank >= 11 && card.rank <= 13 && <FaceArt rank={card.rank} suit={card.suit} />}
      <span className="carta-corner bottom" aria-hidden="true">{label}<i>{SUIT_SYMBOL[card.suit]}</i></span>
    </span>
  );
}

export function CartaVazia({ className = '' }: { className?: string }) {
  return <span className={`carta carta-empty ${className}`} aria-hidden="true" />;
}
