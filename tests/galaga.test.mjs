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

test('entrada varia entre partidas e repete com a mesma semente', () => {
  const signature = (seed) => createGalaga(seeded(seed)).enemies
    .map(e => `${e.species}:${e.delay.toFixed(2)}:${e.speedFactor.toFixed(2)}:`
      + e.waypoints.map(w => `${Math.round(w.x)},${Math.round(w.y)}`).join('|'))
    .join(';');
  assert.equal(signature(11), signature(11), 'mesma semente, mesma onda');
  const sigs = new Set([1, 2, 3, 4, 5, 6].map(signature));
  assert.equal(sigs.size, 6, 'cada partida entra de um jeito');
  // balanço da formação também muda
  const sways = new Set([1, 2, 3, 4, 5, 6].map(seed => {
    const s = createGalaga(seeded(seed));
    return `${s.swayAmp.toFixed(1)}/${s.swayFreq.toFixed(2)}`;
  }));
  assert.ok(sways.size >= 5);
});

test('mergulhos não seguem trajetória nem alvo fixos', () => {
  const signatures = new Set();
  const divers = new Set();
  for (let seed = 1; seed <= 14; seed++) {
    const s = createGalaga(seeded(seed * 17));
    settle(s);
    s.beamTimer = 999;
    s.diveTimer = 0;
    s.playerX = 240;
    stepGalaga(s, idle, 1 / 60);
    const diver = s.enemies.find(e => e.state === 'mergulho');
    assert.ok(diver, 'alguém mergulhou');
    divers.add(`${diver.species}@${diver.slotX},${diver.slotY}`);
    signatures.add(diver.waypoints.map(w => `${Math.round(w.x)},${Math.round(w.y)}`).join('|'));
    // justiça: velocidade do mergulho dentro de faixa desviável
    assert.ok(diver.speed > 200 && diver.speed < 340, `velocidade justa: ${diver.speed}`);
    // e o mergulho sempre desce fundo, sem ficar preso no topo
    assert.ok(Math.max(...diver.waypoints.map(w => w.y)) > 500);
  }
  assert.ok(signatures.size >= 12, `trajetórias variadas: ${signatures.size}/14`);
  assert.ok(divers.size >= 6, `quem mergulha varia: ${divers.size}`);
});

test('física do jogador: inércia leve, parada suave e arrastar sem oscilar', () => {
  const s = createGalaga(seeded());
  settle(s);
  s.diveTimer = 999; s.beamTimer = 999;
  s.invulnTimer = 999; s.bullets = [];
  s.playerX = 240; s.playerVx = 0;
  stepGalaga(s, { move: 1, fire: false, targetX: null }, 1 / 60);
  const vxAfterTap = s.playerVx;
  assert.ok(vxAfterTap > 20 && vxAfterTap < 120, `acelera sem tranco: ${vxAfterTap}`);
  for (let t = 0; t < 0.5; t += 1 / 60) stepGalaga(s, { move: 1, fire: false, targetX: null }, 1 / 60);
  assert.ok(s.playerVx > 320, 'ganha velocidade segurando');
  const vxBeforeRelease = s.playerVx;
  stepGalaga(s, idle, 1 / 60);
  assert.ok(s.playerVx < vxBeforeRelease && s.playerVx > vxBeforeRelease * 0.6,
    'soltar desliza, não trava de repente');
  for (let t = 0; t < 1; t += 1 / 60) stepGalaga(s, idle, 1 / 60);
  assert.ok(Math.abs(s.playerVx) < 20, 'para suave');

  // arrastar: persegue o alvo e assenta sem passar voando
  s.playerX = 80; s.playerVx = 0;
  let maxX = 0;
  for (let t = 0; t < 2; t += 1 / 60) {
    stepGalaga(s, { move: 0, fire: false, targetX: 380 }, 1 / 60);
    maxX = Math.max(maxX, s.playerX);
  }
  assert.ok(Math.abs(s.playerX - 380) < 6, `assentou no alvo: ${s.playerX}`);
  assert.ok(maxX < 410, `sem oscilação exagerada: pico ${maxX}`);
});

test('várias sementes: simulação longa justa, sem sair do campo nem travar', () => {
  for (const seed of [3, 21, 77, 123, 2024]) {
    const s = createGalaga(seeded(seed));
    let maxEnemyBullets = 0;
    for (let t = 0; t < 75 && !s.over; t += 1 / 60) {
      const dodge = s.bullets.some(b => b.from === 'enemy'
        && Math.abs(b.x - s.playerX) < 30 && b.y > PLAYER_Y - 150);
      stepGalaga(s, {
        move: 0,
        fire: true,
        targetX: dodge ? (s.playerX < GAL_W / 2 ? GAL_W - 34 : 34) : 120 + 240 * (0.5 + 0.5 * Math.sin(t * 0.7 + seed)),
      }, 1 / 60);
      maxEnemyBullets = Math.max(maxEnemyBullets, s.bullets.filter(b => b.from === 'enemy').length);
      for (const e of s.enemies) {
        if (e.state === 'morto' || e.state === 'espera') continue;
        assert.ok(Number.isFinite(e.x) && Number.isFinite(e.y) && Number.isFinite(e.curSpeed));
        assert.ok(e.x > -150 && e.x < GAL_W + 150 && e.y > -170 && e.y < 770,
          `semente ${seed}: inimigo fora do campo ${e.x},${e.y} ${e.state}`);
      }
      for (const b of s.bullets.filter(b => b.from === 'enemy')) {
        assert.ok(Math.hypot(b.vx, b.vy) < 340, 'bala inimiga em velocidade desviável');
      }
    }
    assert.ok(maxEnemyBullets <= 3 + s.stage + 1, 'teto de balas inimigas respeitado');
  }
});
