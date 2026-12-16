# Painel admin da Arena — acompanhar as contas

Tela **Painel** no menu lateral, visível só para contas com `is_admin = 1`.
Mostra números reais do banco D1 `markys-arena`: total de contas, cadastros
hoje (America/Manaus) / 7 dias / 30 dias, sessões ativas, coins em
circulação e a lista de contas (apelido, e-mail, cadastro, coins,
avatar/moldura, última sessão) com busca por apelido/e-mail.

Não depende do Google: funciona com o login por e-mail/senha do próprio site.

## Segurança

- Rotas `GET /api/admin/resumo` e `GET /api/admin/usuarios`: sem sessão
  respondem 401; logado sem `is_admin` responde 403.
- Nenhuma rota promove ninguém a admin — a flag só muda direto no D1.
- A API nunca expõe `password_hash`, token de sessão ou hash de sessão.
- `/api/auth/me` inclui `isAdmin` só para a UI mostrar/ocultar o item Painel.

## Ligar (uma vez)

1. Aplicar a migration no banco remoto:
   ```bash
   npx wrangler d1 migrations apply markys-arena --remote
   ```
   (aplica `migrations/0002_admin.sql`, que adiciona `users.is_admin`.)
2. Dan cria a conta dele no site (Entrar → Criar conta) com o e-mail dele.
3. Promover a conta direto no D1 — trocar o e-mail placeholder pelo dele:
   ```bash
   npx wrangler d1 execute markys-arena --remote --command \
     "UPDATE users SET is_admin = 1 WHERE email = 'EMAIL_DO_DAN@exemplo.com'"
   ```
   SQL equivalente, se for rodar de outro jeito:
   ```sql
   UPDATE users SET is_admin = 1 WHERE email = 'EMAIL_DO_DAN@exemplo.com';
   ```
4. Dan recarrega o site logado: o item **Painel** aparece no menu.

Para tirar o acesso de alguém: o mesmo UPDATE com `is_admin = 0`.
