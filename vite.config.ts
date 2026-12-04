import { defineConfig } from 'vite';

// O site é publicado em https://antoniohenriqueac.github.io/krillion-br/
// Para Cloudflare Pages (ou outro host na raiz), rode o build com BASE_PATH=/
export default defineConfig({
  base: process.env.BASE_PATH ?? '/krillion-br/',
  build: { target: 'es2020' },
});
