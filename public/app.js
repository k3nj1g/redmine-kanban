import { normalizeServer, redmineClient } from "./redmine.js";

const paths = {
  logo: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 8v8m6-8v5"/>',
  board: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16m6-16v16"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M9 3h6l.6 3.2 2 .9 2.8-1.6 3 5.2-2.4 2.2v2.2l2.4 2.1-3 5.2-2.8-1.5-2 .9L15 25H9l-.6-3.2-2-.9-2.8 1.5-3-5.2L3 15v-2.2L.6 10.7l3-5.2 2.8 1.6 2-.9Z" transform="translate(2 0) scale(.83)"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  refresh: '<path d="M20 7v5h-5M4 17v-5h5m-4.1-3.5a8 8 0 0 1 13-3l2.1 3.1M4 15.4l2.1 3.1a8 8 0 0 0 13-3"/>',
  plug: '<path d="m9 3 3 3m3-3 3 3m-7 1 5 5m-4-7 7 7-4 4a4.2 4.2 0 0 1-6-6Zm-3 11-4 4"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>',
  search: '<circle cx="10.8" cy="10.8" r="6.3"/><path d="m16 16 4 4"/>',
  user: '<circle cx="12" cy="8" r="3"/><path d="M5 20v-1a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v1"/>',
  flag: '<path d="M5 21V4m0 1c5-4 9 4 14 0v10c-5 4-9-4-14 0"/>',
  x: '<path d="m6 6 12 12M18 6 6 18"/>',
};

for (const el of document.querySelectorAll("[data-icon]")) {
  el.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[el.dataset.icon]}</svg>`;
}

const byId = (id) => document.getElementById(id);
const board = byId("board");
const projectSelect = byId("project");
const search = byId("search");
const assignee = byId("assignee");
const priority = byId("priority");
const connectionDialog = byId("connection-dialog");
const configuredRedmine = document.body.dataset.redmineUrl;
const defaultProject = document.body.dataset.redmineDefaultProject;
const autoConnect = document.body.dataset.redmineAutoConnect === "true";
if (configuredRedmine) {
  byId("server").required = false;
  byId("server").closest(".field").hidden = true;
  byId("connection-intro").textContent = `Сервер: ${configuredRedmine}`;
  byId("connection-help").textContent = "Введите личный API-ключ Redmine. Он хранится в памяти до перезагрузки страницы.";
}
if (autoConnect) {
  byId("key").required = false;
  byId("key").closest(".field").hidden = true;
  byId("connection-help").textContent = "Доска подключается с ключом, заданным на локальном сервере.";
}
const taskDialog = byId("task-dialog");
const taskStatus = byId("task-status");
const statusesDialog = byId("statuses-dialog");
const demoProject = { id: 1, name: "Платформа" };
const demoStatuses = [
  { id: 1, name: "Новые" }, { id: 2, name: "В работе" },
  { id: 3, name: "На проверке" }, { id: 4, name: "Готово", is_closed: true },
];
const people = ["Анна Смирнова", "Дмитрий Волков", "Мария Соколова", "Иван Орлов"];
const priorities = ["Низкий", "Обычный", "Высокий"];
const demoRows = [
  [142, "Добавить фильтры в журнал событий", 1, "Улучшение", 2, 0],
  [138, "Исправить валидацию при импорте CSV", 1, "Ошибка", 1, 1],
  [134, "Обновить подсказки в настройках профиля", 1, "Задача", 0, 3],
  [131, "Настроить уведомления о сбоях фоновых задач", 2, "Задача", 2, 1],
  [127, "Ускорить загрузку списка проектов", 2, "Улучшение", 1, 2],
  [119, "Проверить выгрузку отчётов в XLSX", 3, "Задача", 1, 0],
  [116, "Исправить сортировку задач по дате", 3, "Ошибка", 2, 3],
  [108, "Добавить журнал смены статусов", 4, "Улучшение", 1, 2],
  [102, "Обновить шаблон письма об уведомлении", 4, "Задача", 0, 0],
];
const demoIssues = demoRows.map(([id, subject, status, tracker, priorityIndex, user]) => ({
  id, subject, status: demoStatuses.find((item) => item.id === status), tracker: { name: tracker },
  project: demoProject,
  priority: { id: priorityIndex + 1, name: priorities[priorityIndex] },
  assigned_to: { id: user + 1, name: people[user] },
}));

function openStatusIds(statuses) {
  return new Set(statuses.filter((status) => !status.is_closed).map((status) => status.id));
}

function statusStorageKey(base = null, userId = null) {
  return `redmine-kanban:statuses:${JSON.stringify([base, userId])}`;
}

function loadStatusIds(statuses, base, userId) {
  try {
    const saved = JSON.parse(localStorage.getItem(statusStorageKey(base, userId)));
    if (Array.isArray(saved) && saved.every(Number.isSafeInteger)) {
      const available = statuses.filter((status) => saved.includes(status.id));
      if (!saved.length || available.length) return new Set(available.map((status) => status.id));
    }
  } catch {
    // Use the default when browser storage is unavailable or invalid.
  }
  return openStatusIds(statuses);
}

const state = {
  base: null, api: null, userId: null, projects: [demoProject], statuses: demoStatuses, issues: [],
  visibleStatusIds: loadStatusIds(demoStatuses),
  project: demoProject.id, loading: false, saving: null, drag: null, ignoreClick: false, task: null,
  boardRequest: null, taskRequest: null, connectRequest: null,
};

function element(tag, className, value) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (value !== undefined) node.textContent = value;
  return node;
}

function populate(select, options, placeholder) {
  const previous = select.value;
  select.replaceChildren();
  if (placeholder) select.add(new Option(placeholder, ""));
  for (const option of options) select.add(new Option(option.name, option.id));
  if ([...select.options].some((option) => option.value === previous)) select.value = previous;
}

function setNotice(message = "", error = false) {
  const feedback = byId("feedback");
  feedback.textContent = message;
  feedback.hidden = !message;
  feedback.classList.toggle("error", error);
}

function showError(id, message = "") {
  const error = byId(id);
  error.hidden = !message;
  error.textContent = message;
}

function selectProjects() {
  populate(projectSelect, state.projects, state.projects.length ? null : "Нет проектов");
  projectSelect.value = state.project ?? "";
  byId("breadcrumb-project").textContent = state.projects.find((item) => item.id === state.project)?.name ?? "Проекты";
}

function renderConnection() {
  byId("demo-notice").hidden = Boolean(state.api);
  assignee.closest("label").hidden = Boolean(state.api);
  byId("board-scope").textContent = state.api ? "Мои задачи в выбранном проекте" : "Задачи проекта по статусам";
  byId("connect-label").textContent = state.api ? "Настроить подключение" : "Подключить Redmine";
  byId("connection-label").textContent = state.api ? "Redmine подключён" : "Демо-режим";
  byId("connection-host").textContent = state.base ? new URL(state.base).host : "Redmine не подключён";
  byId("connection-dot").classList.toggle("online", Boolean(state.api));
  byId("disconnect").hidden = !state.api;
}

function resetFilters() {
  search.value = "";
  assignee.value = "";
  priority.value = "";
}

function selectedIssues() {
  return state.issues.filter((issue) => state.visibleStatusIds.has(issue.status.id));
}

function filterOptions(issues, key) {
  const unique = new Map();
  for (const issue of issues) {
    if (issue[key]) unique.set(issue[key].id, issue[key]);
  }
  return [...unique.values()].sort((a, b) => a.name.localeCompare(b.name, "ru"));
}

function render() {
  const locked = Boolean(state.boardRequest || state.connectRequest) || state.saving !== null;
  projectSelect.disabled = locked || !state.projects.length;
  byId("refresh").disabled = locked;
  byId("connect").disabled = locked;
  byId("settings").disabled = locked;
  byId("choose-statuses").disabled = locked || !state.statuses.length;
  board.setAttribute("aria-busy", String(locked));
  const query = search.value.trim().toLocaleLowerCase("ru");
  byId("reset").hidden = !(query || assignee.value || priority.value);
  const numberQuery = /^#?\d+$/.test(query) ? Number(query.replace("#", "")) : null;
  const issues = selectedIssues();
  const visible = issues.filter((issue) =>
    (!query || issue.id === numberQuery || issue.subject.toLocaleLowerCase("ru").includes(query)) &&
    (!assignee.value || String(issue.assigned_to.id) === assignee.value) &&
    (!priority.value || String(issue.priority?.id) === priority.value)
  );
  byId("count").textContent = state.loading ? "Загрузка…" : `Задач: ${visible.length} из ${issues.length}`;
  renderLanes(visible);
}

function renderLanes(visible) {
  const position = board.scrollLeft;
  board.replaceChildren();
  if (state.loading || state.project === null) {
    board.append(element("p", "board-message", state.loading ? "Загружаем задачи…" : "У этой учётной записи нет доступных проектов."));
    return;
  }
  const lanes = state.statuses.filter((status) => state.visibleStatusIds.has(status.id));
  const grouped = new Map(lanes.map((status) => [status.id, []]));
  for (const issue of visible) grouped.get(issue.status.id).push(issue);
  const colors = [["#8567dc", "#e7dff8"], ["#4c77e3", "#dee8fa"], ["#a46b10", "#f7e9c9"], ["#248260", "#dcefe5"]];
  let index = 0;
  for (const status of lanes) {
    const lane = element("section", "lane");
    lane.dataset.status = status.id;
    lane.setAttribute("aria-labelledby", `lane-${status.id}`);
    const [color, tint] = colors[status.is_closed ? 3 : index++ % 3];
    lane.style.setProperty("--lane-color", color);
    lane.style.setProperty("--lane-tint", tint);
    const header = element("header", "lane-header");
    const title = element("h2", "", status.name);
    title.id = `lane-${status.id}`;
    const issues = grouped.get(status.id);
    header.append(element("i"), title, element("span", "lane-count", issues.length));
    const cards = element("div", "cards");
    for (const issue of issues) cards.append(renderCard(issue));
    if (!issues.length) cards.append(element("p", "empty", "Нет задач"));
    lane.append(header, cards);
    board.append(lane);
  }
  if (!lanes.length) board.append(element("p", "board-message", state.statuses.length
    ? "Выберите хотя бы один статус, чтобы показать колонки."
    : "В проекте пока нет статусов."));
  board.scrollLeft = position;
}

function renderCard(issue) {
  const card = element("button", "card");
  card.type = "button";
  card.dataset.issue = issue.id;
  card.disabled = state.saving !== null || Boolean(state.boardRequest || state.connectRequest);
  const top = element("span", "card-top");
  top.append(element("span", "issue-id", `#${issue.id}`), element("span", "tracker", issue.tracker?.name ?? ""));
  card.append(top);
  const projectName = issue.project?.name || state.projects.find((project) => project.id === issue.project?.id)?.name;
  if (projectName) card.append(element("span", "card-project", projectName));
  const bottom = element("span", "card-bottom");
  if (issue.priority) {
    const tag = element("span", "priority-tag", issue.priority.name);
    const name = issue.priority.name.toLowerCase();
    if (/высок|сроч|немед|критич|high|urgent|immediate/.test(name)) tag.classList.add("high");
    if (/низк|low/.test(name)) tag.classList.add("low");
    bottom.append(tag);
  }
  const name = issue.assigned_to?.name ?? "";
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => part[0] ?? "").join("").toUpperCase();
  const avatar = element("span", "avatar", initials || "–");
  avatar.dataset.tone = String((issue.assigned_to?.id ?? 0) % 4);
  avatar.title = name;
  avatar.setAttribute("aria-label", avatar.title);
  bottom.append(avatar);
  card.append(element("span", "subject", issue.subject), bottom);
  return card;
}

function replaceIssues(issues) {
  state.issues = issues.filter((issue) =>
    issue.assigned_to?.id && (!state.api || issue.assigned_to.id === state.userId)
  );
  const selected = selectedIssues();
  populate(assignee, filterOptions(selected, "assigned_to"), "Все исполнители");
  populate(priority, filterOptions(selected, "priority"), "Все приоритеты");
}

async function fetchSelectedIssues({ api, project, userId, statuses, visibleStatusIds }, signal) {
  if (project === null || !visibleStatusIds.size) return [];
  const onlyOpen = statuses.every((status) => visibleStatusIds.has(status.id) === !status.is_closed);
  const statusFilter = onlyOpen ? "open" : [...visibleStatusIds].join("|");
  return api.issues(project, userId, statusFilter, signal);
}

async function loadBoard({ keep = false } = {}) {
  const api = state.api;
  const project = state.project;
  if (!api || project === null) return;
  state.boardRequest?.abort();
  const controller = new AbortController();
  state.boardRequest = controller;
  state.loading = !keep;
  setNotice();
  render();
  try {
    const issues = await fetchSelectedIssues(state, controller.signal);
    if (controller.signal.aborted) return;
    replaceIssues(issues);
    if (keep) setNotice("Доска обновлена.");
  } catch (error) {
    if (!controller.signal.aborted) setNotice(error.message, true);
  } finally {
    if (!controller.signal.aborted) {
      state.loading = false;
      state.boardRequest = null;
      render();
    }
  }
}

function openConnection() {
  byId("server").value = state.base ?? "";
  byId("key").value = "";
  showError("connection-error");
  connectionDialog.showModal();
}

byId("connect").addEventListener("click", openConnection);
byId("settings").addEventListener("click", openConnection);

async function connectRedmine({ automatic = false } = {}) {
  if (state.connectRequest) return;
  const submit = byId("connect-submit");
  const disconnect = byId("disconnect");
  const controller = new AbortController();
  state.connectRequest = controller;
  submit.disabled = true;
  disconnect.disabled = true;
  submit.textContent = "Подключаем…";
  showError("connection-error");
  if (automatic) setNotice("Подключаемся к Redmine…");
  render();
  try {
    const base = configuredRedmine || normalizeServer(byId("server").value);
    const key = autoConnect ? "" : byId("key").value.trim();
    const api = redmineClient(configuredRedmine ? "/redmine-api" : base, key);
    const { projects, statuses, userId } = await api.connect(controller.signal);
    if (controller.signal.aborted) return;
    const preferred = defaultProject && projects.find((item) =>
      item.identifier === defaultProject || String(item.id) === defaultProject
    );
    const project = preferred?.id ?? projects[0]?.id ?? null;
    const visibleStatusIds = loadStatusIds(statuses, base, userId);
    const connection = { base, api, userId, projects, statuses, visibleStatusIds, project };
    const issues = await fetchSelectedIssues(connection, controller.signal);
    if (controller.signal.aborted) return;
    state.boardRequest?.abort();
    state.boardRequest = null;
    state.loading = false;
    Object.assign(state, connection);
    resetFilters();
    replaceIssues(issues);
    selectProjects();
    renderConnection();
    setNotice(defaultProject && !preferred && projects.length
      ? `Проект «${defaultProject}» недоступен. Открыт проект «${projects[0].name}».`
      : "");
    if (connectionDialog.open) connectionDialog.close();
  } catch (error) {
    if (controller.signal.aborted) return;
    if (automatic) setNotice(`Автоподключение к Redmine не удалось. ${error.message}`, true);
    else showError("connection-error", error.message);
  } finally {
    if (state.connectRequest === controller) state.connectRequest = null;
    submit.disabled = false;
    disconnect.disabled = false;
    submit.textContent = "Подключить";
    render();
  }
}

byId("connection-form").addEventListener("submit", (event) => {
  event.preventDefault();
  void connectRedmine();
});

connectionDialog.addEventListener("close", () => {
  state.connectRequest?.abort();
  byId("key").value = "";
});

byId("disconnect").addEventListener("click", () => {
  state.boardRequest?.abort();
  Object.assign(state, { base: null, api: null, userId: null, projects: [demoProject], statuses: demoStatuses, project: demoProject.id, boardRequest: null, loading: false });
  state.visibleStatusIds = loadStatusIds(demoStatuses);
  resetFilters();
  replaceIssues(demoIssues);
  selectProjects();
  renderConnection();
  setNotice();
  render();
  connectionDialog.close();
});

projectSelect.addEventListener("change", () => {
  state.project = Number(projectSelect.value);
  resetFilters();
  replaceIssues([]);
  selectProjects();
  void loadBoard();
});
search.addEventListener("input", render);
assignee.addEventListener("change", render);
priority.addEventListener("change", render);
byId("choose-statuses").addEventListener("click", () => {
  const options = byId("status-options");
  const labels = state.statuses.map((status) => {
    const label = element("label");
    const input = element("input");
    input.type = "checkbox";
    input.name = "status";
    input.value = status.id;
    input.checked = state.visibleStatusIds.has(status.id);
    label.append(input, element("span", "", status.is_closed ? `${status.name} (закрытый)` : status.name));
    return label;
  });
  options.replaceChildren(options.querySelector("legend"), ...labels);
  statusesDialog.showModal();
});
byId("statuses-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const ids = new Set(new FormData(event.currentTarget).getAll("status").map(Number));
  statusesDialog.close();
  if (ids.size === state.visibleStatusIds.size && [...ids].every((id) => state.visibleStatusIds.has(id))) return;
  state.visibleStatusIds = ids;
  try {
    localStorage.setItem(statusStorageKey(state.base, state.userId), JSON.stringify([...ids]));
  } catch {
    // Keep the selection for the current page when browser storage is unavailable.
  }
  if (state.api && state.project !== null) {
    void loadBoard();
  } else {
    replaceIssues(state.issues);
    render();
  }
});
byId("reset").addEventListener("click", () => { resetFilters(); render(); search.focus(); });
byId("refresh").addEventListener("click", () => {
  if (state.api) void loadBoard({ keep: true });
  else if (autoConnect) void connectRedmine({ automatic: true });
  else setNotice("Демонстрационная доска готова к работе.");
});

for (const button of document.querySelectorAll("[data-close]")) {
  button.addEventListener("click", () => byId(button.dataset.close).close());
}

function taskOptions(issue) {
  const available = Array.isArray(issue.allowed_statuses) ? issue.allowed_statuses : state.statuses;
  return [issue.status, ...available.filter((status) => status.id !== issue.status.id)];
}

function setTaskOptions(issue) {
  populate(taskStatus, taskOptions(issue));
  taskStatus.value = String(issue.status.id);
  taskStatus.disabled = taskStatus.options.length < 2;
  byId("task-submit").disabled = true;
}

async function openTask(issue) {
  state.task = issue;
  byId("task-id").textContent = `Задача #${issue.id}`;
  byId("task-title").textContent = issue.subject;
  byId("task-meta").textContent = [
    issue.tracker?.name, issue.priority?.name, issue.assigned_to.name,
  ].filter(Boolean).join(" · ");
  byId("task-description").hidden = true;
  showError("task-error");
  const link = byId("redmine-link");
  link.hidden = !state.api;
  setTaskOptions(issue);
  if (!state.api) {
    taskDialog.showModal();
    return;
  }
  link.href = `${state.base}/issues/${issue.id}`;
  taskStatus.disabled = true;
  const controller = new AbortController();
  state.taskRequest = controller;
  taskDialog.showModal();
  try {
    const current = await state.api.issue(issue.id, controller.signal);
    if (controller.signal.aborted) return;
    if (current.assigned_to?.id !== state.userId) {
      updateCard(current);
      taskDialog.close();
      setNotice(`Задача #${issue.id} больше не назначена вам.`);
      render();
      return;
    }
    state.task = current;
    byId("task-title").textContent = current.subject;
    const desc = byId("task-description");
    desc.textContent = current.description ?? "";
    desc.hidden = !desc.textContent;
    setTaskOptions(current);
  } catch (error) {
    if (!controller.signal.aborted) showError("task-error", error.message);
  } finally {
    if (state.taskRequest === controller) state.taskRequest = null;
  }
}

taskDialog.addEventListener("close", () => {
  state.taskRequest?.abort();
  state.task = null;
});
taskStatus.addEventListener("change", () => {
  byId("task-submit").disabled = !state.task || Number(taskStatus.value) === state.task.status.id;
});
byId("task-form").addEventListener("submit", (event) => {
  event.preventDefault();
  if (state.task && !byId("task-submit").disabled) void moveIssue(state.task.id, Number(taskStatus.value), true);
});

function updateCard(issue) {
  const updated = state.issues.map((old) => old.id === issue.id ? issue : old);
  replaceIssues(updated);
}

async function changeRemoteStatus(api, id, statusId) {
  const current = await api.issue(id);
  if (current.assigned_to?.id !== state.userId) {
    updateCard(current);
    throw new Error("Задача больше не назначена вам.");
  }
  if (current.status.id === statusId) return current;
  if (Array.isArray(current.allowed_statuses) && !current.allowed_statuses.some((status) => status.id === statusId)) {
    updateCard(current);
    throw new Error("Переход в этот статус запрещён в Redmine.");
  }
  let updateError;
  try {
    await api.update(id, statusId);
  } catch (error) {
    updateError = error;
  }
  let confirmed;
  try {
    confirmed = await api.issue(id);
  } catch {
    throw new Error(updateError?.message ?? "Redmine принял запрос, но подтвердить статус не удалось. Обновите доску.");
  }
  if (confirmed.status.id !== statusId) {
    updateCard(confirmed);
    throw new Error(updateError?.message ?? "Redmine не сменил статус. Проверьте права и правила перехода.");
  }
  return confirmed;
}

async function moveIssue(id, statusId, fromDialog = false) {
  const issue = state.issues.find((item) => item.id === id);
  const knownStatus = state.statuses.find((status) => status.id === statusId)
    ?? state.issues.find((item) => item.status.id === statusId)?.status
    ?? state.task?.allowed_statuses?.find((status) => status.id === statusId);
  if (!issue || !knownStatus || (fromDialog ? state.task : issue).status.id === statusId || state.saving !== null || state.boardRequest) return;
  state.saving = id;
  setNotice();
  showError("task-error");
  byId("task-submit").disabled = true;
  taskStatus.disabled = true;
  render();
  try {
    const updated = state.api ? await changeRemoteStatus(state.api, id, statusId) : { ...issue, status: knownStatus };
    updateCard(updated);
    if (fromDialog && taskDialog.open) taskDialog.close();
    setNotice(`Задача #${id} перемещена в «${updated.status.name}».`);
  } catch (error) {
    const message = `Задача #${id}. ${error.message}`;
    const current = state.issues.find((item) => item.id === id);
    if (fromDialog && taskDialog.open && current) {
      state.task = { ...state.task, ...current };
      setTaskOptions(state.task);
      showError("task-error", message);
    } else {
      if (fromDialog && taskDialog.open) taskDialog.close();
      setNotice(message, true);
    }
  } finally {
    state.saving = null;
    render();
    if (fromDialog && !taskDialog.open) board.querySelector(`[data-issue="${id}"]`)?.focus();
  }
}

function clearDrag() {
  const drag = state.drag;
  if (!drag) return;
  state.drag = null;
  drag.preview?.remove();
  drag.card.classList.remove("dragging");
  board.querySelector(".over")?.classList.remove("over");
  board.classList.remove("moving");
  if (board.hasPointerCapture(drag.pointer)) board.releasePointerCapture(drag.pointer);
}

board.addEventListener("click", (event) => {
  const card = event.target.closest("[data-issue]");
  if (!card || state.ignoreClick || state.saving !== null || state.boardRequest) return;
  const issue = state.issues.find((item) => item.id === Number(card.dataset.issue));
  if (issue) void openTask(issue);
});

board.addEventListener("pointerdown", (event) => {
  const card = event.target.closest("[data-issue]");
  if (state.drag || !card || card.disabled || event.button !== 0 || event.pointerType === "touch") return;
  state.drag = { card, pointer: event.pointerId, x: event.clientX, y: event.clientY, preview: null };
});

window.addEventListener("pointermove", (event) => {
  const drag = state.drag;
  if (!drag || drag.pointer !== event.pointerId) return;
  if (!drag.preview) {
    if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 7) return;
    board.setPointerCapture(event.pointerId);
    const bounds = drag.card.getBoundingClientRect();
    const preview = drag.card.cloneNode(true);
    preview.classList.add("drag-preview");
    preview.style.width = `${bounds.width}px`;
    preview.inert = true;
    delete preview.dataset.issue;
    drag.preview = preview;
    drag.offsetX = drag.x - bounds.left;
    drag.offsetY = drag.y - bounds.top;
    document.body.append(preview);
    drag.card.classList.add("dragging");
    board.classList.add("moving");
  }
  const left = event.clientX - drag.offsetX;
  const top = event.clientY - drag.offsetY;
  drag.preview.style.transform = `translate(${left}px, ${top}px)`;
  const lane = document.elementFromPoint(event.clientX, event.clientY)?.closest("[data-status]");
  const prior = board.querySelector(".over");
  if (prior !== lane) prior?.classList.remove("over");
  if (lane && board.contains(lane)) lane.classList.add("over");
});

window.addEventListener("pointerup", (event) => {
  const drag = state.drag;
  if (!drag || drag.pointer !== event.pointerId) return;
  const lane = document.elementFromPoint(event.clientX, event.clientY)?.closest("[data-status]");
  clearDrag();
  if (!drag.preview) return;
  state.ignoreClick = true;
  setTimeout(() => { state.ignoreClick = false; }, 0);
  if (lane && board.contains(lane)) void moveIssue(Number(drag.card.dataset.issue), Number(lane.dataset.status));
});

function cancelPointerDrag(event) {
  if (state.drag?.pointer === event.pointerId) clearDrag();
}

window.addEventListener("pointercancel", cancelPointerDrag);
board.addEventListener("lostpointercapture", cancelPointerDrag);
window.addEventListener("blur", clearDrag);
replaceIssues(demoIssues);
selectProjects();
renderConnection();
render();

if (autoConnect) void connectRedmine({ automatic: true });
