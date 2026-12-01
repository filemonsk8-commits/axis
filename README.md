# AXIS

**Assistente de Lançamento** — ferramenta simples para organizar resultados de avaliações e preparar o lançamento no SIAP.

## Princípio do produto

O professor abre o SIAP, abre o AXIS Bridge, cola ou importa os resultados e prepara o lançamento. Sem assistentes longos, sem confirmação aluno por aluno e sem menus que atrapalhem o trabalho.

## Estado atual

### AXIS 0.1 — aplicativo web
- Tela principal responsiva.
- Colagem com leitura automática.
- Importação de CSV, TSV e TXT.
- Importação de Excel no aplicativo web.
- Leitura e organização de resultados no próprio navegador.
- Manifesto de aplicativo e service worker.

### AXIS Bridge 0.2 — integração com SIAP
- Extensão WebExtension com Manifest V3.
- Popup único para colar/importar resultados.
- Detecta automaticamente a turma aberta no SIAP.
- Lê chamadas, nomes, situação de transferência, frequência e campos liberados.
- Associação exata e aproximação conservadora, usando o motor compartilhado.
- Importa XLSX e XLSM localmente, sem carregar código remoto.
- Prepara campos elegíveis de acertos.
- Pula alunos transferidos no SIAP, ausentes, frequência não identificada ou conflitante, campos bloqueados e associações incertas.
- SIAP prevalece sobre a informação de transferência do arquivo; divergências são sinalizadas.
- Não aciona o botão oficial SALVAR.
- Não envia nomes ou notas para servidores.

## Fluxo do professor

1. Abra a turma no SIAP.
2. Abra o AXIS Bridge pelo ícone da extensão.
3. Cole os resultados ou importe o arquivo.
4. O AXIS associa os estudantes e prepara os campos elegíveis.
5. Confira o resumo e faça o salvamento oficial no SIAP.

A intenção é manter esse fluxo curto. A extensão não administra várias turmas ao mesmo tempo: trabalha com a turma que já está aberta no SIAP.

## Instalação para teste

A pasta principal deste repositório contém o manifesto da extensão e também a aplicação web.

- **Chrome / Edge / navegadores Chromium:** baixe o ZIP do repositório, extraia a pasta e carregue a pasta principal em `chrome://extensions` / `edge://extensions`, com o modo de desenvolvedor ativado.
- **Firefox:** carregue temporariamente o manifesto em `about:debugging#/runtime/this-firefox`. Para uso permanente, a extensão deverá ser assinada/distribuída pelo canal de complementos do Firefox.
- **Safari:** o mesmo código da extensão serve de base, mas a distribuição exige empacotamento como Safari Web Extension dentro de um aplicativo Apple.

O aplicativo web permanece acessível em todos os navegadores modernos, mesmo quando não houver suporte à instalação nativa de extensão ou PWA.

## Arquitetura

- `index.html`: aplicativo web.
- `core/axis-engine.js`: motor compartilhado de leitura, normalização e associação.
- `manifest.json`: extensão de navegador.
- `bridge/popup.html` e `bridge/popup.js`: interface rápida do professor.
- `bridge/content.js`: leitura da turma e preparação de campos no SIAP.
- `manifest.webmanifest` e `sw.js`: instalação PWA e shell offline.

A aplicação é estática e não exige conta, banco de dados ou serviço proprietário. Os dados da avaliação ficam na memória da sessão.

## Regras de segurança

- Uma turma aberta por vez.
- A situação de transferência no SIAP prevalece.
- Ausência ou frequência incerta não recebe nota automaticamente.
- Campo bloqueado não é alterado.
- Correspondência aproximada só é aceita acima do limiar e com margem segura.
- O código nunca aciona o botão SALVAR.

## Limites ainda conhecidos

A ponte foi construída sobre os seletores e regras recuperados das versões anteriores do GPA. Ainda precisa de validação na tela real do SIAP, especialmente em variações de turma, frequência e estado de liberação. Não considerar o AXIS pronto para uso oficial antes dos testes reais.

A compatibilidade de extensão varia por navegador. A WebExtension compartilha a maior parte do código, mas Firefox e Safari têm diferenças de empacotamento e APIs. Em Safari, o empacotamento final precisa de Xcode e distribuição Apple.

## Privacidade

O processamento ocorre no navegador. Nomes e notas não são enviados ao repositório, banco de dados ou serviço remoto.
