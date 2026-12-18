import { useCallback, useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import GameHud, { LevelSwitch } from './GameHud';
import {
  BALL_R, BASKET_H, BASKET_W, BOARD, GROUND_Y, POLE, RIM, SHOTS_EACH, SPOTS,
  createBasket, currentSpot, launchPoint, previewPoints, setAim, shoot,
  stepBasket, type BasketLevel, type BasketState,
} from './basketEngine';
import './basket.css';

// Dentro do jogo é a quadra de rua colorida ao entardecer; preto/dourado
// fica na capa, no catálogo e na moldura. Tela limpa: só placar, mira e
// os controles de arremesso.
const RECORD_KEY = 'markys-arena-basket-recorde';
const LEVELS = [
  { id: 'facil', label: 'Fácil' },
  { id: 'medio', label: 'Médio' },
  { id: 'dificil', label: 'Difícil' },
] as const;

interface Hud {
  voce: number; cpu: number; round: number; turn: string; phase: string;
  angle: number; power: number; spotLabel: string; spotPoints: number;
  over: boolean; winner: string | null; makes: number; bestStreak: number;
}

function hudOf(s: BasketState): Hud {
  const spot = currentSpot(s);
  return {
    voce: s.scores.voce, cpu: s.scores.cpu, round: s.round,
    turn: s.turn, phase: s.phase,
    angle: Math.round(s.aim.angleDeg), power: Math.round(s.aim.power),
    spotLabel: spot.label, spotPoints: spot.points,
    over: s.over, winner: s.winner, makes: s.makes.voce,
    bestStreak: s.bestStreak,
  };
}

function drawShooter(
  ctx: CanvasRenderingContext2D, x: number, jersey: string, trim: string,
  skin: string, hand: { x: number; y: number } | null, number: string,
) {
  const g = GROUND_Y;
  ctx.lineCap = 'round';
  // sombra
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(x, g + 5, 30, 6, 0, 0, Math.PI * 2); ctx.fill();
  // pernas e tênis
  ctx.strokeStyle = skin; ctx.lineWidth = 9;
  ctx.beginPath(); ctx.moveTo(x - 4, g - 46); ctx.lineTo(x - 13, g - 4); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 6, g - 46); ctx.lineTo(x + 15, g - 4); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x - 24, g - 8, 20, 7);
  ctx.fillRect(x + 6, g - 8, 20, 7);
  ctx.fillStyle = trim;
  ctx.fillRect(x - 24, g - 8, 20, 3);
  ctx.fillRect(x + 6, g - 8, 20, 3);
  // bermuda e camisa
  ctx.fillStyle = '#1c2438';
  ctx.fillRect(x - 15, g - 62, 32, 22);
  ctx.fillStyle = jersey;
  ctx.beginPath();
  ctx.moveTo(x - 15, g - 60); ctx.lineTo(x - 12, g - 92);
  ctx.lineTo(x + 14, g - 92); ctx.lineTo(x + 17, g - 60);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = trim;
  ctx.fillRect(x - 13, g - 66, 31, 4);
  ctx.font = 'bold 17px Oxanium, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(number, x + 1, g - 72);
  // braço de apoio (atrás) e braço do arremesso
  ctx.strokeStyle = skin; ctx.lineWidth = 8;
  ctx.beginPath(); ctx.moveTo(x - 10, g - 88); ctx.lineTo(x - 20, g - 58); ctx.stroke();
  const hx = hand ? hand.x : x + 22;
  const hy = hand ? hand.y : g - 56;
  ctx.beginPath(); ctx.moveTo(x + 12, g - 88); ctx.lineTo(hx, hy); ctx.stroke();
  // cabeça com boné
  ctx.fillStyle = skin;
  ctx.beginPath(); ctx.arc(x + 1, g - 104, 13, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = trim;
  ctx.beginPath(); ctx.arc(x + 1, g - 107, 13.5, Math.PI, Math.PI * 2); ctx.fill();
  ctx.fillRect(x + 8, g - 110, 16, 4);
  ctx.textAlign = 'left';
}

function drawBall(ctx: CanvasRenderingContext2D, s: BasketState) {
  const b = s.ball;
  // sombra no asfalto, menor conforme a bola sobe
  const height = Math.max(0, GROUND_Y - b.y);
  const shadowR = Math.max(5, BALL_R - height * 0.022);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(b.x, GROUND_Y + 6, shadowR, shadowR * 0.32, 0, 0, Math.PI * 2); ctx.fill();

  ctx.save();
  ctx.translate(b.x, b.y);
  const grad = ctx.createRadialGradient(-5, -6, 3, 0, 0, BALL_R + 2);
  grad.addColorStop(0, '#ffb26b');
  grad.addColorStop(0.55, '#f2762e');
  grad.addColorStop(1, '#c94f16');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(0, 0, BALL_R, 0, Math.PI * 2); ctx.fill();
  ctx.clip();
  ctx.rotate(b.spin);
  ctx.strokeStyle = 'rgba(90,35,10,0.85)';
  ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.moveTo(-BALL_R, 0); ctx.lineTo(BALL_R, 0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, -BALL_R); ctx.lineTo(0, BALL_R); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(-BALL_R * 0.95, 0, BALL_R * 0.55, BALL_R, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(BALL_R * 0.95, 0, BALL_R * 0.55, BALL_R, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}

function draw(ctx: CanvasRenderingContext2D, s: BasketState) {
  // céu do entardecer
  const sky = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
  sky.addColorStop(0, '#232a5e');
  sky.addColorStop(0.45, '#7a3b69');
  sky.addColorStop(0.78, '#e76f51');
  sky.addColorStop(1, '#f4a261');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, BASKET_W, BASKET_H);
  ctx.fillStyle = 'rgba(255,214,140,0.9)';
  ctx.beginPath(); ctx.arc(150, 300, 42, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  for (const [cx, cy, w] of [[240, 80, 150], [560, 56, 190], [820, 96, 130], [420, 130, 110]] as const) {
    ctx.beginPath(); ctx.ellipse(cx, cy, w / 2, 13, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx + 24, cy - 10, w / 3, 11, 0, 0, Math.PI * 2); ctx.fill();
  }
  // prédios ao fundo com janelas acesas
  const buildings: [number, number, number][] = [
    [0, 150, 110], [104, 210, 84], [184, 128, 96], [276, 188, 76],
    [348, 142, 104], [448, 216, 80], [524, 160, 92], [612, 200, 78],
    [686, 138, 88], [770, 184, 82], [848, 150, 112],
  ];
  buildings.forEach(([bx, bh, bw], bi) => {
    ctx.fillStyle = bi % 2 ? '#2c2a4e' : '#252244';
    ctx.fillRect(bx, 336 - bh, bw, bh);
    for (let wy = 336 - bh + 14; wy < 322; wy += 22) {
      for (let wx = bx + 10; wx < bx + bw - 10; wx += 18) {
        const lit = ((wx * 7 + wy * 13 + bi * 31) % 5) < 2;
        ctx.fillStyle = lit ? 'rgba(255,205,110,0.85)' : 'rgba(160,170,220,0.25)';
        ctx.fillRect(wx, wy, 8, 11);
      }
    }
  });
  // muro com grafite
  ctx.fillStyle = '#6b4257';
  ctx.fillRect(0, 336, BASKET_W, GROUND_Y - 336);
  ctx.strokeStyle = 'rgba(0,0,0,0.18)';
  ctx.lineWidth = 1;
  for (let y = 352; y < GROUND_Y; y += 16) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(BASKET_W, y); ctx.stroke();
  }
  for (let x = 24; x < BASKET_W; x += 48) {
    ctx.beginPath(); ctx.moveTo(x, 336); ctx.lineTo(x, GROUND_Y); ctx.stroke();
  }
  ctx.save();
  ctx.translate(430, 420);
  ctx.rotate(-0.03);
  ctx.font = '900 64px Oxanium, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(63,208,201,0.5)';
  ctx.fillText('STREET', 3, 3);
  ctx.fillStyle = 'rgba(255,210,63,0.75)';
  ctx.fillText('STREET', 0, 0);
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,93,143,0.65)';
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(96, 398, 34, 0.4, Math.PI * 1.5); ctx.stroke();
  ctx.strokeStyle = 'rgba(120,220,255,0.6)';
  ctx.beginPath(); ctx.arc(700, 392, 26, Math.PI * 0.9, Math.PI * 2.2); ctx.stroke();

  // asfalto da quadra com pintura
  const asphalt = ctx.createLinearGradient(0, GROUND_Y, 0, BASKET_H);
  asphalt.addColorStop(0, '#3d4a63');
  asphalt.addColorStop(1, '#232c40');
  ctx.fillStyle = asphalt;
  ctx.fillRect(0, GROUND_Y, BASKET_W, BASKET_H - GROUND_Y);
  ctx.fillStyle = '#f4a261';
  ctx.fillRect(0, GROUND_Y, BASKET_W, 3);
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 3;
  // garrafão e arco de 3 (perspectiva achatada da vista lateral)
  ctx.beginPath(); ctx.ellipse(RIM.x, GROUND_Y + 34, 150, 26, 0, 0, Math.PI); ctx.stroke();
  ctx.strokeStyle = 'rgba(63,208,201,0.85)';
  ctx.beginPath(); ctx.ellipse(RIM.x, GROUND_Y + 40, 430, 44, 0, 0, Math.PI); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.beginPath(); ctx.ellipse(120, GROUND_Y + 36, 62, 18, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(700, GROUND_Y + 8); ctx.lineTo(700, BASKET_H - 4); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(916, GROUND_Y + 8); ctx.lineTo(916, BASKET_H - 4); ctx.stroke();

  // posições de arremesso marcadas no chão
  const spot = currentSpot(s);
  for (const sp of SPOTS) {
    const active = sp === spot && !s.over;
    ctx.strokeStyle = active ? '#ffd23f' : 'rgba(255,255,255,0.45)';
    ctx.lineWidth = active ? 3.5 : 2;
    ctx.beginPath();
    ctx.ellipse(sp.x, GROUND_Y + 10, active ? 26 + Math.sin(s.time * 5) * 2.5 : 20, 7, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.font = 'bold 13px Oxanium, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = active ? '#ffd23f' : 'rgba(255,255,255,0.65)';
    ctx.fillText(String(sp.points), sp.x, GROUND_Y + 30);
  }
  ctx.textAlign = 'left';

  // poste, tabela, aro e rede
  ctx.fillStyle = '#175e63';
  ctx.fillRect(POLE.x, POLE.y, POLE.w, POLE.h);
  ctx.fillRect(BOARD.x + BOARD.w, BOARD.y + 18, POLE.x - BOARD.x - BOARD.w, 9);
  ctx.fillStyle = '#0f3d42';
  ctx.fillRect(POLE.x - 4, GROUND_Y - 54, POLE.w + 8, 54);
  ctx.fillStyle = 'rgba(240,248,255,0.92)';
  ctx.fillRect(BOARD.x, BOARD.y, BOARD.w, BOARD.h);
  ctx.strokeStyle = '#e76f51';
  ctx.lineWidth = 3;
  ctx.strokeRect(BOARD.x + 1.5, BOARD.y + 1.5, BOARD.w - 3, BOARD.h - 3);
  ctx.strokeRect(BOARD.x - 26, RIM.y - 44, 26, 40);
  // rede (balança quando a cesta cai)
  const sway = Math.sin(s.time * 16) * s.netPulse * 7;
  const netTop = RIM.y + 3;
  const netBottom = RIM.y + 50;
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 1.8;
  for (let i = 0; i <= 6; i++) {
    const tx = RIM.x - RIM.half + (i / 6) * RIM.half * 2;
    const bx = RIM.x - 15 + (i / 6) * 30 + sway;
    ctx.beginPath(); ctx.moveTo(tx, netTop); ctx.lineTo(bx, netBottom); ctx.stroke();
    const tx2 = RIM.x + RIM.half - (i / 6) * RIM.half * 2;
    ctx.beginPath(); ctx.moveTo(tx2, netTop); ctx.lineTo(bx, netBottom); ctx.stroke();
  }
  ctx.beginPath();
  ctx.ellipse(RIM.x + sway, netBottom, 15, 4, 0, 0, Math.PI * 2);
  ctx.stroke();
  // aro por cima da rede
  ctx.strokeStyle = '#ff6b1a';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(RIM.x - RIM.half, RIM.y); ctx.lineTo(RIM.x + RIM.half + 4, RIM.y); ctx.stroke();
  ctx.fillStyle = '#d94f04';
  ctx.beginPath(); ctx.arc(RIM.x - RIM.half, RIM.y, 4.5, 0, Math.PI * 2); ctx.fill();

  // quem espera assiste da lateral; quem arremessa fica na posição
  const playerHand = s.phase === 'mirando'
    ? launchPoint(spot)
    : { x: spot.x + 26, y: GROUND_Y - 128 };
  if (s.turn === 'voce') {
    drawShooter(ctx, 52, '#c0392b', '#ffd23f', '#8d5a3b', null, 'CPU');
    drawShooter(ctx, spot.x, '#0e9594', '#ffd23f', '#c68642', playerHand, '7');
  } else {
    drawShooter(ctx, 52, '#0e9594', '#ffd23f', '#c68642', null, '7');
    drawShooter(ctx, spot.x, '#c0392b', '#ffd23f', '#8d5a3b', playerHand, 'CPU');
  }

  // começo da trajetória enquanto o jogador mira
  if (s.phase === 'mirando' && s.turn === 'voce' && !s.over) {
    previewPoints(s).forEach((p, i, arr) => {
      ctx.globalAlpha = 0.95 - (i / arr.length) * 0.75;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(p.x, p.y, 4.5 - i * 0.22, 0, Math.PI * 2); ctx.fill();
    });
    ctx.globalAlpha = 1;
  }

  drawBall(ctx, s);

  // confete da cesta
  for (const p of s.particles) {
    ctx.globalAlpha = Math.min(1, p.t * 1.6);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - 3, p.y - 2, 6, 4);
  }
  ctx.globalAlpha = 1;

  // recado do arremesso / da vez
  const label = s.messageT > 0 && s.message
    ? s.message
    : s.phase === 'mirando'
      ? (s.turn === 'voce' ? `${spot.label} · vale ${spot.points}` : 'CPU vai arremessar…')
      : '';
  if (label && !s.over) {
    ctx.font = 'bold 26px Oxanium, sans-serif';
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0,0,0,0.65)';
    ctx.shadowBlur = 8;
    ctx.fillStyle = s.messageT > 0 ? '#ffd23f' : '#ffffff';
    ctx.fillText(label.toUpperCase(), BASKET_W / 2, 52);
    ctx.shadowBlur = 0;
    ctx.textAlign = 'left';
  }
}

export default function StreetBasket({ onBack }: { onBack: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const simRef = useRef<BasketState>(createBasket('medio'));
  const dragRef = useRef<{ x: number; y: number; angle: number; power: number } | null>(null);
  const [level, setLevel] = useState<BasketLevel>('medio');
  const [running, setRunning] = useState(false);
  const [started, setStarted] = useState(false);
  const [hud, setHud] = useState<Hud>(() => hudOf(simRef.current));
  const [record, setRecord] = useState(() => {
    try { return Number(window.localStorage.getItem(RECORD_KEY)) || 0; } catch { return 0; }
  });
  const recordRef = useRef(record);
  recordRef.current = record;

  const paint = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== BASKET_W * dpr) {
      canvas.width = BASKET_W * dpr;
      canvas.height = BASKET_H * dpr;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw(ctx, simRef.current);
  }, []);

  const syncHud = useCallback(() => {
    const next = hudOf(simRef.current);
    setHud(prev => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
  }, []);

  useEffect(() => { paint(); }, [paint, hud]);

  useEffect(() => {
    if (!running) return;
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const s = simRef.current;
      stepBasket(s, dt);
      paint();
      syncHud();
      if (s.scores.voce > recordRef.current) {
        recordRef.current = s.scores.voce;
        setRecord(s.scores.voce);
        try { window.localStorage.setItem(RECORD_KEY, String(s.scores.voce)); } catch { /* sem armazenamento */ }
      }
      if (s.over) { setRunning(false); return; }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [running, paint, syncHud]);

  const restart = useCallback((nextLevel: BasketLevel) => {
    simRef.current = createBasket(nextLevel);
    dragRef.current = null;
    setStarted(true);
    setRunning(true);
    syncHud();
    paint();
  }, [paint, syncHud]);

  const start = useCallback(() => {
    if (simRef.current.over) { restart(level); return; }
    setStarted(true);
    setRunning(true);
  }, [level, restart]);

  const tryShoot = useCallback(() => {
    const s = simRef.current;
    if (s.turn !== 'voce') return;
    if (shoot(s)) { syncHud(); paint(); }
  }, [paint, syncHud]);

  const adjustAim = useCallback((dAngle: number, dPower: number) => {
    const s = simRef.current;
    if (s.phase !== 'mirando' || s.turn !== 'voce' || s.over) return;
    setAim(s, s.aim.angleDeg + dAngle, s.aim.power + dPower);
    syncHud();
    paint();
  }, [paint, syncHud]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' && e.key.startsWith('Arrow')) return; // slider nativo
      const step = e.shiftKey ? 5 : 1;
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') { adjustAim(step, 0); e.preventDefault(); }
      else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') { adjustAim(-step, 0); e.preventDefault(); }
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { adjustAim(0, step); e.preventDefault(); }
      else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { adjustAim(0, -step); e.preventDefault(); }
      else if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        if (!started || simRef.current.over) start();
        else if (!running) setRunning(true);
        else tryShoot();
      } else if (e.key === 'p' || e.key === 'P') {
        if (started && !simRef.current.over) setRunning(r => !r);
      } else if (e.key === 'r' || e.key === 'R') {
        restart(level);
      }
    };
    window.addEventListener('keydown', down);
    return () => window.removeEventListener('keydown', down);
  }, [adjustAim, level, restart, running, start, started, tryShoot]);

  const canvasPoint = (e: React.PointerEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * BASKET_W,
      y: ((e.clientY - rect.top) / rect.height) * BASKET_H,
    };
  };

  const canAim = started && running && hud.phase === 'mirando' && hud.turn === 'voce' && !hud.over;
  const suddenDeath = hud.round > SHOTS_EACH;

  return (
    <section className="basket">
      <GameHud title="Street Basket" onBack={onBack}>
        <span className="hud-status">
          Você {hud.voce} × {hud.cpu} CPU
          {' · '}{suddenDeath ? 'Morte súbita' : `Arremesso ${Math.min(hud.round, SHOTS_EACH)}/${SHOTS_EACH}`}
          {record > 0 ? ` · recorde ${record}` : ''}
        </span>
        <LevelSwitch
          levels={LEVELS}
          value={level}
          onChange={next => { setLevel(next); restart(next); }}
        />
        <button type="button" className="hud-btn" onClick={() => (running ? setRunning(false) : start())}
          aria-label={running ? 'Pausar' : 'Jogar'} title={running ? 'Pausar' : 'Jogar'}>
          {running ? <Pause size={18} /> : <Play size={18} />}
        </button>
        <button type="button" className="hud-btn" onClick={() => restart(level)}
          aria-label="Nova partida" title="Nova partida">
          <RotateCcw size={18} />
        </button>
      </GameHud>

      <div className="basket-stage">
        <canvas
          ref={canvasRef}
          className="basket-canvas"
          width={BASKET_W}
          height={BASKET_H}
          aria-label="Quadra de rua do Street Basket: arraste para mirar e solte para arremessar"
          onPointerDown={e => {
            if (!canAim) return;
            const p = canvasPoint(e);
            dragRef.current = { x: p.x, y: p.y, angle: simRef.current.aim.angleDeg, power: simRef.current.aim.power };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={e => {
            const drag = dragRef.current;
            if (!drag || !canAim) return;
            const p = canvasPoint(e);
            const dx = p.x - drag.x;
            const dy = drag.y - p.y; // arrastar para cima mira para cima
            const len = Math.hypot(dx, dy);
            if (len < 8) return;
            const angle = dx > 12 ? (Math.atan2(dy, dx) * 180) / Math.PI : simRef.current.aim.angleDeg;
            setAim(simRef.current, angle, 16 + len * 0.29);
            syncHud();
            paint();
          }}
          onPointerUp={() => {
            const drag = dragRef.current;
            dragRef.current = null;
            if (!drag || !canAim) return;
            const s = simRef.current;
            const moved = Math.abs(s.aim.power - drag.power) > 2 || Math.abs(s.aim.angleDeg - drag.angle) > 2;
            if (moved) tryShoot();
          }}
          onPointerCancel={() => {
            const drag = dragRef.current;
            dragRef.current = null;
            if (drag) { setAim(simRef.current, drag.angle, drag.power); syncHud(); paint(); }
          }}
        />

        {!started && (
          <div className="basket-overlay">
            <b>Street Basket</b>
            <span>Duelo de arremessos: {SHOTS_EACH} para cada um, alternando de posição. De fora do arco vale 3.</span>
            <span>Arraste na quadra e solte para arremessar — ou ajuste ângulo e força.</span>
            <button type="button" className="primary" onClick={start}>
              <Play size={18} fill="currentColor" /> Jogar
            </button>
          </div>
        )}
        {started && !running && !hud.over && (
          <div className="basket-overlay">
            <b>Pausado</b>
            <button type="button" className="primary" onClick={start}>Continuar</button>
          </div>
        )}
        {hud.over && (
          <div className="basket-overlay">
            <b>{hud.winner === 'voce' ? 'Você venceu!' : hud.winner === 'cpu' ? 'A CPU venceu' : 'Empate'}</b>
            <span>Você {hud.voce} × {hud.cpu} CPU · {hud.makes} cestas
              {hud.bestStreak >= 2 ? ` · melhor sequência ${hud.bestStreak}` : ''}</span>
            <span>Recorde: {Math.max(record, hud.voce)} pontos</span>
            <button type="button" className="primary" onClick={() => restart(level)}>Jogar de novo</button>
          </div>
        )}
      </div>

      <div className="basket-controls">
        <label className="basket-control">
          <span>Ângulo {hud.angle}°</span>
          <input
            type="range" min={20} max={80} step={1} value={hud.angle}
            disabled={!canAim} aria-label="Ângulo do arremesso"
            onChange={e => { setAim(simRef.current, Number(e.target.value), simRef.current.aim.power); syncHud(); paint(); }}
          />
        </label>
        <label className="basket-control">
          <span>Força {hud.power}%</span>
          <input
            type="range" min={5} max={100} step={1} value={hud.power}
            disabled={!canAim} aria-label="Força do arremesso"
            onChange={e => { setAim(simRef.current, simRef.current.aim.angleDeg, Number(e.target.value)); syncHud(); paint(); }}
          />
        </label>
        <button type="button" className="primary basket-shoot" disabled={!canAim} onClick={tryShoot}>
          Arremessar
        </button>
        <span className="basket-hint">
          {hud.over ? 'Fim do duelo'
            : hud.turn === 'cpu' ? 'Vez da CPU'
              : hud.phase === 'mirando' ? `${hud.spotLabel} · vale ${hud.spotPoints}`
                : 'Bola no ar…'}
        </span>
      </div>
    </section>
  );
}
