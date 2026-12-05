-- Trivia VLR · troca de apelido
--
-- O jogador continua o mesmo (mesmo id e token), então pontos, histórico e 1x1 ficam.
-- Esta coluna guarda só QUANDO foi a última troca, para o limite de 1 troca a cada 24h.
-- NULL = nunca trocou (o apelido é o da criação).
ALTER TABLE players ADD COLUMN nickname_changed_at INTEGER;
