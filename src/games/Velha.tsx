import { useEffect, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import GameHud, { LevelSwitch } from './GameHud';
import {
  applyMark, cpuMove, emptyBoard, isDraw, markToPlay, otherMark, winnerOf,
  type Board, type Level, type Mark,
} from './velhaEngine';

const LEVELS: { id: Level; label: string }[] = [
  { id: 'facil', label: 'Fácil' }, { id: 'medio', label: 'Médio' }, { id: 'dificil', label: 'Difícil' },
];

type Mode = 'cpu' | 'dois';

export default function Velha({ onBack }: { onBack: () => void }) {
  const [board, setBoard] = useState<Board>(emptyBoard);
  const [mode, setMode] = useState<Mode>('cpu');
  const [level, setLevel] = useState<Level>('medio');
  const [starter, setStarter] = useState<Mark>('X');
  const [thinking, setThinking] = useState(false);

  const result = winnerOf(board);
  const draw = isDraw(board);
  const over = !!result || draw;
  const turn = markToPlay(board, starter);
  // Contra a CPU você é o X e ela é o O; a dois, X e O alternam no mesmo aparelho.
  const cpuTurn = mode === 'cpu' && !over && turn === 'O';

  useEffect(() => {
    if (!cpuTurn) return;
    setThinking(true);
    const timer = window.setTimeout(() => {
      const move = cpuMove(board, 'O', level);
      if (move !== null) setBoard(b => applyMark(b, move, 'O'));
      setThinking(false);
    }, 500);
    return () => window.clearTimeout(timer);
  }, [cpuTurn, board, level]);

  const click = (i: number) => {
    if (over || cpuTurn || thinking || board[i]) return;
    setBoard(b => applyMark(b, i, turn));
  };

  const nextRound = () => {
    setBoard(emptyBoard());
    setStarter(s => otherMark(s));
    setThinking(false);
  };
  const newMatch = () => {
    setBoard(emptyBoard());
    setStarter('X');
    setThinking(false);
  };
  const changeMode = (next: Mode) => {
    setMode(next);
    setBoard(emptyBoard());
    setStarter('X');
    setThinking(false);
  };

  const status = result
    ? mode === 'cpu'
      ? (result.winner === 'X' ? 'Você venceu' : 'CPU venceu')
      : `${result.winner} venceu`
    : draw ? 'Empate'
      : mode === 'cpu'
        ? (cpuTurn || thinking ? 'Vez da CPU' : 'Sua vez')
        : `Vez do ${turn}`;

  return (
    <section className="damas velha game-screen">
      <GameHud title="Jogo da Velha" onBack={onBack}>
        <span className={`hud-status${over ? ' winner' : ''}`} role="status">{status}</span>
        <div className="velha-mode" role="group" aria-label="Modo de jogo">
          <button type="button" className={mode === 'cpu' ? 'level active' : 'level'}
            aria-pressed={mode === 'cpu'} onClick={() => changeMode('cpu')}>CPU</button>
          <button type="button" className={mode === 'dois' ? 'level active' : 'level'}
            aria-pressed={mode === 'dois'} aria-label="2 jogadores no mesmo aparelho"
            title="2 jogadores no mesmo aparelho" onClick={() => changeMode('dois')}>
            <span className="level-label-full">2 jogadores · local</span>
            <span className="level-label-short" aria-hidden="true">2P local</span>
          </button>
        </div>
        {mode === 'cpu' && <LevelSwitch levels={LEVELS} value={level} onChange={setLevel} />}
        <button type="button" className="hud-btn" onClick={newMatch} aria-label="Nova partida" title="Nova partida"><RotateCcw size={18} /></button>
      </GameHud>

      <div className="damas-table velha-table">

        <div className="velha-board" role="grid" aria-label="Tabuleiro do jogo da velha">
          {board.map((cell, i) => (
            <button key={i} role="gridcell" className={`velha-cell${result?.line.includes(i) ? ' win' : ''}`}
              onClick={() => click(i)} disabled={!!cell || over}
              aria-label={`Casa ${i + 1}${cell ? `, ${cell}` : ', vazia'}`}>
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
