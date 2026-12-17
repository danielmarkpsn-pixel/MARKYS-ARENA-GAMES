import { useCallback, useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import GameHud from './GameHud';
import {
  ALIEN_H, ALIEN_W, INV_H, INV_W, PLAYER_Y, SHIELD_CELL, SHIELD_COLS, SHIELD_ROWS, SHIELD_Y,
  alienPos, createInvaders, shieldX, stepInvaders, type InvadersState,
} from './invadersEngine';

// Aliens desenhados pela casa (pixel art própria, preto/dourado/branco),
// três espécies com dois quadros de marcha.
const SPRITES: Record<number, [string[], string[]]> = {
  0: [[
    '...XX...', '..XXXX..', '.XXXXXX.', 'XX.XX.XX', 'XXXXXXXX', '..X..X..', '.X.XX.X.', 'X......X',
  ], [
    '...XX...', '..XXXX..', '.XXXXXX.', 'XX.XX.XX', 'XXXXXXXX', '.X.XX.X.', 'X......X', '.X....X.',
  ]],
  1: [[
    '.X....X.', '..X..X..', '.XXXXXX.', 'XX.XX.XX', 'XXXXXXXX', 'X.XXXX.X', 'X.X..X.X', '...XX...',
  ], [
    '.X....X.', 'X..XX..X', 'X.XXXX.X', 'XXX..XXX', 'XXXXXXXX', '.XXXXXX.', '..X..X..', '.X....X.',
  ]],
  2: [[
    '..XXXX..', '.XXXXXX.', 'XXXXXXXX', 'XX.XX.XX', 'XXXXXXXX', '..X..X..', '.XX..XX.', 'XX....XX',
  ], [
    '..XXXX..', '.XXXXXX.', 'XXXXXXXX', 'XX.XX.XX', 'XXXXXXXX', '.X.XX.X.', 'XX....XX', '.X....X.',
  ]],
};
const ROW_COLORS = ['#f2d492', '#e7c77f', '#ffffff', '#d9b66d', '#f5f0e1'];
const RECORD_KEY = 'markys-arena-invaders-recorde';

function draw(ctx: CanvasRenderingContext2D, s: InvadersState, stars: { x: number; y: number; r: number }[]) {
  ctx.fillStyle = '#070707';
  ctx.fillRect(0, 0, INV_W, INV_H);
  ctx.fillStyle = '#ffffff55';
  for (const star of stars) ctx.fillRect(star.x, star.y, star.r, star.r);
  ctx.strokeStyle = '#d9b66d33';
  ctx.beginPath(); ctx.moveTo(0, INV_H - 24); ctx.lineTo(INV_W, INV_H - 24); ctx.stroke();

  // nave-mãe
  if (s.mothership) {
    const x = s.mothership.x;
    ctx.fillStyle = '#d9b66d';
    ctx.beginPath(); ctx.ellipse(x, 50, 24, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f2d492';
    ctx.beginPath(); ctx.ellipse(x, 43, 11, 6, 0, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#070707';
    for (const dx of [-14, -5, 4, 13]) ctx.fillRect(x + dx, 48, 3, 3);
  }

  // aliens
  for (const a of s.aliens) {
    if (!a.alive) continue;
    const p = alienPos(s, a);
    const kind = a.row === 0 ? 0 : a.row <= 2 ? 1 : 2;
    const sprite = SPRITES[kind][s.frame];
    const px = ALIEN_W / 8;
    const py = ALIEN_H / 8;
    ctx.fillStyle = ROW_COLORS[a.row];
    sprite.forEach((line, r) => {
      [...line].forEach((ch, c) => {
        if (ch === 'X') ctx.fillRect(p.x + c * px, p.y + r * py, px - 0.4, py - 0.4);
      });
    });
  }

  // escudos
  ctx.fillStyle = '#c9a45c';
  for (let i = 0; i < 4; i++) {
    const sx = shieldX(i);
    for (let r = 0; r < SHIELD_ROWS; r++) {
      for (let c = 0; c < SHIELD_COLS; c++) {
        if (s.shields[i][r * SHIELD_COLS + c]) {
          ctx.fillRect(sx + c * SHIELD_CELL, SHIELD_Y + r * SHIELD_CELL, SHIELD_CELL - 0.3, SHIELD_CELL - 0.3);
        }
      }
    }
  }

  // canhão do jogador (pisca ao renascer e enquanto invulnerável)
  const blinkT = Math.max(s.respawnTimer, s.invulnTimer);
  if (!(blinkT > 0 && Math.floor(blinkT * 8) % 2 === 0)) {
    const x = s.playerX;
    ctx.fillStyle = '#e7c77f';
    ctx.fillRect(x - 2, PLAYER_Y - 16, 4, 10);
    ctx.fillRect(x - 9, PLAYER_Y - 7, 18, 5);
    ctx.beginPath();
    ctx.moveTo(x - 17, PLAYER_Y + 10);
    ctx.lineTo(x - 12, PLAYER_Y - 2);
    ctx.lineTo(x + 12, PLAYER_Y - 2);
    ctx.lineTo(x + 17, PLAYER_Y + 10);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#070707';
    ctx.fillRect(x - 1.5, PLAYER_Y - 14, 3, 6);
  }

  // balas (recortadas no campo, nada sobre a borda inferior)
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, INV_W, INV_H - 24); ctx.clip();
  for (const b of s.bullets) {
    if (b.from === 'player') {
      const trail = ctx.createLinearGradient(b.x, b.y + 26, b.x, b.y - 10);
      trail.addColorStop(0, '#d9b66d00');
      trail.addColorStop(1, '#f2d492cc');
      ctx.fillStyle = trail;
      ctx.fillRect(b.x - 3, b.y - 8, 6, 34);
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = '#f2d492'; ctx.shadowBlur = 9;
      ctx.fillRect(b.x - 2, b.y - 10, 4, 16);
      ctx.shadowBlur = 0;
    } else {
      ctx.beginPath();
      ctx.moveTo(b.x - 2.5, b.y - 6); ctx.lineTo(b.x + 2.5, b.y - 2);
      ctx.lineTo(b.x - 2.5, b.y + 2); ctx.lineTo(b.x + 2.5, b.y + 6);
      ctx.strokeStyle = '#f2d492'; ctx.lineWidth = 2; ctx.stroke();
    }
  }
  ctx.restore();

  // explosões
  for (const burst of s.bursts) {
    const r = 4 + burst.t * 46;
    ctx.strokeStyle = burst.gold ? '#e7c77f' : '#ffffff';
    ctx.globalAlpha = Math.max(0, 1 - burst.t * 2.2);
    ctx.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(burst.x + Math.cos(ang) * r * 0.4, burst.y + Math.sin(ang) * r * 0.4);
      ctx.lineTo(burst.x + Math.cos(ang) * r, burst.y + Math.sin(ang) * r);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}

export default function SpaceInvaders({ onBack }: { onBack: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const simRef = useRef<InvadersState>(createInvaders());
  const keysRef = useRef({ left: false, right: false, fire: false });
  const targetRef = useRef<number | null>(null);
  const [running, setRunning] = useState(false);
  const [started, setStarted] = useState(false);
  const [hud, setHud] = useState({ score: 0, lives: 3, wave: 1, over: false, message: '' });
  const [record, setRecord] = useState(() => {
    try { return Number(window.localStorage.getItem(RECORD_KEY)) || 0; } catch { return 0; }
  });
  const starsRef = useRef(Array.from({ length: 90 }, () => ({
    x: Math.random() * INV_W, y: Math.random() * INV_H, r: Math.random() < 0.2 ? 2 : 1,
  })));

  const paint = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== INV_W * dpr) { canvas.width = INV_W * dpr; canvas.height = INV_H * dpr; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw(ctx, simRef.current, starsRef.current);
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
      stepInvaders(s, {
        move: keysRef.current.left ? -1 : keysRef.current.right ? 1 : 0,
        fire: keysRef.current.fire,
        targetX: targetRef.current,
      }, dt);
      paint();
      setHud(prev => (prev.score === s.score && prev.lives === s.lives && prev.wave === s.wave
        && prev.over === s.over && prev.message === s.message
        ? prev
        : { score: s.score, lives: s.lives, wave: s.wave, over: s.over, message: s.message }));
      if (s.over) {
        setRunning(false);
        setRecord(prev => {
          const next = Math.max(prev, s.score);
          try { window.localStorage.setItem(RECORD_KEY, String(next)); } catch { /* sem armazenamento */ }
          return next;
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
      simRef.current = createInvaders();
      setHud({ score: 0, lives: 3, wave: 1, over: false, message: '' });
      paint();
    }
    setStarted(true);
    setRunning(true);
  }, [paint]);

  const restart = useCallback(() => {
    keysRef.current = { left: false, right: false, fire: false };
    targetRef.current = null;
    simRef.current = createInvaders();
    setHud({ score: 0, lives: 3, wave: 1, over: false, message: '' });
    setStarted(true);
    setRunning(true);
    paint();
  }, [paint]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { keysRef.current.left = true; targetRef.current = null; }
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { keysRef.current.right = true; targetRef.current = null; }
      if (e.key === ' ' || e.key === 'ArrowUp') { keysRef.current.fire = true; e.preventDefault(); }
      if (e.key === 'p' || e.key === 'P') setRunning(r => (started && !simRef.current.over ? !r : r));
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keysRef.current.left = false;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keysRef.current.right = false;
      if (e.key === ' ' || e.key === 'ArrowUp') keysRef.current.fire = false;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
  }, [started]);

  const pointerX = (e: React.PointerEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return ((e.clientX - rect.left) / rect.width) * INV_W;
  };

  return (
    <section className="invaders">
      <GameHud title="Space Invaders" onBack={onBack}>
        <span className="hud-score">{hud.score} <small>pts</small></span>
        <span className="hud-status">{hud.over ? 'Fim de jogo' : hud.message || `Onda ${hud.wave}`}</span>
        <span className="hud-score" aria-label={`${hud.lives} vidas`}>{'▲'.repeat(Math.max(0, hud.lives))}</span>
        <button type="button" className="hud-btn" onClick={() => (running ? setRunning(false) : start())}
          aria-label={running ? 'Pausar' : 'Jogar'} title={running ? 'Pausar' : 'Jogar'}>
          {running ? <Pause size={18} /> : <Play size={18} />}
        </button>
        <button type="button" className="hud-btn" onClick={restart} aria-label="Nova partida" title="Nova partida">
          <RotateCcw size={18} />
        </button>
      </GameHud>
      <div className="invaders-table">
        <canvas
          ref={canvasRef}
          className="invaders-canvas"
          width={INV_W}
          height={INV_H}
          aria-label="Campo de batalha do Space Invaders"
          onPointerDown={e => { targetRef.current = pointerX(e); if (!running) start(); }}
          onPointerMove={e => { if (e.buttons > 0) targetRef.current = pointerX(e); }}
          onPointerUp={() => { targetRef.current = null; }}
        />
        {!started && (
          <button type="button" className="primary invaders-start" onClick={start}>
            <Play size={18} fill="currentColor" /> Defender a Terra
          </button>
        )}
        {started && !running && !hud.over && (
          <div className="invaders-over invaders-paused">
            <b>Pausado</b>
            <button type="button" className="primary" onClick={start}>Continuar</button>
          </div>
        )}
        {hud.over && (
          <div className="invaders-over">
            <b>Fim de jogo</b>
            <span>{hud.score} pontos · recorde {Math.max(record, hud.score)}</span>
            <button type="button" className="primary" onClick={restart}>Jogar de novo</button>
          </div>
        )}
        <div className="invaders-pad">
          <button type="button" className="secondary" aria-label="Mover para a esquerda"
            onPointerDown={() => { keysRef.current.left = true; targetRef.current = null; if (!running) start(); }}
            onPointerUp={() => { keysRef.current.left = false; }} onPointerLeave={() => { keysRef.current.left = false; }}>◀</button>
          <button type="button" className="primary invaders-fire" aria-label="Atirar"
            onPointerDown={() => { keysRef.current.fire = true; if (!running) start(); }}
            onPointerUp={() => { keysRef.current.fire = false; }} onPointerLeave={() => { keysRef.current.fire = false; }}>TIRO</button>
          <button type="button" className="secondary" aria-label="Mover para a direita"
            onPointerDown={() => { keysRef.current.right = true; targetRef.current = null; if (!running) start(); }}
            onPointerUp={() => { keysRef.current.right = false; }} onPointerLeave={() => { keysRef.current.right = false; }}>▶</button>
        </div>
      </div>
    </section>
  );
}
