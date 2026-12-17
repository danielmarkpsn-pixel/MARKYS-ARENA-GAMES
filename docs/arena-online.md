# Arena Online — passo 1: Jogo da Velha entre amigos

Partida online de verdade entre amigos, começando pelo Jogo da Velha como
prova completa da sala. A estrutura (tabela `matches`, sala, polling,
revanche, partidas ativas) é o framework dos próximos jogos de turno:
Damas, Xadrez, Dominó, Batalha Naval e 21, um de cada vez.

## Como funciona pro jogador

1. Em **Amigos**, convida um amigo pro **Jogo da Velha** (marcado
   "(online)" na lista). Convite vale 10 minutos, como os outros.
2. O amigo aceita: a **sala é criada** e ele entra direto nela, de **O**.
   Quem convidou joga de **X** e abre a partida; o badge de Amigos chama
   ele, e a sala fica em **partidas ativas** (em Amigos e na Arena Online).
3. A partida começa quando os dois estão na sala (`waiting` → `playing`).
   Jogadas alternadas, vez indicada nos cartões dos jogadores, presença do
   oponente (online = visto nos últimos 3 minutos).
4. Fim: vitória (linha destacada), empate ou desistência. **Revanche** só
   começa com os dois aceitando, **trocando os lados** (quem era O abre de
   X), na mesma sala, rodada +1.
5. **Voltar** é só navegação: a partida continua ativa e dá pra
   **reconectar** por partidas ativas (ao entrar de novo no site, um aviso
   chama quem tem partida esperando). Sair enquanto aguarda cancela sem
   vencedor; sair da encerrada dispensa a revanche.
6. Convite dos outros jogos: o online deles ainda está em construção e
   aceitar abre o jogo solo — a tela diz isso antes e depois do aceite.

## Servidor manda no estado

- O cliente manda **só a jogada** (`{move: {cell: 0..8}}`), nunca o
  tabuleiro. Estado forjado no corpo é ignorado.
- Validação no Worker: participante, partida em andamento, vez certa,
  casa livre, fim de jogo e empate. Fora da vez/casa ocupada = 409.
- Só os dois participantes veem ou jogam; terceiro recebe **404 genérico**
  em tudo, como se a partida não existisse. Erros genéricos, mutações com
  mesma origem (CSRF), nunca e-mail/senha/token de outro jogador.
- Gravação com trava otimista em `updated_at`: corrida entre os dois vira
  409, nunca jogada dupla.
- Sincronização por **polling de ~1,5s** na sala — sem fingir socket. O
  polling também marca presença (`users.last_seen_at`, com respiro de 15s
  entre escritas).

## Banco

Migration `migrations/0005_online.sql`: tabela `matches`
(`id, game, player_x, player_o, state JSON, turn 'x'|'o',
status waiting|playing|finished, winner, invite_id, created_at,
updated_at, last_move_at`). `player_x` = quem convidou, `player_o` =
convidado; `winner` é o id do vencedor (NULL no empate/cancelamento); o
motivo do fim fica em `state.result`
(`win|draw|resigned|left|cancelled`). `invite_id` é UNIQUE: um convite
aceito cria no máximo uma sala.

**Aplicar no D1 remoto ANTES do preview/deploy deste passo** (o preview
usa o mesmo banco; sem a tabela, Amigos e a sala quebram):

```
npx wrangler d1 migrations apply markys-arena --remote
```

## API (`worker/online.js`, autenticada, mesma origem nas mutações)

| Rota | O que faz |
| --- | --- |
| `POST /api/amigos/convite/responder` | aceitar convite de jogo online cria a sala e devolve `{online: true, matchId}`; outro jogo devolve `{online: false, matchId: null}` |
| `GET /api/online/partidas` | partidas ativas minhas (aguardando/jogando + revanche pendente) |
| `GET /api/online/partidas/:id` | estado da sala (polling; marca presença) |
| `POST /api/online/partidas/:id/entrar` | entrar/reconectar; os dois dentro, a partida começa |
| `POST /api/online/partidas/:id/jogada` | `{move}` validado no servidor |
| `POST /api/online/partidas/:id/desistir` | jogando: vitória do oponente; aguardando: cancela |
| `POST /api/online/partidas/:id/revanche` | voto de revanche; os dois = troca lados e recomeça |
| `POST /api/online/partidas/:id/sair` | aguardando: cancela; jogando: abandona (derrota); encerrada: dispensa revanche |

`GET /api/amigos` também traz `activeMatches` e `counts.matches` (partida
esperando o jogador entra no badge, junto de pedidos e convites).

## Como expandir pros próximos jogos

Cada jogo registra três coisas em `GAMES` (`worker/online.js`) e entra em
`ONLINE_GAMES` (servidor e `src/online.ts`):

1. `initialState()` — estado inicial gravado em `matches.state` (a parte
   da sala — `entered/rematch/dismissed/result/round` — é comum e já vem
   junto).
2. `applyMove(state, side, move)` — valida a jogada contra o estado do
   servidor e devolve `{state, finished, winnerSide, result}`; jogada
   inválida lança `MoveError(status, mensagem)`. É aqui que mora a regra:
   Damas/Xadrez reusam a lógica dos motores do cliente portada pro Worker
   (o Worker não importa TypeScript), nunca aceitando lance do cliente
   sem conferir.
3. `view(state, side)` — **a visão que cada lado pode ver**. Velha não tem
   segredo; Dominó (mão), Batalha Naval (frota) e 21 (cartas) **precisam**
   projetar por jogador aqui: o estado completo fica só no banco, a API
   nunca manda a mão/frota do oponente. Sorteio (embaralhar, comprar
   pedra/carta) é sempre no servidor, dentro de `initialState`/`applyMove`.

No cliente: uma tela de sala por jogo no padrão de `src/OnlineVelha.tsx`
(tabuleiro grande e limpo, cartões dos dois com avatar/presença/vez,
polling de 1,5s, revanche/desistir/voltar), reaproveitando os componentes
do jogo solo quando der. Letras honestas: jogo só entra em `ONLINE_GAMES`
quando a sala dele estiver pronta de verdade; até lá o convite dele diz
"online em construção" e abre o solo.

Cuidados já conhecidos pros próximos passos:

- **Histórico/ranking**: a revanche reusa a mesma linha de `matches`
  (rodada +1), então o resultado anterior se perde. Quando entrar
  pontuação/ranking, gravar cada rodada encerrada numa tabela de
  resultados antes de resetar.
- **Tempo de jogada**: não há relógio nem abandono automático; partida
  parada fica ativa até alguém desistir/sair. Se virar problema, prazo por
  jogada com vitória por abandono é decisão de produto.
- **Várias salas com o mesmo amigo**: permitido (lista mostra todas). Se
  confundir, limitar a uma ativa por par/jogo na criação do convite.
- **Polling**: 1,5s por jogador na sala é leve pro D1; se um dia precisar
  de tempo real de verdade (jogo de ação), aí sim Durable Objects/socket —
  pros jogos de turno, polling basta.

## Testes

`tests/online.test.mjs`: dois jogadores fim a fim — convite aceito cria
sala (X/O certos), outro jogo sem sala, jogadas alternadas até a vitória,
fora da vez, casa ocupada, estado forjado ignorado, empate, revanche só
com os dois trocando lados, desistência, sair/cancelar, terceiro barrado
em todas as rotas, 401/403 e presença na sala. `npm test` e
`npm run build` verdes.
