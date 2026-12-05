import { afterEach, describe, expect, it, vi } from 'vitest';
import { emptyStore } from '../src/game/storage';

/** Hub (tela inicial): entrada do Modo streamer. */
async function menu(apiUrl: string) {
  vi.stubEnv('VITE_API_URL', apiUrl);
  vi.resetModules();
  const { modesMenu } = await import('../src/ui/modes');
  return modesMenu(emptyStore(), '2026-12-05');
}

afterEach(() => vi.unstubAllEnvs());

describe('hub: card do Modo streamer', () => {
  it('aparece com o online ligado e leva ao lobby #/stream', async () => {
    const html = await menu('https://api.exemplo.dev');
    expect(html).toContain('href="#/stream"');
    expect(html).toContain('Modo streamer');
    expect(html).toMatch(/class="mode-wrap mode-wide"/);
  });

  it('não expõe os links de palpite nem de overlay', async () => {
    const html = await menu('https://api.exemplo.dev');
    expect(html).not.toContain('#/palpite');
    expect(html).not.toContain('#/overlay');
  });

  it('some sem API (igual aos atalhos do 1x1)', async () => {
    const html = await menu('');
    expect(html).not.toContain('#/stream');
    expect(html).not.toContain('#/1x1/novo');
  });
});
