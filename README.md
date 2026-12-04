# AXIS

**Assistente de Lançamento** — ferramenta direta para organizar resultados de avaliações e preparar o lançamento no SIAP.

## Regra atual do produto — celular בלבד

O AXIS será utilizado exclusivamente pelo celular. A câmera do próprio aparelho fará a leitura dos cartões-resposta. Não exigir computador, extensão de Chrome ou Violentmonkey no fluxo do professor. O SIAP será integrado numa etapa posterior, também com foco no uso móvel.

Não criar assistentes longos, telas de cadastro, calibração por toques nos cantos, confirmação aluno por aluno ou menus que atrasem a leitura.

## Versões

### AXIS PWA 0.2 — leitor pelo celular
- Leitor de cartão-resposta incluído na tela principal do aplicativo instalável.
- Câmera traseira aberta dentro do PWA, com moldura fixa para posicionar a folha.
- Captura automática após detectar papel no enquadramento e estabilidade da imagem; não exige tocar nos cantos nem apertar o botão de foto.
- A moldura usa proporção aproximada de folha A4 e funciona como referência geométrica para a leitura; o cartão precisa ficar inteiro e alinhado dentro dela.
- A lista de estudantes pode ser importada automaticamente por QR Code a partir do SIAP; a colagem manual permanece como alternativa. O professor seleciona o estudante antes da leitura.
- A antiga transferência de turma por QR Code dependia do AXIS Bridge no computador e não faz parte do fluxo móvel definido atualmente.
- A importação por QR leva etapa, série, ano letivo, bimestre, turno, disciplina, nomes, chamadas e situação de transferência; alunos transferidos não ficam disponíveis para seleção.
- Quando a disciplina e a etapa são identificadas, o AXIS móvel pré-seleciona automaticamente o bloco/avaliação e carrega a distribuição de disciplinas e a quantidade de questões.
- Se o navegador móvel não oferecer `BarcodeDetector`, a leitura por QR exige abrir o PWA em um Chrome atualizado com permissão de câmera.
- A extensão lê automaticamente, na turma aberta no SIAP, a lista de estudantes, a disciplina e, quando disponível nos controles selecionados, a etapa, série/ano, ano letivo, bimestre e turno.
- O AXIS atualiza a leitura da turma quando a janela do aplicativo volta a ficar ativa, útil após trocar a turma ou a disciplina no SIAP.
- Gabarito e quantidade de questões configuráveis.
- O modelo atual mapeia até 40 questões em duas colunas de 20; para avaliações com até 20 questões usa somente a primeira coluna.
- A calibração manual pelos quatro cantos foi substituída pela moldura automática. A versão atual usa o enquadramento fixo e ainda precisa de validação física com cartões reais; correção de perspectiva livre não está validada.
- Modelo específico para o cartão SEDUC de 40 questões enviado: duas colunas de 20; avaliações com até 20 questões usam a coluna esquerda.
- Distribuição automática das disciplinas por bloco e etapa: Fundamental (Linguagens, Matemática, Ciências Humanas e Ciências da Natureza) e Médio (Linguagens, Matemática e suas Tecnologias, CHSA e Ciências da Natureza e suas Tecnologias).
- Nome da avaliação selecionado em catálogo pré-cadastrado, sem campo de digitação: as opções são geradas conforme a etapa e a área/bloco. A seleção preenche automaticamente bloco, quantidade de questões e disciplinas. No Ensino Técnico, há uma opção própria porque o modelo depende do curso.
- Aplica as quantidades de questões previstas no Caderno Orientador SEDUC/GO 2026. A distribuição de CHSA do Ensino Médio usa a sequência já conferida no gabarito fornecido; outros blocos com mais de uma disciplina pedem conferência da ordem numérica no primeiro uso.
- Ajustes manuais de intervalos são guardados no dispositivo e reaplicados nas próximas avaliações do mesmo bloco.
- Calcula e exibe os acertos separadamente por disciplina, além do total geral; não converte acertos em nota ou percentual.
- Correção local no navegador; resultados não são enviados a um servidor.
- Leitura experimental: a captura automática exige enquadramento e iluminação adequados; marcações duplas/duvidosas e questões em branco são sinalizadas. A detecção automática de estabilidade ainda precisa ser testada em diferentes celulares e condições de luz.
- O leitor móvel ainda não marca presença nem envia notas ao SIAP. É necessário integrar a comunicação com a página do SIAP e confirmar a liberação do campo antes de preparar notas.

### AXIS Web 0.1
- Aplicativo web responsivo.
- Colagem automática e leitura de CSV/TSV/TXT.
- Prévia dos estudantes identificados.
- Manifesto PWA e service worker.

### AXIS Bridge 0.5 — leitor OMR experimental da extensão
- A aba independente da extensão recebeu uma primeira interface de leitura e calibração.
- A câmera depende do navegador e do dispositivo; a versão recomendada para fotografar é a PWA no celular.
- A interface da extensão não registra presença nem envia resultados ao SIAP.
- A integração automática de chamada depende de identificar e validar os controles reais de frequência do SIAP. A nota só poderá ser preparada depois que o SIAP confirmar a presença e liberar o campo.

### AXIS Bridge 0.4
- O ícone da extensão abre o AXIS em uma aba própria, em tela completa.
- A conexão com a turma é feita em segundo plano pela extensão; não injeta botão, painel ou interface dentro do SIAP.
- A aba do aplicativo recebe a identificação da aba SIAP que estava ativa no momento da abertura.

### AXIS Bridge 0.3
- Extensão WebExtension com Manifest V3.
- Um único popup: turma detectada, colagem/importação e preparação.
- Lê a turma atualmente aberta no SIAP.
- Identifica a disciplina por controles e rótulos da própria página.
- Seleciona automaticamente a opção de planilha quando a disciplina é reconhecida sem ambiguidade.
- Só mostra seletor manual quando há mais de uma opção e não existe correspondência segura.
- Lê todas as abas de arquivos XLSX/XLSM e agrupa registros por exame/disciplina.
- Usa exclusivamente a coluna **Respostas corretas/Acertos** para o total; não usa Nota/Pontuação como quantidade de acertos.
- Converte valores por área apenas quando há um único valor de marca por questão e a soma das áreas confere exatamente com Respostas corretas.
- Aceita colagens tabuladas, CSV, Markdown, linhas nome/valor e pares em linhas separadas.
- Associação exata primeiro; aproximação somente com similaridade mínima de 0,88 e margem mínima de 0,08.
- Detecta nomes repetidos e valores inválidos.
- SIAP prevalece sobre a marca de transferência do arquivo; divergências são sinalizadas.
- Considera frequência: presente, ausente, mista, conflito ou não identificada.
- Não prepara notas de transferidos no SIAP, ausentes, frequência incerta ou campos bloqueados.
- Preserva a sequência de eventos do GPA 6.3/AXIS 7.0 para atualizar o campo e recalcular a porcentagem no SIAP.
- Não aciona o botão SALVAR.
- Não envia nomes nem notas para servidores.

## Dependência de QR Code

- `bridge/qrcode-generator.js` é a biblioteca qrcode-generator de Kazuhiko Arase, distribuída sob licença MIT. O código é executado localmente na página da extensão para criar o QR de transferência.

## Fluxo atual de leitura no celular

1. Abra o AXIS instalado no celular.
2. Carregue a lista de estudantes e selecione o estudante correspondente ao cartão.
3. Configure a avaliação e o gabarito.
4. Inicie a câmera traseira e posicione a folha inteira dentro da moldura.
5. O AXIS aguarda a imagem estabilizar, captura automaticamente e lê as marcações.
6. Confira os acertos gerais e por disciplina; questões duvidosas permanecem sinalizadas.

A integração com o SIAP ainda não está concluída. O fluxo legado de extensão/desktop está fora da arquitetura atual e não deve ser usado como requisito para a leitura móvel.

## Arquivos principais

- `index.html`: aplicativo web independente e leitor móvel de cartões.
- `core/card-reader.js`: leitor OMR com calibração genérica e modelo específico de 40 questões SEDUC.
- `core/axis-engine.js`: motor compartilhado de normalização, leitura, planilhas EvalBee, conversão por área e associação.
- `core/card-reader.js`: núcleo inicial de leitura óptica (OMR) com calibração por imagem.
- `manifest.json`: extensão de navegador.
- `bridge/app.html` e `bridge/app.js`: interface independente do AXIS Bridge, incluindo leitor experimental de cartões.
- `bridge/content.js`: leitura do SIAP, disciplina, frequência e preparação dos campos.
- `manifest.webmanifest` e `sw.js`: instalação PWA e shell offline.

## Instalação para teste

- **Chrome / Edge / navegadores Chromium:** baixe o ZIP, extraia a pasta e carregue a pasta principal em `chrome://extensions` ou `edge://extensions`, com o modo de desenvolvedor ativado.
- Ao clicar no ícone do AXIS com o SIAP aberto, a extensão tenta carregar a integração diretamente na aba atual e abre o aplicativo independente. O comando **RELER TURMA DO SIAP / GERAR QR** permite repetir a leitura sem fechar o AXIS.
- **Firefox:** use o arquivo `manifest.firefox.json` como `manifest.json` dentro de uma cópia da pasta da extensão e carregue temporariamente em `about:debugging#/runtime/this-firefox`. Para uso permanente, será necessário assinar/distribuir a extensão pelo canal de complementos do Firefox.
- **Safari:** a WebExtension serve como base, mas requer empacotamento como Safari Web Extension em um aplicativo Apple.

O aplicativo web funciona em navegadores modernos, mas a instalação PWA e a instalação permanente da extensão dependem do suporte de cada navegador e sistema.

## Formatos

O AXIS Bridge 0.3 aceita XLSX, XLSM, CSV, TSV e TXT. O formato binário legado XLS ainda não está incluído nesta extensão; abra esse arquivo no Excel e salve como XLSX ou CSV. O aplicativo web independente mantém o seu leitor de planilhas separado.

## Segurança e limites

- Uma turma aberta por vez.
- SIAP prevalece para situação de transferência e frequência.
- Aproximações de nome são conservadoras.
- Campos bloqueados ou alunos com frequência incerta não são alterados.
- O botão oficial SALVAR nunca é acionado.
- A associação e as regras foram testadas com dados simulados. A validação final precisa acontecer numa turma real do SIAP, pois os seletores dependem da estrutura atual da página. Não considerar pronto para lançamento oficial antes desse teste.

## Privacidade

Nomes e notas são processados no navegador. Não são enviados ao repositório, banco de dados ou serviço remoto.
