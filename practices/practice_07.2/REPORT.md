# Отчёт о проверке 7.2

## Реальные Issues

| Issue | Тип | Лейбл | Комментарии |
|---|---|---|---:|
| [#6 — пустой список](https://github.com/shachenkovakate/ITMOv2/issues/6) | bug | bug | 1 |
| [#7 — запуск тестов](https://github.com/shachenkovakate/ITMOv2/issues/7) | task | task | 1 |
| [#8 — CSV](https://github.com/shachenkovakate/ITMOv2/issues/8) | feature | feature-request | 1 |
| [#9 — Иногда не работает](https://github.com/shachenkovakate/ITMOv2/issues/9) | unknown | needs-triage | 0 |

Проверено GitHub API, результат в `evidence/test-issues.json`. Issues были выключены в репозитории; для разрешённого пользователем теста включены. Созданы лейблы task, feature-request, needs-triage, first-time-contributor. Bug уже существовал.

Production executions основного workflow: #10119 (bug), #10126 (task), #10129 (feature), #10135 (unknown). Все успешны, sub-workflow вызывался из основной цепочки. Дополнительные короткие исполнения на labeled отсекаются фильтром action.

Issue #6 закрыт и повторно открыт по проверке из презентации: остался 1 комментарий, состояние open (`evidence/reopened-issue.json`).

Дополнительно повторно доставлен исходный GitHub webhook opened для #6: production execution #10154 успешно завершился за 250 мс на Skip processed issue, до классификатора и публикации комментария. Комментарий остался один (`redelivered-issue.json`, `dedup-execution.jpg`). В processed_issues четыре записи (`processed-issues.jpg`).

## Недельный отчёт

Ручной запуск 17.12.2026 успешно прошёл четыре GitHub-запроса, группировку, чтение прошлого снимка, расчёт Δ, VseLLM-аннотацию, рендер HTML и Save week. Получено 4 Issues: bug=1, task=1, feature=1, unknown=1, автор shachenkovakate=4. Предыдущий **смоделированный** снимок: total=3, bug=2, task=1; total Δ=+1. Источник прошлой недели явно подписан в HTML и AI-комментарии. В таблице две записи.

`evidence/weekly-report.html` — реальный результат Code node; `report-output.json` — его экспорт из UI. `two-weeks.jpg` подтверждает обе записи Data Table.

**Отправка Gmail подтверждена 17.12.2026 в 20:14 МСК.** Полный ручной [запуск #10155](https://n8n-itmo.cyrweb.ru/workflow/ldDg4PN7KR48BfjK/executions/10155) прошёл до Send Gmail HTML за 4.371 с (`gmail-execution.jpg`). Gmail вернул message ID `1a284ffd1628810e` и метки SENT / INBOX. Письмо открыто в Gmail: проверены таблицы, Δ=+1 и блок «AI-комментарий недели». Подключение использует только `gmail.send`. Результат API сохранён в `evidence/gmail-send-result.json`, изображения полученного письма — `gmail-received-top.jpg` и `gmail-received-commentary.jpg`. Полный скриншот с адресом почты оставлен локально и исключён из Git.

Workflow опубликован; расписание понедельник 09:00, Europe/Moscow. Первый ближайший плановый запуск — 21.12.2026. Сам плановый запуск ещё не наблюдался; ручной end-to-end запуск подтверждён. Google OAuth External / Testing может потребовать повторного подключения через 7 дней.

## Локальные тесты

7/7 проходят: фильтр opened/repository/PR, порог confidence и валидация, временное окно, исключение дубликатов/PR/правой границы, отказ на неполной выдаче, Δ с исчезнувшими авторами, HTML escaping и маркировка simulated. Вывод — `evidence/local-tests.txt`.
