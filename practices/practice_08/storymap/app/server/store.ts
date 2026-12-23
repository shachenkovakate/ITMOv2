import { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";
import {
  MutationSchema,
  detectIssues,
  type Board,
  type Snapshot,
} from "../shared/model";
import { seed } from "../shared/seed";
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export class Store {
  db: DatabaseSync;
  constructor(path: string, initial: Board = seed) {
    this.db = new DatabaseSync(path);
    this.db.exec(
      "PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS project(id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL, data TEXT NOT NULL); CREATE TABLE IF NOT EXISTS operations(id TEXT PRIMARY KEY,digest TEXT NOT NULL);",
    );
    this.db
      .prepare("INSERT OR IGNORE INTO project VALUES(1,0,?)")
      .run(JSON.stringify(initial));
  }
  snapshot(): Snapshot {
    const row = this.db
      .prepare("SELECT revision,data FROM project WHERE id=1")
      .get() as { revision: number; data: string };
    const board = JSON.parse(row.data) as Board;
    return { revision: row.revision, board, issues: detectIssues(board) };
  }
  mutate(input: unknown): Snapshot {
    const parsed = MutationSchema.safeParse(input);
    if (!parsed.success)
      throw new ApiError(
        422,
        parsed.error.issues[0]?.message || "Проверь поля проекта.",
      );
    const { operationId, baseRevision, board } = parsed.data;
    const digest = createHash("sha256")
      .update(JSON.stringify({ baseRevision, board }))
      .digest("hex");
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const old = this.db
        .prepare("SELECT digest FROM operations WHERE id=?")
        .get(operationId) as { digest: string } | undefined;
      if (old) {
        if (old.digest !== digest)
          throw new ApiError(
            409,
            "Ключ операции уже использован для других данных.",
          );
        this.db.exec("COMMIT");
        return this.snapshot();
      }
      if (this.snapshot().revision !== baseRevision)
        throw new ApiError(
          409,
          "Проект изменился в другой вкладке. Закрой форму и обнови доску; перед этим скопируй свой текст.",
        );
      this.db
        .prepare("UPDATE project SET revision=revision+1,data=? WHERE id=1")
        .run(JSON.stringify(board));
      this.db
        .prepare("INSERT INTO operations VALUES(?,?)")
        .run(operationId, digest);
      this.db.exec("COMMIT");
      return this.snapshot();
    } catch (e) {
      if (this.db.isTransaction) this.db.exec("ROLLBACK");
      throw e;
    }
  }
  close() {
    this.db.close();
  }
}
