# Нить

- Source of truth: process/03-spec.md; visual direction: prototype-v2 and evidence/prototype-v2.jpg.
- Reuse app/src/components/ui (shadcn) for buttons, input, labels and dialogs. No duplicate button systems.
- Theme tokens in one CSS file. React Flow is the board, not a second application store.
- Domain types/schema shared between API and UI. No fixture responses in production handlers.
- Notes are hypotheses, never facts for contradiction detection. Display evidence with every issue.
- Preserve exact form input on failure; prevent duplicate in-flight requests. Server checks revisions and operation IDs.
- Store local SQLite data outside tracked source. Never commit user projects or secrets.
- Record actual checks and failures in process/05-validation.md; never claim checks that were not run.
- Preserve both prototype iterations and history of the user's design correction.
