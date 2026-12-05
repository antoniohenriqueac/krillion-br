import type { CategoryFile } from '../../src/data/types';
import { flattenPrompts, sortCategories, type PromptWithCategory } from '../../src/data/catalog';
import agentes from '../../src/data/categories/agentes.json';
import armas from '../../src/data/categories/armas.json';
import campeonatos from '../../src/data/categories/campeonatos.json';
import habilidades from '../../src/data/categories/habilidades.json';
import jogadores from '../../src/data/categories/jogadores.json';
import lore from '../../src/data/categories/lore.json';
import mapas from '../../src/data/categories/mapas.json';
import skins from '../../src/data/categories/skins.json';
import times from '../../src/data/categories/times.json';

/**
 * As MESMAS perguntas do site (src/data/categories), importadas direto dos JSONs —
 * nada é duplicado. O Worker não tem `import.meta.glob`, então a lista é explícita;
 * o teste `tests/server-core.test.ts` falha se alguma categoria nova ficar de fora.
 */
const FILES = [agentes, armas, campeonatos, habilidades, jogadores, lore, mapas, skins, times] as unknown as CategoryFile[];

export const serverCategories: CategoryFile[] = sortCategories(FILES);
export const serverPrompts: PromptWithCategory[] = flattenPrompts(serverCategories);
export const serverPromptById = new Map(serverPrompts.map((p) => [p.id, p]));
