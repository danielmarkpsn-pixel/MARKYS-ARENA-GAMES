// Batalha Naval online: posicionamento secreto simultâneo, depois tiros
// alternados com turno extra no acerto (igual ao solo,
// src/games/navalEngine.ts). Frota 5/4/3/3/2; navio pode encostar no
// outro, nunca sobrepor. Quem convidou ('x') atira primeiro.
//
// Informação oculta: a view de cada lado traz a PRÓPRIA frota, os tiros
// que recebeu e os tiros que deu (água/acerto) no tabuleiro inimigo.
// Do oponente só aparecem os navios que EU já afundei (todas as casas
// atingidas, então não é segredo) — posição de navio vivo dele nunca
// vaza, nem no fim da partida.
//
// simultaneous:true pelo posicionamento (os dois mandam fora de turno);
// na fase de tiros a vez real mora no estado (state.turn) e é validada
// aqui dentro. Acerto mantém a vez: nextTurn = mesmo lado.
const BOARD_SIZE = 10;
const FLEET = [
  { id: 'porta-avioes', name: 'Porta-aviões', size: 5 },
  { id: 'encouracado', name: 'Encouraçado', size: 4 },
  { id: 'cruzador', name: 'Cruzador', size: 3 },
  { id: 'submarino', name: 'Submarino', size: 3 },
  { id: 'destruidor', name: 'Destruidor', size: 2 },
];

const other = (side) => (side === 'x' ? 'o' : 'x');
const fail = (status, message) =>
  Object.assign(new Error(message), { status });

const cellsOf = (ship) => Array.from({ length: ship.size }, (_, i) => ({
  r: ship.r + (ship.orientation === 'v' ? i : 0),
  c: ship.c + (ship.orientation === 'h' ? i : 0),
}));
const isSunk = (ship, shots) =>
  cellsOf(ship).every((cell) => shots[`${cell.r},${cell.c}`] === 'hit');

// Frota vinda do cliente é só intenção: tamanho/nome vêm daqui, e cada
// navio é conferido (existe, uma vez só, dentro do tabuleiro, sem
// sobrepor). Encostar pode.
function validateFleet(rawShips) {
  if (!Array.isArray(rawShips) || rawShips.length !== FLEET.length) {
    throw fail(400, 'Posicione os 5 navios da frota.');
  }
  const seen = new Set();
  const occupied = new Set();
  const ships = [];
  for (const raw of rawShips) {
    const def = FLEET.find((d) => d.id === raw?.id);
    if (!def) throw fail(400, 'Navio desconhecido na frota.');
    if (seen.has(def.id)) throw fail(400, `${def.name} posicionado duas vezes.`);
    seen.add(def.id);
    if (!Number.isInteger(raw.r) || !Number.isInteger(raw.c)
      || (raw.orientation !== 'h' && raw.orientation !== 'v')) {
      throw fail(400, `Posição inválida do ${def.name}.`);
    }
    const ship = {
      id: def.id, name: def.name, size: def.size,
      r: raw.r, c: raw.c, orientation: raw.orientation,
    };
    for (const cell of cellsOf(ship)) {
      if (cell.r < 0 || cell.c < 0 || cell.r >= BOARD_SIZE || cell.c >= BOARD_SIZE) {
        throw fail(400, `${def.name} não cabe aí: sai do tabuleiro.`);
      }
      const k = `${cell.r},${cell.c}`;
      if (occupied.has(k)) throw fail(400, 'Navios sobrepostos não valem.');
      occupied.add(k);
    }
    ships.push(ship);
  }
  // Ordem fixa da frota, independente da ordem que o cliente mandou.
  return FLEET.map((def) => ships.find((s) => s.id === def.id));
}

const publicShip = (ship) => ({
  id: ship.id, name: ship.name, size: ship.size,
  r: ship.r, c: ship.c, orientation: ship.orientation,
});

export const game = {
  id: 'naval',
  simultaneous: true,

  initialState() {
    return {
      phase: 'placing',
      fleets: { x: null, o: null },
      // shots[side] = tiros QUE side deu no tabuleiro do oponente.
      shots: { x: {}, o: {} },
      turn: 'x',
      lastShot: null,
      outcome: null,
    };
  },

  // move: {type:'place', ships:[{id,r,c,orientation}]}
  //       {type:'shoot', r, c}
  applyMove(state, side, move) {
    if (side !== 'x' && side !== 'o') throw fail(400, 'Jogador inválido.');
    if (!move || typeof move !== 'object') throw fail(400, 'Jogada inválida.');

    if (move.type === 'place') {
      if (state.phase !== 'placing') throw fail(409, 'A batalha já começou.');
      if (state.fleets[side]) throw fail(409, 'Sua frota já está posicionada.');
      const ships = validateFleet(move.ships);
      const fleets = { ...state.fleets, [side]: ships };
      const ready = Boolean(fleets.x && fleets.o);
      const next = {
        ...state,
        fleets,
        phase: ready ? 'battle' : 'placing',
        turn: 'x', // quem convidou atira primeiro
      };
      return {
        state: next, finished: false, winnerSide: null, result: null, nextTurn: 'x',
      };
    }

    if (move.type === 'shoot') {
      if (state.phase === 'placing') {
        throw fail(409, 'Posicione a frota antes de atirar.');
      }
      if (state.phase !== 'battle') throw fail(409, 'A partida já terminou.');
      if (state.turn !== side) throw fail(409, 'Não é a sua vez de atirar.');
      const { r, c } = move;
      if (!Number.isInteger(r) || !Number.isInteger(c)
        || r < 0 || c < 0 || r >= BOARD_SIZE || c >= BOARD_SIZE) {
        throw fail(400, 'Coordenada inválida.');
      }
      const k = `${r},${c}`;
      if (state.shots[side][k]) throw fail(409, 'Você já atirou nessa casa.');

      const target = state.fleets[other(side)];
      const ship = target.find((s) =>
        cellsOf(s).some((cell) => cell.r === r && cell.c === c));
      const myShots = { ...state.shots[side], [k]: ship ? 'hit' : 'miss' };
      const shots = { ...state.shots, [side]: myShots };

      let result = ship ? 'hit' : 'miss';
      if (ship && isSunk(ship, myShots)) {
        result = target.every((s) => isSunk(s, myShots)) ? 'win' : 'sunk';
      }
      // Nome do navio só quando afunda: antes disso, o atirador não sabe
      // nem o tamanho do que acertou.
      const lastShot = {
        side, r, c, result,
        ...(result === 'sunk' || result === 'win' ? { shipName: ship.name } : {}),
      };

      if (result === 'win') {
        const next = {
          ...state, shots, lastShot,
          phase: 'finished', outcome: { winnerSide: side },
        };
        return {
          state: next, finished: true, winnerSide: side, result: 'win', nextTurn: side,
        };
      }
      // Acertou (inclusive afundar) joga de novo; água passa a vez.
      const turn = result === 'miss' ? other(side) : side;
      const next = { ...state, shots, lastShot, turn };
      return {
        state: next, finished: false, winnerSide: null, result: null, nextTurn: turn,
      };
    }

    throw fail(400, 'Jogada inválida.');
  },

  view(state, side) {
    const opp = other(side);
    const oppFleet = state.fleets[opp];
    return {
      phase: state.phase,
      turn: state.turn,
      iAmReady: Boolean(state.fleets[side]),
      opponentReady: Boolean(oppFleet),
      myFleet: state.fleets[side] ? state.fleets[side].map(publicShip) : null,
      // Meus tiros no inimigo (água/acerto) e tiros que recebi.
      myShots: { ...state.shots[side] },
      opponentShots: { ...state.shots[opp] },
      // Só os navios dele que eu já afundei: posição revelada pelo jogo.
      sunkByMe: oppFleet
        ? oppFleet.filter((s) => isSunk(s, state.shots[side])).map(publicShip)
        : [],
      lastShot: state.lastShot ? { ...state.lastShot } : null,
      outcome: state.outcome ? { ...state.outcome } : null,
    };
  },
};
