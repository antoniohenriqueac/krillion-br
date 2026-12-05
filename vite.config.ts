/// <reference types="vitest/config" />
import { defineConfig } from 'vite';

// O site é publicado em https://triviavlr.com.br (raiz do domínio, via GitHub Pages).
// Para servir em um subcaminho (ex.: https://<usuario>.github.io/trivia-vlr/), rode o build com BASE_PATH=/trivia-vlr/
// A URL da API do ranking vem de VITE_API_URL (vazia = site 100% offline/estático, sem ranking).
export default defineConfig({
  base: process.env.BASE_PATH ?? '/',
  build: { target: 'es2020' },
  // Os testes da API (server/test) rodam com `npm --prefix server test`, que tem as dependências do Worker.
  test: { include: ['tests/**/*.test.ts'] },
});
