/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** URL da API (Cloudflare Worker): jogos, ranking e 1x1. Vazia = os jogos mostram o aviso de que precisam da API. */
  readonly VITE_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
