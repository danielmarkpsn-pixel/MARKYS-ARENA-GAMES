import { useCallback, useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import GameHud from './GameHud';
import {
  GAL_H, GAL_W, PLAYER_Y, createGalaga, stepGalaga, type GalagaState, type Species,
} from './galagaEngine';

// Dentro do jogo é o clássico colorido: nebulosa azul, enxame vivo,
// tiros laranja. Preto/dourado fica na capa, no catálogo e na moldura.
// Sprites pixel-art próprios da casa, três espécies com dois quadros.
const SPRITES: Record<Species, [string[], string[]]> = {
  abelha: [[
    '..Y....Y..',
    '.YY....YY.',
    '.GGGGGGGG.',
    'GGWGGGGWGG',
    'GGGGGGGGGG',
    '.GGRGGRGG.',
    '..G.GG.G..',
    '.G..GG..G.',
  ], [
    '..Y....Y..',
    'Y.YY..YY.Y',
    '.GGGGGGGG.',
    'GGWGGGGWGG',
    'GGGGGGGGGG',
    '.GGRGGRGG.',
    '.G..GG..G.',
    'G...GG...G',
  ]],
  borboleta: [[
    'BB......BB',
    'BBB....BBB',
    'BPPBBBBPPB',
    '.BPPWWPPB.',
    '..BBBBBB..',
    '.PPBBBBPP.',
    'PP.BBBB.PP',
    '....BB....',
  ], [
    '.BB....BB.',
    'BBBB..BBBB',
    'BPPBBBBPPB',
    '.BPPWWPPB.',
    '..BBBBBB..',
    '..PBBBBP..',
    '.PP.BB.PP.',
    '....BB....',
  ]],
  chefao: [[
    'G..GGGG..G',
    'GG.GGGG.GG',
    '.GGGGGGGG.',
    'GWWGGGWWG.',
    'GGPPPPPPGG',
    '.GPRPPRPG.',
    '..GGGGGG..',
    '.G.G..G.G.',
    'G...GG...G',
  ], [
    'G..GGGG..G',
    '.GGGGGGGG.',
    'GGGGGGGGGG',
    'GWWGGGWWG.',
    'GGPPPPPPGG',
    '.GPRPPRPG.',
    '.GGGGGGGG.',
    'G..G..G..G',
    '....GG....',
  ]],
};
const PALETTE: Record<string, string> = {
  G: '#39d353', Y: '#ffd23f', W: '#ffffff', R: '#ff4757', B: '#3fa9f5', P: '#ff6ec7',
};
const SHIP = [
  '.....WW.....',
  '.....WW.....',
  '....WRRW....',
  '....WRRW....',
  '...WWRRWW...',
  '..BWWRRWWB..',
  '.BBWWRRWWBB.',
  'BBBWWRRWWBBB',
  'BB.WWRRWW.BB',
  '....W..W....',
];
const RECORD_KEY = 'markys-arena-galaga-recorde';

function drawSprite(ctx: CanvasRenderingContext2D, rows: string[], x: number, y: number, size: number, angle: number, palette = PALETTE) {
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

function draw(ctx: CanvasRenderingContext2D, s: GalagaState, stars: Star[], record: number, frame: number) {
  // espaço profundo com nebulosa azul/roxa sutil
  const bg = ctx.createLinearGradient(0, 0, 0, GAL_H);
  bg.addColorStop(0, '#050914');
  bg.addColorStop(0.55, '#0a1230');
  bg.addColorStop(1, '#060a1c');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, GAL_W, GAL_H);
  const nebula: [number, number, number, string][] = [
    [110, 150, 190, 'rgba(46,90,200,0.20)'],
    [380, 300, 220, 'rgba(96,52,180,0.16)'],
    [180, 500, 200, 'rgba(24,120,170,0.14)'],
    [400, 90, 130, 'rgba(200,60,140,0.08)'],
  ];
  for (const [x, y, r, color] of nebula) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (const star of stars) {
    ctx.fillStyle = star.color;
    ctx.fillRect(star.x, star.y, star.r, star.r * (star.speed > 90 ? 2.4 : 1));
  }

  // HUD arcade no topo, como a referência
  ctx.font = 'bold 13px monospace';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ff4757';
  ctx.fillText('PONTOS', 14, 22);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(String(s.score).padStart(6, '0'), 14, 40);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff4757';
  ctx.fillText('RECORDE', GAL_W / 2, 22);
  ctx.fillStyle = '#ffd23f';
  ctx.fillText(String(Math.max(record, s.score)).padStart(6, '0'), GAL_W / 2, 40);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ff4757';
  ctx.fillText('FASE', GAL_W - 14, 22);
  ctx.fillStyle = '#39d353';
  ctx.fillText(String(s.stage).padStart(2, '0'), GAL_W - 14, 40);
  ctx.textAlign = 'left';

  // raio trator do chefão
  for (const e of s.enemies) {
    if (e.state !== 'capturando' || (e.beamPhase !== 'raio' && e.beamPhase !== 'subindo')) continue;
    const open = e.beamPhase === 'subindo' ? 1 : Math.min(1, e.beamT / 0.7);
    const topW = 16 * open;
    const botW = 52 * open;
    const grad = ctx.createLinearGradient(0, e.y, 0, PLAYER_Y + 16);
    grad.addColorStop(0, 'rgba(120,220,255,0.55)');
    grad.addColorStop(1, 'rgba(120,220,255,0.10)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(e.x - topW, e.y + 14);
    ctx.lineTo(e.x + topW, e.y + 14);
    ctx.lineTo(e.x + botW, PLAYER_Y + 18);
    ctx.lineTo(e.x - botW, PLAYER_Y + 18);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(180,240,255,0.7)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      const t = ((s.time * 1.4 + i / 4) % 1);
      const y = e.y + 20 + t * (PLAYER_Y - e.y - 6);
      const w = topW + (botW - topW) * t;
      ctx.beginPath();
      ctx.ellipse(e.x, y, w, 5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // inimigos (chefão ferido muda de cor)
  for (const e of s.enemies) {
    if (e.state === 'morto' || e.state === 'espera') continue;
    const size = e.species === 'chefao' ? 40 : 32;
    const palette = e.species === 'chefao' && e.hp === 1
      ? { ...PALETTE, G: '#3fa9f5', P: '#ffd23f' }
      : PALETTE;
    drawSprite(ctx, SPRITES[e.species][frame], e.x, e.y, size, e.angle + Math.PI / 2, palette);
    if (e.capturedShip) {
      drawSprite(ctx, SHIP, e.x + 30, e.y, 24, Math.PI, PALETTE);
    }
  }

  // nave do jogador (pisca ao renascer/invulnerável)
  const blink = Math.max(s.respawnTimer, s.invulnTimer);
  if (!s.captured && !(blink > 0 && Math.floor(blink * 8) % 2 === 0)) {
    const offsets = s.dual ? [-16, 16] : [0];
    for (const off of offsets) {
      drawSprite(ctx, SHIP, s.playerX + off, PLAYER_Y, 34, 0);
      // chama do motor
      const flicker = 8 + Math.sin(s.time * 40 + off) * 3;
      const flame = ctx.createLinearGradient(0, PLAYER_Y + 14, 0, PLAYER_Y + 14 + flicker + 8);
      flame.addColorStop(0, '#ffd23f');
      flame.addColorStop(1, 'rgba(255,110,40,0)');
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.moveTo(s.playerX + off - 4, PLAYER_Y + 14);
      ctx.lineTo(s.playerX + off + 4, PLAYER_Y + 14);
      ctx.lineTo(s.playerX + off, PLAYER_Y + 14 + flicker + 8);
      ctx.closePath();
      ctx.fill();
    }
  }
  // nave capturada subindo em espiral
  if (s.captured) {
    drawSprite(ctx, SHIP, s.captured.x, s.captured.y, 34, s.captured.t * 9);
  }
  // nave resgatada descendo para acoplar
  if (s.rescue) {
    drawSprite(ctx, SHIP, s.rescue.x, s.rescue.y, 34, Math.sin(s.time * 6) * 0.2);
  }

  // tiros: jogador branco/amarelo, inimigo laranja como na referência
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
      ctx.fillStyle = '#ffd23f';
      ctx.fillRect(b.x - 1, b.y - 3, 2, 6);
      ctx.shadowBlur = 0;
    }
  }

  // explosões coloridas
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

  // vidas no canto inferior, estilo arcade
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

export default function Galaga({ onBack }: { onBack: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const simRef = useRef<GalagaState>(createGalaga());
  const keysRef = useRef({ left: false, right: false, fire: false });
  const targetRef = useRef<number | null>(null);
  const [running, setRunning] = useState(false);
  const [started, setStarted] = useState(false);
  const [hud, setHud] = useState({ score: 0, lives: 3, stage: 1, over: false, message: '' });
  const [record, setRecord] = useState(() => {
    try { return Number(window.localStorage.getItem(RECORD_KEY)) || 0; } catch { return 0; }
  });
  const recordRef = useRef(record);
  recordRef.current = record;
  const starsRef = useRef<Star[]>(Array.from({ length: 150 }, () => ({
    x: Math.random() * GAL_W,
    y: Math.random() * GAL_H,
    r: Math.random() < 0.15 ? 2 : 1,
    speed: 26 + Math.random() * 110,
    color: ['#ffffff', '#cfe6ff', '#ffe9b0', '#ffc7e3'][Math.floor(Math.random() * 4)],
  })));

  const paint = useCallback((dt = 0) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== GAL_W * dpr) { canvas.width = GAL_W * dpr; canvas.height = GAL_H * dpr; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const star of starsRef.current) {
      star.y += star.speed * dt;
      if (star.y > GAL_H) { star.y = -2; star.x = Math.random() * GAL_W; }
    }
    const frame = Math.floor(simRef.current.time * 4) % 2;
    draw(ctx, simRef.current, starsRef.current, recordRef.current, frame);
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
      stepGalaga(s, {
        move: keysRef.current.left ? -1 : keysRef.current.right ? 1 : 0,
        fire: keysRef.current.fire,
        targetX: targetRef.current,
      }, dt);
      paint(dt);
      setHud(prev => (prev.score === s.score && prev.lives === s.lives && prev.stage === s.stage
        && prev.over === s.over && prev.message === (s.messageT > 0 ? s.message : '')
        ? prev
        : { score: s.score, lives: s.lives, stage: s.stage, over: s.over, message: s.messageT > 0 ? s.message : '' }));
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
      simRef.current = createGalaga();
      setHud({ score: 0, lives: 3, stage: 1, over: false, message: '' });
      paint();
    }
    setStarted(true);
    setRunning(true);
  }, [paint]);

  const restart = useCallback(() => {
    keysRef.current = { left: false, right: false, fire: false };
    targetRef.current = null;
    simRef.current = createGalaga();
    setHud({ score: 0, lives: 3, stage: 1, over: false, message: '' });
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
    return ((e.clientX - rect.left) / rect.width) * GAL_W;
  };

  return (
    <section className="galaga">
      <GameHud title="Galaga" onBack={onBack}>
        <span className="hud-status">{hud.over ? 'Fim de jogo' : hud.message || `Fase ${hud.stage}`}</span>
        <button type="button" className="hud-btn" onClick={() => (running ? setRunning(false) : start())}
          aria-label={running ? 'Pausar' : 'Jogar'} title={running ? 'Pausar' : 'Jogar'}>
          {running ? <Pause size={18} /> : <Play size={18} />}
        </button>
        <button type="button" className="hud-btn" onClick={restart} aria-label="Nova partida" title="Nova partida">
          <RotateCcw size={18} />
        </button>
      </GameHud>
      <div className="galaga-table">
        <canvas
          ref={canvasRef}
          className="galaga-canvas"
          width={GAL_W}
          height={GAL_H}
          aria-label="Campo espacial do Galaga"
          onPointerDown={e => { targetRef.current = pointerX(e); keysRef.current.fire = true; if (!running) start(); }}
          onPointerMove={e => { if (e.buttons > 0) targetRef.current = pointerX(e); }}
          onPointerUp={() => { targetRef.current = null; keysRef.current.fire = false; }}
          onPointerLeave={() => { targetRef.current = null; keysRef.current.fire = false; }}
        />
        {!started && (
          <button type="button" className="primary galaga-start" onClick={start}>
            <Play size={18} fill="currentColor" /> Decolar
          </button>
        )}
        {started && !running && !hud.over && (
          <div className="galaga-over galaga-paused">
            <b>Pausado</b>
            <button type="button" className="primary" onClick={start}>Continuar</button>
          </div>
        )}
        {hud.over && (
          <div className="galaga-over">
            <b>Fim de jogo</b>
            <span>{hud.score} pontos · recorde {Math.max(record, hud.score)}</span>
            <button type="button" className="primary" onClick={restart}>Jogar de novo</button>
          </div>
        )}
        <div className="galaga-pad">
          <button type="button" className="secondary" aria-label="Mover para a esquerda"
            onPointerDown={() => { keysRef.current.left = true; targetRef.current = null; if (!running) start(); }}
            onPointerUp={() => { keysRef.current.left = false; }} onPointerLeave={() => { keysRef.current.left = false; }}>◀</button>
          <button type="button" className="primary galaga-fire" aria-label="Atirar"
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
