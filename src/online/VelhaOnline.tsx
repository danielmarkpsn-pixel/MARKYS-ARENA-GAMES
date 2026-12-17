import type { MatchDetail } from '../online';

// Tabuleiro da Velha dentro da sala online genérica.
type Props = {
  match: MatchDetail;
  onMove: (move: unknown) => Promise<void>;
  busy: boolean;
};

export default function VelhaOnline({ match, onMove, busy }: Props) {
  const canPlay = match.status === 'playing' && match.myTurn && !busy;
  const board = (match.state.board ?? []) as ('X' | 'O' | null)[];
  const line = (match.state.line ?? null) as number[] | null;
  return (
    <div className="velha-board" role="grid" aria-label="Tabuleiro do jogo da velha online">
      {board.map((cell, i) => (
        <button key={i} role="gridcell"
          className={`velha-cell${line?.includes(i) ? ' win' : ''}`}
          onClick={() => void onMove({ cell: i }).catch(() => {})}
          disabled={!canPlay || !!cell}
          aria-label={`Casa ${i + 1}${cell ? `, ${cell}` : ', vazia'}`}>
          {cell === 'X' && <svg viewBox="0 0 60 60" className="velha-mark x" aria-hidden="true"><path d="M14 14 L46 46 M46 14 L14 46" /></svg>}
          {cell === 'O' && <svg viewBox="0 0 60 60" className="velha-mark o" aria-hidden="true"><circle cx="30" cy="30" r="17" /></svg>}
        </button>
      ))}
    </div>
  );
}
