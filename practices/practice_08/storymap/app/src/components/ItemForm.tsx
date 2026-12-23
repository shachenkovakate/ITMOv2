import { useRef, useState } from "react";
import type { Item } from "../../shared/model";
import { ItemSchema } from "../../shared/model";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Textarea } from "./ui/textarea";
import { Label } from "./ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "./ui/dialog";
export const kindNames = {
  scene: "Сцена",
  note: "Заметка",
  character: "Персонаж",
};
export function ItemForm({
  item,
  characters,
  onSave,
  onClose,
  isNew,
}: {
  item: Item;
  characters: Item[];
  onSave: (item: Item, key: string) => Promise<void>;
  onClose: () => void;
  isNew: boolean;
}) {
  const [draft, setDraft] = useState({ ...item }),
    [error, setError] = useState(""),
    [pending, setPending] = useState(false);
  const lock = useRef(false),
    operation = useRef({ data: "", key: "" });
  const update = <K extends keyof Item>(key: K, value: Item[K]) => {
    setDraft((s) => ({ ...s, [key]: value }));
    setError("");
  };
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (lock.current) return;
    const parsed = ItemSchema.safeParse(draft);
    if (!parsed.success) {
      setError(
        !draft.title.trim()
          ? "Добавь название — так карточку будет легче найти."
          : parsed.error.issues[0]?.message || "Проверь поля.",
      );
      return;
    }
    const serialized = JSON.stringify(draft);
    if (operation.current.data !== serialized)
      operation.current = { data: serialized, key: crypto.randomUUID() };
    lock.current = true;
    setPending(true);
    setError("");
    try {
      await onSave(draft, operation.current.key);
      onClose();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Не удалось сохранить. Попробуй ещё раз.",
      );
    } finally {
      lock.current = false;
      setPending(false);
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !lock.current) onClose();
      }}
    >
      <DialogContent
        className="edit-dialog"
        onEscapeKeyDown={(e) => {
          if (lock.current) e.preventDefault();
        }}
        onPointerDownOutside={(e) => {
          if (lock.current) e.preventDefault();
        }}
      >
        <DialogHeader>
          <DialogTitle>
            {isNew ? "Новая карточка" : "Редактировать карточку"} ·{" "}
            {kindNames[item.kind].toLowerCase()}
          </DialogTitle>
          <DialogDescription>
            {item.kind === "note"
              ? "Мысль, вопрос или улика. Ей не обязательно быть доказанным фактом."
              : item.kind === "scene"
                ? "Что происходит, где и когда — опорные точки твоей истории."
                : "Кто этот человек, чего хочет и о чём молчит?"}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate aria-busy={pending}>
          <fieldset disabled={pending}>
            <Label htmlFor="item-title">Название *</Label>
            <Input
              autoFocus
              id="item-title"
              value={draft.title}
              maxLength={80}
              onChange={(e) => update("title", e.target.value)}
              aria-invalid={!!error && !draft.title.trim()}
              placeholder={
                item.kind === "note"
                  ? "А если письмо написала не Анна?"
                  : item.kind === "scene"
                    ? "Последний поезд"
                    : "Имя персонажа"
              }
            />
            <Label htmlFor="item-text">
              {item.kind === "character"
                ? "Характер и мотивы"
                : "Текст карточки"}
            </Label>
            <Textarea
              id="item-text"
              value={draft.text}
              maxLength={5000}
              onChange={(e) => update("text", e.target.value)}
              rows={4}
              placeholder="Сохрани то, что не хочется потерять…"
            />
            {item.kind === "scene" && (
              <>
                <div className="form-grid">
                  <div>
                    <Label htmlFor="item-day">День истории *</Label>
                    <Input
                      id="item-day"
                      type="number"
                      min="1"
                      max="9999"
                      value={draft.day}
                      onChange={(e) => update("day", Number(e.target.value))}
                    />
                  </div>
                  <div>
                    <Label htmlFor="item-time">Время *</Label>
                    <Input
                      id="item-time"
                      type="time"
                      value={draft.time}
                      onChange={(e) => update("time", e.target.value)}
                    />
                  </div>
                  <div>
                    <Label htmlFor="item-duration">Минут *</Label>
                    <Input
                      id="item-duration"
                      type="number"
                      min="1"
                      max="1440"
                      value={draft.duration}
                      onChange={(e) =>
                        update("duration", Number(e.target.value))
                      }
                    />
                  </div>
                </div>
                <Label htmlFor="item-location">Место *</Label>
                <Input
                  id="item-location"
                  value={draft.location}
                  maxLength={100}
                  onChange={(e) => update("location", e.target.value)}
                />
                <fieldset className="cast-field">
                  <legend>Участники *</legend>
                  {characters.length ? (
                    characters.map((c) => (
                      <label key={c.id}>
                        <input
                          type="checkbox"
                          checked={draft.cast.includes(c.id)}
                          onChange={(e) =>
                            update(
                              "cast",
                              e.target.checked
                                ? [...draft.cast, c.id]
                                : draft.cast.filter((id) => id !== c.id),
                            )
                          }
                        />
                        {c.title}
                      </label>
                    ))
                  ) : (
                    <p>Сначала добавь персонажа на доску.</p>
                  )}
                </fieldset>
              </>
            )}
            <fieldset className="color-field">
              <legend>Цвет бумаги</legend>
              {(["cream", "yellow", "sage", "rose"] as const).map(
                (color, index) => (
                  <label key={color} className={"color-swatch " + color}>
                    <input
                      type="radio"
                      name="color"
                      value={color}
                      checked={draft.color === color}
                      onChange={() => update("color", color)}
                    />
                    {["Молочный", "Жёлтый", "Зелёный", "Розовый"][index]}
                  </label>
                ),
              )}
            </fieldset>
          </fieldset>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          {pending && (
            <p className="saving" role="status">
              Сохраняем карточку…
            </p>
          )}
          <footer className="form-actions">
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={onClose}
            >
              Отмена
            </Button>
            <Button type="submit" disabled={pending}>
              {pending
                ? "Сохраняем…"
                : error
                  ? "Повторить сохранение"
                  : "Сохранить карточку"}
            </Button>
          </footer>
        </form>
      </DialogContent>
    </Dialog>
  );
}
