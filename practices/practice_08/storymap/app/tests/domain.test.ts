import { describe, it, expect } from "vitest";
import { BoardSchema, detectIssues } from "../shared/model";
import { seed } from "../shared/seed";
const copy = () => structuredClone(seed);
describe("story facts", () => {
  it("seed is valid and produces exactly the two documented issues", () => {
    expect(BoardSchema.safeParse(seed).success).toBe(true);
    expect(
      detectIssues(seed)
        .map((i) => i.kind)
        .sort(),
    ).toEqual(["causality", "overlap"]);
  });
  it("moving train time resolves overlap and leaves causal warning", () => {
    const b = copy();
    b.items.find((i) => i.id === "station")!.time = "22:00";
    expect(detectIssues(b).map((i) => i.kind)).toEqual(["causality"]);
  });
  it("touching intervals do not overlap", () => {
    const b = copy();
    b.items.find((i) => i.id === "station")!.time = "21:30";
    expect(detectIssues(b).some((i) => i.kind === "overlap")).toBe(false);
  });
  it("normalizes location case and spaces", () => {
    const b = copy();
    b.items.find((i) => i.id === "station")!.location = "  СТАРЫЙ   МАЯК ";
    expect(detectIssues(b).some((i) => i.kind === "overlap")).toBe(false);
  });
  it("handles midnight across two story days", () => {
    const b = copy();
    Object.assign(
      b.items.find((i) => i.id === "lighthouse")!,
      { day: 3, time: "23:50", duration: 30 },
    );
    Object.assign(
      b.items.find((i) => i.id === "station")!,
      { day: 4, time: "00:05" },
    );
    expect(detectIssues(b).some((i) => i.kind === "overlap")).toBe(true);
  });
  it("notes and associations do not create chronology warnings", () => {
    const b = copy();
    b.links = b.links.map((l) => ({ ...l, kind: "association" }));
    b.items.find((i) => i.id === "station")!.time = "22:00";
    expect(detectIssues(b)).toHaveLength(0);
  });
  it("detects a causal cycle once", () => {
    const b = copy();
    b.links.push({
      id: "loop",
      source: "station",
      target: "return",
      kind: "cause",
      label: "loop",
    });
    expect(detectIssues(b).filter((i) => i.kind === "cycle")).toHaveLength(1);
  });
  it("rejects unknown characters and dangling edges", () => {
    const b = copy();
    b.items.find((i) => i.id === "station")!.cast = ["absent"];
    expect(BoardSchema.safeParse(b).success).toBe(false);
    const c = copy();
    c.links[0].target = "absent";
    expect(BoardSchema.safeParse(c).success).toBe(false);
  });
  it("rejects duplicate IDs, self links and duplicate connections", () => {
    for (const modify of [
      (b: typeof seed) => b.items.push(b.items[0]),
      (b: typeof seed) => {
        b.links[0].target = b.links[0].source;
      },
      (b: typeof seed) => b.links.push({ ...b.links[0], id: "duplicate" }),
    ]) {
      const b = copy();
      modify(b);
      expect(BoardSchema.safeParse(b).success).toBe(false);
    }
  });
  it("rejects invalid scene time and whitespace title", () => {
    const b = copy();
    b.items[0].title = "  ";
    expect(BoardSchema.safeParse(b).success).toBe(false);
    const c = copy();
    c.items.find((i) => i.id === "station")!.time = "25:00";
    expect(BoardSchema.safeParse(c).success).toBe(false);
  });
});
