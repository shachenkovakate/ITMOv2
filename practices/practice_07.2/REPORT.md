# Отчёт о проверке 7.2

## Обработка ошибок классификатора — 19.12.2026

Опубликована версия основного workflow `570c0a64-66e1-4bf7-b776-018b19d8f40e`. От выхода Error ноды Execute classifier идёт ветка Build failure comment → Publish failure comment → Finish with error. При ошибке классификации публикуется понятный комментарий с причиной, номером запуска и инструкцией восстановления через Redeliver исходного opened. Исходная ошибка остаётся в журнале. Record issue в этой ветке не выполняется; итоговый статус Error сохраняется даже после успешного уведомления. Ошибка отправки уведомления также идёт в Finish with error без цикла повторов.

| Проверка | Результат | Запуск |
|---|---|---|
| Контролируемый сбой для [Issue #17](https://github.com/shachenkovakate/ITMOv2/issues/17) | Один комментарий об ошибке; нет лейбла типа и записи в processed_issues (оставалось 9 строк) | [10307](https://n8n-itmo.cyrweb.ru/workflow/J8IZbs5P8JF0lzUl/executions/10307), Error, 2.575 с |
| Восстановление и Redeliver исходного opened #17 | task, один обычный ответ, запись #17 добавлена. Прежний комментарий об ошибке сохранён | [10311](https://n8n-itmo.cyrweb.ru/workflow/J8IZbs5P8JF0lzUl/executions/10311), Success, 4.632 с |
| Повторная доставка после успеха #17 | Остановка на Skip processed issue, 0 выходных items; всего по-прежнему два комментария: ошибка и обычный ответ | [10318](https://n8n-itmo.cyrweb.ru/workflow/J8IZbs5P8JF0lzUl/executions/10318), Success, 238 мс |
| Низкая уверенность: [Issue #18](https://github.com/shachenkovakate/ITMOv2/issues/18) | needs-triage, 0 комментариев, запись добавлена | [10314](https://n8n-itmo.cyrweb.ru/workflow/J8IZbs5P8JF0lzUl/executions/10314), Success, 1 мин 50.713 с |

Сбой был искусственно вызван в Validate classification вложенного workflow только при точном тестовом заголовке #17, после ответа модели. Он проверяет передачу ошибки вложенного workflow родителю и всю цепочку уведомления; это не наблюдение реального тайм-аута провайдера. Тестовое условие удалено, классификатор восстановлен и опубликован как `f8c6b82f-7bcf-4b20-b6db-b79415b97e87`; параметры всех его нод сравнены с резервной копией и совпадают.

В исходном тестовом комментарии инструкция повторного запуска была уточнена вручную после проверки UI Retry: эта кнопка стартует с Finish with error. Актуальный шаблон и комментарий используют Redeliver. `after-error.json` сохраняет первоначальный ответ; `corrected-error-comment.json` и итоговая проверка — уточнённый текст. После восстановления в processed_issues 11 строк. Доказательства находятся в `evidence/errors/`.

20/20 локальных тестов прошли. Проверены фиксированные причины ошибок, отсутствие исходного технического текста в комментарии, валидация адресата, действительные выражения из обоих экспортов, маршруты успеха/ошибки уведомления в Stop And Error, отсутствие пути к Record issue, а также прежние проверки приветствия, классификации и отчёта. Недоступность GitHub не имитировалась вживую; её маршрут проверен локально. Недельный отчёт не менялся и повторно письмо не отправлялось.

## Приветствие автора — 19.12.2026

Опубликована версия `4167a07d-8606-46ca-acd3-167774a45f29`. Get author issues читает все страницы обращений автора в репозитории, включая закрытые; Welcome context исключает PR и определяет первое Issue. Только оно получает приветствие и ссылку на правила перед основным ответом, а также лейбл `first-time-contributor`. Ветка unknown сохраняет `needs-triage` без комментария. `author_association` не определяет, первое ли обращение.

- [Issue #16](https://github.com/shachenkovakate/ITMOv2/issues/16): повторный автор, `first_time=false`, `first_issue_number=6`, лейбл task, один основной ответ без приветствия. Полный [запуск 10301](https://n8n-itmo.cyrweb.ru/workflow/J8IZbs5P8JF0lzUl/executions/10301) успешен за 4.554 с; запись сохранена в processed_issues (всего девять).
- Повторная доставка того же opened: [запуск 10305](https://n8n-itmo.cyrweb.ru/workflow/J8IZbs5P8JF0lzUl/executions/10305), 240 мс, остановка на Skip processed issue; комментарий остался один.
- На реальной выгрузке истории функция определила #6 как первое Issue, а #12 и #15 как повторные. PR #1–5 исключены. Это локальное вычисление на реальных данных, без публикации нового комментария в #6.
- 15/15 локальных тестов: первое и повторное обращение при разных author_association, закрытое раннее Issue, исключение PR, несколько страниц, ошибки/неполные ответы, задержка появления текущего Issue, а также прежние проверки классификации, отчёта и шаблона ответа. Выражения ответа проверены для трёх типов с приветствием и без него.
- Первоначальный тест 10300 выявил задержку появления #16 в списке GitHub и остановился до публикации. Проверка позволяет продолжить без приветствия, когда более раннее Issue уже достоверно найдено; неопределённый первый случай по-прежнему завершается ошибкой. Полный живой тест от нового стороннего автора не проводился.

Экспорт `workflows/issues.verified.json` скачан из опубликованного n8n. Доказательства: `evidence/first-issue/`. Недельный сценарий не менялся.

## Проверка классификации и ответа — 19.12.2026

В `Reply to issue` исправлено выражение JSON-тела: вместо двух склеенных шаблонов используется одно выражение `JSON.stringify({body: ...})`. Версия `382a3f11-5591-4b6e-8713-e9260959b319` опубликована в n8n. Эта версия проверена запусками ниже; актуальный экспорт указан в разделе приветствия.

| Issue | Результат | Комментарии | Успешный запуск |
|---|---|---:|---|
| [#12](https://github.com/shachenkovakate/ITMOv2/issues/12) | bug | 1 | [10281](https://n8n-itmo.cyrweb.ru/workflow/J8IZbs5P8JF0lzUl/executions/10281) |
| [#13](https://github.com/shachenkovakate/ITMOv2/issues/13) | task | 1 | [10282](https://n8n-itmo.cyrweb.ru/workflow/J8IZbs5P8JF0lzUl/executions/10282) |
| [#14](https://github.com/shachenkovakate/ITMOv2/issues/14) | feature-request | 1 | [10287](https://n8n-itmo.cyrweb.ru/workflow/J8IZbs5P8JF0lzUl/executions/10287) |
| [#15](https://github.com/shachenkovakate/ITMOv2/issues/15) | needs-triage | 0 | [10289](https://n8n-itmo.cyrweb.ru/workflow/J8IZbs5P8JF0lzUl/executions/10289) |

GitHub API подтвердил точные лейблы, количество и тексты комментариев. На этом этапе в `processed_issues` было восемь записей: четыре прежних и четыре новых. После повторной доставки исходного webhook `opened` для #12 запуск [10298](https://n8n-itmo.cyrweb.ru/workflow/J8IZbs5P8JF0lzUl/executions/10298) завершился за 241 мс на `Skip processed issue`, без выходных данных; комментарий остался один. Доказательства: `evidence/reply-fix/`.

На этом этапе прошли 9/9 тестов. Два новых теста исполняют выражение ответа из переносимого и фактического экспортов для bug/task/feature, с приветствием нового автора и без него, и проверяют обход комментария веткой unknown. Приветствие проверено локально; живого теста от стороннего автора не было. Недельный сценарий в этой проверке не менялся и повторно письмо не отправлялось; его подтверждённый запуск описан ниже.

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
