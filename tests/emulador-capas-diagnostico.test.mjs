// Capas automáticas sem COVERS + diagnóstico provável de recusa do core.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  autoCoverFor, buildEmulatorHtml, cleanGameTitle, coreForFile,
  probableFailureReasons, systemById,
} from '../src/games/emuladorConfig.ts';

test('capa automática: determinística, título limpo, jogos diferentes diferem', () => {
  const ms = systemById('mastersystem');
  const a = autoCoverFor(ms, 'Alex Kidd in Miracle World (USA, Europe) [!].sms');
  assert.deepEqual(a, autoCoverFor(ms, 'Alex Kidd in Miracle World (USA, Europe) [!].sms'));
  assert.equal(a.title, 'Alex Kidd in Miracle World');
  assert.equal(a.initials, 'AK');
  assert.equal(a.systemLabel, 'MASTER SYSTEM');
  assert.ok(a.pattern >= 0 && a.pattern <= 4);
  const b = autoCoverFor(ms, 'Sonic The Hedgehog (USA).sms');
  assert.notDeepEqual([a.hue, a.pattern], [b.hue, b.pattern]);
  assert.equal(cleanGameTitle('kf2k2mp2.zip'), 'kf2k2mp2');
});

test('capa real de COVERS vence; automática entra carrossel/grade/lista', () => {
  const src = readFileSync(new URL('../src/games/Emulador.tsx', import.meta.url), 'utf8');
  assert.match(src, /const coverUrl = coverUrlOf\(entry\)/);
  assert.match(src, /emu-auto-cover pattern-/);
  assert.equal((src.match(/coverOf\(entry/g) ?? []).length >= 3, true);
});

test('diagnóstico nomeia formato, BIOS, pai e core', () => {
  const psx = systemById('psx');
  assert.match(probableFailureReasons({ system: psx, fileName: 'jogo.cue', core: 'psx' }).join(' '), /\.cue sozinho/);
  assert.match(probableFailureReasons({ system: psx, fileName: 'jogo.iso', core: 'psx' }).join(' '), /Sem BIOS do PS1/);
  assert.equal(probableFailureReasons({ system: psx, fileName: 'jogo.iso', core: 'psx', biosName: 'scph5501.bin' }).length, 0);
  const arcade = systemById('arcade');
  assert.match(probableFailureReasons({ system: arcade, fileName: 'kf2k2mp2.zip', core: 'mame2003_plus', parentMissing: 'kof2002' }).join(' '), /ROM pai kof2002\.zip/);
  assert.match(probableFailureReasons({ system: arcade, fileName: 'jogo.7z', core: 'mame2003_plus' }).join(' '), /FBNeo/);
  assert.match(probableFailureReasons({ system: systemById('gameboy'), fileName: 'jogo.zip', core: 'gba' }).join(' '), /GBA ou GB\/Color/);
});

test('extensões novas ditam o core certo', () => {
  assert.equal(coreForFile(systemById('snes'), 'jogo.fig'), 'snes');
  assert.equal(coreForFile(systemById('gameboy'), 'jogo.sgb'), 'gb');
  assert.equal(coreForFile(systemById('gameboy'), 'jogo.gba'), 'gba');
  assert.equal(coreForFile(systemById('mastersystem'), 'jogo.sg'), 'segaMS');
  assert.equal(coreForFile(systemById('n64'), 'jogo.ndd'), 'n64');
  assert.equal(coreForFile(systemById('nes'), 'jogo.unf'), 'nes');
});

test('iframe captura recusa do core no console e avisa a tela', () => {
  const html = buildEmulatorHtml({
    gameFileName: 'kf2k2mp2.zip', gameUrl: 'blob:http://x/1', gameId: 123,
    core: 'mame2003_plus', systemId: 'arcade',
  });
  assert.match(html, /core recusou/);
  assert.match(html, /refused: true/);
});

test('download lento mas vivo não morre; parado retoma 1x via Range', () => {
  const src = readFileSync(new URL('../src/games/Emulador.tsx', import.meta.url), 'utf8');
  assert.match(src, /attempt < 2/);
  assert.match(src, /range: 'bytes=' \+ got \+ '-'/);
  assert.match(src, /kick\(\); chunks\.push/);
  assert.doesNotMatch(src, /sem dados por 30s/);
  const worker = readFileSync(new URL('../worker/emulador.js', import.meta.url), 'utf8');
  assert.match(worker, /range: \{ offset \}/);
  assert.match(worker, /content-range/);
  assert.match(worker, /status: 206/);
});

test('capa automática na lista mostra sistema e título, não só inicial', () => {
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  assert.doesNotMatch(css, /\.emu-list-cover \.emu-auto-cover-title,\n\.emu-list-cover \.emu-auto-cover-foot \{ display: none; \}/);
  assert.match(css, /\.emu-list-cover \{[^}]*width: 58px; height: 74px/);
  assert.match(css, /\.emu-list-cover \.emu-auto-cover-title \{ font-size: 8px/);
});
