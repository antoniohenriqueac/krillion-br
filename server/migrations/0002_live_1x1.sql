-- Trivia VLR · 1x1 ao vivo (Durable Objects) — resultados das partidas
--
-- Tabela própria em vez de `results`: lá há UNIQUE (player_id, mode, date) — uma diária
-- por modo por dia — e o `score` 0–1000 entra na soma do ranking Geral. No 1x1 a pessoa
-- joga quantas partidas quiser por dia e o que conta é vitória/derrota, não pontos somados.
-- Uma linha por JOGADOR por partida (o ranking agrega vitórias e taxa de vitória).
CREATE TABLE live_results (
  match_id      TEXT NOT NULL,                 -- código da sala + criação + nº da partida (revanches)
  player_id     TEXT NOT NULL REFERENCES players(id),
  opponent_id   TEXT NOT NULL REFERENCES players(id),
  mode          TEXT NOT NULL,                 -- 1x1_trivia | 1x1_jogador_do_dia | 1x1_top5
  date          TEXT NOT NULL,                 -- AAAA-MM-DD em America/Sao_Paulo (fim da partida)
  outcome       TEXT NOT NULL CHECK (outcome IN ('win', 'loss', 'draw')),
  reason        TEXT NOT NULL,                 -- pontos | tentativas | tempo | abandono | desistencia | empate | …
  status        TEXT NOT NULL,                 -- ok | tempo | abandono | desistiu
  score         INTEGER NOT NULL,              -- Trivia: pontos; Top 5: posições certas; Jogador: 1/0
  attempts      INTEGER NOT NULL,
  time_ms       INTEGER NOT NULL,
  data          TEXT NOT NULL,                 -- JSON com a partida (validada no servidor)
  created_at    INTEGER NOT NULL,
  PRIMARY KEY (match_id, player_id)
);
CREATE INDEX live_results_date ON live_results (date);
CREATE INDEX live_results_mode_date ON live_results (mode, date);
