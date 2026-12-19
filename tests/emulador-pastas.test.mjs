// Pastas pessoais, controles remapeáveis e HTML 16:9/menu (config).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CONTROL_ACTIONS, LIBRARY_KINDS, buildEmulatorHtml,
  isCoverFileName, libraryFolder, systemById, EMULATOR_SYSTEMS,
} from '../src/games/emuladorConfig.ts';

test('estrutura <PASTA DO DAN>/ROMS|BIOS|SAVES|COVERS pra todos', () => {
  assert.deepEqual([...LIBRARY_KINDS], ['ROMS', 'BIOS', 'SAVES', 'COVERS']);
  for (const system of EMULATOR_SYSTEMS) {
    for (const kind of LIBRARY_KINDS) {
      assert.equal(libraryFolder(system, kind), system.folder + '/' + kind + '/');
    }
  }
  assert.equal(isCoverFileName('jogo.PNG'), true);
  assert.equal(isCoverFileName('jogo.zip'), false);
});

test('controles: lista padrão do motor pro painel', () => {
  assert.equal(CONTROL_ACTIONS.find(a => a.slot === 8).defaultKey, 'z');
  assert.equal(CONTROL_ACTIONS.find(a => a.slot === 4).defaultKey, 'up arrow');
});

test('HTML padrão: sem controles customizados nem settings semeados', () => {
  const html = buildEmulatorHtml({
    gameFileName: 'jogo.sfc', gameUrl: 'blob:http://arena.local/rom', gameId: 1, core: 'snes', systemId: 'snes',
  });
  assert.ok(!html.includes('EJS_defaultControls'), 'controles padrão do motor');
  assert.ok(!html.includes('localStorage'), 'nenhum settings semeado');
  assert.ok(!html.includes('postMessage({ type: "arena-emulador-arquivo"'), 'sem handshake de arquivo');
  assert.ok(html.includes('EJS_gameUrl = "blob:http://arena.local/rom"'), 'gameUrl direto');
  assert.ok(html.includes('<script src="https://cdn.emulatorjs.org/stable/data/loader.js"></script>'), 'loader padrão');
});
