# Perfil e inventário

Passo do perfil (depois do Galaga): avatar, moldura, apelido, bio e
inventário dos itens grátis, tudo ligado à conta.

## O que existe

- **Meu perfil** (logado): avatar grande com a moldura equipada, apelido,
  título inicial **Lutador** (honesto: pontuação/títulos/ranking vêm no
  passo do ranking), bio, e-mail, membro desde, saldo MARKYS COINS.
- **9 avatares grátis infantis e engraçados** (correção de dan: grátis
  não é dourado; dourado é premium, da loja): inicial do apelido
  (`padrao`) + leão, lobo, águia, dragão, raposa, coruja, tigre e touro
  em cartoon colorido (`public/avatares/*.webp`, 256×256, fundo
  azul-marinho, recortados da folha gerada).
- **4 molduras grátis** em CSS, simples e coloridas: sem moldura, Azul,
  Verde e Rosa — aplicadas no cabeçalho, no perfil, no inventário e na
  lista do painel admin. Avatares/molduras dourados serão premium.
- **Inventário**: avatares/molduras que o jogador possui (os grátis),
  equipado marcado, tocar equipa; temas dos jogos como área honesta
  "em construção".
- Cabeçalho logado mostra o avatar escolhido e o saldo numérico MC
  (também no celular).

## API

`PATCH /api/perfil` (POST também aceito), autenticado por sessão,
mesma origem (CSRF), atualização parcial:

```json
{ "avatarId": "leao", "frameId": "verde", "nickname": "DanMarkys", "bio": "Rei da sinuca" }
```

- `avatarId` só da lista grátis (`padrao` + 8 animais); id de item
  futuro/pago é recusado com 400 — equipar só o que a conta possui.
- `frameId`: `azul`, `verde`, `rosa` ou `null` (sem moldura). Ids
  antigos (`classica`/`dupla`/`prata`) são aceitos e gravados no novo.
- `nickname`: mesma validação do cadastro (3–20), unicidade
  case/acento-insensível (`nickname_key`); ocupado → 409 genérico.
- `bio`: até 80 caracteres, espaços colapsados; vazia limpa.
- Sem sessão → 401; outra origem → 403; corpo vazio → 400.
- Resposta: `{ user }` no mesmo formato de `/api/auth/me`, que agora
  também devolve `bio` e `createdAt`.

Listas oficiais em `worker/auth.js` (`FREE_AVATARS`/`FREE_FRAMES`),
espelhadas na tela em `src/Perfil.tsx`. Quando a loja vender itens, a
validação passa a consultar a posse na conta — a lista grátis continua
valendo para todo mundo.

## Banco

Migration `migrations/0003_perfil.sql`: só adiciona `users.bio`.
`avatar_id`/`frame_id` já existiam desde `0001_login.sql`.

**Aplicar no D1 remoto antes do preview/deploy** (o preview usa o
mesmo banco):

```sh
npx wrangler d1 migrations apply markys-arena --remote
```
