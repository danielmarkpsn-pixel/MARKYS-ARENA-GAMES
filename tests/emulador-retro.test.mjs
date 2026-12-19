// Testes dos emuladores Retrô: sistemas/cores, exigências declaradas,
// validação por formato/tamanho de cada sistema e montagem do iframe.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  EMULATOR_SYSTEMS, RETRO_CATALOG_SYSTEMS, buildEmulatorHtml, checkBiosFile, checkRomFile,
  coreForFile, extensionsLabel, formatBytes, gameIdFor, isBiosFileName,
  isValidCore, systemById,
} from '../src/games/emuladorConfig.ts';

const RETRO = ['psx', 'snes', 'megadrive', 'n64', 'mastersystem', 'gameboy', 'nes', 'dreamcast'];

test('sistemas retrô definidos por dan, com core EmulatorJS de cada um', () => {
  assert.deepEqual(
    EMULATOR_SYSTEMS.filter(s => s.id !== 'arcade').map(s => s.id),
    RETRO,
  );
  // Grade Retrô: Dreamcast retirado por dan em 2026-12-18 (sem card,
  // contagem nem letras); definição e pasta ficam pra reativar.
  assert.deepEqual(
    RETRO_CATALOG_SYSTEMS.map(s => s.id),
    RETRO.filter(id => id !== 'dreamcast'),
  );
  assert.equal(systemById('dreamcast').inCatalog, false);
  assert.equal(systemById('dreamcast').folder, 'DREAMCAST');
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

test('pastas são os nomes exatos criados por dan no Cloudflare', () => {
  const folders = Object.fromEntries(EMULATOR_SYSTEMS.map(s => [s.id, s.folder]));
  assert.deepEqual(folders, {
    arcade: 'MAME', psx: 'PS1', snes: 'SUPER NINTENDO',
    megadrive: 'MEGA DRIVE', n64: 'NINTENDO 64',
    mastersystem: 'MASTER SYSTEM', gameboy: 'GAMEBOY',
    nes: 'NINTENDO', dreamcast: 'DREAMCAST',
  });
});

test('todo sistema declara exigências completas', () => {
  for (const system of EMULATOR_SYSTEMS) {
    assert.ok(system.bios.label.length > 3, system.id + ' bios label');
    assert.ok(system.bios.note.length > 20, system.id + ' bios note');
    assert.ok(['obrigatoria', 'recomendada', 'nenhuma'].includes(system.bios.level), system.id);
    assert.ok(system.extensions.length >= 1, system.id + ' extensões');
    assert.ok(system.performance.length > 20, system.id + ' performance');
    assert.ok(system.device.length > 10, system.id + ' aparelho');
    assert.ok(system.controls.length > 20, system.id + ' controles');
    assert.ok(system.folder.length > 0, system.id + ' pasta');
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
    gameFileName: 'jogo.cdi', gameUrl: 'blob:http://arena.local/rom', gameId: 1, core: 'dreamcast', systemId: 'dreamcast',
  }), /ainda não tem core/);
  for (const id of RETRO.filter(i => i !== 'dreamcast')) {
    assert.equal(systemById(id).playable, true, id);
  }
});

test('sem limitador por sistema: recomendado sem aviso, resto entra com aviso', () => {
  const ok = [
    ['jogo.iso', 'psx'], ['jogo.sfc', 'snes'], ['jogo.md', 'megadrive'],
    ['jogo.z64', 'n64'], ['jogo.sms', 'mastersystem'], ['jogo.gba', 'gameboy'],
    ['jogo.nes', 'nes'], ['jogo.cdi', 'dreamcast'],
  ];
  for (const [name, system] of ok) {
    const check = checkRomFile(name, 1000, system);
    assert.equal(check.ok, true, name);
    assert.equal(check.warning, undefined, name);
  }
  for (const [name, system] of [['jogo.nes', 'snes'], ['jogo.7z', 'psx'], ['jogo.iso', 'n64']]) {
    const check = checkRomFile(name, 1000, system);
    assert.equal(check.ok, true, name + ' sem limitador');
    assert.match(check.warning, /sem limitador/, name);
  }
  assert.equal(checkRomFile('jogo.iso', 8 * 1024 * 1024 * 1024, 'psx').ok, true);
  assert.equal(formatBytes(32 * 1024 * 1024), '32 MB');
});

test('Game Boy: core pelo formato', () => {
  const gb = systemById('gameboy');
  assert.equal(coreForFile(gb, 'jogo.gba'), 'gba');
  assert.equal(coreForFile(gb, 'jogo.gb'), 'gb');
  assert.equal(coreForFile(gb, 'jogo.gbc'), 'gb');
  assert.equal(coreForFile(systemById('psx'), 'jogo.iso'), 'psx');
});

test('BIOS local sem limitador, reconhecida na biblioteca', () => {
  assert.equal(checkBiosFile('scph5501.bin', 512 * 1024).ok, true);
  assert.equal(checkBiosFile('bios.iso', 1000).ok, true);
  assert.equal(checkBiosFile('scph5501.bin', 100 * 1024 * 1024).ok, true);
  assert.equal(isBiosFileName(systemById('psx'), 'scph5501.bin'), true);
  assert.equal(isBiosFileName(systemById('psx'), 'scph1001-us.bin'), true);
  assert.equal(isBiosFileName(systemById('psx'), 'jogo.iso'), false);
  assert.equal(isBiosFileName(systemById('dreamcast'), 'dc_boot.bin'), true);
  assert.equal(isBiosFileName(systemById('arcade'), 'neogeo.zip'), true);
});

test('HTML retrô: core do sistema, BIOS só blob local, caminho recusado', () => {
  const html = buildEmulatorHtml({
    gameFileName: 'jogo.iso', gameUrl: 'blob:http://arena.local/rom', gameId: 42,
    core: 'psx', systemId: 'psx', bios: { name: 'scph5501.bin', url: 'blob:http://arena.local/bios' },
  });
  assert.ok(html.includes('EJS_core = "psx"'));
  assert.ok(html.includes('EJS_gameUrl = "blob:http://arena.local/rom"'));
  assert.ok(html.includes('EJS_externalFiles = {"/scph5501.bin":"blob:http://arena.local/bios"}'), 'BIOS via externalFiles com nome exato');
  assert.ok(html.includes('"/scph5501.bin"'));
  assert.throws(() => buildEmulatorHtml({
    gameFileName: 'jogo.iso', gameUrl: 'blob:http://arena.local/rom', gameId: 1, core: 'psx', systemId: 'psx',
    bios: { name: 'scph5501.bin', url: 'https://exemplo.com/scph5501.bin' },
  }));
  assert.throws(() => buildEmulatorHtml({
    gameFileName: 'https://exemplo.com/jogo.iso', gameUrl: 'blob:http://arena.local/rom', gameId: 1,
    core: 'psx', systemId: 'psx',
  }));
  // Core de outro sistema não entra.
  assert.throws(() => buildEmulatorHtml({
    gameFileName: 'jogo.iso', gameUrl: 'blob:http://arena.local/rom', gameId: 1, core: 'snes', systemId: 'psx',
  }));
  const snes = buildEmulatorHtml({
    gameFileName: 'jogo.sfc', gameUrl: 'blob:http://arena.local/rom', gameId: 1, core: 'snes', systemId: 'snes',
  });
  assert.ok(snes.includes('EJS_core = "snes"'));
  assert.ok(!snes.includes('EJS_externalFiles'));
});

test('gameId separa saves por sistema; arcade mantém o ID antigo', () => {
  assert.notEqual(gameIdFor('jogo', 100, 'psx'), gameIdFor('jogo', 100, 'snes'));
  assert.equal(gameIdFor('mslug', 100), gameIdFor('MSLUG', 100, 'arcade'));
  assert.ok(extensionsLabel(systemById('psx')).includes('.iso'));
});
