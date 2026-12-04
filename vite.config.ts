import { defineConfig } from 'vite';

// O site é publicado em https://triviavlr.com.br (raiz do domínio, via GitHub Pages).
// Para servir em um subcaminho (ex.: https://<usuario>.github.io/trivia-vlr/), rode o build com BASE_PATH=/trivia-vlr/
export default defineConfig({
  base: process.env.BASE_PATH ?? '/',
  build: { target: 'es2020' },
});
