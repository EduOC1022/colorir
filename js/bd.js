// Banco local no navegador (IndexedDB) — sem servidor.
// "desenhos": cada desenho do usuário (imagem gerada fica guardada como Blob)
// "meta": pequenos valores (versão dos dados, catálogo já usado...)
//
// REGRA: favoritos nunca são apagados por código. `apagar` recusa favoritos e não existe
// função para limpar tudo. Só a pessoa tira um desenho dos favoritos.
// Ao aumentar VERSAO, só acrescente: nunca recrie nem apague uma loja existente.

const NOME = 'colorir';
const VERSAO = 1;
let conexao;

function abrir() {
  return (conexao ??= new Promise((ok, falha) => {
    const r = indexedDB.open(NOME, VERSAO);
    r.onupgradeneeded = () => {
      const db = r.result;
      const criar = (nome, opcoes) => db.objectStoreNames.contains(nome) || db.createObjectStore(nome, opcoes);
      criar('desenhos', { keyPath: 'id' });
      criar('meta', { keyPath: 'k' });
    };
    r.onsuccess = () => {
      // outra aba com versão mais nova precisa atualizar o banco: libera a conexão
      r.result.onversionchange = () => { r.result.close(); conexao = undefined; };
      ok(r.result);
    };
    r.onerror = () => falha(r.error);
  }));
}

async function tx(loja, modo, fn) {
  const db = await abrir();
  return new Promise((ok, falha) => {
    const t = db.transaction(loja, modo);
    const req = fn(t.objectStore(loja));
    t.oncomplete = () => ok(req && 'result' in req ? req.result : undefined);
    t.onerror = () => falha(t.error);
    t.onabort = () => falha(t.error);
  });
}

export const bd = {
  obter: (id) => tx('desenhos', 'readonly', (s) => s.get(id)),
  todos: () => tx('desenhos', 'readonly', (s) => s.getAll()),
  // só cria se ainda não existir: nunca sobrescreve um desenho (nem com duas abas abertas)
  criar: (rec) =>
    tx('desenhos', 'readwrite', (s) => {
      const r = s.get(rec.id);
      r.onsuccess = () => r.result || s.put(rec);
    }),
  // recusa favoritos; confere na mesma transação, para valer mesmo com duas abas abertas
  apagar: (id) =>
    tx('desenhos', 'readwrite', (s) => {
      const r = s.get(id);
      r.onsuccess = () => {
        if (r.result?.favorito) console.warn('Favorito protegido, não apagado:', id);
        else s.delete(id);
      };
    }),
  // lê e grava na mesma transação, para não sobrescrever mudanças de outro lugar
  atualizar: (id, mudancas) =>
    tx('desenhos', 'readwrite', (s) => {
      const r = s.get(id);
      r.onsuccess = () => r.result && s.put({ ...r.result, ...mudancas });
    }),
  meta: async (k, padrao) => (await tx('meta', 'readonly', (s) => s.get(k)))?.v ?? padrao,
  definirMeta: (k, v) => tx('meta', 'readwrite', (s) => void s.put({ k, v })),
};
