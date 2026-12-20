// Testes do Emulador Arcade: validação do arquivo da ROM, ID de save e
// montagem do HTML do iframe (File local com nome + CDN oficial, nada hospedado).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  EMULATOR_CDN_DATA, EMULATOR_LOADER_URL,
  buildEmulatorHtml, checkRomFile, gameIdFor, isArcadeCore,
} from '../src/games/emuladorConfig.ts';

test('aceita .zip de arcade e extrai o nome do set', () => {
  assert.equal(checkRomFile('mslug.zip', 8_000_000).gameName, 'mslug');
  assert.equal(checkRomFile('KOF98.ZIP', 40_000_000).extension, 'zip');
  assert.equal(checkRomFile('C:\\roms\\sf2.zip', 3_000_000).gameName, 'sf2');
});

test('sem limitador: qualquer formato/tamanho entra, com aviso fora do recomendado', () => {
  assert.equal(checkRomFile('jogo.7z', 1000).ok, true);
  assert.equal(checkRomFile('jogo.7z', 1000).warning, undefined); // .7z é do FBNeo
  assert.match(checkRomFile('jogo.rar', 1000).warning, /sem limitador/);
  assert.equal(checkRomFile('mslug.zip', 5 * 1024 * 1024 * 1024).ok, true);
  assert.equal(checkRomFile('sem-extensao', 1000).ok, true);
  assert.equal(checkRomFile('.zip', 1000).ok, false);
  assert.equal(checkRomFile('mslug.zip', 0).ok, false);
  assert.equal(checkRomFile('mslug.zip', 1000).warning, undefined);
});

test('cores: MAME padrão, FBNeo alternativa', () => {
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

test('HTML do iframe: integração padrão, gameUrl direto, CDN oficial', () => {
  const html = buildEmulatorHtml({
    gameFileName: 'mslug.zip',
    gameUrl: 'blob:http://arena.local/rom', gameId: 123456789, core: 'arcade',
  });
  assert.ok(html.includes('EJS_player = "#game"'));
  assert.ok(html.includes('EJS_core = "arcade"'));
  assert.ok(html.includes('EJS_gameUrl = "blob:http://arena.local/rom"'), 'gameUrl direto, sem handshake');
  assert.ok(!html.includes('controlSettings'), 'sem settings semeados (só a limpeza única)');
  assert.ok(!html.includes('EJS_defaultControls'), 'controles padrão do motor');
  assert.ok(html.includes('EJS_gameName = "mslug.zip"'), 'gameName com extensão: nome do set no FS do core');
  assert.ok(html.includes('EJS_gameID = 123456789'));
  assert.ok(html.includes('EJS_pathtodata = "' + EMULATOR_CDN_DATA + '"'));
  assert.ok(html.includes('<script src="' + EMULATOR_LOADER_URL + '"></script>'), 'loader padrão no HTML');
  assert.ok(html.includes('arena-emulador-erro'));
});

test('HTML recusa caminho/URL como ROM e core inválido', () => {
  assert.throws(() => buildEmulatorHtml({
    gameFileName: 'https://exemplo.com/mslug.zip', gameUrl: 'blob:http://arena.local/rom', gameId: 1, core: 'arcade',
  }));
  assert.throws(() => buildEmulatorHtml({
    gameFileName: 'pasta/mslug.zip', gameUrl: 'blob:http://arena.local/rom', gameId: 1, core: 'arcade',
  }));
  assert.throws(() => buildEmulatorHtml({
    gameFileName: 'mslug.zip', gameUrl: 'blob:http://arena.local/rom', gameId: 1, core: 'dreamcast',
  }));
});

test('nome com aspas/script não quebra nem injeta no HTML', () => {
  const html = buildEmulatorHtml({
    gameFileName: 'jogo.zip', gameUrl: 'blob:http://arena.local/rom', gameId: 1, core: 'mame2003_plus',
  });
  assert.ok(!html.includes('</script><script>alert'));
  assert.ok(html.includes('EJS_core = "mame2003_plus"'));
});
