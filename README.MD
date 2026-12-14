# MARKYS ARENA GAMES

**Jogue. Conquiste. Personalize. Compartilhe.**

Plataforma de jogos gratuita com foco em jogos de tabuleiro, fliperama, retrô, partidas online, progresso compartilhável e uma loja de personalizações permanentes. **Sem assinaturas, licenças ou bloqueios financeiros de contas.**

## Situação

**Versão 0.1: fundação visual navegável.** Catálogo demonstrativo, navegação, pesquisa, favoritos durante a sessão, página conceitual da loja e compartilhamento do link da arena.

**Ainda não há jogos jogáveis, pagamentos reais, login ou multiplayer**. Os recursos futuros estão sinalizados na interface.

## Executar localmente

Requer Node.js compatível com Vite 6.

```bash
npm install
npm run dev
```

Para gerar a versão de produção:

```bash
npm run build
```

## Cloudflare

O arquivo `wrangler.jsonc` prepara o projeto para publicação dos assets estáticos no Cloudflare Workers. O subdomínio `arena.markysconvites.com` será configurado posteriormente no painel da Cloudflare: não está vinculado automaticamente.

## Próximos módulos

1. Login Google e cadastro por e-mail com Firebase Authentication.
2. Dados e progresso no Cloudflare D1.
3. Artes, capas e assets no Cloudflare R2.
4. Jogos funcionais com Phaser.
5. Partidas online por Durable Objects e WebSockets.
6. Loja: personalizações permanentes compráveis por reais ou MARKYS COINS.
7. Inventário, ranking, conquistas e compartilhamento social.
8. Painel administrativo e moderação.

## Segurança da economia virtual

Nunca creditar MARKYS COINS nem conceder itens apenas por declarações do navegador. Confirmar webhooks autenticados do provedor de pagamentos, registrar todas as movimentações em livro-razão, evitar processamentos duplicados e validar regras da loja no servidor.

Este repositório é independente do MARKYS PLAY e do site MARKYS CONVITES.
