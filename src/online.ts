// Arena Online (cliente): tipos e chamadas da sala dos 10 clássicos.
// O servidor manda no estado; aqui só mandamos a jogada e lemos o estado
// por polling (~1,5s na sala) — sem fingir socket.

export const ONLINE_GAMES = ['velha', 'damas', 'xadrez', 'domino', 'naval',
  'vinteum', 'sinuca', 'snake', 'tetris', 'galaga'] as const;
export const ONLINE_GAME_NAMES: Record<string, string> = {
  velha: 'Jogo da Velha', damas: 'Damas Arena', xadrez: 'Xadrez Real',
  domino: 'Dominó', naval: 'Batalha Naval', vinteum: '21', sinuca: 'Sinuca',
  snake: 'Snake', tetris: 'Tetris', galaga: 'Galaga',
};
export const isOnlineGame = (gameId: string) =>
  (ONLINE_GAMES as readonly string[]).includes(gameId);

export type OnlinePlayer = {
  id: string; nickname: string; avatarId: string; avatarCustom?: boolean; avatarVersion?: string | null;
  online: boolean; lastSeenAt: string | null;
};
export type MatchSummary = {
  id: string; game: string; status: 'waiting' | 'playing' | 'finished';
  turn: 'x' | 'o'; mySide: 'x' | 'o'; myTurn: boolean;
  result: string | null; round: number; enteredByMe: boolean;
  rematchRequestedByOpponent: boolean; rematchRequestedByMe: boolean;
  opponent: OnlinePlayer; updatedAt: string; lastMoveAt: string | null;
};
export type MatchDetail = {
  id: string; game: string; status: 'waiting' | 'playing' | 'finished';
  turn: 'x' | 'o'; mySide: 'x' | 'o'; myTurn: boolean;
  winnerId: string | null; winnerSide: 'x' | 'o' | null;
  result: string | null; resignedBy: 'x' | 'o' | null; round: number;
  entered: { x: boolean; o: boolean };
  rematch: { x: boolean; o: boolean };
  // View do jogo projetada pelo servidor pra este jogador (cada jogo tem a sua).
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  state: any;
  players: { x: OnlinePlayer; o: OnlinePlayer };
  createdAt: string; updatedAt: string; lastMoveAt: string | null;
};

export async function onlineApi(path: string, body?: unknown) {
  const response = await fetch(path, body === undefined ? undefined : {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Não foi possível concluir. Tente de novo.');
  return data;
}

export function presenceLabel(player: OnlinePlayer): string {
  if (player.online) return 'Online agora';
  if (!player.lastSeenAt) return 'Ainda não entrou';
  const minutes = Math.floor((Date.now() - Date.parse(player.lastSeenAt)) / 60000);
  if (minutes < 60) return `Visto há ${Math.max(1, minutes)} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Visto há ${hours} h`;
  const days = Math.floor(hours / 24);
  return days === 1 ? 'Visto ontem' : `Visto há ${days} dias`;
}

export function matchStatusLabel(match: MatchSummary): string {
  if (match.rematchRequestedByOpponent) return 'Revanche pedida — aceite na sala';
  if (match.rematchRequestedByMe) return 'Revanche pedida — aguardando o oponente';
  if (match.status === 'waiting') {
    return match.enteredByMe
      ? `Aguardando ${match.opponent.nickname} entrar na sala`
      : `${match.opponent.nickname} está te esperando na sala`;
  }
  if (match.status === 'playing') {
    return match.myTurn ? 'Sua vez de jogar' : `Vez de ${match.opponent.nickname}`;
  }
  return 'Partida encerrada';
}
