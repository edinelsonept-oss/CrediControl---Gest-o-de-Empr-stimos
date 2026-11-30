import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

function resolveAllowedHosts(): string[] {
  const hosts = new Set<string>(['localhost', '127.0.0.1']);
  const appUrl = process.env.APP_URL?.trim();
  if (appUrl) {
    try {
      const parsed = new URL(appUrl);
      if (parsed.hostname) hosts.add(parsed.hostname);
    } catch {
      // Ignore malformed APP_URL
    }
  }
  const ngAllowed = process.env.NG_ALLOWED_HOSTS?.trim();
  if (ngAllowed) {
    for (const item of ngAllowed.split(',')) {
      const clean = item.trim();
      if (clean) hosts.add(clean);
    }
  }
  return Array.from(hosts);
}

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      host: '0.0.0.0',
      port: Number(process.env.PORT || 3000),
      allowedHosts: resolveAllowedHosts(),
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
