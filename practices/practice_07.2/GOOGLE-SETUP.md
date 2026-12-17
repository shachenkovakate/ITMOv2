# Подключение Gmail

Используется [Custom OAuth2 по инструкции n8n](https://docs.n8n.io/integrations/builtin/credentials/google/oauth-single-service/).

В Google Cloud создан отдельный проект **ITMO n8n Homework** (`linear-passkey-518016-s3`). Gmail API включён пользователем. OAuth-приложение: External, Testing. Пользователь сам принял Google API Services User Data Policy. Контакт и тестовый пользователь: адрес владельца аккаунта.

Форма OAuth client: Web application, имя `n8n ITMO Gmail`, Authorized redirect URI:

```
https://n8n-itmo.cyrweb.ru/rest/oauth2-credential/callback
```

Пользователь создаёт клиент, переносит Client ID и Client Secret напрямую в credential `Gmail account 36` в n8n. Секреты не помещаются в репозиторий или чат. Custom Scopes включён, Enabled Scopes:

```
https://www.googleapis.com/auth/gmail.send
```

Этого права достаточно для отправки отчёта, но не для просмотра почтового ящика. Затем пользователь нажимает Sign in with Google, подтверждает доступ и сохраняет credential. Выбрать его в `Send Gmail HTML` → выполнить тест → проверить полученное письмо → Publish workflow.

В режиме Google External / Testing согласие и токены истекают через 7 дней согласно документации n8n. Для последующих учебных запусков может потребоваться повторное подключение. Смена статуса на Production — отдельное действие, сейчас не выполнена.
