// CONGELADO: ver LEIA-ME.md nesta pasta.
// Abre as mandalas geradas pelo app (antes da 1.0.0) com a divisão em áreas original.
import { codigo } from './numeros-gerador.js';
import { criarMandala, pintarMandala, pintarMapa } from './mandala.js';

const TAM_MAPA = 2000; // não mude: o progresso salvo depende dele
const TAM_IMAGEM = 2800;

export async function analisarMandalaAntiga(semente) {
  const mandala = criarMandala(semente);
  const W = TAM_MAPA, H = TAM_MAPA;
  const ctx = new OffscreenCanvas(W, H).getContext('2d', { willReadFrequently: true });
  pintarMapa(ctx, mandala, W, (i) => `#${codigo(i).toString(16).padStart(6, '0')}`);
  const nomes = [mandala.fundo, ...mandala.formas.map((f) => f.cor)];
  const cores = [...new Set(nomes)];
  const formas = { corDaForma: nomes.map((n) => cores.indexOf(n)), paleta: emRGB(cores) };
  const px = ctx.getImageData(0, 0, W, H).data;
  const dados = await new Promise((ok, falha) => {
    const w = new Worker(new URL('./numeros-worker.js', import.meta.url), { type: 'module' });
    w.onmessage = (e) => { ok(e.data); w.terminate(); };
    w.onerror = (e) => { falha(new Error(e.message || 'falha ao dividir a mandala')); w.terminate(); };
    w.postMessage({ px, W, H, formas }, [px.buffer]);
  });
  const imagem = new OffscreenCanvas(TAM_IMAGEM, TAM_IMAGEM);
  pintarMandala(imagem.getContext('2d'), mandala, TAM_IMAGEM);
  return { W, H, base: await createImageBitmap(imagem), arte: null, ...dados };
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
