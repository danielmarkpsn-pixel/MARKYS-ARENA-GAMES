// Dominó online (2 jogadores, duplo-seis): monte sorteado no servidor,
// 7 pedras pra cada um, 14 dormem no monte. Abertura igual à do solo
// (src/games/dominoEngine.ts): maior carroça entre as mãos — sem carroça,
// maior soma (desempate pela maior ponta, depois por quem é 'x') — e a
// pedra de abertura já entra no centro da cadeia.
//
// Informação oculta: a view de cada lado traz só a própria mão, a
// QUANTIDADE de pedras do oponente e do monte, e a cadeia pública.
// Mão alheia e pedras do monte nunca saem daqui, nem no fim (só os
// totais de pontos da contagem, pra conferência).
//
// Turno: quem abre pode ser o 'o'; initialTurn diz ao framework de quem
// é a primeira vez e nextTurn mantém a vez certa (comprar não passa).
// Comprar do monte não passa a vez (nextTurn = mesmo lado).
const other = (side) => (side === 'x' ? 'o' : 'x');
const key = (t) => `${t.a}-${t.b}`;
const points = (t) => t.a + t.b;
const handPoints = (hand) => hand.reduce((sum, t) => sum + points(t), 0);
const isDouble = (t) => t.a === t.b;

const fail = (status, message) =>
  Object.assign(new Error(message), { status });

function allTiles() {
  const tiles = [];
  for (let a = 0; a <= 6; a++) for (let b = a; b <= 6; b++) tiles.push({ a, b });
  return tiles;
}

function endsOf(chain) {
  if (!chain.length) return null;
  return { left: chain[0].left, right: chain[chain.length - 1].right };
}

function legalPlays(state, side) {
  const ends = endsOf(state.chain);
  const plays = [];
  for (const tile of state.hands[side]) {
    if (!ends) { plays.push({ tile, end: 'right' }); continue; }
    if (tile.a === ends.left || tile.b === ends.left) plays.push({ tile, end: 'left' });
    if (tile.a === ends.right || tile.b === ends.right) plays.push({ tile, end: 'right' });
  }
  return plays;
}
const canPlay = (state, side) => legalPlays(state, side).length > 0;

function clone(state) {
  return {
    ...state,
    hands: { x: [...state.hands.x], o: [...state.hands.o] },
    boneyard: [...state.boneyard],
    chain: [...state.chain],
  };
}

// Travou: monte vazio e ninguém encaixa nas pontas. Menor contagem de
// pontos na mão vence; igual, empate.
function checkBlocked(state) {
  if (state.phase !== 'playing' || state.boneyard.length > 0) return state;
  if (canPlay(state, 'x') || canPlay(state, 'o')) return state;
  const totals = { x: handPoints(state.hands.x), o: handPoints(state.hands.o) };
  const winnerSide = totals.x === totals.o ? null : totals.x < totals.o ? 'x' : 'o';
  return {
    ...state,
    phase: 'finished',
    outcome: {
      winnerSide,
      reason: 'fechado',
      points: Math.abs(totals.x - totals.o),
      handPoints: totals,
    },
  };
}

function outcomeOf(state) {
  if (state.phase !== 'finished' || !state.outcome) {
    return { finished: false, winnerSide: null, result: null, nextTurn: state.turn };
  }
  return {
    finished: true,
    winnerSide: state.outcome.winnerSide,
    result: state.outcome.winnerSide ? 'win' : 'draw',
    nextTurn: state.turn,
  };
}

export const game = {
  id: 'domino',
  initialTurn: (state) => state.turn,

  initialState(ctx) {
    const random = typeof ctx?.random === 'function' ? ctx.random : Math.random;
    const deck = allTiles();
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    const hands = { x: deck.slice(0, 7), o: deck.slice(7, 14) };
    const boneyard = deck.slice(14);
    // Abertura: maior carroça; sem carroça, maior soma (mesma conta do solo).
    let best = null;
    for (const side of ['x', 'o']) {
      for (const tile of hands[side]) {
        const score = isDouble(tile) ? 1000 + tile.a * 10 : points(tile) * 10 + tile.b;
        if (!best || score > best.score) best = { side, tile, score };
      }
    }
    hands[best.side] = hands[best.side].filter((t) => key(t) !== key(best.tile));
    return {
      hands,
      boneyard,
      chain: [{ left: best.tile.a, right: best.tile.b, by: best.side }],
      opening: { side: best.side, tile: best.tile, byDouble: isDouble(best.tile) },
      turn: other(best.side),
      phase: 'playing',
      outcome: null,
      lastAction: { side: best.side, type: 'open', tile: best.tile },
    };
  },

  // move: {type:'play', tile:{a,b}, end:'left'|'right'}
  //       {type:'draw'} | {type:'pass'}
  applyMove(state, side, move) {
    if (side !== 'x' && side !== 'o') throw fail(400, 'Jogador inválido.');
    if (state.phase !== 'playing') throw fail(409, 'A partida já terminou.');
    if (state.turn !== side) throw fail(409, 'Não é a sua vez.');
    if (!move || typeof move !== 'object') throw fail(400, 'Jogada inválida.');

    if (move.type === 'draw') {
      if (canPlay(state, side)) {
        throw fail(409, 'Você tem pedra que encaixa: jogue em vez de comprar.');
      }
      if (state.boneyard.length === 0) {
        throw fail(409, 'O monte acabou: passe a vez.');
      }
      const next = clone(state);
      next.hands[side] = [...next.hands[side], next.boneyard.pop()];
      next.lastAction = { side, type: 'draw' };
      // Comprar não passa a vez: joga (ou compra de novo / passa) o mesmo.
      return { state: next, ...outcomeOf(next) };
    }

    if (move.type === 'pass') {
      if (canPlay(state, side)) {
        throw fail(409, 'Você tem pedra que encaixa: não pode passar.');
      }
      if (state.boneyard.length > 0) {
        throw fail(409, 'Com monte na mesa, compre antes de passar.');
      }
      let next = clone(state);
      next.turn = other(side);
      next.lastAction = { side, type: 'pass' };
      next = checkBlocked(next);
      return { state: next, ...outcomeOf(next) };
    }

    if (move.type === 'play') {
      const raw = move.tile;
      if (!raw || !Number.isInteger(raw.a) || !Number.isInteger(raw.b)
        || raw.a < 0 || raw.a > 6 || raw.b < 0 || raw.b > 6) {
        throw fail(400, 'Pedra inválida.');
      }
      if (move.end !== 'left' && move.end !== 'right') {
        throw fail(400, 'Ponta inválida.');
      }
      const tile = { a: Math.min(raw.a, raw.b), b: Math.max(raw.a, raw.b) };
      if (!state.hands[side].some((t) => key(t) === key(tile))) {
        throw fail(409, 'Essa pedra não está na sua mão.');
      }
      const legal = legalPlays(state, side)
        .some((p) => key(p.tile) === key(tile) && p.end === move.end);
      if (!legal) throw fail(409, 'Essa pedra não encaixa nessa ponta.');

      const next = clone(state);
      next.hands[side] = next.hands[side].filter((t) => key(t) !== key(tile));
      const ends = endsOf(next.chain);
      if (!ends) {
        next.chain = [{ left: tile.a, right: tile.b, by: side }];
      } else if (move.end === 'left') {
        const far = tile.a === ends.left ? tile.b : tile.a;
        next.chain = [{ left: far, right: ends.left, by: side }, ...next.chain];
      } else {
        const far = tile.a === ends.right ? tile.b : tile.a;
        next.chain = [...next.chain, { left: ends.right, right: far, by: side }];
      }
      next.lastAction = { side, type: 'play', tile, end: move.end };

      if (next.hands[side].length === 0) {
        // Bateu: pontos são os que sobraram na mão do oponente.
        const totals = { x: handPoints(next.hands.x), o: handPoints(next.hands.o) };
        next.phase = 'finished';
        next.outcome = {
          winnerSide: side,
          reason: 'batida',
          points: totals[other(side)],
          handPoints: totals,
        };
        return { state: next, ...outcomeOf(next) };
      }
      next.turn = other(side);
      const checked = checkBlocked(next);
      return { state: checked, ...outcomeOf(checked) };
    }

    throw fail(400, 'Jogada inválida.');
  },

  view(state, side) {
    const opp = other(side);
    return {
      phase: state.phase,
      turn: state.turn,
      myHand: state.hands[side].map((t) => ({ a: t.a, b: t.b })),
      opponentCount: state.hands[opp].length,
      boneyardCount: state.boneyard.length,
      chain: state.chain.map((p) => ({ left: p.left, right: p.right, by: p.by })),
      ends: endsOf(state.chain),
      opening: state.opening
        ? { side: state.opening.side, tile: { ...state.opening.tile }, byDouble: state.opening.byDouble }
        : null,
      lastAction: state.lastAction ? { ...state.lastAction } : null,
      outcome: state.outcome ? { ...state.outcome, handPoints: { ...state.outcome.handPoints } } : null,
    };
  },
};
