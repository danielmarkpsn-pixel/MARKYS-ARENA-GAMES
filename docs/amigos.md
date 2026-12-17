# Amigos e convites

Passo seguinte ao perfil: adicionar amigos, ver quem está online e convidar
pra jogar. Compartilhar vitórias fica pro passo de ranking/pontos.

## O que existe

- **Buscar jogador** por apelido (parcial, sem diferenciar caixa/acento).
  A busca nunca expõe e-mail e só mostra presença de quem já é amigo.
- **Pedido de amizade**: enviar, aceitar, recusar, cancelar, desfazer.
  Pedidos cruzados (os dois pedem) viram amizade direto.
- **Bloquear/desbloquear**: some com amizade, pedidos e convites pendentes
  entre os dois. Quem foi bloqueado não encontra o bloqueador na busca nem
  recebe aviso do bloqueio (erro genérico).
- **Presença real por heartbeat**: o cliente logado chama
  `POST /api/amigos/presenca` ao abrir e a cada 60s; login/cadastro também
  marcam. **Online = visto nos últimos 3 minutos** — não é socket em tempo
  real, e a tela declara essa janela. Fora disso, "visto há X".
- **Convite pra jogar**: só entre amigos, pra um dos 10 jogos jogáveis,
  expira em **10 minutos**, um pendente por amigo e no máximo 10 por hora
  por remetente (anti-spam). O convidado vê badge no menu/sino e a lista na
  seção Amigos.
- **Letras honestas**: convite de **Jogo da Velha** aceito cria a sala
  online entre os dois (Arena Online passo 1, ver `docs/arena-online.md`);
  nos outros jogos o online ainda está em construção e aceitar abre o jogo
  solo — a tela diz isso. Partidas ativas e revanche pendente aparecem em
  Amigos e chamam no badge.

## API (`worker/amigos.js`, autenticada, mesma origem nas mutações)

| Rota | O que faz |
| --- | --- |
| `GET /api/amigos` | amigos (online primeiro), pedidos recebidos/enviados, bloqueados, convites recebidos/enviados, partidas ativas e contadores do badge |
| `GET /api/amigos/buscar?q=` | busca por apelido com a relação atual |
| `POST /api/amigos/pedir` | `{userId}` envia pedido |
| `POST /api/amigos/responder` | `{userId, accept}` aceita/recusa pedido recebido |
| `POST /api/amigos/remover` | `{userId}` desfaz amizade ou cancela pedido |
| `POST /api/amigos/bloquear` / `desbloquear` | `{userId}` |
| `POST /api/amigos/presenca` | heartbeat; devolve contadores do badge |
| `POST /api/amigos/convite` | `{userId, gameId}` convida amigo |
| `POST /api/amigos/convite/responder` | `{inviteId, accept}`; aceitar jogo online cria a sala e devolve `{online, matchId}`, senão devolve o `gameId` solo pra abrir |

Erros genéricos; nunca expõe e-mail, senha ou token de outro jogador.

## Banco

Migration `migrations/0004_amigos.sql`: `users.last_seen_at`, tabelas
`friendships` (pending/accepted/blocked, uma linha por par) e
`game_invites` (pending/accepted/declined/expired, expiração preguiçosa na
leitura/resposta). **Aplicar no D1 remoto antes do preview** (preview usa o
mesmo banco):

```
npx wrangler d1 migrations apply markys-arena --remote
```

## Testes

`tests/amigos.test.mjs`: fluxo completo buscar→pedir→aceitar→presença→
convite→aceitar, duplicado, si mesmo, recusar, pedidos cruzados, desfazer,
bloquear sem revelar, expiração do convite, 401/403 e presença no login.
