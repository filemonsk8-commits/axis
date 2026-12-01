(() => {
  "use strict";

  const $ = id => document.getElementById(id);
  const api = globalThis.browser || globalThis.chrome;
  const usePromises = /Firefox|Safari/i.test(navigator.userAgent) ||
    (!globalThis.chrome && !!globalThis.browser);

  let activeTabId = null;
  let roster = null;
  let parsed = null;
  let association = null;
  let pasteTimer = null;
  let lastResultSource = "";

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

  async function scanSiap() {
    try {
      const tabs = await apiCall("tabs", "query", [{ active: true, currentWindow: true }]);
      const tab = tabs && tabs[0];

      if (!tab || typeof tab.id !== "number") {
        roster = null;
        activeTabId = null;
        setConnection(false, "Nenhuma aba ativa", "Abra a turma no SIAP.");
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
        if ($("paste").value.trim()) analisarColagem();
        return;
      }

      roster = response;
      setConnection(
        true,
        "SIAP conectado · " + response.total + " estudantes",
        response.titulo || "Turma aberta identificada automaticamente."
      );

      if ($("paste").value.trim()) analisarColagem();
    } catch (error) {
      roster = null;
      setConnection(false, "Abra a turma no SIAP", "Esta aba precisa estar na tela de lançamento. Recarregue-a depois de instalar o AXIS Bridge.");
      if ($("paste").value.trim()) {
        $("launch").disabled = true;
        setStatus("Resultados recebidos. Para associar e preparar as notas, abra a turma no SIAP nesta mesma aba e reabra o AXIS.", "warn");
      }
    }
  }

  function limparAnalise() {
    parsed = null;
    association = null;
    $("summary").classList.remove("show");
    $("launch").disabled = true;
    $("launch").textContent = "PREPARAR LANÇAMENTO";
    $("pending").replaceChildren();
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
    if (!parsed || !parsed.records || !parsed.records.length) {
      limparAnalise();
      if (parsed?.error) setStatus(parsed.error, "error");
      return;
    }

    if (!roster || !roster.ok) {
      limparAnalise();
      setStatus(parsed.records.length + " estudantes lidos. Abra a turma no SIAP para associar automaticamente.", "warn");
      return;
    }

    association = AXISEngine.associar(parsed.records, roster.alunos);
    const resumo = AXISEngine.resumirAssociacao(association);

    $("matched").textContent = resumo.associados;
    $("approx").textContent = resumo.aproximados;
    $("transferred").textContent = resumo.transferidosSIAP;
    $("unmatched").textContent =
      resumo.naoEncontrados + resumo.repetidosEvalBee + resumo.invalidos;

    $("summary").classList.add("show");

    const pendencias = parsed.records
      .filter(r =>
        !["Associado", "Associado por aproximação", "Transferido no SIAP"].includes(r.status) ||
        r.divergenciaTransferencia
      )
      .map(r => ({
        nome: r.nome,
        motivo: r.divergenciaTransferencia ? "Transferência divergente entre EvalBee e SIAP" : r.status
      }));

    mostrarPendencias(pendencias);

    $("launch").disabled = resumo.associados === 0;
    $("launch").textContent = "PREPARAR " + resumo.associados + " NOTA(S) NO SIAP";

    const precisaRevisao = pendencias.length;
    setStatus(
      resumo.associados + " de " + resumo.recebidos +
      " registros associados à turma." +
      (precisaRevisao ? " " + precisaRevisao + " ponto(s) ficam sinalizados para conferência." : " Não há divergências de associação."),
      precisaRevisao ? "warn" : "success"
    );
  }

  function analisarColagem() {
    const text = $("paste").value;
    if (!text.trim()) {
      limparAnalise();
      clearStatus();
      return;
    }

    parsed = AXISEngine.analisarTexto(text);
    association = null;

    if (parsed.error) {
      limparAnalise();
      setStatus(parsed.error, "error");
      return;
    }

    lastResultSource = "texto colado";
    exibirAssociacao();
  }

  function matrizParaAssociacao(matrix, source) {
    parsed = AXISEngine.analisarMatriz(matrix);
    association = null;
    lastResultSource = source;

    if (parsed.error) {
      limparAnalise();
      setStatus(parsed.error, "error");
      return;
    }

    exibirAssociacao();
  }

  async function inflateRaw(bytes) {
    if (typeof DecompressionStream !== "function") {
      throw new Error("Este navegador não consegue abrir XLSX diretamente. Salve a planilha como CSV ou copie a tabela.");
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
    const firstSheet = xmlElements(workbook, "sheet")[0];

    if (!firstSheet) throw new Error("O arquivo não possui uma aba de dados.");

    const relationId = [...firstSheet.attributes].find(a => a.localName === "id")?.value;
    const relation = xmlElements(relations, "Relationship")
      .find(x => x.getAttribute("Id") === relationId);

    if (!relation) throw new Error("Não encontrei a primeira aba da planilha.");

    const sheetPath = resolveSheetPath(relation.getAttribute("Target"));
    const sheetXml = files.get(sheetPath);
    if (!sheetXml) throw new Error("Não consegui abrir a primeira aba da planilha.");

    const sharedXml = files.get("xl/sharedStrings.xml");
    const shared = sharedXml
      ? xmlElements(parseXml(sharedXml, "sharedStrings.xml"), "si").map(si => si.textContent || "")
      : [];

    const sheet = parseXml(sheetXml, sheetPath);
    const matrix = [];

    xmlElements(sheet, "row").forEach(row => {
      const values = [];
      xmlElements(row, "c").forEach(cell => {
        const reference = cell.getAttribute("r");
        const index = columnNumber(reference);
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

    return matrix;
  }

  async function importFile(file) {
    if (!file) return;
    try {
      setStatus("Lendo " + file.name + "…", "info");
      const name = file.name.toLowerCase();
      let matrix;

      if (/\.xlsx$|\.xlsm$/.test(name)) {
        matrix = await readXlsx(file);
      } else if (/\.csv$|\.tsv$|\.txt$/.test(name)) {
        matrix = AXISEngine.textoParaMatriz(await file.text());
      } else {
        throw new Error("Formato não suportado. Use XLSX, XLSM, CSV, TSV ou TXT.");
      }

      $("paste").value = "";
      matrizParaAssociacao(matrix, file.name);
    } catch (error) {
      console.error("AXIS arquivo:", error);
      setStatus(error.message || "Não foi possível ler o arquivo.", "error");
    } finally {
      $("file").value = "";
    }
  }

  async function prepararLancamento() {
    if (!association || !roster || !activeTabId) return;

    const assignments = association.associated.map(r => ({
      chamada: r.chamada,
      nomeSIAP: r.nomeSIAP,
      acertos: r.acertos,
      tipoAssociacao: r.tipoAssociacao,
      divergenciaTransferencia: r.divergenciaTransferencia
    }));

    $("launch").disabled = true;
    $("launch").textContent = "PREPARANDO…";
    setStatus("Preparando os campos liberados no SIAP…", "info");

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

      const r = response;
      const message =
        "Preparadas: " + r.preenchidas +
        " · Já corretas: " + r.jaCorretas +
        " · Ausentes: " + r.ausentes +
        " · Transferidos: " + r.transferidos +
        " · Bloqueados: " + r.bloqueados +
        " · Frequência para revisar: " + r.frequenciaRevisar +
        " · Não conferidos: " + r.naoConferidos;

      setStatus(message + ". O botão SALVAR não foi acionado.", "success");

      mostrarPendencias(r.pendencias || []);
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

  scanSiap();
})();