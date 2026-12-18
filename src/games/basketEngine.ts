// Motor puro do Street Basket da casa: duelo de arremessos de rua contra a
// CPU, alternando na mesma posição a cada rodada. Física de projétil com
// colisão na tabela, no aro e no chão; cesta só conta atravessando o aro de
// cima para baixo. Sem DOM; o desenho fica em StreetBasket.tsx.

export const BASKET_W = 960;
export const BASKET_H = 540;
export const GROUND_Y = 474;
export const BALL_R = 15;
export const GRAVITY = 760; // px/s² (escala da quadra desenhada)
export const SHOTS_EACH = 10;
export const MAX_EXTRA_ROUNDS = 5; // morte súbita em caso de empate

// Aro: centro, altura e meia-largura (pontas onde a bola bate).
export const RIM = { x: 806, y: 206, half: 34, tipR: 4 };
// Tabela e poste (retângulos de colisão).
export const BOARD = { x: 842, y: 124, w: 14, h: 110 };
export const POLE = { x: 860, y: 218, w: 13, h: GROUND_Y - 218 };

export type BasketLevel = 'facil' | 'medio' | 'dificil';
export type BasketTurn = 'voce' | 'cpu';
export type BasketPhase = 'mirando' | 'voando' | 'espera' | 'fim';

export interface BasketSpot {
  id: string;
  label: string;
  x: number; // onde o arremessador pisa
  points: 2 | 3;
  arc: number; // ângulo de referência da posição (perto pede arco alto)
}

// Posições da quadra de rua, da cesta para longe: dentro do arco vale 2,
// de fora vale 3. Os dois arremessam da mesma posição em cada rodada.
export const SPOTS: readonly BasketSpot[] = [
  { id: 'garrafao', label: 'Garrafão', x: 640, points: 2, arc: 72 },
  { id: 'meia-distancia', label: 'Meia-distância', x: 545, points: 2, arc: 65 },
  { id: 'lance-livre', label: 'Lance livre', x: 455, points: 2, arc: 60 },
  { id: 'arco', label: 'No arco', x: 355, points: 3, arc: 57 },
  { id: 'longe', label: 'De longe', x: 250, points: 3, arc: 55 },
  { id: 'meio-campo', label: 'Quase do meio', x: 155, points: 3, arc: 54 },
];

// Amplitude do erro da CPU ao mirar (graus e pontos de força), por nível.
export const CPU_SKILL: Record<BasketLevel, { angleSigma: number; powerSigma: number; label: string }> = {
  facil: { angleSigma: 5.8, powerSigma: 9.4, label: 'Fácil' },
  medio: { angleSigma: 3.9, powerSigma: 6.2, label: 'Médio' },
  dificil: { angleSigma: 1.9, powerSigma: 3.1, label: 'Difícil' },
};

export interface BasketBall {
  x: number; y: number; vx: number; vy: number;
  spin: number; // rotação visual (rad)
  bounces: number;
  scored: boolean;
  touchedRim: boolean;
  touchedBoard: boolean;
}

export interface BasketParticle {
  x: number; y: number; vx: number; vy: number; t: number; color: string;
}

export interface BasketState {
  level: BasketLevel;
  phase: BasketPhase;
  turn: BasketTurn;
  round: number; // rodada atual, 1..SHOTS_EACH (+ extras na morte súbita)
  sequence: number[]; // índice da posição de cada rodada
  scores: Record<BasketTurn, number>;
  makes: Record<BasketTurn, number>;
  shotsTaken: Record<BasketTurn, number>;
  streak: Record<BasketTurn, number>;
  bestStreak: number; // maior sequência do jogador na partida
  aim: { angleDeg: number; power: number };
  ball: BasketBall;
  flightT: number;
  waitT: number;
  cpuT: number; // tempo mirando antes de a CPU arremessar
  netPulse: number; // 1 logo após a cesta, decai (rede balançando)
  particles: BasketParticle[];
  message: string;
  messageT: number;
  lastShot: { by: BasketTurn; made: boolean; points: number; swish: boolean } | null;
  over: boolean;
  winner: BasketTurn | 'empate' | null;
  time: number;
  rng: () => number;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function currentSpot(s: BasketState): BasketSpot {
  const idx = s.sequence[Math.min(s.round - 1, s.sequence.length - 1)] ?? 2;
  return SPOTS[idx];
}

/** Ponto de onde a bola sai da mão do arremessador na posição. */
export function launchPoint(spot: BasketSpot): { x: number; y: number } {
  return { x: spot.x + 20, y: GROUND_Y - 118 };
}

/** Força (0..100) vira velocidade inicial; ângulo em graus acima da horizontal. */
export function aimVelocity(angleDeg: number, power: number): { vx: number; vy: number; speed: number } {
  const speed = 90 + 7.8 * clamp(power, 0, 100);
  const rad = (clamp(angleDeg, 5, 85) * Math.PI) / 180;
  return { vx: speed * Math.cos(rad), vy: -speed * Math.sin(rad), speed };
}

/**
 * Força exata para a bola passar pelo centro do aro com o ângulo dado
 * (equação do projétil). A CPU mira daqui e erra conforme o nível; o
 * jogador descobre no arraste, com só o começo da trajetória desenhado.
 */
export function idealPower(spot: BasketSpot, angleDeg: number): number {
  const from = launchPoint(spot);
  const dx = RIM.x - from.x;
  const dy = from.y - RIM.y; // quanto o aro está acima da mão
  const rad = (clamp(angleDeg, 20, 80) * Math.PI) / 180;
  const denom = 2 * Math.cos(rad) ** 2 * (dx * Math.tan(rad) - dy);
  if (denom <= 0) return 100;
  const speed = Math.sqrt((GRAVITY * dx * dx) / denom);
  return clamp((speed - 90) / 7.8, 0, 100);
}

function defaultAim(spot: BasketSpot): { angleDeg: number; power: number } {
  // Começa perto, mas curto: ajustar é o jogo.
  return { angleDeg: spot.arc, power: Math.round(idealPower(spot, spot.arc) * 0.94) };
}

function shuffledSequence(rng: () => number): number[] {
  // Todas as posições entram, com reforço das de 3 pontos no fim da lista.
  const bag = [0, 1, 2, 3, 4, 5, 2, 3, 4, 5];
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  return bag.slice(0, SHOTS_EACH);
}

function freshBall(spot: BasketSpot): BasketBall {
  const from = launchPoint(spot);
  return {
    x: from.x, y: from.y, vx: 0, vy: 0, spin: 0,
    bounces: 0, scored: false, touchedRim: false, touchedBoard: false,
  };
}

export function createBasket(level: BasketLevel = 'medio', rng: () => number = Math.random): BasketState {
  const sequence = shuffledSequence(rng);
  const spot = SPOTS[sequence[0]];
  return {
    level,
    phase: 'mirando',
    turn: 'voce',
    round: 1,
    sequence,
    scores: { voce: 0, cpu: 0 },
    makes: { voce: 0, cpu: 0 },
    shotsTaken: { voce: 0, cpu: 0 },
    streak: { voce: 0, cpu: 0 },
    bestStreak: 0,
    aim: defaultAim(spot),
    ball: freshBall(spot),
    flightT: 0,
    waitT: 0,
    cpuT: 0,
    netPulse: 0,
    particles: [],
    message: '',
    messageT: 0,
    lastShot: null,
    over: false,
    winner: null,
    time: 0,
    rng,
  };
}

export function setAim(s: BasketState, angleDeg: number, power: number): void {
  s.aim.angleDeg = clamp(angleDeg, 20, 80);
  s.aim.power = clamp(power, 5, 100);
}

/** Começo da trajetória (só gravidade) para a mira desenhada na tela. */
export function previewPoints(s: BasketState, count = 11, step = 0.055): { x: number; y: number }[] {
  const from = launchPoint(currentSpot(s));
  const { vx, vy } = aimVelocity(s.aim.angleDeg, s.aim.power);
  const pts: { x: number; y: number }[] = [];
  for (let i = 1; i <= count; i++) {
    const t = i * step;
    pts.push({ x: from.x + vx * t, y: from.y + vy * t + 0.5 * GRAVITY * t * t });
  }
  return pts;
}

// Erro aproximadamente normal em [-1, 1], concentrado no meio.
function gauss(rng: () => number): number {
  return (rng() + rng() + rng() - 1.5) / 1.5;
}

/** Mira da CPU: o arremesso perfeito com o erro do nível por cima. */
export function cpuAimFor(
  spot: BasketSpot, level: BasketLevel, rng: () => number,
): { angleDeg: number; power: number } {
  const skill = CPU_SKILL[level];
  const angleDeg = spot.arc + gauss(rng) * skill.angleSigma * 1.6;
  const power = idealPower(spot, spot.arc) + gauss(rng) * skill.powerSigma * 1.6;
  return { angleDeg: clamp(angleDeg, 20, 80), power: clamp(power, 5, 100) };
}

/** Arremessa com a mira atual. Só na vez de mirar; devolve se saiu. */
export function shoot(s: BasketState): boolean {
  if (s.phase !== 'mirando' || s.over) return false;
  const spot = currentSpot(s);
  const from = launchPoint(spot);
  const { vx, vy } = aimVelocity(s.aim.angleDeg, s.aim.power);
  s.ball = { ...freshBall(spot), x: from.x, y: from.y, vx, vy };
  s.phase = 'voando';
  s.flightT = 0;
  s.shotsTaken[s.turn] += 1;
  s.message = '';
  s.messageT = 0;
  return true;
}

function burst(s: BasketState, x: number, y: number): void {
  const colors = ['#ffd23f', '#ff8c1a', '#3fd0c9', '#ffffff', '#ff5d8f'];
  for (let i = 0; i < 26; i++) {
    const ang = s.rng() * Math.PI * 2;
    const speed = 60 + s.rng() * 230;
    s.particles.push({
      x, y,
      vx: Math.cos(ang) * speed,
      vy: Math.sin(ang) * speed - 90,
      t: 0.85,
      color: colors[i % colors.length],
    });
  }
}

function onScore(s: BasketState): void {
  const spot = currentSpot(s);
  const swish = !s.ball.touchedRim && !s.ball.touchedBoard;
  s.ball.scored = true;
  // A rede segura a bola: mata o embalo lateral e guia para baixo.
  s.ball.vx *= 0.3;
  s.ball.vy = Math.max(s.ball.vy * 0.45, 150);
  s.ball.x += (RIM.x - s.ball.x) * 0.35;
  s.netPulse = 1;
  s.scores[s.turn] += spot.points;
  s.makes[s.turn] += 1;
  s.streak[s.turn] += 1;
  if (s.turn === 'voce') s.bestStreak = Math.max(s.bestStreak, s.streak.voce);
  s.lastShot = { by: s.turn, made: true, points: spot.points, swish };
  s.message = swish
    ? `SWISH! +${spot.points}`
    : s.ball.touchedBoard
      ? `Na tabela e dentro! +${spot.points}`
      : `Cesta! +${spot.points}`;
  if (s.streak[s.turn] >= 3) s.message += ` · ${s.streak[s.turn]} seguidas`;
  s.messageT = 1.6;
  burst(s, RIM.x, RIM.y + 8);
}

function collideRect(s: BasketState, rect: { x: number; y: number; w: number; h: number }): void {
  const b = s.ball;
  const cx = clamp(b.x, rect.x, rect.x + rect.w);
  const cy = clamp(b.y, rect.y, rect.y + rect.h);
  let dx = b.x - cx;
  let dy = b.y - cy;
  let dist = Math.hypot(dx, dy);
  if (dist >= BALL_R) return;
  if (dist < 0.001) { dx = -1; dy = 0; dist = 1; } // centro dentro do retângulo
  const nx = dx / dist;
  const ny = dy / dist;
  b.x = cx + nx * BALL_R;
  b.y = cy + ny * BALL_R;
  const vn = b.vx * nx + b.vy * ny;
  if (vn < 0) {
    const restitution = 0.55;
    b.vx -= (1 + restitution) * vn * nx;
    b.vy -= (1 + restitution) * vn * ny;
    b.vx *= 0.94;
    b.vy *= 0.94;
  }
  if (rect === BOARD) b.touchedBoard = true;
}

function collideRimTip(s: BasketState, tipX: number): void {
  const b = s.ball;
  // Raio de colisão um pouco menor que o desenho: o aro perdoa a raspada.
  const minDist = BALL_R - 3 + RIM.tipR;
  const dx = b.x - tipX;
  const dy = b.y - RIM.y;
  const dist = Math.hypot(dx, dy);
  if (dist >= minDist || dist < 0.001) return;
  const nx = dx / dist;
  const ny = dy / dist;
  b.x = tipX + nx * minDist;
  b.y = RIM.y + ny * minDist;
  const vn = b.vx * nx + b.vy * ny;
  if (vn < 0) {
    const restitution = 0.48;
    b.vx -= (1 + restitution) * vn * nx;
    b.vy -= (1 + restitution) * vn * ny;
    b.vx *= 0.92;
    b.vy *= 0.92;
  }
  b.touchedRim = true;
}

function stepBall(s: BasketState, dt: number): void {
  const b = s.ball;
  const prevY = b.y;
  b.vy += GRAVITY * dt;
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  b.spin += (b.vx / BALL_R) * dt;

  // Cesta: atravessar o plano do aro descendo, com o centro dentro dele.
  if (!b.scored && s.phase === 'voando' && b.vy > 0
    && prevY <= RIM.y && b.y > RIM.y
    && Math.abs(b.x - RIM.x) <= RIM.half - 7) {
    onScore(s);
  }

  if (!b.scored) {
    collideRect(s, BOARD);
    collideRect(s, POLE);
    collideRimTip(s, RIM.x - RIM.half);
    collideRimTip(s, RIM.x + RIM.half);
  }

  // Paredes da quadra de rua (grade dos lados).
  if (b.x < BALL_R) { b.x = BALL_R; b.vx = Math.abs(b.vx) * 0.55; }
  if (b.x > BASKET_W - BALL_R) { b.x = BASKET_W - BALL_R; b.vx = -Math.abs(b.vx) * 0.55; }
  if (b.y < BALL_R) { b.y = BALL_R; b.vy = Math.abs(b.vy) * 0.5; }

  // Chão: quica perdendo energia, depois rola até parar.
  if (b.y + BALL_R >= GROUND_Y) {
    b.y = GROUND_Y - BALL_R;
    if (Math.abs(b.vy) > 110) {
      b.vy = -b.vy * 0.62;
      b.vx *= 0.86;
      b.bounces += 1;
    } else {
      b.vy = 0;
      b.vx *= Math.max(0, 1 - 2.6 * dt);
      if (Math.abs(b.vx) < 6) b.vx = 0;
    }
  }
}

function resolveShot(s: BasketState): void {
  if (!s.ball.scored) {
    s.streak[s.turn] = 0;
    s.lastShot = { by: s.turn, made: false, points: 0, swish: false };
    s.message = !s.ball.touchedRim && !s.ball.touchedBoard
      ? 'Airball! Nem encostou'
      : s.ball.touchedRim
        ? 'Bateu no aro e saiu'
        : 'Na tabela e fora';
    s.messageT = 1.6;
  }
  s.phase = 'espera';
  s.waitT = 0.75;
}

function nextTurn(s: BasketState): void {
  if (s.turn === 'voce') {
    s.turn = 'cpu';
    s.cpuT = 0.85;
  } else {
    // Rodada completa: os dois arremessaram da mesma posição.
    const decided = s.scores.voce !== s.scores.cpu;
    const lastRound = SHOTS_EACH + MAX_EXTRA_ROUNDS;
    if ((s.round >= SHOTS_EACH && decided) || s.round >= lastRound) {
      s.phase = 'fim';
      s.over = true;
      s.winner = s.scores.voce > s.scores.cpu ? 'voce'
        : s.scores.cpu > s.scores.voce ? 'cpu' : 'empate';
      s.message = s.winner === 'voce' ? 'Você venceu o duelo!'
        : s.winner === 'cpu' ? 'A CPU levou essa' : 'Empate na rua';
      s.messageT = 99;
      return;
    }
    s.round += 1;
    if (s.round > s.sequence.length) {
      s.sequence.push(Math.floor(s.rng() * SPOTS.length));
    }
    if (s.round === SHOTS_EACH + 1) {
      s.message = 'Empate! Morte súbita';
      s.messageT = 1.8;
    }
    s.turn = 'voce';
  }
  s.phase = 'mirando';
  const spot = currentSpot(s);
  s.ball = freshBall(spot);
  s.aim = defaultAim(spot);
  if (s.turn === 'cpu') {
    const aim = cpuAimFor(spot, s.level, s.rng);
    s.aim = aim;
  }
}

export function stepBasket(s: BasketState, dtRaw: number): void {
  const dt = clamp(dtRaw, 0, 0.05);
  if (dt <= 0) return;
  s.time += dt;
  if (s.messageT > 0 && s.phase !== 'fim') s.messageT -= dt;
  if (s.netPulse > 0) s.netPulse = Math.max(0, s.netPulse - dt * 1.8);
  for (const p of s.particles) {
    p.t -= dt;
    p.vy += 520 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  s.particles = s.particles.filter(p => p.t > 0);

  if (s.phase === 'mirando') {
    if (s.turn === 'cpu') {
      s.cpuT -= dt;
      if (s.cpuT <= 0) shoot(s);
    }
    return;
  }
  if (s.phase === 'fim') {
    // A bola continua quicando atrás do resultado.
    const steps = Math.max(1, Math.ceil(dt / (1 / 240)));
    for (let i = 0; i < steps; i++) stepBall(s, dt / steps);
    return;
  }

  // Subpassos finos: a bola rápida não atravessa tabela nem aro.
  const steps = Math.max(1, Math.ceil(dt / (1 / 240)));
  for (let i = 0; i < steps; i++) stepBall(s, dt / steps);

  if (s.phase === 'voando') {
    s.flightT += dt;
    const b = s.ball;
    const rolling = b.vy === 0 && b.y + BALL_R >= GROUND_Y - 0.5 && Math.abs(b.vx) < 55;
    const done = (b.scored && b.y > RIM.y + 72)
      || (s.flightT > 0.9 && rolling)
      || (b.bounces >= 3 && b.y > GROUND_Y - 90)
      || s.flightT > 3.4;
    if (done) resolveShot(s);
  } else if (s.phase === 'espera') {
    s.waitT -= dt;
    if (s.waitT <= 0) nextTurn(s);
  }
}
