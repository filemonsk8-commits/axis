(function (root) {
"use strict";
function normName(v) {
  var s = String(v == null ? "" : v).trim();
  for (var i = 0; i < 5; i++) {
    var old = s;
    s = s.replace(/\s*\((?:transferid[oa]|inativo)\)\s*$/i, "").trim();
    if (s === old) break;
  }
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim()
    .replace(/\bd\s+angelo\b/g, "dangelo");
}
function normHeader(v) {
  return String(v == null ? "" : v).normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
}
function number(v) {
  if (v === null || v === undefined) return null;
  var s = String(v).trim().replace(/\s/g, "").replace(",", ".");
  if (!/^-?\d+(?:\.\d+)?$/.test(s)) return null;
  var n = Number(s);
  return Number.isFinite(n) ? n : null;
}
function split(line, delimiter) {
  var cells = [], value = "", quoted = false;
  for (var i = 0; i < line.length; i++) {
    var ch = line[i];
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') { value += '"'; i++; }
      else quoted = !quoted;
    } else if (ch === delimiter && !quoted) {
      cells.push(value.trim()); value = "";
    } else value += ch;
  }
  cells.push(value.trim());
  return cells;
}
function textToMatrix(text) {
  var lines = String(text == null ? "" : text).replace(/^\uFEFF/, "")
    .split(/\r?\n/).map(function (x) { return x.trim(); }).filter(Boolean);
  if (!lines.length) return [];
  var markdown = lines.some(function (x) { return x.indexOf("|") >= 0; });
  if (markdown) {
    return lines.map(function (line) {
      var s = line.replace(/^\|/, "").replace(/\|$/, "");
      return s.split("|").map(function (x) { return x.trim(); });
    }).filter(function (row) {
      return !row.length || !row.every(function (x) { return /^:?-{2,}:?$/.test(x); });
    });
  }
  var delimiter = "\t", best = 0;
  ["\t", ";", ",", "|"].forEach(function (candidate) {
    var score = lines.slice(0, 10).reduce(function (n, line) {
      return n + Math.max(0, split(line, candidate).length - 1);
    }, 0);
    if (score > best) { best = score; delimiter = candidate; }
  });
  return lines.map(function (line) { return split(line, delimiter); });
}
function findColumns(matrix) {
  var nameRx = /^(estudante|estudantes|aluno|alunos|aluna|alunas|nome|nomecompleto|student|participante)$/;
  var scoreRx = /(acerto|respostascorretas|respostascertas|correctanswers|correctresponses|pontuacao|score|pontos)/;
  for (var i = 0; i < Math.min(15, matrix.length); i++) {
    var headers = matrix[i].map(normHeader);
    var name = headers.findIndex(function (x) { return nameRx.test(x); });
    var score = headers.findIndex(function (x) { return scoreRx.test(x); });
    if (name >= 0 && score >= 0 && name !== score) return { row: i, name: name, score: score };
  }
  return null;
}
function parseMatrix(matrix) {
  if (!Array.isArray(matrix) || !matrix.length) return { records: [], error: "Tabela vazia." };
  var cols = findColumns(matrix);
  var start = cols ? cols.row + 1 : 0;
  var nameCol = cols ? cols.name : 0;
  var scoreCol = cols ? cols.score : -1;
  if (scoreCol < 0) {
    var width = Math.max.apply(null, matrix.map(function (r) { return r.length; }));
    var best = 0;
    for (var c = 1; c < width; c++) {
      var vals = matrix.slice(start).map(function (r) { return r[c]; })
        .filter(function (v) { return String(v == null ? "" : v).trim(); });
      var ratio = vals.length ? vals.filter(function (v) { return number(v) !== null; }).length / vals.length : 0;
      if (ratio > best && ratio > 0) { best = ratio; scoreCol = c; }
    }
  }
  if (scoreCol < 0) return { records: [], error: "Coluna de acertos não identificada." };
  var records = [];
  for (var r = start; r < matrix.length; r++) {
    var row = matrix[r] || [];
    var name = String(row[nameCol] == null ? "" : row[nameCol]).trim();
    var raw = String(row[scoreCol] == null ? "" : row[scoreCol]).trim();
    if (!name || !raw || /^(total|m[eé]dia|resumo)$/i.test(name)) continue;
    var score = number(raw);
    records.push({
      nome: name, chave: normName(name), acertos: score,
      transferidoEvalBee: /\((?:transferid[oa]|inativo)\)\s*$/i.test(name),
      status: score === null || score < 0 ? "Acertos inválidos" : "Pendente"
    });
  }
  return { records: records, error: records.length ? null : "Nenhum estudante encontrado." };
}
function parseText(text) { return parseMatrix(textToMatrix(text)); }
function similarity(a, b) {
  var A = normName(a).split(" ").filter(Boolean);
  var B = normName(b).split(" ").filter(Boolean);
  if (!A.length || !B.length) return 0;
  var sa = new Set(A), sb = new Set(B);
  var intersection = Array.from(sa).filter(function (x) { return sb.has(x); }).length;
  var jaccard = intersection / new Set(Array.from(sa).concat(Array.from(sb))).size;
  var coverage = intersection / Math.max(sa.size, sb.size);
  return jaccard * 0.55 + coverage * 0.45;
}
function associate(records, students) {
  var bySiap = new Map(), byEval = new Map(), available = new Set(students);
  students.forEach(function (s) {
    if (!bySiap.has(s.chave)) bySiap.set(s.chave, []);
    bySiap.get(s.chave).push(s);
  });
  records.forEach(function (r) {
    if (!byEval.has(r.chave)) byEval.set(r.chave, []);
    byEval.get(r.chave).push(r);
  });
  var associated = [], byCall = new Map();
  records.forEach(function (r) {
    r.chamada = null; r.nomeSIAP = null; r.tipoAssociacao = "";
    r.divergenciaTransferencia = false;
    if (r.acertos === null || r.acertos < 0) { r.status = "Acertos inválidos"; return; }
    if (byEval.get(r.chave).length > 1) { r.status = "Nome repetido no EvalBee"; return; }
    var list = (bySiap.get(r.chave) || []).filter(function (s) { return available.has(s); });
    var student = list.length === 1 ? list[0] : null;
    if (list.length > 1) { r.status = "Nome repetido no SIAP"; return; }
    if (student) r.tipoAssociacao = "EXATA";
    if (!student) {
      var candidates = students.filter(function (s) { return available.has(s); })
        .map(function (s) { return { student: s, score: similarity(r.nome, s.nome) }; })
        .sort(function (a, b) { return b.score - a.score; });
      var first = candidates[0], second = candidates[1];
      if (first && first.score >= 0.88 && (!second || first.score - second.score >= 0.08)) {
        student = first.student; r.tipoAssociacao = "APROXIMADA"; r.scoreAssociacao = first.score;
      }
    }
    if (!student) { r.status = "Não encontrado no SIAP"; return; }
    available.delete(student);
    r.chamada = student.chamada; r.nomeSIAP = student.nome;
    r.transferido = student.transferido === true;
    r.divergenciaTransferencia = Boolean(student.transferido) !== Boolean(r.transferidoEvalBee);
    r.status = r.transferido ? "Transferido no SIAP" :
      (r.tipoAssociacao === "APROXIMADA" ? "Associado por aproximação" : "Associado");
    byCall.set(student.chamada, r); associated.push(r);
  });
  return { records: records, associated: associated, byCall: byCall, unmatchedStudents: Array.from(available) };
}
function summary(result) {
  var records = result.records || [];
  var count = function (fn) { return records.filter(fn).length; };
  return {
    recebidos: records.length,
    associados: (result.associated || []).length,
    aproximados: count(function (r) { return r.tipoAssociacao === "APROXIMADA"; }),
    transferidosSIAP: count(function (r) { return r.status === "Transferido no SIAP"; }),
    naoEncontrados: count(function (r) { return r.status === "Não encontrado no SIAP"; }),
    repetidosEvalBee: count(function (r) { return r.status === "Nome repetido no EvalBee"; }),
    invalidos: count(function (r) { return r.status === "Acertos inválidos"; }),
    divergenciasTransferencia: count(function (r) { return r.divergenciaTransferencia; })
  };
}
root.AXISEngine = Object.freeze({
  normalizarNome: normName, numero: number, textoParaMatriz: textToMatrix,
  analisarMatriz: parseMatrix, analisarTexto: parseText, similaridadeNome: similarity,
  associar: associate, resumirAssociacao: summary
});
})(typeof globalThis !== "undefined" ? globalThis : window);
