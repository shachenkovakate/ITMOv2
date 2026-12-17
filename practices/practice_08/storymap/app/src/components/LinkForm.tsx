import { useRef, useState } from "react";
import type { Item, Link } from "../../shared/model";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "./ui/dialog";
export function LinkForm({
  items,
  source = "",
  target = "",
  onSave,
  onClose,
}: {
  items: Item[];
  source?: string;
  target?: string;
  onSave: (link: Link, key: string) => Promise<void>;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<Link>({
      id: crypto.randomUUID(),
      source: source || items[0]?.id || "",
      target: target || items[1]?.id || "",
      kind: "association",
      label: "",
    }),
    [error, setError] = useState(""),
    [pending, setPending] = useState(false);
  const lock = useRef(false),
    operation = useRef({ data: "", key: "" });
  const update = (key: keyof Link, value: string) => {
    setDraft((s) => ({ ...s, [key]: value }));
    setError("");
  };
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (lock.current) return;
    if (!draft.source || !draft.target || draft.source === draft.target) {
      setError("Выбери две разные карточки.");
      return;
    }
    if (
      draft.kind === "cause" &&
      [draft.source, draft.target].some(
        (id) => items.find((i) => i.id === id)?.kind !== "scene",
      )
    ) {
      setError(
        "Причина связывает две сцены. Для заметок и персонажей выбери ассоциацию.",
      );
      return;
    }
    const data = JSON.stringify(draft);
    if (operation.current.data !== data)
      operation.current = { data, key: crypto.randomUUID() };
    lock.current = true;
    setPending(true);
    try {
      await onSave(draft, operation.current.key);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось сохранить связь.");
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
      <DialogContent className="edit-dialog">
        <DialogHeader>
          <DialogTitle>Протянуть нить</DialogTitle>
          <DialogDescription>
            Причина задаёт порядок событий. Ассоциация соединяет мысли и улики.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit}>
          <fieldset disabled={pending}>
            <Label htmlFor="link-source">От карточки</Label>
            <select
              id="link-source"
              value={draft.source}
              onChange={(e) => update("source", e.target.value)}
            >
              {items.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.title}
                </option>
              ))}
            </select>
            <Label htmlFor="link-target">К карточке</Label>
            <select
              id="link-target"
              value={draft.target}
              onChange={(e) => update("target", e.target.value)}
            >
              {items.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.title}
                </option>
              ))}
            </select>
            <Label htmlFor="link-kind">Смысл связи</Label>
            <select
              id="link-kind"
              value={draft.kind}
              onChange={(e) => update("kind", e.target.value)}
            >
              <option value="association">Ассоциация / гипотеза</option>
              <option value="cause">Причина → следствие</option>
            </select>
            <Label htmlFor="link-label">Подпись нити</Label>
            <Input
              id="link-label"
              value={draft.label}
              maxLength={80}
              onChange={(e) => update("label", e.target.value)}
              placeholder="Например, знает её тайну"
            />
          </fieldset>
          {error && (
            <p role="alert" className="form-error">
              {error}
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
            <Button disabled={pending}>
              {pending ? "Связываем…" : "Создать связь"}
            </Button>
          </footer>
        </form>
      </DialogContent>
    </Dialog>
  );
}
