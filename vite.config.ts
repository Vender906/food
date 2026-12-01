import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { devFetchPlugin } from './server/api';

export default defineConfig({
  plugins: [react(), devFetchPlugin()],
  // відносні шляхи: сайт працює і з кореня, і з підпапки GitHub Pages (https://<user>.github.io/<repo>/)
  base: './',
});
