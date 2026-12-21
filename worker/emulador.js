// MARKYS ARENA GAMES — pasta exclusiva pessoal do dono (R2, só admin).
//
// Bucket markys-arena-roms PRIVADO (sem acesso público/presigned): único
// caminho é esta API, só pra conta is_admin=1 (dan). Jogador comum nem lista
// nem baixa; pra ele os emuladores seguem "traga sua ROM" local.
//
// Estrutura por sistema (pastas criadas por dan no Cloudflare, nomes
// EXATOS): DREAMCAST, GAMEBOY, MASTER SYSTEM, MEGA DRIVE, MAME (arcade),
// NINTENDO 64, NINTENDO, PS1, SUPER NINTENDO — cada uma com
// BIOS/COVERS/ROMS/SAVES. Compatibilidade com os nomes antigos (ARCADE,
// arcade, psx, snes, megadrive, n64, mastersystem, gameboy, nes,
// dreamcast), Arcade na raiz e retrô direto em <pasta>/<arquivo>: tudo
// continua listado/baixável (legado), sem duplicar — pasta do dan vence
// nome antigo, que vence arquivo solto. Cada sistema lê SÓ a própria
// pasta (dan renomeou NINTENDO/* → MASTER SYSTEM/* no bucket e recriou a
// NINTENDO vazia: Master System lê só MASTER SYSTEM, NES só NINTENDO).
// Placeholders DAN.txt e objetos-pasta vazios são ignorados.
//
// NES ignora .sms/.gg se algum aparecer na pasta dele (não são ROM dele,
// não executam no core dele). .srm nunca é ROM jogável em nenhum
// sistema: é save, e arquivo .srm achado em ROMS (ou solto) é
// classificado como SAVES.
//
// Sem limitador de arquivos: qualquer nome/formato/tamanho na biblioteca.
// Validação só de segurança: caminho dentro da estrutura conhecida, basename
// simples, sem traversal (segmento "."/"..", barra extra, "%", controle)
// = 404. Espaço, colchete "[!]", parêntese, apóstrofo e acento valem e
// atravessam a rota /arquivo via encodeURIComponent do front.
import { json, userFromSession } from './auth.js';

export const LIBRARY_KINDS = ['ROMS', 'BIOS', 'SAVES', 'COVERS'];

// Pasta de cada sistema + nomes de BIOS conhecidos (pra classificar legado).
export const LIBRARY_SYSTEMS = {
  arcade: { folder: 'MAME', legacyFolders: ['ARCADE', 'arcade', 'mame'], biosNames: ['neogeo.zip'] },
  psx: { folder: 'PS1', legacyFolders: ['psx'], biosNames: ['scph1001.bin', 'scph1001-us.bin', 'scph1001_us.bin', 'scph5500.bin', 'scph5501.bin', 'scph5502.bin', 'scph7001.bin', 'scph7502.bin', 'scph1000.bin'] },
  snes: { folder: 'SUPER NINTENDO', legacyFolders: ['snes'], biosNames: [] },
  megadrive: { folder: 'MEGA DRIVE', legacyFolders: ['megadrive'], biosNames: [] },
  n64: { folder: 'NINTENDO 64', legacyFolders: ['n64'], biosNames: [] },
  mastersystem: { folder: 'MASTER SYSTEM', legacyFolders: ['mastersystem'], biosNames: [] },
  gameboy: { folder: 'GAMEBOY', legacyFolders: ['gameboy'], biosNames: [] },
  // NES não lista .sms/.gg (Master System/Game Gear morando na pasta dele).
  nes: { folder: 'NINTENDO', legacyFolders: ['nes'], biosNames: [], excludeRomExtensions: ['sms', 'gg'] },
  dreamcast: { folder: 'DREAMCAST', legacyFolders: ['dreamcast'], biosNames: ['dc_boot.bin', 'dc_flash.bin'] },
};

// Apelido de sistema na query: dan chama o arcade de MAME.
const SYSTEM_ALIASES = { mame: 'arcade' };
export function resolveSystemId(value) {
  const id = SYSTEM_ALIASES[value] ?? value;
  return LIBRARY_SYSTEMS[id] ? id : null;
}

export function libraryFolders(system) {
  return [system.folder, ...(system.legacyFolders ?? [])];
}

// Placeholder que dan usa pra manter pasta vazia no R2: nunca lista/baixa.
export function isPlaceholderName(name) {
  return typeof name === 'string' && name.toLowerCase() === 'dan.txt';
}

const COVER_EXTENSIONS = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'avif'];
// Save de bateria: nunca ROM jogável, em sistema nenhum.
export const SAVE_EXTENSIONS = ['srm'];

// Basename seguro, qualquer formato: sem barra, sem "%", sem controle, sem
// começar com ponto e sem ser "."/"..". ".." NO MEIO do nome vale (ex.:
// "Jogo... Final.sms"): sem barra não há traversal. Acento, espaço,
// parêntese, colchete e apóstrofo valem.
export function validFileName(name) {
  if (typeof name !== 'string') return false;
  if (name.length < 1 || name.length > 255) return false;
  if (name.startsWith('.')) return false;
  if (/[/\\%\u0000-\u001f\u007f]/.test(name)) return false;
  return name.trim().length > 0;
}

// Compat: nome de ROM válido = basename seguro (sem limitador de extensão).
export function validRomName(name, systemId = 'arcade') {
  return Boolean(resolveSystemId(systemId)) && validFileName(name);
}

function baseNameOf(name) {
  const dot = name.lastIndexOf('.');
  return (dot > 0 ? name.slice(0, dot) : name).toLowerCase();
}
function extensionOf(name) {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
}

// Classificação final de um arquivo dentro do sistema: .srm em ROMS vira
// SAVES; extensão excluída do sistema (ex.: .sms no NES) não é ROM dele
// (null = nem lista nem baixa por este sistema; o sistema dono lê).
function classify(system, kind, name) {
  const ext = extensionOf(name);
  if (kind === 'ROMS' && SAVE_EXTENSIONS.includes(ext)) return 'SAVES';
  if (kind === 'ROMS' && (system.excludeRomExtensions ?? []).includes(ext)) return null;
  return kind;
}

// Caminho válido dentro da estrutura do sistema:
// <PASTA DO DAN>/<KIND>/<nome> (atual), <pasta antiga>/<KIND>/<nome> ou
// legado solto: raiz (arcade) / <pasta>/<nome>. Pasta de outro sistema
// nunca entra (Master System não lê NINTENDO, NES não lê MASTER SYSTEM).
// Objeto-pasta vazio ("PS1/", "PS1/ROMS", "PS1/ROMS/") e DAN.txt = null.
export function parseLibraryPath(path, systemId) {
  const id = resolveSystemId(systemId);
  const system = id ? LIBRARY_SYSTEMS[id] : null;
  if (!system || typeof path !== 'string' || path.includes('%') || path.includes('\\')) return null;
  if (path.endsWith('/')) return null;
  const parts = path.split('/');
  if (parts.some(p => p === '' || p === '.' || p === '..')) return null;
  const name = parts[parts.length - 1];
  if (isPlaceholderName(name)) return null;
  const folders = libraryFolders(system);
  if (parts.length === 3 && folders.includes(parts[0]) && LIBRARY_KINDS.includes(parts[1]) && validFileName(parts[2])) {
    const kind = classify(system, parts[1], parts[2]);
    if (!kind) return null;
    return { kind, name: parts[2], path, legacy: parts[0] !== system.folder };
  }
  if (id === 'arcade' && parts.length === 1 && validFileName(parts[0])
      && !folders.includes(parts[0]) && !LIBRARY_KINDS.includes(parts[0])) {
    const kind = classify(system, legacyKind(system, parts[0]), parts[0]);
    if (!kind) return null;
    return { kind, name: parts[0], path, legacy: true };
  }
  if (parts.length === 2 && folders.includes(parts[0])
      && !LIBRARY_KINDS.includes(parts[1]) && validFileName(parts[1])) {
    const kind = classify(system, legacyKind(system, parts[1]), parts[1]);
    if (!kind) return null;
    return { kind, name: parts[1], path, legacy: true };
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

// Lista TODAS as páginas do prefixo (cursor loop): biblioteca com centenas
// de ROMs não trunca na primeira página do R2. Cursor repetido encerra
// (defesa contra loop infinito se o storage devolver o mesmo cursor).
async function listPrefix(env, prefix, options = {}) {
  const objects = [];
  let cursor;
  const seenCursors = new Set();
  do {
    const page = await env.ROMS.list({
      limit: 1000, cursor, prefix: prefix || undefined, ...options,
    });
    objects.push(...(page.objects ?? []));
    cursor = page.truncated ? page.cursor : undefined;
    if (cursor && seenCursors.has(cursor)) break;
    if (cursor) seenCursors.add(cursor);
  } while (cursor);
  return objects;
}

// Prioridade na deduplicação (menor vence): pasta atual do dan vence
// nome antigo/arquivo solto.
function entryRank(parsed) {
  return parsed.legacy ? 1 : 0;
}

async function listLibrary(env, systemId) {
  const system = LIBRARY_SYSTEMS[systemId];
  // Pasta do dan primeiro, nomes antigos e raiz do arcade por último:
  // a ordem + rank decidem a deduplicação abaixo.
  const objects = [];
  objects.push(...await listPrefix(env, system.folder + '/'));
  for (const folder of system.legacyFolders ?? []) {
    objects.push(...await listPrefix(env, folder + '/'));
  }
  if (systemId === 'arcade') {
    // delimiter: só objetos da raiz, sem varrer o bucket inteiro.
    for (const object of await listPrefix(env, '', { delimiter: '/' })) {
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
    if (!existing || entryRank(parsed) < existing.rank) {
      byKind[parsed.kind].set(key, { entry, rank: entryRank(parsed) });
    }
  }
  const sorted = kind => [...byKind[kind].values()].map(v => v.entry)
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR', { numeric: true }));
  const covers = sorted('COVERS');
  const coverByBase = new Map();
  // Capa otimizada vence: mesmo jogo com .webp (thumb ~90 KB) e .png
  // (~1,7 MB) na pasta — serve a MENOR, senão a biblioteca arrasta.
  for (const cover of covers) {
    if (!COVER_EXTENSIONS.includes(extensionOf(cover.name))) continue;
    const base = baseNameOf(cover.name);
    const atual = coverByBase.get(base);
    if (!atual || (cover.size > 0 && cover.size < atual.size)) coverByBase.set(base, cover);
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

// filename* (RFC 5987): encodeURIComponent deixa ' ( ) * ! ~ crus, e o
// apóstrofo cru quebra o parsing do nome (ex.: "Alex's ... [!].sms").
function encodeFilenameStar(name) {
  return encodeURIComponent(name).replace(/['()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
}

async function downloadPath(env, systemId, path, request) {
  const parsed = parseLibraryPath(path, systemId);
  if (!parsed) return json(404, { error: 'Não encontrado.' });
  // Range: download que parou retoma do byte onde estava, sem recomeçar.
  const rangeMatch = /^bytes=(\d+)-$/.exec(request?.headers.get('range') || '');
  const offset = rangeMatch ? Number(rangeMatch[1]) : 0;
  const object = offset > 0
    ? await env.ROMS.get(parsed.path, { range: { offset } })
    : await env.ROMS.get(parsed.path);
  if (!object) return json(404, { error: 'Não encontrado.' });
  const ascii = parsed.name.replace(/[^\x20-\x7e]/g, '_').replace(/"/g, '');
  // Capa é imagem de vitrine: cache longo no aparelho (private: só o
  // admin logado) e inline pro <img> lazy. ROM/BIOS/save seguem
  // no-store + attachment como sempre.
  const isCover = parsed.kind === 'COVERS';
  const headers = {
    'content-type': contentTypeFor(parsed.name),
    'cache-control': isCover ? 'private, max-age=31536000, immutable' : 'private, no-store',
    'accept-ranges': 'bytes',
    'content-disposition': isCover ? 'inline'
      : `attachment; filename="${ascii}"; filename*=UTF-8''${encodeFilenameStar(parsed.name)}`,
    'x-content-type-options': 'nosniff',
  };
  const size = typeof object.size === 'number' ? object.size : 0;
  if (offset > 0 && size > offset) {
    headers['content-range'] = `bytes ${offset}-${size - 1}/${size}`;
    headers['content-length'] = String(size - offset);
    return new Response(object.body, { status: 206, headers });
  }
  if (size) headers['content-length'] = String(size);
  return new Response(object.body, { status: 200, headers });
}

export async function handleEmulador(request, env) {
  if (request.method !== 'GET') return json(404, { error: 'Não encontrado.' });
  const { error } = await requireAdmin(request, env);
  if (error) return error;
  const url = new URL(request.url);
  const path = url.pathname;
  if (path === '/api/emulador/roms') {
    const systemId = resolveSystemId(url.searchParams.get('system') || 'arcade');
    if (!systemId) return json(404, { error: 'Não encontrado.' });
    return listLibrary(env, systemId);
  }
  // Atual: /api/emulador/arquivo?system=psx&path=PS1/ROMS/jogo.iso
  // O front manda path com encodeURIComponent (espaço/colchete/apóstrofo/
  // acento viram %XX e searchParams devolve o nome exato do R2).
  if (path === '/api/emulador/arquivo') {
    const systemId = resolveSystemId(url.searchParams.get('system') || 'arcade');
    const filePath = url.searchParams.get('path') || '';
    if (!systemId) return json(404, { error: 'Não encontrado.' });
    return downloadPath(env, systemId, filePath, request);
  }
  // Legado: /api/emulador/roms/<nome> (arcade raiz) e /roms/<sistema>/<nome>.
  if (path.startsWith('/api/emulador/roms/')) {
    let rest;
    try { rest = decodeURIComponent(path.slice('/api/emulador/roms/'.length)); }
    catch { return json(404, { error: 'Não encontrado.' }); }
    const parts = rest.split('/');
    if (parts.length === 1) return downloadPath(env, 'arcade', parts[0], request);
    if (parts.length === 2 && LIBRARY_SYSTEMS[parts[0]] && parts[0] !== 'arcade') {
      return downloadPath(env, parts[0], parts[0] + '/' + parts[1], request);
    }
    if (parts.length === 2) {
      const byFolder = Object.entries(LIBRARY_SYSTEMS)
        .find(([, sys]) => libraryFolders(sys).includes(parts[0]));
      if (byFolder) return downloadPath(env, byFolder[0], parts[0] + '/' + parts[1], request);
    }
    return json(404, { error: 'Não encontrado.' });
  }
  return json(404, { error: 'Não encontrado.' });
}
