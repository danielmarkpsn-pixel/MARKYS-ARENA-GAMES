import { handleAuth, handleAdmin } from './auth.js';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      try {
        return url.pathname.startsWith('/api/admin/')
          ? await handleAdmin(request, env)
          : await handleAuth(request, env);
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
