// Chat (sala/amigos), avatar próprio, notificação de sala e catálogo
// sem Pinball/Fliperama. Migration real + SQLite em memória (D1).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handleAuth, handlePerfil, handleAvatar, validateAvatarImage } from '../worker/auth.js';
import { handleAmigos } from '../worker/amigos.js';
import { handleOnline } from '../worker/online.js';
import { handleChat, normalizeChatBody } from '../worker/chat.js';

function makeEnv() {
  const sqlite = new DatabaseSync(':memory:');
  for (const file of ['0001_login.sql', '0002_admin.sql', '0003_perfil.sql',
    '0004_amigos.sql', '0005_online.sql', '0006_salas_ranking_loja.sql',
    '0007_avatar_chat_notificacoes.sql']) {
    sqlite.exec(readFileSync(new URL(`../migrations/${file}`, import.meta.url), 'utf8'));
  }
  const DB = {
    prepare(sql) {
      let params = [];
      return {
        bind(...values) { params = values; return this; },
        async first() { return sqlite.prepare(sql).get(...params) ?? null; },
        async run() {
          const info = sqlite.prepare(sql).run(...params);
          return { success: true, meta: { changes: Number(info.changes) } };
        },
        async all() { return { results: sqlite.prepare(sql).all(...params) }; },
      };
    },
  };
  return { DB, sqlite };
}
function req(path, { method = 'GET', body, cookie, origin = 'https://arena.test' } = {}) {
  const headers = { 'cf-connecting-ip': '203.0.113.7' };
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (cookie) headers.cookie = cookie;
  if (origin) headers.origin = origin;
  return new Request(`https://arena.test${path}`, {
    method, headers, body: body === undefined ? undefined : JSON.stringify(body),
  });
}
const cookieOf = (res) => (res.headers.get('set-cookie') || '').split(';')[0];
async function register(env, nickname, email) {
  const res = await handleAuth(req('/api/auth/register', {
    method: 'POST', body: { nickname, email, password: 'senha-forte-123' },
  }), env);
  assert.equal(res.status, 201, nickname);
  const user = (await res.clone().json()).user;
  return { cookie: cookieOf(res), user };
}
async function makeFriends(env, a, b) {
  await handleAmigos(req('/api/amigos/pedir', {
    method: 'POST', cookie: a.cookie, body: { userId: b.user.id },
  }), env);
  const res = await handleAmigos(req('/api/amigos/responder', {
    method: 'POST', cookie: b.cookie, body: { userId: a.user.id, accept: true },
  }), env);
  assert.equal(res.status, 200);
}

// PNG 1x1 válido.
const PNG_1PX = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=';

test('avatar próprio: valida tipo/assinatura/tamanho, salva, serve e remove', async () => {
  assert.equal(validateAvatarImage(PNG_1PX), PNG_1PX);
  assert.equal(validateAvatarImage('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4='), null);
  assert.equal(validateAvatarImage('data:image/png;base64,aGVsbG8='), null); // assinatura falsa
  assert.equal(validateAvatarImage('data:image/png;base64,' + 'A'.repeat(200_000)), null);
  assert.equal(validateAvatarImage(42), null);

  const env = makeEnv();
  const dan = await register(env, 'Gladiador', 'dan@exemplo.com');
  const saved = await handlePerfil(req('/api/perfil', {
    method: 'PATCH', cookie: dan.cookie, body: { avatarImage: PNG_1PX },
  }), env);
  assert.equal(saved.status, 200);
  assert.equal((await saved.json()).user.avatarCustom, true);

  const img = await handleAvatar(req(`/api/avatar/${dan.user.id}`), env);
  assert.equal(img.status, 200);
  assert.equal(img.headers.get('content-type'), 'image/png');
  assert.ok((await img.arrayBuffer()).byteLength > 10);

  // Escolher da lista volta pros 24 e apaga a imagem própria.
  const back = await handlePerfil(req('/api/perfil', {
    method: 'PATCH', cookie: dan.cookie, body: { avatarId: 'panda' },
  }), env);
  assert.equal((await back.json()).user.avatarCustom, false);
  assert.equal((await handleAvatar(req(`/api/avatar/${dan.user.id}`), env)).status, 404);

  const bad = await handlePerfil(req('/api/perfil', {
    method: 'PATCH', cookie: dan.cookie, body: { avatarImage: 'data:text/html;base64,PGI+' },
  }), env);
  assert.equal(bad.status, 400);
});

test('chat entre amigos: só amigos, lê, marca lida e conta no badge', async () => {
  assert.equal(normalizeChatBody('  oi   arena '), 'oi arena');
  assert.equal(normalizeChatBody(''), null);
  assert.equal(normalizeChatBody('x'.repeat(501)), null);

  const env = makeEnv();
  const a = await register(env, 'JogadorA', 'a@exemplo.com');
  const b = await register(env, 'JogadorB', 'b@exemplo.com');
  const c = await register(env, 'JogadorC', 'c@exemplo.com');

  // Sem amizade: barrado.
  const denied = await handleChat(req(`/api/chat/amigo/${b.user.id}`, {
    method: 'POST', cookie: a.cookie, body: { body: 'oi' },
  }), env);
  assert.equal(denied.status, 403);

  await makeFriends(env, a, b);
  const sent = await handleChat(req(`/api/chat/amigo/${b.user.id}`, {
    method: 'POST', cookie: a.cookie, body: { body: 'Bora jogar?' },
  }), env);
  assert.equal(sent.status, 201);
  assert.equal((await sent.json()).messages[0].mine, true);

  // Badge de B conta a não lida; abrir a conversa zera.
  const presence = await handleAmigos(req('/api/amigos/presenca', {
    method: 'POST', cookie: b.cookie, body: {},
  }), env);
  assert.equal((await presence.json()).counts.chat, 1);
  const read = await handleChat(req(`/api/chat/amigo/${a.user.id}`, { cookie: b.cookie }), env);
  const msgs = (await read.json()).messages;
  assert.equal(msgs.length, 1);
  assert.equal(msgs[0].sender.nickname, 'JogadorA');
  const presence2 = await handleAmigos(req('/api/amigos/presenca', {
    method: 'POST', cookie: b.cookie, body: {},
  }), env);
  assert.equal((await presence2.json()).counts.chat, 0);

  // Terceiro sem amizade não lê a conversa dos outros.
  const third = await handleChat(req(`/api/chat/amigo/${a.user.id}`, { cookie: c.cookie }), env);
  assert.equal(third.status, 403);
});

test('chat da sala + notificação: entrar na sala avisa o dono', async () => {
  const env = makeEnv();
  const host = await register(env, 'DonoSala', 'dono@exemplo.com');
  const guest = await register(env, 'Visitante', 'visita@exemplo.com');
  const third = await register(env, 'Curioso', 'curioso@exemplo.com');

  const created = await handleOnline(req('/api/online/salas', {
    method: 'POST', cookie: host.cookie, body: { game: 'velha' },
  }), env);
  assert.equal(created.status, 201);
  const room = (await created.json()).room;

  const entered = await handleOnline(req(`/api/online/salas/${room.id}/entrar`, {
    method: 'POST', cookie: guest.cookie, body: {},
  }), env);
  assert.equal(entered.status, 200);
  const { matchId } = await entered.json();

  // Dono recebe a notificação no heartbeat, uma vez só.
  const beat = await handleAmigos(req('/api/amigos/presenca', {
    method: 'POST', cookie: host.cookie, body: {},
  }), env);
  const beatData = await beat.json();
  assert.equal(beatData.notifications.length, 1);
  assert.match(beatData.notifications[0].message, /Visitante entrou na sua sala/);
  assert.equal(beatData.notifications[0].matchId, matchId);
  const beat2 = await handleAmigos(req('/api/amigos/presenca', {
    method: 'POST', cookie: host.cookie, body: {},
  }), env);
  assert.equal((await beat2.json()).notifications.length, 0);

  // Chat da sala: os dois participantes falam, terceiro recebe 404.
  const sent = await handleChat(req(`/api/chat/sala/${matchId}`, {
    method: 'POST', cookie: guest.cookie, body: { body: 'Boa partida!' },
  }), env);
  assert.equal(sent.status, 201);
  const read = await handleChat(req(`/api/chat/sala/${matchId}`, { cookie: host.cookie }), env);
  assert.equal((await read.json()).messages[0].body, 'Boa partida!');
  const denied = await handleChat(req(`/api/chat/sala/${matchId}`, { cookie: third.cookie }), env);
  assert.equal(denied.status, 404);
});

test('catálogo: sem Pinball, sem Fliperama, Arcade nos Jogos Retrô', () => {
  const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(app, /pinball/i);
  assert.doesNotMatch(app, /fliperama/i);
  assert.match(app, /id:'emulador',name:'Emulador Arcade',category:'Retrô'/);
  const perfil = readFileSync(new URL('../src/Perfil.tsx', import.meta.url), 'utf8');
  assert.match(perfil, /Subir minha imagem/);
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  assert.match(css, /\.avatar-box img \{[^}]*object-fit: contain/);
  assert.match(css, /\.avatar-box \{[^}]*linear-gradient\(145deg, #f6e2a8/); // moldura dourada
});
