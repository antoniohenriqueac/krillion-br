import { NUBANK_PIX_URL, PIX_COPIA_E_COLA } from '../config/pix';
import { esc } from './html';

/** Botão "Apoie o projeto" usado no topo e no rodapé. */
export const APOIE_HREF = '#/apoie';

/** Copia o texto para a área de transferência (com fallback para navegadores sem Clipboard API). */
async function copiar(text: string, fallbackEl: HTMLTextAreaElement): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      fallbackEl.focus();
      fallbackEl.select();
      return document.execCommand('copy');
    } catch {
      return false;
    }
  }
}

/** Tela "Apoie o projeto": QR Code Pix, copia-e-cola e link do Nubank. Retorna a função de limpeza. */
export function mountApoie(main: HTMLElement): () => void {
  main.innerHTML = `<section class="card apoie" aria-labelledby="apoie-titulo">
    <p class="eyebrow">Apoie o projeto</p>
    <h1 id="apoie-titulo">Curtiu? Paga um café ☕</h1>
    <p class="lead">O Trivia VLR é grátis e sem anúncios. Se você curte, um Pix de qualquer valor ajuda a manter o
      servidor e criar jogos novos.</p>
    <div class="apoie-grid">
      <figure class="apoie-qr">
        <div class="apoie-qr-box" data-qr role="img" aria-label="QR Code do Pix para apoiar o Trivia VLR">
          <span class="apoie-qr-loading">Gerando QR Code…</span>
        </div>
        <figcaption>Abra o app do seu banco, escolha <b>Pix › Ler QR Code</b> e digite o valor que quiser.</figcaption>
      </figure>
      <div class="apoie-acoes">
        <label class="apoie-label" for="apoie-codigo">Pix copia e cola</label>
        <textarea id="apoie-codigo" class="apoie-codigo" readonly rows="5" spellcheck="false">${esc(PIX_COPIA_E_COLA)}</textarea>
        <button type="button" class="btn primary big apoie-copiar" data-act="copiar">
          <span aria-hidden="true">📋</span> <span data-label>Copiar código Pix</span>
        </button>
        <p class="apoie-status" role="status" aria-live="polite"></p>
        <a class="btn big apoie-nubank" href="${esc(NUBANK_PIX_URL)}" target="_blank" rel="noopener noreferrer">
          Pagar pelo Nubank <span aria-hidden="true">↗</span><span class="sr-only"> (abre em nova aba)</span>
        </a>
        <p class="fine">O valor é aberto: você escolhe quanto quer mandar. Valeu demais pelo apoio! 💙</p>
      </div>
    </div>
  </section>`;

  let alive = true;
  let timer = 0;
  const qrBox = main.querySelector<HTMLElement>('[data-qr]')!;
  // A lib de QR Code só é baixada quando alguém abre esta tela.
  import('qrcode')
    .then((QR) =>
      QR.toString(PIX_COPIA_E_COLA, {
        type: 'svg',
        errorCorrectionLevel: 'M',
        margin: 2,
        color: { dark: '#000000', light: '#ffffff' },
      }),
    )
    .then((svg) => {
      if (alive) qrBox.innerHTML = svg.replace('<svg ', '<svg aria-hidden="true" focusable="false" ');
    })
    .catch(() => {
      if (alive) qrBox.innerHTML = '<span class="apoie-qr-loading">Não deu para gerar o QR Code. Use o código copia e cola.</span>';
    });

  const btn = main.querySelector<HTMLButtonElement>('[data-act="copiar"]')!;
  const label = btn.querySelector<HTMLElement>('[data-label]')!;
  const status = main.querySelector<HTMLElement>('.apoie-status')!;
  const area = main.querySelector<HTMLTextAreaElement>('#apoie-codigo')!;
  btn.addEventListener('click', async () => {
    const ok = await copiar(PIX_COPIA_E_COLA, area);
    if (!alive) return;
    window.clearTimeout(timer);
    if (ok) {
      label.textContent = 'Copiado!';
      btn.classList.add('copiado');
      status.textContent = 'Código Pix copiado! Cole no app do seu banco, em Pix › Copia e cola.';
      timer = window.setTimeout(() => {
        label.textContent = 'Copiar código Pix';
        btn.classList.remove('copiado');
      }, 2500);
    } else {
      area.focus();
      area.select();
      status.textContent = 'Não deu para copiar automaticamente — o código está selecionado acima, copie manualmente.';
    }
  });

  return () => {
    alive = false;
    window.clearTimeout(timer);
  };
}
