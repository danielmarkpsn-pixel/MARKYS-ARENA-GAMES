import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
test('home: pergaminho com texto exato do dan, sem hero antigo', () => {
  assert.ok(app.includes('ESSA É SUA ARENA DE DIVERSÃO, APROVEITE!'));
  assert.ok(app.includes('Não deixamos de brincar porque envelhecemos, envelhecemos porque deixamos de brincar.'));
  assert.ok(app.includes('DanMarkys'));
  for (const gone of ['BEM-VINDO À NOVA ERA','INFINITOS DESAFIOS','Explorar jogos','Jogos gratuitos','Jogar é gratuito','Recentemente adicionados','Recomendado para você','Todos os jogos','Turbo Run','Street Basket'])
    assert.ok(!app.includes(gone), gone);
});
test('home: ícones dourados do menu existem e destaques honestos', () => {
  // Loja/inventário fora do menu; Apoie o projeto no lugar (ícone reusado).
  for (const n of ['inicio','classicos','fliperama','retro','online','amigos','ranking','loja','perfil','painel']) {
    assert.ok(existsSync(new URL('../public/icones/'+n+'.webp', import.meta.url)), n);
    assert.ok(app.includes('/icones/'+n+'.webp'), n);
  }
  assert.ok(app.includes("label:'Apoie o projeto'"));
  assert.ok(app.includes('APOIE O PROJETO'));
  for (const gone of ['Markys Store','MARKYS STORE','Inventário','inventario','MARKYS COINS'])
    assert.ok(!app.includes(gone), gone);
  assert.ok(app.includes('3 mais jogados') && app.includes('/api/destaques'));
  assert.ok(css.includes('.home-content') && css.includes('overflow: hidden'));
});
test('destaques: contagem real de partidas online, top 3', async () => {
  const worker = (await import('../worker/index.js')).default;
  const env = { DB: { prepare: (sql) => { assert.ok(sql.includes("status IN ('playing','finished')") && sql.includes('LIMIT 3'));
    return { all: async () => ({ results: [{game:'velha',matches:5},{game:'xadrez',matches:2}] }) }; } } };
  const res = await worker.fetch(new Request('https://arena.test/api/destaques'), env);
  assert.equal(res.status, 200);
  assert.deepEqual((await res.json()).maisJogados, [{game:'velha',matches:5},{game:'xadrez',matches:2}]);
});
