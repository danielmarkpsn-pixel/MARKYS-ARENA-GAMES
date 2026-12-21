// Testes da biblioteca privada de ROMs: só admin lista/baixa do R2 fake;
// jogador comum e deslogado não veem nada; traversal é barrado.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handleAuth } from '../worker/auth.js';
import { handleEmulador, parseLibraryPath, validRomName } from '../worker/emulador.js';

function makeEnv() {
  const sqlite = new DatabaseSync(':memory:');
  for (const file of ['0001_login.sql', '0002_admin.sql', '0003_perfil.sql', '0004_amigos.sql', '0005_online.sql', '0006_salas_ranking_loja.sql', '0007_avatar_chat_notificacoes.sql']) {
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
    ['psx/jogo-psx.iso', new TextEncoder().encode('rom-psx')],
    ['psx/scph5501.bin', new TextEncoder().encode('bios-psx')],
    ['psx/leiame.txt', new TextEncoder().encode('não é rom')],
    ['snes/jogo-snes.sfc', new TextEncoder().encode('rom-snes')],
    ['snes/sub/jogo.sfc', new TextEncoder().encode('subpasta extra não lista')],
    ['dreamcast/jogo.cdi', new TextEncoder().encode('rom-dc')],
    ['arcade/ROMS/sf2.zip', new TextEncoder().encode('rom-sf2-nova')],
    ['arcade/ROMS/mslug.zip', new TextEncoder().encode('rom-mslug-nova')],
    ['arcade/BIOS/neogeo.zip', new TextEncoder().encode('bios-nova')],
    ['arcade/COVERS/mslug.png', new TextEncoder().encode('capa-mslug')],
    ['arcade/SAVES/mslug.srm', new TextEncoder().encode('save-mslug')],
    ['snes/ROMS/Jogo Acentuado (BR).sfc', new TextEncoder().encode('rom-acentuada')],
    ['snes/COVERS/Jogo Acentuado (BR).jpg', new TextEncoder().encode('capa-acentuada')],
    ['psx/BIOS/scph5501.bin', new TextEncoder().encode('bios-psx-nova')],
    ['psx/SAVES/jogo-psx.mcr', new TextEncoder().encode('save-psx')],
    ['psx/ROMS/qualquer.coisa', new TextEncoder().encode('sem-limitador')],
    // Pastas reais criadas por dan (nomes exatos) + placeholders/vazios.
    ['PS1/ROMS/jogo-dan.iso', new TextEncoder().encode('rom-ps1-dan')],
    ['PS1/BIOS/scph1001-us.bin', new TextEncoder().encode('bios-ps1-dan')],
    ['PS1/ROMS/DAN.txt', new TextEncoder().encode('placeholder')],
    ['PS1/BIOS/DAN.txt', new TextEncoder().encode('placeholder')],
    ['PS1/ROMS/', new Uint8Array()],
    ['PS1/', new Uint8Array()],
    ['SUPER NINTENDO/ROMS/jogo-snes.sfc', new TextEncoder().encode('rom-snes-dan')],
    ['SUPER NINTENDO/COVERS/jogo-snes.png', new TextEncoder().encode('capa-snes-dan')],
    ['DREAMCAST/BIOS/dc_boot.bin', new TextEncoder().encode('bios-dc-boot')],
    ['DREAMCAST/BIOS/dc_flash.bin', new TextEncoder().encode('bios-dc-flash')],
    ['DREAMCAST/ROMS/DAN.txt', new TextEncoder().encode('placeholder')],
    ['DREAMCAST/SAVES/', new Uint8Array()],
    ['NINTENDO/ROMS/jogo-nes.nes', new TextEncoder().encode('rom-nes-dan')],
    ['NINTENDO 64/ROMS/jogo-n64.z64', new TextEncoder().encode('rom-n64-dan')],
    ['DAN.txt', new TextEncoder().encode('placeholder-raiz')],
  ]);
  const ROMS = {
    async list({ prefix } = {}) {
      return {
        objects: [...files.entries()]
          .filter(([key]) => !prefix || key.startsWith(prefix))
          .map(([key, bytes]) => ({ key, size: bytes.length })),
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

test('validRomName: basename seguro, qualquer formato (sem limitador)', () => {
  assert.equal(validRomName('mslug.zip'), true);
  assert.equal(validRomName('jogo.7z'), true);
  assert.equal(validRomName('Jogo Acentuado (BR).sfc', 'snes'), true);
  assert.equal(validRomName('../mslug.zip'), false);
  assert.equal(validRomName('pasta/mslug.zip'), false);
  assert.equal(validRomName('..\\mslug.zip'), false);
  assert.equal(validRomName('%2e%2e%2fmslug.zip'), false);
  assert.equal(validRomName('mslug..zip'), true); // '..' no meio, sem barra: sem traversal
  assert.equal(validRomName('.zip'), false);
  assert.equal(validRomName(''), false);
  assert.equal(validRomName(null), false);
  assert.equal(validRomName('jogo.iso', 'ps2'), false);
});

test('parseLibraryPath: estrutura nova, legado e traversal', () => {
  assert.deepEqual(parseLibraryPath('MAME/ROMS/mslug.zip', 'arcade'),
    { kind: 'ROMS', name: 'mslug.zip', path: 'MAME/ROMS/mslug.zip', legacy: false });
  assert.equal(parseLibraryPath('ARCADE/ROMS/mslug.zip', 'arcade').legacy, true);
  assert.equal(parseLibraryPath('arcade/ROMS/mslug.zip', 'arcade').legacy, true);
  assert.equal(parseLibraryPath('psx/COVERS/jogo.png', 'psx').kind, 'COVERS');
  assert.equal(parseLibraryPath('mslug.zip', 'arcade').legacy, true);
  assert.equal(parseLibraryPath('neogeo.zip', 'arcade').kind, 'BIOS');
  assert.equal(parseLibraryPath('psx/scph5501.bin', 'psx').kind, 'BIOS');
  assert.equal(parseLibraryPath('psx/jogo.iso', 'psx').kind, 'ROMS');
  // Nomes exatos das pastas de dan.
  assert.deepEqual(parseLibraryPath('PS1/BIOS/scph1001-us.bin', 'psx'),
    { kind: 'BIOS', name: 'scph1001-us.bin', path: 'PS1/BIOS/scph1001-us.bin', legacy: false });
  assert.equal(parseLibraryPath('SUPER NINTENDO/ROMS/jogo.sfc', 'snes').legacy, false);
  assert.equal(parseLibraryPath('MEGA DRIVE/ROMS/jogo.md', 'megadrive').kind, 'ROMS');
  assert.equal(parseLibraryPath('NINTENDO 64/ROMS/jogo.z64', 'n64').kind, 'ROMS');
  assert.equal(parseLibraryPath('MASTER SYSTEM/ROMS/jogo.sms', 'mastersystem').kind, 'ROMS');
  assert.equal(parseLibraryPath('GAMEBOY/ROMS/jogo.gba', 'gameboy').kind, 'ROMS');
  assert.equal(parseLibraryPath('NINTENDO/ROMS/jogo.nes', 'nes').kind, 'ROMS');
  assert.equal(parseLibraryPath('DREAMCAST/BIOS/dc_boot.bin', 'dreamcast').kind, 'BIOS');
  // Placeholder e objeto-pasta vazio nunca viram arquivo.
  for (const [bad, sys] of [['PS1/ROMS/DAN.txt', 'psx'], ['PS1/ROMS/dan.txt', 'psx'],
    ['DAN.txt', 'arcade'], ['PS1/', 'psx'], ['PS1/ROMS/', 'psx'], ['PS1/ROMS', 'psx'],
    ['NINTENDO/ROMS/jogo.z64', 'n64'], ['NINTENDO 64/ROMS/jogo.nes', 'nes']]) {
    assert.equal(parseLibraryPath(bad, sys), null, bad);
  }
  for (const bad of ['arcade/ROMS/../mslug.zip', 'arcade/OUTRA/mslug.zip', 'snes/ROMS/jogo.sfc',
    'psx/ROMS/sub/jogo.iso', '/psx/ROMS/jogo.iso', 'psx//jogo.iso', 'psx/ROMS/%2e%2e.zip']) {
    assert.equal(parseLibraryPath(bad, 'psx'), null, bad);
  }
});

test('admin lista pastas novas + legado, capa casada, bios/save separados', async () => {
  const env = makeEnv();
  const dan = await register(env, 'DanMarkys', 'dan@exemplo.com', true);
  const res = await handleEmulador(req('/api/emulador/roms', dan.cookie), env);
  assert.equal(res.status, 200);
  const { roms, bios, saves, covers } = await res.json();
  assert.deepEqual(bios.map(r => r.name), ['neogeo.zip']);
  assert.deepEqual(saves.map(r => r.name), ['mslug.srm']);
  assert.deepEqual(covers.map(r => r.name), ['mslug.png']);
  assert.deepEqual(roms.map(r => r.name), ['kof98.zip', 'leiame.txt', 'mslug.zip', 'sf2.zip']);
  const mslug = roms.find(r => r.name === 'mslug.zip');
  assert.equal(mslug.path, 'arcade/ROMS/mslug.zip');
  assert.equal(mslug.cover.name, 'mslug.png');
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


test('retrô: admin lista estrutura do sistema sem limitador', async () => {
  const env = makeEnv();
  const dan = await register(env, 'DanMarkys', 'dan@exemplo.com', true);
  const psx = await (await handleEmulador(req('/api/emulador/roms?system=psx', dan.cookie), env)).json();
  assert.deepEqual(psx.roms.map(r => r.name), ['jogo-dan.iso', 'jogo-psx.iso', 'leiame.txt', 'qualquer.coisa']);
  assert.deepEqual(psx.bios.map(r => r.name), ['scph1001-us.bin', 'scph5501.bin']);
  assert.equal(psx.bios[0].path, 'PS1/BIOS/scph1001-us.bin');
  assert.equal(psx.folder, 'PS1');
  assert.ok(!JSON.stringify(psx).includes('DAN.txt'));
  assert.deepEqual(psx.saves.map(r => r.name), ['jogo-psx.mcr']);
  const snes = await (await handleEmulador(req('/api/emulador/roms?system=snes', dan.cookie), env)).json();
  assert.deepEqual(snes.roms.map(r => r.name), ['Jogo Acentuado (BR).sfc', 'jogo-snes.sfc']);
  assert.equal(snes.roms[0].cover.name, 'Jogo Acentuado (BR).jpg');
  // Mesmo nome: pasta do dan vence a antiga, sem duplicar.
  const jogoSnes = snes.roms.filter(r => r.name === 'jogo-snes.sfc');
  assert.equal(jogoSnes.length, 1);
  assert.equal(jogoSnes[0].path, 'SUPER NINTENDO/ROMS/jogo-snes.sfc');
  assert.equal(jogoSnes[0].cover.name, 'jogo-snes.png');
  const dc = await (await handleEmulador(req('/api/emulador/roms?system=dreamcast', dan.cookie), env)).json();
  assert.deepEqual(dc.bios.map(r => r.name), ['dc_boot.bin', 'dc_flash.bin']);
  assert.deepEqual(dc.roms.map(r => r.name), ['jogo.cdi']);
  assert.deepEqual(dc.saves, []);
  const nes = await (await handleEmulador(req('/api/emulador/roms?system=nes', dan.cookie), env)).json();
  assert.deepEqual(nes.roms.map(r => r.name), ['jogo-nes.nes']);
  const n64 = await (await handleEmulador(req('/api/emulador/roms?system=n64', dan.cookie), env)).json();
  assert.deepEqual(n64.roms.map(r => r.name), ['jogo-n64.z64']);
  const arcade = await (await handleEmulador(req('/api/emulador/roms', dan.cookie), env)).json();
  assert.ok(arcade.roms.some(r => r.name === 'sf2.zip'));
  const bad = await handleEmulador(req('/api/emulador/roms?system=ps2', dan.cookie), env);
  assert.equal(bad.status, 404);
});

test('retrô: admin baixa da subpasta; comum 403; traversal 404', async () => {
  const env = makeEnv();
  const dan = await register(env, 'DanMarkys', 'dan@exemplo.com', true);
  const jogador = await register(env, 'Gladiador', 'g@exemplo.com');
  const ok = await handleEmulador(req('/api/emulador/roms/psx/jogo-psx.iso', dan.cookie), env);
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get('cache-control'), 'private, no-store');
  assert.equal(await ok.text(), 'rom-psx');
  for (const path of ['/api/emulador/roms?system=psx', '/api/emulador/roms/psx/jogo-psx.iso']) {
    assert.equal((await handleEmulador(req(path, jogador.cookie), env)).status, 403, path);
    assert.equal((await handleEmulador(req(path), env)).status, 401, path);
  }
  for (const path of [
    '/api/emulador/roms/psx/..%2fmslug.zip',
    '/api/emulador/roms/psx/%2e%2e%2fmslug.zip',
    '/api/emulador/roms/snes/sub%2fjogo.sfc',
    '/api/emulador/roms/ps2/jogo.iso',
    '/api/emulador/roms/arcade/mslug.zip',
  ]) {
    assert.equal((await handleEmulador(req(path, dan.cookie), env)).status, 404, path);
  }
});

test('arquivo novo: admin baixa ROMS/BIOS/SAVES/COVERS; comum 403; traversal 404', async () => {
  const env = makeEnv();
  const dan = await register(env, 'DanMarkys', 'dan@exemplo.com', true);
  const jogador = await register(env, 'Gladiador', 'g@exemplo.com');
  const dl = path => handleEmulador(req('/api/emulador/arquivo?system=arcade&path=' + encodeURIComponent(path), dan.cookie), env);
  assert.equal(await (await dl('arcade/ROMS/mslug.zip')).text(), 'rom-mslug-nova');
  assert.equal(await (await dl('arcade/SAVES/mslug.srm')).text(), 'save-mslug');
  const dlPsx = path => handleEmulador(req('/api/emulador/arquivo?system=psx&path=' + encodeURIComponent(path), dan.cookie), env);
  assert.equal(await (await dlPsx('PS1/ROMS/jogo-dan.iso')).text(), 'rom-ps1-dan');
  assert.equal(await (await dlPsx('PS1/BIOS/scph1001-us.bin')).text(), 'bios-ps1-dan');
  assert.equal((await dlPsx('PS1/ROMS/DAN.txt')).status, 404);
  const cover = await dl('arcade/COVERS/mslug.png');
  assert.equal(cover.headers.get('content-type'), 'image/png');
  assert.equal(cover.headers.get('cache-control'), 'private, max-age=31536000, immutable');
  for (const bad of ['arcade/ROMS/../BIOS/neogeo.zip', 'snes/ROMS/jogo.sfc', 'arcade/OUTRA/x.zip', '../mslug.zip']) {
    assert.equal((await dl(bad)).status, 404, bad);
  }
  const path = '/api/emulador/arquivo?system=arcade&path=' + encodeURIComponent('arcade/ROMS/mslug.zip');
  assert.equal((await handleEmulador(req(path, jogador.cookie), env)).status, 403);
  assert.equal((await handleEmulador(req(path), env)).status, 401);
});
