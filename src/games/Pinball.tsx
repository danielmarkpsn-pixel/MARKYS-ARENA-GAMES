import { useCallback, useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import GameHud from './GameHud';
import {
  BALL_R, LANE_X, PIN_H, PIN_W, PLUNGER_Y, POSTS, RAMP_MOUTH,
  WALLS, createPinball, flipperTip, rampPoint, stepPinball,
  type PinballState,
} from './pinballEngine';
import './pinball.css';

// Dentro do jogo é o neon clássico de fliperama: mesa azul-noite, trilhos
// ciano/magenta, bumpers coloridos. Preto/dourado fica na moldura da casa.
const RECORD_KEY = 'markys-arena-pinball-recorde';
const BUMPER_COLORS = ['#ff2e88', '#22d3ee', '#facc15'];

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function draw(ctx: CanvasRenderingContext2D, s: PinballState, trail: { x: number; y: number }[]) {
  // mesa azul-noite com brilho violeta no topo
  const bg = ctx.createLinearGradient(0, 0, 0, PIN_H);
  bg.addColorStop(0, '#171233');
  bg.addColorStop(0.5, '#101a3d');
  bg.addColorStop(1, '#0a0f2a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, PIN_W, PIN_H);
  const glow = ctx.createRadialGradient(194, 240, 30, 194, 240, 330);
  glow.addColorStop(0, 'rgba(124,58,237,0.28)');
  glow.addColorStop(1, 'rgba(124,58,237,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, PIN_W, PIN_H);

  // grade de pontinhos de fundo
  ctx.fillStyle = 'rgba(125,211,252,0.13)';
  for (let x = 36; x < LANE_X; x += 36) {
    for (let y = 176; y < 640; y += 36) {
      ctx.beginPath();
      ctx.arc(x, y, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // arte central discreta
  ctx.save();
  ctx.translate(194, 452);
  ctx.strokeStyle = 'rgba(255,46,136,0.20)';
  ctx.lineWidth = 2;
  for (const r of [34, 52, 70]) {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(34,211,238,0.16)';
  ctx.font = '900 30px Oxanium, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('NEON', 0, 2);
  ctx.font = '700 13px Oxanium, sans-serif';
  ctx.fillText('P I N B A L L', 0, 24);
  ctx.restore();

  // canal do lançador
  ctx.fillStyle = 'rgba(255,46,136,0.07)';
  ctx.fillRect(LANE_X, 150, PIN_W - LANE_X, PIN_H - 150);
  // medidor de força
  const meterH = 150;
  const meterY = PLUNGER_Y - 24 - meterH;
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  roundRect(ctx, PIN_W - 13, meterY, 7, meterH, 3);
  ctx.fill();
  if (s.phase === 'lancador') {
    const grad = ctx.createLinearGradient(0, meterY + meterH, 0, meterY);
    grad.addColorStop(0, '#22d3ee');
    grad.addColorStop(0.65, '#facc15');
    grad.addColorStop(1, '#ff2e88');
    ctx.fillStyle = grad;
    const h = Math.max(4, meterH * s.power);
    roundRect(ctx, PIN_W - 13, meterY + meterH - h, 7, h, 3);
    ctx.fill();
  }
  // êmbolo do lançador (desce conforme carrega)
  const plungerDrop = s.phase === 'lancador' ? s.power * 16 : 0;
  ctx.fillStyle = '#e2e8f0';
  roundRect(ctx, LANE_X + 3, PLUNGER_Y + 2 + plungerDrop, 26, 8, 3);
  ctx.fill();
  ctx.fillStyle = '#ff2e88';
  roundRect(ctx, LANE_X + 12, PLUNGER_Y + 10 + plungerDrop, 8, 22, 3);
  ctx.fill();

  // rampa elevada (atrás da bola)
  ctx.save();
  ctx.lineCap = 'round';
  for (const [width, color] of [[26, 'rgba(167,139,250,0.20)'], [18, 'rgba(124,58,237,0.30)']] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (let i = 0; i <= 28; i++) {
      const p = rampPoint(i / 28);
      if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(196,181,253,0.85)';
  ctx.lineWidth = 2.5;
  for (const off of [-11, 11]) {
    ctx.beginPath();
    for (let i = 0; i <= 28; i++) {
      const p = rampPoint(i / 28);
      const q = rampPoint(Math.min(1, i / 28 + 0.02));
      const dx = q.x - p.x;
      const dy = q.y - p.y;
      const len = Math.hypot(dx, dy) || 1;
      const x = p.x + (-dy / len) * off;
      const y = p.y + (dx / len) * off;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  // boca da rampa
  ctx.strokeStyle = '#c4b5fd';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(RAMP_MOUTH.x, RAMP_MOUTH.y + 6, 17, 8, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // paredes e guias neon
  ctx.save();
  ctx.lineCap = 'round';
  const wallColor = (kind: string) => (
    kind === 'divisoria' ? '#ff2e88' : kind === 'trilho' ? '#a78bfa' : kind === 'placa' ? '#94a3b8' : '#22d3ee'
  );
  for (const pass of [0, 1]) {
    for (const w of WALLS) {
      ctx.strokeStyle = pass === 0 ? `${wallColor(w.kind)}33` : wallColor(w.kind);
      ctx.lineWidth = pass === 0 ? 9 : 3.5;
      ctx.beginPath();
      ctx.moveTo(w.x1, w.y1);
      ctx.lineTo(w.x2, w.y2);
      ctx.stroke();
    }
  }
  ctx.restore();

  // postes
  for (const p of POSTS) {
    ctx.fillStyle = '#f8fafc';
    ctx.shadowColor = '#22d3ee';
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  // rollovers NEON
  ctx.textAlign = 'center';
  for (const r of s.rollovers) {
    ctx.beginPath();
    ctx.arc(r.x, r.y, 17, 0, Math.PI * 2);
    if (r.lit) {
      ctx.fillStyle = '#facc15';
      ctx.shadowColor = '#facc15';
      ctx.shadowBlur = 16;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#422006';
    } else {
      ctx.fillStyle = 'rgba(250,204,21,0.10)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(250,204,21,0.75)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#fde68a';
    }
    ctx.font = '900 17px Oxanium, sans-serif';
    ctx.fillText(r.letter, r.x, r.y + 6);
  }

  // alvos
  for (const t of s.targets) {
    const lit = t.lit || t.flash > 0.3;
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
    ctx.fillStyle = lit ? '#4ade80' : '#7f1d2d';
    ctx.shadowColor = lit ? '#4ade80' : 'transparent';
    ctx.shadowBlur = lit ? 14 : 0;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = lit ? '#bbf7d0' : '#f87171';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = lit ? '#052e16' : '#fecaca';
    ctx.beginPath();
    ctx.arc(t.x, t.y, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // slingshots
  for (const sl of s.slings) {
    ctx.beginPath();
    ctx.moveTo(sl.ax, sl.ay);
    ctx.lineTo(sl.bx, sl.by);
    ctx.lineTo(sl.cx, sl.cy);
    ctx.closePath();
    ctx.fillStyle = sl.flash > 0.3 ? 'rgba(255,46,136,0.75)' : 'rgba(124,58,237,0.45)';
    ctx.fill();
    ctx.strokeStyle = sl.flash > 0.3 ? '#ffd7ea' : '#c4b5fd';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(sl.ax, sl.ay);
    ctx.lineTo(sl.cx, sl.cy);
    ctx.stroke();
  }

  // bumpers
  s.bumpers.forEach((b, i) => {
    const color = BUMPER_COLORS[i % BUMPER_COLORS.length];
    const grow = b.flash * 4;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r + 5 + grow, 0, Math.PI * 2);
    ctx.fillStyle = `${color}30`;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r + grow, 0, Math.PI * 2);
    const grad = ctx.createRadialGradient(b.x - 8, b.y - 10, 4, b.x, b.y, b.r + grow);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.35, color);
    grad.addColorStop(1, '#1e1b4b');
    ctx.fillStyle = grad;
    ctx.shadowColor = color;
    ctx.shadowBlur = 12 + b.flash * 26;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(b.x, b.y, 9 + grow * 0.5, 0, Math.PI * 2);
    ctx.fillStyle = b.flash > 0.3 ? '#ffffff' : 'rgba(255,255,255,0.85)';
    ctx.fill();
  });

  // palhetas
  for (const f of s.flippers) {
    const tip = flipperTip(f);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(249,115,22,0.35)';
    ctx.lineWidth = 21;
    ctx.beginPath();
    ctx.moveTo(f.pivotX, f.pivotY);
    ctx.lineTo(tip.x, tip.y);
    ctx.stroke();
    const grad = ctx.createLinearGradient(f.pivotX, f.pivotY, tip.x, tip.y);
    grad.addColorStop(0, '#f97316');
    grad.addColorStop(1, '#ef4444');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 15;
    ctx.beginPath();
    ctx.moveTo(f.pivotX, f.pivotY);
    ctx.lineTo(tip.x, tip.y);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 3;
    const nx = -Math.sin(f.angle);
    const ny = Math.cos(f.angle);
    const up = f.side === 'esquerda' ? -1 : 1;
    ctx.beginPath();
    ctx.moveTo(f.pivotX + nx * 6 * up, f.pivotY + ny * 6 * up);
    ctx.lineTo(tip.x + nx * 6 * up, tip.y + ny * 6 * up);
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(f.pivotX, f.pivotY, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // rastro e bola cromada
  trail.forEach((p, i) => {
    ctx.globalAlpha = (i / Math.max(1, trail.length)) * 0.28;
    ctx.fillStyle = '#7dd3fc';
    ctx.beginPath();
    ctx.arc(p.x, p.y, BALL_R * (0.45 + 0.5 * (i / Math.max(1, trail.length))), 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.globalAlpha = 1;
  const b = s.ball;
  const ballR = s.phase === 'rampa' ? BALL_R + 2.5 : BALL_R;
  const ballGrad = ctx.createRadialGradient(b.x - 4, b.y - 5, 2, b.x, b.y, ballR);
  ballGrad.addColorStop(0, '#ffffff');
  ballGrad.addColorStop(0.45, '#cbd5e1');
  ballGrad.addColorStop(1, '#475569');
  ctx.fillStyle = ballGrad;
  ctx.shadowColor = '#7dd3fc';
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.arc(b.x, b.y, ballR, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;

  // pontos flutuantes
  ctx.font = '800 15px Oxanium, sans-serif';
  for (const f of s.floats) {
    ctx.globalAlpha = Math.max(0, 1 - f.t / 0.95);
    ctx.fillStyle = '#fde68a';
    ctx.shadowColor = '#000000';
    ctx.shadowBlur = 5;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;

  // aviso central
  if (s.messageT > 0 && s.message && !s.over) {
    ctx.font = '900 21px Oxanium, sans-serif';
    ctx.fillStyle = '#facc15';
    ctx.shadowColor = '#ff2e88';
    ctx.shadowBlur = 14;
    ctx.fillText(s.message.toUpperCase(), 194, 392);
    ctx.shadowBlur = 0;
  }
  ctx.textAlign = 'left';
}

interface HudState {
  score: number; balls: number; multiplier: number; combo: number;
  power: number; phase: string; over: boolean;
}

export default function Pinball({ onBack }: { onBack: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const simRef = useRef<PinballState>(createPinball());
  const keysRef = useRef({ left: false, right: false, launch: false });
  const touchRef = useRef({ left: new Set<number>(), right: new Set<number>(), launch: false });
  const trailRef = useRef<{ x: number; y: number }[]>([]);
  const [running, setRunning] = useState(false);
  const [started, setStarted] = useState(false);
  const [hud, setHud] = useState<HudState>({
    score: 0, balls: 3, multiplier: 1, combo: 0, power: 0, phase: 'lancador', over: false,
  });
  const [record, setRecord] = useState(() => {
    try { return Number(window.localStorage.getItem(RECORD_KEY)) || 0; } catch { return 0; }
  });
  const [newRecord, setNewRecord] = useState(false);

  const paint = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== PIN_W * dpr) { canvas.width = PIN_W * dpr; canvas.height = PIN_H * dpr; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw(ctx, simRef.current, trailRef.current);
  }, []);

  useEffect(() => { paint(); }, [paint]);

  useEffect(() => {
    if (!running) return;
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const s = simRef.current;
      stepPinball(s, {
        left: keysRef.current.left || touchRef.current.left.size > 0,
        right: keysRef.current.right || touchRef.current.right.size > 0,
        launch: keysRef.current.launch || touchRef.current.launch,
      }, dt);
      const trail = trailRef.current;
      trail.push({ x: s.ball.x, y: s.ball.y });
      if (trail.length > 9) trail.shift();
      paint();
      const next: HudState = {
        score: s.score, balls: s.ballsLeft, multiplier: s.multiplier,
        combo: s.combo, power: Math.round(s.power * 20) / 20, phase: s.phase, over: s.over,
      };
      setHud(prev => (prev.score === next.score && prev.balls === next.balls
        && prev.multiplier === next.multiplier && prev.combo === next.combo
        && prev.power === next.power && prev.phase === next.phase && prev.over === next.over
        ? prev : next));
      if (s.over) {
        setRunning(false);
        setRecord(prev => {
          const best = Math.max(prev, s.score);
          setNewRecord(s.score > prev && prev > 0);
          try { window.localStorage.setItem(RECORD_KEY, String(best)); } catch { /* sem armazenamento */ }
          return best;
        });
        return;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [running, paint]);

  const start = useCallback(() => {
    if (simRef.current.over) {
      simRef.current = createPinball();
      trailRef.current = [];
      setHud({ score: 0, balls: 3, multiplier: 1, combo: 0, power: 0, phase: 'lancador', over: false });
      setNewRecord(false);
      paint();
    }
    setStarted(true);
    setRunning(true);
  }, [paint]);

  const restart = useCallback(() => {
    keysRef.current = { left: false, right: false, launch: false };
    touchRef.current = { left: new Set(), right: new Set(), launch: false };
    simRef.current = createPinball();
    trailRef.current = [];
    setHud({ score: 0, balls: 3, multiplier: 1, combo: 0, power: 0, phase: 'lancador', over: false });
    setNewRecord(false);
    setStarted(true);
    setRunning(true);
    paint();
  }, [paint]);

  useEffect(() => {
    const isLeft = (k: string) => k === 'ArrowLeft' || k === 'z' || k === 'Z' || k === 'a' || k === 'A';
    const isRight = (k: string) => k === 'ArrowRight' || k === '/' || k === 'd' || k === 'D';
    const isLaunch = (k: string) => k === ' ' || k === 'ArrowDown';
    const down = (e: KeyboardEvent) => {
      if (isLeft(e.key)) { keysRef.current.left = true; e.preventDefault(); }
      if (isRight(e.key)) { keysRef.current.right = true; e.preventDefault(); }
      if (isLaunch(e.key)) {
        keysRef.current.launch = true;
        e.preventDefault();
        if (!running && !e.repeat) start();
      }
      if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
        setRunning(r => (started && !simRef.current.over ? !r : r));
      }
    };
    const up = (e: KeyboardEvent) => {
      if (isLeft(e.key)) keysRef.current.left = false;
      if (isRight(e.key)) keysRef.current.right = false;
      if (isLaunch(e.key)) keysRef.current.launch = false;
    };
    const blur = () => { keysRef.current = { left: false, right: false, launch: false }; };
    const visibility = () => { if (document.hidden) setRunning(false); };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [running, started, start]);

  const sidePointer = (down: boolean) => (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    const left = e.clientX - rect.left < rect.width / 2;
    const set = left ? touchRef.current.left : touchRef.current.right;
    if (down) {
      set.add(e.pointerId);
      e.currentTarget.setPointerCapture?.(e.pointerId);
      if (!running) start();
    } else {
      touchRef.current.left.delete(e.pointerId);
      touchRef.current.right.delete(e.pointerId);
    }
  };

  const launchLabel = hud.phase === 'lancador'
    ? (hud.power > 0 ? `FORÇA ${Math.round(hud.power * 100)}%` : 'SEGURE PRA LANÇAR')
    : 'LANÇAR';

  return (
    <section className="pinball">
      <GameHud title="Neon Pinball" onBack={onBack}>
        <span className="hud-status">
          {hud.score.toLocaleString('pt-BR')} pts
          {' · '}<span aria-label={`${hud.balls} bolas`}>{'●'.repeat(Math.max(0, hud.balls))}{'○'.repeat(Math.max(0, 3 - hud.balls))}</span>
          {hud.multiplier > 1 && <> · <b className="pinball-mult">{hud.multiplier}x</b></>}
          {record > 0 && <> · recorde {Math.max(record, hud.score).toLocaleString('pt-BR')}</>}
        </span>
        <button type="button" className="hud-btn" onClick={() => (running ? setRunning(false) : start())}
          aria-label={running ? 'Pausar' : 'Jogar'} title={running ? 'Pausar' : 'Jogar'}>
          {running ? <Pause size={18} /> : <Play size={18} />}
        </button>
        <button type="button" className="hud-btn" onClick={restart} aria-label="Nova partida" title="Nova partida">
          <RotateCcw size={18} />
        </button>
      </GameHud>
      <div className="pinball-table">
        <canvas
          ref={canvasRef}
          className="pinball-canvas"
          width={PIN_W}
          height={PIN_H}
          aria-label="Mesa do Neon Pinball. Toque nos lados para as palhetas."
          onPointerDown={sidePointer(true)}
          onPointerUp={sidePointer(false)}
          onPointerCancel={sidePointer(false)}
          onContextMenu={e => e.preventDefault()}
        />
        {!started && (
          <div className="pinball-over">
            <b>Neon Pinball</b>
            <span>Acenda N·E·O·N pra multiplicar. 3 bolas, bola extra aos 25.000.</span>
            <button type="button" className="primary" onClick={start}>
              <Play size={18} fill="currentColor" /> Jogar
            </button>
            <small>◀ ▶ ou Z e / · segure ESPAÇO pra lançar · P pausa</small>
          </div>
        )}
        {started && !running && !hud.over && (
          <div className="pinball-over">
            <b>Pausado</b>
            <button type="button" className="primary" onClick={start}>Continuar</button>
          </div>
        )}
        {hud.over && (
          <div className="pinball-over">
            <b>Fim de jogo</b>
            <span>{hud.score.toLocaleString('pt-BR')} pontos · recorde {Math.max(record, hud.score).toLocaleString('pt-BR')}</span>
            {newRecord && <span className="pinball-record">Novo recorde!</span>}
            <button type="button" className="primary" onClick={restart}>Jogar de novo</button>
          </div>
        )}
        <div className="pinball-pad">
          <button type="button" className="secondary pinball-flip" aria-label="Palheta esquerda"
            onPointerDown={e => { e.preventDefault(); touchRef.current.left.add(-1); if (!running) start(); }}
            onPointerUp={() => touchRef.current.left.delete(-1)}
            onPointerLeave={() => touchRef.current.left.delete(-1)}
            onPointerCancel={() => touchRef.current.left.delete(-1)}
            onContextMenu={e => e.preventDefault()}>◀</button>
          <button type="button" className="primary pinball-launch" aria-label="Segurar para carregar e soltar para lançar"
            onPointerDown={e => { e.preventDefault(); touchRef.current.launch = true; if (!running) start(); }}
            onPointerUp={() => { touchRef.current.launch = false; }}
            onPointerLeave={() => { touchRef.current.launch = false; }}
            onPointerCancel={() => { touchRef.current.launch = false; }}
            onContextMenu={e => e.preventDefault()}>{launchLabel}</button>
          <button type="button" className="secondary pinball-flip" aria-label="Palheta direita"
            onPointerDown={e => { e.preventDefault(); touchRef.current.right.add(-2); if (!running) start(); }}
            onPointerUp={() => touchRef.current.right.delete(-2)}
            onPointerLeave={() => touchRef.current.right.delete(-2)}
            onPointerCancel={() => touchRef.current.right.delete(-2)}
            onContextMenu={e => e.preventDefault()}>▶</button>
        </div>
      </div>
    </section>
  );
}
