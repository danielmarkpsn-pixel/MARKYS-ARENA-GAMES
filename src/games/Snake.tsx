import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Pause, Play, RotateCcw, Trophy } from 'lucide-react';
import { createSnake, intervalForScore, setDirection, stepSnake, type Dir, type SnakeState } from './snakeEngine';

const SIZE = 20;
const RECORD_KEY = 'markys-snake-recorde';
const KEY_DIRS: Record<string, Dir> = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
  w: 'up', s: 'down', a: 'left', d: 'right', W: 'up', S: 'down', A: 'left', D: 'right',
};

export default function Snake({ onBack }: { onBack: () => void }) {
  const [state, setState] = useState<SnakeState>(() => createSnake(SIZE, SIZE));
  const [running, setRunning] = useState(false);
  const [record, setRecord] = useState(() => {
    try { return Number(window.localStorage.getItem(RECORD_KEY)) || 0; } catch { return 0; }
  });
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const touchRef = useRef<{ x: number; y: number } | null>(null);
  const over = !state.alive || state.won;

  const turn = useCallback((dir: Dir) => {
    setState(s => (s.alive && !s.won ? setDirection(s, dir) : s));
    setRunning(r => r || true);
  }, []);

  const restart = useCallback(() => {
    setState(createSnake(SIZE, SIZE));
    setRunning(false);
  }, []);

  useEffect(() => {
    if (!running || over) return;
    const timer = window.setTimeout(() => setState(s => stepSnake(s)), intervalForScore(state.score));
    return () => window.clearTimeout(timer);
  }, [running, over, state]);

  useEffect(() => {
    if (state.score > record) {
      setRecord(state.score);
      try { window.localStorage.setItem(RECORD_KEY, String(state.score)); } catch { /* sem armazenamento */ }
    }
  }, [state.score, record]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const dir = KEY_DIRS[e.key];
      if (dir) { e.preventDefault(); turn(dir); }
      else if (e.key === ' ') { e.preventDefault(); if (!over) setRunning(r => !r); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [turn, over]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const cell = canvas.width / SIZE;
    const styles = getComputedStyle(canvas);
    const fieldA = styles.getPropertyValue('--snk-field-a').trim() || '#9ccb5e';
    const fieldB = styles.getPropertyValue('--snk-field-b').trim() || '#8fbf52';
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      ctx.fillStyle = (x + y) % 2 ? fieldA : fieldB;
      ctx.fillRect(x * cell, y * cell, cell, cell);
    }
    // maçã
    const fx = (state.food.x + 0.5) * cell, fy = (state.food.y + 0.58) * cell;
    ctx.fillStyle = '#d23b2e';
    ctx.beginPath(); ctx.arc(fx, fy, cell * 0.36, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#5a3a1e'; ctx.lineWidth = cell * 0.09; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(fx, fy - cell * 0.3); ctx.quadraticCurveTo(fx + cell * 0.08, fy - cell * 0.48, fx + cell * 0.2, fy - cell * 0.52); ctx.stroke();
    ctx.fillStyle = '#2e7d32';
    ctx.beginPath(); ctx.ellipse(fx + cell * 0.24, fy - cell * 0.42, cell * 0.18, cell * 0.09, -0.6, 0, Math.PI * 2); ctx.fill();
    // cobrinha
    state.snake.forEach((p, i) => {
      const t = i / Math.max(1, state.snake.length - 1);
      ctx.fillStyle = i === 0 ? '#e7c77f' : `rgb(${217 - t * 110}, ${182 - t * 60}, ${109 - t * 50})`;
      const inset = i === 0 ? cell * 0.04 : cell * (0.08 + t * 0.1);
      ctx.beginPath();
      ctx.roundRect(p.x * cell + inset, p.y * cell + inset, cell - inset * 2, cell - inset * 2, cell * 0.32);
      ctx.fill();
    });
    const head = state.snake[0];
    const eye = cell * 0.09;
    const off = { right: [0.62, 0.3, 0.62, 0.7], left: [0.38, 0.3, 0.38, 0.7], up: [0.3, 0.38, 0.7, 0.38], down: [0.3, 0.62, 0.7, 0.62] }[state.dir];
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc((head.x + off[0]) * cell, (head.y + off[1]) * cell, eye * 1.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc((head.x + off[2]) * cell, (head.y + off[3]) * cell, eye * 1.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#171106';
    ctx.beginPath(); ctx.arc((head.x + off[0]) * cell, (head.y + off[1]) * cell, eye, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc((head.x + off[2]) * cell, (head.y + off[3]) * cell, eye, 0, Math.PI * 2); ctx.fill();
  }, [state]);

  const status = state.won ? 'Você venceu: a cobrinha tomou o campo inteiro!'
    : !state.alive ? `Fim de jogo! Placar ${state.score}.`
    : !running ? 'Toque numa direção ou aperte Jogar para começar.'
    : 'Coma as maçãs e não bata nas paredes nem no próprio corpo.';

  return (
    <section className="damas snake">
      <div className="damas-top">
        <button className="secondary" onClick={onBack}><ArrowLeft size={17} /> Voltar ao catálogo</button>
        <div className="damas-heading"><span className="eyebrow subdued">JOGOS CLÁSSICOS</span><h2>Snake</h2><p>A cobrinha clássica, crescendo a cada maçã.</p></div>
        <span className="vinteum-chips"><Trophy size={17} /> Recorde: {record}</span>
      </div>
      <div className="damas-table snake-table">
        <div className="damas-player">
          <span className="damas-avatar you"><Play size={19} /></span>
          <span><b>Placar: {state.score}</b><small>Tamanho {state.snake.length} • velocidade sobe a cada 50 pontos</small></span>
          <span className="dom-score"><small>Recorde</small><b>{record}</b></span>
        </div>
        <canvas ref={canvasRef} className="snake-canvas" width={560} height={560} aria-label="Campo do Snake"
          onTouchStart={e => { const t = e.touches[0]; touchRef.current = { x: t.clientX, y: t.clientY }; }}
          onTouchEnd={e => {
            const start = touchRef.current; touchRef.current = null;
            if (!start) return;
            const t = e.changedTouches[0];
            const dx = t.clientX - start.x, dy = t.clientY - start.y;
            if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
            turn(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
          }} />
        <p className="damas-status" role="status">{status}</p>
        <div className="dom-actions">
          {over
            ? <button className="primary" onClick={restart}><RotateCcw size={17} /> Jogar de novo</button>
            : <button className="primary" onClick={() => setRunning(r => !r)}>{running ? <><Pause size={17} /> Pausar</> : <><Play size={17} /> Jogar</>}</button>}
          <button className="secondary" onClick={restart}><RotateCcw size={16} /> Nova partida</button>
        </div>
        <div className="snake-pad" aria-label="Direções">
          <span />
          <button className="secondary" aria-label="Para cima" onClick={() => turn('up')}><ArrowUp size={22} /></button>
          <span />
          <button className="secondary" aria-label="Para a esquerda" onClick={() => turn('left')}><ArrowLeft size={22} /></button>
          <button className="secondary" aria-label="Para baixo" onClick={() => turn('down')}><ArrowDown size={22} /></button>
          <button className="secondary" aria-label="Para a direita" onClick={() => turn('right')}><ArrowRight size={22} /></button>
        </div>
        <p className="damas-rules">Setas ou WASD no teclado, deslize o dedo no campo ou use os botões. Espaço pausa. Paredes e o próprio corpo encerram a partida.</p>
      </div>
    </section>
  );
}
