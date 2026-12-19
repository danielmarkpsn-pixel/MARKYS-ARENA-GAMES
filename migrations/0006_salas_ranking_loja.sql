-- MARKYS ARENA GAMES — salas públicas, ranking e loja/inventário
-- Aplicar com: npx wrangler d1 migrations apply markys-arena --remote
-- ANTES do deploy deste passo (o preview usa o mesmo banco).

-- Sala pública: dono cria escolhendo o jogo e espera; qualquer jogador
-- logado (amigo ou não) entra e a partida nasce em matches.
CREATE TABLE IF NOT EXISTS public_rooms (
  id TEXT PRIMARY KEY,
  game TEXT NOT NULL,
  host_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  guest_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  match_id TEXT REFERENCES matches(id) ON DELETE SET NULL,
  status TEXT NOT NULL CHECK (status IN ('open', 'playing', 'closed')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_public_rooms_open ON public_rooms(status, created_at);
CREATE INDEX IF NOT EXISTS idx_public_rooms_host ON public_rooms(host_id, status);

-- Resultado de cada rodada encerrada (revanche não apaga): base do ranking.
-- Pontos provisórios: vitória 100, empate 40, derrota 10 (cancelada não entra).
CREATE TABLE IF NOT EXISTS match_results (
  id TEXT PRIMARY KEY,
  match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  round INTEGER NOT NULL,
  game TEXT NOT NULL,
  player_x TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  player_o TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  winner_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  result TEXT NOT NULL,
  points_x INTEGER NOT NULL DEFAULT 0,
  points_o INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  UNIQUE (match_id, round)
);
CREATE INDEX IF NOT EXISTS idx_match_results_game ON match_results(game, created_at);
CREATE INDEX IF NOT EXISTS idx_match_results_x ON match_results(player_x);
CREATE INDEX IF NOT EXISTS idx_match_results_o ON match_results(player_o);

-- Inventário: item comprado fica na conta pra sempre (nenhum expira).
CREATE TABLE IF NOT EXISTS user_items (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL,
  acquired_at TEXT NOT NULL,
  PRIMARY KEY (user_id, item_id)
);

-- Tema equipado (avatar/moldura já existem desde 0001).
ALTER TABLE users ADD COLUMN theme_id TEXT;
