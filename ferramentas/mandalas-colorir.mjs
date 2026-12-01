// Colore as mandalas extraídas do PDF e grava um SVG por mandala.
//
//   node ferramentas/mandalas-colorir.mjs <pasta com NN.json e NN.pgm> <pasta de saída>
//
// Para cada mandala: acha as áreas brancas, agrupa as equivalentes pela simetria
// (mesma distância do centro e mesmo tamanho) e dá uma cor a cada grupo, evitando
// repetir cor entre vizinhos. Determinístico.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { gerarDeAreas } from '../js/numeros-gerador.js';

const [entrada, saida] = process.argv.slice(2);
const LADO = 4000; // unidades do SVG
const RAIO_MIN = 5; // raio mínimo (px, no mapa de 2400) para uma área poder ser tocada

// cada paleta: fundo claro + 9 cores que combinam
const PALETAS = [
  ['#fdf3e7', '#7b2d43', '#c8445c', '#ee7b6a', '#f6b26b', '#fbe08d', '#8cc5a2', '#2f8f83', '#235789', '#b9a6d9'],
  ['#eef6fb', '#16425b', '#2f6690', '#3a9bc1', '#81d0dc', '#c5ecdf', '#f9d976', '#f39c6b', '#d95d72', '#8d5a97'],
  ['#f6f0fa', '#4a2c6f', '#7b4bab', '#b57edc', '#e3b5ea', '#f78fb3', '#e6547f', '#ffc168', '#6bbfb4', '#3867a8'],
  ['#f2f8ec', '#24543a', '#418a50', '#86bb5c', '#cfe08a', '#fbe68a', '#f3a64f', '#d8654f', '#92435b', '#6fb3c4'],
  ['#fff1f0', '#6d213c', '#b83260', '#ea6287', '#f9a8b4', '#ffd7a8', '#f7b23b', '#7dbf9e', '#2b8a97', '#544d8f'],
  ['#fdf6e3', '#5c3a21', '#a3592b', '#da8438', '#f3bb57', '#f8e3a1', '#a8c686', '#4f9271', '#2c6e7f', '#b94e48'],
];

const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const lum = ([r, g, b]) => 0.299 * r + 0.587 * g + 0.114 * b;

for (const arq of readdirSync(entrada).filter((f) => /^\d+\.pgm$/.test(f)).sort()) {
  const num = arq.slice(0, 2);
  const { W, H, cinza } = lerPGM(`${entrada}/${arq}`);
  const N = W * H, esc = LADO / W;

  // 1. áreas brancas e o ponto mais "fundo" de cada uma
  const comp = new Int32Array(N), pilha = [], tam = [0], dist = [0];
  for (let s = 0; s < N; s++) {
    if (comp[s] || cinza[s] < 128) continue;
    const r = tam.length;
    let n = 0, soma = 0;
    comp[s] = r; pilha.push(s);
    while (pilha.length) {
      const p = pilha.pop(), x = p % W, y = (p - x) / W;
      n++; soma += Math.hypot(x - W / 2, y - H / 2);
      for (const q of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p - W, p + W]) {
        if (q >= 0 && q < N && !comp[q] && cinza[q] >= 128) { comp[q] = r; pilha.push(q); }
      }
    }
    tam.push(n); dist.push(soma / n);
  }
  const d = new Float32Array(N);
  for (let p = 0; p < N; p++) d[p] = comp[p] ? 1e9 : 0;
  const passe = (de, ate, passo, viz) => {
    for (let y = de; y !== ate; y += passo) for (let x = passo > 0 ? 0 : W - 1; x >= 0 && x < W; x += passo) {
      const p = y * W + x;
      if (!d[p]) continue;
      for (const [dx, dy, c] of viz) {
        const a = x + dx, b = y + dy;
        const v = a < 0 || b < 0 || a >= W || b >= H ? 0 : d[b * W + a];
        if (v + c < d[p]) d[p] = v + c;
      }
    }
  };
  passe(0, H, 1, [[-1, 0, 1], [0, -1, 1], [-1, -1, 1.414], [1, -1, 1.414]]);
  passe(H - 1, -1, -1, [[1, 0, 1], [0, 1, 1], [1, 1, 1.414], [-1, 1, 1.414]]);
  const raio = new Float32Array(tam.length), ponto = new Int32Array(tam.length);
  const fundoComp = comp[0];
  for (let p = 0; p < N; p++) {
    const r = comp[p];
    if (r === fundoComp && Math.floor(p / W) > H / 3) continue; // o número do fundo fica no alto
    if (r && d[p] > raio[r]) { raio[r] = d[p]; ponto[r] = p; }
  }
  const areas = [];
  for (let r = 1; r < tam.length; r++) {
    if (raio[r] < RAIO_MIN) continue;
    const x = ponto[r] % W, y = Math.floor(ponto[r] / W);
    areas.push({ x: x + 0.5, y: y + 0.5, raio: raio[r], tam: tam[r], dist: dist[r], fundo: r === fundoComp });
  }

  // 2. vizinhança (fronteira sob o traço), com a mesma divisão usada no jogo
  const px = new Uint8ClampedArray(N * 4);
  for (let p = 0; p < N; p++) px[p * 4] = cinza[p];
  const { rot } = gerarDeAreas(px, W, H, areas.map((a) => [a.x, a.y, a.raio, 0]), []);

  // 3. grupos: áreas equivalentes pela simetria (mesma distância do centro e tamanho) e
  // faixas de pedacinhos parecidos lado a lado (cada faixa fica de uma cor só)
  const pai = areas.map((_, i) => i);
  const raiz = (i) => { while (pai[i] !== i) i = pai[i] = pai[pai[i]]; return i; };
  const parecidas = (a, b, dDist, dTam) => !a.fundo && !b.fundo &&
    Math.abs(a.dist - b.dist) < W * dDist && Math.abs(Math.log(a.tam / b.tam)) < dTam;
  const referencias = [];
  for (const [i, a] of areas.entries()) {
    const j = referencias.find((j) => parecidas(areas[j], a, 0.005, 0.13));
    if (j === undefined) referencias.push(i);
    else pai[i] = j;
  }
  const PEQUENA = N * 0.0006;
  const unirFaixa = (a, b) => {
    if (!a || !b || a === b) return;
    const A = areas[a - 1], B = areas[b - 1];
    if (A.tam < PEQUENA && B.tam < PEQUENA && parecidas(A, B, 0.006, 0.45)) pai[raiz(a - 1)] = raiz(b - 1);
  };
  for (let p = 0; p < N; p++) {
    if (p % W < W - 1) unirFaixa(rot[p], rot[p + 1]);
    if (p < N - W) unirFaixa(rot[p], rot[p + W]);
  }
  const grupos = [], grupoDe = new Map();
  for (const [i, a] of areas.entries()) {
    const r = raiz(i);
    if (!grupoDe.has(r)) {
      grupoDe.set(r, grupos.length);
      grupos.push({ fundo: a.fundo, total: 0, viz: new Map() });
    }
    a.g = grupoDe.get(r);
    grupos[a.g].total += a.tam;
  }
  const ligar = (a, b) => {
    if (!a || !b || a === b) return;
    const ga = areas[a - 1].g, gb = areas[b - 1].g;
    if (ga === gb) return;
    grupos[ga].viz.set(gb, (grupos[ga].viz.get(gb) || 0) + 1);
    grupos[gb].viz.set(ga, (grupos[gb].viz.get(ga) || 0) + 1);
  };
  for (let p = 0; p < N; p++) {
    if (p % W < W - 1) ligar(rot[p], rot[p + 1]);
    if (p < N - W) ligar(rot[p], rot[p + W]);
  }

  // 4. cores: dos grupos maiores para os menores
  const paleta = PALETAS[(Number(num) - 1) % PALETAS.length].map(hex);
  const uso = new Float64Array(paleta.length);
  const contraste = (a, b) => Math.hypot(...paleta[a].map((v, i) => v - paleta[b][i]));
  for (const g of grupos) if (g.fundo) g.cor = 0;
  const totalPintado = grupos.reduce((s, g) => s + (g.fundo ? 0 : g.total), 0);
  for (const g of grupos.filter((g) => !g.fundo).sort((a, b) => b.total - a.total)) {
    let melhor = 1, custoMin = Infinity;
    const fronteira = [...g.viz.values()].reduce((s, v) => s + v, 0) || 1;
    for (let c = 1; c < paleta.length; c++) {
      let custo = (uso[c] / totalPintado) * 4 + (((c * 7 + Number(num) * 3) % 9) / 9) * 0.1;
      for (const [v, peso] of g.viz) {
        const cv = grupos[v].cor;
        if (cv === undefined) continue;
        custo += (peso / fronteira) * (cv === c ? 6 : 60 / (contraste(cv, c) + 20));
      }
      // áreas grandes ficam melhor em tons médios e claros
      custo += (g.total / totalPintado) * (lum(paleta[c]) < 90 ? 3 : 0);
      if (custo < custoMin) { custoMin = custo; melhor = c; }
    }
    g.cor = melhor;
    uso[melhor] += g.total;
  }

  // 5. numera da mais escura para a mais clara e grava
  const usadas = [...new Set(grupos.map((g) => g.cor))].sort((a, b) => lum(paleta[a]) - lum(paleta[b]));
  const dados = {
    paleta: usadas.map((c) => paleta[c]),
    areas: areas.map((a) => [a.x * esc, a.y * esc, a.raio * esc].map((v) => Math.round(v)).concat(usadas.indexOf(grupos[a.g].cor))),
  };
  const formas = JSON.parse(readFileSync(`${entrada}/${num}.json`, 'utf8'));
  // o original é feito de formas pretas com formas brancas por cima, nesta ordem
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<!-- Mandala ${Number(num)} de 30, de "Mandala Coloring Pages for Adults - Printable Coloring Book".
     Autoria: Peaksel (2016). Licença: CC BY-SA 4.0 - https://creativecommons.org/licenses/by-sa/4.0/
     Fonte: https://commons.wikimedia.org/wiki/File:Mandala_Coloring_Pages_for_Adults_-_Printable_Coloring_Book.pdf
     Alterações: página extraída do PDF, reenquadrada, dividida em áreas e colorida para o Colorir. -->
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${LADO} ${LADO}" width="1400" height="1400">
<metadata>${JSON.stringify(dados)}</metadata>
<rect width="${LADO}" height="${LADO}" fill="#fff"/>
${formas.map((f) => `<path${f.preto ? '' : ' fill="#fff"'}${f.par ? ' fill-rule="evenodd"' : ''} d="${f.d}"/>`).join('\n')}
</svg>
`;
  writeFileSync(`${saida}/mandala-${num}.svg`, svg);
  const iguais = grupos.reduce((s, g) => s + [...g.viz].reduce((t, [v, peso]) => t + (grupos[v].cor === g.cor ? peso : 0), 0), 0);
  const todas = grupos.reduce((s, g) => s + [...g.viz.values()].reduce((t, v) => t + v, 0), 0);
  console.log(`${num}: ${areas.length} áreas, ${grupos.length} grupos, ${usadas.length} cores, fronteira de mesma cor ${(100 * iguais / todas).toFixed(1)}%, descartadas ${tam.length - 1 - areas.length}, ${Math.round(svg.length / 1024)} KB`);
}

function lerPGM(arquivo) {
  const b = readFileSync(arquivo);
  const campos = [];
  let i = 0;
  while (campos.length < 4) {
    while (b[i] <= 32) i++;
    if (b[i] === 35) { while (b[i] !== 10) i++; continue; } // comentário
    let t = '';
    while (b[i] > 32) t += String.fromCharCode(b[i++]);
    campos.push(t);
  }
  return { W: +campos[1], H: +campos[2], cinza: b.subarray(i + 1) };
}
