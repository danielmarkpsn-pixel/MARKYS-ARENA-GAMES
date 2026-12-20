import { handleAuth, handleAdmin, handlePerfil, handleAvatar } from './auth.js';
import { handleChat } from './chat.js';
import { handleAmigos } from './amigos.js';
import { handleOnline } from './online.js';
import { handleEmulador } from './emulador.js';
import { handleRanking } from './ranking.js';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    // Motor do emulador auto-hospedado: cores no R2 markys-arena-emulador
    // (só o motor, nenhuma ROM), servidos pela própria origem com cache
    // longo. Base (loader/src/css) é asset estático em public/emulador/.
    if (url.pathname.startsWith('/emulador/data/cores/')) {
      const key = url.pathname.slice('/emulador/data/cores/'.length);
      if (!/^(reports\/[a-z0-9_]+\.json|[a-z0-9_]+(-legacy)?-wasm\.data)$/.test(key) || !env.MOTOR) {
        return new Response('Não encontrado.', { status: 404 });
      }
      const obj = await env.MOTOR.get(key);
      if (!obj) return new Response('Não encontrado.', { status: 404 });
      return new Response(obj.body, {
        headers: {
          'content-type': key.endsWith('.json') ? 'application/json' : 'application/octet-stream',
          'cache-control': 'public, max-age=31536000, immutable',
          'content-length': String(obj.size),
        },
      });
    }
    if (url.pathname.startsWith('/api/')) {
      try {
        if (url.pathname === '/api/destaques') return await handleDestaques(env);
        if (url.pathname.startsWith('/api/admin/')) return await handleAdmin(request, env);
        if (url.pathname === '/api/perfil') return await handlePerfil(request, env);
        if (url.pathname.startsWith('/api/avatar/')) return await handleAvatar(request, env);
        if (url.pathname.startsWith('/api/chat/')) return await handleChat(request, env);
        if (url.pathname.startsWith('/api/amigos')) return await handleAmigos(request, env);
        if (url.pathname.startsWith('/api/online')) return await handleOnline(request, env);
        if (url.pathname.startsWith('/api/emulador')) return await handleEmulador(request, env);
        // Loja encerrada (ordem de dan): rota antiga responde 410 limpo,
        // sem tocar em login/perfil/ranking/salas/amigos nem nos dados.
        if (url.pathname.startsWith('/api/loja') || url.pathname.startsWith('/api/inventario')) {
          return new Response(JSON.stringify({ error: 'A loja foi encerrada.' }), {
            status: 410,
            headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
          });
        }
        if (url.pathname === '/api/ranking') return await handleRanking(request, env);
        return await handleAuth(request, env);
      } catch (error) {
        console.error('auth error', error);
        return new Response(JSON.stringify({ error: 'Erro interno. Tente de novo.' }), {
          status: 500,
          headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
        });
      }
    }
    // Assets estáticos (SPA) — run_worker_first só manda /api/* pra cá,
    // mas o fallback mantém o comportamento se a config mudar.
    if (env.ASSETS) return env.ASSETS.fetch(request);
    return new Response('Não encontrado.', { status: 404 });
  },
};

// Destaques da home: 3 jogos com mais partidas online registradas
// (playing/finished). Sem dado inventado: sem partidas, lista vazia.
async function handleDestaques(env) {
  const { results } = await env.DB.prepare(
    `SELECT game, COUNT(*) AS matches FROM matches
     WHERE status IN ('playing','finished')
     GROUP BY game ORDER BY matches DESC, game ASC LIMIT 3`,
  ).all();
  return new Response(JSON.stringify({ maisJogados: results ?? [] }), {
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}
