/* AXIS Cloud Sync — Supabase Auth, sincronização offline-first e Realtime.
   Usa somente chave publishable; as tabelas são protegidas por RLS. */
(() => {
  "use strict";

  const $ = id => document.getElementById(id);
  const LOCAL_DIRTY_KEY = "axis-cloud-dirty-classes-v1";
  const ASSESSMENT_DIRTY_KEY = "axis-cloud-assessment-dirty-v1";
  const CLASS_RENAMES_KEY = "axis-cloud-class-renames-v1";
  const clientConfig = window.AXIS_CLOUD_CONFIG || {};
  let cloud = null;
  let user = null;
  let channel = null;
  let syncPromise = null;
  let pullTimer = null;
  let assessmentTimer = null;
  let restoringCloudAssessment = false;

  function setStatus(message, type = "info") {
    const el = $("axisCloudStatus");
    if (!el) return;
    el.textContent = message;
    el.className = "status show " + type;
  }

  function setSyncBadge(message, ok = false) {
    const el = $("axisCloudBadge");
    if (!el) return;
    el.textContent = message;
    el.className = "tag" + (ok ? " cloud-online" : "");
  }

  function showAccountState() {
    const signedIn = !!user;
    $("axisCloudSignedOut").hidden = signedIn;
    $("axisCloudSignedIn").hidden = !signedIn;
    $("axisCloudUserLabel").textContent = signedIn
      ? "Conectado como " + (user.email || "conta AXIS")
      : "";
    setSyncBadge(signedIn ? "CONTA CONECTADA" : "SÓ NESTE APARELHO", signedIn);
    if (!signedIn) {
      setStatus("Sem conta conectada. Os dados continuam salvos somente neste aparelho.", "info");
    }
  }

  function readDirtyClasses() {
    try {
      const value = JSON.parse(localStorage.getItem(LOCAL_DIRTY_KEY) || "[]");
      return new Set(Array.isArray(value) ? value : []);
    } catch (_) {
      return new Set();
    }
  }

  function writeDirtyClasses(names) {
    try { localStorage.setItem(LOCAL_DIRTY_KEY, JSON.stringify(Array.from(names))); }
    catch (_) {}
  }

  function markClassDirty(name) {
    const dirty = readDirtyClasses();
    dirty.add(name);
    writeDirtyClasses(dirty);
  }

  function clearClassDirty(name) {
    const dirty = readDirtyClasses();
    dirty.delete(name);
    writeDirtyClasses(dirty);
  }

  function normalizedName(name) {
    return AXISEngine.normalizarNome(String(name || ""));
  }

  function studentLocalKey(student, index, duplicates) {
    const call = String(student.call || "").trim();
    const normalized = normalizedName(student.name.replace(/\s*\((?:transferid[oa]|inativo)\)\s*$/i, ""));
    const base = call ? "call:" + call + "|" + normalized : "name:" + normalized;
    if (!call && duplicates && duplicates.get(normalized) > 1) {
      const seen = duplicates.get("__seen__" + normalized) || 0;
      duplicates.set("__seen__" + normalized, seen + 1);
      return base + "#" + (seen + 1);
    }
    return base || "row:" + index;
  }

  async function getClassByName(name) {
    if (!cloud || !user || !name) return null;
    const { data, error } = await cloud.from("axis_classes")
      .select("id,name,archived")
      .eq("owner_id", user.id)
      .eq("name", name)
      .maybeSingle();
    if (error) throw error;
    return data || null;
  }

  async function uploadClass(name, rawNames, existingCloudId = null) {
    if (!user) throw new Error("Entre na conta AXIS para sincronizar.");
    let classResult;
    if (existingCloudId) {
      classResult = await cloud.from("axis_classes")
        .update({ name, archived: false, updated_at: new Date().toISOString() })
        .eq("id", existingCloudId)
        .eq("owner_id", user.id)
        .select("id,name")
        .single();
    } else {
      classResult = await cloud.from("axis_classes")
        .upsert({
          owner_id: user.id,
          name,
          archived: false,
          updated_at: new Date().toISOString()
        }, { onConflict: "owner_id,name" })
        .select("id,name")
        .single();
    }
    if (classResult.error) throw classResult.error;
    const classRow = classResult.data;
    const localRosters = readLocalRosters();
    if (localRosters[name]) {
      localRosters[name].cloudId = classRow.id;
      localRosters[name].updatedAt = new Date().toISOString();
      localStorage.setItem("axis-mobile-rosters-v1", JSON.stringify(localRosters));
    }

    const students = parseRoster(rawNames || "");
    const duplicateCounts = new Map();
    students.forEach(student => {
      const key = normalizedName(student.name.replace(/\s*\((?:transferid[oa]|inativo)\)\s*$/i, ""));
      duplicateCounts.set(key, (duplicateCounts.get(key) || 0) + 1);
    });

    const rows = students.map((student, index) => ({
      owner_id: user.id,
      class_id: classRow.id,
      local_key: studentLocalKey(student, index, duplicateCounts),
      call_number: student.call || null,
      full_name: student.name.replace(/\s*\((?:transferid[oa]|inativo)\)\s*$/i, "").trim(),
      status: student.transferido ? "transferred" : "active",
      sort_order: index,
      updated_at: new Date().toISOString()
    }));

    if (rows.length) {
      const result = await cloud.from("axis_students")
        .upsert(rows, { onConflict: "class_id,local_key" });
      if (result.error) throw result.error;
    }

    const existingResult = await cloud.from("axis_students")
      .select("id,local_key")
      .eq("class_id", classRow.id);
    if (existingResult.error) throw existingResult.error;
    const desired = new Set(rows.map(row => row.local_key));
    const removed = (existingResult.data || []).filter(row => !desired.has(row.local_key)).map(row => row.id);
    if (removed.length) {
      const inactive = await cloud.from("axis_students")
        .update({ status: "inactive", updated_at: new Date().toISOString() })
        .in("id", removed);
      if (inactive.error) throw inactive.error;
    }
    clearClassDirty(name);
    return classRow;
  }

  function readLocalRosters() {
    try {
      const value = JSON.parse(localStorage.getItem("axis-mobile-rosters-v1") || "{}");
      return value && typeof value === "object" ? value : {};
    } catch (_) { return {}; }
  }

  async function pullCloudClasses() {
    const classesResult = await cloud.from("axis_classes")
      .select("id,name,archived,updated_at")
      .order("name");
    if (classesResult.error) throw classesResult.error;
    const classes = classesResult.data || [];
    const rosters = {};

    for (const classRow of classes) {
      const result = await cloud.from("axis_students")
        .select("call_number,full_name,status,sort_order")
        .eq("class_id", classRow.id)
        .order("sort_order")
        .order("full_name");
      if (result.error) throw result.error;
      const lines = (result.data || []).map(student => {
        const call = student.call_number ? String(student.call_number) + " - " : "";
        const suffix = student.status === "transferred" ? " (transferido)"
          : student.status === "inactive" ? " (inativo)" : "";
        return call + student.full_name + suffix;
      });
      rosters[classRow.name] = {
        names: lines.join("\n"),
        updatedAt: classRow.updated_at || new Date().toISOString(),
        count: lines.length,
        cloudId: classRow.id
      };
    }

    localStorage.setItem("axis-mobile-rosters-v1", JSON.stringify(rosters));
    const previouslySelected = $("readerClassSelect").value ||
      localStorage.getItem("axis-mobile-last-roster-v1") || "";
    refreshRosterClasses(previouslySelected);
    let selected = previouslySelected;
    if (!selected || !rosters[selected]) selected = classes[0]?.name || "";
    if (selected) {
      $("readerClassSelect").value = selected;
      localStorage.setItem("axis-mobile-last-roster-v1", selected);
      if (!["rosterText", "readerClassName", "readerNewStudent"].includes(document.activeElement?.id)) {
        loadRosterClass(selected);
      }
    }
    return classes;
  }

  function assessmentParts(assessment) {
    try { return JSON.parse(assessment.id); } catch (_) { return []; }
  }

  function rangesFromAssessment(assessment, parts) {
    if (Array.isArray(assessment.subjectRanges) && assessment.subjectRanges.length) {
      return assessment.subjectRanges.map(range => ({
        name: range.name,
        start: Number(range.start),
        end: Number(range.end),
        total: Number(range.total || (Number(range.end) - Number(range.start) + 1))
      }));
    }
    const compact = Array.isArray(parts[8]) ? parts[8] : [];
    return compact.map(item => ({
      name: item[0], start: Number(item[1]), end: Number(item[2]),
      total: Number(item[2]) - Number(item[1]) + 1
    }));
  }

  async function upsertAssessment(assessment, classId) {
    const parts = assessmentParts(assessment);
    const key = String(assessment.answerKey || parts[7] || "").toUpperCase().replace(/[^ABCDE]/g, "");
    const total = Number(assessment.total || parts[6]);
    const ranges = rangesFromAssessment(assessment, parts);
    if (!assessment.id || !key || key.length !== total || !ranges.length) {
      throw new Error("O gabarito ou a distribuição ainda não está completo para sincronizar.");
    }
    const row = {
      owner_id: user.id,
      local_key: assessment.id,
      class_id: classId,
      title: assessment.nome || assessment.avaliacao || assessment.label || "Avaliação",
      stage: assessment.etapa || $("readerLevel").value || "",
      block: assessment.bloco || $("readerBlock").value || "",
      bimester: Number(assessment.bimestre),
      assessment_date: assessment.data,
      question_count: total,
      answer_key: key,
      subject_ranges: ranges,
      config: {
        label: assessment.label || "",
        evaluation: assessment.avaliacao || "",
        block_label: assessment.blocoLabel || ""
      },
      updated_at: new Date().toISOString()
    };
    const result = await cloud.from("axis_assessments")
      .upsert(row, { onConflict: "owner_id,local_key" })
      .select("id")
      .single();
    if (result.error) throw result.error;
    return result.data.id;
  }

  async function uploadReading(entry) {
    if (!user) return false;
    const className = String(entry.className || "").trim();
    if (!className) throw new Error("Esta leitura não tem uma turma vinculada. Selecione e salve a turma antes de sincronizar resultados.");
    const classRow = await getClassByName(className);
    if (!classRow) throw new Error("A turma " + className + " ainda não está salva na nuvem.");

    const studentName = String(entry.student?.name || "").replace(/\s*\((?:transferid[oa]|inativo)\)\s*$/i, "").trim();
    const call = String(entry.student?.call || "").trim();
    const normalized = normalizedName(studentName);
    const studentKey = call ? "call:" + call + "|" + normalized : "name:" + normalized;
    const studentResult = await cloud.from("axis_students")
      .upsert({
        owner_id: user.id,
        class_id: classRow.id,
        local_key: studentKey,
        call_number: call || null,
        full_name: studentName,
        status: "active",
        updated_at: new Date().toISOString()
      }, { onConflict: "class_id,local_key" })
      .select("id")
      .single();
    if (studentResult.error) throw studentResult.error;

    const assessmentId = await upsertAssessment(entry.assessment, classRow.id);
    const result = entry.result || {};
    const readingRow = {
      owner_id: user.id,
      local_key: String(entry.id),
      assessment_id: assessmentId,
      student_id: studentResult.data.id,
      student_name: studentName,
      student_call: call || null,
      method: entry.method === "MANUAL" ? "MANUAL" : "OMR",
      total: Number(result.total),
      correct_count: Number(result.acertos),
      blank_count: Number(result.emBranco || 0),
      doubtful_count: Number(result.duvidosas || 0),
      subject_results: result.disciplinas || [],
      answers: result.itens || [],
      read_at: entry.readAt || new Date().toISOString(),
      updated_at: new Date().toISOString(),
      payload: entry
    };
    const saved = await cloud.from("axis_readings")
      .upsert(readingRow, { onConflict: "owner_id,local_key" });
    if (saved.error) throw saved.error;
    return true;
  }

  function readPendingClassRenames() {
    try {
      const value = JSON.parse(localStorage.getItem(CLASS_RENAMES_KEY) || "[]");
      return Array.isArray(value) ? value : [];
    } catch (_) { return []; }
  }

  async function updateReadingClassLabels(classId, oldName, newName) {
    const assessments = await cloud.from("axis_assessments")
      .select("id")
      .eq("class_id", classId);
    if (assessments.error) throw assessments.error;
    const ids = (assessments.data || []).map(row => row.id);
    if (!ids.length) return;
    const readings = await cloud.from("axis_readings")
      .select("id,payload")
      .in("assessment_id", ids);
    if (readings.error) throw readings.error;
    for (const row of readings.data || []) {
      const payload = row.payload && typeof row.payload === "object" ? row.payload : {};
      if (payload.className !== oldName) continue;
      const update = await cloud.from("axis_readings")
        .update({
          payload: { ...payload, className: newName },
          updated_at: new Date().toISOString()
        })
        .eq("id", row.id);
      if (update.error) throw update.error;
    }
  }

  function updateLocalReadingClassLabels(oldName, newName) {
    const history = readReadingHistory();
    let changed = false;
    history.forEach(entry => {
      if (entry.className === oldName) {
        entry.className = newName;
        changed = true;
      }
    });
    if (changed) localStorage.setItem("axis-reading-history-v1", JSON.stringify(history));
  }

  async function processPendingClassRenames() {
    const pending = readPendingClassRenames();
    const remaining = [];
    for (const item of pending) {
      try {
        let classId = item.cloudId;
        if (!classId) {
          const oldClass = await getClassByName(item.oldName);
          if (oldClass) classId = oldClass.id;
        }
        if (classId) {
          const renamed = await cloud.from("axis_classes")
            .update({ name: item.newName, updated_at: new Date().toISOString() })
            .eq("id", classId)
            .eq("owner_id", user.id)
            .select("id")
            .single();
          if (renamed.error) throw renamed.error;
          await updateReadingClassLabels(classId, item.oldName, item.newName);
          const localRosters = readLocalRosters();
          if (localRosters[item.newName]) {
            localRosters[item.newName].cloudId = classId;
            localStorage.setItem("axis-mobile-rosters-v1", JSON.stringify(localRosters));
          }
        }
      } catch (error) {
        console.warn("AXIS: renomeação pendente na nuvem.", error);
        remaining.push(item);
      }
    }
    localStorage.setItem(CLASS_RENAMES_KEY, JSON.stringify(remaining));
  }

  async function pushLocalReadings() {
    const history = readReadingHistory();
    const localRosters = readLocalRosters();
    let enriched = false;
    for (const entry of history) {
      if (entry.className || !entry.student?.name) continue;
      const matches = [];
      for (const [className, roster] of Object.entries(localRosters)) {
        const students = parseRoster(roster.names || "");
        const found = students.some(student => {
          const rosterName = normalizedName(student.name.replace(/\s*\((?:transferid[oa]|inativo)\)\s*$/i, ""));
          const entryName = normalizedName(entry.student.name.replace(/\s*\((?:transferid[oa]|inativo)\)\s*$/i, ""));
          const callMatches = entry.student.call
            ? String(student.call || "") === String(entry.student.call)
            : true;
          return rosterName === entryName && callMatches;
        });
        if (found) matches.push(className);
      }
      if (matches.length === 1) {
        entry.className = matches[0];
        enriched = true;
      }
    }
    if (enriched) localStorage.setItem("axis-reading-history-v1", JSON.stringify(history));
    const remote = await cloud.from("axis_readings").select("local_key,read_at");
    if (remote.error) throw remote.error;
    const remoteByKey = new Map((remote.data || []).map(row => [row.local_key, row]));
    let sent = 0, skipped = 0;
    for (const entry of history) {
      if (!entry.className) { skipped++; continue; }
      const old = remoteByKey.get(String(entry.id));
      const localTime = Date.parse(entry.readAt || 0) || 0;
      const remoteTime = old ? (Date.parse(old.read_at || 0) || 0) : 0;
      if (old && remoteTime > localTime) continue;
      await uploadReading(entry);
      sent++;
    }
    return { sent, skipped };
  }

  async function pullCloudReadings() {
    const result = await cloud.from("axis_readings")
      .select("payload,updated_at")
      .order("updated_at");
    if (result.error) throw result.error;
    const byId = new Map(readReadingHistory().map(entry => [entry.id, entry]));
    (result.data || []).forEach(row => {
      const entry = row.payload;
      if (entry && typeof entry.id === "string" && entry.assessment && entry.student && entry.result) {
        byId.set(entry.id, entry);
      }
    });
    const merged = Array.from(byId.values()).sort((a, b) =>
      String(b.readAt || "").localeCompare(String(a.readAt || ""))
    );
    localStorage.setItem("axis-reading-history-v1", JSON.stringify(merged));
    refreshReadingHistory();
  }

  async function restoreLatestAssessment(className) {
    if (!user || !className) return;
    const classRow = await getClassByName(className);
    if (!classRow) return;
    const result = await cloud.from("axis_assessments")
      .select("*")
      .eq("class_id", classRow.id)
      .order("updated_at", { ascending: false })
      .limit(1);
    if (result.error) throw result.error;
    const row = result.data?.[0];
    if (!row) return false;

    restoringCloudAssessment = true;
    try {
      $("readerLevel").value = ["fundamental", "medio", "tecnico"].includes(row.stage) ? row.stage : "medio";
      populateEvaluationOptions(row.block || "");
      if (row.block && Array.from($("readerEvaluation").options).some(option => option.value === row.block)) {
        $("readerEvaluation").value = row.block;
      } else if ($("readerLevel").value === "tecnico") {
        $("readerEvaluation").value = "tecnico_custom";
      }
      $("readerBlock").value = row.block || "";
      $("readerBimester").value = String(row.bimester);
      $("readerDate").value = row.assessment_date;
      $("readerCount").value = String(row.question_count);
      $("readerKey").value = row.answer_key || "";
      const ranges = Array.isArray(row.subject_ranges) ? row.subject_ranges : [];
      if (ranges.length) {
        $("readerSubjects").value = ranges.map(range =>
          range.name + ": " + range.start + "-" + range.end
        ).join("\n");
      }
      renderAnswerKey();
      saveAssessmentConfig();
      readerSay("Gabarito e configuração recuperados da nuvem para a turma " + className + ".", "success");
      return true;
    } finally {
      restoringCloudAssessment = false;
    }
  }

  async function saveCurrentAssessment() {
    if (!user) return;
    const className = $("readerClassSelect").value || $("readerClassName").value.trim();
    if (!className) return;
    const total = Number($("readerCount").value);
    const key = $("readerKey").value.toUpperCase().replace(/[^ABCDE]/g, "");
    if (!Number.isInteger(total) || total < 1 || total > 40 || key.length !== total) return;
    const ranges = parseSubjectRanges($("readerSubjects").value, total);
    const assessment = getAssessmentDetails(total, key, ranges);
    const classRow = await getClassByName(className);
    if (!classRow) return false;
    await upsertAssessment(assessment, classRow.id);
    localStorage.removeItem(ASSESSMENT_DIRTY_KEY);
    return true;
  }

  function queueCurrentAssessmentSync() {
    if (restoringCloudAssessment) return;
    const total = Number($("readerCount").value);
    const key = $("readerKey").value.toUpperCase().replace(/[^ABCDE]/g, "");
    if (!Number.isInteger(total) || total < 1 || total > 40 ||
        key.length !== total || !$("readerEvaluation").value ||
        !["1", "2", "3", "4"].includes($("readerBimester").value) ||
        !/^\d{4}-\d{2}-\d{2}$/.test($("readerDate").value) ||
        !$("readerClassSelect").value && !$("readerClassName").value.trim()) return;
    try { parseSubjectRanges($("readerSubjects").value, total); } catch (_) { return; }
    try { localStorage.setItem(ASSESSMENT_DIRTY_KEY, "1"); } catch (_) {}
    if (!user || !cloud) return;
    if (!navigator.onLine) {
      setStatus("Gabarito alterado e guardado neste aparelho. Será sincronizado quando a internet voltar.", "info");
      return;
    }
    clearTimeout(assessmentTimer);
    assessmentTimer = setTimeout(() => {
      saveCurrentAssessment().catch(error => {
        console.warn("AXIS: não foi possível sincronizar o gabarito.", error);
      });
    }, 900);
  }

  async function syncAll() {
    if (!user || !cloud) return;
    if (!navigator.onLine) {
      setStatus("Sem internet. As alterações permanecem neste aparelho e serão sincronizadas quando a conexão voltar.", "info");
      return;
    }
    if (syncPromise) return syncPromise;
    syncPromise = (async () => {
      setStatus("Sincronizando turmas, estudantes, avaliações e resultados…", "info");
      setSyncBadge("SINCRONIZANDO");
      const remoteResult = await cloud.from("axis_classes").select("id,name");
      if (remoteResult.error) throw remoteResult.error;
      const remoteNames = new Set((remoteResult.data || []).map(row => row.name));
      const localRosters = readLocalRosters();
      const dirty = readDirtyClasses();

      for (const [name, roster] of Object.entries(localRosters)) {
        if (dirty.has(name) || !remoteNames.has(name)) {
          await uploadClass(name, roster.names || "", roster.cloudId || null);
          remoteNames.add(name);
        }
      }

      await processPendingClassRenames();
      const pushed = await pushLocalReadings();
      await pullCloudClasses();

      const currentClass = $("readerClassSelect").value;
      if (currentClass) {
        if (localStorage.getItem(ASSESSMENT_DIRTY_KEY) === "1") {
          try {
            const saved = await saveCurrentAssessment();
            if (!saved) await restoreLatestAssessment(currentClass);
          } catch (error) {
            console.warn("AXIS: configuração local ficou pendente na nuvem.", error);
            await restoreLatestAssessment(currentClass).catch(() => false);
          }
        } else {
          const restored = await restoreLatestAssessment(currentClass);
          if (!restored) {
            try { await saveCurrentAssessment(); }
            catch (error) { console.warn("AXIS: não foi possível enviar o gabarito local.", error); }
          }
        }
      }
      await pullCloudReadings();
      subscribeRealtime();
      const note = "Sincronização concluída. Turmas, estudantes, avaliações e correções estão na nuvem." +
        (pushed.skipped ? " " + pushed.skipped + " leitura(s) antiga(s) sem turma vinculada ficaram apenas neste aparelho." : "");
      setStatus(note, "success");
      setSyncBadge("SINCRONIZADO", true);
    })().catch(error => {
      console.error("AXIS Cloud Sync:", error);
      setStatus("Não foi possível concluir a sincronização: " + (error.message || "erro de conexão") +
        ". Seus dados locais foram preservados.", "error");
      setSyncBadge("PENDENTE");
      throw error;
    }).finally(() => { syncPromise = null; });
    return syncPromise;
  }

  function subscribeRealtime() {
    if (!cloud || !user) return;
    if (channel) cloud.removeChannel(channel);
    const tables = ["axis_classes", "axis_students", "axis_assessments", "axis_readings"];
    channel = cloud.channel("axis-cloud-" + user.id);
    tables.forEach(table => {
      channel.on("postgres_changes", {
        event: "*",
        schema: "public",
        table,
        filter: "owner_id=eq." + user.id
      }, () => {
        clearTimeout(pullTimer);
        pullTimer = setTimeout(async () => {
          try {
            await pullCloudClasses();
            await pullCloudReadings();
            const name = $("readerClassSelect").value;
            if (name) await restoreLatestAssessment(name);
            setStatus("Atualização recebida de outro aparelho.", "success");
          } catch (error) {
            setStatus("Houve uma falha ao receber uma atualização: " + error.message, "error");
          }
        }, 650);
      });
    });
    channel.subscribe();
  }

  async function signUp() {
    const email = $("axisCloudEmail").value.trim();
    const password = $("axisCloudPassword").value;
    if (!email || !password) throw new Error("Digite seu e-mail e crie uma senha.");
    if (password.length < 8) throw new Error("Use uma senha com pelo menos 8 caracteres.");
    setStatus("Criando sua conta AXIS…", "info");
    const { data, error } = await cloud.auth.signUp({ email, password });
    if (error) throw error;
    if (data.session) {
      user = data.session.user;
      showAccountState();
      await syncAll();
    } else {
      setStatus("Cadastro criado. Confira o e-mail de confirmação e depois volte ao AXIS para entrar com o mesmo e-mail e senha.", "success");
    }
  }

  async function signIn() {
    const email = $("axisCloudEmail").value.trim();
    const password = $("axisCloudPassword").value;
    if (!email || !password) throw new Error("Digite seu e-mail e sua senha.");
    setStatus("Entrando na conta e procurando os dados compartilhados…", "info");
    const { data, error } = await cloud.auth.signInWithPassword({ email, password });
    if (error) throw error;
    user = data.user;
    showAccountState();
    await syncAll();
  }

  async function signOut() {
    const { error } = await cloud.auth.signOut();
    if (error) throw error;
    user = null;
    if (channel) { await cloud.removeChannel(channel); channel = null; }
    showAccountState();
  }

  async function pushClass(name, rawNames) {
    if (!name) return;
    markClassDirty(name);
    if (!user || !navigator.onLine) {
      setStatus("Turma salva neste aparelho. Será enviada à nuvem assim que você entrar na conta e tiver internet.", "info");
      return;
    }
    try {
      const roster = readLocalRosters()[name];
      await uploadClass(name, rawNames, roster?.cloudId || null);
      await pushLocalReadings();
      await pullCloudClasses();
      setStatus("Turma " + name + " sincronizada com os outros aparelhos.", "success");
      setSyncBadge("SINCRONIZADO", true);
    } catch (error) {
      console.warn("AXIS: turma mantida localmente; sincronização pendente.", error);
      setStatus("A turma foi salva neste aparelho, mas a sincronização ficou pendente: " + error.message, "error");
    }
  }

  async function renameClass(oldName, newName, rawNames, cloudId = null) {
    if (!oldName || !newName || oldName === newName) return;
    const localRosters = readLocalRosters();
    const roster = localRosters[oldName] || { names: rawNames || "", cloudId };
    if (!roster.names && rawNames) roster.names = rawNames;
    if (!roster.cloudId && cloudId) roster.cloudId = cloudId;

    const dirty = readDirtyClasses();
    dirty.delete(oldName);
    dirty.add(newName);
    writeDirtyClasses(dirty);

    localRosters[newName] = {
      ...roster,
      names: rawNames || roster.names || "",
      updatedAt: new Date().toISOString()
    };
    delete localRosters[oldName];
    localStorage.setItem("axis-mobile-rosters-v1", JSON.stringify(localRosters));
    localStorage.setItem("axis-mobile-last-roster-v1", newName);
    updateLocalReadingClassLabels(oldName, newName);

    const pending = readPendingClassRenames().filter(item =>
      item.oldName !== oldName && item.newName !== newName
    );
    pending.push({
      oldName,
      newName,
      cloudId: roster.cloudId || null,
      createdAt: new Date().toISOString()
    });
    localStorage.setItem(CLASS_RENAMES_KEY, JSON.stringify(pending));

    if (!user || !navigator.onLine) {
      setStatus("Nome da turma alterado neste aparelho. A alteração será sincronizada quando houver internet e a conta estiver conectada.", "info");
      return true;
    }

    await syncAll();
    return true;
  }

  async function pushReading(entry) {
    if (!user || !navigator.onLine) return;
    try {
      await uploadReading(entry);
      setStatus("Resultado salvo localmente e sincronizado com os outros aparelhos.", "success");
      setSyncBadge("SINCRONIZADO", true);
    } catch (error) {
      console.warn("AXIS: resultado mantido localmente; envio pendente.", error);
      setStatus("Resultado preservado neste aparelho. A sincronização será tentada novamente: " + error.message, "info");
    }
  }

  function handleButton(id, action) {
    $(id).addEventListener("click", async () => {
      try { await action(); }
      catch (error) { setStatus(error.message || "Não foi possível concluir a operação.", "error"); }
    });
  }

  function init() {
    if (!clientConfig.url || !clientConfig.publishableKey) {
      showAccountState();
      setStatus("A configuração da nuvem não foi encontrada. O AXIS continua funcionando localmente.", "error");
      return;
    }
    if (!window.supabase?.createClient) {
      showAccountState();
      setStatus("O serviço de sincronização ainda não carregou. Seus dados continuam guardados neste aparelho.", "info");
      window.addEventListener("online", () => {
        if (window.supabase?.createClient) { init(); return; }
        const script = document.createElement("script");
        script.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0";
        script.onload = () => init();
        script.onerror = () => setStatus("Não foi possível carregar a biblioteca de sincronização. Reabra o AXIS quando a internet estiver disponível.", "error");
        document.head.appendChild(script);
      }, { once: true });
      return;
    }

    cloud = window.supabase.createClient(clientConfig.url, clientConfig.publishableKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });

    handleButton("axisCloudSignUp", signUp);
    handleButton("axisCloudSignIn", signIn);
    handleButton("axisCloudSignOut", signOut);
    handleButton("axisCloudSyncNow", syncAll);

    $("readerClassSelect").addEventListener("change", () => {
      const name = $("readerClassSelect").value;
      if (name && user) {
        restoreLatestAssessment(name).catch(error => console.warn("AXIS: gabarito remoto indisponível.", error));
      }
    });

    cloud.auth.onAuthStateChange((event, session) => {
      user = session?.user || null;
      showAccountState();
      if (event === "SIGNED_IN" && user) {
        setTimeout(() => syncAll().catch(() => {}), 0);
      }
      if (event === "SIGNED_OUT") {
        if (channel) { cloud.removeChannel(channel); channel = null; }
      }
    });

    cloud.auth.getSession().then(({ data, error }) => {
      if (error) throw error;
      user = data.session?.user || null;
      showAccountState();
      if (user) syncAll().catch(() => {});
    }).catch(error => {
      setStatus("Não foi possível recuperar a sessão da conta: " + error.message, "error");
    });

    window.addEventListener("online", () => syncAll().catch(() => {}));
    window.addEventListener("offline", () => {
      if (user) setStatus("Sem internet. As alterações ficam salvas neste aparelho e serão sincronizadas quando a conexão voltar.", "info");
    });
  }

  window.AXISCloud = {
    pushClass,
    renameClass,
    pushReading,
    syncAll,
    queueCurrentAssessmentSync,
    get signedIn() { return !!user; }
  };

  init();
})();
