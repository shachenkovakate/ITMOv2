import axe from "axe-core";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "../src/App";
import realResponse from "./fixtures/real-api.json";
import { detectIssues, SnapshotSchema, type Board } from "../shared/model";
// Only the graph renderer is isolated in jsdom; real graph drag/zoom is checked in the browser.
vi.mock("../src/components/StoryBoard", () => ({
  StoryBoard: ({
    board,
    onSelect,
  }: {
    board: Board;
    onSelect: (id: string) => void;
  }) => (
    <div aria-label="Доска">
      {board.items.map((i) => (
        <button key={i.id} onClick={() => onSelect(i.id)}>
          {i.title}
        </button>
      ))}
    </div>
  ),
}));
const reply = (body: unknown, status = 200) => ({
  ok: status < 300,
  status,
  json: async () => body,
});
function installApi() {
  let state = structuredClone(realResponse);
  const fetch = vi.fn(async (_url: unknown, options?: RequestInit) => {
    if (options?.method === "PUT") {
      const input = JSON.parse(String(options.body));
      state = {
        ...state,
        revision: state.revision + 1,
        board: input.board,
        issues: detectIssues(input.board),
      };
    }
    return reply(state);
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}
afterEach(() => {
  vi.unstubAllGlobals();
});
describe("full client scenarios with real API-shaped responses", () => {
  it("real response fixture matches the shared contract", () =>
    expect(SnapshotSchema.safeParse(realResponse).success).toBe(true));
  it("create note from action to visible saved card", async () => {
    const fetch = installApi(),
      user = userEvent.setup();
    render(<App />);
    await screen.findByRole("button", { name: "Заметка" });
    await user.click(screen.getByRole("button", { name: "Заметка" }));
    await user.type(screen.getByLabelText("Название *"), "След от сургуча");
    await user.type(
      screen.getByLabelText("Текст карточки"),
      "Тот же знак на письме и на двери.",
    );
    await user.click(
      screen.getByRole("button", { name: "Сохранить карточку" }),
    );
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(
      screen.getByRole("button", { name: "След от сургуча" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "След от сургуча" }),
    ).toBeInTheDocument();
    expect(
      fetch.mock.calls.filter(([, o]) => o?.method === "PUT"),
    ).toHaveLength(1);
  });
  it("correct scene and see only the remaining contradiction", async () => {
    installApi();
    const user = userEvent.setup();
    render(<App />);
    await user.click(
      await screen.findByRole("button", { name: "Несостыковки 2" }),
    );
    expect(
      screen.getByRole("heading", {
        name: "Мира Волкова: два места одновременно",
      }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Последний поезд" }));
    await user.click(screen.getByRole("button", { name: "Редактировать" }));
    const time = screen.getByLabelText("Время *");
    await user.clear(time);
    await user.type(time, "22:00");
    await user.click(
      screen.getByRole("button", { name: "Сохранить карточку" }),
    );
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(
      screen.queryByRole("heading", {
        name: "Мира Волкова: два места одновременно",
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Следствие раньше причины" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Несостыковки 1" }),
    ).toBeInTheDocument();
  });
  it("empty API project provides a useful first action", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        reply({
          revision: 0,
          board: { title: "Новая история", items: [], links: [] },
          issues: [],
        }),
      ),
    );
    render(<App />);
    expect(
      await screen.findByRole("heading", {
        name: "Пока здесь только возможности",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Добавить первую заметку" }),
    ).toBeEnabled();
  });
  it("loading stays visible until response arrives", async () => {
    let resolve!: (v: unknown) => void;
    vi.stubGlobal(
      "fetch",
      vi.fn(
        () =>
          new Promise((r) => {
            resolve = r;
          }),
      ),
    );
    render(<App />);
    expect(screen.getByRole("status")).toHaveTextContent("Загружаем карточки");
    resolve(reply(realResponse));
    expect(
      await screen.findByRole("heading", { name: "Доска истории" }),
    ).toBeInTheDocument();
  });
  it("failed load can retry successfully", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockRejectedValueOnce(new TypeError("offline"))
        .mockResolvedValue(reply(realResponse)),
    );
    const user = userEvent.setup();
    render(<App />);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "связаться с сервисом",
    );
    await user.click(
      screen.getByRole("button", { name: "Повторить загрузку" }),
    );
    expect(
      await screen.findByRole("heading", { name: "Доска истории" }),
    ).toBeInTheDocument();
  });
  it("invalid/empty server response cannot masquerade as an empty project", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reply({})));
    render(<App />);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "неполные данные",
    );
    expect(
      screen.queryByText("Пока здесь только возможности"),
    ).not.toBeInTheDocument();
  });
  it("server conflict preserves draft in the dialog", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(reply(realResponse))
        .mockResolvedValue(
          reply({ error: "Проект изменился в другой вкладке." }, 409),
        ),
    );
    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByRole("button", { name: "Заметка" }));
    await user.type(screen.getByLabelText("Название *"), "Не терять  ");
    await user.click(
      screen.getByRole("button", { name: "Сохранить карточку" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "другой вкладке",
    );
    expect(screen.getByLabelText("Название *")).toHaveValue("Не терять  ");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
  it("search changes the visible list and reports no matches", async () => {
    installApi();
    const user = userEvent.setup();
    render(<App />);
    await user.click(
      await screen.findByRole("button", { name: "Все карточки 10" }),
    );
    await user.type(
      screen.getByRole("textbox", { name: "Найти карточку" }),
      "несуществующая улика",
    );
    expect(
      screen.getByRole("heading", { name: "Карточки не найдены" }),
    ).toBeInTheDocument();
  });
});

it("returns keyboard focus to the opener after Escape", async () => {
  installApi();
  const user = userEvent.setup();
  render(<App />);
  const opener = await screen.findByRole("button", { name: "Заметка" });
  await user.click(opener);
  expect(screen.getByLabelText("Название *")).toHaveFocus();
  await user.keyboard("{Escape}");
  await waitFor(() => expect(opener).toHaveFocus());
});

it("list and edit dialog have no detectable structural accessibility violations", async () => {
  installApi();
  const user = userEvent.setup();
  const { container } = render(<App />);
  await user.click(
    await screen.findByRole("button", { name: "Все карточки 10" }),
  );
  const options = { rules: { "color-contrast": { enabled: false } } };
  expect((await axe.run(container, options)).violations).toEqual([]);
  await user.click(screen.getByRole("button", { name: "Заметка" }));
  expect(
    (await axe.run(screen.getByRole("dialog"), options)).violations,
  ).toEqual([]);
});
