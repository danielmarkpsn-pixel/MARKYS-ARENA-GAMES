import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ChevronsDown, Pause, Play, RotateCcw } from 'lucide-react';
import GameHud from './GameHud';
import {
  TETRIS_H, TETRIS_W, advanceTetris, cellsOf, createTetris, ghostY, hardDrop,
  movePiece, rotatePiece, shapeOf, softDrop, type PieceType, type TetrisState,
} from './tetrisEngine';

export const PIECE_COLORS: Record<PieceType, string> = {
  I: '#29b6d8', O: '#f2c230', T: '#9b59c9', S: '#43b581', Z: '#d23b2e', J: '#2456c8', L: '#e07b2a',
};

export default function Tetris({ onBack }: { onBack: () => void }) {
  const [state, setState] = useState<TetrisState>(() => createTetris());
  const [running, setRunning] = useState(false);
  const [started, setStarted] = useState(false);
  // A simulação (com os acumuladores de gravidade/lock) vive no ref; o estado
  // React só rerenderiza quando algo visível muda.
  const simRef = useRef(state);
  const runningRef = useRef(false);
  const startedRef = useRef(false);

  const apply = useCallback((next: TetrisState) => {
    simRef.current = next;
    setState(prev => (
      prev.current === next.current && prev.board === next.board
      && prev.score === next.score && prev.next === next.next && prev.over === next.over
        ? prev : next
    ));
  }, []);

  const setRunningBoth = useCallback((value: boolean) => {
    runningRef.current = value;
    setRunning(value);
  }, []);

  const togglePause = useCallback(() => {
    if (simRef.current.over) return;
    if (!startedRef.current) { startedRef.current = true; setStarted(true); }
    setRunningBoth(!runningRef.current);
  }, [setRunningBoth]);

  const act = useCallback((fn: (s: TetrisState) => TetrisState) => {
    if (simRef.current.over) return;
    // Pausado no meio da partida: tecla/botão de movimento não retoma nem
    // move a peça. Só P ou o botão de pausa retoma. Antes de começar, o
    // primeiro movimento inicia a partida.
    if (startedRef.current && !runningRef.current) return;
    apply(fn(simRef.current));
    if (!startedRef.current) {
      startedRef.current = true;
      setStarted(true);
      setRunningBoth(true);
    }
  }, [apply, setRunningBoth]);

  const restart = useCallback(() => {
    const fresh = createTetris();
    simRef.current = fresh;
    startedRef.current = false;
    setStarted(false);
    setState(fresh);
    setRunningBoth(false);
  }, [setRunningBoth]);

  // Relógio único: o tempo decorrido alimenta o acumulador do motor, então
  // mover/girar não reinicia a gravidade nem adia o travamento.
  useEffect(() => {
    if (!running) return;
    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      const dt = Math.min(now - last, 250);
      last = now;
      apply(advanceTetris(simRef.current, dt));
      if (simRef.current.over) { setRunningBoth(false); return; }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [running, apply, setRunningBoth]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') { e.preventDefault(); act(s => movePiece(s, -1)); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); act(s => movePiece(s, 1)); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); act(s => softDrop(s)); }
      else if (e.key === 'ArrowUp' || e.key === 'x' || e.key === 'X') { e.preventDefault(); act(s => rotatePiece(s, 1)); }
      else if (e.key === 'z' || e.key === 'Z') { e.preventDefault(); act(s => rotatePiece(s, -1)); }
      else if (e.key === ' ') { e.preventDefault(); act(s => hardDrop(s)); }
      else if (e.key === 'p' || e.key === 'P') togglePause();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [act, togglePause]);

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
        {(state.over || !running) && <span className="hud-status" role="status">{state.over ? 'Fim de jogo' : started ? 'Pausado' : 'Pronto'}</span>}
        {!state.over && <button type="button" className="hud-btn" onClick={togglePause} aria-label={running ? 'Pausar' : 'Jogar'} title={running ? 'Pausar' : 'Jogar'}>{running ? <Pause size={18} /> : <Play size={18} />}</button>}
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
            <div className="tetris-next-wrap" aria-label="Próxima peça">
              <span className="tetris-next-label">Próxima</span>
              <div className="tetris-next" style={{ gridTemplateColumns: `repeat(${nextShape[0]?.length ?? 3}, var(--tetris-mini))` }}>
                {nextShape.flatMap((row, y) => row.map((v, x) => (
                  <span key={`${x}-${y}`} className="tetris-mini"
                    style={v ? { background: PIECE_COLORS[state.next] } : undefined} />
                )))}
              </div>
            </div>
            <div className="tetris-stats" aria-label={`${state.score} pontos, ${state.lines} linhas, nível ${state.level}`}>
              <b>{state.score.toLocaleString('pt-BR')}</b>
              <span>{state.lines} linhas</span>
              <span>Nível {state.level}</span>
            </div>
          </div>
        </div>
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
