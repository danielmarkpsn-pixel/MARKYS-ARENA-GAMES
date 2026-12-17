// Testes dos emuladores Retrô: sistemas/cores, exigências declaradas,
// validação por formato/tamanho de cada sistema e montagem do iframe.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  EMULATOR_SYSTEMS, buildEmulatorHtml, checkBiosFile, checkRomFile,
  coreForFile, extensionsLabel, formatBytes, gameIdFor, isBiosFileName,
  isValidCore, systemById,
} from '../src/games/emuladorConfig.ts';

const RETRO = ['psx', 'snes', 'megadrive', 'n64', 'mastersystem', 'gameboy', 'nes', 'dreamcast'];

test('sistemas retrô definidos por dan, com core EmulatorJS de cada um', () => {
  assert.deepEqual(
    EMULATOR_SYSTEMS.filter(s => s.id !== 'arcade').map(s => s.id),
    RETRO,
  );
  const cores = Object.fromEntries(EMULATOR_SYSTEMS.map(s => [s.id, s.cores.map(c => c.id)]));
  assert.deepEqual(cores.psx, ['psx']);
  assert.deepEqual(cores.snes, ['snes']);
  assert.deepEqual(cores.megadrive, ['segaMD']);
  assert.deepEqual(cores.n64, ['n64']);
  assert.deepEqual(cores.mastersystem, ['segaMS']);
  assert.deepEqual(cores.gameboy, ['gba', 'gb']);
  assert.deepEqual(cores.nes, ['nes']);
  assert.deepEqual(cores.dreamcast, ['dreamcast']);
});

test('todo sistema declara exigências completas', () => {
  for (const system of EMULATOR_SYSTEMS) {
    assert.ok(system.bios.label.length > 3, system.id + ' bios label');
    assert.ok(system.bios.note.length > 20, system.id + ' bios note');
    assert.ok(['obrigatoria', 'recomendada', 'nenhuma'].includes(system.bios.level), system.id);
    assert.ok(system.extensions.length >= 1, system.id + ' extensões');
    assert.ok(system.maxBytes > 0, system.id + ' teto');
    assert.ok(system.performance.length > 20, system.id + ' performance');
    assert.ok(system.device.length > 10, system.id + ' aparelho');
    assert.ok(system.controls.length > 20, system.id + ' controles');
    assert.ok(system.folder === '' || system.folder === system.id, system.id + ' pasta');
  }
  // BIOS: PS1 recomendada com upload local, Dreamcast obrigatória, resto sem.
  assert.equal(systemById('psx').bios.level, 'recomendada');
  assert.equal(systemById('psx').bios.localUpload, true);
  assert.equal(systemById('dreamcast').bios.level, 'obrigatoria');
  for (const id of ['snes', 'megadrive', 'n64', 'mastersystem', 'gameboy', 'nes']) {
    assert.equal(systemById(id).bios.level, 'nenhuma', id);
  }
  // Peso honesto: PS1/N64/Dreamcast declarados pesados.
  for (const id of ['psx', 'n64', 'dreamcast']) {
    assert.match(systemById(id).performance, /[Pp]esado/, id);
  }
});

test('Dreamcast sem core no EmulatorJS estável: não jogável, motivo declarado', () => {
  const dc = systemById('dreamcast');
  assert.equal(dc.playable, false);
  assert.match(dc.unavailableNote, /não tem core de Dreamcast/);
  assert.equal(isValidCore(dc, 'dreamcast'), false);
  assert.throws(() => buildEmulatorHtml({
    gameUrl: 'blob:x', gameName: 'jogo', gameId: 1, core: 'dreamcast', systemId: 'dreamcast',
  }), /ainda não tem core/);
  for (const id of RETRO.filter(i => i !== 'dreamcast')) {
    assert.equal(systemById(id).playable, true, id);
  }
});

test('validação por sistema: formatos aceitos e recusados', () => {
  const ok = [
    ['jogo.iso', 'psx'], ['jogo.bin', 'psx'], ['jogo.cue', 'psx'], ['jogo.zip', 'psx'],
    ['jogo.smc', 'snes'], ['jogo.sfc', 'snes'],
    ['jogo.md', 'megadrive'], ['jogo.gen', 'megadrive'],
    ['jogo.n64', 'n64'], ['jogo.z64', 'n64'],
    ['jogo.sms', 'mastersystem'],
    ['jogo.gba', 'gameboy'], ['jogo.gb', 'gameboy'], ['jogo.gbc', 'gameboy'],
    ['jogo.nes', 'nes'],
    ['jogo.cdi', 'dreamcast'], ['jogo.gdi', 'dreamcast'],
  ];
  for (const [name, system] of ok) {
    assert.equal(checkRomFile(name, 1000, system).ok, true, name + ' em ' + system);
  }
  const bad = [
    ['jogo.nes', 'snes'], ['jogo.sfc', 'nes'], ['jogo.iso', 'n64'],
    ['jogo.gba', 'snes'], ['jogo.cdi', 'psx'], ['jogo.7z', 'psx'],
    ['jogo.sms', 'megadrive'],
  ];
  for (const [name, system] of bad) {
    const check = checkRomFile(name, 1000, system);
    assert.equal(check.ok, false, name + ' em ' + system);
    assert.match(check.error, /Formatos|Formato/, name);
  }
});

test('teto de tamanho honesto por sistema', () => {
  // Disco grande (PS1/Dreamcast) aceita mais que cartucho.
  assert.ok(systemById('psx').maxBytes >= 700 * 1024 * 1024);
  assert.equal(checkRomFile('jogo.iso', systemById('psx').maxBytes, 'psx').ok, true);
  assert.equal(checkRomFile('jogo.iso', systemById('psx').maxBytes + 1, 'psx').ok, false);
  assert.equal(checkRomFile('jogo.nes', 100 * 1024 * 1024, 'nes').ok, false);
  assert.match(checkRomFile('jogo.nes', 100 * 1024 * 1024, 'nes').error, /limite de/);
  assert.equal(formatBytes(32 * 1024 * 1024), '32 MB');
  assert.equal(formatBytes(1024 * 1024 * 1024), '1,0 GB');
});

test('Game Boy: core pelo formato', () => {
  const gb = systemById('gameboy');
  assert.equal(coreForFile(gb, 'jogo.gba'), 'gba');
  assert.equal(coreForFile(gb, 'jogo.gb'), 'gb');
  assert.equal(coreForFile(gb, 'jogo.gbc'), 'gb');
  assert.equal(coreForFile(systemById('psx'), 'jogo.iso'), 'psx');
});

test('BIOS local do PS1: só .bin pequeno, reconhecida na biblioteca', () => {
  assert.equal(checkBiosFile('scph5501.bin', 512 * 1024).ok, true);
  assert.equal(checkBiosFile('bios.iso', 1000).ok, false);
  assert.equal(checkBiosFile('scph5501.bin', 100 * 1024 * 1024).ok, false);
  assert.equal(isBiosFileName(systemById('psx'), 'scph5501.bin'), true);
  assert.equal(isBiosFileName(systemById('psx'), 'jogo.iso'), false);
  assert.equal(isBiosFileName(systemById('dreamcast'), 'dc_boot.bin'), true);
  assert.equal(isBiosFileName(systemById('arcade'), 'neogeo.zip'), true);
});

test('HTML retrô: core do sistema, BIOS só blob, hospedado recusado', () => {
  const html = buildEmulatorHtml({
    gameUrl: 'blob:https://arena.exemplo/rom', gameName: 'jogo', gameId: 42,
    core: 'psx', systemId: 'psx', biosUrl: 'blob:https://arena.exemplo/bios',
  });
  assert.ok(html.includes('EJS_core = "psx"'));
  assert.ok(html.includes('EJS_biosUrl = "blob:https://arena.exemplo/bios"'));
  assert.throws(() => buildEmulatorHtml({
    gameUrl: 'blob:x', gameName: 'jogo', gameId: 1, core: 'psx', systemId: 'psx',
    biosUrl: 'https://exemplo.com/scph5501.bin',
  }));
  assert.throws(() => buildEmulatorHtml({
    gameUrl: 'https://exemplo.com/jogo.iso', gameName: 'jogo', gameId: 1,
    core: 'psx', systemId: 'psx',
  }));
  // Core de outro sistema não entra.
  assert.throws(() => buildEmulatorHtml({
    gameUrl: 'blob:x', gameName: 'jogo', gameId: 1, core: 'snes', systemId: 'psx',
  }));
  const snes = buildEmulatorHtml({
    gameUrl: 'blob:x', gameName: 'jogo', gameId: 1, core: 'snes', systemId: 'snes',
  });
  assert.ok(snes.includes('EJS_core = "snes"'));
  assert.ok(!snes.includes('EJS_biosUrl'));
});

test('gameId separa saves por sistema; arcade mantém o ID antigo', () => {
  assert.notEqual(gameIdFor('jogo', 100, 'psx'), gameIdFor('jogo', 100, 'snes'));
  assert.equal(gameIdFor('mslug', 100), gameIdFor('MSLUG', 100, 'arcade'));
  assert.ok(extensionsLabel(systemById('psx')).includes('.iso'));
});
