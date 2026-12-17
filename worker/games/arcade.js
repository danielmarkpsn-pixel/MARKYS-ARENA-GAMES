// MARKYS ARENA GAMES — duelo arcade sincronizado (Snake/Tetris/Galaga).
//
// Os dois jogam ao mesmo tempo, cada um no seu aparelho, com a MESMA
// semente sorteada no servidor (mesma sequência de comidas/peças/enxame
// enquanto o motor consumir o RNG do mesmo jeito). Largada sincronizada:
// os dois mandam {type:'pronto'} e o servidor agenda startsAt = agora+3s.
// Duração fixa por jogo; vence o maior placar, empate é possível.
//
// LIMITE ANTI-TRAPAÇA (honesto): o placar nasce no cliente — o servidor
// NÃO roda a simulação do arcade, então não tem como provar cada ponto.
// O que o servidor impõe de verdade:
//   - placar/fim só depois da largada (startsAt) e dentro da janela
//     startsAt + duração + folga;
//   - placar monotônico (nunca desce) e inteiro >= 0;
//   - teto de ritmo: placar <= burst + maxScorePerSecond * segundos de
//     jogo decorridos (a folga de rede não rende ponto extra);
//   - fim uma única vez por jogador; 'tempo' só perto do fim da duração;
//   - quem não reporta o fim fica com o último placar aceito e a partida
//     encerra por timeout (tick no GET da sala ou qualquer jogada tardia).
// Dentro desses tetos, um cliente adulterado ainda consegue inflar o
// placar até o limite plausível declarado por jogo. Fechar isso de vez
// exigiria replay/simulação no servidor — fora deste passo, declarado.

export const ARCADE_COUNTDOWN_MS = 3000; // contagem regressiva da largada
export const ARCADE_GRACE_MS = 15000; // folga de rede depois da duração
const TEMPO_EARLY_TOLERANCE_MS = 3000; // relógio do cliente x servidor

const fail = (status, message) =>
  Object.assign(new Error(message), { status });
const otherSide = (side) => (side === 'x' ? 'o' : 'x');
const nowOf = (ctx) => (Number.isFinite(ctx?.now) ? ctx.now : Date.now());
const randomOf = (ctx) =>
  (typeof ctx?.random === 'function' ? ctx.random : Math.random);

function cloneState(state, durationMs) {
  // Estado gravado pode vir de rodada antiga/corrompido: normaliza sem
  // confiar em nada além dos campos conhecidos do duelo.
  const s = state && typeof state === 'object' ? state : {};
  const pair = (value, fallback) => ({
    x: value && typeof value === 'object' && 'x' in value ? value.x : fallback,
    o: value && typeof value === 'object' && 'o' in value ? value.o : fallback,
  });
  return {
    seed: Number.isInteger(s.seed) ? s.seed >>> 0 : 0,
    ready: pair(s.ready, false),
    startsAt: Number.isFinite(s.startsAt) ? s.startsAt : null,
    durationMs,
    scores: pair(s.scores, 0),
    finishedBy: pair(s.finishedBy, null),
    finishedAt: pair(s.finishedAt, null),
    // 'resultado' (não 'result': essa chave é da sala, ver contrato).
    resultado: s.resultado === 'win' || s.resultado === 'draw' ? s.resultado : null,
    winnerSide: s.winnerSide === 'x' || s.winnerSide === 'o' ? s.winnerSide : null,
  };
}

function deadlineOf(state) {
  return state.startsAt === null ? null : state.startsAt + state.durationMs;
}

function finalize(state) {
  const { x, o } = state.scores;
  state.winnerSide = x === o ? null : x > o ? 'x' : 'o';
  state.resultado = x === o ? 'draw' : 'win';
  return {
    state,
    finished: true,
    winnerSide: state.winnerSide,
    result: state.resultado,
  };
}

// Timeout: passou startsAt + duração + folga e alguém não reportou o
// fim. Quem não reportou fica com o último placar aceito (finishedBy
// 'timeout'); quem já tinha terminado mantém o motivo dele.
function timeoutOutcome(state, now) {
  if (state.resultado || state.startsAt === null) return null;
  if (now <= deadlineOf(state) + ARCADE_GRACE_MS) return null;
  for (const side of ['x', 'o']) {
    if (!state.finishedBy[side]) {
      state.finishedBy[side] = 'timeout';
      state.finishedAt[side] = now;
    }
  }
  return finalize(state);
}

/**
 * Fábrica do duelo arcade. Cada jogo declara duração e teto de ritmo
 * plausível (pontos/segundo sustentados + burst de uma jogada grande).
 */
export function createArcadeGame({
  id, durationMs, maxScorePerSecond, burstPoints,
}) {
  // Teto de placar aceitável num instante: burst inicial + ritmo máximo
  // pelo tempo de jogo já decorrido (nunca além da duração).
  const scoreCapAt = (state, now) => {
    const elapsedMs = Math.min(
      Math.max(0, now - state.startsAt),
      state.durationMs,
    );
    return Math.floor(burstPoints + (maxScorePerSecond * elapsedMs) / 1000);
  };

  const validateScore = (state, side, score, now) => {
    if (!Number.isInteger(score) || score < 0) {
      throw fail(400, 'Placar inválido.');
    }
    if (score < state.scores[side]) {
      throw fail(409, 'O placar não pode diminuir.');
    }
    if (score > scoreCapAt(state, now)) {
      throw fail(400, 'Placar acima do ritmo possível neste jogo.');
    }
    return score;
  };

  return {
    id,
    simultaneous: true,
    durationMs,
    maxScorePerSecond,
    burstPoints,

    initialState(ctx) {
      return {
        // Semente sorteada no servidor: os dois clientes rodam o motor
        // solo com o mesmo RNG semeado.
        seed: Math.floor(randomOf(ctx)() * 0x100000000) >>> 0,
        ready: { x: false, o: false },
        startsAt: null,
        durationMs,
        scores: { x: 0, o: 0 },
        finishedBy: { x: null, o: null },
        finishedAt: { x: null, o: null },
        resultado: null,
        winnerSide: null,
      };
    },

    // Chamado pelo framework no GET da sala: encerra por timeout mesmo
    // sem nova jogada. Sem timeout, devolve null (nada a gravar).
    tick(state, ctx) {
      return timeoutOutcome(cloneState(state, durationMs), nowOf(ctx));
    },

    applyMove(rawState, side, move, ctx) {
      const now = nowOf(ctx);
      const state = cloneState(rawState, durationMs);
      if (state.resultado) throw fail(409, 'A partida já terminou.');
      if (side !== 'x' && side !== 'o') throw fail(400, 'Jogador inválido.');
      const type = move?.type;
      if (type !== 'pronto' && type !== 'placar' && type !== 'fim') {
        throw fail(400, 'Jogada inválida.');
      }

      // Jogada tardia qualquer também fecha a partida por timeout, com
      // os últimos placares aceitos (o placar tardio não entra).
      const timedOut = timeoutOutcome(state, now);
      if (timedOut) return timedOut;

      if (type === 'pronto') {
        if (state.startsAt !== null) {
          // Largada já agendada: pronto repetido é idempotente.
          return { state, finished: false, winnerSide: null, result: null };
        }
        state.ready[side] = true;
        if (state.ready.x && state.ready.o) {
          state.startsAt = now + ARCADE_COUNTDOWN_MS;
        }
        return { state, finished: false, winnerSide: null, result: null };
      }

      // placar / fim exigem largada acontecida.
      if (state.startsAt === null || now < state.startsAt) {
        throw fail(409, 'A largada ainda não aconteceu.');
      }
      if (state.finishedBy[side]) {
        throw fail(409, 'Você já encerrou sua partida.');
      }

      if (type === 'placar') {
        state.scores[side] = validateScore(state, side, move.score, now);
        return { state, finished: false, winnerSide: null, result: null };
      }

      // type === 'fim'
      const motivo = move.motivo;
      if (motivo !== 'morreu' && motivo !== 'tempo') {
        throw fail(400, 'Motivo de fim inválido.');
      }
      if (motivo === 'tempo'
        && now < deadlineOf(state) - TEMPO_EARLY_TOLERANCE_MS) {
        throw fail(409, 'O tempo ainda não acabou.');
      }
      state.scores[side] = validateScore(state, side, move.score, now);
      state.finishedBy[side] = motivo;
      state.finishedAt[side] = now;
      if (state.finishedBy[otherSide(side)]) return finalize(state);
      return { state, finished: false, winnerSide: null, result: null };
    },

    // Sem informação escondida: os dois veem semente, prontidão,
    // largada, placares e fins. É isso que alimenta o placar do
    // oponente ao vivo no polling da sala.
    view(state) {
      const s = cloneState(state, durationMs);
      return {
        seed: s.seed,
        ready: s.ready,
        startsAt: s.startsAt,
        durationMs: s.durationMs,
        scores: s.scores,
        finishedBy: s.finishedBy,
        resultado: s.resultado,
        winnerSide: s.winnerSide,
        maxScorePerSecond,
        burstPoints,
      };
    },
  };
}
