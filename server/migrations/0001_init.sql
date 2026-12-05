-- Trivia VLR · schema inicial do ranking (Cloudflare D1 / SQLite)

-- Jogadores anônimos: só apelido (automático ou escolhido) + hash do token (o token em si nunca é salvo).
CREATE TABLE players (
  id            TEXT PRIMARY KEY,              -- UUID
  nickname      TEXT NOT NULL,                 -- como é exibido
  nickname_key  TEXT NOT NULL UNIQUE,          -- normalizado (sem caixa/acento/pontuação) para unicidade
  nickname_auto INTEGER NOT NULL DEFAULT 0,    -- 1 = apelido gerado pelo servidor ("Sova 4821"), ainda não trocado
  token_hash    TEXT NOT NULL UNIQUE,          -- SHA-256 do token Bearer
  created_at    INTEGER NOT NULL
);

-- Um resultado por jogador, por modo, por dia (data BRT). Genérico para todos os jogos.
CREATE TABLE results (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  player_id     TEXT NOT NULL REFERENCES players(id),
  mode          TEXT NOT NULL,                 -- trivia_daily | jogador_do_dia | top5 | (futuro: 1x1, …)
  date          TEXT NOT NULL,                 -- AAAA-MM-DD em America/Sao_Paulo
  score         INTEGER NOT NULL,              -- pontuação normalizada 0–1000 (trivia: final só quando o dia fecha)
  raw_score     INTEGER,                       -- pontuação no formato do jogo (trivia: 0–7000)
  won           INTEGER,                       -- jogos de adivinhar: 1/0
  attempts      INTEGER,                       -- jogos de adivinhar: tentativas usadas
  data          TEXT NOT NULL,                 -- JSON com a partida bruta, já validada pelo servidor
  final         INTEGER NOT NULL DEFAULT 0,    -- 1 = pontuação congelada (dia fechado)
  created_at    INTEGER NOT NULL,
  UNIQUE (player_id, mode, date)               -- uma submissão por jogador por modo por dia
);
CREATE INDEX results_mode_date ON results (mode, date);
CREATE INDEX results_date ON results (date);

-- Respostas da Trivia, uma linha por round, para a raridade real (GROUP BY barato).
CREATE TABLE trivia_answers (
  player_id     TEXT NOT NULL REFERENCES players(id),
  date          TEXT NOT NULL,
  prompt_id     TEXT NOT NULL,
  answer_id     TEXT,                          -- NULL = sem acerto
  used_hint     INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (player_id, date, prompt_id)
);
CREATE INDEX trivia_answers_stats ON trivia_answers (date, prompt_id, answer_id);

-- Dias da Trivia já fechados (raridade congelada e pontuações finais gravadas em results).
CREATE TABLE closed_days (
  mode          TEXT NOT NULL,
  date          TEXT NOT NULL,
  submissions   INTEGER NOT NULL,
  closed_at     INTEGER NOT NULL,
  PRIMARY KEY (mode, date)
);

-- Rate limiting simples (janela fixa) para as rotas que escrevem.
CREATE TABLE rate_limits (
  key           TEXT PRIMARY KEY,              -- rota + hash do IP + janela
  count         INTEGER NOT NULL,
  expires_at    INTEGER NOT NULL
);
CREATE INDEX rate_limits_expires ON rate_limits (expires_at);
