import { handleAuth, handleAdmin, handlePerfil } from './auth.js';
import { handleAmigos } from './amigos.js';
import { handleOnline } from './online.js';
import { handleEmulador } from './emulador.js';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      try {
        if (url.pathname.startsWith('/api/admin/')) return await handleAdmin(request, env);
        if (url.pathname === '/api/perfil') return await handlePerfil(request, env);
        if (url.pathname.startsWith('/api/amigos')) return await handleAmigos(request, env);
        if (url.pathname.startsWith('/api/online')) return await handleOnline(request, env);
        if (url.pathname.startsWith('/api/emulador')) return await handleEmulador(request, env);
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
