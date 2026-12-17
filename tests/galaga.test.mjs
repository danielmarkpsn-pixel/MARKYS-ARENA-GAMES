// Testes do motor do Galaga: entrada em enxame, mergulho, colisão,
// raio trator/resgate/nave dupla, vidas/fase e simulação longa.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  GAL_W, PLAYER_Y, aliveCount, createGalaga, stepGalaga,
} from '../src/games/galagaEngine.ts';

function seeded(seed = 42) {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const idle = { move: 0, fire: false, targetX: null };
function run(s, seconds, input = idle) {
  for (let t = 0; t < seconds && !s.over; t += 1 / 60) stepGalaga(s, input, 1 / 60);
}
function settle(s) {
  // roda até todos entrarem na formação (sem atirar, jogador no canto)
  s.playerX = 24;
  for (let t = 0; t < 40; t += 1 / 60) {
    s.invulnTimer = 1;
    stepGalaga(s, idle, 1 / 60);
    if (s.enemies.every(e => e.state === 'formacao' || e.state === 'morto')) break;
  }
}

test('formação clássica: 4 chefões, 16 borboletas, 20 abelhas', () => {
  const s = createGalaga(seeded());
  assert.equal(s.enemies.length, 40);
  assert.equal(s.enemies.filter(e => e.species === 'chefao').length, 4);
  assert.equal(s.enemies.filter(e => e.species === 'borboleta').length, 16);
  assert.equal(s.enemies.filter(e => e.species === 'abelha').length, 20);
  assert.ok(s.enemies.filter(e => e.species === 'chefao').every(e => e.hp === 2));
});

test('enxames entram por curvas e assentam na formação', () => {
  const s = createGalaga(seeded());
  run(s, 1.2);
  assert.ok(s.enemies.some(e => e.state === 'entrando'), 'alguém voando na entrada');
  settle(s);
  assert.ok(s.enemies.every(e => e.state === 'formacao'));
  for (const e of s.enemies) {
    assert.ok(Math.abs(e.x - e.slotX) < 40 && Math.abs(e.y - e.slotY) < 12);
  }
});

test('mergulho: inimigo descola, desce atirando e volta à formação', () => {
  const s = createGalaga(seeded(7));
  settle(s);
  s.diveTimer = 0;
  s.beamTimer = 999;
  let sawDive = false;
  let sawDeep = false;
  let sawEnemyBullet = false;
  for (let t = 0; t < 25; t += 1 / 60) {
    s.playerX = 24; // fora do caminho
    s.invulnTimer = 1;
    stepGalaga(s, idle, 1 / 60);
    if (s.enemies.some(e => e.state === 'mergulho')) sawDive = true;
    if (s.enemies.some(e => e.state === 'mergulho' && e.y > 420)) sawDeep = true;
    if (s.bullets.some(b => b.from === 'enemy')) sawEnemyBullet = true;
    s.diveTimer = 999; // um mergulho só para observar o retorno
  }
  assert.ok(sawDive && sawDeep, 'mergulhou fundo');
  assert.ok(sawEnemyBullet, 'atirou no mergulho');
  assert.ok(s.enemies.every(e => e.state === 'formacao' || e.state === 'morto'), 'voltou');
});

test('tiro acerta e pontua mais em mergulho que em formação', () => {
  const s = createGalaga(seeded());
  settle(s);
  const bee = s.enemies.find(e => e.species === 'abelha');
  for (const e of s.enemies) if (e !== bee && e.slotX < 400) e.state = 'morto';
  s.playerX = bee.x;
  s.invulnTimer = 5;
  const before = s.score;
  for (let t = 0; t < 4 && bee.state !== 'morto'; t += 1 / 60) {
    s.playerX = bee.x;
    stepGalaga(s, { move: 0, fire: true, targetX: null }, 1 / 60);
  }
  assert.equal(bee.state, 'morto');
  assert.equal(s.score - before, 50);

  const s2 = createGalaga(seeded());
  settle(s2);
  const diver = s2.enemies.find(e => e.species === 'abelha');
  diver.state = 'mergulho';
  diver.x = s2.playerX; diver.y = PLAYER_Y - 130; diver.angle = Math.PI / 2;
  diver.waypoints = [{ x: s2.playerX, y: PLAYER_Y + 80 }];
  diver.wp = 0;
  s2.invulnTimer = 5;
  for (let t = 0; t < 3 && diver.state !== 'morto'; t += 1 / 60) {
    stepGalaga(s2, { move: 0, fire: true, targetX: null }, 1 / 60);
  }
  assert.equal(diver.state, 'morto');
  assert.equal(s2.score, 100);
});

test('chefão aguenta dois tiros', () => {
  const s = createGalaga(seeded());
  settle(s);
  const boss = s.enemies.find(e => e.species === 'chefao');
  for (const e of s.enemies) if (e !== boss && e.slotX < 400) e.state = 'morto';
  s.invulnTimer = 9;
  for (let t = 0; t < 8 && boss.state !== 'morto'; t += 1 / 60) {
    s.playerX = boss.x;
    stepGalaga(s, { move: 0, fire: true, targetX: null }, 1 / 60);
  }
  assert.equal(boss.state, 'morto');
  assert.equal(s.score, 150);
});

test('raio trator captura a nave e custa uma vida', () => {
  const s = createGalaga(seeded(3));
  settle(s);
  s.diveTimer = 999;
  s.beamTimer = 0;
  const livesBefore = s.lives;
  let sawBeam = false;
  for (let t = 0; t < 20; t += 1 / 60) {
    const boss = s.enemies.find(e => e.state === 'capturando');
    if (boss) {
      sawBeam = true;
      s.playerX = boss.hoverX; // fica sob o raio
    }
    stepGalaga(s, idle, 1 / 60);
    if (s.enemies.some(e => e.capturedShip)) break;
  }
  assert.ok(sawBeam, 'chefão desceu com o raio');
  assert.ok(s.enemies.some(e => e.capturedShip), 'nave capturada acoplada ao chefão');
  assert.equal(s.lives, livesBefore - 1);
});

test('resgate: derrubar o chefão em mergulho vira nave dupla', () => {
  const s = createGalaga(seeded(5));
  settle(s);
  const boss = s.enemies.find(e => e.species === 'chefao');
  boss.capturedShip = true;
  boss.hp = 1;
  boss.state = 'mergulho';
  boss.x = s.playerX; boss.y = PLAYER_Y - 160; boss.angle = Math.PI / 2;
  boss.waypoints = [{ x: s.playerX, y: PLAYER_Y + 90 }];
  boss.wp = 0;
  s.invulnTimer = 9;
  for (let t = 0; t < 6 && !s.dual; t += 1 / 60) {
    stepGalaga(s, { move: 0, fire: true, targetX: null }, 1 / 60);
  }
  assert.equal(boss.state, 'morto');
  assert.ok(s.dual, 'nave dupla acoplada');
  // nave dupla atira dos dois canhões
  s.bullets = [];
  s.fireCooldown = 0;
  stepGalaga(s, { move: 0, fire: true, targetX: null }, 1 / 60);
  assert.equal(s.bullets.filter(b => b.from === 'player').length, 2);
  // ser atingido em nave dupla perde uma nave, não uma vida
  const lives = s.lives;
  s.invulnTimer = 0;
  s.bullets.push({ x: s.playerX - 16, y: PLAYER_Y, vx: 0, vy: 200, from: 'enemy' });
  stepGalaga(s, idle, 1 / 60);
  assert.equal(s.dual, false);
  assert.equal(s.lives, lives);
});

test('chefão com nave capturada morto em formação destrói a nave', () => {
  const s = createGalaga(seeded());
  settle(s);
  const boss = s.enemies.find(e => e.species === 'chefao');
  boss.capturedShip = true;
  boss.hp = 1;
  for (const e of s.enemies) if (e !== boss && e.slotX < 400) e.state = 'morto';
  s.invulnTimer = 9;
  for (let t = 0; t < 8 && boss.state !== 'morto'; t += 1 / 60) {
    s.playerX = boss.x;
    stepGalaga(s, { move: 0, fire: true, targetX: null }, 1 / 60);
  }
  assert.equal(boss.state, 'morto');
  assert.equal(s.dual, false);
  assert.equal(s.rescue, null);
});

test('limpar a fase avança para a próxima, mais rápida', () => {
  const s = createGalaga(seeded());
  settle(s);
  for (const e of s.enemies) e.state = 'morto';
  run(s, 2.5);
  assert.equal(s.stage, 2);
  assert.equal(aliveCount(s), 40);
});

test('perder todas as vidas encerra o jogo', () => {
  const s = createGalaga(seeded());
  settle(s);
  s.lives = 1;
  s.invulnTimer = 0;
  s.bullets.push({ x: s.playerX, y: PLAYER_Y, vx: 0, vy: 200, from: 'enemy' });
  stepGalaga(s, idle, 1 / 60);
  assert.ok(s.over);
});

test('simulação de 3 minutos com piloto automático não trava nem sai do campo', () => {
  const s = createGalaga(seeded(99));
  for (let t = 0; t < 180 && !s.over; t += 1 / 60) {
    const target = s.enemies
      .filter(e => e.state !== 'morto' && e.state !== 'espera')
      .sort((a, b) => b.y - a.y)[0];
    const dodge = s.bullets.some(b => b.from === 'enemy'
      && Math.abs(b.x - s.playerX) < 26 && b.y > PLAYER_Y - 130);
    stepGalaga(s, {
      move: 0,
      fire: true,
      targetX: dodge ? (s.playerX < GAL_W / 2 ? GAL_W - 30 : 30) : (target ? target.x : GAL_W / 2),
    }, 1 / 60);
    for (const e of s.enemies) {
      if (e.state === 'morto' || e.state === 'espera') continue;
      assert.ok(Number.isFinite(e.x) && Number.isFinite(e.y));
      assert.ok(e.x > -140 && e.x < GAL_W + 140 && e.y > -160 && e.y < 760,
        `inimigo fora do campo: ${e.x},${e.y} ${e.state}`);
    }
  }
  assert.ok(s.score > 0, 'piloto pontuou');
});
