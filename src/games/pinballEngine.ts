// Motor puro do Neon Pinball da casa: física da bola com gravidade, paredes,
// palhetas que rebatem com impulso, 3 bumpers, alvos, rollovers NEON que
// sobem o multiplicador, slingshots, rampa com captura, lançador com força
// carregada, 3 bolas (+1 extra aos 25.000) e combo por acertos seguidos.
// Sem DOM; o desenho fica em Pinball.tsx. Determinístico (sem aleatoriedade).

export const PIN_W = 420;
export const PIN_H = 720;
export const BALL_R = 11;
export const GRAVITY = 1500;
export const MAX_SPEED = 1950;
export const START_BALLS = 3;
export const EXTRA_BALL_AT = 25000;
export const MAX_MULTIPLIER = 5;
export const COMBO_WINDOW = 2.5;

// Geometria da mesa (o componente desenha a partir daqui, sem duplicar).
export const LANE_X = 372; // divisória do canal do lançador
export const LANE_BALL_X = 388;
export const PLUNGER_Y = 678;
export const SERVE = { x: LANE_BALL_X, y: PLUNGER_Y - BALL_R };

export type WallKind = 'parede' | 'guia' | 'divisoria' | 'trilho' | 'placa';
export interface Wall { x1: number; y1: number; x2: number; y2: number; kind: WallKind }

function topArc(): Wall[] {
  // Arco superior elíptico: centro (210,150), raios 194 x 134.
  const walls: Wall[] = [];
  const steps = 18;
  let prev = { x: 16, y: 150 };
  for (let i = 1; i <= steps; i++) {
    const a = Math.PI - (i / steps) * Math.PI;
    const p = { x: 210 + 194 * Math.cos(a), y: 150 - 134 * Math.sin(a) };
    walls.push({ x1: prev.x, y1: prev.y, x2: p.x, y2: p.y, kind: 'parede' });
    prev = p;
  }
  return walls;
}

export const WALLS: Wall[] = [
  ...topArc(),
  { x1: 16, y1: 150, x2: 16, y2: 566, kind: 'parede' }, // parede esquerda
  { x1: 404, y1: 150, x2: 404, y2: PLUNGER_Y, kind: 'parede' }, // parede direita
  { x1: LANE_X, y1: 196, x2: LANE_X, y2: 692, kind: 'divisoria' }, // canal do lançador
  { x1: LANE_X, y1: PLUNGER_Y, x2: 404, y2: PLUNGER_Y, kind: 'placa' }, // placa do lançador
  { x1: 16, y1: 584, x2: 130, y2: 654, kind: 'guia' }, // funil esquerdo
  { x1: LANE_X, y1: 584, x2: 258, y2: 654, kind: 'guia' }, // funil direito
  // divisórias das pistas NEON (topo)
  { x1: 118, y1: 58, x2: 118, y2: 142, kind: 'guia' },
  { x1: 186, y1: 48, x2: 186, y2: 142, kind: 'guia' },
  { x1: 254, y1: 52, x2: 254, y2: 142, kind: 'guia' },
  // costas dos slingshots (a face que chuta é tratada à parte)
  { x1: 52, y1: 478, x2: 52, y2: 548, kind: 'guia' },
  { x1: 52, y1: 548, x2: 126, y2: 548, kind: 'guia' },
  { x1: 336, y1: 478, x2: 336, y2: 548, kind: 'guia' },
  { x1: 336, y1: 548, x2: 262, y2: 548, kind: 'guia' },
  // trilhos da boca da rampa
  { x1: 260, y1: 464, x2: 282, y2: 428, kind: 'trilho' },
  { x1: 332, y1: 464, x2: 310, y2: 428, kind: 'trilho' },
];

export interface Bumper { x: number; y: number; r: number; flash: number; cooldown: number }
export interface Target { x: number; y: number; r: number; lit: boolean; flash: number }
export interface Rollover { x: number; y: number; letter: string; lit: boolean; cooldown: number }
export interface Sling {
  ax: number; ay: number; bx: number; by: number; cx: number; cy: number;
  flash: number; cooldown: number;
}
export interface Post { x: number; y: number; r: number }

export const BUMPER_DEFS = [
  { x: 116, y: 214 }, { x: 272, y: 214 }, { x: 194, y: 308 },
];
export const TARGET_DEFS = [
  { x: 44, y: 332 }, { x: 44, y: 392 }, { x: 344, y: 332 }, { x: 344, y: 392 },
];
export const ROLLOVER_DEFS = [
  { x: 84, letter: 'N' }, { x: 152, letter: 'E' },
  { x: 220, letter: 'O' }, { x: 288, letter: 'N' },
];
export const ROLLOVER_Y = 112;
export const SLING_DEFS = [
  { ax: 52, ay: 478, bx: 52, by: 548, cx: 126, cy: 548 },
  { ax: 336, ay: 478, bx: 336, by: 548, cx: 262, cy: 548 },
];
export const POSTS: Post[] = [
  { x: LANE_X, y: 196, r: 6 }, // topo da divisória do canal
  { x: 118, y: 58, r: 5 }, { x: 186, y: 48, r: 5 }, { x: 254, y: 52, r: 5 },
];

// Rampa: boca à direita, curva elevada até cair no lado esquerdo.
export const RAMP_MOUTH = { x: 296, y: 420 };
export const RAMP_P0 = { x: 296, y: 420 };
export const RAMP_P1 = { x: 352, y: 128 };
export const RAMP_P2 = { x: 88, y: 384 };
export const RAMP_TIME = 0.95;

export function rampPoint(t: number): { x: number; y: number } {
  const u = 1 - t;
  return {
    x: u * u * RAMP_P0.x + 2 * u * t * RAMP_P1.x + t * t * RAMP_P2.x,
    y: u * u * RAMP_P0.y + 2 * u * t * RAMP_P1.y + t * t * RAMP_P2.y,
  };
}

export const FLIPPER_LEN = 54;
export interface Flipper {
  side: 'esquerda' | 'direita';
  pivotX: number; pivotY: number;
  angle: number; restAngle: number; upAngle: number;
  angVel: number; pressed: boolean;
}
export function flipperTip(f: Flipper): { x: number; y: number } {
  return { x: f.pivotX + FLIPPER_LEN * Math.cos(f.angle), y: f.pivotY + FLIPPER_LEN * Math.sin(f.angle) };
}

export type PinballPhase = 'lancador' | 'jogando' | 'rampa' | 'fim';

export interface FloatText { x: number; y: number; text: string; t: number }

export interface PinballState {
  ball: { x: number; y: number; vx: number; vy: number };
  flippers: [Flipper, Flipper];
  bumpers: Bumper[];
  targets: Target[];
  rollovers: Rollover[];
  slings: Sling[];
  phase: PinballPhase;
  power: number; // 0..1, força carregada do lançador
  charging: boolean;
  rampT: number;
  score: number;
  ballsLeft: number; // inclui a bola atual
  multiplier: number;
  combo: number;
  comboTimer: number;
  extraBallGiven: boolean;
  over: boolean;
  message: string;
  messageT: number;
  floats: FloatText[];
  time: number;
  stillTimer: number;
}

export interface PinballInput { left: boolean; right: boolean; launch: boolean }

const FLIP_UP_SPEED = 21; // rad/s
const FLIP_DOWN_SPEED = 14;

export function createPinball(): PinballState {
  return {
    ball: { x: SERVE.x, y: SERVE.y, vx: 0, vy: 0 },
    flippers: [
      {
        side: 'esquerda', pivotX: 134, pivotY: 664,
        angle: 0.56, restAngle: 0.56, upAngle: -0.52, angVel: 0, pressed: false,
      },
      {
        side: 'direita', pivotX: 254, pivotY: 664,
        angle: Math.PI - 0.56, restAngle: Math.PI - 0.56, upAngle: Math.PI + 0.52,
        angVel: 0, pressed: false,
      },
    ],
    bumpers: BUMPER_DEFS.map(d => ({ ...d, r: 26, flash: 0, cooldown: 0 })),
    targets: TARGET_DEFS.map(d => ({ ...d, r: 13, lit: false, flash: 0 })),
    rollovers: ROLLOVER_DEFS.map(d => ({ x: d.x, y: ROLLOVER_Y, letter: d.letter, lit: false, cooldown: 0 })),
    slings: SLING_DEFS.map(d => ({ ...d, flash: 0, cooldown: 0 })),
    phase: 'lancador',
    power: 0,
    charging: false,
    rampT: 0,
    score: 0,
    ballsLeft: START_BALLS,
    multiplier: 1,
    combo: 0,
    comboTimer: 0,
    extraBallGiven: false,
    over: false,
    message: '',
    messageT: 0,
    floats: [],
    time: 0,
    stillTimer: 0,
  };
}

function setMessage(s: PinballState, text: string, dur = 1.7) {
  s.message = text;
  s.messageT = dur;
}

function addFloat(s: PinballState, x: number, y: number, text: string) {
  s.floats.push({ x, y, text, t: 0 });
  if (s.floats.length > 14) s.floats.splice(0, s.floats.length - 14);
}

// Pontua com multiplicador + bônus de combo (acertos em até 2,5s um do outro).
function addScore(s: PinballState, base: number, x: number, y: number) {
  s.combo = s.comboTimer > 0 ? s.combo + 1 : 1;
  s.comboTimer = COMBO_WINDOW;
  const bonus = Math.min(s.combo - 1, 8) * 25;
  const points = base * s.multiplier + bonus;
  s.score += points;
  addFloat(s, x, y - 18, `+${points}`);
  if (s.combo >= 4) addFloat(s, s.ball.x, s.ball.y - 34, `COMBO x${s.combo}`);
  if (!s.extraBallGiven && s.score >= EXTRA_BALL_AT) {
    s.extraBallGiven = true;
    s.ballsLeft += 1;
    setMessage(s, 'Bola extra!', 2.2);
  }
  return points;
}

function serveBall(s: PinballState) {
  s.ball.x = SERVE.x;
  s.ball.y = SERVE.y;
  s.ball.vx = 0;
  s.ball.vy = 0;
  s.phase = 'lancador';
  s.power = 0;
  s.charging = false;
  s.stillTimer = 0;
}

function drainBall(s: PinballState) {
  s.ballsLeft -= 1;
  s.combo = 0;
  s.comboTimer = 0;
  s.multiplier = 1;
  for (const r of s.rollovers) r.lit = false;
  for (const t of s.targets) t.lit = false;
  if (s.ballsLeft <= 0) {
    s.ballsLeft = 0;
    s.over = true;
    s.phase = 'fim';
    setMessage(s, 'Fim de jogo', 3);
  } else {
    setMessage(s, s.ballsLeft === 1 ? 'Última bola!' : 'Bola perdida');
    serveBall(s);
  }
}

function capSpeed(s: PinballState) {
  const sp = Math.hypot(s.ball.vx, s.ball.vy);
  if (sp > MAX_SPEED) {
    s.ball.vx = (s.ball.vx / sp) * MAX_SPEED;
    s.ball.vy = (s.ball.vy / sp) * MAX_SPEED;
  }
}

// Colisão bola x segmento: empurra para fora e reflete a velocidade normal.
function collideSegment(
  s: PinballState, x1: number, y1: number, x2: number, y2: number,
  restitution: number, friction = 0, h = 0,
): { hit: boolean; nx: number; ny: number; cx: number; cy: number; preVx: number; preVy: number } {
  const b = s.ball;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((b.x - x1) * dx + (b.y - y1) * dy) / len2));
  const cx = x1 + t * dx;
  const cy = y1 + t * dy;
  let nx = b.x - cx;
  let ny = b.y - cy;
  const dist = Math.hypot(nx, ny);
  if (dist >= BALL_R) return { hit: false, nx: 0, ny: 0, cx, cy, preVx: b.vx, preVy: b.vy };
  if (dist < 0.001) {
    const len = Math.sqrt(len2);
    nx = -dy / len;
    ny = dx / len;
  } else {
    nx /= dist;
    ny /= dist;
  }
  b.x = cx + nx * BALL_R;
  b.y = cy + ny * BALL_R;
  const preVx = b.vx;
  const preVy = b.vy;
  const vn = b.vx * nx + b.vy * ny;
  if (vn < 0) {
    b.vx -= (1 + restitution) * vn * nx;
    b.vy -= (1 + restitution) * vn * ny;
  }
  if (friction > 0 && h > 0) {
    // atrito de rolamento: segura a bola nas guias e na palheta
    const tx = -ny;
    const ty = nx;
    const vt = b.vx * tx + b.vy * ty;
    const damped = vt * Math.exp(-friction * h);
    b.vx += (damped - vt) * tx;
    b.vy += (damped - vt) * ty;
  }
  return { hit: true, nx, ny, cx, cy, preVx, preVy };
}

function collideCircle(
  s: PinballState, x: number, y: number, r: number, restitution: number, minKick = 0,
): boolean {
  const b = s.ball;
  let nx = b.x - x;
  let ny = b.y - y;
  const dist = Math.hypot(nx, ny);
  if (dist >= r + BALL_R) return false;
  if (dist < 0.001) { nx = 0; ny = -1; } else { nx /= dist; ny /= dist; }
  b.x = x + nx * (r + BALL_R);
  b.y = y + ny * (r + BALL_R);
  const vn = b.vx * nx + b.vy * ny;
  if (vn < 0) {
    b.vx -= (1 + restitution) * vn * nx;
    b.vy -= (1 + restitution) * vn * ny;
  }
  if (minKick > 0) {
    const out = b.vx * nx + b.vy * ny;
    if (out < minKick) {
      b.vx += (minKick - out) * nx;
      b.vy += (minKick - out) * ny;
    }
  }
  return true;
}

function stepFlippers(s: PinballState, h: number) {
  for (const f of s.flippers) {
    const target = f.pressed ? f.upAngle : f.restAngle;
    const speed = f.pressed ? FLIP_UP_SPEED : FLIP_DOWN_SPEED;
    const delta = target - f.angle;
    const move = Math.max(-speed * h, Math.min(speed * h, delta));
    f.angle += move;
    f.angVel = h > 0 ? move / h : 0;
  }
}

function collideFlipper(s: PinballState, f: Flipper, h: number) {
  const tip = flipperTip(f);
  const probe = collideSegment(s, f.pivotX, f.pivotY, tip.x, tip.y, 0.3, 2.4, h);
  if (!probe.hit || Math.abs(f.angVel) <= 0.5) return;
  // reflexão contra superfície em movimento: v' = v - (1+e)·((v-vs)·n)·n,
  // com vs = velocidade da palheta no ponto de contato (ω × r). Aplicada uma
  // vez por resolução, sem empilhar impulso a cada subpasso de contato.
  const rx = probe.cx - f.pivotX;
  const ry = probe.cy - f.pivotY;
  const svx = -f.angVel * ry;
  const svy = f.angVel * rx;
  const vnRel = (probe.preVx - svx) * probe.nx + (probe.preVy - svy) * probe.ny;
  if (vnRel >= 0) return;
  const b = s.ball;
  b.vx = probe.preVx - 1.35 * vnRel * probe.nx;
  b.vy = probe.preVy - 1.35 * vnRel * probe.ny;
  // soco extra quando a palheta está subindo contra a bola
  const vnSurf = svx * probe.nx + svy * probe.ny;
  if (vnSurf > 150) {
    b.vx += probe.nx * vnSurf * 0.22;
    b.vy += probe.ny * vnSurf * 0.22;
  }
  // atrito de rolamento sobre a palheta
  const tx = -probe.ny;
  const ty = probe.nx;
  const vt = b.vx * tx + b.vy * ty;
  const damped = vt * Math.exp(-2.4 * h);
  b.vx += (damped - vt) * tx;
  b.vy += (damped - vt) * ty;
}

function physicsSubstep(s: PinballState, h: number) {
  const b = s.ball;
  stepFlippers(s, h);

  if (s.phase === 'rampa') {
    s.rampT += h / RAMP_TIME;
    if (s.rampT >= 1) {
      const p = rampPoint(1);
      b.x = p.x; b.y = p.y;
      b.vx = -30; b.vy = 60;
      s.phase = 'jogando';
    } else {
      const p = rampPoint(s.rampT);
      b.x = p.x; b.y = p.y;
      b.vx = 0; b.vy = 0;
    }
    return;
  }

  b.vy += GRAVITY * h;
  b.vx *= 1 - 0.015 * h; // arrasto mínimo
  b.x += b.vx * h;
  b.y += b.vy * h;

  for (const w of WALLS) {
    const rest = w.kind === 'guia' ? 0.12 : w.kind === 'placa' ? 0.28 : 0.45;
    const friction = w.kind === 'guia' ? 4.0 : w.kind === 'placa' ? 2.0 : w.kind === 'trilho' ? 0.5 : 0.35;
    collideSegment(s, w.x1, w.y1, w.x2, w.y2, rest, friction, h);
  }
  for (const p of POSTS) collideCircle(s, p.x, p.y, p.r, 0.5);
  for (const f of s.flippers) {
    collideCircle(s, f.pivotX, f.pivotY, 9, 0.35); // base da palheta
    collideFlipper(s, f, h);
  }

  for (const bumper of s.bumpers) {
    if (collideCircle(s, bumper.x, bumper.y, bumper.r, 0.6, 640) && bumper.cooldown <= 0) {
      bumper.cooldown = 0.12;
      bumper.flash = 1;
      addScore(s, 100, bumper.x, bumper.y - bumper.r);
    }
  }

  for (const target of s.targets) {
    if (collideCircle(s, target.x, target.y, target.r, 0.55, 400) && target.flash <= 0) {
      target.flash = 1;
      if (!target.lit) {
        target.lit = true;
        addScore(s, 250, target.x, target.y);
        if (s.targets.every(t => t.lit)) {
          for (const t of s.targets) t.lit = false;
          addScore(s, 1000, 194, 360);
          setMessage(s, 'Todos os alvos! +bônus');
        }
      } else {
        addScore(s, 50, target.x, target.y);
      }
    }
  }

  for (const sling of s.slings) {
    const hit = collideSegment(s, sling.ax, sling.ay, sling.cx, sling.cy, 0.4);
    if (hit.hit && sling.cooldown <= 0) {
      sling.cooldown = 0.18;
      sling.flash = 1;
      // chute do slingshot na direção da normal da face
      s.ball.vx += hit.nx * 520;
      s.ball.vy += hit.ny * 520 - 60;
      const out = Math.hypot(s.ball.vx, s.ball.vy);
      if (out > 800) { s.ball.vx *= 800 / out; s.ball.vy *= 800 / out; }
      addScore(s, 50, (sling.ax + sling.cx) / 2, (sling.ay + sling.cy) / 2);
    }
  }

  // rollovers NEON
  if (s.phase === 'jogando') {
    for (const r of s.rollovers) {
      if (r.cooldown <= 0 && Math.hypot(b.x - r.x, b.y - r.y) < 20) {
        r.cooldown = 0.7;
        if (!r.lit) {
          r.lit = true;
          addScore(s, 150, r.x, r.y);
          if (s.rollovers.every(o => o.lit)) {
            for (const o of s.rollovers) o.lit = false;
            if (s.multiplier < MAX_MULTIPLIER) {
              s.multiplier += 1;
              setMessage(s, `NEON! Multiplicador ${s.multiplier}x`);
            } else {
              setMessage(s, 'NEON! Bônus máximo');
            }
            addScore(s, 500, 194, 170);
          }
        } else {
          addScore(s, 25, r.x, r.y);
        }
      }
    }

    // captura da rampa: bola subindo pela boca
    if (b.vy < -140 && Math.hypot(b.x - RAMP_MOUTH.x, b.y - RAMP_MOUTH.y) < 26) {
      s.phase = 'rampa';
      s.rampT = 0;
      addScore(s, 750, RAMP_MOUTH.x, RAMP_MOUTH.y);
      setMessage(s, 'Rampa neon!', 1.2);
      return;
    }
  }

  capSpeed(s);

  // bola assentou de volta no canal: pode relançar
  if (s.phase === 'jogando' && b.x > LANE_X + 4 && b.y > PLUNGER_Y - 46
    && Math.hypot(b.vx, b.vy) < 210) {
    serveBall(s);
    setMessage(s, 'Relance a bola!', 1.2);
    return;
  }

  // dreno
  if (b.y - BALL_R > PIN_H) {
    drainBall(s);
    return;
  }

  // rede de segurança: bola fora da mesa por algum caminho estranho
  if (b.x < -30 || b.x > PIN_W + 30 || b.y < -60) {
    b.x = 194; b.y = 200; b.vx = 0; b.vy = 120;
  }
}

export function stepPinball(s: PinballState, input: PinballInput, dt: number) {
  const step = Math.max(0, Math.min(dt, 0.05));
  s.time += step;
  if (s.messageT > 0) s.messageT -= step;
  for (const f of s.floats) { f.t += step; f.y -= 34 * step; }
  s.floats = s.floats.filter(f => f.t < 0.95);
  for (const b of s.bumpers) { b.flash = Math.max(0, b.flash - step * 5); b.cooldown -= step; }
  for (const t of s.targets) t.flash = Math.max(0, t.flash - step * 5);
  for (const sl of s.slings) { sl.flash = Math.max(0, sl.flash - step * 5); sl.cooldown -= step; }
  for (const r of s.rollovers) r.cooldown -= step;
  if (s.comboTimer > 0) {
    s.comboTimer -= step;
    if (s.comboTimer <= 0) s.combo = 0;
  }
  if (s.over || step === 0) return;

  s.flippers[0].pressed = input.left;
  s.flippers[1].pressed = input.right;

  // lançador: segurar carrega, soltar dispara
  if (s.phase === 'lancador') {
    if (input.launch) {
      s.charging = true;
      s.power = Math.min(1, s.power + step / 1.15);
    } else if (s.charging) {
      s.charging = false;
      s.phase = 'jogando';
      s.ball.vx = 0;
      s.ball.vy = -(720 + s.power * 1080);
      s.power = 0;
      setMessage(s, '', 0);
    }
  }

  // subpassos para a bola rápida não atravessar paredes/palhetas
  const speed = Math.hypot(s.ball.vx, s.ball.vy);
  const n = Math.max(1, Math.min(24, Math.ceil((speed * step) / 5)));
  const h = step / n;
  for (let i = 0; i < n && !s.over; i++) physicsSubstep(s, h);

  // bola parada em lugar estranho (equilibrada): empurrãozinho de volta ao jogo.
  // Bola presa na palheta levantada é jogada legítima e não é mexida.
  if (s.phase === 'jogando') {
    const sp = Math.hypot(s.ball.vx, s.ball.vy);
    const onFlipper = s.flippers.some(f => {
      const tip = flipperTip(f);
      const dx = tip.x - f.pivotX;
      const dy = tip.y - f.pivotY;
      const t = Math.max(0, Math.min(1,
        ((s.ball.x - f.pivotX) * dx + (s.ball.y - f.pivotY) * dy) / (FLIPPER_LEN * FLIPPER_LEN)));
      const cx = f.pivotX + t * dx;
      const cy = f.pivotY + t * dy;
      return Math.hypot(s.ball.x - cx, s.ball.y - cy) < BALL_R + 4;
    });
    if (sp < 32 && !onFlipper && s.ball.x < LANE_X) {
      s.stillTimer += step;
      if (s.stillTimer > 2) {
        s.stillTimer = 0;
        s.ball.vx += s.ball.x < 194 ? 70 : -70;
        s.ball.vy -= 90;
      }
    } else {
      s.stillTimer = 0;
    }
  }
}
