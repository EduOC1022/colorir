// Service worker: deixa o app instalável e funcionando offline.
//
// - "casca" do app (HTML, CSS, JS, ícones, catálogos) é pré-baixada e servida do cache.
// - os desenhos (pinturas e mandalas) ficam no IndexedDB, não passam por aqui.
//
// Cada publicação precisa de uma VERSAO nova, igual à de js/versao.js e do CHANGELOG.md
// (confira com ferramentas/verificar.mjs). É isso que faz o app se atualizar.
// Atualizar só troca os arquivos do app: os desenhos e favoritos não são tocados aqui.
const VERSAO = '1.2.0';
const CASCA = `colorir-casca-${VERSAO}`;

const ARQUIVOS = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/estilo.css',
  'js/app.js',
  'js/acervo.js',
  'js/bd.js',
  'js/fontes.js',
  'js/mandala.js',
  'js/livre-areas.js',
  'js/analise.js',
  'js/contornos.js',
  'js/numeros.js',
  'js/numeros-gerador.js',
  'js/numeros-worker.js',
  'js/pintura.js',
  'js/versao.js',
  'js/legado/analise.js',
  'js/legado/contornos.js',
  'js/legado/mandala.js',
  'js/legado/numeros-gerador.js',
  'js/legado/numeros-worker.js',
  'pinturas/pinturas.json',
  'icones/icone.svg',
  'icones/icone-192.png',
  'icones/icone-512.png',
  'icones/maskable-512.png',
  'icones/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  // 'reload' ignora o cache HTTP: sem isso, a nova versão poderia ser instalada
  // misturada com arquivos antigos (o GitHub Pages os mantém em cache por 10 min)
  e.waitUntil(caches.open(CASCA).then((c) => c.addAll(ARQUIVOS.map((a) => new Request(a, { cache: 'reload' })))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((nomes) => Promise.all(
        nomes.filter((n) => n.startsWith('colorir-casca-') && n !== CASCA).map((n) => caches.delete(n)),
      ))
      .then(() => self.clients.claim()),
  );
});

// O app pede para ativar a nova versão quando o usuário toca em "Atualizar".
self.addEventListener('message', (e) => {
  if (e.data === 'atualizar') self.skipWaiting();
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return; // Wikimedia e outros sites: direto na rede

  // Navegação: sempre abre o app (mesmo offline)
  if (req.mode === 'navigate') {
    e.respondWith(caches.match('index.html').then((r) => r || fetch(req)));
    return;
  }

  // Casca do app: cache primeiro, rede como reserva
  e.respondWith(caches.match(req).then((r) => r || fetch(req)));
});
