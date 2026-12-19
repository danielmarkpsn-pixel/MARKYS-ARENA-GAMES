# Login da Arena — passo 1

Navegar pelo catálogo e abrir os Detalhes é livre. **Jogar exige conta**
(grátis): e-mail/senha ou Google. Clicar em "Jogar agora" sem login abre o
modal de entrada e, depois de entrar, continua direto para o jogo escolhido.

## Arquitetura

- `worker/index.js` — Worker que responde `/api/*` e serve os assets
  estáticos (`dist/`) pelo binding `ASSETS`. `run_worker_first: ["/api/*"]`
  impede o fallback SPA de engolir a API.
- `worker/auth.js` — rotas `/api/auth/me`, `/register`, `/login`, `/logout`,
  `/google/start`, `/google/callback`. Sem dependências (WebCrypto).
- `migrations/0001_login.sql` — schema D1: `users` (apelido único e
  avatar; colunas antigas de moldura/coins ficaram sem uso com o fim
  da loja), `sessions` (só o hash do token),
  `oauth_accounts`, `oauth_states`, `auth_attempts` (rate limit).
- Segurança: PBKDF2-HMAC-SHA256 (100 mil (teto do WebCrypto no Workers) iterações, salt por usuário), cookie
  `HttpOnly; Secure; SameSite=Lax` de 30 dias, mensagens genéricas
  anti-enumeração, rate limit por IP/e-mail, checagem de origem nas mutações
  (CSRF), Google com authorization code + PKCE + state + nonce e validação
  do `id_token` contra o JWKS do Google. Conta Google com e-mail verificado
  igual ao de uma conta existente **vincula** sem duplicar o usuário.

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

Segredos locais vão em `.dev.vars` (fora do Git; modelo em `.dev.vars.example`).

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
3. **Google OAuth** (quando quiser ativar; sem isso o botão aparece
   desabilitado como "Google em configuração" e o resto funciona):
   - Google Cloud Console → APIs e serviços → Credenciais → Criar credenciais
     → ID do cliente OAuth → Aplicativo da Web.
   - Origem JavaScript autorizada: `https://arena-games.markysconvites.com`
   - URI de redirecionamento autorizada (produção):
     `https://arena-games.markysconvites.com/api/auth/google/callback`
   - Para testar em preview, adicionar também a URI do preview usado, ex.:
     `https://<preview>-markys-arena-games.danielmarkpsn.workers.dev/api/auth/google/callback`
     (o Google não aceita curinga: cada domínio de preview precisa da sua URI,
     ou testar o Google só em produção/localhost:
     `http://localhost:8787/api/auth/google/callback`).
   - Guardar client id/secret como secrets do Worker (nunca no repo):
     ```bash
     npx wrangler secret put GOOGLE_CLIENT_ID
     npx wrangler secret put GOOGLE_CLIENT_SECRET
     ```
     No Cloudflare Workers Builds, os secrets ficam no Worker e sobrevivem
     aos deploys da branch.
4. **Deploy**: merge na `feature/arena-foundation` continua sendo
   `npm run build` + `npx wrangler deploy`, sem mudar o comando.

## Fora deste passo (próximos)

Recuperação de senha por e-mail e verificação de e-mail no cadastro.
Perfil editável/avatares grátis, amigos/presença e ranking já vivem
sobre esta mesma conta; loja foi encerrada (Apoie o projeto via Pix).
