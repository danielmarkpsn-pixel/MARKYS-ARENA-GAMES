// Testes do motor do Space Invaders: formação, colisão, escudos, vidas,
// nave-mãe, ondas e simulação longa sem travar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  COLS, ROWS, PLAYER_Y, aliveCount, createInvaders, stepInterval, stepInvaders,
} from '../src/games/invadersEngine.ts';

const idle = { move: 0, fire: false };
function run(s, seconds, input = idle) {
  for (let t = 0; t < seconds; t += 1 / 60) stepInvaders(s, input, 1 / 60);
  return s;
}
function seeded(seed = 42) {
  let x = seed;
  return () => { x = (x * 1103515245 + 12345) % 2147483648; return x / 2147483648; };
}

test('formação completa e acelera conforme aliens caem', () => {
  const s = createInvaders(seeded());
  assert.equal(aliveCount(s), COLS * ROWS);
  const full = stepInterval(s);
  s.aliens.forEach((a, i) => { if (i % 2 === 0) a.alive = false; });
  assert.ok(stepInterval(s) < full);
  s.aliens.forEach(a => { a.alive = a.col === 0 && a.row === 0; });
  assert.ok(stepInterval(s) < 0.12);
});

test('formação marcha, desce na borda e inverte', () => {
  const s = createInvaders(seeded());
  const y0 = s.originY;
  run(s, 30);
  assert.ok(s.originY > y0, 'desceu');
  assert.ok(s.originX >= 0 && s.originX < 120, 'não saiu do campo');
});

test('tiro do jogador mata alien e pontua pela fileira', () => {
  const s = createInvaders(seeded());
  // mira na primeira coluna e atira até acertar a fileira de baixo (10 pts)
  s.playerX = s.originX + 13;
  run(s, 2, { move: 0, fire: true });
  assert.ok(s.score >= 10);
  assert.ok(aliveCount(s) < COLS * ROWS);
});

test('escudo absorve tiro e se desfaz', () => {
  const s = createInvaders(seeded());
  const before = s.shields[0].filter(Boolean).length;
  s.playerX = 52 + 33; // sob o primeiro escudo
  run(s, 1.5, { move: 0, fire: true });
  assert.ok(s.shields[0].filter(Boolean).length < before);
});

test('tiro alien tira vida e fim de jogo na última', () => {
  const s = createInvaders(seeded());
  s.lives = 1;
  s.bullets.push({ x: s.playerX, y: PLAYER_Y - 20, vy: 300, from: 'alien' });
  run(s, 0.5);
  assert.equal(s.lives, 0);
  assert.equal(s.over, true);
});

test('nave-mãe bônus pontua', () => {
  const s = createInvaders(seeded());
  s.mothership = { x: s.playerX, dir: 1 };
  s.bullets.push({ x: s.playerX, y: 70, vy: -460, from: 'player' });
  run(s, 0.3);
  assert.ok(s.score >= 50);
  assert.equal(s.mothership, null);
});

test('limpar a onda avança e repõe formação e escudos', () => {
  const s = createInvaders(seeded());
  s.aliens.forEach(a => { a.alive = false; });
  s.shields[0].fill(false);
  stepInvaders(s, idle, 1 / 60);
  assert.equal(s.wave, 2);
  assert.equal(aliveCount(s), COLS * ROWS);
  assert.ok(s.shields[0].some(Boolean));
});

test('aliens pousando encerram o jogo', () => {
  const s = createInvaders(seeded());
  s.originY = PLAYER_Y - 160;
  run(s, 20);
  assert.equal(s.over, true);
});

test('simulação longa com piloto automático não trava', () => {
  const s = createInvaders(seeded(7));
  for (let t = 0; t < 180 && !s.over; t += 1 / 60) {
    const target = s.aliens.find(a => a.alive);
    const targetX = target ? s.originX + target.col * 37 + 13 : null;
    stepInvaders(s, { move: 0, fire: true, targetX }, 1 / 60);
  }
  assert.ok(s.score > 0);
  assert.ok(s.lives >= 0 && s.lives <= 4);
});
