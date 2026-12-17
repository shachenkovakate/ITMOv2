import { useCallback, useEffect, useRef, useState } from "react";
import {
  BookOpen,
  StickyNote,
  Clapperboard,
  UserRound,
  Link2,
  Search,
  Download,
  TriangleAlert,
  Check,
  Plus,
  X,
  PenLine,
  Trash2,
  RefreshCw,
  LayoutGrid,
  List,
  Network,
} from "lucide-react";
import type { Connection } from "@xyflow/react";
import {
  blankItem,
  type Board,
  type Item,
  type Link,
  type Snapshot,
} from "../shared/model";
import { api } from "./lib/api";
import { Button } from "./components/ui/button";
import { Input } from "./components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "./components/ui/dialog";
import { ItemForm, kindNames } from "./components/ItemForm";
import { LinkForm } from "./components/LinkForm";
import { StoryBoard } from "./components/StoryBoard";
export default function App() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null),
    [loadError, setLoadError] = useState(""),
    [busy, setBusy] = useState(false),
    [selected, setSelected] = useState<string | null>(null),
    [form, setForm] = useState<{ item: Item; isNew: boolean } | null>(null),
    [linkForm, setLinkForm] = useState<{
      source?: string;
      target?: string;
    } | null>(null),
    [confirm, setConfirm] = useState<Item | null>(null),
    [deleteError, setDeleteError] = useState(""),
    [view, setView] = useState<"board" | "issues" | "list">(() =>
      window.innerWidth < 560 ? "list" : "board",
    ),
    [filter, setFilter] = useState("all"),
    [query, setQuery] = useState(""),
    [status, setStatus] = useState(""),
    [actionError, setActionError] = useState("");
  const latest = useRef<Snapshot | null>(null),
    lock = useRef(false),
    retry = useRef<null | (() => void)>(null);
  const install = (data: Snapshot) => {
    latest.current = data;
    setSnapshot(data);
  };
  const load = useCallback(async () => {
    setLoadError("");
    try {
      install(await api.load());
    } catch (e) {
      setLoadError(
        e instanceof Error ? e.message : "Не удалось открыть доску.",
      );
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  const commit = useCallback(
    async (board: Board, operationId: string = crypto.randomUUID()) => {
      if (lock.current)
        throw new Error("Дождись завершения предыдущего сохранения.");
      const base = latest.current;
      if (!base) throw new Error("Доска ещё не загружена.");
      lock.current = true;
      setBusy(true);
      setActionError("");
      try {
        const next = await api.save(board, base.revision, operationId);
        install(next);
        setStatus("Изменения сохранены");
        retry.current = null;
      } finally {
        lock.current = false;
        setBusy(false);
      }
    },
    [],
  );
  const backgroundSave = useCallback(
    (board: Board) => {
      const key = crypto.randomUUID();
      const run = () => {
        void commit(board, key).catch((e) => {
          setActionError(
            e instanceof Error ? e.message : "Не удалось сохранить.",
          );
          retry.current = run;
          setSnapshot((s) => (s ? { ...s, board: { ...s.board } } : s));
        });
      };
      run();
    },
    [commit],
  );
  const move = useCallback(
    (id: string, x: number, y: number) => {
      const current = latest.current;
      if (lock.current || !current) return;
      const item = current.board.items.find((i) => i.id === id);
      if (!item || (Math.abs(item.x - x) < 0.1 && Math.abs(item.y - y) < 0.1))
        return;
      backgroundSave({
        ...current.board,
        items: current.board.items.map((i) =>
          i.id === id ? { ...i, x, y } : i,
        ),
      });
    },
    [backgroundSave],
  );
  const add = (kind: Item["kind"]) => {
    const current = latest.current;
    if (!current) return;
    const n = current.board.items.length;
    setForm({
      item: blankItem(kind, 200 + (n % 4) * 120, 180 + Math.floor(n / 4) * 100),
      isNew: true,
    });
  };
  async function saveItem(item: Item, key: string) {
    const current = latest.current!;
    await commit(
      {
        ...current.board,
        items: current.board.items.some((i) => i.id === item.id)
          ? current.board.items.map((i) => (i.id === item.id ? item : i))
          : [...current.board.items, item],
      },
      key,
    );
    setSelected(item.id);
  }
  async function saveLink(link: Link, key: string) {
    const current = latest.current!;
    if (
      current.board.links.some(
        (e) =>
          e.source === link.source &&
          e.target === link.target &&
          e.kind === link.kind,
      )
    )
      throw new Error("Такая нить уже есть.");
    await commit(
      { ...current.board, links: [...current.board.links, link] },
      key,
    );
  }
  async function removeItem() {
    if (!confirm || !latest.current) return;
    const board = latest.current.board;
    if (board.items.some((i) => i.cast.includes(confirm.id))) {
      setDeleteError(
        "Персонаж участвует в сценах. Сначала измени их участников.",
      );
      return;
    }
    try {
      await commit({
        ...board,
        items: board.items.filter((i) => i.id !== confirm.id),
        links: board.links.filter(
          (e) => e.source !== confirm.id && e.target !== confirm.id,
        ),
      });
      setSelected(null);
      setConfirm(null);
    } catch (e) {
      setDeleteError(e instanceof Error ? e.message : "Не удалось удалить.");
    }
  }
  function exportBoard() {
    if (!snapshot) return;
    const blob = new Blob(
        [JSON.stringify({ format: "nit-board-v1", ...snapshot }, null, 2)],
        { type: "application/json" },
      ),
      url = URL.createObjectURL(blob),
      a = document.createElement("a");
    a.href = url;
    a.download = "nit-story.json";
    a.click();
    URL.revokeObjectURL(url);
    setStatus("Проект экспортирован");
  }
  if (!snapshot)
    return (
      <main className="startup">
        <div className="brand startup-brand">
          нить<span>.</span>
        </div>
        {loadError ? (
          <>
            <h1>Не удалось открыть историю</h1>
            <p role="alert">{loadError}</p>
            <Button onClick={load}>Повторить загрузку</Button>
          </>
        ) : (
          <>
            <h1>Собираем твою историю…</h1>
            <p role="status">Загружаем карточки и нити.</p>
          </>
        )}
      </main>
    );
  const { board, issues } = snapshot,
    item = board.items.find((i) => i.id === selected),
    characters = board.items.filter((i) => i.kind === "character"),
    visible = board.items.filter(
      (i) =>
        (filter === "all" || i.kind === filter) &&
        `${i.title} ${i.text}`
          .toLocaleLowerCase()
          .includes(query.toLocaleLowerCase()),
    );
  return (
    <>
      <a className="skip-link" href="#workspace">
        К рабочей доске
      </a>
      <div className="app-shell">
        <aside className="sidebar">
          <div className="brand">
            <Network size={31} strokeWidth={1.2} />
            нить<span>.</span>
          </div>
          <div className="book-cover">
            <div className="book-label">Мой роман</div>
            <h2>{board.title}</h2>
            <div className="book-art" aria-hidden="true">
              <span className="moon" />
              <svg viewBox="0 0 160 90">
                <path d="M0 85Q25 68 55 80T115 82T160 78M92 80l6-48h18l6 48M94 32h25l-5-7h-15zM101 25V15h10v10M95 17h22M101 14l5-7 7 7M103 44l-35 7M109 51l35-10" />
              </svg>
            </div>
          </div>
          <nav aria-label="Разделы">
            <button
              aria-label="Доска истории"
              className={view === "board" ? "active" : ""}
              onClick={() => setView("board")}
            >
              <LayoutGrid size={18} />
              <span>Доска истории</span>
            </button>
            <button
              aria-label={`Все карточки ${board.items.length}`}
              className={view === "list" ? "active" : ""}
              onClick={() => setView("list")}
            >
              <List size={18} />
              <span>Все карточки</span>
              <small>{board.items.length}</small>
            </button>
            <button
              aria-label={`Несостыковки ${issues.length}`}
              className={view === "issues" ? "active" : ""}
              onClick={() => setView("issues")}
            >
              <TriangleAlert size={18} />
              <span>Несостыковки</span>
              <small className={issues.length ? "issue-count" : ""}>
                {issues.length}
              </small>
            </button>
          </nav>
          <div className="sidebar-rule" />
          <div className="sidebar-caption">ДОБАВИТЬ НА ДОСКУ</div>
          <div className="add-tools">
            <button disabled={busy} onClick={() => add("note")}>
              <StickyNote size={18} />
              Заметку
            </button>
            <button disabled={busy} onClick={() => add("scene")}>
              <Clapperboard size={18} />
              Сцену
            </button>
            <button disabled={busy} onClick={() => add("character")}>
              <UserRound size={18} />
              Персонажа
            </button>
            <button
              disabled={busy || board.items.length < 2}
              onClick={() => setLinkForm({})}
            >
              <Link2 size={18} />
              Связь
            </button>
          </div>
          <div className="sidebar-foot">
            <BookOpen size={19} />
            <span>
              Мастерская автора<small>Твоя история, твои правила.</small>
            </span>
          </div>
        </aside>
        <main id="workspace" className="workspace" tabIndex={-1}>
          <header className="topbar">
            <div>
              <span className="breadcrumb">Моя мастерская / {board.title}</span>
              <h1>
                {view === "board"
                  ? "Доска истории"
                  : view === "issues"
                    ? "Нити, которые не сходятся"
                    : "Все карточки"}
              </h1>
            </div>
            <div className="top-actions">
              <span className="saved-status" role="status">
                {busy ? (
                  <>
                    <RefreshCw size={14} className="spin" />
                    Сохраняем…
                  </>
                ) : (
                  <>
                    <Check size={14} />
                    {actionError ? "Не сохранено" : "Сохранено"}
                  </>
                )}
              </span>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Экспортировать проект"
                onClick={exportBoard}
              >
                <Download size={18} />
              </Button>
              <Button
                aria-label="Заметка"
                disabled={busy}
                onClick={() => add("note")}
              >
                <Plus size={17} />
                <span>Заметка</span>
              </Button>
            </div>
          </header>
          <div className="board-toolbar">
            <div className="filter-tabs" role="group" aria-label="Вид карточек">
              {[
                ["all", "Всё"],
                ["scene", "Сцены"],
                ["character", "Персонажи"],
                ["note", "Заметки"],
              ].map(([value, label]) => (
                <button
                  key={value}
                  aria-pressed={filter === value}
                  onClick={() => setFilter(value)}
                >
                  {label}
                </button>
              ))}
            </div>
            <label className="search-box">
              <Search size={16} />
              <input
                aria-label="Найти карточку"
                placeholder="Найти в истории"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <Button
              variant="ghost"
              size="sm"
              disabled={busy}
              aria-label="Обновить доску"
              onClick={load}
            >
              <RefreshCw size={16} />
            </Button>
          </div>
          {loadError && (
            <div className="action-error" role="alert">
              {loadError}
            </div>
          )}
          {actionError && (
            <div className="action-error" role="alert">
              {actionError}
              <Button
                variant="outline"
                size="sm"
                onClick={() => retry.current?.()}
              >
                Повторить
              </Button>
            </div>
          )}
          <div className="work-surface">
            {view === "board" ? (
              board.items.length ? (
                <StoryBoard
                  board={board}
                  issues={issues}
                  selected={selected}
                  onSelect={setSelected}
                  onMove={move}
                  busy={busy}
                  filter={filter}
                  query={query}
                  onConnect={(c: Connection) => {
                    if (c.source && c.target)
                      setLinkForm({ source: c.source, target: c.target });
                  }}
                />
              ) : (
                <div className="empty-state">
                  <Network size={58} strokeWidth={1} />
                  <h2>Пока здесь только возможности</h2>
                  <p>
                    Начни с мысли, персонажа или первой сцены.
                    <br />
                    Порядок найдётся по ходу истории.
                  </p>
                  <Button onClick={() => add("note")}>
                    Добавить первую заметку
                  </Button>
                </div>
              )
            ) : view === "list" ? (
              <div className="card-list">
                <h2 className="sr-only">Карточки проекта</h2>
                {visible.length ? (
                  visible.map((i) => (
                    <button
                      className={`list-card paper-${i.color}`}
                      key={i.id}
                      onClick={() => setSelected(i.id)}
                    >
                      <small>{kindNames[i.kind]}</small>
                      <h3>{i.title}</h3>
                      <p>{i.text}</p>
                      {i.kind === "scene" && (
                        <span>
                          День {i.day} · {i.time} · {i.location}
                        </span>
                      )}
                    </button>
                  ))
                ) : (
                  <div className="empty-state">
                    <Search size={36} />
                    <h2>Карточки не найдены</h2>
                    <p>Попробуй другой запрос или вид карточек.</p>
                  </div>
                )}
              </div>
            ) : (
              <section className="issue-view">
                <p className="issue-intro">
                  Проверяем время, места и причинные связи сцен. Заметки
                  остаются гипотезами автора.
                </p>
                {issues.length ? (
                  issues.map((issue) => (
                    <article className="issue-card" key={issue.id}>
                      <span className="issue-type">
                        <TriangleAlert size={17} />
                        {issue.kind === "overlap"
                          ? "Время и место"
                          : issue.kind === "cycle"
                            ? "Причинный круг"
                            : "Хронология"}
                      </span>
                      <h2>{issue.title}</h2>
                      <p>{issue.detail}</p>
                      <div>
                        {issue.itemIds.map((id) => (
                          <Button
                            variant="outline"
                            key={id}
                            onClick={() => setSelected(id)}
                          >
                            {board.items.find((i) => i.id === id)?.title}
                          </Button>
                        ))}
                      </div>
                    </article>
                  ))
                ) : (
                  <div className="empty-state">
                    <Check size={45} />
                    <h2>Нити сходятся</h2>
                    <p>
                      По заданным времени, местам и связям противоречий нет.
                      <br />
                      Художественная логика остаётся за тобой.
                    </p>
                  </div>
                )}
              </section>
            )}
            {view === "board" && board.items.length > 0 && (
              <div className="board-caption">
                <span>
                  <i />
                  Причина
                </span>
                <span>
                  <i className="dashed" />
                  Ассоциация
                </span>
                <span>Тяни карточки и соединяй точки</span>
              </div>
            )}
            {item && (
              <aside className="detail-panel" aria-label="Карточка подробнее">
                <div className="detail-head">
                  <span>{kindNames[item.kind]}</span>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Закрыть карточку"
                    onClick={() => setSelected(null)}
                  >
                    <X size={18} />
                  </Button>
                </div>
                <h2>{item.title}</h2>
                {item.kind === "scene" && (
                  <dl>
                    <div>
                      <dt>Когда</dt>
                      <dd>
                        День {item.day}, {item.time}
                      </dd>
                    </div>
                    <div>
                      <dt>Где</dt>
                      <dd>{item.location}</dd>
                    </div>
                    <div>
                      <dt>Длительность</dt>
                      <dd>{item.duration} мин</dd>
                    </div>
                    <div>
                      <dt>Участники</dt>
                      <dd>
                        {item.cast
                          .map(
                            (id) => characters.find((c) => c.id === id)?.title,
                          )
                          .join(", ")}
                      </dd>
                    </div>
                  </dl>
                )}
                <p className="detail-text">
                  {item.text || "Добавь подробности этой карточки."}
                </p>
                {item.kind === "note" && (
                  <div className="note-disclaimer">
                    Заметка — твоя гипотеза. Она не участвует в проверке фактов.
                  </div>
                )}
                <div className="detail-actions">
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() => setForm({ item, isNew: false })}
                  >
                    <PenLine size={15} />
                    Редактировать
                  </Button>
                  <Button
                    variant="ghost"
                    disabled={busy}
                    size="icon"
                    aria-label="Удалить карточку"
                    onClick={() => {
                      setDeleteError("");
                      setConfirm(item);
                    }}
                  >
                    <Trash2 size={16} />
                  </Button>
                </div>
                <h3 className="connections-heading">Нити этой карточки</h3>
                {board.links
                  .filter((e) => e.source === item.id || e.target === item.id)
                  .map((e) => (
                    <div className="detail-link" key={e.id}>
                      <span>
                        {e.label || "Связь"}
                        <small>
                          {
                            board.items.find(
                              (i) =>
                                i.id ===
                                (e.source === item.id ? e.target : e.source),
                            )?.title
                          }
                        </small>
                      </span>
                      <Button
                        size="icon"
                        variant="ghost"
                        disabled={busy}
                        aria-label={`Убрать связь ${e.label || e.id}`}
                        onClick={() =>
                          backgroundSave({
                            ...board,
                            links: board.links.filter((l) => l.id !== e.id),
                          })
                        }
                      >
                        <X size={14} />
                      </Button>
                    </div>
                  ))}
                <Button
                  className="new-link-button"
                  variant="ghost"
                  disabled={busy || board.items.length < 2}
                  onClick={() => setLinkForm({ source: item.id })}
                >
                  <Link2 size={15} />
                  Протянуть нить
                </Button>
                {issues
                  .filter((i) => i.itemIds.includes(item.id))
                  .map((i) => (
                    <p className="detail-issue" key={i.id}>
                      <TriangleAlert size={15} />
                      {i.title}
                    </p>
                  ))}
              </aside>
            )}
          </div>
          <div className="announcement sr-only" role="status">
            {status}
          </div>
        </main>
      </div>
      {form && (
        <ItemForm
          key={form.item.id}
          item={form.item}
          isNew={form.isNew}
          characters={characters}
          onSave={saveItem}
          onClose={() => setForm(null)}
        />
      )}
      {linkForm && (
        <LinkForm
          items={board.items}
          {...linkForm}
          onSave={saveLink}
          onClose={() => setLinkForm(null)}
        />
      )}
      {confirm && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open && !busy) setConfirm(null);
          }}
        >
          <DialogContent className="edit-dialog">
            <DialogHeader>
              <DialogTitle>Удалить «{confirm.title}»?</DialogTitle>
              <DialogDescription>
                Карточка и её нити будут удалены из проекта. Перед удалением
                можно сохранить JSON-копию через экспорт.
              </DialogDescription>
            </DialogHeader>
            {deleteError && (
              <p role="alert" className="form-error">
                {deleteError}
              </p>
            )}
            <footer className="form-actions">
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => setConfirm(null)}
              >
                Отмена
              </Button>
              <Button disabled={busy} onClick={removeItem}>
                {busy ? "Удаляем…" : "Удалить"}
              </Button>
            </footer>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
