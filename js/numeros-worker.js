// Web Worker: divide o desenho em áreas e traça as divisas, sem travar a tela.
import { gerar, gerarDeAreas } from './numeros-gerador.js';
import { tracar } from './contornos.js';

self.onmessage = (e) => {
  const { px, W, H, cores, minimo, versao, areas, paleta } = e.data;
  const r = areas ? gerarDeAreas(px, W, H, areas, paleta) : gerar(px, W, H, cores, minimo, versao);
  // nas mandalas a divisa fica escondida sob o traço: quase não precisa alisar
  r.trechos = tracar(r.rot, W, H, areas ? 3 : 20);
  const t = r.trechos;
  self.postMessage(r, [
    r.rot.buffer, r.corDaRegiao.buffer, r.rotulos.buffer,
    t.pontos.buffer, t.inicio.buffer, t.lados.buffer, t.pontas.buffer,
  ]);
};
