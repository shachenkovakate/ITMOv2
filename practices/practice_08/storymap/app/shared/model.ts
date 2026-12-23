import { z } from "zod";
const ident = z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/);
export const ItemSchema = z
  .object({
    id: ident,
    kind: z.enum(["scene", "note", "character"]),
    title: z
      .string()
      .min(1)
      .max(80)
      .refine((s) => !!s.trim(), "Название не может состоять из пробелов"),
    text: z.string().max(5000),
    color: z.enum(["cream", "yellow", "sage", "rose"]),
    x: z.number().finite().min(-10000).max(10000),
    y: z.number().finite().min(-10000).max(10000),
    day: z.number().int().min(1).max(9999),
    time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    duration: z.number().int().min(1).max(1440),
    location: z.string().max(100),
    cast: z.array(ident).max(50),
  })
  .strict()
  .superRefine((item, ctx) => {
    if (
      item.kind === "scene" &&
      (!item.location.trim() || item.cast.length === 0)
    )
      ctx.addIssue({ code: "custom", message: "Сцене нужны место и участник" });
  });
export const LinkSchema = z
  .object({
    id: ident,
    source: ident,
    target: ident,
    kind: z.enum(["cause", "association"]),
    label: z.string().max(80),
  })
  .strict();
export const BoardSchema = z
  .object({
    title: z
      .string()
      .min(1)
      .max(80)
      .refine((s) => !!s.trim()),
    items: z.array(ItemSchema).max(200),
    links: z.array(LinkSchema).max(400),
  })
  .strict()
  .superRefine((board, ctx) => {
    const byId = new Map(board.items.map((i) => [i.id, i]));
    if (byId.size !== board.items.length)
      ctx.addIssue({ code: "custom", message: "Повтор ID карточки" });
    const ids = new Set<string>(),
      pairs = new Set<string>();
    for (const i of board.items) {
      if (
        new Set(i.cast).size !== i.cast.length ||
        i.cast.some((id) => byId.get(id)?.kind !== "character")
      )
        ctx.addIssue({
          code: "custom",
          message: "Неизвестный или повторный участник",
        });
    }
    for (const e of board.links) {
      const pair = [e.source, e.target, e.kind].join(":");
      if (
        ids.has(e.id) ||
        pairs.has(pair) ||
        e.source === e.target ||
        !byId.has(e.source) ||
        !byId.has(e.target) ||
        (e.kind === "cause" &&
          (byId.get(e.source)?.kind !== "scene" ||
            byId.get(e.target)?.kind !== "scene"))
      )
        ctx.addIssue({
          code: "custom",
          message: "Некорректная или повторная связь",
        });
      ids.add(e.id);
      pairs.add(pair);
    }
  });
export const MutationSchema = z
  .object({
    operationId: ident,
    baseRevision: z.number().int().nonnegative(),
    board: BoardSchema,
  })
  .strict();
export type Item = z.infer<typeof ItemSchema>;
export type Link = z.infer<typeof LinkSchema>;
export type Board = z.infer<typeof BoardSchema>;
export type Issue = {
  id: string;
  kind: "overlap" | "causality" | "cycle";
  title: string;
  detail: string;
  itemIds: string[];
};
export type Snapshot = { revision: number; board: Board; issues: Issue[] };
export const SnapshotSchema = z.object({
  revision: z.number().int().nonnegative(),
  board: BoardSchema,
  issues: z.array(
    z.object({
      id: z.string(),
      kind: z.enum(["overlap", "causality", "cycle"]),
      title: z.string(),
      detail: z.string(),
      itemIds: z.array(z.string()),
    }),
  ),
});
export function blankItem(kind: Item["kind"], x = 400, y = 200): Item {
  return {
    id: crypto.randomUUID(),
    kind,
    title: "",
    text: "",
    color: kind === "note" ? "yellow" : kind === "character" ? "sage" : "cream",
    x,
    y,
    day: 1,
    time: "12:00",
    duration: 30,
    location: "",
    cast: [],
  };
}
export function minutes(item: Item) {
  const [h, m] = item.time.split(":").map(Number);
  return (item.day - 1) * 1440 + h * 60 + m;
}
export function detectIssues(board: Board): Issue[] {
  const result: Issue[] = [],
    scenes = board.items.filter((i) => i.kind === "scene"),
    byId = new Map(board.items.map((i) => [i.id, i]));
  const norm = (s: string) =>
    s.trim().replace(/\s+/g, " ").toLocaleLowerCase("ru");
  for (let a = 0; a < scenes.length; a++)
    for (let b = a + 1; b < scenes.length; b++) {
      const x = scenes[a],
        y = scenes[b],
        common = x.cast.filter((id) => y.cast.includes(id));
      if (
        common.length &&
        norm(x.location) !== norm(y.location) &&
        Math.max(minutes(x), minutes(y)) <
          Math.min(minutes(x) + x.duration, minutes(y) + y.duration)
      ) {
        const names = common.map((id) => byId.get(id)?.title).join(", ");
        result.push({
          id: `overlap-${x.id}-${y.id}`,
          kind: "overlap",
          title: `${names}: два места одновременно`,
          detail: `«${x.title}»: день ${x.day}, ${x.time}, ${x.duration} мин, ${x.location}. «${y.title}»: день ${y.day}, ${y.time}, ${y.duration} мин, ${y.location}. Интервалы пересекаются.`,
          itemIds: [x.id, y.id],
        });
      }
    }
  const causes = board.links.filter((l) => l.kind === "cause");
  for (const e of causes) {
    const a = byId.get(e.source),
      b = byId.get(e.target);
    if (a && b && minutes(b) < minutes(a))
      result.push({
        id: `causality-${e.id}`,
        kind: "causality",
        title: "Следствие раньше причины",
        detail: `«${b.title}» (день ${b.day}, ${b.time}) начинается раньше «${a.title}» (день ${a.day}, ${a.time}). Связь: ${e.label || "причина"}.`,
        itemIds: [a.id, b.id],
      });
  }
  // Tarjan SCC: one actionable warning per cyclic component, not exponentially many paths.
  let index = 0;
  const indices = new Map<string, number>(),
    low = new Map<string, number>(),
    stack: string[] = [],
    onStack = new Set<string>();
  const visit = (v: string) => {
    indices.set(v, index);
    low.set(v, index++);
    stack.push(v);
    onStack.add(v);
    for (const e of causes.filter((e) => e.source === v)) {
      const w = e.target;
      if (!indices.has(w)) {
        visit(w);
        low.set(v, Math.min(low.get(v)!, low.get(w)!));
      } else if (onStack.has(w))
        low.set(v, Math.min(low.get(v)!, indices.get(w)!));
    }
    if (low.get(v) === indices.get(v)) {
      const component: string[] = [];
      let w: string;
      do {
        w = stack.pop()!;
        onStack.delete(w);
        component.push(w);
      } while (w !== v);
      if (component.length > 1) {
        component.sort();
        result.push({
          id: "cycle-" + component.join("-"),
          kind: "cycle",
          title: "Причины замкнулись в круг",
          detail:
            component.map((id) => byId.get(id)?.title).join(" → ") +
            ". Проверь причинные связи: события зависят друг от друга.",
          itemIds: component,
        });
      }
    }
  };
  scenes.forEach((s) => {
    if (!indices.has(s.id)) visit(s.id);
  });
  return result;
}
