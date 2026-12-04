import type { CategoryFile, Prompt } from './types';

/**
 * Carrega automaticamente todo arquivo `categories/*.json`.
 * Para criar uma categoria nova basta adicionar um JSON nessa pasta.
 */
const modules = import.meta.glob<CategoryFile>('./categories/*.json', {
  eager: true,
  import: 'default',
});

/** Ordem preferida de exibição; categorias novas entram no fim, em ordem alfabética. */
const ORDER = [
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

export const categories: CategoryFile[] = Object.values(modules).sort((a, b) => {
  const ia = ORDER.indexOf(a.id);
  const ib = ORDER.indexOf(b.id);
  if (ia !== -1 || ib !== -1) return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
  return a.id.localeCompare(b.id);
});

export interface PromptWithCategory extends Prompt {
  categoryId: string;
  categoryName: string;
  categoryEmoji: string;
}

export const allPrompts: PromptWithCategory[] = categories.flatMap((c) =>
  c.prompts.map((p) => ({ ...p, categoryId: c.id, categoryName: c.name, categoryEmoji: c.emoji })),
);

export const promptById = new Map(allPrompts.map((p) => [p.id, p]));

export function getCategory(id: string): CategoryFile | undefined {
  return categories.find((c) => c.id === id);
}
