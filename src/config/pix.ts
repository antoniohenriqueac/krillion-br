/**
 * Apoio ao projeto via Pix.
 *
 * ATENÇÃO: a string Pix copia-e-cola abaixo é o "BR Code" completo e termina com um CRC16
 * (os 4 caracteres depois de "6304"). Mudar QUALQUER caractere invalida o código — os bancos
 * recusam. Se precisar trocá-la, cole a string nova inteira, gerada pelo app do banco.
 * O teste em tests/pix.test.ts confere o CRC.
 */
export const PIX_COPIA_E_COLA =
  '00020126580014BR.GOV.BCB.PIX0136297de73f-a0c4-4a24-adb5-4bc7dc64a7765204000053039865802BR5925Antonio Henrique Alves Ca6009SAO PAULO62140510O6YVNaGbMr63047377';

/** Link de cobrança do Nubank (abre o app/site do Nubank para pagar). */
export const NUBANK_PIX_URL = 'https://nubank.com.br/cobrar/5hux2/6b1370d4-cc37-426d-ad43-7bf454befd76';

/** CRC16/CCITT-FALSE (polinômio 0x1021, valor inicial 0xFFFF), usado pelo padrão EMV/BR Code do Pix. */
export function crc16Pix(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/** O CRC no fim do código (campo 63, tamanho 04) bate com o calculado sobre todo o resto? */
export function pixCrcValido(code: string): boolean {
  const m = /^(.*6304)([0-9A-F]{4})$/.exec(code);
  return !!m && crc16Pix(m[1]) === m[2];
}
