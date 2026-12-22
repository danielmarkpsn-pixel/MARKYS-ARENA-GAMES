// Configuração dos emuladores (Arcade MAME/FBNeo + Retrô) via EmulatorJS.
// A ROM é sempre do jogador: arquivo local (File com nome+extensão) entregue
// ao iframe do player no aparelho dele. Nada é enviado nem hospedado pela
// Arena pro jogador; o motor EmulatorJS é auto-hospedado no próprio site
// (base no repo, cores no R2), sob demanda, ao abrir a tela.
// Exceção só do dono: a biblioteca privada dele (R2, API só-admin).
//
// Cada sistema declara suas EXIGÊNCIAS de forma explícita (BIOS, formatos,
// tamanho, peso/performance, aparelho recomendado e controles) — elas moram
// nos Detalhes do catálogo; a tela do emulador é biblioteca limpa, sem
// painel de exigências (ordem de dan, referência DuckStation Library).

// Motor auto-hospedado (ordem de dan, 2026-12-19): base em
// public/emulador/data/, cores no R2 markys-arena-emulador servidos pelo
// próprio site em /emulador/data/cores/ com cache longo. Sem CDN externo.
export const EMULATOR_CDN_DATA = '/emulador/data/';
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
// Fusão otimizada pra jogo pesado (Neo Geo clone+pai+BIOS ≈ 86 MB):
// dan relatou travamento no aparelho. Medido com os arquivos reais
// (2026-12-19): kof2002.zip tem 82 MB e as ROMs C/V NÃO comprimem
// (deflate nível 9 = mesmo tamanho), então recomprimir não ganha nada.
// O que travava era memória: a fusão antiga copiava tudo pra arrays na
// heap (partes + saída + blob ≈ 3× 86 MB) na thread principal.
// Esta versão monta o zip final só com REFERÊNCIAS (Blob.slice das
// entradas originais, sem copiar os dados) + diretório central pequeno,
// cedendo a thread a cada entrada e reportando progresso. E enxuga o
// que não é necessário:
// - BIOS Neo Geo: só os 4 arquivos que o FBNeo pede (000-lo.lo,
//   sfix.sfix, sm1.sm1, sp-s3.sp1 via asia-s3.rom) — 73 KB em vez de
//   1,3 MB de uni-bios e variantes que ninguém usa aqui.
// - readme.html/txt fora.
// - Pai: entrada cujo papel (p1/p2/s1/m1/v1/c1...) o clone já traz é
//   descartada (o driver do clone carrega a dele; a do pai é peso morto).
export type ArcadeZipPart = { blob: Blob; kind: 'game' | 'parent' | 'bios' };
const NEOGEO_BIOS_NEEDED = new Set(['000-lo.lo', 'sfix.sfix', 'sm1.sm1', 'asia-s3.rom', 'sp-s3.sp1']);
function arcadeRole(name: string): string | null {
  const m = name.toLowerCase().match(/([psmvc])(\d+)(?:\.[^.]+)?$/);
  return m ? m[1] + m[2] : null;
}
export async function mergeArcadeBlobs(
  parts: ArcadeZipPart[],
  onProgress?: (done: number, total: number) => void,
): Promise<Blob> {
  type Entry = { name: string; local: BlobPart; central: Uint8Array; size: number };
  const seen = new Set<string>();
  const gameRoles = new Set<string>();
  const entries: Entry[] = [];
  const parsed: { part: ArcadeZipPart; list: { name: string; localOff: number; compSize: number; central: Uint8Array }[] }[] = [];
  for (const part of parts) {
    const blob = part.blob;
    const tailSize = Math.min(blob.size, 22 + 65536);
    const tail = new Uint8Array(await blob.slice(blob.size - tailSize).arrayBuffer());
    const tv = new DataView(tail.buffer, tail.byteOffset, tail.byteLength);
    let eocd = -1;
    for (let i = tail.length - 22; i >= 0; i--) {
      if (tv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('zip inválido');
    const count = tv.getUint16(eocd + 10, true);
    const centralOff = tv.getUint32(eocd + 16, true);
    const centralSize = tv.getUint32(eocd + 12, true);
    const central = new Uint8Array(await blob.slice(centralOff, centralOff + centralSize).arrayBuffer());
    const cv = new DataView(central.buffer, central.byteOffset, central.byteLength);
    const list = [];
    let off = 0;
    for (let n = 0; n < count; n++) {
      if (cv.getUint32(off, true) !== 0x02014b50) throw new Error('zip inválido');
      const nameLen = cv.getUint16(off + 28, true);
      const extraLen = cv.getUint16(off + 30, true);
      const commentLen = cv.getUint16(off + 32, true);
      const name = new TextDecoder().decode(central.subarray(off + 46, off + 46 + nameLen));
      list.push({
        name,
        localOff: cv.getUint32(off + 42, true),
        compSize: cv.getUint32(off + 20, true),
        central: central.slice(off, off + 46 + nameLen + extraLen + commentLen),
      });
      off += 46 + nameLen + extraLen + commentLen;
    }
    parsed.push({ part, list });
  }
  const total = parsed.reduce((a, p) => a + p.list.length, 0);
  let done = 0;
  for (const { part, list } of parsed) {
    const isNeogeoBios = part.kind === 'bios'
      && list.some(e => NEOGEO_BIOS_NEEDED.has(e.name.toLowerCase()));
    for (const e of list) {
      done++;
      onProgress?.(done, total);
      const lower = e.name.toLowerCase();
      if (lower.endsWith('/') || /^readme\./.test(lower)) continue;
      if (isNeogeoBios && !NEOGEO_BIOS_NEEDED.has(lower)) continue;
      if (part.kind === 'parent') {
        const role = arcadeRole(e.name);
        if (role && gameRoles.has(role)) continue;
      }
      if (seen.has(lower)) continue;
      // Cabeçalho local (30 bytes + nome/extra) pra saber onde os dados
      // começam; os dados em si entram como slice, sem cópia.
      const head = new Uint8Array(await part.blob.slice(e.localOff, e.localOff + 30).arrayBuffer());
      const hv = new DataView(head.buffer, head.byteOffset, head.byteLength);
      const localLen = 30 + hv.getUint16(26, true) + hv.getUint16(28, true) + e.compSize;
      const addEntry = (name: string, local: BlobPart, central: Uint8Array, size: number) => {
        if (seen.has(name.toLowerCase())) return;
        seen.add(name.toLowerCase());
        entries.push({ name, local, central, size });
        if (part.kind === 'game') {
          const role = arcadeRole(name);
          if (role) gameRoles.add(role);
        }
      };
      addEntry(e.name, part.blob.slice(e.localOff, e.localOff + localLen), e.central, localLen);
      if (lower === 'asia-s3.rom') {
        const alias = 'sp-s3.sp1';
        const enc = new TextEncoder().encode(alias);
        const aliasHead = head.slice();
        const av = new DataView(aliasHead.buffer);
        av.setUint16(26, enc.length, true);
        av.setUint16(28, 0, true);
        const dataOff = e.localOff + 30 + hv.getUint16(26, true) + hv.getUint16(28, true);
        const aliasCentral = e.central.slice(0, 46 + enc.length);
        const acv = new DataView(aliasCentral.buffer);
        acv.setUint16(28, enc.length, true);
        acv.setUint16(30, 0, true);
        acv.setUint16(32, 0, true);
        aliasCentral.set(enc, 46);
        addEntry(alias,
          new Blob([aliasHead as BlobPart, enc as BlobPart, part.blob.slice(dataOff, dataOff + e.compSize)]),
          aliasCentral, 30 + enc.length + e.compSize);
      }
      // Cede a thread: aba não trava durante a fusão.
      await new Promise(r => setTimeout(r, 0));
    }
  }
  const blobParts: BlobPart[] = [];
  const centrals: Uint8Array[] = [];
  let pos = 0;
  for (const e of entries) {
    const central = e.central.slice();
    new DataView(central.buffer, central.byteOffset, central.byteLength).setUint32(42, pos, true);
    centrals.push(central);
    blobParts.push(e.local);
    pos += e.size;
  }
  const centralStart = pos;
  for (const c of centrals) { blobParts.push(c as BlobPart); pos += c.length; }
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, pos - centralStart, true);
  ev.setUint32(16, centralStart, true);
  blobParts.push(eocd as BlobPart);
  return new Blob(blobParts, { type: 'application/zip' });
}


// --- Controle de toque do celular (foto de dan, 2026-12-21) ---
// Tela do jogo em cima, controle embaixo: joystick à esquerda,
// Select/Start no centro, botões do sistema à direita, L/R no topo do
// controle. Slots são os do RetroPad do motor (simulateInput):
// 0=B 1=Y 2=Select 3=Start 4..7=direções 8=A 9=X 10=L 11=R 12=L2 13=R2.
export type PadButton = { label: string; slot: number; pos: string; signed?: number };
export type MobilePad = {
  shoulders: PadButton[]; buttons: PadButton[];
  selectLabel: string | null; startLabel: string;
};
const diamond = (top: PadButton, left: PadButton, right: PadButton, bottom: PadButton) =>
  [{ ...top, pos: 'top' }, { ...left, pos: 'left' }, { ...right, pos: 'right' }, { ...bottom, pos: 'bottom' }];
export function mobilePadFor(systemId: EmulatorSystemId, core: string): MobilePad {
  switch (systemId) {
    case 'snes': return {
      shoulders: [{ label: 'L', slot: 10, pos: 'l' }, { label: 'R', slot: 11, pos: 'r' }],
      buttons: diamond({ label: 'X', slot: 9, pos: '' }, { label: 'Y', slot: 1, pos: '' },
        { label: 'A', slot: 8, pos: '' }, { label: 'B', slot: 0, pos: '' }),
      selectLabel: 'Select', startLabel: 'Start' };
    case 'psx': return {
      shoulders: [{ label: 'L2', slot: 12, pos: 'l2' }, { label: 'L1', slot: 10, pos: 'l' },
        { label: 'R1', slot: 11, pos: 'r' }, { label: 'R2', slot: 13, pos: 'r2' }],
      buttons: diamond({ label: '△', slot: 9, pos: '' }, { label: '□', slot: 1, pos: '' },
        { label: '○', slot: 8, pos: '' }, { label: '✕', slot: 0, pos: '' }),
      selectLabel: 'Select', startLabel: 'Start' };
    case 'megadrive': return {
      shoulders: [],
      buttons: [
        { label: 'X', slot: 10, pos: 'top-left' }, { label: 'Y', slot: 9, pos: 'top' }, { label: 'Z', slot: 11, pos: 'top-right' },
        { label: 'A', slot: 1, pos: 'bottom-left' }, { label: 'B', slot: 0, pos: 'bottom' }, { label: 'C', slot: 8, pos: 'bottom-right' }],
      selectLabel: 'Mode', startLabel: 'Start' };
    case 'n64': return {
      shoulders: [{ label: 'L', slot: 10, pos: 'l' }, { label: 'Z', slot: 12, pos: 'z' }, { label: 'R', slot: 11, pos: 'r' }],
      buttons: [
        { label: 'C▲', slot: 17, pos: 'top', signed: -32767 }, { label: 'C◀', slot: 16, pos: 'left', signed: -32767 },
        { label: 'C▶', slot: 16, pos: 'right', signed: 32767 }, { label: 'C▼', slot: 17, pos: 'bottom', signed: 32767 },
        { label: 'B', slot: 1, pos: 'bottom-left' }, { label: 'A', slot: 0, pos: 'bottom-right' }],
      selectLabel: null, startLabel: 'Start' };
    case 'arcade': return {
      shoulders: [],
      buttons: [
        { label: 'A', slot: 0, pos: 'bottom-left' }, { label: 'B', slot: 8, pos: 'bottom' },
        { label: 'C', slot: 1, pos: 'bottom-right' }, { label: 'D', slot: 9, pos: 'top' }],
      selectLabel: '🪙 Ficha', startLabel: '▶ Start' };
    case 'mastersystem': return {
      shoulders: [],
      buttons: [{ label: '1', slot: 0, pos: 'left' }, { label: '2', slot: 8, pos: 'right' }],
      selectLabel: null, startLabel: 'Pause' };
    case 'gameboy': return core === 'gba' ? {
      shoulders: [{ label: 'L', slot: 10, pos: 'l' }, { label: 'R', slot: 11, pos: 'r' }],
      buttons: [{ label: 'B', slot: 0, pos: 'left' }, { label: 'A', slot: 8, pos: 'right' }],
      selectLabel: 'Select', startLabel: 'Start' } : {
      shoulders: [],
      buttons: [{ label: 'B', slot: 0, pos: 'left' }, { label: 'A', slot: 8, pos: 'right' }],
      selectLabel: 'Select', startLabel: 'Start' };
    default: return { // nes
      shoulders: [],
      buttons: [{ label: 'B', slot: 0, pos: 'left' }, { label: 'A', slot: 8, pos: 'right' }],
      selectLabel: 'Select', startLabel: 'Start' };
  }
}
// Visual de cada controle seguindo o controle REAL do sistema (dan,
// 2026-12-21): forma e cores desenhadas em CSS, sem imagem nem nome de
// marca. A classe skin-* no pad escolhe o desenho em styles.css.
export type PadSkin = 'snes' | 'psx' | 'megadrive' | 'n64' | 'arcade'
  | 'mastersystem' | 'gba' | 'gb' | 'nes';
export function padSkinFor(systemId: EmulatorSystemId, core: string): PadSkin {
  if (systemId === 'gameboy') return core === 'gba' ? 'gba' : 'gb';
  if (systemId === 'dreamcast') return 'arcade';
  return systemId;
}
// Classe por botão pro CSS pintar cada um na cor do controle real
// (ex.: X/Y lilás e A/B roxo no SNES, símbolos coloridos no PS1).
export function padButtonClass(label: string): string {
  const map: Record<string, string> = {
    '△': 'triangulo', '□': 'quadrado', '○': 'circulo', '✕': 'xis',
    '🪙 Ficha': 'ficha', '▶ Start': 'start', 'C▲': 'c-cima', 'C◀': 'c-esquerda', 'C▶': 'c-direita', 'C▼': 'c-baixo',
  };
  return 'btn-' + (map[label] ?? label.toLowerCase());
}
export const EMULATOR_COMMAND_MESSAGE = 'arena-emu-comando';

export const EMULATOR_ERROR_MESSAGE = 'arena-emulador-erro';
export const EMULATOR_STAGE_MESSAGE = 'arena-emulador-etapa';

function validLocalFileName(name: string): boolean {
  return typeof name === 'string' && name.length > 0 && name.length <= 255
    && !/[/\\\u0000-\u001f\u007f]/.test(name) && name.trim().length > 0;
}
function validBlobUrl(url: string): boolean {
  return typeof url === 'string' && url.startsWith('blob:') && !/["'<>\s]/.test(url);
}

// Qualidade do player (menu Qualidade, celular e PC): 'leve' corta o
// que mais pesa no navegador; 'normal' é o visual cheio. N64 e PS1
// nascem em 'leve' (são os que engasgam); os demais, 'normal'.
// N64 (mupen64plus_next/GLideN64): resolução interna é o maior custo
// (320x240 = nativo), MSAA/FXAA/filtro de textura fora, RSP HLE (LLE é
// muito mais pesado), RDP GLideN64 (Angrylion/ParaLLEl são precisos e
// lentos), dynarec pedido (no WebAssembly o core cai pro interpretador
// em cache se não houver JIT — não há como forçar), FrameDuping ligado
// (sem ele o core segura o ritmo e o FPS despenca), cópia de depth
// desligada e blending menos preciso (efeitos podem falhar em alguns
// jogos — é o preço do leve; Normal volta tudo).
// PS1 (pcsx_rearmed): frameskip automático por limiar só pula quadro
// quando o áudio ameaça falhar, dithering fora, sem thread de GPU
// (WebAssembly sem threads aqui — ver EJS_threads abaixo).
export type EmulatorQuality = 'leve' | 'normal';
export function defaultQualityFor(systemId: EmulatorSystemId): EmulatorQuality {
  return systemId === 'n64' || systemId === 'psx' ? 'leve' : 'normal';
}
export function coreDefaultOptions(
  core: string,
  quality: EmulatorQuality = 'normal',
  systemId?: EmulatorSystemId,
): Record<string, string> | null {
  if (core === 'mame2003_plus') {
    return {
      'mame2003-plus_skip_disclaimer': 'enabled',
      'mame2003-plus_skip_warnings': 'enabled',
      'mame2003-plus_display_setup': 'disabled',
    };
  }
  if (systemId === 'n64' || core === 'n64') {
    const leve = quality === 'leve';
    return {
      'mupen64plus-cpucore': 'dynamic_recompiler',
      'mupen64plus-rspmode': 'HLE',
      'mupen64plus-rsp-plugin': 'hle',
      'mupen64plus-rdp-plugin': 'gliden64',
      'mupen64plus-aspect': '4:3',
      'mupen64plus-43screensize': leve ? '320x240' : '640x480',
      'mupen64plus-169screensize': leve ? '640x360' : '1280x720',
      'mupen64plus-MultiSampling': '0',
      'mupen64plus-FXAA': 'False',
      'mupen64plus-txEnhancementMode': 'None',
      'mupen64plus-txFilterMode': 'None',
      'mupen64plus-FrameDuping': 'True',
      'mupen64plus-EnableCopyColorToRDRAM': 'Async',
      'mupen64plus-EnableCopyDepthToRDRAM': leve ? 'Off' : 'Software',
      'mupen64plus-EnableLegacyBlending': leve ? 'True' : 'False',
      'mupen64plus-ThreadedRenderer': leve ? 'True' : 'False',
    };
  }
  if (systemId === 'psx' || core === 'psx') {
    const leve = quality === 'leve';
    return {
      'pcsx_rearmed_frameskip_type': leve ? 'auto_threshold' : 'disabled',
      'pcsx_rearmed_frameskip_threshold': '33',
      'pcsx_rearmed_dithering': leve ? 'disabled' : 'enabled',
      'pcsx_rearmed_gpu_thread_rendering': 'disabled',
      'pcsx_rearmed_duping_enable': 'enabled',
    };
  }
  return null;
}

export function buildEmulatorHtml(opts: {
  gameFileName: string;
  gameUrl: string;
  gameId: number;
  core: string;
  systemId?: EmulatorSystemId;
  bios?: { name: string; url: string };
  parent?: { name: string; url: string };
  quality?: EmulatorQuality;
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
  const defaultOptions = coreDefaultOptions(opts.core, opts.quality ?? defaultQualityFor(system.id), system.id);
  return [
    '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<style>html,body{margin:0;padding:0;background:#000;height:100%;overflow:hidden}',
    '#game{width:100%;height:100%}',
    // Celular: controle é o nosso (fora do iframe, embaixo da tela); o
    // virtual gamepad e a barra do motor saem pra não duplicar.
    '@media (max-width:720px){.ejs_virtualGamepad_parent,.ejs_menu_bar,.ejs_menu_button,.ejs_virtualGamepad_open{display:none!important}}',
    '</style></head><body>',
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
    // Limpeza única dos ajustes semeados pelas versões quebradas do
    // player (settings gravados à mão, webgl2/core antigos): eles
    // moram no localStorage do aparelho e sobrevivem ao deploy novo,
    // então o jogo seguia sem carregar mesmo com o código corrigido.
    'try { if (localStorage.getItem("arena-ejs-limpeza") !== "1") {'
      + ' Object.keys(localStorage).filter(function (k) { return k === "ejs-settings" || /^ejs-.*-settings$/.test(k); })'
      + '.forEach(function (k) { localStorage.removeItem(k); });'
      + ' localStorage.setItem("arena-ejs-limpeza", "1"); } } catch (e) {}',
    // Sem bancos do motor (IndexedDB de ROM/BIOS/core): gravar zip
    // fundido de 83 MB (clone Neo Geo) congela o aparelho e cache
    // velho de core/ROM das versões quebradas volta a assombrar.
    // Core vem do nosso Cloudflare com cache HTTP imutável; save
    // state é banco separado e continua. ATENÇÃO à caixa: o loader
    // lê EJS_CacheLimit (C maiúsculo) — EJS_cacheLimit era ignorado
    // e o motor gravava a ROM pesada mesmo assim (provado lendo o
    // loader.js auto-hospedado, 2026-12-19).
    'EJS_CacheLimit = 0;',
    'EJS_disableDatabases = true;',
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
    // Ponte do controle do celular: a tela (pai) manda toque/comando e
    // aqui vira entrada de verdade no motor (simulateInput do RetroPad,
    // pausar/reiniciar/salvar/carregar estado do próprio EmulatorJS).
    'window.addEventListener("message", function (e) {',
    '  var d = e.data; if (!d || d.type !== "arena-emu-comando") return;',
    '  var emu = window.EJS_emulator; if (!emu || !emu.gameManager) return;',
    '  try {',
    '    if (d.acao === "input") emu.gameManager.simulateInput(0, d.slot | 0, typeof d.valor === "number" ? d.valor : d.valor ? 1 : 0);',
    '    else if (d.acao === "pausar" && emu.togglePlaying) emu.togglePlaying();',
    '    else if (d.acao === "reiniciar") emu.gameManager.restart();',
    '    else if (d.acao === "salvar") emu.gameManager.quickSave(1);',
    '    else if (d.acao === "carregar") emu.gameManager.quickLoad(1);',
    '  } catch (err) {}',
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
