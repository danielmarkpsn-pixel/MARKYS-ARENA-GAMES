// MARKYS ARENA GAMES — biblioteca privada de ROMs do dono (R2).
//
// O bucket markys-arena-roms é PRIVADO (sem acesso público, sem URL
// presigned): o único caminho até um arquivo é esta API, e ela só responde
// para a conta com is_admin=1 (o dan). Jogador comum nem lista nem baixa —
// pra ele o emulador segue "traga sua ROM" local. O arquivo entregue vira
// blob no navegador do admin e roda no EmulatorJS como qualquer ROM local.
import { json, userFromSession } from './auth.js';

const ROM_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*\.zip$/i;

// Nome válido: basename .zip simples, sem caminho. Barra, "..", "%" e
// qualquer separador caem fora — path traversal não passa nem codificado
// (o pathname já vem decodificado pelo URL, e % não está no alfabeto).
export function validRomName(name) {
  return typeof name === 'string'
    && name.length >= 5 && name.length <= 128
    && ROM_NAME.test(name)
    && !name.includes('..');
}

async function requireAdmin(request, env) {
  if (!env.DB) return { error: json(503, { error: 'Login em configuração.' }) };
  const user = await userFromSession(env.DB, request);
  if (!user) return { error: json(401, { error: 'Entre para continuar.' }) };
  if (user.is_admin !== 1) return { error: json(403, { error: 'Acesso restrito.' }) };
  if (!env.ROMS) return { error: json(503, { error: 'Biblioteca privada em configuração.' }) };
  return { user };
}

async function listRoms(env) {
  const roms = [];
  let cursor;
  do {
    const page = await env.ROMS.list({ limit: 1000, cursor });
    for (const object of page.objects ?? []) {
      if (!validRomName(object.key)) continue;
      roms.push({ name: object.key, size: object.size ?? 0 });
    }
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  roms.sort((a, b) => a.name.localeCompare(b.name));
  return json(200, { roms });
}

async function downloadRom(env, name) {
  if (!validRomName(name)) return json(404, { error: 'Não encontrado.' });
  const object = await env.ROMS.get(name);
  if (!object) return json(404, { error: 'Não encontrado.' });
  const headers = {
    'content-type': 'application/zip',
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
  const path = new URL(request.url).pathname;
  if (path === '/api/emulador/roms') return listRoms(env);
  if (path.startsWith('/api/emulador/roms/')) {
    let name;
    try { name = decodeURIComponent(path.slice('/api/emulador/roms/'.length)); }
    catch { return json(404, { error: 'Não encontrado.' }); }
    return downloadRom(env, name);
  }
  return json(404, { error: 'Não encontrado.' });
}
