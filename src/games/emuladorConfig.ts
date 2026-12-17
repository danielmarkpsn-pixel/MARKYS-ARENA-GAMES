// Configuração do Emulador Arcade (MAME/FBNeo) via EmulatorJS.
// A ROM é sempre do jogador: arquivo local virando blob URL no aparelho
// dele. Nada é enviado nem hospedado pela Arena; o CDN oficial só entrega
// o emulador (loader + core), sob demanda, ao abrir a tela.

export const EMULATOR_CDN_DATA = 'https://cdn.emulatorjs.org/stable/data/';
export const EMULATOR_LOADER_URL = EMULATOR_CDN_DATA + 'loader.js';

// Teto generoso pra ROM de arcade (as grandes passam de 100 MB com CHD,
// que não roda aqui); acima disso o navegador tende a travar na leitura.
export const MAX_ROM_BYTES = 256 * 1024 * 1024;

export type ArcadeCore = 'arcade' | 'mame2003_plus';

export const ARCADE_CORES: readonly { id: ArcadeCore; label: string; hint: string }[] = [
  { id: 'arcade', label: 'FBNeo', hint: 'Padrão do arcade: CPS, Neo Geo, Sega, Konami e mais' },
  { id: 'mame2003_plus', label: 'MAME 2003', hint: 'Alternativa pros clássicos antigos do MAME' },
];

export function isArcadeCore(value: unknown): value is ArcadeCore {
  return value === 'arcade' || value === 'mame2003_plus';
}

export type RomCheck =
  | { ok: true; gameName: string }
  | { ok: false; error: string };

// Valida o arquivo escolhido antes de qualquer leitura: só .zip de arcade,
// com tamanho plausível. O nome base (sem .zip) é o nome do jogo pro core —
// em arcade o nome do arquivo importa (ex.: kof98.zip, mslug.zip).
export function checkRomFile(name: string, size: number): RomCheck {
  const base = name.split(/[\\/]/).pop() ?? '';
  if (!/\.zip$/i.test(base)) {
    return { ok: false, error: 'Escolha a ROM em arquivo .zip (o formato de arcade do MAME/FBNeo).' };
  }
  const gameName = base.replace(/\.zip$/i, '').trim();
  if (!gameName) return { ok: false, error: 'O arquivo precisa ter nome, ex.: mslug.zip.' };
  if (!Number.isFinite(size) || size <= 0) return { ok: false, error: 'Esse arquivo está vazio.' };
  if (size > MAX_ROM_BYTES) {
    return { ok: false, error: 'Arquivo grande demais pra rodar no navegador (limite de 256 MB).' };
  }
  return { ok: true, gameName };
}

// ID numérico estável por ROM (nome + tamanho): separa saves e estados
// salvos de cada jogo no IndexedDB do aparelho, como o EmulatorJS pede.
export function gameIdFor(gameName: string, size: number): number {
  let hash = 2166136261;
  const text = gameName.toLowerCase() + ':' + size;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % 900000000 + 100000000;
}

function jsString(value: string): string {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}

// HTML do iframe do emulador. EmulatorJS não roda direto numa SPA (mexe no
// DOM global), então vive num iframe próprio, como a doc oficial recomenda.
// Só entram aqui: blob local da ROM, core escolhido e o CDN oficial.
export function buildEmulatorHtml(opts: {
  gameUrl: string;
  gameName: string;
  gameId: number;
  core: ArcadeCore;
}): string {
  if (!opts.gameUrl.startsWith('blob:')) {
    throw new Error('A ROM só pode vir de blob local do aparelho do jogador.');
  }
  if (!isArcadeCore(opts.core)) throw new Error('Core de arcade inválido.');
  return [
    '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<style>html,body{margin:0;padding:0;background:#000;height:100%;overflow:hidden}',
    '#game{width:100%;height:100%}</style></head><body>',
    '<div id="game"></div>',
    '<script>',
    'EJS_player = "#game";',
    'EJS_core = ' + jsString(opts.core) + ';',
    'EJS_gameUrl = ' + jsString(opts.gameUrl) + ';',
    'EJS_gameName = ' + jsString(opts.gameName) + ';',
    'EJS_gameID = ' + String(Math.trunc(opts.gameId)) + ';',
    'EJS_pathtodata = ' + jsString(EMULATOR_CDN_DATA) + ';',
    'EJS_language = "pt-BR";',
    'EJS_color = "#d9b66d";',
    'EJS_startOnLoaded = true;',
    'EJS_Buttons = { playPause:true, restart:true, mute:true, settings:true, fullscreen:true, saveState:true, loadState:true, screenRecord:false, gamepad:true, cheat:false, volume:true, saveSavFiles:true, loadSavFiles:true, quickSave:true, quickLoad:true, screenshot:false, cacheManager:true, exitEmulation:false };',
    'window.addEventListener("error", function (e) { parent.postMessage({ type: "arena-emulador-erro", message: String(e.message || "erro") }, "*"); });',
    '</script>',
    '<script src="' + EMULATOR_LOADER_URL + '" onerror="parent.postMessage({type:\'arena-emulador-erro\',message:\'cdn\'},\'*\')"></script>',
    '</body></html>',
  ].join('\n');
}
