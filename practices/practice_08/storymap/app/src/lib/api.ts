import { SnapshotSchema, type Board, type Snapshot } from "../../shared/model";
async function request(method: string, body?: unknown): Promise<Snapshot> {
  const controller = new AbortController(),
    timer = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch("/api/board", {
      method,
      headers: { "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
      cache: "no-store",
    });
    let value;
    try {
      value = await response.json();
    } catch {
      throw new Error("Сервис вернул непонятный ответ. Попробуй ещё раз.");
    }
    if (!response.ok)
      throw new Error(
        typeof value?.error === "string"
          ? value.error
          : "Не удалось сохранить. Попробуй ещё раз.",
      );
    const parsed = SnapshotSchema.safeParse(value);
    if (!parsed.success)
      throw new Error("Сервис вернул неполные данные. Текст формы сохранён.");
    return parsed.data;
  } catch (e) {
    if (e instanceof Error && e.name === "AbortError")
      throw new Error("Сервис не ответил вовремя. Повтори попытку.");
    if (e instanceof TypeError)
      throw new Error(
        "Не удалось связаться с сервисом. Проверь подключение и повтори.",
      );
    throw e;
  } finally {
    clearTimeout(timer);
  }
}
export const api = {
  load: () => request("GET"),
  save: (board: Board, baseRevision: number, operationId: string) =>
    request("PUT", { board, baseRevision, operationId }),
};
