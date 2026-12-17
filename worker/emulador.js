// MARKYS ARENA GAMES — biblioteca privada de ROMs do dono (R2).
//
// O bucket markys-arena-roms é PRIVADO (sem acesso público, sem URL
// presigned): o único caminho até um arquivo é esta API, e ela só responde
// para a conta com is_admin=1 (o dan). Jogador comum nem lista nem baixa —
// pra ele os emuladores seguem "traga sua ROM" local. O arquivo entregue
// vira blob no navegador do admin e roda no EmulatorJS como ROM local.
//
// Organização no bucket: Arcade na raiz (.zip, como já estava); cada sistema
// retrô na sua subpasta (psx/, snes/, megadrive/, n64/, mastersystem/,
// gameboy/, nes/, dreamcast/), filtrado pelas extensões daquele sistema.
// Traversal continua barrado: sistema é da lista fechada e o nome é basename
// simples com extensão aceita — barra, "..", "%" e subpasta extra = 404.
import { json, userFromSession } from './auth.js';

// Espelho de src/games/emuladorConfig.ts (worker não importa TS): pasta e
// extensões aceitas por sistema. Mudou lá, muda aqui — teste confere a API.
export const LIBRARY_SYSTEMS = {
  arcade: { folder: '', extensions: ['zip'] },
  psx: { folder: 'psx', extensions: ['zip', 'iso', 'bin', 'cue', 'chd', 'pbp'] },
  snes: { folder: 'snes', extensions: ['zip', 'smc', 'sfc'] },
  megadrive: { folder: 'megadrive', extensions: ['zip', 'md', 'gen', 'smd', 'bin'] },
  n64: { folder: 'n64', extensions: ['zip', 'n64', 'z64', 'v64'] },
  mastersystem: { folder: 'mastersystem', extensions: ['zip', 'sms'] },
  gameboy: { folder: 'gameboy', extensions: ['zip', 'gba', 'gb', 'gbc'] },
  nes: { folder: 'nes', extensions: ['zip', 'nes'] },
  dreamcast: { folder: 'dreamcast', extensions: ['zip', 'cdi', 'gdi', 'chd', 'cue'] },
};

const BASE_NAME = /^[A-Za-z0-9][A-Za-z0-9._ ()-]*$/;

export function validRomName(name, systemId = 'arcade') {
  const system = LIBRARY_SYSTEMS[systemId];
  if (!system || typeof name !== 'string') return false;
  if (name.length < 5 || name.length > 160) return false;
  if (name.includes('..') || name.includes('/') || name.includes('\\') || name.includes('%')) return false;
  if (!BASE_NAME.test(name)) return false;
  const dot = name.lastIndexOf('.');
  if (dot <= 0) return false;
  return system.extensions.includes(name.slice(dot + 1).toLowerCase());
}

function contentTypeFor(name) {
  const ext = name.slice(name.lastIndexOf('.') + 1).toLowerCase();
  if (ext === 'zip') return 'application/zip';
  if (ext === 'iso') return 'application/x-iso9660-image';
  return 'application/octet-stream';
}

async function requireAdmin(request, env) {
  if (!env.DB) return { error: json(503, { error: 'Login em configuração.' }) };
  const user = await userFromSession(env.DB, request);
  if (!user) return { error: json(401, { error: 'Entre para continuar.' }) };
  if (user.is_admin !== 1) return { error: json(403, { error: 'Acesso restrito.' }) };
  if (!env.ROMS) return { error: json(503, { error: 'Biblioteca privada em configuração.' }) };
  return { user };
}

async function listRoms(env, systemId) {
  const system = LIBRARY_SYSTEMS[systemId];
  const prefix = system.folder ? system.folder + '/' : '';
  const roms = [];
  let cursor;
  do {
    const page = await env.ROMS.list({ limit: 1000, cursor, prefix: prefix || undefined });
    for (const object of page.objects ?? []) {
      if (!object.key.startsWith(prefix)) continue;
      const name = object.key.slice(prefix.length);
      // Arcade é a raiz: arquivo em subpasta de outro sistema não entra.
      if (!validRomName(name, systemId)) continue;
      roms.push({ name, size: object.size ?? 0, system: systemId });
    }
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  roms.sort((a, b) => a.name.localeCompare(b.name));
  return json(200, { roms, system: systemId });
}

async function downloadRom(env, systemId, name) {
  const system = LIBRARY_SYSTEMS[systemId];
  if (!system || !validRomName(name, systemId)) return json(404, { error: 'Não encontrado.' });
  const key = (system.folder ? system.folder + '/' : '') + name;
  const object = await env.ROMS.get(key);
  if (!object) return json(404, { error: 'Não encontrado.' });
  const headers = {
    'content-type': contentTypeFor(name),
    'cache-control': 'private, no-store',
    'content-disposition': `attachment; filename="${name}"`,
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
    return listRoms(env, systemId);
  }
  if (path.startsWith('/api/emulador/roms/')) {
    let rest;
    try { rest = decodeURIComponent(path.slice('/api/emulador/roms/'.length)); }
    catch { return json(404, { error: 'Não encontrado.' }); }
    // Formas aceitas: <nome> (arcade, raiz) ou <sistema>/<nome> (retrô).
    const parts = rest.split('/');
    if (parts.length === 1) return downloadRom(env, 'arcade', parts[0]);
    if (parts.length === 2 && LIBRARY_SYSTEMS[parts[0]] && parts[0] !== 'arcade') {
      return downloadRom(env, parts[0], parts[1]);
    }
    return json(404, { error: 'Não encontrado.' });
  }
  return json(404, { error: 'Não encontrado.' });
}
