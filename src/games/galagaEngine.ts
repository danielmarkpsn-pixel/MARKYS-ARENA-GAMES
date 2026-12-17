// Motor puro do Galaga da casa: enxames entram por curvas até a formação,
// mergulhos com loop atirando, chefão com raio trator que captura a nave e
// resgate que vira nave dupla. Sem DOM; o desenho fica em Galaga.tsx.

export const GAL_W = 480;
export const GAL_H = 640;
export const PLAYER_Y = 592;
export const EXTRA_LIFE_AT = 10000;

export type Species = 'chefao' | 'borboleta' | 'abelha';
export type EnemyState = 'espera' | 'entrando' | 'formacao' | 'mergulho' | 'capturando' | 'morto';

export interface Enemy {
  id: number;
  species: Species;
  slotX: number;
  slotY: number;
  x: number;
  y: number;
  angle: number; // direção do movimento (rad)
  hp: number;
  state: EnemyState;
  delay: number; // espera antes de entrar
  waypoints: { x: number; y: number }[];
  wp: number;
  speed: number;
  speedFactor: number; // ritmo próprio de cada inimigo
  turnRate: number; // agilidade própria nas curvas
  curSpeed: number; // velocidade atual (acelera/desacelera suave)
  diveDelay: number; // escolta espera um instante antes de mergulhar
  beamLimit: number; // quanto tempo o raio trator fica aberto
  shootTimer: number;
  capturedShip: boolean; // chefão segurando a nave capturada
  beamT: number; // relógio do raio trator
  beamPhase: 'descendo' | 'raio' | 'subindo' | 'retorno';
  hoverX: number;
}

export interface Bullet { x: number; y: number; vx: number; vy: number; from: 'player' | 'enemy' }
export interface Burst { x: number; y: number; t: number; gold: boolean }

export interface GalagaState {
  enemies: Enemy[];
  bullets: Bullet[];
  bursts: Burst[];
  playerX: number;
  playerVx: number;
  dual: boolean;
  captured: { t: number; x: number; y: number; bossId: number } | null;
  rescue: { t: number; x: number; y: number } | null;
  score: number;
  lives: number;
  stage: number;
  over: boolean;
  message: string;
  messageT: number;
  time: number;
  sway: number;
  swayAmp: number; // amplitude do balanço da formação (varia por fase)
  swayFreq: number;
  swayPhase: number;
  diveTimer: number;
  beamTimer: number;
  fireCooldown: number;
  respawnTimer: number;
  invulnTimer: number;
  extraLifeGiven: boolean;
  stageClearT: number;
  rng: () => number;
}

export interface GalagaInput { move: -1 | 0 | 1; fire: boolean; targetX: number | null }

const SCORES: Record<Species, { formacao: number; mergulho: number }> = {
  abelha: { formacao: 50, mergulho: 100 },
  borboleta: { formacao: 80, mergulho: 160 },
  chefao: { formacao: 150, mergulho: 400 },
};

const rr = (rng: () => number, min: number, max: number) => min + rng() * (max - min);
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

function formationSlots(): { species: Species; x: number; y: number }[] {
  const slots: { species: Species; x: number; y: number }[] = [];
  const row = (species: Species, n: number, y: number) => {
    for (let i = 0; i < n; i++) slots.push({ species, x: GAL_W / 2 + (i - (n - 1) / 2) * 40, y });
  };
  row('chefao', 4, 96);
  row('borboleta', 8, 134);
  row('borboleta', 8, 170);
  row('abelha', 10, 206);
  row('abelha', 10, 242);
  return slots;
}

// Curvas de entrada: forma, lado, raio, profundidade e pontos sorteados
// por enxame e por inimigo — nenhuma onda entra igual à outra.
function entryPath(rng: () => number, slotX: number, slotY: number): { x: number; y: number }[] {
  const shape = Math.floor(rng() * 4);
  const m = rng() < 0.5 ? -1 : 1; // espelha
  const X = (x: number) => (m === 1 ? x : GAL_W - x);
  const jx = (x: number, amt = 42) => X(x + rr(rng, -amt, amt));
  const jy = (y: number, amt = 36) => y + rr(rng, -amt, amt);
  const slot = { x: slotX, y: slotY };
  switch (shape) {
    case 0: // entra pelo topo, loop largo de raio variável
      return [
        { x: jx(rr(rng, 30, 130), 10), y: -30 },
        { x: jx(170), y: jy(100) },
        { x: jx(330), y: jy(150) },
        { x: jx(365, 30), y: jy(rr(rng, 280, 400), 24) },
        { x: jx(185), y: jy(rr(rng, 380, 480), 24) },
        { x: jx(95, 30), y: jy(295) },
        slot,
      ];
    case 1: // entra por baixo, sobe em S de largura variável
      return [
        { x: X(-30), y: jy(rr(rng, 420, 520), 20) },
        { x: jx(150), y: jy(525, 26) },
        { x: jx(305), y: jy(400) },
        { x: jx(340, 30), y: jy(235) },
        { x: jx(205), y: jy(135) },
        slot,
      ];
    case 2: // entra pelo lado, mergulha fundo e volta
      return [
        { x: X(-30), y: jy(rr(rng, 110, 230), 20) },
        { x: jx(175), y: jy(215) },
        { x: jx(300), y: jy(rr(rng, 330, 450), 24) },
        { x: jx(420, 26), y: jy(300) },
        { x: jx(380, 30), y: jy(125) },
        slot,
      ];
    default: // entra pelo topo em espiral curta, sentido sorteado
      return [
        { x: jx(rr(rng, 350, 450), 10), y: -30 },
        { x: jx(330), y: jy(115) },
        { x: jx(155), y: jy(95) },
        { x: jx(115, 30), y: jy(rr(rng, 220, 320), 24) },
        { x: jx(265), y: jy(345) },
        slot,
      ];
  }
}

const baseSpeed = (stage: number) => 215 + stage * 9;

function buildStage(stage: number, rng: () => number): Enemy[] {
  const slots = formationSlots();
  // Ordem de entrada embaralhada: os enxames misturam espécies e posições
  // de um jeito diferente a cada fase/partida.
  const order = [...slots];
  for (let i = order.length - 1; i > 0; i--) {
    const k = Math.floor(rng() * (i + 1));
    [order[i], order[k]] = [order[k], order[i]];
  }
  // Tempos entre enxames sorteados, sem fila metronômica.
  const groupStart: number[] = [];
  let clock = rr(rng, 0.25, 0.6);
  for (let g = 0; g < Math.ceil(order.length / 8); g++) {
    groupStart.push(clock);
    clock += rr(rng, 1.05, 1.95);
  }
  return order.map((slot, i) => {
    const group = Math.floor(i / 8);
    const inGroup = i % 8;
    const path = entryPath(rng, slot.x, slot.y);
    const speedFactor = rr(rng, 0.9, 1.13);
    return {
      id: i,
      species: slot.species,
      slotX: slot.x,
      slotY: slot.y,
      x: path[0].x,
      y: path[0].y,
      angle: Math.PI / 2,
      hp: slot.species === 'chefao' ? 2 : 1,
      state: 'espera' as EnemyState,
      delay: groupStart[group] + inGroup * rr(rng, 0.15, 0.3),
      waypoints: path.slice(1),
      wp: 0,
      speed: baseSpeed(stage) * speedFactor,
      speedFactor,
      turnRate: rr(rng, 3.9, 5.1),
      curSpeed: baseSpeed(stage) * speedFactor * 0.55,
      diveDelay: 0,
      beamLimit: 3.1,
      shootTimer: rr(rng, 0.6, 2.8),
      capturedShip: false,
      beamT: 0,
      beamPhase: 'descendo' as Enemy['beamPhase'],
      hoverX: GAL_W / 2,
    };
  });
}

export function createGalaga(rng: () => number = Math.random): GalagaState {
  return {
    enemies: buildStage(1, rng),
    bullets: [],
    bursts: [],
    playerX: GAL_W / 2,
    playerVx: 0,
    dual: false,
    captured: null,
    rescue: null,
    score: 0,
    lives: 3,
    stage: 1,
    over: false,
    message: 'Fase 1',
    messageT: 2,
    time: 0,
    sway: rng() * Math.PI * 2,
    swayAmp: rr(rng, 19, 33),
    swayFreq: rr(rng, 0.4, 0.78),
    swayPhase: rng() * Math.PI * 2,
    diveTimer: rr(rng, 2, 3.6),
    beamTimer: rr(rng, 11, 20),
    fireCooldown: 0,
    respawnTimer: 0,
    invulnTimer: 0,
    extraLifeGiven: false,
    stageClearT: 0,
    rng,
  };
}

export function aliveCount(s: GalagaState): number {
  return s.enemies.filter(e => e.state !== 'morto').length;
}

function swayAmpNow(s: GalagaState): number {
  // A amplitude respira devagar: a formação nunca balança igual por muito tempo.
  return s.swayAmp * (0.72 + 0.28 * Math.sin(s.time * 0.21 + s.swayPhase));
}

function slotPos(s: GalagaState, e: Enemy): { x: number; y: number } {
  const amp = swayAmpNow(s);
  return {
    x: e.slotX + Math.sin(s.sway) * amp,
    y: e.slotY + Math.sin(s.sway * 2 + s.swayPhase) * amp * 0.14,
  };
}

// Direção suave rumo ao alvo: gira no máximo turnRate (próprio de cada
// inimigo) e a velocidade atual persegue a desejada com aceleração
// limitada — freia entrando na curva, acelera saindo, sem tranco.
function steer(e: Enemy, tx: number, ty: number, dt: number, turnRate = e.turnRate): number {
  const desired = Math.atan2(ty - e.y, tx - e.x);
  let diff = desired - e.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const maxTurn = turnRate * dt;
  e.angle += clamp(diff, -maxTurn, maxTurn);
  const dist = Math.hypot(tx - e.x, ty - e.y);
  const align = Math.max(0.38, Math.cos(diff));
  const near = Math.max(0.42, Math.min(1, dist / 110));
  const desiredSpeed = e.speed * Math.min(align + 0.25, 1) * near;
  const accel = 560 * dt;
  e.curSpeed += clamp(desiredSpeed - e.curSpeed, -accel, accel);
  e.x += Math.cos(e.angle) * e.curSpeed * dt;
  e.y += Math.sin(e.angle) * e.curSpeed * dt;
  return Math.hypot(tx - e.x, ty - e.y);
}

function followPath(s: GalagaState, e: Enemy, dt: number, done: () => void) {
  const target = e.wp < e.waypoints.length ? e.waypoints[e.wp] : slotPos(s, e);
  const dist = steer(e, target.x, target.y, dt);
  if (dist < 26) {
    if (e.wp < e.waypoints.length) e.wp++;
    else done();
  }
}

// Mergulho sorteado: estilo (loop, rasante, S, largo), lado, alvo com
// erro e antecipação variáveis — nunca a mesma trajetória duas vezes,
// mas sempre com espaço para desviar.
function startDive(s: GalagaState, e: Enemy) {
  const rng = s.rng;
  const towardCenter = e.x < GAL_W / 2 ? 1 : -1;
  const dir = rng() < 0.72 ? towardCenter : -towardCenter;
  const lead = s.playerVx * rr(rng, 0, 0.28);
  const aimX = clamp(s.playerX + lead + rr(rng, -135, 135), 44, GAL_W - 44);
  const style = Math.floor(rng() * 4);
  const loopW = rr(rng, 70, 155);
  const midY = rr(rng, 295, 375);
  const lowY = rr(rng, 520, 585);
  const exitX = clamp(aimX + rr(rng, -110, 110), 24, GAL_W - 24);
  e.state = 'mergulho';
  e.diveDelay = 0;
  e.speed = (238 + s.stage * 12) * e.speedFactor * rr(rng, 0.92, 1.14);
  e.curSpeed = Math.min(e.curSpeed, 150); // descola e acelera
  e.shootTimer = rr(rng, 0.25, 1.15);
  const detach = { x: e.x + dir * rr(rng, 52, 96), y: e.y + rr(rng, 22, 52) };
  const tail = [
    { x: exitX, y: GAL_H + 46 },
    { x: e.slotX, y: -40 },
  ];
  if (style === 0) { // loop sobre o jogador, raio sorteado
    e.waypoints = [
      detach,
      { x: clamp(aimX + dir * loopW * 0.55, 30, GAL_W - 30), y: midY },
      { x: clamp(aimX - dir * loopW, 30, GAL_W - 30), y: rr(rng, 425, 490) },
      { x: clamp(aimX + dir * rr(rng, 10, 70), 30, GAL_W - 30), y: lowY },
      ...tail,
    ];
  } else if (style === 1) { // rasante direto, sem loop
    e.waypoints = [
      detach,
      { x: clamp(aimX + dir * rr(rng, 20, 90), 30, GAL_W - 30), y: midY },
      { x: aimX, y: rr(rng, 460, 530) },
      ...tail,
    ];
  } else if (style === 2) { // S duplo cruzando o campo
    e.waypoints = [
      detach,
      { x: clamp(aimX - dir * loopW, 30, GAL_W - 30), y: rr(rng, 300, 360) },
      { x: clamp(aimX + dir * loopW, 30, GAL_W - 30), y: rr(rng, 420, 480) },
      { x: aimX, y: lowY },
      ...tail,
    ];
  } else { // mergulho largo pela borda, volta por dentro
    e.waypoints = [
      detach,
      { x: dir > 0 ? GAL_W - rr(rng, 34, 80) : rr(rng, 34, 80), y: rr(rng, 320, 400) },
      { x: clamp(aimX - dir * rr(rng, 30, 100), 30, GAL_W - 30), y: rr(rng, 470, 535) },
      ...tail,
    ];
  }
  e.wp = 0;
  e.angle = Math.atan2(detach.y - e.y, detach.x - e.x);
}

// Quem mergulha: sorteio ponderado (abelha mais, chefão menos, fileiras
// baixas um pouco mais), sem ordem fixa.
function pickDiver(s: GalagaState, pool: Enemy[]): Enemy {
  const weight = (e: Enemy) => {
    const base = e.species === 'abelha' ? 3 : e.species === 'borboleta' ? 2 : 0.8;
    return base * (0.75 + (e.slotY - 96) / 146); // mais baixo, um pouco mais provável
  };
  let total = 0;
  for (const e of pool) total += weight(e);
  let roll = s.rng() * total;
  for (const e of pool) {
    roll -= weight(e);
    if (roll <= 0) return e;
  }
  return pool[pool.length - 1];
}

function startCapture(s: GalagaState, boss: Enemy) {
  boss.state = 'capturando';
  boss.beamPhase = 'descendo';
  boss.beamT = 0;
  boss.hoverX = clamp(s.playerX + rr(s.rng, -75, 75), 70, GAL_W - 70);
  boss.beamLimit = rr(s.rng, 2.6, 3.7);
  boss.speed = 200 * boss.speedFactor;
  boss.angle = Math.PI / 2;
}

function addScore(s: GalagaState, points: number) {
  s.score += points;
  if (!s.extraLifeGiven && s.score >= EXTRA_LIFE_AT) {
    s.extraLifeGiven = true;
    s.lives++;
    s.message = 'Vida extra!';
    s.messageT = 2;
  }
}

function killEnemy(s: GalagaState, e: Enemy) {
  const diving = e.state === 'mergulho' || e.state === 'capturando' || e.state === 'entrando';
  addScore(s, diving ? SCORES[e.species].mergulho : SCORES[e.species].formacao);
  s.bursts.push({ x: e.x, y: e.y, t: 0, gold: e.species !== 'borboleta' });
  if (e.capturedShip) {
    e.capturedShip = false;
    if (diving && !s.dual && !s.captured) {
      // Resgate: a nave capturada desce e acopla — nave dupla.
      s.rescue = { t: 0, x: e.x, y: e.y };
      s.message = 'Nave resgatada!';
      s.messageT = 2;
    } else {
      s.message = 'A nave capturada foi destruída';
      s.messageT = 2;
    }
  }
  e.state = 'morto';
}

function hitPlayer(s: GalagaState) {
  if (s.invulnTimer > 0 || s.respawnTimer > 0 || s.captured) return;
  s.bursts.push({ x: s.playerX, y: PLAYER_Y, t: 0, gold: false });
  if (s.dual) {
    s.dual = false;
    s.invulnTimer = 2;
    s.message = 'Uma nave perdida';
    s.messageT = 1.6;
    return;
  }
  s.lives--;
  if (s.lives <= 0) {
    s.over = true;
    s.message = 'Fim de jogo';
    return;
  }
  s.respawnTimer = 1.1;
  s.invulnTimer = 2.4;
  s.playerX = GAL_W / 2;
  s.playerVx = 0;
  s.bullets = s.bullets.filter(b => b.from === 'player');
}

export function stepGalaga(s: GalagaState, input: GalagaInput, dt: number) {
  if (s.over) return;
  s.time += dt;
  s.sway += dt * s.swayFreq;
  if (s.messageT > 0) s.messageT -= dt;
  s.bursts = s.bursts.filter(b => (b.t += dt) < 0.45);
  if (s.fireCooldown > 0) s.fireCooldown -= dt;
  if (s.invulnTimer > 0) s.invulnTimer -= dt;
  if (s.respawnTimer > 0) s.respawnTimer -= dt;

  // --- jogador ---
  const canControl = !s.captured && s.respawnTimer <= 0;
  if (canControl) {
    // Inércia leve: acelera rápido mas não instantâneo, desliza um pouco
    // ao soltar; no arrastar, mola amortecida persegue o dedo sem oscilar.
    if (input.move !== 0) {
      s.playerVx += input.move * 3400 * dt;
      s.playerVx *= Math.exp(-dt * 1.6);
    } else if (input.targetX !== null) {
      const diff = input.targetX - s.playerX;
      s.playerVx += (diff * 24 - s.playerVx * 8.6) * dt;
    } else {
      s.playerVx *= Math.exp(-dt * 8.5);
      if (Math.abs(s.playerVx) < 4) s.playerVx = 0;
    }
    const maxVx = input.targetX !== null && input.move === 0 ? 545 : 452;
    s.playerVx = clamp(s.playerVx, -maxVx, maxVx);
    s.playerX += s.playerVx * dt;
    const margin = s.dual ? 34 : 20;
    const clampedX = clamp(s.playerX, margin, GAL_W - margin);
    if (clampedX !== s.playerX) s.playerVx = 0;
    s.playerX = clampedX;

    if (input.fire && s.fireCooldown <= 0) {
      const mine = s.bullets.filter(b => b.from === 'player').length;
      const max = s.dual ? 4 : 2;
      if (mine < max) {
        const offsets = s.dual ? [-16, 16] : [0];
        for (const off of offsets) {
          s.bullets.push({ x: s.playerX + off, y: PLAYER_Y - 18, vx: 0, vy: -560, from: 'player' });
        }
        s.fireCooldown = 0.17;
      }
    }
  }

  // --- resgate descendo para acoplar ---
  if (s.rescue) {
    s.rescue.t += dt;
    const k = Math.min(1, dt * 2.4);
    s.rescue.x += (s.playerX + 16 - s.rescue.x) * k;
    s.rescue.y += (PLAYER_Y - s.rescue.y) * k;
    if (Math.hypot(s.rescue.x - (s.playerX + 16), s.rescue.y - PLAYER_Y) < 10 || s.rescue.t > 3) {
      s.rescue = null;
      s.dual = true;
      s.message = 'Nave dupla!';
      s.messageT = 2;
    }
  }

  // --- nave capturada subindo em espiral até o chefão ---
  if (s.captured) {
    s.captured.t += dt;
    const boss = s.enemies.find(e => e.id === s.captured!.bossId);
    if (boss) {
      const k = Math.min(1, s.captured.t / 1.5);
      s.captured.x += (boss.x - s.captured.x) * Math.min(1, dt * 3);
      s.captured.y = PLAYER_Y + (boss.y + 26 - PLAYER_Y) * k;
    }
    if (s.captured.t >= 1.5) {
      if (boss) boss.capturedShip = true;
      s.captured = null;
      s.lives--;
      if (s.lives <= 0) { s.over = true; s.message = 'Fim de jogo'; return; }
      s.respawnTimer = 0.9;
      s.invulnTimer = 2.4;
      s.playerX = GAL_W / 2;
      s.playerVx = 0;
      s.message = 'Nave capturada! Derrube o chefão em mergulho para resgatar';
      s.messageT = 3;
    }
  }

  // --- inimigos ---
  const inFormation = s.enemies.filter(e => e.state === 'formacao');
  const stillEntering = s.enemies.some(e => e.state === 'espera' || e.state === 'entrando');

  // mergulhos periódicos depois que o enxame assenta
  if (!stillEntering && inFormation.length > 0 && s.stageClearT <= 0) {
    s.diveTimer -= dt;
    if (s.diveTimer <= 0) {
      const maxDivers = Math.min(2 + Math.floor(s.stage / 2), 5);
      const diving = s.enemies.filter(e => e.state === 'mergulho').length;
      if (diving < maxDivers) {
        const pick = pickDiver(s, inFormation);
        startDive(s, pick);
        // escolta: vizinho sorteado mergulha junto, com atraso próprio
        if (s.rng() < Math.min(0.52, 0.24 + s.stage * 0.035)) {
          const neighbors = inFormation.filter(e => e !== pick && e.state === 'formacao'
            && Math.abs(e.slotX - pick.slotX) <= 84 && Math.abs(e.slotY - pick.slotY) <= 76);
          if (neighbors.length > 0) {
            const escort = neighbors[Math.floor(s.rng() * neighbors.length)];
            escort.diveDelay = rr(s.rng, 0.12, 0.65);
          }
        }
      }
      s.diveTimer = Math.max(0.45, 1.5 - s.stage * 0.11) * rr(s.rng, 0.5, 1.65);
    }
    // raio trator de vez em quando, se fizer sentido
    s.beamTimer -= dt;
    const bossReady = inFormation.find(e => e.species === 'chefao' && !e.capturedShip);
    const anyCaptured = s.enemies.some(e => e.capturedShip) || s.captured;
    if (s.beamTimer <= 0 && bossReady && !anyCaptured && !s.dual && canControl) {
      startCapture(s, bossReady);
      s.beamTimer = rr(s.rng, 13, 24);
    } else if (s.beamTimer <= 0) {
      s.beamTimer = rr(s.rng, 2.5, 6);
    }
  }

  for (const e of s.enemies) {
    switch (e.state) {
      case 'espera':
        e.delay -= dt;
        if (e.delay <= 0) e.state = 'entrando';
        break;
      case 'entrando':
        followPath(s, e, dt, () => {
          const p = slotPos(s, e);
          e.x = p.x; e.y = p.y;
          e.state = 'formacao';
        });
        break;
      case 'formacao': {
        if (e.diveDelay > 0) {
          e.diveDelay -= dt;
          if (e.diveDelay <= 0) { startDive(s, e); break; }
        }
        const p = slotPos(s, e);
        e.x = p.x; e.y = p.y;
        e.angle = Math.PI / 2 + Math.cos(s.sway) * 0.18 * (swayAmpNow(s) / 26) * (s.swayFreq / 0.55);
        break;
      }
      case 'mergulho': {
        // saiu por baixo: reaparece pelo topo rumo à formação
        if (e.wp >= e.waypoints.length - 1 && e.y > GAL_H + 30) {
          e.x = slotPos(s, e).x;
          e.y = -36;
          e.angle = Math.PI / 2;
          e.wp = e.waypoints.length;
        }
        followPath(s, e, dt, () => {
          const p = slotPos(s, e);
          e.x = p.x; e.y = p.y;
          e.state = 'formacao';
          e.speed = baseSpeed(s.stage) * e.speedFactor;
        });
        break;
      }
      case 'capturando': {
        e.beamT += dt;
        if (e.beamPhase === 'descendo') {
          const dist = steer(e, e.hoverX, 356, dt, 2.6);
          if (dist < 18) { e.beamPhase = 'raio'; e.beamT = 0; e.angle = Math.PI / 2; }
        } else if (e.beamPhase === 'raio') {
          e.x = e.hoverX;
          e.y = 356;
          e.angle = Math.PI / 2;
          const beamOpen = e.beamT > 0.7;
          if (beamOpen && canControl && !s.captured && Math.abs(s.playerX - e.x) < 34) {
            s.captured = { t: 0, x: s.playerX, y: PLAYER_Y, bossId: e.id };
            e.beamPhase = 'subindo';
            e.beamT = 0;
          } else if (e.beamT > e.beamLimit) {
            e.beamPhase = 'retorno';
          }
        } else if (e.beamPhase === 'subindo') {
          if (e.beamT > 1.5) e.beamPhase = 'retorno';
        } else {
          const p = slotPos(s, e);
          const dist = steer(e, p.x, p.y, dt);
          if (dist < 22) { e.state = 'formacao'; e.speed = baseSpeed(s.stage) * e.speedFactor; }
        }
        break;
      }
      default:
        break;
    }

    // tiros inimigos: só quem está voando (entrando/mergulhando)
    if ((e.state === 'mergulho' || e.state === 'entrando') && canControl && e.y > 40 && e.y < PLAYER_Y - 60) {
      e.shootTimer -= dt;
      const enemyBullets = s.bullets.filter(b => b.from === 'enemy').length;
      if (e.shootTimer <= 0 && enemyBullets < 3 + s.stage) {
        const speed = (235 + s.stage * 16) * rr(s.rng, 0.9, 1.08);
        // mira com erro e antecipação variáveis: às vezes lê o movimento,
        // às vezes atira onde o jogador estava — dá para enganar.
        const flight = (PLAYER_Y - e.y) / speed;
        const predictedX = s.playerX + s.playerVx * flight * rr(s.rng, -0.15, 0.75);
        const aim = Math.atan2(PLAYER_Y - e.y, predictedX - e.x);
        const ang = aim + rr(s.rng, -0.19, 0.19);
        s.bullets.push({ x: e.x, y: e.y + 12, vx: Math.cos(ang) * speed, vy: Math.abs(Math.sin(ang)) * speed, from: 'enemy' });
        e.shootTimer = Math.max(0.65, 1.7 - s.stage * 0.12) * rr(s.rng, 0.5, 1.75);
      } else if (e.shootTimer <= 0) {
        e.shootTimer = rr(s.rng, 0.15, 0.45);
      }
    }
  }

  // --- balas e colisões ---
  const kept: Bullet[] = [];
  for (const b of s.bullets) {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (b.y < -24 || b.y > GAL_H + 24 || b.x < -24 || b.x > GAL_W + 24) continue;
    let consumed = false;
    if (b.from === 'player') {
      for (const e of s.enemies) {
        if (e.state === 'morto' || e.state === 'espera') continue;
        const r = e.species === 'chefao' ? 19 : 15;
        if (Math.hypot(b.x - e.x, b.y - e.y) < r) {
          consumed = true;
          e.hp--;
          if (e.hp <= 0) killEnemy(s, e);
          else s.bursts.push({ x: e.x, y: e.y, t: 0.2, gold: true });
          break;
        }
      }
    } else if (canControl && s.invulnTimer <= 0) {
      const offsets = s.dual ? [-16, 16] : [0];
      for (const off of offsets) {
        if (Math.hypot(b.x - (s.playerX + off), b.y - PLAYER_Y) < 13) {
          consumed = true;
          hitPlayer(s);
          break;
        }
      }
    }
    if (!consumed) kept.push(b);
  }
  s.bullets = kept;

  // colisão corpo a corpo em mergulho
  if (canControl && s.invulnTimer <= 0) {
    for (const e of s.enemies) {
      if (e.state !== 'mergulho' && e.state !== 'entrando') continue;
      if (Math.hypot(e.x - s.playerX, e.y - PLAYER_Y) < 24) {
        killEnemy(s, e);
        hitPlayer(s);
        break;
      }
    }
  }

  // --- fim da fase ---
  if (aliveCount(s) === 0 && !s.over) {
    s.stageClearT += dt;
    if (s.stageClearT > 1.6) {
      s.stage++;
      s.enemies = buildStage(s.stage, s.rng);
      s.bullets = [];
      s.swayAmp = rr(s.rng, 19, 33);
      s.swayFreq = rr(s.rng, 0.4, 0.78);
      s.swayPhase = s.rng() * Math.PI * 2;
      s.diveTimer = rr(s.rng, 2, 3.6);
      s.beamTimer = rr(s.rng, Math.max(8, 13 - s.stage), 21);
      s.stageClearT = 0;
      s.message = `Fase ${s.stage}`;
      s.messageT = 2;
    }
  } else if (s.stageClearT > 0 && aliveCount(s) > 0) {
    s.stageClearT = 0;
  }
}
