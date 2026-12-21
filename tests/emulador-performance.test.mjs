import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cfg = readFileSync(new URL('../src/games/emuladorConfig.ts', import.meta.url), 'utf8');
const emu = readFileSync(new URL('../src/games/Emulador.tsx', import.meta.url), 'utf8');
const worker = readFileSync(new URL('../worker/emulador.js', import.meta.url), 'utf8');
const motor = readFileSync(new URL('../public/emulador/data/src/emulator.js', import.meta.url), 'utf8');

test('N64/PS1 nascem Leve, resto Normal', () => {
  assert.match(cfg, /systemId === 'n64' \|\| systemId === 'psx' \? 'leve' : 'normal'/);
});
test('N64 leve: nativo, sem MSAA/FXAA, HLE, GLideN64, FrameDuping', () => {
  for (const trecho of ["'320x240'", "'mupen64plus-MultiSampling': '0'", "'mupen64plus-FXAA': 'False'",
    "'mupen64plus-rspmode': 'HLE'", "'mupen64plus-rdp-plugin': 'gliden64'",
    "'mupen64plus-FrameDuping': 'True'", "'mupen64plus-cpucore': 'dynamic_recompiler'"]) {
    assert.ok(cfg.includes(trecho), trecho);
  }
  assert.ok(cfg.includes("'640x480'")); // Normal
});
test('PS1 leve: frameskip automatico e sem dithering', () => {
  assert.ok(cfg.includes("'pcsx_rearmed_frameskip_type': leve ? 'auto_threshold' : 'disabled'"));
  assert.ok(cfg.includes("'pcsx_rearmed_dithering': leve ? 'disabled' : 'enabled'"));
});
test('menu Qualidade Leve/Normal no player, persiste e recarrega', () => {
  assert.match(emu, /aria-label="Qualidade"/);
  assert.match(emu, /arena-emulador-qualidade-/);
  assert.match(emu, /quality,/);
});
test('defaultOptions chega ao core na 1a abertura e vence salvo', () => {
  assert.match(motor, /PATCH ARENA: primeira abertura/);
  assert.match(motor, /PATCH ARENA: defaultOptions/);
});
test('capas: URL direta lazy/eager, sem baixar todas em blob', () => {
  assert.match(emu, /loading=\{big \? 'eager' : 'lazy'\}/);
  assert.match(emu, /fetchPriority=\{big \? 'high' : 'low'\}/);
  assert.doesNotMatch(emu, /withCover/);
});
test('worker: capa menor vence e cache longo inline', () => {
  assert.match(worker, /cover\.size < atual\.size/);
  assert.match(worker, /private, max-age=31536000, immutable/);
  assert.match(worker, /isCover \? 'inline'/);
});
