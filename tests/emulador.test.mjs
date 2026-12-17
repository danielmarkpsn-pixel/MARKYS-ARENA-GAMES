// Testes do Emulador Arcade: validação do arquivo da ROM, ID de save e
// montagem do HTML do iframe (blob local + CDN oficial, nada hospedado).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  EMULATOR_CDN_DATA, EMULATOR_LOADER_URL, MAX_ROM_BYTES,
  buildEmulatorHtml, checkRomFile, gameIdFor, isArcadeCore,
} from '../src/games/emuladorConfig.ts';

test('aceita .zip de arcade e extrai o nome do set', () => {
  assert.deepEqual(checkRomFile('mslug.zip', 8_000_000), { ok: true, gameName: 'mslug', extension: 'zip' });
  assert.deepEqual(checkRomFile('KOF98.ZIP', 40_000_000), { ok: true, gameName: 'KOF98', extension: 'zip' });
  assert.deepEqual(checkRomFile('C:\\roms\\sf2.zip', 3_000_000), { ok: true, gameName: 'sf2', extension: 'zip' });
});

test('recusa formato errado, vazio e gigante', () => {
  assert.equal(checkRomFile('jogo.nes', 1000).ok, false);
  assert.equal(checkRomFile('jogo.7z', 1000).ok, false);
  assert.equal(checkRomFile('.zip', 1000).ok, false);
  assert.equal(checkRomFile('mslug.zip', 0).ok, false);
  assert.equal(checkRomFile('mslug.zip', MAX_ROM_BYTES + 1).ok, false);
  assert.equal(checkRomFile('mslug.zip', MAX_ROM_BYTES).ok, true);
});

test('cores: só arcade (FBNeo) e mame2003_plus', () => {
  assert.equal(isArcadeCore('arcade'), true);
  assert.equal(isArcadeCore('mame2003_plus'), true);
  assert.equal(isArcadeCore('nes'), false);
  assert.equal(isArcadeCore(''), false);
  assert.equal(isArcadeCore(undefined), false);
});

test('gameId estável por ROM e diferente entre ROMs', () => {
  assert.equal(gameIdFor('mslug', 100), gameIdFor('MSLUG', 100));
  assert.notEqual(gameIdFor('mslug', 100), gameIdFor('mslug', 101));
  assert.notEqual(gameIdFor('mslug', 100), gameIdFor('kof98', 100));
  assert.ok(Number.isInteger(gameIdFor('sf2', 5)));
});

test('HTML do iframe: blob local, core, CDN oficial e saves', () => {
  const html = buildEmulatorHtml({
    gameUrl: 'blob:https://arena.exemplo/abc-123',
    gameName: 'mslug', gameId: 123456789, core: 'arcade',
  });
  assert.ok(html.includes('EJS_player = "#game"'));
  assert.ok(html.includes('EJS_core = "arcade"'));
  assert.ok(html.includes('EJS_gameUrl = "blob:https://arena.exemplo/abc-123"'));
  assert.ok(html.includes('EJS_gameName = "mslug"'));
  assert.ok(html.includes('EJS_gameID = 123456789'));
  assert.ok(html.includes('EJS_pathtodata = "' + EMULATOR_CDN_DATA + '"'));
  assert.ok(html.includes('src="' + EMULATOR_LOADER_URL + '"'));
  assert.ok(html.includes('saveState:true'));
  assert.ok(html.includes('fullscreen:true'));
  assert.ok(html.includes('arena-emulador-erro'));
});

test('HTML recusa ROM hospedada e core inválido', () => {
  assert.throws(() => buildEmulatorHtml({
    gameUrl: 'https://exemplo.com/mslug.zip', gameName: 'mslug', gameId: 1, core: 'arcade',
  }));
  assert.throws(() => buildEmulatorHtml({
    gameUrl: 'blob:x', gameName: 'mslug', gameId: 1, core: 'dreamcast',
  }));
});

test('nome com aspas/script não quebra nem injeta no HTML', () => {
  const html = buildEmulatorHtml({
    gameUrl: 'blob:x', gameName: 'a"</script><script>alert(1)', gameId: 1, core: 'mame2003_plus',
  });
  assert.ok(!html.includes('</script><script>alert'));
  assert.ok(html.includes('EJS_core = "mame2003_plus"'));
});
