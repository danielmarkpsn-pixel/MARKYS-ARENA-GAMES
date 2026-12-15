import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Crown, RotateCcw, Trophy, Undo2 } from 'lucide-react';
import {
  applyMove, cpuMove, gameStatus, initialState, inCheck, kingSquare, legalMoves,
  moveToSan, PIECE_VALUE, positionKey, squareName,
  type GameState, type Level, type Move, type PieceType,
} from './xadrezEngine';

const LEVELS: { id: Level; label: string }[] = [
  { id: 'facil', label: 'Fácil' },
  { id: 'medio', label: 'Médio' },
  { id: 'dificil', label: 'Difícil' },
];

const GLYPH: Record<PieceType, string> = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
const PIECE_NAME: Record<PieceType, string> = { k: 'rei', q: 'dama', r: 'torre', b: 'bispo', n: 'cavalo', p: 'peão' };

type Entry = { state: GameState; san: string; move: Move };

export default function Xadrez({ onBack }: { onBack: () => void }) {
  const [history, setHistory] = useState<Entry[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [promotion, setPromotion] = useState<Move[] | null>(null);
  const [level, setLevel] = useState<Level>('medio');
  const [thinking, setThinking] = useState(false);

  const state = history.length > 0 ? history[history.length - 1].state : initialState();
  const keys = useMemo(
    () => [positionKey(initialState()), ...history.map(entry => positionKey(entry.state))],
    [history],
  );
  const status = useMemo(() => gameStatus(state, keys), [state, keys]);
  const myMoves = useMemo(
    () => (!status.over && state.turn === 'white' ? legalMoves(state) : []),
    [state, status.over],
  );
  const destinations = selected === null ? [] : myMoves.filter(m => m.from === selected);
  const lastMove = history.length > 0 ? history[history.length - 1].move : null;
  const checkedKing = inCheck(state, state.turn) ? kingSquare(state.board, state.turn) : null;

  const capturedByMe = history.filter((_, i) => i % 2 === 0 && history[i].move.captured).map(e => e.move.captured!);
  const capturedByCpu = history.filter((_, i) => i % 2 === 1 && history[i].move.captured).map(e => e.move.captured!);
  const materialDiff = Math.round(
    (capturedByMe.reduce((sum, p) => sum + PIECE_VALUE[p], 0) -
      capturedByCpu.reduce((sum, p) => sum + PIECE_VALUE[p], 0)) / 100,
  );
  const sortCaptured = (pieces: PieceType[]) => [...pieces].sort((a, b) => PIECE_VALUE[b] - PIECE_VALUE[a]);

  const play = (move: Move) => {
    const san = moveToSan(state, move);
    setHistory(h => [...h, { state: applyMove(state, move), san, move }]);
    setSelected(null);
    setPromotion(null);
  };

  useEffect(() => {
    if (status.over || state.turn !== 'black') return;
    setThinking(true);
    const timer = window.setTimeout(() => {
      const move = cpuMove(state, level);
      if (move) {
        const san = moveToSan(state, move);
        setHistory(h => [...h, { state: applyMove(state, move), san, move }]);
      }
      setSelected(null);
      setThinking(false);
    }, 500);
    return () => window.clearTimeout(timer);
  }, [state, status.over, level]);

  const restart = () => {
    setHistory([]);
    setSelected(null);
    setPromotion(null);
    setThinking(false);
  };

  const undo = () => {
    if (thinking || history.length === 0) return;
    // Volta o par (seu lance + resposta da CPU); se você deu mate, volta só o seu.
    setHistory(h => h.slice(0, h.length - (h.length % 2 === 0 ? 2 : 1)));
    setSelected(null);
    setPromotion(null);
  };

  const clickSquare = (sq: number) => {
    if (status.over || thinking || state.turn !== 'white' || promotion) return;
    const dests = destinations.filter(m => m.to === sq);
    if (dests.length > 1) { setPromotion(dests); return; }
    if (dests.length === 1) { play(dests[0]); return; }
    const piece = state.board[sq];
    setSelected(piece && piece === piece.toUpperCase() && myMoves.some(m => m.from === sq) ? sq : null);
  };

  const statusText = status.over
    ? status.result === 'mate'
      ? status.winner === 'white' ? 'Xeque-mate — você venceu! A arena é sua.' : 'Xeque-mate — a CPU venceu. Revanche?'
      : status.result === 'stalemate' ? 'Empate por afogamento: sem lances legais, sem xeque.'
      : status.result === 'material' ? 'Empate por material insuficiente para dar mate.'
      : status.result === 'fifty' ? 'Empate pela regra dos 50 lances.'
      : 'Empate por repetição tripla da posição.'
    : thinking || state.turn === 'black'
      ? 'CPU pensando…'
      : status.check
        ? 'Xeque! Sua vez: proteja o rei.'
        : 'Sua vez: toque numa peça dourada.';

  const movePairs: { n: number; white: string; black?: string }[] = [];
  history.forEach((entry, i) => {
    if (i % 2 === 0) movePairs.push({ n: i / 2 + 1, white: entry.san });
    else movePairs[movePairs.length - 1].black = entry.san;
  });

  return (
    <section className="damas xadrez">
      <div className="damas-top">
        <div className="damas-heading"><span className="eyebrow subdued">JOGOS CLÁSSICOS</span><h2>Xadrez Real</h2><p>Regras completas: roque, en passant e promoção.</p></div>
        <button className="secondary" onClick={onBack}><ArrowLeft size={17} /> Voltar ao catálogo</button>
        <div className="damas-levels" role="group" aria-label="Nível da CPU">
          {LEVELS.map(l => (
            <button key={l.id} className={level === l.id ? 'level active' : 'level'} aria-pressed={level === l.id} onClick={() => setLevel(l.id)}>{l.label}</button>
          ))}
        </div>
        <button className="secondary" onClick={restart}><RotateCcw size={17} /> Nova partida</button>
      </div>

      <div className="xad-layout">
        <div className="damas-table xad-table">
          <div className="damas-player">
            <span className="damas-avatar cpu"><Crown size={20} /></span>
            <div><b>CPU da Arena</b><small>pretas</small></div>
            <span className="xad-captured black">
              {sortCaptured(capturedByCpu).map((p, i) => <span key={i}>{GLYPH[p]}</span>)}
              {materialDiff < 0 && <em>+{-materialDiff}</em>}
            </span>
          </div>

          <div className="xad-frame">
            <div className="xad-ranks" aria-hidden="true">
              {[8, 7, 6, 5, 4, 3, 2, 1].map(rank => <span key={rank}>{rank}</span>)}
            </div>
            <div className="xad-board" role="grid" aria-label="Tabuleiro de xadrez">
              {state.board.map((piece, sq) => {
                const dark = (Math.floor(sq / 8) + sq % 8) % 2 === 1;
                const dest = destinations.find(m => m.to === sq);
                const classes = ['xad-cell', dark ? 'dark' : 'light',
                  selected === sq ? 'selected' : '',
                  lastMove && (lastMove.from === sq || lastMove.to === sq) ? 'last' : '',
                  checkedKing === sq ? 'check' : ''].join(' ');
                const isWhite = piece !== null && piece === piece.toUpperCase();
                return (
                  <button key={sq} role="gridcell" className={classes} onClick={() => clickSquare(sq)}
                    aria-label={`${squareName(sq)}${piece ? `, ${PIECE_NAME[piece.toLowerCase() as PieceType]} ${isWhite ? 'seu' : 'da CPU'}` : ''}${dest ? ', destino legal' : ''}`}>
                    {piece && (
                      <span className={`xad-piece ${isWhite ? 'white' : 'black'}`}>
                        {GLYPH[piece.toLowerCase() as PieceType]}
                      </span>
                    )}
                    {dest && (piece
                      ? <span className="xad-ring" />
                      : <span className="damas-dot xad-dot" />)}
                  </button>
                );
              })}
              {promotion && (
                <div className="xad-promotion" role="dialog" aria-label="Escolha a peça da promoção">
                  <p>Promover para:</p>
                  <div>
                    {promotion.map(move => (
                      <button key={move.promotion} onClick={() => play(move)}
                        aria-label={PIECE_NAME[move.promotion!]}>
                        <span className="xad-piece white">{GLYPH[move.promotion!]}</span>
                      </button>
                    ))}
                  </div>
                  <button className="xad-promo-cancel" onClick={() => setPromotion(null)}>Cancelar</button>
                </div>
              )}
            </div>
            <div className="xad-corner" aria-hidden="true" />
            <div className="xad-files" aria-hidden="true">
              {'abcdefgh'.split('').map(file => <span key={file}>{file}</span>)}
            </div>
          </div>

          <div className="damas-player">
            <span className="damas-avatar you"><Trophy size={20} /></span>
            <div><b>Você</b><small>douradas</small></div>
            <span className="xad-captured white">
              {sortCaptured(capturedByMe).map((p, i) => <span key={i}>{GLYPH[p]}</span>)}
              {materialDiff > 0 && <em>+{materialDiff}</em>}
            </span>
          </div>
        </div>

        <aside className="xad-side">
          <p className={`damas-status xad-status${status.over ? ' winner' : ''}`} role="status">{statusText}</p>
          <button className="secondary xad-undo" onClick={undo} disabled={thinking || history.length === 0}>
            <Undo2 size={16} /> Desfazer lance
          </button>
          <div className="xad-moves" aria-label="Lances da partida">
            {movePairs.length === 0
              ? <p className="xad-moves-empty">Os lances aparecem aqui.</p>
              : <ol>{movePairs.map(pair => (
                  <li key={pair.n}><span>{pair.n}.</span><b>{pair.white}</b><b>{pair.black ?? ''}</b></li>
                ))}</ol>}
          </div>
        </aside>
      </div>

      <p className="damas-rules">Regras completas: roque, en passant, promoção com escolha, empate por afogamento, material insuficiente, 50 lances e repetição tripla. Login e partidas com amigos chegam nos próximos passos — por enquanto, você contra a CPU, grátis.</p>
    </section>
  );
}
