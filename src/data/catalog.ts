import type { CategoryFile, Prompt } from './types';

/**
 * Montagem do catálogo de perguntas a partir dos arquivos de categoria.
 * Código puro (sem `import.meta.glob`), para ser usado tanto pelo site
 * (src/data/index.ts) quanto pelo servidor (server/src/catalog.ts) —
 * assim a diária e as respostas válidas são exatamente as mesmas nos dois lados.
 */

/** Ordem preferida de exibição; categorias novas entram no fim, em ordem alfabética. */
export const CATEGORY_ORDER = [
  'agentes',
  'habilidades',
  'armas',
  'mapas',
  'skins',
  'times',
  'jogadores',
  'campeonatos',
  'lore',
];

export interface PromptWithCategory extends Prompt {
  categoryId: string;
  categoryName: string;
  categoryEmoji: string;
}

export function sortCategories(files: CategoryFile[]): CategoryFile[] {
  return [...files].sort((a, b) => {
    const ia = CATEGORY_ORDER.indexOf(a.id);
    const ib = CATEGORY_ORDER.indexOf(b.id);
    if (ia !== -1 || ib !== -1) return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
    return a.id.localeCompare(b.id);
  });
}

export function flattenPrompts(categories: CategoryFile[]): PromptWithCategory[] {
  return categories.flatMap((c) =>
    c.prompts.map((p) => ({ ...p, categoryId: c.id, categoryName: c.name, categoryEmoji: c.emoji })),
  );
}
