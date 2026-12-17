// Motor puro do Space Invaders clássico da Arena: fileiras de aliens que
// marcham, descem e aceleram conforme caem, escudos destrutíveis, tiros dos
// aliens, nave-mãe bônus, vidas e ondas crescentes. Sem DOM: a tela só desenha.

export const INV_W = 480;
export const INV_H = 560;
export const COLS = 11;
export const ROWS = 5;
export const ALIEN_W = 26;
export const ALIEN_H = 19;
const GAP_X = 37;
const GAP_Y = 31;
export const PLAYER_Y = INV_H - 44;
const PLAYER_W = 34;
const ROW_POINTS = [30, 20, 20, 10, 10];

export type Alien = { col: number; row: number; alive: boolean };
export type Bullet = { x: number; y: number; vy: number; from: 'player' | 'alien' };
export type Burst = { x: number; y: number; t: number; gold: boolean };

export type InvadersState = {
  wave: number;
  score: number;
  lives: number;
  extraLifeGiven: boolean;
  playerX: number;
  playerVel: number;
  aliens: Alien[];
  originX: number;
  originY: number;
  dir: 1 | -1;
  stepTimer: number;
  frame: 0 | 1;
  bullets: Bullet[];
  shields: boolean[][]; // [bunker][célula] grade 22x14
  mothership: { x: number; dir: 1 | -1 } | null;
  mothershipTimer: number;
  alienFireTimer: number;
  respawnTimer: number;
  invulnTimer: number;
  bursts: Burst[];
  over: boolean;
  message: string;
  rng: () => number;
};

export const SHIELD_COLS = 22;
export const SHIELD_ROWS = 14;
export const SHIELD_CELL = 3;
export const SHIELD_Y = INV_H - 118;
export function shieldX(i: number): number {
  return 52 + i * 118;
}

function freshShields(): boolean[][] {
  return Array.from({ length: 4 }, () => {
    const cells = new Array<boolean>(SHIELD_COLS * SHIELD_ROWS).fill(true);
    for (let r = 0; r < SHIELD_ROWS; r++) {
      for (let c = 0; c < SHIELD_COLS; c++) {
        // topo arredondado e arco embaixo, como o bunker clássico
        const corner = (r === 0 && (c < 3 || c > SHIELD_COLS - 4)) || (r === 1 && (c < 1 || c > SHIELD_COLS - 2));
        const arch = r > SHIELD_ROWS - 6 && c >= 8 && c <= 13 && r - (SHIELD_ROWS - 6) >= Math.abs(c - 10.5) - 1;
        if (corner || arch) cells[r * SHIELD_COLS + c] = false;
      }
    }
    return cells;
  });
}

function freshAliens(): Alien[] {
  const aliens: Alien[] = [];
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) aliens.push({ col, row, alive: true });
  }
  return aliens;
}

export function createInvaders(rng: () => number = Math.random): InvadersState {
  return {
    wave: 1,
    score: 0,
    lives: 3,
    extraLifeGiven: false,
    playerX: 46 + 5 * GAP_X + ALIEN_W / 2, // alinhado à coluna central
    playerVel: 0,
    aliens: freshAliens(),
    originX: 46,
    originY: 84,
    dir: 1,
    stepTimer: 0,
    frame: 0,
    bullets: [],
    shields: freshShields(),
    mothership: null,
    mothershipTimer: 14 + rng() * 10,
    alienFireTimer: 1.8,
    respawnTimer: 0,
    invulnTimer: 0,
    bursts: [],
    over: false,
    message: '',
    rng,
  };
}

export function alienPos(s: InvadersState, a: Alien): { x: number; y: number } {
  return { x: s.originX + a.col * GAP_X, y: s.originY + a.row * GAP_Y };
}

export function aliveCount(s: InvadersState): number {
  return s.aliens.reduce((n, a) => n + (a.alive ? 1 : 0), 0);
}

/** Intervalo entre passos da formação: acelera conforme aliens caem e a onda sobe. */
export function stepInterval(s: InvadersState): number {
  const alive = Math.max(1, aliveCount(s));
  const base = 0.62 - Math.min(0.3, (s.wave - 1) * 0.05);
  return Math.max(0.045, base * (alive / (COLS * ROWS)) ** 0.85);
}

function nextWave(s: InvadersState): void {
  s.wave += 1;
  s.aliens = freshAliens();
  s.originX = 46;
  s.originY = Math.min(84 + (s.wave - 1) * 16, 180);
  s.dir = 1;
  s.bullets = [];
  s.shields = freshShields();
  s.message = `Onda ${s.wave}`;
}

function damageShield(s: InvadersState, x: number, y: number, radius: number): boolean {
  for (let i = 0; i < 4; i++) {
    const sx = shieldX(i);
    if (x < sx - radius || x > sx + SHIELD_COLS * SHIELD_CELL + radius) continue;
    if (y < SHIELD_Y - radius || y > SHIELD_Y + SHIELD_ROWS * SHIELD_CELL + radius) continue;
    let hit = false;
    for (let r = 0; r < SHIELD_ROWS; r++) {
      for (let c = 0; c < SHIELD_COLS; c++) {
        if (!s.shields[i][r * SHIELD_COLS + c]) continue;
        const cx = sx + c * SHIELD_CELL + SHIELD_CELL / 2;
        const cy = SHIELD_Y + r * SHIELD_CELL + SHIELD_CELL / 2;
        if ((cx - x) ** 2 + (cy - y) ** 2 <= radius * radius) {
          s.shields[i][r * SHIELD_COLS + c] = false;
          hit = true;
        }
      }
    }
    if (hit) return true;
  }
  return false;
}

export type InvadersInput = { move: -1 | 0 | 1; fire: boolean; targetX?: number | null };

export function stepInvaders(s: InvadersState, input: InvadersInput, dt: number): InvadersState {
  if (s.over || dt <= 0) return s;
  const step = Math.min(dt, 0.05);
  s.bursts = s.bursts.filter(b => (b.t += step) < 0.45);
  if (s.message && s.respawnTimer <= 0) s.message = '';

  // jogador: movimento contínuo com aceleração — toque curto anda pouco,
  // segurar ganha velocidade; mira fina sem saltos de um espaçamento.
  if (s.invulnTimer > 0) s.invulnTimer -= step;
  if (s.respawnTimer > 0) {
    s.respawnTimer -= step;
    s.playerVel = 0;
  } else {
    let desired = input.move * 235;
    if (input.targetX != null) {
      const dx = input.targetX - s.playerX;
      desired = Math.abs(dx) < 1 ? 0 : Math.max(-380, Math.min(380, dx * 9));
    }
    const accel = 1500 * step;
    s.playerVel += Math.max(-accel, Math.min(accel, desired - s.playerVel));
    s.playerX += s.playerVel * step;
    s.playerX = Math.max(PLAYER_W / 2 + 4, Math.min(INV_W - PLAYER_W / 2 - 4, s.playerX));
    if (input.fire && !s.bullets.some(b => b.from === 'player')) {
      s.bullets.push({ x: s.playerX, y: PLAYER_Y - 16, vy: -460, from: 'player' });
    }
  }

  // formação marcha; na borda desce e inverte
  s.stepTimer += step;
  const interval = stepInterval(s);
  while (s.stepTimer >= interval && !s.over) {
    s.stepTimer -= interval;
    const alive = s.aliens.filter(a => a.alive);
    if (alive.length === 0) break;
    const minX = Math.min(...alive.map(a => alienPos(s, a).x));
    const maxX = Math.max(...alive.map(a => alienPos(s, a).x + ALIEN_W));
    if ((s.dir === 1 && maxX + 9 > INV_W - 10) || (s.dir === -1 && minX - 9 < 10)) {
      s.dir = s.dir === 1 ? -1 : 1;
      s.originY += 15;
      // aliens atravessam os escudos ao descer sobre eles
      for (const a of alive) {
        const p = alienPos(s, a);
        damageShield(s, p.x + ALIEN_W / 2, p.y + ALIEN_H, 16);
      }
      const lowest = Math.max(...alive.map(a => alienPos(s, a).y + ALIEN_H));
      if (lowest >= PLAYER_Y - 6) {
        s.over = true;
        s.message = 'Os invasores pousaram!';
      }
    } else {
      s.originX += s.dir * 9;
    }
    s.frame = s.frame === 0 ? 1 : 0;
  }

  // tiros dos aliens: só o mais baixo de cada coluna atira
  s.alienFireTimer -= step;
  const alienBullets = s.bullets.filter(b => b.from === 'alien').length;
  const maxAlienBullets = Math.min(6, 1 + s.wave);
  if (s.alienFireTimer <= 0 && s.respawnTimer <= 0) {
    s.alienFireTimer = Math.max(0.55, 1.65 - (s.wave - 1) * 0.18) * (0.75 + s.rng() * 0.5);
    if (alienBullets < maxAlienBullets) {
      const bottomByCol = new Map<number, Alien>();
      for (const a of s.aliens) {
        if (!a.alive) continue;
        const cur = bottomByCol.get(a.col);
        if (!cur || a.row > cur.row) bottomByCol.set(a.col, a);
      }
      const shooters = [...bottomByCol.values()];
      if (shooters.length > 0) {
        // mira levemente na coluna do jogador metade das vezes
        let shooter = shooters[Math.floor(s.rng() * shooters.length)];
        if (s.rng() < Math.min(0.5, 0.2 + s.wave * 0.05)) {
          shooter = shooters.reduce((best, a) =>
            Math.abs(alienPos(s, a).x + ALIEN_W / 2 - s.playerX) < Math.abs(alienPos(s, best).x + ALIEN_W / 2 - s.playerX) ? a : best);
        }
        const p = alienPos(s, shooter);
        s.bullets.push({ x: p.x + ALIEN_W / 2, y: p.y + ALIEN_H + 2, vy: 125 + s.wave * 13, from: 'alien' });
      }
    }
  }

  // nave-mãe bônus
  if (s.mothership) {
    s.mothership.x += s.mothership.dir * 95 * step;
    if (s.mothership.x < -50 || s.mothership.x > INV_W + 50) s.mothership = null;
  } else {
    s.mothershipTimer -= step;
    if (s.mothershipTimer <= 0) {
      const dir = s.rng() < 0.5 ? 1 : -1;
      s.mothership = { x: dir === 1 ? -40 : INV_W + 40, dir };
      s.mothershipTimer = 18 + s.rng() * 14;
    }
  }

  // balas
  const dead = new Set<Bullet>();
  for (const b of s.bullets) {
    b.y += b.vy * step;
    if (b.y < 26 || b.y >= INV_H - 26) { dead.add(b); continue; }
    if (damageShield(s, b.x, b.y, b.from === 'player' ? 7 : 9)) { dead.add(b); continue; }
    if (b.from === 'player') {
      if (s.mothership && Math.abs(b.x - s.mothership.x) < 26 && b.y > 34 && b.y < 62) {
        const bonus = [50, 100, 150, 300][Math.floor(s.rng() * 4)];
        s.score += bonus;
        s.bursts.push({ x: s.mothership.x, y: 48, t: 0, gold: true });
        s.message = `Nave-mãe +${bonus}`;
        s.mothership = null;
        dead.add(b);
        continue;
      }
      for (const a of s.aliens) {
        if (!a.alive) continue;
        const p = alienPos(s, a);
        if (b.x >= p.x && b.x <= p.x + ALIEN_W && b.y >= p.y && b.y <= p.y + ALIEN_H) {
          a.alive = false;
          s.score += ROW_POINTS[a.row];
          s.bursts.push({ x: p.x + ALIEN_W / 2, y: p.y + ALIEN_H / 2, t: 0, gold: a.row === 0 });
          dead.add(b);
          break;
        }
      }
    } else if (s.respawnTimer <= 0 && s.invulnTimer <= 0 && Math.abs(b.x - s.playerX) < PLAYER_W / 2 && b.y > PLAYER_Y - 14 && b.y < PLAYER_Y + 14) {
      dead.add(b);
      s.lives -= 1;
      s.bursts.push({ x: s.playerX, y: PLAYER_Y, t: 0, gold: true });
      s.bullets = s.bullets.filter(x => x.from === 'player');
      if (s.lives <= 0) {
        s.over = true;
        s.message = 'Fim de jogo';
      } else {
        s.respawnTimer = 0.7;
        s.invulnTimer = 2.2; // renasce piscando e invulnerável, podendo se mover
        s.alienFireTimer = Math.max(s.alienFireTimer, 1.2);
        s.message = `Nave atingida — restam ${s.lives}`;
      }
    }
  }
  // bala do jogador × bala alien se anulam
  const playerBullet = s.bullets.find(b => b.from === 'player' && !dead.has(b));
  if (playerBullet) {
    for (const b of s.bullets) {
      if (b.from === 'alien' && !dead.has(b) && Math.abs(b.x - playerBullet.x) < 5 && Math.abs(b.y - playerBullet.y) < 12) {
        dead.add(b);
        dead.add(playerBullet);
        break;
      }
    }
  }
  s.bullets = s.bullets.filter(b => !dead.has(b));

  if (!s.extraLifeGiven && s.score >= 1500) {
    s.extraLifeGiven = true;
    s.lives += 1;
    s.message = 'Vida extra!';
  }
  if (!s.over && aliveCount(s) === 0) nextWave(s);
  return s;
}
