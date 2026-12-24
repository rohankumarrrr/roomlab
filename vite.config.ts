import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { ROOMLAB_PORT, api } from './server/api.mjs';
import { HOSTS } from './server/home.mjs';

export default defineConfig({
  base: './',
  plugins: [react(), api()],
  server: { host: '127.0.0.1', port: ROOMLAB_PORT, strictPort: true, allowedHosts: HOSTS },
});
