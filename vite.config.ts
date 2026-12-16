import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Em dev, a API roda no Worker local (npx wrangler dev, porta 8787).
export default defineConfig({
  plugins: [react()],
  server: { proxy: { '/api': 'http://localhost:8787' } },
});
