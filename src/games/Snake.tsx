import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Pause, Play, RotateCcw } from 'lucide-react';
import GameHud from './GameHud';
import { createSnake, interpolatedSnake, intervalForScore, setDirection, stepSnake, type Dir, type Pt, type SnakeState } from './snakeEngine';

const SIZE = 20;
const RECORD_KEY = 'markys-snake-recorde';
const KEY_DIRS: Record<string, Dir> = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
  w: 'up', s: 'down', a: 'left', d: 'right', W: 'up', S: 'down', A: 'left', D: 'right',
};
const DIR_ANGLE: Record<Dir, number> = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 };
const DELTA: Record<Dir, Pt> = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
const OPPOSITE: Record<Dir, Dir> = { up: 'down', down: 'up', left: 'right', right: 'left' };

type XY = { x: number; y: number };
type Sample = XY & { u: number };

export default function Snake({ onBack }: { onBack: () => void }) {
  // Espelho React só para HUD (placar/status). A simulação vive em refs
  // e avança no mesmo relógio do desenho: um único rAF com acumulador.
  // Antes, setTimeout por passo + interpolação separada faziam a
  // serpente parar em cada casa esperando o próximo timer (e cada
  // tecla reiniciava esse timer, congelando o movimento).
  const [state, setState] = useState<SnakeState>(() => createSnake(SIZE, SIZE));
  const [running, setRunning] = useState(false);
  const [started, setStarted] = useState(false);
  const [record, setRecord] = useState(() => {
    try { return Number(window.localStorage.getItem(RECORD_KEY)) || 0; } catch { return 0; }
  });
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const touchRef = useRef<{ x: number; y: number } | null>(null);
  const simRef = useRef(state);
  const prevRef = useRef<Pt[]>(state.snake);
  const targetRef = useRef<Pt[]>(state.snake);
  const accRef = useRef(0);
  const phaseRef = useRef(0);
  const runningRef = useRef(false);
  const startedRef = useRef(false);
  const fieldColorsRef = useRef<{ a: string; b: string } | null>(null);
  const over = !state.alive || state.won;

  const setRunningBoth = useCallback((value: boolean) => {
    runningRef.current = value;
    setRunning(value);
  }, []);

  const turn = useCallback((dir: Dir) => {
    const sim = simRef.current;
    if (!sim.alive || sim.won) return;
    // Pausado no meio da partida: tecla/botão de direção não retoma nem
    // enfileira virada. Só espaço ou o botão de pausa retoma. Antes de
    // começar, a primeira direção inicia a partida.
    if (startedRef.current && !runningRef.current) return;
    // Fila de até 2 direções no motor, sem reversão ilegal; virar não
    // toca no relógio, então responde no próximo passo sem congelar.
    simRef.current = setDirection(sim, dir);
    if (!runningRef.current) {
      startedRef.current = true;
      setStarted(true);
      setRunningBoth(true);
    }
  }, [setRunningBoth]);

  const restart = useCallback(() => {
    const fresh = createSnake(SIZE, SIZE);
    simRef.current = fresh;
    prevRef.current = fresh.snake;
    targetRef.current = fresh.snake;
    accRef.current = 0;
    phaseRef.current = 0;
    startedRef.current = false;
    setStarted(false);
    setState(fresh);
    setRunningBoth(false);
  }, [setRunningBoth]);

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
      else if (e.key === ' ') {
        e.preventDefault();
        const sim = simRef.current;
        if (sim.alive && !sim.won) {
          if (!runningRef.current) { startedRef.current = true; setStarted(true); }
          setRunningBoth(!runningRef.current);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [turn, setRunningBoth]);

  useEffect(() => {
    let raf = 0;
    let last = 0;
    let wasRunning = false;
    const stepOnce = () => {
      const current = simRef.current;
      const queued = current.queue[0];
      const dir = queued && queued !== OPPOSITE[current.dir] ? queued : current.dir;
      const next = stepSnake(current);
      prevRef.current = current.snake;
      if (!next.alive && next.snake === current.snake) {
        // Morte: a cabeça avança até encostar no obstáculo e para lá,
        // sem voltar de supetão para o centro da casa.
        const head = current.snake[0];
        const d = DELTA[dir];
        targetRef.current = [{ x: head.x + d.x, y: head.y + d.y }, ...current.snake.slice(0, -1)];
        phaseRef.current = 0.55;
        accRef.current = phaseRef.current * intervalForScore(next.score);
        setRunningBoth(false);
      } else {
        targetRef.current = next.snake;
        if (next.won) {
          phaseRef.current = 1;
          accRef.current = intervalForScore(next.score);
          setRunningBoth(false);
        }
      }
      simRef.current = next;
      setState(next);
    };
    const frame = (now: number) => {
      const runningNow = runningRef.current;
      // Retomar/pausar zera o dt: sem salto nem passo congelado.
      const dt = wasRunning && runningNow && last ? Math.min(now - last, 250) : 0;
      last = now;
      wasRunning = runningNow;
      const sim = simRef.current;
      // Começar do repouso: passo imediato para já haver trajetória
      // para interpolar; sem isso a serpente congela o 1º intervalo.
      if (runningNow && !wasRunning && prevRef.current === targetRef.current
        && sim.alive && !sim.won) {
        stepOnce();
      }
      if (runningNow && simRef.current.alive && !simRef.current.won) {
        accRef.current += dt;
        let interval = intervalForScore(simRef.current.score);
        while (accRef.current >= interval && simRef.current.alive && !simRef.current.won) {
          accRef.current -= interval;
          stepOnce();
          interval = intervalForScore(simRef.current.score);
        }
        if (simRef.current.alive && !simRef.current.won) {
          phaseRef.current = accRef.current / interval;
        }
      }
      draw(now);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
    // draw/stepOnce leem tudo de refs; o loop é único durante a tela.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const draw = (now: number) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    // Resolução real do aparelho (retina) para o deslize não borrar.
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const wanted = Math.round((canvas.clientWidth || 800) * dpr);
    if (wanted > 0 && canvas.width !== wanted) { canvas.width = wanted; canvas.height = wanted; }
    const s = simRef.current;
    const cell = canvas.width / SIZE;
    if (!fieldColorsRef.current) {
      const styles = getComputedStyle(canvas);
      fieldColorsRef.current = {
        a: styles.getPropertyValue('--snk-field-a').trim() || '#9ccb5e',
        b: styles.getPropertyValue('--snk-field-b').trim() || '#8fbf52',
      };
    }
    const { a: fieldA, b: fieldB } = fieldColorsRef.current;
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      ctx.fillStyle = (x + y) % 2 ? fieldA : fieldB;
      ctx.fillRect(x * cell, y * cell, cell, cell);
    }
    drawApple(ctx, (s.food.x + 0.5) * cell, (s.food.y + 0.54) * cell, cell);
    const phase = phaseRef.current;
    const pts = interpolatedSnake(prevRef.current, targetRef.current, phase)
      .map(p => ({ x: p.x * cell, y: p.y * cell }));
    // Comprimento fracionário: o afunilamento acompanha o crescimento.
    const lengthFloat = prevRef.current.length
      + (targetRef.current.length - prevRef.current.length) * phase;
    drawSerpent(ctx, smoothSamples(pts), cell, s.dir, now, s.alive, lengthFloat);
  };

  const status = state.won ? 'Você venceu'
    : !state.alive ? 'Fim de jogo'
    : !running ? (started ? 'Pausado' : 'Pronto') : '';

  return (
    <section className="damas snake game-screen">
      <GameHud title="Snake" onBack={onBack}>
        <span className="hud-score" aria-label={`Placar ${state.score}, recorde ${record}`}>{state.score}<small> · recorde {record}</small></span>
        {status && <span className="hud-status" role="status">{status}</span>}
        {!over && <button type="button" className="hud-btn" onClick={() => { if (!running) { startedRef.current = true; setStarted(true); } setRunningBoth(!running); }} aria-label={running ? 'Pausar' : 'Jogar'} title={running ? 'Pausar' : 'Jogar'}>{running ? <Pause size={18} /> : <Play size={18} />}</button>}
        <button type="button" className="hud-btn" onClick={restart} aria-label="Nova partida" title="Nova partida"><RotateCcw size={18} /></button>
      </GameHud>
      <div className="damas-table snake-table">
        <canvas ref={canvasRef} className="snake-canvas" width={800} height={800} aria-label="Campo do Snake"
          onPointerDown={e => { touchRef.current = { x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId); }}
          onPointerMove={e => {
            const start = touchRef.current;
            if (!start) return;
            const dx = e.clientX - start.x, dy = e.clientY - start.y;
            if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
            turn(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
            // Novo ponto de partida: deslize contínuo vira mais de uma vez.
            touchRef.current = { x: e.clientX, y: e.clientY };
          }}
          onPointerUp={() => { touchRef.current = null; }}
          onPointerCancel={() => { touchRef.current = null; }} />
        <div className="snake-pad" aria-label="Direções">
          <span />
          <button className="secondary" aria-label="Para cima" onClick={() => turn('up')}><ArrowUp size={22} /></button>
          <span />
          <button className="secondary" aria-label="Para a esquerda" onClick={() => turn('left')}><ArrowLeft size={22} /></button>
          <button className="secondary" aria-label="Para baixo" onClick={() => turn('down')}><ArrowDown size={22} /></button>
          <button className="secondary" aria-label="Para a direita" onClick={() => turn('right')}><ArrowRight size={22} /></button>
        </div>
      </div>
    </section>
  );
}

// Corte de cantos (Chaikin) sobre os pontos interpolados: a curva da
// virada arredonda seguindo o caminho, sem quebrar em ângulo reto.
// u guarda a posição ao longo do corpo para largura/cor/escala.
function smoothSamples(pts: XY[]): Sample[] {
  let samples: Sample[] = pts.map((p, i) => ({ ...p, u: i }));
  for (let pass = 0; pass < 2; pass++) {
    if (samples.length < 3) break;
    const next: Sample[] = [samples[0]];
    for (let i = 0; i < samples.length - 1; i++) {
      const a = samples[i], b = samples[i + 1];
      next.push(
        { x: a.x * 0.75 + b.x * 0.25, y: a.y * 0.75 + b.y * 0.25, u: a.u * 0.75 + b.u * 0.25 },
        { x: a.x * 0.25 + b.x * 0.75, y: a.y * 0.25 + b.y * 0.75, u: a.u * 0.25 + b.u * 0.75 },
      );
    }
    next.push(samples[samples.length - 1]);
    samples = next;
  }
  return samples;
}

function drawApple(ctx: CanvasRenderingContext2D, x: number, y: number, cell: number) {
  ctx.save();
  ctx.fillStyle = '#00000038';
  ctx.beginPath(); ctx.ellipse(x, y + cell * 0.34, cell * 0.34, cell * 0.11, 0, 0, Math.PI * 2); ctx.fill();
  const body = ctx.createRadialGradient(x - cell * 0.14, y - cell * 0.16, cell * 0.05, x, y, cell * 0.46);
  body.addColorStop(0, '#ff8a76'); body.addColorStop(0.42, '#e23b2e'); body.addColorStop(1, '#8f140d');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(x, y - cell * 0.25);
  ctx.bezierCurveTo(x - cell * 0.1, y - cell * 0.42, x - cell * 0.42, y - cell * 0.3, x - cell * 0.4, y + cell * 0.02);
  ctx.bezierCurveTo(x - cell * 0.38, y + cell * 0.34, x - cell * 0.14, y + cell * 0.44, x, y + cell * 0.38);
  ctx.bezierCurveTo(x + cell * 0.14, y + cell * 0.44, x + cell * 0.38, y + cell * 0.34, x + cell * 0.4, y + cell * 0.02);
  ctx.bezierCurveTo(x + cell * 0.42, y - cell * 0.3, x + cell * 0.1, y - cell * 0.42, x, y - cell * 0.25);
  ctx.fill();
  ctx.fillStyle = '#ffffffb8';
  ctx.beginPath(); ctx.ellipse(x - cell * 0.17, y - cell * 0.12, cell * 0.08, cell * 0.15, -0.55, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#5a3a1e'; ctx.lineWidth = cell * 0.08; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, y - cell * 0.28);
  ctx.quadraticCurveTo(x + cell * 0.05, y - cell * 0.46, x + cell * 0.18, y - cell * 0.52); ctx.stroke();
  ctx.fillStyle = '#2e8b3a';
  ctx.beginPath(); ctx.ellipse(x + cell * 0.27, y - cell * 0.42, cell * 0.19, cell * 0.09, -0.55, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawSerpent(ctx: CanvasRenderingContext2D, pts: Sample[], cell: number, dir: Dir, now: number, alive: boolean, lengthFloat: number) {
  if (pts.length === 0) return;
  // Largura pela distância até a cauda (não pelo tamanho total): corpo
  // quase uniforme e afunilamento suave nos últimos segmentos, sem
  // degrau cabeça/corpo/cauda nem em serpente curta.
  const widthAt = (i: number) => {
    const fromTail = Math.max(0, lengthFloat - 1 - i);
    const u = Math.min(1, fromTail / 7);
    const smooth = u * u * (3 - 2 * u);
    const tailTaper = 0.24 + 0.56 * smooth;
    // Piso perto da cabeça: serpente curta não nasce fina atrás da
    // cabeça grande; o corpo subdividido interpola a transição.
    const headFloor = 0.24 + 0.56 * Math.exp(-((i / 1.15) ** 2));
    return cell * Math.max(tailTaper, headFloor);
  };
  const colorAt = (i: number) => {
    const t = lengthFloat <= 1 ? 0 : Math.min(1, Math.max(0, i / (lengthFloat - 1)));
    const r = Math.round(238 - t * 92);
    const g = Math.round(196 - t * 66);
    const b = Math.round(105 - t * 48);
    return `rgb(${r},${g},${b})`;
  };

  // Sombra contínua sob o corpo.
  ctx.save();
  ctx.translate(cell * 0.07, cell * 0.1);
  strokeBody(ctx, pts, widthAt, () => '#173d1e55');
  ctx.restore();

  // Contorno escuro fino + corpo ligado afunilando para a cauda.
  strokeBody(ctx, pts, i => widthAt(i) + Math.max(2, cell * 0.055), () => '#6e4a12aa');
  strokeBody(ctx, pts, widthAt, colorAt);

  // Escamas douradas: fileiras amostradas ao longo do corpo, três por
  // fileira, arco abrindo para a cabeça e bojando para a cauda, com
  // traço escuro legível e luz logo acima. Sem ruído: param onde o
  // corpo afina demais.
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const rowStep = cell * 0.46;
  let travelled = cell * 0.55; // primeira fileira atrás da cabeça
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1]; // a = lado da cabeça, b = cauda
    const segLen = Math.hypot(b.x - a.x, b.y - a.y);
    if (segLen < 0.5) continue;
    const angle = Math.atan2(a.y - b.y, a.x - b.x); // sentido da cabeça
    const nx = Math.cos(angle + Math.PI / 2), ny = Math.sin(angle + Math.PI / 2);
    for (let d = travelled; d < segLen; d += rowStep) {
      const f = d / segLen;
      const cx = a.x + (b.x - a.x) * f, cy = a.y + (b.y - a.y) * f;
      const w = widthAt(a.u + (b.u - a.u) * f);
      if (w < cell * 0.36) continue;
      for (const side of [-0.27, 0, 0.27]) {
        const sx = cx + nx * w * side, sy = cy + ny * w * side;
        const r = w * 0.24;
        ctx.strokeStyle = '#fff3c455';
        ctx.lineWidth = Math.max(1.2, cell * 0.04);
        ctx.beginPath();
        ctx.arc(sx + Math.cos(angle) * cell * 0.045, sy + Math.sin(angle) * cell * 0.045, r, angle + Math.PI / 2, angle + Math.PI * 1.5);
        ctx.stroke();
        ctx.strokeStyle = '#6e4a12b8';
        ctx.lineWidth = Math.max(1.7, cell * 0.052);
        ctx.beginPath();
        ctx.arc(sx, sy, r, angle + Math.PI / 2, angle + Math.PI * 1.5);
        ctx.stroke();
      }
    }
    travelled = (travelled - segLen) % rowStep;
    if (travelled < 0) travelled += rowStep;
  }

  // Brilho dorsal discreto por cima das escamas.
  for (let i = pts.length - 2; i >= 0; i--) {
    const a = pts[i + 1], b = pts[i];
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    const nx = Math.cos(angle - Math.PI / 2), ny = Math.sin(angle - Math.PI / 2);
    const w = widthAt((a.u + b.u) / 2);
    ctx.strokeStyle = '#fff0bd66';
    ctx.lineWidth = Math.max(1.3, w * 0.13);
    ctx.beginPath();
    ctx.moveTo(a.x + nx * w * 0.2, a.y + ny * w * 0.2);
    ctx.lineTo(b.x + nx * w * 0.2, b.y + ny * w * 0.2);
    ctx.stroke();
  }
  ctx.restore();

  drawTail(ctx, pts, cell);
  drawHead(ctx, pts, cell, dir, now, alive);
}

function strokeBody(ctx: CanvasRenderingContext2D, pts: Sample[], widthAt: (i: number) => number, colorAt: (i: number) => string) {
  // Subdivide cada segmento interpolando posição, largura e cor:
  // junções sem degrau de espessura.
  const SUB = 5;
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (let i = pts.length - 2; i >= 0; i--) {
    for (let k = SUB - 1; k >= 0; k--) {
      const f0 = k / SUB, f1 = (k + 1) / SUB;
      const x0 = pts[i].x + (pts[i + 1].x - pts[i].x) * f0;
      const y0 = pts[i].y + (pts[i + 1].y - pts[i].y) * f0;
      const x1 = pts[i].x + (pts[i + 1].x - pts[i].x) * f1;
      const y1 = pts[i].y + (pts[i + 1].y - pts[i].y) * f1;
      ctx.strokeStyle = colorAt(pts[i].u + (pts[i + 1].u - pts[i].u) * ((f0 + f1) / 2));
      ctx.lineWidth = (widthAt(pts[i].u + (pts[i + 1].u - pts[i].u) * f0) + widthAt(pts[i].u + (pts[i + 1].u - pts[i].u) * f1)) / 2;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x0, y0);
      ctx.stroke();
    }
  }
  // Ponta da cauda arredondada na largura final.
  const tail = pts[pts.length - 1];
  ctx.fillStyle = colorAt(pts[pts.length - 1].u);
  ctx.beginPath();
  ctx.arc(tail.x, tail.y, widthAt(pts[pts.length - 1].u) / 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawTail(ctx: CanvasRenderingContext2D, pts: Sample[], cell: number) {
  if (pts.length < 2) return;
  const tail = pts[pts.length - 1];
  const before = pts[pts.length - 2];
  const angle = Math.atan2(tail.y - before.y, tail.x - before.x);
  const px = Math.cos(angle + Math.PI / 2), py = Math.sin(angle + Math.PI / 2);
  const half = cell * 0.12; // metade da largura final do corpo (0.24)
  ctx.fillStyle = '#8f6428';
  ctx.beginPath();
  ctx.moveTo(tail.x + px * half, tail.y + py * half);
  ctx.quadraticCurveTo(
    tail.x + Math.cos(angle) * cell * 0.3, tail.y + Math.sin(angle) * cell * 0.3,
    tail.x + Math.cos(angle) * cell * 0.44, tail.y + Math.sin(angle) * cell * 0.44,
  );
  ctx.quadraticCurveTo(
    tail.x + Math.cos(angle) * cell * 0.3, tail.y + Math.sin(angle) * cell * 0.3,
    tail.x - px * half, tail.y - py * half,
  );
  ctx.closePath(); ctx.fill();
}

function drawHead(ctx: CanvasRenderingContext2D, pts: Sample[], cell: number, dir: Dir, now: number, alive: boolean) {
  const head = pts[0];
  const neck = pts[1] ?? head;
  const angle = Math.hypot(head.x - neck.x, head.y - neck.y) > 0.5
    ? Math.atan2(head.y - neck.y, head.x - neck.x)
    : DIR_ANGLE[dir];
  const fx = Math.cos(angle), fy = Math.sin(angle);
  const px = Math.cos(angle + Math.PI / 2), py = Math.sin(angle + Math.PI / 2);

  // Língua bifurcada, piscando em intervalos.
  if (alive && now % 1100 < 300) {
    const baseX = head.x + fx * cell * 0.48, baseY = head.y + fy * cell * 0.48;
    const tipX = head.x + fx * cell * 0.82, tipY = head.y + fy * cell * 0.82;
    ctx.strokeStyle = '#c92f45'; ctx.lineWidth = Math.max(1.6, cell * 0.055); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(baseX, baseY); ctx.lineTo(tipX, tipY);
    ctx.lineTo(tipX + fx * cell * 0.16 + px * cell * 0.11, tipY + fy * cell * 0.16 + py * cell * 0.11);
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(tipX + fx * cell * 0.16 - px * cell * 0.11, tipY + fy * cell * 0.16 - py * cell * 0.11);
    ctx.stroke();
  }

  const grad = ctx.createRadialGradient(
    head.x - fx * cell * 0.12 - px * cell * 0.12, head.y - fy * cell * 0.12 - py * cell * 0.12, cell * 0.05,
    head.x, head.y, cell * 0.58,
  );
  grad.addColorStop(0, '#fff0bd'); grad.addColorStop(0.48, '#e7c77f'); grad.addColorStop(1, '#a67c35');
  ctx.fillStyle = grad;
  ctx.beginPath();
  // Altura da cabeça = largura do corpo (0.80 da casa): sem degrau no pescoço.
  ctx.ellipse(head.x + fx * cell * 0.08, head.y + fy * cell * 0.08, cell * 0.5, cell * 0.4, angle, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#7a551f88'; ctx.lineWidth = Math.max(1, cell * 0.035); ctx.stroke();

  for (const side of [-1, 1]) {
    const ex = head.x + fx * cell * 0.2 + px * side * cell * 0.23;
    const ey = head.y + fy * cell * 0.2 + py * side * cell * 0.23;
    ctx.fillStyle = '#fffdf4';
    ctx.beginPath(); ctx.arc(ex, ey, cell * 0.13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#171106';
    ctx.beginPath(); ctx.arc(ex + fx * cell * 0.045, ey + fy * cell * 0.045, alive ? cell * 0.065 : cell * 0.045, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(ex + fx * cell * 0.025 - px * side * cell * 0.025, ey + fy * cell * 0.025 - py * side * cell * 0.025, cell * 0.022, 0, Math.PI * 2); ctx.fill();
  }
}
