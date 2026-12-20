// Configuração dos emuladores (Arcade MAME/FBNeo + Retrô) via EmulatorJS.
// A ROM é sempre do jogador: arquivo local (File com nome+extensão) entregue
// ao iframe do player no aparelho dele. Nada é enviado nem hospedado pela
// Arena pro jogador; o CDN oficial só entrega o emulador (loader + core),
// sob demanda, ao abrir a tela.
// Exceção só do dono: a biblioteca privada dele (R2, API só-admin).
//
// Cada sistema declara suas EXIGÊNCIAS de forma explícita (BIOS, formatos,
// tamanho, peso/performance, aparelho recomendado e controles) — elas moram
// nos Detalhes do catálogo; a tela do emulador é biblioteca limpa, sem
// painel de exigências (ordem de dan, referência DuckStation Library).

export const EMULATOR_CDN_DATA = 'https://cdn.emulatorjs.org/stable/data/';
export const EMULATOR_LOADER_URL = EMULATOR_CDN_DATA + 'loader.js';

const MB = 1024 * 1024;

// Sem limitador de arquivo (decisão de dan): biblioteca privada e ROM local
// aceitam qualquer tamanho/formato; as extensões de cada sistema são só
// recomendação — fora delas a tela avisa que pode não abrir, sem barrar.
// Arquivo gigante ocupa memória do aparelho e pode travar o navegador.
export const LIBRARY_KINDS = ['ROMS', 'BIOS', 'SAVES', 'COVERS'] as const;
export type LibraryKind = typeof LIBRARY_KINDS[number];

export type EmulatorSystemId =
  | 'arcade' | 'psx' | 'snes' | 'megadrive' | 'n64'
  | 'mastersystem' | 'gameboy' | 'nes' | 'dreamcast';

export type EmulatorCore = { id: string; label: string; hint: string };

export type BiosRequirement = {
  // 'obrigatoria': sem BIOS o core não abre o jogo.
  // 'recomendada': roda sem (BIOS interna/HLE), mas alguns jogos só abrem
  // ou só rodam bem com a BIOS real do jogador.
  // 'nenhuma': não precisa de BIOS.
  level: 'obrigatoria' | 'recomendada' | 'nenhuma';
  label: string;
  note: string;
  // Nomes de arquivo reconhecidos como BIOS na biblioteca privada.
  fileNames?: readonly string[];
  // Jogador pode selecionar a própria BIOS local (arquivo local, sem upload).
  localUpload?: boolean;
  // BIOS automática só com nome reconhecido (arcade: só neogeo.zip entra;
  // arquivo qualquer na pasta BIOS não é anexado ao jogo).
  autoOnlyRecognized?: boolean;
};

export type EmulatorSystem = {
  id: EmulatorSystemId;
  name: string;
  shortName: string;
  subtitle: string;
  color: string;
  // Pasta do sistema no bucket privado do dono, nome EXATO criado por dan
  // no Cloudflare: <folder>/ROMS|BIOS|SAVES|COVERS (nomes antigos seguem
  // lidos pela API como legado). Arcade é a pasta MAME que dan criou.
  folder: string;
  // Aviso da biblioteca privada, mostrado no painel.
  folderNote?: string;
  cores: readonly EmulatorCore[];
  extensions: readonly string[];
  bios: BiosRequirement;
  performance: string;
  device: string;
  controls: string;
  tips: readonly string[];
  // false = sem core disponível no EmulatorJS estável hoje: a tela mostra
  // as exigências e o motivo, sem fingir que joga.
  playable: boolean;
  unavailableNote?: string;
  // false = fora da grade/catálogo (sem card, sem contagem, sem letras),
  // mas definição e pasta privada ficam pra reativar se dan pedir.
  inCatalog?: boolean;
};

const CONTROLS_PAD = 'Teclado (setas + teclas de ação, remapeável no botão CONTROLES), controle USB/Bluetooth configurável no mesmo botão e botões de toque na tela no celular.';
const CONTROLS_ANALOG = 'Controle USB/Bluetooth é o recomendado (analógico) e dá pra configurar no botão CONTROLES; teclado funciona e é remapeável, e no celular há botões de toque na tela.';

export const EMULATOR_SYSTEMS: readonly EmulatorSystem[] = [
  {
    id: 'arcade',
    name: 'Emulador Arcade',
    shortName: 'Arcade',
    subtitle: 'FBNeo e MAME: traga sua ROM e jogue no navegador',
    color: '#8a6d2f',
    folder: 'MAME',
    folderNote: 'Sua pasta do arcade é a MAME: ROMs em MAME/ROMS e a BIOS neogeo.zip em MAME/BIOS entram automática nos jogos Neo Geo.',
    cores: [
      // FBNeo padrão: provado com o set real de dan (2026-12-19) — os
      // romsets dele são modernos (nomeação FBNeo) e o MAME 2003 Plus
      // recusa (cai no menu do RetroArch); FBNeo abre. MAME segue como
      // alternativa pra set antigo.
      { id: 'arcade', label: 'FBNeo', hint: 'Padrão do Arcade: Neo Geo, CPS, Sega, Konami e mais' },
      { id: 'mame2003_plus', label: 'MAME 2003 Plus', hint: 'Alternativa: clássicos em romset antigo do MAME' },
    ],
    extensions: ['zip', '7z'],
    bios: {
      level: 'recomendada',
      label: 'BIOS só pra Neo Geo (neogeo.zip)',
      note: 'Jogos Neo Geo pedem a BIOS neogeo.zip junto do jogo; sem ela o core não abre esses títulos. Os demais arcades não pedem BIOS.',
      fileNames: ['neogeo.zip'],
      autoOnlyRecognized: true,
    },
    performance: 'Leve a médio: a maioria roda lisa; arcade pesado pode engasgar no celular.',
    device: 'Celular ou PC comum dão conta da maioria; PC recomendado pros jogos pesados.',
    controls: CONTROLS_PAD,
    tips: [
      'Nome do arquivo importa: em arcade a ROM precisa manter o nome do set, ex.: mslug.zip, kof98.zip, sf2.zip.',
      'Se um core não abrir sua ROM, troque MAME ⇄ FBNeo no menu e escolha o arquivo de novo.',
      'ROMs com CHD não rodam nesta versão.',
    ],
    playable: true,
  },
  {
    id: 'psx',
    name: 'PlayStation',
    shortName: 'PS1',
    subtitle: 'PS1 no navegador: traga seu jogo e jogue',
    color: '#5b6ab8',
    folder: 'PS1',
    cores: [{ id: 'psx', label: 'PlayStation', hint: 'Core pcsx_rearmed do EmulatorJS' }],
    extensions: ['zip', 'iso', 'bin', 'cue', 'chd', 'pbp', 'img', 'm3u'],
    bios: {
      level: 'recomendada',
      label: 'BIOS do PS1 recomendada (ex.: scph5501.bin)',
      note: 'O core tem BIOS interna e muitos jogos abrem sem nada; alguns títulos só abrem ou só rodam bem com a BIOS real. Na pasta privada ela carrega automática; com ROM local, escolha a sua no botão BIOS — fica só no seu aparelho, sem upload. A Arena não fornece BIOS.',
      fileNames: ['scph1001.bin', 'scph1001-us.bin', 'scph1001_us.bin', 'scph5500.bin', 'scph5501.bin', 'scph5502.bin', 'scph7001.bin', 'scph7502.bin', 'scph1000.bin'],
      localUpload: true,
    },
    performance: 'Pesado: é o retrô que mais exige do navegador. Pode travar ou engasgar em aparelho fraco, principalmente em 3D.',
    device: 'PC ou celular forte recomendado; em celular fraco, prefira jogos 2D.',
    controls: CONTROLS_ANALOG,
    tips: [
      'Prefira arquivo único: .iso, .chd, .pbp ou .zip com o jogo dentro.',
      '.bin + .cue são um par: sozinho, o .cue não tem o jogo e o .bin pode abrir sem trilha de áudio. Se só tiver o par, compacte os dois num .zip com o mesmo nome base.',
      'Arquivo grande demora pra carregar e ocupa memória do aparelho; feche outras abas pesadas.',
    ],
    playable: true,
  },
  {
    id: 'snes',
    name: 'Super Nintendo',
    shortName: 'SNES',
    subtitle: 'SNES no navegador: traga sua ROM e jogue',
    color: '#7a5fb0',
    folder: 'SUPER NINTENDO',
    cores: [{ id: 'snes', label: 'Super Nintendo', hint: 'Core snes9x do EmulatorJS' }],
    extensions: ['zip', 'smc', 'sfc', 'fig', 'swc'],
    bios: {
      level: 'nenhuma',
      label: 'Sem BIOS',
      note: 'Super Nintendo não pede BIOS: é só escolher a ROM e jogar.',
    },
    performance: 'Leve: roda liso até em celular simples.',
    device: 'Qualquer celular ou PC atual.',
    controls: CONTROLS_PAD,
    tips: ['Aceita .smc, .sfc ou .zip com a ROM dentro.'],
    playable: true,
  },
  {
    id: 'megadrive',
    name: 'Mega Drive',
    shortName: 'Mega Drive',
    subtitle: 'Mega Drive no navegador: traga sua ROM e jogue',
    color: '#3f6fb5',
    folder: 'MEGA DRIVE',
    cores: [{ id: 'segaMD', label: 'Mega Drive', hint: 'Core genesis_plus_gx do EmulatorJS' }],
    extensions: ['zip', 'md', 'gen', 'smd', 'bin'],
    bios: {
      level: 'nenhuma',
      label: 'Sem BIOS',
      note: 'Mega Drive não pede BIOS: é só escolher a ROM e jogar.',
    },
    performance: 'Leve: roda liso até em celular simples.',
    device: 'Qualquer celular ou PC atual.',
    controls: CONTROLS_PAD,
    tips: ['Aceita .md, .gen, .smd, .bin ou .zip com a ROM dentro.'],
    playable: true,
  },
  {
    id: 'n64',
    name: 'Nintendo 64',
    shortName: 'N64',
    subtitle: 'N64 no navegador: traga sua ROM e jogue',
    color: '#b05d40',
    folder: 'NINTENDO 64',
    cores: [{ id: 'n64', label: 'Nintendo 64', hint: 'Core mupen64plus_next do EmulatorJS' }],
    extensions: ['zip', 'n64', 'z64', 'v64', 'ndd', 'rom'],
    bios: {
      level: 'nenhuma',
      label: 'Sem BIOS',
      note: 'Nintendo 64 não pede BIOS: é só escolher a ROM e jogar.',
    },
    performance: 'Pesado: 3D no navegador exige bastante. Pode engasgar ou travar em aparelho fraco, e nem todo jogo roda bem no core.',
    device: 'PC recomendado; celular só os fortes, e mesmo assim alguns jogos vão engasgar.',
    controls: CONTROLS_ANALOG,
    tips: [
      'Aceita .n64, .z64, .v64 ou .zip com a ROM dentro.',
      'Se o jogo abrir com gráfico quebrado ou lento demais, é limite do core no navegador, não da sua ROM.',
    ],
    playable: true,
  },
  {
    id: 'mastersystem',
    name: 'Master System',
    shortName: 'Master System',
    subtitle: 'Master System no navegador: traga sua ROM e jogue',
    color: '#a34f4f',
    folder: 'MASTER SYSTEM',
    cores: [{ id: 'segaMS', label: 'Master System', hint: 'Core genesis_plus_gx do EmulatorJS (SMS/Game Gear)' }],
    extensions: ['zip', 'sms', 'gg', 'sg'],
    bios: {
      level: 'nenhuma',
      label: 'Sem BIOS',
      note: 'Master System não pede BIOS: é só escolher a ROM e jogar.',
    },
    performance: 'Muito leve: roda liso em qualquer aparelho.',
    device: 'Qualquer celular ou PC, até os mais simples.',
    controls: CONTROLS_PAD,
    tips: ['Aceita .sms, .gg (Game Gear) ou .zip com a ROM dentro.'],
    playable: true,
  },
  {
    id: 'gameboy',
    name: 'Game Boy Advance / Color',
    shortName: 'Game Boy',
    subtitle: 'GBA e Game Boy Color no navegador: traga sua ROM',
    color: '#4f8a5b',
    folder: 'GAMEBOY',
    cores: [
      { id: 'gba', label: 'GBA', hint: 'Game Boy Advance (core mgba)' },
      { id: 'gb', label: 'GB / Color', hint: 'Game Boy e Game Boy Color (core gambatte)' },
    ],
    extensions: ['zip', 'gba', 'gb', 'gbc', 'sgb', 'dmg'],
    bios: {
      level: 'nenhuma',
      label: 'Sem BIOS',
      note: 'Game Boy Advance e Color não pedem BIOS nesta versão: é só escolher a ROM e jogar.',
    },
    performance: 'Leve: GBA e Color rodam lisos até em celular simples.',
    device: 'Qualquer celular ou PC atual.',
    controls: CONTROLS_PAD,
    tips: [
      '.gba abre no core GBA; .gb/.gbc abrem no core GB / Color — a tela troca sozinha pelo formato, e dá pra trocar no topo.',
      'Aceita também .zip com a ROM dentro (aí confira o core no topo).',
    ],
    playable: true,
  },
  {
    id: 'nes',
    name: 'Nintendo (NES)',
    shortName: 'NES',
    subtitle: 'NES no navegador: traga sua ROM e jogue',
    color: '#8a8f98',
    folder: 'NINTENDO',
    cores: [{ id: 'nes', label: 'Nintendo (NES)', hint: 'Core fceumm do EmulatorJS' }],
    extensions: ['zip', 'nes', 'unf', 'fds'],
    bios: {
      level: 'nenhuma',
      label: 'Sem BIOS',
      note: 'Nintendo (NES) não pede BIOS: é só escolher a ROM e jogar.',
    },
    performance: 'Muito leve: roda liso em qualquer aparelho.',
    device: 'Qualquer celular ou PC, até os mais simples.',
    controls: CONTROLS_PAD,
    tips: ['Aceita .nes ou .zip com a ROM dentro.'],
    playable: true,
  },
  {
    id: 'dreamcast',
    name: 'Dreamcast',
    shortName: 'Dreamcast',
    subtitle: 'Dreamcast: exigências e estado do core no navegador',
    color: '#d97b2f',
    folder: 'DREAMCAST',
    cores: [{ id: 'dreamcast', label: 'Dreamcast (Flycast)', hint: 'Core flycast — ainda não existe no EmulatorJS estável' }],
    extensions: ['zip', 'cdi', 'gdi', 'chd', 'cue'],
    bios: {
      level: 'obrigatoria',
      label: 'BIOS do Dreamcast obrigatória (dc_boot.bin + dc_flash.bin)',
      note: 'Quando o core existir, Dreamcast vai pedir a BIOS do console (dc_boot.bin e dc_flash.bin) do próprio jogador. A Arena não fornece BIOS.',
      fileNames: ['dc_boot.bin', 'dc_flash.bin'],
    },
    performance: 'Muito pesado: Dreamcast no navegador é o teto do que dá pra rodar em WebAssembly hoje; mesmo com core, só PC forte teria chance, e celular fraco travaria.',
    device: 'PC forte, quando houver core. Hoje, nenhum aparelho roda Dreamcast aqui.',
    controls: CONTROLS_ANALOG,
    tips: [
      'Formatos que o Dreamcast usa: .cdi, .gdi (com as trilhas), .chd ou .zip.',
      '.gdi sozinho não basta: ele aponta pras trilhas .bin/.raw do mesmo jogo — compacte tudo num .zip ou use .chd/.cdi de arquivo único.',
    ],
    playable: false,
    unavailableNote: 'Ainda não dá pra jogar Dreamcast aqui: conferimos o CDN oficial do EmulatorJS (stable) e ele não tem core de Dreamcast/Flycast — sem core, não há emulador pra carregar, em nenhum aparelho. Quando o EmulatorJS publicar o core, esta tela passa a jogar igual às outras, sem mudar o desenho.',
    // Dan mandou retirar da grade em 2026-12-18: sem card/contagem/letras.
    // Definição, capa e pasta DREAMCAST no R2 ficam intactas.
    inCatalog: false,
  },
];

// Sistemas que aparecem na grade Retrô (card + Detalhes + contagens).
export const RETRO_CATALOG_SYSTEMS: readonly EmulatorSystem[] =
  EMULATOR_SYSTEMS.filter(s => s.id !== 'arcade' && s.inCatalog !== false);

export function systemById(id: string): EmulatorSystem {
  return EMULATOR_SYSTEMS.find(s => s.id === id) ?? EMULATOR_SYSTEMS[0];
}

export function isEmulatorSystemId(value: unknown): value is EmulatorSystemId {
  return typeof value === 'string' && EMULATOR_SYSTEMS.some(s => s.id === value);
}

// --- Compatibilidade com o Arcade (testes e tela antigos) ---
export type ArcadeCore = 'arcade' | 'mame2003_plus';
export const ARCADE_CORES = systemById('arcade').cores as readonly { id: ArcadeCore; label: string; hint: string }[];
export function isArcadeCore(value: unknown): value is ArcadeCore {
  return value === 'arcade' || value === 'mame2003_plus';
}

// Clone split não abre sozinho: o zip só traz a diferença pro pai
// (kf2k2mp2.zip = 2,3 MB, 3 arquivos; o resto mora em kof2002.zip).
// Sem o pai ao lado da ROM no FS, o core recusa o conteúdo e o
// RetroArch cai no Main Menu — foi o vídeo de dan. Pai conhecido é
// buscado automático na biblioteca e entregue via externalFiles,
// igual à BIOS. Mapa só de clones confirmados; pai fora da
// biblioteca vira aviso honesto na tela.
const ARCADE_PARENT_SETS: Record<string, string> = {
  kf2k2mp2: 'kof2002', kf2k2mp: 'kof2002', kf2k2pla: 'kof2002',
  kf2k2pls: 'kof2002', kof2002b: 'kof2002', kf10thep: 'kof2002',
  kof97pls: 'kof97', kof97h: 'kof97',
  mslug4p: 'mslug4', mslug5b: 'mslug5',
  samsho5b: 'samsho5', samsh5sp: 'samsho5',
  svcboot: 'svc', svcplus: 'svc',
};
export function parentSetFor(fileName: string): string | null {
  const base = fileName.split('/').pop() ?? '';
  const dot = base.lastIndexOf('.');
  const set = (dot > 0 ? base.slice(0, dot) : base).trim().toLowerCase();
  return ARCADE_PARENT_SETS[set] ?? null;
}

export function isValidCore(system: EmulatorSystem, core: unknown): core is string {
  return system.playable && typeof core === 'string' && system.cores.some(c => c.id === core);
}

// Core ditado pela extensão quando ela é inequívoca (.sms/.gg sempre
// segaMS; .gba GBA, .gb/.gbc GB/Color...).
// Extensão ambígua (.zip, .bin, .iso) NÃO reseta a escolha do jogador:
// quem trocou FBNeo ⇄ MAME 2003 (ou GBA ⇄ GB pro .zip) mantém o core ao
// abrir o jogo — resetar pro padrão fazia ROM de MAME nunca executar no
// core escolhido. Sem escolha válida, cai no primeiro core do sistema.
const CORE_BY_EXTENSION: Record<string, string> = {
  sms: 'segaMS', gg: 'segaMS',
  md: 'segaMD', gen: 'segaMD', smd: 'segaMD',
  nes: 'nes', smc: 'snes', sfc: 'snes',
  gba: 'gba', gb: 'gb', gbc: 'gb', sgb: 'gb', dmg: 'gb',
  n64: 'n64', z64: 'n64', v64: 'n64', ndd: 'n64',
  fig: 'snes', swc: 'snes', sg: 'segaMS', unf: 'nes', fds: 'nes',
};
export function coreForFile(system: EmulatorSystem, name: string, currentCore?: string): string {
  const dictated = CORE_BY_EXTENSION[extensionOf(name)];
  if (dictated && system.cores.some(c => c.id === dictated)) return dictated;
  if (currentCore && system.cores.some(c => c.id === currentCore)) return currentCore;
  return system.cores[0].id;
}

// Save de bateria (.srm): nunca é ROM jogável, em sistema nenhum.
export function isSaveFileName(name: string): boolean {
  return extensionOf(name) === 'srm';
}

export function extensionOf(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? '';
  const dot = base.lastIndexOf('.');
  return dot > 0 ? base.slice(dot + 1).toLowerCase() : '';
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < MB) return (bytes / 1024).toFixed(0) + ' KB';
  if (bytes < 1024 * MB) return (bytes / MB).toFixed(bytes < 10 * MB ? 1 : 0).replace('.', ',') + ' MB';
  return (bytes / (1024 * MB)).toFixed(1).replace('.', ',') + ' GB';
}

export function acceptFor(system: EmulatorSystem): string {
  return system.extensions.map(e => '.' + e).join(',');
}

export function extensionsLabel(system: EmulatorSystem): string {
  return system.extensions.map(e => '.' + e).join(', ');
}

export type RomCheck =
  | { ok: true; gameName: string; extension: string; warning?: string }
  | { ok: false; error: string };

// Sem limitador: qualquer formato/tamanho entra. Fora das extensões
// recomendadas do sistema, avisa (pode não abrir no core) sem barrar.
// Tamanho só precisa ser positivo; arquivo gigante é risco de memória
// do aparelho, declarado na tela.
export function checkRomFile(name: string, size: number, systemId: EmulatorSystemId = 'arcade'): RomCheck {
  const system = systemById(systemId);
  const base = name.split(/[\\/]/).pop() ?? '';
  const extension = extensionOf(base);
  const gameName = (extension ? base.slice(0, base.length - extension.length - 1) : base).trim();
  if (!gameName || base.startsWith('.')) return { ok: false, error: 'O arquivo precisa ter nome.' };
  if (!Number.isFinite(size) || size <= 0) return { ok: false, error: 'Esse arquivo está vazio.' };
  const warning = isSaveFileName(base)
    ? 'Isso é um save (.srm), não uma ROM: o core não executa save como jogo. Escolha o arquivo do jogo.'
    : extension && system.extensions.includes(extension)
      ? undefined
      : `Formato fora do recomendado pro ${system.shortName} (${extensionsLabel(system)}): pode não abrir no core. Tentando mesmo assim, sem limitador.`;
  return { ok: true, gameName, extension, warning };
}

// BIOS local (qualquer sistema): sem limitador de formato/tamanho, só blob.
export function checkBiosFile(name: string, size: number): RomCheck {
  const base = name.split(/[\\/]/).pop() ?? '';
  const extension = extensionOf(base);
  const gameName = (extension ? base.slice(0, base.length - extension.length - 1) : base).trim();
  if (!gameName) return { ok: false, error: 'O arquivo de BIOS precisa ter nome.' };
  if (!Number.isFinite(size) || size <= 0) return { ok: false, error: 'Esse arquivo de BIOS está vazio.' };
  return { ok: true, gameName, extension };
}

export function isBiosFileName(system: EmulatorSystem, name: string): boolean {
  const base = (name.split(/[\\/]/).pop() ?? '').toLowerCase();
  return (system.bios.fileNames ?? []).includes(base);
}

// ID numérico estável por ROM (sistema + nome + tamanho): separa saves e
// estados salvos de cada jogo no IndexedDB do aparelho.
export function gameIdFor(gameName: string, size: number, systemId: EmulatorSystemId = 'arcade'): number {
  let hash = 2166136261;
  const text = (systemId === 'arcade' ? '' : systemId + ':') + gameName.toLowerCase() + ':' + size;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % 900000000 + 100000000;
}


// Estrutura da pasta exclusiva pessoal no bucket privado:
// <folder>/ROMS, <folder>/BIOS, <folder>/SAVES, <folder>/COVERS.
export function libraryFolder(system: EmulatorSystem, kind: LibraryKind): string {
  return system.folder + '/' + kind + '/';
}
export const COVER_EXTENSIONS = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'avif'] as const;
export function baseNameOf(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? '';
  const ext = extensionOf(base);
  return (ext ? base.slice(0, base.length - ext.length - 1) : base).toLowerCase();
}
export function isCoverFileName(name: string): boolean {
  return (COVER_EXTENSIONS as readonly string[]).includes(extensionOf(name));
}

// Teclas padrão do motor (só pra listar no painel CONTROLES; quem
// remapeia é o menu Control Settings do próprio EmulatorJS).
// Slots: 0=B 1=Y 2=SELECT 3=START 4..7=direções 8=A 9=X 10=L 11=R.
export type ControlAction = { slot: number; label: string; defaultKey: string; gamepad: string };
export const CONTROL_ACTIONS: readonly ControlAction[] = [
  { slot: 4, label: 'Cima', defaultKey: 'up arrow', gamepad: 'DPAD_UP' },
  { slot: 5, label: 'Baixo', defaultKey: 'down arrow', gamepad: 'DPAD_DOWN' },
  { slot: 6, label: 'Esquerda', defaultKey: 'left arrow', gamepad: 'DPAD_LEFT' },
  { slot: 7, label: 'Direita', defaultKey: 'right arrow', gamepad: 'DPAD_RIGHT' },
  { slot: 8, label: 'A', defaultKey: 'z', gamepad: 'BUTTON_1' },
  { slot: 0, label: 'B', defaultKey: 'x', gamepad: 'BUTTON_2' },
  { slot: 9, label: 'X', defaultKey: 'a', gamepad: 'BUTTON_3' },
  { slot: 1, label: 'Y', defaultKey: 's', gamepad: 'BUTTON_4' },
  { slot: 10, label: 'L', defaultKey: 'q', gamepad: 'LEFT_TOP_SHOULDER' },
  { slot: 11, label: 'R', defaultKey: 'e', gamepad: 'RIGHT_TOP_SHOULDER' },
  { slot: 12, label: 'L2', defaultKey: 'tab', gamepad: 'LEFT_BOTTOM_SHOULDER' },
  { slot: 13, label: 'R2', defaultKey: 'r', gamepad: 'RIGHT_BOTTOM_SHOULDER' },
  { slot: 2, label: 'Select', defaultKey: 'v', gamepad: 'SELECT' },
  { slot: 3, label: 'Start', defaultKey: 'enter', gamepad: 'START' },
];
// --- Controle USB/Bluetooth (Gamepad API) ---
// Teste ao vivo do controle no painel: índice físico -> nome padrão
// (BUTTON_1, DPAD_UP...). Controle fora do mapeamento "standard" pode
// não responder igual no core — declarado na tela de controles.
export const GAMEPAD_BUTTON_NAMES: readonly string[] = [
  'BUTTON_1', 'BUTTON_2', 'BUTTON_3', 'BUTTON_4',
  'LEFT_TOP_SHOULDER', 'RIGHT_TOP_SHOULDER',
  'LEFT_BOTTOM_SHOULDER', 'RIGHT_BOTTOM_SHOULDER',
  'SELECT', 'START', 'LEFT_STICK', 'RIGHT_STICK',
  'DPAD_UP', 'DPAD_DOWN', 'DPAD_LEFT', 'DPAD_RIGHT',
];
export function gamepadButtonName(index: number): string {
  if (!Number.isInteger(index) || index < 0) return '';
  return GAMEPAD_BUTTON_NAMES[index] ?? 'BUTTON_' + (index + 1);
}
// --- Biblioteca limpa: busca, nome de exibição, favoritos, BIOS automática ---
export function normalizeSearch(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}
export function matchesSearch(name: string, query: string): boolean {
  const q = normalizeSearch(query);
  return !q || normalizeSearch(name).includes(q);
}
// Nome bonito do jogo a partir do arquivo: sem extensão, separadores viram
// espaço. O nome do set continua valendo pro core; isto é só exibição.
export function displayNameOf(fileName: string): string {
  const base = fileName.split(/[\\/]/).pop() ?? '';
  const ext = extensionOf(base);
  const stem = ext ? base.slice(0, base.length - ext.length - 1) : base;
  return stem.replace(/[._]+/g, ' ').replace(/\s+/g, ' ').trim() || base;
}
// Favoritos do emulador: salvos NESTE aparelho (localStorage), por sistema.
// Chave = caminho na pasta privada (admin) ou "local:<nome>" pra ROM do
// aparelho — favorito local guarda só o nome; pra jogar, escolhe o arquivo
// de novo (o navegador não guarda o arquivo).
export function favoriteKeyForLibrary(path: string): string { return 'lib:' + path; }
export function favoriteKeyForLocal(gameName: string): string {
  return 'local:' + normalizeSearch(gameName);
}
export function sanitizeFavorites(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item === 'string' && item.length > 0 && item.length <= 512 && !seen.has(item)) {
      seen.add(item); out.push(item);
    }
  }
  return out;
}
export function toggleFavorite(favorites: readonly string[], key: string): string[] {
  return favorites.includes(key) ? favorites.filter(k => k !== key) : [...favorites, key];
}
// BIOS automática da pasta do sistema: prefere nome reconhecido do sistema
// (na ordem declarada), senão o primeiro arquivo da pasta BIOS. Sem botão
// manual pra admin — abriu o jogo, a BIOS da pasta entra junto.
// Exceções que quebravam a execução: sistema que NÃO pede BIOS nunca recebe
// arquivo da pasta BIOS anexado (core pode recusar o jogo), e arcade só
// recebe a neogeo.zip reconhecida (arquivo qualquer não é BIOS dele).
export function pickAutoBios<T extends { name: string }>(
  system: EmulatorSystem, biosEntries: readonly T[],
): T | null {
  if (biosEntries.length === 0) return null;
  if (system.bios.level === 'nenhuma') return null;
  for (const wanted of system.bios.fileNames ?? []) {
    const found = biosEntries.find(e => e.name.toLowerCase() === wanted);
    if (found) return found;
  }
  if (system.bios.autoOnlyRecognized) return null;
  return biosEntries[0];
}

function jsString(value: string): string {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}


// --- Capa automática (sem COVERS) ---
// Arte procedural determinística por jogo: mesma ROM, mesma capa sempre;
// jogos diferentes ganham cor/padrão próprios derivados do nome, sobre a
// identidade preto/dourado/branco da casa + cor do sistema. Capa real da
// pasta COVERS continua vencendo — isto só entra quando ela não existe.
export type AutoCover = {
  title: string; initials: string; systemLabel: string;
  hue: number; hue2: number; pattern: number; angle: number;
};
export function cleanGameTitle(fileName: string): string {
  return displayNameOf(fileName)
    .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
    .replace(/\s+/g, ' ').trim() || displayNameOf(fileName);
}
export function autoCoverFor(system: EmulatorSystem, fileName: string): AutoCover {
  const title = cleanGameTitle(fileName);
  let hash = 2166136261;
  const text = system.id + ':' + title.toLowerCase();
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const h = hash >>> 0;
  const words = title.split(' ').filter(w => /[a-z0-9]/i.test(w));
  const initials = (words.slice(0, 2).map(w => w[0]).join('') || title.slice(0, 2)).toUpperCase();
  return {
    title, initials, systemLabel: system.shortName.toUpperCase(),
    hue: h % 360, hue2: (h >> 9) % 360, pattern: h % 5, angle: 120 + (h % 90),
  };
}

// --- Diagnóstico provável quando o core recusa o jogo ---
// Em vez de menu mudo do RetroArch, a tela nomeia o motivo provável:
// formato que pede par, BIOS faltando, clone sem pai, core errado pro
// formato, set fora da versão do core.
export function probableFailureReasons(opts: {
  system: EmulatorSystem; fileName: string; core: string;
  biosName?: string | null; parentMissing?: string | null;
}): string[] {
  const { system, fileName, core } = opts;
  const ext = extensionOf(fileName);
  const reasons: string[] = [];
  if (isSaveFileName(fileName)) reasons.push('Isso é um save (.srm), não o jogo.');
  if (ext && !system.extensions.includes(ext)) {
    reasons.push(`Formato .${ext} fora do recomendado pro ${system.shortName} (${extensionsLabel(system)}).`);
  }
  if (system.id === 'psx' && ext === 'cue') {
    reasons.push('.cue sozinho não tem o jogo: ele aponta pro .bin do par. Compacte .bin + .cue num .zip ou use .iso/.chd/.pbp de arquivo único.');
  }
  if (system.id === 'psx' && ext === 'bin') {
    reasons.push('.bin de PS1 costuma vir com um .cue do lado; sem o par pode não abrir ou abrir sem áudio. Prefira .zip com os dois, ou .iso/.chd/.pbp.');
  }
  if (system.id === 'psx' && ext === 'm3u') {
    reasons.push('.m3u é lista que aponta pra outros arquivos (discos); sozinho ele não carrega. Abra o disco direto (.iso/.chd/.pbp).');
  }
  if (system.id === 'psx' && !opts.biosName) {
    reasons.push('Sem BIOS do PS1: muitos jogos abrem na BIOS interna, mas alguns só abrem com a BIOS real (scph5501.bin) na pasta BIOS ou escolhida no menu BIOS.');
  }
  if (system.id === 'arcade' && ext === '7z' && core === 'mame2003_plus') {
    reasons.push('MAME 2003 Plus só abre .zip; .7z é do FBNeo — troque o core no menu ROMS ou use o set em .zip.');
  }
  if (system.id === 'arcade' && opts.parentMissing) {
    reasons.push(`Clone sem a ROM pai ${opts.parentMissing}.zip na pasta MAME/ROMS: o zip do clone só traz a diferença.`);
  }
  if (system.id === 'arcade' && !opts.biosName) {
    reasons.push('Se for Neo Geo, falta a neogeo.zip na pasta MAME/BIOS — sem ela esses títulos não abrem.');
  }
  if (system.id === 'arcade') {
    reasons.push('Set fora da versão do core também recusa: romset muito novo pro MAME 2003 Plus abre no FBNeo (menu ROMS), e o nome do arquivo precisa ser o nome do set (ex.: mslug.zip).');
  }
  if (system.id === 'gameboy' && ext === 'zip') {
    reasons.push('Em .zip a tela não sabe se é GBA ou GB/Color: confira o core no menu ROMS (GBA pra Advance, GB / Color pros demais).');
  }
  if (system.id === 'nes' && ext === 'fds') {
    reasons.push('.fds (Famicom Disk System) pede a BIOS disksys.rom, que esta tela não anexa — prefira a ROM .nes do jogo.');
  }
  if (system.id === 'n64') {
    reasons.push('N64 no navegador é pesado e nem todo jogo roda no core: gráfico quebrado ou recusa pode ser limite do core, não da ROM. PC recomendado.');
  }
  return reasons;
}

// HTML do iframe do emulador — integração PADRÃO documentada do
// EmulatorJS (que já é o RetroArch compilado pra WebAssembly: trocar de
// motor não mudaria nada, o problema era nossa camada por cima).
// Provado em Chrome real com ROM homebrew NES gerada por código:
// página padrão (div + variáveis EJS_* + loader.js do CDN) abre o jogo
// e renderiza frames; nossa integração antiga (settings semeados no
// localStorage, postMessage de ArrayBuffer, controles customizados,
// botões/painéis escondidos) só criava jeito de quebrar.
//
// Desenho simples, igual à doc:
// - EJS_gameUrl direto: blob URL criada na tela (mesma origem do
//   iframe srcDoc) a partir do arquivo local/biblioteca privada.
// - EJS_gameName = nome exato com extensão: com blob URL é dele que o
//   EmulatorJS deriva o nome no FS do core (mslug.zip, jogo.sms) —
//   sem extensão o arcade/Master System recusam o conteúdo.
// - BIOS e ROM pai (clone split) via EJS_externalFiles com chave
//   "/<nome exato>" e blob URL: zip inteiro ao lado da ROM, onde
//   MAME/FBNeo procuram. EJS_biosUrl com File quebra o motor
//   (downloadGameFile faz assetUrl.split) e EJS_gameParentUrl
//   descompacta o pai e espalha os arquivos — nenhum dos dois entra.
// - Controles, menu, settings, save/load: padrão do motor, sem
//   EJS_defaultControls, sem settings semeados, sem esconder painel.
// - Único ajuste: MAME com EJS_defaultOptions pra pular
//   disclaimer/warnings/menu de setup e ir direto ao jogo (opção
//   documentada do EmulatorJS, nomes reais do core).
// Fusão de zips do Arcade (jogo + ROM pai + BIOS num zip só).
// Motivo provado com o set real de dan em Chrome (2026-12-19): o
// EJS_externalFiles do EmulatorJS falha ao escrever no FS do motor
// ("Failed to write file to '/neogeo.zip'"), então a BIOS nunca chega
// ao core e o FBNeo mostra "romset missing" / o MAME cai no menu.
// Com os arquivos da BIOS (e do pai, em clone) DENTRO do zip do jogo,
// o FBNeo abre — Metal Slug rodou assim na prova. A fusão copia as
// entradas comprimidas como estão (sem recomprimir): rápido e sem
// biblioteca. Jogo vence nome repetido, depois pai, depois BIOS.
// Alias Neo Geo: FBNeo pede sp-s3.sp1; BIOS antiga traz o mesmo CRC
// como asia-s3.rom — entra também com o nome pedido.
export function mergeArcadeZips(parts: Uint8Array[]): Uint8Array {
  type Entry = { name: string; local: Uint8Array; central: Uint8Array };
  const seen = new Set<string>();
  const entries: Entry[] = [];
  const add = (name: string, local: Uint8Array, central: Uint8Array) => {
    const key = name.toLowerCase();
    if (seen.has(key) || name.endsWith('/')) return;
    seen.add(key);
    entries.push({ name, local, central });
  };
  for (const zip of parts) {
    const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
    // End of central directory (procura a assinatura do fim).
    let eocd = -1;
    for (let i = zip.length - 22; i >= 0 && i >= zip.length - 22 - 65536; i--) {
      if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('zip inválido');
    const count = view.getUint16(eocd + 10, true);
    let off = view.getUint32(eocd + 16, true);
    for (let n = 0; n < count; n++) {
      if (view.getUint32(off, true) !== 0x02014b50) throw new Error('zip inválido');
      const nameLen = view.getUint16(off + 28, true);
      const extraLen = view.getUint16(off + 30, true);
      const commentLen = view.getUint16(off + 32, true);
      const localOff = view.getUint32(off + 42, true);
      const name = new TextDecoder().decode(zip.subarray(off + 46, off + 46 + nameLen));
      const central = zip.slice(off, off + 46 + nameLen + extraLen + commentLen);
      // Entrada local: cabeçalho + nome/extra próprios + dados comprimidos.
      const lNameLen = view.getUint16(localOff + 26, true);
      const lExtraLen = view.getUint16(localOff + 28, true);
      const compSize = view.getUint32(off + 20, true);
      const local = zip.slice(localOff, localOff + 30 + lNameLen + lExtraLen + compSize);
      add(name, local, central);
      if (name.toLowerCase() === 'asia-s3.rom') {
        // Mesmo arquivo, nome que o FBNeo pede: troca o nome nos dois
        // cabeçalhos (mesmo tamanho de nome? asia-s3.rom=11, sp-s3.sp1=9
        // — reconstrói com os comprimentos certos).
        const alias = 'sp-s3.sp1';
        const enc = new TextEncoder().encode(alias);
        const mkLocal = () => {
          const head = local.slice(0, 30);
          const hv = new DataView(head.buffer);
          hv.setUint16(26, enc.length, true);
          hv.setUint16(28, 0, true);
          const out = new Uint8Array(30 + enc.length + compSize);
          out.set(head, 0); out.set(enc, 30);
          out.set(local.subarray(30 + lNameLen + lExtraLen), 30 + enc.length);
          return out;
        };
        const mkCentral = () => {
          const head = central.slice(0, 46);
          const hv = new DataView(head.buffer);
          hv.setUint16(28, enc.length, true);
          hv.setUint16(30, 0, true);
          hv.setUint16(32, 0, true);
          const out = new Uint8Array(46 + enc.length);
          out.set(head, 0); out.set(enc, 46);
          return out;
        };
        add(alias, mkLocal(), mkCentral());
      }
      off += 46 + nameLen + extraLen + commentLen;
    }
  }
  let size = 22;
  for (const e of entries) size += e.local.length + e.central.length;
  const out = new Uint8Array(size);
  const ov = new DataView(out.buffer);
  let pos = 0;
  const centralOffsets: number[] = [];
  for (const e of entries) { out.set(e.local, pos); centralOffsets.push(pos); pos += e.local.length; }
  const centralStart = pos;
  entries.forEach((e, i) => {
    const central = e.central.slice();
    new DataView(central.buffer).setUint32(42, centralOffsets[i], true);
    out.set(central, pos); pos += central.length;
  });
  ov.setUint32(pos, 0x06054b50, true);
  ov.setUint16(pos + 8, entries.length, true);
  ov.setUint16(pos + 10, entries.length, true);
  ov.setUint32(pos + 12, pos - centralStart, true);
  ov.setUint32(pos + 16, centralStart, true);
  return out;
}

export const EMULATOR_ERROR_MESSAGE = 'arena-emulador-erro';
export const EMULATOR_STAGE_MESSAGE = 'arena-emulador-etapa';

function validLocalFileName(name: string): boolean {
  return typeof name === 'string' && name.length > 0 && name.length <= 255
    && !/[/\\\u0000-\u001f\u007f]/.test(name) && name.trim().length > 0;
}
function validBlobUrl(url: string): boolean {
  return typeof url === 'string' && url.startsWith('blob:') && !/["'<>\s]/.test(url);
}

export function coreDefaultOptions(core: string): Record<string, string> | null {
  if (core !== 'mame2003_plus') return null;
  return {
    'mame2003-plus_skip_disclaimer': 'enabled',
    'mame2003-plus_skip_warnings': 'enabled',
    'mame2003-plus_display_setup': 'disabled',
  };
}

export function buildEmulatorHtml(opts: {
  gameFileName: string;
  gameUrl: string;
  gameId: number;
  core: string;
  systemId?: EmulatorSystemId;
  bios?: { name: string; url: string };
  parent?: { name: string; url: string };
}): string {
  const system = systemById(opts.systemId ?? 'arcade');
  if (!validLocalFileName(opts.gameFileName) || !validBlobUrl(opts.gameUrl)) {
    throw new Error('A ROM só pode vir de arquivo local do aparelho do jogador.');
  }
  for (const extra of [opts.bios, opts.parent]) {
    if (extra && (!validLocalFileName(extra.name) || !validBlobUrl(extra.url))) {
      throw new Error('BIOS/ROM pai só podem vir de arquivo do jogador.');
    }
  }
  if (!system.playable) {
    throw new Error(system.shortName + ' ainda não tem core no EmulatorJS estável.');
  }
  if (!isValidCore(system, opts.core)) throw new Error('Core inválido pro ' + system.shortName + '.');
  const diag = opts.core + ' · ' + opts.gameFileName
    + (opts.bios ? ' · BIOS ' + opts.bios.name : '')
    + (opts.parent ? ' · pai ' + opts.parent.name : '');
  const external: Record<string, string> = {};
  if (opts.bios) external['/' + opts.bios.name] = opts.bios.url;
  if (opts.parent) external['/' + opts.parent.name] = opts.parent.url;
  const defaultOptions = coreDefaultOptions(opts.core);
  return [
    '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<style>html,body{margin:0;padding:0;background:#000;height:100%;overflow:hidden}',
    '#game{width:100%;height:100%}</style></head><body>',
    '<div id="game"></div>',
    '<script>',
    'EJS_player = "#game";',
    'EJS_core = ' + jsString(opts.core) + ';',
    'EJS_gameName = ' + jsString(opts.gameFileName) + ';',
    'EJS_gameID = ' + String(Math.trunc(opts.gameId)) + ';',
    'EJS_gameUrl = ' + jsString(opts.gameUrl) + ';',
    'EJS_pathtodata = ' + jsString(EMULATOR_CDN_DATA) + ';',
    'EJS_language = "pt-BR";',
    'EJS_color = "#d9b66d";',
    'EJS_startOnLoaded = true;',
    ...(defaultOptions
      ? ['EJS_defaultOptions = ' + JSON.stringify(defaultOptions).replace(/</g, '\\u003c') + ';'] : []),
    ...(Object.keys(external).length
      ? ['EJS_externalFiles = ' + JSON.stringify(external).replace(/</g, '\\u003c') + ';'] : []),
    'EJS_onGameStart = function () { parent.postMessage({ type: '
      + jsString(EMULATOR_STAGE_MESSAGE) + ', stage: "jogando", diag: ' + jsString(diag) + ' }, "*"); };',
    // Core recusando conteúdo cai no menu do RetroArch e loga no console:
    // captura as linhas de falha e avisa a tela, que nomeia o motivo.
    '["error", "warn", "log"].forEach(function (level) {',
    '  var original = console[level];',
    '  console[level] = function () {',
    '    try {',
    '      var text = Array.prototype.map.call(arguments, String).join(" ");',
    '      if (/failed to load|no content|content.*(fail|error)|could not (load|open)|unknown (game|rom)|missing.*(rom|bios|file)/i.test(text)) {',
    '        parent.postMessage({ type: ' + jsString(EMULATOR_ERROR_MESSAGE) + ', message: "core recusou: " + text.slice(0, 180), diag: ' + jsString(diag) + ', refused: true }, "*");',
    '      }',
    '    } catch (err) {}',
    '    return original.apply(console, arguments);',
    '  };',
    '});',
    'window.addEventListener("error", function (e) {',
    '  parent.postMessage({ type: ' + jsString(EMULATOR_ERROR_MESSAGE)
      + ', message: String(e.message || "erro"), diag: ' + jsString(diag) + ' }, "*");',
    '});',
    '</script>',
    '<script src="' + EMULATOR_LOADER_URL + '"></script>',
    '</body></html>',
  ].join('\n');
}
