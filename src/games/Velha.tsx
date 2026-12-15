import { useEffect, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import GameHud, { LevelSwitch } from './GameHud';
import { cpuMove, emptyBoard, isDraw, winnerOf, type Board, type Level } from './velhaEngine';

const LEVELS: { id: Level; label: string }[] = [
  { id: 'facil', label: 'Fácil' }, { id: 'medio', label: 'Médio' }, { id: 'dificil', label: 'Difícil' },
];

export default function Velha({ onBack }: { onBack: () => void }) {
  const [board, setBoard] = useState<Board>(emptyBoard);
  const [level, setLevel] = useState<Level>('medio');
  const [cpuStarts, setCpuStarts] = useState(false);
  const [thinking, setThinking] = useState(false);

  const result = winnerOf(board);
  const draw = isDraw(board);
  const over = !!result || draw;
  const played = board.filter(Boolean).length;
  const cpuTurn = !over && (cpuStarts ? played % 2 === 0 : played % 2 === 1);


  useEffect(() => {
    if (!cpuTurn) return;
    setThinking(true);
    const timer = window.setTimeout(() => {
      const move = cpuMove(board, 'O', level);
      if (move !== null) setBoard(b => b.map((c, i) => (i === move ? 'O' : c)));
      setThinking(false);
    }, 500);
    return () => window.clearTimeout(timer);
  }, [cpuTurn, board, level]);

  const click = (i: number) => {
    if (over || cpuTurn || thinking || board[i]) return;
    setBoard(b => b.map((c, j) => (j === i ? 'X' : c)));
  };

  const nextRound = () => {
    setBoard(emptyBoard());
    setCpuStarts(s => !s);
    setThinking(false);
  };
  const newMatch = () => {
    setBoard(emptyBoard());
    setCpuStarts(false);
    setThinking(false);
  };

  const status = result
    ? (result.winner === 'X' ? 'Você venceu' : 'CPU venceu')
    : draw ? 'Empate' : cpuTurn || thinking ? 'CPU' : 'Sua vez';

  return (
    <section className="damas velha game-screen">
      <GameHud title="Jogo da Velha" onBack={onBack}>
        <span className={`hud-status${over ? ' winner' : ''}`} role="status">{status}</span>
        <LevelSwitch levels={LEVELS} value={level} onChange={setLevel} />
        <button type="button" className="hud-btn" onClick={newMatch} aria-label="Nova partida" title="Nova partida"><RotateCcw size={18} /></button>
      </GameHud>

      <div className="damas-table velha-table">

        <div className="velha-board" role="grid" aria-label="Tabuleiro do jogo da velha">
          {board.map((cell, i) => (
            <button key={i} role="gridcell" className={`velha-cell${result?.line.includes(i) ? ' win' : ''}`}
              onClick={() => click(i)} disabled={!!cell || over}
              aria-label={`Casa ${i + 1}${cell ? `, ${cell === 'X' ? 'seu X' : 'O da CPU'}` : ', vazia'}`}>
              {cell === 'X' && <svg viewBox="0 0 60 60" className="velha-mark x" aria-hidden="true"><path d="M14 14 L46 46 M46 14 L14 46" /></svg>}
              {cell === 'O' && <svg viewBox="0 0 60 60" className="velha-mark o" aria-hidden="true"><circle cx="30" cy="30" r="17" /></svg>}
            </button>
          ))}
        </div>


        {over && (
          <div className="dom-actions">
            <button className="primary" onClick={nextRound}>Próxima rodada</button>

          </div>
        )}
      </div>

    </section>
  );
}
