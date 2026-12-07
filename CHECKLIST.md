# AXIS — Checklist de desenvolvimento

Última atualização: 07/12/2026

## Regra fixa do projeto

- O AXIS é um aplicativo de uso exclusivo no celular.
- A leitura dos cartões usa a câmera do próprio aparelho.
- Não depender de computador, extensão de Chrome ou Violentmonkey no fluxo do professor.
- A integração com o SIAP será planejada para uso móvel e não faz parte da primeira entrega de leitura.
- O professor não deve marcar cantos, calibrar manualmente ou tocar para fotografar.
- O professor continua responsável por conferir pendências e por qualquer salvamento oficial no SIAP.

## Prioridade 1 — Leitura automática do cartão

### Implementado no código

- [x] Interface de câmera traseira com `getUserMedia`.
- [x] Moldura visual vertical com proporção aproximada de folha A4.
- [x] Corte central da imagem para a área de enquadramento.
- [x] Recorte acompanha a moldura útil (margem interna de 5%), preservando a proporção do cartão no modelo OMR.
- [x] Solicitação de resolução e proporção vertical para a câmera traseira, com foco contínuo quando o aparelho oferece suporte.
- [x] Análise contínua de luminosidade, contraste, bordas, movimento e nitidez (variância do Laplaciano).
- [x] Bloqueio de captura em condições extremas de exposição e baixa nitidez.
- [x] Espera de estabilidade antes da captura automática, ampliada para 1,7 segundo.
- [x] Captura automática após 1,4 segundo de estabilidade.
- [x] Envio automático da imagem capturada ao leitor OMR existente.
- [x] Coordenadas de amostragem OMR recalculadas para o recorte interno de 5%, mantendo os centros das bolhas alinhados ao cartão original.
- [x] Disparo automático da correção sem botão adicional.
- [x] Remoção da calibração manual por quatro toques.
- [x] Remoção do botão de QR que dependia de uma tela de computador.
- [x] Atualização da versão do cache PWA para `axis-shell-v23`.
- [x] Correção do ciclo de animação: ao pausar/encerrar a câmera, a análise não agenda novos ciclos.
- [x] Compilação sintática do JavaScript inline sem erros após as alterações.

- [x] Inicialização adaptativa da câmera: tenta preferências de resolução sem impor proporção fixa e usa alternativas quando um navegador/dispositivo rejeita a primeira configuração.
- [x] Aplicar foco, exposição e balanço de branco contínuos somente quando o aparelho informa suporte.
- [x] Exibir a resolução efetivamente fornecida pela câmera para facilitar diagnóstico entre dispositivos.

### Ainda pendente — não marcar como concluído antes de validar

- [ ] Testar abertura e permissão da câmera em Android real.
- [ ] Testar captura automática em diferentes iluminações e fundos.
- [ ] Ajustar os limiares de detecção com cartões reais.
- [ ] Validar foco, nitidez, sombras e reflexos antes de aceitar uma captura.
- [ ] Validar se a folha fica corretamente alinhada na moldura.
- [ ] Testar cartões inclinados; a versão atual usa enquadramento fixo e ainda não detecta os quatro cantos físicos nem corrige perspectiva livre.
- [ ] Conferir a leitura das bolhas em cartões reais conhecidos.
- [ ] Validar questões em branco, marcações duplas e casos duvidosos.
- [ ] Comparar o resultado automático com correção manual de referência.

## Próximas prioridades

### Prioridade 2 — Gabaritos e correção por disciplina

- [x] Conferir visualmente o cartão de Ciências Humanas da 1ª série enviado: 40 questões em duas colunas de 20.
- [x] Registrar para esse modelo a distribuição Filosofia 1–5, Geografia 6–20, História 21–35 e Sociologia 36–40.
- [ ] Conferir todos os demais modelos de cartão da SEDUC Goiás.
- [ ] Validar a quantidade de questões por etapa e bloco.
- [ ] Validar a posição numérica das questões de cada disciplina.
- [ ] Testar a separação dos acertos por disciplina.

### Prioridade 3 — Turmas e estudantes no celular

- [x] Criar cadastro de turmas diretamente no celular.
- [x] Adicionar estudantes individualmente ou colar uma lista completa.
- [x] Salvar turmas e estudantes localmente no aparelho, sem depender do computador.
- [x] Reabrir a última turma cadastrada e selecionar estudantes para leitura.
- [x] Excluir transferidos/inativos da seleção de leitura, mantendo seus registros na lista.
- [x] Importar listas no celular a partir de CSV, TSV e TXT, detectando separador e coluna de nome/chamada; planilhas Excel devem ser exportadas como CSV.
- [x] Manter a associação da leitura ao estudante selecionado no cadastro local.
- [ ] Validar a associação em leituras reais e preservar histórico entre avaliações.
- [ ] Preservar situação de transferência.
- [x] Evitar duplicidades de nomes/chamada na importação e no cadastro local (normalização de nomes já aplicada).

### Prioridade 4 — Integração com o SIAP pelo celular

- [ ] Estudar a navegação e os campos do SIAP em navegador móvel.
- [ ] Identificar chamada e liberação de campos.
- [ ] Preparar acertos sem acionar o botão oficial SALVAR.
- [ ] Validar o fluxo real antes de qualquer uso oficial.

## Acessibilidade e cadastro móvel

- [x] Aumentar fontes de textos, campos, botões, tabelas e instruções para leitura confortável no celular.
- [x] Criar área visível de cadastro de turma e estudantes.
- [x] Persistir cadastros localmente no navegador do aparelho.
- [ ] Avaliar contraste e legibilidade em diferentes tamanhos de tela.

## Histórico desta entrega

- 2026-12-04 — Criada a câmera com moldura, captura por estabilidade e correção automática inicial.
- 2026-12-04 — Removida da tela principal a transferência QR que exigia computador.
- 2026-12-04 — Atualizado o cache do PWA e a documentação para a arquitetura móvel.
- 2026-12-04 — Melhorado o enquadramento para acompanhar a moldura, solicitada câmera vertical, adicionado bloqueio por nitidez/exposição e corrigido o ciclo da câmera ao pausar.
- 2026-12-04 — Conferido o cartão de Ciências Humanas da 1ª série e ajustadas as coordenadas OMR para o recorte interno da câmera.


- 2026-12-04 — Fontes e controles ampliados; criado cadastro local de turmas e estudantes no celular; cache atualizado para v23.


## Gabarito visual por bolinhas (04/12/2026)
- [x] Substituir digitação da sequência de letras por grade visual de alternativas A–E.
- [x] Uma bolinha por alternativa em cada questão; apenas uma resposta correta selecionada por questão.
- [x] Mostrar progresso de respostas marcadas em relação ao total configurado.
- [x] Salvar automaticamente cada toque na configuração local e restaurar o gabarito salvo.
- [x] Recriar a grade conforme a quantidade de questões selecionada (até 40).
- [ ] Teste físico no celular, incluindo marcação, restauração e correção de um cartão real.


## Importação de listas no celular (04/12/2026)
- [x] Adicionar seletor de arquivo CSV/TSV/TXT diretamente no cadastro da turma.
- [x] Interpretar campos CSV entre aspas e delimitadores por vírgula, ponto e vírgula ou tabulação.
- [x] Reconhecer cabeçalhos comuns de nome/estudante/aluno e número/chamada.
- [x] Preservar indicação de transferido/inativo quando presente em outra coluna.
- [x] Exigir revisão e salvamento da lista pelo professor após a importação.
- [x] Limitar o arquivo a 2 MB e processá-lo localmente, sem enviar a lista para servidor.
- [x] Atualizar cache do PWA para v25.
- [ ] Testar importação com arquivos reais exportados do Excel/Google Planilhas no Android.


## Feedback visual do leitor (04/12/2026)
- [x] Criar painel de progresso visível com etapa, percentual e descrição.
- [x] Mostrar estados de abertura da câmera, procura do cartão, estabilização, captura e leitura das marcações.
- [x] Informar que o cartão foi detectado e orientar a manter o celular parado.
- [x] Mostrar conclusão com total de acertos e orientação para conferir dúvidas.
- [x] Mostrar erro ou pausa como estado explícito, em vez de deixar a interface sem explicação.
- [x] Atualizar cache PWA para v26.
- [x] Validar sintaxe do JavaScript inline após as alterações.
- [ ] Testar a sequência visual em Android real e ajustar o texto/tempo conforme a experiência.


## Compatibilidade entre dispositivos móveis (04/12/2026)
- [x] Remover exigência de proporção fixa na solicitação da câmera.
- [x] Implementar três tentativas progressivas de abertura da câmera, com fallback para dispositivos/navegadores mais restritivos.
- [x] Solicitar recursos automáticos de foco, exposição e balanço de branco somente quando disponíveis.
- [x] Informar a resolução real retornada pelo dispositivo.
- [x] Atualizar cache do PWA para v27.
- [ ] Testar em tablet e em pelo menos dois modelos diferentes de celular; compatibilidade real ainda não validada.


## Ajuste da detecção inicial (04/12/2026)
- [x] Reduzir limiares excessivamente rígidos de brilho, contraste, bordas e nitidez que podiam impedir o leitor de sair de 15% em diferentes câmeras.
- [x] Separar reconhecimento provável da folha e estabilização da imagem, com mensagens específicas para pouca luz, excesso de luz, desfoque e falta de contraste.
- [x] Reduzir a espera de estabilidade para 1,2 segundo e tolerar pequenas variações de movimento entre sensores.
- [x] Atualizar cache do PWA para v28.
- [ ] Validar os novos limiares com cartões reais em diferentes dispositivos; não considerar a leitura calibrada até essa validação.


## Enquadramento direto no gabarito (04/12/2026)
- [x] Alterar a orientação da câmera: o professor enquadra somente a região das bolinhas A–E, sem precisar mostrar a folha inteira.
- [x] Ajustar a moldura visual para a proporção aproximada da área de respostas do cartão de Ciências Humanas de 40 questões.
- [x] Remapear as coordenadas das duas colunas e das 40 linhas para a imagem recortada do gabarito.
- [x] Aumentar proporcionalmente a área de amostragem das bolhas para o novo recorte.
- [x] Atualizar as instruções e mensagens de detecção para mencionar a região das respostas.
- [x] Atualizar cache PWA para v29.
- [ ] Validar em cartão físico que as duas colunas e todas as bolhas ficam dentro da moldura.
- [ ] Conferir a leitura das 40 questões em cartões reais; o ajuste geométrico é específico deste modelo e ainda não está validado em outros cartões.


## Destravamento da captura automática (04/12/2026)
- [x] Remover a dependência dos limiares genéricos de bordas/contraste/nitidez para permitir iniciar a captura.
- [x] Manter proteção contra exposição extrema e exigir estabilidade da imagem antes de capturar.
- [x] Iniciar a análise OMR automaticamente após a captura estável do recorte do gabarito.
- [x] Remover o estado de espera preso em 15% como condição de reconhecimento.
- [x] Atualizar cache PWA para v30.
- [ ] Validar com cartão físico que o recorte está alinhado às bolinhas e que as respostas são lidas corretamente.
- [ ] Ajustar a detecção de alinhamento e confiança OMR com imagens reais; não considerar a leitura validada sem esse teste.


## Organização da tela e progresso proporcional (04/12/2026)
- [x] Separar visualmente o cadastro de turmas/estudantes da área de gabarito e leitura.
- [x] Colocar a área de gabarito e leitor imediatamente abaixo do cadastro, em um cartão próprio.
- [x] Exibir no gabarito a quantidade marcada, o percentual correspondente e uma barra proporcional ao total de questões configurado.
- [x] Fazer a análise OMR avançar conforme as questões efetivamente processadas, de acordo com o total configurado (de 1 a 40), em vez de permanecer em um percentual fixo.
- [x] Atualizar o cache PWA para `axis-shell-v31`.
- [ ] Validar a disposição e a atualização dos percentuais em Android real, com avaliações de diferentes quantidades de questões.


## Botão de captura logo após o cadastro (04/12/2026)
- [x] Mover os botões iniciar/pausar captura para o início da área do leitor, imediatamente após o cadastro de turmas e estudantes.
- [x] Manter as configurações de avaliação, estudante e gabarito abaixo dos botões.
- [x] Atualizar o cache PWA para `axis-shell-v32`.
- [ ] Conferir a nova posição visual no Android.


## Organização da tela de captura (04/12/2026)
- [x] Mover a área visual da câmera e o indicador de progresso para logo abaixo do cadastro da turma/estudantes.
- [x] Manter os botões de iniciar e pausar imediatamente acima da visualização da câmera.
- [x] Deixar avaliação, estudante, quantidade de questões e gabarito abaixo da área de captura.
- [x] Remover os controles duplicados e confirmar IDs únicos da câmera e do progresso.
- [x] Atualizar o cache PWA para `axis-shell-v33`.
- [ ] Confirmar a nova disposição visual no Android após atualização do aplicativo.


## Correção da tela de captura (04/12/2026)
- [x] Deixar o quadro de captura visível mesmo antes de ligar a câmera, como área de pré-visualização.
- [x] Ocultar o vídeo vazio enquanto a câmera não estiver ativa e mostrar instrução no quadro.
- [x] Conferir no HTML uma única ocorrência do botão de iniciar e do botão de pausar.
- [x] Atualizar cache PWA para `axis-shell-v34` para evitar servir a tela anterior.
- [ ] Conferir visualmente no tablet após atualização.


## Proteção contra travamento do OMR e correção manual de emergência (07/12/2026)

- [x] Reduzir a resolução usada na comparação de estabilidade da câmera para diminuir ruído entre quadros.
- [x] Tornar a tolerância de movimento menos rígida para facilitar a estabilização em câmeras de celulares e tablets.
- [x] Encerrar a tentativa automática após 15 segundos sem estabilização, informando que nenhum resultado foi lançado.
- [x] Criar modo de correção manual de emergência com alternativas A–E para até 40 questões.
- [x] Permitir deixar questões sem resposta, contabilizadas como em branco.
- [x] Usar o mesmo estudante, avaliação, bimestre, gabarito, distribuição por disciplina e histórico local do fluxo OMR.
- [x] Identificar no resultado se a correção foi manual ou automática.
- [x] Impedir que uma leitura OMR sem nenhuma marcação seja salva como resultado.
- [x] Manter o salvamento oficial no SIAP fora do aplicativo; nenhum envio automático foi criado.
- [x] Atualizar o cache PWA para `axis-shell-v35`.
- [ ] Testar o modo manual no celular e confirmar a contagem de acertos, brancos e disciplinas.
- [ ] Testar novamente a estabilização da câmera e a leitura OMR com cartões físicos reais.
- [ ] Validar o alinhamento e a precisão das marcações; o leitor ainda não está certificado para uso sem conferência do professor.


## Importação CSV e revisão dos nomes (07/12/2026)

- [x] Corrigir a contagem de separadores CSV; detectar vírgula, ponto e vírgula ou tabulação sem contar separadores dentro de campos entre aspas.
- [x] Ler CSV em UTF-8 e recorrer a Windows-1252 quando necessário, preservando acentos de exportações antigas.
- [x] Ler arquivos com uma coluna de nomes, CSV com cabeçalho Nome/Estudante/Aluno, número de chamada + nome e listas de nomes separados por vírgula.
- [x] Continuar aceitando listas TXT numeradas no padrão 1 - NOME, inclusive o arquivo de referência 2° bdg.csv.
- [x] Exibir revisão editável de número de chamada, nome e situação ativo/transferido antes de salvar.
- [x] Sinalizar nomes repetidos após normalização de acentos e maiúsculas, sem excluir homônimos automaticamente.
- [x] Permitir aplicar correções à lista e só então salvar a turma no dispositivo.
- [x] Sugerir o nome da turma a partir do nome do arquivo quando o campo estiver vazio.
- [x] Atualizar cache PWA para axis-shell-v36.
- [x] Testar a interpretação do arquivo 2° bdg.csv: 26 estudantes identificados e acentos preservados, incluindo BORÉM e JOÃO.
- [ ] Conferir visualmente os 26 nomes no celular antes de salvar a turma.


## Sincronização em nuvem entre computador, celular e tablet (07/12/2026)

### Infraestrutura Supabase

- [x] Criar projeto exclusivo `axis-cartoes` na organização `filemonsk8`, região `sa-east-1` (São Paulo); custo retornado na criação: US$ 0,00/mês.
- [x] Criar tabelas `axis_classes`, `axis_students`, `axis_assessments` e `axis_readings`.
- [x] Relacionar turmas, estudantes, avaliações e leituras ao usuário autenticado.
- [x] Ativar RLS nas quatro tabelas e criar políticas por `auth.uid()`.
- [x] Conceder acesso Data API somente a `authenticated`; consulta anônima sem privilégio de leitura.
- [x] Habilitar as quatro tabelas na publicação Realtime.
- [x] Verificar via SQL que RLS está ativo, usuário autenticado tem SELECT, role anon não tem SELECT e as quatro tabelas estão no Realtime.
- [x] Verificar os alertas do projeto após a criação: nenhum alerta retornado pelo verificador.

### Aplicativo e sincronização

- [x] Adicionar configuração pública do projeto com publishable key; nenhuma chave service_role foi colocada no aplicativo.
- [x] Adicionar cadastro de conta e entrada por e-mail/senha no AXIS.
- [x] Permitir que a mesma conta seja usada em computadores, celulares e tablets.
- [x] Enviar turmas e estudantes locais para a nuvem quando não existirem; sincronizar alterações explicitamente salvas.
- [x] Baixar as turmas e estudantes da nuvem para o armazenamento local de cada aparelho.
- [x] Sincronizar gabaritos e configurações de avaliação por turma.
- [x] Sincronizar resultados OMR e manuais, preservando a cópia local.
- [x] Associar leituras antigas sem turma quando houver correspondência única e segura pelo nome/número de chamada; deixar ambiguidades no aparelho para não associar estudante errado.
- [x] Manter alterações locais quando não houver internet e tentar novamente no evento de reconexão.
- [x] Escutar alterações remotas via Supabase Realtime.
- [x] Atualizar cache PWA para `axis-shell-v38` e incluir os scripts de sincronização no precache.
- [x] Tentar carregar novamente a biblioteca de nuvem quando a conexão retornar após a abertura offline.

### Validação ainda necessária

- [ ] Criar e confirmar uma conta real pelo próprio AXIS.
- [ ] Entrar com a mesma conta em um computador e em um celular/tablet.
- [ ] Conferir sincronização nos dois sentidos de uma turma e seus estudantes.
- [ ] Conferir gabarito e configuração recuperados no segundo aparelho.
- [ ] Salvar uma leitura de teste e confirmar sua chegada ao outro aparelho.
- [ ] Testar alteração offline e sincronização depois da reconexão.
- [ ] Validar atualização em tempo real com os dois aparelhos abertos.
- [ ] Confirmar no fluxo real que o endereço de confirmação de e-mail retorna corretamente ao AXIS; isso depende das configurações de URLs de autenticação do projeto.

**Observação:** a base e a integração de código estão publicadas, mas o fluxo de autenticação e a sincronização entre dois aparelhos ainda não foram testados com uma conta real. Nenhuma conta ou senha foi criada em nome do professor.


## Renomear turma preservando os vínculos (07/12/2026)

- [x] Adicionar botão para renomear a turma selecionada usando o campo Nome da turma.
- [x] Exigir seleção da turma e novo nome; impedir nomes vazios ou duplicados no dispositivo.
- [x] Impedir renomeação quando há alterações na lista de estudantes ainda não salvas.
- [x] Preservar o cadastro local de estudantes e os metadados cloudId ao salvar novamente uma turma.
- [x] Atualizar a mesma linha de turma no Supabase pelo identificador cloudId, evitando criar outra turma.
- [x] Quando a renomeação for offline, registrar a mudança pendente e processá-la antes de enviar as turmas locais.
- [x] Preservar o vínculo de avaliações e leituras com o mesmo ID da turma.
- [x] Atualizar o nome da turma guardado nos resultados existentes, tanto localmente quanto nos payloads na nuvem.
- [x] Atualizar a seleção local e a turma lembrada após a alteração.
- [x] Atualizar cache PWA para `axis-shell-v39`.
- [ ] Validar renomeação com conta conectada em dois aparelhos e conferir que históricos e gabaritos continuam vinculados.


## Bloqueio de resultados OMR incompletos ou duvidosos (07/12/2026)

- [x] Impedir que uma leitura automática com qualquer questão em branco, dupla ou duvidosa seja gravada como resultado definitivo.
- [x] Identificar os números das questões sem leitura e das questões duvidosas na mensagem ao professor.
- [x] Abrir a correção manual de emergência automaticamente quando a leitura precisar de conferência.
- [x] Manter o resultado fora do histórico até o professor concluir a conferência manual.
- [x] Atualizar cache PWA para `axis-shell-v40`.
- [ ] Calibrar as coordenadas e a detecção de preenchimento com fotografias reais de cartões e gabaritos conhecidos.
- [ ] Validar a leitura completa em Android/tablet, incluindo questões apagadas, marcas fracas, rasuras e inclinação.


## Reorganização do histórico de correções (07/12/2026)

- [x] Substituir a tabela apertada por cartões individuais, mais legíveis no celular.
- [x] Exibir estudante, chamada, turma, data, acertos, tipo de correção, questões em branco e duvidosas.
- [x] Adicionar busca por estudante ou turma.
- [x] Adicionar filtro por tipo: leitura automática OMR ou correção manual.
- [x] Manter filtro por avaliação e abertura do resultado completo já salvo.
- [x] Permitir expandir a conferência das respostas e situação de cada questão.
- [x] Preservar os registros existentes no armazenamento local.
- [x] Atualizar cache PWA para `axis-shell-v41`.
- [x] Validar sintaxe do JavaScript inline e presença dos novos controles.
- [ ] Conferir visualmente no celular/tablet e confirmar a facilidade de uso.
