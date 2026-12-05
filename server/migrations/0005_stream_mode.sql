-- Trivia VLR · modo streamer
-- Tabelas próprias: NÃO entra em results, live_results nem trivia_answers
-- (nada de ranking competitivo, contador de duelos ou raridade real).
-- Votos individuais, ingressos e ids anônimos de viewers NÃO são gravados.

-- Uma linha por partida de live (cada "jogar de novo" na mesma sala = nova linha).
CREATE TABLE stream_sessions (
  session_id     TEXT PRIMARY KEY,                -- código + criação + nº da partida (como match_id)
  room_code      TEXT NOT NULL,
  host_id        TEXT NOT NULL REFERENCES players(id),
  opponent_id    TEXT REFERENCES players(id),     -- fase 2: versus entre lives (NULL = solo)
  mode           TEXT NOT NULL,                   -- stream_trivia | stream_jogador | stream_top5
  date           TEXT NOT NULL,                   -- AAAA-MM-DD BRT (fim)
  score          INTEGER NOT NULL,                -- pontos do time do host
  opponent_score INTEGER,
  rounds         INTEGER NOT NULL,
  hits           INTEGER NOT NULL,                -- perguntas que o time acertou
  viewers_peak   INTEGER NOT NULL,
  voters         INTEGER NOT NULL,                -- viewers distintos que votaram
  votes          INTEGER NOT NULL,
  data           TEXT NOT NULL,                   -- JSON: summary do jogo (promptIds, respostas do time)
  started_at     INTEGER NOT NULL,
  ended_at       INTEGER NOT NULL
);
CREATE INDEX stream_sessions_host ON stream_sessions (host_id, date);
CREATE INDEX stream_sessions_date ON stream_sessions (date);

-- Resumo agregado por pergunta (sem voto individual de viewer).
CREATE TABLE stream_rounds (
  session_id     TEXT NOT NULL REFERENCES stream_sessions(session_id),
  round          INTEGER NOT NULL,
  prompt_id      TEXT NOT NULL,
  team_answer_id TEXT,                            -- NULL = time não acertou
  team_points    INTEGER NOT NULL,
  top_text       TEXT,                            -- palpite mais votado (normalizado, já filtrado)
  top_votes      INTEGER NOT NULL DEFAULT 0,
  top_valid      INTEGER,                         -- 1/0: o mais votado era resposta válida (calculado no fechamento)
  voters         INTEGER NOT NULL DEFAULT 0,
  correct_voters INTEGER NOT NULL DEFAULT 0,      -- votos que eram respostas válidas
  PRIMARY KEY (session_id, round)
);
