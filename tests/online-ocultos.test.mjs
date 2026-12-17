// Frente B — Dominó + Batalha Naval online (informação oculta).
// Importa os módulos worker/games/*.js direto: fluxo completo até o fim,
// compra/passe/tiro ilegal recusados, frota inválida recusada e prova de
// que a view de um lado não contém mão/frota do oponente.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game as domino } from '../worker/games/domino.js';
import { game as naval } from '../worker/games/naval.js';

// Random semeado determinístico (mulberry32) no lugar do ctx.random.
function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const ctx = (seed) => ({ now: 0, random: seeded(seed) });
const other = (side) => (side === 'x' ? 'o' : 'x');
const tileKey = (t) => `${t.a}-${t.b}`;
const handPoints = (hand) => hand.reduce((sum, t) => sum + t.a + t.b, 0);

function assertMoveFails(fn, status, pattern) {
  assert.throws(fn, (error) => {
    assert.equal(error.status, status, error.message);
    if (pattern) assert.match(error.message, pattern);
    return true;
  });
}

// ---------------------------------------------------------------- Dominó
test('dominó: distribuição 7/7/14, abertura pela maior carroça ou maior pedra', () => {
  const openers = new Set();
  for (let seed = 1; seed <= 200; seed++) {
    const state = domino.initialState(ctx(seed));
    openers.add(state.opening.side);
    assert.equal(state.boneyard.length, 14);
    assert.equal(state.chain.length, 1);
    assert.equal(state.hands[state.opening.side].length, 6); // abriu com uma
    assert.equal(state.hands[other(state.opening.side)].length, 7);
    assert.equal(state.turn, other(state.opening.side));
    // 28 pedras únicas no total.
    const all = [
      ...state.hands.x, ...state.hands.o, ...state.boneyard,
      { a: Math.min(state.chain[0].left, state.chain[0].right),
        b: Math.max(state.chain[0].left, state.chain[0].right) },
    ];
    assert.equal(new Set(all.map(tileKey)).size, 28);
    // Abertura é a melhor pedra das duas mãos (carroça > soma), igual ao solo.
    const score = (t) => (t.a === t.b ? 1000 + t.a * 10 : (t.a + t.b) * 10 + t.b);
    const original = {
      x: [...state.hands.x], o: [...state.hands.o],
    };
    original[state.opening.side].push(state.opening.tile);
    const best = Math.max(...original.x.map(score), ...original.o.map(score));
    assert.equal(score(state.opening.tile), best, `seed ${seed}`);
    assert.equal(state.opening.byDouble, state.opening.tile.a === state.opening.tile.b);
  }
  // Quem abre pode ser qualquer lado — por isso o turno mora no estado.
  assert.deepEqual([...openers].sort(), ['o', 'x']);
});

test('dominó: view não vaza mão do oponente nem pedras do monte', () => {
  const state = domino.initialState(ctx(42));
  for (const side of ['x', 'o']) {
    const view = domino.view(state, side);
    assert.deepEqual(view.myHand, state.hands[side]);
    assert.equal(view.opponentCount, state.hands[other(side)].length);
    assert.equal(view.boneyardCount, 14);
    assert.deepEqual(view.chain, state.chain);
    assert.deepEqual(view.ends, { left: state.chain[0].left, right: state.chain[0].right });
    const json = JSON.stringify(view);
    for (const hidden of [...state.hands[other(side)], ...state.boneyard]) {
      assert.ok(!json.includes(`"a":${hidden.a},"b":${hidden.b}`),
        `view de ${side} vazou a pedra ${tileKey(hidden)}`);
    }
  }
});

function dominoState(overrides = {}) {
  return {
    hands: { x: [{ a: 0, b: 1 }], o: [{ a: 0, b: 2 }] },
    boneyard: [{ a: 3, b: 4 }],
    chain: [{ left: 6, right: 6, by: 'x' }],
    opening: { side: 'x', tile: { a: 6, b: 6 }, byDouble: true },
    turn: 'x',
    phase: 'playing',
    outcome: null,
    lastAction: { side: 'x', type: 'open', tile: { a: 6, b: 6 } },
    ...overrides,
  };
}

test('dominó: comprar/passar só sem pedra que encaixa; fora da vez barrado', () => {
  // x tem 6-6 na mão e as pontas são 6·6: comprar e passar são ilegais.
  const hasPlay = dominoState({ hands: { x: [{ a: 6, b: 6 }], o: [{ a: 0, b: 2 }] } });
  assertMoveFails(() => domino.applyMove(hasPlay, 'x', { type: 'draw' }), 409, /encaixa/);
  assertMoveFails(() => domino.applyMove(hasPlay, 'x', { type: 'pass' }), 409, /encaixa/);
  // Fora da vez, nem jogada legal entra.
  assertMoveFails(
    () => domino.applyMove(hasPlay, 'o', { type: 'play', tile: { a: 0, b: 2 }, end: 'left' }),
    409, /sua vez/);

  // Sem pedra que encaixa e com monte: compra é legal e NÃO passa a vez.
  const stuck = dominoState();
  const drawn = domino.applyMove(stuck, 'x', { type: 'draw' });
  assert.equal(drawn.finished, false);
  assert.equal(drawn.nextTurn, 'x');
  assert.equal(drawn.state.turn, 'x');
  assert.equal(drawn.state.hands.x.length, 2);
  assert.equal(drawn.state.boneyard.length, 0);
  assert.deepEqual(drawn.state.hands.x[1], { a: 3, b: 4 }); // veio do monte
  // Passar com monte na mesa é ilegal.
  assertMoveFails(() => domino.applyMove(stuck, 'x', { type: 'pass' }), 409, /monte/);
  // Estado original intacto (applyMove não muta).
  assert.equal(stuck.hands.x.length, 1);
  assert.equal(stuck.boneyard.length, 1);
});

test('dominó: jogada validada — pedra fora da mão, ponta errada, lixo recusado', () => {
  const state = dominoState({
    hands: { x: [{ a: 5, b: 6 }, { a: 0, b: 1 }], o: [{ a: 0, b: 2 }] },
    chain: [{ left: 5, right: 6, by: 'o' }],
  });
  // Pedra que não está na mão (mesmo encaixando).
  assertMoveFails(
    () => domino.applyMove(state, 'x', { type: 'play', tile: { a: 6, b: 6 }, end: 'right' }),
    409, /sua mão/);
  // Pedra da mão na ponta errada (0-1 não encaixa em 5 nem em 6).
  assertMoveFails(
    () => domino.applyMove(state, 'x', { type: 'play', tile: { a: 0, b: 1 }, end: 'left' }),
    409, /não encaixa/);
  // Lixo: pedra fora do duplo-seis, ponta inventada, tipo inventado.
  assertMoveFails(
    () => domino.applyMove(state, 'x', { type: 'play', tile: { a: 7, b: 7 }, end: 'left' }), 400);
  assertMoveFails(
    () => domino.applyMove(state, 'x', { type: 'play', tile: { a: 5, b: 6 }, end: 'meio' }), 400);
  assertMoveFails(() => domino.applyMove(state, 'x', { type: 'roubar' }), 400);
  assertMoveFails(() => domino.applyMove(state, 'x', null), 400);
  // Jogada certa (ordem da pedra invertida é normalizada): ponta direita 6→5.
  const played = domino.applyMove(state, 'x', { type: 'play', tile: { a: 6, b: 5 }, end: 'right' });
  assert.deepEqual(played.state.chain.at(-1), { left: 6, right: 5, by: 'x' });
  assert.equal(played.nextTurn, 'o');
});

test('dominó: batida e fechado (menor contagem vence, empate possível)', () => {
  // Batida: x joga a última pedra; pontos = mão do oponente.
  const batida = domino.applyMove(dominoState({
    hands: { x: [{ a: 5, b: 6 }], o: [{ a: 3, b: 4 }, { a: 0, b: 2 }] },
    chain: [{ left: 5, right: 6, by: 'o' }],
    boneyard: [{ a: 1, b: 1 }],
  }), 'x', { type: 'play', tile: { a: 5, b: 6 }, end: 'right' });
  assert.equal(batida.finished, true);
  assert.equal(batida.winnerSide, 'x');
  assert.equal(batida.result, 'win');
  assert.equal(batida.state.outcome.reason, 'batida');
  assert.equal(batida.state.outcome.points, 9);
  assert.deepEqual(batida.state.outcome.handPoints, { x: 0, o: 9 });
  // Depois do fim, ninguém joga.
  assertMoveFails(() => domino.applyMove(batida.state, 'o', { type: 'draw' }), 409, /terminou/);

  // Fechado: monte vazio, ninguém tem 6; x passa e fecha. Menor mão vence.
  const fechado = domino.applyMove(dominoState({
    hands: { x: [{ a: 0, b: 1 }], o: [{ a: 2, b: 3 }] },
    boneyard: [],
  }), 'x', { type: 'pass' });
  assert.equal(fechado.finished, true);
  assert.equal(fechado.winnerSide, 'x');
  assert.equal(fechado.state.outcome.reason, 'fechado');
  assert.equal(fechado.state.outcome.points, 4);
  assert.deepEqual(fechado.state.outcome.handPoints, { x: 1, o: 5 });

  // Fechado empatado: contagens iguais, sem vencedor.
  const empate = domino.applyMove(dominoState({
    hands: { x: [{ a: 0, b: 5 }], o: [{ a: 1, b: 4 }] },
    boneyard: [],
  }), 'x', { type: 'pass' });
  assert.equal(empate.finished, true);
  assert.equal(empate.winnerSide, null);
  assert.equal(empate.result, 'draw');
  assert.equal(empate.state.outcome.points, 0);
});

test('dominó: partida completa até o fim, turno e view conferidos a cada passo', () => {
  for (const seed of [7, 123, 2026]) {
    let state = domino.initialState(ctx(seed));
    let steps = 0;
    while (state.phase === 'playing' && steps < 500) {
      steps++;
      const side = state.turn;
      const ends = { left: state.chain[0].left, right: state.chain.at(-1).right };
      const playable = state.hands[side].find((t) =>
        t.a === ends.left || t.b === ends.left || t.a === ends.right || t.b === ends.right);
      let move;
      if (playable) {
        const end = (playable.a === ends.left || playable.b === ends.left) ? 'left' : 'right';
        move = { type: 'play', tile: playable, end };
      } else if (state.boneyard.length > 0) move = { type: 'draw' };
      else move = { type: 'pass' };
      const out = domino.applyMove(state, side, move);
      state = out.state;
      if (!out.finished) assert.equal(out.nextTurn, state.turn);
      // A view do outro lado nunca mostra minha mão nem o monte.
      const oppView = JSON.stringify(domino.view(state, other(side)));
      for (const hidden of [...state.hands[side], ...state.boneyard]) {
        assert.ok(!oppView.includes(`"a":${hidden.a},"b":${hidden.b}`),
          `seed ${seed}: vazou ${tileKey(hidden)}`);
      }
    }
    assert.equal(state.phase, 'finished', `seed ${seed} não terminou`);
    const { outcome } = state;
    assert.deepEqual(outcome.handPoints,
      { x: handPoints(state.hands.x), o: handPoints(state.hands.o) });
    if (outcome.reason === 'batida') {
      assert.equal(state.hands[outcome.winnerSide].length, 0);
      assert.equal(outcome.points, outcome.handPoints[other(outcome.winnerSide)]);
    } else {
      assert.equal(state.boneyard.length, 0);
      if (outcome.winnerSide) {
        assert.ok(outcome.handPoints[outcome.winnerSide]
          < outcome.handPoints[other(outcome.winnerSide)]);
      } else {
        assert.equal(outcome.handPoints.x, outcome.handPoints.o);
      }
    }
  }
});

// ----------------------------------------------------------------- Naval
const FLEET_X = [ // encostados uns nos outros: pode
  { id: 'porta-avioes', r: 0, c: 0, orientation: 'h' },
  { id: 'encouracado', r: 1, c: 0, orientation: 'h' },
  { id: 'cruzador', r: 2, c: 0, orientation: 'h' },
  { id: 'submarino', r: 3, c: 0, orientation: 'h' },
  { id: 'destruidor', r: 4, c: 0, orientation: 'h' },
];
const FLEET_O = [
  { id: 'porta-avioes', r: 9, c: 5, orientation: 'h' },
  { id: 'encouracado', r: 5, c: 9, orientation: 'v' },
  { id: 'cruzador', r: 0, c: 9, orientation: 'v' },
  { id: 'submarino', r: 7, c: 0, orientation: 'h' },
  { id: 'destruidor', r: 5, c: 5, orientation: 'v' },
];

function navalBattle() {
  let state = naval.initialState(ctx(1));
  // Posicionamento simultâneo: 'o' pode mandar antes do 'x'.
  state = naval.applyMove(state, 'o', { type: 'place', ships: FLEET_O }).state;
  assert.equal(state.phase, 'placing');
  const out = naval.applyMove(state, 'x', { type: 'place', ships: FLEET_X });
  assert.equal(out.state.phase, 'battle');
  assert.equal(out.nextTurn, 'x'); // quem convidou atira primeiro
  return out.state;
}

test('naval: frota inválida recusada (sobrepor, fora, faltando, duplicada, lixo)', () => {
  const state = naval.initialState(ctx(1));
  const place = (ships) => () => naval.applyMove(state, 'x', { type: 'place', ships });
  // Sobrepostos.
  assertMoveFails(place(FLEET_X.map((s, i) => (i === 1 ? { ...s, r: 0 } : s))), 400, /sobrepostos/);
  // Sai do tabuleiro (porta-aviões de 5 em c=6 horizontal).
  assertMoveFails(place(FLEET_X.map((s, i) => (i === 0 ? { ...s, c: 6 } : s))), 400, /tabuleiro/);
  // Faltando navio / navio duplicado / desconhecido / orientação lixo / float.
  assertMoveFails(place(FLEET_X.slice(0, 4)), 400, /5 navios/);
  assertMoveFails(place([...FLEET_X.slice(0, 4), FLEET_X[0]]), 400, /duas vezes/);
  assertMoveFails(place(FLEET_X.map((s, i) => (i === 0 ? { ...s, id: 'iate' } : s))), 400, /desconhecido/);
  assertMoveFails(place(FLEET_X.map((s, i) => (i === 0 ? { ...s, orientation: 'diagonal' } : s))), 400);
  assertMoveFails(place(FLEET_X.map((s, i) => (i === 0 ? { ...s, r: 0.5 } : s))), 400);
  assertMoveFails(place('frota'), 400);
  // Tamanho forjado pelo cliente é ignorado: quem manda é o servidor.
  const forged = naval.applyMove(state, 'x', {
    type: 'place',
    ships: FLEET_X.map((s) => ({ ...s, size: 99, name: 'Invencível' })),
  }).state;
  assert.equal(forged.fleets.x.find((s) => s.id === 'destruidor').size, 2);
  assert.equal(forged.fleets.x.find((s) => s.id === 'destruidor').name, 'Destruidor');
  // Posicionar duas vezes não vale; atirar antes da batalha também não.
  assertMoveFails(
    () => naval.applyMove(forged, 'x', { type: 'place', ships: FLEET_X }), 409, /já está posicionada/);
  assertMoveFails(
    () => naval.applyMove(forged, 'x', { type: 'shoot', r: 0, c: 0 }), 409, /Posicione/);
});

test('naval: view não vaza frota do oponente; afundado é o que se revela', () => {
  const state = navalBattle();
  for (const side of ['x', 'o']) {
    const view = naval.view(state, side);
    assert.equal(view.iAmReady, true);
    assert.equal(view.opponentReady, true);
    assert.deepEqual(view.sunkByMe, []);
    assert.deepEqual(view.myShots, {});
    const mine = side === 'x' ? FLEET_X : FLEET_O;
    const theirs = side === 'x' ? FLEET_O : FLEET_X;
    assert.deepEqual(view.myFleet.map(({ id, r, c, orientation }) => ({ id, r, c, orientation })), mine);
    const json = JSON.stringify(view);
    for (const ship of theirs) {
      assert.ok(!json.includes(`"r":${ship.r},"c":${ship.c}`),
        `view de ${side} vazou posição do ${ship.id}`);
    }
  }
});

test('naval: acertou joga de novo, água passa, tiro repetido e fora da vez barrados', () => {
  let state = navalBattle();
  // Fora da vez: 'o' não abre.
  assertMoveFails(() => naval.applyMove(state, 'o', { type: 'shoot', r: 0, c: 0 }), 409, /sua vez/);
  // Coordenada lixo.
  assertMoveFails(() => naval.applyMove(state, 'x', { type: 'shoot', r: 10, c: 0 }), 400);
  assertMoveFails(() => naval.applyMove(state, 'x', { type: 'shoot', r: '0', c: 0 }), 400);

  // x acerta o destruidor de 'o' (5,5): continua a vez dele, sem revelar
  // qual navio foi (nome só quando afunda).
  let out = naval.applyMove(state, 'x', { type: 'shoot', r: 5, c: 5 });
  state = out.state;
  assert.equal(out.nextTurn, 'x');
  assert.equal(state.lastShot.result, 'hit');
  assert.equal(state.lastShot.shipName, undefined);
  // Tiro repetido na mesma casa: recusado.
  assertMoveFails(() => naval.applyMove(state, 'x', { type: 'shoot', r: 5, c: 5 }), 409, /já atirou/);

  // Segundo acerto afunda o destruidor: declarado, vez continua.
  out = naval.applyMove(state, 'x', { type: 'shoot', r: 6, c: 5 });
  state = out.state;
  assert.equal(out.nextTurn, 'x');
  assert.equal(state.lastShot.result, 'sunk');
  assert.equal(state.lastShot.shipName, 'Destruidor');
  // Agora sim a posição dele aparece na view de x — e só a dele.
  const viewX = naval.view(state, 'x');
  assert.deepEqual(viewX.sunkByMe.map((s) => s.id), ['destruidor']);
  const jsonX = JSON.stringify(viewX);
  for (const ship of FLEET_O.filter((s) => s.id !== 'destruidor')) {
    assert.ok(!jsonX.includes(`"r":${ship.r},"c":${ship.c}`),
      `vazou posição do ${ship.id} ainda vivo`);
  }
  // A view de 'o' mostra os tiros recebidos e a própria frota intacta.
  const viewO = naval.view(state, 'o');
  assert.deepEqual(viewO.opponentShots, { '5,5': 'hit', '6,5': 'hit' });
  assert.deepEqual(viewO.sunkByMe, []);

  // Água passa a vez.
  out = naval.applyMove(state, 'x', { type: 'shoot', r: 0, c: 5 });
  state = out.state;
  assert.equal(state.lastShot.result, 'miss');
  assert.equal(out.nextTurn, 'o');
  out = naval.applyMove(state, 'o', { type: 'shoot', r: 9, c: 9 }); // água em x
  assert.equal(out.nextTurn, 'x');
});

test('naval: partida completa até afundar a frota inteira', () => {
  let state = navalBattle();
  const sizes = { 'porta-avioes': 5, encouracado: 4, cruzador: 3, submarino: 3, destruidor: 2 };
  const cells = FLEET_O.flatMap((ship) =>
    Array.from({ length: sizes[ship.id] }, (_, i) => ({
      r: ship.r + (ship.orientation === 'v' ? i : 0),
      c: ship.c + (ship.orientation === 'h' ? i : 0),
    })));
  let out;
  for (const cell of cells) {
    out = naval.applyMove(state, 'x', { type: 'shoot', ...cell });
    state = out.state;
    if (!out.finished) assert.equal(out.nextTurn, 'x'); // só acerto: vez não passa
  }
  assert.equal(out.finished, true);
  assert.equal(out.winnerSide, 'x');
  assert.equal(out.result, 'win');
  assert.equal(state.phase, 'finished');
  assert.equal(state.lastShot.result, 'win');
  // View final de x: os 5 afundados revelados; a de 'o' não ganha a frota de x.
  assert.equal(naval.view(state, 'x').sunkByMe.length, 5);
  const jsonO = JSON.stringify(naval.view(state, 'o'));
  for (const ship of FLEET_X) {
    assert.ok(!jsonO.includes(`"r":${ship.r},"c":${ship.c}`),
      `view final de o vazou posição do ${ship.id} de x`);
  }
  // Depois do fim, ninguém atira nem reposiciona.
  assertMoveFails(() => naval.applyMove(state, 'o', { type: 'shoot', r: 0, c: 0 }), 409, /terminou/);
  assertMoveFails(() => naval.applyMove(state, 'o', { type: 'place', ships: FLEET_O }), 409);
});
