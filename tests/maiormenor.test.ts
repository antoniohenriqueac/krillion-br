import { describe, expect, it } from 'vitest';
import { MIN_ROUNDS_MM, MM_ROTULO, mmFormata } from '../src/data/maiormenor';
import { mmEventos, mmTemaById, mmTemas } from '../server/data/maiormenor';
import { METRICAS } from '../src/data/top5';
import { addDays, LAUNCH_DATE } from '../src/game/daily';
import {
  RODADAS_DIARIA,
  acertos,
  computeMMStats,
  emptyMM,
  gradeMM,
  respostaCerta,
  sequencia,
  temaAleatorio,
  temaDoDia,
  terminou,
  type MMItem,
  type Palpite,
} from '../src/game/maiormenor';
import { shareMMText } from '../src/game/share';
import { emptyStore, loadStore } from '../src/game/storage';

describe('dados do Maior ou menor', () => {
  it('tem pelo menos 100 temas com ids únicos', () => {
    expect(mmTemas.length).toBeGreaterThanOrEqual(100);
    expect(mmTemaById.size).toBe(mmTemas.length);
    for (const t of mmTemas) expect(t.id, t.id).toMatch(/^[a-z0-9-]+$/);
  });

  it('cada evento tem jogadores suficientes, sem repetir, com um valor finito por métrica', () => {
    expect(MIN_ROUNDS_MM).toBeGreaterThanOrEqual(100);
    for (const e of mmEventos) {
      expect(e.jogadores.length, e.id).toBeGreaterThanOrEqual(14);
      expect(new Set(e.jogadores.map((j) => j[0])).size, e.id).toBe(e.jogadores.length);
      for (const m of e.metricas) expect(METRICAS[m], `${e.id} ${m}`).toBeDefined();
      for (const j of e.jogadores) {
        expect(j.length, `${e.id} ${j[0]}`).toBe(2 + e.metricas.length);
        expect(j[0] && j[1], `${e.id} ${j[0]}`).toBeTruthy();
        for (const v of j.slice(2)) {
          expect(Number.isFinite(v), `${e.id} ${j[0]}`).toBe(true);
          expect(v as number, `${e.id} ${j[0]}`).toBeGreaterThan(0);
        }
      }
    }
  });

  it('toda métrica tem rótulo e formatação', () => {
    for (const t of mmTemas) {
      expect(MM_ROTULO[t.metrica], t.id).toBeTruthy();
      expect(mmFormata(t.metrica, t.jogadores[0][2]), t.id).toMatch(/\d/);
    }
  });
});

describe('sequência', () => {
  it('é determinística, não repete jogador e nunca tem empate entre vizinhos', () => {
    for (const t of mmTemas) {
      const seq = sequencia(t, 'semente');
      expect(sequencia(t, 'semente')).toEqual(seq);
      expect(new Set(seq.map((j) => j[0])).size, t.id).toBe(seq.length);
      for (let i = 0; i + 1 < seq.length; i++) {
        expect(mmFormata(t.metrica, seq[i][2]), `${t.id} ${i}`).not.toBe(mmFormata(t.metrica, seq[i + 1][2]));
      }
    }
  });

  it('a diária sempre tem RODADAS_DIARIA comparações, em qualquer tema e data', () => {
    for (const t of mmTemas) {
      for (let d = 0; d < 40; d++) {
        expect(sequencia(t, addDays(LAUNCH_DATE, d * 9), RODADAS_DIARIA + 1).length, t.id).toBe(RODADAS_DIARIA + 1);
      }
    }
  });

  it('sementes diferentes dão ordens diferentes', () => {
    const t = mmTemas[0];
    expect(sequencia(t, 'a').map((j) => j[0])).not.toEqual(sequencia(t, 'b').map((j) => j[0]));
  });
});

describe('regras', () => {
  const seq: MMItem[] = [
    ['a', 'X', 200],
    ['b', 'X', 250],
    ['c', 'X', 180],
    ['d', 'X', 190],
  ];

  it('respostaCerta compara com o anterior', () => {
    expect([0, 1, 2].map((i) => respostaCerta(seq, i))).toEqual(['maior', 'menor', 'maior']);
  });

  it('acertos conta até o primeiro erro e terminou detecta erro ou fim da lista', () => {
    const casos: [Palpite[], number, boolean][] = [
      [[], 0, false],
      [['maior'], 1, false],
      [['menor'], 0, true],
      [['maior', 'menor'], 2, false],
      [['maior', 'maior'], 1, true],
      [['maior', 'menor', 'maior'], 3, true],
      [['maior', 'menor', 'menor'], 2, true],
    ];
    for (const [p, n, fim] of casos) {
      expect(acertos(seq, p), p.join()).toBe(n);
      expect(terminou(seq, p), p.join()).toBe(fim);
    }
  });

  it('gradeMM não tem spoiler', () => {
    expect(gradeMM(3, true)).toBe('🟩🟩🟩🟥');
    expect(gradeMM(10, false)).toBe('🟩'.repeat(10));
    expect(gradeMM(0, true)).toBe('🟥');
  });
});

describe('tema do dia', () => {
  it('é determinístico e não repete dentro de um ciclo', () => {
    expect(temaDoDia('2026-12-05', mmTemas).id).toBe(temaDoDia('2026-12-05', mmTemas).id);
    const ids = Array.from({ length: mmTemas.length }, (_, i) => temaDoDia(addDays(LAUNCH_DATE, i), mmTemas).id);
    expect(new Set(ids).size).toBe(mmTemas.length);
  });

  it('temaAleatorio evita repetir o anterior', () => {
    for (let i = 0; i < 50; i++) expect(temaAleatorio(mmTemas, mmTemas[0].id, () => 0).id).not.toBe(mmTemas[0].id);
    expect(temaAleatorio([mmTemas[0]], mmTemas[0].id).id).toBe(mmTemas[0].id);
  });
});

describe('compartilhamento e estatísticas', () => {
  it('o texto não revela jogadores, evento nem estatística', () => {
    const tema = temaDoDia('2026-12-05', mmTemas);
    const txt = shareMMText({ mode: 'diaria', key: '2026-12-05', score: 7, max: RODADAS_DIARIA, grid: gradeMM(7, true) });
    expect(txt).toContain('Maior ou menor #5');
    expect(txt).toContain('05/12/2026');
    expect(txt).toContain('7/10');
    expect(txt).toContain('🟩🟩🟩🟩🟩🟩🟩🟥');
    expect(txt).toContain('#/maior-ou-menor');
    expect(txt).not.toContain(tema.evento);
    for (const j of sequencia(tema, '2026-12-05', RODADAS_DIARIA + 1)) expect(txt).not.toContain(j[0]);
    const livre = shareMMText({ mode: 'livre', key: '2026-12-05', score: 1, max: RODADAS_DIARIA, grid: gradeMM(1, true) });
    expect(livre).toContain('modo livre');
    expect(livre).not.toContain('/10');
  });

  it('computeMMStats: média, melhor, perfeitos, sequência e distribuição', () => {
    const s = emptyMM();
    const rec = (key: string, score: number) =>
      (s.dailies[key] = { key, temaId: mmTemas[0].id, palpites: [], score, finishedAt: 1 });
    rec('2026-12-01', 10);
    rec('2026-12-03', 4);
    rec('2026-12-04', 7);
    const st = computeMMStats(s, '2026-12-05');
    expect(st.played).toBe(3);
    expect(st.avg).toBe(7);
    expect(st.best).toBe(10);
    expect(st.perfect).toBe(1);
    expect(st.currentStreak).toBe(2);
    expect(st.distribution).toHaveLength(RODADAS_DIARIA + 1);
    expect(st.distribution[4]).toBe(1);
    expect(st.distribution[10]).toBe(1);
    expect(computeMMStats(s, '2026-12-07').currentStreak).toBe(0);
    expect(computeMMStats(emptyMM(), '2026-12-05')).toMatchObject({ played: 0, avg: 0, best: 0, currentStreak: 0 });
  });

  it('store antigo (sem maiorMenor) carrega com o estado vazio', () => {
    const antigo = emptyStore() as unknown as Record<string, unknown>;
    delete antigo.maiorMenor;
    const mem: Record<string, string> = { 'krillion-br:v1': JSON.stringify(antigo) };
    const g = globalThis as { localStorage?: unknown };
    const antes = g.localStorage;
    g.localStorage = { getItem: (k: string) => mem[k] ?? null, setItem: (k: string, v: string) => void (mem[k] = v), removeItem: (k: string) => void delete mem[k] };
    try {
      expect(loadStore().maiorMenor).toEqual(emptyMM());
    } finally {
      g.localStorage = antes;
    }
  });
});
