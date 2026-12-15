import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Crown, RotateCcw, Trophy } from 'lucide-react';
import { applyMove, countPieces, cpuMove, initialBoard, legalMoves, type Board, type Move, type Pos } from './damasEngine';

const LEVELS = [{ id: 'facil', label: 'Fácil', depth: 2 }, { id: 'medio', label: 'Médio', depth: 4 }, { id: 'dificil', label: 'Difícil', depth: 6 }] as const;

export default function Damas({ onBack }: { onBack: () => void }) {
  const [board, setBoard] = useState<Board>(initialBoard);
  const [turn, setTurn] = useState<'gold' | 'black'>('gold');
  const [selected, setSelected] = useState<Pos | null>(null);
  const [lastMove, setLastMove] = useState<Move | null>(null);
  const [level, setLevel] = useState<(typeof LEVELS)[number]>(LEVELS[1]);
  const [thinking, setThinking] = useState(false);

  const moves = useMemo(() => legalMoves(board, turn), [board, turn]);
  const winner = moves.length === 0 ? (turn === 'gold' ? 'black' : 'gold') : null;
  const destinations = selected ? moves.filter(m => m.from.r === selected.r && m.from.c === selected.c) : [];
  const mustCapture = moves.some(m => m.captured.length > 0);

  useEffect(() => {
    if (turn !== 'black' || winner) return;
    setThinking(true);
    const timer = window.setTimeout(() => {
      const move = cpuMove(board, level.depth);
      if (move) { setBoard(applyMove(board, move)); setLastMove(move); }
      setSelected(null);
      setThinking(false);
      setTurn('gold');
    }, 550);
    return () => window.clearTimeout(timer);
  }, [turn, board, winner, level]);

  const restart = () => {
    setBoard(initialBoard());
    setTurn('gold');
    setSelected(null);
    setLastMove(null);
    setThinking(false);
  };

  const clickCell = (r: number, c: number) => {
    if (turn !== 'gold' || winner || thinking) return;
    const dest = destinations.find(m => {
      const end = m.path[m.path.length - 1];
      return end.r === r && end.c === c;
    });
    if (dest) {
      setBoard(applyMove(board, dest));
      setLastMove(dest);
      setSelected(null);
      setTurn('black');
      return;
    }
    if (moves.some(m => m.from.r === r && m.from.c === c)) setSelected({ r, c });
    else setSelected(null);
  };

  const isDest = (r: number, c: number) => destinations.some(m => {
    const end = m.path[m.path.length - 1];
    return end.r === r && end.c === c;
  });
  const isLast = (r: number, c: number) => !!lastMove && ((lastMove.from.r === r && lastMove.from.c === c) || lastMove.path.some(p => p.r === r && p.c === c));
  const movable = (r: number, c: number) => turn === 'gold' && !winner && moves.some(m => m.from.r === r && m.from.c === c);

  const status = winner
    ? (winner === 'gold' ? 'Você venceu! A arena é sua.' : 'A CPU venceu desta vez. Revanche?')
    : thinking || turn === 'black'
      ? 'CPU pensando…'
      : mustCapture
        ? 'Captura obrigatória: escolha uma peça destacada.'
        : 'Sua vez: toque numa peça clara.';

  return (
    <section className="damas">
      <div className="damas-top">
        <div className="damas-heading"><span className="eyebrow subdued">JOGOS CLÁSSICOS</span><h2>Damas Arena</h2><p>Regras brasileiras: captura obrigatória e dama voadora.</p></div>
        <button className="secondary" onClick={onBack}><ArrowLeft size={17} /> Voltar ao catálogo</button>
        <div className="damas-levels" role="group" aria-label="Nível da CPU">
          {LEVELS.map(l => (
            <button key={l.id} className={level.id === l.id ? 'level active' : 'level'} aria-pressed={level.id === l.id} onClick={() => setLevel(l)}>{l.label}</button>
          ))}
        </div>
        <button className="secondary" onClick={restart}><RotateCcw size={17} /> Nova partida</button>
      </div>

      <div className="damas-table">
        <div className="damas-player">
          <span className="damas-avatar cpu"><Crown size={20} /></span>
          <div><b>CPU da Arena</b><small>{countPieces(board, 'black')} peças</small></div>
          <span className="damas-captured">{'●'.repeat(12 - countPieces(board, 'gold'))}</span>
        </div>

        <div className="damas-frame">
          <div className="damas-ranks" aria-hidden="true">{[8,7,6,5,4,3,2,1].map(n => <span key={n}>{n}</span>)}</div>
          <div className="damas-board" role="grid" aria-label="Tabuleiro de damas">
          {board.map((row, r) => row.map((cell, c) => {
            const dark = (r + c) % 2 === 1;
            const classes = ['damas-cell', dark ? 'dark' : 'light',
              selected?.r === r && selected?.c === c ? 'selected' : '',
              isDest(r, c) ? 'dest' : '',
              isLast(r, c) ? 'last' : ''].join(' ');
            return (
              <button key={`${r}-${c}`} role="gridcell" className={classes} onClick={() => clickCell(r, c)}
                aria-label={`${'abcdefgh'[c]}${8 - r}${cell ? (cell.player === 'gold' ? ', sua peça' : ', peça da CPU') + (cell.king ? ' (dama)' : '') : ''}`}>
                {cell && (
                  <span className={`damas-piece ${cell.player}${movable(r, c) ? ' movable' : ''}`}>
                    {cell.king && <Crown size={18} />}
                  </span>
                )}
                {isDest(r, c) && !cell && <span className="damas-dot" />}
              </button>
            );
          }))}
          </div>
          <div aria-hidden="true" />
          <div className="damas-files" aria-hidden="true">{'abcdefgh'.split('').map(l => <span key={l}>{l}</span>)}</div>
        </div>

        <div className="damas-player">
          <span className="damas-avatar you"><Trophy size={20} /></span>
          <div><b>Você</b><small>{countPieces(board, 'gold')} peças</small></div>
          <span className="damas-captured dark">{'●'.repeat(12 - countPieces(board, 'black'))}</span>
        </div>
      </div>

      <p className={`damas-status${winner ? ' winner' : ''}`} role="status">{status}</p>
      <p className="damas-rules">Regras brasileiras: captura obrigatória pela maior quantidade, captura para frente e para trás, dama voadora. Login e partidas com amigos chegam nos próximos passos — por enquanto, você contra a CPU, grátis.</p>
    </section>
  );
}
