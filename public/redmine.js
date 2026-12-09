export function normalizeServer(address) {
  let url;
  try {
    url = new URL(address.trim());
  } catch {
    throw new Error("Введите полный HTTPS-адрес Redmine.");
  }
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash) {
    throw new Error("Укажите HTTPS-адрес Redmine без логина, пароля и параметров.");
  }
  return url.href.replace(/\/+$/, "");
}

export function redmineClient(base, key) {
  async function request(path, { method = "GET", data, signal } = {}) {
    const headers = { Accept: "application/json" };
    if (key) headers["X-Redmine-API-Key"] = key;
    if (data) headers["Content-Type"] = "application/json";
    let response;
    const timeout = AbortSignal.timeout(20000);
    try {
      response = await fetch(base + path, {
        method, headers, body: data ? JSON.stringify(data) : undefined,
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
        cache: "no-store", credentials: "omit", redirect: "error", referrerPolicy: "no-referrer",
      });
    } catch (error) {
      if (signal?.aborted) throw error;
      if (timeout.aborted) throw new Error("Redmine не ответил за 20 секунд.");
      throw new Error("Нет доступа к Redmine. Проверьте адрес, сеть и настройки CORS.");
    }
    if (response.status === 401) throw new Error("Redmine отклонил API-ключ.");
    if (response.status === 403) throw new Error("Redmine запретил операцию. Проверьте права пользователя и доступность REST API.");
    if (response.status === 404) throw new Error("Ресурс Redmine не найден. Проверьте адрес сервера и права на просмотр.");
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      const details = Array.isArray(body?.errors) ? body.errors.join(", ") : "";
      throw new Error(details ? `Redmine: ${details}` : `Redmine вернул ошибку HTTP ${response.status}.`);
    }
    if (method === "PUT") return;
    try {
      return await response.json();
    } catch {
      throw new Error("Сервер вернул ответ в другом формате. Проверьте адрес Redmine и REST API.");
    }
  }

  async function pages(path, field, params, signal) {
    const found = new Map();
    const query = new URLSearchParams({ ...params, limit: 100 });
    for (let offset = 0; ; ) {
      query.set("offset", offset);
      const page = await request(`${path}?${query}`, { signal });
      if (!Array.isArray(page[field])) throw new Error("Redmine вернул данные в неожиданном формате.");
      const previousSize = found.size;
      for (const item of page[field]) found.set(item.id, item);
      offset += page[field].length;
      if (!page[field].length || (Number.isFinite(page.total_count) && offset >= page.total_count)) {
        return [...found.values()];
      }
      if (found.size === previousSize) throw new Error("Redmine повторил страницу результатов. Обновите доску.");
    }
  }

  return {
    async connect(signal) {
      const account = await request("/users/current.json", { signal });
      if (!account.user?.id || account.user.login === "anonymous") throw new Error("Войдите с действующим ключом Redmine.");
      const [projects, result] = await Promise.all([
        pages("/projects.json", "projects", {}, signal),
        request("/issue_statuses.json", { signal }),
      ]);
      if (!Array.isArray(result.issue_statuses)) throw new Error("Redmine не вернул список статусов.");
      return { projects, statuses: result.issue_statuses, userId: account.user.id };
    },
    issues(projectId, userId, statusFilter, signal) {
      return pages("/issues.json", "issues", {
        project_id: projectId, subproject_id: "*", assigned_to_id: userId,
        status_id: statusFilter, sort: "updated_on:desc,id:desc",
      }, signal);
    },
    async issue(id, signal) {
      const result = await request(`/issues/${id}.json?include=allowed_statuses`, { signal });
      if (!result.issue?.status?.id) throw new Error("Redmine не вернул данные задачи.");
      return result.issue;
    },
    update(id, statusId) {
      return request(`/issues/${id}.json`, { method: "PUT", data: { issue: { status_id: statusId } } });
    },
  };
}
