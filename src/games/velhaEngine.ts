// Motor puro do Jogo da Velha: regras + CPU em 3 níveis.
export type Mark = 'X' | 'O';
export type Cell = Mark | null;
export type Board = Cell[];
export type Level = 'facil' | 'medio' | 'dificil';

export const LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

export function emptyBoard(): Board { return Array(9).fill(null); }

export const otherMark = (mark: Mark): Mark => (mark === 'X' ? 'O' : 'X');

/** Quem joga agora, dado quem abriu a rodada (a abertura alterna a cada rodada). */
export function markToPlay(board: Board, starter: Mark): Mark {
  const played = board.filter(Boolean).length;
  return played % 2 === 0 ? starter : otherMark(starter);
}

/** Marca uma casa vazia; devolve o mesmo tabuleiro se a jogada não vale. */
export function applyMark(board: Board, index: number, mark: Mark): Board {
  if (board[index] || winnerOf(board)) return board;
  return board.map((c, i) => (i === index ? mark : c));
}

export function winnerOf(board: Board): { winner: Mark; line: number[] } | null {
  for (const line of LINES) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a] as Mark, line };
    }
  }
  return null;
}

export function isDraw(board: Board): boolean {
  return !winnerOf(board) && board.every(Boolean);
}

export function emptyCells(board: Board): number[] {
  return board.map((c, i) => (c ? -1 : i)).filter(i => i >= 0);
}

function winningMove(board: Board, mark: Mark): number | null {
  for (const i of emptyCells(board)) {
    const next = [...board]; next[i] = mark;
    if (winnerOf(next)?.winner === mark) return i;
  }
  return null;
}

function minimax(board: Board, turn: Mark, cpu: Mark, depth: number): number {
  const w = winnerOf(board);
  if (w) return w.winner === cpu ? 10 - depth : depth - 10;
  const empties = emptyCells(board);
  if (empties.length === 0) return 0;
  const other: Mark = turn === 'X' ? 'O' : 'X';
  const scores = empties.map(i => {
    const next = [...board]; next[i] = turn;
    return minimax(next, other, cpu, depth + 1);
  });
  return turn === cpu ? Math.max(...scores) : Math.min(...scores);
}

export function cpuMove(board: Board, cpu: Mark, level: Level, rng: () => number = Math.random): number | null {
  const empties = emptyCells(board);
  if (empties.length === 0 || winnerOf(board)) return null;
  const human: Mark = cpu === 'X' ? 'O' : 'X';
  const random = () => empties[Math.floor(rng() * empties.length)];

  if (level === 'facil') {
    // Erra de propósito: joga quase sempre aleatório.
    if (rng() < 0.75) return random();
    return winningMove(board, cpu) ?? random();
  }
  if (level === 'medio') {
    // Vence se der, bloqueia se precisar, senão centro/cantos/aleatório.
    const win = winningMove(board, cpu);
    if (win !== null) return win;
    const block = winningMove(board, human);
    if (block !== null && rng() < 0.9) return block;
    if (board[4] === null && rng() < 0.7) return 4;
    return random();
  }
  // Difícil: minimax completo, imbatível (empata ou vence).
  let best = -Infinity;
  let choices: number[] = [];
  for (const i of empties) {
    const next = [...board]; next[i] = cpu;
    const score = minimax(next, human, cpu, 1);
    if (score > best) { best = score; choices = [i]; }
    else if (score === best) choices.push(i);
  }
  return choices[Math.floor(rng() * choices.length)];
}
