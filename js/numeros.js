// Jogo de colorir por números.
// O desenho é dividido em áreas (analise.js). Cada área mostra um número; quando o
// jogador toca com a cor certa, a área revela a imagem original.
//
// Tudo é desenhado direto na resolução da tela, a cada mudança de zoom.
// Mandalas: a arte original (vetor), com as cores multiplicadas por cima, então o
// traço preto continua intacto. Pinturas:
//   1. a imagem colorida, em alta resolução
//   2. por cima, as áreas que faltam, em branco (ou quadriculadas, se forem da cor escolhida)
//   3. as linhas e os números
// Por isso linhas e números ficam nítidos em qualquer zoom.
//
// Com `modoLivre`, mostra a pintura livre (livre-areas.js) no lugar do jogo: sem números,
// sem a imagem original e com todas as linhas.

import { analisar } from './analise.js';
import { desenharArte, escreverCredito } from './mandala.js';
import { LivreAreas } from './livre-areas.js';
import { linhasDosTrechos, formasDasAreas, caixasDosTrechos, caixasDasAreas } from './contornos.js';

const COR_LINHA = '#3d3d3d';
const LADO_HD = 3200; // maior lado da imagem em alta resolução e da imagem baixada

export class Numeros {
  constructor(tela) {
    this.tela = tela; // canvas do tamanho da área visível (só no jogo aberto)
    this.ctx = tela?.getContext('2d');
    this.selecionada = 0;
    this.aoMudar = () => {};
    this.aoAcertar = () => {};
    this.dica = null;
    this.pedido = 0;
    this.modoLivre = false;
  }

  // Devolve false se outro desenho foi aberto enquanto este carregava.
  async carregar(rec) {
    const pedido = ++this.pedido;
    this.rot = null; // nada para desenhar ou salvar enquanto carrega
    this.dica = null;
    this._trocarHD(null);
    this.base?.close();
    this.base = null;
    const dados = await analisar(rec);
    if (pedido !== this.pedido) {
      dados.base?.close();
      return false;
    }
    Object.assign(this, dados);
    this.linhas = linhasDosTrechos(this.trechos);
    this.formas = formasDasAreas(this.trechos, this.total);
    this.caixasLinhas = caixasDosTrechos(this.trechos);
    this.caixasAreas = caixasDasAreas(this.trechos, this.caixasLinhas, this.total);
    this.feitas = new Uint8Array(this.total + 1);
    this.porCor = this.paleta.map(() => []);
    for (let r = 1; r <= this.total; r++) this.porCor[this.corDaRegiao[r]].push(r);
    this.faltam = Int32Array.from(this.porCor, (l) => l.length);
    this.selecionada = 0;
    this.livre = new LivreAreas(this);
    this.todasAsLinhas = null;
    this._refazerCaminhos();
    return true;
  }

  // Troca a imagem por uma em alta resolução (mesmo enquadramento).
  async usarHD(blob) {
    const pedido = this.pedido;
    let bmp = await createImageBitmap(blob);
    const maior = Math.max(bmp.width, bmp.height);
    if (maior > LADO_HD) {
      const menor = await createImageBitmap(bmp, {
        resizeWidth: Math.round((bmp.width * LADO_HD) / maior),
        resizeHeight: Math.round((bmp.height * LADO_HD) / maior),
        resizeQuality: 'high',
      });
      bmp.close();
      bmp = menor;
    }
    const mesmaProporcao = this.W && Math.abs(bmp.width / bmp.height / (this.W / this.H) - 1) < 0.01;
    if (pedido !== this.pedido || !this.rot || !mesmaProporcao || bmp.width <= this.W) {
      bmp.close();
      return false;
    }
    this._trocarHD(bmp);
    return true;
  }

  _trocarHD(bmp) {
    this.hd?.close();
    this.hd = bmp;
  }

  // Junta num caminho só, por cor, as áreas que faltam; e as linhas em volta delas.
  _refazerCaminhos(soCor = -1) {
    if (soCor < 0) {
      this.brancos = [];
      this.pintadas = [];
    }
    this.porCor.forEach((lista, cor) => {
      if (soCor >= 0 && cor !== soCor) return;
      const p = new Path2D();
      for (const r of lista) if (!this.feitas[r]) p.addPath(this.formas[r]);
      this.brancos[cor] = p;
      if (!this.arte) return;
      const f = new Path2D();
      for (const r of lista) if (this.feitas[r]) f.addPath(this.formas[r]);
      this.pintadas[cor] = f;
    });
    if (this.arte) return; // a mandala já tem o próprio traço
    this.contorno = new Path2D();
    this.linhas.forEach((l, t) => { if (this._linhaVisivel(t)) this.contorno.addPath(l); });
  }

  // A linha aparece enquanto faltar pintar a área de algum dos lados.
  _linhaVisivel(t) {
    const a = this.trechos.lados[t * 2], b = this.trechos.lados[t * 2 + 1];
    return (a && !this.feitas[a]) || (b && !this.feitas[b]);
  }

  selecionar(cor) {
    this.selecionada = cor;
  }

  regiaoEm(x, y) {
    x = Math.floor(x); y = Math.floor(y);
    if (!this.rot || x < 0 || y < 0 || x >= this.W || y >= this.H) return 0;
    return this.rot[y * this.W + x];
  }

  // Retorna 'certo', 'errado' ou null (já pintada / fora).
  tocar(x, y) {
    const r = this.regiaoEm(x, y);
    if (!r || this.feitas[r]) return null;
    const cor = this.corDaRegiao[r];
    if (cor !== this.selecionada) return 'errado';
    this.feitas[r] = 1;
    this.faltam[cor]--;
    if (this.dica?.r === r) this.dica = null;
    this._refazerCaminhos(cor);
    this.aoMudar();
    this.aoAcertar(cor);
    return 'certo';
  }

  get completo() {
    return this.faltam.every((n) => n === 0);
  }

  get progresso() {
    let f = 0;
    for (let r = 1; r <= this.total; r++) f += this.feitas[r];
    return f / this.total;
  }

  // Maior área ainda não pintada da cor selecionada (ou de qualquer cor).
  acharDica() {
    let melhor = 0, mr = -1;
    const busca = (lista) => {
      for (const r of lista) {
        if (this.feitas[r]) continue;
        const raio = this.rotulos[r * 3 + 2];
        if (raio > mr) { mr = raio; melhor = r; }
      }
    };
    busca(this.porCor[this.selecionada]);
    if (!melhor) this.porCor.forEach(busca);
    if (!melhor) return null;
    const k = melhor * 3;
    this.dica = { r: melhor, x: this.rotulos[k], y: this.rotulos[k + 1], t: performance.now() };
    return this.dica;
  }

  reiniciar() {
    this.feitas.fill(0);
    this.faltam = Int32Array.from(this.porCor, (l) => l.length);
    this._refazerCaminhos();
    this.aoMudar();
  }

  // Progresso salvo como bitset em base64 (poucas centenas de bytes).
  exportarEstado() {
    const bytes = new Uint8Array(Math.ceil((this.total + 1) / 8));
    for (let r = 1; r <= this.total; r++) if (this.feitas[r]) bytes[r >> 3] |= 1 << (r & 7);
    let s = '';
    for (const b of bytes) s += String.fromCharCode(b);
    return { v: 1, n: this.total, k: this.paleta.length, b: btoa(s) };
  }

  importarEstado(e) {
    if (!e || e.n !== this.total || e.k !== this.paleta.length) return false;
    const s = atob(e.b);
    for (let r = 1; r <= this.total; r++) {
      if (s.charCodeAt(r >> 3) & (1 << (r & 7))) {
        this.feitas[r] = 1;
        this.faltam[this.corDaRegiao[r]]--;
      }
    }
    this._refazerCaminhos();
    return true;
  }

  /* ---------------- Desenho ---------------- */

  // Desenha imagem, áreas e linhas. O ctx já deve estar em coordenadas do desenho;
  // `escala` = quantos pixels reais cada unidade ocupa; `visivel` = [x0, y0, x1, y1].
  _cena(c, escala, espessura, destacar, visivel = [0, 0, this.W, this.H]) {
    const { W, H } = this;
    c.save();
    c.beginPath();
    c.rect(0, 0, W, H);
    c.fillStyle = '#fff';
    c.fill();
    c.clip();
    if (this.arte) {
      this._mandala(c, escala, destacar, visivel);
      c.restore();
      return;
    }
    if (!this.modoLivre && this.feitas.includes(1)) {
      // reduzida, a versão normal basta (e é mais leve); ampliada, usa a HD
      const img = this.hd && escala * W > this.base.width ? this.hd : this.base;
      c.imageSmoothingQuality = 'high';
      c.drawImage(img, 0, 0, W, H);
    }
    // com zoom, desenha só o que está na tela (bem mais leve); sem zoom, tudo de uma vez
    const [x0, y0, x1, y1] = visivel;
    const perto = (x1 - x0) * (y1 - y0) < W * H * 0.5;
    const naTela = (cx, i) =>
      cx[i * 4] <= x1 && cx[i * 4 + 2] >= x0 && cx[i * 4 + 1] <= y1 && cx[i * 4 + 3] >= y0;
    if (this.modoLivre) this.livre.desenhar(c);
    else this.brancos.forEach((todas, cor) => {
      if (!this.faltam[cor]) return;
      let forma = todas;
      if (perto) {
        forma = new Path2D();
        for (const r of this.porCor[cor]) {
          if (!this.feitas[r] && naTela(this.caixasAreas, r)) forma.addPath(this.formas[r]);
        }
      }
      c.fillStyle = '#fff';
      if (destacar && cor === this.selecionada) c.fillStyle = this._quadriculado(c, escala);
      c.fill(forma, 'evenodd');
    });
    c.lineWidth = espessura / escala;
    c.lineJoin = c.lineCap = 'round';
    c.strokeStyle = COR_LINHA;
    if (perto) {
      this.linhas.forEach((l, t) => {
        if (naTela(this.caixasLinhas, t) && (this.modoLivre || this._linhaVisivel(t))) c.stroke(l);
      });
    } else c.stroke(this.modoLivre ? this._todasAsLinhas() : this.contorno);
    c.restore();
  }

  _todasAsLinhas() {
    if (!this.todasAsLinhas) {
      this.todasAsLinhas = new Path2D();
      for (const l of this.linhas) this.todasAsLinhas.addPath(l);
    }
    return this.todasAsLinhas;
  }

  // Arte em preto e branco e, por cima, as cores em modo "multiplicar": o branco
  // vira a cor e o preto continua preto, com as bordas do traço perfeitas.
  _mandala(c, escala, destacar, visivel) {
    desenharArte(c, this.arte, this.W, visivel);
    c.globalCompositeOperation = 'multiply';
    if (this.modoLivre) this.livre.desenhar(c);
    else this.pintadas.forEach((forma, cor) => {
      c.fillStyle = `rgb(${this.paleta[cor]})`;
      c.fill(forma, 'evenodd');
    });
    if (destacar && !this.modoLivre && this.faltam[this.selecionada]) {
      c.fillStyle = this._quadriculado(c, escala);
      c.fill(this.brancos[this.selecionada], 'evenodd');
    }
    c.globalCompositeOperation = 'source-over';
  }

  // Padrão da cor escolhida: quadradinhos de tamanho fixo na tela, em qualquer zoom.
  _quadriculado(c, escala) {
    if (!this.padrao) {
      const q = new OffscreenCanvas(12, 12);
      const t = q.getContext('2d');
      t.fillStyle = '#e1e1e1';
      t.fillRect(0, 0, 12, 12);
      t.fillStyle = '#c8c8c8';
      t.fillRect(0, 0, 6, 6);
      t.fillRect(6, 6, 6, 6);
      this.padrao = c.createPattern(q, 'repeat');
    }
    this.padrao.setTransform(new DOMMatrix().scale(1 / escala));
    return this.padrao;
  }

  // Redesenha a tela do jogo. Devolve true se precisa de outro quadro (animação da dica).
  desenhar(vista, dpr) {
    const { tela, ctx: c } = this;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, tela.width, tela.height);
    if (!this.rot) return false;
    const { s, x: vx, y: vy } = vista;
    const escala = s * dpr;
    c.setTransform(escala, 0, 0, escala, vx * dpr, vy * dpr);
    // linha um pouco mais grossa conforme o zoom, sem nunca sumir nem pesar
    this._cena(c, escala, Math.min(2.4, Math.max(1.1, 0.9 + s * 0.35)) * dpr, true, [
      Math.max(0, -vx / s - 4), Math.max(0, -vy / s - 4),
      Math.min(this.W, (tela.width / dpr - vx) / s + 4), Math.min(this.H, (tela.height / dpr - vy) / s + 4),
    ]);
    if (this.modoLivre) return false;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    this._numeros(c, vista, tela.width / dpr, tela.height / dpr);
    return this._anelDaDica(c, vista);
  }

  // Só os números visíveis e grandes o bastante para ler — com zoom aparecem mais.
  _numeros(c, { s, x: vx, y: vy }, larg, alt) {
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    let fonteAtual = '';
    for (let r = 1; r <= this.total; r++) {
      if (this.feitas[r]) continue;
      const k = r * 3;
      const tam = Math.min(this.rotulos[k + 2] * s * 1.15, 30);
      if (tam < 7) continue;
      const x = this.rotulos[k] * s + vx, y = this.rotulos[k + 1] * s + vy;
      if (x < -30 || y < -30 || x > larg + 30 || y > alt + 30) continue;
      const sel = this.corDaRegiao[r] === this.selecionada;
      const f = `${sel ? 700 : 500} ${Math.round(tam)}px system-ui, sans-serif`;
      if (f !== fonteAtual) { c.font = f; fonteAtual = f; }
      c.fillStyle = sel ? '#222' : '#777';
      c.fillText(String(this.corDaRegiao[r] + 1), x, y);
    }
  }

  _anelDaDica(c, { s, x: vx, y: vy }) {
    if (!this.dica) return false;
    const t = (performance.now() - this.dica.t) / 1000;
    if (t > 2.5) {
      this.dica = null;
      return true; // mais um quadro, para apagar o anel
    }
    c.lineWidth = 4;
    c.strokeStyle = 'rgba(249,115,22,.9)';
    c.beginPath();
    c.arc(this.dica.x * s + vx, this.dica.y * s + vy, 18 + 14 * Math.abs(Math.sin(t * 4)), 0, Math.PI * 2);
    c.stroke();
    return true;
  }

  // Desenha o estado atual num canvas novo, sem números nem destaque.
  // `lado` = tamanho do lado maior.
  renderizar(lado) {
    const escala = lado / Math.max(this.W, this.H);
    const c = document.createElement('canvas');
    c.width = Math.round(this.W * escala);
    c.height = Math.round(this.H * escala);
    const ctx = c.getContext('2d');
    ctx.scale(escala, escala);
    this._cena(ctx, escala, Math.max(0.7, lado / 1100), false);
    return c;
  }

  // Imagem para baixar, na melhor resolução disponível.
  exportar() {
    // a mandala e a pintura livre são só vetor: saem no tamanho máximo
    const lado = this.arte || this.modoLivre ? LADO_HD : this.hd ? Math.max(this.hd.width, this.hd.height) : Math.max(this.W, this.H);
    const c = this.renderizar(lado);
    // na tela o crédito fica na etiqueta; o arquivo sai do app, então leva o crédito nele
    if (this.arte) escreverCredito(c.getContext('2d'), this.W);
    return new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.94));
  }
}
