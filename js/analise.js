// Prepara um desenho para o jogo: lê a imagem (ou as formas da mandala), divide em
// áreas e traça as linhas no Web Worker. Usado pelo jogo e pelas miniaturas.

import { LADO, lerMandala, desenharArte } from './mandala.js';

const TAM = 1400; // lado maior de trabalho das imagens (não mude: o progresso salvo depende dele)
const TAM_MANDALA = 2400; // lado do mapa de áreas das mandalas

// `rec`: { imagem: Blob, origem, cores, minimo, seg }
// Devolve { W, H, rot, total, corDaRegiao, rotulos, paleta, trechos, base, arte }:
//   base = imagem colorida em resolução normal (ImageBitmap), ou null nas mandalas
//   arte = formas vetoriais da mandala (traço original), ou null nas imagens
export async function analisar(rec) {
  if (rec.origem === 'livro') {
    const W = TAM_MANDALA, H = TAM_MANDALA;
    const { paleta, areas, formas } = lerMandala(await rec.imagem.text());
    const ctx = new OffscreenCanvas(W, H).getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, W, H);
    desenharArte(ctx, formas, W);
    const px = ctx.getImageData(0, 0, W, H).data;
    const e = W / LADO;
    const noMapa = areas.map(([x, y, raio, cor]) => [x * e, y * e, raio * e, cor]);
    return { W, H, base: null, arte: formas, ...(await noWorker({ px, W, H, areas: noMapa, paleta })) };
  }

  // mandala gerada por versões antigas (favorita): usa o código congelado
  if (rec.origem === 'mandala' && rec.seg === 2) {
    const { analisarMandalaAntiga } = await import('./legado/analise.js');
    return analisarMandalaAntiga(rec.semente);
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
    const base = await createImageBitmap(tmp);
    const dados = await noWorker({ px, W, H, cores: rec.cores, minimo: rec.minimo, versao: rec.seg || 1 });
    return { W, H, base, arte: null, ...dados };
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
