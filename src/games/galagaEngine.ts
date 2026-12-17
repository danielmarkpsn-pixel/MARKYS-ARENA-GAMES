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

// Curvas de entrada: enxames chegam em fila por caminhos diferentes.
function entryPath(pattern: number, slotX: number, slotY: number): { x: number; y: number }[] {
  const m = pattern % 2 === 1 ? -1 : 1; // espelha
  const X = (x: number) => (m === 1 ? x : GAL_W - x);
  switch (pattern % 4) {
    case 0: // entra pelo topo, loop largo
      return [
        { x: X(60), y: -30 }, { x: X(150), y: 90 }, { x: X(330), y: 150 },
        { x: X(360), y: 330 }, { x: X(180), y: 430 }, { x: X(90), y: 300 },
        { x: slotX, y: slotY },
      ];
    case 1: // entra por baixo, sobe em S
      return [
        { x: X(-30), y: 470 }, { x: X(140), y: 520 }, { x: X(300), y: 400 },
        { x: X(340), y: 230 }, { x: X(200), y: 130 }, { x: slotX, y: slotY },
      ];
    case 2: // entra pelo lado, mergulha e volta
      return [
        { x: X(-30), y: 160 }, { x: X(170), y: 210 }, { x: X(300), y: 380 },
        { x: X(420), y: 300 }, { x: X(380), y: 120 }, { x: slotX, y: slotY },
      ];
    default: // entra pelo topo em espiral curta
      return [
        { x: X(420), y: -30 }, { x: X(330), y: 110 }, { x: X(150), y: 90 },
        { x: X(110), y: 260 }, { x: X(260), y: 340 }, { x: slotX, y: slotY },
      ];
  }
}

function buildStage(stage: number): Enemy[] {
  const slots = formationSlots();
  // Enxames de 8 misturando espécies, como no clássico.
  const order = [...slots].sort((a, b) => {
    const rank = (s: Species) => (s === 'abelha' ? 0 : s === 'borboleta' ? 1 : 2);
    return rank(a.species) - rank(b.species) || a.x - b.x;
  });
  const enemies: Enemy[] = order.map((slot, i) => {
    const group = Math.floor(i / 8);
    const inGroup = i % 8;
    const path = entryPath(group, slot.x, slot.y);
    return {
      id: i,
      species: slot.species,
      slotX: slot.x,
      slotY: slot.y,
      x: path[0].x,
      y: path[0].y,
      angle: Math.PI / 2,
      hp: slot.species === 'chefao' ? 2 : 1,
      state: 'espera',
      delay: 0.4 + group * 1.5 + inGroup * 0.22,
      waypoints: path.slice(1),
      wp: 0,
      speed: 215 + stage * 9,
      shootTimer: 1 + (i % 7) * 0.35,
      capturedShip: false,
      beamT: 0,
      beamPhase: 'descendo',
      hoverX: GAL_W / 2,
    };
  });
  return enemies;
}

export function createGalaga(rng: () => number = Math.random): GalagaState {
  return {
    enemies: buildStage(1),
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
    sway: 0,
    diveTimer: 2.5,
    beamTimer: 14,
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

function slotPos(s: GalagaState, e: Enemy): { x: number; y: number } {
  return { x: e.slotX + Math.sin(s.sway) * 26, y: e.slotY + Math.sin(s.sway * 2) * 3 };
}

// Direção suave rumo ao alvo: gira no máximo turnRate e anda na velocidade.
function steer(e: Enemy, tx: number, ty: number, dt: number, turnRate = 4.4): number {
  const desired = Math.atan2(ty - e.y, tx - e.x);
  let diff = desired - e.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const maxTurn = turnRate * dt;
  e.angle += Math.max(-maxTurn, Math.min(maxTurn, diff));
  // desacelera em curva fechada e perto do alvo: sem orbitar o ponto
  const dist = Math.hypot(tx - e.x, ty - e.y);
  const align = Math.max(0.38, Math.cos(diff));
  const near = Math.max(0.42, Math.min(1, dist / 110));
  const speed = e.speed * Math.min(align + 0.25, 1) * near;
  e.x += Math.cos(e.angle) * speed * dt;
  e.y += Math.sin(e.angle) * speed * dt;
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

function startDive(s: GalagaState, e: Enemy) {
  const dir = e.x < GAL_W / 2 ? 1 : -1;
  const px = s.playerX;
  e.state = 'mergulho';
  e.speed = 245 + s.stage * 12;
  e.shootTimer = 0.35 + s.rng() * 0.5;
  e.waypoints = [
    { x: e.x + dir * 76, y: e.y + 34 }, // descola da formação
    { x: px + dir * 60, y: 330 },
    { x: px - dir * 96, y: 452 }, // loop sobre o jogador
    { x: px + dir * 30, y: 560 },
    { x: px - dir * 60, y: GAL_H + 46 }, // sai por baixo
    { x: e.slotX, y: -40 }, // reaparece pelo topo (teleporte ao sair)
  ];
  e.wp = 0;
  e.angle = Math.atan2(34, dir * 76);
}

function startCapture(s: GalagaState, boss: Enemy) {
  boss.state = 'capturando';
  boss.beamPhase = 'descendo';
  boss.beamT = 0;
  boss.hoverX = Math.max(70, Math.min(GAL_W - 70, s.playerX));
  boss.speed = 200;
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
  s.sway += dt * 0.55;
  if (s.messageT > 0) s.messageT -= dt;
  s.bursts = s.bursts.filter(b => (b.t += dt) < 0.45);
  if (s.fireCooldown > 0) s.fireCooldown -= dt;
  if (s.invulnTimer > 0) s.invulnTimer -= dt;
  if (s.respawnTimer > 0) s.respawnTimer -= dt;

  // --- jogador ---
  const canControl = !s.captured && s.respawnTimer <= 0;
  if (canControl) {
    const accel = 2600;
    if (input.move !== 0) s.playerVx += input.move * accel * dt;
    else if (input.targetX !== null) {
      const diff = input.targetX - s.playerX;
      s.playerVx = Math.max(-520, Math.min(520, diff * 14));
    } else s.playerVx *= Math.max(0, 1 - dt * 10);
    s.playerVx = Math.max(-430, Math.min(430, s.playerVx));
    s.playerX += s.playerVx * dt;
    const margin = s.dual ? 34 : 20;
    s.playerX = Math.max(margin, Math.min(GAL_W - margin, s.playerX));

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
        const pool = inFormation.filter(e => e.species !== 'chefao' || s.rng() < 0.4);
        const pick = pool[Math.floor(s.rng() * pool.length)] ?? inFormation[0];
        startDive(s, pick);
        // escolta: vizinho mergulha junto às vezes
        if (s.rng() < 0.35 + s.stage * 0.04) {
          const escort = inFormation.find(e => e !== pick && e.state === 'formacao'
            && Math.abs(e.slotX - pick.slotX) <= 40 && Math.abs(e.slotY - pick.slotY) <= 40);
          if (escort) startDive(s, escort);
        }
      }
      s.diveTimer = Math.max(0.55, 1.5 - s.stage * 0.11) * (0.7 + s.rng() * 0.7);
    }
    // raio trator de vez em quando, se fizer sentido
    s.beamTimer -= dt;
    const bossReady = inFormation.find(e => e.species === 'chefao' && !e.capturedShip);
    const anyCaptured = s.enemies.some(e => e.capturedShip) || s.captured;
    if (s.beamTimer <= 0 && bossReady && !anyCaptured && !s.dual && canControl) {
      startCapture(s, bossReady);
      s.beamTimer = 16 + s.rng() * 8;
    } else if (s.beamTimer <= 0) {
      s.beamTimer = 4;
    }
  }

  for (const e of s.enemies) {
    switch (e.state) {
      case 'espera':
        e.delay -= dt;
        if (e.delay <= 0) e.state = 'entrando';
        break;
      case 'entrando':
        followPath(s, e, dt, () => { e.state = 'formacao'; });
        break;
      case 'formacao': {
        const p = slotPos(s, e);
        e.x = p.x; e.y = p.y;
        e.angle = Math.PI / 2 + Math.cos(s.sway) * 0.18;
        break;
      }
      case 'mergulho': {
        // saiu por baixo: reaparece pelo topo rumo à formação
        if (e.wp >= e.waypoints.length - 1 && e.y > GAL_H + 30) {
          e.x = e.slotX + Math.sin(s.sway) * 26;
          e.y = -36;
          e.angle = Math.PI / 2;
          e.wp = e.waypoints.length;
        }
        followPath(s, e, dt, () => { e.state = 'formacao'; e.speed = 215 + s.stage * 9; });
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
          } else if (e.beamT > 3.1) {
            e.beamPhase = 'retorno';
          }
        } else if (e.beamPhase === 'subindo') {
          if (e.beamT > 1.5) e.beamPhase = 'retorno';
        } else {
          const p = slotPos(s, e);
          const dist = steer(e, p.x, p.y, dt);
          if (dist < 22) { e.state = 'formacao'; e.speed = 215 + s.stage * 9; }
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
        const speed = 235 + s.stage * 16;
        const aim = Math.atan2(PLAYER_Y - e.y, s.playerX - e.x);
        const spread = (s.rng() - 0.5) * 0.34;
        const ang = aim + spread;
        s.bullets.push({ x: e.x, y: e.y + 12, vx: Math.cos(ang) * speed, vy: Math.abs(Math.sin(ang)) * speed, from: 'enemy' });
        e.shootTimer = Math.max(0.7, 1.7 - s.stage * 0.12) * (0.8 + s.rng() * 0.7);
      } else if (e.shootTimer <= 0) {
        e.shootTimer = 0.3;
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
      s.enemies = buildStage(s.stage);
      s.bullets = [];
      s.diveTimer = 2.5;
      s.beamTimer = Math.max(9, 15 - s.stage);
      s.stageClearT = 0;
      s.message = `Fase ${s.stage}`;
      s.messageT = 2;
    }
  } else if (s.stageClearT > 0 && aliveCount(s) > 0) {
    s.stageClearT = 0;
  }
}
