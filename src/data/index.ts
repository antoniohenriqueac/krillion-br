import type { CategoryFile } from './types';
import { flattenPrompts, sortCategories, type PromptWithCategory } from './catalog';

export type { PromptWithCategory } from './catalog';

/**
 * Carrega automaticamente todo arquivo `categories/*.json`.
 * Para criar uma categoria nova basta adicionar um JSON nessa pasta
 * (e importá-lo também em server/src/catalog.ts — um teste avisa se faltar).
 */
const modules = import.meta.glob<CategoryFile>('./categories/*.json', {
  eager: true,
  import: 'default',
});

export const categories: CategoryFile[] = sortCategories(Object.values(modules));

export const allPrompts: PromptWithCategory[] = flattenPrompts(categories);

export const promptById = new Map(allPrompts.map((p) => [p.id, p]));

export function getCategory(id: string): CategoryFile | undefined {
  return categories.find((c) => c.id === id);
}
