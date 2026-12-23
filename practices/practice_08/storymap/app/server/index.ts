import { createServer } from "node:http";
import { mkdirSync, existsSync, readFileSync } from "node:fs";
import { resolve, dirname, extname, sep } from "node:path";
import { Store, ApiError } from "./store";
const port = Number(process.env.PORT || 8091),
  dbPath = resolve(process.env.BOARD_DB || "data/board.sqlite");
mkdirSync(dirname(dbPath), { recursive: true });
const store = new Store(
    dbPath,
    process.env.EMPTY_BOARD === "1"
      ? { title: "Новая история", items: [], links: [] }
      : undefined,
  ),
  root = resolve("dist");
const mime: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
};
const server = createServer(async (req, res) => {
  const send = (status: number, data: unknown) => {
    res.writeHead(status, {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    });
    res.end(JSON.stringify(data));
  };
  try {
    const url = new URL(req.url || "/", `http://127.0.0.1:${port}`);
    if (url.pathname === "/api/board" && req.method === "GET") {
      send(200, store.snapshot());
      return;
    }
    if (url.pathname === "/api/board" && req.method === "PUT") {
      if (
        req.headers.origin &&
        ![
          "http://127.0.0.1:8092",
          "http://localhost:8092",
          `http://127.0.0.1:${port}`,
          `http://localhost:${port}`,
        ].includes(req.headers.origin)
      )
        throw new ApiError(403, "Недопустимый источник запроса.");
      if (!req.headers["content-type"]?.startsWith("application/json"))
        throw new ApiError(415, "Нужен JSON.");
      let raw = "";
      for await (const chunk of req) {
        raw += chunk;
        if (Buffer.byteLength(raw) > 2_000_000)
          throw new ApiError(413, "Проект слишком большой.");
      }
      let body;
      try {
        body = JSON.parse(raw);
      } catch {
        throw new ApiError(400, "Некорректный JSON.");
      }
      if (process.env.TEST_DELAY_MS)
        await new Promise((r) =>
          setTimeout(r, Number(process.env.TEST_DELAY_MS)),
        );
      if (process.env.TEST_FAIL === "1")
        throw new ApiError(503, "Проверочный сервер временно недоступен.");
      send(200, store.mutate(body));
      return;
    }
    if (url.pathname.startsWith("/api/")) {
      send(404, { error: "Неизвестный API-маршрут." });
      return;
    }
    if (req.method !== "GET") {
      send(405, { error: "Метод не поддерживается." });
      return;
    }
    const path = resolve(
      root,
      "." +
        decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname),
    );
    if (!path.startsWith(root + sep) || !existsSync(path)) {
      send(404, { error: "Страница не найдена. Сначала npm run build." });
      return;
    }
    res.writeHead(200, {
      "Content-Type": mime[extname(path)] || "application/octet-stream",
      "Cache-Control": "no-cache",
      "X-Content-Type-Options": "nosniff",
    });
    res.end(readFileSync(path));
  } catch (e) {
    send(e instanceof ApiError ? e.status : 500, {
      error:
        e instanceof ApiError
          ? e.message
          : "Не удалось сохранить проект. Попробуй ещё раз.",
    });
  }
});
server.listen(port, "127.0.0.1", () =>
  console.log(`Нить: http://127.0.0.1:${port}`),
);
for (const signal of ["SIGINT", "SIGTERM"] as const)
  process.on(signal, () =>
    server.close(() => {
      store.close();
      process.exit(0);
    }),
  );
