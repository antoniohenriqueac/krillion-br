import { describe, expect, it } from 'vitest';
import { NUBANK_PIX_URL, PIX_COPIA_E_COLA, crc16Pix, pixCrcValido } from '../src/config/pix';

/** Lê os campos TLV (id de 2 dígitos + tamanho de 2 dígitos + valor) do BR Code. */
function tlv(s: string): Map<string, string> {
  const out = new Map<string, string>();
  let i = 0;
  while (i < s.length) {
    const id = s.slice(i, i + 2);
    const len = Number(s.slice(i + 2, i + 4));
    expect(Number.isInteger(len), `tamanho do campo ${id}`).toBe(true);
    out.set(id, s.slice(i + 4, i + 4 + len));
    i += 4 + len;
  }
  expect(i).toBe(s.length);
  return out;
}

describe('Pix copia-e-cola (Apoie o projeto)', () => {
  it('o CRC16 no fim do código é válido', () => {
    const idx = PIX_COPIA_E_COLA.lastIndexOf('6304');
    expect(idx).toBe(PIX_COPIA_E_COLA.length - 8);
    const crc = PIX_COPIA_E_COLA.slice(idx + 4);
    expect(crc).toMatch(/^[0-9A-F]{4}$/);
    expect(crc16Pix(PIX_COPIA_E_COLA.slice(0, idx + 4))).toBe(crc);
    expect(pixCrcValido(PIX_COPIA_E_COLA)).toBe(true);
  });

  it('detecta um código alterado', () => {
    expect(pixCrcValido(PIX_COPIA_E_COLA.replace('SAO PAULO', 'SAO PAULA'))).toBe(false);
    expect(pixCrcValido(PIX_COPIA_E_COLA.slice(0, -1) + '8')).toBe(false);
    // Vetor de referência do CRC-16/CCITT-FALSE.
    expect(crc16Pix('123456789')).toBe('29B1');
  });

  it('a estrutura TLV é íntegra e o valor é aberto', () => {
    const f = tlv(PIX_COPIA_E_COLA);
    expect(f.get('00')).toBe('01');
    expect(f.get('26')).toContain('BR.GOV.BCB.PIX');
    expect(f.get('53')).toBe('986'); // BRL
    expect(f.get('58')).toBe('BR');
    expect(f.has('54')).toBe(false); // sem valor fixo: o apoiador escolhe
  });

  it('o link do Nubank é https', () => {
    expect(NUBANK_PIX_URL).toMatch(/^https:\/\/nubank\.com\.br\/cobrar\//);
  });
});
