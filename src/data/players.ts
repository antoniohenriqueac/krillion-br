/**
 * Jogadores do modo "Jogador do dia".
 *
 * DADOS ATÉ: 05/12/2026 (fim da temporada VCT 2026, antes das trocas para 2027).
 *
 * De onde vem cada campo — nada aqui é "de cabeça":
 * - time: time pelo qual o jogador disputou o Stage 2 de 2026 da sua liga
 *   (estatísticas de evento do VLR.gg). Só entram os 5 com mais mapas de cada time.
 * - agente / funcao: calculados dos agentes jogados em partidas oficiais do VCT 2026
 *   (Kickoff, Stage 1, Stage 2, Masters e Champions, VLR.gg). `agente` é o mais jogado;
 *   `funcao` é a classe com 60% ou mais dos mapas — abaixo disso o jogador é "flex".
 * - estreia: primeiro ano em que o jogador aparece em uma liga internacional do VCT
 *   (Américas/EMEA/Pacífico a partir de 2023, China a partir de 2024; inclui Kickoff).
 * - pais / nascimento: Liquipedia, conferidos com a bandeira do VLR.gg.
 *
 * Quem tinha fonte divergente ou faltando ficou de fora (ex.: jawgemo, zerona e
 * Jerrwin, com país diferente em cada fonte; LewN, sem data de nascimento).
 * Ao atualizar: mude a data acima e rode `npm test` (tests/players.test.ts valida tudo).
 */

export type Regiao = 'americas' | 'emea' | 'pacific' | 'china';
export const REGIOES: Record<Regiao, { nome: string; curto: string }> = {
  americas: { nome: 'Américas', curto: 'AMER' },
  emea: { nome: 'EMEA', curto: 'EMEA' },
  pacific: { nome: 'Pacífico', curto: 'PAC' },
  china: { nome: 'China', curto: 'CN' },
};

export type Funcao = 'duelista' | 'iniciador' | 'controlador' | 'sentinela' | 'flex';
export type ClasseAgente = Exclude<Funcao, 'flex'>;
export const FUNCOES: Record<Funcao, { nome: string; curto: string }> = {
  duelista: { nome: 'Duelista', curto: 'Duel.' },
  iniciador: { nome: 'Iniciador', curto: 'Inic.' },
  controlador: { nome: 'Controlador', curto: 'Contr.' },
  sentinela: { nome: 'Sentinela', curto: 'Sent.' },
  flex: { nome: 'Flex', curto: 'Flex' },
};

const agentes = {
  astra: { nome: 'Astra', classe: 'controlador' },
  breach: { nome: 'Breach', classe: 'iniciador' },
  brimstone: { nome: 'Brimstone', classe: 'controlador' },
  chamber: { nome: 'Chamber', classe: 'sentinela' },
  clove: { nome: 'Clove', classe: 'controlador' },
  cypher: { nome: 'Cypher', classe: 'sentinela' },
  deadlock: { nome: 'Deadlock', classe: 'sentinela' },
  fade: { nome: 'Fade', classe: 'iniciador' },
  gekko: { nome: 'Gekko', classe: 'iniciador' },
  harbor: { nome: 'Harbor', classe: 'controlador' },
  iso: { nome: 'Iso', classe: 'duelista' },
  jett: { nome: 'Jett', classe: 'duelista' },
  kayo: { nome: 'KAY/O', classe: 'iniciador' },
  killjoy: { nome: 'Killjoy', classe: 'sentinela' },
  miks: { nome: 'Miks', classe: 'controlador' },
  neon: { nome: 'Neon', classe: 'duelista' },
  omen: { nome: 'Omen', classe: 'controlador' },
  phoenix: { nome: 'Phoenix', classe: 'duelista' },
  raze: { nome: 'Raze', classe: 'duelista' },
  reyna: { nome: 'Reyna', classe: 'duelista' },
  sage: { nome: 'Sage', classe: 'sentinela' },
  skye: { nome: 'Skye', classe: 'iniciador' },
  sova: { nome: 'Sova', classe: 'iniciador' },
  tejo: { nome: 'Tejo', classe: 'iniciador' },
  veto: { nome: 'Veto', classe: 'sentinela' },
  viper: { nome: 'Viper', classe: 'controlador' },
  vyse: { nome: 'Vyse', classe: 'sentinela' },
  waylay: { nome: 'Waylay', classe: 'duelista' },
  yoru: { nome: 'Yoru', classe: 'duelista' },
} satisfies Record<string, { nome: string; classe: ClasseAgente }>;
export type AgenteId = keyof typeof agentes;
export const AGENTES: Record<AgenteId, { nome: string; classe: ClasseAgente }> = agentes;

const times = {
  // Américas
  loud: { nome: 'LOUD', tag: 'LOUD', regiao: 'americas' },
  furia: { nome: 'FURIA', tag: 'FUR', regiao: 'americas' },
  mibr: { nome: 'MIBR', tag: 'MIBR', regiao: 'americas' },
  '100t': { nome: '100 Thieves', tag: '100T', regiao: 'americas' },
  c9: { nome: 'Cloud9', tag: 'C9', regiao: 'americas' },
  eg: { nome: 'Evil Geniuses', tag: 'EG', regiao: 'americas' },
  envy: { nome: 'ENVY', tag: 'ENVY', regiao: 'americas' },
  g2: { nome: 'G2 Esports', tag: 'G2', regiao: 'americas' },
  kru: { nome: 'KRÜ Esports', tag: 'KRÜ', regiao: 'americas' },
  lev: { nome: 'Leviatán', tag: 'LEV', regiao: 'americas' },
  nrg: { nome: 'NRG', tag: 'NRG', regiao: 'americas' },
  sen: { nome: 'Sentinels', tag: 'SEN', regiao: 'americas' },
  // EMEA
  fnc: { nome: 'FNATIC', tag: 'FNC', regiao: 'emea' },
  fut: { nome: 'FUT Esports', tag: 'FUT', regiao: 'emea' },
  kc: { nome: 'Karmine Corp', tag: 'KC', regiao: 'emea' },
  th: { nome: 'Team Heretics', tag: 'TH', regiao: 'emea' },
  tl: { nome: 'Team Liquid', tag: 'TL', regiao: 'emea' },
  vit: { nome: 'Team Vitality', tag: 'VIT', regiao: 'emea' },
  // Pacífico
  drx: { nome: 'DRX', tag: 'DRX', regiao: 'pacific' },
  geng: { nome: 'Gen.G', tag: 'GEN', regiao: 'pacific' },
  ns: { nome: 'Nongshim RedForce', tag: 'NS', regiao: 'pacific' },
  prx: { nome: 'Paper Rex', tag: 'PRX', regiao: 'pacific' },
  t1: { nome: 'T1', tag: 'T1', regiao: 'pacific' },
  // China
  edg: { nome: 'EDward Gaming', tag: 'EDG', regiao: 'china' },
  xlg: { nome: 'Xi Lai Gaming', tag: 'XLG', regiao: 'china' },
} satisfies Record<string, { nome: string; tag: string; regiao: Regiao }>;
export type TimeId = keyof typeof times;
export const TIMES: Record<TimeId, { nome: string; tag: string; regiao: Regiao }> = times;

export type Continente = 'america-do-sul' | 'america-do-norte' | 'europa' | 'asia' | 'africa' | 'oceania';
/** Países por código ISO 3166-1 alfa-2 (minúsculo). Turquia e Rússia contam como Europa. */
const paises = {
  ar: { nome: 'Argentina', continente: 'america-do-sul' },
  br: { nome: 'Brasil', continente: 'america-do-sul' },
  ca: { nome: 'Canadá', continente: 'america-do-norte' },
  cl: { nome: 'Chile', continente: 'america-do-sul' },
  cn: { nome: 'China', continente: 'asia' },
  co: { nome: 'Colômbia', continente: 'america-do-sul' },
  de: { nome: 'Alemanha', continente: 'europa' },
  ee: { nome: 'Estônia', continente: 'europa' },
  eg: { nome: 'Egito', continente: 'africa' },
  fi: { nome: 'Finlândia', continente: 'europa' },
  gb: { nome: 'Reino Unido', continente: 'europa' },
  hk: { nome: 'Hong Kong', continente: 'asia' },
  id: { nome: 'Indonésia', continente: 'asia' },
  kr: { nome: 'Coreia do Sul', continente: 'asia' },
  kz: { nome: 'Cazaquistão', continente: 'asia' },
  lt: { nome: 'Lituânia', continente: 'europa' },
  ma: { nome: 'Marrocos', continente: 'africa' },
  md: { nome: 'Moldávia', continente: 'europa' },
  my: { nome: 'Malásia', continente: 'asia' },
  ph: { nome: 'Filipinas', continente: 'asia' },
  pl: { nome: 'Polônia', continente: 'europa' },
  pt: { nome: 'Portugal', continente: 'europa' },
  ru: { nome: 'Rússia', continente: 'europa' },
  sg: { nome: 'Singapura', continente: 'asia' },
  tr: { nome: 'Turquia', continente: 'europa' },
  tw: { nome: 'Taiwan', continente: 'asia' },
  us: { nome: 'Estados Unidos', continente: 'america-do-norte' },
  vn: { nome: 'Vietnã', continente: 'asia' },
} satisfies Record<string, { nome: string; continente: Continente }>;
export type PaisId = keyof typeof paises;
export const PAISES: Record<PaisId, { nome: string; continente: Continente }> = paises;

export interface ProPlayer {
  /** Identificador estável (nick normalizado). Fica salvo no localStorage — não renomeie. */
  id: string;
  /** Nick exibido. */
  nome: string;
  /** Outras grafias aceitas na busca. */
  aliases?: string[];
  time: TimeId;
  pais: PaisId;
  funcao: Funcao;
  /** Agente mais jogado no VCT 2026. */
  agente: AgenteId;
  /** Data de nascimento (AAAA-MM-DD); a idade é calculada no dia do jogo. */
  nascimento: string;
  /** Primeiro ano em uma liga internacional do VCT (2023+). */
  estreia: number;
}

export const players: ProPlayer[] = [
  // LOUD
  { id: 'darker', nome: 'Darker', time: 'loud', pais: 'co', funcao: 'controlador', agente: 'omen', nascimento: '2005-03-25', estreia: 2026 },
  { id: 'davih', nome: 'DaviH', time: 'loud', pais: 'pt', funcao: 'iniciador', agente: 'sova', nascimento: '2003-01-28', estreia: 2026 },
  { id: 'erde', nome: 'erde', time: 'loud', pais: 'cl', funcao: 'flex', agente: 'omen', nascimento: '2008-02-12', estreia: 2026 },
  { id: 'lukxo', nome: 'lukxo', time: 'loud', pais: 'br', funcao: 'sentinela', agente: 'chamber', nascimento: '2007-03-07', estreia: 2025 },
  { id: 'tkzin', nome: 'tkzin', time: 'loud', pais: 'br', funcao: 'duelista', agente: 'neon', nascimento: '2008-02-13', estreia: 2026 },
  // FURIA
  { id: 'artzin', nome: 'artzin', time: 'furia', pais: 'br', funcao: 'controlador', agente: 'omen', nascimento: '2003-11-29', estreia: 2024 },
  { id: 'basic', nome: 'basic', time: 'furia', pais: 'br', funcao: 'duelista', agente: 'phoenix', nascimento: '2006-07-19', estreia: 2026 },
  { id: 'c0m', nome: 'C0M', time: 'furia', pais: 'us', funcao: 'iniciador', agente: 'sova', nascimento: '2000-05-10', estreia: 2023 },
  { id: 'koalanoob', nome: 'koalanoob', time: 'furia', pais: 'ca', funcao: 'duelista', agente: 'jett', nascimento: '2003-01-15', estreia: 2025 },
  { id: 'shyy', nome: 'Shyy', time: 'furia', pais: 'cl', funcao: 'sentinela', agente: 'cypher', nascimento: '2004-09-22', estreia: 2023 },
  // MIBR
  { id: 'aspas', nome: 'aspas', time: 'mibr', pais: 'br', funcao: 'duelista', agente: 'jett', nascimento: '2003-06-15', estreia: 2023 },
  { id: 'mazino', nome: 'Mazino', time: 'mibr', pais: 'cl', funcao: 'controlador', agente: 'omen', nascimento: '2001-06-29', estreia: 2023 },
  { id: 'tex', nome: 'tex', time: 'mibr', pais: 'de', funcao: 'sentinela', agente: 'cypher', nascimento: '1999-08-02', estreia: 2024 },
  { id: 'verno', nome: 'Verno', time: 'mibr', pais: 'us', funcao: 'iniciador', agente: 'sova', nascimento: '2006-04-27', estreia: 2025 },
  { id: 'zekken', nome: 'zekken', time: 'mibr', pais: 'us', funcao: 'duelista', agente: 'phoenix', nascimento: '2005-03-19', estreia: 2023 },
  // 100 Thieves
  { id: 'asuna', nome: 'Asuna', time: '100t', pais: 'us', funcao: 'flex', agente: 'phoenix', nascimento: '2003-07-26', estreia: 2023 },
  { id: 'bang', nome: 'bang', time: '100t', pais: 'us', funcao: 'controlador', agente: 'omen', nascimento: '2004-03-13', estreia: 2023 },
  { id: 'cryocells', nome: 'Cryocells', time: '100t', pais: 'us', funcao: 'sentinela', agente: 'cypher', nascimento: '2002-12-22', estreia: 2023 },
  { id: 'timotino', nome: 'Timotino', time: '100t', pais: 'ca', funcao: 'duelista', agente: 'neon', nascimento: '2007-07-18', estreia: 2026 },
  { id: 'vora', nome: 'vora', time: '100t', pais: 'ca', funcao: 'iniciador', agente: 'fade', nascimento: '2004-09-01', estreia: 2026 },
  // Cloud9
  { id: 'fireballops', nome: 'FireBallOps', time: 'c9', pais: 'us', funcao: 'sentinela', agente: 'cypher', nascimento: '2001-08-19', estreia: 2026 },
  { id: 'jackk', nome: 'Jackk', time: 'c9', pais: 'us', funcao: 'iniciador', agente: 'fade', nascimento: '2006-08-22', estreia: 2026 },
  { id: 'oxy', nome: 'OXY', time: 'c9', pais: 'us', funcao: 'duelista', agente: 'neon', nascimento: '2005-04-30', estreia: 2024 },
  { id: 'v1c', nome: 'v1c', time: 'c9', pais: 'us', funcao: 'controlador', agente: 'omen', nascimento: '2004-12-31', estreia: 2025 },
  { id: 'zellsis', nome: 'Zellsis', time: 'c9', pais: 'us', funcao: 'flex', agente: 'viper', nascimento: '1998-03-02', estreia: 2023 },
  // Evil Geniuses
  { id: 'bao', nome: 'bao', time: 'eg', pais: 'vn', funcao: 'sentinela', agente: 'cypher', nascimento: '2006-11-16', estreia: 2026 },
  { id: 'dgzin', nome: 'dgzin', time: 'eg', pais: 'br', funcao: 'duelista', agente: 'neon', nascimento: '2000-07-06', estreia: 2023 },
  { id: 'paincakes', nome: 'Paincakes', time: 'eg', pais: 'us', funcao: 'iniciador', agente: 'sova', nascimento: '2002-05-05', estreia: 2026 },
  { id: 'supamen', nome: 'supamen', time: 'eg', pais: 'us', funcao: 'controlador', agente: 'viper', nascimento: '1997-07-16', estreia: 2024 },
  // ENVY
  { id: 'demon1', nome: 'Demon1', time: 'envy', pais: 'us', funcao: 'sentinela', agente: 'chamber', nascimento: '2002-09-07', estreia: 2023 },
  { id: 'glyph', nome: 'GLYPH', time: 'envy', pais: 'ph', funcao: 'controlador', agente: 'astra', nascimento: '2003-12-11', estreia: 2026 },
  { id: 'keznit', nome: 'keznit', time: 'envy', pais: 'cl', funcao: 'duelista', agente: 'neon', nascimento: '2001-08-14', estreia: 2023 },
  { id: 'nightz', nome: 'nightz', time: 'envy', pais: 'us', funcao: 'duelista', agente: 'phoenix', nascimento: '2008-07-13', estreia: 2026 },
  { id: 'rossy', nome: 'Rossy', time: 'envy', pais: 'us', funcao: 'controlador', agente: 'viper', nascimento: '2003-04-28', estreia: 2024 },
  // G2 Esports
  { id: 'babybay', nome: 'babybay', time: 'g2', pais: 'us', funcao: 'sentinela', agente: 'chamber', nascimento: '1995-06-23', estreia: 2025 },
  { id: 'leaf', nome: 'leaf', time: 'g2', pais: 'us', funcao: 'controlador', agente: 'viper', nascimento: '2003-11-24', estreia: 2023 },
  { id: 'trent', nome: 'trent', time: 'g2', pais: 'us', funcao: 'iniciador', agente: 'fade', nascimento: '2004-12-09', estreia: 2024 },
  { id: 'valyn', nome: 'valyn', time: 'g2', pais: 'us', funcao: 'controlador', agente: 'omen', nascimento: '2003-01-04', estreia: 2024 },
  // KRÜ Esports
  { id: 'dantedeu5', nome: 'Dantedeu5', time: 'kru', pais: 'ar', funcao: 'duelista', agente: 'neon', nascimento: '2007-06-02', estreia: 2025 },
  { id: 'heat', nome: 'heat', time: 'kru', pais: 'br', funcao: 'sentinela', agente: 'chamber', nascimento: '2003-02-07', estreia: 2023 },
  { id: 'less', nome: 'Less', time: 'kru', pais: 'br', funcao: 'controlador', agente: 'viper', nascimento: '2005-02-24', estreia: 2023 },
  { id: 'mwzera', nome: 'mwzera', time: 'kru', pais: 'br', funcao: 'iniciador', agente: 'fade', nascimento: '2001-06-30', estreia: 2023 },
  { id: 'saadhak', nome: 'Saadhak', time: 'kru', pais: 'ar', funcao: 'controlador', agente: 'omen', nascimento: '1997-03-08', estreia: 2023 },
  // Leviatán
  { id: 'blowz', nome: 'blowz', time: 'lev', pais: 'br', funcao: 'iniciador', agente: 'sova', nascimento: '2007-11-08', estreia: 2026 },
  { id: 'kingg', nome: 'kiNgg', time: 'lev', pais: 'cl', funcao: 'controlador', agente: 'viper', nascimento: '2001-10-23', estreia: 2023 },
  { id: 'neon', nome: 'Neon', time: 'lev', pais: 'ar', funcao: 'flex', agente: 'chamber', nascimento: '2008-01-28', estreia: 2026 },
  { id: 'sato', nome: 'Sato', time: 'lev', pais: 'br', funcao: 'duelista', agente: 'phoenix', nascimento: '2007-02-07', estreia: 2025 },
  { id: 'spikezin', nome: 'spikeziN', aliases: ['spike'], time: 'lev', pais: 'br', funcao: 'duelista', agente: 'neon', nascimento: '2007-06-02', estreia: 2025 },
  // NRG
  { id: 'brawk', nome: 'brawk', time: 'nrg', pais: 'us', funcao: 'iniciador', agente: 'sova', nascimento: '2000-06-05', estreia: 2025 },
  { id: 'ethan', nome: 'Ethan', time: 'nrg', pais: 'us', funcao: 'iniciador', agente: 'kayo', nascimento: '2000-03-02', estreia: 2023 },
  { id: 'keiko', nome: 'keiko', time: 'nrg', pais: 'gb', funcao: 'flex', agente: 'omen', nascimento: '2003-09-12', estreia: 2024 },
  { id: 'mada', nome: 'mada', time: 'nrg', pais: 'ca', funcao: 'duelista', agente: 'neon', nascimento: '2003-12-16', estreia: 2025 },
  { id: 'skuba', nome: 'skuba', time: 'nrg', pais: 'us', funcao: 'controlador', agente: 'viper', nascimento: '2002-12-03', estreia: 2025 },
  // Sentinels
  { id: 'cortezia', nome: 'cortezia', time: 'sen', pais: 'br', funcao: 'flex', agente: 'viper', nascimento: '2004-12-16', estreia: 2025 },
  { id: 'johnqt', nome: 'johnqt', time: 'sen', pais: 'ma', funcao: 'controlador', agente: 'harbor', nascimento: '1998-09-21', estreia: 2024 },
  { id: 'jonahp', nome: 'JonahP', time: 'sen', pais: 'ca', funcao: 'iniciador', agente: 'sova', nascimento: '2000-03-31', estreia: 2024 },
  { id: 'reduxx', nome: 'Reduxx', time: 'sen', pais: 'us', funcao: 'flex', agente: 'omen', nascimento: '2007-04-23', estreia: 2026 },
  // FNATIC
  { id: 'alfajer', nome: 'Alfajer', time: 'fnc', pais: 'tr', funcao: 'sentinela', agente: 'vyse', nascimento: '2005-06-10', estreia: 2023 },
  { id: 'boaster', nome: 'Boaster', time: 'fnc', pais: 'gb', funcao: 'controlador', agente: 'omen', nascimento: '1995-05-25', estreia: 2023 },
  { id: 'cloud', nome: 'Cloud', time: 'fnc', pais: 'ru', funcao: 'iniciador', agente: 'sova', nascimento: '2003-10-10', estreia: 2023 },
  { id: 'crashies', nome: 'crashies', time: 'fnc', pais: 'us', funcao: 'iniciador', agente: 'fade', nascimento: '1997-12-20', estreia: 2023 },
  { id: 'kaajak', nome: 'kaajak', time: 'fnc', pais: 'pl', funcao: 'duelista', agente: 'neon', nascimento: '2004-08-08', estreia: 2025 },
  // FUT Esports
  { id: 'krostaly', nome: 'KROSTALY', time: 'fut', pais: 'tr', funcao: 'iniciador', agente: 'sova', nascimento: '2006-02-24', estreia: 2026 },
  { id: 's0pp', nome: 's0pp', time: 'fut', pais: 'tr', funcao: 'duelista', agente: 'neon', nascimento: '2008-03-24', estreia: 2026 },
  { id: 'sociablee', nome: 'sociablEE', time: 'fut', pais: 'tr', funcao: 'controlador', agente: 'omen', nascimento: '1996-04-29', estreia: 2025 },
  { id: 'xeus', nome: 'xeus', time: 'fut', pais: 'tr', funcao: 'duelista', agente: 'waylay', nascimento: '2004-10-25', estreia: 2025 },
  { id: 'yetujey', nome: 'yetujey', time: 'fut', pais: 'tr', funcao: 'flex', agente: 'cypher', nascimento: '2005-11-08', estreia: 2024 },
  // Karmine Corp
  { id: 'avez', nome: 'Avez', time: 'kc', pais: 'eg', funcao: 'iniciador', agente: 'fade', nascimento: '2004-10-05', estreia: 2025 },
  { id: 'dos9', nome: 'dos9', time: 'kc', pais: 'kz', funcao: 'controlador', agente: 'omen', nascimento: '2004-06-03', estreia: 2025 },
  { id: 'n4rrate', nome: 'N4RRATE', time: 'kc', pais: 'us', funcao: 'flex', agente: 'chamber', nascimento: '2002-11-25', estreia: 2024 },
  { id: 'suygetsu', nome: 'SUYGETSU', time: 'kc', pais: 'ru', funcao: 'flex', agente: 'viper', nascimento: '2002-07-16', estreia: 2023 },
  // Team Heretics
  { id: 'benjyfishy', nome: 'benjyfishy', time: 'th', pais: 'gb', funcao: 'sentinela', agente: 'cypher', nascimento: '2004-04-02', estreia: 2024 },
  { id: 'boo', nome: 'Boo', time: 'th', pais: 'lt', funcao: 'controlador', agente: 'omen', nascimento: '1997-12-02', estreia: 2023 },
  { id: 'koshmaras', nome: 'koshmaras', time: 'th', pais: 'lt', funcao: 'duelista', agente: 'neon', nascimento: '2006-04-28', estreia: 2026 },
  { id: 'riens', nome: 'RieNs', time: 'th', pais: 'tr', funcao: 'iniciador', agente: 'sova', nascimento: '2005-05-20', estreia: 2024 },
  { id: 'wo0t', nome: 'Wo0t', time: 'th', pais: 'tr', funcao: 'duelista', agente: 'raze', nascimento: '2006-03-16', estreia: 2024 },
  // Team Liquid
  { id: 'kamo', nome: 'kamo', time: 'tl', pais: 'pl', funcao: 'duelista', agente: 'raze', nascimento: '2005-04-11', estreia: 2024 },
  { id: 'kicks', nome: 'Kicks', time: 'tl', pais: 'ee', funcao: 'controlador', agente: 'omen', nascimento: '2005-09-18', estreia: 2024 },
  { id: 'nats', nome: 'nAts', time: 'tl', pais: 'ru', funcao: 'flex', agente: 'viper', nascimento: '2002-07-01', estreia: 2023 },
  { id: 'purp0', nome: 'purp0', time: 'tl', pais: 'ru', funcao: 'flex', agente: 'jett', nascimento: '2003-02-03', estreia: 2024 },
  { id: 'trexx', nome: 'trexx', time: 'tl', pais: 'ru', funcao: 'iniciador', agente: 'sova', nascimento: '2004-04-24', estreia: 2023 },
  // Team Vitality
  { id: 'chronicle', nome: 'Chronicle', time: 'vit', pais: 'ru', funcao: 'flex', agente: 'viper', nascimento: '2002-08-16', estreia: 2023 },
  { id: 'derke', nome: 'Derke', time: 'vit', pais: 'fi', funcao: 'duelista', agente: 'neon', nascimento: '2003-02-06', estreia: 2023 },
  { id: 'jamppi', nome: 'Jamppi', time: 'vit', pais: 'fi', funcao: 'flex', agente: 'fade', nascimento: '2001-07-22', estreia: 2023 },
  { id: 'profek', nome: 'PROFEK', time: 'vit', pais: 'pl', funcao: 'controlador', agente: 'omen', nascimento: '2004-07-25', estreia: 2025 },
  { id: 'sayonara', nome: 'Sayonara', time: 'vit', pais: 'md', funcao: 'iniciador', agente: 'sova', nascimento: '2008-03-04', estreia: 2026 },
  // DRX
  { id: 'beyn', nome: 'BeYN', time: 'drx', pais: 'kr', funcao: 'iniciador', agente: 'sova', nascimento: '2003-09-05', estreia: 2024 },
  { id: 'free1ng', nome: 'free1ng', time: 'drx', pais: 'kr', funcao: 'flex', agente: 'neon', nascimento: '2001-11-24', estreia: 2025 },
  { id: 'hyunmin', nome: 'HYUNMIN', time: 'drx', pais: 'kr', funcao: 'duelista', agente: 'phoenix', nascimento: '2006-02-27', estreia: 2025 },
  { id: 'mako', nome: 'MaKo', time: 'drx', pais: 'kr', funcao: 'controlador', agente: 'omen', nascimento: '2002-01-15', estreia: 2023 },
  { id: 'yong', nome: 'yong', time: 'drx', pais: 'kr', funcao: 'sentinela', agente: 'cypher', nascimento: '2008-02-15', estreia: 2026 },
  // Gen.G
  { id: 'ash', nome: 'Ash', time: 'geng', pais: 'kr', funcao: 'duelista', agente: 'neon', nascimento: '2004-10-15', estreia: 2025 },
  { id: 'efina', nome: 'Efina', time: 'geng', pais: 'kr', funcao: 'iniciador', agente: 'fade', nascimento: '2001-05-27', estreia: 2026 },
  { id: 'karon', nome: 'Karon', time: 'geng', pais: 'kr', funcao: 'controlador', agente: 'omen', nascimento: '2002-10-21', estreia: 2024 },
  { id: 'raxcal', nome: 'Raxcal', time: 'geng', pais: 'kr', funcao: 'sentinela', agente: 'sage', nascimento: '2008-06-16', estreia: 2026 },
  { id: 't3xture', nome: 't3xture', time: 'geng', pais: 'kr', funcao: 'duelista', agente: 'chamber', nascimento: '1999-07-20', estreia: 2023 },
  // Nongshim RedForce
  { id: 'dambi', nome: 'Dambi', time: 'ns', pais: 'kr', funcao: 'duelista', agente: 'neon', nascimento: '2006-06-22', estreia: 2025 },
  { id: 'francis', nome: 'Francis', time: 'ns', pais: 'kr', funcao: 'duelista', agente: 'yoru', nascimento: '2006-07-31', estreia: 2025 },
  { id: 'ivy', nome: 'Ivy', time: 'ns', pais: 'kr', funcao: 'flex', agente: 'viper', nascimento: '2006-05-20', estreia: 2025 },
  { id: 'rb', nome: 'Rb', time: 'ns', pais: 'kr', funcao: 'controlador', agente: 'omen', nascimento: '2001-12-07', estreia: 2023 },
  { id: 'xross', nome: 'Xross', time: 'ns', pais: 'kr', funcao: 'iniciador', agente: 'sova', nascimento: '2007-11-20', estreia: 2026 },
  // Paper Rex
  { id: 'd4v41', nome: 'd4v41', time: 'prx', pais: 'my', funcao: 'flex', agente: 'viper', nascimento: '1998-10-14', estreia: 2023 },
  { id: 'f0rsaken', nome: 'f0rsakeN', time: 'prx', pais: 'id', funcao: 'controlador', agente: 'omen', nascimento: '2004-03-25', estreia: 2023 },
  { id: 'invy', nome: 'invy', time: 'prx', pais: 'ph', funcao: 'iniciador', agente: 'fade', nascimento: '2004-07-08', estreia: 2023 },
  { id: 'jinggg', nome: 'Jinggg', time: 'prx', pais: 'sg', funcao: 'duelista', agente: 'raze', nascimento: '2003-07-29', estreia: 2023 },
  { id: 'something', nome: 'something', time: 'prx', pais: 'ru', funcao: 'duelista', agente: 'yoru', nascimento: '2002-02-11', estreia: 2023 },
  // T1
  { id: 'buzz', nome: 'BuZz', time: 't1', pais: 'kr', funcao: 'duelista', agente: 'neon', nascimento: '2003-01-13', estreia: 2023 },
  { id: 'izu', nome: 'iZu', time: 't1', pais: 'kr', funcao: 'flex', agente: 'sova', nascimento: '2004-09-23', estreia: 2024 },
  { id: 'meteor', nome: 'Meteor', time: 't1', pais: 'kr', funcao: 'flex', agente: 'chamber', nascimento: '1999-12-19', estreia: 2023 },
  { id: 'munchkin', nome: 'Munchkin', time: 't1', pais: 'kr', funcao: 'controlador', agente: 'viper', nascimento: '1998-03-27', estreia: 2023 },
  { id: 'stax', nome: 'stax', time: 't1', pais: 'kr', funcao: 'flex', agente: 'omen', nascimento: '2000-02-16', estreia: 2023 },
  // EDward Gaming
  { id: 'chichoo', nome: 'CHICHOO', time: 'edg', pais: 'cn', funcao: 'flex', agente: 'viper', nascimento: '2003-11-27', estreia: 2024 },
  { id: 'jieni7', nome: 'Jieni7', time: 'edg', pais: 'cn', funcao: 'flex', agente: 'omen', nascimento: '2005-03-19', estreia: 2025 },
  { id: 'nobody', nome: 'nobody', time: 'edg', pais: 'cn', funcao: 'iniciador', agente: 'sova', nascimento: '2002-12-05', estreia: 2024 },
  { id: 'smoggy', nome: 'Smoggy', time: 'edg', pais: 'cn', funcao: 'controlador', agente: 'omen', nascimento: '2002-06-08', estreia: 2024 },
  { id: 'zmjjkk', nome: 'ZmjjKK', time: 'edg', pais: 'cn', funcao: 'duelista', agente: 'jett', nascimento: '2004-03-03', estreia: 2024 },
  // Xi Lai Gaming
  { id: 'happywei', nome: 'happywei', time: 'xlg', pais: 'tw', funcao: 'controlador', agente: 'viper', nascimento: '2004-04-13', estreia: 2025 },
  { id: 'lysoar', nome: 'Lysoar', time: 'xlg', pais: 'cn', funcao: 'controlador', agente: 'omen', nascimento: '2005-02-22', estreia: 2024 },
  { id: 'noman', nome: 'NoMan', time: 'xlg', pais: 'hk', funcao: 'duelista', agente: 'waylay', nascimento: '2004-09-13', estreia: 2025 },
  { id: 'rarga', nome: 'Rarga', time: 'xlg', pais: 'ru', funcao: 'duelista', agente: 'neon', nascimento: '2001-11-20', estreia: 2025 },
  { id: 'wsleo', nome: 'WsLeo', time: 'xlg', pais: 'tw', funcao: 'iniciador', agente: 'sova', nascimento: '2001-03-18', estreia: 2026 },
];

export const playerById = new Map(players.map((p) => [p.id, p]));
