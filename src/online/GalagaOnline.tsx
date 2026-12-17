import { useCallback, useEffect, useRef, useState } from 'react';
import type { MatchDetail } from '../online';
import {
  GAL_H, GAL_W, PLAYER_Y, createGalaga, stepGalaga,
  type GalagaState, type Species,
} from '../games/galagaEngine';
import './arcade.css';

// Galaga duelo sincronizado: os dois jogam 90s ao mesmo tempo com a
// mesma semente do servidor no motor solo — o enxame inicial (ordem,
// curvas de entrada, ritmos) nasce idêntico; mergulhos e tiros miram no
// jogador, então a partida diverge conforme cada um joga, como deve ser.
// Placar do oponente vem no match.state (polling da sala); o meu é
// reportado a cada ~2s e no fim (morte ou tempo). Sem pausa.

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

// Sprites pixel-art da casa, mesmos do Galaga solo (clássico colorido
// dentro do jogo; preto/dourado fica na moldura e na faixa de placar).
const SPRITES: Record<Species, [string[], string[]]> = {
  abelha: [[
    '..Y....Y..', '.YY....YY.', '.GGGGGGGG.', 'GGWGGGGWGG',
    'GGGGGGGGGG', '.GGRGGRGG.', '..G.GG.G..', '.G..GG..G.',
  ], [
    '..Y....Y..', 'Y.YY..YY.Y', '.GGGGGGGG.', 'GGWGGGGWGG',
    'GGGGGGGGGG', '.GGRGGRGG.', '.G..GG..G.', 'G...GG...G',
  ]],
  borboleta: [[
    'BB......BB', 'BBB....BBB', 'BPPBBBBPPB', '.BPPWWPPB.',
    '..BBBBBB..', '.PPBBBBPP.', 'PP.BBBB.PP', '....BB....',
  ], [
    '.BB....BB.', 'BBBB..BBBB', 'BPPBBBBPPB', '.BPPWWPPB.',
    '..BBBBBB..', '..PBBBBP..', '.PP.BB.PP.', '....BB....',
  ]],
  chefao: [[
    'G..GGGG..G', 'GG.GGGG.GG', '.GGGGGGGG.', 'GWWGGGWWG.', 'GGPPPPPPGG',
    '.GPRPPRPG.', '..GGGGGG..', '.G.G..G.G.', 'G...GG...G',
  ], [
    'G..GGGG..G', '.GGGGGGGG.', 'GGGGGGGGGG', 'GWWGGGWWG.', 'GGPPPPPPGG',
    '.GPRPPRPG.', '.GGGGGGGG.', 'G..G..G..G', '....GG....',
  ]],
};
const PALETTE: Record<string, string> = {
  G: '#39d353', Y: '#ffd23f', W: '#ffffff', R: '#ff4757', B: '#3fa9f5', P: '#ff6ec7',
};
const SHIP = [
  '.....WW.....', '.....WW.....', '....WRRW....', '....WRRW....',
  '...WWRRWW...', '..BWWRRWWB..', '.BBWWRRWWBB.', 'BBBWWRRWWBBB',
  'BB.WWRRWW.BB', '....W..W....',
];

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

function drawSprite(
  ctx: CanvasRenderingContext2D, rows: string[], x: number, y: number,
  size: number, angle: number, palette = PALETTE,
) {
  const w = rows[0].length;
  const px = size / w;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  rows.forEach((line, r) => {
    [...line].forEach((ch, c) => {
      const color = palette[ch];
      if (!color) return;
      ctx.fillStyle = color;
      ctx.fillRect((c - w / 2) * px, (r - rows.length / 2) * px, px + 0.4, px + 0.4);
    });
  });
  ctx.restore();
}

interface Star { x: number; y: number; r: number; speed: number; color: string }

function draw(ctx: CanvasRenderingContext2D, s: GalagaState, stars: Star[]) {
  const bg = ctx.createLinearGradient(0, 0, 0, GAL_H);
  bg.addColorStop(0, '#050914');
  bg.addColorStop(0.55, '#0a1230');
  bg.addColorStop(1, '#060a1c');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, GAL_W, GAL_H);
  for (const star of stars) {
    ctx.fillStyle = star.color;
    ctx.fillRect(star.x, star.y, star.r, star.r * (star.speed > 90 ? 2.4 : 1));
  }
  ctx.font = 'bold 13px monospace';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ff4757';
  ctx.fillText('FASE', 14, 22);
  ctx.fillStyle = '#39d353';
  ctx.fillText(String(s.stage).padStart(2, '0'), 14, 40);

  // Raio trator do chefão.
  for (const e of s.enemies) {
    if (e.state !== 'capturando' || (e.beamPhase !== 'raio' && e.beamPhase !== 'subindo')) continue;
    const open = e.beamPhase === 'subindo' ? 1 : Math.min(1, e.beamT / 0.7);
    const grad = ctx.createLinearGradient(0, e.y, 0, PLAYER_Y + 16);
    grad.addColorStop(0, 'rgba(120,220,255,0.55)');
    grad.addColorStop(1, 'rgba(120,220,255,0.10)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(e.x - 16 * open, e.y + 14);
    ctx.lineTo(e.x + 16 * open, e.y + 14);
    ctx.lineTo(e.x + 52 * open, PLAYER_Y + 18);
    ctx.lineTo(e.x - 52 * open, PLAYER_Y + 18);
    ctx.closePath();
    ctx.fill();
  }

  const frame = Math.floor(s.time * 4) % 2;
  for (const e of s.enemies) {
    if (e.state === 'morto' || e.state === 'espera') continue;
    const palette = e.species === 'chefao' && e.hp === 1
      ? { ...PALETTE, G: '#3fa9f5', P: '#ffd23f' }
      : PALETTE;
    drawSprite(ctx, SPRITES[e.species][frame], e.x, e.y,
      e.species === 'chefao' ? 40 : 32, e.angle + Math.PI / 2, palette);
    if (e.capturedShip) drawSprite(ctx, SHIP, e.x + 30, e.y, 24, Math.PI);
  }

  const blink = Math.max(s.respawnTimer, s.invulnTimer);
  if (!s.captured && !(blink > 0 && Math.floor(blink * 8) % 2 === 0)) {
    for (const off of s.dual ? [-16, 16] : [0]) {
      drawSprite(ctx, SHIP, s.playerX + off, PLAYER_Y, 34, 0);
      const flicker = 8 + Math.sin(s.time * 40 + off) * 3;
      const flame = ctx.createLinearGradient(0, PLAYER_Y + 14, 0, PLAYER_Y + 22 + flicker);
      flame.addColorStop(0, '#ffd23f');
      flame.addColorStop(1, 'rgba(255,110,40,0)');
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.moveTo(s.playerX + off - 4, PLAYER_Y + 14);
      ctx.lineTo(s.playerX + off + 4, PLAYER_Y + 14);
      ctx.lineTo(s.playerX + off, PLAYER_Y + 22 + flicker);
      ctx.closePath();
      ctx.fill();
    }
  }
  if (s.captured) drawSprite(ctx, SHIP, s.captured.x, s.captured.y, 34, s.captured.t * 9);
  if (s.rescue) drawSprite(ctx, SHIP, s.rescue.x, s.rescue.y, 34, Math.sin(s.time * 6) * 0.2);

  for (const b of s.bullets) {
    if (b.from === 'player') {
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = '#ffd23f';
      ctx.shadowBlur = 8;
      ctx.fillRect(b.x - 2, b.y - 9, 4, 15);
      ctx.shadowBlur = 0;
    } else {
      ctx.fillStyle = '#ff8c1a';
      ctx.shadowColor = '#ff6a00';
      ctx.shadowBlur = 7;
      ctx.beginPath();
      ctx.ellipse(b.x, b.y, 3.2, 6, Math.atan2(b.vy, b.vx) - Math.PI / 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
  }

  for (const burst of s.bursts) {
    const r = 4 + burst.t * 52;
    ctx.globalAlpha = Math.max(0, 1 - burst.t * 2.2);
    ctx.lineWidth = 2.5;
    const colors = burst.gold ? ['#ffd23f', '#ff8c1a', '#ffffff'] : ['#ff4757', '#ffd23f', '#3fa9f5'];
    for (let i = 0; i < 9; i++) {
      const ang = (i / 9) * Math.PI * 2;
      ctx.strokeStyle = colors[i % colors.length];
      ctx.beginPath();
      ctx.moveTo(burst.x + Math.cos(ang) * r * 0.35, burst.y + Math.sin(ang) * r * 0.35);
      ctx.lineTo(burst.x + Math.cos(ang) * r, burst.y + Math.sin(ang) * r);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  for (let i = 0; i < Math.max(0, s.lives - 1); i++) {
    drawSprite(ctx, SHIP, 24 + i * 30, GAL_H - 18, 22, 0);
  }
  if (s.messageT > 0 && s.message && !s.over) {
    ctx.font = 'bold 17px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23f';
    ctx.shadowColor = '#000000';
    ctx.shadowBlur = 6;
    ctx.fillText(s.message.toUpperCase(), GAL_W / 2, GAL_H / 2 - 60);
    ctx.shadowBlur = 0;
    ctx.textAlign = 'left';
  }
}

export default function GalagaOnline({ match, onMove, busy }: Props) {
  const view = match.state as unknown as ArcadeView;
  return (
    <GalagaDuel key={`${match.round}:${view.seed}`}
      match={match} view={view} onMove={onMove} busy={busy} />
  );
}

function GalagaDuel({ match, view, onMove, busy }: Props & { view: ArcadeView }) {
  const mySide = match.mySide;
  const oppSide: Side = mySide === 'x' ? 'o' : 'x';
  const opponent = match.players[oppSide];
  const me = match.players[mySide];

  const onMoveRef = useRef(onMove);
  onMoveRef.current = onMove;

  const [session] = useState(() => {
    const rng = mulberry32(view.seed);
    return {
      sim: createGalaga(rng),
      baseline: view.scores[mySide] ?? 0,
      lastSent: -1, sending: false,
      keys: { left: false, right: false, fire: false },
      targetX: null as number | null,
      // Estrelas são só cenário: fora do RNG da partida.
      stars: Array.from({ length: 150 }, (): Star => ({
        x: Math.random() * GAL_W,
        y: Math.random() * GAL_H,
        r: Math.random() < 0.15 ? 2 : 1,
        speed: 26 + Math.random() * 110,
        color: ['#ffffff', '#cfe6ff', '#ffe9b0', '#ffc7e3'][Math.floor(Math.random() * 4)],
      })),
    };
  });
  const canvasRef = useRef<HTMLCanvasElement>(null);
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

  useEffect(() => {
    if (startsAt === null || matchOver) return;
    const timer = window.setInterval(() => setNow(Date.now()), 100);
    return () => window.clearInterval(timer);
  }, [startsAt, matchOver]);

  useEffect(() => {
    if (running && deadline !== null && now >= deadline) finish('tempo');
  }, [running, deadline, now, finish]);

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

  const paint = useCallback((dt = 0) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== GAL_W * dpr) { canvas.width = GAL_W * dpr; canvas.height = GAL_H * dpr; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const star of session.stars) {
      star.y += star.speed * dt;
      if (star.y > GAL_H) { star.y = -2; star.x = Math.random() * GAL_W; }
    }
    draw(ctx, session.sim, session.stars);
  }, [session]);

  useEffect(() => { paint(); }, [paint, startsAt, matchOver]);

  useEffect(() => {
    if (!running) return;
    let raf = 0;
    let last = performance.now();
    const frame = (t: number) => {
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      if (runningRef.current) {
        stepGalaga(session.sim, {
          move: session.keys.left ? -1 : session.keys.right ? 1 : 0,
          fire: session.keys.fire,
          targetX: session.targetX,
        }, dt);
        setMyScore(effectiveScore());
        if (session.sim.over) finish('morreu');
      }
      paint(dt);
      if (session.sim.over) return;
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [running, session, paint, effectiveScore, finish]);

  // Controles iguais aos do solo (setas/AD, espaço/seta cima atira).
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { session.keys.left = true; session.targetX = null; }
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { session.keys.right = true; session.targetX = null; }
      if (e.key === ' ' || e.key === 'ArrowUp') { session.keys.fire = true; e.preventDefault(); }
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') session.keys.left = false;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') session.keys.right = false;
      if (e.key === ' ' || e.key === 'ArrowUp') session.keys.fire = false;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [session]);

  const pronto = async () => {
    setError('');
    try {
      await onMove({ type: 'pronto' });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível marcar pronto.');
    }
  };

  const pointerX = (e: React.PointerEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return ((e.clientX - rect.left) / rect.width) * GAL_W;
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
          <span className="arc-score">{myScore.toLocaleString('pt-BR')}</span>
          <small>{view.finishedBy[mySide] || localEnd ? 'terminou' : view.ready[mySide] ? 'pronto' : 'aguardando'}</small>
        </div>
        <div className="arc-clock" aria-label={`Tempo restante ${clockLabel(remaining)}`}>
          <b>{clockLabel(remaining)}</b>
          <small>restante</small>
        </div>
        <div className={`arc-player${oppScore > myScore ? ' leading' : ''}`}>
          <b>{opponent.nickname}</b>
          <span className="arc-score">{oppScore.toLocaleString('pt-BR')}</span>
          <small>{view.finishedBy[oppSide] ? 'terminou' : view.ready[oppSide] ? 'pronto' : 'aguardando'}</small>
        </div>
      </div>

      <div className="arc-stage">
        <canvas ref={canvasRef} className="arc-galaga-canvas" width={GAL_W} height={GAL_H}
          aria-label="Campo espacial do Galaga duelo"
          onPointerDown={(e) => {
            if (!runningRef.current) return;
            session.targetX = pointerX(e);
            session.keys.fire = true;
          }}
          onPointerMove={(e) => { if (e.buttons > 0 && runningRef.current) session.targetX = pointerX(e); }}
          onPointerUp={() => { session.targetX = null; session.keys.fire = false; }}
          onPointerLeave={() => { session.targetX = null; session.keys.fire = false; }} />
        {countdown !== null && !matchOver && (
          <div className="arc-overlay"><span className="arc-countdown" role="status">{countdown}</span></div>
        )}
        {startsAt === null && !matchOver && (
          <div className="arc-overlay">
            <div className="arc-panel">
              <b>Duelo de Galaga</b>
              <p>
                {match.status === 'waiting'
                  ? `Aguardando ${opponent.nickname} entrar na sala…`
                  : view.ready[mySide]
                    ? `Você está pronto. Aguardando ${opponent.nickname}…`
                    : `${clockLabel(view.durationMs)} de corrida, mesmo enxame pros dois. Maior placar vence.`}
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
              <p>{myScore.toLocaleString('pt-BR')} pontos. Aguardando {opponent.nickname} terminar…</p>
            </div>
          </div>
        )}
        {matchOver && (
          <div className="arc-overlay">
            <div className="arc-panel">
              <b>{resultText}</b>
              <p>
                {me.nickname} {view.scores[mySide].toLocaleString('pt-BR')}
                {' × '}
                {view.scores[oppSide].toLocaleString('pt-BR')} {opponent.nickname}
              </p>
            </div>
          </div>
        )}
      </div>

      {error && <p className="arc-error" role="alert">{error}</p>}
      <div className="arc-galaga-pad">
        <button type="button" className="secondary" aria-label="Mover para a esquerda"
          onPointerDown={() => { session.keys.left = true; session.targetX = null; }}
          onPointerUp={() => { session.keys.left = false; }}
          onPointerLeave={() => { session.keys.left = false; }}>◀</button>
        <button type="button" className="primary arc-galaga-fire" aria-label="Atirar"
          onPointerDown={() => { session.keys.fire = true; }}
          onPointerUp={() => { session.keys.fire = false; }}
          onPointerLeave={() => { session.keys.fire = false; }}>TIRO</button>
        <button type="button" className="secondary" aria-label="Mover para a direita"
          onPointerDown={() => { session.keys.right = true; session.targetX = null; }}
          onPointerUp={() => { session.keys.right = false; }}
          onPointerLeave={() => { session.keys.right = false; }}>▶</button>
      </div>
    </div>
  );
}
