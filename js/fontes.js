// De onde vêm os desenhos novos:
//  - pinturas famosas em domínio público, baixadas do Wikimedia Commons (rápido, alta resolução)
//  - mandalas coloridas geradas aqui mesmo no navegador (instantâneo, offline, sem limite)

import { analisar } from './analise.js';
import { linhasDosTrechos } from './contornos.js';
import { criarMandala, pintarMandala } from './mandala.js';

const TAM = 1400; // lado maior guardado (mesmo tamanho de trabalho do jogo)
const TAM_HD = 3200; // lado maior da versão em alta resolução (baixada ao abrir o desenho)

/* ---------------- Pinturas (Wikimedia Commons) ---------------- */

const API = 'https://commons.wikimedia.org/w/api.php';

export async function baixarPintura(arquivo) {
  const { url } = await infoPintura(arquivo, 1920);
  return reduzir(await buscar(url).then((r) => r.blob()), TAM, 'image/jpeg', 0.9);
}

// Versão em alta resolução, para o zoom. Devolve null se o original não for
// maior do que a versão normal (aí não há o que ganhar).
export async function baixarPinturaHD(arquivo) {
  const { url, largura, altura } = await infoPintura(arquivo, 3840);
  if (Math.max(largura, altura) < TAM * 1.2) return null;
  return reduzir(await buscar(url).then((r) => r.blob()), TAM_HD, 'image/webp', 0.88);
}

// Pede ao Commons o endereço da imagem numa largura padrão (nunca maior que a original).
async function infoPintura(arquivo, larguraDesejada) {
  const q = new URLSearchParams({
    action: 'query', format: 'json', origin: '*', prop: 'imageinfo',
    titles: `File:${arquivo}`, iiprop: 'url|size', iiurlwidth: String(larguraDesejada),
  });
  const info = await buscar(`${API}?${q}`).then((r) => r.json());
  const ii = Object.values(info.query.pages)[0]?.imageinfo?.[0];
  if (!ii) throw new Error(`pintura não encontrada: ${arquivo}`);
  const url = ii.width <= larguraDesejada && /\.(jpe?g|png)$/i.test(arquivo) ? ii.url : ii.thumburl || ii.url;
  return { url, largura: ii.width, altura: ii.height };
}

// fetch com nova tentativa se o servidor pedir calma (429/503)
async function buscar(url, tentativas = 3) {
  const r = await fetch(url);
  if ((r.status === 429 || r.status === 503) && tentativas > 0) {
    await new Promise((ok) => setTimeout(ok, 4000));
    return buscar(url, tentativas - 1);
  }
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r;
}

async function reduzir(blob, lado, type, quality) {
  const bmp = await createImageBitmap(blob);
  const esc = Math.min(1, lado / Math.max(bmp.width, bmp.height));
  const c = new OffscreenCanvas(Math.round(bmp.width * esc), Math.round(bmp.height * esc));
  const ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return c.convertToBlob({ type, quality });
}

/* ---------------- Mandalas ---------------- */

// Retorna { blob, titulo, cores }. A mesma semente sempre gera a mesma mandala.
export async function gerarMandala(semente) {
  const m = criarMandala(semente);
  const c = new OffscreenCanvas(TAM, TAM);
  pintarMandala(c.getContext('2d'), m, TAM);
  const blob = await c.convertToBlob({ type: 'image/webp', quality: 0.95 });
  return { blob, titulo: m.titulo, cores: m.cores };
}

/* ---------------- Miniatura sem cor ---------------- */

// Miniatura "sem cor" (só as linhas), com a mesma divisão usada no jogo.
export async function gerarContorno(rec) {
  const { W, H, trechos } = await analisar(rec);
  return desenharContorno(W, H, trechos);
}

export async function desenharContorno(W, H, trechos) {
  const esc = 400 / Math.max(W, H);
  const c = new OffscreenCanvas(Math.round(W * esc), Math.round(H * esc));
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.scale(esc, esc);
  ctx.lineWidth = 0.9 / esc;
  ctx.strokeStyle = '#444';
  for (const l of linhasDosTrechos(trechos)) ctx.stroke(l);
  return c.convertToBlob({ type: 'image/webp', quality: 0.85 });
}
