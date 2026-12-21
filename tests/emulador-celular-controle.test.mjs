// Controle do celular (foto de dan 2026-12-21): botões por sistema,
// ponte de comando pro motor e CSS só ≤720px (PC intocado).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildEmulatorHtml, mobilePadFor } from '../src/games/emuladorConfig.ts';

const labels = pad => [...pad.shoulders, ...pad.buttons].map(b => b.label);

test('SNES: L/R + X Y A B nos slots RetroPad certos', () => {
  const pad = mobilePadFor('snes', 'snes');
  assert.deepEqual(labels(pad), ['L', 'R', 'X', 'Y', 'A', 'B']);
  assert.deepEqual(pad.buttons.map(b => b.slot), [9, 1, 8, 0]);
  assert.equal(pad.selectLabel, 'Select');
});
test('Mega Drive: ABC + XYZ; PS1: L1/L2/R1/R2 + símbolos; Arcade: ABCD + Ficha', () => {
  assert.deepEqual(labels(mobilePadFor('megadrive', 'segaMD')), ['X', 'Y', 'Z', 'A', 'B', 'C']);
  assert.deepEqual(labels(mobilePadFor('psx', 'psx')), ['L2', 'L1', 'R1', 'R2', '△', '□', '○', '✕']);
  const arc = mobilePadFor('arcade', 'arcade');
  assert.deepEqual(labels(arc), ['A', 'B', 'C', 'D']);
  assert.match(arc.selectLabel, /Ficha/);
});
test('GBA tem L/R, GB/NES/Master não; N64 tem Z e C', () => {
  assert.deepEqual(labels(mobilePadFor('gameboy', 'gba')), ['L', 'R', 'B', 'A']);
  assert.deepEqual(labels(mobilePadFor('gameboy', 'gb')), ['B', 'A']);
  assert.deepEqual(labels(mobilePadFor('nes', 'nes')), ['B', 'A']);
  assert.deepEqual(labels(mobilePadFor('mastersystem', 'segaMS')), ['1', '2']);
  assert.ok(labels(mobilePadFor('n64', 'n64')).includes('Z'));
});
test('iframe: ponte simulateInput/pausar/salvar e esconde pad do motor no celular', () => {
  const html = buildEmulatorHtml({ gameFileName: 'jogo.smc', gameUrl: 'blob:x', gameId: 1, core: 'snes', systemId: 'snes' });
  assert.match(html, /arena-emu-comando/);
  assert.match(html, /simulateInput\(0, d\.slot/);
  assert.match(html, /quickSave\(1\)/);
  assert.match(html, /quickLoad\(1\)/);
  assert.match(html, /@media \(max-width:720px\)\{\.ejs_virtualGamepad_parent,\.ejs_menu_bar,\.ejs_menu_button,\.ejs_virtualGamepad_open\{display:none!important\}\}/);
});
test('CSS: controle só aparece ≤720px', () => {
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  assert.match(css, /\.emu-mobile-head, \.emu-mobile-pad \{ display: none; \}/);
  const mobile = css.slice(css.indexOf('Controle do celular'));
  assert.match(mobile, /@media \(max-width: 720px\)/);
  assert.match(mobile, /\.emu-pad-stick/);
});

import { padButtonClass, padSkinFor } from '../src/games/emuladorConfig.ts';

test('visual do controle real: skin por sistema e classe por botão', () => {
  assert.equal(padSkinFor('snes', 'snes'), 'snes');
  assert.equal(padSkinFor('psx', 'psx'), 'psx');
  assert.equal(padSkinFor('megadrive', 'segaMD'), 'megadrive');
  assert.equal(padSkinFor('n64', 'n64'), 'n64');
  assert.equal(padSkinFor('arcade', 'arcade'), 'arcade');
  assert.equal(padSkinFor('mastersystem', 'segaMS'), 'mastersystem');
  assert.equal(padSkinFor('gameboy', 'gba'), 'gba');
  assert.equal(padSkinFor('gameboy', 'gb'), 'gb');
  assert.equal(padSkinFor('nes', 'nes'), 'nes');
  assert.equal(padButtonClass('△'), 'btn-triangulo');
  assert.equal(padButtonClass('C▲'), 'btn-c-cima');
  assert.equal(padButtonClass('A'), 'btn-a');
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  for (const skin of ['snes', 'psx', 'megadrive', 'n64', 'arcade', 'mastersystem', 'gba', 'gb', 'nes']) {
    assert.match(css, new RegExp('\\.skin-' + skin + ' \\{'), 'skin ' + skin);
  }
  // skins vivem dentro do bloco só-celular (PC intocado)
  assert.ok(css.indexOf('.skin-snes {') > css.indexOf('Controle do celular'));
});

test('touch não tranca: captura solta, multi-touch e solta tudo', () => {
  const emu = readFileSync(new URL('../src/games/Emulador.tsx', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  assert.match(emu, /onLostPointerCapture/);
  assert.match(emu, /releasePointerCapture/);
  assert.match(emu, /holdersRef/);
  assert.match(emu, /releaseAllPad/);
  assert.match(emu, /stickPointerRef/);
  assert.match(css, /31% 3%, 69% 3%/); // direcional grosso, sem cruz fina
  assert.doesNotMatch(css, /36% 0, 64% 0/);
  assert.match(css, /\.skin-arcade \.btn-ficha \{[^}]*min-height: 52px/);
});
test('Arcade Ficha visível e C do N64 com sinal certo', () => {
  const arc = mobilePadFor('arcade', 'arcade');
  assert.match(arc.selectLabel, /Ficha/);
  const n64 = mobilePadFor('n64', 'n64').buttons.filter(b => b.label.startsWith('C'));
  assert.deepEqual(n64.map(b => [b.slot, b.signed]), [[17,-32767],[16,-32767],[16,32767],[17,32767]]);
});
