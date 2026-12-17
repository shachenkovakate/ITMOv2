import { describe, it, expect, vi } from "vitest";
import {
  render,
  screen,
  waitFor,
  fireEvent,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ItemForm } from "../src/components/ItemForm";
import { LinkForm } from "../src/components/LinkForm";
import { seed } from "../shared/seed";
import { blankItem } from "../shared/model";
const setup = (onSave = vi.fn().mockResolvedValue(undefined)) => {
  const onClose = vi.fn(),
    user = userEvent.setup();
  render(
    <ItemForm
      item={blankItem("note")}
      characters={seed.items.filter((i) => i.kind === "character")}
      onSave={onSave}
      onClose={onClose}
      isNew
    />,
  );
  return { user, onSave, onClose };
};
describe("card form", () => {
  it("opens labelled form, rejects empty and whitespace title without a request", async () => {
    const x = setup();
    await x.user.click(
      screen.getByRole("button", { name: "Сохранить карточку" }),
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Добавь название");
    await x.user.type(screen.getByLabelText("Название *"), "   ");
    await x.user.click(
      screen.getByRole("button", { name: "Сохранить карточку" }),
    );
    expect(x.onSave).not.toHaveBeenCalled();
  });
  it("sends exact typed text and closes only after success", async () => {
    const x = setup();
    await x.user.type(
      screen.getByLabelText("Название *"),
      "Кто отправил письмо?",
    );
    await x.user.type(
      screen.getByLabelText("Текст карточки"),
      "  Почерк Анны?\nВторая строка.",
    );
    await x.user.click(
      screen.getByRole("button", { name: "Сохранить карточку" }),
    );
    expect(x.onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Кто отправил письмо?",
        text: "  Почерк Анны?\nВторая строка.",
      }),
      expect.any(String),
    );
    expect(x.onClose).toHaveBeenCalledOnce();
  });
  it("blocks double click, Enter and repeated submit while waiting", async () => {
    let resolve!: () => void;
    const onSave = vi.fn(
        () =>
          new Promise<void>((r) => {
            resolve = r;
          }),
      ),
      x = setup(onSave);
    await x.user.type(screen.getByLabelText("Название *"), "Одна заметка");
    await x.user.dblClick(
      screen.getByRole("button", { name: "Сохранить карточку" }),
    );
    await x.user.keyboard("{Enter}");
    fireEvent.submit(
      screen.getByRole("button", { name: "Сохраняем…" }).closest("form")!,
    );
    expect(onSave).toHaveBeenCalledOnce();
    expect(screen.getByRole("status")).toHaveTextContent("Сохраняем карточку");
    expect(screen.getByLabelText("Название *")).toBeDisabled();
    await x.user.keyboard("{Escape}");
    expect(x.onClose).not.toHaveBeenCalled();
    resolve();
    await waitFor(() => expect(x.onClose).toHaveBeenCalledOnce());
  });
  it("preserves exact input after server failure and retries the same operation", async () => {
    const onSave = vi
        .fn()
        .mockRejectedValueOnce(Error("Сервис недоступен"))
        .mockResolvedValue(undefined),
      x = setup(onSave);
    await x.user.type(screen.getByLabelText("Название *"), "  Вопрос  ");
    await x.user.type(
      screen.getByLabelText("Текст карточки"),
      "Не потерять\nэту строку",
    );
    await x.user.click(
      screen.getByRole("button", { name: "Сохранить карточку" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Сервис недоступен",
    );
    expect(screen.getByLabelText("Название *")).toHaveValue("  Вопрос  ");
    expect(screen.getByLabelText("Текст карточки")).toHaveValue(
      "Не потерять\nэту строку",
    );
    await x.user.click(
      screen.getByRole("button", { name: "Повторить сохранение" }),
    );
    expect(onSave.mock.calls[0][1]).toBe(onSave.mock.calls[1][1]);
    expect(x.onClose).toHaveBeenCalledOnce();
  });
  it("edited retry gets a new operation key", async () => {
    const onSave = vi
        .fn()
        .mockRejectedValueOnce(Error("Ошибка"))
        .mockResolvedValue(undefined),
      x = setup(onSave);
    await x.user.type(screen.getByLabelText("Название *"), "Версия");
    await x.user.click(
      screen.getByRole("button", { name: "Сохранить карточку" }),
    );
    await screen.findByRole("alert");
    await x.user.type(screen.getByLabelText("Название *"), " 2");
    await x.user.click(
      screen.getByRole("button", { name: "Сохранить карточку" }),
    );
    expect(onSave.mock.calls[0][1]).not.toBe(onSave.mock.calls[1][1]);
  });
  it("Escape and Cancel close idle dialog", async () => {
    const x = setup();
    await x.user.keyboard("{Escape}");
    expect(x.onClose).toHaveBeenCalledOnce();
    await x.user.click(screen.getByRole("button", { name: "Отмена" }));
    expect(x.onClose).toHaveBeenCalledTimes(2);
  });
  it("scene requires location and participant", async () => {
    const onSave = vi.fn(),
      user = userEvent.setup();
    render(
      <ItemForm
        item={{ ...blankItem("scene"), title: "Ночной поезд" }}
        characters={seed.items.filter((i) => i.kind === "character")}
        onSave={onSave}
        onClose={() => {}}
        isNew
      />,
    );
    await user.click(
      screen.getByRole("button", { name: "Сохранить карточку" }),
    );
    expect(screen.getByRole("alert")).toHaveTextContent("место и участник");
    await user.type(screen.getByLabelText("Место *"), "Вокзал");
    await user.click(screen.getByRole("checkbox", { name: "Мира Волкова" }));
    await user.click(
      screen.getByRole("button", { name: "Сохранить карточку" }),
    );
    expect(onSave).toHaveBeenCalledOnce();
  });
});
describe("connections", () => {
  it("rejects self-link and preserves entered label", async () => {
    const onSave = vi.fn(),
      user = userEvent.setup();
    render(
      <LinkForm
        items={seed.items}
        source="mira"
        target="mira"
        onSave={onSave}
        onClose={() => {}}
      />,
    );
    await user.type(screen.getByLabelText("Подпись нити"), "Тайна");
    await user.click(screen.getByRole("button", { name: "Создать связь" }));
    expect(screen.getByRole("alert")).toHaveTextContent("две разные");
    expect(screen.getByLabelText("Подпись нити")).toHaveValue("Тайна");
    expect(onSave).not.toHaveBeenCalled();
  });
  it("cause cannot connect a note or character", async () => {
    const user = userEvent.setup();
    render(
      <LinkForm
        items={seed.items}
        source="mira"
        target="letter"
        onSave={vi.fn()}
        onClose={() => {}}
      />,
    );
    await user.selectOptions(screen.getByLabelText("Смысл связи"), "cause");
    await user.click(screen.getByRole("button", { name: "Создать связь" }));
    expect(screen.getByRole("alert")).toHaveTextContent("две сцены");
  });
  it("association between notes and scenes is saved", async () => {
    const onSave = vi.fn().mockResolvedValue(undefined),
      onClose = vi.fn(),
      user = userEvent.setup();
    render(
      <LinkForm
        items={seed.items}
        source="handwriting"
        target="letter"
        onSave={onSave}
        onClose={onClose}
      />,
    );
    await user.type(screen.getByLabelText("Подпись нити"), "Чей почерк?");
    await user.click(screen.getByRole("button", { name: "Создать связь" }));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        source: "handwriting",
        target: "letter",
        kind: "association",
        label: "Чей почерк?",
      }),
      expect.any(String),
    );
    expect(onClose).toHaveBeenCalledOnce();
  });
});
