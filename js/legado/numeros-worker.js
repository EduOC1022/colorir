// CONGELADO: ver LEIA-ME.md nesta pasta.
import { gerarDeFormas } from './numeros-gerador.js';
import { tracar } from './contornos.js';

self.onmessage = (e) => {
  const { px, W, H, formas } = e.data;
  const r = gerarDeFormas(px, W, H, formas.corDaForma, formas.paleta);
  r.trechos = tracar(r.rot, W, H, { suavizar: 40, cantos: true });
  self.postMessage(r, [r.rot.buffer]);
};
