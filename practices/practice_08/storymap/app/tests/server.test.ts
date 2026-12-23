import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Store, ApiError } from "../server/store";
const setup = () => new Store(":memory:");
test("store returns an actual validated project and calculated issues", () => {
  const s = setup();
  try {
    assert.equal(s.snapshot().revision, 0);
    assert.equal(s.snapshot().issues.length, 2);
  } finally {
    s.close();
  }
});
test("mutation saves coordinates, text and increments revision", () => {
  const s = setup();
  try {
    const b = s.snapshot().board;
    b.items[0].x = 801;
    b.items[0].text = "  exact text\n";
    s.mutate({ operationId: "op-1", baseRevision: 0, board: b });
    assert.equal(s.snapshot().revision, 1);
    assert.equal(s.snapshot().board.items[0].text, "  exact text\n");
    assert.equal(s.snapshot().board.items[0].x, 801);
  } finally {
    s.close();
  }
});
test("same operation retry is idempotent", () => {
  const s = setup();
  try {
    const input = {
      operationId: "op-1",
      baseRevision: 0,
      board: s.snapshot().board,
    };
    s.mutate(input);
    s.mutate(input);
    assert.equal(s.snapshot().revision, 1);
  } finally {
    s.close();
  }
});
test("old revision never overwrites newer data", () => {
  const s = setup();
  try {
    const b = s.snapshot().board;
    s.mutate({ operationId: "one", baseRevision: 0, board: b });
    assert.throws(
      () => s.mutate({ operationId: "two", baseRevision: 0, board: b }),
      (e: unknown) => e instanceof ApiError && e.status === 409,
    );
    assert.equal(s.snapshot().revision, 1);
  } finally {
    s.close();
  }
});
test("reusing operation key with changed payload is rejected", () => {
  const s = setup();
  try {
    const b = s.snapshot().board;
    s.mutate({ operationId: "one", baseRevision: 0, board: b });
    b.title = "Changed";
    assert.throws(
      () => s.mutate({ operationId: "one", baseRevision: 0, board: b }),
      /Ключ операции/,
    );
  } finally {
    s.close();
  }
});
test("invalid data rejected without a partial write", () => {
  const s = setup();
  try {
    const before = s.snapshot();
    assert.throws(() =>
      s.mutate({
        operationId: "bad",
        baseRevision: 0,
        board: {
          ...before.board,
          items: [{ ...before.board.items[0], title: " " }],
        },
      }),
    );
    assert.deepEqual(s.snapshot(), before);
  } finally {
    s.close();
  }
});
test("data survives opening a fresh database connection", () => {
  const dir = mkdtempSync(join(tmpdir(), "nit-store-")),
    path = join(dir, "project.sqlite");
  try {
    let s = new Store(path);
    const b = s.snapshot().board;
    b.title = "Persistent novel";
    s.mutate({ operationId: "persistent", baseRevision: 0, board: b });
    s.close();
    s = new Store(path);
    assert.equal(s.snapshot().board.title, "Persistent novel");
    assert.equal(s.snapshot().revision, 1);
    s.close();
  } finally {
    rmSync(dir, { recursive: true });
  }
});
test("empty project is supported", () => {
  const s = new Store(":memory:", { title: "Пустой", items: [], links: [] });
  try {
    assert.deepEqual(s.snapshot().issues, []);
    assert.deepEqual(s.snapshot().board.items, []);
  } finally {
    s.close();
  }
});
