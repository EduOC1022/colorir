# 🎨 Colorir

**Jogar:** https://eduoc1022.github.io/colorir/ (dá para instalar no celular)

Jogo de colorir por números no navegador, sem anúncios e sem dependências.
HTML + CSS + JavaScript puro, sem build. App instalável que funciona offline (PWA),
com tudo salvo no próprio navegador do usuário.

## Como jogar

Cada imagem vira um quebra-cabeça: cada área tem um número; escolha a cor na paleta e
toque nas áreas com aquele número. Ao acertar, a área revela as cores originais.

- 💡 dica: dá zoom numa área que falta da cor escolhida
- os números aparecem conforme você dá zoom; ao terminar uma cor, passa para a próxima
- arraste para mover; roda do mouse ou pinça (2 dedos) para zoom; `+`, `-`, `0` no teclado
- "Abrir imagem…" transforma qualquer imagem do computador em colorir por números

## De onde vêm os desenhos

- **Pinturas famosas** em domínio público (Van Gogh, Hokusai, Vermeer, Monet, Klimt,
  da Vinci...), baixadas do [Wikimedia Commons](https://commons.wikimedia.org) em boa
  resolução (1400 px). Lista em `pinturas/pinturas.json`. Para incluir outra, adicione o
  nome exato do arquivo no Commons (confira se é domínio público).
- **Mandalas coloridas** criadas pelo próprio app (`js/fontes.js`): simetria radial,
  paletas harmônicas, sem limite e funcionam offline.

"✨ Mais desenhos" acrescenta um lote de **5** (3 pinturas + 2 mandalas, intercaladas;
as 47 pinturas duram 16 lotes, depois vêm só mandalas). Cada desenho aparece assim que fica
pronto e o lote inteiro leva cerca de **5–12 s** (depende da internet). Enquanto carrega, a grade mostra cartões "esqueleto" animados
no lugar dos desenhos e o botão mostra o progresso ("Carregando desenhos… 2/5"); ele volta
a ficar disponível quando o lote termina.

### Por que não IA?
Testamos o Pollinations.ai (gratuito, sem chave): o limite é **1 imagem a cada ~45 s**,
ou seja, ~3,7 min para um lote de 5. As pinturas do Commons levam 0,5–2 s cada e as mandalas
~0,15 s. Com uma chave paga de IA dá para voltar a gerar por IA (fonte separada em `js/fontes.js`).

## Seus desenhos e favoritos

- Limite de **100 desenhos sem pintar**.
- **⭐ Favoritos**: até **30** (pintados ou não), cada desenho uma vez só (sem cópias).
  Com 30, para guardar outro é preciso liberar um espaço, podendo baixar o desenho antes.
- Desenhos já pintados que não estão nos favoritos saem da lista quando você pede mais desenhos.
- Na grade: não começado aparece só com contorno; em andamento, como você deixou; completo, colorido.

## App instalável e offline (PWA)

- Tudo fica no navegador (IndexedDB), incluindo as imagens baixadas.
- `manifest.webmanifest` + ícones: dá para instalar (botão "Instalar app" ou menu do navegador).
- `sw.js` (service worker): o app abre offline.
- **Ao publicar uma mudança, aumente `VERSAO` em `sw.js`**: o app mostra "Nova versão disponível".

## Por dentro

- `js/acervo.js`: lotes, limites, favoritos e preparo dos desenhos; `js/bd.js`: IndexedDB
- `js/fontes.js`: download das pinturas (normal e HD) e miniatura sem cor
- `js/mandala.js`: mandalas como formas vetoriais
- `js/analise.js` + `js/numeros-worker.js`: preparam o desenho num Web Worker
- `js/numeros-gerador.js`: divide em áreas.
  - Pinturas: k-means reduz a K cores, filtros de maioria alisam as bordas e áreas pequenas
    ou finas são fundidas.
  - Mandalas: cada forma é pintada com uma cor-código num mapa de 2000 px, então as áreas
    seguem o desenho exato, sem depender da análise da imagem.
- `js/contornos.js`: transforma as divisões em linhas vetoriais. Cada fronteira é traçada uma
  vez só e usada pelas duas áreas vizinhas (sem linha dupla nem fresta).
- `js/numeros.js`: o jogo. Redesenha tudo na resolução da tela a cada zoom (só o que está
  visível), por isso linhas e números ficam sempre nítidos.
- `js/pintura.js`: pintura livre (para desenhos preto e branco enviados)

### Alta resolução
Ao abrir uma pintura, o app baixa uma versão de até **3200 px** em segundo plano (o original
precisa ser maior que a versão normal). Dá para pintar enquanto ela carrega. As 15 últimas
ficam guardadas. Mandalas são vetoriais, nítidas em qualquer zoom.

### Cuidado: versões da divisão (`seg`)
O progresso salvo depende da divisão em áreas. Por isso cada desenho guarda a versão usada:
os já começados continuam na antiga, e os não começados passam para a atual (`SEG_ATUAL`) ao
serem abertos. **Nunca altere o resultado de uma versão já publicada; crie uma nova.**

## Rodar localmente

```bash
python3 -m http.server 8000
```

Depois abra http://localhost:8000.

## Publicar (GitHub Pages)

Publicado no GitHub Pages (repositório público, gratuito): *Settings → Pages → Deploy from
branch → `main` / root*. Cada `git push` atualiza o site em 1–2 minutos.
