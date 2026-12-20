# Emulador Arcade (MAME/FBNeo) nos Jogos Retrô

Os Jogos Retrô ganharam o **Emulador Arcade**: o jogador carrega a **própria ROM**
(`.zip`) do aparelho e joga no navegador. Login pra jogar, como os outros
jogos; navegar no catálogo continua livre.

Além disso, o dono (dan, conta `is_admin`) tem a **biblioteca privada**:
as ROMs dele ficam num bucket R2 fechado e só ele lista/joga a partir dela.
Não é catálogo público — jogador comum não vê a biblioteca, não lista e não
baixa nada dela; pra ele o emulador segue "traga sua ROM" local.

## Biblioteca privada do dono (só admin)

- **Bucket**: R2 `markys-arena-roms`, **sem acesso público** (não ligar
  "Public access" nem domínio público nele). Binding `ROMS` no
  `wrangler.jsonc`, produção e previews.
- **API** (`worker/emulador.js`), autenticada e **somente `is_admin=1`**:
  - `GET /api/emulador/roms` — lista a pasta exclusiva do sistema (ver estrutura abaixo)
    (nome/tamanho).
  - `GET /api/emulador/roms/:nome` — entrega o arquivo em stream
    (`application/zip`, `cache-control: private, no-store`). Nome validado
    sem limitador de formato/tamanho; traversal (`../`, `%2f`, subpasta) = 404.
  - Deslogado = 401, jogador comum = 403 genérico. Sem URL pública nem
    presigned em nenhum passo.
- **Tela**: admin vê a seção "Minha biblioteca privada" no emulador;
  tocar numa ROM baixa autenticado, vira **blob local** e roda no
  EmulatorJS igual à ROM escolhida do aparelho (a regra `blob:` continua).
  `neogeo.zip` aparece marcado como BIOS e não roda sozinho.

### Como subir ROM pra biblioteca (pelo painel da Cloudflare)

1. Abra o painel da Cloudflare e entre na conta.
2. Menu **R2 Object Storage** → bucket **`markys-arena-roms`**.
3. Botão **Upload** → escolha os arquivos `.zip` do seu computador →
   confirme o upload. Não há upload pela Arena, de propósito.
4. **Nome do arquivo importa**: mantenha o nome do set, ex.: `mslug.zip`,
   `kof98.zip`, `sf2.zip`. Nome renomeado = core não reconhece o jogo.
5. Jogos **Neo Geo** pedem a BIOS junto: suba também o **`neogeo.zip`**
   (ele fica na biblioteca marcado como BIOS).
6. Volte à Arena logado como DanMarkys → Jogos retrô → Emulador Arcade: a
   ROM aparece em "Minha biblioteca privada". Toque em **Jogar**.

Pra tirar uma ROM da biblioteca, apague o arquivo no mesmo bucket pelo
painel. Jogadores comuns nunca enxergam essa lista.

## Desenho (e o que a Arena NÃO faz)

- **Nada de ROM pública no site**: nenhuma ROM no repo, nenhum link de
  download de ROM, nenhum catálogo de ROM pra jogador. A única ROM que o
  servidor entrega é a da biblioteca privada, só pra conta admin do dono.
  Pro jogador, o arquivo escolhido vira **blob URL local** no aparelho dele
  e é revogado ao trocar de ROM, fechar ou sair da tela.
- **Motor auto-hospedado** (ordem de dan, 2026-12-19): [EmulatorJS](https://emulatorjs.org)
  baixado do CDN oficial e servido pela própria origem, sem CDN externo.
  Base (loader/src/css/localização, ~1,9 MB) em `public/emulador/data/`;
  cores (10 sistemas × normal/legacy, ~43 MB) no R2 `markys-arena-emulador`,
  servidos pelo Worker em `/emulador/data/cores/*` (binding `MOTOR`, cache
  imutável de 1 ano). `EJS_pathtodata = /emulador/data/`. Licença GPL-3.0
  e avisos em `public/emulador/LICENSE` + `NOTICE.md`. Carregado **sob
  demanda** só ao abrir o emulador com uma ROM escolhida.
- **Iframe próprio**: a doc oficial do EmulatorJS manda não rodar direto numa
  SPA (ele mexe no DOM global). A tela monta um iframe via `srcDoc`
  (`src/games/emuladorConfig.ts` → `buildEmulatorHtml`) só com: blob local da
  ROM, core escolhido e o loader próprio. A config recusa qualquer `gameUrl`
  que não seja `blob:` — ROM hospedada não entra nem por engano.
- **Cores**: `arcade` (FBNeo, padrão) e `mame2003_plus` (MAME 2003), com
  seletor no topo da tela. Trocar o core reinicia o emulador com a mesma ROM.
- **Controles**: teclado, gamepad e botões de toque são do próprio
  EmulatorJS; tela cheia pelo botão da Arena ou do emulador.
- **Saves**: estado salvo/save do jogo ficam no IndexedDB do aparelho,
  separados por ROM via `EJS_gameID` derivado de nome + tamanho do arquivo.

## Regras do arquivo (validadas antes de ler)

- **Sem limitador** de formato/tamanho (`checkRomFile`): `.zip` é o recomendado no Arcade; fora do recomendado a tela avisa e tenta mesmo assim. Arquivo gigante ocupa memória e pode travar o aparelho.
- O nome do arquivo importa em arcade: manter o nome do set
  (`mslug.zip`, `kof98.zip`, `sf2.zip`). Ele vira o `EJS_gameName`.
- Jogos Neo Geo pedem também a BIOS `neogeo.zip`; sem ela o core não abre.
  Isso é limitação declarada na tela, não defeito escondido.
- ROMs com CHD não rodam nesta versão; nem toda ROM abre em todo core —
  a tela orienta trocar FBNeo ⇄ MAME 2003.

## Arquivos

- `src/games/Emulador.tsx` — tela (escolher ROM, biblioteca privada do
  admin, core, tela cheia, fechar).
- `src/games/emuladorConfig.ts` — validação, cores, ID de save, HTML do iframe.
- `worker/emulador.js` — API da biblioteca privada (só admin, R2 `ROMS`).
- `wrangler.jsonc` — binding R2 `ROMS` → `markys-arena-roms` (prod + previews).
- `src/App.tsx` — card nos Jogos Retrô (primeiro da seção), Detalhes, rota
  `emulador` atrás de login como os demais jogos.
- `public/capas/emulador.webp` — capa gerada 640×640.
- `tests/emulador.test.mjs` — validação, ID, montagem e recusas da config.
- `tests/emulador-biblioteca.test.mjs` — API só-admin com bucket fake
  (lista/download, 401/403, traversal barrado).

## Limites honestos

- **Gameplay não provado sem a ROM do dan**: os testes provam validação e
  montagem; abrir um jogo de verdade depende da ROM que ele carregar (set
  compatível com FBNeo ou MAME 2003). A primeira prova é ele escolher uma
  ROM no preview.
- O emulador depende do CDN oficial do EmulatorJS estar no ar e do navegador
  suportar WebAssembly/WebGL. Sem conexão, não carrega — erro tratado.
- Performance varia por aparelho/jogo; arcade pesado pode engasgar no celular.

## Emuladores Retrô (seção Retrô)

Um card por sistema definido por dan, mesmo desenho do Arcade: ROM local do
jogador (blob, sem upload), pasta exclusiva pessoal só-admin por sistema
e **exigências só nos Detalhes do catálogo** (BIOS, formatos, tamanho,
peso/performance, aparelho recomendado e controles — fonte única em
`src/games/emuladorConfig.ts`, `EMULATOR_SYSTEMS`).

| Sistema | Core EmulatorJS | Formatos recomendados | BIOS | Peso |
|---|---|---|---|---|---|
| PlayStation (PS1) | `psx` | .zip .iso .bin .cue .chd .pbp | Recomendada (ex.: `scph5501.bin`); core tem BIOS interna, alguns jogos só abrem/rodam bem com a real. BIOS da pasta carrega automática; ROM local pode escolher BIOS local, sem upload | Pesado; PC/celular forte |
| Super Nintendo | `snes` | .zip .smc .sfc | Nenhuma | Leve |
| Mega Drive | `segaMD` | .zip .md .gen .smd .bin | Nenhuma | Leve |
| Nintendo 64 | `n64` | .zip .n64 .z64 .v64 | Nenhuma | Pesado; PC recomendado |
| Master System | `segaMS` | .zip .sms | Nenhuma | Muito leve |
| Game Boy Advance / Color | `gba` / `gb` | .zip .gba .gb .gbc | Nenhuma | Leve |
| Nintendo (NES) | `nes` | .zip .nes | Nenhuma | Muito leve |

- **Dreamcast fora da grade**: dan mandou retirar em 2026-12-18 — sem card,
  contagem nem letras no catálogo (`inCatalog: false` em
  `emuladorConfig.ts`; grade = `RETRO_CATALOG_SYSTEMS`, 7 sistemas).
  Definição, capa e pasta `DREAMCAST` no R2 ficam intactas pra reativar.
  Motivo de fundo: conferido em 2026-12-17, o CDN oficial do EmulatorJS
  (stable, `data/cores/`) não tem core de Dreamcast/Flycast.
- **PS1 .bin + .cue** são um par: sozinho o `.cue` não tem o jogo e o `.bin`
  pode abrir sem áudio. Preferir arquivo único (.iso/.chd/.pbp) ou .zip com
  o par dentro.
- **Game Boy**: `.gba` abre no core GBA e `.gb/.gbc` no GB/Color
  automaticamente; seletor no topo pra trocar.
- Capas dos 7 sistemas retrô da grade são imagens geradas aprovadas por dan
  (preto/dourado/branco, sem coroa), em `public/capas/emu-<sistema>.webp`
  640×640, servidas por `src/games/covers.tsx` como as demais capas.
- O Space Attack saiu do Retrô por decisão de dan: card, textos e capa
  removidos; favorito antigo com id `space` é filtrado na carga
  (`loadFavorites` só mantém ids que existem no catálogo).

### Pasta exclusiva pessoal por sistema (estrutura exata)

Bucket privado `markys-arena-roms`, **sem limitador de arquivos** — dan sobe
as pastas inteiras pelo painel da Cloudflare. Nomes **exatos** das pastas
criadas por dan em 2026-12-17 (Arcade ele ainda não criou; o nome esperado
é `ARCADE`, mesmo padrão). Estrutura:

```
ARCADE/ROMS/          ARCADE/BIOS/          ARCADE/SAVES/          ARCADE/COVERS/   (ainda não criada por dan)
PS1/ROMS/             PS1/BIOS/             PS1/SAVES/             PS1/COVERS/
SUPER NINTENDO/ROMS/  SUPER NINTENDO/BIOS/  SUPER NINTENDO/SAVES/  SUPER NINTENDO/COVERS/
MEGA DRIVE/ROMS/      MEGA DRIVE/BIOS/      MEGA DRIVE/SAVES/      MEGA DRIVE/COVERS/
NINTENDO 64/ROMS/     NINTENDO 64/BIOS/     NINTENDO 64/SAVES/     NINTENDO 64/COVERS/
MASTER SYSTEM/ROMS/  MASTER SYSTEM/BIOS/   MASTER SYSTEM/SAVES/   MASTER SYSTEM/COVERS/
GAMEBOY/ROMS/         GAMEBOY/BIOS/         GAMEBOY/SAVES/         GAMEBOY/COVERS/
NINTENDO/ROMS/        NINTENDO/BIOS/        NINTENDO/SAVES/        NINTENDO/COVERS/
DREAMCAST/ROMS/       DREAMCAST/BIOS/       DREAMCAST/SAVES/       DREAMCAST/COVERS/
```

- **ROMS**: qualquer arquivo, qualquer tamanho. Nome do set importa no
  Arcade (`mslug.zip`); nos retrô, o nome que quiser.
- **BIOS**: `neogeo.zip` (Arcade/Neo Geo), `scph1001-us.bin`/`scph5501.bin` etc. (PS1).
  Carrega **automática** ao abrir um jogo (prefere nome reconhecido do sistema);
  sem botão manual e sem botão de remover. Jogador comum com ROM local
  pode escolher a BIOS do aparelho no botão BIOS.
- **SAVES**: listados na tela do admin, com botão Baixar.
- **COVERS**: imagem (`.png .jpg .jpeg .webp .gif .avif`) com o **mesmo nome
  base da ROM** — ex.: `ROMS/mslug.zip` + `COVERS/mslug.png` — aparece no
  card da ROM automaticamente.
- **Compatibilidade**: nomes antigos de pasta (`psx`, `snes`, `megadrive`,
  `n64`, `mastersystem`, `gameboy`, `nes`, `dreamcast`, `arcade`), arquivo
  na raiz (Arcade) ou solto direto em `<pasta>/` continuam listados; se o
  mesmo nome estiver na pasta de dan, ela vence e não duplica. BIOS
  conhecida no legado cai na seção BIOS sozinha.
- **Placeholder/vazio**: `DAN.txt` (arquivo pra manter pasta vazia) e
  objetos-pasta vazios são ignorados na listagem e não baixam.
- **Como subir**: painel Cloudflare → R2 → `markys-arena-roms` → criar as
  pastas (`PS1/ROMS` etc.) → Upload dos arquivos/pastas. Não ligar
  acesso público nem domínio público no bucket.
- API só-admin: `GET /api/emulador/roms?system=<id>` lista
  `{roms (com cover casada), bios, saves, covers}`;
  `GET /api/emulador/arquivo?system=<id>&path=<PASTA>/ROMS/<nome>` entrega
  em stream privado. Rotas legadas `/roms/<nome>` e `/roms/<sistema>/<nome>`
  seguem valendo. Jogador comum = 403, deslogado = 401, traversal/fora da
  estrutura = 404. Validação só de segurança, sem limitador.

## Tela de biblioteca limpa (referência DuckStation Library)

Ordem de dan em 2026-12-17, com foto de referência
(`LAYOUT_DOS_JOGOS.png`, DuckStation Library em carrossel): tela principal
limpa, sem poluição — exigências fora da tela e do menu, só nos Detalhes
do catálogo.

- **Cabeçalho**: nome do sistema, visões **Grade / Carrossel / Lista**,
  **pesquisa por nome do jogo** (ignora acento/caixa) e filtro Favoritos.
- **Carrossel** (padrão): jogo selecionado grande no centro com capa de
  COVERS (sem capa, iniciais douradas), vizinhos inclinados dos lados,
  nome/tamanho embaixo, Jogar + coração. Setas do teclado e Enter também
  navegam/abrem. Grade e Lista mostram os mesmos jogos com capa, coração
  e Jogar.
- **Botões laterais** (trilho esquerdo) em menu selecionável, painel
  abrindo à direita do trilho:
  - **ROMS**: colocar jogo do aparelho (sem limitador), core quando há
    mais de um, lista da pasta privada (admin) e SAVES pra baixar.
  - **BIOS**: admin vê a BIOS da pasta, que carrega **automática** ao
    abrir o jogo; jogador comum escolhe a BIOS local opcional. Sem botão
    de remover BIOS.
  - **CONTROLES**: teclas padrão do motor e teste ao vivo do controle
    **USB/Bluetooth** (botões apertados/analógico). Remapear é no menu
    Control Settings do próprio emulador.
  - **FAVORITOS**: favoritar jogos do emulador (coração no card/carrossel/
    lista e no jogo aberto), filtro de favoritos e lista. Salvos **neste
    aparelho** (`localStorage arena-emulador-favoritos-<sistema>`), por
    sistema; favorito de ROM local guarda só o nome.
  - Com jogo aberto, o trilho ganha tela cheia e fechar; salvar/carregar
    estado é na barra do próprio emulador.
- **Player 16:9** com moldura preto/dourado; jogo 4:3 não distorce.
- **Player = integração padrão do EmulatorJS** (que já é o RetroArch em
  WebAssembly): `EJS_gameUrl` direto (blob URL do arquivo local/biblioteca),
  `EJS_gameName` com nome exato+extensão, BIOS/pai de clone via
  `EJS_externalFiles`, loader do CDN oficial, controles/menu/settings
  padrão do motor. Sem settings semeados, sem postMessage de arquivo, sem
  controles customizados — essa camada era o que quebrava a execução.
  Único ajuste: MAME com `EJS_defaultOptions` pulando
  disclaimer/warnings/menu de setup. Provado em Chrome real com ROM
  homebrew NES gerada por código (jogo abre e renderiza frames).
- Estados/saves ficam no aparelho (IndexedDB), separados por ROM — a pasta
  SAVES do bucket é arquivo guardado/baixável, não sincroniza sozinha.
- **Capa automática**: jogo sem capa em COVERS ganha capa procedural
  determinística (cor/padrão próprios derivados do nome, título limpo sem
  tags de região, emblema com iniciais, selo do sistema, preto/dourado da
  casa) no carrossel, na grade e na lista. Capa real de COVERS vence.
- **Core recusou ≠ menu mudo**: o iframe captura as linhas de falha do
  console do motor e a tela mostra "O core recusou este jogo" com o motivo
  provável (formato que pede par .bin+.cue, BIOS faltando, clone sem pai,
  .7z no MAME, core GBA×GB no .zip, romset fora da versão). Sem sinal de
  jogo em 60s, o mesmo aviso aparece sem derrubar o player.
