import tailwindcss from '@tailwindcss/vite'
import { createHash } from 'node:crypto';

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react(), tailwindcss(), {
    name: 'authorize-vite-refresh',
    apply: 'serve',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        const hashes = [...html.matchAll(/<script type="module">([\s\S]*?)<\/script>/g)]
          .map(([, code]) => "'sha256-" + createHash('sha256').update(code).digest('base64') + "'")
        return html.replace("script-src 'self'", "script-src 'self' " + hashes.join(' '))
          .replace("connect-src 'self'", "connect-src 'self' ws://localhost:* ws://127.0.0.1:*")
      },
    },
  }],
});
