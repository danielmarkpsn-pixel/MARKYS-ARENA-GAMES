-- MARKYS ARENA GAMES — amigos e convites
-- Aplicar com: npx wrangler d1 migrations apply markys-arena --remote
-- Presença: last_seen_at atualizado por heartbeat do cliente logado
-- (a cada 60s e ao abrir); online = visto nos últimos 3 minutos.
ALTER TABLE users ADD COLUMN last_seen_at TEXT;

-- Uma linha por par: requester pediu, addressee responde.
-- status: pending | accepted | blocked (blocked: requester bloqueou).
CREATE TABLE IF NOT EXISTS friendships (
  id TEXT PRIMARY KEY,
  requester_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  addressee_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('pending', 'accepted', 'blocked')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (requester_id, addressee_id),
  CHECK (requester_id <> addressee_id)
);
CREATE INDEX IF NOT EXISTS idx_friendships_requester ON friendships(requester_id, status);
CREATE INDEX IF NOT EXISTS idx_friendships_addressee ON friendships(addressee_id, status);

-- Convite pra jogar: chama o amigo pro jogo escolhido. A partida online
-- em si é passo seguinte; aqui só o convite, com expiração de 10 minutos.
CREATE TABLE IF NOT EXISTS game_invites (
  id TEXT PRIMARY KEY,
  from_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'accepted', 'declined', 'expired')),
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  responded_at TEXT,
  CHECK (from_id <> to_id)
);
CREATE INDEX IF NOT EXISTS idx_invites_to ON game_invites(to_id, status);
CREATE INDEX IF NOT EXISTS idx_invites_from ON game_invites(from_id, created_at);
