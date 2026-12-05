import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { bundleGuard, collectNeedles, findLeaks, scanDir } from '../scripts/bundle-guard';
import { serverPrompts } from '../server/src/catalog';
import { players } from '../server/data/players';
import { top5Rounds } from '../server/data/top5';

/**
 * A trava do build (scripts/bundle-guard.ts) roda dentro do `vite build`, então o CI
 * (deploy.yml: `npm run build` em todo PR) falha se um gabarito vazar para dist/.
 * Aqui conferimos que ela pega vazamentos de verdade e não acusa código limpo.
 */
const needles = collectNeedles();
const tmp = mkdtempSync(join(tmpdir(), 'bundle-guard-'));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

describe('trava do bundle', () => {
  it('conhece todas as perguntas, jogadores e rodadas do servidor', () => {
    const texts = needles.map((n) => n.text);
    for (const p of serverPrompts) {
      expect(texts).toContain(`"${p.id}"`);
      expect(texts).toContain(p.question);
    }
    for (const p of players) expect(texts).toContain(`"${p.nascimento}"`);
    for (const r of top5Rounds) expect(texts).toContain(`"${r.id}"`);
    expect(texts).toContain('rarity_estimated');
  });

  it('acusa um JSON de categoria embutido no JS', () => {
    const p = serverPrompts[0];
    const leaked = `const d=${JSON.stringify({ id: p.categoryId, prompts: [{ id: p.id, question: p.question, rarity_estimated: true, answers: p.answers }] })};`;
    const found = findLeaks(leaked, needles).map((n) => n.kind);
    expect(found).toContain('id de pergunta');
    expect(found).toContain('enunciado de pergunta');
    expect(found).toContain('campo dos JSON da Trivia');
  });

  it('acusa o enunciado mesmo com acentos escapados pelo minificador', () => {
    const p = serverPrompts.find((x) => /[^\x20-\x7e]/.test(x.question))!;
    const esc = p.question.replace(/[^\x20-\x7e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
    expect(findLeaks(`var q="${esc}"`, needles).length).toBeGreaterThan(0);
  });

  it('acusa a lista de jogadores com nascimento e as rodadas do Top 5', () => {
    expect(findLeaks(`[{id:"x",nascimento:"${players[0].nascimento}"}]`, needles).length).toBeGreaterThan(0);
    expect(findLeaks(`top5Rounds=[{id:'${top5Rounds[0].id}'}]`, needles).length).toBeGreaterThan(0);
  });

  it('não acusa código do site sem dados (nomes de agentes, times, datas de hoje)', () => {
    const clean = `const AGENTES={jett:{nome:"Jett"}};const TIMES={loud:{tag:"LOUD"}};const LAUNCH="2026-12-01";fetch("/api/play/trivia/answer")`;
    expect(findLeaks(clean, needles)).toEqual([]);
  });

  it('varre a pasta de saída (inclusive arquivos vindos de public/)', () => {
    mkdirSync(join(tmp, 'assets'), { recursive: true });
    writeFileSync(join(tmp, 'index.html'), '<!doctype html><title>ok</title>');
    writeFileSync(join(tmp, 'assets', 'index.js'), 'console.log("limpo")');
    expect(scanDir(tmp, needles)).toEqual([]);
    writeFileSync(join(tmp, 'dados.json'), JSON.stringify({ rarity_estimated: true }));
    expect(scanDir(tmp, needles).map((l) => l.file)).toEqual(['dados.json']);
  });

  it('o plugin derruba o build quando um chunk vaza dados', () => {
    const plugin = bundleGuard();
    const ctx = {
      error: (msg: string) => {
        throw new Error(msg);
      },
    };
    (plugin.buildStart as (this: typeof ctx) => void).call(ctx);
    const gen = plugin.generateBundle as (this: typeof ctx, o: unknown, b: Record<string, unknown>) => void;
    expect(() => gen.call(ctx, {}, { 'index.js': { type: 'chunk', code: 'console.log(1)' } })).not.toThrow();
    expect(() =>
      gen.call(ctx, {}, { 'index.js': { type: 'chunk', code: `x=${JSON.stringify(serverPrompts[0].question)}` } }),
    ).toThrow(/respostas\/gabarito/);
  });
});
