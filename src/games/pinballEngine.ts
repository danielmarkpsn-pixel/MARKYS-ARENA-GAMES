// Motor puro do Neon Pinball da casa: física multi-bola com gravidade,
// paredes, palhetas responsivas com segurada (cradle) e efeito (spin),
// bumpers e mini-bumpers, alvos, banco de drop targets, spinner da pista
// orbital, pistas laterais acesas, rollovers de letras que sobem o
// multiplicador, slingshots, rampa, captura do Núcleo (segura, carrega
// travas e dispara MULTIBALL), missões em ciclo com recompensa, combo com
// bônus de patamar, skill shot no lançador, ball save, empurrão (nudge)
// com risco de TILT e jackpot no multiball. Três mesas selecionáveis
// (Neon, Galáxia e Ouro) variam letras e posição dos itens sobre a mesma
// estrutura (paredes, rampa, Núcleo e palhetas). Sem DOM e sem
// aleatoriedade: o desenho, as partículas e o som ficam em Pinball.tsx,
// alimentados pela fila de eventos do estado.

export const PIN_W = 420;
export const PIN_H = 720;
export const BALL_R = 11;
export const GRAVITY = 1500;
export const MAX_SPEED = 1950;
export const START_BALLS = 3;
export const EXTRA_BALL_AT = 75000;
export const MAX_MULTIPLIER = 5;
export const COMBO_WINDOW = 2.5;
export const SKILL_ZONE: [number, number] = [0.68, 0.88]; // faixa do skill shot
export const BALL_SAVE_TIME = 7;
export const MULTIBALL_SAVE_TIME = 10;
export const LOCKS_FOR_MULTIBALL = 3;
export const CAPTURE_TIME = 1.0;
export const TILT_LIMIT = 100;
export const TILT_WARN_AT = 55;
export const NUDGE_COOLDOWN = 0.4;

// Geometria da mesa (o componente desenha a partir daqui, sem duplicar).
export const LANE_X = 372; // divisória do canal do lançador
export const LANE_BALL_X = 388;
export const PLUNGER_Y = 678;
export const SERVE = { x: LANE_BALL_X, y: PLUNGER_Y - BALL_R };
// Núcleo: buraco de captura no centro da mesa. Segura a bola, carrega uma
// trava por captura e, na terceira, solta o multiball.
export const SAUCER = { x: 194, y: 438, r: 16 };
// Portão de mão única no topo do canal: a bola lançada sobe livre, mas a que
// contorna o arco (orbit) é desviada pra mesa em vez de voltar pro lançador
// (sem isso dava pra farmar skill shot/rollovers relançando sem parar).
export const LANE_GATE = { x1: LANE_X, y1: 196, x2: 404, y2: 164 };
const SAUCER_CAPTURE_R = 15;
const SAUCER_MAX_SPEED = 920; // bola rápida passa por cima sem cair
const SAUCER_RECHARGE = 6; // segundos recarregando depois de ejetar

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
// Drop target: fica de pé até a bola derrubar; derrubado, a bola passa por
// cima. Banco inteiro no chão paga bônus (jackpot no multiball) e levanta
// de novo depois de uma pausa.
export interface DropTarget { x: number; y: number; r: number; down: boolean; flash: number }
// Spinner: lâmina livre na saída da pista orbital. A bola atravessa
// girando a lâmina; quanto mais rápida a passagem, mais giros e pontos.
export interface Spinner {
  x: number; y: number; angle: number; angVel: number; flash: number; cooldown: number;
}
// Pista lateral (outlane): sensor que acende ao passar; as duas acesas
// pagam bônus e apagam pro próximo ciclo.
export interface Lane { x: number; y: number; lit: boolean; flash: number; cooldown: number }
export interface Rollover { x: number; y: number; letter: string; lit: boolean; cooldown: number }
export interface Sling {
  ax: number; ay: number; bx: number; by: number; cx: number; cy: number;
  flash: number; cooldown: number;
}
export interface Post { x: number; y: number; r: number }

// Mesas selecionáveis: mesma estrutura (paredes, rampa, Núcleo, palhetas),
// mas letras e posição de bumpers/alvos/banco/spinner variam por mesa. A
// identidade visual (paleta) de cada uma vive em Pinball.tsx.
export type PinballTableId = 'neon' | 'galaxia' | 'ouro';
export interface PinballTableDef {
  id: PinballTableId;
  name: string;
  tagline: string;
  letters: string; // 4 letras dos rollovers do topo
  bumpers: { x: number; y: number }[];
  miniBumpers: { x: number; y: number }[];
  targets: { x: number; y: number }[];
  drops: { x: number; y: number }[];
  spinner: { x: number; y: number };
  lanes: { x: number; y: number }[];
}
export const PINBALL_TABLES: PinballTableDef[] = [
  {
    id: 'neon', name: 'Neon', tagline: 'A clássica da casa, azul-noite e magenta',
    letters: 'NEON',
    bumpers: [{ x: 116, y: 214 }, { x: 272, y: 214 }, { x: 194, y: 308 }],
    miniBumpers: [{ x: 84, y: 286 }, { x: 304, y: 286 }],
    targets: [
      { x: 44, y: 332 }, { x: 44, y: 392 }, { x: 344, y: 332 }, { x: 344, y: 392 },
    ],
    drops: [{ x: 146, y: 364 }, { x: 194, y: 364 }, { x: 242, y: 364 }],
    spinner: { x: 332, y: 202 },
    lanes: [{ x: 34, y: 512 }, { x: 354, y: 512 }],
  },
  {
    id: 'galaxia', name: 'Galáxia', tagline: 'Bumpers abertos, banco em arco guardando o Núcleo',
    letters: 'STAR',
    bumpers: [{ x: 104, y: 226 }, { x: 284, y: 226 }, { x: 194, y: 296 }],
    miniBumpers: [{ x: 70, y: 306 }, { x: 318, y: 306 }],
    targets: [
      { x: 44, y: 320 }, { x: 44, y: 384 }, { x: 344, y: 320 }, { x: 344, y: 384 },
    ],
    drops: [{ x: 142, y: 372 }, { x: 194, y: 348 }, { x: 246, y: 372 }],
    spinner: { x: 332, y: 192 },
    lanes: [{ x: 34, y: 500 }, { x: 354, y: 500 }],
  },
  {
    id: 'ouro', name: 'Ouro', tagline: 'Preto e dourado premium, banco em escada à esquerda',
    letters: 'OURO',
    bumpers: [{ x: 128, y: 206 }, { x: 260, y: 206 }, { x: 208, y: 318 }],
    miniBumpers: [{ x: 84, y: 322 }, { x: 304, y: 340 }],
    targets: [
      { x: 48, y: 340 }, { x: 48, y: 402 }, { x: 340, y: 340 }, { x: 340, y: 402 },
    ],
    drops: [{ x: 118, y: 400 }, { x: 150, y: 376 }, { x: 182, y: 352 }],
    spinner: { x: 332, y: 214 },
    lanes: [{ x: 34, y: 524 }, { x: 354, y: 524 }],
  },
];
export function pinballTable(id: string | null | undefined): PinballTableDef {
  return PINBALL_TABLES.find(t => t.id === id) ?? PINBALL_TABLES[0];
}
export const ROLLOVER_XS = [84, 152, 220, 288];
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

export type PinballPhase = 'lancador' | 'jogando' | 'rampa' | 'captura' | 'fim';
export type BallMode = 'lancador' | 'jogando' | 'rampa' | 'captura';

export interface Ball {
  x: number; y: number; vx: number; vy: number;
  prevX: number; prevY: number; // posição do subpasso anterior (sensor do spinner)
  spin: number; // -1..1, efeito lateral que curva a trajetória de leve
  angle: number; // rotação visual do cromado
  mode: BallMode;
  rampT: number;
  captureT: number;
}

export interface FloatText { x: number; y: number; text: string; t: number; kind: 'pontos' | 'destaque' }

// Eventos para som/partículas na camada visual. O componente drena a fila a
// cada quadro; o motor só empilha (com teto, pra nunca crescer sem limite).
export type PinballEventType =
  | 'flipper' | 'bumper' | 'minibumper' | 'alvo' | 'alvos' | 'drop' | 'drops'
  | 'spinner' | 'lane' | 'rollover' | 'neon' | 'sling'
  | 'rampa' | 'captura' | 'ejecao' | 'lancamento' | 'skillshot' | 'missao'
  | 'multiball' | 'jackpot' | 'extra' | 'ballsave' | 'dreno' | 'nudge'
  | 'aviso' | 'tilt' | 'parede' | 'fim';
export interface PinballEvent { type: PinballEventType; x: number; y: number; amount: number }

// Missões em ciclo: completar paga recompensa (cresce a cada nível do ciclo)
// e avança pra próxima. O progresso é lido dos contadores da partida.
export interface MissionDef {
  id: 'neon' | 'alvos' | 'rampa' | 'nucleo' | 'combo' | 'bumpers' | 'drops' | 'spinner';
  title: string;
  goal: number; // meta exibida (letras/alvos contam os acesos)
  reward: number;
}
export const MISSIONS: MissionDef[] = [
  // o título da missão das letras é montado com as letras da mesa atual
  { id: 'neon', title: 'Acenda as letras', goal: 4, reward: 1000 },
  { id: 'alvos', title: 'Derrube os 4 alvos', goal: 4, reward: 1250 },
  { id: 'rampa', title: 'Suba a rampa 2 vezes', goal: 2, reward: 1500 },
  { id: 'nucleo', title: 'Capture o Núcleo', goal: 1, reward: 1500 },
  { id: 'combo', title: 'Chegue ao combo x8', goal: 8, reward: 2000 },
  { id: 'bumpers', title: 'Acerte 15 bumpers', goal: 15, reward: 2000 },
  { id: 'drops', title: 'Derrube o banco de alvos', goal: 3, reward: 1750 },
  { id: 'spinner', title: 'Gire o spinner 15 vezes', goal: 15, reward: 1750 },
];

export interface PinballStats {
  bumperHits: number; // bumpers grandes + mini-bumpers (missão dos bumpers)
  miniHits: number;
  targetHits: number;
  targetBanks: number;
  dropHits: number;
  dropBanks: number;
  spinnerSpins: number;
  laneHits: number;
  laneBonuses: number;
  neonCycles: number;
  rampCount: number;
  captures: number;
  slingHits: number;
  maxCombo: number;
  missionsCompleted: number;
  jackpots: number;
  skillShots: number;
  nudges: number;
  tilts: number;
  multiballs: number;
}

export interface PinballState {
  table: PinballTableDef; // mesa selecionada (layout dos itens)
  ball: Ball; // bola principal (sempre === balls[0])
  balls: Ball[];
  flippers: [Flipper, Flipper];
  bumpers: Bumper[];
  miniBumpers: Bumper[];
  targets: Target[];
  dropTargets: DropTarget[];
  dropResetT: number; // >0 = banco no chão esperando levantar de novo
  spinner: Spinner;
  lanes: Lane[];
  rollovers: Rollover[];
  slings: Sling[];
  phase: PinballPhase;
  power: number; // 0..1, força carregada do lançador
  charging: boolean;
  rampT: number; // espelho da bola principal (compatibilidade/desenho)
  score: number;
  ballsLeft: number; // inclui a bola atual (bolas do multiball não contam)
  multiplier: number;
  combo: number;
  comboTimer: number;
  extraBallGiven: boolean;
  over: boolean;
  message: string;
  messageT: number;
  floats: FloatText[];
  events: PinballEvent[];
  time: number;
  stillTimer: number;
  // missão atual
  missionIndex: number;
  missionLevel: number;
  missionBase: { ramp: number; captures: number; bumpers: number; drops: number; spins: number };
  missionComboBest: number;
  stats: PinballStats;
  // núcleo / multiball
  locks: number; // travas carregadas rumo ao multiball
  saucerCooldown: number; // >0 = recarregando, não captura
  multiball: boolean;
  jackpotValue: number;
  // proteções e empurrão
  ballSaveT: number;
  saveArmed: boolean;
  tiltMeter: number; // 0..TILT_LIMIT, decai com o tempo
  tilted: boolean;
  nudgeCooldown: number;
  shake: number; // 0..1, tremida da mesa pro desenho
  flash: number; // 0..1, clarão de evento grande pro desenho
  // internos
  pendingSkillShot: boolean;
  skillShotT: number;
  skillShotAvailable: boolean; // só o primeiro lançamento da bola vale
  prevInput: Required<PinballInput>;
  wallEventCooldown: number;
}

export interface PinballInput {
  left: boolean;
  right: boolean;
  launch: boolean;
  nudgeLeft?: boolean;
  nudgeRight?: boolean;
  nudgeUp?: boolean;
}

const FLIP_UP_SPEED = 25; // rad/s — sobe em ~45ms, resposta de fliperama
const FLIP_DOWN_SPEED = 17;

function makeBall(x: number, y: number, vx = 0, vy = 0, mode: BallMode = 'jogando'): Ball {
  return { x, y, vx, vy, prevX: x, prevY: y, spin: 0, angle: 0, mode, rampT: 0, captureT: 0 };
}

export function createPinball(tableId?: string | null): PinballState {
  const table = pinballTable(tableId);
  const ball = makeBall(SERVE.x, SERVE.y, 0, 0, 'lancador');
  return {
    table,
    ball,
    balls: [ball],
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
    bumpers: table.bumpers.map(d => ({ ...d, r: 26, flash: 0, cooldown: 0 })),
    miniBumpers: table.miniBumpers.map(d => ({ ...d, r: 15, flash: 0, cooldown: 0 })),
    targets: table.targets.map(d => ({ ...d, r: 13, lit: false, flash: 0 })),
    dropTargets: table.drops.map(d => ({ ...d, r: 11, down: false, flash: 0 })),
    dropResetT: 0,
    spinner: { ...table.spinner, angle: 0, angVel: 0, flash: 0, cooldown: 0 },
    lanes: table.lanes.map(d => ({ ...d, lit: false, flash: 0, cooldown: 0 })),
    rollovers: ROLLOVER_XS.map((x, i) => ({
      x, y: ROLLOVER_Y, letter: table.letters[i] ?? '?', lit: false, cooldown: 0,
    })),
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
    events: [],
    time: 0,
    stillTimer: 0,
    missionIndex: 0,
    missionLevel: 1,
    missionBase: { ramp: 0, captures: 0, bumpers: 0, drops: 0, spins: 0 },
    missionComboBest: 0,
    stats: {
      bumperHits: 0, miniHits: 0, targetHits: 0, targetBanks: 0,
      dropHits: 0, dropBanks: 0, spinnerSpins: 0, laneHits: 0, laneBonuses: 0,
      neonCycles: 0, rampCount: 0,
      captures: 0, slingHits: 0, maxCombo: 0, missionsCompleted: 0, jackpots: 0,
      skillShots: 0, nudges: 0, tilts: 0, multiballs: 0,
    },
    locks: 0,
    saucerCooldown: 0,
    multiball: false,
    jackpotValue: 2500,
    ballSaveT: 0,
    saveArmed: true,
    tiltMeter: 0,
    tilted: false,
    nudgeCooldown: 0,
    shake: 0,
    flash: 0,
    pendingSkillShot: false,
    skillShotT: 0,
    skillShotAvailable: true,
    prevInput: { left: false, right: false, launch: false, nudgeLeft: false, nudgeRight: false, nudgeUp: false },
    wallEventCooldown: 0,
  };
}

export function missionInfo(s: PinballState): { def: MissionDef; progress: number; goal: number; reward: number } {
  const base = MISSIONS[s.missionIndex % MISSIONS.length];
  const def = base.id === 'neon'
    ? { ...base, title: `Acenda ${s.table.letters.split('').join('·')}` }
    : base;
  let progress = 0;
  switch (def.id) {
    case 'neon': progress = s.rollovers.filter(r => r.lit).length; break;
    case 'alvos': progress = s.targets.filter(t => t.lit).length; break;
    case 'rampa': progress = Math.min(def.goal, s.stats.rampCount - s.missionBase.ramp); break;
    case 'nucleo': progress = Math.min(def.goal, s.stats.captures - s.missionBase.captures); break;
    case 'combo': progress = Math.min(def.goal, s.missionComboBest); break;
    case 'bumpers': progress = Math.min(def.goal, s.stats.bumperHits - s.missionBase.bumpers); break;
    case 'drops': progress = s.dropTargets.filter(d => d.down).length; break;
    case 'spinner': progress = Math.min(def.goal, s.stats.spinnerSpins - (s.missionBase.spins ?? 0)); break;
  }
  return { def, progress, goal: def.goal, reward: def.reward + (s.missionLevel - 1) * 500 };
}

function pushEvent(s: PinballState, type: PinballEventType, x: number, y: number, amount = 0) {
  s.events.push({ type, x, y, amount });
  if (s.events.length > 64) s.events.splice(0, s.events.length - 64);
}

function setMessage(s: PinballState, text: string, dur = 1.7) {
  s.message = text;
  s.messageT = dur;
}

function addFloat(s: PinballState, x: number, y: number, text: string, kind: FloatText['kind'] = 'pontos') {
  s.floats.push({ x, y, text, t: 0, kind });
  if (s.floats.length > 16) s.floats.splice(0, s.floats.length - 16);
}

function checkExtraBall(s: PinballState) {
  if (!s.extraBallGiven && s.score >= EXTRA_BALL_AT) {
    s.extraBallGiven = true;
    s.ballsLeft += 1;
    setMessage(s, 'Bola extra!', 2.2);
    pushEvent(s, 'extra', 194, 360, s.score);
    s.flash = Math.max(s.flash, 0.7);
  }
}

// Bônus direto (missão, patamar de combo, skill shot): não mexe no combo.
function awardBonus(s: PinballState, points: number, x: number, y: number, label?: string) {
  if (s.tilted || points <= 0) return 0;
  s.score += points;
  addFloat(s, x, y, label ?? `+${points.toLocaleString('pt-BR')}`, 'destaque');
  checkExtraBall(s);
  return points;
}

// Pontua com multiplicador + bônus de combo (acertos em até 2,5s um do outro)
// e bônus de patamar nos combos 5/10/15/20.
function addScore(s: PinballState, base: number, x: number, y: number) {
  if (s.tilted) return 0;
  s.combo = s.comboTimer > 0 ? s.combo + 1 : 1;
  s.comboTimer = COMBO_WINDOW;
  s.stats.maxCombo = Math.max(s.stats.maxCombo, s.combo);
  s.missionComboBest = Math.max(s.missionComboBest, s.combo);
  const bonus = Math.min(s.combo - 1, 8) * 25;
  const points = base * s.multiplier + bonus;
  s.score += points;
  addFloat(s, x, y - 18, `+${points.toLocaleString('pt-BR')}`);
  if (s.combo >= 4) addFloat(s, x, y - 40, `COMBO x${s.combo}`, 'destaque');
  if (s.combo === 5 || s.combo === 10 || s.combo === 15 || s.combo === 20) {
    const tier = (s.combo / 5) * 250 * s.multiplier;
    awardBonus(s, tier, x, y - 62, `COMBO x${s.combo} +${tier.toLocaleString('pt-BR')}`);
    s.flash = Math.max(s.flash, 0.35);
  }
  checkExtraBall(s);
  return points;
}

function completeMission(s: PinballState, x: number, y: number) {
  const { def, reward } = missionInfo(s);
  const points = reward * s.multiplier;
  s.stats.missionsCompleted += 1;
  awardBonus(s, points, x, y, `MISSÃO +${points.toLocaleString('pt-BR')}`);
  setMessage(s, `Missão completa: ${def.title}`, 2.2);
  pushEvent(s, 'missao', x, y, points);
  s.flash = Math.max(s.flash, 0.8);
  s.missionIndex += 1;
  if (s.missionIndex >= MISSIONS.length) {
    s.missionIndex = 0;
    s.missionLevel += 1;
  }
  s.missionBase = {
    ramp: s.stats.rampCount, captures: s.stats.captures, bumpers: s.stats.bumperHits,
    drops: s.stats.dropBanks, spins: s.stats.spinnerSpins,
  };
  s.missionComboBest = 0;
}

// Confere a missão atual depois de um contador andar. `justFinished` marca os
// ciclos (NEON/alvos) cujo progresso visual zera no instante da conclusão.
function checkMission(s: PinballState, x: number, y: number, justFinished?: MissionDef['id']) {
  if (s.tilted || s.over) return;
  const { def, progress, goal } = missionInfo(s);
  if (justFinished === def.id || progress >= goal) completeMission(s, x, y);
}

function syncPhase(s: PinballState) {
  if (s.over) { s.phase = 'fim'; return; }
  if (s.balls.some(b => b.mode === 'jogando')) s.phase = 'jogando';
  else s.phase = s.balls[0]?.mode ?? 'fim';
  s.rampT = s.ball.rampT;
}

function serveBall(s: PinballState) {
  const ball = s.balls[0];
  s.balls.length = 1;
  s.ball = ball;
  ball.x = SERVE.x;
  ball.y = SERVE.y;
  ball.prevX = ball.x;
  ball.prevY = ball.y;
  ball.vx = 0;
  ball.vy = 0;
  ball.spin = 0;
  ball.mode = 'lancador';
  ball.rampT = 0;
  ball.captureT = 0;
  s.power = 0;
  s.charging = false;
  s.stillTimer = 0;
  s.pendingSkillShot = false;
  s.multiball = false;
  syncPhase(s);
}

// Última bola drenou (ou TILT consumiu a bola): perde uma e serve a próxima.
function loseBall(s: PinballState) {
  s.ballsLeft -= 1;
  s.combo = 0;
  s.comboTimer = 0;
  s.multiplier = 1;
  s.skillShotAvailable = true;
  s.tiltMeter = 0;
  s.tilted = false;
  s.ballSaveT = 0;
  s.saveArmed = true;
  s.saucerCooldown = 0;
  for (const t of s.targets) t.lit = false;
  for (const d of s.dropTargets) d.down = false;
  s.dropResetT = 0;
  for (const lane of s.lanes) lane.lit = false;
  s.spinner.angVel = 0;
  if (s.ballsLeft <= 0) {
    s.ballsLeft = 0;
    s.over = true;
    setMessage(s, 'Fim de jogo', 3);
    pushEvent(s, 'fim', 194, 360, s.score);
    syncPhase(s);
  } else {
    setMessage(s, s.ballsLeft === 1 ? 'Última bola!' : 'Bola perdida');
    serveBall(s);
  }
}

function startMultiball(s: PinballState) {
  s.multiball = true;
  s.locks = 0;
  s.jackpotValue = 2500;
  s.ballSaveT = Math.max(s.ballSaveT, MULTIBALL_SAVE_TIME);
  s.stats.multiballs += 1;
  // duas bolas novas caem pelas pistas do topo, uma de cada lado
  s.balls.push(makeBall(84, 92, 130, 30));
  s.balls.push(makeBall(288, 92, -130, 30));
  setMessage(s, 'MULTIBALL!', 2.4);
  addFloat(s, 194, 300, 'MULTIBALL', 'destaque');
  pushEvent(s, 'multiball', SAUCER.x, SAUCER.y, 3);
  s.flash = 1;
  s.shake = Math.max(s.shake, 0.6);
  syncPhase(s);
}

function awardJackpot(s: PinballState, x: number, y: number) {
  if (s.tilted) return;
  const value = s.jackpotValue;
  s.jackpotValue += 500;
  s.stats.jackpots += 1;
  awardBonus(s, value * s.multiplier, x, y - 30, `JACKPOT +${(value * s.multiplier).toLocaleString('pt-BR')}`);
  setMessage(s, 'JACKPOT!', 1.8);
  pushEvent(s, 'jackpot', x, y, value);
  s.flash = 1;
  s.shake = Math.max(s.shake, 0.5);
}

function capSpeed(ball: Ball) {
  const sp = Math.hypot(ball.vx, ball.vy);
  if (sp > MAX_SPEED) {
    ball.vx = (ball.vx / sp) * MAX_SPEED;
    ball.vy = (ball.vy / sp) * MAX_SPEED;
  }
}

// Colisão bola x segmento: empurra para fora e reflete a velocidade normal.
function collideSegment(
  ball: Ball, x1: number, y1: number, x2: number, y2: number,
  restitution: number, friction = 0, h = 0,
): { hit: boolean; nx: number; ny: number; cx: number; cy: number; preVx: number; preVy: number } {
  const b = ball;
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
    // atrito da borracha gera um pouco de efeito na bola
    const vt = preVx * -ny + preVy * nx;
    b.spin = Math.max(-1, Math.min(1, b.spin + vt * 0.00012));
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
  ball: Ball, x: number, y: number, r: number, restitution: number, minKick = 0,
): boolean {
  const b = ball;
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

// Bola x bola (multiball): separação + troca elástica do momento normal.
function collideBalls(a: Ball, b: Ball) {
  if (a.mode !== 'jogando' || b.mode !== 'jogando') return;
  let nx = b.x - a.x;
  let ny = b.y - a.y;
  const dist = Math.hypot(nx, ny);
  if (dist >= BALL_R * 2 || dist < 0.001) return;
  nx /= dist;
  ny /= dist;
  const push = (BALL_R * 2 - dist) / 2;
  a.x -= nx * push; a.y -= ny * push;
  b.x += nx * push; b.y += ny * push;
  const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (rel >= 0) return;
  const impulse = -rel * 0.92; // quase elástico, massas iguais
  a.vx -= impulse * nx; a.vy -= impulse * ny;
  b.vx += impulse * nx; b.vy += impulse * ny;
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

function collideFlipper(ball: Ball, f: Flipper, h: number) {
  const tip = flipperTip(f);
  const probe = collideSegment(ball, f.pivotX, f.pivotY, tip.x, tip.y, 0.28, 2.4, h);
  if (!probe.hit) return;
  if (Math.abs(f.angVel) <= 0.5) {
    // palheta parada: segurada (cradle) — com ela levantada, o atrito forte
    // assenta a bola no vão entre palheta e guia em vez de escorregar.
    if (f.pressed) {
      const tx = -probe.ny;
      const ty = probe.nx;
      const vt = ball.vx * tx + ball.vy * ty;
      const damped = vt * Math.exp(-7 * h);
      ball.vx += (damped - vt) * tx;
      ball.vy += (damped - vt) * ty;
    }
    return;
  }
  // reflexão contra superfície em movimento: v' = v - (1+e)·((v-vs)·n)·n,
  // com vs = velocidade da palheta no ponto de contato (ω × r). Aplicada uma
  // vez por resolução, sem empilhar impulso a cada subpasso de contato.
  const rx = probe.cx - f.pivotX;
  const ry = probe.cy - f.pivotY;
  const svx = -f.angVel * ry;
  const svy = f.angVel * rx;
  const vnRel = (probe.preVx - svx) * probe.nx + (probe.preVy - svy) * probe.ny;
  if (vnRel >= 0) return;
  const b = ball;
  b.vx = probe.preVx - 1.35 * vnRel * probe.nx;
  b.vy = probe.preVy - 1.35 * vnRel * probe.ny;
  // soco extra quando a palheta está subindo contra a bola
  const vnSurf = svx * probe.nx + svy * probe.ny;
  if (vnSurf > 150) {
    b.vx += probe.nx * vnSurf * 0.22;
    b.vy += probe.ny * vnSurf * 0.22;
    // contato perto da ponta põe efeito na bola (english)
    const along = Math.hypot(rx, ry) / FLIPPER_LEN;
    b.spin = Math.max(-1, Math.min(1, b.spin + (f.side === 'esquerda' ? 1 : -1) * along * 0.45));
  }
  // atrito de rolamento sobre a palheta
  const tx = -probe.ny;
  const ty = probe.nx;
  const vt = b.vx * tx + b.vy * ty;
  const damped = vt * Math.exp(-2.4 * h);
  b.vx += (damped - vt) * tx;
  b.vy += (damped - vt) * ty;
}

function ejectFromSaucer(s: PinballState, ball: Ball) {
  ball.mode = 'jogando';
  ball.captureT = 0;
  ball.x = SAUCER.x;
  ball.y = SAUCER.y;
  ball.prevX = ball.x;
  ball.prevY = ball.y;
  // ejeta pra cima alternando o lado, rumo aos bumpers/alvos
  const dir = s.stats.captures % 2 === 0 ? 1 : -1;
  ball.vx = dir * 250;
  ball.vy = -850;
  ball.spin = dir * 0.3;
  s.saucerCooldown = SAUCER_RECHARGE;
  pushEvent(s, 'ejecao', SAUCER.x, SAUCER.y, s.locks);
  if (s.locks >= LOCKS_FOR_MULTIBALL && !s.multiball) startMultiball(s);
  syncPhase(s);
}

function physicsSubstep(s: PinballState, ball: Ball, h: number) {
  const b = ball;

  if (b.mode === 'rampa') {
    b.rampT += h / RAMP_TIME;
    if (b.rampT >= 1) {
      const p = rampPoint(1);
      b.x = p.x; b.y = p.y;
      b.prevX = b.x; b.prevY = b.y;
      b.vx = -30; b.vy = 60;
      b.mode = 'jogando';
    } else {
      const p = rampPoint(b.rampT);
      b.x = p.x; b.y = p.y;
      b.prevX = b.x; b.prevY = b.y;
      b.vx = 0; b.vy = 0;
    }
    return;
  }

  if (b.mode === 'captura') {
    b.captureT += h / CAPTURE_TIME;
    // a bola afunda pro centro do Núcleo enquanto está segurada
    b.x += (SAUCER.x - b.x) * Math.min(1, h * 14);
    b.y += (SAUCER.y - b.y) * Math.min(1, h * 14);
    b.prevX = b.x; b.prevY = b.y;
    b.vx = 0;
    b.vy = 0;
    if (b.captureT >= 1) ejectFromSaucer(s, b);
    return;
  }

  b.prevX = b.x;
  b.prevY = b.y;
  b.vy += GRAVITY * h;
  b.vx *= 1 - 0.015 * h; // arrasto mínimo
  // efeito (spin): curva lateral sutil, proporcional à velocidade vertical
  b.vx += -b.spin * b.vy * 0.055 * h;
  b.spin *= Math.exp(-0.7 * h);
  b.x += b.vx * h;
  b.y += b.vy * h;
  b.angle += (b.vx / BALL_R) * h;

  for (const w of WALLS) {
    const rest = w.kind === 'guia' ? 0.12 : w.kind === 'placa' ? 0.28 : 0.45;
    const friction = w.kind === 'guia' ? 4.0 : w.kind === 'placa' ? 2.0 : w.kind === 'trilho' ? 0.5 : 0.35;
    const hit = collideSegment(b, w.x1, w.y1, w.x2, w.y2, rest, friction, h);
    if (hit.hit && s.wallEventCooldown <= 0
      && Math.hypot(hit.preVx, hit.preVy) > 620 && w.kind === 'parede') {
      s.wallEventCooldown = 0.09;
      pushEvent(s, 'parede', b.x, b.y, Math.hypot(hit.preVx, hit.preVy));
    }
  }
  if (b.vy > 30) {
    collideSegment(b, LANE_GATE.x1, LANE_GATE.y1, LANE_GATE.x2, LANE_GATE.y2, 0.35, 0.5, h);
  }
  for (const p of POSTS) collideCircle(b, p.x, p.y, p.r, 0.5);
  for (const f of s.flippers) {
    collideCircle(b, f.pivotX, f.pivotY, 9, 0.35); // base da palheta
    collideFlipper(b, f, h);
  }

  for (const bumper of s.bumpers) {
    if (collideCircle(b, bumper.x, bumper.y, bumper.r, 0.6, 640) && bumper.cooldown <= 0) {
      bumper.cooldown = 0.12;
      bumper.flash = 1;
      s.stats.bumperHits += 1;
      addScore(s, 100, bumper.x, bumper.y - bumper.r);
      pushEvent(s, 'bumper', bumper.x, bumper.y, s.combo);
      checkMission(s, bumper.x, bumper.y - 44);
    }
  }

  for (const mini of s.miniBumpers) {
    if (collideCircle(b, mini.x, mini.y, mini.r, 0.6, 520) && mini.cooldown <= 0) {
      mini.cooldown = 0.12;
      mini.flash = 1;
      s.stats.miniHits += 1;
      s.stats.bumperHits += 1; // conta pra missão dos bumpers
      addScore(s, 75, mini.x, mini.y - mini.r);
      pushEvent(s, 'minibumper', mini.x, mini.y, s.combo);
      checkMission(s, mini.x, mini.y - 36);
    }
  }

  // banco de drop targets: de pé bloqueia e cai ao ser atingido; no chão
  // a bola passa por cima. Banco inteiro = bônus (jackpot no multiball).
  for (const drop of s.dropTargets) {
    if (drop.down) continue;
    if (collideCircle(b, drop.x, drop.y, drop.r, 0.3, 260)) {
      drop.down = true;
      drop.flash = 1;
      s.stats.dropHits += 1;
      addScore(s, 200, drop.x, drop.y);
      pushEvent(s, 'drop', drop.x, drop.y, s.combo);
      if (s.dropTargets.every(d => d.down)) {
        s.stats.dropBanks += 1;
        s.dropResetT = 1.4;
        if (s.multiball) awardJackpot(s, 194, 330);
        else {
          addScore(s, 1000, 194, 330);
          setMessage(s, 'Banco derrubado! +bônus');
        }
        pushEvent(s, 'drops', 194, 330, 1000);
        s.flash = Math.max(s.flash, 0.5);
        checkMission(s, 194, 300, 'drops');
      } else {
        checkMission(s, drop.x, drop.y - 30);
      }
    }
  }

  for (const target of s.targets) {
    if (collideCircle(b, target.x, target.y, target.r, 0.55, 400) && target.flash <= 0) {
      target.flash = 1;
      s.stats.targetHits += 1;
      pushEvent(s, 'alvo', target.x, target.y, s.combo);
      if (!target.lit) {
        target.lit = true;
        addScore(s, 250, target.x, target.y);
        if (s.targets.every(t => t.lit)) {
          for (const t of s.targets) t.lit = false;
          s.stats.targetBanks += 1;
          if (s.multiball) awardJackpot(s, 194, 362);
          else {
            addScore(s, 1000, 194, 360);
            setMessage(s, 'Todos os alvos! +bônus');
          }
          pushEvent(s, 'alvos', 194, 362, 1000);
          checkMission(s, 194, 330, 'alvos');
        } else {
          checkMission(s, target.x, target.y - 30);
        }
      } else {
        addScore(s, 50, target.x, target.y);
      }
    }
  }

  for (const sling of s.slings) {
    const hit = collideSegment(b, sling.ax, sling.ay, sling.cx, sling.cy, 0.4);
    if (hit.hit && sling.cooldown <= 0) {
      sling.cooldown = 0.18;
      sling.flash = 1;
      // chute do slingshot na direção da normal da face
      b.vx += hit.nx * 520;
      b.vy += hit.ny * 520 - 60;
      const out = Math.hypot(b.vx, b.vy);
      if (out > 800) { b.vx *= 800 / out; b.vy *= 800 / out; }
      s.stats.slingHits += 1;
      addScore(s, 50, (sling.ax + sling.cx) / 2, (sling.ay + sling.cy) / 2);
      pushEvent(s, 'sling', (sling.ax + sling.cx) / 2, (sling.ay + sling.cy) / 2, s.combo);
    }
  }

  if (b.mode === 'jogando') {
    // rollovers NEON
    for (const r of s.rollovers) {
      if (r.cooldown <= 0 && Math.hypot(b.x - r.x, b.y - r.y) < 20) {
        r.cooldown = 0.7;
        pushEvent(s, 'rollover', r.x, r.y, r.lit ? 0 : 1);
        if (!r.lit) {
          r.lit = true;
          addScore(s, 150, r.x, r.y);
          if (s.rollovers.every(o => o.lit)) {
            for (const o of s.rollovers) o.lit = false;
            s.stats.neonCycles += 1;
            if (s.multiplier < MAX_MULTIPLIER) {
              s.multiplier += 1;
              setMessage(s, `${s.table.letters}! Multiplicador ${s.multiplier}x`);
            } else {
              setMessage(s, `${s.table.letters}! Bônus máximo`);
            }
            addScore(s, 500, 194, 170);
            pushEvent(s, 'neon', 194, 150, s.multiplier);
            s.flash = Math.max(s.flash, 0.55);
            checkMission(s, 194, 196, 'neon');
          } else {
            checkMission(s, r.x, r.y - 34);
          }
        } else {
          addScore(s, 25, r.x, r.y);
        }
      }
    }

    // spinner da pista orbital: a bola atravessa a lâmina (sem colidir) e
    // gira conforme a velocidade da passagem; arrasto leve, como o real.
    const sp = s.spinner;
    const crossedSpinner = (b.prevY < sp.y && b.y >= sp.y) || (b.prevY > sp.y && b.y <= sp.y);
    if (crossedSpinner && Math.abs(b.x - sp.x) < 19 && Math.abs(b.vy) > 140 && sp.cooldown <= 0) {
      sp.cooldown = 0.25;
      sp.flash = 1;
      const spins = Math.max(1, Math.min(8, Math.round(Math.hypot(b.vx, b.vy) / 180)));
      sp.angVel = Math.min(46, sp.angVel + spins * 6.5) * (b.vy > 0 ? 1 : -1);
      s.stats.spinnerSpins += spins;
      b.vx *= 0.94;
      b.vy *= 0.97;
      addScore(s, 25 * spins, sp.x, sp.y - 16);
      if (spins >= 6) setMessage(s, `Spinner x${spins}!`, 1.1);
      pushEvent(s, 'spinner', sp.x, sp.y, spins);
      checkMission(s, sp.x - 24, sp.y - 44);
    }

    // pistas laterais: passar acende; as duas acesas pagam bônus e apagam
    for (const lane of s.lanes) {
      if (lane.cooldown <= 0 && Math.hypot(b.x - lane.x, b.y - lane.y) < 19) {
        lane.cooldown = 0.8;
        lane.flash = 1;
        s.stats.laneHits += 1;
        pushEvent(s, 'lane', lane.x, lane.y, lane.lit ? 0 : 1);
        if (!lane.lit) {
          lane.lit = true;
          addScore(s, 100, lane.x, lane.y);
          if (s.lanes.every(l => l.lit)) {
            for (const l of s.lanes) l.lit = false;
            s.stats.laneBonuses += 1;
            addScore(s, 500, 194, 470);
            setMessage(s, 'Pistas acesas! +bônus', 1.3);
            pushEvent(s, 'lane', 194, 470, 2);
          }
        } else {
          addScore(s, 25, lane.x, lane.y);
        }
      }
    }

    // skill shot: lançamento na zona marcada que contorna o arco
    if (s.pendingSkillShot && b === s.ball && b.x < 356 && b.y < 176) {
      s.pendingSkillShot = false;
      s.stats.skillShots += 1;
      const points = 1000 * s.multiplier;
      awardBonus(s, points, b.x, b.y + 34, `SKILL SHOT +${points.toLocaleString('pt-BR')}`);
      setMessage(s, 'Skill shot!', 1.6);
      pushEvent(s, 'skillshot', b.x, b.y, points);
      s.flash = Math.max(s.flash, 0.6);
    }

    // captura do Núcleo: bola devagar sobre o buraco cai e fica segurada
    if (!s.tilted && s.saucerCooldown <= 0
      && Math.hypot(b.x - SAUCER.x, b.y - SAUCER.y) < SAUCER_CAPTURE_R
      && Math.hypot(b.vx, b.vy) < SAUCER_MAX_SPEED) {
      b.mode = 'captura';
      b.captureT = 0;
      s.stats.captures += 1;
      if (!s.multiball) s.locks = Math.min(LOCKS_FOR_MULTIBALL, s.locks + 1);
      if (s.multiball) awardJackpot(s, SAUCER.x, SAUCER.y);
      else {
        addScore(s, 500, SAUCER.x, SAUCER.y);
        setMessage(
          s,
          s.locks >= LOCKS_FOR_MULTIBALL
            ? 'Núcleo cheio!'
            : `Núcleo ${s.locks}/${LOCKS_FOR_MULTIBALL} — multiball a caminho`,
          1.6,
        );
      }
      pushEvent(s, 'captura', SAUCER.x, SAUCER.y, s.locks);
      s.flash = Math.max(s.flash, 0.5);
      checkMission(s, SAUCER.x, SAUCER.y - 44);
      syncPhase(s);
      return;
    }

    // captura da rampa: bola subindo pela boca
    if (b.vy < -140 && Math.hypot(b.x - RAMP_MOUTH.x, b.y - RAMP_MOUTH.y) < 26) {
      b.mode = 'rampa';
      b.rampT = 0;
      s.stats.rampCount += 1;
      if (s.multiball) awardJackpot(s, RAMP_MOUTH.x, RAMP_MOUTH.y);
      else {
        addScore(s, 750, RAMP_MOUTH.x, RAMP_MOUTH.y);
        setMessage(s, 'Rampa neon!', 1.2);
      }
      pushEvent(s, 'rampa', RAMP_MOUTH.x, RAMP_MOUTH.y, s.combo);
      checkMission(s, RAMP_MOUTH.x - 30, RAMP_MOUTH.y - 40);
      syncPhase(s);
      return;
    }
  }

  capSpeed(b);
}

function applyNudge(s: PinballState, dirX: number, dirY: number) {
  if (s.tilted || s.over || s.nudgeCooldown > 0) return;
  const playing = s.balls.filter(b => b.mode === 'jogando' && b.x < LANE_X);
  if (playing.length === 0) return;
  s.nudgeCooldown = NUDGE_COOLDOWN;
  s.stats.nudges += 1;
  for (const b of playing) {
    b.vx += dirX * 215;
    b.vy += dirY * 185 - 55; // todo empurrão também levanta um pouco a bola
    b.spin = Math.max(-1, Math.min(1, b.spin + dirX * 0.25));
    capSpeed(b);
  }
  s.shake = Math.min(1, s.shake + 0.55);
  pushEvent(s, 'nudge', playing[0].x, playing[0].y, s.tiltMeter);
  const before = s.tiltMeter;
  s.tiltMeter = Math.min(TILT_LIMIT, s.tiltMeter + 34);
  if (s.tiltMeter >= TILT_LIMIT) {
    s.tilted = true;
    s.stats.tilts += 1;
    s.ballSaveT = 0;
    s.combo = 0;
    s.comboTimer = 0;
    setMessage(s, 'TILT!', 2.6);
    addFloat(s, 194, 360, 'TILT', 'destaque');
    pushEvent(s, 'tilt', 194, 360, 0);
    s.shake = 1;
    s.flash = Math.max(s.flash, 0.6);
  } else if (s.tiltMeter >= TILT_WARN_AT && before < TILT_WARN_AT) {
    setMessage(s, 'Cuidado! Quase TILT', 1.4);
    pushEvent(s, 'aviso', 194, 360, s.tiltMeter);
  }
}

export function stepPinball(s: PinballState, input: PinballInput, dt: number) {
  const step = Math.max(0, Math.min(dt, 0.05));
  s.time += step;
  if (s.messageT > 0) s.messageT -= step;
  for (const f of s.floats) { f.t += step; f.y -= 36 * step; }
  s.floats = s.floats.filter(f => f.t < 0.95);
  for (const b of s.bumpers) { b.flash = Math.max(0, b.flash - step * 5); b.cooldown -= step; }
  for (const b of s.miniBumpers) { b.flash = Math.max(0, b.flash - step * 5); b.cooldown -= step; }
  for (const t of s.targets) t.flash = Math.max(0, t.flash - step * 5);
  for (const d of s.dropTargets) d.flash = Math.max(0, d.flash - step * 5);
  for (const lane of s.lanes) { lane.flash = Math.max(0, lane.flash - step * 5); lane.cooldown -= step; }
  s.spinner.flash = Math.max(0, s.spinner.flash - step * 5);
  s.spinner.cooldown -= step;
  s.spinner.angle += s.spinner.angVel * step;
  s.spinner.angVel *= Math.exp(-1.8 * step);
  if (s.dropResetT > 0) {
    s.dropResetT -= step;
    if (s.dropResetT <= 0) {
      for (const d of s.dropTargets) { d.down = false; d.flash = Math.max(d.flash, 0.6); }
      addFloat(s, 194, 334, 'BANCO DE VOLTA');
    }
  }
  for (const sl of s.slings) { sl.flash = Math.max(0, sl.flash - step * 5); sl.cooldown -= step; }
  for (const r of s.rollovers) r.cooldown -= step;
  if (s.comboTimer > 0) {
    s.comboTimer -= step;
    if (s.comboTimer <= 0) s.combo = 0;
  }
  s.shake = Math.max(0, s.shake - step * 3.2);
  s.flash = Math.max(0, s.flash - step * 2.6);
  s.saucerCooldown = Math.max(0, s.saucerCooldown - step);
  s.nudgeCooldown = Math.max(0, s.nudgeCooldown - step);
  s.wallEventCooldown = Math.max(0, s.wallEventCooldown - step);
  if (s.ballSaveT > 0) s.ballSaveT = Math.max(0, s.ballSaveT - step);
  if (!s.tilted && s.tiltMeter > 0) s.tiltMeter = Math.max(0, s.tiltMeter - step * 13);
  if (s.pendingSkillShot) {
    s.skillShotT -= step;
    if (s.skillShotT <= 0) s.pendingSkillShot = false;
  }
  if (s.over || step === 0) return;

  const prev = s.prevInput;
  const left = input.left && !s.tilted;
  const right = input.right && !s.tilted;
  if (left && !prev.left) pushEvent(s, 'flipper', s.flippers[0].pivotX, s.flippers[0].pivotY, 0);
  if (right && !prev.right) pushEvent(s, 'flipper', s.flippers[1].pivotX, s.flippers[1].pivotY, 1);
  s.flippers[0].pressed = left;
  s.flippers[1].pressed = right;

  // empurrão: só na borda do comando (segurar não empurra de novo)
  if (input.nudgeLeft && !prev.nudgeLeft) applyNudge(s, -1, 0);
  if (input.nudgeRight && !prev.nudgeRight) applyNudge(s, 1, 0);
  if (input.nudgeUp && !prev.nudgeUp) applyNudge(s, 0, -1);
  s.prevInput = {
    left, right, launch: input.launch,
    nudgeLeft: !!input.nudgeLeft, nudgeRight: !!input.nudgeRight, nudgeUp: !!input.nudgeUp,
  };

  // lançador: segurar carrega, soltar dispara
  const serve = s.balls[0];
  if (serve.mode === 'lancador' && s.balls.length === 1) {
    if (input.launch) {
      s.charging = true;
      s.power = Math.min(1, s.power + step / 1.15);
    } else if (s.charging) {
      s.charging = false;
      serve.mode = 'jogando';
      serve.vx = 0;
      serve.vy = -(720 + s.power * 1080);
      s.pendingSkillShot = s.skillShotAvailable
        && s.power >= SKILL_ZONE[0] && s.power <= SKILL_ZONE[1];
      s.skillShotAvailable = false;
      s.skillShotT = 4;
      if (s.saveArmed) s.ballSaveT = Math.max(s.ballSaveT, BALL_SAVE_TIME);
      pushEvent(s, 'lancamento', serve.x, serve.y, s.power);
      s.power = 0;
      setMessage(s, '', 0);
      syncPhase(s);
    }
  }

  // subpassos para a bola rápida não atravessar paredes/palhetas
  const maxSpeed = Math.max(...s.balls.map(b => Math.hypot(b.vx, b.vy)), 0);
  const n = Math.max(1, Math.min(24, Math.ceil((maxSpeed * step) / 5)));
  const h = step / n;
  for (let i = 0; i < n && !s.over; i++) {
    stepFlippers(s, h);
    for (const ball of [...s.balls]) physicsSubstep(s, ball, h);
    for (let a = 0; a < s.balls.length; a++) {
      for (let b = a + 1; b < s.balls.length; b++) collideBalls(s.balls[a], s.balls[b]);
    }
    // bola assentou de volta no canal: pode relançar (só com bola única)
    const only = s.balls.length === 1 ? s.balls[0] : null;
    if (only && only.mode === 'jogando' && only.x > LANE_X + 4 && only.y > PLUNGER_Y - 46
      && Math.hypot(only.vx, only.vy) < 210) {
      serveBall(s);
      setMessage(s, 'Relance a bola!', 1.2);
      break;
    }
    // drenos
    for (const ball of [...s.balls]) {
      if (ball.mode === 'jogando' && ball.y - BALL_R > PIN_H) {
        pushEvent(s, 'dreno', ball.x, PIN_H - 30, s.balls.length);
        if (s.balls.length > 1) {
          // bola do multiball: some, as outras seguem; ball save repõe
          s.balls.splice(s.balls.indexOf(ball), 1);
          s.ball = s.balls[0];
          if (s.ballSaveT > 0 && !s.tilted) {
            const saved = makeBall(LANE_BALL_X, PLUNGER_Y - 60, 0, -1680);
            s.balls.push(saved);
            setMessage(s, 'Ball save!', 1.4);
            pushEvent(s, 'ballsave', saved.x, saved.y, 0);
          } else if (s.balls.length === 1 && s.multiball) {
            s.multiball = false;
            setMessage(s, 'Fim do multiball', 1.6);
          }
          syncPhase(s);
        } else if (s.ballSaveT > 0 && s.saveArmed && !s.tilted) {
          s.saveArmed = false;
          s.ballSaveT = 0;
          setMessage(s, 'Ball save! Lance de novo', 1.8);
          pushEvent(s, 'ballsave', ball.x, PIN_H - 60, 0);
          s.flash = Math.max(s.flash, 0.5);
          serveBall(s);
          s.skillShotAvailable = false;
        } else {
          loseBall(s);
        }
        if (s.over) break;
      }
      // rede de segurança: bola fora da mesa por algum caminho estranho
      if (ball.mode === 'jogando' && (ball.x < -30 || ball.x > PIN_W + 30 || ball.y < -60)) {
        ball.x = 194; ball.y = 200; ball.prevX = 194; ball.prevY = 200; ball.vx = 0; ball.vy = 120;
      }
    }
  }
  syncPhase(s);

  // missão de combo pode fechar no instante do acerto
  if (!s.tilted && missionInfo(s).def.id === 'combo') checkMission(s, 194, 330);

  // bola parada em lugar estranho (equilibrada): empurrãozinho de volta ao jogo.
  // Bola presa na palheta levantada é jogada legítima e não é mexida.
  if (s.balls.length === 1 && s.balls[0].mode === 'jogando') {
    const ball = s.balls[0];
    const sp = Math.hypot(ball.vx, ball.vy);
    const onFlipper = s.flippers.some(f => {
      const tip = flipperTip(f);
      const dx = tip.x - f.pivotX;
      const dy = tip.y - f.pivotY;
      const t = Math.max(0, Math.min(1,
        ((ball.x - f.pivotX) * dx + (ball.y - f.pivotY) * dy) / (FLIPPER_LEN * FLIPPER_LEN)));
      const cx = f.pivotX + t * dx;
      const cy = f.pivotY + t * dy;
      return Math.hypot(ball.x - cx, ball.y - cy) < BALL_R + 4;
    });
    if (sp < 32 && !onFlipper && ball.x < LANE_X) {
      s.stillTimer += step;
      if (s.stillTimer > 2) {
        s.stillTimer = 0;
        ball.vx += ball.x < 194 ? 70 : -70;
        ball.vy -= 90;
      }
    } else {
      s.stillTimer = 0;
    }
  }
}
