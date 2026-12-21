# Perfil, avatares e Apoie o projeto

Sem loja (ordem de dan, 2026-12-18): nada de compras, coins, molduras,
temas comprados ou inventário. No lugar da loja, a tela **APOIE O
PROJETO** com Pix voluntário.

## O que existe

- **Meu perfil** (logado): avatar grande, apelido, título **Lutador**,
  bio, e-mail e membro desde.
- **24 avatares grátis pra todo mundo, na moldura dourada**: leão, lobo,
  águia, dragão, raposa, coruja, tigre, touro, panda, gato, cachorro,
  coelho, sapo, pinguim, tubarão, polvo, robô, alien, dinossauro,
  unicórnio, pirata, ninja, astronauta e cavaleiro
  (`public/avatares/<id>.webp`). No perfil, grade de avatares
  quadrados com o rosto inteiro (`object-fit: contain`); tocar escolhe
  e salva na conta. Avatar aparece no cabeçalho, amigos, salas,
  ranking e painel admin — sempre na moldura dourada.
- Conta antiga com avatar fora da lista (premium da loja encerrada,
  `padrao`) normaliza pra um válido na leitura (`dragao-real` vira
  `dragao`; o resto cai em `leao`), sem migração e sem apagar dado.
  Colunas antigas (`frame_id`, `coins_balance`, `theme_id`,
  `user_items`) continuam no banco, só não são mais lidas nem expostas.
- **APOIE O PROJETO** (menu lateral, no lugar da loja): texto curto,
  chave Pix de telefone **92984749921** com botão copiar (feedback
  "Chave copiada!"), qualquer valor, sem valor fixo e sem QR.

## API

`PATCH /api/perfil` (POST também aceito), autenticado por sessão,
mesma origem (CSRF), atualização parcial:

```json
{ "avatarId": "panda", "nickname": "DanMarkys", "bio": "Rei da sinuca" }
```

- `avatarId` só dos 24 grátis; id fora da lista → 400, sem mudar nada.
- `frameId`/`themeId`/`coins` de cliente antigo são **ignorados** (sem
  erro, sem gravar), pra não quebrar conta nem cliente velho.
- `nickname`: mesma validação do cadastro (3–20), unicidade
  case/acento-insensível (`nickname_key`); ocupado → 409 genérico.
- `bio`: até 80 caracteres, espaços colapsados; vazia limpa.
- Sem sessão → 401; outra origem → 403; corpo vazio → 400.
- Resposta: `{ user }` no mesmo formato de `/api/auth/me` (sem
  `frameId`/`coins`/`themeId`).
- Rotas da loja encerrada (`/api/loja*`, `/api/inventario*`) respondem
  **410** limpo; login, perfil, ranking, salas e amigos intactos.

Lista oficial em `worker/auth.js` (`FREE_AVATARS` +
`normalizeAvatarId`), espelhada na tela em `src/Perfil.tsx`. Ranking
mora em `worker/ranking.js`.

## Banco

Nenhuma migração nova e nenhuma destrutiva: as tabelas/colunas da loja
ficam como estão, só sem uso.

## Avatar próprio, chat e notificações (2026-12-19)

- **Subir própria imagem**: no perfil, JPG/PNG/WebP até 8 MB; o aparelho
  redimensiona pra 256px sem cortar, o servidor valida tipo/assinatura/
  tamanho e guarda no D1 (`avatar_image`, migração 0007). Aparece em todo
  lugar via `/api/avatar/:userId`; remover ou escolher da lista volta
  pros 24. Moldura dourada da casa em volta, imagem sempre inteira
  (`object-fit: contain`).
- **Chat**: na sala online (só os dois participantes) e direto entre
  amigos aceitos (bloqueio encerra), polling de ~3s declarado.
- **Notificação**: quem entra numa sala criada avisa o dono com toast
  (heartbeat de 15s) e badge; chat não lido também entra no badge.
- Pinball retirado; Emulador Arcade mora nos Jogos Retrô (Fliperama fora).
