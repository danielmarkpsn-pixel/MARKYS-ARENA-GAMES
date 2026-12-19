# Login da Arena — passo 1

Navegar pelo catálogo e abrir os Detalhes é livre. **Jogar exige conta**
(grátis): e-mail e senha. Clicar em "Jogar agora" sem login abre o
modal de entrada e, depois de entrar, continua direto para o jogo escolhido.

## Arquitetura

- `worker/index.js` — Worker que responde `/api/*` e serve os assets
  estáticos (`dist/`) pelo binding `ASSETS`. `run_worker_first: ["/api/*"]`
  impede o fallback SPA de engolir a API.
- `worker/auth.js` — rotas `/api/auth/me`, `/register`, `/login`, `/logout`,
  Sem dependências (WebCrypto).
- `migrations/0001_login.sql` — schema D1: `users` (apelido único e
  avatar; colunas antigas de moldura/coins ficaram sem uso com o fim
  da loja), `sessions` (só o hash do token),
  `auth_attempts` (rate limit). Tabelas OAuth antigas da migration
  ficam no banco sem uso.
- Segurança: PBKDF2-HMAC-SHA256 (100 mil (teto do WebCrypto no Workers) iterações, salt por usuário), cookie
  `HttpOnly; Secure; SameSite=Lax` de 30 dias, mensagens genéricas
  anti-enumeração, rate limit por IP/e-mail, checagem de origem nas mutações
  (CSRF).

## Rodar local

```bash
npm install
npm run build
npx wrangler d1 migrations apply markys-arena --local
npx wrangler dev          # Worker + API + assets em http://localhost:8787
npm test                  # testes do auth (SQLite em memória)
```

Para desenvolver só a UI com HMR: `npm run dev` (o Vite faz proxy de `/api`
para o `wrangler dev` na porta 8787 — rode os dois).

Login não precisa de segredos locais.

## Ligar em produção — o que depende de dan

1. **Criar o D1** (uma vez):
   ```bash
   npx wrangler d1 create markys-arena
   ```
   Copiar o `database_id` retornado para o `wrangler.jsonc`
   (substituir `SUBSTITUIR_PELO_ID_DO_D1`). Sem isso o deploy falha —
   propositalmente, para não subir login sem banco.
2. **Aplicar a migration** no banco remoto:
   ```bash
   npx wrangler d1 migrations apply markys-arena --remote
   ```
3. **Deploy**: merge na `feature/arena-foundation` continua sendo
   `npm run build` + `npx wrangler deploy`, sem mudar o comando.

## Fora deste passo (próximos)

Recuperação de senha por e-mail e verificação de e-mail no cadastro.
Perfil editável/avatares grátis, amigos/presença e ranking já vivem
sobre esta mesma conta; loja foi encerrada (Apoie o projeto via Pix).
