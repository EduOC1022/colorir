// Prepara um desenho para o jogo: lê a imagem (ou as formas da mandala), divide em
// áreas e traça as linhas no Web Worker. Usado pelo jogo e pelas miniaturas.

import { codigo } from './numeros-gerador.js';
import { criarMandala, pintarMandala, pintarMapa } from './mandala.js';

const TAM = 1400; // lado maior de trabalho das imagens (não mude: o progresso salvo depende dele)
const TAM_MAPA = 2000; // lado do mapa de áreas das mandalas

// `rec`: { imagem: Blob, origem, semente, cores, minimo, seg }
// Devolve { W, H, rot, total, corDaRegiao, rotulos, paleta, trechos, base, pintar }:
//   base   = imagem colorida em resolução normal (ImageBitmap), ou null
//   pintar = função que desenha o colorido como vetor (só mandalas), ou null
export async function analisar(rec) {
  const mandala = rec.origem === 'mandala' ? criarMandala(rec.semente) : null;
  const pintar = mandala ? (ctx, W) => pintarMandala(ctx, mandala, W) : null;

  if (mandala && rec.seg === 2) {
    const W = TAM_MAPA, H = TAM_MAPA;
    const ctx = new OffscreenCanvas(W, H).getContext('2d', { willReadFrequently: true });
    pintarMapa(ctx, mandala, W, (i) => `#${codigo(i).toString(16).padStart(6, '0')}`);
    const nomes = [mandala.fundo, ...mandala.formas.map((f) => f.cor)];
    const cores = [...new Set(nomes)];
    const formas = { corDaForma: nomes.map((n) => cores.indexOf(n)), paleta: emRGB(cores) };
    const px = ctx.getImageData(0, 0, W, H).data;
    return { W, H, base: null, pintar, ...(await noWorker({ px, W, H, formas })) };
  }

  const img = new Image();
  img.decoding = 'async';
  img.src = URL.createObjectURL(rec.imagem);
  try {
    await img.decode();
    const w0 = img.naturalWidth || TAM, h0 = img.naturalHeight || TAM;
    const esc = TAM / Math.max(w0, h0);
    const W = Math.round(w0 * esc), H = Math.round(h0 * esc);
    const tmp = new OffscreenCanvas(W, H);
    const t = tmp.getContext('2d', { willReadFrequently: true });
    t.fillStyle = '#fff';
    t.fillRect(0, 0, W, H);
    t.imageSmoothingQuality = 'high';
    t.drawImage(img, 0, 0, W, H);
    const px = t.getImageData(0, 0, W, H).data;
    const base = pintar ? null : await createImageBitmap(tmp);
    const dados = await noWorker({ px, W, H, cores: rec.cores, minimo: rec.minimo, versao: rec.seg || 1 });
    return { W, H, base, pintar, ...dados };
  } finally {
    URL.revokeObjectURL(img.src);
  }
}

function noWorker(pedido) {
  return new Promise((ok, falha) => {
    const w = new Worker(new URL('./numeros-worker.js', import.meta.url), { type: 'module' });
    w.onmessage = (e) => { ok(e.data); w.terminate(); };
    w.onerror = (e) => { falha(new Error(e.message || 'falha ao dividir o desenho')); w.terminate(); };
    w.postMessage(pedido, [pedido.px.buffer]);
  });
}

// Converte cores CSS (hsl) em [r, g, b].
function emRGB(cores) {
  const ctx = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true });
  return cores.map((c) => {
    ctx.fillStyle = c;
    ctx.fillRect(0, 0, 1, 1);
    return [...ctx.getImageData(0, 0, 1, 1).data.slice(0, 3)];
  });
}
