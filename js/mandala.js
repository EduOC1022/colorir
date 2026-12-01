// Mandalas geradas no app: uma lista de formas vetoriais, nítidas em qualquer tamanho.
// A mesma semente sempre gera a mesma mandala (não mude a ordem dos sorteios).

export const LADO = 1400; // as formas são descritas num quadrado deste tamanho

const NOMES_COR = [
  [15, 'Vermelha'], [35, 'Coral'], [50, 'Laranja'], [65, 'Âmbar'], [80, 'Dourada'], [100, 'Limão'],
  [140, 'Verde'], [165, 'Esmeralda'], [185, 'Turquesa'], [205, 'Celeste'], [230, 'Azul'],
  [255, 'Índigo'], [275, 'Violeta'], [300, 'Roxa'], [325, 'Magenta'], [345, 'Rosa'], [361, 'Vermelha'],
];
const nomeDaCor = (h) => NOMES_COR.find(([lim]) => h < lim)[1];

function aleatorioCom(semente) {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function criarPaleta(rnd) {
  const h = Math.floor(rnd() * 360);
  const esquemas = [
    { nome: 'Serena', matizes: [h, h + 25, h - 25, h + 50] },
    { nome: 'Vibrante', matizes: [h, h + 180, h + 20, h + 200] },
    { nome: 'Festiva', matizes: [h, h + 120, h + 240, h + 60] },
    { nome: 'Tropical', matizes: [h, h + 150, h + 210, h + 30] },
  ];
  const esq = esquemas[Math.floor(rnd() * esquemas.length)];
  const escura = rnd() < 0.35;
  const cores = [];
  for (const m of esq.matizes) {
    const mm = ((m % 360) + 360) % 360;
    cores.push(`hsl(${mm} ${60 + rnd() * 25}% ${escura ? 45 + rnd() * 15 : 40 + rnd() * 12}%)`);
    cores.push(`hsl(${mm} ${55 + rnd() * 30}% ${escura ? 65 + rnd() * 12 : 65 + rnd() * 15}%)`);
  }
  // embaralha mantendo pares claros/escuros espalhados
  for (let i = cores.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [cores[i], cores[j]] = [cores[j], cores[i]];
  }
  return {
    nome: `Mandala ${nomeDaCor(h)} ${escura ? 'Noturna' : esq.nome}`,
    fundo: escura ? `hsl(${h} 35% 13%)` : `hsl(${h} 45% 94%)`,
    linha: escura ? `hsl(${h} 30% 8%)` : 'hsl(25 30% 15%)',
    cores,
  };
}

// Repete uma forma `k` vezes ao redor do centro. Devolve um Path2D por cópia.
function repetir(k, desenhar) {
  const base = new Path2D();
  desenhar(base);
  base.closePath(); // sem isso, o lado reto dos arcos ficava sem contorno
  return Array.from({ length: k }, (_, i) => girar(base, (i * 2 * Math.PI) / k));
}

function girar(forma, angulo) {
  const p = new Path2D();
  p.addPath(forma, new DOMMatrix().rotate((angulo * 180) / Math.PI));
  return p;
}

function circulo(raio) {
  const p = new Path2D();
  p.arc(0, 0, raio, 0, Math.PI * 2);
  return p;
}

const FORMAS = {
  petalas(k, ri, re) {
    const meio = (ri + re) / 2, larg = Math.sin(Math.PI / k) * meio * 1.05;
    return repetir(k, (ctx) => {
      ctx.moveTo(ri, 0);
      ctx.bezierCurveTo(meio, -larg, re - (re - ri) * 0.15, -larg * 0.5, re, 0);
      ctx.bezierCurveTo(re - (re - ri) * 0.15, larg * 0.5, meio, larg, ri, 0);
    });
  },
  pontas(k, ri, re) {
    const a = Math.PI / k;
    return repetir(k, (ctx) => {
      ctx.moveTo(ri * Math.cos(-a), ri * Math.sin(-a));
      ctx.lineTo(re, 0);
      ctx.lineTo(ri * Math.cos(a), ri * Math.sin(a));
      ctx.arc(0, 0, ri, a, -a, true);
    });
  },
  arcos(k, ri, re) {
    const raio = Math.min((re - ri) * 0.9, Math.sin(Math.PI / k) * re);
    return repetir(k, (ctx) => ctx.arc(ri + (re - ri) * 0.15, 0, raio, -Math.PI / 2, Math.PI / 2));
  },
  contas(k, ri, re) {
    const meio = (ri + re) / 2;
    const raio = Math.min((re - ri) * 0.42, Math.sin(Math.PI / k) * meio * 0.85);
    return repetir(k, (ctx) => ctx.arc(meio, 0, raio, 0, Math.PI * 2));
  },
  losangos(k, ri, re) {
    const meio = (ri + re) / 2, larg = Math.sin(Math.PI / k) * meio * 0.8;
    return repetir(k, (ctx) => {
      ctx.moveTo(ri, 0);
      ctx.lineTo(meio, -larg);
      ctx.lineTo(re, 0);
      ctx.lineTo(meio, larg);
      ctx.closePath();
    });
  },
};
// pétalas aparecem mais; cada anel sorteia uma destas formas
const TIPOS = ['petalas', 'petalas', 'pontas', 'contas', 'losangos', 'arcos', 'petalas'];

// Devolve { titulo, cores, fundo, linha, formas: [{ forma: Path2D, cor }] },
// com as formas na ordem de pintura (as de cima cobrem as de baixo).
export function criarMandala(semente) {
  const rnd = aleatorioCom(semente);
  const escolher = (lista) => lista[Math.floor(rnd() * lista.length)];
  const p = criarPaleta(rnd);
  const formas = [];
  const por = (lista, cor) => lista.forEach((forma) => formas.push({ forma, cor }));

  const R = LADO * 0.47;
  const n = escolher([8, 10, 12, 12, 16]);
  // anéis de fora para dentro
  const aneis = [];
  for (let r = R; r > R * 0.12;) {
    const esp = R * (0.075 + rnd() * 0.07);
    aneis.push([Math.max(r - esp, R * 0.1), r]);
    r -= esp;
  }
  let ci = 0;
  const cor = () => p.cores[ci++ % p.cores.length];
  let anterior = '';
  for (const [idx, [ri, re]] of aneis.entries()) {
    por([circulo(re)], cor()); // fundo do anel
    // forma decorativa (sem repetir a do anel anterior)
    let tipo = escolher(TIPOS);
    if (tipo === anterior) tipo = escolher(TIPOS.filter((t) => t !== anterior));
    anterior = tipo;
    const k = tipo === 'contas' ? n * escolher([1, 2]) : n;
    // gira metade do passo em anéis alternados, para intercalar as formas
    const giro = idx % 2 ? Math.PI / k : 0;
    const virar = (lista) => lista.map((f) => girar(f, giro));
    por(virar(FORMAS[tipo](k, ri, re)), cor());
    if (tipo === 'petalas' && re - ri > R * 0.09) {
      por(virar(FORMAS.petalas(k, ri + (re - ri) * 0.25, re - (re - ri) * 0.2)), cor());
    }
  }
  // miolo: flor
  const miolo = aneis.at(-1)[0];
  por([circulo(miolo)], cor());
  por(FORMAS.petalas(n / 2, miolo * 0.25, miolo * 0.95), cor());
  por([circulo(miolo * 0.28)], cor());

  return {
    titulo: `${p.nome} nº ${semente % 1000}`,
    cores: p.cores.length + 3,
    fundo: p.fundo,
    linha: p.linha,
    formas,
  };
}

// Pinta a mandala colorida, ocupando um quadrado de `lado` a partir da origem do ctx.
export function pintarMandala(ctx, m, lado) {
  ctx.save();
  ctx.fillStyle = m.fundo;
  ctx.fillRect(0, 0, lado, lado);
  ctx.scale(lado / LADO, lado / LADO);
  ctx.translate(LADO / 2, LADO / 2);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = m.linha;
  ctx.lineWidth = 3;
  for (const { forma, cor } of m.formas) {
    ctx.fillStyle = cor;
    ctx.fill(forma);
    ctx.stroke(forma);
  }
  ctx.restore();
}

// Pinta cada forma (sem contorno) com a cor dada por `corDe(i)`; i = 0 é o fundo.
// Serve para montar o mapa exato das áreas.
export function pintarMapa(ctx, m, lado, corDe) {
  ctx.save();
  ctx.fillStyle = corDe(0);
  ctx.fillRect(0, 0, lado, lado);
  ctx.scale(lado / LADO, lado / LADO);
  ctx.translate(LADO / 2, LADO / 2);
  m.formas.forEach(({ forma }, i) => {
    ctx.fillStyle = corDe(i + 1);
    ctx.fill(forma);
  });
  ctx.restore();
}
