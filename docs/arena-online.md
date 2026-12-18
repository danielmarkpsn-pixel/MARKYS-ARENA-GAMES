# Arena Online — os 10 Jogos Clássicos entre amigos

Todos os clássicos são online entre amigos: Velha, Damas, Xadrez, Dominó,
Batalha Naval, 21, Sinuca, Snake, Tetris e Galaga. A estrutura comum
(tabela `matches`, sala, polling, revanche, partidas ativas) é o framework
em `worker/online.js`; as regras de cada jogo vivem em
`worker/games/<id>.js` e a tela da sala em `src/online/<Jogo>Online.tsx`
dentro da casca genérica `src/OnlineRoom.tsx`.

## Como funciona pro jogador

1. Em **Amigos**, convida um amigo pra qualquer clássico. Convite vale
   10 minutos.
2. O amigo aceita: a **sala é criada** e ele entra direto nela. Quem
   convidou é o lado `x` e abre a partida (no Dominó, abre quem tem a
   maior carroça, como no solo); o badge de Amigos chama o outro, e a sala
   fica em **partidas ativas** (Amigos e Arena Online).
3. A partida começa quando os dois estão na sala (`waiting` → `playing`),
   com presença do oponente (online = visto nos últimos 3 minutos).
4. Fim: vitória, empate ou desistência. **Revanche** só com os dois
   aceitando, **trocando os lados**, na mesma sala, rodada +1.
5. **Voltar** é só navegação: a partida continua ativa e dá pra
   **reconectar** por partidas ativas. Sair enquanto aguarda cancela sem
   vencedor; sair da encerrada dispensa a revanche.

## Desenho por tipo de jogo

- **Turno com servidor validando**: Velha, Damas (regras brasileiras:
  captura máxima obrigatória, cadeia completa numa jogada, dama voadora;
  empate declarado de 40 lances só de damas sem captura), Xadrez
  (legalidade completa: roque, en passant, promoção, mate/afogamento/
  material/50 lances/tríplice), Dominó (mão oculta, monte sorteado no
  servidor, comprar só sem pedra que encaixe, passar só com monte vazio),
  Batalha Naval (posicionamento secreto validado, frota oculta, acertou
  joga de novo) e Sinuca por tacadas (ver limite abaixo).
- **21 mesa compartilhada**: baralho no servidor, 500 fichas fictícias
  cada, aposta fixa de 50 por rodada, 10 rodadas (ou quebra); cada um sua
  mão/decisões (pedir/parar/dobrar), banca joga no fim (para no 17),
  blackjack paga 3:2, carta fechada da banca e baralho nunca vazam.
  Sem dinheiro real.
- **Arcade duelo de pontuação** (Snake, Tetris, Galaga): mesma semente do
  servidor pros dois, largada sincronizada (os dois prontos → contagem de
  3s), 90 segundos, placar do oponente ao vivo pelo polling, resultado
  gravado no servidor. Limite anti-trapaça honesto abaixo.

## Servidor manda no estado

- O cliente manda **só a jogada** (`{move}`), nunca o tabuleiro/estado.
  Estado forjado no corpo é ignorado ou recusado.
- Cada jogo registra `initialState/applyMove/view` (e `simultaneous`
  quando os dois agem fora de turno: posicionamento naval, decisões do
  21, arcade; `initialTurn` quando quem abre não é o `x`, caso do
  Dominó; `tick` pros arcade encerrarem por timeout no polling).
- `view(state, side)` projeta o que cada jogador pode ver: mão do
  Dominó, frota do Naval, carta fechada/baralho do 21 e `historyKeys` do
  Xadrez **nunca** vazam pro oponente, nem no fim da partida.
- Sorteio (monte, baralho, semente) sempre no servidor via `ctx.random`
  criptográfico; relógio do servidor vai em `serverNow` pra largada
  arcade não depender do relógio do aparelho.
- Só os dois participantes veem ou jogam; terceiro recebe **404 genérico**
  em tudo. Erros genéricos pt-BR, mutações com mesma origem (CSRF), nunca
  e-mail/senha/token de outro jogador.
- Gravação com trava otimista em `updated_at`: corrida vira 409, nunca
  jogada dupla (arcade re-reporta no ciclo seguinte).
- Sincronização por **polling de ~1,5s** na sala — sem fingir socket.

## Limites honestos (anti-trapaça)

- **Sinuca**: a física roda no cliente de quem taca (motor solo); o
  servidor confere plausibilidade do resultado (conjunto de bolas,
  posições dentro da mesa, sem sobreposição grosseira, teto de
  encaçapadas, falta derivada dos eventos, grupo/vez/8 coerentes), mas
  não ressimula a tacada. Cliente modificado pode reposicionar bolas
  dentro do plausível. Ressimular no servidor fica para depois.
- **Arcade**: o placar nasce no cliente; o servidor impõe janela de
  tempo, monotonicidade e teto de ritmo por jogo (Snake 30/s, Tetris
  250/s, Galaga 120/s, com burst inicial declarado). Dentro do teto
  plausível, cliente adulterado ainda infla. Fechar de vez exigiria
  replay/simulação no servidor.
- Mesma semente ≠ partida idêntica no Snake/Galaga (o jogo reage ao
  jogador); no Tetris a sequência de peças é idêntica a partida inteira.
- Reconectar no meio do arcade recomeça a simulação local com o tempo
  restante; o placar já reportado é o piso, o progresso local se perde.

## Banco

Nenhuma migration nova: a tabela `matches` da `0005_online.sql` serve os
10 jogos (estado JSON por jogo). Revanche reusa a mesma linha — quando
entrar ranking/pontos, gravar cada rodada numa tabela de resultados
antes do reset.

## Salas públicas e ranking (2026-12-18)

- Arena Online: criar sala escolhendo o jogo, lista de salas abertas,
  qualquer jogador logado entra (amigo ou não; bloqueio continua valendo).
  Sala aberta expira em 30 min; uma sala aberta por dono.
- Resultado de cada rodada encerrada vai pra `match_results` (revanche não
  apaga). Pontos provisórios: vitória 100, empate 40, derrota 10.
  Ranking geral e por jogo, top 50 + posição do jogador. Começa do zero.
- MARKYS STORE: grade com filtro por tipo/valor/raridade, item com
  descrição, visualização e comprar. Compra com MARKYS COINS (débito
  condicional ao saldo, sem duplicar), item pra sempre no inventário
  (avatar/moldura/tema, equipar). Pacote de coins em R$ ainda sem
  Asaas: botão honesto, sem fingir compra. Preços provisórios.
- Migração `0006_salas_ranking_loja.sql` precisa ser aplicada no D1
  remoto antes do deploy deste passo.
