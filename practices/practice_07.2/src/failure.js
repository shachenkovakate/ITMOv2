'use strict';
function buildFailureComment({context, stage, error, executionId}) {
  if (context?.repository !== 'shachenkovakate/ITMOv2' || !Number.isSafeInteger(context.number) || context.number < 1)
    throw Error('Cannot notify: no validated Issue identity');
  if (stage !== 'Execute classifier') throw Error('Cannot notify: unsupported failure stage');
  const message = typeof error === 'string' ? error : typeof error?.message === 'string' ? error.message : '';
  const status = Number(error?.statusCode ?? error?.httpCode ?? error?.status);
  let reason = 'Не удалось выполнить автоматическую классификацию обращения.';
  if (status === 401 || status === 403 || /\b(401|403)\b|unauthori[sz]ed|forbidden|invalid api key/i.test(message))
    reason = 'Не удалось получить доступ к сервису классификации. Владельцу workflow нужно проверить подключение.';
  else if (status === 429 || /\b429\b|rate.?limit|too many requests/i.test(message))
    reason = 'Сервис классификации временно ограничил число запросов.';
  else if (/timed?\s*out|timeout|ETIMEDOUT/i.test(message))
    reason = 'Сервис классификации не ответил за отведённое время.';
  else if (/parser|parse|output.*format|invalid classifier confidence|schema|structured output/i.test(message))
    reason = 'Ответ модели не прошёл проверку формата.';
  const run = /^\d+$/.test(String(executionId)) ? String(executionId) : 'не определён';
  const body = `## ⚠️ Не удалось классифицировать Issue\n\n${reason}\n\nIssue сохранено в GitHub, но автоматическая обработка не завершена. Лейбл типа и обычный ответ в этом запуске не публиковались; запись об успешной обработке не добавлена.\n\n**Что делать:** попросите владельца workflow проверить ошибку в n8n. После устранения причины оставьте в этом Issue отдельный комментарий с командой \`/retry_classification\`. Это повторит попытку обработки того же обращения. Закрывать и заново открывать Issue не нужно.\n\nНомер запуска n8n: \`${run}\`.\n\n<!-- itmo-issue-failure:${run} -->`;
  return {repository:context.repository,number:context.number,body,
    failure_message:`Issue classification failed at Execute classifier; execution ${run}.`};
}
module.exports={buildFailureComment};
