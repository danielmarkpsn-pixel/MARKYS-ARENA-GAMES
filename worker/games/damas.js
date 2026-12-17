// Damas online (regras brasileiras, 8x8) — validação só no servidor.
// Porte em JS puro de src/games/damasEngine.ts: captura obrigatória e pela
// maior quantidade de peças, captura pra frente e pra trás, dama voadora,
// promoção só ao terminar o turno na última casa (promove e encerra a vez,
// mesmo que a casa final abra nova captura como dama).
//
// Lados: 'x' = peças claras (fileiras de baixo, r=5..7, anda pra r menor) e
// abre a partida; 'o' = peças escuras (r=0..2). Tabuleiro plano de 64 casas,
// índice r*8+c, r=0 no topo: null | 'x' | 'X' (dama) | 'o' | 'O' (dama).
// Jogada do cliente é só a intenção: {from:{r,c}, path:[{r,c}, ...]} com a
// sequência COMPLETA (captura em cadeia vai inteira num lance só). O servidor
// confere contra os lances legais; qualquer desvio é recusado.
//
// Empate (regra declarada): 40 lances seguidos só de damas, sem captura e sem
// lance de peça comum, encerram em empate. Sem peça ou sem lance legal, perde.

const DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const inside = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;
const other = (side) => (side === 'x' ? 'o' : 'x');
const sideOfPiece = (piece) => (piece ? piece.toLowerCase() : null);
const isKing = (piece) => piece === 'X' || piece === 'O';
const DRAW_KING_ONLY_MOVES = 40;

function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}

function initialBoard() {
  const board = Array(64).fill(null);
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    if ((r + c) % 2 !== 1) continue;
    if (r < 3) board[r * 8 + c] = 'o';
    if (r > 4) board[r * 8 + c] = 'x';
  }
  return board;
}

// Estado gravado é do servidor, mas nunca confiar cegamente: só aceita o
// formato conhecido, o resto vira casa vazia / valor padrão.
function sanitizeBoard(board) {
  if (!Array.isArray(board) || board.length !== 64) return initialBoard();
  return board.map((cell) => (cell === 'x' || cell === 'X' || cell === 'o' || cell === 'O' ? cell : null));
}
function sanitizeState(state) {
  const s = state && typeof state === 'object' ? state : {};
  return {
    board: sanitizeBoard(s.board),
    turn: s.turn === 'o' ? 'o' : 'x',
    lastMove: s.lastMove && typeof s.lastMove === 'object' ? s.lastMove : null,
    capturedBy: {
      x: Number.isInteger(s.capturedBy?.x) ? s.capturedBy.x : 0,
      o: Number.isInteger(s.capturedBy?.o) ? s.capturedBy.o : 0,
    },
    kingOnlyMoves: Number.isInteger(s.kingOnlyMoves) ? s.kingOnlyMoves : 0,
    over: s.over && typeof s.over === 'object' ? s.over : null,
  };
}

// Sequências de captura a partir de uma peça. Regra brasileira: as peças
// capturadas só saem do tabuleiro no fim do lance completo — durante a
// sequência elas continuam ocupando a casa, bloqueiam as diagonais e não
// podem ser capturadas duas vezes (só a casa de origem fica vazia).
function captureSequences(board, r, c, piece, captured, path, out, from) {
  const capturedKeys = new Set(captured.map((p) => p.r * 8 + p.c));
  const cellAt = (rr, cc) => (rr === from.r && cc === from.c ? null : board[rr * 8 + cc]);
  const capturable = (rr, cc) => {
    const cell = cellAt(rr, cc);
    return !!cell && sideOfPiece(cell) !== sideOfPiece(piece) && !capturedKeys.has(rr * 8 + cc);
  };
  let extended = false;
  for (const [dr, dc] of DIRS) {
    if (!isKing(piece)) {
      const mr = r + dr, mc = c + dc, lr = r + 2 * dr, lc = c + 2 * dc;
      if (!inside(lr, lc)) continue;
      if (!capturable(mr, mc) || cellAt(lr, lc)) continue;
      extended = true;
      captureSequences(board, lr, lc, piece, [...captured, { r: mr, c: mc }], [...path, { r: lr, c: lc }], out, from);
    } else {
      // Dama voadora: desliza até a primeira peça da diagonal (capturada ainda
      // no tabuleiro também bloqueia) e pousa em qualquer casa livre além dela.
      let rr = r + dr, cc = c + dc;
      while (inside(rr, cc) && !cellAt(rr, cc)) { rr += dr; cc += dc; }
      if (!inside(rr, cc) || !capturable(rr, cc)) continue;
      let lr = rr + dr, lc = cc + dc;
      while (inside(lr, lc) && !cellAt(lr, lc)) {
        extended = true;
        captureSequences(board, lr, lc, piece, [...captured, { r: rr, c: cc }], [...path, { r: lr, c: lc }], out, from);
        lr += dr; lc += dc;
      }
    }
  }
  if (!extended && captured.length > 0) out.push({ from, path, captured });
}

// Todos os lances de um lado, separados: capturas (sem filtrar a máxima) e
// lances quietos. legalMoves aplica a obrigação + maior quantidade.
function allMoves(board, side) {
  const captures = [];
  const quiet = [];
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    const piece = board[r * 8 + c];
    if (!piece || sideOfPiece(piece) !== side) continue;
    captureSequences(board, r, c, piece, [], [], captures, { r, c });
    if (!isKing(piece)) {
      const forward = side === 'x' ? -1 : 1;
      for (const dc of [-1, 1]) {
        const nr = r + forward, nc = c + dc;
        if (inside(nr, nc) && !board[nr * 8 + nc]) {
          quiet.push({ from: { r, c }, path: [{ r: nr, c: nc }], captured: [] });
        }
      }
    } else {
      for (const [dr, dc] of DIRS) {
        let nr = r + dr, nc = c + dc;
        while (inside(nr, nc) && !board[nr * 8 + nc]) {
          quiet.push({ from: { r, c }, path: [{ r: nr, c: nc }], captured: [] });
          nr += dr; nc += dc;
        }
      }
    }
  }
  return { captures, quiet };
}

function legalMoves(board, side) {
  const { captures, quiet } = allMoves(board, side);
  if (captures.length === 0) return quiet;
  const max = Math.max(...captures.map((m) => m.captured.length));
  return captures.filter((m) => m.captured.length === max);
}

function applyToBoard(board, move) {
  const next = [...board];
  const piece = next[move.from.r * 8 + move.from.c];
  next[move.from.r * 8 + move.from.c] = null;
  for (const cap of move.captured) next[cap.r * 8 + cap.c] = null;
  const end = move.path[move.path.length - 1];
  const promotes = !isKing(piece)
    && ((sideOfPiece(piece) === 'x' && end.r === 0) || (sideOfPiece(piece) === 'o' && end.r === 7));
  next[end.r * 8 + end.c] = promotes ? piece.toUpperCase() : piece;
  return { board: next, promoted: promotes };
}

const isPos = (p) => p && Number.isInteger(p.r) && Number.isInteger(p.c) && inside(p.r, p.c);
const sameMove = (a, from, path) =>
  a.from.r === from.r && a.from.c === from.c
  && a.path.length === path.length
  && a.path.every((p, i) => p.r === path[i].r && p.c === path[i].c);

export const game = {
  id: 'damas',

  initialState() {
    return {
      board: initialBoard(),
      turn: 'x',
      lastMove: null,
      capturedBy: { x: 0, o: 0 },
      kingOnlyMoves: 0,
      over: null,
    };
  },

  applyMove(state, side, move) {
    const s = sanitizeState(state);
    if (s.over) fail(409, 'A partida já terminou.');
    if (side !== 'x' && side !== 'o') fail(400, 'Jogada inválida.');
    if (s.turn !== side) fail(409, 'Não é sua vez de jogar.');
    if (!move || typeof move !== 'object' || !isPos(move.from)
      || !Array.isArray(move.path) || move.path.length === 0 || move.path.length > 32
      || !move.path.every(isPos)) {
      fail(400, 'Jogada inválida.');
    }
    const { from, path } = move;
    const piece = s.board[from.r * 8 + from.c];
    if (!piece || sideOfPiece(piece) !== side) fail(400, 'Essa peça não é sua.');

    const { captures, quiet } = allMoves(s.board, side);
    const maxCapture = captures.length ? Math.max(...captures.map((m) => m.captured.length)) : 0;
    const chosen = captures.find((m) => sameMove(m, from, path) && m.captured.length === maxCapture)
      ?? (maxCapture === 0 ? quiet.find((m) => sameMove(m, from, path)) : undefined);
    if (!chosen) {
      if (captures.some((m) => sameMove(m, from, path))) {
        fail(400, 'Captura obrigatória pela maior quantidade de peças.');
      }
      if (captures.some((m) => m.from.r === from.r && m.from.c === from.c
        && path.length < m.path.length
        && path.every((p, i) => p.r === m.path[i].r && p.c === m.path[i].c))) {
        fail(400, 'Complete a captura: a sequência precisa ir até o fim.');
      }
      if (maxCapture > 0 && quiet.some((m) => sameMove(m, from, path))) {
        fail(400, 'Captura obrigatória: você precisa capturar.');
      }
      fail(400, 'Jogada inválida.');
    }

    const { board, promoted } = applyToBoard(s.board, chosen);
    const capturedBy = { ...s.capturedBy, [side]: s.capturedBy[side] + chosen.captured.length };
    // Contador do empate: só avança em lance quieto de dama; captura ou lance
    // de peça comum (inclui promoção) zera.
    const kingOnlyMoves = chosen.captured.length === 0 && isKing(piece) ? s.kingOnlyMoves + 1 : 0;
    const nextTurn = other(side);
    const lastMove = {
      side,
      from: chosen.from,
      path: chosen.path,
      captured: chosen.captured,
      promoted,
    };
    const base = { board, turn: nextTurn, lastMove, capturedBy, kingOnlyMoves, over: null };

    if (legalMoves(board, nextTurn).length === 0) {
      const over = { winnerSide: side, reason: 'sem-lances' };
      return { state: { ...base, over }, finished: true, winnerSide: side, result: 'win', nextTurn };
    }
    if (kingOnlyMoves >= DRAW_KING_ONLY_MOVES) {
      const over = { winnerSide: null, reason: 'empate-damas' };
      return { state: { ...base, over }, finished: true, winnerSide: null, result: 'draw', nextTurn };
    }
    return { state: base, finished: false, winnerSide: null, result: null, nextTurn };
  },

  // Jogo aberto: os dois veem o mesmo. legalMoves é do jogador da vez (a UI
  // só destaca quando é a vez de quem está olhando).
  view(state) {
    const s = sanitizeState(state);
    const moves = s.over ? [] : legalMoves(s.board, s.turn);
    return {
      board: s.board,
      turn: s.turn,
      legalMoves: moves,
      mustCapture: moves.some((m) => m.captured.length > 0),
      capturedBy: s.capturedBy,
      remaining: {
        x: s.board.filter((p) => sideOfPiece(p) === 'x').length,
        o: s.board.filter((p) => sideOfPiece(p) === 'o').length,
      },
      lastMove: s.lastMove,
      kingOnlyMoves: s.kingOnlyMoves,
      drawAtKingOnlyMoves: DRAW_KING_ONLY_MOVES,
      over: s.over,
    };
  },
};
