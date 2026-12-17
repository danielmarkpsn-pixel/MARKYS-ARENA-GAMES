-- MARKYS ARENA GAMES — Arena Online passo 1 (partida entre amigos)
-- Aplicar com: npx wrangler d1 migrations apply markys-arena --remote
-- ANTES do deploy/preview deste passo (o preview usa o mesmo banco).
-- Servidor manda no estado: state é JSON validado/gerado só no Worker;
-- o cliente manda apenas a jogada, nunca o tabuleiro.
-- player_x = quem convidou (abre a partida), player_o = convidado.
-- turn é o lado que joga agora ('x' | 'o'); winner é o id do vencedor
-- (NULL enquanto joga e no empate/cancelamento).
-- status: waiting (aguardando os dois entrarem na sala) |
--         playing | finished (vitória, empate, desistência ou cancelada;
--         o motivo fica em state.result).
CREATE TABLE IF NOT EXISTS matches (
  id TEXT PRIMARY KEY,
  game TEXT NOT NULL,
  player_x TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  player_o TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  state TEXT NOT NULL,
  turn TEXT NOT NULL CHECK (turn IN ('x', 'o')),
  status TEXT NOT NULL CHECK (status IN ('waiting', 'playing', 'finished')),
  winner TEXT REFERENCES users(id) ON DELETE SET NULL,
  invite_id TEXT UNIQUE REFERENCES game_invites(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  last_move_at TEXT,
  CHECK (player_x <> player_o)
);
CREATE INDEX IF NOT EXISTS idx_matches_player_x ON matches(player_x, status, updated_at);
CREATE INDEX IF NOT EXISTS idx_matches_player_o ON matches(player_o, status, updated_at);
