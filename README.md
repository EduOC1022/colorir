# 🎨 Colorir

**Jogar:** https://eduoc1022.github.io/colorir/ (dá para instalar no celular)

Jogo de colorir no navegador, por números ou de forma livre, sem anúncios e sem dependências.
HTML + CSS + JavaScript puro, sem build. App instalável que funciona offline (PWA),
com tudo salvo no próprio navegador do usuário.

## Como jogar

Cada imagem vira um quebra-cabeça: cada área tem um número; escolha a cor na paleta e
toque nas áreas com aquele número. Ao acertar, a área revela as cores originais.

Se preferir, toque em **🎨 Livre** (junto das cores) e pinte as mesmas áreas com as cores que
quiser. Dá para trocar de forma a qualquer momento, até com o desenho pronto. Cada uma tem o
próprio progresso: pintar ou recomeçar uma não muda a outra.

- 💡 dica: dá zoom numa área que falta da cor escolhida
- os números aparecem conforme você dá zoom; ao terminar uma cor, passa para a próxima
- arraste para mover; roda do mouse ou pinça (2 dedos) para zoom; `+`, `-`, `0` no teclado
- "Abrir imagem…": imagem colorida pode ser pintada das duas formas; desenho preto e branco
  vira só pintura livre

## De onde vêm os desenhos

- **Pinturas famosas** em domínio público (Van Gogh, Hokusai, Vermeer, Monet, Klimt,
  da Vinci...), baixadas do [Wikimedia Commons](https://commons.wikimedia.org) em boa
  resolução (1400 px). Lista em `pinturas/pinturas.json`. Para incluir outra, adicione o
  nome exato do arquivo no Commons (confira se é domínio público).
- **30 mandalas** do livro "Mandala Coloring Pages for Adults", de
  [Peaksel](https://commons.wikimedia.org/wiki/File:Mandala_Coloring_Pages_for_Adults_-_Printable_Coloring_Book.pdf),
  licença [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.pt-br), coloridas
  para este app (as versões coloridas usam a mesma licença). A fonte aparece no canto inferior
  direito: nos cartões da galeria, numa etiqueta com links na tela do jogo (fora da folha) e
  dentro da imagem baixada, que circula fora do app (a prévia mostra antes de baixar). **Não remova o crédito.**
  Detalhes em [mandalas/LICENCA.md](mandalas/LICENCA.md).

"✨ Mais desenhos" acrescenta um lote de **5** (3 pinturas + 2 mandalas, intercaladas; se
faltar de um tipo, completa com o outro). Quando todos os 77 já apareceram, voltam os que
saíram da lista, nunca um que ainda está nela. É preciso ter internet para trazer novos. Cada desenho aparece assim que fica
pronto e o lote inteiro leva cerca de **5–12 s** (depende da internet). Enquanto carrega, a grade mostra cartões "esqueleto" animados
no lugar dos desenhos e o botão mostra o progresso ("Carregando desenhos… 2/5"); ele volta
a ficar disponível quando o lote termina.

### Antes de acrescentar imagens
Confira a licença. **Colocar a fonte não dá permissão de uso:** só use material em domínio
público ou com licença que permita publicar e adaptar.

## Seus desenhos e favoritos

- Limite de **100 desenhos sem pintar**.
- **⭐ Favoritos**: até **30** (pintados ou não), cada desenho uma vez só (sem cópias).
  Com 30, para guardar outro é preciso liberar um espaço, podendo baixar o desenho antes.
- Desenhos já pintados que não estão nos favoritos saem da lista quando você pede mais
  desenhos. Se uma das formas ainda está em andamento, o desenho fica.
- A grade mostra a última forma escolhida ou, se ela não foi começada, a outra.
- Na grade: não começado aparece só com contorno; em andamento, como você deixou; completo, colorido.

## App instalável e offline (PWA)

- Tudo fica no navegador (IndexedDB), incluindo as imagens baixadas.
- `manifest.webmanifest` + ícones: dá para instalar (botão "Instalar app" ou menu do navegador).
- `sw.js` (service worker): o app abre offline.
- A cada versão nova, o app mostra "Nova versão disponível" (ver "Versões e publicação").

## Por dentro

- `js/acervo.js`: lotes, limites, favoritos e preparo dos desenhos; `js/bd.js`: IndexedDB
- `js/fontes.js`: download das pinturas (normal e HD) e miniatura sem cor
- `js/mandala.js`: lista, leitura, desenho e crédito das mandalas
- `mandalas/*.svg`: arte original em vetor + cores e áreas (em `<metadata>`)
- `ferramentas/`: scripts que geraram as mandalas (ver abaixo)
- `js/analise.js` + `js/numeros-worker.js`: preparam o desenho num Web Worker
- `js/numeros-gerador.js`: divide em áreas.
  - Pinturas: k-means reduz a K cores, filtros de maioria alisam as bordas e áreas pequenas
    ou finas são fundidas.
  - Mandalas: o ponto e a cor de cada área já vêm no SVG, então a área nº X é a mesma em
    qualquer navegador. Cada uma avança por baixo do traço até a vizinha, e a cor é
    multiplicada sobre a arte, por isso não vaza e o traço continua intacto.
- `js/contornos.js`: transforma as divisões em linhas vetoriais. Cada fronteira é traçada uma
  vez só e usada pelas duas áreas vizinhas (sem linha dupla nem fresta).
- `js/numeros.js`: o jogo. Redesenha tudo na resolução da tela a cada zoom (só o que está
  visível), por isso linhas e números ficam sempre nítidos.
- `js/livre-areas.js`: pintura livre dos desenhos numerados, nas mesmas áreas do jogo. No banco,
  fica em `pinturaLivre` (`estado`, `pct` e `retrato`), separada do progresso por números.
  `forma` guarda a última escolha.
- `js/pintura.js`: pintura livre dos desenhos preto e branco enviados

### Alta resolução
Ao abrir uma pintura, o app baixa uma versão de até **3200 px** em segundo plano (o original
precisa ser maior que a versão normal). Dá para pintar enquanto ela carrega. As 15 últimas
ficam guardadas. Mandalas são vetoriais, nítidas em qualquer zoom.

### Como as mandalas foram geradas
`mandalas-extrair.py` lê as formas vetoriais do PDF (descomprimido com o Ghostscript) e
`mandalas-colorir.mjs` agrupa as áreas pela simetria, escolhe as cores e grava os SVGs.
**Não gere de novo as mandalas já publicadas** (a verificação impede): a ordem das áreas mudaria e estragaria o
progresso salvo. Para novas versões, use outros nomes de arquivo.

### Cuidado: versões da divisão (`seg`)
O progresso salvo depende da divisão em áreas. Por isso cada desenho guarda a versão usada:
os já começados (em qualquer uma das formas) continuam na antiga, e os não começados passam para a atual (`SEG_ATUAL`) ao
serem abertos. **Nunca altere o resultado de uma versão já publicada; crie uma nova.**

## Rodar localmente

```bash
python3 -m http.server 8000
```

Depois abra http://localhost:8000.

## Versões e publicação

### Regra principal
**Nenhuma atualização pode apagar, trocar ou fazer perder o progresso dos favoritos.**
- `js/bd.js` recusa apagar favoritos e não tem função para limpar tudo.
- Mudança nos dados de quem já usa o app: acrescente um item em `MIGRACOES` (`js/acervo.js`).
  Nunca edite nem remova um item já publicado.
- Formato que deixou de ser usado: guarde em `js/legado/` o código que o abre.
- Não altere mandalas, divisões em áreas ou arquivos de `js/legado/` já publicados. Crie novos.

### Como publicar
1. Escolha o número (regras no [CHANGELOG.md](CHANGELOG.md)) e atualize `js/versao.js`,
   `sw.js` e o topo do `CHANGELOG.md`.
2. Rode a verificação. Se ela reclamar, **não publique**:
   ```bash
   node --no-warnings ferramentas/verificar.mjs
   ```
   Se criou mandalas ou outra versão da divisão em áreas, registre antes com `--congelar`.
3. Teste a atualização a partir da versão publicada, com favoritos (novos, começados e prontos).
4. Faça o commit, crie a tag (ex.: `v1.0.1`) e envie os dois:
   ```bash
   git push --follow-tags
   ```
   As tags permitem ver ou recuperar qualquer versão. Para voltar atrás, publique o código
   antigo **com um número novo**, sem remover migrações nem proteções, e só depois de
   confirmar que ele abre os dados atuais.

## Publicar (GitHub Pages)

Publicado no GitHub Pages (repositório público, gratuito): *Settings → Pages → Deploy from
branch → `main` / root*. Cada `git push` atualiza o site em 1–2 minutos.
