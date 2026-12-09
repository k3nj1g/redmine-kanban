import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { normalizeServer } from "./public/redmine.js";

const browserHost = "127.0.0.1";
const bindAddress = process.env.KANBAN_BIND_ADDRESS ?? browserHost;
const port = Number(process.env.PORT ?? 8080);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT должен быть целым числом от 1 до 65535.");
}

const redmine = process.env.REDMINE_URL ? normalizeServer(process.env.REDMINE_URL) : "";
const configuredKey = process.env.REDMINE_API_KEY?.trim() ?? "";
const defaultProject = process.env.REDMINE_DEFAULT_PROJECT?.trim() ?? "";
if (configuredKey && !redmine) {
  throw new Error("Для REDMINE_API_KEY укажите REDMINE_URL.");
}

const localUrl = new URL(`http://${browserHost}:${port}`);
const authority = localUrl.host;
const origin = localUrl.origin;
const routes = new Map([
  ["/", ["index.html", "text/html"]],
  ["/index.html", ["index.html", "text/html"]],
  ["/favicon.svg", ["favicon.svg", "image/svg+xml"]],
  ["/app.js", ["app.js", "text/javascript"]],
  ["/redmine.js", ["redmine.js", "text/javascript"]],
  ["/style.css", ["style.css", "text/css"]],
]);
const readPaths = new Set(["/users/current.json", "/projects.json", "/issue_statuses.json", "/issues.json"]);

function escapeAttribute(value) {
  return value.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");
}

const boardAttributes = [
  redmine && `data-redmine-url="${escapeAttribute(redmine)}"`,
  configuredKey && 'data-redmine-auto-connect="true"',
  defaultProject && `data-redmine-default-project="${escapeAttribute(defaultProject)}"`,
].filter(Boolean).join(" ");

function send(response, status, body, type = "application/json") {
  response.writeHead(status, {
    "Content-Type": `${type}; charset=utf-8`,
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  response.end(body);
}

function fail(response, status, message) {
  return send(response, status, JSON.stringify({ errors: [message] }));
}

async function parseStatus(request) {
  const maxBytes = 4096;
  const length = Number(request.headers["content-length"]);
  if (!Number.isSafeInteger(length) || length < 1 || length > maxBytes) return null;
  if (!/^application\/json(?:;|$)/i.test(request.headers["content-type"] ?? "")) return null;
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  try {
    const status = JSON.parse(Buffer.concat(chunks).toString("utf8"))?.issue?.status_id;
    return Number.isSafeInteger(status) && status > 0 ? status : null;
  } catch {
    return null;
  }
}

async function proxy(request, response, url) {
  if (!redmine) return fail(response, 404, "Укажите REDMINE_URL при запуске.");
  // The proxy accepts requests from its own page and targets a single configured server.
  if ((request.headers.origin && request.headers.origin !== origin) ||
      (request.headers["sec-fetch-site"] && request.headers["sec-fetch-site"] !== "same-origin")) {
    return fail(response, 403, "Вызовите API с локальной доски.");
  }
  const route = url.pathname.slice("/redmine-api".length);
  const issuePath = /^\/issues\/[1-9]\d*\.json$/.test(route);
  const method = request.method;
  if (!((method === "GET" && (readPaths.has(route) || issuePath)) || (method === "PUT" && issuePath))) {
    return fail(response, 404, "Маршрут Redmine API недоступен.");
  }
  const key = configuredKey || request.headers["x-redmine-api-key"];
  if (typeof key !== "string" || !key.trim()) return fail(response, 401, "Укажите API-ключ Redmine.");

  const headers = { Accept: "application/json", "X-Redmine-API-Key": key };
  let body;
  if (method === "PUT") {
    if (request.headers.origin !== origin) return fail(response, 403, "Изменяйте статус с локальной доски.");
    const status = await parseStatus(request);
    if (!status) return fail(response, 400, "Укажите корректный статус задачи.");
    headers["Content-Type"] = "application/json";
    body = JSON.stringify({ issue: { status_id: status } });
  }
  const timeout = AbortSignal.timeout(15000);
  try {
    const upstream = await fetch(redmine + route + (method === "GET" ? url.search : ""), {
      method, headers, body, signal: timeout, redirect: "error",
    });
    if (upstream.status === 204 || (method === "PUT" && upstream.ok)) {
      await upstream.body?.cancel();
      response.writeHead(204, { "Cache-Control": "no-store" }).end();
      return;
    }
    const result = await upstream.text();
    try {
      JSON.parse(result);
    } catch {
      return fail(response, upstream.ok ? 502 : upstream.status, "Redmine вернул ответ без JSON. Проверьте адрес и настройки REST API.");
    }
    return send(response, upstream.status, result);
  } catch {
    return fail(response, 502, timeout.aborted
      ? "Redmine не ответил за 15 секунд."
      : "Локальный сервер не получил ответ от Redmine. Проверьте адрес, сеть и TLS.");
  }
}

const server = createServer(async (request, response) => {
  if (request.headers.host !== authority) return fail(response, 403, "Откройте доску по адресу " + origin);
  try {
    const url = new URL(request.url, origin);
    if (url.origin !== origin) return fail(response, 400, "Неверный адрес запроса.");
    if (url.pathname.startsWith("/redmine-api/")) return await proxy(request, response, url);
    const asset = routes.get(url.pathname);
    if (request.method !== "GET" || !asset) return fail(response, 404, "Страница не найдена.");
    const [filename, type] = asset;
    let content = await readFile(new URL(`./public/${filename}`, import.meta.url), "utf8");
    if (boardAttributes && filename === "index.html") {
      content = content.replace("<body>", () => `<body ${boardAttributes}>`);
    }
    return send(response, 200, content, type);
  } catch {
    return fail(response, 500, "Ошибка локального сервера.");
  }
});

server.listen(port, bindAddress, () => {
  console.log(`Канбан: ${origin}`);
  if (redmine) console.log(`Redmine: ${redmine}`);
});
