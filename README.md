# MultipointColor — сайт-инструкция для GitHub Pages

Статический сайт без сборки и серверной части. Все ссылки и ресурсы относительные, поэтому сайт работает и в корне домена, и в подпапке вида `https://username.github.io/MultiPointColor/`.

## Состав папки

- `index.html` — главная страница: установка, разбор возможностей, модули, синхронизация, FAQ и контакты.
- `styles.css` — оформление и адаптивная вёрстка.
- `app.js` — мобильное меню, копирование ссылок и телефона, прогресс чтения, подсветка содержания, аккордеон FAQ.
- `MultipointColor.user.js` — копия актуального скрипта для кнопки «Скачать .user.js».
- `assets/favicon.svg` — иконка сайта.
- `.nojekyll` — отключает обработку Jekyll на GitHub Pages.

## Публикация на GitHub Pages

### Вариант 1. Отдельный репозиторий сайта

1. Создайте репозиторий, например `MultipointColor-site`.
2. Загрузите **содержимое** этой папки в корень репозитория (файл `index.html` должен лежать в корне).
3. Откройте **Settings → Pages**.
4. В разделе **Build and deployment** выберите **Deploy from a branch**, ветку `main` и папку `/ (root)`.
5. Нажмите **Save** и дождитесь публикации.
6. Сайт откроется по адресу `https://<ваш-username>.github.io/MultipointColor-site/`.

### Вариант 2. В репозитории MultiPointColor (папка docs)

1. Скопируйте содержимое этой папки в `docs/` репозитория `MultiPointColor`.
2. Закоммитьте и отправьте изменения в ветку `main`.
3. В GitHub откройте **Settings → Pages**.
4. Выберите **Deploy from a branch**, ветку `main` и папку `/docs`.
5. Сохраните настройки. Сайт будет доступен по адресу `https://<ваш-username>.github.io/MultiPointColor/`.

### Вариант 3. Репозиторий GitHub Pages пользователя

Если репозиторий называется `<username>.github.io`, скопируйте содержимое папки в его корень и включите Pages для `main` / `(root)`.

## Обновление скрипта

Кнопка «Установить скрипт» на сайте ведёт на актуальный файл в основном репозитории:

`https://raw.githubusercontent.com/NikitaUmpelev/MultiPointColor/main/MultipointColor.user.js`

Кнопка «Скачать .user.js» отдаёт копию из этой папки. После выпуска новой версии скрипта замените `multipointcolor-site/MultipointColor.user.js` свежим файлом из корня проекта и закоммитьте его вместе с сайтом.

## Локальная проверка

Сборка не требуется. Откройте `index.html` в браузере или поднимите локальный сервер:

```text
multitool-node --skill websites site.cjs preview index.html
```

Проверка ресурсов и разметки:

```text
multitool-node --skill websites site.cjs check index.html
```

Перед публикацией проверьте на ширинах 1440px и 390px: меню на телефоне, переходы по содержанию, кнопки копирования, раскрытие вопросов FAQ.

## Контакты на сайте

- Почта: `umpelevnikita98@gmail.com`
- ВКонтакте: `https://vk.ru/nitronron`
- GitHub: `https://github.com/NikitaUmpelev/MultiPointColor`
- Добровольная поддержка: Озон Банк, `+7949991309`

Сайт не является официальным ресурсом ООО «Мультипоинт» или маркетплейсов.
