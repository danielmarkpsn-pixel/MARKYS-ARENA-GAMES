// Testes do motor do Neon Pinball: lançador com força e skill shot,
// gravidade, paredes, palhetas com impulso e segurada, bumpers e
// mini-bumpers, alvos, banco de drop targets, spinner, pistas laterais,
// rollovers/slingshots/rampa, captura do Núcleo e multiball com jackpot,
// missões, combo com patamar, empurrão/TILT, ball save, multiplicador,
// as três mesas (Neon/Galáxia/Ouro), dreno/3 bolas/fim de jogo e
// simulação longa com piloto.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  LOCKS_FOR_MULTIBALL, MISSIONS, PINBALL_TABLES, PIN_H, PIN_W, SAUCER,
  createPinball, missionInfo, pinballTable, stepPinball,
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
  s.ball.mode = 'jogando';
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
  assert.equal(s.miniBumpers.length, 2);
  assert.equal(s.dropTargets.length, 3);
  assert.ok(s.dropTargets.every(d => !d.down), 'banco de pé');
  assert.equal(s.lanes.length, 2);
  assert.ok(s.spinner.x > 330, 'spinner na saída da pista orbital');
  assert.equal(s.table.id, 'neon');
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
      const press = (flipAt !== null && t >= flipAt && t < flipAt + 0.25)
        || (flipAt !== null && t > flipAt + 0.3 && s.ball.y > 605 && s.ball.vy > 80 && s.ball.x < 205);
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
  // estaciona a bola no lançador: com a mesa cheia ela seguiria acertando
  // itens e renovando o combo; sem acertos, o combo tem que expirar
  s.phase = 'lancador';
  s.ball.mode = 'lancador';
  s.ball.x = 388; s.ball.y = 667; s.ball.vx = 0; s.ball.vy = 0;
  run(s, 3);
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

test('bola extra aos 75.000 pontos, uma única vez', () => {
  const s = createPinball();
  s.score = 74950;
  const b = s.bumpers[1];
  inPlay(s, b.x, b.y - 60, 0, 500);
  run(s, 0.4);
  assert.equal(s.ballsLeft, 4, 'ganhou bola extra');
  s.score = 160000;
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

test('Núcleo captura bola devagar, segura, pontua e ejeta pra cima', () => {
  const s = createPinball();
  inPlay(s, SAUCER.x, SAUCER.y - 40, 0, 260);
  let sawCapture = false;
  let heldStill = false;
  for (let t = 0; t < 2.2; t += DT) {
    stepPinball(s, idle, DT);
    if (s.ball.mode === 'captura') {
      sawCapture = true;
      if (Math.hypot(s.ball.x - SAUCER.x, s.ball.y - SAUCER.y) < 4
        && Math.hypot(s.ball.vx, s.ball.vy) === 0) heldStill = true;
    }
  }
  assert.ok(sawCapture, 'caiu no Núcleo');
  assert.ok(heldStill, 'ficou segurada no centro');
  assert.equal(s.locks, 1, 'carregou uma trava');
  assert.equal(s.stats.captures, 1);
  assert.ok(s.score >= 500, `pontuou a captura: ${s.score}`);
  assert.equal(s.ball.mode, 'jogando', 'ejetou de volta ao jogo');
  assert.ok(s.events.some(e => e.type === 'captura'), 'evento pra som/partícula');
});

test('bola rápida passa por cima do Núcleo sem ser capturada', () => {
  const s = createPinball();
  inPlay(s, SAUCER.x - 90, SAUCER.y, 1250, 0);
  let captured = false;
  for (let t = 0; t < 0.3; t += DT) {
    stepPinball(s, idle, DT);
    if (s.ball.mode === 'captura') captured = true;
  }
  assert.ok(!captured, 'velocidade alta não cai no buraco');
  assert.equal(s.locks, 0);
});

test('terceira captura do Núcleo solta o multiball com 3 bolas', () => {
  const s = createPinball();
  s.locks = LOCKS_FOR_MULTIBALL - 1;
  inPlay(s, SAUCER.x, SAUCER.y - 40, 0, 260);
  for (let t = 0; t < 3 && !s.multiball; t += DT) stepPinball(s, idle, DT);
  assert.ok(s.multiball, 'multiball começou');
  assert.equal(s.balls.length, 3, 'bola ejetada + 2 novas');
  assert.equal(s.ball, s.balls[0], 'bola principal segue sendo balls[0]');
  assert.ok(s.ballSaveT > 0, 'ball save do multiball ativo');
  assert.ok(s.events.some(e => e.type === 'multiball'));
});

test('multiball: drenar uma bola não perde a vez; rampa paga jackpot', () => {
  const s = createPinball();
  s.locks = LOCKS_FOR_MULTIBALL - 1;
  inPlay(s, SAUCER.x, SAUCER.y - 40, 0, 260);
  for (let t = 0; t < 3 && !s.multiball; t += DT) stepPinball(s, idle, DT);
  s.ballSaveT = 0;
  // estaciona duas bolas no alto e drena a terceira
  Object.assign(s.balls[0], { x: 100, y: 180, vx: 0, vy: -200 });
  Object.assign(s.balls[1], { x: 280, y: 180, vx: 0, vy: -200 });
  Object.assign(s.balls[2], { x: 194, y: 710, vx: 0, vy: 600 });
  run(s, 0.25);
  assert.equal(s.balls.length, 2, 'sobraram duas bolas');
  assert.ok(s.multiball, 'multiball continua');
  assert.equal(s.ballsLeft, 3, 'não perdeu a vez');
  const before = s.score;
  inPlay(s, 296, 472, 0, -760);
  run(s, 0.4);
  assert.equal(s.score - before, 2500, 'rampa no multiball é jackpot');
  assert.equal(s.stats.jackpots, 1);
  assert.equal(s.jackpotValue, 3000, 'próximo jackpot vale mais');
});

test('bolas do multiball colidem entre si sem se atravessar', () => {
  const s = createPinball();
  s.locks = LOCKS_FOR_MULTIBALL - 1;
  inPlay(s, SAUCER.x, SAUCER.y - 40, 0, 260);
  for (let t = 0; t < 3 && !s.multiball; t += DT) stepPinball(s, idle, DT);
  Object.assign(s.balls[0], { x: 150, y: 250, vx: 420, vy: 0 });
  Object.assign(s.balls[1], { x: 230, y: 250, vx: -420, vy: 0 });
  Object.assign(s.balls[2], { x: 194, y: 120, vx: 0, vy: -100 });
  let separated = false;
  for (let t = 0; t < 0.6; t += DT) {
    stepPinball(s, idle, DT);
    const [a, b] = s.balls;
    assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= 20, 'bolas não se sobrepõem');
    if (a.vx < -80 && b.vx > 80) separated = true;
  }
  assert.ok(separated, 'trocaram o momento no choque frontal');
});

test('missão NEON completa, paga recompensa e avança pra próxima', () => {
  const s = createPinball();
  assert.equal(missionInfo(s).def.id, 'neon');
  for (const r of s.rollovers) {
    inPlay(s, r.x, r.y - 26, 0, 320);
    run(s, 0.25);
  }
  assert.equal(s.stats.missionsCompleted, 1);
  assert.equal(missionInfo(s).def.id, 'alvos', 'avançou pra missão dos alvos');
  // letras (4x150) + bônus NEON 500 + patamar de combo + missão 1000x2
  assert.ok(s.score >= 4 * 150 + 500 + 2000, `recompensa entrou: ${s.score}`);
  assert.ok(s.events.some(e => e.type === 'missao'));
});

test('missão da rampa conta o progresso e completa na segunda subida', () => {
  const s = createPinball();
  s.missionIndex = 2; // rampa 2x
  s.missionBase = { ramp: 0, captures: 0, bumpers: 0 };
  inPlay(s, 296, 472, 0, -760);
  run(s, 1.4);
  assert.equal(missionInfo(s).progress, 1, 'uma rampa contada');
  assert.equal(s.stats.missionsCompleted, 0);
  inPlay(s, 296, 472, 0, -760);
  run(s, 0.4);
  assert.equal(s.stats.missionsCompleted, 1, 'segunda rampa fechou a missão');
  assert.equal(missionInfo(s).def.id, 'nucleo');
});

test('combo x5 paga bônus de patamar além dos acertos', () => {
  const s = createPinball();
  for (let i = 0; i < 5; i++) {
    const b = s.bumpers[2];
    b.cooldown = 0;
    inPlay(s, b.x, b.y - 60, 0, 500);
    run(s, 0.22);
  }
  assert.equal(s.combo, 5);
  // 100+125+150+175+200 dos acertos + 250 do patamar x5
  assert.equal(s.score, 1000);
  assert.equal(s.stats.maxCombo, 5);
});

test('skill shot: soltar na zona dourada e contornar o arco paga bônus', () => {
  const s = createPinball();
  run(s, 0.9, { left: false, right: false, launch: true }); // força ~0,78
  assert.ok(s.power >= 0.68 && s.power <= 0.88, `na zona: ${s.power}`);
  stepPinball(s, idle, DT);
  run(s, 2.5);
  assert.equal(s.stats.skillShots, 1);
  assert.ok(s.score >= 1000, `bônus do skill shot: ${s.score}`);
  assert.ok(s.events.some(e => e.type === 'skillshot'));
});

test('lançamento com força total não é skill shot', () => {
  const s = createPinball();
  launch(s, 1.3);
  run(s, 2.5);
  assert.equal(s.stats.skillShots, 0);
});

test('ball save devolve a bola drenada logo após o lançamento, uma vez', () => {
  const s = createPinball();
  launch(s, 1.2);
  inPlay(s, 194, 700, 0, 600); // drena direto, dentro da janela do save
  run(s, 0.5);
  assert.equal(s.ballsLeft, 3, 'não perdeu a bola');
  assert.equal(s.phase, 'lancador', 'voltou pro lançador');
  assert.ok(s.events.some(e => e.type === 'ballsave'));
  // relança e drena de novo: sem segundo save nesta bola
  launch(s, 1.2);
  inPlay(s, 194, 700, 0, 600);
  run(s, 0.5);
  assert.equal(s.ballsLeft, 2, 'segundo dreno perde a bola');
});

test('empurrão desloca a bola, avisa e o excesso causa TILT', () => {
  const s = createPinball();
  inPlay(s, 194, 180, 0, 0);
  stepPinball(s, { ...idle, nudgeRight: true }, DT);
  assert.ok(s.ball.vx > 150, `empurrou pra direita: vx=${s.ball.vx}`);
  assert.ok(s.tiltMeter > 0 && !s.tilted);
  assert.ok(s.shake > 0, 'mesa tremeu');
  let warned = false;
  for (let i = 0; i < 4 && !s.tilted; i++) {
    inPlay(s, 194, 180, 0, 0);
    stepPinball(s, { ...idle, nudgeRight: true }, DT);
    if (s.events.some(e => e.type === 'aviso')) warned = true;
    run(s, 0.45); // espera o cooldown do empurrão
  }
  assert.ok(warned, 'avisou antes do TILT');
  assert.ok(s.tilted, 'empurrões seguidos causaram TILT');
  assert.equal(s.stats.tilts, 1);
  // em TILT as palhetas morrem e não pontua
  stepPinball(s, { left: true, right: true, launch: false }, DT);
  assert.ok(!s.flippers[0].pressed && !s.flippers[1].pressed, 'palhetas mortas');
  const before = s.score;
  const bumper = s.bumpers[2];
  bumper.cooldown = 0;
  inPlay(s, bumper.x, bumper.y - 60, 0, 500);
  run(s, 0.3);
  assert.equal(s.score, before, 'sem pontos durante o TILT');
  // drenar limpa o TILT pra próxima bola
  inPlay(s, 194, 700, 0, 600);
  run(s, 0.5);
  assert.ok(!s.tilted && s.tiltMeter === 0, 'TILT limpo na bola seguinte');
  assert.equal(s.ballsLeft, 2);
});

test('segurada: bola assentada na palheta levantada fica presa (cradle)', () => {
  const s = createPinball();
  inPlay(s, 154, 638, 0, 0); // sobre a palheta esquerda
  run(s, 1.6, { left: true, right: false, launch: false });
  assert.equal(s.ballsLeft, 3, 'não drenou');
  assert.ok(Math.hypot(s.ball.vx, s.ball.vy) < 60,
    `bola assentada: v=${Math.hypot(s.ball.vx, s.ball.vy)}`);
  assert.ok(s.ball.x > 120 && s.ball.x < 185 && s.ball.y > 615,
    `presa no vão da palheta: (${s.ball.x}, ${s.ball.y})`);
});

test('eventos são emitidos e a fila tem teto', () => {
  const s = createPinball();
  stepPinball(s, { left: true, right: false, launch: false }, DT);
  assert.ok(s.events.some(e => e.type === 'flipper'), 'palheta emite evento');
  for (let i = 0; i < 40; i++) {
    const b = s.bumpers[i % 3];
    b.cooldown = 0;
    inPlay(s, b.x, b.y - 60, 0, 500);
    run(s, 0.22);
    s.comboTimer = 0; s.combo = 0;
  }
  assert.ok(s.events.length <= 64, `fila com teto: ${s.events.length}`);
});

test('portão do canal: orbit desvia pra mesa em vez de voltar pro lançador', () => {
  const s = createPinball();
  inPlay(s, 388, 140, 0, 320); // caindo pelo canal, como num orbit
  let enteredTable = false;
  // janela curta: depois disso a bola pode drenar e a próxima é servida
  // no lançador, o que não tem nada a ver com o portão
  for (let t = 0; t < 1.5; t += DT) {
    stepPinball(s, idle, DT);
    if (s.ball.x < 360 && s.ball.y > 200) enteredTable = true;
  }
  assert.ok(enteredTable, 'bola desviada pra mesa');
  assert.notEqual(s.phase, 'lancador', 'não assentou no lançador pra relançar');
});

test('skill shot vale só no primeiro lançamento de cada bola', () => {
  const s = createPinball();
  run(s, 0.9, { left: false, right: false, launch: true });
  stepPinball(s, idle, DT);
  run(s, 2.5);
  assert.equal(s.stats.skillShots, 1);
  // bola volta e assenta no canal: relançar na zona não paga de novo
  inPlay(s, 388, 660, 0, 0);
  run(s, 0.3);
  assert.equal(s.phase, 'lancador');
  run(s, 0.9, { left: false, right: false, launch: true });
  stepPinball(s, idle, DT);
  run(s, 2.5);
  assert.equal(s.stats.skillShots, 1, 'sem farm de skill shot');
});

test('letras NEON e travas do Núcleo persistem entre bolas', () => {
  const s = createPinball();
  s.rollovers[0].lit = true;
  s.rollovers[1].lit = true;
  s.locks = 2;
  s.multiplier = 3;
  inPlay(s, 194, 700, 0, 600);
  run(s, 0.5);
  assert.equal(s.ballsLeft, 2);
  assert.ok(s.rollovers[0].lit && s.rollovers[1].lit, 'letras mantidas');
  assert.equal(s.locks, 2, 'travas mantidas rumo ao multiball');
  assert.equal(s.multiplier, 1, 'multiplicador zera a cada bola');
});

test('mini-bumper pontua 75, chuta a bola e conta pra missão dos bumpers', () => {
  const s = createPinball();
  const mini = s.miniBumpers[0];
  inPlay(s, mini.x, mini.y - 48, 0, 460);
  for (let t = 0; t < 0.5 && s.score === 0; t += DT) stepPinball(s, idle, DT);
  assert.equal(s.score, 75);
  assert.equal(s.stats.miniHits, 1);
  assert.equal(s.stats.bumperHits, 1);
  assert.ok(Math.hypot(s.ball.vx, s.ball.vy) > 280, 'saiu chutada');
  assert.ok(s.events.some(e => e.type === 'minibumper'));
});

test('banco de drops: derrubar os 3 paga bônus, completa a missão e levanta de novo', () => {
  const s = createPinball();
  s.missionIndex = MISSIONS.findIndex(m => m.id === 'drops');
  for (const drop of s.dropTargets) {
    inPlay(s, drop.x, drop.y - 40, 0, 420);
    run(s, 0.25);
    assert.ok(drop.down, 'alvo caiu');
  }
  assert.equal(s.stats.dropHits, 3);
  assert.equal(s.stats.dropBanks, 1);
  // 3x200 dos alvos + 1000 do banco (+ bônus de combo no caminho)
  assert.ok(s.score >= 1600, `banco pagou: ${s.score}`);
  assert.equal(s.stats.missionsCompleted, 1, 'missão do banco completa');
  assert.ok(s.events.some(e => e.type === 'drops'));
  // estaciona a bola e espera o banco levantar sozinho
  s.phase = 'lancador';
  s.ball.mode = 'lancador';
  s.ball.x = 388; s.ball.y = 667; s.ball.vx = 0; s.ball.vy = 0;
  run(s, 1.8);
  assert.ok(s.dropTargets.every(d => !d.down), 'banco levantou de novo');
  assert.equal(s.ballsLeft, 3, 'sem perder bola no caminho');
});

test('drop derrubado deixa a bola passar por cima rumo ao Núcleo', () => {
  const s = createPinball();
  const center = s.dropTargets[1];
  center.down = true;
  inPlay(s, center.x, center.y - 46, 0, 300);
  let captured = false;
  for (let t = 0; t < 1.6; t += DT) {
    stepPinball(s, idle, DT);
    if (s.ball.mode === 'captura') captured = true;
  }
  assert.ok(captured, 'passou pelo vão do banco e caiu no Núcleo');
  assert.equal(s.locks, 1);
});

test('banco derrubado no multiball paga jackpot', () => {
  const s = createPinball();
  s.locks = LOCKS_FOR_MULTIBALL - 1;
  inPlay(s, SAUCER.x, SAUCER.y - 40, 0, 260);
  for (let t = 0; t < 3 && !s.multiball; t += DT) stepPinball(s, idle, DT);
  assert.ok(s.multiball);
  s.dropTargets[0].down = true;
  s.dropTargets[2].down = true;
  const before = s.score;
  const center = s.dropTargets[1];
  inPlay(s, center.x, center.y - 40, 0, 420);
  run(s, 0.3);
  assert.equal(s.stats.jackpots, 1, 'banco no multiball é jackpot');
  assert.ok(s.score - before >= 2500, `jackpot entrou: ${s.score - before}`);
});

test('spinner: passagem rápida gira várias vezes e pontua por giro', () => {
  const s = createPinball();
  inPlay(s, s.spinner.x, s.spinner.y - 44, 0, 900);
  run(s, 0.3);
  assert.ok(s.stats.spinnerSpins >= 4, `giros: ${s.stats.spinnerSpins}`);
  assert.ok(s.score >= 25 * s.stats.spinnerSpins, `pontos por giro: ${s.score}`);
  assert.ok(Math.abs(s.spinner.angVel) > 1, 'lâmina girando');
  assert.ok(s.events.some(e => e.type === 'spinner'));
});

test('spinner não dispara com a bola subindo pelo canal do lançador', () => {
  const s = createPinball();
  launch(s, 1.3);
  run(s, 0.8);
  assert.equal(s.stats.spinnerSpins, 0, 'canal fica fora do spinner');
});

test('missão do spinner completa com giros acumulados', () => {
  const s = createPinball();
  s.missionIndex = MISSIONS.findIndex(m => m.id === 'spinner');
  s.missionBase = { ramp: 0, captures: 0, bumpers: 0, drops: 0, spins: 0 };
  for (let i = 0; i < 5 && s.stats.missionsCompleted === 0; i++) {
    s.spinner.cooldown = 0;
    inPlay(s, s.spinner.x, s.spinner.y - 44, 0, 1080);
    run(s, 0.25);
  }
  assert.ok(s.stats.spinnerSpins >= 15, `giros acumulados: ${s.stats.spinnerSpins}`);
  assert.equal(s.stats.missionsCompleted, 1);
});

test('pistas laterais: acender as duas paga bônus e apaga as lâmpadas', () => {
  const s = createPinball();
  for (const lane of s.lanes) {
    inPlay(s, lane.x, lane.y - 60, 0, 420);
    run(s, 0.3);
  }
  assert.equal(s.stats.laneHits, 2);
  assert.equal(s.stats.laneBonuses, 1);
  assert.ok(s.lanes.every(l => !l.lit), 'lâmpadas apagaram pro próximo ciclo');
  // 100 + 125 (combo) + 500 do bônus, no mínimo
  assert.ok(s.score >= 700, `pistas pagaram: ${s.score}`);
  assert.ok(s.events.some(e => e.type === 'lane'));
});

test('mesas: Galáxia e Ouro têm letras e layout próprios; inválida cai na Neon', () => {
  assert.deepEqual(PINBALL_TABLES.map(t => t.id), ['neon', 'galaxia', 'ouro']);
  const galaxia = createPinball('galaxia');
  assert.equal(galaxia.table.id, 'galaxia');
  assert.equal(galaxia.rollovers.map(r => r.letter).join(''), 'STAR');
  assert.equal(missionInfo(galaxia).def.title, 'Acenda S·T·A·R');
  const ouro = createPinball('ouro');
  assert.equal(ouro.rollovers.map(r => r.letter).join(''), 'OURO');
  const neon = createPinball();
  assert.notDeepEqual(
    galaxia.bumpers.map(b => [b.x, b.y]),
    neon.bumpers.map(b => [b.x, b.y]),
    'bumpers mudam de lugar na Galáxia',
  );
  assert.notDeepEqual(
    ouro.dropTargets.map(d => [d.x, d.y]),
    neon.dropTargets.map(d => [d.x, d.y]),
    'banco muda de desenho no Ouro',
  );
  assert.equal(createPinball('inexistente').table.id, 'neon');
  assert.equal(createPinball(null).table.id, 'neon');
  assert.equal(pinballTable(undefined).id, 'neon');
  for (const table of PINBALL_TABLES) {
    const s = createPinball(table.id);
    assert.equal(s.miniBumpers.length, 2, `${table.id}: mini-bumpers`);
    assert.equal(s.dropTargets.length, 3, `${table.id}: banco`);
    assert.equal(s.lanes.length, 2, `${table.id}: pistas`);
    assert.equal(s.rollovers.length, 4, `${table.id}: letras`);
  }
});

test('Galáxia: acender S·T·A·R sobe o multiplicador igual à Neon', () => {
  const s = createPinball('galaxia');
  for (const r of s.rollovers) {
    inPlay(s, r.x, r.y - 26, 0, 320);
    run(s, 0.25);
  }
  assert.equal(s.multiplier, 2);
  assert.equal(s.stats.missionsCompleted, 1, 'missão das letras completa');
});

test('simulação com piloto na Galáxia e no Ouro: sem travar nem sair da mesa', () => {
  for (const id of ['galaxia', 'ouro']) {
    const s = createPinball(id);
    let charge = 0;
    for (let t = 0; t < 90 && !s.over; t += DT) {
      let input = idle;
      if (s.phase === 'lancador') {
        charge += DT;
        input = { left: false, right: false, launch: charge < 1.0 };
        if (charge >= 1.0) charge = 0;
      } else {
        charge = 0;
        const near = s.ball.y > 600 && s.ball.vy > 60;
        input = {
          left: near && s.ball.x < 200,
          right: near && s.ball.x >= 188,
          launch: false,
        };
      }
      stepPinball(s, input, DT);
      assert.ok(Number.isFinite(s.ball.x) && Number.isFinite(s.ball.y), `${id}: física finita`);
      assert.ok(s.ball.x > -16 && s.ball.x < PIN_W + 16, `${id}: x na mesa ${s.ball.x}`);
      assert.ok(s.ball.y > -16 && s.ball.y < PIN_H + 40, `${id}: y na mesa ${s.ball.y}`);
    }
    assert.ok(s.score > 0, `${id}: piloto pontuou ${s.score}`);
  }
});
