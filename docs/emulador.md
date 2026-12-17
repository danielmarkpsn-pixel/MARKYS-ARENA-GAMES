# Emulador Arcade (MAME/FBNeo) no Fliperama

O Fliperama ganhou o **Emulador Arcade**: o jogador carrega a **própria ROM**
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
  - `GET /api/emulador/roms` — lista os `.zip` da raiz do bucket
    (nome/tamanho).
  - `GET /api/emulador/roms/:nome` — entrega o arquivo em stream
    (`application/zip`, `cache-control: private, no-store`). Nome validado
    como basename `.zip` simples; traversal (`../`, `%2f`, subpasta) = 404.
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
6. Volte à Arena logado como DanMarkys → Fliperama → Emulador Arcade: a
   ROM aparece em "Minha biblioteca privada". Toque em **Jogar**.

Pra tirar uma ROM da biblioteca, apague o arquivo no mesmo bucket pelo
painel. Jogadores comuns nunca enxergam essa lista.

## Desenho (e o que a Arena NÃO faz)

- **Nada de ROM pública no site**: nenhuma ROM no repo, nenhum link de
  download de ROM, nenhum catálogo de ROM pra jogador. A única ROM que o
  servidor entrega é a da biblioteca privada, só pra conta admin do dono.
  Pro jogador, o arquivo escolhido vira **blob URL local** no aparelho dele
  e é revogado ao trocar de ROM, fechar ou sair da tela.
- **Motor**: [EmulatorJS](https://emulatorjs.org) pelo **CDN oficial**
  (`https://cdn.emulatorjs.org/stable/data/`), carregado **sob demanda** só
  ao abrir o emulador com uma ROM escolhida. Se o CDN falhar, a tela mostra
  erro honesto com "Tentar de novo".
- **Iframe próprio**: a doc oficial do EmulatorJS manda não rodar direto numa
  SPA (ele mexe no DOM global). A tela monta um iframe via `srcDoc`
  (`src/games/emuladorConfig.ts` → `buildEmulatorHtml`) só com: blob local da
  ROM, core escolhido e o loader do CDN. A config recusa qualquer `gameUrl`
  que não seja `blob:` — ROM hospedada não entra nem por engano.
- **Cores**: `arcade` (FBNeo, padrão) e `mame2003_plus` (MAME 2003), com
  seletor no topo da tela. Trocar o core reinicia o emulador com a mesma ROM.
- **Controles**: teclado, gamepad e botões de toque são do próprio
  EmulatorJS; tela cheia pelo botão da Arena ou do emulador.
- **Saves**: estado salvo/save do jogo ficam no IndexedDB do aparelho,
  separados por ROM via `EJS_gameID` derivado de nome + tamanho do arquivo.

## Regras do arquivo (validadas antes de ler)

- Só `.zip`, até 256 MB, não vazio (`checkRomFile`).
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
- `src/App.tsx` — card no Fliperama (primeiro da seção), Detalhes, rota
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
jogador (blob, sem upload), biblioteca privada só-admin filtrada por sistema
e **exigências visíveis na tela e nos Detalhes** (BIOS, formatos, tamanho,
peso/performance, aparelho recomendado e controles — fonte única em
`src/games/emuladorConfig.ts`, `EMULATOR_SYSTEMS`).

| Sistema | Core EmulatorJS | Formatos | Teto | BIOS | Peso |
|---|---|---|---|---|---|
| PlayStation (PS1) | `psx` | .zip .iso .bin .cue .chd .pbp | 1 GB | Recomendada (ex.: `scph5501.bin`); core tem BIOS interna, alguns jogos só abrem/rodam bem com a real. Botão "BIOS (opcional)" local, sem upload | Pesado; PC/celular forte |
| Super Nintendo | `snes` | .zip .smc .sfc | 64 MB | Nenhuma | Leve |
| Mega Drive | `segaMD` | .zip .md .gen .smd .bin | 64 MB | Nenhuma | Leve |
| Nintendo 64 | `n64` | .zip .n64 .z64 .v64 | 128 MB | Nenhuma | Pesado; PC recomendado |
| Master System | `segaMS` | .zip .sms | 32 MB | Nenhuma | Muito leve |
| Game Boy Advance / Color | `gba` / `gb` | .zip .gba .gb .gbc | 64 MB | Nenhuma | Leve |
| Nintendo (NES) | `nes` | .zip .nes | 32 MB | Nenhuma | Muito leve |
| Dreamcast | `dreamcast` (flycast) | .zip .cdi .gdi .chd .cue | 1 GB | **Obrigatória** (`dc_boot.bin` + `dc_flash.bin`), quando houver core | Muito pesado — **sem core hoje** |

- **Dreamcast ainda não joga**: conferido em 2026-12-17, o CDN oficial do
  EmulatorJS (stable, `data/cores/`) não tem core de Dreamcast/Flycast.
  O card/tela existem com as exigências e o motivo declarados, sem fingir
  que joga; quando o EmulatorJS publicar o core, basta marcar
  `playable: true` no sistema.
- **PS1 .bin + .cue** são um par: sozinho o `.cue` não tem o jogo e o `.bin`
  pode abrir sem áudio. Preferir arquivo único (.iso/.chd/.pbp) ou .zip com
  o par dentro. Dreamcast `.gdi` idem (aponta pras trilhas).
- **Game Boy**: `.gba` abre no core GBA e `.gb/.gbc` no GB/Color
  automaticamente; seletor no topo pra trocar.
- Capas dos 8 sistemas retrô são imagens geradas aprovadas por dan
  (preto/dourado/branco, sem coroa), em `public/capas/emu-<sistema>.webp`
  640×640, servidas por `src/games/covers.tsx` como as demais capas.
- O Space Attack saiu do Retrô por decisão de dan: card, textos e capa
  removidos; favorito antigo com id `space` é filtrado na carga
  (`loadFavorites` só mantém ids que existem no catálogo).

### Biblioteca privada por sistema

Mesmo bucket `markys-arena-roms`, subpasta por sistema: `psx/`, `snes/`,
`megadrive/`, `n64/`, `mastersystem/`, `gameboy/`, `nes/`, `dreamcast/`
(Arcade continua na raiz). API só-admin:

- `GET /api/emulador/roms?system=psx` — lista só a pasta/extensões do sistema.
- `GET /api/emulador/roms/psx/<nome>` — entrega o arquivo (stream, cache
  privado). Arcade segue `GET /api/emulador/roms/<nome>.zip`.
- Sistema fora da lista, extensão errada, subpasta extra e traversal = 404;
  jogador comum = 403, deslogado = 401, como antes.
- BIOS do PS1 na pasta `psx/` (ex.: `scph5501.bin`) aparece marcada como
  BIOS, com botão "Usar BIOS" pro admin.

Pra subir: painel Cloudflare → R2 → `markys-arena-roms` → criar/entrar na
pasta do sistema (ex.: `psx/`) → Upload. Não ligar acesso público.
