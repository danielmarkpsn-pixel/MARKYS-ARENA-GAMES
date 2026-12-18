import { handleAuth, handleAdmin, handlePerfil } from './auth.js';
import { handleAmigos } from './amigos.js';
import { handleOnline } from './online.js';
import { handleEmulador } from './emulador.js';
import { handleLoja, handleRanking } from './loja.js';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      try {
        if (url.pathname === '/api/destaques') return await handleDestaques(env);
        if (url.pathname.startsWith('/api/admin/')) return await handleAdmin(request, env);
        if (url.pathname === '/api/perfil') return await handlePerfil(request, env);
        if (url.pathname.startsWith('/api/amigos')) return await handleAmigos(request, env);
        if (url.pathname.startsWith('/api/online')) return await handleOnline(request, env);
        if (url.pathname.startsWith('/api/emulador')) return await handleEmulador(request, env);
        if (url.pathname.startsWith('/api/loja')) return await handleLoja(request, env);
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
