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
    subtitle: 'MAME: traga sua ROM e jogue no navegador',
    color: '#8a6d2f',
    folder: 'MAME',
    folderNote: 'Sua pasta do arcade é a MAME: ROMs em MAME/ROMS e a BIOS neogeo.zip em MAME/BIOS entram automática nos jogos Neo Geo.',
    cores: [
      { id: 'mame2003_plus', label: 'MAME 2003 Plus', hint: 'Padrão do Fliperama: Neo Geo e clássicos do MAME' },
      { id: 'arcade', label: 'FBNeo', hint: 'Alternativa: CPS, Neo Geo, Sega, Konami e mais' },
    ],
    extensions: ['zip'],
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
    extensions: ['zip', 'iso', 'bin', 'cue', 'chd', 'pbp'],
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
    extensions: ['zip', 'smc', 'sfc'],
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
    extensions: ['zip', 'n64', 'z64', 'v64'],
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
    extensions: ['zip', 'sms', 'gg'],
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
    extensions: ['zip', 'gba', 'gb', 'gbc'],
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
    extensions: ['zip', 'nes'],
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
  gba: 'gba', gb: 'gb', gbc: 'gb',
  n64: 'n64', z64: 'n64', v64: 'n64',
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

// Controles remapeáveis (teclado) salvos no aparelho, por sistema.
// Slots do EmulatorJS (EJS_defaultControls): 0=B 1=Y 2=SELECT 3=START
// 4..7=direções 8=A 9=X 10=L 11=R 12=L2 13=R2.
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
export type ControlMapping = Record<number, string>;
export function defaultControlMapping(): ControlMapping {
  return Object.fromEntries(CONTROL_ACTIONS.map(a => [a.slot, a.defaultKey]));
}
export function sanitizeControlMapping(raw: unknown): ControlMapping {
  const out = defaultControlMapping();
  if (raw && typeof raw === 'object') {
    for (const action of CONTROL_ACTIONS) {
      const value = (raw as Record<string, unknown>)[String(action.slot)];
      if (typeof value === 'string' && value.length > 0 && value.length <= 32 && !/[<>"'\\]/.test(value)) {
        out[action.slot] = value.toLowerCase();
      }
    }
  }
  return out;
}
// event.key -> nome que o EmulatorJS espera.
export function emulatorKeyName(key: string): string {
  const map: Record<string, string> = {
    ArrowUp: 'up arrow', ArrowDown: 'down arrow', ArrowLeft: 'left arrow', ArrowRight: 'right arrow',
    ' ': 'space', Enter: 'enter', Tab: 'tab', Escape: 'esc', Shift: 'shift', Control: 'ctrl', Alt: 'alt',
  };
  return map[key] ?? key.toLowerCase();
}
export function buildDefaultControls(
  mapping: ControlMapping,
  gamepadMapping?: GamepadMapping,
): Record<string, Record<string, { value: string; value2: string }>> {
  const player: Record<string, { value: string; value2: string }> = {};
  for (const action of CONTROL_ACTIONS) {
    player[String(action.slot)] = {
      value: mapping[action.slot] ?? action.defaultKey,
      value2: gamepadMapping?.[action.slot] ?? action.gamepad,
    };
  }
  // Slots fora do remapeamento (analógicos e funções rápidas) mantêm o
  // padrão do EmulatorJS — sem eles, substituir o defaultControllers
  // apagava analógico/quick save do jogador 1.
  const upstreamExtras: Record<string, { value: string; value2: string }> = {
    '14': { value: '', value2: 'LEFT_STICK' },
    '15': { value: '', value2: 'RIGHT_STICK' },
    '16': { value: 'h', value2: 'LEFT_STICK_X:+1' },
    '17': { value: 'f', value2: 'LEFT_STICK_X:-1' },
    '18': { value: 'g', value2: 'LEFT_STICK_Y:+1' },
    '19': { value: 't', value2: 'LEFT_STICK_Y:-1' },
    '20': { value: 'l', value2: 'RIGHT_STICK_X:+1' },
    '21': { value: 'j', value2: 'RIGHT_STICK_X:-1' },
    '22': { value: 'k', value2: 'RIGHT_STICK_Y:+1' },
    '23': { value: 'i', value2: 'RIGHT_STICK_Y:-1' },
  };
  for (const [slot, def] of Object.entries(upstreamExtras)) player[slot] = def;
  // CAUSA DO "Script error" (provada reproduzindo o loader/core em jsdom):
  // o EmulatorJS SUBSTITUI defaultControllers inteiro pelo
  // EJS_defaultControls e depois acessa os 4 jogadores sem checar
  // (setupKeys: this.controls[i][j] pra i=0..3; createControlSettingMenu:
  // delete this.defaultControllers[1..3][i]). Só com o jogador 0, o
  // construtor lança "Cannot read properties of undefined (reading '0')"
  // dentro do script cross-origin — o navegador mascara como
  // "Script error." e nenhum jogo executa, em sistema nenhum.
  // Jogadores 1-3 vão vazios ({}), como no "Clear" do próprio EmulatorJS.
  return { '0': player, '1': {}, '2': {}, '3': {} };
}

// --- Controle USB/Bluetooth (Gamepad API) ---
// O EmulatorJS espera nomes padrão no value2 (BUTTON_1, DPAD_UP,
// LEFT_TOP_SHOULDER...). O navegador entrega botões por índice no mapeamento
// "standard"; esta tabela traduz índice físico -> nome que o core entende.
// Controle fora do padrão (sem mapping "standard") pode não responder igual
// no core — declarado na tela de controles.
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
export type GamepadMapping = Record<number, string>;
export function defaultGamepadMapping(): GamepadMapping {
  return Object.fromEntries(CONTROL_ACTIONS.map(a => [a.slot, a.gamepad]));
}
const GAMEPAD_NAME_RE = /^[A-Z][A-Z0-9_]{0,31}$/;
export function sanitizeGamepadMapping(raw: unknown): GamepadMapping {
  const out = defaultGamepadMapping();
  if (raw && typeof raw === 'object') {
    for (const action of CONTROL_ACTIONS) {
      const value = (raw as Record<string, unknown>)[String(action.slot)];
      if (typeof value === 'string' && GAMEPAD_NAME_RE.test(value)) out[action.slot] = value;
    }
  }
  return out;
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

// HTML do iframe do emulador. EmulatorJS não roda direto numa SPA (mexe no
// DOM global), então vive num iframe próprio, como a doc oficial recomenda.
//
// CAUSA RAIZ (conferida no emulator.js 4.2.3 do CDN estável): passar a ROM
// ou a BIOS como File QUEBRA o EmulatorJS. Em downloadGameFile (BIOS), o
// caminho HEAD faz assetUrl.split("/") — File não tem split, lança
// TypeError, a promise nunca resolve e startGame nunca é chamado: tela
// preta eterna em todo jogo com BIOS (Neo Geo/Fliperama, PS1). E blob URL
// puro também quebra: getBaseFileName deriva o nome de EJS_gameName, que
// ia SEM extensão — arcade recebia "mslug" em vez de "mslug.zip" e o
// Master System perdia o ".sms".
//
// Desenho que o core aceita (provado lendo o fonte do CDN):
// - ROM: blob URL criada DENTRO do iframe a partir do ArrayBuffer, com
//   EJS_gameName = nome EXATO do arquivo, com extensão ("mslug.zip",
//   "Alex Kidd... [!].sms"). downloadFile busca o blob; getBaseFileName
//   devolve o gameName com extensão; o arquivo entra no FS do core com o
//   nome certo.
// - BIOS: NUNCA EJS_biosUrl com File/blob (nome se perde ou quebra).
//   Vai em EJS_externalFiles com chave "/<nome exato>" e valor blob URL:
//   o GameManager escreve o arquivo nesse caminho exato, sem descompactar
//   (neogeo.zip continua zip, como o FBNeo espera; scph1001-us.bin idem).
// ROM/BIOS hospedada não entra: só ArrayBuffer de arquivo local/pasta
// privada, core do sistema e o CDN oficial.
export const EMULATOR_FILE_MESSAGE = 'arena-emulador-arquivo';
export const EMULATOR_READY_MESSAGE = 'arena-emulador-aguardando-arquivo';
export const EMULATOR_ERROR_MESSAGE = 'arena-emulador-erro';
export const EMULATOR_STAGE_MESSAGE = 'arena-emulador-etapa';

function validLocalFileName(name: string): boolean {
  return typeof name === 'string' && name.length > 0 && name.length <= 255
    && !/[/\\\u0000-\u001f\u007f]/.test(name) && name.trim().length > 0;
}

// Nome genérico que o EmulatorJS usa na chave de settings salvos
// (getCores/getLocalStorageKey do emulator.js 4.2.3 do CDN).
const GENERIC_CORE_NAME: Record<string, string> = {
  mame2003_plus: 'mame', arcade: 'arcade', psx: 'psx', snes: 'snes',
  segaMD: 'segaMD', segaMS: 'segaMS', nes: 'nes', gba: 'gba', gb: 'gb',
  n64: 'n64',
};
export function genericCoreName(core: string): string {
  return GENERIC_CORE_NAME[core] ?? core;
}

export function coreDefaultOptions(core: string): Record<string, string> {
  // Base leve e jogável pra todo sistema (nomes conferidos no
  // emulator.js do CDN): sem shader/rewind pesando, vsync ligado,
  // save de bateria gravado a cada 60s, FPS escondido.
  const base: Record<string, string> = {
    vsync: 'enabled',
    shader: 'disabled',
    rewindEnabled: 'disabled',
    fps: 'hide',
    'save-save-interval': '60',
    'menu-bar-button': 'visible',
  };
  // MAME abre tela de configurações/disclaimer pedindo OK: pular direto
  // ao jogo. Configurações seguem acessíveis pelo menu do EmulatorJS.
  if (core === 'mame2003_plus') return {
    ...base,
    'mame2003-plus_skip_disclaimer': 'enabled',
    'mame2003-plus_skip_warnings': 'enabled',
    // Nome real da opção no core (core_options.c): display_setup, não
    // display_mame_menu — com o nome errado o menu do MAME abria direto.
    'mame2003-plus_display_setup': 'disabled',
  };
  return base;
}

export function buildEmulatorHtml(opts: {
  gameFileName: string;
  gameName: string;
  gameId: number;
  core: string;
  systemId?: EmulatorSystemId;
  biosFileName?: string;
  parentFileName?: string;
  controls?: ControlMapping;
  gamepadControls?: GamepadMapping;
}): string {
  const system = systemById(opts.systemId ?? 'arcade');
  if (!validLocalFileName(opts.gameFileName)) {
    throw new Error('A ROM só pode vir de arquivo local do aparelho do jogador.');
  }
  if (opts.biosFileName && !validLocalFileName(opts.biosFileName)) {
    throw new Error('A BIOS só pode vir de arquivo local do aparelho do jogador.');
  }
  if (opts.parentFileName && !validLocalFileName(opts.parentFileName)) {
    throw new Error('A ROM pai só pode vir da biblioteca do jogador.');
  }
  if (!system.playable) {
    throw new Error(system.shortName + ' ainda não tem core no EmulatorJS estável.');
  }
  if (!isValidCore(system, opts.core)) throw new Error('Core inválido pro ' + system.shortName + '.');
  const diag = jsString(opts.core + ' · ' + opts.gameFileName + (opts.biosFileName ? ' · BIOS ' + opts.biosFileName : ''));
  return [
    '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<style>html,body{margin:0;padding:0;background:#000;height:100%;overflow:hidden;touch-action:none}',
    '#game{width:100%;height:100%}',
    // Nenhum painel de configuração aberto/clicável ao iniciar (celular):
    // settings e menu de contexto do EmulatorJS ficam fora; configurações
    // são pelo menu lateral da Arena. Controles de toque continuam.
    '.ejs_settings_parent,.ejs_context_menu,.ejs_cheat_parent{display:none!important}',
    '.ejs_start_button{width:96px!important;height:96px!important}',
    ...(['psx', 'n64'].includes(opts.core) ? [] : ['.ejs_canvas{image-rendering:pixelated}']),
    '</style></head><body>',
    '<div id="game"></div>',
    '<script>',
    'var arenaDiag = ' + diag + ';',
    'var arenaStage = "aguardando arquivo";',
    'function arenaPost(type, message) { parent.postMessage({ type: type, message: message || "", stage: arenaStage, diag: arenaDiag }, "*"); }',
    'function arenaSetStage(stage) { arenaStage = stage; arenaPost(' + jsString(EMULATOR_STAGE_MESSAGE) + ', stage); }',
    'function arenaErrText(e) { var parts = []; if (e && e.message) parts.push(String(e.message)); if (e && e.filename) parts.push(e.filename.split("/").pop() + ":" + (e.lineno || 0)); if (e && e.error && e.error.stack) parts.push(String(e.error.stack).split("\\n").slice(0, 3).join(" | ")); return parts.join(" · ") || "erro"; }',
    'window.addEventListener("error", function (e) { arenaPost(' + jsString(EMULATOR_ERROR_MESSAGE) + ', arenaErrText(e)); });',
    'window.addEventListener("unhandledrejection", function (e) { var r = e.reason; arenaPost(' + jsString(EMULATOR_ERROR_MESSAGE) + ', String((r && r.stack) || (r && r.message) || r || "erro")); });',
    'EJS_player = "#game";',
    'EJS_core = ' + jsString(opts.core) + ';',
    // gameName COM extensão e nome exato: é dele que o EmulatorJS deriva o
    // nome do arquivo no FS do core quando a ROM vem de blob URL.
    'EJS_gameName = ' + jsString(opts.gameFileName) + ';',
    'EJS_gameID = ' + String(Math.trunc(opts.gameId)) + ';',
    'EJS_pathtodata = ' + jsString(EMULATOR_CDN_DATA) + ';',
    'EJS_language = "pt-BR";',
    'EJS_color = "#d9b66d";',
    'EJS_startOnLoaded = true;',
    'EJS_volume = 0.8;',
    'EJS_alignStartButton = "center";',
    'EJS_backgroundColor = "#000000";',
    'EJS_defaultOptions = ' + JSON.stringify(coreDefaultOptions(opts.core)).replace(/</g, '\\u003c') + ';',
    // Semear settings salvos (mesclando, nossos valores vencem) pra
    // opção valer já na primeira abertura e ajuste antigo não quebrar:
    // - retroarch_core salvo trocava o core escolhido (MAME/FBNeo);
    // - virtual-gamepad desligado deixava celular sem controles;
    // - controlSettings vazio MATAVA teclado/gamepad (loadSettings
    //   substitui os controles pelo salvo) — semear os controles reais.
    'try { var arenaKey = "ejs-" + ' + String(Math.trunc(opts.gameId)) + ' + "-" + ' + jsString(genericCoreName(opts.core)) + ' + "-" + ' + jsString(opts.gameFileName) + ' + "-settings"; var arenaSaved = {}; try { arenaSaved = JSON.parse(localStorage.getItem(arenaKey) || "{}") || {}; } catch (e) {} arenaSaved.settings = Object.assign({}, arenaSaved.settings || {}, EJS_defaultOptions); delete arenaSaved.settings.retroarch_core; if (window.matchMedia && matchMedia("(pointer: coarse)").matches) arenaSaved.settings["virtual-gamepad"] = "enabled"; arenaSaved.controlSettings = ' + JSON.stringify(buildDefaultControls(sanitizeControlMapping(opts.controls), sanitizeGamepadMapping(opts.gamepadControls))).replace(/</g, '\\u003c') + '; if (!Array.isArray(arenaSaved.cheats)) arenaSaved.cheats = []; localStorage.setItem(arenaKey, JSON.stringify(arenaSaved)); } catch (e) {}',
    'EJS_onGameStart = function () { arenaSetStage("jogando"); };',
    'EJS_ready = function () { arenaSetStage("emulador pronto"); };',
    ...((opts.controls || opts.gamepadControls) ? ['EJS_defaultControls = ' + JSON.stringify(buildDefaultControls(sanitizeControlMapping(opts.controls), sanitizeGamepadMapping(opts.gamepadControls))).replace(/</g, '\\u003c') + ';'] : []),
    'EJS_Buttons = { playPause:true, restart:true, mute:true, settings:false, fullscreen:true, saveState:true, loadState:true, screenRecord:false, gamepad:true, cheat:false, volume:true, saveSavFiles:true, loadSavFiles:true, quickSave:true, quickLoad:true, screenshot:false, cacheManager:false, exitEmulation:false };',
    'var arenaStarted = false;',
    'var arenaFileTimer = setTimeout(function () { if (!arenaStarted) arenaPost(' + jsString(EMULATOR_ERROR_MESSAGE) + ', "arquivo-nao-chegou"); }, 20000);',
    // Se o jogo não começar em 90s, avisa com a etapa onde parou (core
    // baixando, ROM recusada etc.) — nunca tela preta muda.
    'var arenaStartTimer = setTimeout(function () { if (arenaStage !== "jogando") arenaPost(' + jsString(EMULATOR_ERROR_MESSAGE) + ', "nao-iniciou"); }, 90000);',
    'window.addEventListener("message", function (e) {',
    '  if (e.source !== parent || !e.data || e.data.type !== ' + jsString(EMULATOR_FILE_MESSAGE) + ') return;',
    '  if (arenaStarted || !e.data.gameData) return;',
    '  arenaStarted = true; clearTimeout(arenaFileTimer);',
    '  arenaSetStage("carregando core e jogo");',
    '  EJS_gameUrl = URL.createObjectURL(new Blob([e.data.gameData]));',
    // BIOS e ROM pai (clone split) via externalFiles: zip inteiro, nome
    // exato, na raiz ao lado da ROM — onde MAME/FBNeo procuram pai/BIOS.
    // EJS_gameParentUrl NÃO serve: downloadGameFile descompacta o pai e
    // espalha os arquivos soltos, sem o zip que o core procura.
    ...((opts.biosFileName || opts.parentFileName) ? [
      '  var arenaExternal = {};',
      ...(opts.biosFileName ? [
        '  if (e.data.biosData) arenaExternal[' + jsString('/' + opts.biosFileName) + '] = URL.createObjectURL(new Blob([e.data.biosData]));',
      ] : []),
      ...(opts.parentFileName ? [
        '  if (e.data.parentData) arenaExternal[' + jsString('/' + opts.parentFileName) + '] = URL.createObjectURL(new Blob([e.data.parentData]));',
      ] : []),
      '  if (Object.keys(arenaExternal).length) EJS_externalFiles = arenaExternal;',
    ] : []),
    '  var s = document.createElement("script");',
    // CDN manda Access-Control-Allow-Origin: * — com crossorigin o
    // navegador entrega mensagem/stack reais em vez de "Script error."
    '  s.crossOrigin = "anonymous";',
    '  s.src = ' + jsString(EMULATOR_LOADER_URL) + ';',
    '  s.onerror = function () { arenaPost(' + jsString(EMULATOR_ERROR_MESSAGE) + ', "cdn"); };',
    '  document.body.appendChild(s);',
    '});',
    'parent.postMessage({ type: ' + jsString(EMULATOR_READY_MESSAGE) + ' }, "*");',
    'window.addEventListener("message", function (e) { var t = e.data && e.data.type; if (t !== "arena-emulador-save" && t !== "arena-emulador-load") return; var words = t === "arena-emulador-save" ? ["save state", "salvar estado", "quick save"] : ["load state", "carregar estado", "quick load"]; var btns = document.querySelectorAll("button, [role=button]"); for (var i = 0; i < btns.length; i++) { var label = ((btns[i].title || "") + " " + (btns[i].getAttribute("aria-label") || "")).toLowerCase(); if (words.some(function (w) { return label.indexOf(w) >= 0; })) { btns[i].click(); parent.postMessage({ type: "arena-emulador-state-ok", action: t }, "*"); return; } } parent.postMessage({ type: "arena-emulador-state-missing", action: t }, "*"); });',
    '</script>',
    '</body></html>',
  ].join('\n');
}
