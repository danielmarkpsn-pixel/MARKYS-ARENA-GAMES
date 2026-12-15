// Motor puro da Sinuca (bola 8) da Arena: física, regras e mira da CPU.
// Sem React/DOM — testável em Node. Coordenadas da área de jogo: 1000×500,
// origem no canto superior esquerdo do feltro, raio da bola 14.
//
// Simplificações declaradas (base clássica, sem fingir torneio):
// - sem chamada de caçapa, sem regra de tabela após o contato, sem 3 faltas;
// - bola 8 encaçapada na saída volta ao ponto e a partida segue;
// - bola na mão pode ser colocada em qualquer lugar da mesa;
// - efeito contínuo pelo ponto de contato na branca (estilo Side Pocket):
//   alto/baixo proporcional após o primeiro contato, lateral curva a branca
//   rolando e chuta nas tabelas; reseta a cada tacada (quem chama zera).

export const TABLE_W = 1000;
export const TABLE_H = 500;
export const BALL_R = 14;
export const POCKET_R = 27;
export const POCKETS: { x: number; y: number }[] = [
  { x: 0, y: 0 }, { x: TABLE_W / 2, y: 0 }, { x: TABLE_W, y: 0 },
  { x: 0, y: TABLE_H }, { x: TABLE_W / 2, y: TABLE_H }, { x: TABLE_W, y: TABLE_H },
];

export type Player = 'you' | 'cpu';
export type Group = 'solids' | 'stripes';
export type Level = 'facil' | 'medio' | 'dificil';

export interface Ball { id: number; x: number; y: number; vx: number; vy: number; active: boolean }
export interface Spin { x: number; y: number } // -1..1 (x lateral, y alto positivo/baixo negativo)

export interface MatchState {
  balls: Ball[];
  turn: Player;
  groups: Record<Player, Group | null>;
  ballInHand: boolean;
  breakShot: boolean;
  winner: Player | null;
  message: string;
  shots: number;
}

export interface ShotEvents {
  firstContact: number | null;
  pocketed: number[]; // na ordem em que caíram (sem a branca)
  cuePocketed: boolean;
}

export const groupOf = (id: number): Group | null => (id >= 1 && id <= 7 ? 'solids' : id >= 9 && id <= 15 ? 'stripes' : null);
export const other = (p: Player): Player => (p === 'you' ? 'cpu' : 'you');
export const remaining = (s: MatchState, g: Group): number =>
  s.balls.filter(b => b.active && groupOf(b.id) === g).length;
export const clearedGroup = (s: MatchState, p: Player): boolean => {
  const g = s.groups[p];
  return g !== null && remaining(s, g) === 0;
};

// Triângulo clássico: 8 no centro, cantos um liso e um listrado.
const RACK = [1, 11, 2, 3, 8, 12, 13, 4, 14, 5, 6, 15, 7, 10, 9];

export function newMatch(first: Player = 'you'): MatchState {
  const balls: Ball[] = [{ id: 0, x: TABLE_W * 0.25, y: TABLE_H / 2, vx: 0, vy: 0, active: true }];
  const apexX = TABLE_W * 0.72;
  const dx = (BALL_R * 2 + 0.6) * Math.cos(Math.PI / 6);
  const dy = BALL_R * 2 + 0.6;
  let i = 0;
  for (let row = 0; row < 5; row++) {
    for (let k = 0; k <= row; k++) {
      balls.push({
        id: RACK[i++],
        x: apexX + row * dx,
        y: TABLE_H / 2 + (k - row / 2) * dy,
        vx: 0, vy: 0, active: true,
      });
    }
  }
  return {
    balls, turn: first, groups: { you: null, cpu: null },
    ballInHand: false, breakShot: true, winner: null,
    message: first === 'you' ? 'Saída sua: mire no triângulo e solte a tacada.' : 'A CPU vai sair.',
    shots: 0,
  };
}

export const cloneState = (s: MatchState): MatchState => ({
  ...s, balls: s.balls.map(b => ({ ...b })), groups: { ...s.groups },
});

export function validPlacement(s: MatchState, x: number, y: number): boolean {
  if (x < BALL_R || x > TABLE_W - BALL_R || y < BALL_R || y > TABLE_H - BALL_R) return false;
  if (POCKETS.some(p => Math.hypot(p.x - x, p.y - y) < POCKET_R + 4)) return false;
  return s.balls.every(b => b.id === 0 || !b.active || Math.hypot(b.x - x, b.y - y) >= BALL_R * 2 + 1);
}

export function placeCue(s: MatchState, x: number, y: number): boolean {
  if (!validPlacement(s, x, y)) return false;
  const cue = s.balls[0];
  cue.x = x; cue.y = y; cue.vx = 0; cue.vy = 0; cue.active = true;
  s.ballInHand = false;
  return true;
}

// ---------- Física ----------

const FRICTION = 150;      // desaceleração do feltro (unidades/s²)
const RAIL_RESTITUTION = 0.78;
const BALL_RESTITUTION = 0.96;
const STOP_SPEED = 5;

export interface ShotSession {
  state: MatchState;
  events: ShotEvents;
  spin: Spin;
  spinApplied: boolean;
  dirX: number; dirY: number;
  shotSpeed: number;
  done: boolean;
}

/**
 * Curva de força com toque suave de verdade: o começo do controle é fino
 * (5% anda só ~4% da mesa, para encostar e controlar a branca) e a força
 * cresce até a saída cheia em 100%, na mesma velocidade máxima de antes.
 */
export function shotSpeed(power: number): number {
  const p = Math.max(0, Math.min(1, power));
  return 90 + Math.pow(p, 1.35) * 1340;
}

export function beginShot(state: MatchState, angle: number, power: number, spin: Spin = { x: 0, y: 0 }): ShotSession {
  const cue = state.balls[0];
  const speed = shotSpeed(power);
  cue.vx = Math.cos(angle) * speed;
  cue.vy = Math.sin(angle) * speed;
  // Ponto de contato contínuo, limitado ao raio útil da branca.
  const mag = Math.hypot(spin.x, spin.y);
  const k = mag > 0.85 ? 0.85 / mag : 1;
  return {
    state, spin: { x: spin.x * k, y: spin.y * k }, spinApplied: false,
    dirX: Math.cos(angle), dirY: Math.sin(angle), shotSpeed: speed,
    events: { firstContact: null, pocketed: [], cuePocketed: false },
    done: false,
  };
}

// Tabelas como segmentos com boca nas caçapas: as pontas dos segmentos são
// as mandíbulas — raspar a boca quica na ponta, como na mesa de verdade,
// em vez do empurrão artificial de volta para dentro do feltro.
interface Cushion { x1: number; y1: number; x2: number; y2: number; nx: number; ny: number }
const CORNER_GAP = 46; // onde a tabela termina antes da caçapa de canto
const SIDE_GAP = 42;   // idem na caçapa do meio
const CUSHIONS: Cushion[] = [
  { x1: CORNER_GAP, y1: 0, x2: TABLE_W / 2 - SIDE_GAP, y2: 0, nx: 0, ny: 1 },
  { x1: TABLE_W / 2 + SIDE_GAP, y1: 0, x2: TABLE_W - CORNER_GAP, y2: 0, nx: 0, ny: 1 },
  { x1: CORNER_GAP, y1: TABLE_H, x2: TABLE_W / 2 - SIDE_GAP, y2: TABLE_H, nx: 0, ny: -1 },
  { x1: TABLE_W / 2 + SIDE_GAP, y1: TABLE_H, x2: TABLE_W - CORNER_GAP, y2: TABLE_H, nx: 0, ny: -1 },
  { x1: 0, y1: CORNER_GAP, x2: 0, y2: TABLE_H - CORNER_GAP, nx: 1, ny: 0 },
  { x1: TABLE_W, y1: CORNER_GAP, x2: TABLE_W, y2: TABLE_H - CORNER_GAP, nx: -1, ny: 0 },
];

function physicsStep(session: ShotSession, dt: number): void {
  const { balls } = session.state;
  // Efeito lateral curva a branca enquanto rola (english), decaindo com o
  // atrito — sutil em força normal, visível em tacada lenta com efeito.
  const cueBall = balls[0];
  if (cueBall.active && session.spin.x !== 0) {
    const sp = Math.hypot(cueBall.vx, cueBall.vy);
    if (sp > 30) {
      const accel = session.spin.x * 60 * Math.min(1, sp / 450);
      const rx = -cueBall.vy / sp, ry = cueBall.vx / sp;
      cueBall.vx += rx * accel * dt;
      cueBall.vy += ry * accel * dt;
    }
    session.spin.x *= Math.exp(-dt * 0.5);
    if (Math.abs(session.spin.x) < 0.01) session.spin.x = 0;
  }
  for (const b of balls) {
    if (!b.active) continue;
    const sp = Math.hypot(b.vx, b.vy);
    if (sp > 0) {
      const ns = Math.max(0, sp - FRICTION * dt - sp * 0.12 * dt);
      const k = ns < STOP_SPEED && sp < STOP_SPEED * 2 ? 0 : ns / sp;
      b.vx *= k; b.vy *= k;
    }
    b.x += b.vx * dt;
    b.y += b.vy * dt;
  }
  // Caçapas
  for (const b of balls) {
    if (!b.active) continue;
    if (POCKETS.some(p => Math.hypot(p.x - b.x, p.y - b.y) < POCKET_R)) {
      b.active = false; b.vx = 0; b.vy = 0;
      if (b.id === 0) session.events.cuePocketed = true;
      else session.events.pocketed.push(b.id);
    }
  }
  // Tabelas e mandíbulas: colisão do centro da bola com cada segmento.
  // No meio do segmento é a face da tabela; na ponta, a mandíbula da
  // caçapa, que devolve a bola com menos energia e em ângulo de verdade.
  for (const b of balls) {
    if (!b.active) continue;
    for (const c of CUSHIONS) {
      const dx = c.x2 - c.x1, dy = c.y2 - c.y1;
      const len2 = dx * dx + dy * dy;
      const t = Math.max(0, Math.min(1, ((b.x - c.x1) * dx + (b.y - c.y1) * dy) / len2));
      const px = c.x1 + t * dx, py = c.y1 + t * dy;
      let ox = b.x - px, oy = b.y - py;
      const d = Math.hypot(ox, oy);
      if (d >= BALL_R) continue;
      if (d < 0.001) { ox = c.nx; oy = c.ny; } else { ox /= d; oy /= d; }
      const jaw = t === 0 || t === 1;
      b.x = px + ox * BALL_R;
      b.y = py + oy * BALL_R;
      const vn = b.vx * ox + b.vy * oy;
      if (vn < 0) {
        const rest = jaw ? 0.58 : RAIL_RESTITUTION;
        b.vx -= (1 + rest) * vn * ox;
        b.vy -= (1 + rest) * vn * oy;
        if (!jaw) applySideSpin(session, b, c.nx, c.ny);
      }
    }
    // Rede de segurança: bola que escapou da boca sem cair não sai da mesa.
    if (b.x < -BALL_R || b.x > TABLE_W + BALL_R || b.y < -BALL_R || b.y > TABLE_H + BALL_R) {
      b.x = Math.max(BALL_R, Math.min(TABLE_W - BALL_R, b.x));
      b.y = Math.max(BALL_R, Math.min(TABLE_H - BALL_R, b.y));
      b.vx *= -0.5; b.vy *= -0.5;
    }
  }
  // Colisões bola-bola (elásticas, massas iguais)
  for (let i = 0; i < balls.length; i++) {
    const a = balls[i];
    if (!a.active) continue;
    for (let j = i + 1; j < balls.length; j++) {
      const c = balls[j];
      if (!c.active) continue;
      const dx = c.x - a.x, dy = c.y - a.y;
      const d2 = dx * dx + dy * dy;
      const min = BALL_R * 2;
      if (d2 >= min * min || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const nx = dx / d, ny = dy / d;
      const overlap = (min - d) / 2;
      a.x -= nx * overlap; a.y -= ny * overlap;
      c.x += nx * overlap; c.y += ny * overlap;
      const rel = (a.vx - c.vx) * nx + (a.vy - c.vy) * ny;
      if (rel > 0) {
        const impulse = rel * BALL_RESTITUTION;
        a.vx -= impulse * nx; a.vy -= impulse * ny;
        c.vx += impulse * nx; c.vy += impulse * ny;
        if (a.id === 0 || c.id === 0) {
          const target = a.id === 0 ? c : a;
          if (session.events.firstContact === null) {
            session.events.firstContact = target.id;
            applyFollowDraw(session);
          }
        }
      }
    }
  }
}

function applyFollowDraw(session: ShotSession): void {
  if (session.spinApplied || session.spin.y === 0) return;
  session.spinApplied = true;
  const cue = session.state.balls[0];
  // Proporcional ao ponto de contato e à força: puxada suave em tacada
  // leve, avanço/puxada fortes quando a tacada é firme.
  const factor = Math.max(0.25, Math.min(1.2, session.shotSpeed / 900));
  const boost = session.spin.y * 330 * factor;
  cue.vx += session.dirX * boost;
  cue.vy += session.dirY * boost;
}

function applySideSpin(session: ShotSession, b: Ball, nx: number, ny: number): void {
  if (b.id !== 0 || session.spin.x === 0) return;
  // Chute lateral na tabela, proporcional ao efeito que ainda resta.
  const kick = session.spin.x * 150;
  b.vx += -ny * kick;
  b.vy += nx * kick;
  session.spin.x *= 0.45;
}

/** Avança a tacada; retorna true quando todas as bolas pararam. */
export function stepShot(session: ShotSession, dt: number): boolean {
  if (session.done) return true;
  const maxSpeed = Math.max(...session.state.balls.filter(b => b.active).map(b => Math.hypot(b.vx, b.vy)), 0);
  // Substeps: nenhuma bola anda mais que meio raio por passo (não atravessa).
  const sub = Math.max(1, Math.min(240, Math.ceil((maxSpeed * dt) / (BALL_R * 0.5))));
  for (let i = 0; i < sub; i++) physicsStep(session, dt / sub);
  const moving = session.state.balls.some(b => b.active && Math.hypot(b.vx, b.vy) > 0);
  if (!moving) session.done = true;
  return session.done;
}

export function simulateShot(state: MatchState, angle: number, power: number, spin: Spin = { x: 0, y: 0 }): ShotSession {
  const session = beginShot(state, angle, power, spin);
  let guard = 0;
  while (!stepShot(session, 1 / 60) && guard++ < 60 * 30) { /* até parar */ }
  return session;
}

// ---------- Regras ----------

export function legalTargets(s: MatchState, p: Player): number[] {
  const active = s.balls.filter(b => b.active && b.id !== 0).map(b => b.id);
  const g = s.groups[p];
  if (!g) return active.filter(id => id !== 8);
  const own = active.filter(id => groupOf(id) === g);
  return own.length > 0 ? own : active.filter(id => id === 8);
}

const GROUP_LABEL: Record<Group, string> = { solids: 'lisas', stripes: 'listradas' };
export const groupLabel = (g: Group): string => GROUP_LABEL[g];
const who = (p: Player): string => (p === 'you' ? 'Você' : 'A CPU');

/** Aplica o resultado da tacada encerrada e devolve o novo estado da partida. */
export function resolveShot(before: MatchState, session: ShotSession): MatchState {
  const s = cloneState(session.state);
  const ev = session.events;
  const shooter = before.turn;
  const foe = other(shooter);
  s.shots = before.shots + 1;
  const wasBreak = before.breakShot;
  s.breakShot = false;
  const clearedBefore = clearedGroup(before, shooter);
  const eightDown = ev.pocketed.includes(8);

  if (eightDown && wasBreak) {
    // Simplificação: 8 na saída volta ao ponto e o jogo segue.
    const eight = s.balls.find(b => b.id === 8)!;
    eight.x = TABLE_W * 0.72 + 2 * ((BALL_R * 2 + 0.6) * Math.cos(Math.PI / 6));
    eight.y = TABLE_H / 2; eight.vx = 0; eight.vy = 0; eight.active = true;
    ev.pocketed = ev.pocketed.filter(id => id !== 8);
  } else if (eightDown) {
    const legal = clearedBefore && !ev.cuePocketed && ev.firstContact === 8;
    s.winner = legal ? shooter : foe;
    s.message = legal
      ? `${who(shooter)} encaçapou a 8 e venceu a partida!`
      : `${who(shooter)} derrubou a 8 ${clearedBefore ? 'com falta' : 'antes da hora'} e perdeu a partida.`;
    return s;
  }

  // Falta?
  const targets = legalTargets(before, shooter);
  let foul: string | null = null;
  if (ev.cuePocketed) foul = 'branca na caçapa';
  else if (ev.firstContact === null) foul = 'nenhum contato';
  else if (!wasBreak && !targets.includes(ev.firstContact)) foul = 'primeiro contato na bola errada';

  // Definição de grupo (mesa aberta, fora da saída, sem falta)
  let assigned: Group | null = null;
  if (!before.groups[shooter] && !wasBreak && !foul) {
    const first = ev.pocketed.find(id => groupOf(id) !== null);
    if (first !== undefined) {
      assigned = groupOf(first);
      s.groups[shooter] = assigned;
      s.groups[foe] = assigned === 'solids' ? 'stripes' : 'solids';
    }
  }

  const myGroup = s.groups[shooter];
  const pocketedOwn = myGroup
    ? ev.pocketed.some(id => groupOf(id) === myGroup)
    : ev.pocketed.some(id => id !== 8);
  const keepTurn = !foul && pocketedOwn;

  if (foul) {
    s.turn = foe;
    s.ballInHand = true;
    s.balls[0].active = false;
    s.message = `Falta de ${shooter === 'you' ? 'você' : 'a CPU'} (${foul}). Bola na mão para ${foe === 'you' ? 'você' : 'a CPU'}.`;
  } else if (keepTurn) {
    s.turn = shooter;
    s.ballInHand = false;
    s.message = assigned
      ? `${who(shooter)} ficou com as ${groupLabel(assigned)} e continua.`
      : wasBreak
        ? `${who(shooter)} encaçapou na saída e continua — mesa ainda aberta.`
        : `${who(shooter)} encaçapou e continua na mesa.`;
  } else {
    s.turn = foe;
    s.ballInHand = false;
    s.message = assigned
      ? `${who(shooter)} ficou com as ${groupLabel(assigned)}. Vez de ${foe === 'you' ? 'você' : 'a CPU'}.`
      : `Vez de ${foe === 'you' ? 'você' : 'a CPU'}.`;
  }
  if (!s.winner && clearedGroup(s, s.turn) && s.groups[s.turn]) {
    s.message += ` ${who(s.turn)} limpou o grupo: agora é a bola 8.`;
  }
  return s;
}

// ---------- Mira da CPU ----------

export interface CpuShot { angle: number; power: number; spin: Spin; place?: { x: number; y: number }; defensive: boolean }

const AIM_ERROR: Record<Level, number> = { facil: 0.034, medio: 0.015, dificil: 0.0055 };

function segmentClear(s: MatchState, x1: number, y1: number, x2: number, y2: number, ignore: number[]): boolean {
  const dx = x2 - x1, dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return true;
  for (const b of s.balls) {
    if (!b.active || ignore.includes(b.id)) continue;
    const t = Math.max(0, Math.min(1, ((b.x - x1) * dx + (b.y - y1) * dy) / len2));
    const px = x1 + t * dx, py = y1 + t * dy;
    if (Math.hypot(b.x - px, b.y - py) < BALL_R * 2 - 1) return false;
  }
  return true;
}

export function cpuShot(s: MatchState, level: Level, rng: () => number = Math.random): CpuShot {
  const err = () => (rng() + rng() - 1) * AIM_ERROR[level];
  // Quanto efeito a CPU sabe usar: Fácil quase nada, Difícil joga posição.
  const spinSkill = level === 'dificil' ? 1 : level === 'medio' ? 0.6 : 0.15;
  if (s.breakShot) {
    const apex = s.balls.find(b => b.id === 1)!;
    const cue = s.balls[0];
    return {
      angle: Math.atan2(apex.y - cue.y, apex.x - cue.x) + err() * 0.4, power: 1,
      spin: { x: 0, y: 0.35 * spinSkill }, defensive: false,
    };
  }
  const targets = legalTargets(s, s.turn);
  const cue = s.balls[0];
  interface Cand { angle: number; power: number; spin: Spin; score: number; place?: { x: number; y: number } }
  // Efeito da CPU: bola quase reta pede puxada (não seguir atrás e cair
  // junto), corte pede avanço para a branca não morrer no contato; um
  // toque lateral leve ajuda a sair da tabela. Escala com o nível.
  const spinFor = (cosCut: number): Spin => ({
    x: (rng() - 0.5) * 0.5 * spinSkill,
    y: (cosCut > 0.92 ? -0.45 : cosCut > 0.7 ? -0.1 : 0.35) * spinSkill,
  });
  const candidates: Cand[] = [];

  for (const id of targets) {
    const t = s.balls.find(b => b.id === id)!;
    for (const pocket of POCKETS) {
      const pdx = pocket.x - t.x, pdy = pocket.y - t.y;
      const pd = Math.hypot(pdx, pdy);
      if (pd < 1) continue;
      const ux = pdx / pd, uy = pdy / pd;
      const gx = t.x - ux * BALL_R * 2, gy = t.y - uy * BALL_R * 2; // bola fantasma
      if (!segmentClear(s, t.x, t.y, pocket.x, pocket.y, [0, id])) continue;
      if (s.ballInHand) {
        // Procura um ponto de colocação alinhado atrás da fantasma.
        for (const dist of [170, 240, 320, 130]) {
          const px = gx - ux * dist, py = gy - uy * dist;
          if (!validPlacement(s, px, py)) continue;
          if (!segmentClear(s, px, py, gx, gy, [0, id])) continue;
          candidates.push({
            angle: Math.atan2(gy - py, gx - px),
            power: Math.min(0.88, 0.34 + (dist + pd) / 1500),
            spin: spinFor(1),
            score: dist + pd, place: { x: px, y: py },
          });
          break;
        }
      } else {
        if (!segmentClear(s, cue.x, cue.y, gx, gy, [0, id])) continue;
        const cdx = gx - cue.x, cdy = gy - cue.y;
        const cd = Math.hypot(cdx, cdy);
        if (cd < 1) continue;
        const cosCut = (cdx / cd) * ux + (cdy / cd) * uy;
        if (cosCut < 0.25) continue; // corte fino demais
        candidates.push({
          angle: Math.atan2(cdy, cdx),
          power: Math.min(0.92, 0.34 + (cd + pd) / 1400 + (1 - cosCut) * 0.25),
          spin: spinFor(cosCut),
          score: cd + pd + (1 - cosCut) * 500,
        });
      }
    }
  }

  if (candidates.length > 0) {
    candidates.sort((a, b) => a.score - b.score);
    const pick = level === 'facil' && candidates.length > 2 && rng() < 0.4
      ? candidates[Math.floor(rng() * Math.min(3, candidates.length))]
      : candidates[0];
    return { angle: pick.angle + err(), power: pick.power, spin: pick.spin, place: pick.place, defensive: false };
  }

  // Defensiva: contato fino e suave na bola legal mais próxima.
  let best: Ball | null = null; let bestD = Infinity;
  for (const id of targets) {
    const t = s.balls.find(b => b.id === id)!;
    const d = Math.hypot(t.x - cue.x, t.y - cue.y);
    if (d < bestD) { bestD = d; best = t; }
  }
  if (!best) return { angle: 0, power: 0.35, spin: { x: 0, y: 0 }, defensive: true };
  if (s.ballInHand) {
    // Coloca a branca perto e alinhada para um contato seguro.
    for (const dist of [150, 220, 300]) {
      for (let a = 0; a < 12; a++) {
        const ang = (a / 12) * Math.PI * 2;
        const px = best.x + Math.cos(ang) * dist, py = best.y + Math.sin(ang) * dist;
        if (validPlacement(s, px, py) && segmentClear(s, px, py, best.x, best.y, [0, best.id])) {
          return {
            angle: Math.atan2(best.y - py, best.x - px) + err(), power: 0.38,
            spin: { x: 0, y: -0.5 * spinSkill }, place: { x: px, y: py }, defensive: true,
          };
        }
      }
    }
  }
  const base = Math.atan2(best.y - cue.y, best.x - cue.x);
  const thin = Math.asin(Math.min(0.92, (BALL_R * 1.55) / Math.max(bestD, BALL_R * 2)));
  return {
    angle: base + (rng() < 0.5 ? thin : -thin) + err(),
    // Força pela distância na curva nova: chega sem espalhar a mesa.
    power: Math.max(0.3, Math.min(0.78, 0.24 + bestD / 1300)),
    spin: { x: (rng() - 0.5) * 0.4 * spinSkill, y: -0.45 * spinSkill },
    defensive: true,
  };
}

// ---------- Linha guia (UI) ----------

export interface AimGuide {
  hitId: number | null;
  ghostX: number; ghostY: number;   // onde a branca encosta
  targetDirX: number; targetDirY: number; // direção prevista da bola alvo
  cueDirX: number; cueDirY: number;       // desvio previsto da branca
  endX: number; endY: number;             // fim da linha se não acertar nada
}

export function aimGuide(s: MatchState, angle: number): AimGuide {
  const cue = s.balls[0];
  const dx = Math.cos(angle), dy = Math.sin(angle);
  let bestT = Infinity; let hit: Ball | null = null;
  for (const b of s.balls) {
    if (!b.active || b.id === 0) continue;
    const ox = b.x - cue.x, oy = b.y - cue.y;
    const t = ox * dx + oy * dy;
    if (t <= 0) continue;
    const perp2 = ox * ox + oy * oy - t * t;
    const min = BALL_R * 2;
    if (perp2 >= min * min) continue;
    const hitT = t - Math.sqrt(min * min - perp2);
    if (hitT < bestT) { bestT = hitT; hit = b; }
  }
  // Distância até a tabela
  let wallT = Infinity;
  if (dx > 0) wallT = Math.min(wallT, (TABLE_W - BALL_R - cue.x) / dx);
  if (dx < 0) wallT = Math.min(wallT, (BALL_R - cue.x) / dx);
  if (dy > 0) wallT = Math.min(wallT, (TABLE_H - BALL_R - cue.y) / dy);
  if (dy < 0) wallT = Math.min(wallT, (BALL_R - cue.y) / dy);
  if (!hit || bestT > wallT) {
    return {
      hitId: null, ghostX: cue.x + dx * wallT, ghostY: cue.y + dy * wallT,
      targetDirX: 0, targetDirY: 0, cueDirX: dx, cueDirY: dy,
      endX: cue.x + dx * wallT, endY: cue.y + dy * wallT,
    };
  }
  const gx = cue.x + dx * bestT, gy = cue.y + dy * bestT;
  let tx = hit.x - gx, ty = hit.y - gy;
  const td = Math.hypot(tx, ty) || 1; tx /= td; ty /= td;
  const dot = dx * tx + dy * ty;
  let cx = dx - dot * tx, cy = dy - dot * ty;
  const cd = Math.hypot(cx, cy);
  if (cd > 0.001) { cx /= cd; cy /= cd; } else { cx = 0; cy = 0; }
  return { hitId: hit.id, ghostX: gx, ghostY: gy, targetDirX: tx, targetDirY: ty, cueDirX: cx, cueDirY: cy, endX: gx, endY: gy };
}
