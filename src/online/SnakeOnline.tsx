import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from 'lucide-react';
import type { MatchDetail } from '../online';
import {
  createSnake, interpolatedSnake, intervalForScore, setDirection, stepSnake,
  type Dir, type Pt,
} from '../games/snakeEngine';
import './arcade.css';

// Snake duelo sincronizado: os dois jogam 90s ao mesmo tempo, cada um no
// seu aparelho, com a mesma semente do servidor alimentando o motor solo
// (createSnake/stepSnake aceitam RNG). A sequência de comidas nasce do
// mesmo fluxo de RNG; a posição exata pode divergir conforme o corpo da
// serpente ocupa casas diferentes — é a mesma sorte, não o mesmo campo.
// O placar do oponente vem no match.state (polling da sala); o meu é
// reportado a cada ~2s e no fim. Sem pausa: duelo não espera.

type Side = 'x' | 'o';
type ArcadeView = {
  seed: number;
  ready: Record<Side, boolean>;
  startsAt: number | null;
  durationMs: number;
  scores: Record<Side, number>;
  finishedBy: Record<Side, string | null>;
  resultado: 'win' | 'draw' | null;
  winnerSide: Side | null;
};
type Props = {
  match: MatchDetail;
  onMove: (move: unknown) => Promise<void>;
  busy: boolean;
};

const SIZE = 20;
const KEY_DIRS: Record<string, Dir> = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
  w: 'up', s: 'down', a: 'left', d: 'right', W: 'up', S: 'down', A: 'left', D: 'right',
};

// RNG semeado determinístico (mulberry32): mesma semente, mesmo fluxo.
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clockLabel = (ms: number) => {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
};

export default function SnakeOnline({ match, onMove, busy }: Props) {
  const view = match.state as unknown as ArcadeView;
  // Rodada/semente nova = sessão local nova (revanche troca a semente).
  return (
    <SnakeDuel key={`${match.round}:${view.seed}`}
      match={match} view={view} onMove={onMove} busy={busy} />
  );
}

function SnakeDuel({ match, view, onMove, busy }: Props & { view: ArcadeView }) {
  const mySide = match.mySide;
  const oppSide: Side = mySide === 'x' ? 'o' : 'x';
  const opponent = match.players[oppSide];
  const me = match.players[mySide];

  const onMoveRef = useRef(onMove);
  onMoveRef.current = onMove;

  // Sessão local criada uma vez por rodada: RNG semeado + simulação.
  // baseline: placar que o servidor já tinha meu ao (re)entrar — o
  // placar reportado nunca fica abaixo dele (servidor é monotônico).
  const [session] = useState(() => {
    const rng = mulberry32(view.seed);
    const sim = createSnake(SIZE, SIZE, rng);
    return {
      rng, sim,
      prev: sim.snake as Pt[], target: sim.snake as Pt[],
      acc: 0, phase: 0,
      baseline: view.scores[mySide] ?? 0,
      lastSent: -1, sending: false,
    };
  });
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const touchRef = useRef<{ x: number; y: number } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [myScore, setMyScore] = useState(session.baseline);
  const [localEnd, setLocalEnd] = useState<{ score: number; motivo: 'morreu' | 'tempo' } | null>(null);
  const [error, setError] = useState('');
  const localEndRef = useRef(localEnd);
  localEndRef.current = localEnd;

  const effectiveScore = useCallback(
    () => Math.max(session.sim.score, session.baseline),
    [session],
  );
  const finish = useCallback((motivo: 'morreu' | 'tempo') => {
    if (localEndRef.current) return;
    const score = effectiveScore();
    setMyScore(score);
    setLocalEnd({ score, motivo });
  }, [effectiveScore]);

  const startsAt = view.startsAt;
  const deadline = startsAt === null ? null : startsAt + view.durationMs;
  const serverFinishedMe = Boolean(view.finishedBy[mySide]);
  const matchOver = match.status === 'finished';
  const running = match.status === 'playing' && startsAt !== null
    && now >= startsAt && !localEnd && !serverFinishedMe;
  const runningRef = useRef(running);
  runningRef.current = running;

  // Relógio da tela (contagem regressiva + tempo restante).
  useEffect(() => {
    if (startsAt === null || matchOver) return;
    const timer = window.setInterval(() => setNow(Date.now()), 100);
    return () => window.clearInterval(timer);
  }, [startsAt, matchOver]);

  // Tempo esgotou comigo ainda jogando: encerra minha corrida.
  useEffect(() => {
    if (running && deadline !== null && now >= deadline) finish('tempo');
  }, [running, deadline, now, finish]);

  // Reporta o placar a cada ~2s sem travar a UI; falha tenta no próximo.
  useEffect(() => {
    if (!running) return;
    const send = () => {
      const score = effectiveScore();
      if (score === session.lastSent || session.sending) return;
      session.sending = true;
      onMoveRef.current({ type: 'placar', score })
        .then(() => { session.lastSent = score; })
        .catch(() => { /* próximo ciclo tenta de novo */ })
        .finally(() => { session.sending = false; });
    };
    send();
    const timer = window.setInterval(send, 2000);
    return () => window.clearInterval(timer);
  }, [running, session, effectiveScore]);

  // Fim local: manda uma vez e repete até o servidor confirmar no estado
  // (polling) ou a partida encerrar — rede falhando não perde o fim.
  useEffect(() => {
    if (!localEnd || serverFinishedMe || matchOver) return;
    let inFlight = false;
    const send = () => {
      if (inFlight) return;
      inFlight = true;
      onMoveRef.current({ type: 'fim', score: localEnd.score, motivo: localEnd.motivo })
        .then(() => setError(''))
        .catch((e: unknown) => setError(
          e instanceof Error ? e.message : 'Não foi possível enviar seu fim. Tentando de novo…'))
        .finally(() => { inFlight = false; });
    };
    send();
    const timer = window.setInterval(send, 3000);
    return () => window.clearInterval(timer);
  }, [localEnd, serverFinishedMe, matchOver]);

  const turn = useCallback((dir: Dir) => {
    if (localEndRef.current || serverFinishedMe || matchOver) return;
    // Antes da largada a virada fica na fila do motor; durante, vale já.
    session.sim = setDirection(session.sim, dir);
  }, [session, serverFinishedMe, matchOver]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const dir = KEY_DIRS[e.key];
      if (dir) { e.preventDefault(); turn(dir); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [turn]);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const wanted = Math.round((canvas.clientWidth || 800) * dpr);
    if (wanted > 0 && canvas.width !== wanted) { canvas.width = wanted; canvas.height = wanted; }
    const s = session.sim;
    const cell = canvas.width / SIZE;
    // Campo clássico colorido (verde xadrez), como o Snake solo.
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      ctx.fillStyle = (x + y) % 2 ? '#9ccb5e' : '#8fbf52';
      ctx.fillRect(x * cell, y * cell, cell, cell);
    }
    // Maçã.
    const ax = (s.food.x + 0.5) * cell, ay = (s.food.y + 0.54) * cell;
    ctx.fillStyle = '#00000038';
    ctx.beginPath(); ctx.ellipse(ax, ay + cell * 0.34, cell * 0.34, cell * 0.11, 0, 0, Math.PI * 2); ctx.fill();
    const apple = ctx.createRadialGradient(ax - cell * 0.14, ay - cell * 0.16, cell * 0.05, ax, ay, cell * 0.46);
    apple.addColorStop(0, '#ff8a76'); apple.addColorStop(0.42, '#e23b2e'); apple.addColorStop(1, '#8f140d');
    ctx.fillStyle = apple;
    ctx.beginPath(); ctx.arc(ax, ay, cell * 0.38, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#5a3a1e'; ctx.lineWidth = cell * 0.08; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(ax, ay - cell * 0.3);
    ctx.quadraticCurveTo(ax + cell * 0.05, ay - cell * 0.48, ax + cell * 0.18, ay - cell * 0.54); ctx.stroke();
    ctx.fillStyle = '#2e8b3a';
    ctx.beginPath(); ctx.ellipse(ax + cell * 0.27, ay - cell * 0.44, cell * 0.19, cell * 0.09, -0.55, 0, Math.PI * 2); ctx.fill();
    // Serpente deslizando (interpolação do motor solo).
    const pts = interpolatedSnake(session.prev, session.target, session.phase)
      .map((p) => ({ x: p.x * cell, y: p.y * cell }));
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (let i = pts.length - 2; i >= 0; i--) {
      const t = pts.length <= 1 ? 0 : i / (pts.length - 1);
      ctx.strokeStyle = `rgb(${Math.round(238 - t * 92)},${Math.round(196 - t * 66)},${Math.round(105 - t * 48)})`;
      ctx.lineWidth = cell * (0.8 - t * 0.45);
      ctx.beginPath(); ctx.moveTo(pts[i + 1].x, pts[i + 1].y); ctx.lineTo(pts[i].x, pts[i].y); ctx.stroke();
    }
    const head = pts[0];
    if (head) {
      ctx.fillStyle = '#e7c77f';
      ctx.beginPath(); ctx.arc(head.x, head.y, cell * 0.42, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#7a551f88'; ctx.lineWidth = Math.max(1, cell * 0.035); ctx.stroke();
      const neck = pts[1] ?? head;
      const angle = Math.hypot(head.x - neck.x, head.y - neck.y) > 0.5
        ? Math.atan2(head.y - neck.y, head.x - neck.x) : 0;
      const fx = Math.cos(angle), fy = Math.sin(angle);
      const px = Math.cos(angle + Math.PI / 2), py = Math.sin(angle + Math.PI / 2);
      for (const side of [-1, 1]) {
        const ex = head.x + fx * cell * 0.18 + px * side * cell * 0.21;
        const ey = head.y + fy * cell * 0.18 + py * side * cell * 0.21;
        ctx.fillStyle = '#fffdf4';
        ctx.beginPath(); ctx.arc(ex, ey, cell * 0.13, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#171106';
        ctx.beginPath(); ctx.arc(ex + fx * cell * 0.045, ey + fy * cell * 0.045, s.alive ? cell * 0.065 : cell * 0.04, 0, Math.PI * 2); ctx.fill();
      }
    }
  }, [session]);

  // Loop do jogo: só anda depois da largada; desenho sempre presente.
  useEffect(() => { draw(); }, [draw, startsAt, matchOver]);
  useEffect(() => {
    if (!running) return;
    let raf = 0;
    let last = performance.now();
    const frame = (t: number) => {
      const dt = Math.min(t - last, 250);
      last = t;
      if (runningRef.current && session.sim.alive && !session.sim.won) {
        session.acc += dt;
        let interval = intervalForScore(session.sim.score);
        while (session.acc >= interval && session.sim.alive && !session.sim.won) {
          session.acc -= interval;
          session.prev = session.sim.snake;
          session.sim = stepSnake(session.sim, session.rng);
          session.target = session.sim.snake;
          interval = intervalForScore(session.sim.score);
          setMyScore(effectiveScore());
          if (!session.sim.alive || session.sim.won) { finish('morreu'); break; }
        }
        session.phase = session.sim.alive && !session.sim.won
          ? Math.min(1, session.acc / interval) : 1;
      }
      draw();
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [running, session, draw, effectiveScore, finish]);

  const pronto = async () => {
    setError('');
    try {
      await onMove({ type: 'pronto' });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível marcar pronto.');
    }
  };

  const oppScore = view.scores[oppSide];
  const remaining = deadline === null ? view.durationMs : deadline - now;
  const countdown = startsAt !== null && now < startsAt
    ? Math.ceil((startsAt - now) / 1000) : null;
  const winnerSide = view.winnerSide ?? match.winnerSide;
  const resultText = view.resultado === 'draw' || match.result === 'draw'
    ? 'Empate'
    : winnerSide === mySide ? 'Você venceu' : `${opponent.nickname} venceu`;

  return (
    <div className="arc-duel">
      <div className="arc-strip" aria-label="Placar do duelo">
        <div className={`arc-player${myScore > oppScore ? ' leading' : ''}`}>
          <b>{me.nickname} (você)</b>
          <span className="arc-score">{myScore}</span>
          <small>{view.finishedBy[mySide] || localEnd ? 'terminou' : view.ready[mySide] ? 'pronto' : 'aguardando'}</small>
        </div>
        <div className="arc-clock" aria-label={`Tempo restante ${clockLabel(remaining)}`}>
          <b>{clockLabel(remaining)}</b>
          <small>restante</small>
        </div>
        <div className={`arc-player${oppScore > myScore ? ' leading' : ''}`}>
          <b>{opponent.nickname}</b>
          <span className="arc-score">{oppScore}</span>
          <small>{view.finishedBy[oppSide] ? 'terminou' : view.ready[oppSide] ? 'pronto' : 'aguardando'}</small>
        </div>
      </div>

      <div className="arc-stage">
        <canvas ref={canvasRef} className="arc-snake-canvas" width={800} height={800}
          aria-label="Campo do Snake duelo"
          onPointerDown={(e) => { touchRef.current = { x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId); }}
          onPointerMove={(e) => {
            const start = touchRef.current;
            if (!start) return;
            const dx = e.clientX - start.x, dy = e.clientY - start.y;
            if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
            turn(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
            touchRef.current = { x: e.clientX, y: e.clientY };
          }}
          onPointerUp={() => { touchRef.current = null; }}
          onPointerCancel={() => { touchRef.current = null; }} />
        {countdown !== null && !matchOver && (
          <div className="arc-overlay"><span className="arc-countdown" role="status">{countdown}</span></div>
        )}
        {startsAt === null && !matchOver && (
          <div className="arc-overlay">
            <div className="arc-panel">
              <b>Duelo de Snake</b>
              <p>
                {match.status === 'waiting'
                  ? `Aguardando ${opponent.nickname} entrar na sala…`
                  : view.ready[mySide]
                    ? `Você está pronto. Aguardando ${opponent.nickname}…`
                    : `${clockLabel(view.durationMs)} de corrida, mesma sorte de comidas pros dois. Maior placar vence.`}
              </p>
              {!view.ready[mySide] && (
                <button type="button" className="primary" disabled={busy || match.status !== 'playing'}
                  onClick={() => void pronto()}>
                  Estou pronto
                </button>
              )}
            </div>
          </div>
        )}
        {(localEnd || serverFinishedMe) && !matchOver && (
          <div className="arc-overlay">
            <div className="arc-panel">
              <b>Sua corrida acabou</b>
              <p>{myScore} pontos. Aguardando {opponent.nickname} terminar…</p>
            </div>
          </div>
        )}
        {matchOver && (
          <div className="arc-overlay">
            <div className="arc-panel">
              <b>{resultText}</b>
              <p>{me.nickname} {view.scores[mySide]} × {view.scores[oppSide]} {opponent.nickname}</p>
            </div>
          </div>
        )}
      </div>

      {error && <p className="arc-error" role="alert">{error}</p>}
      <div className="arc-snake-pad" aria-label="Direções">
        <span />
        <button type="button" className="secondary" aria-label="Para cima" onClick={() => turn('up')}><ArrowUp size={22} /></button>
        <span />
        <button type="button" className="secondary" aria-label="Para a esquerda" onClick={() => turn('left')}><ArrowLeft size={22} /></button>
        <button type="button" className="secondary" aria-label="Para baixo" onClick={() => turn('down')}><ArrowDown size={22} /></button>
        <button type="button" className="secondary" aria-label="Para a direita" onClick={() => turn('right')}><ArrowRight size={22} /></button>
      </div>
    </div>
  );
}
