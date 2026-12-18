// MARKYS ARENA GAMES — pasta exclusiva pessoal do dono (R2, só admin).
//
// Bucket markys-arena-roms PRIVADO (sem acesso público/presigned): único
// caminho é esta API, só pra conta is_admin=1 (dan). Jogador comum nem lista
// nem baixa; pra ele os emuladores seguem "traga sua ROM" local.
//
// Estrutura por sistema (pastas criadas por dan no Cloudflare, nomes
// EXATOS): DREAMCAST, GAMEBOY, MASTER SYSTEM, MEGA DRIVE, NINTENDO 64,
// NINTENDO, PS1, SUPER NINTENDO — cada uma com BIOS/COVERS/ROMS/SAVES.
// Arcade ele ainda não criou: o nome esperado é ARCADE (mesmo padrão).
// Compatibilidade com os nomes antigos (psx, snes, megadrive, n64,
// mastersystem, gameboy, nes, dreamcast, arcade), Arcade na raiz e retrô
// direto em <pasta>/<arquivo>: tudo continua listado/baixável (legado),
// sem duplicar — pasta do dan vence nome antigo, que vence arquivo solto.
// Placeholders DAN.txt e objetos-pasta vazios são ignorados.
//
// Sem limitador de arquivos: qualquer nome/formato/tamanho na biblioteca.
// Validação só de segurança: caminho dentro da estrutura conhecida, basename
// simples, sem traversal ("..", barra extra, "%", controle) = 404.
import { json, userFromSession } from './auth.js';

export const LIBRARY_KINDS = ['ROMS', 'BIOS', 'SAVES', 'COVERS'];

// Pasta de cada sistema + nomes de BIOS conhecidos (pra classificar legado).
export const LIBRARY_SYSTEMS = {
  arcade: { folder: 'ARCADE', legacyFolders: ['arcade'], biosNames: ['neogeo.zip'] },
  psx: { folder: 'PS1', legacyFolders: ['psx'], biosNames: ['scph1001.bin', 'scph1001-us.bin', 'scph1001_us.bin', 'scph5500.bin', 'scph5501.bin', 'scph5502.bin', 'scph7001.bin', 'scph7502.bin', 'scph1000.bin'] },
  snes: { folder: 'SUPER NINTENDO', legacyFolders: ['snes'], biosNames: [] },
  megadrive: { folder: 'MEGA DRIVE', legacyFolders: ['megadrive'], biosNames: [] },
  n64: { folder: 'NINTENDO 64', legacyFolders: ['n64'], biosNames: [] },
  mastersystem: { folder: 'MASTER SYSTEM', legacyFolders: ['mastersystem'], biosNames: [] },
  gameboy: { folder: 'GAMEBOY', legacyFolders: ['gameboy'], biosNames: [] },
  nes: { folder: 'NINTENDO', legacyFolders: ['nes'], biosNames: [] },
  dreamcast: { folder: 'DREAMCAST', legacyFolders: ['dreamcast'], biosNames: ['dc_boot.bin', 'dc_flash.bin'] },
};

export function libraryFolders(system) {
  return [system.folder, ...(system.legacyFolders ?? [])];
}

// Placeholder que dan usa pra manter pasta vazia no R2: nunca lista/baixa.
export function isPlaceholderName(name) {
  return typeof name === 'string' && name.toLowerCase() === 'dan.txt';
}

const COVER_EXTENSIONS = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'avif'];

// Basename seguro, qualquer formato: sem barra, sem "..", sem "%", sem
// controle, sem começar com ponto. Acento/espaço/parêntese valem.
export function validFileName(name) {
  if (typeof name !== 'string') return false;
  if (name.length < 1 || name.length > 255) return false;
  if (name.startsWith('.') || name.includes('..')) return false;
  if (/[/\\%\u0000-\u001f\u007f]/.test(name)) return false;
  return name.trim().length > 0;
}

// Compat: nome de ROM válido = basename seguro (sem limitador de extensão).
export function validRomName(name, systemId = 'arcade') {
  return Boolean(LIBRARY_SYSTEMS[systemId]) && validFileName(name);
}

function baseNameOf(name) {
  const dot = name.lastIndexOf('.');
  return (dot > 0 ? name.slice(0, dot) : name).toLowerCase();
}
function extensionOf(name) {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
}

// Caminho válido dentro da estrutura do sistema:
// <PASTA DO DAN>/<KIND>/<nome> (atual), <pasta antiga>/<KIND>/<nome> ou
// legado solto: raiz (arcade) / <pasta>/<nome>. Objeto-pasta vazio
// ("PS1/", "PS1/ROMS", "PS1/ROMS/") e DAN.txt retornam null.
export function parseLibraryPath(path, systemId) {
  const system = LIBRARY_SYSTEMS[systemId];
  if (!system || typeof path !== 'string' || path.includes('%') || path.includes('\\')) return null;
  if (path.endsWith('/')) return null;
  const parts = path.split('/');
  if (parts.some(p => p === '' || p === '.' || p === '..')) return null;
  const name = parts[parts.length - 1];
  if (isPlaceholderName(name)) return null;
  const folders = libraryFolders(system);
  if (parts.length === 3 && folders.includes(parts[0]) && LIBRARY_KINDS.includes(parts[1]) && validFileName(parts[2])) {
    return { kind: parts[1], name: parts[2], path, legacy: parts[0] !== system.folder };
  }
  if (systemId === 'arcade' && parts.length === 1 && validFileName(parts[0])
      && !folders.includes(parts[0]) && !LIBRARY_KINDS.includes(parts[0])) {
    return { kind: legacyKind(system, parts[0]), name: parts[0], path, legacy: true };
  }
  if (parts.length === 2 && folders.includes(parts[0])
      && !LIBRARY_KINDS.includes(parts[1]) && validFileName(parts[1])) {
    return { kind: legacyKind(system, parts[1]), name: parts[1], path, legacy: true };
  }
  return null;
}
function legacyKind(system, name) {
  return system.biosNames.includes(name.toLowerCase()) ? 'BIOS' : 'ROMS';
}

function contentTypeFor(name) {
  const ext = extensionOf(name);
  const types = {
    zip: 'application/zip', iso: 'application/x-iso9660-image',
    png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
    webp: 'image/webp', gif: 'image/gif', avif: 'image/avif',
    txt: 'text/plain; charset=utf-8', json: 'application/json',
  };
  return types[ext] ?? 'application/octet-stream';
}

async function requireAdmin(request, env) {
  if (!env.DB) return { error: json(503, { error: 'Login em configuração.' }) };
  const user = await userFromSession(env.DB, request);
  if (!user) return { error: json(401, { error: 'Entre para continuar.' }) };
  if (user.is_admin !== 1) return { error: json(403, { error: 'Acesso restrito.' }) };
  if (!env.ROMS) return { error: json(503, { error: 'Biblioteca privada em configuração.' }) };
  return { user };
}

async function listPrefix(env, prefix) {
  const objects = [];
  let cursor;
  do {
    const page = await env.ROMS.list({ limit: 1000, cursor, prefix: prefix || undefined });
    objects.push(...(page.objects ?? []));
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return objects;
}

async function listLibrary(env, systemId) {
  const system = LIBRARY_SYSTEMS[systemId];
  // Pasta do dan primeiro, nomes antigos depois, raiz do arcade por
  // último: a ordem é a prioridade na deduplicação abaixo.
  const objects = [];
  for (const folder of libraryFolders(system)) {
    objects.push(...await listPrefix(env, folder + '/'));
  }
  if (systemId === 'arcade') {
    for (const object of await listPrefix(env, '')) {
      if (!object.key.includes('/')) objects.push(object);
    }
  }
  const byKind = { ROMS: new Map(), BIOS: new Map(), SAVES: new Map(), COVERS: new Map() };
  for (const object of objects) {
    const parsed = parseLibraryPath(object.key, systemId);
    if (!parsed) continue;
    const entry = {
      name: parsed.name, size: object.size ?? 0, system: systemId,
      kind: parsed.kind, path: parsed.path, legacy: parsed.legacy,
    };
    const key = parsed.name.toLowerCase();
    const existing = byKind[parsed.kind].get(key);
    // Pasta do dan vence legado; entre legados, o primeiro listado
    // (nome antigo estruturado antes de arquivo solto) fica.
    if (!existing || (existing.legacy && !parsed.legacy)) byKind[parsed.kind].set(key, entry);
  }
  const sorted = kind => [...byKind[kind].values()].sort((a, b) => a.name.localeCompare(b.name));
  const covers = sorted('COVERS');
  const coverByBase = new Map();
  for (const cover of covers) {
    if (COVER_EXTENSIONS.includes(extensionOf(cover.name)) && !coverByBase.has(baseNameOf(cover.name))) {
      coverByBase.set(baseNameOf(cover.name), cover);
    }
  }
  const roms = sorted('ROMS').map(rom => ({ ...rom, cover: coverByBase.get(baseNameOf(rom.name)) ?? null }));
  return json(200, {
    system: systemId,
    folder: system.folder,
    kinds: LIBRARY_KINDS,
    roms,
    bios: sorted('BIOS'),
    saves: sorted('SAVES'),
    covers,
  });
}

async function downloadPath(env, systemId, path) {
  const parsed = parseLibraryPath(path, systemId);
  if (!parsed) return json(404, { error: 'Não encontrado.' });
  const object = await env.ROMS.get(parsed.path);
  if (!object) return json(404, { error: 'Não encontrado.' });
  const ascii = parsed.name.replace(/[^\x20-\x7e]/g, '_').replace(/"/g, '');
  const headers = {
    'content-type': contentTypeFor(parsed.name),
    'cache-control': 'private, no-store',
    'content-disposition': `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(parsed.name)}`,
    'x-content-type-options': 'nosniff',
  };
  if (typeof object.size === 'number') headers['content-length'] = String(object.size);
  return new Response(object.body, { status: 200, headers });
}

export async function handleEmulador(request, env) {
  if (request.method !== 'GET') return json(404, { error: 'Não encontrado.' });
  const { error } = await requireAdmin(request, env);
  if (error) return error;
  const url = new URL(request.url);
  const path = url.pathname;
  if (path === '/api/emulador/roms') {
    const systemId = url.searchParams.get('system') || 'arcade';
    if (!LIBRARY_SYSTEMS[systemId]) return json(404, { error: 'Não encontrado.' });
    return listLibrary(env, systemId);
  }
  // Atual: /api/emulador/arquivo?system=psx&path=PS1/ROMS/jogo.iso
  if (path === '/api/emulador/arquivo') {
    const systemId = url.searchParams.get('system') || 'arcade';
    const filePath = url.searchParams.get('path') || '';
    if (!LIBRARY_SYSTEMS[systemId]) return json(404, { error: 'Não encontrado.' });
    return downloadPath(env, systemId, filePath);
  }
  // Legado: /api/emulador/roms/<nome> (arcade raiz) e /roms/<sistema>/<nome>.
  if (path.startsWith('/api/emulador/roms/')) {
    let rest;
    try { rest = decodeURIComponent(path.slice('/api/emulador/roms/'.length)); }
    catch { return json(404, { error: 'Não encontrado.' }); }
    const parts = rest.split('/');
    if (parts.length === 1) return downloadPath(env, 'arcade', parts[0]);
    if (parts.length === 2 && LIBRARY_SYSTEMS[parts[0]] && parts[0] !== 'arcade') {
      return downloadPath(env, parts[0], parts[0] + '/' + parts[1]);
    }
    if (parts.length === 2) {
      const byFolder = Object.entries(LIBRARY_SYSTEMS)
        .find(([, sys]) => libraryFolders(sys).includes(parts[0]));
      if (byFolder) return downloadPath(env, byFolder[0], parts[0] + '/' + parts[1]);
    }
    return json(404, { error: 'Não encontrado.' });
  }
  return json(404, { error: 'Não encontrado.' });
}
