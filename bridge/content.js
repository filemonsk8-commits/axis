(() => {
  "use strict";

  if (window.__AXIS_SIAP_BRIDGE__) return;
  window.__AXIS_SIAP_BRIDGE__ = true;

  const VERSION = "0.2.0";
  const TABLE_SELECTOR =
    "#cphFuncionalidade_cphCampos_gdvLista, table[id$='gdvLista'], table[id*='gdvLista']";

  function normalizarNome(nome) {
    let s = String(nome ?? "").trim();
    for (let i = 0; i < 5; i++) {
      const antes = s;
      s = s.replace(/\s*\((?:transferid[oa]|inativo)\)\s*$/i, "").trim();
      if (antes === s) break;
    }
    return s.normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .replace(/\s+/g, " ")
      .trim()
      .replace(/\bd\s+angelo\b/g, "dangelo");
  }

  function numero(valor) {
    if (valor === null || valor === undefined) return null;
    const s = String(valor).trim().replace(/\s/g, "").replace(",", ".");
    if (!/^-?\d+(?:\.\d+)?$/.test(s)) return null;
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  }

  function frequencia(linha) {
    const caixas = [...linha.querySelectorAll('input[type="checkbox"]')];
    if (caixas.length !== 4) return "NÃO IDENTIFICADA";

    const [p1, a1, p2, a2] = caixas.map(x => x.checked === true);

    if ((p1 && a1) || (p2 && a2)) return "CONFLITO";
    if (!p1 && !p2 && (a1 || a2)) return "AUSENTE";
    if ((p1 || p2) && !a1 && !a2) return "PRESENTE";
    if ((p1 || p2) && (a1 || a2)) return "MISTA";
    return "SEM MARCAÇÃO";
  }

  function localizarTabela() {
    return document.querySelector(TABLE_SELECTOR);
  }

  function lerTurma() {
    const tabela = localizarTabela();
    if (!tabela) {
      return {
        ok: false,
        erro: "A tela de lançamento do SIAP não foi encontrada. Abra uma turma e atualize a página.",
        alunos: []
      };
    }

    const alunos = [...tabela.querySelectorAll("tr")].flatMap(linha => {
      const texto = linha.cells?.[0]?.innerText || "";
      const match = texto.replace(/\s+/g, " ").trim().match(/^\s*(\d+)\s*-\s*(.+)$/);
      const campo = linha.querySelector("input.t-acertos");

      if (!match || !campo) return [];

      const nome = match[2].trim();
      const transferido =
        /\((?:transferid[oa]|inativo)\)\s*$/i.test(nome) ||
        [...linha.querySelectorAll("[data-codigosituacao]")]
          .some(el => el.getAttribute("data-codigosituacao") === "T");

      return [{
        chamada: Number(match[1]),
        nome,
        chave: normalizarNome(nome),
        transferido,
        liberado: !campo.disabled && !campo.readOnly,
        valorAtual: numero(campo.value),
        frequencia: frequencia(linha),
        linha,
        campo
      }];
    });

    if (!alunos.length) {
      return {
        ok: false,
        erro: "Encontrei a página do SIAP, mas não identifiquei os alunos e os campos de acertos.",
        alunos: []
      };
    }

    const fingerprint = [
      location.pathname,
      ...alunos.map(a => a.chamada + ":" + a.chave)
    ].join("|");

    return {
      ok: true,
      alunos: alunos.map(a => ({
        chamada: a.chamada,
        nome: a.nome,
        chave: a.chave,
        transferido: a.transferido,
        liberado: a.liberado,
        valorAtual: a.valorAtual,
        frequencia: a.frequencia
      })),
      fingerprint,
      titulo: document.title,
      url: location.href,
      total: alunos.length
    };
  }

  function dispararTecla(campo, tipo, tecla) {
    campo.dispatchEvent(new KeyboardEvent(tipo, {
      key: tecla,
      code: tecla === "Enter" ? "Enter" : "Tab",
      keyCode: tecla === "Enter" ? 13 : 9,
      which: tecla === "Enter" ? 13 : 9,
      bubbles: true,
      cancelable: true
    }));
  }

  function atualizarCampo(campo, valor, proximoCampo) {
    if (!campo || campo.disabled || campo.readOnly) return false;

    campo.focus();

    const setter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype, "value"
    )?.set;

    if (setter) setter.call(campo, String(valor));
    else campo.value = String(valor);

    campo.dispatchEvent(new Event("input", { bubbles: true }));
    campo.dispatchEvent(new Event("change", { bubbles: true }));
    dispararTecla(campo, "keydown", "Enter");
    dispararTecla(campo, "keypress", "Enter");
    dispararTecla(campo, "keyup", "Enter");
    campo.dispatchEvent(new Event("change", { bubbles: true }));
    campo.blur();

    if (proximoCampo && proximoCampo !== campo &&
        !proximoCampo.disabled && !proximoCampo.readOnly) {
      proximoCampo.focus();
      proximoCampo.blur();
    }

    return true;
  }

  function aplicarLancamento(request) {
    const turma = lerTurma();
    if (!turma.ok) return turma;

    if (request.fingerprint && request.fingerprint !== turma.fingerprint) {
      return {
        ok: false,
        erro: "A turma ou a lista de estudantes mudou desde a leitura. Reabra o AXIS para atualizar a associação."
      };
    }

    const tabela = localizarTabela();
    const linhas = [...tabela.querySelectorAll("tr")];
    const alunosAtuais = linhas.flatMap(linha => {
      const texto = linha.cells?.[0]?.innerText || "";
      const match = texto.replace(/\s+/g, " ").trim().match(/^\s*(\d+)\s*-\s*(.+)$/);
      const campo = linha.querySelector("input.t-acertos");
      if (!match || !campo) return [];
      return [{
        chamada: Number(match[1]),
        nome: match[2].trim(),
        chave: normalizarNome(match[2].trim()),
        transferido:
          /\((?:transferid[oa]|inativo)\)\s*$/i.test(match[2].trim()) ||
          [...linha.querySelectorAll("[data-codigosituacao]")]
            .some(el => el.getAttribute("data-codigosituacao") === "T"),
        campo,
        linha,
        liberado: !campo.disabled && !campo.readOnly,
        frequencia: frequencia(linha)
      }];
    });

    const porChamada = new Map(alunosAtuais.map(a => [a.chamada, a]));
    const ordenados = alunosAtuais.slice().sort((a, b) => a.chamada - b.chamada);
    const indices = new Map(ordenados.map((a, i) => [a.chamada, i]));

    const resumo = {
      ok: true,
      preenchidas: 0,
      jaCorretas: 0,
      ausentes: 0,
      transferidos: 0,
      bloqueados: 0,
      frequenciaRevisar: 0,
      naoConferidos: 0,
      divergenciasTransferencia: 0,
      aproximados: 0,
      pendencias: []
    };

    const assignments = Array.isArray(request.assignments) ? request.assignments : [];

    for (const item of assignments) {
      const aluno = porChamada.get(Number(item.chamada));
      if (!aluno || aluno.chave !== normalizarNome(item.nomeSIAP || "")) {
        resumo.naoConferidos++;
        resumo.pendencias.push({
          chamada: item.chamada,
          nome: item.nomeSIAP || item.nome || "",
          motivo: "Estudante não corresponde mais à turma aberta"
        });
        continue;
      }

      if (item.tipoAssociacao === "APROXIMADA") resumo.aproximados++;
      if (item.divergenciaTransferencia) resumo.divergenciasTransferencia++;

      if (aluno.transferido) {
        resumo.transferidos++;
        continue;
      }

      if (aluno.frequencia === "AUSENTE") {
        resumo.ausentes++;
        continue;
      }

      if (aluno.frequencia !== "PRESENTE") {
        resumo.frequenciaRevisar++;
        resumo.pendencias.push({
          chamada: aluno.chamada,
          nome: aluno.nome,
          motivo: "Frequência para conferir: " + aluno.frequencia
        });
        continue;
      }

      if (!aluno.liberado) {
        resumo.bloqueados++;
        resumo.pendencias.push({
          chamada: aluno.chamada,
          nome: aluno.nome,
          motivo: "Campo de acertos bloqueado no SIAP"
        });
        continue;
      }

      const esperado = numero(item.acertos);
      if (esperado === null || esperado < 0) {
        resumo.naoConferidos++;
        resumo.pendencias.push({
          chamada: aluno.chamada,
          nome: aluno.nome,
          motivo: "Valor de acertos inválido"
        });
        continue;
      }

      const atual = numero(aluno.campo.value);
      if (atual === esperado) {
        resumo.jaCorretas++;
        continue;
      }

      const proximoIndice = indices.get(aluno.chamada) + 1;
      const proximoAluno = ordenados[proximoIndice];
      const proximoCampo = proximoAluno ? proximoAluno.campo : null;

      if (atualizarCampo(aluno.campo, esperado, proximoCampo)) {
        resumo.preenchidas++;
      } else {
        resumo.bloqueados++;
      }
    }

    resumo.mensagem = resumo.preenchidas + " notas preparadas. O botão SALVAR não foi acionado.";
    return resumo;
  }

  function responder(request) {
    if (!request || typeof request !== "object") return { ok: false, erro: "Comando inválido." };
    if (request.type === "AXIS_SCAN") return lerTurma();
    if (request.type === "AXIS_APPLY") return aplicarLancamento(request);
    if (request.type === "AXIS_PING") return { ok: true, version: VERSION };
    return { ok: false, erro: "Comando AXIS desconhecido." };
  }

  if (typeof browser !== "undefined" && browser.runtime?.onMessage) {
    browser.runtime.onMessage.addListener((request) => responder(request));
  } else if (typeof chrome !== "undefined" && chrome.runtime?.onMessage) {
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
      sendResponse(responder(request));
      return false;
    });
  }

  console.info("AXIS Bridge " + VERSION + " ativo no SIAP.");
})();