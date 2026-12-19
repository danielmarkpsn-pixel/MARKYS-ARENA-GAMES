// MARKYS ARENA GAMES — autenticação (passo 1)
// E-mail/senha + Google OAuth sobre D1. Sem dependências: só WebCrypto,
// disponível no Cloudflare Workers e no Node >= 20 (testes).
//
// Segurança:
// - senha com PBKDF2-HMAC-SHA256, salt aleatório por usuário;
// - cookie de sessão HttpOnly/Secure/SameSite=Lax; no banco só o hash do token;
// - mensagens genéricas (anti-enumeração) e verificação dummy p/ timing;
// - rate limit por IP e por e-mail na tabela auth_attempts;
// - mutações exigem mesma origem (Origin/Sec-Fetch-Site) — CSRF;
// - Google: authorization code + PKCE (S256) + state + nonce, id_token
//   validado contra o JWKS do Google (assinatura, iss, aud, exp, nonce).

export const SESSION_COOKIE = 'arena_session';
const SESSION_DAYS = 30;
const PBKDF2_ITERATIONS = 100_000;
const RATE_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_IP = 20;
const RATE_LIMIT_EMAIL = 8;

const enc = new TextEncoder();
const dec = new TextDecoder();

function b64url(bytes) {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function b64urlDecode(text) {
  const padded = text.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (text.length % 4)) % 4);
  const bin = atob(padded);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
function randomToken(bytes = 32) {
  return b64url(crypto.getRandomValues(new Uint8Array(bytes)));
}
async function sha256Hex(text) {
  const digest = await crypto.subtle.digest('SHA-256', enc.encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: PBKDF2_ITERATIONS }, key, 256);
  return `pbkdf2-sha256$${PBKDF2_ITERATIONS}$${b64url(salt)}$${b64url(new Uint8Array(bits))}`;
}

export async function verifyPassword(password, stored) {
  if (!stored || typeof stored !== 'string') {
    // Dummy com o mesmo custo: não vaza por timing se a conta existe.
    await hashPassword(password || 'dummy');
    return false;
  }
  const parts = stored.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2-sha256') return false;
  const iterations = Number(parts[1]);
  if (!Number.isInteger(iterations) || iterations < 1000 || iterations > 2_000_000) return false;
  const salt = b64urlDecode(parts[2]);
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256);
  return timingSafeEqual(b64url(new Uint8Array(bits)), parts[3]);
}

// ---------- validação ----------
export function normalizeEmail(value) {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  if (email.length < 5 || email.length > 254) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return null;
  return email;
}
export function normalizeNickname(value) {
  if (typeof value !== 'string') return null;
  const nickname = value.trim().replace(/\s+/g, ' ');
  if (nickname.length < 3 || nickname.length > 20) return null;
  if (!/^[\p{L}\p{N}][\p{L}\p{N} _.\-]*$/u.test(nickname)) return null;
  return nickname;
}
export function validPassword(value) {
  return typeof value === 'string' && value.length >= 8 && value.length <= 128;
}
export function nicknameKey(nickname) {
  return nickname.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

// ---------- perfil ----------
// Itens grátis que todo jogador possui. Id fora da lista (futuro item
// pago da loja) é recusado: equipar só o que a conta realmente tem.
export const FREE_AVATARS = ['padrao', 'leao', 'lobo', 'aguia', 'dragao', 'raposa', 'coruja', 'tigre', 'touro'];
// Molduras comuns (grátis): somente cores, formato quadrado.
export const FREE_FRAMES = ['azul', 'verde', 'rosa', 'vermelho', 'amarelo', 'roxo', 'branco'];
// Ids antigos das molduras grátis (antes da correção: grátis é infantil
// e colorido, dourado é premium). Aceitos e gravados já no id novo.
const LEGACY_FRAMES = { classica: 'azul', dupla: 'verde', prata: 'rosa' };
export const normalizeFrameId = (frameId) => (frameId ? (LEGACY_FRAMES[frameId] ?? frameId) : null);
export function normalizeBio(value) {
  if (typeof value !== 'string') return null;
  const bio = value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().replace(/\s+/g, ' ');
  return bio.length <= 80 ? bio : null;
}

// ---------- respostas ----------
export function json(status, body, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extraHeaders },
  });
}
const genericLoginError = () => json(401, { error: 'E-mail ou senha incorretos.' });
const genericRegisterError = () =>
  json(400, { error: 'Não foi possível concluir o cadastro. Confira os dados ou tente entrar.' });

function publicUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    nickname: row.nickname,
    avatarId: row.avatar_id,
    frameId: normalizeFrameId(row.frame_id),
    bio: row.bio ?? '',
    createdAt: row.created_at ?? null,
    coins: row.coins_balance,
    themeId: row.theme_id ?? null,
    isAdmin: row.is_admin === 1,
  };
}
function sessionCookie(token, maxAgeSeconds) {
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAgeSeconds}`;
}
function readCookie(request, name) {
  const header = request.headers.get('cookie') || '';
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return rest.join('=');
  }
  return null;
}
export function sameOrigin(request) {
  const origin = request.headers.get('origin');
  if (origin) {
    try { return new URL(origin).host === new URL(request.url).host; } catch { return false; }
  }
  const fetchSite = request.headers.get('sec-fetch-site');
  return !fetchSite || fetchSite === 'same-origin' || fetchSite === 'none';
}
export async function readJsonBody(request) {
  const type = request.headers.get('content-type') || '';
  if (!type.includes('application/json')) return null;
  const text = await request.text();
  if (text.length > 8192) return null;
  try { return JSON.parse(text); } catch { return null; }
}
function clientIp(request) {
  return request.headers.get('cf-connecting-ip')
    || (request.headers.get('x-forwarded-for') || '').split(',')[0].trim()
    || 'sem-ip';
}

// ---------- banco ----------
async function rateLimited(db, action, ip, email) {
  const since = new Date(Date.now() - RATE_WINDOW_MS).toISOString();
  const buckets = [`ip:${await sha256Hex(ip)}`, ...(email ? [`email:${await sha256Hex(email)}`] : [])];
  for (const bucket of buckets) {
    const limit = bucket.startsWith('ip:') ? RATE_LIMIT_IP : RATE_LIMIT_EMAIL;
    const row = await db.prepare(
      'SELECT COUNT(*) AS total FROM auth_attempts WHERE bucket_key = ? AND action = ? AND created_at >= ?',
    ).bind(bucket, action, since).first();
    if (row && row.total >= limit) return true;
  }
  const now = new Date().toISOString();
  for (const bucket of buckets) {
    await db.prepare('INSERT INTO auth_attempts (bucket_key, action, created_at) VALUES (?, ?, ?)')
      .bind(bucket, action, now).run();
  }
  // Limpeza oportunista de tentativas velhas.
  await db.prepare('DELETE FROM auth_attempts WHERE created_at < ?')
    .bind(new Date(Date.now() - RATE_WINDOW_MS * 4).toISOString()).run();
  return false;
}

async function createSession(db, userId, request) {
  const token = randomToken(32);
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await db.prepare(
    'INSERT INTO sessions (token_hash, user_id, created_at, expires_at, last_seen_at, user_agent) VALUES (?, ?, ?, ?, ?, ?)',
  ).bind(await sha256Hex(token), userId, now.toISOString(), expires.toISOString(), now.toISOString(),
    (request.headers.get('user-agent') || '').slice(0, 200)).run();
  await db.prepare('UPDATE users SET last_login_at = ?, updated_at = ? WHERE id = ?')
    .bind(now.toISOString(), now.toISOString(), userId).run();
  try {
    await db.prepare('UPDATE users SET last_seen_at = ? WHERE id = ?')
      .bind(now.toISOString(), userId).run();
  } catch { /* coluna de presença entra na migration 0004 */ }
  return token;
}

export async function userFromSession(db, request) {
  const token = readCookie(request, SESSION_COOKIE);
  if (!token) return null;
  const tokenHash = await sha256Hex(token);
  const row = await db.prepare(
    `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > ?`,
  ).bind(tokenHash, new Date().toISOString()).first();
  return row || null;
}

async function uniqueNickname(db, base) {
  const clean = normalizeNickname(base) || 'Jogador';
  let candidate = clean;
  for (let i = 0; i < 20; i++) {
    const taken = await db.prepare('SELECT id FROM users WHERE nickname_key = ?')
      .bind(nicknameKey(candidate)).first();
    if (!taken) return candidate;
    candidate = `${clean.slice(0, 15)} ${Math.floor(100 + Math.random() * 900)}`;
  }
  return `${clean.slice(0, 12)} ${randomToken(4)}`;
}

async function insertUser(db, { email, passwordHash, nickname }) {
  const now = new Date().toISOString();
  const user = {
    id: crypto.randomUUID(), email, password_hash: passwordHash,
    nickname, nickname_key: nicknameKey(nickname),
    avatar_id: 'padrao', frame_id: null, bio: null, coins_balance: 0, is_admin: 0,
    created_at: now,
  };
  await db.prepare(
    `INSERT INTO users (id, email, password_hash, nickname, nickname_key, avatar_id, frame_id, coins_balance, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).bind(user.id, user.email, user.password_hash, user.nickname, user.nickname_key,
    user.avatar_id, user.frame_id, user.coins_balance, now, now).run();
  return user;
}

// ---------- Google OAuth ----------
function googleConfigured(env) {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
}
function safeRedirect(value) {
  if (typeof value !== 'string') return '/';
  return value.startsWith('/') && !value.startsWith('//') ? value.slice(0, 200) : '/';
}

async function googleStart(request, env) {
  if (!googleConfigured(env)) {
    return json(503, { error: 'Login com Google em configuração.' });
  }
  const url = new URL(request.url);
  const state = randomToken(32);
  const nonce = randomToken(32);
  const verifier = randomToken(48);
  const challenge = b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(verifier))));
  const now = new Date();
  await env.DB.prepare(
    'INSERT INTO oauth_states (state_hash, code_verifier, nonce, redirect_to, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)',
  ).bind(await sha256Hex(state), verifier, nonce, safeRedirect(url.searchParams.get('next')),
    now.toISOString(), new Date(now.getTime() + 10 * 60 * 1000).toISOString()).run();
  await env.DB.prepare('DELETE FROM oauth_states WHERE expires_at < ?').bind(now.toISOString()).run();

  const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  authUrl.searchParams.set('client_id', env.GOOGLE_CLIENT_ID);
  authUrl.searchParams.set('redirect_uri', `${url.origin}/api/auth/google/callback`);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('scope', 'openid email profile');
  authUrl.searchParams.set('state', state);
  authUrl.searchParams.set('nonce', nonce);
  authUrl.searchParams.set('code_challenge', challenge);
  authUrl.searchParams.set('code_challenge_method', 'S256');
  authUrl.searchParams.set('prompt', 'select_account');
  return Response.redirect(authUrl.toString(), 302);
}

async function verifyGoogleIdToken(idToken, env, expectedNonce) {
  const [headB64, payloadB64, signatureB64] = idToken.split('.');
  if (!headB64 || !payloadB64 || !signatureB64) throw new Error('id_token inválido');
  const header = JSON.parse(dec.decode(b64urlDecode(headB64)));
  const payload = JSON.parse(dec.decode(b64urlDecode(payloadB64)));
  if (header.alg !== 'RS256' || !header.kid) throw new Error('id_token alg');
  const jwksResponse = await fetch('https://www.googleapis.com/oauth2/v3/certs');
  if (!jwksResponse.ok) throw new Error('jwks');
  const { keys } = await jwksResponse.json();
  const jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) throw new Error('kid desconhecido');
  const key = await crypto.subtle.importKey('jwk', jwk,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const valid = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key,
    b64urlDecode(signatureB64), enc.encode(`${headB64}.${payloadB64}`));
  if (!valid) throw new Error('assinatura');
  const nowSeconds = Math.floor(Date.now() / 1000);
  if (!['https://accounts.google.com', 'accounts.google.com'].includes(payload.iss)) throw new Error('iss');
  if (payload.aud !== env.GOOGLE_CLIENT_ID) throw new Error('aud');
  if (!payload.exp || payload.exp < nowSeconds) throw new Error('exp');
  if (payload.nonce !== expectedNonce) throw new Error('nonce');
  if (!payload.sub || !payload.email || payload.email_verified !== true) throw new Error('email não verificado');
  return payload;
}

async function googleCallback(request, env) {
  const url = new URL(request.url);
  const fail = () => Response.redirect(`${url.origin}/?auth=erro`, 302);
  if (!googleConfigured(env)) return fail();
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  if (!code || !state) return fail();
  const stateHash = await sha256Hex(state);
  const stored = await env.DB.prepare(
    'SELECT * FROM oauth_states WHERE state_hash = ? AND expires_at > ?',
  ).bind(stateHash, new Date().toISOString()).first();
  if (!stored) return fail();
  await env.DB.prepare('DELETE FROM oauth_states WHERE state_hash = ?').bind(stateHash).run();

  const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      redirect_uri: `${url.origin}/api/auth/google/callback`,
      grant_type: 'authorization_code',
      code_verifier: stored.code_verifier,
    }),
  });
  if (!tokenResponse.ok) return fail();
  const tokens = await tokenResponse.json();
  if (!tokens.id_token) return fail();

  let profile;
  try {
    profile = await verifyGoogleIdToken(tokens.id_token, env, stored.nonce);
  } catch {
    return fail();
  }
  const email = normalizeEmail(profile.email);
  if (!email) return fail();

  // 1) já vinculado; 2) mesmo e-mail verificado vincula sem duplicar; 3) cria.
  let user = await env.DB.prepare(
    `SELECT u.* FROM oauth_accounts o JOIN users u ON u.id = o.user_id
     WHERE o.provider = 'google' AND o.provider_user_id = ?`,
  ).bind(profile.sub).first();
  if (!user) {
    user = await env.DB.prepare('SELECT * FROM users WHERE email = ? COLLATE NOCASE').bind(email).first();
    if (!user) {
      const nickname = await uniqueNickname(env.DB, profile.name || email.split('@')[0]);
      user = await insertUser(env.DB, { email, passwordHash: null, nickname });
    }
    await env.DB.prepare(
      'INSERT OR IGNORE INTO oauth_accounts (provider, provider_user_id, user_id, email, created_at) VALUES (?, ?, ?, ?, ?)',
    ).bind('google', profile.sub, user.id, email, new Date().toISOString()).run();
  }
  const token = await createSession(env.DB, user.id, request);
  return new Response(null, {
    status: 302,
    headers: {
      location: `${url.origin}${safeRedirect(stored.redirect_to)}`,
      'set-cookie': sessionCookie(token, SESSION_DAYS * 24 * 60 * 60),
      'cache-control': 'no-store',
    },
  });
}

// ---------- painel admin ----------
// Só leitura, só para is_admin=1 (flag muda direto no D1, nunca por rota).
// Nunca expõe password_hash, token ou hash de sessão.
async function requireAdmin(request, env) {
  const user = await userFromSession(env.DB, request);
  if (!user) return { error: json(401, { error: 'Entre para continuar.' }) };
  if (user.is_admin !== 1) return { error: json(403, { error: 'Acesso restrito.' }) };
  return { user };
}

function startOfTodayManaus(now = new Date()) {
  // America/Manaus é UTC-4 sem horário de verão: meia-noite local = 04:00Z.
  const manaus = new Date(now.getTime() - 4 * 60 * 60 * 1000);
  return new Date(Date.UTC(manaus.getUTCFullYear(), manaus.getUTCMonth(), manaus.getUTCDate(), 4));
}

async function adminResumo(env) {
  const now = new Date();
  const day = 24 * 60 * 60 * 1000;
  const row = await env.DB.prepare(
    `SELECT
       COUNT(*) AS total,
       COALESCE(SUM(created_at >= ?), 0) AS hoje,
       COALESCE(SUM(created_at >= ?), 0) AS ultimos7,
       COALESCE(SUM(created_at >= ?), 0) AS ultimos30,
       COALESCE(SUM(coins_balance), 0) AS coins
     FROM users`,
  ).bind(
    startOfTodayManaus(now).toISOString(),
    new Date(now.getTime() - 7 * day).toISOString(),
    new Date(now.getTime() - 30 * day).toISOString(),
  ).first();
  const sessions = await env.DB.prepare(
    'SELECT COUNT(*) AS total FROM sessions WHERE expires_at > ?',
  ).bind(now.toISOString()).first();
  return json(200, {
    resumo: {
      totalContas: row?.total ?? 0,
      cadastrosHoje: row?.hoje ?? 0,
      cadastros7Dias: row?.ultimos7 ?? 0,
      cadastros30Dias: row?.ultimos30 ?? 0,
      sessoesAtivas: sessions?.total ?? 0,
      coinsEmCirculacao: row?.coins ?? 0,
    },
  });
}

async function adminUsuarios(request, env) {
  const url = new URL(request.url);
  const q = (url.searchParams.get('q') || '').trim().slice(0, 100);
  const limitRaw = Number.parseInt(url.searchParams.get('limit') || '', 10);
  const offsetRaw = Number.parseInt(url.searchParams.get('offset') || '', 10);
  const limit = Number.isFinite(limitRaw) ? Math.min(100, Math.max(1, limitRaw)) : 50;
  const offset = Number.isFinite(offsetRaw) ? Math.min(100_000, Math.max(0, offsetRaw)) : 0;

  let where = '';
  const params = [];
  if (q) {
    const like = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
    where = "WHERE (nickname LIKE ? ESCAPE '\\' COLLATE NOCASE OR email LIKE ? ESCAPE '\\' COLLATE NOCASE)";
    params.push(like, like);
  }
  const totalRow = await env.DB.prepare(`SELECT COUNT(*) AS total FROM users ${where}`)
    .bind(...params).first();
  const { results } = await env.DB.prepare(
    `SELECT u.id, u.nickname, u.email, u.created_at, u.coins_balance,
            u.avatar_id, u.frame_id, u.is_admin,
            (SELECT MAX(s.created_at) FROM sessions s WHERE s.user_id = u.id) AS ultima_sessao
     FROM users u ${where}
     ORDER BY u.created_at DESC
     LIMIT ? OFFSET ?`,
  ).bind(...params, limit, offset).all();
  return json(200, {
    usuarios: (results || []).map((row) => ({
      id: row.id,
      apelido: row.nickname,
      email: row.email,
      criadoEm: row.created_at,
      coins: row.coins_balance,
      avatarId: row.avatar_id,
      frameId: normalizeFrameId(row.frame_id),
      isAdmin: row.is_admin === 1,
      ultimaSessao: row.ultima_sessao ?? null,
    })),
    total: totalRow?.total ?? 0,
    limit,
    offset,
  });
}

export async function handleAdmin(request, env) {
  if (!env.DB) return json(503, { error: 'Login em configuração.' });
  if (request.method !== 'GET') return json(404, { error: 'Não encontrado.' });
  const { error } = await requireAdmin(request, env);
  if (error) return error;
  const path = new URL(request.url).pathname;
  if (path === '/api/admin/resumo') return adminResumo(env);
  if (path === '/api/admin/usuarios') return adminUsuarios(request, env);
  return json(404, { error: 'Não encontrado.' });
}

// ---------- perfil (avatar, moldura, apelido, bio) ----------
// PATCH/POST /api/perfil, autenticado, mesma origem. Atualização parcial:
// só os campos enviados mudam. Avatar/moldura só da lista grátis.
export async function handlePerfil(request, env) {
  if (!env.DB) return json(503, { error: 'Login em configuração.' });
  if (new URL(request.url).pathname !== '/api/perfil') return json(404, { error: 'Não encontrado.' });
  if (request.method !== 'PATCH' && request.method !== 'POST') return json(404, { error: 'Não encontrado.' });
  if (!sameOrigin(request)) return json(403, { error: 'Origem não permitida.' });
  const user = await userFromSession(env.DB, request);
  if (!user) return json(401, { error: 'Entre para continuar.' });
  const body = await readJsonBody(request);
  if (!body || typeof body !== 'object') return json(400, { error: 'Dados inválidos.' });

  const sets = [];
  const params = [];
  if ('avatarId' in body) {
    if (!FREE_AVATARS.includes(body.avatarId)) return json(400, { error: 'Avatar indisponível.' });
    sets.push('avatar_id = ?'); params.push(body.avatarId);
  }
  if ('frameId' in body) {
    const frameId = normalizeFrameId(body.frameId);
    if (frameId !== null && !FREE_FRAMES.includes(frameId)) {
      return json(400, { error: 'Moldura indisponível.' });
    }
    sets.push('frame_id = ?'); params.push(frameId);
  }
  if ('nickname' in body) {
    const nickname = normalizeNickname(body.nickname);
    if (!nickname) return json(400, { error: 'Apelido inválido: de 3 a 20 caracteres, letras e números.' });
    const taken = await env.DB.prepare('SELECT id FROM users WHERE nickname_key = ? AND id <> ?')
      .bind(nicknameKey(nickname), user.id).first();
    if (taken) return json(409, { error: 'Apelido indisponível.' });
    sets.push('nickname = ?', 'nickname_key = ?'); params.push(nickname, nicknameKey(nickname));
  }
  if ('bio' in body) {
    const bio = normalizeBio(body.bio);
    if (bio === null) return json(400, { error: 'Bio de até 80 caracteres.' });
    sets.push('bio = ?'); params.push(bio || null);
  }
  if (sets.length === 0) return json(400, { error: 'Nada para salvar.' });

  sets.push('updated_at = ?'); params.push(new Date().toISOString(), user.id);
  try {
    await env.DB.prepare(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`).bind(...params).run();
  } catch {
    // Corrida de apelido único entre a checagem e o update.
    return json(409, { error: 'Apelido indisponível.' });
  }
  const updated = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(user.id).first();
  return json(200, { user: publicUser(updated) });
}

// ---------- rotas ----------
export async function handleAuth(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  if (!env.DB) return json(503, { error: 'Login em configuração.' });

  if (path === '/api/auth/me' && request.method === 'GET') {
    const user = await userFromSession(env.DB, request);
    return json(200, { user: publicUser(user), googleConfigured: googleConfigured(env) });
  }

  if (path === '/api/auth/google/start' && request.method === 'GET') {
    return googleStart(request, env);
  }
  if (path === '/api/auth/google/callback' && request.method === 'GET') {
    return googleCallback(request, env);
  }

  if (request.method !== 'POST') return json(404, { error: 'Não encontrado.' });
  if (!sameOrigin(request)) return json(403, { error: 'Origem não permitida.' });

  if (path === '/api/auth/logout') {
    const token = readCookie(request, SESSION_COOKIE);
    if (token) {
      await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?')
        .bind(await sha256Hex(token)).run();
    }
    return json(200, { ok: true }, { 'set-cookie': sessionCookie('', 0) });
  }

  const body = await readJsonBody(request);
  if (!body) return json(400, { error: 'Dados inválidos.' });
  const ip = clientIp(request);

  if (path === '/api/auth/register') {
    const email = normalizeEmail(body.email);
    const nickname = normalizeNickname(body.nickname);
    if (!email || !nickname || !validPassword(body.password)) return genericRegisterError();
    if (await rateLimited(env.DB, 'register', ip, email)) {
      return json(429, { error: 'Muitas tentativas. Aguarde alguns minutos.' });
    }
    try {
      const user = await insertUser(env.DB, {
        email, nickname, passwordHash: await hashPassword(body.password),
      });
      const token = await createSession(env.DB, user.id, request);
      return json(201, { user: publicUser(user) },
        { 'set-cookie': sessionCookie(token, SESSION_DAYS * 24 * 60 * 60) });
    } catch {
      return genericRegisterError();
    }
  }

  if (path === '/api/auth/login') {
    const email = normalizeEmail(body.email);
    if (!email || typeof body.password !== 'string' || body.password.length > 128) {
      return genericLoginError();
    }
    if (await rateLimited(env.DB, 'login', ip, email)) {
      return json(429, { error: 'Muitas tentativas. Aguarde alguns minutos.' });
    }
    const user = await env.DB.prepare('SELECT * FROM users WHERE email = ? COLLATE NOCASE')
      .bind(email).first();
    const ok = await verifyPassword(body.password, user?.password_hash);
    if (!user || !ok) return genericLoginError();
    const token = await createSession(env.DB, user.id, request);
    return json(200, { user: publicUser(user) },
      { 'set-cookie': sessionCookie(token, SESSION_DAYS * 24 * 60 * 60) });
  }

  return json(404, { error: 'Não encontrado.' });
}
