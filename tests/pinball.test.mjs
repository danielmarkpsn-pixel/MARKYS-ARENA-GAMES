// Testes do motor do Neon Pinball: lançador com força, gravidade, paredes,
// palhetas com impulso, bumpers/alvos/rollovers/slingshots/rampa, combo,
// multiplicador, dreno/3 bolas/fim de jogo e simulação longa com piloto.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PIN_H, PIN_W, createPinball, stepPinball,
} from '../src/games/pinballEngine.ts';

const idle = { left: false, right: false, launch: false };
const DT = 1 / 60;

function run(s, seconds, input = idle) {
  for (let t = 0; t < seconds && !s.over; t += DT) stepPinball(s, input, DT);
}

// carrega o lançador por `hold` segundos e solta
function launch(s, hold) {
  run(s, hold, { left: false, right: false, launch: true });
  const power = s.power;
  stepPinball(s, idle, DT);
  return power;
}

function inPlay(s, x, y, vx = 0, vy = 0) {
  s.phase = 'jogando';
  s.ball.x = x; s.ball.y = y; s.ball.vx = vx; s.ball.vy = vy;
}

test('começo: 3 bolas, bola no lançador, multiplicador 1x', () => {
  const s = createPinball();
  assert.equal(s.ballsLeft, 3);
  assert.equal(s.phase, 'lancador');
  assert.equal(s.score, 0);
  assert.equal(s.multiplier, 1);
  assert.ok(s.ball.x > 372, 'bola no canal do lançador');
  assert.equal(s.bumpers.length, 3);
  assert.equal(s.rollovers.map(r => r.letter).join(''), 'NEON');
});

test('lançador: segurar carrega a força e soltar dispara pra cima', () => {
  const s = createPinball();
  run(s, 0.5, { left: false, right: false, launch: true });
  assert.ok(s.power > 0.35 && s.power < 0.55, `força carregando: ${s.power}`);
  assert.equal(s.phase, 'lancador', 'ainda não disparou');
  stepPinball(s, idle, DT);
  assert.equal(s.phase, 'jogando');
  assert.ok(s.ball.vy < -1000, `disparou forte: vy=${s.ball.vy}`);
});

test('lançamento forte sobe o canal, contorna o arco e entra na mesa', () => {
  const s = createPinball();
  const power = launch(s, 1.3);
  assert.equal(power, 1, 'força máxima');
  let minY = Infinity;
  let enteredTable = false;
  for (let t = 0; t < 4 && !s.over; t += DT) {
    stepPinball(s, idle, DT);
    minY = Math.min(minY, s.ball.y);
    if (s.ball.x < 340 && s.ball.y < 300) enteredTable = true;
  }
  assert.ok(minY < 90, `chegou ao topo: minY=${minY}`);
  assert.ok(enteredTable, 'entrou na mesa pelo arco');
});

test('lançamento fraco volta pro canal e dá pra relançar', () => {
  const s = createPinball();
  launch(s, 0.12);
  run(s, 4);
  assert.equal(s.phase, 'lancador', 'assentou de volta no lançador');
  assert.equal(s.ballsLeft, 3, 'não perdeu a bola');
  launch(s, 1.3);
  assert.equal(s.phase, 'jogando');
  assert.ok(s.ball.vy < -1500, 'relançou com força total');
});

test('gravidade acelera a bola pra baixo', () => {
  const s = createPinball();
  inPlay(s, 194, 200, 0, 0);
  run(s, 0.3);
  assert.ok(s.ball.vy > 350, `vy=${s.ball.vy}`);
  assert.ok(s.ball.y > 240, 'desceu');
});

test('parede rebate a bola sem deixar sair da mesa', () => {
  const s = createPinball();
  inPlay(s, 60, 300, -900, 0);
  let bounced = false;
  for (let t = 0; t < 1; t += DT) {
    stepPinball(s, idle, DT);
    assert.ok(s.ball.x > 0 && s.ball.x < PIN_W, `dentro da mesa: x=${s.ball.x}`);
    if (s.ball.vx > 100) bounced = true;
  }
  assert.ok(bounced, 'rebateu na parede esquerda');
});

test('bumper pontua 100 e chuta a bola pra longe', () => {
  const s = createPinball();
  const bumper = s.bumpers[2];
  inPlay(s, bumper.x, bumper.y - 60, 0, 500);
  for (let t = 0; t < 0.5 && s.score === 0; t += DT) stepPinball(s, idle, DT);
  assert.equal(s.score, 100);
  assert.ok(Math.hypot(s.ball.vx, s.ball.vy) > 300, 'saiu chutada');
  assert.ok(s.ball.y < bumper.y, 'rebateu pra cima');
});

test('palheta rebate com impulso: bola rolando pelo funil volta pra mesa', () => {
  // bola desce pelo funil esquerdo, rola pra palheta e o jogador aciona;
  // vários instantes de acionamento dentro da janela devem chutar forte
  let anyReachedHigh = false;
  for (const delay of [0.18, 0.26, 0.34]) {
    const s = createPinball();
    inPlay(s, 40, 520, 0, 0);
    let flipAt = null;
    let minVy = Infinity;
    for (let t = 0; t < 2.5; t += DT) {
      if (flipAt === null && s.ball.y > 630 && s.ball.x > 100) flipAt = t + delay;
      const press = flipAt !== null && t >= flipAt && t < flipAt + 0.25;
      stepPinball(s, { left: press, right: false, launch: false }, DT);
      if (flipAt !== null && t >= flipAt) {
        minVy = Math.min(minVy, s.ball.vy);
        if (s.ball.y < 430) anyReachedHigh = true;
      }
    }
    assert.ok(minVy < -650, `delay ${delay}: impulso da palheta vy mínimo ${minVy}`);
    assert.equal(s.ballsLeft, 3, `delay ${delay}: não drenou`);
  }
  assert.ok(anyReachedHigh, 'bola subiu de volta pra mesa');
});

test('bola rápida não atravessa a palheta levantada', () => {
  const s = createPinball();
  inPlay(s, 160, 560, 0, 1750);
  let bouncedUp = false;
  for (let t = 0; t < 0.5; t += DT) {
    stepPinball(s, { left: true, right: false, launch: false }, DT);
    if (s.ball.vy < -150) bouncedUp = true;
  }
  assert.ok(bouncedUp, 'bola rápida rebateu pra cima');
  assert.equal(s.ballsLeft, 3, 'palheta segurou a bola rápida');
});

test('rollovers NEON: acender os 4 sobe o multiplicador e apaga as letras', () => {
  const s = createPinball();
  for (const r of s.rollovers) {
    inPlay(s, r.x, r.y - 26, 0, 320);
    run(s, 0.25);
  }
  assert.equal(s.multiplier, 2);
  assert.ok(s.rollovers.every(r => !r.lit), 'letras apagaram pro próximo ciclo');
  assert.ok(s.score >= 4 * 150 + 500, `pontuou lanes + bônus: ${s.score}`);
});

test('multiplicador vale nos bumpers', () => {
  const s = createPinball();
  s.multiplier = 3;
  const bumper = s.bumpers[0];
  inPlay(s, bumper.x, bumper.y - 60, 0, 500);
  for (let t = 0; t < 0.5 && s.score === 0; t += DT) stepPinball(s, idle, DT);
  assert.equal(s.score, 300);
});

test('alvos: acender os 4 paga bônus e apaga o banco', () => {
  const s = createPinball();
  for (const t of s.targets) {
    const fromCenter = t.x < 194 ? 70 : -70;
    inPlay(s, t.x + fromCenter, t.y, t.x < 194 ? -650 : 650, 0);
    run(s, 0.3);
    s.comboTimer = 0; s.combo = 0; // isola o bônus do combo
  }
  assert.ok(s.targets.every(t => !t.lit), 'banco apagou depois do bônus');
  assert.ok(s.score >= 4 * 250 + 1000, `alvos + bônus: ${s.score}`);
});

test('slingshot chuta a bola e pontua 50', () => {
  const s = createPinball();
  // cai sobre a face do slingshot esquerdo
  inPlay(s, 89, 440, 0, 420);
  let kicked = false;
  for (let t = 0; t < 1; t += DT) {
    stepPinball(s, idle, DT);
    if (s.ball.vx > 260 && s.ball.vy < -60) kicked = true;
  }
  assert.ok(kicked, 'slingshot chutou pra cima e pro centro');
  assert.ok(s.score >= 50);
});

test('rampa: bola subindo pela boca é capturada, pontua 750 e cai do outro lado', () => {
  const s = createPinball();
  inPlay(s, 296, 472, 0, -760);
  let sawRamp = false;
  for (let t = 0; t < 2.5; t += DT) {
    stepPinball(s, idle, DT);
    if (s.phase === 'rampa') sawRamp = true;
    if (sawRamp && s.phase === 'jogando') break;
  }
  assert.ok(sawRamp, 'entrou na rampa');
  assert.equal(s.score, 750);
  assert.ok(s.ball.x < 150, `saiu no lado esquerdo: x=${s.ball.x}`);
  assert.equal(s.phase, 'jogando');
});

test('combo: acertos seguidos somam bônus e o combo expira', () => {
  const s = createPinball();
  const hitBumper = () => {
    const b = s.bumpers[2];
    b.cooldown = 0;
    inPlay(s, b.x, b.y - 60, 0, 500);
    run(s, 0.3);
  };
  hitBumper();
  assert.equal(s.score, 100);
  assert.equal(s.combo, 1);
  hitBumper();
  assert.equal(s.combo, 2);
  assert.equal(s.score, 100 + 125, 'segundo acerto com bônus de combo');
  run(s, 3); // sem acertos: combo expira (bola pode drenar, combo zera igual)
  assert.equal(s.combo, 0);
});

test('dreno perde a bola, serve a próxima e a terceira encerra o jogo', () => {
  const s = createPinball();
  for (const expected of [2, 1, 0]) {
    inPlay(s, 194, 690, 0, 500); // direto pelo vão entre as palhetas
    run(s, 1);
    assert.equal(s.ballsLeft, expected);
    if (expected > 0) {
      assert.equal(s.phase, 'lancador', 'próxima bola no lançador');
      assert.equal(s.multiplier, 1, 'multiplicador zera a cada bola');
    }
  }
  assert.ok(s.over, 'fim de jogo depois da 3ª bola');
  assert.equal(s.phase, 'fim');
});

test('bola extra aos 25.000 pontos, uma única vez', () => {
  const s = createPinball();
  s.score = 24950;
  const b = s.bumpers[1];
  inPlay(s, b.x, b.y - 60, 0, 500);
  run(s, 0.4);
  assert.equal(s.ballsLeft, 4, 'ganhou bola extra');
  s.score = 60000;
  const b2 = s.bumpers[0];
  inPlay(s, b2.x, b2.y - 60, 0, 500);
  run(s, 0.4);
  assert.equal(s.ballsLeft, 4, 'não ganha de novo');
});

test('simulação longa com piloto automático: sem travar, sem sair da mesa, pontuando', () => {
  const s = createPinball();
  let charge = 0;
  for (let t = 0; t < 180 && !s.over; t += DT) {
    let input = idle;
    if (s.phase === 'lancador') {
      charge += DT;
      input = { left: false, right: false, launch: charge < 1.0 };
      if (charge >= 1.0) charge = 0;
    } else {
      charge = 0;
      // piloto simples: aciona a palheta do lado da bola quando ela desce perto
      const near = s.ball.y > 600 && s.ball.vy > 60;
      input = {
        left: near && s.ball.x < 200,
        right: near && s.ball.x >= 188,
        launch: false,
      };
    }
    stepPinball(s, input, DT);
    assert.ok(Number.isFinite(s.ball.x) && Number.isFinite(s.ball.y)
      && Number.isFinite(s.ball.vx) && Number.isFinite(s.ball.vy), 'física finita');
    assert.ok(s.ball.x > -16 && s.ball.x < PIN_W + 16, `x na mesa: ${s.ball.x}`);
    assert.ok(s.ball.y > -16 && s.ball.y < PIN_H + 40, `y na mesa: ${s.ball.y}`);
    assert.ok(Math.hypot(s.ball.vx, s.ball.vy) <= 1950 + 1, 'velocidade com teto');
  }
  assert.ok(s.score > 0, `piloto pontuou: ${s.score}`);
});
