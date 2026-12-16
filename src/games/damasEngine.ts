// Motor de Damas (regras brasileiras, tabuleiro 8x8):
// captura obrigatória e pela maior quantidade de peças, captura para frente e
// para trás, dama voadora, promoção só ao terminar o turno na última casa.
export type Player = 'gold' | 'black';
export type Piece = { player: Player; king: boolean };
export type Cell = Piece | null;
export type Board = Cell[][];
export type Pos = { r: number; c: number };
export type Move = { from: Pos; path: Pos[]; captured: Pos[] };

const DIRS: Pos[] = [{ r: -1, c: -1 }, { r: -1, c: 1 }, { r: 1, c: -1 }, { r: 1, c: 1 }];
const inside = (r: number, c: number) => r >= 0 && r < 8 && c >= 0 && c < 8;
export const opponent = (p: Player): Player => (p === 'gold' ? 'black' : 'gold');

export function initialBoard(): Board {
  const board: Board = Array.from({ length: 8 }, () => Array<Cell>(8).fill(null));
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    if ((r + c) % 2 !== 1) continue;
    if (r < 3) board[r][c] = { player: 'black', king: false };
    if (r > 4) board[r][c] = { player: 'gold', king: false };
  }
  return board;
}

function clone(board: Board): Board {
  return board.map(row => row.map(cell => (cell ? { ...cell } : null)));
}

// Sequências de captura a partir de uma peça. Regra brasileira: as peças
// capturadas só saem do tabuleiro no fim do lance completo — durante a
// sequência elas continuam ocupando a casa, bloqueiam as diagonais e não
// podem ser capturadas duas vezes. Por isso a busca lê o tabuleiro original
// (só a casa de origem fica vazia, pois a peça saiu dela) e marca as já
// capturadas em `captured`, sem removê-las.
function captureSequences(board: Board, pos: Pos, piece: Piece, captured: Pos[], path: Pos[], out: Move[], from: Pos) {
  const capturedKeys = new Set(captured.map(p => p.r * 8 + p.c));
  // Casa de origem está vazia (a peça está em `pos`); todo o resto, inclusive
  // capturadas ainda no tabuleiro, ocupa a casa normalmente.
  const cellAt = (r: number, c: number): Cell => (r === from.r && c === from.c ? null : board[r][c]);
  const capturable = (r: number, c: number): boolean => {
    const cell = cellAt(r, c);
    return !!cell && cell.player !== piece.player && !capturedKeys.has(r * 8 + c);
  };
  let extended = false;
  for (const d of DIRS) {
    if (!piece.king) {
      const mr = pos.r + d.r, mc = pos.c + d.c, lr = pos.r + 2 * d.r, lc = pos.c + 2 * d.c;
      if (!inside(lr, lc)) continue;
      if (!capturable(mr, mc) || cellAt(lr, lc)) continue;
      extended = true;
      captureSequences(board, { r: lr, c: lc }, piece, [...captured, { r: mr, c: mc }], [...path, { r: lr, c: lc }], out, from);
    } else {
      // Dama voadora: desliza até achar a primeira peça da diagonal (capturada
      // ainda no tabuleiro também bloqueia) e pousa em qualquer casa livre
      // além dela, sem saltar uma segunda peça.
      let r = pos.r + d.r, c = pos.c + d.c;
      while (inside(r, c) && !cellAt(r, c)) { r += d.r; c += d.c; }
      if (!inside(r, c) || !capturable(r, c)) continue;
      let lr = r + d.r, lc = c + d.c;
      while (inside(lr, lc) && !cellAt(lr, lc)) {
        extended = true;
        captureSequences(board, { r: lr, c: lc }, piece, [...captured, { r, c }], [...path, { r: lr, c: lc }], out, from);
        lr += d.r; lc += d.c;
      }
    }
  }
  if (!extended && captured.length > 0) out.push({ from, path, captured });
}

export function legalMoves(board: Board, player: Player): Move[] {
  const captures: Move[] = [];
  const quiet: Move[] = [];
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    const piece = board[r][c];
    if (!piece || piece.player !== player) continue;
    captureSequences(board, { r, c }, piece, [], [], captures, { r, c });
    if (!piece.king) {
      const forward = player === 'gold' ? -1 : 1;
      for (const dc of [-1, 1]) {
        const nr = r + forward, nc = c + dc;
        if (inside(nr, nc) && !board[nr][nc]) quiet.push({ from: { r, c }, path: [{ r: nr, c: nc }], captured: [] });
      }
    } else {
      for (const d of DIRS) {
        let nr = r + d.r, nc = c + d.c;
        while (inside(nr, nc) && !board[nr][nc]) {
          quiet.push({ from: { r, c }, path: [{ r: nr, c: nc }], captured: [] });
          nr += d.r; nc += d.c;
        }
      }
    }
  }
  if (captures.length === 0) return quiet;
  const max = Math.max(...captures.map(m => m.captured.length));
  return captures.filter(m => m.captured.length === max);
}

export function applyMove(board: Board, move: Move): Board {
  const next = clone(board);
  const piece = next[move.from.r][move.from.c];
  if (!piece) return next;
  next[move.from.r][move.from.c] = null;
  for (const cap of move.captured) next[cap.r][cap.c] = null;
  const end = move.path[move.path.length - 1];
  const promotes = !piece.king && ((piece.player === 'gold' && end.r === 0) || (piece.player === 'black' && end.r === 7));
  next[end.r][end.c] = { player: piece.player, king: piece.king || promotes };
  return next;
}

function evaluate(board: Board): number {
  let score = 0;
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    const piece = board[r][c];
    if (!piece) continue;
    const base = piece.king ? 320 : 100;
    const advance = piece.king ? 0 : (piece.player === 'black' ? r : 7 - r) * 4;
    const center = c >= 2 && c <= 5 && r >= 2 && r <= 5 ? 6 : 0;
    const value = base + advance + center;
    score += piece.player === 'black' ? value : -value;
  }
  return score;
}

function minimax(board: Board, player: Player, depth: number, alpha: number, beta: number): number {
  const moves = legalMoves(board, player);
  if (moves.length === 0) return player === 'black' ? -100000 - depth : 100000 + depth;
  if (depth === 0) return evaluate(board);
  if (player === 'black') {
    let best = -Infinity;
    for (const move of moves) {
      best = Math.max(best, minimax(applyMove(board, move), 'gold', depth - 1, alpha, beta));
      alpha = Math.max(alpha, best);
      if (beta <= alpha) break;
    }
    return best;
  }
  let best = Infinity;
  for (const move of moves) {
    best = Math.min(best, minimax(applyMove(board, move), 'black', depth - 1, alpha, beta));
    beta = Math.min(beta, best);
    if (beta <= alpha) break;
  }
  return best;
}

export function cpuMove(board: Board, depth: number): Move | null {
  const moves = legalMoves(board, 'black');
  if (moves.length === 0) return null;
  let bestScore = -Infinity;
  let best: Move[] = [];
  for (const move of moves) {
    const score = minimax(applyMove(board, move), 'gold', depth - 1, -Infinity, Infinity) + Math.random() * 2;
    if (score > bestScore) { bestScore = score; best = [move]; }
    else if (score === bestScore) best.push(move);
  }
  return best[Math.floor(Math.random() * best.length)];
}

export function countPieces(board: Board, player: Player): number {
  let n = 0;
  for (const row of board) for (const cell of row) if (cell?.player === player) n++;
  return n;
}
