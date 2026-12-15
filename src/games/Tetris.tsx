import { useCallback, useEffect, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ChevronsDown, Pause, Play, RotateCcw } from 'lucide-react';
import GameHud from './GameHud';
import {
  TETRIS_H, TETRIS_W, cellsOf, createTetris, dropInterval, ghostY, hardDrop,
  movePiece, rotatePiece, shapeOf, softDrop, tickTetris, type PieceType, type TetrisState,
} from './tetrisEngine';

export const PIECE_COLORS: Record<PieceType, string> = {
  I: '#29b6d8', O: '#f2c230', T: '#9b59c9', S: '#43b581', Z: '#d23b2e', J: '#2456c8', L: '#e07b2a',
};

export default function Tetris({ onBack }: { onBack: () => void }) {
  const [state, setState] = useState<TetrisState>(() => createTetris());
  const [running, setRunning] = useState(false);

  const act = useCallback((fn: (s: TetrisState) => TetrisState) => {
    setState(s => (s.over ? s : fn(s)));
    setRunning(true);
  }, []);
  const restart = useCallback(() => { setState(createTetris()); setRunning(false); }, []);

  useEffect(() => {
    if (!running || state.over) return;
    const timer = window.setTimeout(() => setState(s => tickTetris(s)), dropInterval(state.level));
    return () => window.clearTimeout(timer);
  }, [running, state]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') { e.preventDefault(); act(s => movePiece(s, -1)); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); act(s => movePiece(s, 1)); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); act(s => softDrop(s)); }
      else if (e.key === 'ArrowUp' || e.key === 'x' || e.key === 'X') { e.preventDefault(); act(rotatePiece); }
      else if (e.key === ' ') { e.preventDefault(); act(s => hardDrop(s)); }
      else if (e.key === 'p' || e.key === 'P') setRunning(r => !r);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [act]);

  const grid: (PieceType | 'ghost' | null)[][] = state.board.map(row => [...row]);
  if (!state.over) {
    const gy = ghostY(state);
    cellsOf({ ...state.current, y: gy }).forEach(({ x, y }) => { if (y >= 0 && !grid[y][x]) grid[y][x] = 'ghost'; });
    cellsOf(state.current).forEach(({ x, y }) => { if (y >= 0) grid[y][x] = state.current.type; });
  }
  const nextShape = shapeOf(state.next, 0).filter(row => row.some(Boolean));

  return (
    <section className="damas tetris game-screen">
      <GameHud title="Tetris" onBack={onBack}>
        <span className="hud-score" aria-label={`${state.score} pontos, ${state.lines} linhas, nível ${state.level}`}>{state.score.toLocaleString('pt-BR')}<small> · Nv {state.level}</small></span>
        {state.over
          ? <button type="button" className="hud-btn" onClick={restart} aria-label="Jogar de novo" title="Jogar de novo"><RotateCcw size={18} /></button>
          : <button type="button" className="hud-btn" onClick={() => setRunning(r => !r)} aria-label={running ? 'Pausar' : 'Jogar'} title={running ? 'Pausar' : 'Jogar'}>{running ? <Pause size={18} /> : <Play size={18} />}</button>}
        <button type="button" className="hud-btn" onClick={restart} aria-label="Nova partida" title="Nova partida"><RotateCcw size={18} /></button>
      </GameHud>
      <div className="damas-table tetris-table">
        <div className="tetris-layout">
          <div className="tetris-board" role="img" aria-label="Poço do Tetris">
            {grid.flatMap((row, y) => row.map((cell, x) => (
              <span key={`${x}-${y}`} className={`tetris-cell${cell === 'ghost' ? ' ghost' : ''}`}
                style={cell && cell !== 'ghost' ? { background: `linear-gradient(150deg, ${PIECE_COLORS[cell]}, ${PIECE_COLORS[cell]}99)`, borderColor: '#00000066' } : undefined} />
            )))}
          </div>
          <div className="tetris-side">
            <div className="tetris-panel">
              <small>Próxima</small>
              <div className="tetris-next" style={{ gridTemplateColumns: `repeat(${nextShape[0]?.length ?? 3}, 16px)` }}>
                {nextShape.flatMap((row, y) => row.map((v, x) => (
                  <span key={`${x}-${y}`} className="tetris-mini"
                    style={v ? { background: PIECE_COLORS[state.next] } : undefined} />
                )))}
              </div>
            </div>
            <div className="tetris-panel"><small>Pontos</small><b>{state.score.toLocaleString('pt-BR')}</b></div>
            <div className="tetris-panel"><small>Linhas</small><b>{state.lines}</b></div>
            <div className="tetris-panel"><small>Nível</small><b>{state.level}</b></div>
          </div>
        </div>
        <p className="game-status-line" role="status">
          {state.over ? `Fim de jogo! ${state.score.toLocaleString('pt-BR')} pontos e ${state.lines} linhas no nível ${state.level}.`
            : !running ? 'Aperte Jogar ou uma direção para começar.' : ''}
        </p>
        <div className="tetris-pad" aria-label="Controles">
          <button className="secondary" aria-label="Mover para a esquerda" onClick={() => act(s => movePiece(s, -1))}><ArrowLeft size={22} /></button>
          <button className="secondary" aria-label="Girar peça" onClick={() => act(rotatePiece)}><ArrowUp size={22} /></button>
          <button className="secondary" aria-label="Mover para a direita" onClick={() => act(s => movePiece(s, 1))}><ArrowRight size={22} /></button>
          <button className="secondary" aria-label="Descer rápido" onClick={() => act(s => softDrop(s))}><ArrowDown size={22} /></button>
          <button className="primary" aria-label="Soltar de uma vez" onClick={() => act(s => hardDrop(s))}><ChevronsDown size={22} /></button>
        </div>
      </div>
    </section>
  );
}

export { TETRIS_W, TETRIS_H };
