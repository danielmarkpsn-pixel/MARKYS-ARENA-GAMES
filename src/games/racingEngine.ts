// Motor puro do Turbo Run: corrida arcade pseudo-3D contra o relógio.
// Pista com curvas, tráfego e rivais CPU para ultrapassar, colisão que
// derruba a velocidade, nitro recarregável (ultrapassagem, quase-batida,
// vácuo e pilotagem limpa), checkpoints que devolvem tempo e meta final.
// Sem DOM; o desenho fica em TurboRun.tsx. Coordenadas: distância em
// metros ao longo da pista, x lateral em "meias-pistas" (-1 = borda
// esquerda, 0 = centro, 1 = borda direita; fora disso é acostamento).

export const TURBO_W = 480;
export const TURBO_H = 640;
export const META_M = 3000; // distância total da corrida
export const CHECKPOINT_M = 750; // a cada 750 m, tempo extra
export const TEMPO_INICIAL = 32; // segundos no relógio na largada
export const TEMPO_CHECKPOINT = 11; // segundos ganhos por checkpoint
export const VEL_MAX = 62; // m/s (~223 km/h) sem nitro
export const VEL_NITRO = 80; // m/s (~288 km/h) com nitro
export const NITRO_INICIAL = 55;

export type TurboPhase = 'largada' | 'correndo' | 'fim';
export type CarKind = 'rival' | 'trafego';

export interface TurboCar {
  id: number;
  kind: CarKind;
  dist: number; // posição absoluta na pista (m)
  x: number; // lateral (-1..1)
  targetX: number; // faixa para onde está migrando (rivais trocam de faixa)
  speed: number; // m/s próprios
  color: number; // índice de cor do desenho
  counted: boolean; // ultrapassagem já pontuou
  laneTimer: number; // relógio para trocar de faixa
  wobble: number; // fase do balanço lateral do tráfego
}

export interface TurboInput {
  steer: number; // -1 esquerda, 1 direita (analógico permitido)
  throttle: boolean;
  brake: boolean;
  nitro: boolean;
  targetX: number | null; // arraste: lateral desejada
}

export interface TurboState {
  phase: TurboPhase;
  countdown: number; // segundos até o "vai"
  distance: number; // m percorridos pelo jogador
  playerX: number;
  speed: number; // m/s
  steerVisual: number; // -1..1 suavizado, para inclinar o carro no desenho
  nitro: number; // 0..100
  nitroActive: boolean;
  drafting: boolean; // no vácuo de um carro à frente
  offroad: boolean;
  timeLeft: number;
  timeUsed: number;
  nextCheckpoint: number;
  checkpoints: number;
  stage: number; // 1..4, sobe a cada checkpoint (dificuldade)
  cars: TurboCar[];
  points: number; // ultrapassagens, quase-batidas e bônus final
  overtakes: number;
  nearMisses: number;
  crashes: number;
  crashTimer: number;
  invulnTimer: number;
  message: string;
  messageT: number;
  eventText: string; // popup curto ("Quase! +50", "Checkpoint +11s")
  eventT: number;
  finished: boolean;
  over: boolean;
  curves: number[]; // curva por trecho de 160 m (-1..1, + = direita)
  time: number;
  rng: () => number;
  nextId: number;
}

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
const rr = (rng: () => number, min: number, max: number) => min + rng() * (max - min);
const TRECHO_CURVA = 160;
const LANES = [-0.66, 0, 0.66];

export function speedKmh(s: TurboState): number {
  return Math.round(s.speed * 3.6);
}

export function totalScore(s: TurboState): number {
  return s.points + Math.floor(Math.min(s.distance, META_M) / 4);
}

// Curva da pista numa distância, interpolada suave entre trechos.
export function curveAt(s: TurboState, dist: number): number {
  const pos = Math.max(0, dist) / TRECHO_CURVA;
  const i = Math.floor(pos);
  const a = s.curves[Math.min(i, s.curves.length - 1)] ?? 0;
  const b = s.curves[Math.min(i + 1, s.curves.length - 1)] ?? a;
  const t = pos - i;
  const smooth = t * t * (3 - 2 * t);
  return a + (b - a) * smooth;
}

function makeCurves(rng: () => number): number[] {
  const total = Math.ceil(META_M / TRECHO_CURVA) + 4;
  const curves: number[] = [0, 0]; // largada em reta
  let last = 0;
  while (curves.length < total) {
    const r = rng();
    let next: number;
    if (r < 0.22) next = 0; // reta para respirar
    else {
      const sign = rng() < 0.5 ? -1 : 1;
      // curvas mais fechadas conforme a corrida avança
      const forca = rr(rng, 0.45, 0.75 + 0.35 * (curves.length / total));
      next = sign * Math.min(1, forca);
      if (Math.sign(next) === Math.sign(last) && Math.abs(last) > 0.6 && rng() < 0.5) {
        next = -next; // evita curva eterna para o mesmo lado
      }
    }
    curves.push(next);
    last = next;
  }
  return curves;
}

function spawnCar(s: TurboState, minAhead: number, maxAhead: number): boolean {
  const target = 5 + s.stage; // 6..9 carros em pista conforme a fase
  if (s.cars.length >= target) return false;
  for (let attempt = 0; attempt < 12; attempt++) {
    const dist = s.distance + rr(s.rng, minAhead, maxAhead);
    if (dist > META_M + 120) return false;
    const lane = LANES[Math.floor(s.rng() * LANES.length)];
    const x = lane + rr(s.rng, -0.07, 0.07);
    // nunca fecha a pista: no máximo 2 carros na mesma faixa de distância
    const vizinhos = s.cars.filter(c => Math.abs(c.dist - dist) < 24);
    if (vizinhos.length >= 2) continue;
    if (vizinhos.some(c => Math.abs(c.x - x) < 0.55)) continue;
    const rival = s.rng() < 0.38;
    const speed = rival
      ? Math.min(52, rr(s.rng, 38, 46) + (s.stage - 1) * 1.6)
      : rr(s.rng, 24, 33) + (s.stage - 1) * 1.2;
    s.cars.push({
      id: s.nextId++,
      kind: rival ? 'rival' : 'trafego',
      dist,
      x,
      targetX: x,
      speed,
      color: Math.floor(s.rng() * 8),
      counted: false,
      laneTimer: rr(s.rng, 2.5, 6),
      wobble: rr(s.rng, 0, Math.PI * 2),
    });
    return true;
  }
  return false;
}

export function createTurboRun(rng: () => number = Math.random): TurboState {
  const s: TurboState = {
    phase: 'largada',
    countdown: 3.2,
    distance: 0,
    playerX: 0,
    speed: 0,
    steerVisual: 0,
    nitro: NITRO_INICIAL,
    nitroActive: false,
    drafting: false,
    offroad: false,
    timeLeft: TEMPO_INICIAL,
    timeUsed: 0,
    nextCheckpoint: CHECKPOINT_M,
    checkpoints: 0,
    stage: 1,
    cars: [],
    points: 0,
    overtakes: 0,
    nearMisses: 0,
    crashes: 0,
    crashTimer: 0,
    invulnTimer: 0,
    message: '',
    messageT: 0,
    eventText: '',
    eventT: 0,
    finished: false,
    over: false,
    curves: makeCurves(rng),
    time: 0,
    rng,
    nextId: 1,
  };
  // primeiros carros já visíveis ao longe, sem bloquear a largada
  spawnCar(s, 150, 190);
  spawnCar(s, 250, 300);
  spawnCar(s, 360, 430);
  return s;
}

function setEvent(s: TurboState, text: string) {
  s.eventText = text;
  s.eventT = 1.6;
}

function finishRace(s: TurboState, finished: boolean) {
  s.phase = 'fim';
  s.over = true;
  s.finished = finished;
  s.nitroActive = false;
  if (finished) {
    s.points += Math.round(Math.max(0, s.timeLeft)) * 40; // bônus de tempo
    s.message = 'Você venceu a corrida!';
  } else {
    s.message = 'O tempo acabou!';
  }
  s.messageT = 99;
}

function stepOnce(s: TurboState, input: TurboInput, dt: number) {
  s.time += dt;
  if (s.messageT > 0 && s.phase !== 'fim') s.messageT -= dt;
  if (s.eventT > 0) s.eventT -= dt;
  if (s.crashTimer > 0) s.crashTimer -= dt;
  if (s.invulnTimer > 0) s.invulnTimer -= dt;

  if (s.phase === 'largada') {
    s.countdown -= dt;
    s.steerVisual += (clamp(input.steer, -1, 1) - s.steerVisual) * Math.min(1, dt * 10);
    if (s.countdown <= 0) {
      s.phase = 'correndo';
      s.message = 'Vai!';
      s.messageT = 0.8;
    }
    return;
  }
  if (s.phase !== 'correndo') return;

  s.timeUsed += dt;
  s.timeLeft -= dt;

  // --- nitro ---
  s.nitroActive = input.nitro && input.throttle && s.nitro > 0 && !input.brake;
  if (s.nitroActive) s.nitro = Math.max(0, s.nitro - 34 * dt);

  // --- velocidade ---
  const top = s.nitroActive ? VEL_NITRO : VEL_MAX;
  if (input.brake) {
    s.speed -= 42 * dt;
  } else if (input.throttle) {
    const accel = 27 * (1 - s.speed / (top + 22)) + (s.nitroActive ? 15 : 0);
    s.speed += Math.max(2.5, accel) * dt;
  } else {
    s.speed -= (7 + s.speed * 0.06) * dt; // soltou o acelerador: embala e cai
  }
  if (s.speed > top) s.speed -= 20 * dt; // fim do nitro: volta ao teto normal
  s.offroad = Math.abs(s.playerX) > 1.02;
  if (s.offroad && s.speed > 26) s.speed -= 34 * dt; // acostamento segura o carro
  s.speed = clamp(s.speed, 0, VEL_NITRO + 2);

  // pilotagem limpa em alta recarrega o nitro aos poucos
  if (!s.nitroActive && !s.offroad && s.crashTimer <= 0 && s.speed > 47) {
    s.nitro = Math.min(100, s.nitro + 3 * dt);
  }

  // --- direção ---
  const speedRatio = s.speed / VEL_MAX;
  const steerRate = 0.5 + 1.55 * Math.min(1, speedRatio);
  if (input.targetX !== null) {
    const diff = clamp(input.targetX, -1.3, 1.3) - s.playerX;
    const move = clamp(diff * 4.5, -2.5, 2.5) * dt * (0.35 + 0.65 * Math.min(1, speedRatio + 0.25));
    s.playerX += move;
    s.steerVisual += (clamp(diff * 2.2, -1, 1) - s.steerVisual) * Math.min(1, dt * 10);
  } else {
    const steer = clamp(input.steer, -1, 1);
    s.playerX += steer * steerRate * dt;
    s.steerVisual += (steer - s.steerVisual) * Math.min(1, dt * 10);
  }
  // força centrífuga: curva empurra o carro para fora
  const curve = curveAt(s, s.distance);
  s.playerX -= curve * speedRatio * speedRatio * 0.55 * dt;
  s.playerX = clamp(s.playerX, -1.45, 1.45);

  const prevDistance = s.distance;
  s.distance += s.speed * dt;
  s.stage = Math.min(4, 1 + Math.floor(s.distance / CHECKPOINT_M));

  // --- carros CPU ---
  s.drafting = false;
  for (const car of s.cars) {
    const prevRel = car.dist - prevDistance;
    car.dist += car.speed * dt;
    if (car.kind === 'rival') {
      car.laneTimer -= dt;
      if (car.laneTimer <= 0) {
        car.laneTimer = rr(s.rng, 3, 7);
        if (s.rng() < 0.65) {
          car.targetX = LANES[Math.floor(s.rng() * LANES.length)] + rr(s.rng, -0.06, 0.06);
        }
      }
      const dx = car.targetX - car.x;
      car.x += clamp(dx, -0.32 * dt, 0.32 * dt);
    } else {
      car.x += Math.sin(s.time * 0.7 + car.wobble) * 0.012 * dt * 10;
      car.x = clamp(car.x, -0.82, 0.82);
    }

    const rel = car.dist - s.distance;
    const lateral = Math.abs(car.x - s.playerX);

    // vácuo: colado atrás de um carro, o nitro enche rápido
    if (rel > 6 && rel < 17 && lateral < 0.35 && s.speed > 30) {
      s.drafting = true;
      if (!s.nitroActive) s.nitro = Math.min(100, s.nitro + 16 * dt);
    }

    // colisão
    if (Math.abs(rel) < 4.6 && lateral < 0.5) {
      if (s.invulnTimer <= 0) {
        s.crashes += 1;
        s.crashTimer = 0.9;
        s.invulnTimer = 1.1;
        s.speed = Math.min(s.speed * 0.42, car.speed * 0.8 + 6);
        s.nitro = Math.max(0, s.nitro - 25);
        s.points = Math.max(0, s.points - 50);
        const side = s.playerX >= car.x ? 1 : -1;
        s.playerX = clamp(s.playerX + side * 0.34, -1.45, 1.45);
        car.x = clamp(car.x - side * 0.18, -0.9, 0.9);
        car.targetX = car.x;
        setEvent(s, 'Batida! -50');
      } else {
        // ainda encostando: não atravessa o carro da frente
        s.speed = Math.min(s.speed, car.speed + 2);
      }
    }

    // ultrapassagem concluída (passou o carro inteiro)
    if (!car.counted && prevRel > -4 && rel <= -4) {
      car.counted = true;
      s.overtakes += 1;
      const base = car.kind === 'rival' ? 150 : 100;
      s.points += base;
      s.nitro = Math.min(100, s.nitro + 10);
      if (lateral >= 0.5 && lateral < 0.9 && s.speed > car.speed + 7) {
        s.nearMisses += 1;
        s.points += 50;
        s.nitro = Math.min(100, s.nitro + 8);
        setEvent(s, `Quase! +${base + 50}`);
      } else {
        setEvent(s, `Ultrapassou! +${base}`);
      }
    }
  }
  // limpa quem ficou para trás ou fugiu para longe demais
  s.cars = s.cars.filter(c => c.dist > s.distance - 70 && c.dist < s.distance + 560);
  spawnCar(s, 260, 460);
  spawnCar(s, 300, 500);

  // --- checkpoints, meta e relógio ---
  if (s.distance >= META_M) {
    s.distance = META_M;
    finishRace(s, true);
    return;
  }
  if (s.distance >= s.nextCheckpoint && s.nextCheckpoint < META_M) {
    s.checkpoints += 1;
    s.timeLeft += TEMPO_CHECKPOINT;
    setEvent(s, `Checkpoint +${TEMPO_CHECKPOINT}s`);
    s.nextCheckpoint += CHECKPOINT_M;
  }
  if (s.timeLeft <= 0) {
    s.timeLeft = 0;
    finishRace(s, false);
  }
}

export function stepTurboRun(s: TurboState, input: TurboInput, dt: number) {
  if (s.over) return;
  // subpassos curtos: em alta velocidade ninguém atravessa um carro
  let remaining = Math.min(dt, 0.05);
  while (remaining > 0 && !s.over) {
    const step = Math.min(remaining, 1 / 120);
    stepOnce(s, input, step);
    remaining -= step;
  }
}
