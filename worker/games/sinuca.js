// Sinuca (bola 8) online — tacadas alternadas, x sai.
// Regras e simplificações: as mesmas do solo (src/games/sinucaEngine.ts):
// sem chamada de caçapa, sem regra de tabela, sem 3 faltas; 8 na saída
// volta ao ponto; bola na mão coloca em qualquer lugar da mesa.
//
// LIMITE ANTI-TRAPAÇA (honesto e declarado): a física roda no cliente de
// quem taca (reaproveita o motor solo) e ele envia o RESULTADO da tacada
// {type:'tacada', balls, pocketed, firstContact, cuePocketed, foul?}.
// O servidor NÃO ressimula a tacada; ele confere plausibilidade e
// coerência antes de aceitar:
// - conjunto de bolas consistente: só somem as encaçapadas declaradas
//   (e a branca, se falta declarada); nenhuma bola nasce/ressuscita;
// - posições finitas, dentro da mesa, fora da boca das caçapas e sem
//   sobreposição grosseira entre bolas;
// - no máximo 5 bolas encaçapadas numa tacada;
// - a falta é DERIVADA no servidor dos eventos declarados (branca na
//   caçapa, nenhum contato, primeiro contato fora do grupo) — declarar
//   "sem falta" não apaga falta derivável, e falta autodeclarada vale;
// - resultado coerente com as regras: grupo definido pela primeira bola
//   encaçapada sem falta fora da saída, continua só quem encaçapa do
//   próprio grupo (mesa aberta: qualquer uma menos a 8), falta passa a
//   vez com bola na mão, 8 cedo ou com falta perde, 8 no fim sem falta
//   vence.
// O que isso NÃO pega: cliente modificado que reposiciona bolas dentro
// do plausível ou mente o primeiro contato. É o preço declarado de
// rodar a física no cliente; ressimular no servidor fica para depois.
// Coordenadas: área de jogo 1000×500, raio da bola 14 (igual ao solo).

const TABLE_W = 1000;
const TABLE_H = 500;
const BALL_R = 14;
const POCKETS = [
  { x: 0, y: 0 }, { x: TABLE_W / 2, y: 0 }, { x: TABLE_W, y: 0 },
  { x: 0, y: TABLE_H }, { x: TABLE_W / 2, y: TABLE_H }, { x: TABLE_W, y: TABLE_H },
];
const MAX_POCKETED_PER_SHOT = 5;
const SIDES = ['x', 'o'];
const other = (side) => (side === 'x' ? 'o' : 'x');
const bad = (msg, status = 400) => Object.assign(new Error(msg), { status });
const groupOf = (id) => (id >= 1 && id <= 7 ? 'solids' : id >= 9 && id <= 15 ? 'stripes' : null);
const GROUP_LABEL = { solids: 'lisas', stripes: 'listradas' };
// Triângulo clássico do solo: 8 no centro, cantos um liso e um listrado.
const RACK = [1, 11, 2, 3, 8, 12, 13, 4, 14, 5, 6, 15, 7, 10, 9];
const clone = (state) => JSON.parse(JSON.stringify(state));

function rackBalls() {
  const balls = [{ id: 0, x: TABLE_W * 0.25, y: TABLE_H / 2, active: true }];
  const apexX = TABLE_W * 0.72;
  const dx = (BALL_R * 2 + 0.6) * Math.cos(Math.PI / 6);
  const dy = BALL_R * 2 + 0.6;
  let i = 0;
  for (let row = 0; row < 5; row++) {
    for (let k = 0; k <= row; k++) {
      balls.push({
        id: RACK[i++],
        x: apexX + row * dx,
        y: TABLE_H / 2 + (k - row / 2) * dy,
        active: true,
      });
    }
  }
  return balls.sort((a, b) => a.id - b.id);
}

const remainingOf = (balls, group) =>
  balls.filter((b) => b.active && groupOf(b.id) === group).length;
const clearedGroup = (balls, groups, side) =>
  groups[side] !== null && remainingOf(balls, groups[side]) === 0;

function legalTargets(balls, groups, side) {
  const active = balls.filter((b) => b.active && b.id !== 0).map((b) => b.id);
  const g = groups[side];
  if (!g) return active.filter((id) => id !== 8);
  const own = active.filter((id) => groupOf(id) === g);
  return own.length > 0 ? own : active.filter((id) => id === 8);
}

/** Confere o resultado declarado e devolve as peças normalizadas. */
function checkShot(state, move) {
  if (!Array.isArray(move.balls) || !Array.isArray(move.pocketed)) {
    throw bad('Tacada inválida: faltam as bolas finais ou as encaçapadas.');
  }
  const pocketed = move.pocketed;
  if (pocketed.length > MAX_POCKETED_PER_SHOT) {
    throw bad('Tacada implausível: bolas demais encaçapadas de uma vez.', 409);
  }
  const before = new Map(state.balls.filter((b) => b.active).map((b) => [b.id, b]));
  // Branca fora da mesa antes da tacada = bola na mão: ela entra na conta.
  if (state.ballInHand && !before.has(0)) {
    before.set(0, state.balls.find((b) => b.id === 0));
  }
  const cuePocketed = move.cuePocketed === true;

  const seen = new Set();
  const finalBalls = [];
  for (const b of move.balls) {
    if (!b || !Number.isInteger(b.id) || b.id < 0 || b.id > 15
      || !Number.isFinite(b.x) || !Number.isFinite(b.y)) {
      throw bad('Tacada inválida: posição de bola malformada.');
    }
    if (seen.has(b.id)) throw bad('Tacada implausível: bola repetida na mesa.', 409);
    seen.add(b.id);
    if (!before.has(b.id)) {
      throw bad('Tacada implausível: bola que não estava na mesa.', 409);
    }
    if (b.x < 0 || b.x > TABLE_W || b.y < 0 || b.y > TABLE_H) {
      throw bad('Tacada implausível: bola fora da mesa.', 409);
    }
    if (POCKETS.some((p) => Math.hypot(p.x - b.x, p.y - b.y) < 20)) {
      throw bad('Tacada implausível: bola parada dentro da caçapa.', 409);
    }
    finalBalls.push({ id: b.id, x: b.x, y: b.y, active: true });
  }
  for (let i = 0; i < finalBalls.length; i++) {
    for (let j = i + 1; j < finalBalls.length; j++) {
      const a = finalBalls[i]; const c = finalBalls[j];
      if (Math.hypot(a.x - c.x, a.y - c.y) < BALL_R * 2 - 8) {
        throw bad('Tacada implausível: bolas sobrepostas na mesa.', 409);
      }
    }
  }

  const pocketedSeen = new Set();
  for (const id of pocketed) {
    if (!Number.isInteger(id) || id < 1 || id > 15) {
      throw bad('Tacada inválida: bola encaçapada malformada.');
    }
    if (pocketedSeen.has(id) || seen.has(id)) {
      throw bad('Tacada implausível: bola encaçapada e na mesa ao mesmo tempo.', 409);
    }
    if (!before.has(id)) {
      throw bad('Tacada implausível: encaçapou bola que não estava na mesa.', 409);
    }
    pocketedSeen.add(id);
  }

  // Branca: presente na mesa, ou falta declarada com ela na caçapa.
  if (cuePocketed && seen.has(0)) {
    throw bad('Tacada implausível: branca na caçapa e na mesa ao mesmo tempo.', 409);
  }
  if (!cuePocketed && !seen.has(0)) {
    throw bad('Tacada implausível: a branca sumiu sem falta declarada.', 409);
  }
  // Nenhuma outra bola some sem ser declarada encaçapada.
  for (const id of before.keys()) {
    if (id === 0) continue;
    if (!seen.has(id) && !pocketedSeen.has(id)) {
      throw bad('Tacada implausível: bola sumiu sem ser declarada encaçapada.', 409);
    }
  }

  const firstContact = move.firstContact ?? null;
  if (firstContact !== null
    && (!Number.isInteger(firstContact) || firstContact < 1 || firstContact > 15
      || !before.has(firstContact))) {
    throw bad('Tacada inválida: primeiro contato malformado.');
  }
  return { finalBalls, pocketed: [...pocketed], cuePocketed, firstContact };
}

/** Ponto livre para repor a 8 da saída (ponto do triângulo ou vizinhança). */
function respotEight(balls) {
  const baseX = TABLE_W * 0.72 + 2 * ((BALL_R * 2 + 0.6) * Math.cos(Math.PI / 6));
  const baseY = TABLE_H / 2;
  for (const [ox, oy] of [[0, 0], [0, -32], [0, 32], [-32, 0], [32, 0], [0, -64], [0, 64], [-64, 0]]) {
    const x = baseX + ox; const y = baseY + oy;
    if (x < BALL_R || x > TABLE_W - BALL_R || y < BALL_R || y > TABLE_H - BALL_R) continue;
    if (balls.every((b) => !b.active || b.id === 8
      || Math.hypot(b.x - x, b.y - y) >= BALL_R * 2 + 1)) return { x, y };
  }
  return { x: baseX, y: baseY };
}

export const game = {
  id: 'sinuca',

  initialState() {
    return {
      balls: rackBalls(),
      groups: { x: null, o: null },
      turnSide: 'x',
      ballInHand: false,
      breakShot: true,
      shots: 0,
      over: false,
      message: 'Saída de quem convidou: mire no triângulo e solte a tacada.',
      lastShot: null,
    };
  },

  applyMove(state, side, move) {
    if (!SIDES.includes(side)) throw bad('Lado inválido.');
    if (!move || move.type !== 'tacada') throw bad('Jogada inválida: use tacada.');
    if (state.over) throw bad('A partida já terminou.', 409);
    if (state.turnSide !== side) throw bad('Não é a sua vez de tacar.', 409);

    const { finalBalls, pocketed, cuePocketed, firstContact } = checkShot(state, move);
    const s = clone(state);
    const foe = other(side);
    const wasBreak = s.breakShot;
    const clearedBefore = clearedGroup(s.balls, s.groups, side);
    const targetsBefore = legalTargets(s.balls, s.groups, side);

    // Monta a mesa final: declaradas ativas, encaçapadas fora, branca
    // fora se caiu. Bolas já fora antes seguem fora, na última posição.
    const finalById = new Map(finalBalls.map((b) => [b.id, b]));
    s.balls = s.balls.map((b) => finalById.get(b.id)
      ?? { ...b, active: false });
    s.shots += 1;
    s.breakShot = false;

    let pocketedNow = [...pocketed];
    const eightDown = pocketedNow.includes(8);
    if (eightDown && wasBreak) {
      // Simplificação do solo: 8 na saída volta ao ponto e o jogo segue.
      const spot = respotEight(s.balls);
      const eight = s.balls.find((b) => b.id === 8);
      eight.x = spot.x; eight.y = spot.y; eight.active = true;
      pocketedNow = pocketedNow.filter((id) => id !== 8);
    }

    // Falta derivada no servidor dos eventos declarados.
    let foul = null;
    if (cuePocketed) foul = 'branca na caçapa';
    else if (firstContact === null) foul = 'nenhum contato';
    else if (!wasBreak && !targetsBefore.includes(firstContact)) {
      foul = 'primeiro contato na bola errada';
    }
    if (!foul && typeof move.foul === 'string' && move.foul) foul = move.foul;

    s.lastShot = { by: side, pocketed: pocketedNow, foul };

    if (eightDown && !wasBreak) {
      const legal = clearedBefore && !foul && firstContact === 8;
      s.over = true;
      s.ballInHand = false;
      s.turnSide = legal ? side : foe;
      s.message = legal
        ? 'Bola 8 encaçapada: fim de partida!'
        : `Bola 8 derrubada ${clearedBefore ? 'com falta' : 'antes da hora'}: fim de partida.`;
      return {
        state: s, finished: true,
        winnerSide: legal ? side : foe, result: 'win', nextTurn: s.turnSide,
      };
    }

    // Definição de grupo: mesa aberta, fora da saída, sem falta.
    let assigned = null;
    if (!s.groups[side] && !wasBreak && !foul) {
      const first = pocketedNow.find((id) => groupOf(id) !== null);
      if (first !== undefined) {
        assigned = groupOf(first);
        s.groups[side] = assigned;
        s.groups[foe] = assigned === 'solids' ? 'stripes' : 'solids';
      }
    }

    const myGroup = s.groups[side];
    const pocketedOwn = myGroup
      ? pocketedNow.some((id) => groupOf(id) === myGroup)
      : pocketedNow.some((id) => id !== 8);
    const keepTurn = !foul && pocketedOwn;

    if (foul) {
      s.turnSide = foe;
      s.ballInHand = true;
      const cue = s.balls.find((b) => b.id === 0);
      cue.active = false;
      s.message = `Falta (${foul}). Bola na mão de quem taca agora.`;
    } else if (keepTurn) {
      s.turnSide = side;
      s.ballInHand = false;
      s.message = assigned
        ? `Grupo definido: ${GROUP_LABEL[assigned]}. Continua na mesa.`
        : wasBreak
          ? 'Encaçapou na saída e continua — mesa ainda aberta.'
          : 'Encaçapou e continua na mesa.';
    } else {
      s.turnSide = foe;
      s.ballInHand = false;
      s.message = assigned
        ? `Grupo definido: ${GROUP_LABEL[assigned]}. Troca a vez.`
        : 'Troca a vez.';
    }
    if (!s.over && s.groups[s.turnSide] && clearedGroup(s.balls, s.groups, s.turnSide)) {
      s.message += ' Grupo limpo: agora é a bola 8.';
    }
    return {
      state: s, finished: false, winnerSide: null, result: null,
      nextTurn: s.turnSide,
    };
  },

  view(state, side) {
    const seat = (p) => ({
      group: state.groups[p],
      remaining: state.groups[p] ? remainingOf(state.balls, state.groups[p]) : null,
      onEight: clearedGroup(state.balls, state.groups, p),
    });
    return {
      balls: state.balls.map((b) => ({ ...b })),
      groups: { ...state.groups },
      players: { x: seat('x'), o: seat('o') },
      turnSide: state.turnSide,
      mySide: side,
      ballInHand: state.ballInHand,
      breakShot: state.breakShot,
      shots: state.shots,
      over: state.over,
      message: state.message,
      lastShot: state.lastShot ? clone(state.lastShot) : null,
    };
  },
};
