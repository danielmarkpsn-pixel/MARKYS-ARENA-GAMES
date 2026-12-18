// Testes da tela de biblioteca limpa do emulador (referência DuckStation
// Library): busca por nome, favoritos no aparelho, BIOS automática da
// pasta, mapeamento de controle USB/Bluetooth e as ordens de dan na tela
// (sem botão de remover BIOS, sem painel de exigências).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  buildDefaultControls, defaultControlMapping, displayNameOf,
  favoriteKeyForLibrary, favoriteKeyForLocal, gamepadButtonName,
  matchesSearch, pickAutoBios, sanitizeFavorites, sanitizeGamepadMapping,
  systemById, toggleFavorite,
} from '../src/games/emuladorConfig.ts';

test('busca por nome ignora acento e caixa', () => {
  assert.equal(matchesSearch('Pokémon Emerald', 'pokemon'), true);
  assert.equal(matchesSearch('Crash Bandicoot', 'CRASH'), true);
  assert.equal(matchesSearch('Spyro the Dragon', 'crash'), false);
  assert.equal(matchesSearch('Qualquer', ''), true);
});

test('nome de exibição sai do arquivo, sem extensão nem separador', () => {
  assert.equal(displayNameOf('Spyro_the.Dragon.iso'), 'Spyro the Dragon');
  assert.equal(displayNameOf('mslug.zip'), 'mslug');
  assert.equal(displayNameOf('PS1/ROMS/Final Fantasy VII.chd'), 'Final Fantasy VII');
});

test('favoritos: alterna, sanitiza e separa biblioteca de aparelho', () => {
  const lib = favoriteKeyForLibrary('PS1/ROMS/spyro.iso');
  const local = favoriteKeyForLocal('Spyro the Dragon');
  assert.notEqual(lib, local);
  assert.deepEqual(toggleFavorite([], lib), [lib]);
  assert.deepEqual(toggleFavorite([lib, local], lib), [local]);
  assert.deepEqual(sanitizeFavorites([lib, lib, 42, '', null, local]), [lib, local]);
  assert.deepEqual(sanitizeFavorites('lixo'), []);
});

test('BIOS automática: prefere nome reconhecido, senão a primeira da pasta', () => {
  const psx = systemById('psx');
  const bios = [{ name: 'outra.bin' }, { name: 'scph5501.bin' }, { name: 'scph1001-us.bin' }];
  // Ordem declarada do sistema: scph1001-us.bin vem antes de scph5501.bin.
  assert.equal(pickAutoBios(psx, bios).name, 'scph1001-us.bin');
  assert.equal(pickAutoBios(psx, [{ name: 'minha-bios.bin' }]).name, 'minha-bios.bin');
  assert.equal(pickAutoBios(psx, []), null);
  const arcade = systemById('arcade');
  assert.equal(pickAutoBios(arcade, [{ name: 'neogeo.zip' }]).name, 'neogeo.zip');
});

test('controle USB/Bluetooth: índice físico vira nome do EmulatorJS', () => {
  assert.equal(gamepadButtonName(0), 'BUTTON_1');
  assert.equal(gamepadButtonName(4), 'LEFT_TOP_SHOULDER');
  assert.equal(gamepadButtonName(9), 'START');
  assert.equal(gamepadButtonName(12), 'DPAD_UP');
  assert.equal(gamepadButtonName(20), 'BUTTON_21');
  assert.equal(gamepadButtonName(-1), '');
});

test('mapeamento do controle sanitiza e entra no EJS_defaultControls', () => {
  const mapping = sanitizeGamepadMapping({ 8: 'BUTTON_2', 0: '";evil', 99: 'BUTTON_1' });
  assert.equal(mapping[8], 'BUTTON_2');
  assert.equal(mapping[0], 'BUTTON_2'); // padrão do slot B, lixo recusado
  const controls = buildDefaultControls(defaultControlMapping(), mapping);
  assert.equal(controls['0']['8'].value2, 'BUTTON_2');
  assert.equal(controls['0']['8'].value, 'z'); // teclado segue junto
  assert.equal(controls['0']['4'].value2, 'DPAD_UP');
});

test('tela limpa: sem remover BIOS, sem exigências, com busca e favoritos', () => {
  const tela = readFileSync(new URL('../src/games/Emulador.tsx', import.meta.url), 'utf8');
  assert.ok(!tela.includes('Remover BIOS'), 'botão de remover BIOS fora');
  assert.ok(!/exig[êe]ncia/i.test(tela), 'exigências só nos Detalhes do catálogo');
  assert.ok(tela.includes('Pesquisar jogo pelo nome'));
  assert.ok(tela.includes('FAVORITOS'));
  assert.ok(tela.includes('CONTROLES'));
  assert.ok(tela.includes('pickAutoBios'), 'BIOS automática da pasta');
  assert.ok(tela.includes('getGamepads'), 'teste/mapeamento via Gamepad API');
});
