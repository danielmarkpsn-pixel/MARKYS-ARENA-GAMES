-- MARKYS ARENA GAMES — perfil (avatar, moldura, apelido, bio)
-- Aplicar com: npx wrangler d1 migrations apply markys-arena --remote
-- avatar_id/frame_id já existem desde 0001; aqui entra só a bio curta.
ALTER TABLE users ADD COLUMN bio TEXT;
