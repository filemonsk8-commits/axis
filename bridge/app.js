(() => {
  "use strict";

  const $ = id => document.getElementById(id);
  const api = globalThis.browser || globalThis.chrome;
  const usePromises = !!globalThis.browser;

  let activeTabId = Number(new URLSearchParams(location.search).get("siapTabId")) || null;
  const bridgeParams = new URLSearchParams(location.search);
  const bridgeInjection = bridgeParams.get("bridgeInjection") || "";
  const bridgeInjectionError = bridgeParams.get("bridgeInjectionError") || "";
  let roster = null;
  let parsed = null;
  let association = null;
  let workbookOptions = null;
  let selectedOption = null;
  let pasteTimer = null;

  function setStatus(message, type) {
    const box = $("status");
    box.textContent = message;
    box.className = "status show " + (type || "info");
  }

  function clearStatus() {
    $("status").className = "status";
    $("status").textContent = "";
  }

  function setConnection(ok, title, detail) {
    $("dot").className = "dot" + (ok ? " ok" : " bad");
    $("connectionText").textContent = title;
    $("connectionSub").textContent = detail || "";
  }

  function apiCall(area, method, args) {
    if (!api || !api[area] || typeof api[area][method] !== "function") {
      return Promise.reject(new Error("API de extensão indisponível neste navegador."));
    }

    if (usePromises) {
      try {
        return Promise.resolve(api[area][method].apply(api[area], args));
      } catch (error) {
        return Promise.reject(error);
      }
    }

    return new Promise((resolve, reject) => {
      try {
        api[area][method].apply(api[area], args.concat(response => {
          const error = api.runtime && api.runtime.lastError;
          if (error) reject(new Error(error.message));
          else resolve(response);
        }));
      } catch (error) {
        reject(error);
      }
    });
  }

  let scanRunning = false;

  function exibirContextoSIAP(response) {
    const contexto = response.contexto || {};
    const disciplina = response.disciplina || {};
    const detalhes = [];

    if (contexto.etapa && contexto.etapa !== "nao_identificada") {
      detalhes.push(contexto.etapaLabel || contexto.etapa);
    }
    if (contexto.serie) detalhes.push(contexto.serie);
    if (contexto.anoLetivo) detalhes.push("Ano letivo " + contexto.anoLetivo);
    if (contexto.bimestre) detalhes.push(contexto.bimestre + "º Bimestre");
    if (contexto.turno) detalhes.push(contexto.turno);
    if (disciplina.nome) detalhes.push("Disciplina: " + disciplina.nome);
    else if (disciplina.ambiguo) detalhes.push("Disciplinas para conferir: " + disciplina.opcoes.join(", "));

    const box = $("classContext");
    box.textContent = detalhes.length
      ? "Identificado automaticamente no SIAP: " + detalhes.join(" · ")
      : "Lista de estudantes identificada. A etapa, a série ou a disciplina não foram reconhecidas com segurança nesta tela.";
  }

  async function gerarQrParaCelular(response) {
    const painel = $("mobileTransfer");
    const destino = $("classQr");
    const status = $("shareQrStatus");
    if (!painel || !destino || !status) return;

    try {
      if (typeof qrcode !== "function") {
        throw new Error("O gerador de QR local não foi carregado.");
      }
      const contexto = response.contexto || {};
      const disciplina = response.disciplina || {};
      const pacote = {
        v: 1,
        ts: Date.now(),
        f: response.fingerprint || "",
        x: {
          e: contexto.etapa || "",
          r: contexto.serie || "",
          y: contexto.anoLetivo || "",
          b: contexto.bimestre || null,
          t: contexto.turno || "",
          d: contexto.descricao || ""
        },
        d: {
          n: disciplina.nome || "",
          a: Array.isArray(disciplina.opcoes) ? disciplina.opcoes : []
        },
        s: (response.alunos || []).map(aluno => [
          Number(aluno.chamada),
          String(aluno.nome || ""),
          aluno.transferido ? 1 : 0
        ])
      };
      if (!pacote.s.length) throw new Error("A turma não contém estudantes para compartilhar.");

      const bytesOriginais = new TextEncoder().encode(JSON.stringify(pacote));
      let bytesQr = bytesOriginais;
      let prefixo = "AXIS1:";
      if (typeof CompressionStream === "function") {
        const stream = new Blob([bytesOriginais]).stream().pipeThrough(new CompressionStream("gzip"));
        bytesQr = new Uint8Array(await new Response(stream).arrayBuffer());
        prefixo = "AXIS1Z:";
      }
      let binario = "";
      for (let inicio = 0; inicio < bytesQr.length; inicio += 0x8000) {
        binario += String.fromCharCode(...bytesQr.subarray(inicio, inicio + 0x8000));
      }
      const texto = prefixo + btoa(binario);
      const qr = qrcode(0, "L");
      qr.addData(texto, "Byte");
      qr.make();

      destino.replaceChildren();
      destino.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 4, scalable: true });
      painel.classList.add("show");
      status.textContent = pacote.s.length + " estudantes preparados. Escaneie este código no AXIS do celular.";
    } catch (error) {
      destino.replaceChildren();
      painel.classList.add("show");
      status.textContent = error.message || "Não foi possível gerar o QR Code. Atualize a turma e tente novamente.";
    }
  }

  async function scanSiap() {
    if (scanRunning) return;
    scanRunning = true;
    try {
      const tabs = activeTabId ? null : await apiCall("tabs", "query", [{ active: true, currentWindow: true }]);
      const tab = activeTabId ? { id: activeTabId } : (tabs && tabs[0]);

      if (!tab || typeof tab.id !== "number") {
        roster = null;
        activeTabId = null;
        setConnection(false, "Nenhuma aba ativa", "Abra a turma no SIAP.");
        $("classContext").textContent = "Aguardando a turma aberta no SIAP.";
        $("mobileTransfer")?.classList.remove("show");
        return;
      }

      activeTabId = tab.id;
      const response = await apiCall("tabs", "sendMessage", [
        activeTabId,
        { type: "AXIS_SCAN" }
      ]);

      if (!response || !response.ok) {
        roster = null;
        setConnection(false, "Turma do SIAP não identificada", response?.erro || "Abra a tela de lançamento da turma.");
        $("classContext").textContent = "A lista, a etapa e a disciplina serão preenchidas assim que a tela de lançamento for reconhecida.";
        $("mobileTransfer")?.classList.remove("show");
        return;
      }

      roster = response;
      preencherSeletorAlunos(response.alunos || []);
      exibirContextoSIAP(response);
      await gerarQrParaCelular(response);

      const contexto = response.contexto || {};
      const identificacao = contexto.serie || contexto.etapaLabel || "";
      const disciplina = response.disciplina?.nome
        ? " · " + response.disciplina.nome
        : (response.disciplina?.ambiguo ? " · disciplina para conferir" : "");

      setConnection(
        true,
        "SIAP conectado · " + response.total + " estudantes" +
          (identificacao ? " · " + identificacao : "") + disciplina,
        response.disciplina?.nome
          ? "Turma e disciplina reconhecidas automaticamente."
          : "Turma identificada. A disciplina será confirmada quando houver um rótulo inequívoco."
      );

      if ($("paste").value.trim()) analisarColagem();
      else if (workbookOptions) escolherDisciplinaAutomaticamente();
    } catch (error) {
      roster = null;
      setConnection(false, "Integração com o SIAP não respondeu", bridgeInjectionError || "Confira se esta aba é a tela de lançamento do SIAP. Use o comando RELER TURMA DO SIAP.");
      $("classContext").textContent = "Não foi possível ler os dados da turma. Nenhuma informação foi alterada no SIAP.";
      $("mobileTransfer")?.classList.remove("show");
      $("launch").disabled = true;
      setStatus("Ainda não foi possível conectar à turma. Abra a página de lançamento do SIAP, atualize-a e abra novamente o AXIS.", "warn");
    } finally {
      scanRunning = false;
    }
  }

  function limparAnalise() {
    parsed = null;
    association = null;
    selectedOption = null;
    $("summary").classList.remove("show");
    $("launch").disabled = true;
    $("launch").textContent = "PREPARAR LANÇAMENTO";
    $("pending").replaceChildren();
    $("disciplineWrap").classList.remove("show");
    $("disciplineSelect").replaceChildren();
    $("disciplineNote").textContent = "";
  }

  function mostrarPendencias(items) {
    const box = $("pending");
    box.replaceChildren();
    if (!items || !items.length) return;

    const title = document.createElement("div");
    title.textContent = items.length + " ponto(s) para conferir";
    box.appendChild(title);

    items.slice(0, 8).forEach(item => {
      const row = document.createElement("div");
      row.textContent = (item.nome || ("Chamada " + item.chamada)) + " — " + item.motivo;
      box.appendChild(row);
    });

    if (items.length > 8) {
      const rest = document.createElement("div");
      rest.textContent = "E mais " + (items.length - 8) + " registro(s).";
      box.appendChild(rest);
    }
  }

  function exibirAssociacao() {
    if (!parsed || !parsed.registros || !parsed.registros.length) {
      limparAnalise();
      if (parsed?.erro) setStatus(parsed.erro, "error");
      return;
    }

    if (!roster || !roster.ok) {
      $("launch").disabled = true;
      setStatus(parsed.registros.length + " estudantes lidos. Abra a turma no SIAP para associar automaticamente.", "warn");
      return;
    }

    association = AXISEngine.associar(parsed.registros, roster.alunos);
    const resumo = AXISEngine.resumirAssociacao(association);

    $("matched").textContent = resumo.associados;
    $("approx").textContent = resumo.aproximados;
    $("transferred").textContent = resumo.transferidosSIAP;
    $("unmatched").textContent =
      resumo.naoEncontrados + resumo.repetidosOrigem +
      resumo.repetidosSIAP + resumo.invalidos;

    $("summary").classList.add("show");

    const pendencias = parsed.registros
      .filter(r =>
        !["Associado", "Associado por aproximação", "Transferido no SIAP"].includes(r.status) ||
        r.divergenciaTransferencia
      )
      .map(r => ({
        nome: r.nome,
        motivo: r.divergenciaTransferencia
          ? "Transferência divergente entre EvalBee e SIAP"
          : r.status
      }));

    mostrarPendencias(pendencias);
    $("launch").disabled = resumo.associados === 0;
    $("launch").textContent = "PREPARAR " + resumo.associados + " NOTA(S) NO SIAP";

    const extras = [];
    if (selectedOption?.detalhe) extras.push(selectedOption.detalhe);
    if (workbookOptions?.avisos?.length) extras.push(...workbookOptions.avisos);
    if (roster.disciplina?.ambiguo) {
      extras.push("O SIAP apresentou mais de uma possível disciplina: " + roster.disciplina.opcoes.join(", ") + ".");
    }
    const extraText = extras.length ? " " + extras.join(" ") : "";

    const hasPending = pendencias.length > 0;
    setStatus(
      resumo.associados + " de " + resumo.recebidos +
      " registros associados à turma." +
      (hasPending ? " " + pendencias.length + " ponto(s) sinalizados para conferência." : " Associação sem divergências.") +
      extraText,
      hasPending || extras.length ? "warn" : "success"
    );
  }

  function analisarColagem() {
    const text = $("paste").value;
    if (!text.trim()) {
      if (!workbookOptions) {
        limparAnalise();
        clearStatus();
      }
      return;
    }

    workbookOptions = null;
    $("disciplineWrap").classList.remove("show");
    parsed = AXISEngine.analisarColagem(text);
    selectedOption = null;

    if (parsed.erro) {
      limparAnalise();
      setStatus(parsed.erro, "error");
      return;
    }

    exibirAssociacao();
  }

  function usarOpcao(opcao, automatica) {
    if (!opcao) return;
    selectedOption = opcao;
    parsed = { registros: opcao.registros, erro: null };
    $("disciplineWrap").classList.remove("show");
    exibirAssociacao();

    if (automatica) {
      setStatus("Disciplina da planilha reconhecida pela turma aberta no SIAP. " +
        opcao.rotulo + ". " + $("status").textContent, "success");
    }
  }

  function escolherDisciplinaAutomaticamente() {
    if (!workbookOptions || !workbookOptions.opcoes?.length) return;

    const opcoes = workbookOptions.opcoes;
    const deteccao = roster?.disciplina;

    if (opcoes.length === 1) {
      usarOpcao(opcoes[0], true);
      return;
    }

    if (deteccao && !deteccao.ambiguo && deteccao.nome) {
      const matches = opcoes.filter(op =>
        AXISEngine.correspondeDisciplina(op.disciplina, deteccao.nome)
      );
      if (matches.length === 1) {
        usarOpcao(matches[0], true);
        return;
      }
    }

    const select = $("disciplineSelect");
    select.replaceChildren();

    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = "Escolha a opção correspondente…";
    select.appendChild(placeholder);

    opcoes.forEach(op => {
      const option = document.createElement("option");
      option.value = op.chave;
      option.textContent = op.rotulo;
      select.appendChild(option);
    });

    $("disciplineWrap").classList.add("show");
    $("disciplineNote").textContent = deteccao?.ambiguo
      ? "O SIAP indicou mais de uma disciplina. Escolha a opção correta."
      : deteccao?.nome
        ? "O SIAP identificou " + deteccao.nome + ", mas a planilha não apresentou uma correspondência única. Escolha a opção correta."
        : "Não foi possível reconhecer uma disciplina única no SIAP. Escolha a opção correta para evitar lançar resultados na matéria errada.";

    limparAnalisePreservandoSelecao();
    setStatus("Planilha lida. Só falta identificar qual conjunto corresponde à disciplina aberta no SIAP.", "warn");
  }

  function limparAnalisePreservandoSelecao() {
    parsed = null;
    association = null;
    selectedOption = null;
    $("summary").classList.remove("show");
    $("launch").disabled = true;
    $("launch").textContent = "PREPARAR LANÇAMENTO";
    $("pending").replaceChildren();
  }

  $("disciplineSelect").addEventListener("change", () => {
    if (!workbookOptions) return;
    const option = workbookOptions.opcoes.find(x => x.chave === $("disciplineSelect").value);
    if (!option) {
      limparAnalisePreservandoSelecao();
      return;
    }
    usarOpcao(option, false);
  });

  async function inflateRaw(bytes) {
    if (typeof DecompressionStream !== "function") {
      throw new Error("Este navegador não oferece a descompactação necessária para XLSX. Use CSV/TSV ou cole a tabela.");
    }
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  async function readZipEntries(buffer) {
    const view = new DataView(buffer);
    const bytes = new Uint8Array(buffer);
    const decoder = new TextDecoder("utf-8");
    let eocd = -1;

    for (let p = Math.max(0, bytes.length - 65557); p <= bytes.length - 22; p++) {
      if (view.getUint32(p, true) === 0x06054b50) eocd = p;
    }
    if (eocd < 0) throw new Error("O arquivo não parece ser uma planilha XLSX válida.");

    const entries = view.getUint16(eocd + 10, true);
    let cursor = view.getUint32(eocd + 16, true);
    const files = new Map();

    for (let i = 0; i < entries; i++) {
      if (view.getUint32(cursor, true) !== 0x02014b50) {
        throw new Error("Estrutura interna da planilha inválida.");
      }

      const method = view.getUint16(cursor + 10, true);
      const compressedSize = view.getUint32(cursor + 20, true);
      const nameLength = view.getUint16(cursor + 28, true);
      const extraLength = view.getUint16(cursor + 30, true);
      const commentLength = view.getUint16(cursor + 32, true);
      const localOffset = view.getUint32(cursor + 42, true);
      const name = decoder.decode(bytes.slice(cursor + 46, cursor + 46 + nameLength));
      cursor += 46 + nameLength + extraLength + commentLength;

      if (name.endsWith("/")) continue;
      if (view.getUint32(localOffset, true) !== 0x04034b50) continue;

      const localNameLength = view.getUint16(localOffset + 26, true);
      const localExtraLength = view.getUint16(localOffset + 28, true);
      const dataStart = localOffset + 30 + localNameLength + localExtraLength;
      const packed = bytes.slice(dataStart, dataStart + compressedSize);

      let data;
      if (method === 0) data = packed;
      else if (method === 8) data = await inflateRaw(packed);
      else continue;

      files.set(name, decoder.decode(data));
    }
    return files;
  }

  function parseXml(xml, label) {
    const doc = new DOMParser().parseFromString(xml, "application/xml");
    if (doc.getElementsByTagName("parsererror").length) {
      throw new Error("Não foi possível ler " + label + " dentro da planilha.");
    }
    return doc;
  }

  function xmlElements(doc, name) {
    return [...doc.getElementsByTagNameNS("*", name)];
  }

  function resolveSheetPath(target) {
    let value = String(target || "").replace(/\\/g, "/");
    if (value.startsWith("/")) value = value.slice(1);
    else if (!value.startsWith("xl/")) value = "xl/" + value;

    const parts = [];
    value.split("/").forEach(part => {
      if (!part || part === ".") return;
      if (part === "..") parts.pop();
      else parts.push(part);
    });
    return parts.join("/");
  }

  function columnNumber(reference) {
    const letters = String(reference || "").match(/^[A-Z]+/i)?.[0]?.toUpperCase() || "";
    let result = 0;
    for (const char of letters) result = result * 26 + char.charCodeAt(0) - 64;
    return result - 1;
  }

  async function readXlsx(file) {
    const files = await readZipEntries(await file.arrayBuffer());
    const workbookXml = files.get("xl/workbook.xml");
    const relationsXml = files.get("xl/_rels/workbook.xml.rels");

    if (!workbookXml || !relationsXml) {
      throw new Error("Não encontrei a estrutura de planilha XLSX.");
    }

    const workbook = parseXml(workbookXml, "workbook.xml");
    const relations = parseXml(relationsXml, "workbook.xml.rels");
    const sharedXml = files.get("xl/sharedStrings.xml");
    const shared = sharedXml
      ? xmlElements(parseXml(sharedXml, "sharedStrings.xml"), "si").map(si => si.textContent || "")
      : [];

    const relationList = xmlElements(relations, "Relationship");
    const sheetDefinitions = xmlElements(workbook, "sheet");
    const sheets = [];

    for (const definition of sheetDefinitions) {
      const relationId = [...definition.attributes].find(a => a.localName === "id")?.value;
      const relation = relationList.find(x => x.getAttribute("Id") === relationId);
      if (!relation) continue;

      const path = resolveSheetPath(relation.getAttribute("Target"));
      const xml = files.get(path);
      if (!xml) continue;

      const sheet = parseXml(xml, path);
      const matrix = [];

      xmlElements(sheet, "row").forEach(row => {
        const values = [];
        xmlElements(row, "c").forEach(cell => {
          const index = columnNumber(cell.getAttribute("r"));
          const type = cell.getAttribute("t");
          let value = "";

          if (type === "inlineStr") {
            value = xmlElements(cell, "t").map(t => t.textContent || "").join("");
            if (!value) value = cell.textContent || "";
          } else {
            const v = xmlElements(cell, "v")[0];
            value = v ? v.textContent : "";
            if (type === "s" && value !== "") value = shared[Number(value)] ?? "";
            if (type === "b") value = value === "1" ? "TRUE" : "FALSE";
          }
          if (index >= 0) values[index] = value;
        });
        matrix.push(values);
      });

      sheets.push({ nome: definition.getAttribute("name") || "Planilha " + (sheets.length + 1), matriz: matrix });
    }

    if (!sheets.length) throw new Error("A planilha não contém abas de dados legíveis.");
    return sheets;
  }

  async function importFile(file) {
    if (!file) return;
    try {
      setStatus("Lendo " + file.name + "…", "info");

      const name = file.name.toLowerCase();
      $("paste").value = "";
      limparAnalise();

      if (/\.xlsx$|\.xlsm$/.test(name)) {
        const sheets = await readXlsx(file);
        workbookOptions = AXISEngine.lerPlanilhaEvalBeeMatrizes(sheets);

        if (workbookOptions.erro) {
          throw new Error(workbookOptions.erro);
        }

        escolherDisciplinaAutomaticamente();
        return;
      }

      if (/\.xls$/.test(name)) {
        throw new Error("O formato antigo .xls ainda não está disponível nesta versão. Abra o arquivo no Excel e salve como .xlsx ou CSV.");
      }

      if (/\.csv$|\.tsv$|\.txt$/.test(name)) {
        parsed = AXISEngine.analisarColagem(await file.text());
        if (parsed.erro) throw new Error(parsed.erro);
        exibirAssociacao();
        return;
      }

      throw new Error("Formato não suportado. Use XLSX, XLSM, CSV, TSV ou TXT.");
    } catch (error) {
      console.error("AXIS arquivo:", error);
      limparAnalise();
      workbookOptions = null;
      setStatus(error.message || "Não foi possível ler o arquivo.", "error");
    } finally {
      $("file").value = "";
    }
  }

  async function prepararLancamento() {
    if (!association || !roster || !activeTabId) return;

    const assignments = association.associados.map(r => ({
      chamada: r.chamada,
      nomeSIAP: r.nomeSIAP,
      acertos: r.acertos,
      tipoAssociacao: r.tipoAssociacao,
      divergenciaTransferencia: r.divergenciaTransferencia
    }));

    $("launch").disabled = true;
    $("launch").textContent = "PREPARANDO…";
    setStatus("Preparando os campos elegíveis no SIAP…", "info");

    try {
      const response = await apiCall("tabs", "sendMessage", [
        activeTabId,
        {
          type: "AXIS_APPLY",
          fingerprint: roster.fingerprint,
          assignments
        }
      ]);

      if (!response || !response.ok) {
        throw new Error(response?.erro || "A página do SIAP não respondeu à preparação.");
      }

      const message =
        "Preparadas: " + response.preenchidas +
        " · Já corretas: " + response.jaCorretas +
        " · Ausentes: " + response.ausentes +
        " · Transferidos: " + response.transferidos +
        " · Bloqueados: " + response.bloqueados +
        " · Frequência para revisar: " + response.frequenciaRevisar +
        " · Sem associação: " + response.semAssociacao +
        " · Não conferidos: " + response.naoConferidos;

      setStatus(message + ". O botão SALVAR não foi acionado.", "success");
      mostrarPendencias(response.pendencias || []);
      $("launch").textContent = "LANÇAMENTO PREPARADO";
      $("launch").disabled = true;
    } catch (error) {
      setStatus(error.message || "Falha ao preparar o lançamento.", "error");
      $("launch").textContent = "TENTAR NOVAMENTE";
      $("launch").disabled = false;
    }
  }

  $("paste").addEventListener("input", () => {
    clearTimeout(pasteTimer);
    pasteTimer = setTimeout(analisarColagem, 220);
  });

  $("file").addEventListener("change", event => {
    importFile(event.target.files?.[0]);
  });

  $("launch").addEventListener("click", prepararLancamento);


  // Leitor OMR inicial: calibração geométrica por quatro pontos em cada coluna.
  let cardImage = null;
  let cardCalibration = [[], []];
  let activeCalibrationColumn = -1;
  let cardObjectUrl = null;

  function cardStatus(message, type) {
    const box = $("cardResult");
    box.textContent = message;
    box.className = "status show " + (type || "info");
  }

  function preencherSeletorAlunos(alunos) {
    const select = $("cardStudent");
    const previous = select.selectedOptions?.[0]?.textContent || "";
    select.replaceChildren();
    const prompt = document.createElement("option");
    prompt.value = "";
    prompt.textContent = "Selecione o estudante da turma aberta…";
    select.appendChild(prompt);
    alunos.filter(a => !a.transferido).forEach(a => {
      const option = document.createElement("option");
      option.value = String(a.chamada);
      option.textContent = a.chamada + " — " + a.nome;
      select.appendChild(option);
    });
    const sameStudent = [...select.options].find(o => o.textContent === previous);
    if (sameStudent) select.value = sameStudent.value;
  }

  $("cardPhoto").addEventListener("change", event => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (cardObjectUrl) URL.revokeObjectURL(cardObjectUrl);
    cardObjectUrl = URL.createObjectURL(file);
    const img = $("cardPreview");
    img.onload = () => {
      cardImage = img;
      cardCalibration = [[], []];
      activeCalibrationColumn = -1;
      $("calibrateColumn").disabled = false;
      $("calibrateColumn").textContent = "Calibrar coluna 1";
      $("readCard").disabled = true;
      $("calibrationHint").textContent = "Clique em “Calibrar coluna 1” e marque os quatro cantos da grade dessa coluna, na ordem indicada. Depois repita para 21–40.";
      cardStatus("Imagem carregada. Faça a calibração das duas colunas para este modelo de cartão.", "info");
    };
    img.src = cardObjectUrl;
    img.style.display = "block";
  });

  $("calibrateColumn").addEventListener("click", () => {
    if (!cardImage) return;
    if (cardCalibration[0].length < 4) activeCalibrationColumn = 0;
    else if (cardCalibration[1].length < 4) activeCalibrationColumn = 1;
    else {
      cardStatus("As duas colunas já estão calibradas. Você pode fazer a leitura.", "success");
      $("readCard").disabled = false;
      return;
    }
    const n = cardCalibration[activeCalibrationColumn].length + 1;
    $("calibrateColumn").textContent = "Ponto " + n + "/4 da coluna " + (activeCalibrationColumn === 0 ? "1" : "2");
    $("calibrationHint").textContent = "Clique no ponto " + n + " de 4: " +
      ["superior esquerdo (A da primeira questão da coluna)","superior direito (E da primeira questão da coluna)","inferior esquerdo (A da última questão da coluna)","inferior direito (E da última questão da coluna)"][n-1] +
      ". Faça isso na coluna " + (activeCalibrationColumn === 0 ? "1" : "2") + ".";
    cardStatus("Aguardando clique no ponto " + n + "/4.", "info");
  });

  $("cardPreview").addEventListener("click", event => {
    if (activeCalibrationColumn < 0 || cardCalibration[activeCalibrationColumn].length >= 4) {
      cardStatus("Clique em “Calibrar coluna” antes de marcar os pontos.", "warn");
      return;
    }
    cardCalibration[activeCalibrationColumn].push(AXISCardReader.pontoImagem(event, $("cardPreview")));
    const n = cardCalibration[activeCalibrationColumn].length;
    if (n < 4) {
      $("calibrateColumn").textContent = "Ponto " + (n+1) + "/4 da coluna " + (activeCalibrationColumn === 0 ? "1" : "2");
      $("calibrationHint").textContent = "Agora marque o ponto " + (n+1) + " de 4 conforme a orientação.";
      cardStatus("Ponto " + n + " registrado.", "info");
      return;
    }
    activeCalibrationColumn = -1;
    if (cardCalibration[0].length === 4 && cardCalibration[1].length === 4) {
      $("readCard").disabled = false;
      $("calibrateColumn").textContent = "Calibração concluída";
      $("calibrationHint").textContent = "Calibração concluída. Confira se a quantidade do gabarito corresponde à avaliação e selecione o estudante antes de ler.";
      cardStatus("As duas colunas foram calibradas. Pronto para leitura.", "success");
    } else {
      $("calibrateColumn").textContent = "Calibrar coluna 2";
      $("calibrationHint").textContent = "Primeira coluna concluída. Agora clique para calibrar a coluna 2.";
      cardStatus("Primeira coluna calibrada. Continue com a segunda.", "success");
    }
  });

  $("readCard").addEventListener("click", () => {
    try {
      const student = $("cardStudent").selectedOptions[0];
      if (!$("cardStudent").value || !student) throw new Error("Selecione primeiro o estudante no SIAP.");
      const key = $("answerKey").value.toUpperCase().replace(/[^ABCDE]/g, "");
      if (!key.length) throw new Error("Digite o gabarito da avaliação.");
      const totalQuestions = Number($("questionCount").value);
      if (!Number.isInteger(totalQuestions) || totalQuestions < 1 || totalQuestions > 100) throw new Error("Informe uma quantidade válida entre 1 e 100.");
      if (key.length !== totalQuestions) throw new Error("O gabarito tem " + key.length + " respostas, mas a avaliação está configurada com " + totalQuestions + " questões.");
      const firstColumnCount = Math.ceil(totalQuestions / 2);
      const secondColumnCount = totalQuestions - firstColumnCount;
      if (cardCalibration[0].length !== 4 || (secondColumnCount > 0 && cardCalibration[1].length !== 4)) throw new Error("Calibre as colunas utilizadas antes da leitura.");
      const left = AXISCardReader.amostrar(cardImage, cardCalibration[0], { questoes:firstColumnCount });
      const right = secondColumnCount ? AXISCardReader.amostrar(cardImage, cardCalibration[1], { questoes:secondColumnCount }) : [];
      const readings = left.concat(right.map((r,i)=>({...r,questao:r.questao+firstColumnCount})));
      const result = AXISCardReader.corrigir(readings, key);
      const duvidas = result.itens.filter(x=>x.estado!=="LIDA").map(x=>x.questao);
      const resumo = "Estudante: " + student.textContent + " · Acertos: " + result.acertos + "/" + result.total +
        " · Em branco: " + result.emBranco + " · Duvidosas/duplas: " + result.duvidosas +
        (duvidas.length ? " · Conferir questões: " + duvidas.join(", ") : "");
      cardStatus(resumo + ". Resultado ainda não enviado ao SIAP: a chamada precisa registrar a presença e liberar o campo de nota.", duvidas.length ? "warn" : "success");
    } catch (error) {
      cardStatus(error.message || "Não foi possível ler o cartão.", "error");
    }
  });

  $("rescanSiap").addEventListener("click", async () => {
    $("rescanSiap").disabled = true;
    $("rescanSiap").textContent = "LENDO SIAP…";
    setStatus("Lendo novamente a turma aberta no SIAP e atualizando o QR Code…", "info");
    try {
      await scanSiap();
    } finally {
      $("rescanSiap").disabled = false;
      $("rescanSiap").textContent = "RELER TURMA DO SIAP / GERAR QR";
    }
  });

  if (bridgeInjection === "failed" && bridgeInjectionError) {
    $("bridgeInjectionStatus").textContent = "A injeção automática não foi confirmada: " + bridgeInjectionError;
  }

  // Atualiza os dados da turma ao voltar para o AXIS depois de trocar a tela no SIAP.
  window.addEventListener("focus", scanSiap);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) scanSiap();
  });

  scanSiap();
})();