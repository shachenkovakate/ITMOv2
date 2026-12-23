# Проверка обработки Issues и недельного отчёта

## Классификация и ответы · 19.12.2026

| Issue | Результат | Комментарии | Успешный запуск |
|---|---|---:|---|
| [#12](https://github.com/shachenkovakate/ITMOv2/issues/12) | bug | 1 | [10281](https://n8n-itmo.cyrweb.ru/workflow/J8IZbs5P8JF0lzUl/executions/10281) |
| [#13](https://github.com/shachenkovakate/ITMOv2/issues/13) | task | 1 | [10282](https://n8n-itmo.cyrweb.ru/workflow/J8IZbs5P8JF0lzUl/executions/10282) |
| [#14](https://github.com/shachenkovakate/ITMOv2/issues/14) | feature-request | 1 | [10287](https://n8n-itmo.cyrweb.ru/workflow/J8IZbs5P8JF0lzUl/executions/10287) |
| [#15](https://github.com/shachenkovakate/ITMOv2/issues/15) | needs-triage | 0 | [10289](https://n8n-itmo.cyrweb.ru/workflow/J8IZbs5P8JF0lzUl/executions/10289) |

Скриншоты запусков по типам обращений — [bug](evidence/reply-fix/bug-execution.png), [task](evidence/reply-fix/execution-10282.png), [feature](evidence/reply-fix/execution-10287.png), [unknown](evidence/reply-fix/execution-10289.png).

[Запуск классификатора](evidence/classifier-execution.jpg) · [Ответ автору](evidence/reply-fix/reply-success.png) · [Обработанные обращения](evidence/reply-fix/processed-issues.png)

Повторная доставка события открытия #12 остановилась на Skip processed issue. У обращения остался один автоматический ответ. [Запуск 10298](https://n8n-itmo.cyrweb.ru/workflow/J8IZbs5P8JF0lzUl/executions/10298) · [Скриншот](evidence/reply-fix/deduplication.png).

## Команда повторной классификации — 19.12.2026

Issue command принимает `issue_comment`, а Issue context разрешает только новый комментарий пользователя с точным текстом `/retry_classification` (пробелы по краям допускаются). Данные берутся из исходного Issue, включая автора и дату создания. Оба триггера проходят одну проверку processed_issues до обращения к модели. Уведомление об ошибке предлагает оставить команду в этом же Issue после устранения причины.

| Проверка | Результат | Запуск |
|---|---|---|
| Контролируемый сбой в [Issue #19](https://github.com/shachenkovakate/ITMOv2/issues/19) | Уведомление содержит команду; лейблов нет; в таблице по-прежнему 11 строк, #19 отсутствует | [10321](https://n8n-itmo.cyrweb.ru/workflow/J8IZbs5P8JF0lzUl/executions/10321), Error, 2.649 с |
| `/retry_classification` после устранения сбоя | task, один обычный ответ, запись #19 добавлена; дата создания исходная; first_time=false, first_issue_number=6 | [10325](https://n8n-itmo.cyrweb.ru/workflow/J8IZbs5P8JF0lzUl/executions/10325), Success, 3.331 с |
| Вторая команда после успеха | Только Issue command → Issue context → Skip processed issue; на выходе 0 items. Модель не вызвана, нового автоматического комментария нет | [10332](https://n8n-itmo.cyrweb.ru/workflow/J8IZbs5P8JF0lzUl/executions/10332), Success, 134 мс |
| Первое Issue после появления последующих | Локальный тест на сохранённой реальной истории GitHub: #6 остаётся первым при команде от другого автора. Дата и автор исходного Issue сохраняются | [Сравнение с историей автора](evidence/first-issue/real-history-check.json) |

Сбой вызван временным исключением для заголовка #19. Перед повтором условие удалено. [Ветка ошибок при проверке #17](evidence/errors/error-execution.png) · [Схема с командой повтора](evidence/retry-command/workflow.png)

После восстановления #19 запись добавлена в таблицу. Приветствие проверено локально по истории #6, #12 и #15. Полный запуск от нового стороннего автора не проводился.

## Недельный отчёт

Ручной запуск 17.12.2026 успешно прошёл четыре GitHub-запроса, группировку, чтение прошлого снимка, расчёт Δ, VseLLM-аннотацию, рендер HTML и Save week. Получено 4 Issues: bug=1, task=1, feature=1, unknown=1, автор shachenkovakate=4. Предыдущий **смоделированный** снимок: total=3, bug=2, task=1; total Δ=+1. Источник прошлой недели явно подписан в HTML и AI-комментарии. В таблице две записи.

**Отправка Gmail подтверждена 17.12.2026 в 20:14 МСК.** Полный ручной [запуск #10155](https://n8n-itmo.cyrweb.ru/workflow/ldDg4PN7KR48BfjK/executions/10155) прошёл до Send Gmail HTML за 4.371 с (`gmail-execution.jpg`).

[Запуск отправки](evidence/gmail-execution.jpg) · [Таблица за две недели](evidence/two-weeks.jpg) · [Полученное письмо](evidence/gmail-received-top.jpg) · [AI-комментарий](evidence/gmail-received-commentary.jpg)

В [предпросмотре отчёта](evidence/report-preview.jpg) видны обе таблицы целиком. Он сформирован при отдельном ручном запуске до отправки письма, поэтому время и текст аннотации отличаются.

Триггер настроен на понедельник в 09:00. Отправка выше проверена вручную.
