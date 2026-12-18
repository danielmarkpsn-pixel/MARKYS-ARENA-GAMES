// Pastas pessoais, controles remapeáveis e HTML 16:9/menu (config).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CONTROL_ACTIONS, LIBRARY_KINDS, buildDefaultControls, buildEmulatorHtml,
  defaultControlMapping, emulatorKeyName, isCoverFileName, libraryFolder,
  sanitizeControlMapping, systemById, EMULATOR_SYSTEMS,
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

test('controles: padrão, sanitização e nome de tecla', () => {
  const def = defaultControlMapping();
  assert.equal(def[8], 'z');
  assert.equal(def[4], 'up arrow');
  const custom = sanitizeControlMapping({ 8: 'K', 4: 'w', 99: 'x', 0: '<script>' });
  assert.equal(custom[8], 'k');
  assert.equal(custom[4], 'w');
  assert.equal(custom[0], 'x'); // inválido volta ao padrão
  assert.equal(emulatorKeyName('ArrowLeft'), 'left arrow');
  assert.equal(emulatorKeyName(' '), 'space');
  assert.equal(emulatorKeyName('Enter'), 'enter');
  const ejs = buildDefaultControls(custom);
  assert.deepEqual(ejs['0']['8'], { value: 'k', value2: 'BUTTON_1' });
  // Regressão "Script error": EmulatorJS acessa os 4 jogadores sem checar;
  // sem 1-3 o construtor quebra e nenhum jogo executa.
  assert.deepEqual(Object.keys(ejs), ['0', '1', '2', '3']);
  assert.deepEqual(ejs['1'], {}); assert.deepEqual(ejs['2'], {}); assert.deepEqual(ejs['3'], {});
  assert.equal(ejs['0']['14'].value2, 'LEFT_STICK'); // analógico preservado
});

test('HTML leva controles remapeados e ponte salvar/carregar estado', () => {
  const html = buildEmulatorHtml({
    gameFileName: 'jogo.sfc', gameName: 'jogo', gameId: 1, core: 'snes', systemId: 'snes',
    controls: { ...defaultControlMapping(), 8: 'k' },
  });
  assert.ok(html.includes('EJS_defaultControls'));
  assert.ok(html.includes('"8":{"value":"k","value2":"BUTTON_1"}'));
  assert.ok(html.includes('arena-emulador-save'));
  assert.ok(html.includes('arena-emulador-load'));
});
