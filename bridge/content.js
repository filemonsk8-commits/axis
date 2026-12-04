(() => {
  "use strict";

  if (window.__AXIS_SIAP_BRIDGE__) return;
  window.__AXIS_SIAP_BRIDGE__ = true;

  const VERSION = "0.4.0";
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

  const CODIGOS_DISCIPLINA = {
    "1": "Língua Portuguesa",
    "2": "Matemática",
    "3": "Geografia",
    "4": "História",
    "7": "Educação Física",
    "8": "Arte",
    "322": "Inglês",
    "790": "Ciências"
  };

  function normalizarDisciplina(valor) {
    let s = String(valor ?? "").normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "").toLowerCase()
      .replace(/[^a-z0-9]/g, "");
    s = s.replace(/^(disciplina|materia|componentecurricular|componente)/, "");
    const aliases = {
      portugues: "linguaportuguesa",
      portuguesa: "linguaportuguesa",
      linguaportugues: "linguaportuguesa",
      edfisica: "educacaofisica",
      educacaofisica: "educacaofisica",
      cienciasdanatureza: "ciencias",
      ingles: "ingles",
      linguainglesa: "ingles"
    };
    return aliases[s] || s;
  }

  function elementoVisivel(el) {
    if (!el) return false;
    const st = window.getComputedStyle(el);
    return st.display !== "none" && st.visibility !== "hidden" &&
      el.getClientRects().length > 0;
  }

  function textoUtilDisciplina(valor) {
    const t = String(valor ?? "").replace(/\s+/g, " ").trim();
    if (!t || t.length > 120) return "";
    const key = normalizarDisciplina(t);
    if (
      /^(selecione|todos|todas)$/.test(key) ||
      /selecaoautomatica|escolhamanual|aguardando|carregando|naoidentificada/.test(key) ||
      /^(disciplina|materia|componentecurricular|componente)$/.test(key)
    ) return "";

    return t
      .replace(/^(disciplina|mat[eé]ria|componente curricular|componente)\s*[:\-]\s*/i, "")
      .replace(/^\d+\s*[-–:]\s*/, "")
      .replace(/\s*[-–:]\s*\d+º?\s*(?:ano|série|s[eé]rie)?$/i, "")
      .replace(/\s*\(\d+\)\s*$/, "")
      .trim();
  }

  function detectarDisciplinaSIAP() {
    const prioritarios = [];
    const secundarios = [];
    const adicionar = (lista, valor, fonte) => {
      const nome = textoUtilDisciplina(valor);
      if (nome) lista.push({ nome, fonte });
    };

    [...document.querySelectorAll("select, input, textarea")].forEach(el => {
      if (el.closest("#axis-70-abrir")) return;
      const meta = [
        el.id, el.name, el.getAttribute("aria-label"), el.getAttribute("title")
      ].filter(Boolean).join(" ");
      const rotulos = el.labels ? [...el.labels].map(x => x.innerText || "").join(" ") : "";
      const contexto = meta + " " + rotulos + " " +
        (el.closest("tr")?.innerText || el.parentElement?.innerText || "");

      if (!/disciplina|materia|componente.?curricular|componente/i.test(contexto)) return;
      if (!elementoVisivel(el) && !(el.tagName === "INPUT" && el.type === "hidden")) return;

      if (el.tagName === "SELECT") {
        const textoOpcao = textoUtilDisciplina(el.selectedOptions?.[0]?.textContent);
        if (textoOpcao && !/^\d+$/.test(textoOpcao)) {
          adicionar(prioritarios, textoOpcao, "campo " + (meta || "disciplina"));
        }
        const codigo = CODIGOS_DISCIPLINA[String(el.value ?? "").trim()];
        if (codigo) adicionar(prioritarios, codigo, "código " + el.value);
      } else {
        const value = String(el.value ?? "").trim();
        const codigo = CODIGOS_DISCIPLINA[value];
        if (codigo) adicionar(prioritarios, codigo, "código " + value);
        else if (value && !/^\d+$/.test(value)) adicionar(prioritarios, value, "campo " + (meta || "disciplina"));
      }
    });

    [...document.querySelectorAll("label, td, th, span, div, p, h1, h2, h3, legend")]
      .forEach(el => {
        if (el.closest("#axis-70-abrir") || !elementoVisivel(el)) return;
        const txt = (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim();
        if (!txt || txt.length > 160) return;
        const match = txt.match(/(?:disciplina|mat[eé]ria|componente curricular|componente)\s*[:\-]\s*([^|;·]+)/i);
        if (match) adicionar(secundarios, match[1], "texto da tela");

        if (/^(disciplina|mat[eé]ria|componente curricular|componente)\s*:?$/i.test(txt)) {
          const next = el.nextElementSibling;
          if (next && !next.closest("#axis-70-abrir")) {
            adicionar(secundarios, next.innerText || next.textContent, "rótulo da tela");
          }
          const cell = el.closest("td, th");
          if (cell?.nextElementSibling && !cell.nextElementSibling.closest("#axis-70-abrir")) {
            adicionar(secundarios, cell.nextElementSibling.innerText, "célula ao lado do rótulo");
          }
        }
      });

    const list = prioritarios.length ? prioritarios : secundarios;
    const unique = new Map();
    list.forEach(item => {
      const key = normalizarDisciplina(item.nome);
      if (key && !unique.has(key)) unique.set(key, item);
    });

    if (unique.size === 1) {
      const item = [...unique.values()][0];
      return { nome: item.nome, fonte: item.fonte, ambiguo: false, opcoes: [] };
    }
    if (unique.size > 1) {
      return {
        nome: "",
        fonte: "",
        ambiguo: true,
        opcoes: [...unique.values()].map(x => x.nome)
      };
    }
    return { nome: "", fonte: "", ambiguo: false, opcoes: [] };
  }

  function detectarContextoTurma() {
    const candidatos = [];
    const adicionar = (valor, fonte, prioridade) => {
      const texto = String(valor ?? "").replace(/\s+/g, " ").trim();
      if (!texto || texto.length > 260) return;
      if (!candidatos.some(item => item.texto === texto)) {
        candidatos.push({ texto, fonte, prioridade });
      }
    };

    // Primeiro, valores efetivamente selecionados nos controles visíveis do SIAP.
    [...document.querySelectorAll("select")].forEach(el => {
      if (!elementoVisivel(el)) return;
      const texto = el.selectedOptions?.[0]?.textContent || "";
      if (!texto.trim()) return;
      const meta = [
        el.id, el.name, el.getAttribute("aria-label"), el.getAttribute("title"),
        el.labels ? [...el.labels].map(label => label.innerText || "").join(" ") : ""
      ].filter(Boolean).join(" ");
      const prioridade = /turma|s[eé]rie|ano|etapa|bimestre|per[ií]odo/i.test(meta) ? 0 : 1;
      adicionar(texto, "seleção " + (meta || "do SIAP"), prioridade);
    });

    [...document.querySelectorAll("h1,h2,h3,legend,.breadcrumb,[class*='breadcrumb'],[id*='breadcrumb']")]
      .forEach(el => {
        if (el.closest("#axis-70-abrir") || !elementoVisivel(el)) return;
        adicionar(el.innerText || el.textContent, "identificação da página", 2);
      });

    adicionar(document.title, "título da página", 3);

    const combinar = candidatos
      .sort((a, b) => a.prioridade - b.prioridade)
      .map(item => item.texto)
      .join(" | ");

    const tecnico = /\b(?:ensino|curso)\s+t[eé]cnico\b|\bt[eé]cnico\s+integrado\b/i.test(combinar);
    const fundamental = /\bensino\s+fundamental\b|\b[6-9]\s*[º°o]\s*ano\b/i.test(combinar);
    const medio = /\bensino\s+m[eé]dio\b|\b[1-3]\s*[ªa]\s*s[eé]rie\b/i.test(combinar);

    let etapa = "nao_identificada";
    let etapaLabel = "Etapa não identificada";
    if (tecnico) {
      etapa = "tecnico";
      etapaLabel = "Ensino Técnico";
    } else if (fundamental) {
      etapa = "fundamental";
      etapaLabel = "Ensino Fundamental";
    } else if (medio) {
      etapa = "medio";
      etapaLabel = "Ensino Médio";
    }

    const serieMatch =
      combinar.match(/\b([1-3])\s*[ªa]\s*s[eé]rie\b/i) ||
      combinar.match(/\b([6-9])\s*[º°o]\s*ano\b/i);
    const serie = serieMatch
      ? serieMatch[0].replace(/\s+/g, " ").trim()
      : "";

    const anoMatch = combinar.match(/\b(20\d{2})\b/);
    const bimestreMatch = combinar.match(/\b([1-4])\s*(?:º|°)?\s*bimestre\b/i);
    const turnoMatch = combinar.match(/\b(matutino|vespertino|noturno|integral)\b/i);

    const descricao = candidatos
      .sort((a, b) => a.prioridade - b.prioridade)
      .find(item =>
        /ensino|s[eé]rie|[6-9]\s*[º°o]\s*ano/i.test(item.texto)
      );

    return {
      etapa,
      etapaLabel,
      serie,
      anoLetivo: anoMatch ? anoMatch[1] : "",
      bimestre: bimestreMatch ? Number(bimestreMatch[1]) : null,
      turno: turnoMatch ? turnoMatch[1] : "",
      descricao: descricao ? descricao.texto : "",
      fonte: descricao ? descricao.fonte : ""
    };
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

    const disciplina = detectarDisciplinaSIAP();
    const contexto = detectarContextoTurma();
    const fingerprint = [
      location.pathname,
      contexto.etapa,
      contexto.serie,
      contexto.anoLetivo,
      contexto.bimestre,
      disciplina.nome || (disciplina.ambiguo ? disciplina.opcoes.join(",") : ""),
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
      disciplina,
      contexto,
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
      const nome = match[2].trim();
      return [{
        chamada: Number(match[1]),
        nome,
        chave: normalizarNome(nome),
        transferido:
          /\((?:transferid[oa]|inativo)\)\s*$/i.test(nome) ||
          [...linha.querySelectorAll("[data-codigosituacao]")]
            .some(el => el.getAttribute("data-codigosituacao") === "T"),
        campo,
        linha,
        liberado: !campo.disabled && !campo.readOnly,
        frequencia: frequencia(linha)
      }];
    });

    const porChamada = new Map(alunosAtuais.map(a => [a.chamada, a]));
    const atribuicoes = new Map();
    const assignments = Array.isArray(request.assignments) ? request.assignments : [];
    const resumo = {
      ok: true,
      preenchidas: 0,
      jaCorretas: 0,
      ausentes: 0,
      transferidos: alunosAtuais.filter(a => a.transferido).length,
      bloqueados: 0,
      frequenciaRevisar: 0,
      naoConferidos: 0,
      semAssociacao: 0,
      divergenciasTransferencia: 0,
      aproximados: 0,
      pendencias: []
    };

    assignments.forEach(item => {
      const aluno = porChamada.get(Number(item.chamada));
      if (!aluno || aluno.chave !== normalizarNome(item.nomeSIAP || "")) {
        resumo.naoConferidos++;
        resumo.pendencias.push({
          chamada: item.chamada,
          nome: item.nomeSIAP || item.nome || "",
          motivo: "Estudante não corresponde mais à turma aberta"
        });
        return;
      }
      if (atribuicoes.has(aluno.chamada)) {
        resumo.naoConferidos++;
        resumo.pendencias.push({
          chamada: aluno.chamada,
          nome: aluno.nome,
          motivo: "Mais de um resultado foi associado à mesma chamada"
        });
        return;
      }
      atribuicoes.set(aluno.chamada, item);
      if (item.tipoAssociacao === "APROXIMADA") resumo.aproximados++;
      if (item.divergenciaTransferencia) resumo.divergenciasTransferencia++;
    });

    const fila = [];

    alunosAtuais.forEach(aluno => {
      if (aluno.transferido) return;

      const registro = atribuicoes.get(aluno.chamada);
      if (!registro) {
        resumo.semAssociacao++;
        return;
      }

      if (aluno.frequencia === "AUSENTE") {
        resumo.ausentes++;
        return;
      }

      if (aluno.frequencia !== "PRESENTE") {
        resumo.frequenciaRevisar++;
        resumo.pendencias.push({
          chamada: aluno.chamada,
          nome: aluno.nome,
          motivo: "Frequência para conferir: " + aluno.frequencia
        });
        return;
      }

      if (!aluno.liberado) {
        resumo.bloqueados++;
        resumo.pendencias.push({
          chamada: aluno.chamada,
          nome: aluno.nome,
          motivo: "Campo de acertos bloqueado no SIAP"
        });
        return;
      }

      const esperado = numero(registro.acertos);
      if (esperado === null || esperado < 0 || !Number.isInteger(esperado)) {
        resumo.naoConferidos++;
        resumo.pendencias.push({
          chamada: aluno.chamada,
          nome: aluno.nome,
          motivo: "Valor de acertos inválido"
        });
        return;
      }

      const atual = numero(aluno.campo.value);
      if (atual === esperado) {
        resumo.jaCorretas++;
        return;
      }

      fila.push({ aluno, registro, esperado });
    });

    fila.sort((a, b) => a.aluno.chamada - b.aluno.chamada);

    fila.forEach((item, index) => {
      const proximo = fila[index + 1];
      if (atualizarCampo(
        item.aluno.campo,
        item.esperado,
        proximo?.aluno.campo || null
      )) {
        resumo.preenchidas++;
      } else {
        resumo.bloqueados++;
        resumo.pendencias.push({
          chamada: item.aluno.chamada,
          nome: item.aluno.nome,
          motivo: "O campo não pôde ser atualizado"
        });
      }
    });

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