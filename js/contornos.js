// Transforma o mapa de áreas (pixels) em linhas vetoriais suaves.
//
// Cada trecho de fronteira entre duas áreas é traçado UMA vez, de um encontro de
// linhas ("nó") até o outro. As duas áreas vizinhas usam o mesmo trecho, então
// não existem linhas duplas nem frestas, e o desenho fica nítido em qualquer zoom.

const DX = [1, 0, -1, 0]; // direções: leste, sul, oeste, norte
const DY = [0, 1, 0, -1];

// Devolve trechos em arrays planos (baratos de enviar pelo Web Worker):
//   pontos: x,y,x,y...   inicio[i]..inicio[i+1]: pontos do trecho i
//   lados: [área à esquerda, área à direita] de cada trecho (0 = fora da imagem)
//   pontas: [vértice inicial, vértice final] de cada trecho
// `suavizar`: força da suavização; `cantos`: preserva cantos vivos (formas geométricas).
export function tracar(rot, W, H, { suavizar = 16, cantos = false } = {}) {
  // mapa com moldura de zeros, para não testar limites
  const PW = W + 2;
  const P = new Int32Array(PW * (H + 2));
  for (let y = 0; y < H; y++) P.set(rot.subarray(y * W, (y + 1) * W), (y + 1) * PW + 1);

  // para cada vértice da grade, quais das 4 arestas separam áreas diferentes
  const VW = W + 1, VH = H + 1;
  const arestas = new Uint8Array(VW * VH);
  const no = new Uint8Array(VW * VH);
  for (let y = 0; y < VH; y++) for (let x = 0; x < VW; x++) {
    const q = y * PW + x;
    const no_ = P[q], ne = P[q + 1], so = P[q + PW], se = P[q + PW + 1];
    const l = ne !== se, s = so !== se, o = no_ !== so, n = no_ !== ne;
    const v = y * VW + x;
    arestas[v] = l | (s << 1) | (o << 2) | (n << 3);
    if (l + s + o + n > 2) no[v] = 1;
  }
  for (const v of [0, W, H * VW, H * VW + W]) no[v] = 1; // cantos da imagem

  const visto = new Uint8Array(VW * VH);
  const pontos = [], inicio = [0], lados = [], pontas = [];

  const seguir = (v0, d0) => {
    const x0 = v0 % VW, y0 = (v0 - x0) / VW, q = y0 * PW + x0;
    const no_ = P[q], ne = P[q + 1], so = P[q + PW], se = P[q + PW + 1];
    lados.push(...[[ne, se], [se, so], [so, no_], [no_, ne]][d0]);
    const xs = [x0], ys = [y0];
    let x = x0, y = y0, v = v0, d = d0;
    for (;;) {
      visto[v] |= 1 << d;
      x += DX[d]; y += DY[d];
      v = y * VW + x;
      const volta = 1 << ((d + 2) & 3);
      visto[v] |= volta;
      xs.push(x); ys.push(y);
      if (no[v] || v === v0) break;
      d = 31 - Math.clz32(arestas[v] & ~volta);
    }
    pontas.push(v0, v);
    const fechado = v === v0 && !no[v0];
    for (const c of simplificar(...suavizarTrecho(xs, ys, fechado, suavizar, cantos))) pontos.push(c);
    inicio.push(pontos.length / 2);
  };

  for (let v = 0; v < no.length; v++) {
    if (!no[v]) continue;
    for (let d = 0; d < 4; d++) if ((arestas[v] & ~visto[v]) & (1 << d)) seguir(v, d);
  }
  // o que sobrou são voltas fechadas sem nenhum encontro (ex.: um círculo solto)
  for (let v = 0; v < arestas.length; v++) {
    const resto = arestas[v] & ~visto[v];
    if (resto) seguir(v, 31 - Math.clz32(resto));
  }

  return {
    pontos: Float32Array.from(pontos),
    inicio: Int32Array.from(inicio),
    lados: Int32Array.from(lados),
    pontas: Int32Array.from(pontas),
  };
}

// Tira os "degraus" dos pixels. As pontas (e os cantos vivos) ficam presas no lugar.
function suavizarTrecho(xs, ys, fechado, forca, cantos) {
  const n = fechado ? xs.length - 1 : xs.length; // no fechado, o último repete o primeiro
  if (n < 4) return [xs, ys];
  const preso = new Uint8Array(n);
  if (!fechado) preso[0] = preso[n - 1] = 1;
  if (cantos) marcarCantos(xs, ys, n, fechado, preso);

  const filtrar = (orig) => {
    // filtro gaussiano aplicado duas vezes (o segundo devolve o que o primeiro
    // encolheu), para círculos pequenos não ficarem menores
    const a = passarFiltro(Float64Array.from(orig.slice(0, n)), preso, fechado, forca);
    const resto = new Float64Array(n);
    for (let i = 0; i < n; i++) resto[i] = orig[i] - a[i];
    const b = passarFiltro(resto, preso, fechado, forca);
    const r = Array.from(a, (v, i) => v + b[i]);
    if (fechado) r.push(r[0]);
    return r;
  };
  return [filtrar(xs), filtrar(ys)];
}

function passarFiltro(v, preso, fechado, vezes) {
  const n = v.length;
  let a = v, b = new Float64Array(n);
  for (let t = 0; t < vezes; t++) {
    for (let i = 0; i < n; i++) {
      if (preso[i]) { b[i] = a[i]; continue; }
      const ant = i ? a[i - 1] : a[n - 1];
      const prox = i < n - 1 ? a[i + 1] : a[0];
      b[i] = (ant + 2 * a[i] + prox) / 4;
    }
    [a, b] = [b, a];
  }
  return a;
}

// Canto vivo = ponto em que a direção muda bruscamente (e mais que nos vizinhos).
function marcarCantos(xs, ys, n, fechado, preso) {
  const BRACO = 10, MINIMO = 0.9; // pixels de cada lado; radianos (~52°)
  const giro = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const k = fechado ? Math.min(BRACO, n >> 2) : Math.min(BRACO, i, n - 1 - i);
    if (k < 5) continue;
    const a = (i - k + n) % n, b = (i + k) % n;
    const g = Math.atan2(ys[b] - ys[i], xs[b] - xs[i]) - Math.atan2(ys[i] - ys[a], xs[i] - xs[a]);
    giro[i] = Math.abs(Math.atan2(Math.sin(g), Math.cos(g)));
  }
  for (let i = 0; i < n; i++) {
    if (giro[i] < MINIMO) continue;
    let maior = true;
    for (let j = 1; j <= BRACO && maior; j++) {
      const a = fechado ? (i - j + n) % n : Math.max(0, i - j);
      const b = fechado ? (i + j) % n : Math.min(n - 1, i + j);
      if (giro[a] > giro[i] || giro[b] > giro[i] || (a !== i && preso[a] && giro[a])) maior = false;
    }
    if (maior) preso[i] = 1;
  }
}

// Douglas-Peucker: descarta pontos que não mudam a curva (menos trabalho ao desenhar).
function simplificar(xs, ys) {
  const TOLERANCIA = 0.06;
  const n = xs.length;
  const manter = new Uint8Array(n);
  manter[0] = manter[n - 1] = 1;
  const pilha = [0, n - 1];
  while (pilha.length) {
    const b = pilha.pop(), a = pilha.pop();
    if (b - a < 2) continue;
    const dx = xs[b] - xs[a], dy = ys[b] - ys[a], comp = Math.hypot(dx, dy);
    let pior = -1, dist = TOLERANCIA;
    for (let i = a + 1; i < b; i++) {
      const px = xs[i] - xs[a], py = ys[i] - ys[a];
      const d = comp > 1e-6 ? Math.abs(px * dy - py * dx) / comp : Math.hypot(px, py);
      if (d > dist) { dist = d; pior = i; }
    }
    if (pior < 0) continue;
    manter[pior] = 1;
    pilha.push(a, pior, pior, b);
  }
  const r = [];
  for (let i = 0; i < n; i++) if (manter[i]) r.push(xs[i], ys[i]);
  return r;
}

/* ---------------- Uso na tela (Path2D) ---------------- */

// Um Path2D por trecho de linha.
export function linhasDosTrechos({ pontos, inicio }) {
  const linhas = [];
  for (let t = 0; t + 1 < inicio.length; t++) {
    const p = new Path2D();
    for (let i = inicio[t]; i < inicio[t + 1]; i++) {
      if (i === inicio[t]) p.moveTo(pontos[i * 2], pontos[i * 2 + 1]);
      else p.lineTo(pontos[i * 2], pontos[i * 2 + 1]);
    }
    linhas.push(p);
  }
  return linhas;
}

// Um Path2D fechado por área (com os buracos), montado com os mesmos trechos das
// linhas. Preencher com a regra "evenodd".
export function formasDasAreas({ pontos, inicio, lados, pontas }, total) {
  const trechosDe = Array.from({ length: total + 1 }, () => []);
  for (let t = 0; t + 1 < inicio.length; t++) {
    if (lados[t * 2]) trechosDe[lados[t * 2]].push([t, 1]);
    if (lados[t * 2 + 1]) trechosDe[lados[t * 2 + 1]].push([t, -1]);
  }
  return trechosDe.map((trechos) => {
    const forma = new Path2D();
    const saindo = new Map(); // vértice → trechos que saem dele
    for (const tr of trechos) {
      const v = pontas[tr[0] * 2 + (tr[1] > 0 ? 0 : 1)];
      if (!saindo.has(v)) saindo.set(v, []);
      saindo.get(v).push(tr);
    }
    for (const [comeco, lista] of saindo) {
      while (lista.length) {
        let v = comeco, primeiro = true;
        do {
          const prox = saindo.get(v)?.pop();
          if (!prox) break;
          const [t, dir] = prox;
          const a = inicio[t], b = inicio[t + 1];
          for (let j = primeiro ? 0 : 1; j < b - a; j++) {
            const i = dir > 0 ? a + j : b - 1 - j;
            if (primeiro) { forma.moveTo(pontos[i * 2], pontos[i * 2 + 1]); primeiro = false; }
            else forma.lineTo(pontos[i * 2], pontos[i * 2 + 1]);
          }
          v = pontas[t * 2 + (dir > 0 ? 1 : 0)];
        } while (v !== comeco);
        forma.closePath();
      }
    }
    return forma;
  });
}

// Retângulo [x0, y0, x1, y1] de cada trecho, para saber o que está na tela.
export function caixasDosTrechos({ pontos, inicio }) {
  const n = inicio.length - 1;
  const cx = new Float32Array(n * 4);
  for (let t = 0; t < n; t++) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = inicio[t]; i < inicio[t + 1]; i++) {
      const x = pontos[i * 2], y = pontos[i * 2 + 1];
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
    cx.set([x0, y0, x1, y1], t * 4);
  }
  return cx;
}

// Retângulo de cada área (junta os dos trechos que a cercam).
export function caixasDasAreas({ lados }, caixas, total) {
  const cx = new Float32Array((total + 1) * 4);
  for (let r = 0; r <= total; r++) cx.set([Infinity, Infinity, -Infinity, -Infinity], r * 4);
  for (let i = 0; i < lados.length; i++) {
    const t = (i >> 1) * 4, r = lados[i] * 4;
    cx[r] = Math.min(cx[r], caixas[t]);
    cx[r + 1] = Math.min(cx[r + 1], caixas[t + 1]);
    cx[r + 2] = Math.max(cx[r + 2], caixas[t + 2]);
    cx[r + 3] = Math.max(cx[r + 3], caixas[t + 3]);
  }
  return cx;
}
