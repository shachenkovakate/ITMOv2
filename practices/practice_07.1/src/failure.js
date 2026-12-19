'use strict';

// Public messages are fixed text. Never copy provider errors, prompts or stacks into GitHub.
function buildFailureComment({context, stage, error, executionId, reviewUrl, currentPr}) {
  if (context?.repository !== 'shachenkovakate/ITMOv2' || !Number.isSafeInteger(context.number) || context.number < 1) {
    throw Error('Cannot notify: no validated PR identity');
  }
  const command = context.mode === 'other' ? '/make_other_ai_review' : '/make_ai_review';
  const message = typeof error === 'string' ? error : typeof error?.message === 'string' ? error.message : '';
  let reason = 'Не удалось завершить обработку pull request.';
  let action = `Повторите команду \`${command}\` отдельным комментарием через несколько минут. Если ошибка повторится, сообщите владельцу workflow номер запуска ниже.`;
  let outcome = 'Ревью в этом запуске не опубликовано.';
  const reasons = {
    'Select command and model':'Не удалось подготовить параметры ревью.',
    'Primary review?':'Не удалось выбрать режим ревью.',
    'Skip reviewed PR':'Не удалось проверить, обрабатывался ли этот PR ранее.',
    'Get PR':'Не удалось получить сведения о pull request из GitHub.',
    'Review context':'Не удалось подготовить сведения о проверяемом коммите.',
    'Get diff':'Не удалось получить изменения кода из GitHub.',
    'Prepare diff':'Не удалось подготовить изменения к анализу.',
    'Review diff':'Сервис модели не смог завершить анализ.',
    'Validate and build review':'Ответ модели не прошёл проверку формата или полноты комментариев.',
    'Check current head':'Не удалось проверить актуальность pull request перед публикацией.',
    'Validate unchanged PR':'Pull request изменился или был закрыт во время анализа.',
    'Publish inline review':'Не удалось подтвердить публикацию ревью в GitHub.',
    'Remember reviewed PR':'Не удалось сохранить результат в таблице обработанных PR.'
  };
  reason = reasons[stage] || reason;
  if (stage === 'Prepare diff') {
    if (/PR too large:/.test(message)) {
      reason = 'Изменения превышают лимит: 60 000 символов diff или 60 блоков.';
      action = `Разделите изменения на меньшие PR, затем отправьте \`${command}\` в нужном PR.`;
    } else if (/Binary changes are unsupported/.test(message)) {
      reason = 'В PR есть двоичные файлы, которые этот сценарий не анализирует.';
      action = `Вынесите двоичные файлы в отдельный PR и отправьте \`${command}\` в PR с текстовым кодом.`;
    } else if (/Empty diff|No text hunks/.test(message)) {
      reason = 'В PR нет текстовых блоков изменений для анализа.';
      action = `Проверьте содержимое PR. После добавления изменений отправьте \`${command}\`.`;
    }
  }
  if (stage === 'Validate unchanged PR') {
    action = currentPr?.state && currentPr.state !== 'open'
      ? 'PR закрыт. Если ревью ещё нужно, откройте его снова и отправьте команду отдельным комментарием.'
      : `Дождитесь завершения изменений в PR и отправьте \`${command}\` для актуального коммита.`;
  }
  if (stage === 'Skip reviewed PR') {
    action = 'Попросите владельца workflow проверить подключение Data Table. После исправления можно повторить команду.';
  }
  if (stage === 'Publish inline review') {
    outcome = 'Результат публикации неизвестен: GitHub мог принять ревью до сбоя соединения.';
    action = `Сначала проверьте, появилось ли ревью в PR. Если оно есть — не запускайте повторно, попросите владельца workflow восстановить запись в таблице. Если ревью нет — повторите \`${command}\` после устранения ошибки.`;
  }
  if (stage === 'Remember reviewed PR') {
    outcome = 'Ревью уже опубликовано, но сохранение записи в таблице не подтверждено.';
    action = 'Не запускайте ревью повторно: могут появиться дубликаты. Попросите владельца workflow проверить таблицу и восстановить запись об этом ревью.';
  }
  const safeReviewUrl = typeof reviewUrl === 'string' && new RegExp('^https://github\\.com/shachenkovakate/ITMOv2/pull/'+context.number+'#pullrequestreview-\\d+$').test(reviewUrl) ? reviewUrl : '';
  const run = /^\d+$/.test(String(executionId)) ? String(executionId) : 'не определён';
  const title = stage === 'Remember reviewed PR' ? '⚠️ Ревью опубликовано, но обработка не завершена' : '⚠️ Не удалось завершить AI-ревью';
  const body = `## ${title}\n\n${reason}\n\n${outcome}${stage === 'Remember reviewed PR' && safeReviewUrl ? '\n\n[Открыть ревью]('+safeReviewUrl+')' : ''}\n\n**Что делать:** ${action}\n\nНомер запуска n8n: \`${run}\`.\n\n<!-- itmo-review-failure:${run} -->`;
  return {repository:context.repository,number:context.number,body,
    failure_message:`AI review failed at ${Object.hasOwn(reasons,stage)?stage:'unknown stage'}; execution ${run}.`};
}
module.exports={buildFailureComment};
