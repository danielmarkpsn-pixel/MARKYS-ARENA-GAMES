import { useEffect, useMemo, useState } from 'react';
import type { MatchDetail } from '../online';
import './xadrez-online.css';

// Xadrez online: o servidor manda no estado (match.state = view de
// worker/games/xadrez.js). Aqui só escolhemos a intenção {from, to,
// promotion?} com casas 0..63 (0 = a8, 63 = h1, igual ao motor solo).
// Visual clássico (classes .xadrez/.xad-* do styles.css, igual ao solo);
// x = brancas embaixo, o = pretas embaixo (tabuleiro invertido).

type Side = 'x' | 'o';
type LegalMove = {
  from: number; to: number;
  promotion?: 'q' | 'r' | 'b' | 'n';
  captured?: string; castle?: 'K' | 'Q'; enPassant?: boolean;
};
type XadrezView = {
  board: (string | null)[];
  fen: string;
  turn: Side;
  legalMoves: LegalMove[];
  check: boolean;
  checkSquare: number | null;
  capturedBy: { x: string[]; o: string[] };
  lastMove: { side: Side; san: string; from: number; to: number } | null;
  moves: string[];
  over: { winnerSide: Side | null; reason: string } | null;
};

const GLYPH: Record<string, string> = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
const PIECE_NAME: Record<string, string> = { k: 'rei', q: 'dama', r: 'torre', b: 'bispo', n: 'cavalo', p: 'peão' };
const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const squareName = (sq: number) => 'abcdefgh'[sq % 8] + (8 - Math.floor(sq / 8));
const other = (side: Side): Side => (side === 'x' ? 'o' : 'x');
const DRAW_REASON: Record<string, string> = {
  stalemate: 'Empate — rei afogado',
  material: 'Empate — material insuficiente',
  fifty: 'Empate — regra dos 50 lances',
  repetition: 'Empate — repetição tripla',
};

export default function XadrezOnline({ match, onMove, busy }: {
  match: MatchDetail;
  onMove: (move: unknown) => Promise<void>;
  busy: boolean;
}) {
  const view = match.state as unknown as XadrezView;
  const mySide = match.mySide;
  const flipped = mySide === 'o';
  const [selected, setSelected] = useState<number | null>(null);
  const [promotion, setPromotion] = useState<LegalMove[] | null>(null);
  const [error, setError] = useState('');

  // Estado novo do servidor (lance do oponente, revanche) limpa a seleção.
  useEffect(() => { setSelected(null); setPromotion(null); setError(''); }, [view.fen, match.status]);

  const canPlay = match.status === 'playing' && match.myTurn && !busy && !view.over;
  const myMoves = useMemo(
    () => (canPlay ? view.legalMoves : []),
    [canPlay, view.legalMoves],
  );
  const destinations = selected === null ? [] : myMoves.filter(m => m.from === selected);

  const rows = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
  const cols = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];

  const submit = (move: LegalMove) => {
    setSelected(null);
    setPromotion(null);
    onMove({
      from: move.from,
      to: move.to,
      ...(move.promotion ? { promotion: move.promotion } : {}),
    }).catch((e: unknown) => {
      setError(e instanceof Error ? e.message : 'Lance recusado. Tente de novo.');
    });
  };

  const clickSquare = (sq: number) => {
    if (!canPlay || promotion) return;
    const dests = destinations.filter(m => m.to === sq);
    if (dests.length > 1) { setPromotion(dests); return; }
    if (dests.length === 1) { submit(dests[0]); return; }
    setSelected(myMoves.some(m => m.from === sq) ? sq : null);
    setError('');
  };

  const material = (side: Side) => view.capturedBy[side].reduce((sum, p) => sum + (VALUE[p] ?? 0), 0);
  const diff = material(mySide) - material(other(mySide));
  const capturedRow = (side: Side, label: string) => {
    const pieces = [...view.capturedBy[side]].sort((a, b) => (VALUE[b] ?? 0) - (VALUE[a] ?? 0));
    const advantage = side === mySide ? diff : -diff;
    return (
      <div className="xad-on-captured" aria-label={label}>
        <span className={`xad-captured ${side === 'x' ? 'black' : 'white'}`}>
          {pieces.map((p, i) => <span key={i}>{GLYPH[p]}</span>)}
          {advantage > 0 && <em>+{advantage}</em>}
        </span>
      </div>
    );
  };

  const status = view.over
    ? view.over.reason === 'mate'
      ? view.over.winnerSide === mySide ? 'Xeque-mate — você venceu' : 'Xeque-mate — oponente venceu'
      : DRAW_REASON[view.over.reason] ?? 'Empate'
    : match.status !== 'playing'
      ? 'Aguardando a partida começar'
      : !match.myTurn
        ? view.check ? 'Xeque no oponente — vez dele' : 'Vez do oponente'
        : view.check ? 'Xeque — sua vez' : 'Sua vez';

  return (
    <div className="damas xadrez xad-on">
      {capturedRow(other(mySide), 'Peças que o oponente capturou de você')}
      <div className="xad-frame">
        <div className="xad-ranks" aria-hidden="true">
          {rows.map(r => <span key={r}>{8 - r}</span>)}
        </div>
        <div className="xad-board" role="grid" aria-label="Tabuleiro de xadrez online">
          {rows.map(r => cols.map(c => {
            const sq = r * 8 + c;
            const piece = view.board[sq];
            const dark = (r + c) % 2 === 1;
            const dest = destinations.find(m => m.to === sq);
            const classes = ['xad-cell', dark ? 'dark' : 'light',
              selected === sq ? 'selected' : '',
              view.lastMove && (view.lastMove.from === sq || view.lastMove.to === sq) ? 'last' : '',
              view.checkSquare === sq ? 'check' : ''].join(' ');
            const isWhite = piece !== null && piece === piece.toUpperCase();
            const mine = piece !== null && (isWhite ? mySide === 'x' : mySide === 'o');
            return (
              <button key={sq} type="button" role="gridcell" className={classes}
                onClick={() => clickSquare(sq)} disabled={!canPlay}
                aria-label={`${squareName(sq)}${piece ? `, ${PIECE_NAME[piece.toLowerCase()]} ${mine ? 'seu' : 'do oponente'}` : ''}${dest ? ', destino legal' : ''}`}>
                {piece && (
                  <span className={`xad-piece ${isWhite ? 'white' : 'black'}`}>
                    {GLYPH[piece.toLowerCase()]}
                  </span>
                )}
                {dest && (piece
                  ? <span className="xad-ring" />
                  : <span className="damas-dot xad-dot" />)}
              </button>
            );
          }))}
          {promotion && (
            <div className="xad-promotion" role="dialog" aria-label="Escolha a peça da promoção">
              <p>Promover para:</p>
              <div>
                {promotion.map(move => (
                  <button key={move.promotion} type="button" onClick={() => submit(move)}
                    aria-label={PIECE_NAME[move.promotion!]}>
                    <span className={`xad-piece ${mySide === 'x' ? 'white' : 'black'}`}>
                      {GLYPH[move.promotion!]}
                    </span>
                  </button>
                ))}
              </div>
              <button type="button" className="xad-promo-cancel" onClick={() => setPromotion(null)}>Cancelar</button>
            </div>
          )}
        </div>
        <div className="xad-corner" aria-hidden="true" />
        <div className="xad-files" aria-hidden="true">
          {cols.map(c => <span key={c}>{'abcdefgh'[c]}</span>)}
        </div>
      </div>
      {capturedRow(mySide, 'Peças que você capturou')}
      <p className="xad-on-status" role="status">
        {status}
        {view.lastMove && <span className="xad-on-last"> · último lance: {view.lastMove.san}</span>}
      </p>
      {error && <p className="xad-on-error" role="alert">{error}</p>}
    </div>
  );
}
