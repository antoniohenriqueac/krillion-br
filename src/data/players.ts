/**
 * Metadados do modo "Jogador do dia" usados pelo site: tipos, times, países,
 * funções e agentes (só para desenhar as pistas na tela).
 *
 * A LISTA DE JOGADORES com os atributos (o "gabarito" do modo) NÃO fica aqui:
 * ela vive só no servidor, em server/data/players.ts. O site recebe da API apenas
 * nick + id para o autocomplete e, a cada palpite, a linha já conferida.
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

/** Opção do autocomplete (pública): só o nick, sem nenhum atributo. */
export interface PlayerOption {
  id: string;
  nome: string;
  aliases?: string[];
}

/** Jogador já chutado (ou revelado no fim), como a API devolve: sem a data de nascimento, com a idade pronta. */
export type PlayerCard = Omit<ProPlayer, 'nascimento' | 'aliases'> & { idade: number };
