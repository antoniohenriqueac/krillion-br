/**
 * Formato dos dados do Trivia VLR.
 *
 * Cada categoria fica em um arquivo JSON em `server/data/categories/<id>.json` (só no servidor).
 * IMPORTANTE: todas as porcentagens de raridade são ESTIMATIVAS editoriais
 * (calibradas pelo que é óbvio vs. obscuro para um jogador brasileiro), não
 * vêm de um dataset real de respostas de jogadores. Por isso todo prompt
 * carrega `rarity_estimated: true`.
 */

export interface Answer {
  /** Identificador estável dentro do prompt (kebab-case). */
  id: string;
  /** Nome exibido (grafia oficial PT-BR do cliente, quando existir). */
  name: string;
  /**
   * Aliases/abreviações aceitos: apelidos da comunidade BR, nome em inglês,
   * grafias alternativas. Ex.: "KJ" para Killjoy, "Op" para Operator.
   */
  aliases?: string[];
  /**
   * % estimada de jogadores que dariam ESTA resposta (0–100).
   * Quanto menor, mais rara → mais pontos. A soma do prompt fica perto de 100.
   */
  rarity: number;
}

export interface Prompt {
  /** Identificador único global, ex.: "agentes-07". Nunca reaproveite IDs. */
  id: string;
  /** Enunciado em PT-BR, ex.: "Cite um agente Controlador". */
  question: string;
  /** Dica curta mostrada ao clicar em "Dica" (não entrega a resposta). */
  hint: string;
  /** Lista de respostas válidas. */
  answers: Answer[];
  /** Sempre true: raridade estimada editorialmente, não medida. */
  rarity_estimated: true;
  /** Nota opcional para quem edita (fontes, data de corte, ressalvas). */
  note?: string;
}

export interface CategoryFile {
  /** Identificador da categoria (igual ao nome do arquivo). */
  id: string;
  /** Nome exibido, ex.: "Agentes". */
  name: string;
  /** Descrição curta da categoria. */
  description: string;
  /** Um emoji para ilustrar a categoria na UI. */
  emoji: string;
  prompts: Prompt[];
}
