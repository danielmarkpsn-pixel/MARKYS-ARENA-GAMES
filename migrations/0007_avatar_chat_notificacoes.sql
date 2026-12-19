-- MARKYS ARENA GAMES — avatar próprio, chat e notificações
-- Aplicar com: npx wrangler d1 migrations apply markys-arena --remote
-- ANTES do deploy/preview deste passo (o preview usa o mesmo banco).
-- Avatar próprio: imagem redimensionada no aparelho (256px), guardada
-- como data URL validada no servidor (tipo/tamanho). NULL = avatar da
-- lista grátis. avatar_updated_at versiona o cache da imagem.
ALTER TABLE users ADD COLUMN avatar_image TEXT;
ALTER TABLE users ADD COLUMN avatar_updated_at TEXT;

-- Chat: mesma sala (kind='match', match_id) ou direto entre amigos
-- (kind='friend', recipient_id). Só participantes/amigos, no servidor.
CREATE TABLE IF NOT EXISTS chat_messages (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('match', 'friend')),
  match_id TEXT REFERENCES matches(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipient_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL,
  read_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_chat_match ON chat_messages(match_id, created_at);
CREATE INDEX IF NOT EXISTS idx_chat_friend ON chat_messages(sender_id, recipient_id, created_at);
CREATE INDEX IF NOT EXISTS idx_chat_unread ON chat_messages(recipient_id, read_at);

-- Notificação pro dono da sala quando alguém entra (e afins).
CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  message TEXT NOT NULL,
  match_id TEXT REFERENCES matches(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  read_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, read_at, created_at);
