# AXIS — Checklist de desenvolvimento

Última atualização: 04/12/2026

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
- [x] Análise contínua de luminosidade, contraste, bordas e movimento.
- [x] Espera de estabilidade antes da captura automática.
- [x] Captura automática após 1,4 segundo de estabilidade.
- [x] Envio automático da imagem capturada ao leitor OMR existente.
- [x] Disparo automático da correção sem botão adicional.
- [x] Remoção da calibração manual por quatro toques.
- [x] Remoção do botão de QR que dependia de uma tela de computador.
- [x] Atualização da versão do cache PWA para `axis-shell-v20`.
- [x] Compilação sintática do JavaScript inline sem erros.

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

- [ ] Conferir todos os modelos de cartão da SEDUC Goiás.
- [ ] Validar a quantidade de questões por etapa e bloco.
- [ ] Validar a posição numérica das questões de cada disciplina.
- [ ] Testar a separação dos acertos por disciplina.

### Prioridade 3 — Turmas e estudantes no celular

- [ ] Definir importação móvel da turma e dos estudantes.
- [ ] Associar cada leitura ao estudante selecionado.
- [ ] Preservar situação de transferência.
- [ ] Evitar duplicidades e manter histórico de substituições.

### Prioridade 4 — Integração com o SIAP pelo celular

- [ ] Estudar a navegação e os campos do SIAP em navegador móvel.
- [ ] Identificar chamada e liberação de campos.
- [ ] Preparar acertos sem acionar o botão oficial SALVAR.
- [ ] Validar o fluxo real antes de qualquer uso oficial.

## Histórico desta entrega

- 2026-12-04 — Criada a câmera com moldura, captura por estabilidade e correção automática inicial.
- 2026-12-04 — Removida da tela principal a transferência QR que exigia computador.
- 2026-12-04 — Atualizado o cache do PWA e a documentação para a arquitetura móvel.

