(function (root) {
  "use strict";

  const CODIGOS_DISCIPLINA_SIAP = Object.freeze({
    "1": "Língua Portuguesa",
    "2": "Matemática",
    "3": "Geografia",
    "4": "História",
    "7": "Educação Física",
    "8": "Arte",
    "322": "Inglês",
    "790": "Ciências"
  });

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
    if (valor === null || valor === undefined || valor === "") return null;
    if (typeof valor === "number") return Number.isFinite(valor) ? valor : null;
    const s = String(valor).trim()
      .replace(/\s/g, "")
      .replace(/\.(?=\d{3}(?:\D|$))/g, "")
      .replace(",", ".");
    if (!/^-?\d+(?:\.\d+)?$/.test(s)) return null;
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  }

  function acertoInteiro(valor) {
    const n = numero(valor);
    return n !== null && n >= 0 && Number.isInteger(n) ? n : null;
  }

  function chaveCabecalho(valor) {
    return String(valor ?? "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");
  }

  function normalizarDisciplina(valor) {
    let s = chaveCabecalho(valor);
    s = s.replace(/^(disciplina|materia|componentecurricular|componente)[:\-]?/, "");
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

  function correspondeDisciplina(a, b) {
    const A = normalizarDisciplina(a);
    const B = normalizarDisciplina(b);
    return !!A && !!B && A === B;
  }

  function colunaNome(valor) {
    return /^(estudante|estudantes|aluno|alunos|nome|nomecompleto|nomedoestudante|nomedoaluno|student|fullname)$/.test(
      chaveCabecalho(valor)
    );
  }

  function colunaAcertos(valor) {
    return /^(acerto|acertos|acertostotal|respostascorretas|respostacorreta|totalderespostascorretas|totalderespostascorreta|totaldeacertos|quantidadedeacertos|qtdacertos|qtdeacertos|questoescorretas|totalcorretas|corretas|correct|correctanswers|correctanswer|numbercorrect|totalcorrect)$/.test(
      chaveCabecalho(valor)
    );
  }

  function dividirCSV(linha, separador) {
    const partes = [];
    let atual = "";
    let aspas = false;
    for (let i = 0; i < linha.length; i++) {
      const ch = linha[i];
      if (ch === '"') {
        if (aspas && linha[i + 1] === '"') {
          atual += '"';
          i++;
        } else {
          aspas = !aspas;
        }
      } else if (ch === separador && !aspas) {
        partes.push(atual.trim());
        atual = "";
      } else {
        atual += ch;
      }
    }
    partes.push(atual.trim());
    return partes;
  }

  function dividirMarkdown(linha) {
    let s = String(linha).trim();
    if (s.startsWith("|")) s = s.slice(1);
    if (s.endsWith("|")) s = s.slice(0, -1);
    return s.split("|").map(x => x.trim());
  }

  function ehSeparador(linha) {
    return linha.length > 0 && linha.every(c =>
      /^:?-{2,}:?$/.test(String(c).replace(/\s/g, ""))
    );
  }

  function separadorTexto(linhas) {
    if (linhas.some(l => l.includes("|"))) return "|";
    const amostra = linhas.slice(0, 12);
    const contagens = ["\t", ";", ","].map(sep => ({
      sep,
      total: amostra.reduce((s, l) => s + (l.split(sep).length - 1), 0)
    })).sort((a, b) => b.total - a.total);
    return contagens[0].total > 0 ? contagens[0].sep : null;
  }

  function textoParaMatriz(texto) {
    const linhas = String(texto ?? "").replace(/^\uFEFF/, "")
      .split(/\r?\n/).map(x => x.trim()).filter(Boolean);
    if (!linhas.length) return [];
    const sep = separadorTexto(linhas);
    return linhas.map(l =>
      l.includes("|") ? dividirMarkdown(l) : (sep ? dividirCSV(l, sep) : [l])
    ).filter(c => !ehSeparador(c));
  }

  function analisarColagem(texto) {
    const linhas = String(texto ?? "")
      .replace(/^\uFEFF/, "")
      .split(/\r?\n/)
      .map(x => x.trim())
      .filter(Boolean);

    if (!linhas.length) {
      return { registros: [], erro: "Cole os resultados antes de preparar." };
    }

    const sep = separadorTexto(linhas);
    const matriz = linhas.map(l =>
      l.includes("|") ? dividirMarkdown(l) : (sep ? dividirCSV(l, sep) : [l])
    ).filter(c => !ehSeparador(c));

    let linhaCab = -1;
    let colNome = -1;
    let colAcertos = -1;

    for (let i = 0; i < Math.min(20, matriz.length); i++) {
      const n = matriz[i].findIndex(colunaNome);
      const a = matriz[i].findIndex(colunaAcertos);
      if (n >= 0 && a >= 0) {
        linhaCab = i;
        colNome = n;
        colAcertos = a;
        break;
      }
    }

    if (linhaCab < 0) {
      const cabecalhoComNome = matriz.slice(0, 20).find(linha =>
        linha.some(colunaNome)
      );
      if (cabecalhoComNome && cabecalhoComNome.some(valor =>
        /^(nota|pontuacao|score|classificacao)$/i.test(chaveCabecalho(valor))
      )) {
        return {
          registros: [],
          erro: "A tabela apresenta Nota/Pontuação, não quantidade de acertos. O AXIS não utilizará esse valor."
        };
      }
    }

    const registros = [];

    if (linhaCab >= 0) {
      for (let i = linhaCab + 1; i < matriz.length; i++) {
        const c = matriz[i];
        if (c.length <= Math.max(colNome, colAcertos)) continue;

        const nome = String(c[colNome] ?? "").trim();
        const bruto = String(c[colAcertos] ?? "").trim();

        if (!nome || !bruto || /^(total|media|m[eé]dia geral)$/i.test(nome)) continue;

        const acertos = acertoInteiro(bruto);
        registros.push({
          nome,
          chave: normalizarNome(nome),
          acertos,
          transferidoEvalBee: /\((?:transferid[oa]|inativo)\)\s*$/i.test(nome),
          status: acertos === null ? "Acertos inválidos" : "Pendente"
        });
      }
    } else {
      for (const linha of linhas) {
        let nome = "";
        let bruto = "";

        if (linha.includes("|") || (sep && linha.includes(sep))) {
          const c = linha.includes("|") ? dividirMarkdown(linha) : dividirCSV(linha, sep);
          const nums = c.map((v, i) => ({ i, n: acertoInteiro(v) }))
            .filter(x => x.n !== null);
          if (nums.length) {
            const ultimo = nums[nums.length - 1];
            bruto = String(c[ultimo.i]).trim();
            nome = c.slice(0, ultimo.i).filter(x => String(x).trim()).join(" ").trim();
          }
        } else {
          const m = linha.match(/^(.+?)(?:\s+[|:–—-]?\s*)(\d+)\s*(?:acertos?|respostas?\s+corretas?)?\s*$/i);
          if (m) {
            nome = m[1].replace(/[|:–—-]+\s*$/, "").trim();
            bruto = m[2];
          }
        }

        if (!nome || !bruto || colunaNome(nome) || colunaAcertos(nome)) continue;

        const acertos = acertoInteiro(bruto);
        registros.push({
          nome,
          chave: normalizarNome(nome),
          acertos,
          transferidoEvalBee: /\((?:transferid[oa]|inativo)\)\s*$/i.test(nome),
          status: acertos === null ? "Acertos inválidos" : "Pendente"
        });
      }
    }

    if (!registros.length) {
      for (let i = 0; i < linhas.length - 1; i++) {
        const nome = linhas[i].trim();
        const acertos = acertoInteiro(linhas[i + 1]);
        if (!nome || acertos === null ||
            /^(estudante|estudantes|aluno|alunos|nome|acertos|respostas corretas)$/i.test(nome) ||
            /^[\d.,]+$/.test(nome)) continue;

        registros.push({
          nome,
          chave: normalizarNome(nome),
          acertos,
          transferidoEvalBee: /\((?:transferid[oa]|inativo)\)\s*$/i.test(nome),
          status: "Pendente"
        });
        i++;
      }
    }

    if (!registros.length || !registros.some(r => r.acertos !== null)) {
      return {
        registros: [],
        erro: "Não encontrei pares de nome e quantidade inteira de acertos. Use ACERTOS ou RESPOSTAS CORRETAS. Nota/Pontuação não será utilizada."
      };
    }

    return { registros, erro: null };
  }

  function analisarMatrizSimples(matriz) {
    const linhas = (matriz || []).map(row => (row || []).map(x => String(x ?? "").trim()));
    const texto = linhas.map(row => row.join("\t")).join("\n");
    return analisarColagem(texto);
  }

  function lerPlanilhaEvalBeeMatrizes(abas) {
    const opcoes = [];
    const avisos = [];
    let encontrouEstrutura = false;

    for (const aba of (abas || [])) {
      const nomeAba = String(aba.nome || "Planilha").trim();
      const matriz = aba.matriz || [];
      let idxCab = -1;
      let headers = [];

      for (let i = 0; i < Math.min(15, matriz.length); i++) {
        const h = matriz[i].map(v => String(v ?? "").trim());
        if (h.findIndex(colunaNome) >= 0 && h.findIndex(colunaAcertos) >= 0) {
          idxCab = i;
          headers = h;
          break;
        }
      }

      if (idxCab < 0) continue;
      encontrouEstrutura = true;

      const idxNome = headers.findIndex(colunaNome);
      const idxTotal = headers.findIndex(colunaAcertos);
      const idxExame = headers.findIndex(h =>
        /^(exame|disciplina|materia|subject|assessment)$/.test(chaveCabecalho(h))
      );
      const idxNaoRespondidas = headers.findIndex(h =>
        /^(notattempted|naorespondidas|naorespondida)$/.test(chaveCabecalho(h))
      );
      const qMarks = headers
        .map((h, i) => ({ i, h: chaveCabecalho(h) }))
        .filter(x => /^q\d+marks$/.test(x.h))
        .map(x => x.i);
      const primeiroQ = headers.findIndex(h =>
        /^q\s*\d+\s*(options|key|marks)$/i.test(h)
      );
      const inicioAreas = idxNaoRespondidas >= 0 ? idxNaoRespondidas + 1 : idxTotal + 1;
      const fimAreas = primeiroQ >= 0 ? primeiroQ : headers.length;
      const excluidos = new Set([idxNome, idxTotal, idxExame, idxNaoRespondidas]);
      const indicesAreas = [];

      for (let i = Math.max(0, inicioAreas); i < fimAreas; i++) {
        const nomeArea = String(headers[i] ?? "").trim();
        if (!nomeArea || excluidos.has(i)) continue;
        if (/^(totaldemarcas|nota|classificacao|respostascorretas|respostasincorretas|exame|conjuntodeexames|numdalista)$/i.test(chaveCabecalho(nomeArea))) continue;
        indicesAreas.push({ i, nome: nomeArea });
      }

      const linhasDados = matriz.slice(idxCab + 1).filter(row =>
        Array.isArray(row) && String(row[idxNome] ?? "").trim()
      );
      if (!linhasDados.length) continue;

      const grupos = new Map();
      linhasDados.forEach(row => {
        const exame = String(row[idxExame] || nomeAba).trim() || nomeAba;
        if (!grupos.has(exame)) grupos.set(exame, []);
        grupos.get(exame).push(row);
      });

      for (const [exame, rows] of grupos) {
        const registrosTotal = rows.map(row => {
          const nome = String(row[idxNome] ?? "").trim();
          const acertos = acertoInteiro(row[idxTotal]);
          return {
            nome,
            chave: normalizarNome(nome),
            acertos,
            transferidoEvalBee: /\((?:transferid[oa]|inativo)\)\s*$/i.test(nome),
            status: acertos === null ? "Acertos inválidos — coluna Respostas corretas" : "Pendente"
          };
        }).filter(r => r.nome);

        if (!registrosTotal.length) continue;

        opcoes.push({
          chave: "TOTAL_" + opcoes.length,
          rotulo: "Total de acertos — " + exame,
          disciplina: exame,
          tipo: "total",
          registros: registrosTotal,
          detalhe: "Fonte: " + nomeAba + ". Usa exclusivamente Respostas corretas."
        });

        if (indicesAreas.length && qMarks.length) {
          const positivos = new Set();
          rows.forEach(row => qMarks.forEach(i => {
            const v = numero(row[i]);
            if (v !== null && v > 0) positivos.add(Number(v.toFixed(8)));
          }));
          const unidades = Array.from(positivos);

          if (unidades.length === 1) {
            const unidade = unidades[0];
            const porArea = indicesAreas.map(area => ({ area, registros: [] }));
            let conversaoConfiavel = true;

            rows.forEach(row => {
              const nome = String(row[idxNome] ?? "").trim();
              if (!nome) return;
              const total = acertoInteiro(row[idxTotal]);
              let soma = 0;
              const calculados = [];

              for (const area of indicesAreas) {
                const bruto = row[area.i];
                const pontos = bruto === "" || bruto === null ? 0 : numero(bruto);
                if (pontos === null || pontos < 0) {
                  conversaoConfiavel = false;
                  break;
                }
                const q = pontos / unidade;
                const contagem = Math.round(q);
                if (Math.abs(q - contagem) > 0.025) {
                  conversaoConfiavel = false;
                  break;
                }
                calculados.push(contagem);
                soma += contagem;
              }

              if (total === null || soma !== total) conversaoConfiavel = false;

              if (calculados.length === indicesAreas.length) {
                porArea.forEach((item, ix) => {
                  item.registros.push({
                    nome,
                    chave: normalizarNome(nome),
                    acertos: calculados[ix],
                    transferidoEvalBee: /\((?:transferid[oa]|inativo)\)\s*$/i.test(nome),
                    status: "Pendente"
                  });
                });
              }
            });

            if (conversaoConfiavel) {
              porArea.forEach(item => opcoes.push({
                chave: "AREA_" + opcoes.length,
                rotulo: item.area.nome + " — " + exame,
                disciplina: item.area.nome,
                tipo: "area",
                registros: item.registros,
                detalhe: "Pontuação dividida por " + unidade.toLocaleString("pt-BR") +
                  " ponto por acerto. Soma das áreas conferida com o total de respostas corretas."
              }));
            } else {
              avisos.push(exame + ": conversão das pontuações por área não passou na conferência. Disponível somente o total.");
            }
          } else {
            avisos.push(exame + ": valor por questão não identificado como único. Disponível somente o total.");
          }
        } else if (indicesAreas.length) {
          avisos.push(exame + ": faltam marcas por questão para confirmar a conversão em acertos. Disponível somente o total.");
        }
      }
    }

    if (!encontrouEstrutura) {
      return { opcoes: [], avisos, erro: "Não encontrei as colunas Nome/Estudante e Respostas corretas/Acertos." };
    }
    if (!opcoes.length) {
      return { opcoes: [], avisos, erro: "A planilha foi lida, mas não contém estudantes com resultados identificados." };
    }
    return { opcoes, avisos, erro: null, selecaoManual: false, selecaoAutomatica: "" };
  }

  function similaridadeNome(a, b) {
    const A = normalizarNome(a).split(" ").filter(Boolean);
    const B = normalizarNome(b).split(" ").filter(Boolean);
    if (!A.length || !B.length) return 0;
    const setA = new Set(A);
    const setB = new Set(B);
    const inter = [...setA].filter(t => setB.has(t)).length;
    const jaccard = inter / new Set([...setA, ...setB]).size;
    const cobertura = inter / Math.max(setA.size, setB.size);
    return (jaccard * 0.55) + (cobertura * 0.45);
  }

  function associar(registrosEntrada, alunosEntrada) {
    const registros = registrosEntrada.map(r => ({ ...r }));
    const alunos = alunosEntrada.map(a => ({ ...a, chave: a.chave || normalizarNome(a.nome) }));
    const mapaSIAP = new Map();
    const mapaOrigem = new Map();

    alunos.forEach(a => {
      if (!mapaSIAP.has(a.chave)) mapaSIAP.set(a.chave, []);
      mapaSIAP.get(a.chave).push(a);
    });
    registros.forEach(r => {
      if (!mapaOrigem.has(r.chave)) mapaOrigem.set(r.chave, []);
      mapaOrigem.get(r.chave).push(r);
    });

    const associados = [];
    const porChamada = new Map();
    const disponiveis = new Set(alunos);

    registros.forEach(r => {
      r.tipoAssociacao = "";
      if (!Number.isInteger(r.acertos) || r.acertos < 0) {
        r.status = "Acertos inválidos";
        return;
      }
      if ((mapaOrigem.get(r.chave) || []).length > 1) {
        r.status = "Nome repetido na origem";
        return;
      }

      const lista = (mapaSIAP.get(r.chave) || []).filter(a => disponiveis.has(a));
      let aluno = lista.length === 1 ? lista[0] : null;
      if (lista.length > 1) {
        r.status = "Nome repetido no SIAP";
        return;
      }
      if (aluno) r.tipoAssociacao = "EXATA";

      if (!aluno) {
        const candidatos = alunos
          .filter(a => disponiveis.has(a))
          .map(a => ({ aluno: a, score: similaridadeNome(r.nome, a.nome) }))
          .sort((x, y) => y.score - x.score);
        const melhor = candidatos[0];
        const segundo = candidatos[1];
        if (melhor && melhor.score >= 0.88 &&
            (!segundo || melhor.score - segundo.score >= 0.08)) {
          aluno = melhor.aluno;
          r.tipoAssociacao = "APROXIMADA";
          r.scoreAssociacao = melhor.score;
        }
      }

      if (!aluno) {
        r.status = "Não encontrado no SIAP";
        return;
      }
      if (!disponiveis.has(aluno)) {
        r.status = "Conflito de associação";
        return;
      }

      disponiveis.delete(aluno);
      r.chamada = aluno.chamada;
      r.nomeSIAP = aluno.nome;
      r.transferido = aluno.transferido === true;
      r.divergenciaTransferencia = aluno.transferido !== r.transferidoEvalBee;
      r.status = aluno.transferido
        ? "Transferido no SIAP"
        : (r.tipoAssociacao === "APROXIMADA" ? "Associado por aproximação" : "Associado");
      porChamada.set(aluno.chamada, r);
      associados.push(r);
    });

    return { registros, associados, porChamada, alunosSemAssociacao: [...disponiveis] };
  }

  function resumirAssociacao(resultado) {
    const registros = resultado.registros || [];
    const contar = teste => registros.filter(teste).length;
    return {
      recebidos: registros.length,
      associados: (resultado.associados || []).length,
      aproximados: contar(r => r.tipoAssociacao === "APROXIMADA"),
      transferidosSIAP: contar(r => r.status === "Transferido no SIAP"),
      naoEncontrados: contar(r => r.status === "Não encontrado no SIAP"),
      repetidosOrigem: contar(r => r.status === "Nome repetido na origem"),
      repetidosSIAP: contar(r => r.status === "Nome repetido no SIAP"),
      invalidos: contar(r => r.status === "Acertos inválidos"),
      divergenciasTransferencia: contar(r => r.divergenciaTransferencia)
    };
  }

  root.AXISEngine = Object.freeze({
    CODIGOS_DISCIPLINA_SIAP,
    normalizarNome,
    numero,
    acertoInteiro,
    chaveCabecalho,
    normalizarDisciplina,
    correspondeDisciplina,
    colunaNome,
    colunaAcertos,
    analisarColagem,
    textoParaMatriz,
    analisarMatriz: analisarMatrizSimples,
    lerPlanilhaEvalBeeMatrizes,
    similaridadeNome,
    associar,
    resumirAssociacao
  });
})(typeof globalThis !== "undefined" ? globalThis : window);
