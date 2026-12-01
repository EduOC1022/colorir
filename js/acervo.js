// Regras do acervo de desenhos do usuário (tudo guardado no navegador).
//
// - Todos os desenhos são de colorir por números e também podem ser pintados de forma
//   livre. Cada forma tem o próprio progresso: `estado`, `pct` e `retrato` são do jogo por
//   números; `pinturaLivre` guarda os da livre. `forma` é a última escolhida.
// - "Mais desenhos" acrescenta um lote: pinturas famosas (Wikimedia Commons) e mandalas
//   do livro da Peaksel. Quando todos já apareceram, voltam os que não estão na lista.
// - Os desenhos novos aparecem na grade à medida que ficam prontos (~1–2 s cada).
// - No máximo 100 desenhos não pintados guardados.
// - Favoritos: no máximo 30, cada desenho uma vez só (sem cópias).
// - Desenhos pintados que NÃO são favoritos saem do acervo ao pedir mais desenhos.
//   Se uma das formas está pronta e a outra em andamento, o desenho fica.

import { bd } from './bd.js';
import { baixarPintura, baixarPinturaHD, gerarContorno, desenharContorno } from './fontes.js';
import { MANDALAS, baixarMandala } from './mandala.js';
import { SEG_ATUAL } from './numeros-gerador.js';

export const LOTE = 5;
export const PINTURAS_POR_LOTE = 3;
export const MANDALAS_POR_LOTE = LOTE - PINTURAS_POR_LOTE;
export const LIMITE_GUARDADOS = 100;
export const LIMITE_FAVORITOS = 30;
const LIMITE_HD = 15; // quantas pinturas em alta resolução ficam guardadas (as últimas abertas)

// Mudanças nos dados de quem já usa o app. Cada uma roda uma vez, em ordem.
// - Para mudar os dados, acrescente um item no fim (nunca edite nem remova um publicado).
// - Favoritos NUNCA podem ser apagados, trocados ou perder progresso numa atualização.
//   Se um formato deixar de ser usado, guarde em js/legado/ o código que o abre.
const MIGRACOES = [
  { para: 3, fazer: (acervo) => acervo._trocarMandalasAntigas() },
];
const ESQUEMA = MIGRACOES.at(-1).para;

const emAndamento = (r) => (r.estado && r.pct < 100) || (r.pinturaLivre && r.pinturaLivre.pct < 100);
const pintado = (r) => !emAndamento(r) && (r.pct >= 100 || r.pinturaLivre?.pct >= 100);
const ativo = (r) => r.status !== 'erro';
// sai da lista ao pedir mais desenhos
const descartavel = (r) => !r.favorito && (pintado(r) || !ativo(r));

// "Impressão digital" do desenho: a mesma pintura, mandala ou imagem
// (pelo SHA-256 do conteúdo) contam como o mesmo desenho.
const digitalDe = (r) => r.hash || r.id;

async function resumo(blob) {
  const h = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export class Acervo {
  constructor(pinturas) {
    this.pinturas = pinturas; // lista de pinturas famosas, em ordem
    this.aoMudar = () => {}; // (id) => void — um desenho mudou (ex.: ficou pronto)
    this.fila = [];
    this.lote = { total: 0, feitos: 0 }; // progresso do lote em preparo
  }

  // { feitos, total } do lote sendo preparado; total 0 = nada carregando.
  progressoLote() {
    const pendentes = this.fila.length + (this.atual ? 1 : 0);
    if (!pendentes) return { feitos: 0, total: 0 };
    const total = Math.max(this.lote.total, pendentes + this.lote.feitos);
    return { feitos: total - pendentes, total };
  }

  async iniciar() {
    await this._migrar();
    let todos = await bd.todos();
    if (todos.some((r) => r.favorito)) navigator.storage?.persist?.();
    if (!todos.length) {
      await this.outros();
      todos = await bd.todos();
    }
    // retoma o que ficou pela metade (aba fechada no meio)
    for (const r of todos.sort((a, b) => a.criado - b.criado)) if (r.status === 'gerando') this._enfileirar(r.id);
  }

  async _migrar() {
    const atual = await bd.meta('esquema', 0);
    if (atual >= ESQUEMA) return; // em dia (ou dados de uma versão mais nova: não mexe)
    if ((await bd.todos()).length) {
      for (const m of MIGRACOES) {
        if (m.para <= atual) continue;
        await m.fazer(this);
        await bd.definirMeta('esquema', m.para);
      }
    }
    await bd.definirMeta('esquema', ESQUEMA);
  }

  // As mandalas geradas pelo app foram substituídas pelas do livro: tira as que não são
  // favoritas e põe novas no lugar das não pintadas. As favoritas ficam (ver js/legado/).
  async _trocarMandalasAntigas() {
    const antigas = (await bd.todos()).filter((r) => r.origem === 'mandala' && !r.favorito);
    if (!antigas.length) return;
    for (const r of antigas) await bd.apagar(r.id);
    const { guardados } = await this.contagem();
    const n = Math.max(MANDALAS_POR_LOTE, antigas.filter((r) => !pintado(r)).length);
    await this._acrescentar(0, Math.min(n, LIMITE_GUARDADOS - guardados));
  }

  // Todos os desenhos guardados, em ordem de chegada.
  async lista() {
    return (await bd.todos()).sort((a, b) => a.criado - b.criado);
  }

  async favoritos() {
    return (await bd.todos()).filter((r) => r.favorito && r.status === 'pronto').sort((a, b) => b.favoritadoEm - a.favoritadoEm);
  }

  async contagem() {
    const todos = (await bd.todos()).filter(ativo);
    return {
      guardados: todos.filter((r) => !pintado(r)).length, // inclui os que estão sendo preparados
      prontos: todos.filter((r) => !pintado(r) && r.status === 'pronto').length,
      favoritos: todos.filter((r) => r.favorito).length,
    };
  }

  // Dá para pedir mais agora? Não, se: chegou a 100, ainda está preparando o lote
  // anterior, está sem internet ou todos os desenhos já estão na lista.
  async podeGerar() {
    if (this.fila.length || this.atual || !navigator.onLine) return false;
    const { guardados } = await this.contagem();
    return guardados < LIMITE_GUARDADOS && !(await this.temTodos());
  }

  async temTodos() {
    const naLista = new Set((await bd.todos()).filter((r) => !descartavel(r)).map((r) => r.arquivo));
    return [...this.pinturas, ...MANDALAS].every((d) => naLista.has(d.arquivo));
  }

  // Acrescenta um lote (se ainda não chegou ao limite de 100 não pintados).
  async outros() {
    if (!navigator.onLine) return;
    for (const r of await bd.todos()) if (descartavel(r)) await bd.apagar(r.id);
    const { guardados } = await this.contagem();
    const vagas = Math.min(LOTE, LIMITE_GUARDADOS - guardados);
    if (vagas <= 0) return;
    // se faltar de um tipo, completa com o outro
    const p = (await this._livres(this.pinturas, 'pinturasUsadas')).length;
    const m = (await this._livres(MANDALAS, 'mandalasUsadas')).length;
    const nPinturas = Math.min(p, Math.max(Math.min(PINTURAS_POR_LOTE, vagas), vagas - m));
    await this._acrescentar(nPinturas, Math.min(m, vagas - nPinturas));
  }

  // Itens que podem entrar agora: primeiro os que nunca apareceram, na ordem; depois
  // os que já apareceram e saíram. Nunca um que está na lista (apagaria o progresso).
  async _livres(itens, chave) {
    const naLista = new Set((await bd.todos()).map((r) => r.arquivo));
    const usados = new Set(await bd.meta(chave, []));
    const fora = itens.filter((i) => !naLista.has(i.arquivo));
    return [...fora.filter((i) => !usados.has(i.arquivo)), ...fora.filter((i) => usados.has(i.arquivo))];
  }

  async _acrescentar(nPinturas, nMandalas) {
    const pinturas = (await this._livres(this.pinturas, 'pinturasUsadas')).slice(0, nPinturas).map((p) => ({
      id: `pint:${p.arquivo}`, origem: 'pintura', arquivo: p.arquivo, titulo: p.titulo, autor: `${p.autor}, ${p.ano}`, cores: 16,
    }));
    const mandalas = (await this._livres(MANDALAS, 'mandalasUsadas')).slice(0, nMandalas).map((m) => ({
      id: `livro:${m.arquivo}`, origem: 'livro', arquivo: m.arquivo, titulo: m.titulo,
    }));
    // grava primeiro o que já foi usado, depois os desenhos (se a página fechar no meio, nada se repete)
    for (const [chave, lista] of [['pinturasUsadas', pinturas], ['mandalasUsadas', mandalas]]) {
      const usados = new Set(await bd.meta(chave, []));
      lista.forEach((r) => usados.add(r.arquivo));
      await bd.definirMeta(chave, [...usados]);
    }
    // intercala pinturas e mandalas
    const novos = [];
    while (pinturas.length || mandalas.length) {
      if (pinturas.length) novos.push(pinturas.shift());
      if (mandalas.length) novos.push(mandalas.shift());
    }
    const base = Date.now();
    for (const [i, rec] of novos.entries()) {
      await bd.criar(Object.assign(rec, { modo: 'numeros', status: 'gerando', favorito: false, pct: 0, criado: base + i }));
    }
    this.lote = { total: novos.length, feitos: 0 };
    novos.forEach((r) => this._enfileirar(r.id));
  }

  _enfileirar(id) {
    if (!this.fila.includes(id) && this.atual !== id) this.fila.push(id);
    this._processar();
  }

  // Um por vez: cada desenho aparece assim que fica pronto.
  async _processar() {
    if (this.processando) return;
    this.processando = true;
    try {
      while (this.fila.length) {
        this.atual = this.fila.shift();
        await this._preparar(this.atual);
        this.atual = null;
        this.lote.feitos++;
        this.aoMudar();
      }
    } finally {
      this.processando = false;
      this.lote = { total: 0, feitos: 0 };
    }
  }

  async _preparar(id) {
    const rec = await bd.obter(id);
    if (!rec || rec.status !== 'gerando') return;
    try {
      const imagem = await (rec.origem === 'livro' ? baixarMandala : baixarPintura)(rec.arquivo);
      const mudancas = { imagem, seg: SEG_ATUAL };
      const contorno = await gerarContorno({ ...rec, ...mudancas });
      await bd.atualizar(id, { ...mudancas, contorno, hash: await resumo(imagem), status: 'pronto' });
    } catch (err) {
      console.warn('Falha ao preparar', id, err);
      const falhas = (rec.falhas || 0) + 1;
      if (falhas < 3 && navigator.onLine) {
        await bd.atualizar(id, { falhas }); // tenta de novo no fim da fila
        this.fila.push(id);
        return;
      }
      await bd.atualizar(id, { status: 'erro' }); // desiste: fica escondido e libera a vaga
    }
  }

  // Cada desenho entra uma vez só nos favoritos — nem cópias do mesmo desenho.
  // Retorna 'ok', 'cheio' (30 favoritos) ou 'repetido' (o mesmo desenho já está lá).
  async favoritar(id) {
    const todos = await bd.todos();
    const rec = todos.find((r) => r.id === id);
    if (!rec) return 'repetido';
    if (rec.favorito) return 'ok';
    const digital = digitalDe(rec);
    if (todos.some((r) => r.favorito && r.id !== id && digitalDe(r) === digital)) return 'repetido';
    if (todos.filter((r) => r.favorito && ativo(r)).length >= LIMITE_FAVORITOS) return 'cheio';
    await bd.atualizar(id, { favorito: true, favoritadoEm: Date.now() });
    navigator.storage?.persist?.(); // pede ao navegador para não apagar os dados
    return 'ok';
  }

  async desfavoritar(id) {
    await bd.atualizar(id, { favorito: false });
  }

  // Desenho ainda não começado passa a usar a divisão em áreas mais nova.
  // Os já começados ficam na antiga, senão o progresso salvo se perderia.
  podeAtualizarDivisao(rec) {
    return rec.modo === 'numeros' && !rec.estado && !rec.pct && !rec.pinturaLivre && rec.seg !== SEG_ATUAL;
  }

  // Grava a nova divisão e a miniatura correspondente. Devolve a miniatura.
  async atualizarDivisao(id, dados) {
    const contorno = await desenharContorno(dados);
    await bd.atualizar(id, { seg: SEG_ATUAL, contorno });
    return contorno;
  }

  // Imagem em alta resolução do desenho (Blob), ou null se não houver.
  // A da pintura é baixada na primeira vez que ela é aberta e fica guardada.
  async imagemHD(id) {
    const rec = await bd.obter(id);
    if (rec?.origem === 'arquivo') return rec.imagem;
    if (rec?.origem !== 'pintura' || rec.semHD) return null;
    if (rec.imagemHD) {
      await bd.atualizar(id, { hdEm: Date.now() });
      return rec.imagemHD;
    }
    if (!navigator.onLine) return null;
    const imagemHD = await baixarPinturaHD(rec.arquivo);
    if (!imagemHD) {
      await bd.atualizar(id, { semHD: true });
      return null;
    }
    try {
      await bd.atualizar(id, { imagemHD, hdEm: Date.now() });
      const guardadas = (await bd.todos()).filter((r) => r.imagemHD).sort((a, b) => b.hdEm - a.hdEm);
      for (const r of guardadas.slice(LIMITE_HD)) await bd.atualizar(r.id, { imagemHD: null });
    } catch (err) {
      console.warn('Sem espaço para guardar a imagem HD', err); // usa só desta vez
    }
    return imagemHD;
  }

  // `progresso`: { estado, pct, retrato } ou { pinturaLivre }. Só a forma em uso é
  // gravada, para não mexer na outra.
  async salvarProgresso(id, progresso) {
    await bd.atualizar(id, { ...progresso, pintadoEm: Date.now() });
  }

  // Forma escolhida pela pessoa: 'numeros' ou 'livre'.
  async escolherForma(id, forma) {
    await bd.atualizar(id, { forma });
  }

  // Imagem do computador do usuário: entra no acervo. Se a mesma imagem já
  // estiver lá, abre a existente em vez de criar uma cópia.
  async adicionarArquivo(blob, titulo, modo) {
    const hash = await resumo(blob);
    const existente = (await bd.todos()).find((r) => r.hash === hash);
    if (existente) return existente;
    const rec = {
      id: `arq:${Date.now()}`, origem: 'arquivo', modo, titulo, imagem: blob, hash, cores: 16, seg: SEG_ATUAL,
      status: 'pronto', favorito: false, pct: 0, criado: Date.now(),
    };
    if (modo === 'numeros') rec.contorno = await gerarContorno(rec).catch(() => null);
    await bd.criar(rec);
    return rec;
  }

  obter(id) {
    return bd.obter(id);
  }
}
