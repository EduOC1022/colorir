// Confere se dá para publicar sem perder favoritos nem progresso de ninguém.
//
//   node --no-warnings ferramentas/verificar.mjs             confere tudo
//   node --no-warnings ferramentas/verificar.mjs --congelar  registra itens NOVOS
//
// --congelar nunca troca o registro de um item existente.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gerar, SEG_ATUAL } from '../js/numeros-gerador.js';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const ler = (f) => readFileSync(join(raiz, f), 'utf8');
const listar = (p) => readdirSync(join(raiz, p), { recursive: true }).map((f) => `${p}/${String(f).replaceAll('\\', '/')}`);
const sha = (dados) => createHash('sha256').update(dados).digest('hex');
const erros = [];
const conferir = (ok, erro) => { if (!ok) erros.push(erro); };

// 1. mesma versão em todos os lugares
const achar = (texto, re) => texto.match(re)?.[1];
const versao = achar(ler('js/versao.js'), /VERSAO = '([^']+)'/);
conferir(/^\d+\.\d+\.\d+$/.test(versao), `versão inválida em js/versao.js: ${versao}`);
conferir(achar(ler('sw.js'), /VERSAO = '([^']+)'/) === versao, `sw.js precisa estar na versão ${versao}`);
conferir(achar(ler('CHANGELOG.md'), /^## (\d+\.\d+\.\d+)/m) === versao, `o topo do CHANGELOG.md precisa ser a versão ${versao}`);

// 2. tudo o que o app usa entra no cache offline
const sw = ler('sw.js');
const codigo = listar('js').filter((f) => f.endsWith('.js'));
for (const f of [...codigo, ...listar('css').filter((f) => f.endsWith('.css'))]) {
  conferir(sw.includes(`'${f}'`), `${f} não está na lista do sw.js`);
}

// 3. nenhum código apaga o banco inteiro; só bd.js apaga desenhos, e recusa favoritos
for (const f of codigo) {
  const t = ler(f);
  conferir(!/deleteDatabase|deleteObjectStore/.test(t), `${f} apaga o banco ou uma loja`);
  if (f === 'js/bd.js') {
    conferir(!/\.clear\(/.test(t), 'js/bd.js não pode limpar lojas inteiras');
    conferir(/result\?\.favorito\)[^;]*;\s*else s\.delete/.test(t), 'js/bd.js: apagar() precisa recusar favoritos');
    conferir((t.match(/\.delete\(/g) || []).length === 1, 'js/bd.js: só apagar() pode apagar desenhos');
  } else conferir(!/indexedDB|objectStore/.test(t), `${f} acessa o banco sem passar por js/bd.js`);
}

// 4. itens congelados: se mudarem, o progresso salvo deixa de servir
const atuais = {};
for (const f of [...listar('mandalas').filter((f) => f.endsWith('.svg')), ...listar('js/legado').filter((f) => f.endsWith('.js'))]) {
  atuais[f] = sha(readFileSync(join(raiz, f)));
}
// cada versão da divisão em áreas precisa dar sempre o mesmo resultado
for (let v = 1; v <= SEG_ATUAL; v++) {
  const { W, H, px } = imagemDeTeste();
  const r = gerar(px, W, H, 12, undefined, v);
  atuais[`divisão em áreas v${v}`] = sha(Buffer.concat([r.rot, r.corDaRegiao].map((a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength))));
}
const arquivo = join(raiz, 'ferramentas/congelados.json');
const registro = existsSync(arquivo) ? JSON.parse(readFileSync(arquivo, 'utf8')) : {};
const congelar = process.argv.includes('--congelar');
for (const [nome, hash] of Object.entries(atuais)) {
  if (!(nome in registro) && congelar) registro[nome] = hash;
  conferir(nome in registro, `item novo sem registro: ${nome} (rode com --congelar)`);
}
for (const [nome, hash] of Object.entries(registro)) {
  conferir(nome in atuais, `item congelado sumiu: ${nome}`);
  if (nome in atuais) conferir(atuais[nome] === hash, `item congelado mudou: ${nome} (desfaça e crie um item novo)`);
}
if (congelar) writeFileSync(arquivo, `${JSON.stringify(registro, null, 1)}\n`);

if (erros.length) {
  console.error(`NÃO PUBLIQUE. ${erros.length} problema(s):\n- ${erros.join('\n- ')}`);
  process.exit(1);
}
console.log(`Versão ${versao} pronta para publicar (${Object.keys(registro).length} itens congelados conferidos).`);

// Imagem colorida fixa, com formas e um pouco de ruído.
function imagemDeTeste() {
  const W = 480, H = 360, px = new Uint8ClampedArray(W * H * 4);
  let s = 42;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0;
    const ruido = (s >>> 16) % 25, j = (y * W + x) * 4;
    const dentro = (x - 160) ** 2 + (y - 150) ** 2 < 9000;
    px[j] = (dentro ? 200 : (x * 255) / W) + ruido;
    px[j + 1] = ((x >> 5) + (y >> 5)) % 3 * 70 + ruido;
    px[j + 2] = (dentro ? 40 : (y * 255) / H) + ruido;
    px[j + 3] = 255;
  }
  return { W, H, px };
}
