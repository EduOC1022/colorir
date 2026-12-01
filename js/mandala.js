// Mandalas do livro "Mandala Coloring Pages for Adults" (Peaksel, CC BY-SA 4.0).
// Cada SVG em mandalas/ traz a arte original (formas pretas e brancas, na ordem de
// pintura) e, em <metadata>, as cores e áreas criadas para o Colorir.
// Os arquivos são gerados por ferramentas/mandalas-*.

export const LADO = 4000; // tamanho do quadro no SVG

// Crédito exigido pela licença. Não remova: aparece na galeria e na imagem baixada
// (no jogo, fica na etiqueta #credito do index.html, com os links).
export const CREDITO = {
  curto: 'Peaksel · CC BY-SA 4.0',
  linhas: ['Mandala: Peaksel · Wikimedia Commons', 'CC BY-SA 4.0 · cores adicionadas'],
};

export const MANDALAS = Array.from({ length: 30 }, (_, i) => ({
  arquivo: `mandala-${String(i + 1).padStart(2, '0')}.svg`,
  titulo: `Mandala ${i + 1}`,
}));

export async function baixarMandala(arquivo) {
  const r = await fetch(`mandalas/${arquivo}`);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.blob();
}

// Lê o SVG: { paleta, areas: [[x, y, raio, cor]], formas: [{ forma, branca, regra, caixa }] }
export function lerMandala(svg) {
  const { paleta, areas } = JSON.parse(svg.match(/<metadata>(.*?)<\/metadata>/s)[1]);
  const formas = [...svg.matchAll(/<path([^>]*?) d="([^"]+)"\/>/g)].map(([, atributos, d]) => ({
    forma: new Path2D(d),
    branca: atributos.includes('#fff'),
    regra: atributos.includes('evenodd') ? 'evenodd' : 'nonzero',
    caixa: caixaDe(d),
  }));
  return { paleta, areas, formas };
}

// Retângulo que contém a forma (os pontos de controle sempre a cercam).
function caixaDe(d) {
  const n = d.match(/-?\d+/g);
  const c = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < n.length; i += 2) {
    const x = +n[i], y = +n[i + 1];
    c[0] = Math.min(c[0], x); c[1] = Math.min(c[1], y);
    c[2] = Math.max(c[2], x); c[3] = Math.max(c[3], y);
  }
  return c;
}

// Desenha a arte em preto e branco num quadro de `lado` unidades, a partir da origem.
// `visivel` = [x0, y0, x1, y1], nas mesmas unidades: o que está fora é pulado.
export function desenharArte(ctx, formas, lado, visivel = [0, 0, lado, lado]) {
  const e = lado / LADO;
  const [x0, y0, x1, y1] = visivel.map((v) => v / e);
  ctx.save();
  ctx.scale(e, e);
  for (const { forma, branca, regra, caixa: c } of formas) {
    if (c[0] > x1 || c[2] < x0 || c[1] > y1 || c[3] < y0) continue;
    ctx.fillStyle = branca ? '#fff' : '#000';
    ctx.fill(forma, regra);
  }
  ctx.restore();
}

// Escreve a fonte no canto inferior direito (só na imagem baixada).
export function escreverCredito(ctx, lado) {
  const corpo = lado * 0.0175;
  ctx.save();
  ctx.font = `500 ${corpo}px system-ui, sans-serif`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#444';
  CREDITO.linhas.forEach((linha, i) => {
    ctx.fillText(linha, lado * 0.988, lado * 0.988 - (CREDITO.linhas.length - 1 - i) * corpo * 1.25);
  });
  ctx.restore();
}
