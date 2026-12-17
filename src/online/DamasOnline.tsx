import { useEffect, useMemo, useState } from 'react';
import { Crown } from 'lucide-react';
import type { MatchDetail } from '../online';
import './damas-online.css';

// Damas online: o servidor manda no estado (match.state = view de
// worker/games/damas.js). Aqui só escolhemos a intenção: tocar na peça e
// depois em cada casa do caminho — captura em cadeia é montada passo a passo
// e enviada inteira ({from, path}) quando o caminho legal se completa.
// Visual clássico de madeira (classes .damas do styles.css, igual ao solo);
// x = claras embaixo, o = escuras embaixo (tabuleiro invertido).

type Side = 'x' | 'o';
type Pos = { r: number; c: number };
type LegalMove = { from: Pos; path: Pos[]; captured: Pos[] };
type DamasView = {
  board: (string | null)[];
  turn: Side;
  legalMoves: LegalMove[];
  mustCapture: boolean;
  capturedBy: { x: number; o: number };
  remaining: { x: number; o: number };
  lastMove: { side: Side; from: Pos; path: Pos[]; captured: Pos[]; promoted: boolean } | null;
  kingOnlyMoves: number;
  drawAtKingOnlyMoves: number;
  over: { winnerSide: Side | null; reason: string } | null;
};

const samePos = (a: Pos, b: Pos) => a.r === b.r && a.c === b.c;

export default function DamasOnline({ match, onMove, busy }: {
  match: MatchDetail;
  onMove: (move: unknown) => Promise<void>;
  busy: boolean;
}) {
  const view = match.state as unknown as DamasView;
  const mySide = match.mySide;
  const flipped = mySide === 'o';
  const [selected, setSelected] = useState<Pos | null>(null);
  const [steps, setSteps] = useState<Pos[]>([]);
  const [error, setError] = useState('');

  // Estado novo do servidor (lance do oponente, revanche) limpa a seleção.
  const boardKey = view.board.map(p => p ?? '.').join('') + view.turn + match.status;
  useEffect(() => { setSelected(null); setSteps([]); setError(''); }, [boardKey]);

  const canPlay = match.status === 'playing' && match.myTurn && !busy && !view.over;
  const myMoves = useMemo(
    () => (canPlay ? view.legalMoves : []),
    [canPlay, view.legalMoves],
  );
  // Candidatos: lances da peça escolhida que começam com os passos já tocados.
  const candidates = selected
    ? myMoves.filter(m => samePos(m.from, selected)
      && steps.every((step, i) => m.path[i] && samePos(m.path[i], step)))
    : [];
  const nextSteps = candidates
    .map(m => m.path[steps.length])
    .filter((p): p is Pos => !!p);

  const rows = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
  const cols = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];

  const submit = (move: LegalMove) => {
    setSelected(null);
    setSteps([]);
    onMove({ from: move.from, path: move.path }).catch((e: unknown) => {
      setError(e instanceof Error ? e.message : 'Jogada recusada. Tente de novo.');
    });
  };

  const clickCell = (r: number, c: number) => {
    if (!canPlay) return;
    const pos = { r, c };
    if (selected && nextSteps.some(p => samePos(p, pos))) {
      const newSteps = [...steps, pos];
      const complete = candidates.find(m => m.path.length === newSteps.length);
      if (complete) { submit(complete); return; }
      setSteps(newSteps);
      return;
    }
    if (selected && samePos(selected, pos) && steps.length === 0) {
      setSelected(null);
      return;
    }
    if (myMoves.some(m => samePos(m.from, pos))) {
      setSelected(pos);
      setSteps([]);
      setError('');
    } else if (steps.length === 0) {
      setSelected(null);
    }
  };

  const isNext = (r: number, c: number) => nextSteps.some(p => p.r === r && p.c === c);
  const isStepped = (r: number, c: number) => steps.some(p => p.r === r && p.c === c);
  const isLast = (r: number, c: number) => !!view.lastMove
    && (samePos(view.lastMove.from, { r, c }) || view.lastMove.path.some(p => p.r === r && p.c === c));
  const movable = (r: number, c: number) => canPlay && steps.length === 0
    && myMoves.some(m => m.from.r === r && m.from.c === c);

  const other = (side: Side): Side => (side === 'x' ? 'o' : 'x');
  const opponentSide: Side = other(mySide);
  const status = view.over
    ? view.over.winnerSide === null
      ? 'Empate — 40 lances só de damas sem captura'
      : view.over.winnerSide === mySide ? 'Você venceu — oponente sem lances' : 'Oponente venceu — você ficou sem lances'
    : match.status !== 'playing'
      ? 'Aguardando a partida começar'
      : !match.myTurn
        ? 'Vez do oponente'
        : steps.length > 0
          ? 'Continue a captura'
          : view.mustCapture
            ? 'Sua vez — captura obrigatória pela maior quantidade'
            : 'Sua vez';

  const capturedRow = (side: Side, label: string) => (
    <div className="damas-on-captured" aria-label={label}>
      <span className={`damas-on-pips ${side === 'x' ? 'dark' : 'light'}`} aria-hidden="true">
        {'●'.repeat(view.capturedBy[side])}
      </span>
      <small>{view.capturedBy[side]} capturada{view.capturedBy[side] === 1 ? '' : 's'} · {view.remaining[other(side)]} em jogo</small>
    </div>
  );

  return (
    <div className="damas damas-on">
      {capturedRow(opponentSide, 'Peças que o oponente capturou de você')}
      <div className="damas-frame">
        <div className="damas-ranks" aria-hidden="true">
          {rows.map(r => <span key={r}>{8 - r}</span>)}
        </div>
        <div className="damas-board" role="grid" aria-label="Tabuleiro de damas online">
          {rows.map(r => cols.map(c => {
            const piece = view.board[r * 8 + c];
            const dark = (r + c) % 2 === 1;
            const classes = ['damas-cell', dark ? 'dark' : 'light',
              selected?.r === r && selected?.c === c ? 'selected' : '',
              isStepped(r, c) ? 'selected' : '',
              isLast(r, c) ? 'last' : ''].join(' ');
            const mine = piece !== null && piece.toLowerCase() === mySide;
            return (
              <button key={`${r}-${c}`} type="button" role="gridcell" className={classes}
                onClick={() => clickCell(r, c)} disabled={!canPlay}
                aria-label={`${'abcdefgh'[c]}${8 - r}${piece ? `, peça ${mine ? 'sua' : 'do oponente'}${piece === piece.toUpperCase() ? ' (dama)' : ''}` : ''}${isNext(r, c) ? ', destino legal' : ''}`}>
                {piece && (
                  <span className={`damas-piece ${piece.toLowerCase() === 'x' ? 'gold' : 'black'}${movable(r, c) ? ' movable' : ''}`}>
                    {piece === piece.toUpperCase() && <Crown size={18} />}
                  </span>
                )}
                {isNext(r, c) && !piece && <span className="damas-dot" />}
                {isNext(r, c) && piece && <span className="damas-on-ring" />}
              </button>
            );
          }))}
        </div>
        <div aria-hidden="true" />
        <div className="damas-files" aria-hidden="true">
          {cols.map(c => <span key={c}>{'abcdefgh'[c]}</span>)}
        </div>
      </div>
      {capturedRow(mySide, 'Peças que você capturou')}
      <p className="damas-on-status" role="status">{status}</p>
      {error && <p className="damas-on-error" role="alert">{error}</p>}
    </div>
  );
}
