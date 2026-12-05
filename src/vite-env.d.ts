/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** URL da API do ranking (Cloudflare Worker). Vazia = site 100% estático, sem ranking. */
  readonly VITE_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
