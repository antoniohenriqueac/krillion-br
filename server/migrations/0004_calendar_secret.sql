-- Segredos gerados pelo próprio Worker (nada no repositório).
-- `calendar`: sal aleatório que embaralha as diárias a partir de uma data (`since`),
-- para ninguém conseguir calcular as diárias do futuro só com o código público.
CREATE TABLE IF NOT EXISTS server_secrets (
  name TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
