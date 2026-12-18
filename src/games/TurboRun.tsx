import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Flame, Pause, Play, RotateCcw } from 'lucide-react';
import GameHud from './GameHud';
import {
  CHECKPOINT_M, META_M, TURBO_H, TURBO_W, createTurboRun, curveAt, speedKmh,
  stepTurboRun, totalScore, type TurboState,
} from './racingEngine';
import './racing.css';

// Dentro do jogo é o clássico colorido: pôr do sol, pista viva, carros
// de todas as cores. Preto/dourado fica na capa, no catálogo e na moldura.
const RECORD_KEY = 'markys-arena-turborun-recorde';
const HORIZON = 248;

const CAR_COLORS: [string, string][] = [
  ['#e63946', '#9d1c28'], ['#3fa9f5', '#1d5f96'], ['#ffd23f', '#c79a12'],
  ['#39d353', '#1f7a34'], ['#ff6ec7', '#b83a86'], ['#ff8c1a', '#b35a00'],
  ['#9b5de5', '#5f3396'], ['#f1fa8c', '#a8ad4e'],
];

interface Proj { d: number; center: number; y: number; half: number; p: number }

function projectAll(s: TurboState): Proj[] {
  const pts: Proj[] = [];
  let slope = 0;
  let lateral = 0;
  let prevD = 0;
  for (let i = 0; i <= 66; i++) {
    const d = i * i * 0.085; // perto detalhado, longe comprimido (até ~370 m)
    const dd = d - prevD;
    slope += curveAt(s, s.distance + d) * dd * 0.00036;
    lateral += slope * dd;
    prevD = d;
    const p = 18 / (18 + d);
    const half = 235 * p;
    const bend = Math.max(-200, Math.min(200, lateral * half));
    pts.push({
      d,
      center: TURBO_W / 2 + bend - s.playerX * half * 0.88,
      y: HORIZON + (TURBO_H + 14 - HORIZON) * p,
      half,
      p,
    });
  }
  return pts;
}

function projAt(pts: Proj[], d: number): Proj {
  if (d <= 0) return pts[0];
  for (let i = 1; i < pts.length; i++) {
    if (pts[i].d >= d) {
      const a = pts[i - 1];
      const b = pts[i];
      const t = (d - a.d) / Math.max(0.001, b.d - a.d);
      return {
        d,
        center: a.center + (b.center - a.center) * t,
        y: a.y + (b.y - a.y) * t,
        half: a.half + (b.half - a.half) * t,
        p: a.p + (b.p - a.p) * t,
      };
    }
  }
  return pts[pts.length - 1];
}

function hash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawScenery(ctx: CanvasRenderingContext2D, kind: number, x: number, y: number, h: number) {
  if (h < 6) return;
  if (kind === 0) {
    // palmeira
    ctx.strokeStyle = '#7a4a21';
    ctx.lineWidth = Math.max(1.5, h * 0.07);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + h * 0.08, y - h * 0.6, x + h * 0.22, y - h);
    ctx.stroke();
    ctx.strokeStyle = '#1f9d55';
    ctx.lineWidth = Math.max(1.5, h * 0.06);
    for (let i = 0; i < 6; i++) {
      const ang = Math.PI * (0.05 + i * 0.18);
      ctx.beginPath();
      ctx.moveTo(x + h * 0.22, y - h);
      ctx.quadraticCurveTo(
        x + h * 0.22 + Math.cos(ang) * h * 0.42, y - h - Math.sin(ang) * h * 0.3,
        x + h * 0.22 + Math.cos(ang) * h * 0.62, y - h - Math.sin(ang) * h * 0.08,
      );
      ctx.stroke();
    }
  } else if (kind === 1) {
    // pinheiro
    ctx.fillStyle = '#6b3f1d';
    ctx.fillRect(x - h * 0.05, y - h * 0.22, h * 0.1, h * 0.22);
    ctx.fillStyle = '#14663c';
    for (let i = 0; i < 3; i++) {
      const w = h * (0.62 - i * 0.16);
      const top = y - h * (0.32 + i * 0.26);
      ctx.beginPath();
      ctx.moveTo(x - w / 2, top + h * 0.3);
      ctx.lineTo(x + w / 2, top + h * 0.3);
      ctx.lineTo(x, top - h * 0.12);
      ctx.closePath();
      ctx.fill();
    }
  } else if (kind === 2) {
    // placa da casa
    ctx.fillStyle = '#4a4a55';
    ctx.fillRect(x - h * 0.035, y - h * 0.62, h * 0.07, h * 0.62);
    ctx.fillStyle = '#171106';
    roundRect(ctx, x - h * 0.42, y - h, h * 0.84, h * 0.42, h * 0.05);
    ctx.fill();
    ctx.strokeStyle = '#d9b66d';
    ctx.lineWidth = Math.max(1, h * 0.03);
    ctx.stroke();
    if (h > 34) {
      ctx.fillStyle = '#f3d68b';
      ctx.font = `bold ${Math.round(h * 0.2)}px Oxanium, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('TURBO', x, y - h * 0.72);
      ctx.textAlign = 'left';
    }
  } else {
    // poste de luz
    ctx.strokeStyle = '#33333d';
    ctx.lineWidth = Math.max(1.5, h * 0.05);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - h);
    ctx.lineTo(x + h * 0.3, y - h);
    ctx.stroke();
    ctx.fillStyle = '#ffe9b0';
    ctx.shadowColor = '#ffd23f';
    ctx.shadowBlur = h * 0.18;
    ctx.beginPath();
    ctx.arc(x + h * 0.32, y - h, Math.max(1.5, h * 0.06), 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }
}

function drawCar(
  ctx: CanvasRenderingContext2D, x: number, y: number, w: number,
  colorIdx: number, opts: { player?: boolean; tilt?: number; nitro?: boolean; brake?: boolean; time?: number },
) {
  const [body, dark] = opts.player ? ['#e63946', '#8f1622'] : CAR_COLORS[colorIdx % CAR_COLORS.length];
  const h = w * 0.54;
  ctx.save();
  ctx.translate(x, y);
  if (opts.tilt) ctx.rotate(opts.tilt);
  // sombra
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(0, -h * 0.02, w * 0.54, h * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();
  // chamas do nitro
  if (opts.nitro) {
    const flick = 0.75 + Math.sin((opts.time ?? 0) * 55) * 0.25;
    for (const side of [-1, 1]) {
      const ex = side * w * 0.27;
      const len = h * 0.85 * flick;
      const grad = ctx.createLinearGradient(0, -h * 0.08, 0, -h * 0.08 + len);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.35, '#54d8ff');
      grad.addColorStop(1, 'rgba(40,90,255,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(ex - w * 0.055, -h * 0.08);
      ctx.lineTo(ex + w * 0.055, -h * 0.08);
      ctx.lineTo(ex, -h * 0.08 + len);
      ctx.closePath();
      ctx.fill();
    }
  }
  // rodas
  ctx.fillStyle = '#14141a';
  for (const side of [-1, 1]) {
    roundRect(ctx, side * w * 0.5 - w * 0.075, -h * 0.34, w * 0.15, h * 0.34, w * 0.04);
    ctx.fill();
    ctx.fillStyle = '#3c3c48';
    roundRect(ctx, side * w * 0.5 - w * 0.045, -h * 0.26, w * 0.09, h * 0.18, w * 0.03);
    ctx.fill();
    ctx.fillStyle = '#14141a';
  }
  // aerofólio
  ctx.fillStyle = dark;
  ctx.fillRect(-w * 0.3, -h * 0.98, w * 0.07, h * 0.3);
  ctx.fillRect(w * 0.23, -h * 0.98, w * 0.07, h * 0.3);
  roundRect(ctx, -w * 0.52, -h * 1.12, w * 1.04, h * 0.16, h * 0.06);
  ctx.fillStyle = body;
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.fillRect(-w * 0.52, -h * 1.12, w * 1.04, h * 0.045);
  // cabine / vidro traseiro
  const cabin = ctx.createLinearGradient(0, -h * 1.02, 0, -h * 0.55);
  cabin.addColorStop(0, '#bfe9ff');
  cabin.addColorStop(0.5, '#2c5d8a');
  cabin.addColorStop(1, '#12283f');
  ctx.fillStyle = cabin;
  ctx.beginPath();
  ctx.moveTo(-w * 0.34, -h * 0.58);
  ctx.lineTo(-w * 0.27, -h * 1.0);
  ctx.lineTo(w * 0.27, -h * 1.0);
  ctx.lineTo(w * 0.34, -h * 0.58);
  ctx.closePath();
  ctx.fill();
  // carroceria
  const bodyGrad = ctx.createLinearGradient(0, -h * 0.72, 0, 0);
  bodyGrad.addColorStop(0, body);
  bodyGrad.addColorStop(1, dark);
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(-w * 0.5, -h * 0.06);
  ctx.lineTo(-w * 0.5, -h * 0.42);
  ctx.quadraticCurveTo(-w * 0.5, -h * 0.66, -w * 0.36, -h * 0.7);
  ctx.lineTo(w * 0.36, -h * 0.7);
  ctx.quadraticCurveTo(w * 0.5, -h * 0.66, w * 0.5, -h * 0.42);
  ctx.lineTo(w * 0.5, -h * 0.06);
  ctx.closePath();
  ctx.fill();
  if (opts.player) {
    // faixa de corrida branca
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fillRect(-w * 0.09, -h * 0.7, w * 0.18, h * 0.62);
  }
  // para-choque e escapamentos
  ctx.fillStyle = '#1c1c24';
  roundRect(ctx, -w * 0.5, -h * 0.2, w, h * 0.15, h * 0.05);
  ctx.fill();
  ctx.fillStyle = '#c9ccd6';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(side * w * 0.27, -h * 0.12, w * 0.045, 0, Math.PI * 2);
    ctx.fill();
  }
  // lanternas
  ctx.fillStyle = opts.brake ? '#ff2233' : '#c1121f';
  ctx.shadowColor = '#ff2233';
  ctx.shadowBlur = opts.brake ? w * 0.16 : w * 0.06;
  roundRect(ctx, -w * 0.47, -h * 0.56, w * 0.3, h * 0.11, h * 0.04);
  ctx.fill();
  roundRect(ctx, w * 0.17, -h * 0.56, w * 0.3, h * 0.11, h * 0.04);
  ctx.fill();
  ctx.shadowBlur = 0;
  // placa
  ctx.fillStyle = '#f5f5f0';
  roundRect(ctx, -w * 0.11, -h * 0.4, w * 0.22, h * 0.13, 2);
  ctx.fill();
  ctx.restore();
}

function drawArch(ctx: CanvasRenderingContext2D, proj: Proj, label: string, checkered: boolean) {
  const x1 = proj.center - proj.half * 1.18;
  const x2 = proj.center + proj.half * 1.18;
  const top = proj.y - proj.half * 1.5;
  if (proj.half < 14) return;
  ctx.fillStyle = '#2b2b36';
  ctx.fillRect(x1 - proj.half * 0.05, top, proj.half * 0.1, proj.y - top);
  ctx.fillRect(x2 - proj.half * 0.05, top, proj.half * 0.1, proj.y - top);
  const bh = proj.half * 0.34;
  if (checkered) {
    const cols = 12;
    const cw = (x2 - x1) / cols;
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < 2; j++) {
        ctx.fillStyle = (i + j) % 2 === 0 ? '#111116' : '#ffffff';
        ctx.fillRect(x1 + i * cw, top + j * (bh / 2), cw + 0.5, bh / 2);
      }
    }
  } else {
    ctx.fillStyle = '#171106';
    ctx.fillRect(x1, top, x2 - x1, bh);
    ctx.strokeStyle = '#d9b66d';
    ctx.lineWidth = Math.max(1, proj.half * 0.03);
    ctx.strokeRect(x1, top, x2 - x1, bh);
  }
  if (proj.half > 42) {
    ctx.fillStyle = checkered ? '#ffd23f' : '#f3d68b';
    ctx.font = `bold ${Math.round(proj.half * 0.24)}px Oxanium, sans-serif`;
    ctx.textAlign = 'center';
    ctx.shadowColor = '#000000';
    ctx.shadowBlur = 5;
    ctx.fillText(label, proj.center, top - proj.half * 0.08);
    ctx.shadowBlur = 0;
    ctx.textAlign = 'left';
  }
}

function draw(ctx: CanvasRenderingContext2D, s: TurboState, record: number, bgOffset: number, brake: boolean) {
  // céu de pôr do sol
  const sky = ctx.createLinearGradient(0, 0, 0, HORIZON + 30);
  sky.addColorStop(0, '#2b1055');
  sky.addColorStop(0.45, '#8e2a5c');
  sky.addColorStop(0.78, '#e85d3d');
  sky.addColorStop(1, '#ffb347');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, TURBO_W, TURBO_H);
  // sol retrô
  const sunX = 348 - (bgOffset * 0.12) % 60;
  const sun = ctx.createLinearGradient(0, 128, 0, 238);
  sun.addColorStop(0, '#ffe66d');
  sun.addColorStop(1, '#ff6b35');
  ctx.fillStyle = sun;
  ctx.shadowColor = '#ff9a3d';
  ctx.shadowBlur = 34;
  ctx.beginPath();
  ctx.arc(sunX, 196, 46, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(142,42,92,0.55)';
  for (let i = 0; i < 3; i++) ctx.fillRect(sunX - 48, 212 + i * 11, 96, 3 + i * 1.6);
  // nuvens
  ctx.fillStyle = 'rgba(255,205,190,0.5)';
  for (let i = 0; i < 5; i++) {
    const cx = ((i * 137 + s.time * (3 + i)) % (TURBO_W + 160)) - 80;
    const cy = 44 + i * 30;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 44, 11, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 30, cy + 4, 32, 9, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // montanhas em parallax
  for (const [base, amp, color, factor] of [
    [HORIZON + 4, 66, '#4a2358', 0.35],
    [HORIZON + 8, 42, '#33183f', 0.7],
  ] as const) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, base);
    const off = ((bgOffset * factor) % 120 + 120) % 120;
    for (let x = -120; x <= TURBO_W + 120; x += 60) {
      ctx.lineTo(x - off + 30, base - amp * (0.55 + hash((x / 60) + factor * 40) * 0.7));
      ctx.lineTo(x - off + 60, base);
    }
    ctx.closePath();
    ctx.fill();
  }
  // chão base
  ctx.fillStyle = '#1e6b38';
  ctx.fillRect(0, HORIZON, TURBO_W, TURBO_H - HORIZON);

  const pts = projectAll(s);
  // pista de longe para perto
  for (let i = pts.length - 2; i >= 0; i--) {
    const near = pts[i];
    const far = pts[i + 1];
    const band = Math.floor((s.distance + near.d) / 12) % 2 === 0;
    // grama em faixas que correm
    ctx.fillStyle = band ? '#2e9e4f' : '#278a43';
    ctx.fillRect(0, far.y, TURBO_W, near.y - far.y + 1);
    const poly = (halfScale: number, color: string) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(near.center - near.half * halfScale, near.y);
      ctx.lineTo(near.center + near.half * halfScale, near.y);
      ctx.lineTo(far.center + far.half * halfScale, far.y);
      ctx.lineTo(far.center - far.half * halfScale, far.y);
      ctx.closePath();
      ctx.fill();
    };
    poly(1.14, band ? '#e63946' : '#f5f5f0'); // zebra
    poly(1, band ? '#3d3d47' : '#36363f'); // asfalto
    // linhas de borda
    for (const side of [-1, 1]) {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.moveTo(near.center + side * near.half * 0.94, near.y);
      ctx.lineTo(near.center + side * near.half * 0.985, near.y);
      ctx.lineTo(far.center + side * far.half * 0.985, far.y);
      ctx.lineTo(far.center + side * far.half * 0.94, far.y);
      ctx.closePath();
      ctx.fill();
    }
    // faixas tracejadas
    if (band) {
      for (const lane of [-1 / 3, 1 / 3]) {
        ctx.fillStyle = '#ffd23f';
        ctx.beginPath();
        ctx.moveTo(near.center + lane * near.half - near.half * 0.018, near.y);
        ctx.lineTo(near.center + lane * near.half + near.half * 0.018, near.y);
        ctx.lineTo(far.center + lane * far.half + far.half * 0.018, far.y);
        ctx.lineTo(far.center + lane * far.half - far.half * 0.018, far.y);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  // cenário lateral (longe → perto) e pórticos
  for (let i = pts.length - 2; i >= 0; i--) {
    const pt = pts[i];
    if (pt.d < 10) continue;
    const seg = Math.floor((s.distance + pt.d) / 24);
    if (Math.abs((s.distance + pt.d) - seg * 24) > 7) continue;
    for (const side of [-1, 1]) {
      const hsh = hash(seg * 3.7 + side * 13.1);
      if (hsh < 0.32) continue;
      const kind = Math.floor(hash(seg * 7.3 + side * 5.9) * 4);
      const x = pt.center + side * pt.half * (1.42 + hsh * 0.35);
      drawScenery(ctx, kind, x, pt.y, pt.half * 1.05);
    }
  }
  if (s.nextCheckpoint < META_M) {
    const rel = s.nextCheckpoint - s.distance;
    if (rel > 0 && rel < 360) drawArch(ctx, projAt(pts, rel), 'CHECKPOINT', false);
  }
  const metaRel = META_M - s.distance;
  if (metaRel > 0 && metaRel < 360) drawArch(ctx, projAt(pts, metaRel), 'META', true);

  // carros CPU (longe → perto)
  const visible = s.cars
    .map(car => ({ car, rel: car.dist - s.distance }))
    .filter(v => v.rel > -8 && v.rel < 360)
    .sort((a, b) => b.rel - a.rel);
  for (const { car, rel } of visible) {
    const proj = projAt(pts, Math.max(0, rel));
    const x = proj.center + car.x * proj.half;
    const w = Math.max(6, proj.half * 0.56);
    drawCar(ctx, x, proj.y + w * 0.06, w, car.color, { time: s.time });
  }

  // linhas de velocidade no nitro / alta velocidade
  if (s.nitroActive || s.speed > 56) {
    ctx.strokeStyle = s.nitroActive ? 'rgba(120,225,255,0.55)' : 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 12; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const y = ((i * 97 + s.time * 900) % TURBO_H);
      const x = side < 0 ? 14 + (i % 3) * 16 : TURBO_W - 14 - (i % 3) * 16;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - side * 7, y + 52);
      ctx.stroke();
    }
  }

  // carro do jogador
  const speedRatio = Math.min(1, s.speed / 62);
  const bounce = Math.sin(s.time * 26) * 1.6 * speedRatio
    + (s.offroad && s.speed > 8 ? Math.sin(s.time * 72) * 2.6 : 0)
    + (s.crashTimer > 0 ? Math.sin(s.time * 90) * 4 * s.crashTimer : 0);
  const blink = s.invulnTimer > 0.35 && Math.floor(s.time * 10) % 2 === 0;
  ctx.globalAlpha = blink ? 0.55 : 1;
  drawCar(ctx, TURBO_W / 2, 588 + bounce, 128, 0, {
    player: true,
    tilt: s.steerVisual * 0.05,
    nitro: s.nitroActive,
    brake,
    time: s.time,
  });
  ctx.globalAlpha = 1;

  // ---------- HUD arcade ----------
  ctx.shadowColor = 'rgba(0,0,0,0.75)';
  ctx.shadowBlur = 5;
  ctx.font = 'bold 12px monospace';
  ctx.fillStyle = '#ffd23f';
  ctx.textAlign = 'left';
  ctx.fillText('TEMPO', 14, 22);
  ctx.textAlign = 'center';
  ctx.fillText('PONTOS', TURBO_W / 2, 22);
  ctx.textAlign = 'right';
  ctx.fillText('RECORDE', TURBO_W - 14, 22);
  ctx.font = 'bold 25px monospace';
  const urgente = s.phase === 'correndo' && s.timeLeft < 8;
  ctx.fillStyle = urgente && Math.floor(s.time * 4) % 2 === 0 ? '#ff4757' : '#ffffff';
  ctx.textAlign = 'left';
  ctx.fillText(String(Math.max(0, Math.ceil(s.timeLeft))), 14, 50);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(String(totalScore(s)).padStart(6, '0'), TURBO_W / 2, 50);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffd23f';
  ctx.fillText(String(Math.max(record, totalScore(s))).padStart(6, '0'), TURBO_W - 14, 50);
  ctx.shadowBlur = 0;

  // barra de progresso até a meta, com checkpoints
  const barX = 70;
  const barW = TURBO_W - 140;
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  roundRect(ctx, barX - 4, 60, barW + 8, 13, 6);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  roundRect(ctx, barX, 64, barW, 5, 3);
  ctx.fill();
  ctx.fillStyle = '#39d353';
  roundRect(ctx, barX, 64, barW * Math.min(1, s.distance / META_M), 5, 3);
  ctx.fill();
  ctx.fillStyle = '#ffd23f';
  for (let m = CHECKPOINT_M; m < META_M; m += CHECKPOINT_M) {
    ctx.fillRect(barX + barW * (m / META_M) - 1, 62, 2, 9);
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(barX + barW * Math.min(1, s.distance / META_M), 66.5, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = 'bold 11px monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.shadowColor = 'rgba(0,0,0,0.8)';
  ctx.shadowBlur = 4;
  ctx.fillText(
    `${Math.floor(s.distance)} m / ${META_M} m · ${s.overtakes} ultrapassagens`,
    TURBO_W / 2, 90,
  );
  ctx.shadowBlur = 0;

  // nitro (canto inferior esquerdo)
  ctx.textAlign = 'left';
  ctx.font = 'bold 12px monospace';
  ctx.fillStyle = '#54d8ff';
  ctx.shadowColor = 'rgba(0,0,0,0.8)';
  ctx.shadowBlur = 4;
  ctx.fillText(s.drafting ? 'NITRO · VÁCUO!' : 'NITRO', 14, TURBO_H - 34);
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  roundRect(ctx, 12, TURBO_H - 28, 138, 15, 7);
  ctx.fill();
  const nitroGrad = ctx.createLinearGradient(14, 0, 148, 0);
  nitroGrad.addColorStop(0, '#1d7bff');
  nitroGrad.addColorStop(1, '#54f0ff');
  ctx.fillStyle = nitroGrad;
  if (s.nitro > 1) {
    roundRect(ctx, 14, TURBO_H - 26, 134 * (s.nitro / 100), 11, 5);
    ctx.fill();
  }

  // velocímetro (canto inferior direito)
  ctx.textAlign = 'right';
  ctx.font = 'bold 34px monospace';
  ctx.fillStyle = s.nitroActive ? '#54f0ff' : '#ffffff';
  ctx.shadowColor = 'rgba(0,0,0,0.8)';
  ctx.shadowBlur = 6;
  ctx.fillText(String(speedKmh(s)), TURBO_W - 52, TURBO_H - 16);
  ctx.font = 'bold 12px monospace';
  ctx.fillStyle = '#ffd23f';
  ctx.fillText('km/h', TURBO_W - 14, TURBO_H - 16);
  ctx.shadowBlur = 0;
  ctx.textAlign = 'left';

  // popup de evento e mensagens centrais
  if (s.eventT > 0 && s.phase === 'correndo') {
    ctx.globalAlpha = Math.min(1, s.eventT / 0.5);
    ctx.font = 'bold 21px Oxanium, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = s.eventText.startsWith('Batida') ? '#ff4757' : '#ffd23f';
    ctx.shadowColor = '#000000';
    ctx.shadowBlur = 7;
    ctx.fillText(s.eventText, TURBO_W / 2, 168);
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
  }
  if (s.phase === 'largada') {
    ctx.font = 'bold 84px Oxanium, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23f';
    ctx.shadowColor = '#000000';
    ctx.shadowBlur = 12;
    ctx.fillText(String(Math.max(1, Math.ceil(s.countdown - 0.2))), TURBO_W / 2, 330);
    ctx.shadowBlur = 0;
    ctx.textAlign = 'left';
  } else if (s.messageT > 0 && s.message && !s.over) {
    ctx.font = 'bold 40px Oxanium, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#39d353';
    ctx.shadowColor = '#000000';
    ctx.shadowBlur = 9;
    ctx.fillText(s.message, TURBO_W / 2, 320);
    ctx.shadowBlur = 0;
    ctx.textAlign = 'left';
  }
}

interface Result {
  finished: boolean;
  score: number;
  timeUsed: number;
  overtakes: number;
  nearMisses: number;
  crashes: number;
  distance: number;
}

export default function TurboRun({ onBack }: { onBack: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const simRef = useRef<TurboState>(createTurboRun());
  const keysRef = useRef({ left: false, right: false, throttle: false, brake: false, nitro: false });
  const dragRef = useRef<number | null>(null);
  const bgRef = useRef(0);
  const [running, setRunning] = useState(false);
  const [started, setStarted] = useState(false);
  const [hudInfo, setHudInfo] = useState({ phase: 'largada' as TurboState['phase'], stage: 1 });
  const hudInfoRef = useRef(hudInfo);
  const [result, setResult] = useState<Result | null>(null);
  const [record, setRecord] = useState(() => {
    try { return Number(window.localStorage.getItem(RECORD_KEY)) || 0; } catch { return 0; }
  });
  const recordRef = useRef(record);
  recordRef.current = record;

  const paint = useCallback((dt = 0) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== TURBO_W * dpr) { canvas.width = TURBO_W * dpr; canvas.height = TURBO_H * dpr; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const s = simRef.current;
    bgRef.current += curveAt(s, s.distance) * s.speed * dt * 1.7;
    draw(ctx, s, recordRef.current, bgRef.current, keysRef.current.brake);
  }, []);

  useEffect(() => { paint(); }, [paint]);

  useEffect(() => {
    if (!running) return;
    let raf = 0;
    let last = performance.now();
    let lastSaveSec = -1;
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const s = simRef.current;
      const keys = keysRef.current;
      stepTurboRun(s, {
        steer: keys.left ? -1 : keys.right ? 1 : 0,
        throttle: keys.throttle || dragRef.current !== null,
        brake: keys.brake,
        nitro: keys.nitro,
        targetX: dragRef.current,
      }, dt);
      paint(dt);
      if (hudInfoRef.current.phase !== s.phase || hudInfoRef.current.stage !== s.stage) {
        hudInfoRef.current = { phase: s.phase, stage: s.stage };
        setHudInfo(hudInfoRef.current);
      }
      // recorde salvo durante a corrida (1x por segundo) e no fim
      const score = totalScore(s);
      if (score > recordRef.current && (s.over || Math.floor(s.time) !== lastSaveSec)) {
        lastSaveSec = Math.floor(s.time);
        setRecord(score);
        try { window.localStorage.setItem(RECORD_KEY, String(score)); } catch { /* sem armazenamento */ }
      }
      if (s.over) {
        setRunning(false);
        setResult({
          finished: s.finished,
          score,
          timeUsed: s.timeUsed,
          overtakes: s.overtakes,
          nearMisses: s.nearMisses,
          crashes: s.crashes,
          distance: Math.floor(s.distance),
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
      simRef.current = createTurboRun();
      setResult(null);
      paint();
    }
    setStarted(true);
    setRunning(true);
  }, [paint]);

  const restart = useCallback(() => {
    keysRef.current = { left: false, right: false, throttle: false, brake: false, nitro: false };
    dragRef.current = null;
    simRef.current = createTurboRun();
    setResult(null);
    setStarted(true);
    setRunning(true);
    paint();
  }, [paint]);

  useEffect(() => {
    const setKey = (e: KeyboardEvent, value: boolean) => {
      const k = e.key.toLowerCase();
      if (k === 'arrowleft' || k === 'a') { keysRef.current.left = value; if (value) dragRef.current = null; }
      else if (k === 'arrowright' || k === 'd') { keysRef.current.right = value; if (value) dragRef.current = null; }
      else if (k === 'arrowup' || k === 'w') keysRef.current.throttle = value;
      else if (k === 'arrowdown' || k === 's') keysRef.current.brake = value;
      else if (k === ' ' || k === 'shift') keysRef.current.nitro = value;
      else return false;
      e.preventDefault();
      return true;
    };
    const down = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (setKey(e, true) && !simRef.current.over) start();
      if (e.key.toLowerCase() === 'p') setRunning(r => (started && !simRef.current.over ? !r : r));
      if (e.key === 'Enter' && !running) (simRef.current.over ? restart : start)();
    };
    const up = (e: KeyboardEvent) => { setKey(e, false); };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [started, running, start, restart]);

  const pointerTargetX = (e: React.PointerEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    const ratio = (e.clientX - rect.left) / rect.width;
    return Math.max(-1.3, Math.min(1.3, (ratio - 0.5) * 2.4));
  };

  const padButton = (key: keyof typeof keysRef.current) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      keysRef.current[key] = true;
      if (!running && !simRef.current.over) start();
    },
    onPointerUp: () => { keysRef.current[key] = false; },
    onPointerLeave: () => { keysRef.current[key] = false; },
    onPointerCancel: () => { keysRef.current[key] = false; },
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });

  const status = result
    ? (result.finished ? 'Você venceu!' : 'Tempo esgotado')
    : hudInfo.phase === 'largada' && started
      ? 'Prepare-se…'
      : `Trecho ${hudInfo.stage} de 4`;

  return (
    <section className="turbo">
      <GameHud title="Turbo Run" onBack={onBack}>
        <span className="hud-status">{status}</span>
        <button type="button" className="hud-btn" onClick={() => (running ? setRunning(false) : start())}
          aria-label={running ? 'Pausar' : 'Jogar'} title={running ? 'Pausar' : 'Jogar'}>
          {running ? <Pause size={18} /> : <Play size={18} />}
        </button>
        <button type="button" className="hud-btn" onClick={restart} aria-label="Nova corrida" title="Nova corrida">
          <RotateCcw size={18} />
        </button>
      </GameHud>
      <div className="turbo-stage">
        <canvas
          ref={canvasRef}
          className="turbo-canvas"
          width={TURBO_W}
          height={TURBO_H}
          aria-label="Pista do Turbo Run"
          onPointerDown={e => {
            e.currentTarget.setPointerCapture(e.pointerId);
            dragRef.current = pointerTargetX(e);
            if (!running && !simRef.current.over) start();
          }}
          onPointerMove={e => { if (e.buttons > 0 && dragRef.current !== null) dragRef.current = pointerTargetX(e); }}
          onPointerUp={() => { dragRef.current = null; }}
          onPointerCancel={() => { dragRef.current = null; }}
        />
        {!started && (
          <button type="button" className="primary turbo-start" onClick={start}>
            <Play size={18} fill="currentColor" /> Largar
          </button>
        )}
        {started && !running && !result && (
          <div className="turbo-over">
            <b>Pausado</b>
            <button type="button" className="primary" onClick={start}>Continuar</button>
          </div>
        )}
        {result && (
          <div className="turbo-over">
            <b>{result.finished ? 'Você venceu a corrida!' : 'O tempo acabou!'}</b>
            <span className="turbo-result-score">
              {result.score} pontos · recorde {Math.max(record, result.score)}
            </span>
            <span className="turbo-result-stats">
              {result.distance} m em {result.timeUsed.toFixed(1).replace('.', ',')}s ·{' '}
              {result.overtakes} ultrapassagens · {result.nearMisses} quase-batidas ·{' '}
              {result.crashes} {result.crashes === 1 ? 'batida' : 'batidas'}
            </span>
            <button type="button" className="primary" onClick={restart}>Correr de novo</button>
          </div>
        )}
        <div className="turbo-pad">
          <div className="turbo-pad-group">
            <button type="button" className="secondary turbo-pad-btn" aria-label="Virar para a esquerda" {...padButton('left')}>
              <ChevronLeft size={26} />
            </button>
            <button type="button" className="secondary turbo-pad-btn" aria-label="Virar para a direita" {...padButton('right')}>
              <ChevronRight size={26} />
            </button>
          </div>
          <div className="turbo-pad-group">
            <button type="button" className="secondary turbo-pad-btn turbo-brake" aria-label="Frear" {...padButton('brake')}>
              FREIO
            </button>
            <button type="button" className="secondary turbo-pad-btn turbo-nitro" aria-label="Nitro" {...padButton('nitro')}>
              <Flame size={20} /> NITRO
            </button>
            <button type="button" className="primary turbo-pad-btn turbo-gas" aria-label="Acelerar" {...padButton('throttle')}>
              ACELERA
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
