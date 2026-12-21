// Regressão "emuladores não executam": pasta MAME do arcade, cada sistema
// só na própria pasta (Master System ≠ NINTENDO), nomes especiais ponta a
// ponta, paginação do R2, .srm fora das ROMs, core pela extensão e ROM
// entregue ao player como File com nome+extensão (blob sem nome não roda).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handleAuth } from '../worker/auth.js';
import { handleEmulador, parseLibraryPath } from '../worker/emulador.js';
import {
  buildEmulatorHtml,
  checkRomFile, coreForFile, displayNameOf, favoriteKeyForLibrary, parentSetFor,
  isSaveFileName, mergeArcadeBlobs, pickAutoBios, sanitizeFavorites, systemById,
} from '../src/games/emuladorConfig.ts';

const SPECIAL = "Alex Kidd in Miracle World (USA, Europe) [!].sms";
const SPECIAL_COVER = "Alex Kidd in Miracle World (USA, Europe) [!].png";
const APOSTROPHE = "Wonder Boy III - The Dragon's Trap (USA) [!].sms";

function makeEnv(extraFiles = [], { maxPage = Infinity } = {}) {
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
  const enc = new TextEncoder();
  const files = new Map([
    // Arcade na pasta que dan criou: MAME (não ARCADE).
    ['MAME/ROMS/mslug.zip', enc.encode('rom-mslug')],
    ['MAME/ROMS/kof98.zip', enc.encode('rom-kof98')],
    ['MAME/BIOS/neogeo.zip', enc.encode('bios-neogeo')],
    ['MAME/COVERS/mslug.png', enc.encode('capa-mslug')],
    ['MAME/SAVES/mslug.srm', enc.encode('save-mslug')],
    ['ARCADE/ROMS/mslug.zip', enc.encode('rom-mslug-legado')],
    // Master System na pasta própria, nomes especiais reais do set.
    [`MASTER SYSTEM/ROMS/${SPECIAL}`, enc.encode('rom-alex-kidd')],
    [`MASTER SYSTEM/ROMS/${APOSTROPHE}`, enc.encode('rom-wonder-boy')],
    [`MASTER SYSTEM/COVERS/${SPECIAL_COVER}`, enc.encode('capa-alex-kidd')],
    ['MASTER SYSTEM/ROMS/Sonic the Hedgehog (UE) [!].gg', enc.encode('rom-sonic-gg')],
    ['MASTER SYSTEM/ROMS/Alex Kidd.srm', enc.encode('save-alex')],
    // NES na pasta própria; .sms/.gg/.srm intrusos não viram ROM de NES.
    ['NINTENDO/ROMS/Super Mario Bros. (World).nes', enc.encode('rom-mario')],
    ['NINTENDO/ROMS/Intruso (USA) [!].sms', enc.encode('rom-intruso-sms')],
    ['NINTENDO/ROMS/Intruso.gg', enc.encode('rom-intruso-gg')],
    ['NINTENDO/ROMS/Super Mario Bros.srm', enc.encode('save-mario')],
    ['NINTENDO/ROMS/DAN.txt', enc.encode('placeholder')],
    ...extraFiles,
  ]);
  let listCalls = 0;
  const ROMS = {
    async list({ prefix, cursor, limit = 1000, delimiter } = {}) {
      listCalls++;
      let keys = [...files.keys()].filter(k => !prefix || k.startsWith(prefix)).sort();
      if (delimiter) keys = keys.filter(k => !k.slice((prefix ?? '').length).includes(delimiter));
      const pageSize = Math.min(limit, maxPage);
      const start = cursor ? Number(cursor) : 0;
      const page = keys.slice(start, start + pageSize);
      const truncated = start + pageSize < keys.length;
      return {
        objects: page.map(key => ({ key, size: files.get(key).length })),
        truncated,
        cursor: truncated ? String(start + pageSize) : undefined,
      };
    },
    async get(key) {
      const bytes = files.get(key);
      if (!bytes) return null;
      return { body: new Response(bytes).body, size: bytes.length };
    },
  };
  return { DB, ROMS, sqlite, listCalls: () => listCalls };
}

function req(path, cookie) {
  const headers = { origin: 'https://arena.test' };
  if (cookie) headers.cookie = cookie;
  return new Request(`https://arena.test${path}`, { headers });
}
async function registerAdmin(env) {
  const res = await handleAuth(new Request('https://arena.test/api/auth/register', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'https://arena.test' },
    body: JSON.stringify({ nickname: 'DanMarkys', email: 'dan@exemplo.com', password: 'senha-forte-123' }),
  }), env);
  assert.equal(res.status, 201);
  const { user } = await res.clone().json();
  env.sqlite.prepare('UPDATE users SET is_admin = 1 WHERE id = ?').run(user.id);
  return (res.headers.get('set-cookie') || '').split(';')[0];
}
// URL exatamente como o front monta (Emulador.tsx fetchLibraryFile).
const arquivoUrl = (system, path) =>
  '/api/emulador/arquivo?system=' + encodeURIComponent(system) + '&path=' + encodeURIComponent(path);

test('parse: MAME é o arcade; cada sistema só na própria pasta', () => {
  assert.deepEqual(parseLibraryPath('MAME/ROMS/mslug.zip', 'arcade'),
    { kind: 'ROMS', name: 'mslug.zip', path: 'MAME/ROMS/mslug.zip', legacy: false });
  assert.equal(parseLibraryPath('MAME/BIOS/neogeo.zip', 'arcade').kind, 'BIOS');
  assert.equal(parseLibraryPath('MAME/COVERS/mslug.png', 'arcade').kind, 'COVERS');
  assert.equal(parseLibraryPath('MAME/SAVES/mslug.srm', 'arcade').kind, 'SAVES');
  assert.equal(parseLibraryPath('ARCADE/ROMS/mslug.zip', 'arcade').legacy, true);
  // Master System lê SÓ MASTER SYSTEM; NES lê SÓ NINTENDO (ordem de dan).
  assert.equal(parseLibraryPath(`MASTER SYSTEM/ROMS/${SPECIAL}`, 'mastersystem').kind, 'ROMS');
  assert.equal(parseLibraryPath(`NINTENDO/ROMS/${SPECIAL}`, 'mastersystem'), null);
  assert.equal(parseLibraryPath('MASTER SYSTEM/ROMS/jogo.nes', 'nes'), null);
  assert.equal(parseLibraryPath('NINTENDO/ROMS/jogo.nes', 'nes').kind, 'ROMS');
  // .sms/.gg não são ROM de NES; .srm nunca é ROM (vira SAVES).
  assert.equal(parseLibraryPath('NINTENDO/ROMS/jogo.sms', 'nes'), null);
  assert.equal(parseLibraryPath('NINTENDO/ROMS/jogo.gg', 'nes'), null);
  assert.equal(parseLibraryPath('NINTENDO/ROMS/jogo.srm', 'nes').kind, 'SAVES');
  assert.equal(parseLibraryPath('MASTER SYSTEM/ROMS/jogo.srm', 'mastersystem').kind, 'SAVES');
  assert.equal(parseLibraryPath('MAME/ROMS/mslug.srm', 'arcade').kind, 'SAVES');
  assert.equal(parseLibraryPath('jogo.srm', 'arcade').kind, 'SAVES');
});

test('arcade lista a pasta MAME, BIOS neogeo automática, MAME vence legado', async () => {
  const env = makeEnv();
  const cookie = await registerAdmin(env);
  const data = await (await handleEmulador(req('/api/emulador/roms?system=arcade', cookie), env)).json();
  assert.equal(data.folder, 'MAME');
  assert.deepEqual(data.roms.map(r => r.name), ['kof98.zip', 'mslug.zip']);
  assert.equal(data.roms.find(r => r.name === 'mslug.zip').path, 'MAME/ROMS/mslug.zip');
  assert.equal(data.roms.find(r => r.name === 'mslug.zip').cover.path, 'MAME/COVERS/mslug.png');
  assert.deepEqual(data.bios.map(r => r.path), ['MAME/BIOS/neogeo.zip']);
  assert.deepEqual(data.saves.map(r => r.name), ['mslug.srm']);
  // Apelido system=mame resolve pro arcade; BIOS baixa pela rota arquivo.
  const alias = await (await handleEmulador(req('/api/emulador/roms?system=mame', cookie), env)).json();
  assert.equal(alias.system, 'arcade');
  const bios = await handleEmulador(req(arquivoUrl('arcade', 'MAME/BIOS/neogeo.zip'), cookie), env);
  assert.equal(bios.status, 200);
  assert.equal(await bios.text(), 'bios-neogeo');
  // BIOS automática do front escolhe a neogeo.zip da pasta MAME/BIOS.
  assert.equal(pickAutoBios(systemById('arcade'), data.bios).path, 'MAME/BIOS/neogeo.zip');
});

test('Master System lista .sms/.gg da pasta própria; NES ignora intrusos e .srm', async () => {
  const env = makeEnv();
  const cookie = await registerAdmin(env);
  const ms = await (await handleEmulador(req('/api/emulador/roms?system=mastersystem', cookie), env)).json();
  assert.deepEqual(ms.roms.map(r => r.name), [SPECIAL, 'Sonic the Hedgehog (UE) [!].gg', APOSTROPHE].sort(
    (a, b) => a.localeCompare(b, 'pt-BR', { numeric: true })));
  assert.ok(ms.roms.every(r => r.path.startsWith('MASTER SYSTEM/ROMS/')));
  assert.ok(!JSON.stringify(ms).includes('Intruso'), 'nada da pasta NINTENDO no Master System');
  assert.deepEqual(ms.saves.map(r => r.name), ['Alex Kidd.srm']);
  const alex = ms.roms.find(r => r.name === SPECIAL);
  assert.equal(alex.cover.path, `MASTER SYSTEM/COVERS/${SPECIAL_COVER}`);

  const nes = await (await handleEmulador(req('/api/emulador/roms?system=nes', cookie), env)).json();
  assert.deepEqual(nes.roms.map(r => r.name), ['Super Mario Bros. (World).nes']);
  assert.deepEqual(nes.saves.map(r => r.name), ['Super Mario Bros.srm']);
  assert.ok(!JSON.stringify(nes).includes('Intruso'));
  assert.ok(!JSON.stringify(nes).includes('DAN.txt'));
  // Download cruzado não existe: .sms da NINTENDO não baixa por nenhum dos dois.
  for (const system of ['mastersystem', 'nes']) {
    const res = await handleEmulador(req(arquivoUrl(system, 'NINTENDO/ROMS/Intruso (USA) [!].sms'), cookie), env);
    assert.equal(res.status, 404, system);
  }
});

test('nomes especiais ponta a ponta: listagem, capa, download, favorito, player', async () => {
  const env = makeEnv();
  const cookie = await registerAdmin(env);
  const ms = await (await handleEmulador(req('/api/emulador/roms?system=mastersystem', cookie), env)).json();
  const alex = ms.roms.find(r => r.name === SPECIAL);
  // Download da ROM e da capa com a URL que o front monta.
  const rom = await handleEmulador(req(arquivoUrl('mastersystem', alex.path), cookie), env);
  assert.equal(rom.status, 200);
  assert.equal(await rom.text(), 'rom-alex-kidd');
  const cover = await handleEmulador(req(arquivoUrl('mastersystem', alex.cover.path), cookie), env);
  assert.equal(cover.status, 200);
  assert.equal(cover.headers.get('content-type'), 'image/png');
  // Apóstrofo: baixa e o filename* vem percent-encoded (não quebra o header).
  const wonder = ms.roms.find(r => r.name === APOSTROPHE);
  const dl = await handleEmulador(req(arquivoUrl('mastersystem', wonder.path), cookie), env);
  assert.equal(dl.status, 200);
  assert.equal(await dl.text(), 'rom-wonder-boy');
  assert.ok(dl.headers.get('content-disposition').includes('%27'), 'apóstrofo encoded no filename*');
  // Favorito: chave com caminho especial sobrevive JSON/localStorage.
  const fav = favoriteKeyForLibrary(alex.path);
  assert.deepEqual(sanitizeFavorites(JSON.parse(JSON.stringify([fav]))), [fav]);
  // Player: nome de exibição, core e HTML com o nome exato do arquivo.
  assert.equal(displayNameOf(SPECIAL), 'Alex Kidd in Miracle World (USA, Europe) [!]');
  assert.equal(coreForFile(systemById('mastersystem'), SPECIAL), 'segaMS');
  const html = buildEmulatorHtml({
    gameFileName: SPECIAL,
    gameUrl: 'blob:http://arena.local/rom',
    gameId: 42, core: 'segaMS', systemId: 'mastersystem',
  });
  assert.ok(html.includes('EJS_gameUrl = "blob:http://arena.local/rom"'), 'gameUrl direto');
  assert.ok(html.includes('EJS_gameName = "' + SPECIAL + '"'), 'nome exato com extensão');
  assert.ok(!html.includes('controlSettings'), 'sem settings semeados (só a limpeza única)');
});

test('MAME pula disclaimer/menu via defaultOptions; resto é padrão do motor', () => {
  const html = buildEmulatorHtml({
    gameFileName: 'mslug.zip', gameUrl: 'blob:http://arena.local/rom', gameId: 7,
    core: 'mame2003_plus', systemId: 'arcade',
    bios: { name: 'neogeo.zip', url: 'blob:http://arena.local/bios' },
  });
  assert.ok(html.includes('mame2003-plus_skip_disclaimer'));
  assert.ok(html.includes('mame2003-plus_skip_warnings'));
  assert.ok(html.includes('mame2003-plus_display_setup'), 'nome real da opção do core');
  assert.ok(!html.includes('display_mame_menu'), 'nome errado não volta');
  assert.ok(html.includes('EJS_defaultOptions'));
  const fbneo = buildEmulatorHtml({
    gameFileName: 'mslug.zip', gameUrl: 'blob:http://arena.local/rom', gameId: 7,
    core: 'arcade', systemId: 'arcade',
  });
  assert.ok(!fbneo.includes('skip_disclaimer'));
  assert.ok(!fbneo.includes('EJS_defaultOptions'), 'FBNeo sem ajuste nosso');
  for (const h of [html, fbneo]) {
    assert.ok(!h.includes('controlSettings'), 'nenhum settings semeado (só a limpeza única)');
    assert.ok(!h.includes('EJS_defaultControls'), 'controles padrão');
    assert.ok(!h.includes('EJS_Buttons'), 'menu/botões padrão do motor');
    assert.ok(!h.includes('ejs_settings_parent'), 'painel de settings não é escondido');
  }
});
test('paginação R2: ~300 ROMs não truncam (cursor loop)', async () => {
  const enc = new TextEncoder();
  const extra = Array.from({ length: 300 }, (_, i) => [
    `MASTER SYSTEM/ROMS/Jogo ${String(i).padStart(3, '0')} (USA) [!].sms`, enc.encode('rom-' + i),
  ]);
  const env = makeEnv(extra, { maxPage: 37 });
  const cookie = await registerAdmin(env);
  const ms = await (await handleEmulador(req('/api/emulador/roms?system=mastersystem', cookie), env)).json();
  assert.equal(ms.roms.length, 303);
  assert.ok(ms.roms.some(r => r.name === 'Jogo 299 (USA) [!].sms'));
  assert.ok(env.listCalls() > 5, 'listou várias páginas: ' + env.listCalls());
});

test('core pela extensão sem resetar a escolha do jogador', () => {
  const arcade = systemById('arcade');
  // .zip ambíguo preserva FBNeo ⇄ MAME 2003 escolhido no painel.
  assert.equal(coreForFile(arcade, 'mslug.zip', 'mame2003_plus'), 'mame2003_plus');
  assert.equal(coreForFile(arcade, 'mslug.zip', 'arcade'), 'arcade');
  assert.equal(coreForFile(arcade, 'mslug.zip'), 'arcade'); // FBNeo padrão: romset moderno de dan
  assert.equal(coreForFile(arcade, 'mslug.zip', 'core-lixo'), 'arcade');
  const gb = systemById('gameboy');
  assert.equal(coreForFile(gb, 'jogo.zip', 'gb'), 'gb');
  assert.equal(coreForFile(gb, 'jogo.gba', 'gb'), 'gba');
  assert.equal(coreForFile(gb, 'jogo.gbc', 'gba'), 'gb');
  const ms = systemById('mastersystem');
  assert.equal(coreForFile(ms, 'jogo.sms'), 'segaMS');
  assert.equal(coreForFile(ms, 'jogo.gg'), 'segaMS');
  assert.equal(coreForFile(ms, 'jogo.zip'), 'segaMS');
  assert.deepEqual([...ms.extensions], ['zip', 'sms', 'gg', 'sg']);
});

test('BIOS automática não quebra: sem BIOS no sistema = nada anexado', () => {
  for (const id of ['nes', 'snes', 'mastersystem', 'megadrive', 'n64', 'gameboy']) {
    assert.equal(pickAutoBios(systemById(id), [{ name: 'qualquer.bin' }]), null, id);
  }
  // Arcade só recebe neogeo.zip reconhecida, não arquivo qualquer da pasta.
  assert.equal(pickAutoBios(systemById('arcade'), [{ name: 'outra.zip' }]), null);
  assert.equal(pickAutoBios(systemById('arcade'), [{ name: 'NEOGEO.ZIP' }]).name, 'NEOGEO.ZIP');
  // PS1 mantém fallback pro primeiro arquivo da pasta BIOS.
  assert.equal(pickAutoBios(systemById('psx'), [{ name: 'minha-bios.bin' }]).name, 'minha-bios.bin');
});

test('.srm é save: aviso claro e nunca ROM recomendada', () => {
  assert.equal(isSaveFileName('jogo.srm'), true);
  assert.equal(isSaveFileName('jogo.SRM'), true);
  assert.equal(isSaveFileName('jogo.sms'), false);
  const check = checkRomFile('jogo.srm', 8192, 'mastersystem');
  assert.equal(check.ok, true);
  assert.match(check.warning, /save \(\.srm\), não uma ROM/);
  assert.equal(checkRomFile(SPECIAL, 131072, 'mastersystem').warning, undefined);
  assert.equal(checkRomFile('Sonic.gg', 131072, 'mastersystem').warning, undefined);
});

test('tela entrega blob URL direto ao player e preserva o core escolhido', () => {
  const tela = readFileSync(new URL('../src/games/Emulador.tsx', import.meta.url), 'utf8');
  assert.ok(tela.includes('URL.createObjectURL'), 'blob URL da ROM/BIOS/pai');
  assert.ok(tela.includes('mergeArcadeBlobs'), 'BIOS/pai fundidos no zip do jogo (externalFiles não escreve no FS)');
  assert.ok(tela.includes('coreForFile(system, fileName, coreRef.current)'), 'core escolhido preservado');
  assert.ok(tela.includes("encodeURIComponent(entry.path)"), 'path especial encoded na rota arquivo');
  assert.ok(tela.includes('gameUrl: rom.url'), 'gameUrl direto no player padrão');
});

test('causa raiz: File quebra o EmulatorJS; blob+gameName com extensão e BIOS externalFiles executam', () => {
  // Réplica fiel dos trechos do emulator.js 4.2.3 (CDN estável) que
  // decidem o nome do arquivo no FS do core.
  const getBaseFileName = (gameUrl, gameName) => {
    if (gameUrl !== 'game' && !gameUrl.startsWith('blob:')) {
      return gameUrl.split('/').pop().split('#')[0].split('?')[0];
    }
    const invalid = /[#<$+%>!`&*'|{}/\\?"=@:^\r\n]/ig;
    const name = gameName.replace(invalid, '').trim();
    return name || 'game';
  };
  // File como biosUrl: downloadGameFile faz assetUrl.split -> TypeError.
  assert.throws(() => new File([new Uint8Array(4)], 'neogeo.zip').split('/'), TypeError);
  // Desenho novo: blob URL + gameName exato com extensão.
  assert.equal(getBaseFileName('blob:https://arena/uuid', 'mslug.zip'), 'mslug.zip');
  assert.equal(getBaseFileName('blob:https://arena/uuid', SPECIAL), 'Alex Kidd in Miracle World (USA, Europe) [].sms');
  const html = buildEmulatorHtml({
    gameFileName: 'mslug.zip', gameUrl: 'blob:http://arena.local/rom', gameId: 1,
    core: 'arcade', systemId: 'arcade', bios: { name: 'neogeo.zip', url: 'blob:http://arena.local/bios' },
  });
  assert.ok(html.includes('EJS_gameName = "mslug.zip"'));
  assert.ok(html.includes('EJS_externalFiles = {"/neogeo.zip":"blob:http://arena.local/bios"}'));
  assert.ok(html.includes('"/neogeo.zip"'), 'BIOS escrita no caminho exato do FS');
  assert.ok(!html.includes('EJS_biosUrl'), 'biosUrl com File/blob nunca mais');
  assert.ok(html.includes('arena-emulador-etapa'), 'avisa quando o jogo começa');
  assert.ok(html.includes('EJS_onGameStart'));
  // Caixa exata que o loader lê (EJS_CacheLimit): a grafia errada era
  // ignorada e o motor gravava ROM pesada no IndexedDB mesmo assim.
  assert.ok(html.includes('EJS_CacheLimit = 0'), 'sem gravar ROM pesada no IndexedDB do motor');
  assert.ok(!html.includes('EJS_cacheLimit'), 'grafia ignorada pelo loader nunca mais');
  assert.ok(html.includes('EJS_disableDatabases = true'), 'sem banco de ROM/core velho assombrando');
  assert.ok(html.includes('arena-ejs-limpeza'), 'limpeza única dos ajustes semeados antigos');
});

test('clone split kf2k2mp2: pai kof2002.zip ao lado da ROM e da BIOS no FS', () => {
  // Vídeo de dan: kf2k2mp2 (2,3 MB, clone split de kof2002) caía no
  // Main Menu do RetroArch — conteúdo entregue, core recusava sem pai.
  assert.equal(parentSetFor('kf2k2mp2.zip'), 'kof2002');
  assert.equal(parentSetFor('KF2K2MP2.ZIP'), 'kof2002');
  assert.equal(parentSetFor('kof2002.zip'), null);
  assert.equal(parentSetFor('mslug.zip'), null);
  const html = buildEmulatorHtml({
    gameFileName: 'kf2k2mp2.zip', gameUrl: 'blob:http://arena.local/rom', gameId: 2,
    core: 'mame2003_plus', systemId: 'arcade',
    bios: { name: 'neogeo.zip', url: 'blob:http://arena.local/bios' }, parent: { name: 'kof2002.zip', url: 'blob:http://arena.local/pai' },
  });
  assert.ok(html.includes('EJS_gameName = "kf2k2mp2.zip"'), 'ROM com nome do set');
  assert.ok(html.includes('"/neogeo.zip"'), 'BIOS na raiz do FS');
  assert.ok(html.includes('"/kof2002.zip"'), 'pai zip inteiro na raiz, ao lado da ROM');
  assert.ok(html.includes('"/kof2002.zip":"blob:http://arena.local/pai"'), 'pai via externalFiles blob');
  assert.ok(!html.includes('EJS_gameParentUrl'), 'gameParentUrl descompacta e espalha o pai');
  const tela = readFileSync(new URL('../src/games/Emulador.tsx', import.meta.url), 'utf8');
  assert.ok(tela.includes('parentSetFor(fileName)'), 'tela busca o pai automático');
  assert.ok(tela.includes('precisa da ROM pai'), 'sem pai na pasta, aviso honesto');
});


test('fusão arcade otimizada: só necessários, alias sp-s3.sp1, sem readme/papel duplicado', async () => {
  // Zip mínimo stored, montado à mão.
  const enc = new TextEncoder();
  const crcTable = Array.from({length:256},(_,n)=>{let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0});
  const crc = (b)=>{let c=0xffffffff;for(const x of b)c=crcTable[(c^x)&255]^(c>>>8);return (c^0xffffffff)>>>0};
  const zipOf = (files) => {
    const parts=[]; const centrals=[]; let off=0;
    for (const [name,data] of files) {
      const nb=enc.encode(name); const db=enc.encode(data);
      const local=new Uint8Array(30+nb.length+db.length); const lv=new DataView(local.buffer);
      lv.setUint32(0,0x04034b50,true); lv.setUint16(4,20,true); lv.setUint32(14,crc(db),true);
      lv.setUint32(18,db.length,true); lv.setUint32(22,db.length,true); lv.setUint16(26,nb.length,true);
      local.set(nb,30); local.set(db,30+nb.length); parts.push(local);
      const central=new Uint8Array(46+nb.length); const cv=new DataView(central.buffer);
      cv.setUint32(0,0x02014b50,true); cv.setUint16(4,20,true); cv.setUint16(6,20,true);
      cv.setUint32(16,crc(db),true); cv.setUint32(20,db.length,true); cv.setUint32(24,db.length,true);
      cv.setUint16(28,nb.length,true); cv.setUint32(42,off,true); central.set(nb,46); centrals.push(central);
      off+=local.length;
    }
    const centralSize=centrals.reduce((a,c)=>a+c.length,0);
    const eocd=new Uint8Array(22); const ev=new DataView(eocd.buffer);
    ev.setUint32(0,0x06054b50,true); ev.setUint16(8,files.length,true); ev.setUint16(10,files.length,true);
    ev.setUint32(12,centralSize,true); ev.setUint32(16,off,true);
    const out=new Uint8Array(off+centralSize+22); let p=0;
    for (const part of [...parts,...centrals,eocd]) { out.set(part,p); p+=part.length; }
    return out;
  };
  const merged = new Uint8Array(await (await mergeArcadeBlobs([
    { blob: new Blob([zipOf([['k2k2m2p1.bin','jogo'],['readme.html','do-jogo']])]), kind: 'game' },
    { blob: new Blob([zipOf([['265-c1.c1','pai'],['265-p1.p1','pai-p1'],['readme.html','do-pai']])]), kind: 'parent' },
    { blob: new Blob([zipOf([['asia-s3.rom','bios'],['sm1.sm1','bios2'],['uni-bios_4_0.rom','uni'],['000-lo.lo','lo'],['sfix.sfix','sfix']])]), kind: 'bios' },
  ])).arrayBuffer());
  const text = new TextDecoder('latin1').decode(merged);
  for (const name of ['k2k2m2p1.bin','265-c1.c1','asia-s3.rom','sp-s3.sp1','sm1.sm1','000-lo.lo','sfix.sfix']) assert.ok(text.includes(name), name);
  assert.ok(!text.includes('readme.html'), 'readme fora da fusão');
  assert.ok(!text.includes('265-p1.p1') && !text.includes('pai-p1'), 'pai com papel que o clone já traz é descartado');
  assert.ok(!text.includes('uni-bios'), 'BIOS Neo Geo só com os arquivos necessários');
});
