-- MARKYS ARENA GAMES — painel admin (acompanhar contas)
-- Aplicar com: npx wrangler d1 migrations apply markys-arena --remote
-- is_admin só muda direto no D1 (nenhuma rota promove ninguém). Ver docs/admin.md.
ALTER TABLE users ADD COLUMN is_admin INTEGER NOT NULL DEFAULT 0;
