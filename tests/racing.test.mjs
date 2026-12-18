// Testes do motor do Turbo Run: largada, acelerar/frear/virar, curva e
// acostamento, ultrapassagem/quase-batida, colisão, nitro (gasto, vácuo),
// checkpoint/tempo, meta, tempo esgotado e corrida completa no piloto
// automático em várias sementes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  META_M, TEMPO_CHECKPOINT, VEL_MAX, createTurboRun, curveAt, speedKmh,
  stepTurboRun, totalScore,
} from '../src/games/racingEngine.ts';

function seeded(seed = 42) {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const idle = { steer: 0, throttle: false, brake: false, nitro: false, targetX: null };
const gas = { ...idle, throttle: true };

function racing(seed = 42) {
  const s = createTurboRun(seeded(seed));
  s.phase = 'correndo';
  s.countdown = 0;
  return s;
}
function run(s, seconds, input = gas) {
  for (let t = 0; t < seconds && !s.over; t += 1 / 60) stepTurboRun(s, input, 1 / 60);
}
function loneCar(s, { dist = 30, x = 0, speed = 25, kind = 'trafego' } = {}) {
  const car = {
    id: 999, kind, dist, x, targetX: x, speed, color: 0,
    counted: false, laneTimer: 99, wobble: 0,
  };
  s.cars = [car];
  return car;
}

test('largada: contagem segura o carro e depois libera', () => {
  const s = createTurboRun(seeded());
  assert.equal(s.phase, 'largada');
  run(s, 2, gas);
  assert.equal(s.distance, 0, 'não anda durante a contagem');
  run(s, 2, gas);
  assert.equal(s.phase, 'correndo');
  assert.ok(s.distance > 0, 'saiu andando após o vai');
});

test('acelerar, frear, embalar e virar respondem de verdade', () => {
  const s = racing();
  s.cars = [];
  run(s, 3, gas);
  assert.ok(s.speed > 40, `acelerou: ${s.speed.toFixed(1)} m/s`);
  assert.ok(speedKmh(s) > 140);
  const topSpeed = s.speed;
  run(s, 1.5, idle);
  assert.ok(s.speed < topSpeed - 8, 'soltar o acelerador embala e cai');
  const beforeBrake = s.speed;
  run(s, 1, { ...idle, brake: true });
  assert.ok(s.speed < beforeBrake - 25, 'freio derruba a velocidade');

  const s2 = racing();
  s2.cars = [];
  s2.speed = 50;
  run(s2, 0.6, { ...gas, steer: 1 });
  assert.ok(s2.playerX > 0.5, `virou para a direita: ${s2.playerX.toFixed(2)}`);
  run(s2, 1.2, { ...gas, steer: -1 });
  assert.ok(s2.playerX < -0.3, 'virou para a esquerda');
  run(s2, 3, { ...gas, steer: 1 });
  assert.ok(s2.playerX <= 1.45, 'lateral tem limite');
});

test('curva empurra para fora e acostamento segura o carro', () => {
  const s = racing();
  s.cars = [];
  s.curves = s.curves.map(() => 1); // curva fechada para a direita
  s.distance = 500;
  s.speed = 60;
  run(s, 1, gas);
  assert.ok(s.playerX < -0.15, `centrífuga empurrou: ${s.playerX.toFixed(2)}`);
  assert.ok(Math.abs(curveAt(s, 500)) > 0.9);

  const s2 = racing();
  s2.cars = [];
  s2.curves = s2.curves.map(() => 0);
  s2.playerX = 1.3;
  s2.speed = 60;
  run(s2, 1.2, gas);
  assert.ok(s2.offroad);
  assert.ok(s2.speed < 40, `acostamento segurou: ${s2.speed.toFixed(1)} m/s`);
});

test('ultrapassagem pontua e recarrega nitro; quase-batida paga bônus', () => {
  const s = racing();
  s.speed = 55;
  s.playerX = 0.66;
  s.nitro = 20;
  const car = loneCar(s, { dist: 34, x: -0.66, speed: 25 });
  run(s, 2, gas);
  assert.ok(car.counted);
  assert.equal(s.overtakes, 1);
  assert.ok(s.points >= 100, `pontos da ultrapassagem: ${s.points}`);
  assert.ok(s.nitro > 20, 'nitro recarregou na ultrapassagem');
  assert.equal(s.crashes, 0);

  const s2 = racing();
  s2.speed = 56;
  s2.playerX = 0.05; // passa raspando pelo carro da faixa esquerda
  loneCar(s2, { dist: 34, x: -0.66, speed: 25, kind: 'rival' });
  run(s2, 2, gas);
  assert.equal(s2.overtakes, 1);
  assert.equal(s2.nearMisses, 1, 'raspão contou como quase-batida');
  assert.ok(s2.points >= 200, `rival + quase: ${s2.points}`);
  assert.equal(s2.crashes, 0);
});

test('colisão derruba velocidade e nitro, sem atravessar o carro', () => {
  const s = racing();
  s.speed = 56;
  s.playerX = 0;
  s.nitro = 80;
  loneCar(s, { dist: 16, x: 0, speed: 25 });
  run(s, 0.8, gas);
  assert.ok(s.crashes >= 1, 'bateu');
  assert.ok(s.speed < 36, `velocidade caiu: ${s.speed.toFixed(1)} m/s`);
  assert.ok(s.nitro < 80, 'nitro penalizado');
  assert.ok(s.distance < 60, 'não atravessou o carro da frente');
});

test('nitro gasta, passa do teto normal e o vácuo recarrega', () => {
  const s = racing();
  s.cars = [];
  s.curves = s.curves.map(() => 0);
  s.speed = VEL_MAX;
  s.nitro = 90;
  run(s, 1.6, { ...gas, nitro: true });
  assert.ok(s.speed > VEL_MAX + 6, `nitro passou do teto: ${s.speed.toFixed(1)} m/s`);
  assert.ok(s.nitro < 90 - 30, `nitro gastou: ${s.nitro.toFixed(0)}`);
  run(s, 2.5, gas);
  assert.ok(s.speed <= VEL_MAX + 1, 'sem nitro volta ao teto normal');

  const s2 = racing();
  s2.speed = 48;
  s2.playerX = 0;
  s2.nitro = 20;
  loneCar(s2, { dist: 13, x: 0, speed: 50 });
  let sawDraft = false;
  for (let t = 0; t < 0.6; t += 1 / 60) {
    stepTurboRun(s2, gas, 1 / 60);
    if (s2.drafting) sawDraft = true;
  }
  assert.ok(sawDraft, 'entrou no vácuo');
  assert.ok(s2.nitro > 24, `vácuo recarregou: ${s2.nitro.toFixed(1)}`);
  assert.equal(s2.crashes, 0);
});

test('checkpoint devolve tempo e sobe a dificuldade', () => {
  const s = racing();
  s.cars = [];
  s.distance = 735;
  s.speed = 52;
  s.timeLeft = 20;
  const stageBefore = s.stage;
  run(s, 0.6, gas);
  assert.equal(s.checkpoints, 1);
  assert.ok(s.timeLeft > 20 + TEMPO_CHECKPOINT - 1, `tempo devolvido: ${s.timeLeft.toFixed(1)}`);
  assert.ok(s.stage > stageBefore, 'trecho seguinte é mais difícil');
});

test('meta encerra com bônus de tempo; relógio zerado encerra sem vencer', () => {
  const s = racing();
  s.cars = [];
  s.distance = META_M - 12;
  s.speed = 60;
  s.timeLeft = 10;
  const pointsBefore = s.points;
  run(s, 1, gas);
  assert.ok(s.over && s.finished);
  assert.equal(s.distance, META_M);
  assert.ok(s.points >= pointsBefore + 300, `bônus de tempo: ${s.points}`);
  assert.ok(totalScore(s) > s.points, 'placar soma a distância');

  const s2 = racing();
  s2.timeLeft = 0.4;
  run(s2, 1.5, idle);
  assert.ok(s2.over && !s2.finished, 'tempo esgotado encerra a corrida');
  assert.equal(s2.timeLeft, 0);
});

test('mesma semente repete pista e tráfego; sementes mudam a pista', () => {
  const sig = seed => {
    const s = createTurboRun(seeded(seed));
    return s.curves.map(c => c.toFixed(2)).join(',')
      + '|' + s.cars.map(c => `${Math.round(c.dist)}:${c.x.toFixed(2)}:${c.kind}`).join(',');
  };
  assert.equal(sig(11), sig(11));
  const sigs = new Set([1, 2, 3, 4, 5].map(sig));
  assert.equal(sigs.size, 5, 'cada corrida tem pista própria');
});

test('piloto automático completa a corrida em várias sementes, sem travar', () => {
  for (const seed of [3, 21, 77, 123, 2024]) {
    const s = createTurboRun(seeded(seed));
    for (let t = 0; t < 110 && !s.over; t += 1 / 60) {
      // escolhe a faixa mais livre à frente e mira nela
      let bestLane = 0;
      let bestPenalty = Infinity;
      for (const lane of [-0.66, 0, 0.66]) {
        let penalty = Math.abs(lane - s.playerX) * 6;
        for (const car of s.cars) {
          const rel = car.dist - s.distance;
          if (rel > -6 && rel < 85 && Math.abs(car.x - lane) < 0.55) {
            penalty += 90 - rel;
          }
        }
        if (penalty < bestPenalty) { bestPenalty = penalty; bestLane = lane; }
      }
      const blocked = s.cars.some(car => {
        const rel = car.dist - s.distance;
        return rel > 0 && rel < 20 && Math.abs(car.x - s.playerX) < 0.5;
      });
      const clearAhead = !s.cars.some(car => {
        const rel = car.dist - s.distance;
        return rel > 0 && rel < 60 && Math.abs(car.x - s.playerX) < 0.85;
      });
      stepTurboRun(s, {
        steer: 0,
        throttle: true,
        brake: blocked && Math.abs(bestLane - s.playerX) > 0.45,
        nitro: clearAhead && s.nitro > 30 && Math.abs(curveAt(s, s.distance)) < 0.6,
        targetX: bestLane,
      }, 1 / 60);
      assert.ok(Number.isFinite(s.distance) && Number.isFinite(s.speed) && Number.isFinite(s.playerX));
      assert.ok(s.speed >= 0 && s.speed <= 84, `velocidade sã: ${s.speed}`);
      assert.ok(Math.abs(s.playerX) <= 1.45);
      assert.ok(s.nitro >= 0 && s.nitro <= 100);
      assert.ok(s.timeLeft >= 0);
      for (const car of s.cars) {
        assert.ok(Number.isFinite(car.dist) && Number.isFinite(car.x));
        assert.ok(Math.abs(car.x) <= 0.95, `carro CPU na pista: ${car.x}`);
      }
    }
    assert.ok(s.over, `semente ${seed}: corrida terminou`);
    assert.ok(s.finished, `semente ${seed}: piloto venceu (${Math.floor(s.distance)} m, `
      + `${s.overtakes} ultrapassagens, ${s.crashes} batidas, tempo ${s.timeUsed.toFixed(1)}s)`);
    assert.ok(s.overtakes >= 8, `semente ${seed}: ultrapassou bastante (${s.overtakes})`);
    assert.ok(totalScore(s) > 1500, `semente ${seed}: placar ${totalScore(s)}`);
  }
});
