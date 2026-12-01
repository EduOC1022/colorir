// Pintura livre de um desenho numerado: mesmas áreas do jogo, com as cores que a pessoa
// quiser. Fica separada do progresso por números: mexer em uma não muda a outra.
// Tem os mesmos comandos de pintura.js, para a tela usar as duas do mesmo jeito.

const BRANCO = 0xffffff; // borracha

export class LivreAreas {
  constructor(jogo) {
    this.jogo = jogo; // Numeros: dono das áreas e do desenho na tela
    this.cores = new Map(); // área → cor
    this.caminhos = new Map(); // cor → todas as áreas dela num caminho só (desenho mais leve)
    this.desfazerPilha = [];
    this.refazerPilha = [];
  }

  get temPintura() {
    return this.cores.size > 0;
  }

  pintar(x, y, cor) {
    const r = this.jogo.regiaoEm(x, y);
    const antes = this.cores.get(r) ?? BRANCO;
    if (!r || antes === cor) return false;
    this.desfazerPilha.push([r, antes, cor]);
    if (this.desfazerPilha.length > 500) this.desfazerPilha.shift();
    this.refazerPilha.length = 0;
    this._definirCor(r, cor);
    return true;
  }

  desfazer() {
    const passo = this.desfazerPilha.pop();
    if (!passo) return;
    this.refazerPilha.push(passo);
    this._definirCor(passo[0], passo[1]);
  }

  refazer() {
    const passo = this.refazerPilha.pop();
    if (!passo) return;
    this.desfazerPilha.push(passo);
    this._definirCor(passo[0], passo[2]);
  }

  limpar() {
    this.cores.clear();
    this.caminhos.clear();
    this.desfazerPilha = [];
    this.refazerPilha = [];
    this.jogo.aoMudar();
  }

  _definirCor(r, cor) {
    const antes = this.cores.get(r);
    if (cor === BRANCO) this.cores.delete(r);
    else this.cores.set(r, cor);
    this._refazerCaminhos(new Set([antes, cor]));
    this.jogo.aoMudar();
  }

  // Refaz só os caminhos das cores indicadas (ou todos).
  _refazerCaminhos(quais) {
    if (quais) quais.forEach((cor) => this.caminhos.delete(cor));
    else this.caminhos.clear();
    for (const [r, cor] of this.cores) {
      if (quais && !quais.has(cor)) continue;
      if (!this.caminhos.has(cor)) this.caminhos.set(cor, new Path2D());
      this.caminhos.get(cor).addPath(this.jogo.formas[r]);
    }
  }

  // Pinta as áreas. O ctx já deve estar em coordenadas do desenho.
  desenhar(c) {
    for (const [cor, forma] of this.caminhos) {
      c.fillStyle = `#${cor.toString(16).padStart(6, '0')}`;
      c.fill(forma, 'evenodd');
    }
  }

  // Só as áreas pintadas, em pares: área, cor.
  exportarEstado() {
    const { total, paleta } = this.jogo;
    return { v: 1, n: total, k: paleta.length, p: [...this.cores].flat() };
  }

  importarEstado(e) {
    const { total, paleta } = this.jogo;
    if (!e || e.v !== 1 || e.n !== total || e.k !== paleta.length) return false;
    for (let i = 0; i < e.p.length; i += 2) this.cores.set(e.p[i], e.p[i + 1]);
    this._refazerCaminhos();
    return true;
  }
}
