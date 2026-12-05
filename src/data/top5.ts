/**
 * Rodadas do modo "Top 5": os 5 primeiros de uma estatística em um evento do VCT,
 * para o jogador colocar em ordem.
 *
 * DADOS ATÉ: 05/12/2026. Fonte: estatísticas de evento do VLR.gg (evento inteiro,
 * todos os agentes). Nada foi preenchido de memória.
 *
 * Regras usadas na geração:
 * - Médias (ACS, Rating, K/D, ADR) só contam quem jogou pelo menos
 *   MIN_ROUNDS rounds no evento; totais (abates, assistências, first kills) contam todos.
 * - Uma rodada só entra se os 6 primeiros valores forem todos diferentes — assim
 *   não há empate nem dúvida sobre quem é o 5º.
 * - Eventos em que o VLR.gg não tem a coluna completa ficaram de fora.
 *
 * `itens` está SEMPRE na ordem certa (1º → 5º): [nick, sigla do time no evento, valor].
 */

export const MIN_ROUNDS = 200;

export type MetricaId = 'acs' | 'rating' | 'kd' | 'adr' | 'k' | 'a' | 'fk';

export const METRICAS: Record<MetricaId, { titulo: string; explica: string; media: boolean; formata: (v: number) => string }> = {
  acs: { titulo: 'Maior ACS', explica: 'pontuação média de combate por round', media: true, formata: (v) => String(Math.round(v)) },
  rating: { titulo: 'Maior Rating', explica: 'nota geral do VLR.gg', media: true, formata: (v) => v.toFixed(2) },
  kd: { titulo: 'Melhor K/D', explica: 'abates divididos por mortes', media: true, formata: (v) => v.toFixed(2) },
  adr: { titulo: 'Maior ADR', explica: 'dano médio por round', media: true, formata: (v) => v.toFixed(1) },
  k: { titulo: 'Mais abates', explica: 'total de abates no evento', media: false, formata: (v) => String(v) },
  a: { titulo: 'Mais assistências', explica: 'total de assistências no evento', media: false, formata: (v) => String(v) },
  fk: { titulo: 'Mais first kills', explica: 'total de primeiros abates do round', media: false, formata: (v) => String(v) },
};

export type Top5Item = [nome: string, time: string, valor: number];

export interface Top5Round {
  /** Identificador estável (fica salvo no localStorage — não renomeie). */
  id: string;
  /** Evento, ex.: "Champions 2026 (Xangai)". */
  evento: string;
  metrica: MetricaId;
  /** Exatamente 5 itens, do 1º ao 5º. */
  itens: Top5Item[];
}

export const top5Rounds: Top5Round[] = [
  { id: 'champions-2026-adr', evento: 'Champions 2026 (Xangai)', metrica: 'adr', itens: [['lukxo', 'LOUD', 153.8], ['Timotino', '100T', 153.5], ['tkzin', 'LOUD', 152.9], ['erde', 'LOUD', 149.7], ['Jinggg', 'PRX', 147.2]] },
  { id: 'champions-2026-fk', evento: 'Champions 2026 (Xangai)', metrica: 'fk', itens: [['Derke', 'VIT', 75], ['lukxo', 'LOUD', 73], ['Timotino', '100T', 65], ['Chronicle', 'VIT', 57], ['tkzin', 'LOUD', 56]] },
  { id: 'masters-londres-2026-kd', evento: 'Masters Londres 2026', metrica: 'kd', itens: [['Neon', 'LEV', 1.37], ['invy', 'PRX', 1.29], ['Derke', 'VIT', 1.27], ['something', 'PRX', 1.23], ['spikeziN', 'LEV', 1.21]] },
  { id: 'masters-londres-2026-adr', evento: 'Masters Londres 2026', metrica: 'adr', itens: [['Derke', 'VIT', 168.5], ['Jinggg', 'PRX', 153.8], ['spikeziN', 'LEV', 151.8], ['Sato', 'LEV', 151], ['invy', 'PRX', 148.6]] },
  { id: 'masters-londres-2026-k', evento: 'Masters Londres 2026', metrica: 'k', itens: [['spikeziN', 'LEV', 383], ['Neon', 'LEV', 366], ['Sato', 'LEV', 362], ['blowz', 'LEV', 289], ['kiNgg', 'LEV', 272]] },
  { id: 'masters-londres-2026-a', evento: 'Masters Londres 2026', metrica: 'a', itens: [['blowz', 'LEV', 168], ['kiNgg', 'LEV', 151], ['spikeziN', 'LEV', 140], ['Sato', 'LEV', 137], ['sociablEE', 'FUT', 130]] },
  { id: 'masters-londres-2026-fk', evento: 'Masters Londres 2026', metrica: 'fk', itens: [['Neon', 'LEV', 80], ['spikeziN', 'LEV', 74], ['s0pp', 'FUT', 60], ['Sato', 'LEV', 48], ['happywei', 'XLG', 46]] },
  { id: 'masters-santiago-2026-adr', evento: 'Masters Santiago 2026', metrica: 'adr', itens: [['jawgemo', 'G2', 150.7], ['Francis', 'NS', 146.9], ['Dambi', 'NS', 142.4], ['Jinggg', 'PRX', 140.4], ['Xross', 'NS', 139.9]] },
  { id: 'masters-santiago-2026-k', evento: 'Masters Santiago 2026', metrica: 'k', itens: [['d4v41', 'PRX', 371], ['Jinggg', 'PRX', 358], ['f0rsakeN', 'PRX', 342], ['something', 'PRX', 340], ['invy', 'PRX', 335]] },
  { id: 'masters-santiago-2026-a', evento: 'Masters Santiago 2026', metrica: 'a', itens: [['f0rsakeN', 'PRX', 149], ['invy', 'PRX', 130], ['Jinggg', 'PRX', 128], ['brawk', 'NRG', 118], ['valyn', 'G2', 117]] },
  { id: 'masters-santiago-2026-fk', evento: 'Masters Santiago 2026', metrica: 'fk', itens: [['mada', 'NRG', 85], ['something', 'PRX', 61], ['Jinggg', 'PRX', 56], ['f0rsakeN', 'PRX', 50], ['jawgemo', 'G2', 49]] },
  { id: 'champions-2025-rating', evento: 'Champions 2025 (Paris)', metrica: 'rating', itens: [['aspas', 'MIBR', 1.33], ['RieNs', 'TH', 1.17], ['brawk', 'NRG', 1.16], ['kaajak', 'FNC', 1.15], ['leaf', 'G2', 1.11]] },
  { id: 'champions-2025-adr', evento: 'Champions 2025 (Paris)', metrica: 'adr', itens: [['aspas', 'MIBR', 164.7], ['leaf', 'G2', 151.5], ['RieNs', 'TH', 148.9], ['kaajak', 'FNC', 148.2], ['Jinggg', 'PRX', 146]] },
  { id: 'champions-2025-k', evento: 'Champions 2025 (Paris)', metrica: 'k', itens: [['Flashback', 'KRX', 380], ['kaajak', 'FNC', 372], ['HYUNMIN', 'KRX', 362], ['Chronicle', 'FNC', 326], ['aspas', 'MIBR', 319]] },
  { id: 'champions-2025-a', evento: 'Champions 2025 (Paris)', metrica: 'a', itens: [['MaKo', 'KRX', 177], ['xenom', 'MIBR', 175], ['Boaster', 'FNC', 172], ['Ethan', 'NRG', 157], ['f0rsakeN', 'PRX', 149]] },
  { id: 'champions-2025-fk', evento: 'Champions 2025 (Paris)', metrica: 'fk', itens: [['kaajak', 'FNC', 95], ['Flashback', 'KRX', 80], ['aspas', 'MIBR', 67], ['mada', 'NRG', 65], ['something', 'PRX', 57]] },
  { id: 'masters-toronto-2025-kd', evento: 'Masters Toronto 2025', metrica: 'kd', itens: [['t3xture', 'GEN', 1.44], ['Alfajer', 'FNC', 1.3], ['Spring', 'WOL', 1.23], ['zekken', 'SEN', 1.21], ['Chronicle', 'FNC', 1.18]] },
  { id: 'masters-toronto-2025-k', evento: 'Masters Toronto 2025', metrica: 'k', itens: [['Alfajer', 'FNC', 392], ['kaajak', 'FNC', 327], ['Jinggg', 'PRX', 303], ['Chronicle', 'FNC', 302], ['Spring', 'WOL', 295]] },
  { id: 'masters-toronto-2025-a', evento: 'Masters Toronto 2025', metrica: 'a', itens: [['f0rsakeN', 'PRX', 156], ['Boaster', 'FNC', 149], ['Chronicle', 'FNC', 127], ['PatMen', 'PRX', 123], ['crashies', 'FNC', 120]] },
  { id: 'masters-bangkok-2025-acs', evento: 'Masters Bangkok 2025', metrica: 'acs', itens: [['Derke', 'VIT', 261], ['CHICHOO', 'EDG', 241], ['ZmjjKK', 'EDG', 238], ['BuZz', 'T1', 237], ['Meteor', 'T1', 230]] },
  { id: 'masters-bangkok-2025-rating', evento: 'Masters Bangkok 2025', metrica: 'rating', itens: [['CHICHOO', 'EDG', 1.23], ['trent', 'G2', 1.21], ['Derke', 'VIT', 1.18], ['iZu', 'T1', 1.13], ['trexx', 'VIT', 1.09]] },
  { id: 'masters-bangkok-2025-kd', evento: 'Masters Bangkok 2025', metrica: 'kd', itens: [['CHICHOO', 'EDG', 1.27], ['iZu', 'T1', 1.24], ['trent', 'G2', 1.21], ['Derke', 'VIT', 1.2], ['BuZz', 'T1', 1.12]] },
  { id: 'masters-bangkok-2025-adr', evento: 'Masters Bangkok 2025', metrica: 'adr', itens: [['Derke', 'VIT', 166.8], ['CHICHOO', 'EDG', 158.1], ['Meteor', 'T1', 152.8], ['ZmjjKK', 'EDG', 151], ['BuZz', 'T1', 150.4]] },
  { id: 'masters-bangkok-2025-k', evento: 'Masters Bangkok 2025', metrica: 'k', itens: [['BuZz', 'T1', 370], ['Meteor', 'T1', 366], ['iZu', 'T1', 341], ['stax', 'T1', 284], ['jawgemo', 'G2', 277]] },
  { id: 'masters-bangkok-2025-a', evento: 'Masters Bangkok 2025', metrica: 'a', itens: [['Sylvan', 'T1', 262], ['JonahP', 'G2', 164], ['valyn', 'G2', 158], ['stax', 'T1', 154], ['Smoggy', 'EDG', 152]] },
  { id: 'masters-bangkok-2025-fk', evento: 'Masters Bangkok 2025', metrica: 'fk', itens: [['BuZz', 'T1', 78], ['Meteor', 'T1', 75], ['ZmjjKK', 'EDG', 66], ['iZu', 'T1', 48], ['jawgemo', 'G2', 47]] },
  { id: 'champions-2024-acs', evento: 'Champions 2024 (Seul)', metrica: 'acs', itens: [['Derke', 'FNC', 255], ['zekken', 'SEN', 252], ['ZmjjKK', 'EDG', 251], ['BuZz', 'KRX', 240], ['Chronicle', 'FNC', 228]] },
  { id: 'champions-2024-kd', evento: 'Champions 2024 (Seul)', metrica: 'kd', itens: [['Derke', 'FNC', 1.33], ['CHICHOO', 'EDG', 1.24], ['Chronicle', 'FNC', 1.23], ['Smoggy', 'EDG', 1.21], ['ZmjjKK', 'EDG', 1.2]] },
  { id: 'champions-2024-adr', evento: 'Champions 2024 (Seul)', metrica: 'adr', itens: [['Derke', 'FNC', 167], ['zekken', 'SEN', 161], ['ZmjjKK', 'EDG', 160.6], ['Chronicle', 'FNC', 153.8], ['BuZz', 'KRX', 149.7]] },
  { id: 'champions-2024-k', evento: 'Champions 2024 (Seul)', metrica: 'k', itens: [['RieNs', 'TH', 419], ['MiniBoo', 'TH', 398], ['ZmjjKK', 'EDG', 394], ['benjyfishy', 'TH', 388], ['Wo0t', 'TH', 363]] },
  { id: 'champions-2024-a', evento: 'Champions 2024 (Seul)', metrica: 'a', itens: [['S1Mon', 'EDG', 220], ['Wo0t', 'TH', 213], ['Boo', 'TH', 210], ['Smoggy', 'EDG', 165], ['Sacy', 'SEN', 162]] },
  { id: 'champions-2024-fk', evento: 'Champions 2024 (Seul)', metrica: 'fk', itens: [['ZmjjKK', 'EDG', 105], ['MiniBoo', 'TH', 87], ['zekken', 'SEN', 73], ['aspas', 'LEV', 61], ['BuZz', 'KRX', 53]] },
  { id: 'masters-xangai-2024-adr', evento: 'Masters Xangai 2024', metrica: 'adr', itens: [['Wo0t', 'TH', 158.5], ['Life', 'FPX', 154.5], ['Meteor', 'GEN', 150.8], ['cNed', 'FUT', 148.4], ['t3xture', 'GEN', 148.2]] },
  { id: 'masters-xangai-2024-k', evento: 'Masters Xangai 2024', metrica: 'k', itens: [['Wo0t', 'TH', 427], ['RieNs', 'TH', 362], ['benjyfishy', 'TH', 353], ['paTiTek', 'TH', 338], ['t3xture', 'GEN', 328]] },
  { id: 'masters-xangai-2024-a', evento: 'Masters Xangai 2024', metrica: 'a', itens: [['Boo', 'TH', 207], ['paTiTek', 'TH', 201], ['RieNs', 'TH', 191], ['Karon', 'GEN', 175], ['Munchkin', 'GEN', 151]] },
  { id: 'masters-xangai-2024-fk', evento: 'Masters Xangai 2024', metrica: 'fk', itens: [['Wo0t', 'TH', 118], ['t3xture', 'GEN', 84], ['icy', 'G2', 55], ['benjyfishy', 'TH', 46], ['cNed', 'FUT', 45]] },
  { id: 'masters-madri-2024-kd', evento: 'Masters Madri 2024', metrica: 'kd', itens: [['Less', 'LOUD', 1.32], ['tuyz', 'LOUD', 1.29], ['zekken', 'SEN', 1.21], ['johnqt', 'SEN', 1.17], ['Meteor', 'GEN', 1.14]] },
  { id: 'masters-madri-2024-adr', evento: 'Masters Madri 2024', metrica: 'adr', itens: [['zekken', 'SEN', 167.1], ['Less', 'LOUD', 155.1], ['Meteor', 'GEN', 152], ['t3xture', 'GEN', 144.3], ['cauanzin', 'LOUD', 143.1]] },
  { id: 'masters-madri-2024-k', evento: 'Masters Madri 2024', metrica: 'k', itens: [['zekken', 'SEN', 381], ['TenZ', 'SEN', 314], ['johnqt', 'SEN', 293], ['something', 'PRX', 274], ['f0rsakeN', 'PRX', 273]] },
  { id: 'masters-madri-2024-a', evento: 'Masters Madri 2024', metrica: 'a', itens: [['TenZ', 'SEN', 226], ['Zellsis', 'SEN', 172], ['Sacy', 'SEN', 169], ['d4v41', 'PRX', 143], ['f0rsakeN', 'PRX', 132]] },
  { id: 'masters-madri-2024-fk', evento: 'Masters Madri 2024', metrica: 'fk', itens: [['zekken', 'SEN', 95], ['t3xture', 'GEN', 55], ['something', 'PRX', 54], ['Monyet', 'PRX', 45], ['f0rsakeN', 'PRX', 44]] },
  { id: 'champions-2023-acs', evento: 'Champions 2023 (Los Angeles)', metrica: 'acs', itens: [['whzy', 'BLG', 256], ['Demon1', 'EG', 243], ['Jinggg', 'PRX', 238], ['aspas', 'LOUD', 237], ['Alfajer', 'FNC', 234]] },
  { id: 'champions-2023-rating', evento: 'Champions 2023 (Los Angeles)', metrica: 'rating', itens: [['Demon1', 'EG', 1.26], ['Leo', 'FNC', 1.23], ['Alfajer', 'FNC', 1.22], ['MrFaliN', 'FUT', 1.16], ['aspas', 'LOUD', 1.15]] },
  { id: 'champions-2023-adr', evento: 'Champions 2023 (Los Angeles)', metrica: 'adr', itens: [['Demon1', 'EG', 166.4], ['whzy', 'BLG', 160.1], ['Alfajer', 'FNC', 158.4], ['Jinggg', 'PRX', 157], ['aspas', 'LOUD', 153.8]] },
  { id: 'champions-2023-k', evento: 'Champions 2023 (Los Angeles)', metrica: 'k', itens: [['aspas', 'LOUD', 446], ['Demon1', 'EG', 421], ['Less', 'LOUD', 416], ['cauanzin', 'LOUD', 391], ['jawgemo', 'EG', 362]] },
  { id: 'champions-2023-a', evento: 'Champions 2023 (Los Angeles)', metrica: 'a', itens: [['Ethan', 'EG', 265], ['saadhak', 'LOUD', 252], ['tuyz', 'LOUD', 247], ['cauanzin', 'LOUD', 207], ['Haodong', 'EDG', 167]] },
  { id: 'masters-toquio-2023-acs', evento: 'Masters Tóquio 2023', metrica: 'acs', itens: [['ZmjjKK', 'EDG', 272], ['Jinggg', 'PRX', 254], ['Derke', 'FNC', 243], ['Rb', 'KRX', 234], ['Chronicle', 'FNC', 231]] },
  { id: 'masters-toquio-2023-adr', evento: 'Masters Tóquio 2023', metrica: 'adr', itens: [['ZmjjKK', 'EDG', 169.7], ['Jinggg', 'PRX', 166.5], ['Derke', 'FNC', 157.7], ['Chronicle', 'FNC', 149.6], ['Rb', 'KRX', 147.2]] },
  { id: 'masters-toquio-2023-k', evento: 'Masters Tóquio 2023', metrica: 'k', itens: [['ZmjjKK', 'EDG', 329], ['Demon1', 'EG', 318], ['Boostio', 'EG', 310], ['jawgemo', 'EG', 290], ['Jinggg', 'PRX', 285]] },
  { id: 'masters-toquio-2023-a', evento: 'Masters Tóquio 2023', metrica: 'a', itens: [['Ethan', 'EG', 231], ['s0m', 'NRG', 151], ['C0M', 'EG', 147], ['crashies', 'NRG', 139], ['d4v41', 'PRX', 134]] },
  { id: 'masters-toquio-2023-fk', evento: 'Masters Tóquio 2023', metrica: 'fk', itens: [['ZmjjKK', 'EDG', 82], ['Boostio', 'EG', 59], ['ardiis', 'NRG', 57], ['Demon1', 'EG', 56], ['f0rsakeN', 'PRX', 55]] },
  { id: 'lockin-2023-rating', evento: 'LOCK//IN São Paulo 2023', metrica: 'rating', itens: [['Leo', 'FNC', 1.3], ['MaKo', 'KRX', 1.28], ['Less', 'LOUD', 1.19], ['Derke', 'FNC', 1.13], ['aspas', 'LOUD', 1.11]] },
  { id: 'lockin-2023-adr', evento: 'LOCK//IN São Paulo 2023', metrica: 'adr', itens: [['Derke', 'FNC', 168.9], ['Less', 'LOUD', 159.1], ['cNed', 'tarik', 156.6], ['MaKo', 'KRX', 154.7], ['BuZz', 'KRX', 147.9]] },
  { id: 'lockin-2023-k', evento: 'LOCK//IN São Paulo 2023', metrica: 'k', itens: [['Less', 'LOUD', 312], ['aspas', 'LOUD', 305], ['cauanzin', 'LOUD', 280], ['Derke', 'FNC', 274], ['Leo', 'FNC', 243]] },
  { id: 'americas-2026-stage2-acs', evento: 'VCT Américas 2026 · Stage 2', metrica: 'acs', itens: [['OXY', 'C9', 261], ['Asuna', '100T', 243], ['lukxo', 'LOUD', 238], ['dgzin', 'EG', 233], ['aspas', 'MIBR', 230]] },
  { id: 'americas-2026-stage2-adr', evento: 'VCT Américas 2026 · Stage 2', metrica: 'adr', itens: [['OXY', 'C9', 161.3], ['Asuna', '100T', 160.5], ['lukxo', 'LOUD', 153.9], ['aspas', 'MIBR', 151.7], ['Sato', 'LEV', 150.3]] },
  { id: 'americas-2026-stage2-k', evento: 'VCT Américas 2026 · Stage 2', metrica: 'k', itens: [['lukxo', 'LOUD', 572], ['tkzin', 'LOUD', 482], ['leaf', 'G2', 463], ['BABYBAY', 'G2', 460], ['erde', 'LOUD', 455]] },
  { id: 'americas-2026-stage2-a', evento: 'VCT Américas 2026 · Stage 2', metrica: 'a', itens: [['Darker', 'LOUD', 262], ['artzin', 'FUR', 242], ['trent', 'G2', 236], ['erde', 'LOUD', 232], ['valyn', 'G2', 227]] },
  { id: 'americas-2026-stage1-rating', evento: 'VCT Américas 2026 · Stage 1', metrica: 'rating', itens: [['Neon', 'LEV', 1.25], ['brawk', 'NRG', 1.24], ['Less', 'KRÜ', 1.21], ['cortezia', 'SEN', 1.15], ['trent', 'G2', 1.14]] },
  { id: 'americas-2026-stage1-kd', evento: 'VCT Américas 2026 · Stage 1', metrica: 'kd', itens: [['Neon', 'LEV', 1.45], ['Less', 'KRÜ', 1.35], ['brawk', 'NRG', 1.28], ['cortezia', 'SEN', 1.21], ['Cryocells', '100T', 1.16]] },
  { id: 'americas-2026-stage1-adr', evento: 'VCT Américas 2026 · Stage 1', metrica: 'adr', itens: [['Less', 'KRÜ', 155.6], ['OXY', 'C9', 149.4], ['Neon', 'LEV', 147.1], ['brawk', 'NRG', 146.6], ['Timotino', '100T', 145.3]] },
  { id: 'americas-2026-stage1-a', evento: 'VCT Américas 2026 · Stage 1', metrica: 'a', itens: [['valyn', 'G2', 225], ['trent', 'G2', 209], ['leaf', 'G2', 203], ['brawk', 'NRG', 199], ['blowz', 'LEV', 194]] },
  { id: 'americas-2026-stage1-fk', evento: 'VCT Américas 2026 · Stage 1', metrica: 'fk', itens: [['spikeziN', 'LEV', 108], ['jawgemo', 'G2', 91], ['Timotino', '100T', 84], ['mada', 'NRG', 81], ['Sato', 'LEV', 75]] },
  { id: 'americas-2026-kickoff-kd', evento: 'VCT Américas 2026 · Kickoff', metrica: 'kd', itens: [['dgzin', 'EG', 1.36], ['valyn', 'G2', 1.27], ['koalanoob', 'FUR', 1.24], ['Cryocells', '100T', 1.22], ['BABYBAY', 'G2', 1.21]] },
  { id: 'americas-2026-kickoff-k', evento: 'VCT Américas 2026 · Kickoff', metrica: 'k', itens: [['Cryocells', '100T', 354], ['Timotino', '100T', 329], ['bang', '100T', 300], ['vora', '100T', 288], ['aspas', 'MIBR', 263]] },
  { id: 'americas-2026-kickoff-a', evento: 'VCT Américas 2026 · Kickoff', metrica: 'a', itens: [['Asuna', '100T', 216], ['Zellsis', 'C9', 170], ['vora', '100T', 148], ['bang', '100T', 139], ['Mazino', 'MIBR', 125]] },
  { id: 'americas-2026-kickoff-fk', evento: 'VCT Américas 2026 · Kickoff', metrica: 'fk', itens: [['Timotino', '100T', 85], ['mada', 'NRG', 62], ['Cryocells', '100T', 61], ['dgzin', 'EG', 53], ['koalanoob', 'FUR', 51]] },
  { id: 'americas-2025-stage2-adr', evento: 'VCT Américas 2025 · Stage 2', metrica: 'adr', itens: [['Sato', 'LEV', 163.7], ['OXY', 'C9', 160], ['keznit', 'KRÜ', 151.3], ['spikeziN', '2G', 149.2], ['zekken', 'SEN', 148.9]] },
  { id: 'americas-2025-stage2-k', evento: 'VCT Américas 2025 · Stage 2', metrica: 'k', itens: [['mada', 'NRG', 442], ['Sato', 'LEV', 418], ['brawk', 'NRG', 411], ['OXY', 'C9', 404], ['skuba', 'NRG', 397]] },
  { id: 'americas-2025-stage2-a', evento: 'VCT Américas 2025 · Stage 2', metrica: 'a', itens: [['Ethan', 'NRG', 257], ['s0m', 'NRG', 229], ['brawk', 'NRG', 179], ['mitch', 'C9', 178], ['Okeanos', 'LEV', 176]] },
  { id: 'americas-2025-stage2-fk', evento: 'VCT Américas 2025 · Stage 2', metrica: 'fk', itens: [['mada', 'NRG', 124], ['zekken', 'SEN', 94], ['Sato', 'LEV', 86], ['OXY', 'C9', 85], ['jawgemo', 'G2', 72]] },
  { id: 'americas-2025-stage1-kd', evento: 'VCT Américas 2025 · Stage 1', metrica: 'kd', itens: [['aspas', 'MIBR', 1.35], ['lukxo', 'LOUD', 1.34], ['Cryocells', '100T', 1.31], ['trent', 'G2', 1.29], ['Verno', 'MIBR', 1.26]] },
  { id: 'americas-2025-stage1-adr', evento: 'VCT Américas 2025 · Stage 1', metrica: 'adr', itens: [['lukxo', 'LOUD', 172.8], ['mada', 'NRG', 159.6], ['Cryocells', '100T', 157.9], ['leaf', 'G2', 153.6], ['keznit', 'KRÜ', 153.4]] },
  { id: 'americas-2025-stage1-k', evento: 'VCT Américas 2025 · Stage 1', metrica: 'k', itens: [['leaf', 'G2', 547], ['jawgemo', 'G2', 514], ['trent', 'G2', 505], ['valyn', 'G2', 488], ['aspas', 'MIBR', 436]] },
  { id: 'americas-2025-stage1-a', evento: 'VCT Américas 2025 · Stage 1', metrica: 'a', itens: [['JonahP', 'G2', 345], ['valyn', 'G2', 230], ['trent', 'G2', 222], ['N4RRATE', 'SEN', 204], ['johnqt', 'SEN', 199]] },
  { id: 'americas-2025-kickoff-acs', evento: 'VCT Américas 2025 · Kickoff', metrica: 'acs', itens: [['aspas', 'MIBR', 252], ['dgzin', 'LOUD', 241], ['leaf', 'G2', 231], ['zekken', 'SEN', 221], ['trent', 'G2', 218]] },
  { id: 'americas-2025-kickoff-kd', evento: 'VCT Américas 2025 · Kickoff', metrica: 'kd', itens: [['trent', 'G2', 1.42], ['aspas', 'MIBR', 1.38], ['dgzin', 'LOUD', 1.35], ['leaf', 'G2', 1.27], ['Melser', 'KRÜ', 1.23]] },
  { id: 'americas-2025-kickoff-adr', evento: 'VCT Américas 2025 · Kickoff', metrica: 'adr', itens: [['aspas', 'MIBR', 163.4], ['dgzin', 'LOUD', 156.1], ['leaf', 'G2', 151.6], ['trent', 'G2', 150.7], ['zekken', 'SEN', 144.3]] },
  { id: 'americas-2025-kickoff-k', evento: 'VCT Américas 2025 · Kickoff', metrica: 'k', itens: [['aspas', 'MIBR', 332], ['zekken', 'SEN', 291], ['Zellsis', 'SEN', 254], ['xenom', 'MIBR', 247], ['cortezia', 'MIBR', 245]] },
  { id: 'americas-2025-kickoff-a', evento: 'VCT Américas 2025 · Kickoff', metrica: 'a', itens: [['xenom', 'MIBR', 155], ['bang', 'SEN', 152], ['N4RRATE', 'SEN', 140], ['Zellsis', 'SEN', 129], ['nzr', 'MIBR', 122]] },
  { id: 'americas-2024-stage2-acs', evento: 'VCT Américas 2024 · Stage 2', metrica: 'acs', itens: [['zekken', 'SEN', 275], ['aspas', 'LEV', 262], ['jawgemo', 'EG', 242], ['mwzera', 'FUR', 238], ['OXY', 'C9', 236]] },
  { id: 'americas-2024-stage2-rating', evento: 'VCT Américas 2024 · Stage 2', metrica: 'rating', itens: [['aspas', 'LEV', 1.32], ['kiNgg', 'LEV', 1.18], ['Mazino', 'LEV', 1.17], ['zekken', 'SEN', 1.16], ['eeiu', '100T', 1.15]] },
  { id: 'americas-2024-stage2-adr', evento: 'VCT Américas 2024 · Stage 2', metrica: 'adr', itens: [['zekken', 'SEN', 178.4], ['aspas', 'LEV', 169.8], ['jawgemo', 'EG', 159.9], ['keznit', 'KRÜ', 155.2], ['mwzera', 'FUR', 152.8]] },
  { id: 'americas-2024-stage2-a', evento: 'VCT Américas 2024 · Stage 2', metrica: 'a', itens: [['Mazino', 'LEV', 217], ['kiNgg', 'LEV', 190], ['heat', 'KRÜ', 182], ['Asuna', '100T', 176], ['Melser', 'KRÜ', 174]] },
  { id: 'americas-2024-stage2-fk', evento: 'VCT Américas 2024 · Stage 2', metrica: 'fk', itens: [['aspas', 'LEV', 105], ['keznit', 'KRÜ', 92], ['Cryocells', '100T', 62], ['Asuna', '100T', 54], ['zekken', 'SEN', 52]] },
  { id: 'americas-2024-stage1-acs', evento: 'VCT Américas 2024 · Stage 1', metrica: 'acs', itens: [['OXY', 'C9', 289], ['aspas', 'LEV', 264], ['keznit', 'KRÜ', 252], ['Cryocells', '100T', 243], ['zekken', 'SEN', 236]] },
  { id: 'americas-2024-stage1-adr', evento: 'VCT Américas 2024 · Stage 1', metrica: 'adr', itens: [['OXY', 'C9', 185.6], ['aspas', 'LEV', 175.1], ['keznit', 'KRÜ', 167.8], ['Cryocells', '100T', 161.1], ['zekken', 'SEN', 154]] },
  { id: 'americas-2024-stage1-k', evento: 'VCT Américas 2024 · Stage 1', metrica: 'k', itens: [['aspas', 'LEV', 519], ['leaf', 'G2', 458], ['valyn', 'G2', 450], ['Cryocells', '100T', 402], ['kiNgg', 'LEV', 396]] },
  { id: 'americas-2024-stage1-a', evento: 'VCT Américas 2024 · Stage 1', metrica: 'a', itens: [['JonahP', 'G2', 262], ['Mazino', 'LEV', 216], ['kiNgg', 'LEV', 205], ['valyn', 'G2', 198], ['trent', 'G2', 189]] },
  { id: 'americas-2024-stage1-fk', evento: 'VCT Américas 2024 · Stage 1', metrica: 'fk', itens: [['OXY', 'C9', 93], ['aspas', 'LEV', 89], ['keznit', 'KRÜ', 83], ['icy', 'G2', 81], ['zekken', 'SEN', 67]] },
  { id: 'americas-2024-kickoff-adr', evento: 'VCT Américas 2024 · Kickoff', metrica: 'adr', itens: [['zekken', 'SEN', 161.8], ['leaf', 'G2', 155], ['jzz', 'MIBR', 144.3], ['Less', 'LOUD', 142.9], ['TenZ', 'SEN', 139.8]] },
  { id: 'americas-2024-kickoff-k', evento: 'VCT Américas 2024 · Kickoff', metrica: 'k', itens: [['zekken', 'SEN', 373], ['TenZ', 'SEN', 323], ['Zellsis', 'SEN', 292], ['Sacy', 'SEN', 285], ['johnqt', 'SEN', 284]] },
  { id: 'americas-2024-kickoff-a', evento: 'VCT Américas 2024 · Kickoff', metrica: 'a', itens: [['Sacy', 'SEN', 194], ['TenZ', 'SEN', 180], ['Zellsis', 'SEN', 179], ['tuyz', 'LOUD', 128], ['johnqt', 'SEN', 116]] },
  { id: 'americas-2024-kickoff-fk', evento: 'VCT Américas 2024 · Kickoff', metrica: 'fk', itens: [['zekken', 'SEN', 93], ['leaf', 'G2', 59], ['TenZ', 'SEN', 54], ['qck', 'LOUD', 48], ['jzz', 'MIBR', 42]] },
  { id: 'americas-2023-acs', evento: 'VCT Américas 2023 · Liga', metrica: 'acs', itens: [['aspas', 'LOUD', 249], ['zekken', 'SEN', 246], ['leaf', 'C9', 240], ['keznit', 'KRÜ', 231], ['Less', 'LOUD', 229]] },
  { id: 'americas-2023-adr', evento: 'VCT Américas 2023 · Liga', metrica: 'adr', itens: [['zekken', 'SEN', 161.9], ['aspas', 'LOUD', 158.6], ['keznit', 'KRÜ', 154.3], ['leaf', 'C9', 153.4], ['Less', 'LOUD', 152.5]] },
  { id: 'americas-2023-k', evento: 'VCT Américas 2023 · Liga', metrica: 'k', itens: [['s0m', 'NRG', 613], ['Victor', 'NRG', 600], ['aspas', 'LOUD', 585], ['ardiis', 'NRG', 580], ['crashies', 'NRG', 559]] },
  { id: 'americas-2023-a', evento: 'VCT Américas 2023 · Liga', metrica: 'a', itens: [['Ethan', 'EG', 367], ['crashies', 'NRG', 334], ['s0m', 'NRG', 269], ['saadhak', 'LOUD', 265], ['tuyz', 'LOUD', 263]] },
  { id: 'americas-2023-fk', evento: 'VCT Américas 2023 · Liga', metrica: 'fk', itens: [['dgzin', 'FUR', 150], ['ardiis', 'NRG', 145], ['leaf', 'C9', 122], ['Victor', 'NRG', 113], ['aspas', 'LOUD', 106]] },
  { id: 'emea-2026-stage2-acs', evento: 'VCT EMEA 2026 · Stage 2', metrica: 'acs', itens: [['Kachoww', 'FF', 260], ['marteen', 'M8', 254], ['kamo', 'TL', 248], ['kozzy', 'EP', 245], ['LewN', 'KC', 239]] },
  { id: 'emea-2026-stage2-k', evento: 'VCT EMEA 2026 · Stage 2', metrica: 'k', itens: [['kamo', 'TL', 486], ['s0pp', 'FUT', 457], ['yetujey', 'FUT', 409], ['nAts', 'TL', 401], ['xeus', 'FUT', 400]] },
  { id: 'emea-2026-stage1-kd', evento: 'VCT EMEA 2026 · Stage 1', metrica: 'kd', itens: [['Ruxic', 'NAVI', 1.23], ['kaajak', 'FNC', 1.21], ['Sayonara', 'VIT', 1.17], ['Alfajer', 'FNC', 1.16], ['ara', 'GX', 1.12]] },
  { id: 'emea-2026-stage1-k', evento: 'VCT EMEA 2026 · Stage 1', metrica: 'k', itens: [['Wo0t', 'TH', 537], ['RieNs', 'TH', 500], ['benjyfishy', 'TH', 473], ['koshmaras', 'TH', 471], ['Sayonara', 'VIT', 414]] },
  { id: 'emea-2026-kickoff-acs', evento: 'VCT EMEA 2026 · Kickoff', metrica: 'acs', itens: [['marteen', 'M8', 255], ['lovers rock', 'BBL', 246], ['Alfajer', 'FNC', 240], ['hiro', 'NAVI', 238], ['Derke', 'VIT', 236]] },
  { id: 'emea-2026-kickoff-k', evento: 'VCT EMEA 2026 · Kickoff', metrica: 'k', itens: [['Alfajer', 'FNC', 400], ['MiniBoo', 'TL', 386], ['Veqaj', 'FNC', 362], ['nAts', 'TL', 353], ['kaajak', 'FNC', 344]] },
  { id: 'pacifico-2026-stage2-k', evento: 'VCT Pacífico 2026 · Stage 2', metrica: 'k', itens: [['Dambi', 'NS', 523], ['Francis', 'NS', 513], ['PatMen', 'GE', 491], ['UdoTan', 'GE', 483], ['Ivy', 'NS', 477]] },
  { id: 'pacifico-2026-stage1-kd', evento: 'VCT Pacífico 2026 · Stage 1', metrica: 'kd', itens: [['something', 'PRX', 1.4], ['iZu', 'T1', 1.33], ['primmie', 'FS', 1.31], ['Jemkin', 'RRQ', 1.3], ['Jinggg', 'PRX', 1.25]] },
  { id: 'pacifico-2026-stage1-k', evento: 'VCT Pacífico 2026 · Stage 1', metrica: 'k', itens: [['something', 'PRX', 486], ['Jinggg', 'PRX', 471], ['f0rsakeN', 'PRX', 423], ['primmie', 'FS', 408], ['d4v41', 'PRX', 399]] },
  { id: 'pacifico-2026-kickoff-k', evento: 'VCT Pacífico 2026 · Kickoff', metrica: 'k', itens: [['f0rsakeN', 'PRX', 346], ['Jinggg', 'PRX', 319], ['something', 'PRX', 297], ['invy', 'PRX', 295], ['PatMen', 'GE', 293]] },
  { id: 'china-2026-stage2-k', evento: 'VCT China 2026 · Stage 2', metrica: 'k', itens: [['zhe', 'JDG', 578], ['slowly', 'TYL', 568], ['splash', 'TYL', 542], ['deLb', 'TE', 506], ['Yuicaw', 'JDG', 499]] },
  { id: 'china-2026-stage1-k', evento: 'VCT China 2026 · Stage 1', metrica: 'k', itens: [['happywei', 'XLG', 518], ['ZmjjKK', 'EDG', 495], ['Rarga', 'XLG', 491], ['vo0kashu', 'DRG', 470], ['SpiritZ1', 'DRG', 467]] },
  { id: 'china-2026-kickoff-acs', evento: 'VCT China 2026 · Kickoff', metrica: 'acs', itens: [['splash', 'TYL', 253], ['happywei', 'XLG', 237], ['whzy', 'BLG', 236], ['ZmjjKK', 'EDG', 233], ['Rarga', 'XLG', 232]] },
  { id: 'china-2026-kickoff-kd', evento: 'VCT China 2026 · Kickoff', metrica: 'kd', itens: [['happywei', 'XLG', 1.49], ['f4ngeer', 'AG', 1.28], ['vo0kashu', 'DRG', 1.25], ['Rarga', 'XLG', 1.22], ['splash', 'TYL', 1.16]] },
  { id: 'china-2026-kickoff-k', evento: 'VCT China 2026 · Kickoff', metrica: 'k', itens: [['whzy', 'BLG', 357], ['ZmjjKK', 'EDG', 331], ['splash', 'TYL', 307], ['rushia', 'BLG', 306], ['CHICHOO', 'EDG', 292]] },
];

export const top5ById = new Map(top5Rounds.map((r) => [r.id, r]));
