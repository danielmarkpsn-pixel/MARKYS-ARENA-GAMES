// Testes do motor do Street Basket: física do projétil, colisão com
// tabela/aro/chão, cesta atravessando o aro, alternância com a CPU,
// níveis, morte súbita e partida completa.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BALL_R, BOARD, GROUND_Y, RIM, SHOTS_EACH, SPOTS,
  cpuAimFor, createBasket, currentSpot, idealPower, previewPoints,
  setAim, shoot, stepBasket,
} from '../src/games/basketEngine.ts';

function seeded(seed = 42) {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Roda a simulação até a condição ou o limite de segundos.
function runUntil(s, cond, seconds = 12) {
  for (let t = 0; t < seconds; t += 1 / 60) {
    if (cond(s)) return true;
    stepBasket(s, 1 / 60);
  }
  return cond(s);
}

// Jogador arremessa perfeito da posição atual e espera a vez trocar.
function perfectShot(s) {
  const spot = currentSpot(s);
  setAim(s, spot.arc, idealPower(spot, spot.arc));
  assert.ok(shoot(s), 'arremesso saiu');
  assert.ok(runUntil(s, st => st.phase === 'mirando' || st.over), 'vez trocou');
}

test('posições variadas: três de 2 pontos e três de 3, sequência de 10', () => {
  assert.equal(SPOTS.filter(sp => sp.points === 2).length, 3);
  assert.equal(SPOTS.filter(sp => sp.points === 3).length, 3);
  const s = createBasket('medio', seeded());
  assert.equal(s.sequence.length, SHOTS_EACH);
  assert.ok(s.sequence.every(i => i >= 0 && i < SPOTS.length));
  assert.ok(s.sequence.some(i => SPOTS[i].points === 3), 'tem arremesso de 3 na partida');
  assert.equal(s.turn, 'voce');
  assert.equal(s.phase, 'mirando');
});

test('arremesso perfeito cai de todas as posições e pontua o valor dela', () => {
  for (let i = 0; i < SPOTS.length; i++) {
    const s = createBasket('medio', seeded(1));
    s.sequence = [i];
    const spot = SPOTS[i];
    setAim(s, spot.arc, idealPower(spot, spot.arc));
    assert.ok(shoot(s));
    assert.ok(runUntil(s, st => st.phase !== 'voando', 5), `${spot.label}: voo terminou`);
    assert.ok(s.ball.scored, `${spot.label}: cesta`);
    assert.equal(s.scores.voce, spot.points, `${spot.label}: vale ${spot.points}`);
    assert.equal(s.makes.voce, 1);
    assert.match(s.message, /SWISH|Cesta|tabela/);
  }
});

test('cesta só conta descendo pelo aro: subindo por dentro não vale', () => {
  const s = createBasket('medio', seeded());
  s.phase = 'voando';
  // bola subindo bem pelo meio do aro
  Object.assign(s.ball, { x: RIM.x, y: RIM.y + 30, vx: 0, vy: -420, scored: false });
  for (let t = 0; t < 0.25; t += 1 / 240) stepBasket(s, 1 / 240);
  assert.ok(s.ball.y < RIM.y, 'atravessou para cima');
  assert.equal(s.ball.scored, false);
  assert.equal(s.scores.voce, 0);

  // mesma bola, agora caindo pelo meio: vale
  const s2 = createBasket('medio', seeded());
  s2.phase = 'voando';
  Object.assign(s2.ball, { x: RIM.x, y: RIM.y - 40, vx: 0, vy: 60, scored: false });
  assert.ok(runUntil(s2, st => st.ball.scored, 1), 'caiu e contou');
  assert.ok(s2.scores.voce > 0);
  assert.ok(s2.netPulse > 0, 'rede balançou');
});

test('cair fora do aro não pontua e a sequência zera', () => {
  const s = createBasket('medio', seeded());
  s.streak.voce = 3;
  setAim(s, 45, 12); // fraquinho, nem chega
  assert.ok(shoot(s));
  assert.ok(runUntil(s, st => st.phase === 'mirando' && st.turn === 'cpu', 8));
  assert.equal(s.scores.voce, 0);
  assert.equal(s.streak.voce, 0);
  assert.equal(s.lastShot.made, false);
});

test('colisão com a tabela rebate a bola e marca o toque', () => {
  const s = createBasket('medio', seeded());
  s.phase = 'voando';
  Object.assign(s.ball, {
    x: BOARD.x - BALL_R - 26, y: BOARD.y + 40, vx: 520, vy: 0, scored: false,
  });
  let bounced = false;
  for (let t = 0; t < 0.6; t += 1 / 240) {
    stepBasket(s, 1 / 240);
    if (s.ball.vx < 0) bounced = true;
    assert.ok(s.ball.x <= BOARD.x - BALL_R + 1, 'não atravessou a tabela');
  }
  assert.ok(bounced, 'rebateu de volta');
  assert.ok(s.ball.touchedBoard);
});

test('colisão com a ponta do aro desvia a bola', () => {
  const s = createBasket('medio', seeded());
  s.phase = 'voando';
  // caindo na ponta da frente do aro, um pouco para fora
  Object.assign(s.ball, {
    x: RIM.x - RIM.half - 8, y: RIM.y - 46, vx: 0, vy: 240, scored: false,
  });
  let deflected = false;
  for (let t = 0; t < 0.8; t += 1 / 240) {
    stepBasket(s, 1 / 240);
    if (s.ball.touchedRim && s.ball.vx < 0) deflected = true;
  }
  assert.ok(s.ball.touchedRim, 'encostou no aro');
  assert.ok(deflected, 'desviou para fora');
});

test('chão: quica perdendo energia, rola e para dentro da quadra', () => {
  const s = createBasket('medio', seeded());
  s.phase = 'voando';
  Object.assign(s.ball, { x: 300, y: GROUND_Y - 120, vx: 180, vy: 0, scored: false });
  let maxBounceVy = 0;
  let sawBounce = false;
  let maxBounces = 0;
  for (let t = 0; t < 4; t += 1 / 240) {
    const prevVy = s.ball.vy;
    stepBasket(s, 1 / 240);
    if (prevVy > 110 && s.ball.vy < 0) {
      sawBounce = true;
      maxBounceVy = Math.max(maxBounceVy, Math.abs(s.ball.vy));
      assert.ok(Math.abs(s.ball.vy) < prevVy, 'quique mais fraco que a queda');
    }
    assert.ok(s.ball.y + BALL_R <= GROUND_Y + 0.5, 'não afundou no chão');
    assert.ok(s.ball.x >= BALL_R && s.ball.x <= 960 - BALL_R, 'ficou na quadra');
    maxBounces = Math.max(maxBounces, s.ball.bounces);
    if (s.phase === 'mirando') break; // vez trocou e a bola voltou para a mão
  }
  assert.ok(sawBounce && maxBounceVy > 0);
  assert.ok(maxBounces >= 1);
});

test('mira tem limites e a prévia desenha o arco subindo e descendo', () => {
  const s = createBasket('medio', seeded());
  setAim(s, 200, 500);
  assert.equal(s.aim.angleDeg, 80);
  assert.equal(s.aim.power, 100);
  setAim(s, -10, -5);
  assert.equal(s.aim.angleDeg, 20);
  assert.equal(s.aim.power, 5);
  const spot = currentSpot(s);
  setAim(s, spot.arc, idealPower(spot, spot.arc));
  const pts = previewPoints(s, 16, 0.09);
  assert.ok(pts[2].y < pts[0].y, 'sobe no começo');
  assert.ok(pts.at(-1).y > Math.min(...pts.map(p => p.y)), 'depois desce');
  assert.ok(pts.every((p, i) => i === 0 || p.x > pts[i - 1].x), 'avança para a cesta');
});

test('alternância: jogador, CPU da mesma posição, próxima rodada', () => {
  const s = createBasket('medio', seeded(9));
  const firstSpot = currentSpot(s);
  perfectShot(s);
  assert.equal(s.turn, 'cpu');
  assert.equal(currentSpot(s), firstSpot, 'CPU arremessa da mesma posição');
  // CPU mira sozinha e arremessa sem ajuda
  assert.ok(runUntil(s, st => st.shotsTaken.cpu === 1, 3), 'CPU arremessou sozinha');
  assert.ok(runUntil(s, st => st.phase === 'mirando' && st.turn === 'voce', 8));
  assert.equal(s.round, 2);
  assert.equal(s.shotsTaken.voce, 1);
});

test('nível da CPU muda o erro da mira: difícil erra menos que fácil', () => {
  const meanError = (level) => {
    const rng = seeded(123);
    let total = 0;
    const n = 400;
    for (let i = 0; i < n; i++) {
      const spot = SPOTS[i % SPOTS.length];
      const aim = cpuAimFor(spot, level, rng);
      total += Math.abs(aim.power - idealPower(spot, spot.arc))
        + Math.abs(aim.angleDeg - spot.arc) * 2;
    }
    return total / n;
  };
  assert.ok(meanError('dificil') < meanError('medio'));
  assert.ok(meanError('medio') < meanError('facil'));
});

test('partida completa: arremessando perfeito, vence e encerra', () => {
  const s = createBasket('facil', seeded(77));
  for (let guard = 0; guard < 40 && !s.over; guard++) {
    assert.equal(s.turn, 'voce');
    perfectShot(s);
    if (s.over) break;
    // espera a CPU arremessar e a rodada fechar
    assert.ok(runUntil(s, st => st.over || (st.phase === 'mirando' && st.turn === 'voce'), 10));
  }
  assert.ok(s.over, 'partida terminou');
  assert.equal(s.winner, 'voce');
  assert.equal(s.shotsTaken.voce, SHOTS_EACH);
  assert.equal(s.shotsTaken.cpu, SHOTS_EACH);
  assert.equal(s.makes.voce, SHOTS_EACH, 'acertou todas');
  assert.ok(s.scores.voce >= SHOTS_EACH * 2);
  assert.ok(s.bestStreak >= 2);
});

test('empate na última rodada vai para a morte súbita', () => {
  const s = createBasket('medio', seeded(5));
  s.round = SHOTS_EACH;
  s.shotsTaken = { voce: SHOTS_EACH - 1, cpu: SHOTS_EACH - 1 };
  s.scores = { voce: 12, cpu: 12 };
  // jogador erra feio
  setAim(s, 45, 10);
  assert.ok(shoot(s));
  assert.ok(runUntil(s, st => st.turn === 'cpu' && st.phase === 'mirando', 8));
  // CPU também erra: rng zerado joga a mira para o extremo do erro
  s.rng = () => 0;
  assert.ok(runUntil(s, st => st.phase === 'mirando' && st.turn === 'voce', 10));
  assert.equal(s.over, false, 'não encerrou empatado');
  assert.equal(s.round, SHOTS_EACH + 1, 'rodada extra');
  assert.equal(s.scores.voce, s.scores.cpu);
});

test('simulação longa com miras aleatórias não trava nem sai do campo', () => {
  const rng = seeded(2024);
  const s = createBasket('dificil', rng);
  for (let t = 0; t < 240 && !s.over; t += 1 / 60) {
    if (s.phase === 'mirando' && s.turn === 'voce') {
      setAim(s, 35 + rng() * 45, 30 + rng() * 70);
      shoot(s);
    }
    stepBasket(s, 1 / 60);
    assert.ok(Number.isFinite(s.ball.x) && Number.isFinite(s.ball.y));
    assert.ok(s.ball.x >= 0 && s.ball.x <= 960, `bola fora: ${s.ball.x}`);
    assert.ok(s.ball.y <= GROUND_Y, 'bola abaixo do chão');
  }
  assert.ok(s.over, 'a partida sempre termina');
  assert.ok(['voce', 'cpu', 'empate'].includes(s.winner));
  assert.ok(s.shotsTaken.voce >= SHOTS_EACH && s.shotsTaken.cpu >= SHOTS_EACH);
});
