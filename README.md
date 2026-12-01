# AXIS

**Assistente de Lançamento** — ferramenta simples para organizar resultados de avaliações e preparar o lançamento no SIAP.

## Princípio do produto

O professor abre, cola ou importa os resultados e o AXIS organiza os dados. Não criar etapas artificiais, assistentes longos, confirmação aluno por aluno ou menus que atrapalhem o fluxo de lançamento.

## Estado atual — AXIS 0.1

- Tela principal responsiva.
- Colagem com leitura automática.
- Importação de arquivos CSV, TSV e TXT.
- Importação de Excel (.xlsx, .xls e .xlsm) por SheetJS carregado sob demanda.
- Reconhecimento básico das colunas de estudante e acertos/respostas corretas.
- Prévia dos estudantes identificados.
- Manifesto de aplicativo e service worker para o modo offline.
- Os nomes importados permanecem na sessão do navegador. Não são enviados a um servidor nem gravados no repositório.

## Próximos passos

1. Associar automaticamente os nomes com a turma aberta no SIAP.
2. Ler frequência, transferências e campos liberados no SIAP.
3. Incorporar as regras de conversão e cálculo já desenvolvidas no GPA.
4. Construir a integração AXIS Bridge, sem depender do Violentmonkey como interface principal.
5. Preparar campos oficiais sem acionar o botão SALVAR: a conferência e o salvamento continuam sob responsabilidade do professor.

## Publicação

O projeto é uma aplicação estática, sem framework ou banco de dados obrigatório. Pode ser hospedado no GitHub Pages ou em qualquer hospedagem estática compatível.

O workflow em `.github/workflows/pages.yml` publica a branch `main`. Na primeira publicação, confira em **Settings → Pages** se a origem está configurada como **GitHub Actions**.

## Privacidade

Os dados de estudantes são processados no navegador. Não são enviados ao repositório, banco de dados ou serviço remoto. A biblioteca de leitura de Excel é carregada de CDN apenas quando necessária.

## Compatibilidade

A interface funciona em navegadores modernos. A instalação como aplicativo depende dos recursos de cada navegador e sistema operacional. Quando o navegador não oferecer instalação PWA, o AXIS continuará disponível normalmente como site.
