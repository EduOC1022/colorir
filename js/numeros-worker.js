// Web Worker: divide o desenho em áreas e traça as linhas, sem travar a tela.
import { gerar, gerarDeFormas } from './numeros-gerador.js';
import { tracar } from './contornos.js';

self.onmessage = (e) => {
  const { px, W, H, cores, minimo, versao, formas } = e.data;
  const r = formas
    ? gerarDeFormas(px, W, H, formas.corDaForma, formas.paleta)
    : gerar(px, W, H, cores, minimo, versao);
  // formas geométricas: alisa mais, mas mantém os cantos vivos
  r.trechos = tracar(r.rot, W, H, formas ? { suavizar: 40, cantos: true } : { suavizar: 20 });
  const t = r.trechos;
  self.postMessage(r, [
    r.rot.buffer, r.corDaRegiao.buffer, r.rotulos.buffer,
    t.pontos.buffer, t.inicio.buffer, t.lados.buffer, t.pontas.buffer,
  ]);
};
