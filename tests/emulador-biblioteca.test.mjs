// Testes da biblioteca privada de ROMs: só admin lista/baixa do R2 fake;
// jogador comum e deslogado não veem nada; traversal é barrado.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handleAuth } from '../worker/auth.js';
import { handleEmulador, validRomName } from '../worker/emulador.js';

function makeEnv() {
  const sqlite = new DatabaseSync(':memory:');
  for (const file of ['0001_login.sql', '0002_admin.sql', '0003_perfil.sql', '0004_amigos.sql', '0005_online.sql']) {
    sqlite.exec(readFileSync(new URL(`../migrations/${file}`, import.meta.url), 'utf8'));
  }
  const DB = {
    prepare(sql) {
      let params = [];
      return {
        bind(...values) { params = values; return this; },
        async first() { return sqlite.prepare(sql).get(...params) ?? null; },
        async run() {
          const info = sqlite.prepare(sql).run(...params);
          return { success: true, meta: { changes: Number(info.changes) } };
        },
        async all() { return { results: sqlite.prepare(sql).all(...params) }; },
      };
    },
  };
  const files = new Map([
    ['mslug.zip', new TextEncoder().encode('rom-metal-slug')],
    ['kof98.zip', new TextEncoder().encode('rom-kof98-0123456789')],
    ['neogeo.zip', new TextEncoder().encode('bios')],
    ['leiame.txt', new TextEncoder().encode('não é rom')],
    ['pasta/sf2.zip', new TextEncoder().encode('subpasta não lista')],
  ]);
  const ROMS = {
    async list() {
      return {
        objects: [...files.entries()].map(([key, bytes]) => ({ key, size: bytes.length })),
        truncated: false,
      };
    },
    async get(key) {
      const bytes = files.get(key);
      if (!bytes) return null;
      return { body: new Response(bytes).body, size: bytes.length };
    },
  };
  return { DB, ROMS, sqlite };
}

function req(path, cookie) {
  const headers = { origin: 'https://arena.test' };
  if (cookie) headers.cookie = cookie;
  return new Request(`https://arena.test${path}`, { headers });
}
const cookieOf = (res) => (res.headers.get('set-cookie') || '').split(';')[0];
async function register(env, nickname, email, admin = false) {
  const res = await handleAuth(new Request('https://arena.test/api/auth/register', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'https://arena.test' },
    body: JSON.stringify({ nickname, email, password: 'senha-forte-123' }),
  }), env);
  assert.equal(res.status, 201);
  const { user } = await res.clone().json();
  if (admin) env.sqlite.prepare('UPDATE users SET is_admin = 1 WHERE id = ?').run(user.id);
  return { cookie: cookieOf(res), user };
}

test('validRomName: só basename .zip simples', () => {
  assert.equal(validRomName('mslug.zip'), true);
  assert.equal(validRomName('KOF98.ZIP'), true);
  assert.equal(validRomName('../mslug.zip'), false);
  assert.equal(validRomName('pasta/mslug.zip'), false);
  assert.equal(validRomName('..\\mslug.zip'), false);
  assert.equal(validRomName('%2e%2e%2fmslug.zip'), false);
  assert.equal(validRomName('mslug..zip'), false);
  assert.equal(validRomName('.zip'), false);
  assert.equal(validRomName('mslug.7z'), false);
  assert.equal(validRomName(''), false);
  assert.equal(validRomName(null), false);
});

test('admin lista só os .zip da raiz, com tamanho, ordenados', async () => {
  const env = makeEnv();
  const dan = await register(env, 'DanMarkys', 'dan@exemplo.com', true);
  const res = await handleEmulador(req('/api/emulador/roms', dan.cookie), env);
  assert.equal(res.status, 200);
  const { roms } = await res.json();
  assert.deepEqual(roms.map(r => r.name), ['kof98.zip', 'mslug.zip', 'neogeo.zip']);
  assert.ok(roms.every(r => r.size > 0));
});

test('admin baixa a ROM: stream zip, cache privado, sem URL pública', async () => {
  const env = makeEnv();
  const dan = await register(env, 'DanMarkys', 'dan@exemplo.com', true);
  const res = await handleEmulador(req('/api/emulador/roms/mslug.zip', dan.cookie), env);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'application/zip');
  assert.equal(res.headers.get('cache-control'), 'private, no-store');
  assert.equal(await res.text(), 'rom-metal-slug');
  const missing = await handleEmulador(req('/api/emulador/roms/naoexiste.zip', dan.cookie), env);
  assert.equal(missing.status, 404);
});

test('jogador comum: 403 genérico na lista e no download', async () => {
  const env = makeEnv();
  const jogador = await register(env, 'Gladiador', 'g@exemplo.com');
  for (const path of ['/api/emulador/roms', '/api/emulador/roms/mslug.zip']) {
    const res = await handleEmulador(req(path, jogador.cookie), env);
    assert.equal(res.status, 403);
    assert.deepEqual(await res.json(), { error: 'Acesso restrito.' });
  }
});

test('deslogado: 401 na lista e no download', async () => {
  const env = makeEnv();
  for (const path of ['/api/emulador/roms', '/api/emulador/roms/mslug.zip']) {
    const res = await handleEmulador(req(path), env);
    assert.equal(res.status, 401);
  }
});

test('traversal e nomes fora do padrão: 404, nunca entrega', async () => {
  const env = makeEnv();
  const dan = await register(env, 'DanMarkys', 'dan@exemplo.com', true);
  const attempts = [
    '/api/emulador/roms/..%2fmslug.zip',
    '/api/emulador/roms/%2e%2e%2fmslug.zip',
    '/api/emulador/roms/pasta%2fsf2.zip',
    '/api/emulador/roms/leiame.txt',
    '/api/emulador/roms/mslug.zip%00.png',
  ];
  for (const path of attempts) {
    const res = await handleEmulador(req(path, dan.cookie), env);
    assert.equal(res.status, 404, path);
  }
});

test('método errado e rota desconhecida: 404', async () => {
  const env = makeEnv();
  const dan = await register(env, 'DanMarkys', 'dan@exemplo.com', true);
  const post = new Request('https://arena.test/api/emulador/roms', {
    method: 'POST', headers: { cookie: dan.cookie, origin: 'https://arena.test' },
  });
  assert.equal((await handleEmulador(post, env)).status, 404);
  assert.equal((await handleEmulador(req('/api/emulador/outra', dan.cookie), env)).status, 404);
});
