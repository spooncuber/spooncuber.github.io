"use strict";

const CODETRAIN_STORAGE_KEY = "codetrainData";
const CODETRAIN_ORIENTATION_COOKIE = "bldinput_cubeorientation";
const CODETRAIN_FACES = ["R", "L", "U", "D", "F", "B"];
const CODETRAIN_DIFFICULTIES = ["instant", "think", "unknown"];
const CODETRAIN_CUBE_PLACEHOLDER_ENABLED = true;
const CODETRAIN_OPTION_COLUMN_LAYOUTS = {
  2: [2, 1],
  3: [3, 1],
  4: [4, 2, 1],
  5: [5, 3, 2, 1],
  6: [6, 3, 2, 1],
};

let codetrainDb = { version: 1, trainings: [] };
let currentTraining = null;
let currentSession = null;
let cubeDragState = null;

const codetrainUi = {};

document.addEventListener("DOMContentLoaded", initCodetrain);

function initCodetrain() {
  cacheCodetrainUi();
  loadCodetrainDatabase();
  bindCodetrainEvents();
  applyOrientationCookieToUi();
  refreshHistorySelect();
  updateModeSettingsVisibility();
  const resumable = findResumableTraining();
  if (resumable) {
    loadTrainingIntoSettings(resumable);
  } else {
    clearSettingsDisplay();
  }
}

function cacheCodetrainUi() {
  codetrainUi.settingsView = document.getElementById("settingsView");
  codetrainUi.trainingView = document.getElementById("trainingView");
  codetrainUi.historySelect = document.getElementById("historySelect");
  codetrainUi.renameTrainBtn = document.getElementById("renameTrainBtn");
  codetrainUi.editHistoryBtn = document.getElementById("editHistoryBtn");
  codetrainUi.fileInput = document.getElementById("fileInput");
  codetrainUi.fileName = document.getElementById("fileName");
  codetrainUi.rowCountInfo = document.getElementById("rowCountInfo");
  codetrainUi.previewTable = document.getElementById("previewTable");
  codetrainUi.columnOptions = document.getElementById("columnOptions");
  codetrainUi.modeSelect = document.getElementById("modeSelect");
  codetrainUi.optionCountWrap = document.getElementById("optionCountWrap");
  codetrainUi.optionCountSelect = document.getElementById("optionCountSelect");
  codetrainUi.stepCountWrap = document.getElementById("stepCountWrap");
  codetrainUi.stepCountSelect = document.getElementById("stepCountSelect");
  codetrainUi.orientationSelect = document.getElementById("codetrainOrientation");
  codetrainUi.timerToggle = document.getElementById("timerToggle");
  codetrainUi.cubeToggle = document.getElementById("cubeToggle");
  codetrainUi.resumeTrainBtn = document.getElementById("resumeTrainBtn");
  codetrainUi.startTrainBtn = document.getElementById("startTrainBtn");
  codetrainUi.progressText = document.getElementById("progressText");
  codetrainUi.trainingName = document.getElementById("trainingName");
  codetrainUi.timerDisplay = document.getElementById("timerDisplay");
  codetrainUi.toggleCubeBtn = document.getElementById("toggleCubeBtn");
  codetrainUi.endTrainBtn = document.getElementById("endTrainBtn");
  codetrainUi.questionCode = document.getElementById("questionCode");
  codetrainUi.hintList = document.getElementById("hintList");
  codetrainUi.difficultyButtons = Array.from(document.querySelectorAll(".difficulty-btn"));
  codetrainUi.choicePanel = document.getElementById("choicePanel");
  codetrainUi.optionsGrid = document.getElementById("optionsGrid");
  codetrainUi.answerArea = document.getElementById("answerArea");
  codetrainUi.cubeArea = document.getElementById("cubeArea");
  codetrainUi.cubeDragHandle = document.getElementById("cubeDragHandle");
  codetrainUi.cubeStage = document.getElementById("cubeStage");
  codetrainUi.cubePlayer = null;
  codetrainUi.prevBtn = document.getElementById("prevBtn");
  codetrainUi.answerBtn = document.getElementById("answerBtn");
  codetrainUi.nextBtn = document.getElementById("nextBtn");
  codetrainUi.backToSettingsBtn = document.getElementById("backToSettingsBtn");
  codetrainUi.activeTraining = document.getElementById("activeTraining");
  codetrainUi.cycleCompletePanel = document.getElementById("cycleCompletePanel");
  codetrainUi.restartCycleBtn = document.getElementById("restartCycleBtn");
  codetrainUi.cycleBackBtn = document.getElementById("cycleBackBtn");
}

function bindCodetrainEvents() {
  codetrainUi.fileInput.addEventListener("change", handleFileUpload);
  codetrainUi.historySelect.addEventListener("change", handleHistoryChange);
  codetrainUi.renameTrainBtn.addEventListener("click", handleRenameTraining);
  codetrainUi.editHistoryBtn.addEventListener("click", handleDeleteTraining);
  codetrainUi.modeSelect.addEventListener("change", updateModeSettingsVisibility);
  codetrainUi.orientationSelect.addEventListener("change", persistOrientationCookie);
  codetrainUi.resumeTrainBtn.addEventListener("click", handleResumeTraining);
  codetrainUi.startTrainBtn.addEventListener("click", handleStartNewTraining);
  codetrainUi.difficultyButtons.forEach((button) => {
    button.addEventListener("click", handleDifficultyClick);
  });
  codetrainUi.prevBtn.addEventListener("click", goToPreviousQuestion);
  codetrainUi.answerBtn.addEventListener("click", handleAnswerClick);
  codetrainUi.nextBtn.addEventListener("click", goToNextQuestion);
  codetrainUi.cubeDragHandle.addEventListener("pointerdown", startCubeDrag);
  codetrainUi.cubeDragHandle.addEventListener("pointermove", moveCubeDrag);
  codetrainUi.cubeDragHandle.addEventListener("pointerup", endCubeDrag);
  codetrainUi.cubeDragHandle.addEventListener("pointercancel", endCubeDrag);
  codetrainUi.toggleCubeBtn.addEventListener("click", toggleCubeVisibility);
  codetrainUi.endTrainBtn.addEventListener("click", confirmEndTraining);
  codetrainUi.backToSettingsBtn.addEventListener("click", handleBackToSettings);
  codetrainUi.cycleBackBtn.addEventListener("click", () => endTraining(false));
  codetrainUi.restartCycleBtn.addEventListener("click", restartCycle);
  window.addEventListener("resize", () => {
    if (!currentSession) {
      return;
    }
    const question = getCurrentQuestion();
    window.requestAnimationFrame(() => {
      positionCubeArea();
      layoutHintList();
      layoutOptionsGrid(question);
    });
  });
  window.addEventListener("beforeunload", () => {
    if (currentSession && !currentSession.completed) {
      stopTimer(getCurrentQuestion());
      saveProgressSnapshot();
    }
    clearTimerInterval();
  });
}

function loadCodetrainDatabase() {
  try {
    const raw = localStorage.getItem(CODETRAIN_STORAGE_KEY);
    if (!raw) {
      return;
    }
    const parsed = JSON.parse(raw);
    if (parsed && Array.isArray(parsed.trainings)) {
      codetrainDb = {
        version: parsed.version || 1,
        trainings: parsed.trainings,
      };
    }
  } catch (error) {
    codetrainDb = { version: 1, trainings: [] };
  }
}

function getCookieValue(name) {
  const cookies = document.cookie ? document.cookie.split(";") : [];
  for (let i = 0; i < cookies.length; i += 1) {
    const part = cookies[i].trim();
    if (part.indexOf(`${name}=`) === 0) {
      try {
        return decodeURIComponent(part.substring(name.length + 1));
      } catch (error) {
        return null;
      }
    }
  }
  return null;
}

function setCookieValue(name, value) {
  const date = new Date();
  date.setTime(date.getTime() + 365 * 24 * 60 * 60 * 1000);
  document.cookie = `${name}=${encodeURIComponent(value)};expires=${date.toUTCString()};path=/;SameSite=Lax`;
}

function readOrientationCookie() {
  const value = parseInt(getCookieValue(CODETRAIN_ORIENTATION_COOKIE), 10);
  return Number.isFinite(value) ? clampNumber(value, 0, 23) : 5;
}

function applyOrientationCookieToUi() {
  codetrainUi.orientationSelect.value = String(readOrientationCookie());
}

function persistOrientationCookie() {
  setCookieValue(CODETRAIN_ORIENTATION_COOKIE, codetrainUi.orientationSelect.value);
}

function saveCodetrainDatabase() {
  try {
    localStorage.setItem(CODETRAIN_STORAGE_KEY, JSON.stringify(codetrainDb));
    return true;
  } catch (error) {
    window.alert("本地保存失败，可能是数据过大或浏览器存储空间不足。");
    return false;
  }
}

function setCodetrainStatus(message, isError) {
  codetrainUi.rowCountInfo.textContent = message;
  codetrainUi.rowCountInfo.style.color = isError ? "#c0392b" : "#777";
}

async function handleFileUpload(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) {
    return;
  }

  const fileName = file.name.toLowerCase();
  if (!/\.(xlsx|xls|csv)$/.test(fileName)) {
    setCodetrainStatus("仅支持 .xlsx / .xls / .csv 表格文件。", true);
    event.target.value = "";
    return;
  }

  setCodetrainStatus("正在解析文件...", false);

  try {
    if (typeof XLSX === "undefined") {
      throw new Error("表格解析库未加载，请刷新页面后重试。");
    }

    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: "array" });
    const sheetName = workbook.SheetNames[0];
    if (!sheetName) {
      throw new Error("文件中没有可读取的工作表。");
    }
    const sheet = workbook.Sheets[sheetName];
    const matrix = XLSX.utils.sheet_to_json(sheet, {
      header: 1,
      defval: "",
      blankrows: false,
      raw: false,
    });

    if (!matrix || matrix.length < 2) {
      throw new Error("表格至少需要表头和一行数据。");
    }

    const parsed = parseTrainingMatrix(matrix);
    if (!parsed.rows.length) {
      throw new Error("没有找到有效的编码和公式数据。");
    }

    const training = createTraining(file.name, parsed.headers, parsed.rows);
    codetrainDb.trainings.push(training);
    saveCodetrainDatabase();
    currentTraining = training;
    refreshHistorySelect(training.id);
    loadTrainingIntoSettings(training);
    setCodetrainStatus(
      `已上传 ${parsed.rows.length} 行数据` +
        (parsed.invalidRows ? `，跳过 ${parsed.invalidRows} 行缺少编码或公式的数据` : "") +
        "。",
      false
    );
  } catch (error) {
    setCodetrainStatus(error && error.message ? error.message : "文件解析失败。", true);
  } finally {
    event.target.value = "";
  }
}

function parseTrainingMatrix(matrix) {
  const headerRow = Array.isArray(matrix[0]) ? matrix[0] : [];
  let columnCount = headerRow.length;

  for (let i = 1; i < matrix.length; i += 1) {
    if (Array.isArray(matrix[i]) && matrix[i].length > columnCount) {
      columnCount = matrix[i].length;
    }
  }

  if (columnCount < 2) {
    throw new Error("表格至少需要两列：编码和公式。");
  }

  const headers = [];
  const usedHeaders = new Set();

  for (let i = 0; i < columnCount; i += 1) {
    let base = String(headerRow[i] == null ? "" : headerRow[i]).trim();
    if (!base) {
      base = i === 0 ? "编码" : i === 1 ? "公式" : `列${i + 1}`;
    }
    let name = base;
    let suffix = 2;
    while (usedHeaders.has(name)) {
      name = `${base} (${suffix})`;
      suffix += 1;
    }
    usedHeaders.add(name);
    headers.push(name);
  }

  const rows = [];
  let invalidRows = 0;

  for (let i = 1; i < matrix.length; i += 1) {
    const row = Array.isArray(matrix[i]) ? matrix[i] : [];
    const code = String(row[0] == null ? "" : row[0]).trim();
    const formula = String(row[1] == null ? "" : row[1]).trim();

    if (!code && !formula) {
      continue;
    }
    if (!code || !formula) {
      invalidRows += 1;
      continue;
    }

    const extras = {};
    for (let c = 2; c < columnCount; c += 1) {
      const value = String(row[c] == null ? "" : row[c]).trim();
      if (value) {
        extras[headers[c]] = value;
      }
    }

    rows.push({ code, formula, extras, seen: 0 });
  }

  return { headers, rows, invalidRows };
}

function createTraining(fileName, headers, rows) {
  const baseName = String(fileName || "未命名训练").replace(/\.[^.]+$/, "") || "未命名训练";
  const existingNames = new Set(codetrainDb.trainings.map((training) => training.name));
  let trainingName = baseName;
  let suffix = 2;
  while (existingNames.has(trainingName)) {
    trainingName = `${baseName} (${suffix})`;
    suffix += 1;
  }

  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name: trainingName,
    fileName,
    uploadedAt: new Date().toISOString(),
    headers,
    rows,
    settings: {
      hintColumns: [],
      resultColumns: [],
      mode: "display",
      optionCount: 4,
      stepCount: 3,
      orientation: 5,
      timerEnabled: false,
      cubeVisible: true,
    },
    records: [],
  };
}

function refreshHistorySelect(selectedId) {
  const targetId = selectedId || (currentTraining ? currentTraining.id : "");
  codetrainUi.historySelect.replaceChildren();

  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = codetrainDb.trainings.length ? "请选择历史训练" : "暂无历史训练";
  codetrainUi.historySelect.append(placeholder);

  const trainings = codetrainDb.trainings.slice().sort((a, b) => {
    return new Date(b.uploadedAt) - new Date(a.uploadedAt);
  });

  trainings.forEach((training) => {
    const option = document.createElement("option");
    option.value = training.id;
    option.textContent = `${training.name} · ${formatDateTime(training.uploadedAt)}`;
    codetrainUi.historySelect.append(option);
  });

  if (targetId && trainings.some((training) => training.id === targetId)) {
    codetrainUi.historySelect.value = targetId;
  } else {
    codetrainUi.historySelect.value = "";
  }

  codetrainUi.renameTrainBtn.disabled = !currentTraining;
  codetrainUi.editHistoryBtn.disabled = !currentTraining;
}

function findTraining(trainingId) {
  return codetrainDb.trainings.find((training) => training.id === trainingId) || null;
}

function handleHistoryChange() {
  const training = findTraining(codetrainUi.historySelect.value);
  if (!training) {
    clearSettingsDisplay();
    return;
  }
  currentTraining = training;
  loadTrainingIntoSettings(training);
}

function handleRenameTraining() {
  if (!currentTraining) {
    return;
  }

  const input = window.prompt("请输入新的训练名：", currentTraining.name);
  if (input === null) {
    return;
  }

  const name = input.trim();
  if (!name) {
    window.alert("训练名不能为空。");
    return;
  }
  if (name === currentTraining.name) {
    return;
  }
  if (
    codetrainDb.trainings.some((training) => {
      return training.id !== currentTraining.id && training.name === name;
    })
  ) {
    window.alert("该训练名已存在，请换一个。");
    return;
  }

  currentTraining.name = name;
  saveCodetrainDatabase();
  codetrainUi.fileName.textContent = `训练名：${name}（文件：${currentTraining.fileName}）`;
  refreshHistorySelect(currentTraining.id);
  setCodetrainStatus(
    `已重命名为「${name}」。共 ${currentTraining.rows.length} 行数据，上传时间：${formatDateTime(
      currentTraining.uploadedAt
    )}`,
    false
  );
}

function handleDeleteTraining() {
  if (!currentTraining) {
    return;
  }
  const ok = window.confirm(`确定删除训练「${currentTraining.name}」吗？此操作不可恢复。`);
  if (!ok) {
    return;
  }

  codetrainDb.trainings = codetrainDb.trainings.filter((training) => {
    return training.id !== currentTraining.id;
  });
  saveCodetrainDatabase();
  currentTraining = null;
  refreshHistorySelect();
  clearSettingsDisplay();
}

function loadTrainingIntoSettings(training) {
  ensureTrainingSeenFlags(training);
  currentTraining = training;
  codetrainUi.fileName.textContent = `训练名：${training.name}（文件：${training.fileName}）`;
  setCodetrainStatus(
    `共 ${training.rows.length} 行数据，上传时间：${formatDateTime(training.uploadedAt)}`,
    false
  );
  renderPreview(training.headers, training.rows);

  const settings = training.settings || {};
  codetrainUi.modeSelect.value = settings.mode || "display";
  codetrainUi.optionCountSelect.value = String(clampNumber(settings.optionCount || 4, 2, 6));
  codetrainUi.stepCountSelect.value = String(clampNumber(settings.stepCount || 3, 1, 4));
  codetrainUi.timerToggle.checked = Boolean(settings.timerEnabled);
  codetrainUi.cubeToggle.checked = settings.cubeVisible !== false;

  renderColumnOptions(
    training.headers,
    settings.hintColumns || [],
    settings.resultColumns || []
  );
  updateModeSettingsVisibility();
  codetrainUi.startTrainBtn.disabled = false;
  codetrainUi.renameTrainBtn.disabled = false;
  codetrainUi.editHistoryBtn.disabled = false;
  refreshHistorySelect(training.id);
  updateResumeButton();
}

function ensureTrainingSeenFlags(training) {
  if (!training || !Array.isArray(training.rows)) {
    return;
  }
  let changed = false;
  training.rows.forEach((row) => {
    if (row.seen !== 0 && row.seen !== 1) {
      row.seen = row.seen ? 1 : 0;
      changed = true;
    }
  });
  if (changed) {
    saveCodetrainDatabase();
  }
}

function resetTrainingSeenFlags(training) {
  if (!training || !Array.isArray(training.rows)) {
    return;
  }
  training.rows.forEach((row) => {
    row.seen = 0;
  });
}

function hasUnfinishedProgress(training) {
  const progress = training && training.progress;
  if (!progress || !Array.isArray(progress.questions) || !progress.questions.length) {
    return false;
  }
  if (progress.completed) {
    return false;
  }
  const index = Number.isInteger(progress.index) ? progress.index : 0;
  return index >= 0 && index < progress.questions.length;
}

function findResumableTraining() {
  return (
    codetrainDb.trainings
      .filter((training) => hasUnfinishedProgress(training))
      .sort((a, b) => {
        const aTime = new Date(a.progress.updatedAt || a.uploadedAt).getTime();
        const bTime = new Date(b.progress.updatedAt || b.uploadedAt).getTime();
        return bTime - aTime;
      })[0] || null
  );
}

function updateResumeButton() {
  const available = Boolean(currentTraining && hasUnfinishedProgress(currentTraining));
  codetrainUi.resumeTrainBtn.classList.toggle("hidden", !available);
  codetrainUi.resumeTrainBtn.disabled = !available;
}

function buildProgressSnapshot() {
  if (!currentSession || currentSession.completed) {
    return null;
  }
  return {
    updatedAt: new Date().toISOString(),
    mode: currentSession.mode,
    optionCount: currentSession.optionCount,
    stepCount: currentSession.stepCount,
    orientation: currentSession.orientation,
    timerEnabled: currentSession.timerEnabled,
    cubeVisible: currentSession.cubeVisible,
    hintColumns: currentSession.hintColumns.slice(),
    resultColumns: currentSession.resultColumns.slice(),
    cubePosition: currentSession.cubePosition ? { ...currentSession.cubePosition } : null,
    index: currentSession.index,
    questions: currentSession.questions.map((question) => ({
      rowIndex: question.rowIndex,
      options: question.options ? question.options.slice() : null,
      correctOption: question.correctOption,
      selectedOption: question.selectedOption,
      revealed: question.revealed,
      difficulty: question.difficulty,
      elapsedMs: question.elapsedMs,
      recordIndex: question.recordIndex == null ? null : question.recordIndex,
    })),
  };
}

function saveProgressSnapshot() {
  if (!currentTraining || !currentSession || currentSession.completed) {
    return;
  }
  const snapshot = buildProgressSnapshot();
  if (!snapshot) {
    return;
  }
  currentTraining.progress = snapshot;
  saveCodetrainDatabase();
  updateResumeButton();
}

function clearTrainingProgress(training) {
  if (training) {
    training.progress = null;
  }
}

function restoreSessionFromProgress(training) {
  if (!hasUnfinishedProgress(training)) {
    return null;
  }

  const progress = training.progress;
  const records = Array.isArray(training.records) ? training.records : [];
  const questions = [];

  for (const saved of progress.questions) {
    const row = training.rows[saved.rowIndex];
    if (!row) {
      return null;
    }
    const question = {
      rowIndex: saved.rowIndex,
      code: row.code,
      formula: row.formula,
      extras: row.extras || {},
      tokens: tokenizeFormula(row.formula),
      options: Array.isArray(saved.options) ? saved.options.slice() : null,
      correctOption: saved.correctOption || null,
      selectedOption: saved.selectedOption || null,
      revealed: Boolean(saved.revealed),
      difficulty: saved.difficulty || null,
      elapsedMs: Number.isFinite(saved.elapsedMs) ? saved.elapsedMs : null,
      record: null,
      recordIndex:
        Number.isInteger(saved.recordIndex) && saved.recordIndex >= 0
          ? saved.recordIndex
          : null,
    };
    if (question.recordIndex != null) {
      question.record = records[question.recordIndex] || null;
    }
    questions.push(question);
  }

  if (!questions.length) {
    return null;
  }

  return {
    trainingId: training.id,
    mode: progress.mode === "choice" ? "choice" : "display",
    optionCount: clampNumber(progress.optionCount ?? 4, 2, 6),
    stepCount: clampNumber(progress.stepCount ?? 3, 1, 4),
    orientation: clampNumber(progress.orientation ?? 5, 0, 23),
    timerEnabled: Boolean(progress.timerEnabled),
    cubeVisible: progress.cubeVisible !== false,
    hintColumns: Array.isArray(progress.hintColumns) ? progress.hintColumns.slice() : [],
    resultColumns: Array.isArray(progress.resultColumns) ? progress.resultColumns.slice() : [],
    questions,
    index: clampNumber(progress.index ?? 0, 0, questions.length - 1),
    timerRunning: false,
    timerStart: 0,
    timerInterval: null,
    completed: false,
    cubePosition: progress.cubePosition ? { ...progress.cubePosition } : null,
  };
}

function markQuestionSeen(question) {
  if (!currentTraining || !question) {
    return;
  }
  const row = currentTraining.rows[question.rowIndex];
  if (row) {
    row.seen = 1;
  }
}

function renderPreview(headers, rows) {
  const table = codetrainUi.previewTable;
  table.replaceChildren();

  const thead = document.createElement("thead");
  const headerTr = document.createElement("tr");
  headers.forEach((header) => {
    const th = document.createElement("th");
    th.textContent = header;
    headerTr.append(th);
  });
  thead.append(headerTr);
  table.append(thead);

  const tbody = document.createElement("tbody");

  if (!rows.length) {
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.colSpan = Math.max(1, headers.length);
    td.className = "codetrain-empty";
    td.textContent = "上传文件后显示表头和首尾数据";
    tr.append(td);
    tbody.append(tr);
  } else {
    const previewRows = [];
    const showEllipsis = rows.length > 4;

    if (showEllipsis) {
      previewRows.push(...rows.slice(0, 2), null, ...rows.slice(-2));
    } else {
      previewRows.push(...rows);
    }

    previewRows.forEach((row) => {
      const tr = document.createElement("tr");
      if (row === null) {
        const td = document.createElement("td");
        td.colSpan = Math.max(1, headers.length);
        td.className = "codetrain-ellipsis";
        td.textContent = "……";
        tr.append(td);
        tbody.append(tr);
        return;
      }

      headers.forEach((header, index) => {
        const td = document.createElement("td");
        if (index === 0) {
          td.textContent = row.code;
        } else if (index === 1) {
          td.textContent = row.formula;
        } else {
          td.textContent = row.extras[header] || "";
        }
        tr.append(td);
      });
      tbody.append(tr);
    });
  }

  table.append(tbody);
}

function renderColumnOptions(headers, hintColumns, resultColumns) {
  const container = codetrainUi.columnOptions;
  container.replaceChildren();

  const optionalHeaders = headers.slice(2);
  if (!optionalHeaders.length) {
    const note = document.createElement("p");
    note.className = "codetrain-note";
    note.textContent = "该表格没有可选的提示项或结果项。";
    container.append(note);
    return;
  }

  optionalHeaders.forEach((header) => {
    const item = document.createElement("div");
    item.className = "column-option";

    const title = document.createElement("strong");
    title.textContent = header;
    item.append(title);

    item.append(createColumnCheckbox(header, "hint", "提示项", hintColumns.includes(header)));
    item.append(createColumnCheckbox(header, "result", "结果项", resultColumns.includes(header)));
    container.append(item);
  });
}

function createColumnCheckbox(header, role, labelText, checked) {
  const label = document.createElement("label");
  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.dataset.column = header;
  checkbox.dataset.role = role;
  checkbox.checked = checked;
  label.append(checkbox, document.createTextNode(` ${labelText}`));
  return label;
}

function updateModeSettingsVisibility() {
  const isChoiceMode = codetrainUi.modeSelect.value === "choice";
  codetrainUi.optionCountWrap.classList.toggle("hidden", !isChoiceMode);
  codetrainUi.stepCountWrap.classList.toggle("hidden", !isChoiceMode);
}

function getCheckedColumns(role) {
  const checkboxes = codetrainUi.columnOptions.querySelectorAll(
    `input[data-role="${role}"]:checked`
  );
  return Array.from(checkboxes).map((checkbox) => checkbox.dataset.column);
}

function collectSettingsFromUi() {
  const orientation = parseInt(codetrainUi.orientationSelect.value, 10);
  return {
    hintColumns: getCheckedColumns("hint"),
    resultColumns: getCheckedColumns("result"),
    mode: codetrainUi.modeSelect.value,
    optionCount: clampNumber(parseInt(codetrainUi.optionCountSelect.value, 10) || 4, 2, 6),
    stepCount: clampNumber(parseInt(codetrainUi.stepCountSelect.value, 10) || 3, 1, 4),
    orientation: clampNumber(Number.isFinite(orientation) ? orientation : 5, 0, 23),
    timerEnabled: codetrainUi.timerToggle.checked,
    cubeVisible: codetrainUi.cubeToggle.checked,
  };
}

function clearSettingsDisplay() {
  currentTraining = null;
  codetrainUi.fileName.textContent = "支持 .xlsx / .xls / .csv";
  setCodetrainStatus("尚未上传文件。", false);
  codetrainUi.previewTable.replaceChildren();

  const thead = document.createElement("thead");
  const headerTr = document.createElement("tr");
  ["编码", "公式", "可选列"].forEach((text) => {
    const th = document.createElement("th");
    th.textContent = text;
    headerTr.append(th);
  });
  thead.append(headerTr);
  codetrainUi.previewTable.append(thead);

  const tbody = document.createElement("tbody");
  const tr = document.createElement("tr");
  const td = document.createElement("td");
  td.colSpan = 3;
  td.className = "codetrain-empty";
  td.textContent = "上传文件后显示表头和首尾数据";
  tr.append(td);
  tbody.append(tr);
  codetrainUi.previewTable.append(tbody);

  codetrainUi.columnOptions.replaceChildren();
  const sample = document.createElement("div");
  sample.className = "column-option";
  const title = document.createElement("strong");
  title.textContent = "可选列";
  const hintLabel = document.createElement("label");
  const hintCheckbox = document.createElement("input");
  hintCheckbox.type = "checkbox";
  hintCheckbox.disabled = true;
  hintLabel.append(hintCheckbox, document.createTextNode(" 提示项"));
  const resultLabel = document.createElement("label");
  const resultCheckbox = document.createElement("input");
  resultCheckbox.type = "checkbox";
  resultCheckbox.disabled = true;
  resultLabel.append(resultCheckbox, document.createTextNode(" 结果项"));
  sample.append(title, hintLabel, resultLabel);
  codetrainUi.columnOptions.append(sample);

  codetrainUi.modeSelect.value = "display";
  codetrainUi.optionCountSelect.value = "4";
  codetrainUi.stepCountSelect.value = "3";
  codetrainUi.timerToggle.checked = false;
  codetrainUi.cubeToggle.checked = true;
  codetrainUi.startTrainBtn.disabled = true;
  codetrainUi.renameTrainBtn.disabled = true;
  codetrainUi.editHistoryBtn.disabled = true;
  updateModeSettingsVisibility();
  updateResumeButton();
}

function enterTrainingSession() {
  if (!currentTraining || !currentSession) {
    return;
  }
  codetrainUi.settingsView.classList.add("hidden");
  codetrainUi.trainingView.classList.remove("hidden");
  codetrainUi.trainingName.textContent = currentTraining.name;
  codetrainUi.activeTraining.classList.remove("hidden");
  codetrainUi.cycleCompletePanel.classList.add("hidden");
  applyCubeVisibility();
  codetrainUi.choicePanel.classList.toggle("hidden", currentSession.mode !== "choice");
  codetrainUi.timerDisplay.classList.toggle("hidden", !currentSession.timerEnabled);
  renderQuestion(true);
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function startTraining() {
  if (!currentTraining) {
    setCodetrainStatus("请先上传或选择一项训练。", true);
    return;
  }

  const settings = collectSettingsFromUi();
  currentTraining.settings = settings;
  currentSession = buildSession(currentTraining, settings);
  saveCodetrainDatabase();
  enterTrainingSession();
}

function handleStartNewTraining() {
  if (!currentTraining) {
    setCodetrainStatus("请先上传或选择一项训练。", true);
    return;
  }

  if (hasUnfinishedProgress(currentTraining)) {
    const ok = window.confirm("开始新的训练会清空旧训练进度");
    if (!ok) {
      return;
    }
  }

  resetTrainingSeenFlags(currentTraining);
  clearTrainingProgress(currentTraining);
  saveCodetrainDatabase();
  updateResumeButton();
  startTraining();
}

function handleResumeTraining() {
  if (!currentTraining || !hasUnfinishedProgress(currentTraining)) {
    return;
  }

  const session = restoreSessionFromProgress(currentTraining);
  if (!session) {
    clearTrainingProgress(currentTraining);
    saveCodetrainDatabase();
    updateResumeButton();
    setCodetrainStatus("旧训练进度已失效，请开始新的训练。", true);
    return;
  }

  currentSession = session;
  currentSession.orientation = readOrientationCookie();
  enterTrainingSession();
}

function handleBackToSettings() {
  if (!currentSession) {
    endTraining(false);
    return;
  }
  stopTimer(getCurrentQuestion());
  saveProgressSnapshot();
  endTraining(true);
}

function buildSession(training, settings) {
  const order = shuffleArray(training.rows.map((row, index) => index));
  const questions = order.map((rowIndex) => {
    const row = training.rows[rowIndex];
    return {
      rowIndex,
      code: row.code,
      formula: row.formula,
      extras: row.extras || {},
      tokens: tokenizeFormula(row.formula),
      options: null,
      correctOption: null,
      selectedOption: null,
      revealed: false,
      difficulty: null,
      elapsedMs: null,
      record: null,
      recordIndex: null,
    };
  });

  return {
    trainingId: training.id,
    mode: settings.mode,
    optionCount: clampNumber(settings.optionCount, 2, 6),
    stepCount: clampNumber(settings.stepCount, 1, 4),
    orientation: clampNumber(settings.orientation ?? 5, 0, 23),
    timerEnabled: Boolean(settings.timerEnabled),
    cubeVisible: Boolean(settings.cubeVisible),
    hintColumns: settings.hintColumns.slice(),
    resultColumns: settings.resultColumns.slice(),
    questions,
    index: 0,
    timerRunning: false,
    timerStart: 0,
    timerInterval: null,
    completed: false,
    cubePosition: settings.cubePosition ? { ...settings.cubePosition } : null,
  };
}

function getCurrentQuestion() {
  if (!currentSession) {
    return null;
  }
  return currentSession.questions[currentSession.index] || null;
}

function renderQuestion(startTimerNow) {
  const question = getCurrentQuestion();
  if (!question) {
    return;
  }

  markQuestionSeen(question);
  codetrainUi.progressText.textContent = `${currentSession.index + 1} / ${currentSession.questions.length}`;
  codetrainUi.questionCode.textContent = question.code;
  renderHints(question);
  updateDifficultyButtons(question);

  if (currentSession.mode === "choice") {
    codetrainUi.choicePanel.classList.remove("hidden");
    renderOptions(question);
  } else {
    codetrainUi.choicePanel.classList.add("hidden");
    codetrainUi.optionsGrid.replaceChildren();
  }

  renderAnswer(question);
  updateCubeAlg(question);
  codetrainUi.prevBtn.disabled = currentSession.index === 0;
  codetrainUi.nextBtn.disabled = currentSession.mode === "choice" && !question.revealed;
  codetrainUi.answerBtn.disabled = question.revealed;
  applyCubeVisibility();
  codetrainUi.timerDisplay.classList.toggle(
    "hidden",
    !currentSession.timerEnabled || question.revealed
  );

  if (currentSession.timerEnabled && startTimerNow && !question.revealed) {
    startTimer();
  }

  saveProgressSnapshot();
}

function renderHints(question) {
  codetrainUi.hintList.replaceChildren();
  currentSession.hintColumns.forEach((header) => {
    const value = question.extras[header];
    if (!value) {
      return;
    }
    const item = document.createElement("span");
    item.className = "hint-item";
    const label = document.createElement("span");
    label.className = "hint-label";
    label.textContent = `${header}：`;
    item.append(label, document.createTextNode(value));
    codetrainUi.hintList.append(item);
  });
  scheduleHintLayout();
}

function scheduleHintLayout() {
  window.requestAnimationFrame(layoutHintList);
}

function layoutHintList() {
  const element = codetrainUi.hintList;
  element.style.fontSize = "";
  if (!element.textContent.trim()) {
    return;
  }
  const available = element.clientWidth;
  if (!available) {
    return;
  }
  const needed = element.scrollWidth;
  if (needed <= available) {
    return;
  }
  const baseSize = parseFloat(window.getComputedStyle(element).fontSize) || 16;
  const scaled = (baseSize * available) / needed;
  element.style.fontSize = `${Math.max(10, Math.min(baseSize, scaled))}px`;
}

function updateDifficultyButtons(question) {
  codetrainUi.difficultyButtons.forEach((button) => {
    const isActive = button.dataset.difficulty === question.difficulty;
    button.classList.toggle("active", isActive);
    button.setAttribute("aria-pressed", isActive ? "true" : "false");
  });
}

function renderAnswer(question) {
  codetrainUi.answerArea.replaceChildren();

  if (!question.revealed) {
    return;
  }

  const title = document.createElement("div");
  title.className = "answer-title";

  if (currentSession.mode === "choice") {
    if (question.selectedOption == null) {
      title.textContent = "已查看答案，本题记录为错误（不会）";
      title.classList.add("wrong");
    } else if (normalizeMoveText(question.selectedOption) === normalizeMoveText(question.correctOption)) {
      title.textContent = "回答正确";
      title.classList.add("correct");
    } else {
      title.textContent = "回答错误";
      title.classList.add("wrong");
    }
  } else {
    title.textContent = "答案";
  }
  codetrainUi.answerArea.append(title);

  if (currentSession.mode === "choice" && question.correctOption) {
    const correctOption = document.createElement("div");
    correctOption.className = "answer-correct-option";
    correctOption.textContent = `正确选项：${question.correctOption}`;
    codetrainUi.answerArea.append(correctOption);
  }

  const formula = document.createElement("div");
  formula.className = "answer-formula";
  formula.textContent = question.formula;
  codetrainUi.answerArea.append(formula);

  const resultList = document.createElement("div");
  resultList.className = "result-list";
  currentSession.resultColumns.forEach((header) => {
    const value = question.extras[header];
    if (!value) {
      return;
    }
    const item = document.createElement("span");
    item.className = "result-item";
    const label = document.createElement("span");
    label.className = "result-label";
    label.textContent = `${header}：`;
    item.append(label, document.createTextNode(value));
    resultList.append(item);
  });

  if (resultList.children.length) {
    codetrainUi.answerArea.append(resultList);
  }
}

function renderOptions(question) {
  codetrainUi.optionsGrid.replaceChildren();
  ensureQuestionOptions(question);

  question.options.forEach((optionText) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "option-btn";
    button.textContent = optionText;

    if (question.revealed) {
      button.disabled = true;
      if (normalizeMoveText(optionText) === normalizeMoveText(question.correctOption)) {
        button.classList.add("correct");
      } else if (
        question.selectedOption != null &&
        normalizeMoveText(optionText) === normalizeMoveText(question.selectedOption)
      ) {
        button.classList.add("wrong");
      }
    } else {
      button.addEventListener("click", () => handleOptionSelect(question, optionText));
    }

    codetrainUi.optionsGrid.append(button);
  });

  scheduleOptionsLayout(question);
}

function scheduleOptionsLayout(question) {
  window.requestAnimationFrame(() => layoutOptionsGrid(question));
}

function layoutOptionsGrid(question) {
  if (!currentSession || !question || currentSession.mode !== "choice" || !question.options) {
    return;
  }
  if (getCurrentQuestion() !== question) {
    return;
  }

  const buttons = codetrainUi.optionsGrid.querySelectorAll(".option-btn");
  if (!buttons.length) {
    return;
  }

  const available = codetrainUi.optionsGrid.clientWidth;
  if (!available) {
    return;
  }

  const count = buttons.length;
  const layouts = CODETRAIN_OPTION_COLUMN_LAYOUTS[count] || [count, 2, 1];
  const maxChars = Math.max(
    1,
    ...question.options.map((text) => normalizeMoveText(text).length)
  );
  const gap = 8;
  const horizontalPadding = 20;
  const characterRatio = 0.62;
  const minFont = 12;
  const maxFont = 16;
  let columns = 1;
  let fontSize = maxFont;

  for (const candidate of layouts) {
    const cellWidth = (available - gap * (candidate - 1)) / candidate;
    const required = (cellWidth - horizontalPadding) / Math.max(1, maxChars * characterRatio);
    if (required >= minFont) {
      columns = candidate;
      fontSize = Math.min(maxFont, Math.max(minFont, required));
      break;
    }
  }

  codetrainUi.optionsGrid.style.gridTemplateColumns = `repeat(${columns}, minmax(0, 1fr))`;
  codetrainUi.optionsGrid.style.setProperty(
    "--option-font-size",
    `${Math.round(fontSize * 10) / 10}px`
  );
}

function ensureQuestionOptions(question) {
  if (question.options) {
    return;
  }

  const correctTokens = getQuestionPrefixTokens(question);
  const correctText = correctTokens.join(" ");
  const correctNormalized = normalizeMoveText(correctText);
  const needed = Math.max(1, currentSession.optionCount - 1);
  const distractorTexts = [];
  const seen = new Set([correctNormalized]);
  const restrictBaseSequence =
    (currentSession.stepCount === 3 || currentSession.stepCount === 4) &&
    correctTokens.length >= 3;
  const correctBaseKey = restrictBaseSequence ? getOptionBaseKey(correctTokens) : null;

  const total = currentSession.questions.length;
  const start = total ? Math.floor(Math.random() * total) : 0;

  for (let offset = 0; offset < total && distractorTexts.length < needed; offset += 1) {
    const otherIndex = (start + offset) % total;
    if (otherIndex === currentSession.index) {
      continue;
    }
    const otherQuestion = currentSession.questions[otherIndex];
    const candidateTokens = otherQuestion.tokens.slice(0, correctTokens.length);
    if (candidateTokens.length !== correctTokens.length) {
      continue;
    }
    const candidateText = candidateTokens.join(" ");
    const candidateNormalized = normalizeMoveText(candidateText);
    if (!candidateNormalized || seen.has(candidateNormalized)) {
      continue;
    }
    if (correctBaseKey && getOptionBaseKey(candidateTokens) === correctBaseKey) {
      continue;
    }
    seen.add(candidateNormalized);
    distractorTexts.push(candidateText);
  }

  let attempts = 0;
  while (distractorTexts.length < needed && attempts < 200) {
    attempts += 1;
    const mutatedTokens = mutateTokens(correctTokens);
    if (!mutatedTokens || !mutatedTokens.length) {
      continue;
    }
    const mutatedText = mutatedTokens.join(" ");
    const mutatedNormalized = normalizeMoveText(mutatedText);
    if (!mutatedNormalized || seen.has(mutatedNormalized)) {
      continue;
    }
    if (correctBaseKey && getOptionBaseKey(mutatedTokens) === correctBaseKey) {
      continue;
    }
    seen.add(mutatedNormalized);
    distractorTexts.push(mutatedText);
  }

  question.correctOption = correctText;
  question.options = shuffleArray([correctText].concat(distractorTexts));
}

function getQuestionPrefixTokens(question) {
  if (!question.tokens.length) {
    return question.formula ? question.formula.split(/\s+/).filter(Boolean) : [];
  }
  return question.tokens.slice(0, Math.min(currentSession.stepCount, question.tokens.length));
}

function getOptionBaseKey(tokens) {
  return tokens
    .slice(0, 3)
    .map((move) => normalizeMoveText(move).replace(/['2]$/, ""))
    .join(" ");
}

function mutateTokens(tokens) {
  if (!tokens.length) {
    return null;
  }

  const result = tokens.slice();
  const index = Math.floor(Math.random() * result.length);
  const operation = Math.floor(Math.random() * 5);

  if (operation === 0) {
    result[index] = invertMove(result[index]);
  } else if (operation === 1) {
    result[index] = toggleMoveAmount(result[index]);
  } else if (operation === 2 && result.length > 1) {
    const otherIndex = (index + 1) % result.length;
    const temp = result[index];
    result[index] = result[otherIndex];
    result[otherIndex] = temp;
  } else if (operation === 3) {
    result[index] = randomMove();
  } else {
    result[index] = randomMove();
  }

  return result;
}

function invertMove(move) {
  const normalized = normalizeMoveText(move);
  if (normalized.endsWith("2")) {
    return normalized.slice(0, -1);
  }
  if (normalized.endsWith("'")) {
    return normalized.slice(0, -1);
  }
  return `${normalized}'`;
}

function toggleMoveAmount(move) {
  const normalized = normalizeMoveText(move);
  if (normalized.endsWith("2")) {
    return `${normalized.slice(0, -1)}'`;
  }
  if (normalized.endsWith("'")) {
    return `${normalized.slice(0, -1)}2`;
  }
  return `${normalized}2`;
}

function invertAlgorithm(formula) {
  return tokenizeFormula(formula)
    .reverse()
    .map(invertAlgorithmMove)
    .join(" ");
}

function invertAlgorithmMove(move) {
  const normalized = normalizeMoveText(move);
  if (normalized.endsWith("2")) {
    return normalized;
  }
  if (normalized.endsWith("'")) {
    return normalized.slice(0, -1);
  }
  return `${normalized}'`;
}

function getOrientationAlgorithm(value) {
  switch (Number(value)) {
    case 0: return "";
    case 1: return "y ";
    case 2: return "y2 ";
    case 3: return "y' ";
    case 4: return "x2 ";
    case 5: return "x2 y ";
    case 6: return "x2 y2 ";
    case 7: return "x2 y' ";
    case 8: return "x ";
    case 9: return "x y ";
    case 10: return "x y2 ";
    case 11: return "x y' ";
    case 12: return "x' ";
    case 13: return "x' y ";
    case 14: return "x' y2 ";
    case 15: return "x' y' ";
    case 16: return "z' ";
    case 17: return "z' y ";
    case 18: return "z' y2 ";
    case 19: return "z' y' ";
    case 20: return "z ";
    case 21: return "z y ";
    case 22: return "z y2 ";
    case 23: return "z y' ";
    default: return "x2 y ";
  }
}

function randomMove() {
  const face = CODETRAIN_FACES[Math.floor(Math.random() * CODETRAIN_FACES.length)];
  const suffixes = ["", "'", "2"];
  return face + suffixes[Math.floor(Math.random() * suffixes.length)];
}

function tokenizeFormula(formula) {
  const text = normalizeMoveText(formula).replace(/[()[\]]/g, " ");
  if (!text) {
    return [];
  }
  const matches = text.match(/(?:[UDLRFBudlrfbMESxyz]w?)(?:['2])?/g);
  if (matches && matches.length) {
    return matches;
  }
  return text.split(/\s+/).filter(Boolean);
}

function normalizeMoveText(text) {
  return String(text == null ? "" : text)
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function handleDifficultyClick(event) {
  const question = getCurrentQuestion();
  if (!question) {
    return;
  }

  const value = event.currentTarget.dataset.difficulty;
  if (!CODETRAIN_DIFFICULTIES.includes(value)) {
    return;
  }

  question.difficulty = value;
  updateDifficultyButtons(question);

  const record = ensureQuestionRecord(question);
  record.difficulty = value;
  record.elapsedMs = currentElapsedMs(question);
  saveProgressSnapshot();
}

function ensureQuestionRecord(question) {
  if (question.record) {
    return question.record;
  }

  const record = {
    timestamp: new Date().toISOString(),
    trainingId: currentTraining ? currentTraining.id : currentSession.trainingId,
    code: question.code,
    formula: question.formula,
    mode: currentSession.mode,
    difficulty: null,
    elapsedMs: null,
    correct: null,
    selectedOption: null,
    answerOption: null,
    hintColumns: currentSession.hintColumns.slice(),
    resultColumns: currentSession.resultColumns.slice(),
  };

  question.record = record;
  if (currentTraining) {
    question.recordIndex = currentTraining.records.length;
    currentTraining.records.push(record);
  }
  return record;
}

function handleAnswerClick() {
  const question = getCurrentQuestion();
  if (!question || question.revealed) {
    return;
  }

  if (currentSession.mode === "choice") {
    ensureQuestionOptions(question);
    question.revealed = true;
    question.selectedOption = null;
    question.difficulty = "unknown";
    stopTimer(question);
    updateDifficultyButtons(question);

    const record = ensureQuestionRecord(question);
    record.difficulty = "unknown";
    record.correct = false;
    record.selectedOption = null;
    record.answerOption = question.correctOption;
    record.elapsedMs = question.elapsedMs;
    saveCodetrainDatabase();
  } else {
    question.revealed = true;
    stopTimer(question);
    if (question.record) {
      question.record.elapsedMs = question.elapsedMs;
      saveCodetrainDatabase();
    }
  }

  renderQuestion(false);
}

function handleOptionSelect(question, optionText) {
  if (!question || question.revealed) {
    return;
  }

  question.selectedOption = optionText;
  question.revealed = true;
  stopTimer(question);

  const isCorrect =
    normalizeMoveText(optionText) === normalizeMoveText(question.correctOption);
  const record = ensureQuestionRecord(question);
  record.correct = isCorrect;
  record.selectedOption = optionText;
  record.answerOption = question.correctOption;
  record.elapsedMs = question.elapsedMs;
  saveCodetrainDatabase();

  renderQuestion(false);
}

function goToPreviousQuestion() {
  if (!currentSession || currentSession.index <= 0) {
    return;
  }

  const question = getCurrentQuestion();
  stopTimer(question);
  resetTimerDisplay();
  currentSession.index -= 1;
  renderQuestion(false);
}

function goToNextQuestion() {
  if (!currentSession) {
    return;
  }

  const question = getCurrentQuestion();
  if (currentSession.mode === "choice" && question && !question.revealed) {
    return;
  }

  stopTimer(question);
  resetTimerDisplay();

  if (currentSession.index >= currentSession.questions.length - 1) {
    showCycleComplete();
    return;
  }

  currentSession.index += 1;
  renderQuestion(true);
}

function showCycleComplete() {
  if (!currentSession) {
    return;
  }

  currentSession.completed = true;
  clearTimerInterval();
  currentSession.timerRunning = false;
  codetrainUi.timerDisplay.textContent = "0s";
  codetrainUi.progressText.textContent = `${currentSession.questions.length} / ${currentSession.questions.length}`;
  codetrainUi.activeTraining.classList.add("hidden");
  codetrainUi.cycleCompletePanel.classList.remove("hidden");
  codetrainUi.cubeArea.classList.add("cube-hidden");
  updateCubeToggleButton();
  clearTrainingProgress(currentTraining);
  saveCodetrainDatabase();
  updateResumeButton();
}

function restartCycle() {
  if (!currentTraining || !currentSession) {
    return;
  }

  const settings = {
    hintColumns: currentSession.hintColumns.slice(),
    resultColumns: currentSession.resultColumns.slice(),
    mode: currentSession.mode,
    optionCount: currentSession.optionCount,
    stepCount: currentSession.stepCount,
    orientation: currentSession.orientation,
    timerEnabled: currentSession.timerEnabled,
    cubeVisible: currentSession.cubeVisible,
    cubePosition: currentSession.cubePosition ? { ...currentSession.cubePosition } : null,
  };

  resetTimerDisplay();
  currentSession = buildSession(currentTraining, settings);
  codetrainUi.activeTraining.classList.remove("hidden");
  codetrainUi.cycleCompletePanel.classList.add("hidden");
  applyCubeVisibility();
  codetrainUi.choicePanel.classList.toggle("hidden", settings.mode !== "choice");
  codetrainUi.timerDisplay.classList.toggle("hidden", !settings.timerEnabled);
  renderQuestion(true);
}

function confirmEndTraining() {
  if (!currentSession) {
    return;
  }
  if (!window.confirm("确定要结束本次训练吗？")) {
    return;
  }
  endTraining(false);
}

function toggleCubeVisibility() {
  if (!currentSession) {
    return;
  }
  currentSession.cubeVisible = !currentSession.cubeVisible;
  applyCubeVisibility();
}

function applyCubeVisibility() {
  const visible =
    CODETRAIN_CUBE_PLACEHOLDER_ENABLED &&
    Boolean(currentSession && currentSession.cubeVisible);
  codetrainUi.cubeArea.classList.toggle("cube-hidden", !visible);
  updateCubeToggleButton();
  if (visible) {
    updateCubeAlg(getCurrentQuestion());
    scheduleCubePosition();
  }
}

function ensureCubePlayer() {
  if (codetrainUi.cubePlayer && codetrainUi.cubePlayer.isConnected) {
    return codetrainUi.cubePlayer;
  }
  if (!codetrainUi.cubeStage) {
    return null;
  }
  codetrainUi.cubeStage.replaceChildren();
  const player = document.createElement("twisty-player");
  player.id = "codetrainCube";
  player.setAttribute("control-panel", "none");
  player.setAttribute("alg", "");
  codetrainUi.cubeStage.append(player);
  codetrainUi.cubePlayer = player;
  return player;
}

function updateCubeAlg(question) {
  const player = ensureCubePlayer();
  if (!player) {
    return;
  }
  if (!currentSession || !question) {
    player.setAttribute("alg", "");
    return;
  }
  const inverse = invertAlgorithm(question.formula);
  const orientation = getOrientationAlgorithm(currentSession.orientation);
  player.setAttribute("alg", `${orientation}${inverse}`.trim());
}

function updateCubeToggleButton() {
  const supported = CODETRAIN_CUBE_PLACEHOLDER_ENABLED;
  const active = supported && Boolean(currentSession) && !currentSession.completed;
  codetrainUi.toggleCubeBtn.disabled = !active;
  codetrainUi.toggleCubeBtn.textContent =
    supported && currentSession && currentSession.cubeVisible ? "隐藏魔方" : "显示魔方";
}

function scheduleCubePosition() {
  window.requestAnimationFrame(positionCubeArea);
  window.setTimeout(positionCubeArea, 350);
}

function startCubeDrag(event) {
  if (!currentSession || !currentSession.cubeVisible) {
    return;
  }
  if (event.pointerType === "mouse" && event.button !== 0) {
    return;
  }

  const area = codetrainUi.cubeArea;
  const rect = area.getBoundingClientRect();
  cubeDragState = {
    pointerId: event.pointerId,
    offsetX: event.clientX - rect.left,
    offsetY: event.clientY - rect.top,
    width: rect.width,
    height: rect.height,
  };

  area.classList.add("is-dragging");
  area.style.left = `${rect.left}px`;
  area.style.top = `${rect.top}px`;
  area.style.right = "auto";
  event.currentTarget.setPointerCapture(event.pointerId);
  event.preventDefault();
}

function moveCubeDrag(event) {
  if (!cubeDragState || event.pointerId !== cubeDragState.pointerId) {
    return;
  }

  const area = codetrainUi.cubeArea;
  const maxLeft = Math.max(8, window.innerWidth - cubeDragState.width - 8);
  const maxTop = Math.max(8, window.innerHeight - cubeDragState.height - 8);
  const left = Math.max(8, Math.min(event.clientX - cubeDragState.offsetX, maxLeft));
  const top = Math.max(8, Math.min(event.clientY - cubeDragState.offsetY, maxTop));

  area.style.left = `${left}px`;
  area.style.top = `${top}px`;
  area.style.right = "auto";

  if (currentSession) {
    currentSession.cubePosition = { left, top };
  }
  event.preventDefault();
}

function endCubeDrag(event) {
  if (!cubeDragState || event.pointerId !== cubeDragState.pointerId) {
    return;
  }

  const area = codetrainUi.cubeArea;
  area.classList.remove("is-dragging");
  try {
    event.currentTarget.releasePointerCapture(event.pointerId);
  } catch (error) {
    void error;
  }

  if (currentSession) {
    const rect = area.getBoundingClientRect();
    currentSession.cubePosition = { left: rect.left, top: rect.top };
  }

  cubeDragState = null;
  positionCubeArea();
  event.preventDefault();
}

function positionCubeArea() {
  if (
    !CODETRAIN_CUBE_PLACEHOLDER_ENABLED ||
    !currentSession ||
    !currentSession.cubeVisible
  ) {
    return;
  }
  if (codetrainUi.cubeArea.classList.contains("cube-hidden") || cubeDragState) {
    return;
  }

  const area = codetrainUi.cubeArea;

  if (currentSession.cubePosition) {
    const width = area.offsetWidth;
    const height = area.offsetHeight;
    const maxLeft = Math.max(8, window.innerWidth - width - 8);
    const maxTop = Math.max(8, window.innerHeight - height - 8);
    const left = Math.max(8, Math.min(currentSession.cubePosition.left, maxLeft));
    const top = Math.max(8, Math.min(currentSession.cubePosition.top, maxTop));
    currentSession.cubePosition = { left, top };
    area.style.left = `${left}px`;
    area.style.top = `${top}px`;
    area.style.right = "auto";
    return;
  }

  area.style.left = "";
  area.style.right = "";
  const codeRect = codetrainUi.questionCode.getBoundingClientRect();
  const card = codetrainUi.questionCode.closest(".question-card");
  const anchorTop =
    window.innerWidth <= 736 && card ? card.getBoundingClientRect().top + 4 : codeRect.top - 4;
  const maxTop = Math.max(8, window.innerHeight - 120);
  const top = Math.max(8, Math.min(anchorTop, maxTop));
  area.style.top = `${top}px`;
}

function endTraining(preserveProgress = false) {
  if (currentSession) {
    stopTimer(getCurrentQuestion());
  }
  clearTimerInterval();
  if (currentSession) {
    currentSession.timerRunning = false;
  }
  if (cubeDragState) {
    try {
      codetrainUi.cubeDragHandle.releasePointerCapture(cubeDragState.pointerId);
    } catch (error) {
      void error;
    }
    cubeDragState = null;
  }
  codetrainUi.cubeArea.classList.remove("is-dragging");
  currentSession = null;

  if (!preserveProgress) {
    clearTrainingProgress(currentTraining);
    saveCodetrainDatabase();
  }

  codetrainUi.trainingView.classList.add("hidden");
  codetrainUi.settingsView.classList.remove("hidden");
  codetrainUi.activeTraining.classList.remove("hidden");
  codetrainUi.cycleCompletePanel.classList.add("hidden");
  codetrainUi.cubeArea.classList.add("cube-hidden");
  codetrainUi.timerDisplay.textContent = "0s";
  updateCubeToggleButton();
  updateResumeButton();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function currentElapsedMs(question) {
  if (currentSession && currentSession.timerRunning && currentSession.timerStart) {
    return Date.now() - currentSession.timerStart;
  }
  if (question && question.elapsedMs != null) {
    return question.elapsedMs;
  }
  return null;
}

function startTimer() {
  if (!currentSession || !currentSession.timerEnabled) {
    return;
  }

  clearTimerInterval();
  currentSession.timerStart = Date.now();
  currentSession.timerRunning = true;
  codetrainUi.timerDisplay.textContent = "0s";
  codetrainUi.timerDisplay.classList.remove("hidden");
  currentSession.timerInterval = window.setInterval(() => {
    if (!currentSession || !currentSession.timerRunning) {
      return;
    }
    const elapsed = Date.now() - currentSession.timerStart;
    codetrainUi.timerDisplay.textContent = `${Math.floor(elapsed / 1000)}s`;
  }, 200);
}

function stopTimer(question) {
  if (!currentSession) {
    return;
  }

  if (!currentSession.timerRunning) {
    if (question && question.record && question.elapsedMs != null) {
      question.record.elapsedMs = question.elapsedMs;
    }
    return;
  }

  const elapsed = Date.now() - currentSession.timerStart;
  currentSession.timerRunning = false;
  clearTimerInterval();

  if (question) {
    question.elapsedMs = elapsed;
    if (question.record) {
      question.record.elapsedMs = elapsed;
    }
  }

  codetrainUi.timerDisplay.textContent = `${Math.floor(elapsed / 1000)}s`;
  saveCodetrainDatabase();
}

function resetTimerDisplay() {
  clearTimerInterval();
  if (currentSession) {
    currentSession.timerRunning = false;
  }
  codetrainUi.timerDisplay.textContent = "0s";
}

function clearTimerInterval() {
  if (currentSession && currentSession.timerInterval) {
    window.clearInterval(currentSession.timerInterval);
    currentSession.timerInterval = null;
  }
}

function shuffleArray(source) {
  const array = source.slice();
  for (let i = array.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const temp = array[i];
    array[i] = array[j];
    array[j] = temp;
  }
  return array;
}

function clampNumber(value, min, max) {
  const number = Number(value);
  if (!Number.isFinite(number)) {
    return min;
  }
  return Math.min(max, Math.max(min, Math.round(number)));
}

function formatDateTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return String(value || "");
  }
  const pad = (number) => String(number).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}
