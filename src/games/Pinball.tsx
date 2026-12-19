import { useCallback, useEffect, useRef, useState } from 'react';
import { Layers, Pause, Play, RotateCcw, Target, Volume2, VolumeX, Zap } from 'lucide-react';
import GameHud from './GameHud';
import {
  BALL_R, COMBO_WINDOW, LANE_X, LOCKS_FOR_MULTIBALL, PINBALL_TABLES, PIN_H, PIN_W, PLUNGER_Y,
  LANE_GATE, POSTS, RAMP_MOUTH, SAUCER, SKILL_ZONE, TILT_LIMIT, WALLS,
  createPinball, flipperTip, missionInfo, pinballTable, rampPoint, stepPinball,
  type Ball, type PinballEvent, type PinballState, type PinballTableDef,
  type PinballTableId, type WallKind,
} from './pinballEngine';
import './pinball.css';

// Dentro do jogo é o fliperama clássico colorido: três mesas selecionáveis
// (Neon azul-noite/magenta, Galáxia roxo/turquesa e Ouro preto/dourado
// premium), cada uma com paleta, letras e posição de itens próprias — o
// layout vem do motor, a identidade visual mora aqui. Partículas e som
// sintetizado (WebAudio, sem assets); o tom do som muda por mesa.
const RECORD_KEY = 'markys-arena-pinball-recorde';
const SOUND_KEY = 'markys-arena-pinball-som';
const TABLE_KEY = 'markys-arena-pinball-mesa';
const CENTER_X = 194;

interface TableTheme {
  pitch: number; // tom do sintetizador nesta mesa
  swatch: string; // gradiente do botão seletor
  bg: [string, string, string];
  nebula: [string, string, string, string];
  starA: string; starB: string; dot: string;
  emblem: string; emblemSub: string;
  laneTint: string; laneArrow: string;
  ramp: [string, string, string]; rampRail: string; rampLight: string; rampMouth: string;
  wall: Record<WallKind, string>;
  gate: string; post: string; postCore: string;
  saucerRing: string; saucerLabel: string; coreRgb: string;
  cardBg: string; cardBorder: string; cardText: string;
  chase: [string, string, string];
  bumpers: [string, string, string];
  mini: string; drop: string; spinner: string; lane: string;
  rolloverLit: string; rolloverText: string;
  targetLit: string; targetOff: string; targetEdge: string;
  sling: [string, string]; slingFlash: [string, string]; slingEdge: string;
  flipper: [string, string, string]; flipperGlow: string;
  accent: string; accent2: string;
  messageBorder: string; messageText: string;
  ballColors: string[];
}

const THEMES: Record<PinballTableId, TableTheme> = {
  neon: {
    pitch: 1,
    swatch: 'linear-gradient(135deg,#111a42,#ff2e88 55%,#22d3ee)',
    bg: ['#1b1440', '#111a42', '#090e28'],
    nebula: ['rgba(255,46,136,0.16)', 'rgba(34,211,238,0.13)', 'rgba(124,58,237,0.20)', 'rgba(250,204,21,0.07)'],
    starA: '#f9a8d4', starB: '#bae6fd', dot: 'rgba(125,211,252,0.10)',
    emblem: 'rgba(34,211,238,0.20)', emblemSub: 'rgba(249,168,212,0.30)',
    laneTint: 'rgba(255,46,136,0.08)', laneArrow: 'rgba(249,168,212,0.35)',
    ramp: ['rgba(124,58,237,0.16)', 'rgba(124,58,237,0.26)', 'rgba(76,29,149,0.34)'],
    rampRail: 'rgba(196,181,253,0.8)', rampLight: 'rgba(165,243,252,0.75)', rampMouth: '#c4b5fd',
    wall: { parede: '#22d3ee', guia: '#22d3ee', divisoria: '#ff2e88', trilho: '#a78bfa', placa: '#94a3b8' },
    gate: '#f9a8d4', post: '#22d3ee', postCore: '#0e7490',
    saucerRing: 'rgba(34,211,238,0.65)', saucerLabel: 'rgba(165,243,252,0.55)', coreRgb: '34,211,238',
    cardBg: 'rgba(9,12,32,0.82)', cardBorder: 'rgba(217,182,109,0.5)', cardText: 'rgba(224,242,254,0.78)',
    chase: ['#22d3ee', '#ff2e88', '#facc15'],
    bumpers: ['#ff2e88', '#22d3ee', '#facc15'],
    mini: '#4ade80', drop: '#22c55e', spinner: '#facc15', lane: '#facc15',
    rolloverLit: '#facc15', rolloverText: '#422006',
    targetLit: '#22c55e', targetOff: '#7f1d2d', targetEdge: '#f87171',
    sling: ['rgba(124,58,237,0.55)', 'rgba(76,29,149,0.55)'],
    slingFlash: ['rgba(255,46,136,0.9)', 'rgba(249,115,22,0.85)'], slingEdge: '#c4b5fd',
    flipper: ['#fb923c', '#f97316', '#ef4444'], flipperGlow: '#f97316',
    accent: '#22d3ee', accent2: '#ff2e88',
    messageBorder: 'rgba(250,204,21,0.8)', messageText: '#fde68a',
    ballColors: ['#7dd3fc', '#f472b6', '#facc15', '#4ade80'],
  },
  galaxia: {
    pitch: 0.88,
    swatch: 'linear-gradient(135deg,#2e1065,#8b5cf6 55%,#2dd4bf)',
    bg: ['#1d0b3d', '#140a33', '#070418'],
    nebula: ['rgba(139,92,246,0.20)', 'rgba(45,212,191,0.13)', 'rgba(232,121,249,0.16)', 'rgba(99,102,241,0.12)'],
    starA: '#5eead4', starB: '#ddd6fe', dot: 'rgba(167,139,250,0.12)',
    emblem: 'rgba(167,139,250,0.26)', emblemSub: 'rgba(94,234,212,0.38)',
    laneTint: 'rgba(139,92,246,0.10)', laneArrow: 'rgba(196,181,253,0.42)',
    ramp: ['rgba(45,212,191,0.14)', 'rgba(45,212,191,0.24)', 'rgba(19,78,74,0.36)'],
    rampRail: 'rgba(153,246,228,0.8)', rampLight: 'rgba(94,234,212,0.8)', rampMouth: '#5eead4',
    wall: { parede: '#8b5cf6', guia: '#2dd4bf', divisoria: '#e879f9', trilho: '#a78bfa', placa: '#94a3b8' },
    gate: '#f0abfc', post: '#8b5cf6', postCore: '#4c1d95',
    saucerRing: 'rgba(167,139,250,0.7)', saucerLabel: 'rgba(221,214,254,0.6)', coreRgb: '167,139,250',
    cardBg: 'rgba(18,8,40,0.85)', cardBorder: 'rgba(167,139,250,0.55)', cardText: 'rgba(237,233,254,0.8)',
    chase: ['#8b5cf6', '#2dd4bf', '#e879f9'],
    bumpers: ['#8b5cf6', '#2dd4bf', '#e879f9'],
    mini: '#facc15', drop: '#2dd4bf', spinner: '#e879f9', lane: '#facc15',
    rolloverLit: '#a78bfa', rolloverText: '#2e1065',
    targetLit: '#2dd4bf', targetOff: '#581c87', targetEdge: '#e879f9',
    sling: ['rgba(139,92,246,0.55)', 'rgba(19,78,74,0.6)'],
    slingFlash: ['rgba(232,121,249,0.9)', 'rgba(45,212,191,0.9)'], slingEdge: '#c4b5fd',
    flipper: ['#5eead4', '#14b8a6', '#8b5cf6'], flipperGlow: '#2dd4bf',
    accent: '#a78bfa', accent2: '#2dd4bf',
    messageBorder: 'rgba(167,139,250,0.85)', messageText: '#ddd6fe',
    ballColors: ['#a78bfa', '#5eead4', '#f0abfc', '#facc15'],
  },
  ouro: {
    pitch: 1.12,
    swatch: 'linear-gradient(135deg,#171106,#b45309 55%,#facc15)',
    bg: ['#241a08', '#171106', '#0a0703'],
    nebula: ['rgba(217,182,109,0.14)', 'rgba(180,83,9,0.16)', 'rgba(250,204,21,0.10)', 'rgba(255,247,237,0.06)'],
    starA: '#fde68a', starB: '#fff7ed', dot: 'rgba(217,182,109,0.12)',
    emblem: 'rgba(217,182,109,0.30)', emblemSub: 'rgba(253,230,138,0.38)',
    laneTint: 'rgba(217,182,109,0.08)', laneArrow: 'rgba(217,182,109,0.45)',
    ramp: ['rgba(180,83,9,0.18)', 'rgba(217,182,109,0.24)', 'rgba(69,26,3,0.4)'],
    rampRail: 'rgba(253,230,138,0.8)', rampLight: 'rgba(251,191,36,0.8)', rampMouth: '#fcd34d',
    wall: { parede: '#d9b66d', guia: '#b45309', divisoria: '#f59e0b', trilho: '#facc15', placa: '#a8a29e' },
    gate: '#fcd34d', post: '#facc15', postCore: '#713f12',
    saucerRing: 'rgba(217,182,109,0.75)', saucerLabel: 'rgba(253,230,138,0.6)', coreRgb: '250,204,21',
    cardBg: 'rgba(20,14,4,0.88)', cardBorder: 'rgba(217,182,109,0.65)', cardText: 'rgba(254,243,199,0.82)',
    chase: ['#facc15', '#d97706', '#fff7ed'],
    bumpers: ['#f59e0b', '#facc15', '#b45309'],
    mini: '#fff7ed', drop: '#facc15', spinner: '#f59e0b', lane: '#fde68a',
    rolloverLit: '#facc15', rolloverText: '#422006',
    targetLit: '#f59e0b', targetOff: '#451a03', targetEdge: '#fcd34d',
    sling: ['rgba(180,83,9,0.6)', 'rgba(69,26,3,0.65)'],
    slingFlash: ['rgba(250,204,21,0.95)', 'rgba(249,115,22,0.9)'], slingEdge: '#fcd34d',
    flipper: ['#fcd34d', '#f59e0b', '#b45309'], flipperGlow: '#f59e0b',
    accent: '#facc15', accent2: '#d97706',
    messageBorder: 'rgba(217,182,109,0.9)', messageText: '#fde68a',
    ballColors: ['#facc15', '#f59e0b', '#fff7ed', '#fb923c'],
  },
};

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// pseudo-aleatório determinístico pra arte estática (estrelas etc.)
function seeded(i: number) {
  const v = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
}

/* ------------------------------------------------------------------ som -- */
// Sintetizador simples: osciladores + ruído filtrado, sem nenhum arquivo.
interface ToneOpts {
  freq: number; freqEnd?: number; dur: number; type?: OscillatorType;
  vol?: number; delay?: number;
}
class PinballSound {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  muted = false;
  pitch = 1; // tom da mesa atual (Galáxia grave, Ouro agudo)

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    try {
      const AC = window.AudioContext
        || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -18;
      comp.connect(this.ctx.destination);
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(comp);
      const len = this.ctx.sampleRate;
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    } catch { /* sem áudio, o jogo segue mudo */ }
  }

  private tone({ freq, freqEnd, dur, type = 'sine', vol = 0.2, delay = 0 }: ToneOpts) {
    if (!this.ctx || !this.master || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq * this.pitch, t0);
    if (freqEnd) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd * this.pitch), t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  private noise(dur: number, vol: number, filterFreq: number, delay = 0, sweepTo?: number) {
    if (!this.ctx || !this.master || !this.noiseBuffer || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, t0);
    if (sweepTo) filter.frequency.exponentialRampToValueAtTime(sweepTo, t0 + dur);
    filter.Q.value = 0.9;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  private arp(notes: number[], step: number, type: OscillatorType = 'triangle', vol = 0.22) {
    notes.forEach((freq, i) => this.tone({ freq, dur: step * 2.4, type, vol, delay: i * step }));
  }

  play(event: PinballEvent) {
    if (!this.ctx || this.muted) return;
    const comboPitch = 1 + Math.min(12, event.amount) * 0.045;
    switch (event.type) {
      case 'flipper':
        this.noise(0.05, 0.16, 900);
        this.tone({ freq: 180, freqEnd: 90, dur: 0.06, type: 'square', vol: 0.1 });
        break;
      case 'bumper':
        this.tone({ freq: 520 * comboPitch, freqEnd: 980 * comboPitch, dur: 0.12, type: 'square', vol: 0.14 });
        this.noise(0.06, 0.1, 2600);
        break;
      case 'minibumper':
        this.tone({ freq: 760 * comboPitch, freqEnd: 1280 * comboPitch, dur: 0.1, type: 'square', vol: 0.11 });
        this.noise(0.05, 0.08, 3400);
        break;
      case 'drop':
        this.noise(0.07, 0.18, 1100);
        this.tone({ freq: 392, freqEnd: 196, dur: 0.12, type: 'triangle', vol: 0.2 });
        this.tone({ freq: 1175 * comboPitch, dur: 0.14, vol: 0.12, delay: 0.03 });
        break;
      case 'drops': this.arp([587, 740, 880, 1175, 1479], 0.07); break;
      case 'spinner': {
        const spins = Math.max(1, event.amount);
        for (let i = 0; i < spins; i++) {
          this.tone({ freq: 1568 + i * 140, dur: 0.05, type: 'square', vol: 0.07, delay: i * 0.045 });
        }
        break;
      }
      case 'lane':
        this.tone({ freq: event.amount === 2 ? 1319 : event.amount ? 988 : 740, dur: 0.15, type: 'triangle', vol: 0.18 });
        if (event.amount === 2) this.arp([988, 1175, 1568], 0.07);
        break;
      case 'alvo':
        this.tone({ freq: 880 * comboPitch, dur: 0.16, type: 'triangle', vol: 0.22 });
        this.tone({ freq: 1320 * comboPitch, dur: 0.12, vol: 0.1, delay: 0.02 });
        break;
      case 'alvos': this.arp([659, 784, 988, 1319], 0.07); break;
      case 'rollover':
        this.tone({ freq: event.amount ? 1047 : 784, dur: 0.18, type: 'triangle', vol: 0.2 });
        break;
      case 'neon': this.arp([523, 659, 784, 1047, 1319], 0.08, 'triangle', 0.24); break;
      case 'sling':
        this.tone({ freq: 300, freqEnd: 140, dur: 0.1, type: 'sawtooth', vol: 0.13 });
        this.noise(0.07, 0.12, 1400);
        break;
      case 'rampa':
        this.noise(0.55, 0.16, 500, 0, 3200);
        this.tone({ freq: 392, freqEnd: 1175, dur: 0.5, type: 'triangle', vol: 0.16 });
        break;
      case 'captura':
        this.tone({ freq: 740, freqEnd: 185, dur: 0.42, type: 'sine', vol: 0.26 });
        this.tone({ freq: 1108, freqEnd: 277, dur: 0.42, vol: 0.1 });
        break;
      case 'ejecao':
        this.noise(0.16, 0.18, 700, 0, 2400);
        this.tone({ freq: 220, freqEnd: 660, dur: 0.16, type: 'square', vol: 0.1 });
        break;
      case 'lancamento':
        this.noise(0.22, 0.14, 400, 0, 1800);
        this.tone({ freq: 160 + event.amount * 220, freqEnd: 480 + event.amount * 500, dur: 0.22, type: 'triangle', vol: 0.14 });
        break;
      case 'skillshot': this.arp([988, 1319, 1568, 2093], 0.07, 'triangle', 0.24); break;
      case 'missao': this.arp([587, 740, 880, 1175], 0.09, 'triangle', 0.26); break;
      case 'multiball':
        this.arp([440, 554, 659, 880, 1109, 1319], 0.09, 'square', 0.15);
        this.noise(0.7, 0.1, 900, 0, 3600);
        break;
      case 'jackpot':
        this.arp([1319, 1568, 2093, 1568, 2093, 2637], 0.07, 'square', 0.14);
        for (let i = 0; i < 5; i++) this.tone({ freq: 2093 + i * 180, dur: 0.09, vol: 0.08, delay: 0.3 + i * 0.06 });
        break;
      case 'extra': this.arp([784, 988, 1175, 1568], 0.1, 'triangle', 0.26); break;
      case 'ballsave': this.arp([659, 880, 1109], 0.08); break;
      case 'dreno':
        this.tone({ freq: 392, freqEnd: 98, dur: 0.55, type: 'triangle', vol: 0.22 });
        break;
      case 'nudge':
        this.noise(0.09, 0.2, 240);
        this.tone({ freq: 90, freqEnd: 55, dur: 0.12, vol: 0.24 });
        break;
      case 'aviso':
        this.tone({ freq: 1180, dur: 0.09, type: 'square', vol: 0.13 });
        this.tone({ freq: 1180, dur: 0.09, type: 'square', vol: 0.13, delay: 0.14 });
        break;
      case 'tilt':
        this.tone({ freq: 140, dur: 0.8, type: 'sawtooth', vol: 0.2 });
        this.tone({ freq: 147, dur: 0.8, type: 'sawtooth', vol: 0.16 });
        break;
      case 'parede': this.noise(0.04, 0.06, 2000); break;
      case 'fim': this.arp([523, 440, 349, 262], 0.16, 'triangle', 0.22); break;
      default: break;
    }
  }
}

/* ------------------------------------------------------------ partículas -- */
interface Particle {
  x: number; y: number; vx: number; vy: number;
  life: number; maxLife: number; size: number; color: string;
  grav: number; shape: 'spark' | 'ring' | 'confetti' | 'coin';
  rot: number; vr: number;
}

function spawnParticles(list: Particle[], event: PinballEvent, s: PinballState, reduced: boolean, theme: TableTheme) {
  if (reduced && event.type !== 'multiball' && event.type !== 'jackpot') return;
  const burst = (
    count: number, colors: string[], speed: number,
    opts: { grav?: number; shape?: Particle['shape']; life?: number; up?: number; inward?: boolean } = {},
  ) => {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = speed * (0.35 + Math.random() * 0.85);
      const dist = opts.inward ? 46 + Math.random() * 26 : 0;
      list.push({
        x: event.x + Math.cos(a) * dist,
        y: event.y + Math.sin(a) * dist,
        vx: Math.cos(a) * sp * (opts.inward ? -1 : 1),
        vy: Math.sin(a) * sp * (opts.inward ? -1 : 1) - (opts.up ?? 0),
        life: 0,
        maxLife: (opts.life ?? 0.55) * (0.6 + Math.random() * 0.8),
        size: 1.6 + Math.random() * 2.6,
        color: colors[i % colors.length],
        grav: opts.grav ?? 520,
        shape: opts.shape ?? 'spark',
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 14,
      });
    }
  };
  const ring = (color: string, size = 30) => list.push({
    x: event.x, y: event.y, vx: 0, vy: 0, life: 0, maxLife: 0.42,
    size, color, grav: 0, shape: 'ring', rot: 0, vr: 0,
  });
  switch (event.type) {
    case 'bumper': {
      const i = s.bumpers.findIndex(b => Math.abs(b.x - event.x) < 2 && Math.abs(b.y - event.y) < 2);
      const color = theme.bumpers[Math.max(0, i) % theme.bumpers.length];
      burst(16, [color, '#ffffff'], 300); ring(color, 44);
      break;
    }
    case 'minibumper': burst(10, [theme.mini, '#ffffff'], 260); ring(theme.mini, 30); break;
    case 'drop': burst(14, [theme.drop, '#ffffff'], 280, { up: 60 }); ring(theme.drop, 32); break;
    case 'drops':
      burst(44, [theme.drop, theme.accent, '#ffffff'], 400, { shape: 'confetti', life: 0.95, up: 150 });
      ring(theme.drop, 72);
      break;
    case 'spinner': burst(8 + event.amount * 2, [theme.spinner, '#ffffff'], 230, { grav: -120, life: 0.5 }); break;
    case 'lane':
      burst(event.amount === 2 ? 36 : 10, [theme.lane, '#ffffff'], 300, { up: 110 });
      if (event.amount === 2) ring(theme.lane, 66);
      break;
    case 'alvo': burst(12, [theme.targetLit, '#ffffff'], 260); ring(theme.targetLit, 30); break;
    case 'alvos': burst(38, [theme.targetLit, theme.accent, '#ffffff'], 380, { shape: 'confetti', life: 0.9, up: 130 }); break;
    case 'rollover': burst(9, [theme.rolloverLit, '#ffffff'], 170, { grav: -160, life: 0.6 }); break;
    case 'neon':
      burst(52, [...theme.chase, '#ffffff'], 420, { shape: 'confetti', life: 1, up: 160 });
      ring(theme.rolloverLit, 90);
      break;
    case 'sling': burst(11, [theme.slingEdge, theme.accent2], 280); break;
    case 'rampa': burst(20, [theme.rampMouth, theme.accent, '#ffffff'], 320, { up: 90 }); ring(theme.rampMouth, 40); break;
    case 'captura': burst(26, [theme.accent, '#ffffff'], 190, { inward: true, grav: 0, life: 0.5 }); ring(theme.accent, 52); break;
    case 'ejecao': burst(16, [theme.accent, '#ffffff'], 300, { up: 160 }); break;
    case 'lancamento': burst(9, ['#ffffff', '#f9a8d4'], 160, { up: 220, grav: 200 }); break;
    case 'skillshot': burst(42, ['#facc15', '#ffffff', theme.accent2], 400, { shape: 'confetti', life: 0.95, up: 150 }); ring('#facc15', 64); break;
    case 'missao': burst(56, ['#facc15', ...theme.chase, '#ffffff'], 440, { shape: 'confetti', life: 1.05, up: 180 }); break;
    case 'multiball':
      burst(90, [...theme.chase, theme.mini, '#ffffff'], 520, { shape: 'confetti', life: 1.25, up: 240 });
      ring(theme.accent2, 110); ring(theme.accent, 76);
      break;
    case 'jackpot': burst(64, ['#facc15', '#fde68a', '#ffffff'], 460, { shape: 'coin', life: 1.1, up: 260 }); ring('#facc15', 96); break;
    case 'extra': burst(48, ['#4ade80', '#facc15', '#ffffff'], 420, { shape: 'confetti', life: 1, up: 190 }); break;
    case 'ballsave': burst(24, ['#4ade80', '#bbf7d0'], 300, { up: 200 }); ring('#4ade80', 54); break;
    case 'dreno': burst(12, ['#94a3b8', '#64748b'], 190, { up: 60 }); break;
    case 'nudge': burst(7, ['#e2e8f0'], 130, { grav: 120, life: 0.4 }); break;
    case 'aviso': ring('#f87171', 70); break;
    case 'tilt': burst(30, ['#f87171', '#ef4444'], 360); ring('#ef4444', 120); break;
    case 'parede': if (event.amount > 950) burst(4, ['#bae6fd'], 180, { life: 0.3 }); break;
    default: break;
  }
  if (list.length > 420) list.splice(0, list.length - 420);
}

function stepParticles(list: Particle[], dt: number) {
  for (const p of list) {
    p.life += dt;
    p.vy += p.grav * dt;
    p.vx *= 1 - 1.6 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rot += p.vr * dt;
  }
  return list.filter(p => p.life < p.maxLife);
}

/* -------------------------------------------------------- arte da mesa -- */
// Camada estática pré-desenhada uma vez (fundo, arte, rampa, paredes):
// o quadro dinâmico só pinta luzes, peças e efeitos por cima.
function paintStaticTable(ctx: CanvasRenderingContext2D, theme: TableTheme, table: PinballTableDef) {
  const bg = ctx.createLinearGradient(0, 0, 0, PIN_H);
  bg.addColorStop(0, theme.bg[0]);
  bg.addColorStop(0.45, theme.bg[1]);
  bg.addColorStop(1, theme.bg[2]);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, PIN_W, PIN_H);

  // nebulosas
  const nebula = (x: number, y: number, r: number, color: string) => {
    const g = ctx.createRadialGradient(x, y, 8, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  };
  nebula(120, 210, 210, theme.nebula[0]);
  nebula(300, 330, 230, theme.nebula[1]);
  nebula(194, 560, 250, theme.nebula[2]);
  nebula(194, 90, 180, theme.nebula[3]);

  // estrelas
  for (let i = 0; i < 110; i++) {
    const x = 22 + seeded(i) * 344;
    const y = 30 + seeded(i + 500) * 630;
    ctx.globalAlpha = 0.14 + seeded(i + 900) * 0.5;
    ctx.fillStyle = seeded(i + 1300) > 0.7 ? theme.starA : theme.starB;
    ctx.beginPath();
    ctx.arc(x, y, 0.7 + seeded(i + 1700) * 1.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // grade de pontinhos
  ctx.fillStyle = theme.dot;
  for (let x = 36; x < LANE_X; x += 36) {
    for (let y = 176; y < 640; y += 36) {
      ctx.beginPath();
      ctx.arc(x, y, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // emblema central em volta do Núcleo
  ctx.save();
  ctx.translate(SAUCER.x, SAUCER.y);
  for (const [r, color] of [[36, theme.emblem], [54, theme.emblemSub], [74, theme.dot]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = theme.emblem;
  ctx.font = `900 ${table.name.length > 5 ? 20 : 25}px Oxanium, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(table.name.toUpperCase(), 0, -58);
  ctx.font = '700 11px Oxanium, sans-serif';
  ctx.fillStyle = theme.emblemSub;
  ctx.fillText('P I N B A L L', 0, -42);
  ctx.restore();

  // canal do lançador + setas de subida
  ctx.fillStyle = theme.laneTint;
  ctx.fillRect(LANE_X, 140, PIN_W - LANE_X, PIN_H - 140);
  ctx.strokeStyle = theme.laneArrow;
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  for (let y = 250; y < 620; y += 62) {
    ctx.beginPath();
    ctx.moveTo(380, y + 8);
    ctx.lineTo(388, y);
    ctx.lineTo(396, y + 8);
    ctx.stroke();
  }
  // trilho do medidor de força + zona do skill shot
  const meterH = 150;
  const meterY = PLUNGER_Y - 24 - meterH;
  ctx.fillStyle = 'rgba(255,255,255,0.13)';
  roundRect(ctx, PIN_W - 13, meterY, 7, meterH, 3);
  ctx.fill();
  const zoneTop = meterY + meterH * (1 - SKILL_ZONE[1]);
  const zoneH = meterH * (SKILL_ZONE[1] - SKILL_ZONE[0]);
  ctx.fillStyle = 'rgba(250,204,21,0.55)';
  roundRect(ctx, PIN_W - 14.5, zoneTop, 10, zoneH, 3);
  ctx.fill();

  // rampa elevada (tubo translúcido atrás da bola)
  ctx.save();
  ctx.lineCap = 'round';
  const rampPath = () => {
    ctx.beginPath();
    for (let i = 0; i <= 36; i++) {
      const p = rampPoint(i / 36);
      if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    }
  };
  for (const [width, color] of [[30, theme.ramp[0]], [21, theme.ramp[1]], [15, theme.ramp[2]]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    rampPath();
    ctx.stroke();
  }
  ctx.strokeStyle = theme.rampRail;
  ctx.lineWidth = 2.5;
  for (const off of [-11.5, 11.5]) {
    ctx.beginPath();
    for (let i = 0; i <= 36; i++) {
      const p = rampPoint(i / 36);
      const q = rampPoint(Math.min(1, i / 36 + 0.02));
      const dx = q.x - p.x;
      const dy = q.y - p.y;
      const len = Math.hypot(dx, dy) || 1;
      const x = p.x + (-dy / len) * off;
      const y = p.y + (dx / len) * off;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  // suportes da rampa
  ctx.strokeStyle = theme.rampRail;
  ctx.lineWidth = 3;
  for (const t of [0.32, 0.58, 0.84]) {
    const p = rampPoint(t);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y + 12);
    ctx.lineTo(p.x, p.y + 34);
    ctx.stroke();
    ctx.fillStyle = theme.rampRail;
    ctx.beginPath();
    ctx.arc(p.x, p.y + 36, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // paredes e guias neon (halo + núcleo)
  ctx.save();
  ctx.lineCap = 'round';
  const wallColor = (kind: WallKind) => theme.wall[kind];
  for (const pass of [0, 1, 2]) {
    for (const w of WALLS) {
      ctx.strokeStyle = pass === 0 ? `${wallColor(w.kind)}26` : pass === 1 ? `${wallColor(w.kind)}55` : wallColor(w.kind);
      ctx.lineWidth = pass === 0 ? 12 : pass === 1 ? 6.5 : 3.2;
      ctx.beginPath();
      ctx.moveTo(w.x1, w.y1);
      ctx.lineTo(w.x2, w.y2);
      ctx.stroke();
    }
  }
  ctx.restore();

  // portão de mão única do canal (a bola do orbit cai pra mesa, não pro lançador)
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = theme.laneArrow;
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(LANE_GATE.x1, LANE_GATE.y1);
  ctx.lineTo(LANE_GATE.x2, LANE_GATE.y2);
  ctx.stroke();
  ctx.strokeStyle = theme.gate;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(LANE_GATE.x1, LANE_GATE.y1);
  ctx.lineTo(LANE_GATE.x2, LANE_GATE.y2);
  ctx.stroke();
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(LANE_GATE.x1, LANE_GATE.y1, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // postes
  for (const p of POSTS) {
    ctx.fillStyle = '#f8fafc';
    ctx.shadowColor = theme.post;
    ctx.shadowBlur = 9;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = theme.postCore;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 2, 0, Math.PI * 2);
    ctx.fill();
  }

  // base do Núcleo (buraco)
  ctx.beginPath();
  ctx.arc(SAUCER.x, SAUCER.y, SAUCER.r + 5, 0, Math.PI * 2);
  ctx.fillStyle = '#0b1026';
  ctx.fill();
  ctx.strokeStyle = theme.saucerRing;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  const hole = ctx.createRadialGradient(SAUCER.x, SAUCER.y, 2, SAUCER.x, SAUCER.y, SAUCER.r);
  hole.addColorStop(0, '#020617');
  hole.addColorStop(0.75, '#0f172a');
  hole.addColorStop(1, theme.bg[0]);
  ctx.beginPath();
  ctx.arc(SAUCER.x, SAUCER.y, SAUCER.r, 0, Math.PI * 2);
  ctx.fillStyle = hole;
  ctx.fill();
  ctx.fillStyle = theme.saucerLabel;
  ctx.font = '800 9.5px Oxanium, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('N Ú C L E O', SAUCER.x, SAUCER.y + SAUCER.r + 15);

  // base do banco de drop targets (a placa de cada alvo é dinâmica)
  ctx.save();
  ctx.strokeStyle = theme.drop;
  ctx.globalAlpha = 0.35;
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  table.drops.forEach((d, i) => {
    if (i === 0) ctx.moveTo(d.x, d.y + 16); else ctx.lineTo(d.x, d.y + 16);
  });
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = theme.drop;
  ctx.font = '800 9.5px Oxanium, sans-serif';
  ctx.textAlign = 'center';
  const bankMidX = table.drops.reduce((sum, d) => sum + d.x, 0) / table.drops.length;
  const bankTopY = Math.min(...table.drops.map(d => d.y));
  ctx.fillText('B A N C O', bankMidX, bankTopY - 22);
  ctx.restore();

  // suporte do spinner na saída da pista orbital
  ctx.save();
  ctx.strokeStyle = theme.spinner;
  ctx.globalAlpha = 0.7;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(table.spinner.x - 17, table.spinner.y - 20);
  ctx.lineTo(table.spinner.x - 17, table.spinner.y + 20);
  ctx.moveTo(table.spinner.x + 17, table.spinner.y - 20);
  ctx.lineTo(table.spinner.x + 17, table.spinner.y + 20);
  ctx.stroke();
  ctx.globalAlpha = 0.6;
  ctx.fillStyle = theme.spinner;
  ctx.font = '800 8.5px Oxanium, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SPINNER', table.spinner.x, table.spinner.y - 27);
  ctx.restore();

  // setas das pistas laterais
  ctx.save();
  ctx.strokeStyle = theme.lane;
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  for (const lane of table.lanes) {
    for (const dy of [-46, -30]) {
      ctx.beginPath();
      ctx.moveTo(lane.x - 7, lane.y + dy);
      ctx.lineTo(lane.x, lane.y + dy + 8);
      ctx.lineTo(lane.x + 7, lane.y + dy);
      ctx.stroke();
    }
  }
  ctx.restore();

  // cartões de instrução do avental (como nos fliperamas de verdade)
  const card = (x: number, lines: string[]) => {
    ctx.fillStyle = theme.cardBg;
    roundRect(ctx, x, 674, 98, 36, 6);
    ctx.fill();
    ctx.strokeStyle = theme.cardBorder;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = theme.cardText;
    ctx.font = '700 8.6px Oxanium, sans-serif';
    ctx.textAlign = 'center';
    lines.forEach((line, i) => ctx.fillText(line, x + 49, 688 + i * 12));
  };
  card(20, ['Q / E  EMPURRÃO', 'CUIDADO COM O TILT']);
  card(270, ['SOLTE NA ZONA', 'DOURADA = SKILL SHOT']);
  ctx.textAlign = 'left';
}

interface DrawOpts {
  visualT: number;
  reduced: boolean;
  trails: Map<Ball, { x: number; y: number }[]>;
  particles: Particle[];
  theme: TableTheme;
}

function draw(ctx: CanvasRenderingContext2D, s: PinballState, table: HTMLCanvasElement, opts: DrawOpts) {
  const { visualT: t, reduced, trails, particles, theme } = opts;
  ctx.fillStyle = '#05071a';
  ctx.fillRect(0, 0, PIN_W, PIN_H);
  ctx.save();
  if (s.shake > 0.01 && !reduced) {
    ctx.translate(Math.sin(t * 127) * s.shake * 5, Math.cos(t * 149) * s.shake * 4);
  }
  ctx.drawImage(table, 0, 0, PIN_W, PIN_H);
  ctx.textAlign = 'center';

  // luzes perseguidoras no arco superior
  const chaseSpeed = s.multiball ? 16 : 7;
  for (let i = 0; i <= 26; i++) {
    const a = Math.PI - (i / 26) * Math.PI;
    const x = 210 + 182 * Math.cos(a);
    const y = 150 - 122 * Math.sin(a);
    const on = reduced || ((i + Math.floor(t * chaseSpeed)) % 3 === 0);
    const color = theme.chase[i % 3];
    ctx.globalAlpha = on ? 0.95 : 0.22;
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = on ? 10 : 0;
    ctx.beginPath();
    ctx.arc(x, y, on ? 3.4 : 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;

  // luz correndo pela rampa
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = s.multiball ? 'rgba(250,204,21,0.9)' : theme.rampLight;
  ctx.lineWidth = 3;
  ctx.setLineDash([10, 16]);
  ctx.lineDashOffset = reduced ? 0 : -t * 90;
  ctx.beginPath();
  for (let i = 0; i <= 36; i++) {
    const p = rampPoint(i / 36);
    if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
  }
  ctx.stroke();
  ctx.setLineDash([]);
  // boca da rampa
  const mouthPulse = reduced ? 0.7 : 0.55 + 0.45 * Math.sin(t * 4);
  ctx.strokeStyle = s.multiball ? '#facc15' : theme.rampMouth;
  ctx.shadowColor = ctx.strokeStyle;
  ctx.shadowBlur = 8 + mouthPulse * 10;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(RAMP_MOUTH.x, RAMP_MOUTH.y + 6, 17, 8, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // medidor de força + êmbolo com mola
  const meterH = 150;
  const meterY = PLUNGER_Y - 24 - meterH;
  if (s.phase === 'lancador') {
    const grad = ctx.createLinearGradient(0, meterY + meterH, 0, meterY);
    grad.addColorStop(0, '#22d3ee');
    grad.addColorStop(0.65, '#facc15');
    grad.addColorStop(1, '#ff2e88');
    ctx.fillStyle = grad;
    const h = Math.max(4, meterH * s.power);
    roundRect(ctx, PIN_W - 13, meterY + meterH - h, 7, h, 3);
    ctx.fill();
    if (s.power >= SKILL_ZONE[0] && s.power <= SKILL_ZONE[1]) {
      ctx.strokeStyle = '#facc15';
      ctx.shadowColor = '#facc15';
      ctx.shadowBlur = 12;
      ctx.lineWidth = 2;
      roundRect(ctx, PIN_W - 15.5, meterY + meterH * (1 - SKILL_ZONE[1]) - 2, 12, meterH * (SKILL_ZONE[1] - SKILL_ZONE[0]) + 4, 4);
      ctx.stroke();
      ctx.shadowBlur = 0;
    }
  }
  const drop = s.phase === 'lancador' ? s.power * 15 : 0;
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  const springTop = PLUNGER_Y + 12 + drop;
  for (let i = 0; i <= 6; i++) {
    const y = springTop + i * 3.4;
    const x = 388 + (i % 2 === 0 ? -6 : 6);
    if (i === 0) ctx.moveTo(388, springTop - 2); else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.fillStyle = '#e2e8f0';
  roundRect(ctx, LANE_X + 3, PLUNGER_Y + 2 + drop, 26, 8, 3);
  ctx.fill();
  ctx.fillStyle = '#ff2e88';
  ctx.shadowColor = '#ff2e88';
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.arc(388, PLUNGER_Y + 38 + drop * 0.4, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;

  // Núcleo: anéis girando, carga das travas e recarga
  const charge = s.locks / LOCKS_FOR_MULTIBALL;
  const corePulse = reduced ? 0.75 : 0.6 + 0.4 * Math.sin(t * (2.4 + charge * 3));
  ctx.save();
  ctx.translate(SAUCER.x, SAUCER.y);
  for (let i = 0; i < 3; i++) {
    const start = (reduced ? 0 : t * (0.9 + i * 0.35)) + i * ((Math.PI * 2) / 3);
    ctx.strokeStyle = s.saucerCooldown > 0 ? 'rgba(100,116,139,0.6)' : `rgba(${theme.coreRgb},${0.35 + charge * 0.55})`;
    ctx.lineWidth = 3;
    ctx.shadowColor = theme.accent;
    ctx.shadowBlur = s.saucerCooldown > 0 ? 0 : 6 + charge * 12;
    ctx.beginPath();
    ctx.arc(0, 0, SAUCER.r + 8 + i * 1.5, start, start + 1.5);
    ctx.stroke();
  }
  ctx.shadowBlur = 0;
  const core = ctx.createRadialGradient(0, 0, 1, 0, 0, 11);
  core.addColorStop(0, `rgba(255,255,255,${0.35 + charge * 0.6 * corePulse})`);
  core.addColorStop(0.5, `rgba(${theme.coreRgb},${0.18 + charge * 0.55 * corePulse})`);
  core.addColorStop(1, 'rgba(8,47,73,0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(0, 0, 11, 0, Math.PI * 2);
  ctx.fill();
  // travas como pontos ao redor
  for (let i = 0; i < LOCKS_FOR_MULTIBALL; i++) {
    const a = -Math.PI / 2 + i * ((Math.PI * 2) / LOCKS_FOR_MULTIBALL);
    const lit = i < s.locks;
    ctx.fillStyle = lit ? theme.accent : 'rgba(100,116,139,0.55)';
    ctx.shadowColor = theme.accent;
    ctx.shadowBlur = lit ? 9 : 0;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * (SAUCER.r + 17), Math.sin(a) * (SAUCER.r + 17), 3.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.shadowBlur = 0;
  ctx.restore();

  // rollovers NEON
  for (const r of s.rollovers) {
    const pulse = r.lit && !reduced ? 0.5 + 0.5 * Math.sin(t * 6) : 0;
    ctx.beginPath();
    ctx.arc(r.x, r.y, 17 + pulse * 1.6, 0, Math.PI * 2);
    if (r.lit) {
      ctx.fillStyle = theme.rolloverLit;
      ctx.shadowColor = theme.rolloverLit;
      ctx.shadowBlur = 16 + pulse * 12;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = theme.rolloverText;
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fill();
      ctx.strokeStyle = theme.rolloverLit;
      ctx.globalAlpha = 0.75;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = theme.rolloverLit;
    }
    ctx.font = '900 17px Oxanium, sans-serif';
    ctx.fillText(r.letter, r.x, r.y + 6);
  }

  // placa de jackpot no multiball
  if (s.multiball) {
    const blink = reduced || Math.sin(t * 7) > -0.25;
    ctx.save();
    ctx.globalAlpha = blink ? 1 : 0.45;
    ctx.fillStyle = 'rgba(66,32,6,0.88)';
    roundRect(ctx, CENTER_X - 62, 154, 124, 27, 13);
    ctx.fill();
    ctx.strokeStyle = '#facc15';
    ctx.shadowColor = '#facc15';
    ctx.shadowBlur = 14;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#fde68a';
    ctx.font = '900 15px Oxanium, sans-serif';
    ctx.fillText(`JACKPOT ${s.jackpotValue.toLocaleString('pt-BR')}`, CENTER_X, 173);
    ctx.restore();
  }

  // alvos (joias)
  for (const target of s.targets) {
    const lit = target.lit || target.flash > 0.3;
    const pulse = lit && !reduced ? 0.5 + 0.5 * Math.sin(t * 5 + target.y) : 0;
    ctx.beginPath();
    ctx.arc(target.x, target.y, target.r + target.flash * 2.5, 0, Math.PI * 2);
    ctx.fillStyle = lit ? theme.targetLit : theme.targetOff;
    ctx.shadowColor = lit ? theme.targetLit : 'transparent';
    ctx.shadowBlur = lit ? 13 + pulse * 9 : 0;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = lit ? '#ffffff' : theme.targetEdge;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.save();
    ctx.translate(target.x, target.y);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = lit ? '#ffffff' : theme.targetEdge;
    ctx.fillRect(-3.6, -3.6, 7.2, 7.2);
    ctx.restore();
  }

  // pistas laterais: lâmpada que acende ao passar (as duas = bônus)
  for (const lane of s.lanes) {
    const pulse = lane.lit && !reduced ? 0.5 + 0.5 * Math.sin(t * 6) : 0;
    ctx.beginPath();
    ctx.arc(lane.x, lane.y, 12 + lane.flash * 3 + pulse * 1.2, 0, Math.PI * 2);
    if (lane.lit) {
      ctx.fillStyle = theme.lane;
      ctx.shadowColor = theme.lane;
      ctx.shadowBlur = 14 + pulse * 10;
      ctx.fill();
      ctx.shadowBlur = 0;
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      ctx.fill();
      ctx.strokeStyle = theme.lane;
      ctx.globalAlpha = 0.65;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = lane.lit ? '#422006' : theme.lane;
    ctx.font = '900 11px Oxanium, sans-serif';
    ctx.fillText('★', lane.x, lane.y + 4);
  }

  // banco de drop targets guardando o Núcleo: placa de pé ou fenda no chão
  for (const drop of s.dropTargets) {
    if (drop.down) {
      ctx.fillStyle = 'rgba(2,6,23,0.75)';
      roundRect(ctx, drop.x - 13, drop.y + 6, 26, 7, 3);
      ctx.fill();
      ctx.strokeStyle = theme.drop;
      ctx.globalAlpha = 0.4 + drop.flash * 0.6;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.globalAlpha = 1;
    } else {
      const lift = drop.flash * 2;
      ctx.save();
      ctx.shadowColor = theme.drop;
      ctx.shadowBlur = 8 + drop.flash * 16;
      const grad = ctx.createLinearGradient(drop.x, drop.y - 15, drop.x, drop.y + 13);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.3, theme.drop);
      grad.addColorStop(1, theme.bg[2]);
      ctx.fillStyle = grad;
      roundRect(ctx, drop.x - 11, drop.y - 15 - lift, 22, 28, 5);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.fillStyle = 'rgba(2,6,23,0.75)';
      ctx.font = '900 13px Oxanium, sans-serif';
      ctx.fillText('▼', drop.x, drop.y + 5 - lift);
      ctx.restore();
    }
  }

  // slingshots com raio
  for (const sl of s.slings) {
    const grad = ctx.createLinearGradient(sl.ax, sl.ay, sl.cx, sl.cy);
    grad.addColorStop(0, sl.flash > 0.3 ? theme.slingFlash[0] : theme.sling[0]);
    grad.addColorStop(1, sl.flash > 0.3 ? theme.slingFlash[1] : theme.sling[1]);
    ctx.beginPath();
    ctx.moveTo(sl.ax, sl.ay);
    ctx.lineTo(sl.bx, sl.by);
    ctx.lineTo(sl.cx, sl.cy);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = sl.flash > 0.3 ? '#ffffff' : theme.slingEdge;
    ctx.shadowColor = theme.slingEdge;
    ctx.shadowBlur = sl.flash > 0.3 ? 16 : 5;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(sl.ax, sl.ay);
    ctx.lineTo(sl.cx, sl.cy);
    ctx.stroke();
    ctx.shadowBlur = 0;
    const mx = (sl.ax + sl.bx + sl.cx) / 3;
    const my = (sl.ay + sl.by + sl.cy) / 3;
    ctx.fillStyle = sl.flash > 0.3 ? '#ffffff' : 'rgba(253,224,71,0.85)';
    ctx.beginPath();
    ctx.moveTo(mx + 3, my - 11);
    ctx.lineTo(mx - 5, my + 2);
    ctx.lineTo(mx - 0.5, my + 2);
    ctx.lineTo(mx - 3, my + 11);
    ctx.lineTo(mx + 5, my - 2);
    ctx.lineTo(mx + 0.5, my - 2);
    ctx.closePath();
    ctx.fill();
  }

  // bumpers
  s.bumpers.forEach((b, i) => {
    const color = theme.bumpers[i % theme.bumpers.length];
    const grow = b.flash * 4;
    const halo = reduced ? 0.16 : 0.13 + 0.07 * Math.sin(t * 3 + i * 2.1);
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r + 11 + grow, 0, Math.PI * 2);
    ctx.fillStyle = `${color}${Math.round((halo + b.flash * 0.25) * 255).toString(16).padStart(2, '0')}`;
    ctx.fill();
    if (b.flash > 0.05) {
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r + 6 + (1 - b.flash) * 30, 0, Math.PI * 2);
      ctx.strokeStyle = color;
      ctx.globalAlpha = b.flash * 0.8;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r + 3.5 + grow, 0, Math.PI * 2);
    ctx.fillStyle = '#1e1b4b';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r + grow, 0, Math.PI * 2);
    const grad = ctx.createRadialGradient(b.x - 8, b.y - 10, 4, b.x, b.y, b.r + grow);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.35, color);
    grad.addColorStop(1, '#1e1b4b');
    ctx.fillStyle = grad;
    ctx.shadowColor = color;
    ctx.shadowBlur = 13 + b.flash * 30;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    // estrela central girando devagar
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(reduced ? 0 : t * 0.7 + i);
    ctx.fillStyle = b.flash > 0.3 ? '#ffffff' : 'rgba(255,255,255,0.88)';
    ctx.beginPath();
    for (let k = 0; k < 10; k++) {
      const r = k % 2 === 0 ? 9.5 + grow * 0.5 : 4.2;
      const a = (k / 10) * Math.PI * 2 - Math.PI / 2;
      if (k === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  });

  // mini-bumpers: menores, chute mais seco
  for (const mini of s.miniBumpers) {
    const grow = mini.flash * 3;
    ctx.beginPath();
    ctx.arc(mini.x, mini.y, mini.r + 7 + grow, 0, Math.PI * 2);
    ctx.fillStyle = theme.mini;
    ctx.globalAlpha = 0.14 + mini.flash * 0.3;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.arc(mini.x, mini.y, mini.r + grow, 0, Math.PI * 2);
    const grad = ctx.createRadialGradient(mini.x - 5, mini.y - 6, 2, mini.x, mini.y, mini.r + grow);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.4, theme.mini);
    grad.addColorStop(1, theme.bg[2]);
    ctx.fillStyle = grad;
    ctx.shadowColor = theme.mini;
    ctx.shadowBlur = 10 + mini.flash * 24;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = mini.flash > 0.3 ? '#ffffff' : 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.arc(mini.x, mini.y, 3.6 + grow * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // spinner: lâmina girando no suporte da pista orbital
  {
    const sp = s.spinner;
    ctx.save();
    ctx.translate(sp.x, sp.y);
    ctx.rotate(sp.angle);
    ctx.shadowColor = theme.spinner;
    ctx.shadowBlur = 6 + sp.flash * 18;
    for (const dir of [0, Math.PI]) {
      ctx.save();
      ctx.rotate(dir);
      const grad = ctx.createLinearGradient(0, 0, 0, -19);
      grad.addColorStop(0, theme.spinner);
      grad.addColorStop(1, '#ffffff');
      ctx.fillStyle = grad;
      roundRect(ctx, -8, -19, 16, 19, 4);
      ctx.fill();
      ctx.restore();
    }
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(0, 0, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // lâmpada do ball save entre as palhetas
  if (s.ballSaveT > 0) {
    const blink = reduced || Math.sin(t * 9) > -0.3;
    ctx.save();
    ctx.globalAlpha = blink ? 1 : 0.4;
    ctx.fillStyle = 'rgba(5,46,22,0.9)';
    roundRect(ctx, CENTER_X - 34, 682, 68, 22, 11);
    ctx.fill();
    ctx.strokeStyle = '#4ade80';
    ctx.shadowColor = '#4ade80';
    ctx.shadowBlur = 12;
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#bbf7d0';
    ctx.font = '900 12px Oxanium, sans-serif';
    ctx.fillText(`SAVE ${Math.ceil(s.ballSaveT)}`, CENTER_X, 697);
    ctx.restore();
  }

  // palhetas afuniladas e brilhantes
  for (const f of s.flippers) {
    const tip = flipperTip(f);
    const dx = tip.x - f.pivotX;
    const dy = tip.y - f.pivotY;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const baseHalf = 8.6;
    const tipHalf = 5.4;
    ctx.save();
    ctx.shadowColor = theme.flipperGlow;
    ctx.shadowBlur = f.pressed ? 18 : 9;
    const grad = ctx.createLinearGradient(f.pivotX, f.pivotY, tip.x, tip.y);
    grad.addColorStop(0, theme.flipper[0]);
    grad.addColorStop(0.55, theme.flipper[1]);
    grad.addColorStop(1, theme.flipper[2]);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(f.pivotX + nx * baseHalf, f.pivotY + ny * baseHalf);
    ctx.lineTo(tip.x + nx * tipHalf, tip.y + ny * tipHalf);
    ctx.arc(tip.x, tip.y, tipHalf, Math.atan2(ny, nx), Math.atan2(-ny, -nx), f.side === 'direita');
    ctx.lineTo(f.pivotX - nx * baseHalf, f.pivotY - ny * baseHalf);
    ctx.arc(f.pivotX, f.pivotY, baseHalf, Math.atan2(-ny, -nx), Math.atan2(ny, nx), f.side === 'direita');
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    const up = f.side === 'esquerda' ? -1 : 1;
    ctx.beginPath();
    ctx.moveTo(f.pivotX + nx * 5.6 * up, f.pivotY + ny * 5.6 * up);
    ctx.lineTo(tip.x + nx * 3.6 * up, tip.y + ny * 3.6 * up);
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(f.pivotX, f.pivotY, 5.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = theme.flipper[2];
    ctx.beginPath();
    ctx.arc(f.pivotX, f.pivotY, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // rastros e bolas cromadas
  s.balls.forEach((ball, bi) => {
    const color = theme.ballColors[bi % theme.ballColors.length];
    const trail = trails.get(ball) ?? [];
    trail.forEach((p, i) => {
      const f = i / Math.max(1, trail.length);
      ctx.globalAlpha = f * 0.3;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, BALL_R * (0.35 + 0.55 * f), 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
    // sombra
    ctx.fillStyle = 'rgba(2,6,23,0.45)';
    ctx.beginPath();
    ctx.ellipse(ball.x + 4, ball.y + 7, BALL_R * 0.95, BALL_R * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
    const speed = Math.hypot(ball.vx, ball.vy);
    let r = BALL_R;
    if (ball.mode === 'rampa') r = BALL_R + 2.6;
    if (ball.mode === 'captura') r = BALL_R * (1 - 0.42 * Math.sin(Math.PI * Math.min(1, ball.captureT)));
    ctx.save();
    ctx.translate(ball.x, ball.y);
    if (speed > 260 && ball.mode === 'jogando') {
      ctx.rotate(Math.atan2(ball.vy, ball.vx));
      const stretch = Math.min(0.16, speed / 9000);
      ctx.scale(1 + stretch, 1 - stretch * 0.55);
      ctx.rotate(-Math.atan2(ball.vy, ball.vx));
    }
    const grad = ctx.createRadialGradient(-4, -5, 2, 0, 0, r);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.42, '#e2e8f0');
    grad.addColorStop(0.78, '#94a3b8');
    grad.addColorStop(1, '#334155');
    ctx.fillStyle = grad;
    ctx.shadowColor = color;
    ctx.shadowBlur = 13;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    // marca de rotação do cromado
    ctx.save();
    ctx.rotate(ball.angle);
    ctx.strokeStyle = 'rgba(71,85,105,0.65)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.58, 0.4, 2.2);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(r * 0.58, 0, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath();
    ctx.arc(-r * 0.36, -r * 0.42, r * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  // partículas
  for (const p of particles) {
    const f = 1 - p.life / p.maxLife;
    ctx.globalAlpha = Math.max(0, f);
    if (p.shape === 'ring') {
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 2.6 * f + 0.6;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (1.15 - f * 0.55), 0, Math.PI * 2);
      ctx.stroke();
    } else if (p.shape === 'confetti') {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size, -p.size * 0.45, p.size * 2, p.size * 0.9);
      ctx.restore();
    } else if (p.shape === 'coin') {
      ctx.fillStyle = p.color;
      ctx.shadowColor = '#facc15';
      ctx.shadowBlur = 6;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.size * Math.abs(Math.cos(p.rot)) + 0.8, p.size, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    } else {
      ctx.strokeStyle = p.color;
      ctx.lineWidth = p.size * 0.75;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.028, p.y - p.vy * 0.028);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;

  // moldura luminosa do multiball
  if (s.multiball) {
    const colors = [...theme.chase, theme.mini];
    const color = colors[Math.floor(t * 5) % colors.length];
    ctx.strokeStyle = color;
    ctx.globalAlpha = reduced ? 0.5 : 0.4 + 0.3 * Math.sin(t * 8);
    ctx.lineWidth = 4;
    roundRect(ctx, 5, 5, PIN_W - 10, PIN_H - 10, 16);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // pontos flutuantes
  for (const f of s.floats) {
    const big = f.kind === 'destaque';
    ctx.globalAlpha = Math.max(0, 1 - f.t / 0.95);
    ctx.font = big ? '900 17px Oxanium, sans-serif' : '800 14.5px Oxanium, sans-serif';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(2,6,23,0.85)';
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = big ? '#facc15' : '#fef9c3';
    if (big) { ctx.shadowColor = '#ff2e88'; ctx.shadowBlur = 10; }
    ctx.fillText(f.text, f.x, f.y);
    ctx.shadowBlur = 0;
  }
  ctx.globalAlpha = 1;

  // TILT: mesa apaga e carimba
  if (s.tilted) {
    ctx.fillStyle = 'rgba(2,6,23,0.52)';
    ctx.fillRect(0, 0, PIN_W, PIN_H);
    ctx.save();
    ctx.translate(CENTER_X, 372);
    ctx.rotate(-0.1);
    ctx.font = '900 58px Oxanium, sans-serif';
    ctx.lineWidth = 7;
    ctx.strokeStyle = 'rgba(69,10,10,0.9)';
    ctx.strokeText('TILT', 0, 20);
    ctx.fillStyle = '#ef4444';
    ctx.shadowColor = '#ef4444';
    ctx.shadowBlur = 22;
    ctx.fillText('TILT', 0, 20);
    ctx.restore();
  } else if (s.messageT > 0 && s.message && !s.over) {
    // aviso central em placa
    const fade = Math.min(1, s.messageT / 0.3);
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.font = '900 19px Oxanium, sans-serif';
    const w = Math.min(PIN_W - 56, ctx.measureText(s.message.toUpperCase()).width + 42);
    ctx.fillStyle = 'rgba(9,12,32,0.86)';
    roundRect(ctx, CENTER_X - w / 2, 356, w, 40, 20);
    ctx.fill();
    ctx.strokeStyle = theme.messageBorder;
    ctx.shadowColor = theme.accent2;
    ctx.shadowBlur = 13;
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = theme.messageText;
    ctx.fillText(s.message.toUpperCase(), CENTER_X, 382);
    ctx.restore();
  }

  // clarão de evento grande
  if (s.flash > 0.02 && !reduced) {
    const g = ctx.createRadialGradient(CENTER_X, 340, 40, CENTER_X, 340, 430);
    g.addColorStop(0, `rgba(255,255,255,${s.flash * 0.2})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, PIN_W, PIN_H);
  }
  ctx.restore();
  ctx.textAlign = 'left';
}

/* ----------------------------------------------------------------- tela -- */
interface HudState {
  score: number; balls: number; multiplier: number; combo: number; comboFrac: number;
  power: number; phase: string; over: boolean;
  missionTitle: string; missionProgress: number; missionGoal: number;
  missionReward: number; missionLevel: number;
  locks: number; multiball: boolean; ballSave: number; tilt: number; tilted: boolean;
  stats: { missions: number; maxCombo: number; ramps: number; captures: number; jackpots: number; skillShots: number; dropBanks: number; spinnerSpins: number; laneBonuses: number };
}

function hudFrom(s: PinballState): HudState {
  const mission = missionInfo(s);
  return {
    score: s.score,
    balls: s.ballsLeft,
    multiplier: s.multiplier,
    combo: s.combo,
    comboFrac: Math.round((s.comboTimer / COMBO_WINDOW) * 20) / 20,
    power: Math.round(s.power * 20) / 20,
    phase: s.phase,
    over: s.over,
    missionTitle: mission.def.title,
    missionProgress: mission.progress,
    missionGoal: mission.goal,
    missionReward: mission.reward,
    missionLevel: s.missionLevel,
    locks: s.locks,
    multiball: s.multiball,
    ballSave: Math.ceil(s.ballSaveT * 2) / 2,
    tilt: Math.round(s.tiltMeter / 5) * 5,
    tilted: s.tilted,
    stats: {
      missions: s.stats.missionsCompleted,
      maxCombo: s.stats.maxCombo,
      ramps: s.stats.rampCount,
      captures: s.stats.captures,
      jackpots: s.stats.jackpots,
      skillShots: s.stats.skillShots,
      dropBanks: s.stats.dropBanks,
      spinnerSpins: s.stats.spinnerSpins,
      laneBonuses: s.stats.laneBonuses,
    },
  };
}

function loadTableId(): PinballTableId {
  try { return pinballTable(window.localStorage.getItem(TABLE_KEY)).id; } catch { return 'neon'; }
}
function loadRecord(tableId: PinballTableId): number {
  try {
    const own = Number(window.localStorage.getItem(`${RECORD_KEY}-${tableId}`)) || 0;
    // recorde antigo (antes das mesas) vale como recorde da Neon
    if (own === 0 && tableId === 'neon') return Number(window.localStorage.getItem(RECORD_KEY)) || 0;
    return own;
  } catch { return 0; }
}

export default function Pinball({ onBack }: { onBack: () => void }) {
  const [tableId, setTableId] = useState<PinballTableId>(loadTableId);
  const theme = THEMES[tableId];
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tableRef = useRef<{ canvas: HTMLCanvasElement; key: string } | null>(null);
  const simRef = useRef<PinballState>(createPinball(tableId));
  const keysRef = useRef({ left: false, right: false, launch: false });
  const touchRef = useRef({ left: new Set<number>(), right: new Set<number>(), launch: false });
  const pointersRef = useRef(new Map<number, { x: number; y: number; nudged: boolean }>());
  const nudgeRef = useRef({ left: false, right: false, up: false });
  const trailsRef = useRef(new Map<Ball, { x: number; y: number }[]>());
  const particlesRef = useRef<Particle[]>([]);
  const soundRef = useRef<PinballSound | null>(null);
  if (!soundRef.current) soundRef.current = new PinballSound();
  const runningRef = useRef(false);
  const recordedRef = useRef(false);
  const hudKeyRef = useRef('');
  const reducedRef = useRef(
    typeof window !== 'undefined'
    && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  );
  const [running, setRunning] = useState(false);
  const [started, setStarted] = useState(false);
  const [hud, setHud] = useState<HudState>(() => hudFrom(simRef.current));
  const [record, setRecord] = useState(() => loadRecord(tableId));
  const [newRecord, setNewRecord] = useState(false);
  const [muted, setMuted] = useState(() => {
    try { return window.localStorage.getItem(SOUND_KEY) === '0'; } catch { return false; }
  });

  useEffect(() => {
    soundRef.current!.muted = muted;
    try { window.localStorage.setItem(SOUND_KEY, muted ? '0' : '1'); } catch { /* sem armazenamento */ }
  }, [muted]);

  const syncHud = useCallback(() => {
    const next = hudFrom(simRef.current);
    const key = JSON.stringify(next);
    if (key !== hudKeyRef.current) {
      hudKeyRef.current = key;
      setHud(next);
    }
  }, []);

  const paint = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== PIN_W * dpr) { canvas.width = PIN_W * dpr; canvas.height = PIN_H * dpr; }
    const cacheKey = `${tableId}:${dpr}`;
    if (!tableRef.current || tableRef.current.key !== cacheKey) {
      const table = document.createElement('canvas');
      table.width = PIN_W * dpr;
      table.height = PIN_H * dpr;
      const tctx = table.getContext('2d');
      if (tctx) {
        tctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        paintStaticTable(tctx, theme, simRef.current.table);
      }
      tableRef.current = { canvas: table, key: cacheKey };
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw(ctx, simRef.current, tableRef.current.canvas, {
      visualT: performance.now() / 1000,
      reduced: reducedRef.current,
      trails: trailsRef.current,
      particles: particlesRef.current,
      theme,
    });
  }, [tableId, theme]);

  const setRunningBoth = useCallback((value: boolean) => {
    runningRef.current = value;
    setRunning(value);
  }, []);

  const resetGame = useCallback((id: PinballTableId = tableId) => {
    keysRef.current = { left: false, right: false, launch: false };
    touchRef.current = { left: new Set(), right: new Set(), launch: false };
    pointersRef.current.clear();
    nudgeRef.current = { left: false, right: false, up: false };
    simRef.current = createPinball(id);
    trailsRef.current.clear();
    particlesRef.current = [];
    recordedRef.current = false;
    hudKeyRef.current = '';
    setNewRecord(false);
    syncHud();
    paint();
  }, [paint, syncHud, tableId]);

  const start = useCallback(() => {
    soundRef.current!.ensure();
    if (simRef.current.over) resetGame();
    setStarted(true);
    setRunningBoth(true);
  }, [resetGame, setRunningBoth]);

  const restart = useCallback(() => {
    soundRef.current!.ensure();
    resetGame();
    setStarted(true);
    setRunningBoth(true);
  }, [resetGame, setRunningBoth]);

  // Trocar de mesa salva a escolha no aparelho e monta a mesa nova. Na tela
  // inicial só troca o cenário; no meio do jogo (pausa/fim) já começa a
  // partida nova na mesa escolhida.
  const selectTable = useCallback((id: PinballTableId) => {
    soundRef.current!.ensure();
    setTableId(id);
    try { window.localStorage.setItem(TABLE_KEY, id); } catch { /* sem armazenamento */ }
    setRecord(loadRecord(id));
    resetGame(id);
    if (started) {
      setRunningBoth(true);
    }
  }, [resetGame, setRunningBoth, started]);

  // laço principal: física quando rodando, luzes/partículas sempre (attract)
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const s = simRef.current;
      if (runningRef.current && !s.over) {
        const nudge = nudgeRef.current;
        stepPinball(s, {
          left: keysRef.current.left || touchRef.current.left.size > 0,
          right: keysRef.current.right || touchRef.current.right.size > 0,
          launch: keysRef.current.launch || touchRef.current.launch,
          nudgeLeft: nudge.left,
          nudgeRight: nudge.right,
          nudgeUp: nudge.up,
        }, dt);
        nudgeRef.current = { left: false, right: false, up: false };
        soundRef.current!.pitch = theme.pitch;
        for (const event of s.events) {
          soundRef.current!.play(event);
          spawnParticles(particlesRef.current, event, s, reducedRef.current, theme);
        }
        s.events.length = 0;
        // rastros por bola
        const alive = new Set(s.balls);
        for (const ball of [...trailsRef.current.keys()]) {
          if (!alive.has(ball)) trailsRef.current.delete(ball);
        }
        for (const ball of s.balls) {
          let trail = trailsRef.current.get(ball);
          if (!trail) { trail = []; trailsRef.current.set(ball, trail); }
          const lastPoint = trail[trail.length - 1];
          if (lastPoint && Math.hypot(ball.x - lastPoint.x, ball.y - lastPoint.y) > 64) trail.length = 0;
          trail.push({ x: ball.x, y: ball.y });
          const maxTrail = ball.mode === 'jogando'
            ? Math.max(5, Math.min(14, Math.round(Math.hypot(ball.vx, ball.vy) / 130)))
            : 5;
          while (trail.length > maxTrail) trail.shift();
        }
        syncHud();
        if (s.over && !recordedRef.current) {
          recordedRef.current = true;
          setRunningBoth(false);
          setRecord(prev => {
            const best = Math.max(prev, s.score);
            setNewRecord(s.score > prev && prev > 0);
            try { window.localStorage.setItem(`${RECORD_KEY}-${tableId}`, String(best)); } catch { /* sem armazenamento */ }
            return best;
          });
        }
      }
      particlesRef.current = stepParticles(particlesRef.current, dt);
      paint();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [paint, setRunningBoth, syncHud, tableId, theme]);

  useEffect(() => {
    const isLeft = (e: KeyboardEvent) => e.key === 'ArrowLeft' || e.key === 'z' || e.key === 'Z' || e.key === 'a' || e.key === 'A';
    const isRight = (e: KeyboardEvent) => e.key === 'ArrowRight' || e.key === '/' || e.key === 'd' || e.key === 'D';
    const isLaunch = (e: KeyboardEvent) => e.key === ' ' || e.key === 'ArrowDown' || e.key === 's' || e.key === 'S';
    const down = (e: KeyboardEvent) => {
      if (isLeft(e)) { keysRef.current.left = true; e.preventDefault(); }
      if (isRight(e)) { keysRef.current.right = true; e.preventDefault(); }
      if (isLaunch(e)) {
        keysRef.current.launch = true;
        e.preventDefault();
        if (!runningRef.current && !e.repeat) start();
      }
      if (!e.repeat) {
        // empurrão só com o jogo rodando (senão dispararia ao despausar)
        if (runningRef.current && (e.code === 'ShiftLeft' || e.key === 'q' || e.key === 'Q')) nudgeRef.current.left = true;
        if (runningRef.current && (e.code === 'ShiftRight' || e.key === 'e' || e.key === 'E')) nudgeRef.current.right = true;
        if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W' || e.key === 'x' || e.key === 'X') {
          if (runningRef.current) nudgeRef.current.up = true;
          e.preventDefault();
        }
        if (e.key === 'Enter' && !runningRef.current) start();
        if (e.key === 'm' || e.key === 'M') setMuted(m => !m);
      }
      if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
        if (started && !simRef.current.over) setRunningBoth(!runningRef.current);
      }
    };
    const up = (e: KeyboardEvent) => {
      if (isLeft(e)) keysRef.current.left = false;
      if (isRight(e)) keysRef.current.right = false;
      if (isLaunch(e)) keysRef.current.launch = false;
    };
    const blur = () => {
      keysRef.current = { left: false, right: false, launch: false };
      touchRef.current = { left: new Set(), right: new Set(), launch: false };
    };
    const visibility = () => { if (document.hidden) setRunningBoth(false); };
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
  }, [setRunningBoth, start, started]);

  // toque na mesa: lados = palhetas; deslizar = empurrão na direção do gesto
  const canvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    soundRef.current!.ensure();
    const rect = e.currentTarget.getBoundingClientRect();
    const left = e.clientX - rect.left < rect.width / 2;
    (left ? touchRef.current.left : touchRef.current.right).add(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY, nudged: false });
    e.currentTarget.setPointerCapture?.(e.pointerId);
    if (!runningRef.current) start();
  };
  const canvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pointer = pointersRef.current.get(e.pointerId);
    if (!pointer || pointer.nudged || !runningRef.current) return;
    const dx = e.clientX - pointer.x;
    const dy = e.clientY - pointer.y;
    if (Math.abs(dx) < 44 && dy > -44) return;
    pointer.nudged = true;
    touchRef.current.left.delete(e.pointerId);
    touchRef.current.right.delete(e.pointerId);
    if (Math.abs(dx) >= Math.abs(dy)) {
      if (dx < 0) nudgeRef.current.left = true; else nudgeRef.current.right = true;
    } else {
      nudgeRef.current.up = true;
    }
  };
  const canvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    touchRef.current.left.delete(e.pointerId);
    touchRef.current.right.delete(e.pointerId);
    pointersRef.current.delete(e.pointerId);
  };

  const tableSelector = (
    <div className="pinball-tables" role="group" aria-label="Escolher a mesa">
      {PINBALL_TABLES.map(table => (
        <button
          key={table.id}
          type="button"
          className={`pinball-table-btn${table.id === tableId ? ' pinball-table-btn--on' : ''}`}
          aria-pressed={table.id === tableId}
          title={table.tagline}
          onClick={() => selectTable(table.id)}
        >
          <i style={{ background: THEMES[table.id].swatch }} aria-hidden />
          <span>{table.name}</span>
          <small>{table.letters}</small>
        </button>
      ))}
    </div>
  );

  const launchLabel = hud.phase === 'lancador'
    ? (hud.power > 0 ? `FORÇA ${Math.round(hud.power * 100)}%` : 'SEGURE PRA LANÇAR')
    : 'LANÇAR';
  const inSkillZone = hud.phase === 'lancador' && hud.power >= SKILL_ZONE[0] && hud.power <= SKILL_ZONE[1];

  return (
    <section className="pinball">
      <GameHud title="Neon Pinball" onBack={onBack}>
        <span className="hud-status">
          {hud.score.toLocaleString('pt-BR')} pts
          {' · '}<span aria-label={`${hud.balls} bolas`}>{'●'.repeat(Math.max(0, hud.balls))}{'○'.repeat(Math.max(0, 3 - hud.balls))}</span>
          {hud.multiplier > 1 && <> · <b className="pinball-mult">{hud.multiplier}x</b></>}
          {record > 0 && <> · recorde {Math.max(record, hud.score).toLocaleString('pt-BR')}</>}
        </span>
        <button type="button" className="hud-btn pinball-hud-table"
          onClick={() => { if (started && running) setRunningBoth(false); }}
          aria-label={`Mesa ${pinballTable(tableId).name}. Trocar de mesa`}
          title="Trocar de mesa (pausa o jogo)">
          <Layers size={16} aria-hidden /><span>{pinballTable(tableId).name}</span>
        </button>
        <button type="button" className="hud-btn" onClick={() => setMuted(m => !m)}
          aria-label={muted ? 'Ligar o som' : 'Desligar o som'} title={muted ? 'Ligar o som (M)' : 'Desligar o som (M)'}>
          {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
        </button>
        <button type="button" className="hud-btn" onClick={() => (running ? setRunningBoth(false) : start())}
          aria-label={running ? 'Pausar' : 'Jogar'} title={running ? 'Pausar' : 'Jogar'}>
          {running ? <Pause size={18} /> : <Play size={18} />}
        </button>
        <button type="button" className="hud-btn" onClick={restart} aria-label="Nova partida" title="Nova partida">
          <RotateCcw size={18} />
        </button>
      </GameHud>
      <div className={`pinball-table pinball-table--${tableId}${hud.multiball ? ' pinball-table--multi' : ''}`}>
        <div className="pinball-bar" aria-live="off">
          <span className="pinball-mission">
            <Target size={14} aria-hidden />
            <b>{hud.missionTitle}</b>
            {hud.missionGoal <= 8 ? (
              <span className="pinball-pips" aria-label={`${hud.missionProgress} de ${hud.missionGoal}`}>
                {Array.from({ length: hud.missionGoal }, (_, i) => (
                  <i key={i} className={i < hud.missionProgress ? 'on' : ''} />
                ))}
              </span>
            ) : (
              <span className="pinball-mission-count">{hud.missionProgress}/{hud.missionGoal}</span>
            )}
            <span className="pinball-mission-reward">
              +{hud.missionReward.toLocaleString('pt-BR')}{hud.missionLevel > 1 ? ` · nv.${hud.missionLevel}` : ''}
            </span>
          </span>
          <span className="pinball-bar-right">
            {hud.combo >= 2 && (
              <span className="pinball-combo">
                COMBO x{hud.combo}
                <span className="pinball-combo-bar"><i style={{ width: `${hud.comboFrac * 100}%` }} /></span>
              </span>
            )}
            {hud.multiball ? (
              <span className="pinball-multi-badge"><Zap size={13} aria-hidden /> MULTIBALL</span>
            ) : (
              <span className="pinball-locks" title="Capturas do Núcleo rumo ao multiball">
                Núcleo
                <span className="pinball-pips pinball-pips--core" aria-label={`${hud.locks} de ${LOCKS_FOR_MULTIBALL} travas`}>
                  {Array.from({ length: LOCKS_FOR_MULTIBALL }, (_, i) => (
                    <i key={i} className={i < hud.locks ? 'on' : ''} />
                  ))}
                </span>
              </span>
            )}
            {hud.tilt > 0 && (
              <span className={`pinball-tilt${hud.tilt >= 55 ? ' pinball-tilt--warn' : ''}`} title="Risco de TILT">
                TILT
                <span className="pinball-tilt-bar"><i style={{ width: `${(hud.tilt / TILT_LIMIT) * 100}%` }} /></span>
              </span>
            )}
          </span>
        </div>
        <canvas
          ref={canvasRef}
          className="pinball-canvas"
          width={PIN_W}
          height={PIN_H}
          aria-label={`Mesa ${pinballTable(tableId).name} do Neon Pinball. Toque nos lados para as palhetas, deslize para empurrar a mesa.`}
          onPointerDown={canvasPointerDown}
          onPointerMove={canvasPointerMove}
          onPointerUp={canvasPointerUp}
          onPointerCancel={canvasPointerUp}
          onContextMenu={e => e.preventDefault()}
        />
        {!started && (
          <div className="pinball-over pinball-over--start">
            <b>Neon Pinball</b>
            <span>Três mesas pra escolher. Complete missões, acenda as letras pra multiplicar, derrube o banco que guarda o Núcleo e capture 3 vezes pra soltar o <strong>MULTIBALL</strong> com jackpot.</span>
            {tableSelector}
            <small className="pinball-table-tag">{pinballTable(tableId).tagline}</small>
            <ul className="pinball-how">
              <li><kbd>◀</kbd><kbd>▶</kbd> ou toque nos lados — palhetas (segure pra segurar a bola)</li>
              <li><kbd>ESPAÇO</kbd> segure e solte na <em>zona dourada</em> — skill shot</li>
              <li><kbd>Q</kbd>/<kbd>E</kbd>/<kbd>W</kbd> ou deslize — empurrão (exagerou, é TILT!)</li>
              <li>Banco de alvos, spinner e pistas laterais também pontuam e viram missão</li>
              <li>3 bolas · ball save no lançamento · bola extra aos 75.000</li>
            </ul>
            <button type="button" className="primary" onClick={start}>
              <Play size={18} fill="currentColor" /> Jogar
            </button>
            {record > 0 && <small>Recorde na mesa {pinballTable(tableId).name}: {record.toLocaleString('pt-BR')} pontos</small>}
          </div>
        )}
        {started && !running && !hud.over && (
          <div className="pinball-over">
            <b>Pausado</b>
            <button type="button" className="primary" onClick={start}>Continuar</button>
            {tableSelector}
            <small>Trocar de mesa começa uma partida nova · P pausa · M som</small>
          </div>
        )}
        {hud.over && (
          <div className="pinball-over">
            <b>Fim de jogo</b>
            <span className="pinball-final-score">{hud.score.toLocaleString('pt-BR')} pontos</span>
            {newRecord
              ? <span className="pinball-record">Novo recorde!</span>
              : <span>Recorde {Math.max(record, hud.score).toLocaleString('pt-BR')}</span>}
            <dl className="pinball-stats">
              <div><dt>Missões</dt><dd>{hud.stats.missions}</dd></div>
              <div><dt>Combo máx.</dt><dd>x{hud.stats.maxCombo}</dd></div>
              <div><dt>Rampas</dt><dd>{hud.stats.ramps}</dd></div>
              <div><dt>Núcleo</dt><dd>{hud.stats.captures}</dd></div>
              <div><dt>Jackpots</dt><dd>{hud.stats.jackpots}</dd></div>
              <div><dt>Skill shots</dt><dd>{hud.stats.skillShots}</dd></div>
              <div><dt>Bancos</dt><dd>{hud.stats.dropBanks}</dd></div>
              <div><dt>Spinner</dt><dd>{hud.stats.spinnerSpins}</dd></div>
              <div><dt>Pistas</dt><dd>{hud.stats.laneBonuses}</dd></div>
            </dl>
            {tableSelector}
            <button type="button" className="primary" onClick={restart}>Jogar de novo</button>
          </div>
        )}
        <div className="pinball-pad">
          <button type="button" className="secondary pinball-flip" aria-label="Palheta esquerda"
            onPointerDown={e => { e.preventDefault(); soundRef.current!.ensure(); touchRef.current.left.add(-1); if (!running) start(); }}
            onPointerUp={() => touchRef.current.left.delete(-1)}
            onPointerLeave={() => touchRef.current.left.delete(-1)}
            onPointerCancel={() => touchRef.current.left.delete(-1)}
            onContextMenu={e => e.preventDefault()}>◀</button>
          <button type="button" className="secondary pinball-nudge" aria-label="Empurrar a mesa para cima (cuidado com o TILT)"
            title="Empurrão (W) — exagerou, é TILT"
            onPointerDown={e => { e.preventDefault(); soundRef.current!.ensure(); if (runningRef.current) nudgeRef.current.up = true; }}
            onContextMenu={e => e.preventDefault()}>
            <Zap size={16} aria-hidden /><span>EMPURRÃO</span>
          </button>
          <button type="button" className={`primary pinball-launch${inSkillZone ? ' pinball-launch--zone' : ''}`}
            aria-label="Segurar para carregar e soltar para lançar"
            onPointerDown={e => { e.preventDefault(); soundRef.current!.ensure(); touchRef.current.launch = true; if (!running) start(); }}
            onPointerUp={() => { touchRef.current.launch = false; }}
            onPointerLeave={() => { touchRef.current.launch = false; }}
            onPointerCancel={() => { touchRef.current.launch = false; }}
            onContextMenu={e => e.preventDefault()}>{inSkillZone ? 'SOLTE! SKILL SHOT' : launchLabel}</button>
          <button type="button" className="secondary pinball-flip" aria-label="Palheta direita"
            onPointerDown={e => { e.preventDefault(); soundRef.current!.ensure(); touchRef.current.right.add(-2); if (!running) start(); }}
            onPointerUp={() => touchRef.current.right.delete(-2)}
            onPointerLeave={() => touchRef.current.right.delete(-2)}
            onPointerCancel={() => touchRef.current.right.delete(-2)}
            onContextMenu={e => e.preventDefault()}>▶</button>
        </div>
      </div>
    </section>
  );
}
