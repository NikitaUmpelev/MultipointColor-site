// ==UserScript==
// @name         MultipointColor v.1 BETA
// @namespace    http://tampermonkey.net/
// @version      2.3
// @description  MultipointColor 2.3 — стабильная версия: автоприём заказов сканером с голосовой озвучкой ячейки, габаритные, крупногабаритные и составные ячейки (5+г), кнопки «Габарит» и «Габарит+обычная» в приёмке на баланс, тёмная и светлая тема, студия дизайна, новогодний режим, приёмка, выдача, корзина, ячейки, история, касса, пакеты, база получателей, резервная копия, синхронизация через Яндекс Диск и адаптация для телефонов. Функции Multi-Point 2.0 сохранены, адаптация под сайт 1.10.2.
// @downloadURL  https://raw.githubusercontent.com/NikitaUmpelev/MultiPointColor/main/MultipointColor.user.js
// @updateURL    https://raw.githubusercontent.com/NikitaUmpelev/MultiPointColor/main/MultipointColor.user.js
// @match        https://operator.multi-point.org/*
// @match        https://operator.multi-point.net/*
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_listValues
// @grant        GM_deleteValue
// @grant        GM_setClipboard
// @grant        GM_xmlhttpRequest
// @grant        unsafeWindow
// @connect      cloud-api.yandex.net
// @connect      yandex.net
// @connect      *.yandex.net
// @connect      yandex.ru
// @connect      *.yandex.ru
// @connect      raw.githubusercontent.com
// @run-at       document-start
// ==/UserScript==

(function () {
    'use strict';

    // В Tampermonkey скрипт живёт в песочнице: сетевые хуки и глобальные
    // функции сайта доступны только через unsafeWindow.
    const PAGE = (typeof unsafeWindow !== 'undefined' && unsafeWindow) ? unsafeWindow : window;

    try {
        if (PAGE.__MP_COLOR_V1__ || PAGE.__MP_ASSISTANT_V2__) return;
        PAGE.__MP_COLOR_V1__ = true;
        PAGE.__MP_ASSISTANT_V2__ = true;
    } catch (e) { /* страница может запрещать запись в window */ }

    // Самый ранний загрузочный экран: ставим его раньше всех остальных модулей.
    ensureBootScreen();

    // На телефонах сайт отдаётся без meta viewport и открывается как широкая
    // десктопная страница. Добавляем viewport до построения интерфейса.
    const MOBILE_UA_RE = /Android|iPhone|iPod|Windows Phone|Mobile/i;
    function isTouchMobileDevice() {
        try {
            const ua = navigator.userAgent || '';
            if (/iPad/i.test(ua)) return true;
            if (/Macintosh/i.test(ua) && Number(navigator.maxTouchPoints) > 1) return true;
            return MOBILE_UA_RE.test(ua);
        } catch (e) {
            return false;
        }
    }
    const IS_MOBILE_DEVICE = isTouchMobileDevice();
    const MOBILE_LAYOUT_QUERY = '(max-width: 960px)';
    function isCompactLayout() {
        try {
            if (typeof window.matchMedia === 'function') return window.matchMedia(MOBILE_LAYOUT_QUERY).matches;
        } catch (e) { /* ignore */ }
        return (window.innerWidth || document.documentElement.clientWidth || 0) <= 960;
    }
    function ensureMobileViewport() {
        if (!IS_MOBILE_DEVICE) return;
        try {
            if (!document.documentElement) {
                const wait = new MutationObserver(() => {
                    if (!document.documentElement) return;
                    wait.disconnect();
                    ensureMobileViewport();
                });
                wait.observe(document, { childList: true });
                return;
            }
            if (document.querySelector('meta[name="viewport"]')) return;
            const meta = document.createElement('meta');
            meta.name = 'viewport';
            meta.content = 'width=device-width, initial-scale=1';
            const putInHead = () => {
                const head = document.head;
                if (!head) return false;
                if (!head.querySelector('meta[name="viewport"]')) head.appendChild(meta);
                return true;
            };
            if (!putInHead()) {
                document.documentElement.appendChild(meta);
                const obs = new MutationObserver(() => {
                    if (!document.head) return;
                    if (!document.head.querySelector('meta[name="viewport"]')) document.head.appendChild(meta);
                    obs.disconnect();
                });
                obs.observe(document.documentElement, { childList: true });
            }
            document.documentElement.classList.add('mp-mobile-device');
        } catch (e) { /* ignore */ }
    }
    // Ранний непрозрачный экран: сайт не успевает показать старый интерфейс
    // до того, как расширение построит свою тему.
    var bootWaitBound;

    function ensureBootScreen() {
        if (!document.documentElement) {
            if (!bootWaitBound) {
                bootWaitBound = true;
                const waitHtml = new MutationObserver(() => {
                    if (!document.documentElement) return;
                    waitHtml.disconnect();
                    ensureBootScreen();
                });
                waitHtml.observe(document, { childList: true });
                setTimeout(() => { if (document.documentElement) ensureBootScreen(); }, 0);
            }
            return;
        }
        if (document.getElementById('mp-boot-screen')) return;
        try {
            let bootPrefs = { theme: 'light', accent: '#5b5bd6' };
            try {
                if (typeof GM_getValue === 'function') {
                    const saved = GM_getValue('mp_ui_prefs', null);
                    if (saved && typeof saved === 'object') bootPrefs = saved;
                }
            } catch (e) { /* читаем тему без блокировки загрузки */ }
            const bootDark = bootPrefs.theme === 'dark';
            const bootAccent = /^#[0-9a-f]{6}$/i.test(String(bootPrefs.accent || '')) ? bootPrefs.accent : '#5b5bd6';
            document.documentElement.classList.add('mp-booting');
            document.documentElement.dataset.mpUiTheme = bootDark ? 'dark' : 'light';

            if (!document.getElementById('mp-boot-style')) {
                const bs = document.createElement('style');
                bs.id = 'mp-boot-style';
                bs.textContent = `
                    html.mp-booting { background: ${bootDark ? '#070c16' : '#e9edf8'} !important; }
                    html.mp-booting body { visibility: hidden !important; opacity: 0 !important; pointer-events: none !important; }
                    html.mp-booting body,
                    html.mp-booting body > *,
                    html.mp-booting header,
                    html.mp-booting footer,
                    html.mp-booting #sidebar { visibility: hidden !important; }
                    html.mp-booting #mp-boot-screen { visibility: visible !important; }
                    #mp-boot-screen {
                        position: fixed; inset: 0; z-index: 2147483647;
                        display: flex; align-items: center; justify-content: center;
                        background: ${bootDark
                            ? 'radial-gradient(900px 560px at 50% 18%, #16233a 0%, #0b1220 58%, #070c16 100%)'
                            : 'radial-gradient(900px 560px at 50% 18%, #ffffff 0%, #f4f6fb 58%, #e9edf8 100%)'};
                        font-family: "Segoe UI", "Inter", -apple-system, BlinkMacSystemFont, Roboto, Arial, sans-serif;
                        opacity: 1; transition: opacity .16s ease;
                    }
                    #mp-boot-screen.mp-boot-hide { opacity: 0; pointer-events: none; }
                    .mp-boot-card {
                        display: flex; flex-direction: column; align-items: center; gap: 13px;
                        padding: 34px 44px; border-radius: 24px;
                        background: ${bootDark ? 'rgba(18,28,47,.88)' : 'rgba(255,255,255,.86)'};
                        border: 1px solid ${bootDark ? '#2a3b56' : '#e3e8f2'};
                        box-shadow: ${bootDark ? '0 24px 70px rgba(0,0,0,.45)' : '0 24px 70px rgba(40,50,90,.12)'};
                        backdrop-filter: blur(10px);
                    }
                    .mp-boot-mark {
                        width: 68px; height: 68px; border-radius: 20px;
                        display: flex; align-items: center; justify-content: center;
                        background: linear-gradient(135deg, ${bootAccent} 0%, #7c3aed 100%);
                        color: #fff; font-size: 25px; font-weight: 800; letter-spacing: -.04em;
                        box-shadow: 0 12px 28px rgba(91,91,214,.28);
                    }
                    .mp-boot-name { font-size: 23px; font-weight: 800; color: ${bootDark ? '#e8eefc' : '#1f2937'}; letter-spacing: -.02em; }
                    .mp-boot-sub { font-size: 13px; color: ${bootDark ? '#9fb0c9' : '#7b879b'}; }
                    .mp-boot-bar { width: 210px; height: 5px; border-radius: 99px; background: ${bootDark ? '#22314a' : '#e8ecf6'}; overflow: hidden; margin-top: 4px; }
                    .mp-boot-bar::after {
                        content: ''; display: block; width: 45%; height: 100%; border-radius: 99px;
                        background: linear-gradient(90deg, ${bootAccent}, #8b5cf6);
                        animation: mp-boot-slide 1.05s ease-in-out infinite alternate;
                    }
                    @keyframes mp-boot-slide { from { transform: translateX(-15%); } to { transform: translateX(140%); } }
                `;
                (document.head || document.documentElement).appendChild(bs);
            }
            const overlay = document.createElement('div');
            overlay.id = 'mp-boot-screen';
            overlay.innerHTML = `
                <div class="mp-boot-card">
                    <div class="mp-boot-mark">MC</div>
                    <div class="mp-boot-name">MultipointColor</div>
                    <div class="mp-boot-sub">Загружаем оформление кабинета…</div>
                    <div class="mp-boot-bar"></div>
                </div>`;
            document.documentElement.appendChild(overlay);
        } catch (e) {
            try { document.documentElement?.classList.remove('mp-booting'); } catch (err) { /* ignore */ }
        }
    }

    ensureMobileViewport();

    let bootHideTimer = null;
    let bootHideAttempts = 0;

    function isAppDesignReady() {
        if (isLoginPage() || isOldDesign()) return true;
        if (!document.body || !document.body.classList.contains('mp-custom-chrome')) return false;
        if (document.readyState !== 'complete') return false;
        if (!document.getElementById('mp-theme-controls')) return false;
        if (!appStartFinishedAt || Date.now() - appStartFinishedAt < 520) return false;
        return true;
    }

    function hideBootScreen(force) {
        const root = document.documentElement;
        const overlay = document.getElementById('mp-boot-screen');
        if (!overlay) {
            root.classList.remove('mp-booting');
            return;
        }
        if (overlay.classList.contains('mp-boot-hide')) return;
        if (!force && !isAppDesignReady() && bootHideAttempts < 500) {
            bootHideAttempts++;
            if (!bootHideTimer) {
                bootHideTimer = setTimeout(() => {
                    bootHideTimer = null;
                    hideBootScreen();
                }, 40);
            }
            return;
        }
        try { root.classList.remove('mp-booting'); } catch (e) { /* ignore */ }
        overlay.classList.add('mp-boot-hide');
        setTimeout(() => overlay.remove(), 180);
    }

    ensureBootScreen();

    // ============================================================
    // 1. КОНСТАНТЫ, ХРАНИЛИЩЕ, ОБЩИЕ ХЕЛПЕРЫ
    // ============================================================

    const SCRIPT_NAME = 'MultipointColor';
    const SCRIPT_VERSION = (() => {
        try {
            if (typeof GM_info !== 'undefined' && GM_info && GM_info.script && GM_info.script.version) {
                return String(GM_info.script.version);
            }
        } catch (e) { /* вне Tampermonkey используем значение ниже */ }
        return '2.3';
    })();
    const IS_TEST_BUILD = /-testing$/i.test(SCRIPT_VERSION);
    const UPDATE_FILE_NAME = IS_TEST_BUILD ? 'MultipointColor-testing.user.js' : 'MultipointColor.user.js';
    const SITE_VERSION = '1.10.2';
    const UPDATE_FALLBACK_URL = 'https://raw.githubusercontent.com/NikitaUmpelev/MultiPointColor/main/MultipointColor.user.js';
    const UPDATE_STABLE_URL = 'https://raw.githubusercontent.com/NikitaUmpelev/MultiPointColor/main/MultipointColor.user.js';
    const UPDATE_SCRIPT_URL = (() => {
        try {
            if (typeof GM_info !== 'undefined' && GM_info && GM_info.script) {
                const url = GM_info.script.downloadURL || GM_info.script.updateURL;
                if (url) return String(url);
            }
        } catch (e) { /* используем ссылку из метаданных */ }
        return UPDATE_FALLBACK_URL;
    })();
    const SCRIPT_CHANGELOG = [
        {
            version: '2.3',
            date: '20.12.2026',
            title: 'Озвучка и фиксация габаритных ячеек, ячейка в выдаче и тёмное окно обновлений',
            items: [
                'Озвучка габаритных и составных ячеек: «1 габарит» и «1 плюс габарит»; голосом сообщается любое изменение активной ячейки — при выборе в сетке, кнопками, автоматически и при сканировании.',
                'Кнопки «Габарит» и «Габарит+обычная» теперь фиксируют выбранную ячейку: можно сканировать несколько заказов подряд; фиксация сохраняется после принятия и снимается повторным нажатием кнопки или кнопкой «Сбросить ячейку».',
                'В одиночной выдаче и в карточках корзины добавлен крупный блок с номером ячейки — как в списке заказов на выдачу.',
                'Исправлены слишком яркие цвета окна обновлений в тёмной теме, включая состояние «доступно обновление».',
                'Версия 2.3 — функции 2.2 сохранены.'
            ]
        },
        {
            version: '2.2',
            date: '18.12.2026',
            title: 'Модуль «Отказ 5% ВБ»',
            items: [
                'В блоке шаблонов рядом со стандартным отказом добавлен модуль «Отказ 5% ВБ» с кнопками «Посчитать» и «Посчитать (сотрудник)».',
                'Расчёт: A — стоимость заказа до отказа, B — сумма введённых позиций на отказ; C = A × 20 − B. Если C ≥ 5000, D = ceil(C / 20), иначе D = ceil(C / 10); E = ceil(D / 2). В комментарий пишется D, а для сотрудника — E.',
                'Модуль работает только для Wildberries и стоимости заказа от 250 ₽; иначе показывает ошибку. Формат комментария сохранён как у стандартного отказа.',
                'Модуль также добавлен в карточки заказов в корзине.'
            ]
        },
        {
            version: '2.1',
            date: '18.12.2026',
            title: 'Калькулятор сдачи из комментария и чистое меню',
            items: [
                'Калькулятор сдачи теперь учитывает сумму «взято …р» из комментария: если она указана, к оплате берётся она, иначе — фактическая сумма заказа; стоимость выбранных пакетов добавляется в обоих случаях.',
                'Расчёт из комментария работает в одиночной выдаче, в карточке каждого заказа в корзине и в общем расчёте сдачи корзины; при изменении комментария значения пересчитываются сразу.',
                'Исправлено дублирование пунктов левого меню: оно строится один раз и не дублируется при повторной инициализации.',
                'Полностью удалён шаблон комментария «Сво»; все операции проводятся кнопкой «Провести», а шаблоны только подставляют комментарий и сумму.',
                'Версия 2.1 — функции 2.0 сохранены.'
            ]
        },
        {
            version: '2.0',
            date: '17.12.2026',
            title: 'Стабильный релиз 2.0',
            items: [
                'Скрипт переведён на стабильную версию 2.0 и больше не помечается как BETA.',
                'В версию 2.0 включён весь предыдущий функционал: приёмка со сканером и голосовой озвучкой, обычные, габаритные (1г, 2г…), крупногабаритные (1кг, 2кг…) и составные (5+г) ячейки, выдача, корзина, касса, пакеты, история, база получателей, резервные копии, синхронизация с Яндекс Диском, темы и студия дизайна, новогодний режим и мобильная адаптация.',
                'При первом запуске показывается пользовательское соглашение и отказ от ответственности; после принятия оно больше не появляется, но его можно открыть из подвала сайта.',
                'После установки каждого нового обновления один раз показывается уведомление «Если вы видите это сообщение, значит авто обновление скрипта работает, ура!».',
                'Заказы с оплатой 0 ₽ (в том числе «Без оплаты») теперь тоже учитываются в счётчике «Выдано заказов» в «Итогах дня».',
                'В подвал сайта добавлены версия скрипта, контакты для жалоб и предложений (umpelevnikita98@gmail.com, ВКонтакте), реквизиты для добровольной поддержки автора, краткий отказ от ответственности и ссылка на пользовательское соглашение.'
            ]
        },
        {
            version: '1.6.4',
            date: '17.12.2026',
            title: 'Габаритные ячейки и пара «габарит+обычная» в приёмке',
            items: [
                'В сетку ячеек добавлена отдельная группа «Габаритные ячейки» (1г, 2г, …) — она не связана с крупногабаритными (1кг, …). Теперь в сетке три группы: обычные, габаритные и крупногабаритные.',
                'В панели «Ячейка в работе» при приёме на баланс добавлены кнопки «Габарит» и «Габарит+обычная».',
                'Кнопка «Габарит» выбирает минимальную свободную габаритную ячейку (1г, 2г и т. д.); обычная ячейка из предложения системы не занимается и остаётся свободной.',
                'Кнопка «Габарит+обычная» берёт обычную ячейку из текущего предложения системы (например, 5) и создаёт для неё составную ячейку 5+г: после принятия занимаются обе — и 5, и 5+г.',
                'Габаритные и составные ячейки не предлагаются автоматически: габаритная выбирается кнопкой или в сетке, составная — только кнопкой «Габарит+обычная».',
                'При выдаче, отказе и ручном освобождении занятость снимается и с обычной, и с габаритной/составной ячейки одновременно; это учитывается при выборе следующей ячейки и синхронизации.',
                'Версия 1.6.4 — функции приёмки, выдачи, корзины, кассы и пакетов сохранены.'
            ]
        },
        {
            version: '1.6.3',
            date: '16.12.2026',
            title: 'Мгновенный автоприём и постоянно активный сканер',
            items: [
                'Номер ячейки теперь озвучивается без слова «Ячейка»: при входе в приёмку и при каждом сканировании звучит только номер.',
                'После сканирования последнего места заказа кнопка «Скачать АПП и принять» нажимается сразу, без задержки на окончание озвучки.',
                'Поле сканера активируется сразу при входе в приёмку и остаётся активным после перерисовок; фокус у скрытого родного поля автоматически перехватывается.',
                'Если сканер всё же отправил код в родное поле сайта, он тоже обрабатывается: ячейка озвучивается, а полный заказ сразу принимается.',
                'Одноместный заказ принимается после первого сканирования, многоместный — после сканирования всех его мест; ручной ввод по-прежнему не озвучивается и не запускает автоприём.',
                'Версия 1.6.3 — тестовая сборка; функции приёмки, выдачи, корзины, кассы и пакетов сохранены.'
            ]
        },
        {
            version: '1.6.2',
            date: '16.12.2026',
            title: 'Автоприём по сканеру и голосовая озвучка ячейки',
            items: [
                'В приёмке на баланс сканер теперь можно вести по позициям: каждое сканирование отмечает ровно одно место заказа.',
                'Когда отсканированы все места заказа, автоматически нажимается «Скачать АПП и принять»; после загрузки страницы выбирается следующая свободная ячейка, и её номер сразу озвучивается.',
                'При входе в приёмку голосом проговаривается номер активной ячейки, а в момент сканирования — ячейка, в которую принимается заказ.',
                'Ручной ввод штрихкода не включает голосовую озвучку и не запускает автоприём — он работает как раньше.',
                'Ввод сканера отличается от ручного по скорости набора: быстрая последовательность символов с Enter считается сканированием, обычный набор — ручным вводом.',
                'Версия 1.6.2 — тестовая сборка; функции приёмки, выдачи, корзины, кассы и пакетов сохранены.'
            ]
        },
        {
            version: '1.6.1',
            date: '16.12.2026',
            title: 'Полное скрытие старого интерфейса до готовности нового',
            items: [
                'Загрузочный экран теперь создаётся в самой первой строке запуска — раньше всех остальных модулей и даже раньше мобильной разметки.',
                'До готовности нового интерфейса скрыт не только body, но и все его дочерние элементы, шапка, подвал и боковое меню; старый интерфейс не может проступить через дочерние элементы.',
                'Загрузочный экран удерживается до полной загрузки страницы, появления новой оболочки и завершения отложенных модулей, а затем плавно исчезает.',
                'Проверено на реальном сайте с ранним внедрением скрипта: покадрово нет ни одного кадра со старым интерфейсом.',
                'Версия 1.6.1 — исправление загрузки; функции приёмки, выдачи, корзины, кассы и пакетов сохранены.'
            ]
        },
        {
            version: '1.6',
            date: '16.12.2026',
            title: 'Загрузка без мелькания старого интерфейса',
            items: [
                'Исправлен запуск на самом раннем этапе загрузки: если html-элемент ещё не создан, скрипт больше не падает, а ждёт его появления и сразу показывает загрузочный экран.',
                'Старая оболочка сайта скрыта с первого кадра: загрузочный экран создаётся раньше всех остальных модулей, а новая тема применяется до его снятия.',
                'Загрузка проверена на настоящем сайте operator.multi-point.org под своей учётной записью: в покадровой записи нет ни одного кадра со старым интерфейсом — только экран загрузки и сразу новый дизайн.',
                'В «Заказах в работе» иконки маркетплейсов теперь добавляются во все списки страницы («Просмотрено но не выдано» и «Просмотрено но не принято»).',
                'Версия 1.6 — тестовая сборка; функции приёмки, выдачи, корзины, кассы и пакетов сохранены.'
            ]
        },
        {
            version: '1.5.5',
            date: '16.12.2026',
            title: 'Иконки маркетплейсов в «Заказе в работе» и «Инвентаризации»',
            items: [
                'В разделах «Заказы в работе» и «Инвентаризация» теперь показываются фирменные иконки маркетплейсов и цветные полосы, как в приёмке и выдаче.',
                'Иконки автоматически подхватываются при перерисовке списка сайтом; работают фирменные цвета и загруженные в дизайне свои иконки.',
                'Устранено кратковременное появление старого интерфейса при загрузке: загрузочный экран теперь создаётся при любом момент запуска скрипта и скрывает старую оболочку до применения новой темы.',
                'Версия 1.5.5 — тестовая сборка; функции приёмки, выдачи, корзины, кассы и пакетов сохранены.'
            ]
        },
        {
            version: '1.5-beta',
            date: '16.12.2026',
            title: 'Тёмная тема и полноэкранная студия дизайна',
            items: [
                'Слева сверху появилась панель оформления: ползунок светлой/тёмной темы и кнопка «Дизайн».',
                'Кнопка «Дизайн» открывает полноэкранную студию с живым предпросмотром основных окон: приёмка, выдача, корзина и касса.',
                'В студии можно выбрать один из готовых акцентов или свой цвет, смешать два цвета в нужной пропорции и изменить скругление карточек, панелей, кнопок и полей.',
                'Пункты меню в предпросмотре рабочие: «Приёмка», «Выдача», «Корзина», «Касса» и «Дополнительно» переключают содержимое по клику.',
                'Добавлены свой фон рабочего стола с настройкой размытия и загрузка собственных иконок для каждого маркетплейса (WB, Ozon, Яндекс Маркет, Авито, Золотое яблоко, AliExpress, КГ и МП).',
                'В дизайне появилась кнопка включения и отключения сезонной темы; она сразу скрывает или возвращает снег, снеговика, гирлянды и новогодний баннер.',
                'Исправлена тёмная тема: убраны светлые подложки у «Итогов дня» и белые фоны вокруг иконок маркетплейсов, весь текст в строках стал читаемым.',
                'Цвета акцентов больше не перекрашивают иконки маркетплейсов — используются только фирменные цвета или загруженные иконки.',
                'Зимний пейзаж растягивается на весь экран и больше не обрывается по краям; снежинки летят по всей площади.',
                'Настройки темы, цветов, фона, иконок и скруглений сохраняются автоматически и применяются сразу после изменения.',
                'Ускорен запуск: критический экран загрузки учитывает выбранную тему, старый интерфейс скрыт до отрисовки нового, а необязательные модули запускаются после первых кадров.',
                'Версия 1.5-beta — тестовая сборка с новой кастомизацией; функции приёмки, выдачи, корзины, кассы и пакетов сохранены.'
            ]
        },
        {
            version: '1.4.15-beta',
            date: '15.12.2026',
            title: 'Снег на кнопках и живой снеговик',
            items: [
                'Снеговик в зимнем пейзаже стал интерактивным: по клику на него голова подпрыгивает и слегка покачивается, а вокруг взлетают снежинки.',
                'На основные кнопки добавлены снежные шапки: «Скачать АПП и принять» в приёмке, «Провести» в одиночной выдаче, «Провести все» в корзине и «Присвоить» в списке выдачи.',
                'Снег на кнопках — чисто декоративный слой: он не перехватывает нажатия и автоматически исчезает после 31 января.',
                'Версия 1.4.15-beta — стабильная (последнее число кратно 5); новогодний режим по-прежнему включается с 1 декабря по 31 января.'
            ]
        },
        {
            version: '1.4.10-beta',
            date: '15.12.2026',
            title: 'Красивая шапка, зимний пейзаж и спокойные пожелания',
            items: [
                'Новогодняя шапка на логотипе перерисована: теперь это узнаваемый красный колпак с белой меховой опушкой и белым помпоном на кончике.',
                'Шапка аккуратно сидит на верхнем правом углу логотипа, не закрывает букву M и не заезжает на надпись MultiPoint.',
                'Логотип в шапке сайта выровнен по центру по вертикали, поэтому шапка помещается целиком и на компьютере, и на телефоне.',
                'На фоне справа появился зимний пейзаж: заснеженные холмы, ели, луна, звёзды и снеговик в шапке и красном шарфе; по низу экрана тянутся снежные сугробы.',
                'В поздравлении теперь 18 фраз, и они меняются гораздо реже — раз в 2 минуты, чтобы не отвлекать от работы.',
                'Новогодний режим по-прежнему включается автоматически с 1 декабря по 31 января; версия 1.4.10-beta — стабильная.'
            ]
        },
        {
            version: '1.4.5-beta',
            date: '15.12.2026',
            title: 'Новогодний режим',
            items: [
                'С 1 декабря по 31 января автоматически включается новогодний режим: падающие снежинки, красная шапка на логотипе и праздничный баннер «С Новым годом!».',
                'В баннере меняются новогодние приколы и пожелания; по нажатию на баннер можно устроить снежный залп и получить случайное пожелание.',
                'Снежинки не перехватывают клики и не мешают работе; при включённом «уменьшенном движении» анимация отключается.',
                'После 31 января украшения автоматически исчезают, а 1 декабря включаются снова.',
                'Версия 1.4.5-beta — стабильная (последнее число кратно 5); в неё входят исправление освобождения ячеек из 1.4.0-beta и обновлённый дизайн из 1.3.6-testing.'
            ]
        },
        {
            version: '1.4.0-beta',
            date: '15.12.2026',
            title: 'Стабильная сборка: освобождение ячеек и новый дизайн',
            items: [
                'Стабильная версия 1.4.0-beta собрана на основе 1.3.6-testing: в неё вошли обновлённый градиентный фон, шапка с эффектом стекла, карточки с выразительными тенями, иконки меню в плашках, градиент активного пункта и обновлённые кнопки.',
                'Исправлено освобождение ячеек при выдаче через корзину: после успешного проведения каждого заказа ячейка и счётчики освобождаются, а запись истории получает статус «выдан».',
                'Исправлено освобождение ячеек при одиночной выдаче: ответы setHandover обрабатываются и через fetch, и через XMLHttpRequest; записи сопоставляются по штрихкоду, parcel_id и номеру заказа, включая ячейки, назначенные кнопкой «Присвоить».',
                'При отказе от заказа ячейка также освобождается, а позиции получают статус «отказ».',
                'Занятость ячейки после освобождения пересчитывается по активной истории, поэтому старые расхождения счётчиков не оставляют ячейку занятой.',
                'Нумерация: 1.4.0-beta — стабильная версия (последнее число кратно 5); тестовые сборки вроде 1.3.6-testing остаются необязательными.'
            ]
        },
        {
            version: '1.3.6-testing',
            date: '15.12.2026',
            title: 'Тестовая сборка: свежий дизайн и правила версий',
            items: [
                'ТЕСТОВАЯ СБОРКА — устанавливается по желанию. Она не заменяет стабильную версию 1.3.5-beta: стабильный файл MultipointColor.user.js остаётся без изменений.',
                'Правило версий: стабильные сборки получают номера вида 1.4.0-beta, 1.4.5-beta и т. д. (последнее число кратно 5). Тестовые сборки получают номера вида 1.3.6-testing (последнее число не кратно 5) и являются необязательными.',
                'Тестовая ветка обновляется по отдельному файлу MultipointColor-testing.user.js и не попадает в стабильную ветку автоматически.',
                'Дизайн: добавлен мягкий градиентный фон, шапка с лёгким эффектом стекла, более выразительные тени карточек и обновлённые скругления.',
                'Пункты левого меню получили иконки в мягких плашках и градиент активного пункта; кнопки, карточки списков и блок «Обновления» стали аккуратнее.',
                'В окне «Обновления» добавлено примечание о тестовой сборке и правилах нумерации версий, а также ссылка для возврата на стабильную ветку.'
            ]
        },
        {
            version: '1.3.5-beta',
            date: '15.12.2026',
            title: 'Обновления и автообновление с GitHub',
            items: [
                'Версия изменена на 1.3.5-beta. Скрипт настроен на автообновление из GitHub: добавлены @updateURL, @downloadURL и доступ к raw.githubusercontent.com.',
                'В меню «Дополнительно» добавлен пункт «Обновления».',
                'В окне «Обновления» можно проверить последнюю версию на GitHub, посмотреть патчноуты всех версий и запустить обновление.',
                'Обновление открывает страницу установки Tampermonkey: там нужно подтвердить замену версии. Пользовательские данные и настройки сохраняются.'
            ]
        },
        {
            version: '1.3.4-mobile',
            date: '15.12.2026',
            title: 'Калькулятор сдачи и чистка выдачи',
            items: [
                'В одиночной выдаче справа от блока «Оплата» добавлен калькулятор сдачи: вводится сумма от клиента, показывается сдача или недостача.',
                'Добавлена подсказка для ровной сдачи с шагом 50 ₽: по нажатию нужная сумма автоматически подставляется в поле.',
                'В корзине калькулятор сдачи добавлен справа к каждому заказу и отдельно к общей стоимости всей корзины; выбранные пакеты учитываются в сумме.',
                'Убраны серая подложка у корзины и белая полоса в одиночной выдаче.'
            ]
        },
        {
            version: '1.3.3-mobile',
            date: '15.12.2026',
            title: 'Присвоение ячеек, звук приёмки и крупные суммы',
            items: [
                'В списке заказов на выдачу для заказов без ячейки добавлена кнопка «Присвоить» с выбором ячейки из сетки.',
                'После присвоения заказ со всеми данными сохраняется в ячейке и истории; обновляются занятость ячеек, поиск и счётчики.',
                'Добавлен звуковой сигнал успешной приёмки заказа.',
                'Суммы к оплате в списках, корзине, выдаче и кассе выделены сильнее: шрифт увеличен на 50%.'
            ]
        },
        {
            version: '1.3.2-mobile',
            date: '15.12.2026',
            title: 'Остаток в кассе и прокрутка мобильного меню',
            items: [
                'В «Итоги дня» добавлена строка «В кассе» с текущим остатком наличных; показатель обновляется после операций, инкассаций и корректировок.',
                'Исправлена прокрутка левого меню на телефоне: все пункты меню прокручиваются вместе с «Итогами дня».'
            ]
        },
        {
            version: '1.3.1-mobile',
            date: '15.12.2026',
            title: 'Мобильная адаптация',
            items: [
                'Добавлена адаптация для телефонов (Android и iPhone): мобильное меню-шторка, нижняя панель приёмки, полноэкранные окна и касса.',
                'Сделаны адаптивные списки, таблицы, кнопки и поля ввода; на телефоне отключён автофокус поиска.',
                'Добавлены надёжные способы копирования через буфер обмена или системное меню «Поделиться», а также резервное хранение данных при отсутствии GM-хранилища.'
            ]
        },
        {
            version: '1.3.0f-sync',
            date: '14.12.2026',
            title: 'Синхронизация с Яндекс Диском',
            items: [
                'Добавлена синхронизация через Яндекс Диск: история, ячейки, касса, пакеты, настройки сетки и модулей хранятся в одном JSON-файле в папке приложения.',
                'Добавлены автосинхронизация, ручная синхронизация, объединение данных с разных устройств и статус последней синхронизации.',
                'OAuth-токен Яндекса хранится только в текущем браузере и не попадает в резервные копии.'
            ]
        },
        {
            version: '1.3.0f',
            date: '14.12.2026',
            title: 'Отчёты по выдаче: скриншот и текст',
            items: [
                'В одиночной выдаче и в корзине добавлены кнопки «Скриншот» и «Текст» для быстрого отчёта по заказу.',
                'Скриншот копируется в буфер обмена или скачивается файлом; текстовый отчёт копируется в буфер.',
                'В отчёт входят данные заказа, получатель, телефон, ячейка, сумма, оплата, комментарий, пакеты и время.'
            ]
        },
        {
            version: '1.3.0e',
            date: '14.12.2026',
            title: 'Подсчёт выданных заказов',
            items: [
                'Исправлен подсчёт показателя «Выдано заказов» в «Итогах дня»: теперь учитываются успешные операции в кассе за сегодня.'
            ]
        },
        {
            version: '1.3.0d',
            date: '14.12.2026',
            title: 'Центрирование экранов и положение панелей',
            items: [
                'Панель «Ячейка в работе» возвращена на прежнее место справа.',
                'Основные экраны страницы (приёмка у курьера, выдача, корзина, главная) выровнены по центру окна браузера; левое меню остаётся слева.',
                '«Итоги дня» закреплены в левом меню; контейнер переведён на адаптивную трёхколоночную сетку.'
            ]
        },
        {
            version: '1.3.0c',
            date: '14.12.2026',
            title: 'Итоги дня в меню и центрирование окон',
            items: [
                '«Итоги дня» встроены в левое меню и прокручиваются вместе с ним.',
                'Плавающие панели и модальные окна центрируются относительно всего окна браузера.',
                'Версия скрипта отображается в меню и в менеджере модулей.'
            ]
        }
    ];
    const ARCHIVE_AFTER_DAYS = 13;
    const KG_PRICE_PER_KG = 20;
    const BACKUP_FORMAT = 'mp-assistant-backup';

    const DEFAULT_MODULES = {
        acceptance: true,
        issuance: true,
        autocalc: true,
        cash: true,
        history: true,
        tools: true,
        recipientCellSuggest: true
    };

    let syncApplying = false;
    let syncReady = false;

    const GM_FALLBACK_PREFIX = 'mp_gm_fallback:';
    const GM = {
        get(key, def) {
            try {
                if (typeof GM_getValue === 'function') {
                    const v = GM_getValue(key, undefined);
                    return v === undefined ? def : v;
                }
                const raw = localStorage.getItem(GM_FALLBACK_PREFIX + key);
                if (raw === null) return def;
                try { return JSON.parse(raw); } catch (e) { return raw; }
            } catch (e) {
                return def;
            }
        },
        set(key, val) {
            try {
                if (typeof GM_setValue === 'function') GM_setValue(key, val);
                else localStorage.setItem(GM_FALLBACK_PREFIX + key, JSON.stringify(val));
            } catch (e) {
                console.error('[MP] GM_setValue', key, e);
            }
            try {
                if (typeof onLocalSyncDataChanged === 'function') onLocalSyncDataChanged(key);
            } catch (e) { /* не ломаем сохранение данных */ }
        },
        del(key) {
            try {
                if (typeof GM_deleteValue === 'function') GM_deleteValue(key);
                else localStorage.removeItem(GM_FALLBACK_PREFIX + key);
            } catch (e) {
                console.error('[MP] GM_deleteValue', key, e);
            }
        },
        list() {
            try {
                if (typeof GM_listValues === 'function') return GM_listValues();
                return Object.keys(localStorage)
                    .filter(k => k.indexOf(GM_FALLBACK_PREFIX) === 0)
                    .map(k => k.slice(GM_FALLBACK_PREFIX.length));
            } catch (e) {
                return [];
            }
        }
    };

    // ============================================================
    // 1.1. ОФОРМЛЕНИЕ: ТЕМА, АКЦЕНТ, СКРУГЛЕНИЯ
    // ============================================================

    const UI_PREFS_KEY = 'mp_ui_prefs';
    const UI_DEFAULT_PREFS = {
        theme: 'light', accent: '#5b5bd6', accent2: '#7c3aed', accentMix: 0, radius: 16,
        icons: {}, backgroundImage: '', backgroundBlur: 0, seasonal: null
    };
    const UI_MP_ICONS = [
        { key: 'wb', label: 'WB', title: 'Wildberries' },
        { key: 'ozon', label: 'OZ', title: 'Ozon' },
        { key: 'yandex', label: 'ЯМ', title: 'Яндекс Маркет' },
        { key: 'avito', label: 'A', title: 'Авито' },
        { key: 'goldapple', label: 'ЗЯ', title: 'Золотое яблоко' },
        { key: 'aliexpress', label: 'Ali', title: 'AliExpress' },
        { key: 'kg', label: 'КГ', title: 'Крупногабарит' },
        { key: 'other', label: 'МП', title: 'Маркетплейс не определён' }
    ];
    const UI_ACCENTS = [
        { name: 'Индиго', color: '#5b5bd6' },
        { name: 'Фиолет', color: '#7c3aed' },
        { name: 'Синий', color: '#2563eb' },
        { name: 'Бирюза', color: '#0891b2' },
        { name: 'Зелёный', color: '#16a34a' },
        { name: 'Оранж', color: '#ea580c' },
        { name: 'Роза', color: '#e11d48' },
        { name: 'Графит', color: '#475569' }
    ];
    const UI_THEME_LIGHT = {
        '--mpc-bg': '#f4f6fb', '--mpc-surface': '#ffffff', '--mpc-surface-2': '#f8faff',
        '--mpc-surface-3': '#f1f4fb', '--mpc-line': '#e3e8f2', '--mpc-line-2': '#d3dbea',
        '--mpc-ink': '#1f2937', '--mpc-ink-2': '#55637a', '--mpc-ink-3': '#8a97aa',
        '--mpc-violet': '#7c3aed',
        '--mpc-success': '#1f9d6a', '--mpc-success-2': '#178357',
        '--mpc-success-soft': '#e9f8f1', '--mpc-success-line': '#c8eedd',
        '--mpc-warning': '#c8870a', '--mpc-warning-soft': '#fff6e5', '--mpc-warning-line': '#f1dfb4',
        '--mpc-danger': '#d9534f', '--mpc-danger-2': '#b8403c',
        '--mpc-danger-soft': '#fdeeee', '--mpc-danger-line': '#f4cfcd',
        '--mpc-info': '#3b82f6', '--mpc-info-soft': '#eaf2ff', '--mpc-info-line': '#cfe0ff',
        '--mpc-shadow': '0 18px 50px rgba(31, 41, 55, .16)',
        '--mpc-shadow-2': '0 6px 20px rgba(31, 41, 55, .08)',
        '--mpc-shadow-3': '0 2px 8px rgba(31, 41, 55, .06)'
    };
    const UI_THEME_DARK = {
        '--mpc-bg': '#0b1220', '--mpc-surface': '#121c2f', '--mpc-surface-2': '#0f1829',
        '--mpc-surface-3': '#1a2740', '--mpc-line': '#24344e', '--mpc-line-2': '#344867',
        '--mpc-ink': '#e8eefc', '--mpc-ink-2': '#b6c5dc', '--mpc-ink-3': '#8497b3',
        '--mpc-violet': '#a78bfa',
        '--mpc-success': '#2ec48f', '--mpc-success-2': '#1f9d6a',
        '--mpc-success-soft': '#102b23', '--mpc-success-line': '#1f4d3f',
        '--mpc-warning': '#e6ad27', '--mpc-warning-soft': '#2c2311', '--mpc-warning-line': '#4d3c1c',
        '--mpc-danger': '#f17872', '--mpc-danger-2': '#d9534f',
        '--mpc-danger-soft': '#301a1c', '--mpc-danger-line': '#512b2f',
        '--mpc-info': '#60a5fa', '--mpc-info-soft': '#13243e', '--mpc-info-line': '#243c60',
        '--mpc-shadow': '0 18px 55px rgba(0, 0, 0, .45)',
        '--mpc-shadow-2': '0 8px 24px rgba(0, 0, 0, .32)',
        '--mpc-shadow-3': '0 2px 10px rgba(0, 0, 0, .22)'
    };

    function uiHexToRgb(hex) {
        const m = String(hex || '').match(/^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
        return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : [91, 91, 214];
    }

    function uiRgbToHex(rgb) {
        return '#' + rgb.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
    }

    function uiMix(hexA, hexB, amount) {
        const a = uiHexToRgb(hexA);
        const b = uiHexToRgb(hexB);
        const t = Math.max(0, Math.min(1, Number(amount) || 0));
        return uiRgbToHex([0, 1, 2].map(i => a[i] + (b[i] - a[i]) * t));
    }

    function uiIsSafeImageDataUrl(value) {
        return /^data:image\/(png|jpe?g|webp|gif);base64,[a-z0-9+/=\s]+$/i.test(String(value || ''));
    }

    function normalizeUiPrefs(raw) {
        const src = raw && typeof raw === 'object' ? raw : {};
        const theme = src.theme === 'dark' ? 'dark' : 'light';
        const accent = /^#[0-9a-f]{6}$/i.test(String(src.accent || ''))
            ? String(src.accent).toLowerCase()
            : UI_DEFAULT_PREFS.accent;
        const accent2 = /^#[0-9a-f]{6}$/i.test(String(src.accent2 || ''))
            ? String(src.accent2).toLowerCase()
            : UI_DEFAULT_PREFS.accent2;
        let accentMix = parseInt(src.accentMix, 10);
        if (!Number.isFinite(accentMix)) accentMix = UI_DEFAULT_PREFS.accentMix;
        accentMix = Math.max(0, Math.min(100, accentMix));
        let radius = parseInt(src.radius, 10);
        if (!Number.isFinite(radius)) radius = UI_DEFAULT_PREFS.radius;
        radius = Math.max(0, Math.min(24, radius));
        const icons = {};
        const srcIcons = src.icons && typeof src.icons === 'object' ? src.icons : {};
        UI_MP_ICONS.forEach(({ key }) => {
            if (uiIsSafeImageDataUrl(srcIcons[key])) icons[key] = String(srcIcons[key]);
        });
        const backgroundImage = uiIsSafeImageDataUrl(src.backgroundImage) ? String(src.backgroundImage) : '';
        let backgroundBlur = parseInt(src.backgroundBlur, 10);
        if (!Number.isFinite(backgroundBlur)) backgroundBlur = UI_DEFAULT_PREFS.backgroundBlur;
        backgroundBlur = Math.max(0, Math.min(40, backgroundBlur));
        const seasonal = src.seasonal === true ? true : (src.seasonal === false ? false : null);
        return { theme, accent, accent2, accentMix, radius, icons, backgroundImage, backgroundBlur, seasonal };
    }

    function getUiPrefs() {
        return normalizeUiPrefs(GM.get(UI_PREFS_KEY, UI_DEFAULT_PREFS));
    }

    function saveUiPrefs(raw) {
        const prefs = normalizeUiPrefs(raw);
        GM.set(UI_PREFS_KEY, prefs);
        applyUiPreferences(prefs);
        return prefs;
    }

    function applyUiPreferences(raw) {
        const prefs = normalizeUiPrefs(raw);
        const root = document.documentElement;
        if (!root) return prefs;
        const dark = prefs.theme === 'dark';
        const base = dark ? UI_THEME_DARK : UI_THEME_LIGHT;
        const accent = uiMix(prefs.accent, prefs.accent2, prefs.accentMix / 100);

        Object.keys(base).forEach(name => root.style.setProperty(name, base[name]));
        root.style.setProperty('--mpc-primary', accent);
        root.style.setProperty('--mpc-primary-2', uiMix(accent, '#000000', 0.18));
        root.style.setProperty('--mpc-primary-soft', dark ? uiMix(accent, '#0b1220', 0.78) : uiMix(accent, '#ffffff', 0.88));
        root.style.setProperty('--mpc-primary-line', dark ? uiMix(accent, '#0b1220', 0.52) : uiMix(accent, '#ffffff', 0.70));
        root.style.setProperty('--mpc-violet-soft', dark ? uiMix(UI_THEME_DARK['--mpc-violet'], '#0b1220', 0.78) : '#f3edff');
        root.style.setProperty('--mpc-primary-rgb', uiHexToRgb(accent).join(', '));
        root.style.setProperty('--mpc-radius', prefs.radius + 'px');
        root.style.setProperty('--mpc-radius-2', Math.max(0, prefs.radius - 4) + 'px');
        root.style.setProperty('--mpc-radius-3', Math.max(0, prefs.radius - 7) + 'px');
        UI_MP_ICONS.forEach(({ key }) => {
            const icon = prefs.icons[key];
            root.style.setProperty('--mp-mp-icon-' + key, icon ? 'url("' + icon + '")' : 'none');
            root.classList.toggle('mp-has-icon-' + key, !!icon);
        });
        if (prefs.backgroundImage) {
            root.style.setProperty('--mpc-custom-bg', 'url("' + prefs.backgroundImage + '")');
            root.classList.add('mp-has-custom-bg');
        } else {
            root.style.removeProperty('--mpc-custom-bg');
            root.classList.remove('mp-has-custom-bg');
        }
        root.style.setProperty('--mpc-bg-blur', prefs.backgroundBlur + 'px');
        root.dataset.mpUiTheme = prefs.theme;
        root.dataset.mpUiAccent = accent;
        root.dataset.mpUiRadius = String(prefs.radius);
        root.style.colorScheme = dark ? 'dark' : 'light';
        return prefs;
    }

    applyUiPreferences(getUiPrefs());

    // Если рядом со старым скриптом установлен мост переноса, он кладёт
    // резервную копию в localStorage. Забираем её только в пустое хранилище.
    const LEGACY_BRIDGE_KEYS = ['mp_legacy_migration_v1', 'mp_legacy_bridge_v1'];
    (function importLegacyBridgeOnBoot() {
        try {
            const hasCore = GM.get('mp_item_history', null) !== null ||
                GM.get('mp_cash_transactions', null) !== null ||
                GM.get('mp_packages', null) !== null;
            if (hasCore) return;
            for (const bridgeKey of LEGACY_BRIDGE_KEYS) {
                const raw = localStorage.getItem(bridgeKey);
                if (!raw) continue;
                const parsed = JSON.parse(raw);
                const data = parsed && parsed.data && typeof parsed.data === 'object' ? parsed.data : parsed;
                if (!data || typeof data !== 'object') continue;
                let imported = 0;
                Object.keys(data).forEach(key => {
                    if (key.indexOf('mp_') !== 0 || key.indexOf('mp_legacy_') === 0 || key.indexOf('mp_yandex_') === 0) return;
                    if (key === 'mp_last_pre_import' || key === 'mp_panel_state' ||
                        key === 'mp_order_panel_state' || key === 'mp_accept_panel_state') return;
                    if (data[key] === undefined) return;
                    GM.set(key, data[key]);
                    imported++;
                });
                if (imported) {
                    localStorage.removeItem(bridgeKey);
                    console.log('[MultipointColor] Перенесено ключей из моста:', imported);
                    break;
                }
            }
        } catch (e) {
            console.warn('[MultipointColor] Не удалось прочитать мост переноса:', e);
        }
    })();

    let moduleSettings = Object.assign({}, DEFAULT_MODULES, GM.get('mp_module_settings', {}));
    Object.keys(moduleSettings).forEach(key => {
        if (!(key in DEFAULT_MODULES)) delete moduleSettings[key];
    });
    function saveModuleSettings() {
        GM.set('mp_module_settings', moduleSettings);
    }

    function escHtml(s) {
        return String(s == null ? '' : s)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function escAttr(s) {
        return escHtml(s);
    }

    function normText(s) {
        return String(s == null ? '' : s).toLowerCase().replace(/ё/g, 'е');
    }

    function digitsOnly(s) {
        return String(s == null ? '' : s).replace(/\D/g, '');
    }

    function toNumber(v) {
        const n = parseFloat(String(v == null ? '' : v).replace(/\s/g, '').replace(',', '.'));
        return isNaN(n) ? 0 : n;
    }

    function money(n) {
        return (Math.round((Number(n) || 0) * 100) / 100).toLocaleString('ru-RU') + 'р';
    }

    function cashMoney(n) {
        return (Math.round((Number(n) || 0) * 100) / 100).toLocaleString('ru-RU');
    }

    function pad2(n) {
        return String(n).padStart(2, '0');
    }

    function todayKey() {
        const d = new Date();
        return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
    }

    function formatDate(ts) {
        const d = new Date(Number(ts) || 0);
        return pad2(d.getDate()) + '.' + pad2(d.getMonth() + 1) + '.' + d.getFullYear();
    }

    function formatDateTime(ts) {
        const d = new Date(Number(ts) || 0);
        return pad2(d.getDate()) + '.' + pad2(d.getMonth() + 1) + '.' + d.getFullYear() +
            ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    }

    function todayRange() {
        const now = new Date();
        const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
        return { start, end: Date.now() };
    }

    function mondayOfWeek(ts) {
        const d = new Date(ts);
        const day = d.getDay();
        const diff = (day === 0 ? -6 : 1) - day;
        d.setDate(d.getDate() + diff);
        d.setHours(0, 0, 0, 0);
        return d.getTime();
    }

    function parseLocaleDate(str) {
        if (!str || typeof str !== 'string') return null;
        let m = str.match(/(\d{1,2})\.(\d{1,2})\.(\d{4})(?:[,\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
        if (m) return new Date(+m[3], +m[2] - 1, +m[1], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)).getTime();
        m = str.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})(?:,?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?)?/i);
        if (m) {
            let h = +(m[4] || 0);
            if (m[7]) {
                const pm = m[7].toUpperCase() === 'PM';
                if (pm && h < 12) h += 12;
                if (!pm && h === 12) h = 0;
            }
            return new Date(+m[3], +m[1] - 1, +m[2], h, +(m[5] || 0), +(m[6] || 0)).getTime();
        }
        const t = Date.parse(str);
        return isNaN(t) ? null : t;
    }

    function getAcceptedTs(item) {
        if (typeof item.acceptedTs === 'number') return item.acceptedTs;
        return parseLocaleDate(item.acceptedAt || item.timestamp);
    }

    function getIssuedTs(item) {
        if (typeof item.issuedTs === 'number') return item.issuedTs;
        return parseLocaleDate(item.issuedAt);
    }

    function isItemIssued(item) {
        return !!item && (item.status === 'выдан' || item.status === 'выдача' || !!item.issuedAt);
    }

    function isItemArchived(item, now) {
        if (!isItemIssued(item)) return false;
        const ts = getAcceptedTs(item);
        if (ts == null) return false;
        return ts <= (now || Date.now()) - ARCHIVE_AFTER_DAYS * 86400000;
    }

    function detectMarketplace(text) {
        const t = String(text || '').toLowerCase();
        if (/wildberries|вайлдберриз|вайлдберрис|(^|[^a-zа-я])(wb|вб)([^a-zа-я]|$)/.test(t)) return 'ВБ';
        if (/ozon|озон/.test(t)) return 'O-н';
        if (/avito|авито/.test(t)) return 'Авито';
        if (/золотое\s*яблоко|(^|[^a-zа-я])зя([^a-zа-я]|$)/.test(t)) return 'ЗЯ';
        if (/яндекс\s*маркет|yandex\s*market|(^|[^a-zа-я])ям([^a-zа-я]|$)/.test(t)) return 'ЯМ';
        if (/aliexpress|ali[\s-]*express|али[\s-]*экспресс|(^|[^a-zа-я])(ali|али)([^a-zа-я]|$)/.test(t)) return 'Али';
        if (/крупногабарит/.test(t)) return 'КГ';
        return 'Другое';
    }

    // ============================================================
    // 2. УВЕДОМЛЕНИЯ
    // ============================================================

    let notifHost = null;
    let lastNotif = { text: '', at: 0 };

    function showNotification(text, type) {
        const msg = String(text == null ? '' : text);
        const now = Date.now();
        if (msg === lastNotif.text && now - lastNotif.at < 1500) return;
        lastNotif = { text: msg, at: now };

        if (!notifHost || !notifHost.isConnected) {
            notifHost = document.createElement('div');
            notifHost.id = 'mp-toast-host';
            document.body.appendChild(notifHost);
        }
        const el = document.createElement('div');
        el.className = 'mp-toast' + (type ? ' mp-toast-' + type : '');
        el.textContent = msg;
        notifHost.appendChild(el);
        requestAnimationFrame(() => el.classList.add('mp-toast-show'));
        setTimeout(() => {
            el.classList.remove('mp-toast-show');
            setTimeout(() => el.remove(), 250);
        }, 3600);
    }

    // ============================================================
    // 3. СТИЛИ
    // ============================================================

    function ensureStyles() {
        if (document.getElementById('mp-styles')) return;
        const st = document.createElement('style');
        st.id = 'mp-styles';
        st.textContent = `
            :root {
                --mpc-font: "Segoe UI", "Inter", -apple-system, BlinkMacSystemFont, Roboto, Arial, sans-serif;
                --mpc-bg: #f4f6fb;
                --mpc-surface: #ffffff;
                --mpc-surface-2: #f8faff;
                --mpc-surface-3: #f1f4fb;
                --mpc-line: #e3e8f2;
                --mpc-line-2: #d3dbea;
                --mpc-ink: #1f2937;
                --mpc-ink-2: #55637a;
                --mpc-ink-3: #8a97aa;
                --mpc-primary: #5b5bd6;
                --mpc-primary-2: #4747c2;
                --mpc-primary-soft: #eef0ff;
                --mpc-primary-line: #d9dcff;
                --mpc-violet: #7c3aed;
                --mpc-violet-soft: #f3edff;
                --mpc-success: #1f9d6a;
                --mpc-success-2: #178357;
                --mpc-success-soft: #e9f8f1;
                --mpc-success-line: #c8eedd;
                --mpc-warning: #c8870a;
                --mpc-warning-soft: #fff6e5;
                --mpc-warning-line: #f1dfb4;
                --mpc-danger: #d9534f;
                --mpc-danger-2: #b8403c;
                --mpc-danger-soft: #fdeeee;
                --mpc-danger-line: #f4cfcd;
                --mpc-info: #3b82f6;
                --mpc-info-soft: #eaf2ff;
                --mpc-info-line: #cfe0ff;
                --mpc-radius: 16px;
                --mpc-radius-2: 12px;
                --mpc-radius-3: 9px;
                --mpc-shadow: 0 18px 50px rgba(31, 41, 55, .16);
                --mpc-shadow-2: 0 6px 20px rgba(31, 41, 55, .08);
                --mpc-shadow-3: 0 2px 8px rgba(31, 41, 55, .06);
            }

            #mp-toast-host {
                position: fixed; left: 18px; bottom: 18px; z-index: 10060;
                display: flex; flex-direction: column; gap: 8px; pointer-events: none;
                font-family: var(--mpc-font);
            }
            .mp-toast {
                background: rgba(255, 255, 255, .98); color: var(--mpc-ink); padding: 11px 14px; border-radius: 11px;
                box-shadow: 0 10px 28px rgba(31, 41, 55, .16); font-size: 12.5px; line-height: 1.4;
                max-width: 360px; opacity: 0; transform: translateY(8px);
                transition: opacity .2s ease, transform .2s ease; pointer-events: auto;
                border: 1px solid var(--mpc-line); border-left: 3px solid var(--mpc-primary);
            }
            .mp-toast-show { opacity: 1; transform: translateY(0); }
            .mp-toast-ok { border-left-color: var(--mpc-success); }
            .mp-toast-warn { border-left-color: var(--mpc-warning); }
            .mp-toast-err { border-left-color: var(--mpc-danger); }

            .mp-hidden { display: none !important; }
            .mp-native-hidden { display: none !important; }

            /* ================= Панель приёма ================= */
            #mp-accept-panel {
                position: fixed; right: 20px; top: 118px; width: 318px;
                max-width: calc(100vw - 16px);
                background: var(--mpc-surface); color: var(--mpc-ink);
                border: 1px solid var(--mpc-line); border-radius: var(--mpc-radius);
                box-shadow: var(--mpc-shadow); z-index: 9000;
                font-family: var(--mpc-font); font-size: 13px; overflow: hidden;
                max-height: 86vh; display: flex; flex-direction: column;
            }
            #mp-accept-panel *, #mp-order-panel *, .mp-modal *, #mp-list-toolbar *,
            .mp-smart-toolbar *, #mp-cart-ui *, #mp-menu-wrap *, #mp-cells-modal * { box-sizing: border-box; }

            #mp-accept-header {
                display: flex; align-items: center; justify-content: space-between;
                padding: 12px 14px; cursor: move; user-select: none; font-weight: 700;
                font-size: 13px; letter-spacing: .01em; color: #fff;
                background: linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%);
            }
            #mp-accept-header .mp-acc-actions { display: flex; gap: 8px; align-items: center; }
            #mp-accept-collapse {
                cursor: pointer; opacity: .82; font-size: 15px; line-height: 1;
                padding: 3px 7px; border-radius: 7px; transition: background .15s;
            }
            #mp-accept-collapse:hover { opacity: 1; background: rgba(255,255,255,.16); }
            #mp-accept-body { padding: 14px; overflow-y: auto; flex: 1 1 auto; min-height: 0; background: var(--mpc-surface-2); }
            #mp-accept-panel.mp-collapsed #mp-accept-body { display: none; }

            .mp-acc-selected {
                margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--mpc-line);
            }
            #mp-accept-selected-count { color: var(--mpc-ink-2); }
            #mp-accept-selected-list { max-height: 220px; overflow-y: auto; margin-top: 6px; }
            .mp-acc-item {
                padding: 9px 10px; background: var(--mpc-surface); border: 1px solid var(--mpc-line);
                border-radius: 10px; margin-bottom: 6px; font-size: 12px; line-height: 1.4;
            }
            .mp-acc-item:last-child { margin-bottom: 0; }
            .mp-acc-item-bc { font-weight: 700; color: var(--mpc-ink); word-break: break-all; }
            .mp-acc-item-name { color: var(--mpc-ink-2); margin-top: 3px; }
            .mp-acc-item-phone, .mp-acc-item-num { color: var(--mpc-ink-3); font-size: 11px; }
            .mp-acc-empty { color: var(--mpc-ink-3); font-style: italic; font-size: 11.5px; }
            .mp-acc-label {
                font-size: 10.5px; text-transform: uppercase; letter-spacing: .07em;
                color: var(--mpc-ink-3); margin-bottom: 5px; font-weight: 700;
            }
            #mp-accept-cell {
                font-size: 30px; font-weight: 800; color: var(--mpc-primary); line-height: 1.05;
                word-break: break-all; margin-bottom: 3px;
            }
            #mp-accept-cell.mp-empty { color: var(--mpc-ink-3); font-size: 18px; font-weight: 600; }
            #mp-accept-meta { font-size: 11.5px; color: var(--mpc-ink-2); margin-bottom: 12px; }
            .mp-acc-btn {
                width: 100%; border: 1px solid var(--mpc-line-2); border-radius: 10px;
                padding: 10px 12px; font-weight: 650; font-size: 12.5px; cursor: pointer;
                margin-bottom: 8px; background: var(--mpc-surface); color: var(--mpc-ink-2);
                transition: background .15s, border-color .15s, color .15s, transform .05s;
            }
            .mp-acc-btn:hover { background: var(--mpc-primary-soft); border-color: var(--mpc-primary-line); color: var(--mpc-primary-2); }
            .mp-acc-btn:active { transform: translateY(1px); }
            .mp-acc-btn.primary { background: var(--mpc-success); border-color: var(--mpc-success); color: #fff; }
            .mp-acc-btn.primary:hover { background: var(--mpc-success-2); border-color: var(--mpc-success-2); color: #fff; }
            .mp-acc-btn.blue { background: var(--mpc-primary); border-color: var(--mpc-primary); color: #fff; }
            .mp-acc-btn.blue:hover { background: var(--mpc-primary-2); border-color: var(--mpc-primary-2); color: #fff; }
            .mp-acc-btn.gray { background: var(--mpc-surface-3); border-color: var(--mpc-line); color: var(--mpc-ink-2); }
            .mp-acc-btn.gray:hover { background: #e9eef8; }
            .mp-acc-btn:disabled { opacity: .45; cursor: not-allowed; transform: none; }
            .mp-acc-placement-row { display: flex; gap: 8px; margin-bottom: 8px; }
            .mp-acc-placement-row .mp-acc-btn {
                flex: 1 1 0; width: auto; margin-bottom: 0; padding: 10px 6px;
                font-size: 11.5px; line-height: 1.25;
            }
            .mp-acc-btn.mode.active {
                background: var(--mpc-warning-soft); border-color: var(--mpc-warning-line);
                color: var(--mpc-ink); box-shadow: inset 0 0 0 1px var(--mpc-warning-line);
            }
            .mp-acc-btn.mode.combined.active {
                background: var(--mpc-violet-soft); border-color: var(--mpc-primary-line);
                color: var(--mpc-violet); box-shadow: inset 0 0 0 1px var(--mpc-primary-line);
            }
            #mp-accept-hint { font-size: 11.5px; color: var(--mpc-ink-3); line-height: 1.45; margin-top: 2px; }
            #mp-accept-hint b { color: var(--mpc-ink); }

            /* ================= Маркетплейсы ================= */
            #content ul.list > li.mp-mp-row {
                --mp-color: #94a3b8;
                --mp-soft: rgba(148, 163, 184, .07);
                position: relative;
                border-left: 3px solid var(--mp-color) !important;
                background: linear-gradient(90deg, var(--mp-soft), rgba(255,255,255,0) 58%) !important;
                transition: background .16s ease, box-shadow .16s ease;
            }
            #content ul.list > li.mp-mp-row:hover {
                background: linear-gradient(90deg, var(--mp-soft), rgba(255,255,255,0) 42%) !important;
                box-shadow: var(--mpc-shadow-3);
            }
            #content ul.list > li.mp-mp-wb { --mp-color: #cb11ab; --mp-soft: rgba(203,17,171,.07); }
            #content ul.list > li.mp-mp-ozon { --mp-color: #005bff; --mp-soft: rgba(0,91,255,.06); }
            #content ul.list > li.mp-mp-yandex { --mp-color: #e6b800; --mp-soft: rgba(230,184,0,.10); }
            #content ul.list > li.mp-mp-avito { --mp-color: #965eeb; --mp-soft: rgba(150,94,235,.07); }
            #content ul.list > li.mp-mp-goldapple { --mp-color: #111111; --mp-soft: rgba(182,212,58,.10); }
            #content ul.list > li.mp-mp-aliexpress { --mp-color: #ff5a5a; --mp-soft: rgba(255,90,90,.07); }
            #content ul.list > li.mp-mp-kg { --mp-color: #8d6e63; --mp-soft: rgba(141,110,99,.07); }
            #content ul.list > li.mp-mp-other { --mp-color: #94a3b8; --mp-soft: rgba(148,163,184,.06); }

            #content ul.list > li.mp-mp-row > .image {
                display: flex; align-items: center; justify-content: center;
                background: transparent !important; border: none !important; box-shadow: none !important;
                padding: 0 !important; width: auto !important; min-width: 40px; height: auto !important;
                min-height: 40px; overflow: visible !important;
            }
            #content ul.list > li.mp-mp-row > .image img,
            #content ul.list > li.mp-mp-row > .image > a { display: none !important; }
            .mp-mp-badge {
                width: 40px; height: 40px; border-radius: 12px;
                display: flex; align-items: center; justify-content: center;
                background: var(--mp-color); color: #fff; flex: 0 0 40px;
                font: 800 12.5px/1 var(--mpc-font);
                letter-spacing: -.02em; box-shadow: 0 3px 9px rgba(31,41,55,.16);
                user-select: none; background-repeat: no-repeat; background-position: center; background-size: contain;
                overflow: hidden;
            }
            .mp-mp-badge::before { content: attr(data-label); }
            .mp-mp-badge-wb { background-color: #cb11ab; color: #fff; font-size: 13px; }
            .mp-mp-badge-ozon { background-color: #005bff; color: #fff; font-size: 12px; }
            .mp-mp-badge-yandex { background-color: #ffcc00; color: #1a1a1a; font-size: 10.5px; }
            .mp-mp-badge-avito { font-size: 17px; color: #fff; background-color: #965eeb; background-image: conic-gradient(#ff6163 0 25%, #00aaff 0 50%, #97cf26 0 75%, #965eeb 0); }
            .mp-mp-badge-goldapple { background-color: #111; color: #b6d43a; font-size: 10.5px; }
            .mp-mp-badge-aliexpress { background-color: #ff5a5a; color: #fff; background-image: linear-gradient(135deg, #ff5a5a, #ff9a3d); font-size: 10.5px; }
            .mp-mp-badge-kg { background-color: #8d6e63; color: #fff; font-size: 12.5px; }
            .mp-mp-badge-other { background-color: #94a3b8; color: #fff; font-size: 10.5px; }
            .mp-strong-value { font-weight: 700; color: var(--mpc-ink); }
            .mp-amount-value {
                font-weight: 800 !important; font-size: 1.5em !important; line-height: 1.2;
                color: var(--mpc-ink); font-variant-numeric: tabular-nums;
            }
            .mp-op-status-amount {
                font-size: 1.5em; font-weight: 800; line-height: 1.2;
                color: var(--mpc-ink); font-variant-numeric: tabular-nums;
            }

            /* ================= Адресное хранение ================= */
            .mp-row-cell-btn {
                margin-left: 6px; padding: 7px 10px; border: 1px solid var(--mpc-primary-line);
                border-radius: 8px; background: var(--mpc-primary-soft); color: var(--mpc-primary-2);
                font-weight: 650; font-size: 12px; cursor: pointer; vertical-align: middle;
                white-space: nowrap; transition: background .15s, border-color .15s;
            }
            .mp-row-cell-btn:hover { background: #e3e7ff; border-color: #c7ccff; }
            .mp-row-cell-btn:disabled { opacity: .45; cursor: not-allowed; }
            .mp-row-cell-btn.mp-done { background: var(--mpc-success-soft); border-color: var(--mpc-success-line); color: var(--mpc-success-2); }

            /* ================= Фильтр списка ================= */
            #mp-list-toolbar {
                margin: 12px 0; padding: 12px; background: var(--mpc-surface);
                border: 1px solid var(--mpc-line); border-radius: var(--mpc-radius-2);
                font-family: var(--mpc-font); font-size: 13px; color: var(--mpc-ink);
                box-shadow: var(--mpc-shadow-3);
            }
            .mp-list-search-row { display: flex; gap: 8px; align-items: center; }
            #mp-list-search {
                flex: 1; min-width: 120px; padding: 10px 12px; font-size: 13.5px;
                border: 1px solid var(--mpc-line-2); border-radius: 10px; outline: none;
                background: var(--mpc-surface-2); color: var(--mpc-ink); transition: border-color .15s, box-shadow .15s;
            }
            #mp-list-search:focus { border-color: var(--mpc-primary); box-shadow: 0 0 0 3px rgba(91,91,214,.12); background: #fff; }
            .mp-list-tools { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-top: 9px; }
            #mp-list-counter { margin-right: auto; color: var(--mpc-ink-3); font-size: 11.5px; }
            .mp-list-btn {
                background: var(--mpc-primary); color: #fff; border: 1px solid var(--mpc-primary);
                border-radius: 8px; padding: 7px 11px; font-size: 11.5px; font-weight: 650;
                cursor: pointer; transition: background .15s;
            }
            .mp-list-btn:hover { background: var(--mpc-primary-2); border-color: var(--mpc-primary-2); }
            .mp-list-btn.gray { background: var(--mpc-surface-3); color: var(--mpc-ink-2); border-color: var(--mpc-line); }
            .mp-list-btn.gray:hover { background: #e8edf7; }
            .mp-row-filtered { display: none !important; }

            /* ================= Панель выдачи ================= */
            #mp-order-panel {
                position: fixed; background: var(--mpc-surface); color: var(--mpc-ink);
                border: 1px solid var(--mpc-line); border-radius: var(--mpc-radius);
                max-width: calc(100vw - 16px); box-shadow: var(--mpc-shadow); z-index: 9000;
                display: flex; flex-direction: column; font-family: var(--mpc-font);
                font-size: 13px; overflow: hidden; resize: both; min-width: 310px; min-height: 180px;
                max-height: 86vh;
            }
            #mp-op-header {
                display: flex; align-items: center; justify-content: space-between; gap: 8px;
                background: linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%);
                padding: 12px 14px; font-weight: 700; font-size: 13.5px; color: #fff;
                user-select: none; flex-shrink: 0; cursor: grab;
            }
            #mp-op-header:active { cursor: grabbing; }
            .mp-op-h-actions { display: flex; gap: 8px; align-items: center; }
            #mp-op-collapse { cursor: pointer; opacity: .82; padding: 3px 7px; border-radius: 7px; }
            #mp-op-collapse:hover { opacity: 1; background: rgba(255,255,255,.16); }
            #mp-op-body { padding: 14px; overflow-y: auto; flex: 1; background: var(--mpc-surface-2); }
            #mp-order-panel.mp-collapsed #mp-op-body,
            #mp-order-panel.mp-collapsed #mp-op-footer { display: none; }
            #mp-op-status {
                font-size: 11.5px; color: var(--mpc-ink-2); background: var(--mpc-surface);
                border: 1px solid var(--mpc-line); padding: 8px 10px; border-radius: 10px;
                margin-bottom: 10px; line-height: 1.45;
            }
            #mp-op-status b { color: var(--mpc-ink); }

            .mp-op-section {
                margin-bottom: 10px; padding: 12px; border-radius: var(--mpc-radius-2);
                background: var(--mpc-surface); border: 1px solid var(--mpc-line);
                border-left: 3px solid var(--mpc-primary);
            }
            .mp-op-section:last-child { margin-bottom: 0; }
            .mp-op-section-title {
                font-weight: 700; font-size: 10.5px; letter-spacing: .07em;
                text-transform: uppercase; color: var(--mpc-ink-2); margin-bottom: 10px;
                display: flex; justify-content: space-between; align-items: center; gap: 8px;
            }
            .mp-op-issuance { border-left-color: var(--mpc-warning); }
            .mp-op-templates { border-left-color: var(--mpc-primary); }
            .mp-op-refusal { border-left-color: var(--mpc-danger); }
            .mp-op-wb5 { border-left-color: #cb11ab; }
            .mp-op-yandex { border-left-color: #d4a017; }
            .mp-op-cash { border-left-color: var(--mpc-success); }
            .mp-op-packages { border-left-color: var(--mpc-violet); }
            .mp-op-item { margin-bottom: 8px; border-bottom: 1px solid var(--mpc-line); padding-bottom: 7px; }
            .mp-op-item:last-child { border-bottom: none; margin-bottom: 0; padding-bottom: 0; }
            .mp-op-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 7px; }
            .mp-op-btn {
                background: var(--mpc-surface-3); color: var(--mpc-ink-2); border: 1px solid var(--mpc-line);
                padding: 9px 8px; border-radius: var(--mpc-radius-3); font-weight: 650;
                cursor: pointer; text-align: center; font-size: 11.5px;
                transition: background .15s, border-color .15s, color .15s;
            }
            .mp-op-btn:hover { background: var(--mpc-primary-soft); border-color: var(--mpc-primary-line); color: var(--mpc-primary-2); }
            .mp-op-btn.danger { background: var(--mpc-danger-soft); color: #a83232; border-color: var(--mpc-danger-line); }
            .mp-op-btn.danger:hover { background: #fbe2e1; }
            .mp-op-btn.yandex { background: var(--mpc-warning-soft); color: #7a5a00; border-color: var(--mpc-warning-line); }
            .mp-op-btn.yandex:hover { background: #ffefc4; }
            .mp-op-btn.wb5 { background: #f8e8f8; color: #8a1c7c; border-color: #eac9ea; }
            .mp-op-btn.wb5:hover { background: #f3d7f3; }

            .mp-op-refusal-row, .mp-op-yandex-row { display: flex; align-items: center; margin-bottom: 7px; gap: 6px; }
            .mp-op-refusal-row input, .mp-op-yandex-row input {
                flex: 1; min-width: 0; padding: 8px 10px; border-radius: 8px;
                border: 1px solid var(--mpc-line-2); font-size: 12px; color: var(--mpc-ink); background: #fff;
            }
            .mp-op-refusal-row input:focus, .mp-op-yandex-row input:focus {
                outline: none; border-color: var(--mpc-primary); box-shadow: 0 0 0 3px rgba(91,91,214,.10);
            }
            .mp-op-refusal-add-btn, .mp-op-refusal-del-btn,
            .mp-op-yandex-add-btn, .mp-op-yandex-del-btn {
                border: 1px solid transparent; width: 30px; height: 30px; border-radius: 8px;
                font-weight: 700; cursor: pointer; font-size: 14px; color: #fff; flex-shrink: 0;
            }
            .mp-op-refusal-add-btn, .mp-op-yandex-add-btn { background: var(--mpc-success); }
            .mp-op-refusal-add-btn:hover, .mp-op-yandex-add-btn:hover { background: var(--mpc-success-2); }
            .mp-op-refusal-del-btn, .mp-op-yandex-del-btn { background: var(--mpc-danger-soft); color: var(--mpc-danger-2); border-color: var(--mpc-danger-line); }
            .mp-op-refusal-del-btn:hover, .mp-op-yandex-del-btn:hover { background: #fbe2e1; }
            .mp-op-refusal-actions, .mp-op-yandex-actions { display: flex; gap: 7px; margin-top: 9px; flex-wrap: wrap; }
            .mp-op-refusal-actions button, .mp-op-yandex-actions button {
                flex: 1; background: var(--mpc-primary); color: #fff; border: 1px solid var(--mpc-primary);
                padding: 9px; border-radius: 8px; font-weight: 650; cursor: pointer; font-size: 11px; text-align: center;
            }
            .mp-op-refusal-actions button:hover, .mp-op-yandex-actions button:hover { background: var(--mpc-primary-2); }
            .mp-op-yandex-actions button { background: var(--mpc-warning); border-color: var(--mpc-warning); }
            .mp-op-yandex-actions button:hover { background: #ad7409; }
            .mp-op-close-x { cursor: pointer; font-size: 14px; opacity: .75; }
            .mp-op-close-x:hover { opacity: 1; }
            .mp-op-yandex-choice { display: none; gap: 7px; margin-top: 9px; }
            .mp-op-yandex-choice button {
                flex: 1; border: 1px solid var(--mpc-line); padding: 9px; border-radius: 8px;
                font-weight: 650; cursor: pointer; font-size: 11px; color: var(--mpc-ink-2);
                background: var(--mpc-surface-3);
            }
            .mp-op-yandex-choice button[data-role="client"] { background: var(--mpc-primary-soft); color: var(--mpc-primary-2); border-color: var(--mpc-primary-line); }
            .mp-op-yandex-choice button[data-role="employee"] { background: var(--mpc-violet-soft); color: var(--mpc-violet); border-color: #e5d9ff; }
            .mp-op-yandex-choice button[data-role="cancel"] { background: var(--mpc-surface-3); color: var(--mpc-ink-3); }

            .mp-op-pack-info { font-size: 11.5px; color: var(--mpc-ink-2); margin-bottom: 9px; }
            .mp-op-pack-row { display: flex; align-items: center; gap: 8px; }
            .mp-op-pack-row button {
                width: 32px; height: 32px; border: 1px solid var(--mpc-line); border-radius: 9px;
                background: var(--mpc-surface-3); color: var(--mpc-primary-2);
                font-size: 18px; font-weight: 700; cursor: pointer; line-height: 1;
            }
            .mp-op-pack-row button:hover { background: var(--mpc-primary-soft); border-color: var(--mpc-primary-line); }
            .mp-op-pack-row input {
                width: 62px; height: 32px; text-align: center; font-size: 14px; font-weight: 700;
                border-radius: 9px; border: 1px solid var(--mpc-line-2); background: #fff; color: var(--mpc-ink);
            }
            .mp-op-pack-sum { margin-left: auto; font-weight: 700; font-size: 14px; color: var(--mpc-success); }
            #mp-op-pack-note { font-size: 11px; color: var(--mpc-ink-3); margin-top: 8px; min-height: 14px; }
            #mp-op-pack-note.warn { color: var(--mpc-danger); font-weight: 650; }

            .mp-op-cash-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 7px; }
            .mp-op-cash-btn {
                background: var(--mpc-surface); color: var(--mpc-ink-2); border: 1px solid var(--mpc-line-2);
                padding: 9px 6px; border-radius: 9px; font-weight: 650; cursor: pointer;
                text-align: center; font-size: 11px; transition: background .15s, border-color .15s, color .15s;
            }
            .mp-op-cash-btn:hover { border-color: var(--mpc-primary-line); background: var(--mpc-primary-soft); color: var(--mpc-primary-2); }
            .mp-op-cash-btn.active { background: var(--mpc-primary); border-color: var(--mpc-primary); color: #fff; }
            #mp-op-cash-note { font-size: 11px; color: var(--mpc-ink-3); margin-top: 8px; line-height: 1.4; }
            .mp-op-cash-layout { display: flex; align-items: flex-start; gap: 12px; }
            .mp-op-cash-main { flex: 1 1 auto; min-width: 0; }
            .mp-op-change-box { flex: 0 0 192px; min-width: 0; }

            /* Калькулятор сдачи */
            .mp-change-box {
                padding: 10px 11px; border: 1px solid var(--mpc-line); border-radius: var(--mpc-radius-2);
                background: var(--mpc-surface); border-left: 3px solid var(--mpc-warning);
                font-family: var(--mpc-font); box-sizing: border-box;
            }
            .mp-change-title {
                font-weight: 800; font-size: 10.5px; letter-spacing: .06em; text-transform: uppercase;
                color: var(--mpc-ink-2); margin-bottom: 7px;
            }
            .mp-change-due { font-size: 11px; color: var(--mpc-ink-2); margin-bottom: 8px; line-height: 1.35; }
            .mp-change-due b { font-size: 1.15em; font-weight: 800; color: var(--mpc-ink); white-space: nowrap; font-variant-numeric: tabular-nums; }
            .mp-change-label {
                display: block; font-size: 10px; text-transform: uppercase; letter-spacing: .05em;
                color: var(--mpc-ink-3); font-weight: 700; margin-bottom: 4px;
            }
            .mp-change-field {
                display: flex; align-items: center; border: 1px solid var(--mpc-line-2); border-radius: 9px;
                background: #fff; overflow: hidden;
            }
            .mp-change-field:focus-within { border-color: var(--mpc-primary); box-shadow: 0 0 0 3px rgba(91,91,214,.10); }
            .mp-change-field input {
                flex: 1 1 auto; min-width: 0; width: 100%; border: 0 !important; border-radius: 0 !important;
                padding: 9px 8px !important; min-height: 40px; box-shadow: none !important; outline: none;
                font: 700 16px/1.2 var(--mpc-font) !important; color: var(--mpc-ink); background: transparent !important;
            }
            .mp-change-field span { padding: 0 9px 0 2px; font-size: 11.5px; color: var(--mpc-ink-3); font-weight: 700; }
            .mp-change-result {
                margin-top: 8px; padding: 8px 9px; border-radius: 9px;
                background: var(--mpc-surface-2); border: 1px solid var(--mpc-line);
                font-size: 12px; font-weight: 750; color: var(--mpc-ink-2); line-height: 1.3;
            }
            .mp-change-result.ok { background: var(--mpc-success-soft); border-color: var(--mpc-success-line); color: var(--mpc-success-2); }
            .mp-change-result.short { background: var(--mpc-danger-soft); border-color: var(--mpc-danger-line); color: var(--mpc-danger-2); }
            .mp-change-hint {
                display: block; width: 100%; margin-top: 8px; padding: 8px 9px; border-radius: 9px;
                border: 1px solid var(--mpc-warning-line); background: var(--mpc-warning-soft); color: #7a5a00;
                font: 650 11.5px/1.35 var(--mpc-font); text-align: left; cursor: pointer;
            }
            .mp-change-hint:hover { background: #ffefc4; }
            .mp-change-hint.mp-hidden { display: none; }

            #mp-op-footer {
                padding: 12px 14px; background: var(--mpc-surface); border-top: 1px solid var(--mpc-line);
                flex-shrink: 0;
            }
            #mp-op-execute-btn {
                width: 100%; background: var(--mpc-success); color: #fff; border: 1px solid var(--mpc-success);
                padding: 12px; border-radius: 10px; font-weight: 700; font-size: 14px; cursor: pointer;
                transition: background .15s;
            }
            #mp-op-execute-btn:hover { background: var(--mpc-success-2); border-color: var(--mpc-success-2); }
            #mp-op-execute-btn:disabled { opacity: .55; cursor: wait; }
            #mp-op-execute-btn.mp-op-grey { background: var(--mpc-ink-3) !important; border-color: var(--mpc-ink-3) !important; opacity: 1; cursor: default; }
            .mp-op-native-actions { display: flex; flex-wrap: wrap; gap: 7px; margin-bottom: 9px; }
            .mp-op-secondary {
                flex: 1 1 auto; background: var(--mpc-surface-3); color: var(--mpc-ink-2);
                border: 1px solid var(--mpc-line); padding: 8px 10px; border-radius: 9px;
                font-size: 11.5px; font-weight: 650; cursor: pointer;
            }
            .mp-op-secondary:hover { background: var(--mpc-primary-soft); border-color: var(--mpc-primary-line); color: var(--mpc-primary-2); }
            .mp-op-secondary.danger { background: var(--mpc-danger-soft); color: var(--mpc-danger-2); border-color: var(--mpc-danger-line); }
            #mp-op-report-actions { display: flex; gap: 8px; margin-top: 8px; }
            #mp-op-report-actions .mp-op-secondary { flex: 1; width: auto; padding: 9px 8px; font-size: 12px; }
            #mp-op-report-btn { width: 100%; padding: 9px 10px; font-size: 12px; }
            #mp-op-comment {
                width: 100%; min-height: 64px; resize: vertical; background: #fff; color: var(--mpc-ink);
                border: 1px solid var(--mpc-line-2); border-radius: 9px; padding: 9px 11px;
                font-size: 13px; font-family: var(--mpc-font); line-height: 1.4;
            }
            #mp-op-comment:focus { outline: none; border-color: var(--mpc-primary); box-shadow: 0 0 0 3px rgba(91,91,214,.12); }
            .mp-op-required { color: var(--mpc-danger); font-weight: 700; }
            .mp-op-comment-section .mp-op-section-title { justify-content: flex-start; gap: 4px; }
            .mp-op-success {
                background: var(--mpc-success-soft); color: var(--mpc-success-2); border: 1px solid var(--mpc-success-line);
                border-radius: 9px; padding: 9px 12px; font-weight: 700; margin-bottom: 10px;
            }
            .mp-op-empty { color: var(--mpc-ink-3); font-style: italic; font-size: 12px; }
            .mp-op-warn {
                background: var(--mpc-warning-soft); border: 1px solid var(--mpc-warning-line);
                border-left: 3px solid var(--mpc-warning); padding: 8px 10px; border-radius: 8px;
                font-size: 11.5px; color: #7a5a00; margin-bottom: 8px; line-height: 1.45;
            }
            .mp-op-cell-value { color: var(--mpc-primary); font-weight: 700; }
            .mp-cell-big-card {
                display: flex; flex-direction: column; align-items: center; justify-content: center;
                min-width: 86px; padding: 8px 12px; border-radius: 13px;
                border: 1px solid var(--mpc-primary-line); background: var(--mpc-primary-soft);
                color: var(--mpc-primary-2); text-align: center; line-height: 1; flex: 0 0 auto;
                box-sizing: border-box;
            }
            .mp-cell-big-card b { font-size: 36px; font-weight: 850; letter-spacing: -.04em; word-break: break-word; }
            .mp-cell-big-card span {
                margin-top: 4px; font-size: 9px; font-weight: 750; text-transform: uppercase;
                letter-spacing: .08em; color: var(--mpc-ink-3);
            }
            .mp-cell-big-card.none { background: var(--mpc-surface-3); border-color: var(--mpc-line); color: var(--mpc-ink-3); }
            .mp-cell-big-card.none b { font-size: 26px; }
            .mp-op-cell-banner {
                display: flex; align-items: center; gap: 12px; margin-bottom: 10px;
                padding: 10px 12px; border-radius: var(--mpc-radius-2);
                background: var(--mpc-surface); border: 1px solid var(--mpc-line);
                border-left: 3px solid var(--mpc-primary);
            }
            .mp-op-cell-banner-text { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
            .mp-op-cell-banner-text b { font-size: 12px; color: var(--mpc-ink); }
            .mp-op-cell-banner-text span { font-size: 11px; color: var(--mpc-ink-2); line-height: 1.35; }
            .mp-cart-top .mp-cell-big-card { min-width: 68px; padding: 6px 8px; border-radius: 11px; }
            .mp-cart-top .mp-cell-big-card b { font-size: 28px; }
            .mp-cart-top .mp-cell-big-card span { font-size: 8px; }
            .mp-op-item-info { font-size: 11px; color: var(--mpc-ink-3); line-height: 1.45; }
            .mp-op-hint { font-size: 11px; color: var(--mpc-ink-3); margin-top: 7px; }

            body.mp-order-inline #content > .box > .box-heading,
            body.mp-order-inline #content > .box > .box-controls,
            body.mp-order-inline #content #form { display: none !important; }
            body.mp-order-inline #content > .box { background: transparent; border: none; box-shadow: none; padding: 0; }
            body.mp-order-inline #mp-order-panel {
                position: static; width: 594px; max-width: 100%; height: auto; max-height: none; min-width: 0;
                margin: 0 auto 14px auto; resize: none; border-radius: var(--mpc-radius);
            }
            body.mp-order-inline #mp-order-panel .mp-op-h-actions #mp-op-collapse { display: none; }
            body.mp-order-inline #mp-op-footer { display: flex; flex-direction: column; gap: 9px; }

            /* ================= Своя корзина ================= */
            body.mp-cart-custom #content #form-cart,
            body.mp-cart-custom #content .box-heading,
            body.mp-cart-custom #content .box-controls { display: none !important; }
            body.mp-cart-custom #content .box { background: transparent; border: none; box-shadow: none; padding: 0; }
            body.mp-cart-custom.mp-custom-chrome #content > .box,
            body.mp-order-inline.mp-custom-chrome #content > .box {
                background: transparent !important; border: none !important; box-shadow: none !important;
                padding: 0 !important; margin: 0 !important; border-radius: 0 !important;
                overflow: visible !important; min-height: 0 !important;
            }
            #mp-cart-ui {
                display: flex; flex-direction: column; gap: 14px;
                width: 594px; max-width: 100%; margin: 0 auto 14px auto;
            }
            .mp-cart-item {
                display: flex; align-items: flex-start; gap: 14px;
                background: var(--mpc-surface); color: var(--mpc-ink); border: 1px solid var(--mpc-line);
                border-radius: var(--mpc-radius); padding: 16px 18px;
                font-family: var(--mpc-font); font-size: 13px; box-shadow: var(--mpc-shadow-3);
                box-sizing: border-box;
            }
            .mp-cart-main { flex: 1 1 auto; min-width: 0; }
            .mp-cart-side { flex: 0 0 196px; min-width: 0; }
            .mp-cart-item.mp-cart-done .mp-cart-side { display: none; }
            .mp-cart-total {
                display: flex; align-items: flex-start; gap: 14px;
                background: var(--mpc-surface); border: 1px solid var(--mpc-line); border-radius: var(--mpc-radius);
                padding: 14px 16px; font-family: var(--mpc-font); box-shadow: var(--mpc-shadow-3);
                box-sizing: border-box;
            }
            .mp-cart-total-main { flex: 1 1 auto; min-width: 0; }
            .mp-cart-total-label { font-size: 11px; text-transform: uppercase; letter-spacing: .06em; font-weight: 750; color: var(--mpc-ink-3); }
            .mp-cart-total-value { margin-top: 4px; font-size: 32px; line-height: 1.15; font-weight: 900; letter-spacing: -.03em; color: var(--mpc-ink); font-variant-numeric: tabular-nums; }
            .mp-cart-total-sub { margin-top: 4px; font-size: 11.5px; color: var(--mpc-ink-3); }
            .mp-cart-total .mp-change-box { flex: 0 0 196px; }
            @media (max-width: 760px) {
                .mp-op-cash-layout { flex-direction: column; gap: 10px; }
                .mp-op-change-box { flex: 0 0 auto; width: 100%; }
                .mp-cart-item { flex-direction: column; gap: 12px; }
                .mp-cart-side { flex: 0 0 auto; width: 100%; }
                .mp-cart-total { flex-direction: column; align-items: stretch; gap: 10px; }
                .mp-cart-total .mp-change-box { flex: 0 0 auto; width: 100%; }
            }
            .mp-cart-head {
                font-weight: 700; font-size: 14px; color: var(--mpc-ink);
                border-bottom: 1px solid var(--mpc-line); padding-bottom: 9px; margin-bottom: 11px;
            }
            .mp-cart-top {
                display: flex; align-items: flex-start; gap: 11px;
                border-bottom: 1px solid var(--mpc-line); padding-bottom: 9px; margin-bottom: 11px;
            }
            .mp-cart-top .mp-cart-head { flex: 1; min-width: 0; border-bottom: none; padding-bottom: 0; margin-bottom: 0; }
            .mp-cart-mp { width: 52px; height: 52px; flex: 0 0 52px; border-radius: 13px; font-size: 16px; }
            .mp-cart-meta { font-size: 12px; color: var(--mpc-ink-2); line-height: 1.6; }
            .mp-cart-cell { color: var(--mpc-primary); font-weight: 700; }
            .mp-cart-pay { display: flex; gap: 8px; margin: 12px 0; }
            .mp-cart-pay button {
                flex: 1; background: var(--mpc-surface); color: var(--mpc-ink-2); border: 1px solid var(--mpc-line-2);
                padding: 9px 8px; border-radius: 9px; font-weight: 650; font-size: 12px; cursor: pointer;
            }
            .mp-cart-pay button:hover { background: var(--mpc-primary-soft); border-color: var(--mpc-primary-line); color: var(--mpc-primary-2); }
            .mp-cart-pay button.active { background: var(--mpc-primary); border-color: var(--mpc-primary); color: #fff; }
            .mp-cart-gen { display: grid; grid-template-columns: repeat(3, 1fr); gap: 7px; margin: 11px 0 4px; }
            .mp-cart-gen button {
                background: var(--mpc-surface-3); color: var(--mpc-ink-2); border: 1px solid var(--mpc-line);
                border-radius: 8px; padding: 8px 5px; font-weight: 650; font-size: 11px;
                cursor: pointer; white-space: nowrap;
            }
            .mp-cart-gen button:hover { background: var(--mpc-primary-soft); border-color: var(--mpc-primary-line); color: var(--mpc-primary-2); }
            .mp-cart-sub { background: var(--mpc-surface-2); border: 1px solid var(--mpc-line); border-radius: 10px; padding: 9px; margin: 9px 0; }
            .mp-cart-row { display: flex; gap: 7px; margin-bottom: 7px; }
            .mp-cart-row input {
                flex: 1; min-width: 0; padding: 8px 9px; border-radius: 8px;
                border: 1px solid var(--mpc-line-2); font-size: 12px; color: var(--mpc-ink);
            }
            .mp-cart-row button {
                width: 34px; flex: 0 0 34px; border: 1px solid var(--mpc-primary-line);
                border-radius: 8px; background: var(--mpc-primary-soft); color: var(--mpc-primary-2);
                font-weight: 700; cursor: pointer;
            }
            .mp-cart-row button:hover { background: #e3e7ff; }
            .mp-cart-sub-actions { display: flex; gap: 7px; flex-wrap: wrap; }
            .mp-cart-sub-actions button {
                flex: 1; border: 1px solid var(--mpc-success-line); border-radius: 8px; padding: 8px 4px;
                background: var(--mpc-success-soft); color: var(--mpc-success-2); font-weight: 650; font-size: 11px; cursor: pointer;
            }
            .mp-cart-sub-actions button:hover { background: #dcf4e8; }
            .mp-cart-yandex-choice { display: flex; gap: 6px; margin-top: 8px; flex-wrap: wrap; }
            .mp-cart-yandex-choice button {
                flex: 1 1 30%; border: 1px solid var(--mpc-line); border-radius: 8px;
                padding: 7px 4px; background: var(--mpc-surface-3); color: var(--mpc-ink-2);
                font-size: 10px; font-weight: 650; cursor: pointer;
            }
            .mp-cart-yandex-choice button[data-role="cancel"] { flex-basis: 100%; color: var(--mpc-ink-3); }
            .mp-cart-packs {
                display: flex; align-items: center; gap: 7px; flex-wrap: wrap;
                margin: 11px 0; padding: 8px 9px; border-radius: 9px;
                background: var(--mpc-surface-2); border: 1px solid var(--mpc-line);
                color: var(--mpc-ink-2); font-size: 12px;
            }
            .mp-cart-packs-label { font-weight: 650; color: var(--mpc-ink); }
            .mp-cart-packs button {
                width: 30px; height: 30px; border: 1px solid var(--mpc-line); border-radius: 8px;
                background: var(--mpc-surface); color: var(--mpc-primary-2); font-weight: 700; font-size: 16px; cursor: pointer;
            }
            .mp-cart-packs button:hover { background: var(--mpc-primary-soft); border-color: var(--mpc-primary-line); }
            .mp-cart-pack-qty {
                width: 58px !important; max-width: 58px !important; flex: 0 0 58px !important;
                height: 32px; margin: 0; padding: 4px !important; text-align: center; font-size: 12.5px;
                border: 1px solid var(--mpc-line-2) !important; border-radius: 8px !important;
                color: var(--mpc-ink); box-shadow: none !important;
            }
            .mp-cart-packs button { flex: 0 0 30px; }
            .mp-cart-pack-info { flex: 1 1 100%; font-size: 11px; color: var(--mpc-ink-3); }
            .mp-cart-comment {
                width: 100%; min-height: 56px; resize: vertical; background: #fff; color: var(--mpc-ink);
                border: 1px solid var(--mpc-line-2); border-radius: 9px; padding: 9px 11px;
                font-size: 13px; font-family: var(--mpc-font); line-height: 1.4;
            }
            .mp-cart-comment:focus { outline: none; border-color: var(--mpc-primary); box-shadow: 0 0 0 3px rgba(91,91,214,.12); }
            .mp-cart-footer { display: flex; flex-direction: column; gap: 8px; }
            .mp-cart-exec-all {
                width: 100%; background: var(--mpc-success); color: #fff; border: 1px solid var(--mpc-success);
                border-radius: 11px; padding: 13px; font-weight: 700; font-size: 14.5px; cursor: pointer;
                box-shadow: 0 6px 18px rgba(31,157,106,.16);
            }
            .mp-cart-exec-all:hover { background: var(--mpc-success-2); }
            .mp-cart-exec-all:disabled { opacity: .65; cursor: wait; }
            #mp-cart-ui .mp-cart-item.mp-cart-done .mp-cart-pay,
            #mp-cart-ui .mp-cart-item.mp-cart-done .mp-cart-packs,
            #mp-cart-ui .mp-cart-item.mp-cart-done .mp-cart-gen,
            #mp-cart-ui .mp-cart-item.mp-cart-done .mp-cart-sub { display: none; }
            .mp-cart-result-actions { display: flex; gap: 8px; margin-top: 10px; }
            .mp-cart-result-btn {
                flex: 1; padding: 9px 10px; border: 1px solid var(--mpc-primary-line);
                border-radius: 9px; background: var(--mpc-primary-soft); color: var(--mpc-primary-2);
                font: 650 12.5px var(--mpc-font); cursor: pointer; transition: background .15s, border-color .15s;
            }
            .mp-cart-result-btn:hover { background: #e3e7ff; border-color: #c7ccff; }
            .mp-cart-result-btn:disabled { opacity: .55; cursor: wait; }
            .mp-cart-error { color: var(--mpc-danger); font-size: 12px; margin-top: 8px; }
            @media (max-width: 640px) {
                .mp-cart-gen { grid-template-columns: repeat(2, 1fr); }
                .mp-cart-gen button { white-space: normal; }
                .mp-cart-mp { width: 44px; height: 44px; flex-basis: 44px; font-size: 14px; }
            }

            /* ================= Общие модальные окна ================= */
            .mp-modal {
                position: fixed; top: 50%; left: 50%; right: auto; bottom: auto;
                transform: translate(-50%, -50%); margin: 0;
                background: var(--mpc-surface); padding: 22px; border-radius: var(--mpc-radius);
                border: 1px solid var(--mpc-line); border-top: 4px solid var(--mpc-primary);
                z-index: 10050; box-shadow: var(--mpc-shadow); display: none;
                width: 650px; max-width: 96vw; max-height: 90vh; overflow-y: auto; overflow-x: auto;
                font-family: var(--mpc-font); font-size: 13px; color: var(--mpc-ink);
            }
            .mp-modal-close {
                float: right; cursor: pointer; background: var(--mpc-danger-soft); color: var(--mpc-danger-2);
                border: 1px solid var(--mpc-danger-line); padding: 7px 12px; border-radius: 8px;
                font-weight: 650; font-size: 12px; transition: background .15s;
            }
            .mp-modal-close:hover { background: #fbdedd; }
            .mp-modal h2 { margin: 0 0 12px 0; font-size: 19px; color: var(--mpc-ink); letter-spacing: -.01em; }
            .mp-modal h3 { font-size: 11px; text-transform: uppercase; letter-spacing: .07em; color: var(--mpc-ink-2); margin: 18px 0 9px 0; }
            .mp-modal p { line-height: 1.5; color: var(--mpc-ink-2); }
            .mp-modal .mp-tools-row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; margin-bottom: 8px; }
            .mp-modal input[type="text"], .mp-modal input[type="password"], .mp-modal input[type="number"], .mp-modal input[type="datetime-local"],
            .mp-modal input[type="file"], .mp-modal select {
                padding: 8px 10px; border: 1px solid var(--mpc-line-2); border-radius: 8px;
                font-size: 12.5px; color: var(--mpc-ink); background: #fff; outline: none;
            }
            .mp-modal input:focus, .mp-modal select:focus { border-color: var(--mpc-primary); box-shadow: 0 0 0 3px rgba(91,91,214,.10); }
            .mp-muted { color: var(--mpc-ink-2) !important; }
            .mp-muted-small { font-size: 11px; color: var(--mpc-ink-3) !important; margin-top: 4px; }
            .mp-error-text { color: var(--mpc-danger) !important; }
            .mp-text-success { color: var(--mpc-success) !important; font-weight: 700; }
            .mp-table-empty { text-align: center; color: var(--mpc-ink-3) !important; padding: 14px !important; }

            .mp-tools-btn {
                background: var(--mpc-primary); color: #fff; border: 1px solid var(--mpc-primary);
                padding: 8px 14px; border-radius: 8px; font-weight: 650; cursor: pointer; font-size: 12px;
                transition: background .15s, border-color .15s;
            }
            .mp-tools-btn:hover { background: var(--mpc-primary-2); border-color: var(--mpc-primary-2); }
            .mp-tools-btn.green { background: var(--mpc-success); border-color: var(--mpc-success); }
            .mp-tools-btn.green:hover { background: var(--mpc-success-2); border-color: var(--mpc-success-2); }
            .mp-tools-btn.red { background: var(--mpc-danger); border-color: var(--mpc-danger); }
            .mp-tools-btn.red:hover { background: var(--mpc-danger-2); border-color: var(--mpc-danger-2); }
            .mp-tools-btn.gray { background: var(--mpc-surface-3); color: var(--mpc-ink-2); border-color: var(--mpc-line); }
            .mp-tools-btn.gray:hover { background: #e8edf7; }
            .mp-tools-btn.violet { background: var(--mpc-violet); border-color: var(--mpc-violet); }
            .mp-tools-btn.violet:hover { background: #6b2ed6; border-color: #6b2ed6; }
            .mp-tools-btn.pay { background: var(--mpc-surface-3); color: var(--mpc-ink-2); border: 1px solid var(--mpc-line); }
            .mp-tools-btn.pay.active { background: var(--mpc-success); color: #fff; border-color: var(--mpc-success); }

            .mp-tools-table, .mp-history-table { width: 100%; border-collapse: separate; border-spacing: 0; font-size: 12px; }
            .mp-tools-table th, .mp-history-table th {
                background: var(--mpc-surface-3); color: var(--mpc-ink-2); font-size: 10.5px;
                text-transform: uppercase; letter-spacing: .05em; font-weight: 700;
                padding: 8px; text-align: left; border-bottom: 1px solid var(--mpc-line);
            }
            .mp-tools-table td, .mp-history-table td {
                padding: 8px; text-align: left; vertical-align: top; border-bottom: 1px solid var(--mpc-line);
                color: var(--mpc-ink);
            }
            .mp-tools-table tr:last-child td, .mp-history-table tr:last-child td { border-bottom: none; }
            .mp-tools-table tbody tr:hover td, .mp-history-table tbody tr:hover td { background: #fafbff; }
            .mp-tools-table { margin-top: 4px; }
            .mp-history-table { margin-top: 12px; }
            .mp-tools-stat { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin: 12px 0; }
            .mp-tools-stat > div, .mp-cash-stat-box {
                background: var(--mpc-surface); border: 1px solid var(--mpc-line);
                border-left: 3px solid var(--mpc-primary); border-radius: 10px; padding: 10px 11px;
            }
            .mp-tools-stat .label, .mp-cash-stat-box .label { font-size: 10.5px; color: var(--mpc-ink-3); margin-bottom: 4px; }
            .mp-tools-stat .value, .mp-cash-stat-box .value { font-size: 17px; font-weight: 700; color: var(--mpc-ink); }
            .mp-tools-section { margin-top: 16px; padding-top: 14px; border-top: 1px solid var(--mpc-line); }
            .mp-badge-storage { background: var(--mpc-success-soft); color: var(--mpc-success-2); border: 1px solid var(--mpc-success-line); padding: 3px 8px; border-radius: 7px; font-weight: 650; font-size: 10.5px; white-space: nowrap; }
            .mp-badge-issued { background: var(--mpc-danger-soft); color: var(--mpc-danger-2); border: 1px solid var(--mpc-danger-line); padding: 3px 8px; border-radius: 7px; font-weight: 650; font-size: 10.5px; white-space: nowrap; }
            .mp-amount-in { color: var(--mpc-success) !important; }
            .mp-amount-out { color: var(--mpc-danger) !important; }

            /* ================= Сетка ячеек ================= */
            #mp-cells-backdrop { position: fixed; inset: 0; background: rgba(23, 31, 46, .45); z-index: 10049; display: none; }
            #mp-cells-modal { width: 720px; }
            #mp-cells-modal .mp-grid-section {
                margin-bottom: 12px; padding: 11px 12px; border-radius: 11px;
                border: 1px solid var(--mpc-line); background: var(--mpc-surface);
            }
            .mp-section-normal { border-left: 4px solid var(--mpc-ink-3); }
            .mp-section-g { border-left: 4px solid var(--mpc-warning); }
            .mp-section-plusG { border-left: 4px solid var(--mpc-success); }
            .mp-section-kg { border-left: 4px solid var(--mpc-danger); }
            .mp-grid-header {
                display: flex; justify-content: space-between; align-items: center;
                margin-bottom: 10px; font-weight: 700; font-size: 12.5px; color: var(--mpc-ink);
                border-bottom: 1px solid var(--mpc-line); padding-bottom: 7px;
            }
            .mp-controls button {
                background: var(--mpc-surface); border: 1px solid var(--mpc-line-2); border-radius: 7px;
                width: 28px; height: 28px; font-size: 16px; cursor: pointer; margin-left: 5px;
                font-weight: 700; color: var(--mpc-ink-2);
            }
            .mp-controls button:hover { background: var(--mpc-primary-soft); border-color: var(--mpc-primary-line); color: var(--mpc-primary-2); }
            .mp-grid-container {
                display: grid; grid-template-columns: repeat(auto-fill, minmax(62px, 1fr)); gap: 7px;
                max-height: 150px; overflow-y: auto; padding-right: 4px;
            }
            .mp-cell {
                position: relative; background: var(--mpc-surface); border: 1px solid var(--mpc-line-2);
                text-align: center; padding: 9px 4px; cursor: pointer; border-radius: 8px;
                font-weight: 650; font-size: 12.5px; transition: background .12s, border-color .12s, transform .08s;
                color: var(--mpc-ink-2); box-shadow: none;
            }
            .mp-cell:hover { background: var(--mpc-primary-soft); border-color: var(--mpc-primary-line); color: var(--mpc-primary-2); transform: translateY(-1px); }
            .mp-cell.mp-cell-locked { opacity: .72; cursor: default; background: var(--mpc-surface-3); }
            .mp-cell.mp-cell-locked:hover { background: var(--mpc-surface-3); color: var(--mpc-ink-3); transform: none; }
            .mp-cell.occupied { background: var(--mpc-danger-soft) !important; border-color: var(--mpc-danger-line) !important; color: var(--mpc-danger-2) !important; }
            .mp-cell.active { outline: 3px solid rgba(91,91,214,.38); outline-offset: 1px; border-color: var(--mpc-primary); }
            .mp-cell-badge {
                position: absolute; top: -6px; right: -6px; background: var(--mpc-primary); color: #fff;
                font-size: 10px; padding: 2px 5px; border-radius: 10px; font-weight: 700;
            }

            /* ================= Менеджер ================= */
            #mp-manager-btn {
                position: fixed; top: 52px; right: 8px; z-index: 8990;
                background: rgba(255,255,255,.94); color: var(--mpc-primary-2);
                border: 1px solid var(--mpc-line); padding: 7px 12px; border-radius: 9px;
                font-family: var(--mpc-font); font-size: 11.5px; font-weight: 650;
                cursor: pointer; opacity: .35; transition: opacity .2s, box-shadow .2s;
                box-shadow: var(--mpc-shadow-3); backdrop-filter: blur(6px);
            }
            #mp-manager-btn:hover { opacity: 1; box-shadow: var(--mpc-shadow-2); }
            .mp-manager-row {
                display: flex; justify-content: space-between; align-items: center;
                margin-bottom: 10px; font-size: 13px; padding-bottom: 9px; border-bottom: 1px solid var(--mpc-line);
            }
            .mp-manager-row:last-child { border-bottom: none; }
            .mp-manager-row input { accent-color: var(--mpc-primary); transform: scale(1.15); }
            .mp-brand-line { display: flex; align-items: center; gap: 9px; margin-bottom: 14px; padding-bottom: 12px; border-bottom: 1px solid var(--mpc-line); }
            .mp-brand-mark {
                width: 34px; height: 34px; border-radius: 10px; display: flex; align-items: center; justify-content: center;
                background: linear-gradient(135deg, #4f46e5, #7c3aed); color: #fff; font-weight: 800; font-size: 12px;
                box-shadow: 0 4px 12px rgba(91,91,214,.22);
            }
            .mp-brand-name { font-weight: 750; font-size: 14px; color: var(--mpc-ink); line-height: 1.2; }
            .mp-brand-sub { font-size: 10.5px; color: var(--mpc-ink-3); letter-spacing: .04em; text-transform: uppercase; margin-top: 2px; }
            .mp-brand-sub .mp-ver { text-transform: none; letter-spacing: .02em; }

            /* ================= Касса ================= */
            .mp-cash-stat-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; margin-bottom: 14px; }
            .mp-cash-stat-box { padding: 11px; }
            .mp-cash-section { margin-top: 16px; padding-top: 14px; border-top: 1px solid var(--mpc-line); }
            .mp-cash-period-row { display: flex; gap: 8px; align-items: center; margin-bottom: 9px; flex-wrap: wrap; }
            .mp-cash-admin-box { background: var(--mpc-warning-soft); border: 1px dashed var(--mpc-warning-line); border-radius: 10px; padding: 12px; margin-top: 10px; }
            .mp-cash-cell-list { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
            .mp-cash-cell-chip { background: var(--mpc-danger-soft); color: var(--mpc-danger-2); border: 1px solid var(--mpc-danger-line); padding: 4px 8px; border-radius: 7px; font-size: 11px; display: flex; align-items: center; gap: 6px; }
            .mp-cash-cell-chip button { background: var(--mpc-danger); color: #fff; border: none; border-radius: 5px; font-size: 10px; cursor: pointer; padding: 3px 6px; }
            #mp-clients-modal { width: 900px; }
            .mp-clients-row { cursor: pointer; }
            .mp-clients-row:hover td { background: var(--mpc-primary-soft) !important; }

            /* ================= Адресное хранение ================= */
            #mp-storage-modal { width: 1000px; }
            .mp-storage-add-box { background: var(--mpc-surface-2); border: 1px solid var(--mpc-line); border-radius: 11px; padding: 12px; margin: 12px 0; }
            .mp-storage-add-title { font-weight: 700; margin-bottom: 8px; color: var(--mpc-ink); }
            .mp-storage-add-row { display: flex; gap: 8px; flex-wrap: wrap; }
            .mp-storage-add-row input { flex: 1; min-width: 120px; padding: 8px 10px; border: 1px solid var(--mpc-line-2); border-radius: 8px; font-size: 12.5px; }
            .mp-storage-cell { border: 1px solid var(--mpc-line); border-radius: 11px; margin-bottom: 12px; overflow: hidden; }
            .mp-storage-cell-head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px; padding: 9px 12px; background: var(--mpc-surface-3); border-bottom: 1px solid var(--mpc-line); }
            .mp-storage-cell-head b { font-size: 15px; color: var(--mpc-ink); }
            .mp-storage-count { color: var(--mpc-ink-3); font-size: 11.5px; margin-left: 6px; }
            .mp-storage-cell-actions { display: flex; gap: 6px; flex-wrap: wrap; }
            .mp-storage-cell-body { padding: 0 10px 10px 10px; }
            .mp-storage-empty { padding: 18px; text-align: center; color: var(--mpc-ink-3); }
            .mp-storage-note { font-size: 11px; color: var(--mpc-ink-3); padding: 8px 12px; }

            /* ================= Своё левое меню и шапка ================= */
            body.mp-custom-chrome header nav { display: none !important; }
            body.mp-custom-chrome #column-right { display: none !important; }
            body.mp-custom-chrome #container {
                display: grid !important;
                grid-template-columns: minmax(0, 1fr) minmax(0, 760px) minmax(0, 1fr) !important;
                column-gap: 12px !important; align-items: start !important;
                width: 100% !important; max-width: none !important;
                margin: 0 !important; padding: 0 12px !important;
                float: none !important; box-sizing: border-box !important;
            }
            body.mp-custom-chrome #column-left {
                grid-column: 1; grid-row: 1; justify-self: end; align-self: start;
                float: none !important; width: 200px !important; max-width: 200px !important; margin: 0 !important;
            }
            body.mp-custom-chrome #content {
                grid-column: 2; grid-row: 1; float: none !important;
                width: auto !important; max-width: 760px !important; min-width: 0 !important;
                margin: 0 !important; padding: 0 !important;
            }
            @media (max-width: 1210px) {
                body.mp-custom-chrome #container {
                    grid-template-columns: 200px minmax(0, 1fr) !important;
                }
                body.mp-custom-chrome #column-left { justify-self: start; }
                body.mp-custom-chrome #content { grid-column: 2; max-width: none !important; }
            }
            body.mp-custom-chrome header .container { position: relative; }
            #mp-header-address {
                position: absolute; left: 50%; right: auto; top: 15px; transform: translateX(-50%);
                font-family: var(--mpc-font); font-size: 12px; color: var(--mpc-ink-2);
                white-space: nowrap; max-width: 45%; overflow: hidden; text-overflow: ellipsis; z-index: 5;
                background: var(--mpc-surface); border: 1px solid var(--mpc-line); border-radius: 999px;
                padding: 7px 13px; box-shadow: var(--mpc-shadow-3);
            }
            #mp-header-address i { color: var(--mpc-primary); margin-right: 6px; }
            #mp-design-switch {
                position: fixed; top: 8px; right: 10px; z-index: 10060;
                display: inline-flex; align-items: center; gap: 6px;
                padding: 7px 10px; border: 1px solid var(--mpc-line); border-radius: 999px;
                background: rgba(255,255,255,.95); color: var(--mpc-primary-2);
                font-size: 11px; font-weight: 650; cursor: pointer; box-shadow: var(--mpc-shadow-3);
                font-family: var(--mpc-font); white-space: nowrap; backdrop-filter: blur(6px);
            }
            body.mp-custom-chrome #mp-op-header { padding-right: 106px; }
            #mp-design-switch:hover { background: var(--mpc-primary-soft); border-color: var(--mpc-primary-line); }
            body.mp-old-design #mp-order-panel,
            body.mp-old-design #mp-menu-wrap,
            body.mp-old-design .mp-smart-toolbar,
            body.mp-old-design #mp-manager-btn { display: none !important; }
            body.mp-old-design #column-right { display: block !important; }
            body.mp-old-design header nav { display: block !important; }
            body.mp-old-design #content { width: 594px !important; margin-right: 215px !important; }
            body.mp-old-design #mp-design-switch { top: 78px; }
            body.mp-issuance-left #content { margin-left: 355px !important; }
            body.mp-issuance-left #mp-op-header { padding-right: 14px; }
            @media (max-width: 900px) {
                body.mp-issuance-left #content { margin-left: 215px !important; }
            }

            /* ================= Сводка за день ================= */
            #mp-today-stats {
                position: static; margin: 8px 8px 8px; padding: 10px 9px 9px;
                border: 1px solid var(--mpc-line); border-radius: 12px;
                background: linear-gradient(160deg, #ffffff 0%, #f6f7ff 100%);
                box-shadow: var(--mpc-shadow-3);
                font-family: var(--mpc-font); color: var(--mpc-ink);
                box-sizing: border-box;
            }
            #mp-today-stats * { box-sizing: border-box; }
            .mp-ts-head {
                display: flex; align-items: center; gap: 6px; padding: 0 1px 7px;
                margin-bottom: 2px; border-bottom: 1px solid var(--mpc-line);
            }
            .mp-ts-live {
                width: 7px; height: 7px; border-radius: 50%; flex: 0 0 7px;
                background: var(--mpc-success); box-shadow: 0 0 0 3px rgba(31, 157, 106, .14);
            }
            .mp-ts-title {
                font-size: 10.5px; line-height: 1.2; font-weight: 800; letter-spacing: .05em;
                text-transform: uppercase; color: var(--mpc-ink-2); white-space: nowrap;
            }
            .mp-ts-date { margin-left: auto; font-size: 10px; font-weight: 650; color: var(--mpc-ink-3); white-space: nowrap; }
            .mp-ts-orders { display: flex; align-items: center; justify-content: space-between; gap: 7px; padding: 7px 1px 6px; }
            .mp-ts-orders-label { font-size: 11.5px; line-height: 1.25; color: var(--mpc-ink-2); font-weight: 600; }
            .mp-ts-orders b {
                font-size: 25px; line-height: 1; font-weight: 800; letter-spacing: -.04em;
                color: var(--mpc-primary-2); font-variant-numeric: tabular-nums;
            }
            .mp-ts-row {
                display: flex; align-items: center; gap: 6px; padding: 5px 1px 0;
                margin-top: 4px; border-top: 1px dashed var(--mpc-line);
                font-size: 11.5px; line-height: 1.25; color: var(--mpc-ink-2);
            }
            .mp-ts-dot { width: 7px; height: 7px; border-radius: 3px; flex: 0 0 7px; }
            .mp-ts-dot.cash { background: var(--mpc-success); }
            .mp-ts-dot.card { background: var(--mpc-primary); }
            .mp-ts-dot.cashbox { background: var(--mpc-warning); }
            .mp-ts-row.mp-ts-balance-row {
                margin-top: 6px; padding-top: 7px; border-top: 1px solid var(--mpc-line);
            }
            .mp-ts-row.mp-ts-balance-row .mp-ts-label { color: var(--mpc-ink); font-weight: 700; }
            .mp-ts-row.mp-ts-balance-row b { font-size: 13px; color: var(--mpc-primary-2); font-weight: 800; }
            .mp-ts-label { flex: 1 1 auto; min-width: 0; white-space: nowrap; font-weight: 600; }
            .mp-ts-row b {
                flex: 0 0 auto; font-size: 12px; font-weight: 750; color: var(--mpc-ink);
                white-space: nowrap; font-variant-numeric: tabular-nums; text-align: right;
            }

            #mp-menu-wrap { background: var(--mpc-bg); padding: 8px; border-radius: var(--mpc-radius-2); }
            #mp-menu-switch {
                display: inline-flex; align-items: center; justify-content: center;
                width: 32px; height: 30px; margin: 0 0 8px 0; padding: 0;
                border: 1px solid var(--mpc-line); border-radius: 8px; background: var(--mpc-surface);
                color: var(--mpc-primary-2); font-size: 18px; font-weight: 700; line-height: 1; cursor: pointer;
                box-shadow: var(--mpc-shadow-3);
            }
            #mp-menu-switch:hover { background: var(--mpc-primary-soft); border-color: var(--mpc-primary-line); }
            #column-left .mp-left-menu { list-style: none; margin: 0; padding: 0; background: transparent; }
            #column-left .mp-native-menu { display: none !important; }
            body.mp-menu-native #column-left .mp-native-menu { display: block !important; }
            body.mp-menu-native #mp-menu-wrap .mp-left-menu { display: none; }
            #column-left .mp-left-menu > li {
                margin: 0 0 7px 0; border: 1px solid var(--mpc-line); border-radius: 10px;
                background: var(--mpc-surface); overflow: hidden; transition: border-color .12s, box-shadow .12s, background .12s;
            }
            #column-left .mp-left-menu > li:last-child { margin-bottom: 0; }
            #column-left .mp-left-menu > li:hover { border-color: var(--mpc-primary-line); box-shadow: var(--mpc-shadow-3); }
            #column-left .mp-left-menu > li > a {
                display: flex; align-items: center; gap: 9px; padding: 11px 12px;
                font-family: var(--mpc-font); font-size: 12.5px; color: var(--mpc-ink-2);
                text-decoration: none; line-height: 1.3;
            }
            #column-left .mp-left-menu > li > a:hover { background: var(--mpc-surface-2); color: var(--mpc-primary-2); }
            #column-left .mp-left-menu > li.active { border-color: var(--mpc-primary-line); background: var(--mpc-primary-soft); }
            #column-left .mp-left-menu > li.active > a {
                background: transparent; color: var(--mpc-primary-2); font-weight: 700;
                box-shadow: inset 3px 0 0 var(--mpc-primary);
            }
            #column-left .mp-left-menu > li > a i { width: 16px; text-align: center; color: var(--mpc-ink-3); }
            #column-left .mp-left-menu > li.active > a i { color: var(--mpc-primary); }
            #column-left .mp-menu-text { flex: 1; }
            #column-left .mp-left-menu .count,
            #column-left .mp-left-menu .mp-menu-count {
                margin-left: auto; background: var(--mpc-primary); color: #fff; font-size: 10.5px;
                font-weight: 700; border-radius: 10px; padding: 1px 7px; line-height: 1.5;
            }
            #column-left .mp-left-menu > li.mp-menu-sep { height: 7px; margin: 0; padding: 0; border: 0 !important; background: transparent; box-shadow: none !important; }
            #column-left .mp-menu-more > details > summary {
                display: flex; align-items: center; gap: 9px; padding: 11px 12px;
                font-family: var(--mpc-font); font-size: 12.5px; color: var(--mpc-ink-2);
                cursor: pointer; list-style: none; user-select: none;
            }
            #column-left .mp-menu-more > details > summary::-webkit-details-marker { display: none; }
            #column-left .mp-menu-more > details > summary::after { content: '▾'; margin-left: auto; color: var(--mpc-ink-3); }
            #column-left .mp-menu-more > details[open] > summary::after { content: '▴'; }
            #column-left .mp-menu-more > details[open] > summary { background: var(--mpc-surface-2); }
            #column-left .mp-left-menu .mp-submenu { list-style: none; margin: 0; padding: 7px; background: var(--mpc-surface-2); }
            #column-left .mp-left-menu .mp-submenu > li { margin: 0 0 5px 0; border: 1px solid var(--mpc-line); border-radius: 8px; background: var(--mpc-surface); }
            #column-left .mp-left-menu .mp-submenu > li:last-child { margin-bottom: 0; }
            #column-left .mp-left-menu .mp-submenu > li > a { padding: 8px 10px 8px 31px; font-size: 12px; }
            #column-left .mp-menu-bottom { margin-top: 9px !important; border-top: none !important; }

            #mp-menu-brand {
                display: flex; align-items: center; gap: 9px; padding: 3px 4px 11px 4px; margin-bottom: 8px;
                border-bottom: 1px solid var(--mpc-line);
            }
            #mp-menu-brand .mp-brand-mark { width: 30px; height: 30px; border-radius: 9px; font-size: 11px; }
            #mp-menu-brand .mp-brand-name { font-size: 12.5px; }
            #mp-menu-brand .mp-brand-sub { font-size: 9.5px; }

            /* ================= Удобные списки ================= */
            body.mp-smart-list #content .box-filter { display: none !important; }
            .mp-smart-toolbar {
                margin: 12px 0; padding: 12px; background: var(--mpc-surface);
                border: 1px solid var(--mpc-line); border-radius: var(--mpc-radius-2);
                font-family: var(--mpc-font); font-size: 13px; color: var(--mpc-ink);
                box-shadow: var(--mpc-shadow-3);
            }
            .mp-smart-row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
            .mp-smart-row + .mp-smart-row { margin-top: 9px; }
            .mp-smart-toolbar input[type="text"] {
                flex: 1; min-width: 160px; padding: 10px 12px; font-size: 13.5px;
                border: 1px solid var(--mpc-line-2); border-radius: 10px; outline: none;
                background: var(--mpc-surface-2); color: var(--mpc-ink); transition: border-color .15s, box-shadow .15s;
            }
            .mp-smart-toolbar input[type="text"]:focus { border-color: var(--mpc-primary); box-shadow: 0 0 0 3px rgba(91,91,214,.12); background: #fff; }
            .mp-smart-toolbar label { display: inline-flex; align-items: center; gap: 6px; font-size: 11.5px; color: var(--mpc-ink-2); cursor: pointer; user-select: none; }
            .mp-smart-toolbar input[type="checkbox"] { accent-color: var(--mpc-primary); }
            .mp-smart-counter { margin-left: auto; color: var(--mpc-ink-3); font-size: 11.5px; white-space: nowrap; }
            #content ul.list > li.mp-issue-row,
            #content ul.list > li.mp-inv-row {
                border: 1px solid var(--mpc-line); border-radius: 11px; background: var(--mpc-surface);
                padding: 11px 13px; margin-bottom: 8px; transition: border-color .14s, box-shadow .14s;
            }
            #content ul.list > li.mp-issue-row:hover,
            #content ul.list > li.mp-inv-row:hover { border-color: var(--mpc-primary-line); box-shadow: var(--mpc-shadow-3); }
            .mp-issue-cell {
                display: inline-block; margin: 0 8px 6px 0; padding: 3px 9px;
                border-radius: 999px; font-size: 10.5px; font-weight: 700;
                background: var(--mpc-success-soft); color: var(--mpc-success-2);
                border: 1px solid var(--mpc-success-line); vertical-align: middle;
            }
            .mp-issue-cell.none { background: var(--mpc-surface-3); color: var(--mpc-ink-3); border-color: var(--mpc-line); }
            #content ul.list > li.mp-issue-row { position: relative; }
            .mp-issue-cell-big {
                position: absolute; right: 145px; top: 50%; transform: translateY(-50%);
                display: flex; flex-direction: column; align-items: center; justify-content: center;
                width: 104px; pointer-events: none; text-align: center; color: var(--mpc-primary);
            }
            .mp-issue-cell-big b { font-size: 44px; line-height: .95; font-weight: 800; letter-spacing: -.04em; }
            .mp-issue-cell-big span { font-size: 9.5px; text-transform: uppercase; letter-spacing: .08em; color: var(--mpc-ink-3); margin-top: 3px; }
            .mp-issue-cell-big.none { color: var(--mpc-ink-3); }
            .mp-issue-cell-big.none span { color: var(--mpc-ink-3); }
            .mp-issue-cell-big.mp-assignable { pointer-events: auto; }
            .mp-issue-assign-btn {
                display: inline-flex; align-items: center; justify-content: center;
                padding: 10px 12px; border: 1px solid var(--mpc-primary-line); border-radius: 10px;
                background: var(--mpc-primary-soft); color: var(--mpc-primary-2);
                font: 750 12px/1.2 var(--mpc-font); cursor: pointer; white-space: nowrap;
                box-shadow: var(--mpc-shadow-3); transition: background .15s, border-color .15s;
            }
            .mp-issue-assign-btn:hover { background: #e3e7ff; border-color: #c7ccff; }
            .mp-issue-assign-btn:active { transform: translateY(1px); }
            @media (max-width: 1100px) {
                .mp-issue-cell-big { right: 125px; width: 84px; }
                .mp-issue-cell-big b { font-size: 36px; }
            }
            @media (max-width: 700px) {
                .mp-issue-cell-big { position: static; transform: none; flex-direction: row; gap: 7px; width: auto; margin: 8px 0 0 0; justify-content: flex-start; }
                .mp-issue-cell-big b { font-size: 24px; }
            }
            #content ul.list > li .buttons .mp-issue-cell { display: block; margin: 0 0 7px 0; padding: 4px 8px; text-align: center; font-size: 11.5px; }
            .mp-issue-group {
                list-style: none; margin: 12px 0 6px 0; padding: 9px 12px;
                background: var(--mpc-surface-3); border: 1px solid var(--mpc-line); border-radius: 9px;
                font-weight: 700; color: var(--mpc-primary-2); font-size: 12px;
            }
            #content ul.list > li.mp-inv-row { display: flow-root !important; }
            #content ul.list > li.mp-inv-checked {
                border-color: var(--mpc-success-line) !important; background: var(--mpc-success-soft) !important;
                box-shadow: inset 3px 0 0 var(--mpc-success);
            }
            #content ul.list > li.mp-inv-hide { display: none !important; }

            @media (max-width: 640px) {
                #mp-accept-panel { width: calc(100vw - 24px); right: 12px; top: 78px; }
                .mp-tools-stat { grid-template-columns: 1fr; }
                .mp-cash-stat-grid { grid-template-columns: 1fr; }
                .mp-modal { padding: 16px; }
            }

            #mp-manager-btn { opacity: .55; }
            #content ul.list > li.mp-issue-row > .buttons .flat-button,
            #content ul.list > li.mp-inv-row > .buttons .flat-button {
                background: var(--mpc-primary); border: 1px solid var(--mpc-primary); color: #fff;
                border-radius: 8px; font-weight: 650; box-shadow: none;
            }
            #content ul.list > li.mp-issue-row > .buttons .flat-button:hover,
            #content ul.list > li.mp-inv-row > .buttons .flat-button:hover { background: var(--mpc-primary-2); border-color: var(--mpc-primary-2); }
            #content ul.list > li.mp-issue-row > .buttons button.cart {
                background: var(--mpc-surface-3); border: 1px solid var(--mpc-line); color: var(--mpc-ink-2);
                border-radius: 8px; font-weight: 650; box-shadow: none;
            }
            #content ul.list > li.mp-issue-row > .buttons button.cart:hover { background: var(--mpc-primary-soft); border-color: var(--mpc-primary-line); color: var(--mpc-primary-2); }
            .mp-manager-row input[type="checkbox"],
            .mp-smart-toolbar input[type="checkbox"],
            #mp-list-toolbar input[type="checkbox"] {
                -webkit-appearance: none; appearance: none; width: 17px; height: 17px;
                border: 1px solid var(--mpc-line-2); border-radius: 5px; background: #fff;
                position: relative; cursor: pointer; transform: none; flex: 0 0 17px;
                vertical-align: -3px; margin: 0 1px 0 0;
            }
            .mp-manager-row input[type="checkbox"] { width: 18px; height: 18px; flex-basis: 18px; }
            .mp-manager-row input[type="checkbox"]:checked,
            .mp-smart-toolbar input[type="checkbox"]:checked,
            #mp-list-toolbar input[type="checkbox"]:checked { background: var(--mpc-primary); border-color: var(--mpc-primary); }
            .mp-manager-row input[type="checkbox"]:checked::after,
            .mp-smart-toolbar input[type="checkbox"]:checked::after,
            #mp-list-toolbar input[type="checkbox"]:checked::after {
                content: '✓'; position: absolute; left: 3px; top: -1px; color: #fff;
                font-size: 12px; font-weight: 800; line-height: 17px;
            }
            .mp-modal input[type="file"]::file-selector-button {
                background: var(--mpc-primary-soft); color: var(--mpc-primary-2);
                border: 1px solid var(--mpc-primary-line); border-radius: 7px;
                padding: 6px 10px; margin-right: 8px; cursor: pointer;
                font-family: var(--mpc-font); font-size: 12px; font-weight: 650;
            }
            .mp-modal input[type="file"]::file-selector-button:hover { background: #e3e7ff; }

            /* ================= Касса: полноэкранный центр ================= */
            #mp-cash-modal.mp-cash-full {
                position: fixed !important;
                inset: 10px !important;
                width: auto !important;
                height: auto !important;
                max-width: none !important;
                max-height: none !important;
                transform: none !important;
                margin: 0 !important;
                padding: 0 !important;
                border: 1px solid var(--mpc-line) !important;
                border-radius: 18px !important;
                overflow: hidden !important;
                background: var(--mpc-surface-2) !important;
                box-shadow: 0 24px 80px rgba(23, 31, 46, .28) !important;
                z-index: 10055 !important;
            }
            .mp-cash-shell {
                height: 100%; min-height: 0; display: flex; flex-direction: column;
                font-family: var(--mpc-font); font-size: 13.5px; color: var(--mpc-ink);
            }
            .mp-cash-head {
                flex: 0 0 auto; display: flex; align-items: center; justify-content: space-between;
                gap: 16px; padding: 13px 18px; color: #fff;
                background: linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%);
            }
            .mp-cash-title { display: flex; align-items: center; gap: 11px; min-width: 0; }
            .mp-cash-title .mp-brand-mark {
                width: 40px; height: 40px; border-radius: 12px; font-size: 13px;
                background: rgba(255,255,255,.18); border: 1px solid rgba(255,255,255,.30);
                box-shadow: none; flex: 0 0 40px;
            }
            .mp-cash-title h2 { margin: 0; font-size: 22px; line-height: 1.15; color: #fff; letter-spacing: -.02em; }
            .mp-cash-sub {
                margin-top: 3px; font-size: 11.5px; color: rgba(255,255,255,.80);
                white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 58vw;
            }
            .mp-cash-head-actions { display: flex; align-items: center; gap: 8px; flex: 0 0 auto; }
            .mp-cash-pill {
                display: inline-flex; align-items: center; padding: 6px 11px; border-radius: 999px;
                background: rgba(255,255,255,.14); border: 1px solid rgba(255,255,255,.26);
                font-size: 11.5px; font-weight: 650; white-space: nowrap;
            }
            .mp-cash-close {
                float: none; background: #fff; color: var(--mpc-danger-2);
                border: 1px solid rgba(255,255,255,.45); padding: 7px 12px; border-radius: 9px;
                font: 700 12px var(--mpc-font); cursor: pointer; white-space: nowrap;
            }
            .mp-cash-close:hover { background: #fff1f0; }
            .mp-cash-kpis {
                flex: 0 0 auto; display: grid; grid-template-columns: repeat(6, minmax(0, 1fr));
                gap: 9px; padding: 11px 16px; background: var(--mpc-surface-2);
            }
            .mp-cash-kpi {
                min-width: 0; background: #fff; border: 1px solid var(--mpc-line);
                border-left: 3px solid var(--mpc-primary); border-radius: 11px; padding: 9px 11px;
                box-shadow: var(--mpc-shadow-3);
            }
            .mp-cash-kpi .label {
                float: none !important; width: auto !important; max-width: none !important; clear: both;
                font-size: 10.5px; line-height: 1.2; letter-spacing: .05em; text-transform: uppercase;
                color: var(--mpc-ink-3); font-weight: 750; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
            }
            .mp-cash-kpi .value {
                float: none !important; width: auto !important;
                margin-top: 4px; font-size: 19px; line-height: 1.15; font-weight: 800;
                color: var(--mpc-ink); letter-spacing: -.025em; white-space: nowrap;
                overflow: hidden; text-overflow: ellipsis;
            }
            .mp-cash-kpi .sub {
                float: none !important; width: auto !important; clear: both;
                margin-top: 3px; font-size: 10.5px; line-height: 1.25; color: var(--mpc-ink-3);
                white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
            }
            .mp-cash-kpi.primary { border-left-color: var(--mpc-primary); }
            .mp-cash-kpi.violet { border-left-color: var(--mpc-violet); }
            .mp-cash-kpi.amber { border-left-color: var(--mpc-warning); }
            .mp-cash-tabs {
                flex: 0 0 auto; display: flex; gap: 3px; padding: 0 16px; background: #fff;
                border-top: 1px solid var(--mpc-line); border-bottom: 1px solid var(--mpc-line);
                overflow-x: auto; scrollbar-width: thin;
            }
            .mp-cash-tab {
                display: inline-flex; align-items: center; gap: 6px; border: 0; border-bottom: 3px solid transparent;
                background: transparent; padding: 11px 13px 9px; cursor: pointer; white-space: nowrap;
                font: 650 13px var(--mpc-font); color: var(--mpc-ink-2); transition: color .14s, border-color .14s, background .14s;
            }
            .mp-cash-tab:hover { color: var(--mpc-primary-2); background: var(--mpc-primary-soft); }
            .mp-cash-tab.active { color: var(--mpc-primary-2); border-bottom-color: var(--mpc-primary); font-weight: 750; }
            .mp-cash-tab-count {
                display: inline-flex; align-items: center; justify-content: center; min-width: 20px; height: 18px;
                padding: 0 6px; border-radius: 999px; background: var(--mpc-surface-3); color: var(--mpc-ink-2);
                font-size: 10.5px; font-weight: 750;
            }
            .mp-cash-tab.active .mp-cash-tab-count { background: var(--mpc-primary-soft); color: var(--mpc-primary-2); }
            .mp-cash-toolbar {
                flex: 0 0 auto; padding: 9px 16px; background: #fff; border-bottom: 1px solid var(--mpc-line);
            }
            .mp-cash-toolbar-fields { display: flex; flex-wrap: wrap; gap: 7px; align-items: flex-end; }
            .mp-cash-toolbar-info {
                display: flex; align-items: baseline; gap: 9px; padding: 3px 2px; font-size: 12.5px; color: var(--mpc-ink-3);
            }
            .mp-cash-toolbar-info b { color: var(--mpc-ink); font-size: 13.5px; }
            .mp-cash-field { display: flex; flex-direction: column; gap: 3px; min-width: 118px; }
            .mp-cash-field label {
                float: none !important; width: auto !important; max-width: none !important;
                font-size: 9.5px; line-height: 1.1; text-transform: uppercase; letter-spacing: .06em;
                color: var(--mpc-ink-3); font-weight: 750;
            }
            .mp-modal .mp-cash-field input[type="text"],
            .mp-modal .mp-cash-field input[type="datetime-local"],
            .mp-modal .mp-cash-field input[type="number"],
            .mp-modal .mp-cash-field select {
                width: 100%; height: 36px; padding: 0 10px; border: 1px solid var(--mpc-line-2);
                border-radius: 9px; background: #fff; color: var(--mpc-ink);
                font: 13px var(--mpc-font); outline: none; box-shadow: none;
            }
            .mp-modal .mp-cash-field input:focus, .mp-modal .mp-cash-field select:focus {
                border-color: var(--mpc-primary); box-shadow: 0 0 0 3px rgba(91,91,214,.12);
            }
            .mp-cash-search-field { flex: 1 1 250px; min-width: 220px; }
            .mp-cash-field-grow { flex: 1 1 190px; min-width: 170px; }
            .mp-cash-toolbar .mp-tools-btn { height: 36px; padding: 0 13px; font-size: 12px; flex: 0 0 auto; }
            .mp-cash-toolbar-count {
                margin-left: auto; align-self: center; padding-top: 12px;
                font-size: 11.5px; color: var(--mpc-ink-3); white-space: nowrap;
            }
            .mp-cash-toolbar-count b { color: var(--mpc-ink); }
            .mp-cash-content {
                flex: 1 1 auto; min-height: 0; overflow: auto; padding: 13px 16px 16px;
                background: var(--mpc-surface-2); scrollbar-width: thin;
            }
            .mp-cash-message {
                margin-bottom: 10px; padding: 10px 12px; border: 1px solid; border-radius: 10px;
                font-size: 12.5px; font-weight: 600; line-height: 1.4;
            }
            .mp-cash-message.ok { background: var(--mpc-success-soft); border-color: var(--mpc-success-line); color: var(--mpc-success-2); }
            .mp-cash-message.err { background: var(--mpc-danger-soft); border-color: var(--mpc-danger-line); color: var(--mpc-danger-2); }
            .mp-cash-layout { display: grid; grid-template-columns: minmax(0, 1fr) 340px; gap: 13px; align-items: start; }
            .mp-cash-table-card, .mp-cash-detail, .mp-cash-form-card, .mp-cash-mini-card {
                background: #fff; border: 1px solid var(--mpc-line); border-radius: 12px;
                box-shadow: var(--mpc-shadow-3); overflow: hidden; min-width: 0;
            }
            .mp-cash-card-head {
                display: flex; align-items: center; justify-content: space-between; gap: 12px;
                padding: 11px 13px; border-bottom: 1px solid var(--mpc-line); background: #fff;
            }
            .mp-cash-card-head b { display: block; font-size: 14px; line-height: 1.25; color: var(--mpc-ink); }
            .mp-cash-card-head span { display: block; margin-top: 2px; font-size: 11px; color: var(--mpc-ink-3); }
            .mp-cash-card-total { font-size: 17px; font-weight: 800; color: var(--mpc-primary-2); white-space: nowrap; letter-spacing: -.02em; }
            .mp-cash-table-wrap { overflow: auto; max-height: 62vh; scrollbar-width: thin; }
            .mp-cash-table { width: 100%; min-width: 1080px; margin: 0; font-size: 12.5px; }
            .mp-cash-table th {
                position: sticky; top: 0; z-index: 2; padding: 8px 9px; white-space: nowrap;
                background: var(--mpc-surface-3); color: var(--mpc-ink-2);
                font-size: 10.5px; font-weight: 750; letter-spacing: .04em; text-transform: uppercase;
            }
            .mp-cash-table td { padding: 8px 9px; vertical-align: middle; }
            .mp-cash-table .num { text-align: right; white-space: nowrap; }
            .mp-cash-table .nowrap { white-space: nowrap; }
            .mp-cash-table .mp-cash-comment-cell {
                max-width: 210px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--mpc-ink-2);
            }
            .mp-cash-row { cursor: pointer; }
            .mp-cash-row:hover td { background: #f7f9ff !important; }
            .mp-cash-row.selected td { background: var(--mpc-primary-soft) !important; }
            .mp-cash-row.selected td:first-child { box-shadow: inset 3px 0 0 var(--mpc-primary); }
            .mp-cash-cell-badge { position: static; display: inline-flex; align-items: center; padding: 3px 8px; border-radius: 999px; font-size: 11px; background: var(--mpc-primary-soft); color: var(--mpc-primary-2); border: 1px solid var(--mpc-primary-line); }
            .mp-cash-pay-badge {
                display: inline-flex; align-items: center; padding: 3px 8px; border-radius: 999px;
                border: 1px solid; font-size: 10.5px; font-weight: 750; white-space: nowrap;
            }
            .mp-cash-pay-badge.cash { background: var(--mpc-success-soft); border-color: var(--mpc-success-line); color: var(--mpc-success-2); }
            .mp-cash-pay-badge.card { background: var(--mpc-primary-soft); border-color: var(--mpc-primary-line); color: var(--mpc-primary-2); }
            .mp-cash-pay-badge.qr { background: var(--mpc-violet-soft); border-color: #e2d6ff; color: #6d31d9; }
            .mp-cash-detail { position: sticky; top: 0; }
            .mp-cash-detail-empty { padding: 26px 18px; text-align: center; color: var(--mpc-ink-3); font-size: 12.5px; line-height: 1.5; }
            .mp-cash-detail-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; padding: 12px 14px 8px; border-bottom: 1px solid var(--mpc-line); }
            .mp-cash-detail-kicker { font-size: 10px; text-transform: uppercase; letter-spacing: .07em; color: var(--mpc-ink-3); font-weight: 750; }
            .mp-cash-detail-title { margin-top: 3px; font-size: 15px; font-weight: 800; color: var(--mpc-ink); word-break: break-word; }
            .mp-cash-detail-amount { padding: 10px 14px 4px; font-size: 42px; line-height: 1.1; font-weight: 900; letter-spacing: -.035em; color: var(--mpc-primary-2); }
            .mp-cash-detail-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 0 12px; padding: 4px 14px 9px; }
            .mp-cash-detail-item { min-width: 0; padding: 6px 0; border-bottom: 1px solid var(--mpc-line); }
            .mp-cash-detail-item span { display: block; font-size: 9.5px; line-height: 1.2; text-transform: uppercase; letter-spacing: .05em; color: var(--mpc-ink-3); font-weight: 750; }
            .mp-cash-detail-item b { display: block; margin-top: 2px; font-size: 12px; line-height: 1.35; color: var(--mpc-ink); word-break: break-word; }
            .mp-cash-detail-item:last-child { grid-column: 1 / -1; }
            .mp-cash-detail-sub { padding: 8px 14px 6px; font-size: 10px; text-transform: uppercase; letter-spacing: .06em; color: var(--mpc-ink-3); font-weight: 750; }
            .mp-cash-cell-history { max-height: 280px; overflow: auto; padding: 0 14px 13px; scrollbar-width: thin; }
            .mp-cash-cell-history-row { margin-bottom: 6px; padding: 7px 8px; background: var(--mpc-surface-2); border: 1px solid var(--mpc-line); border-radius: 8px; }
            .mp-cash-cell-history-row.active { background: var(--mpc-primary-soft); border-color: var(--mpc-primary-line); }
            .mp-cash-cell-history-row .row-top { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
            .mp-cash-cell-history-row code { font-size: 10.5px; color: var(--mpc-ink-2); overflow: hidden; text-overflow: ellipsis; }
            .mp-cash-cell-history-row .row-name { margin-top: 3px; font-size: 11.5px; font-weight: 650; color: var(--mpc-ink); }
            .mp-cash-cell-history-row .row-dates { margin-top: 2px; font-size: 10px; color: var(--mpc-ink-3); line-height: 1.35; }
            .mp-cash-mini-status { display: inline-flex; align-items: center; padding: 2px 6px; border-radius: 999px; font-size: 9.5px; font-weight: 750; white-space: nowrap; border: 1px solid; }
            .mp-cash-mini-status.storage { background: var(--mpc-success-soft); color: var(--mpc-success-2); border-color: var(--mpc-success-line); }
            .mp-cash-mini-status.issued { background: var(--mpc-surface-3); color: var(--mpc-ink-3); border-color: var(--mpc-line); }
            .mp-cash-report-summary { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 8px; margin-bottom: 12px; }
            .mp-cash-report-stat { min-width: 0; padding: 9px 10px; background: #fff; border: 1px solid var(--mpc-line); border-left: 3px solid var(--mpc-primary); border-radius: 10px; box-shadow: var(--mpc-shadow-3); }
            .mp-cash-report-stat span { display: block; font-size: 9.5px; text-transform: uppercase; letter-spacing: .05em; color: var(--mpc-ink-3); font-weight: 750; white-space: nowrap; }
            .mp-cash-report-stat b { display: block; margin-top: 4px; font-size: 17px; line-height: 1.15; color: var(--mpc-ink); letter-spacing: -.02em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
            .mp-cash-quick-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin-top: 12px; }
            .mp-cash-mini-table { min-width: 0; font-size: 12px; }
            .mp-cash-mini-table th { position: static; }
            .mp-cash-form-card { margin-bottom: 12px; }
            .mp-cash-form-row { display: flex; align-items: flex-end; flex-wrap: wrap; gap: 8px; padding: 12px 14px; }
            .mp-cash-form-row .mp-tools-btn { height: 36px; padding: 0 13px; font-size: 12px; }
            .mp-cash-hint { padding: 0 14px 12px; font-size: 11px; line-height: 1.45; color: var(--mpc-ink-3); }
            .mp-cash-plus { color: var(--mpc-success-2); }
            .mp-cash-minus { color: var(--mpc-danger-2); }
            .mp-cash-empty-note { padding: 12px 14px; font-size: 12px; color: var(--mpc-ink-3); }
            .mp-cash-empty-card { padding: 34px 18px; text-align: center; background: #fff; border: 1px dashed var(--mpc-line-2); border-radius: 12px; color: var(--mpc-ink-3); }
            .mp-cash-empty-card b { display: block; font-size: 14px; color: var(--mpc-ink-2); margin-bottom: 4px; }
            .mp-cash-empty-card span { font-size: 12px; }
            @media (max-width: 1150px) {
                .mp-cash-kpis { grid-template-columns: repeat(3, minmax(0, 1fr)); }
                .mp-cash-report-summary { grid-template-columns: repeat(4, minmax(0, 1fr)); }
                .mp-cash-quick-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
                .mp-cash-layout { grid-template-columns: 1fr; }
                .mp-cash-detail { position: static; }
            }
            @media (max-width: 760px) {
                .mp-cash-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); }
                .mp-cash-report-summary { grid-template-columns: repeat(2, minmax(0, 1fr)); }
                .mp-cash-quick-grid { grid-template-columns: 1fr; }
                .mp-cash-toolbar-count { margin-left: 0; width: 100%; padding-top: 2px; }
                .mp-cash-head { align-items: flex-start; }
                .mp-cash-sub { max-width: 52vw; }
            }

            /* ================= Единое оформление сайта ================= */
            body.mp-custom-chrome #logo img { display: none !important; }
            body.mp-custom-chrome #logo { display: flex !important; align-items: center !important; }
            body.mp-custom-chrome #logo a {
                display: inline-flex !important; align-items: center; gap: 9px; text-decoration: none !important;
                line-height: 1; vertical-align: middle;
            }
            .mp-site-logo-mark {
                width: 36px; height: 36px; border-radius: 10px; display: inline-flex; align-items: center; justify-content: center;
                background: linear-gradient(135deg, #4f46e5, #7c3aed); color: #fff;
                font: 800 14px/1 var(--mpc-font); box-shadow: 0 4px 12px rgba(91,91,214,.24); flex: 0 0 36px;
            }
            .mp-site-logo-text { font: 800 25px/1 var(--mpc-font); letter-spacing: -.035em; color: var(--mpc-ink); white-space: nowrap; }
            body.mp-custom-chrome #content {
                font-family: var(--mpc-font); font-size: 14px; line-height: 1.5; color: var(--mpc-ink);
            }
            body.mp-custom-chrome #content > .box {
                background: #fff; border: 1px solid var(--mpc-line); border-radius: 15px;
                box-shadow: var(--mpc-shadow-3); overflow: hidden;
            }
            body.mp-custom-chrome #content > .box > .box-heading {
                margin: 0; padding: 16px 18px; background: #fff; color: var(--mpc-ink);
                border-bottom: 1px solid var(--mpc-line); font-size: 21px; line-height: 1.25; letter-spacing: -.02em;
            }
            body.mp-custom-chrome #content > .box > .box-data { padding: 16px 18px; font-size: 14px; }
            body.mp-custom-chrome #content > .box > .box-controls {
                padding: 12px 16px; background: var(--mpc-surface-2); border-top: 1px solid var(--mpc-line);
            }
            body.mp-custom-chrome #content > .box > .box-filter {
                margin: 12px 14px; padding: 10px; background: var(--mpc-surface-2);
                border: 1px solid var(--mpc-line); border-radius: 11px;
            }
            body.mp-custom-chrome #content ul.list { margin: 0; padding: 8px 14px 14px; list-style: none; }
            body.mp-custom-chrome #content ul.list > li:not([class*="mp-"]) {
                margin: 8px 0; padding: 12px 14px; background: #fff; border: 1px solid var(--mpc-line);
                border-radius: 11px; list-style: none; color: var(--mpc-ink); line-height: 1.45;
            }
            body.mp-custom-chrome #content .flat-button,
            body.mp-custom-chrome #content button.flat-button {
                display: inline-flex; align-items: center; justify-content: center; gap: 6px;
                min-height: 34px; height: auto; padding: 8px 14px; border: 1px solid var(--mpc-line);
                border-radius: 9px; background: var(--mpc-surface-3); color: var(--mpc-ink-2);
                font: 650 13px/1.25 var(--mpc-font); box-shadow: none; text-shadow: none; cursor: pointer;
                transition: background .15s, border-color .15s, color .15s;
            }
            body.mp-custom-chrome #content .flat-button:hover {
                background: var(--mpc-primary-soft); border-color: var(--mpc-primary-line); color: var(--mpc-primary-2);
            }
            body.mp-custom-chrome #content .flat-button.btn-success { background: var(--mpc-success); border-color: var(--mpc-success); color: #fff; }
            body.mp-custom-chrome #content .flat-button.btn-success:hover { background: var(--mpc-success-2); border-color: var(--mpc-success-2); color: #fff; }
            body.mp-custom-chrome #content .flat-button.btn-danger { background: var(--mpc-danger); border-color: var(--mpc-danger); color: #fff; }
            body.mp-custom-chrome #content .flat-button.btn-danger:hover { background: var(--mpc-danger-2); border-color: var(--mpc-danger-2); color: #fff; }
            body.mp-custom-chrome #content .box-data input[type="text"],
            body.mp-custom-chrome #content .box-data input[type="number"],
            body.mp-custom-chrome #content .box-data input[type="search"],
            body.mp-custom-chrome #content .box-data select,
            body.mp-custom-chrome #content .box-data textarea {
                border: 1px solid var(--mpc-line-2); border-radius: 9px; padding: 9px 11px;
                background: #fff; color: var(--mpc-ink); font: 13.5px/1.35 var(--mpc-font);
                box-shadow: none; outline: none;
            }
            body.mp-custom-chrome #content .box-data input:focus,
            body.mp-custom-chrome #content .box-data select:focus,
            body.mp-custom-chrome #content .box-data textarea:focus {
                border-color: var(--mpc-primary); box-shadow: 0 0 0 3px rgba(91,91,214,.12);
            }
            body.mp-custom-chrome #content .subheader {
                font-size: 11.5px; font-weight: 750; letter-spacing: .06em; text-transform: uppercase; color: var(--mpc-ink-2);
            }
            body.mp-custom-chrome #content .results { font-size: 12.5px; color: var(--mpc-ink-3); }
            body.mp-custom-chrome #content a:not(.flat-button):not([class*="mp-"]):not([id^="mp-"]) {
                color: var(--mpc-primary-2); text-decoration: none; font-weight: 600;
            }
            body.mp-custom-chrome #content a:not(.flat-button):not([class*="mp-"]):not([id^="mp-"]):hover {
                color: var(--mpc-primary); text-decoration: underline;
            }
            body.mp-custom-chrome #content table { font-size: 13px; }
            body.mp-custom-chrome footer { font-family: var(--mpc-font); font-size: 12px; color: var(--mpc-ink-3); }

            /* ================= Соглашение, уведомление обновления и подвал ================= */
            .mp-agreement-backdrop {
                position: fixed; inset: 0; background: rgba(5, 10, 22, .62);
                z-index: 10040; display: none; backdrop-filter: blur(3px);
            }
            .mp-agreement-backdrop.show { display: block; }
            #mp-agreement-modal { width: 760px; }
            .mp-agreement-lead { margin: 0 0 10px; color: var(--mpc-ink-2); font-size: 12.5px; line-height: 1.5; }
            .mp-agreement-text {
                max-height: 48vh; overflow-y: auto; padding: 12px 14px; margin: 10px 0 14px;
                border: 1px solid var(--mpc-line); border-radius: 11px; background: var(--mpc-surface-2);
            }
            .mp-agreement-text p, .mp-agreement-text li {
                margin: 0 0 8px; color: var(--mpc-ink-2); font-size: 12.5px; line-height: 1.5;
            }
            .mp-agreement-text ul { margin: 0 0 8px; padding-left: 19px; }
            .mp-agreement-text b { color: var(--mpc-ink); }
            .mp-agreement-actions { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; }
            .mp-agreement-status { font-size: 11.5px; color: var(--mpc-ink-3); }
            .mp-agreement-actions .mp-tools-btn { min-height: 40px; padding: 10px 16px; font-size: 13px; }
            #mp-update-welcome-modal { width: 500px; }
            .mp-upd-welcome-icon { font-size: 40px; line-height: 1; margin-bottom: 8px; }
            .mp-upd-welcome-ver {
                display: inline-block; padding: 3px 8px; border-radius: 7px; margin-bottom: 8px;
                background: var(--mpc-primary-soft); color: var(--mpc-primary-2); font-size: 11.5px; font-weight: 800;
            }
            .mp-upd-welcome-text {
                padding: 14px 16px; margin: 10px 0 14px; border-radius: 12px;
                background: var(--mpc-success-soft); border: 1px solid var(--mpc-success-line);
                color: var(--mpc-ink); font-size: 15px; line-height: 1.5; font-weight: 700;
            }
            .mp-footer-extra {
                max-width: 760px; margin: 10px auto 0; padding: 10px 12px 0; box-sizing: border-box;
                border-top: 1px dashed var(--mpc-line);
                font-size: 11.5px; line-height: 1.55; color: var(--mpc-ink-2); text-align: center;
            }
            .mp-footer-version { font-weight: 800; color: var(--mpc-ink); margin-bottom: 3px; }
            .mp-footer-extra a { color: var(--mpc-primary-2); text-decoration: underline; font-weight: 650; }
            .mp-footer-extra a:hover { color: var(--mpc-primary); }
            .mp-footer-donate b, .mp-footer-links b { color: var(--mpc-ink); }
            .mp-footer-disclaimer { margin-top: 4px; color: var(--mpc-ink-3); font-size: 10.5px; line-height: 1.5; }
            button.mp-footer-agreement-link {
                border: none; background: none; padding: 0; margin: 0; font: inherit;
                color: var(--mpc-primary-2); text-decoration: underline; cursor: pointer; font-weight: 650;
            }
            button.mp-footer-agreement-link:hover { color: var(--mpc-primary); }
            @media (max-width: 640px) {
                .mp-agreement-text { max-height: 42vh; padding: 10px 11px; }
                .mp-agreement-actions { flex-direction: column; align-items: stretch; }
                .mp-agreement-actions .mp-tools-btn { width: 100%; }
                .mp-footer-extra { font-size: 10.5px; }
            }

            /* ================= Крупнее и читаемее ================= */
            .mp-modal { font-size: 14px; }
            .mp-modal h2 { font-size: 21px; }
            .mp-modal h3 { font-size: 11.5px; }
            .mp-tools-table, .mp-history-table { font-size: 12.5px; }
            .mp-tools-table th, .mp-history-table th { font-size: 10.5px; }
            .mp-tools-btn { font-size: 12.5px; padding: 9px 14px; }
            #mp-accept-panel { font-size: 13.5px; }
            #mp-accept-header { font-size: 13.5px; }
            .mp-acc-label { font-size: 11px; }
            #mp-accept-cell { font-size: 32px; }
            #mp-accept-meta { font-size: 12px; line-height: 1.4; }
            #mp-accept-hint { font-size: 12px; }
            .mp-acc-item { font-size: 12.5px; }
            .mp-acc-item-phone, .mp-acc-item-num { font-size: 11.5px; }
            .mp-acc-btn { font-size: 13px; padding: 10px 12px; }
            #mp-order-panel { font-size: 13.5px; }
            .mp-op-section-title { font-size: 11.5px; }
            .mp-op-btn { font-size: 13px; }
            #mp-list-toolbar { font-size: 13.5px; }
            #mp-list-search { font-size: 14px; }
            #mp-list-counter { font-size: 12px; }
            .mp-list-btn { font-size: 12.5px; }
            #mp-cart-ui { font-size: 13.5px; }
            .mp-cart-head { font-size: 14px; line-height: 1.35; }
            .mp-cart-meta { font-size: 12.5px; }
            .mp-menu-text { font-size: 13.5px; }
            #column-left .mp-left-menu > li > a { font-size: 13px; padding: 11px 12px; }
            #column-left .mp-menu-more > details > summary { font-size: 13px; }
            .mp-brand-name { font-size: 15px; }
            .mp-brand-sub { font-size: 11px; }

            /* ================= Перенос данных ================= */
            .mp-legacy-box {
                margin: 10px 0 12px; padding: 12px; border: 1px solid var(--mpc-primary-line);
                border-radius: 12px; background: linear-gradient(180deg, #f5f4ff 0%, #fbfbff 100%);
            }
            .mp-legacy-head { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
            .mp-legacy-head b { font-size: 14px; color: var(--mpc-primary-2); }
            .mp-legacy-head span { font-size: 11px; color: var(--mpc-ink-3); }
            .mp-legacy-text { margin: 7px 0 8px; font-size: 12.5px; line-height: 1.45; color: var(--mpc-ink-2); }
            .mp-legacy-counts { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 9px; }
            .mp-legacy-chip {
                display: inline-flex; align-items: baseline; gap: 4px; padding: 4px 8px;
                border: 1px solid var(--mpc-line); border-radius: 999px; background: #fff;
                font-size: 11px; color: var(--mpc-ink-3);
            }
            .mp-legacy-chip b { color: var(--mpc-ink); font-size: 12px; }
            .mp-legacy-actions { display: flex; flex-wrap: wrap; gap: 7px; }
            .mp-legacy-note { margin: 8px 0 0; font-size: 11px; line-height: 1.45; color: var(--mpc-ink-3); }
            .mp-import-preview-box {
                padding: 11px; border: 1px solid var(--mpc-line); border-radius: 11px; background: var(--mpc-surface-2);
            }
            .mp-import-preview-title { font-size: 13px; font-weight: 750; color: var(--mpc-ink); margin-bottom: 7px; }

            /* ================= Синхронизация с Яндекс Диском ================= */
            #mp-yandex-token { width: 100%; box-sizing: border-box; }
            .mp-yandex-check {
                display: flex; align-items: center; gap: 7px; margin: 8px 0 2px;
                font-size: 12.5px; color: var(--mpc-ink-2); cursor: pointer; user-select: none;
            }
            .mp-yandex-check input[type="checkbox"] { accent-color: var(--mpc-primary); width: 16px; height: 16px; }
            .mp-yandex-status {
                margin: 8px 0; padding: 9px 11px; border: 1px solid var(--mpc-line); border-radius: 9px;
                background: var(--mpc-surface-2); font-size: 12px; line-height: 1.4; color: var(--mpc-ink-2);
                overflow-wrap: anywhere;
            }
            .mp-yandex-status.ok { background: var(--mpc-success-soft); border-color: var(--mpc-success-line); color: var(--mpc-success-2); }
            .mp-yandex-status.err { background: var(--mpc-danger-soft); border-color: var(--mpc-danger-line); color: var(--mpc-danger-2); }
            .mp-yandex-status.sync { background: var(--mpc-info-soft); border-color: var(--mpc-info-line); color: var(--mpc-primary-2); }
            .mp-yandex-actions { display: flex; gap: 8px; flex-wrap: wrap; }
            .mp-yandex-actions .mp-tools-btn { flex: 1 1 140px; }

            /* ================= Телефоны и планшеты ================= */
            #mp-mobile-menu-btn,
            #mp-mobile-backdrop,
            #mp-mobile-drawer-head { display: none; }

            @media (max-width: 960px) {
                html { -webkit-text-size-adjust: 100%; }
                html.mp-mobile-menu-open body { overflow: hidden !important; }
                body {
                    display: block !important;
                    width: 100% !important;
                    min-width: 0 !important;
                    max-width: 100% !important;
                    overflow-x: hidden !important;
                    padding-bottom: env(safe-area-inset-bottom);
                }
                body.mp-custom-chrome { background: var(--mpc-bg); font-family: var(--mpc-font); }
                body.mp-custom-chrome header {
                    position: sticky !important;
                    top: 0 !important;
                    z-index: 9400 !important;
                    width: 100% !important;
                    height: calc(56px + env(safe-area-inset-top)) !important;
                    min-height: 0 !important;
                    padding-top: env(safe-area-inset-top);
                    margin-bottom: 10px !important;
                    box-sizing: border-box !important;
                    overflow: hidden;
                }
                body.mp-custom-chrome header .container {
                    width: 100% !important;
                    max-width: none !important;
                    margin: 0 !important;
                    padding: 0 54px !important;
                    height: 56px !important;
                    display: flex !important;
                    align-items: center !important;
                    box-sizing: border-box !important;
                }
                body.mp-custom-chrome header #logo {
                    float: none !important;
                    height: 56px !important;
                    padding: 0 !important;
                    margin: 0 !important;
                    display: flex !important;
                    align-items: center !important;
                }
                body.mp-custom-chrome header #logo a { display: inline-flex !important; align-items: center; gap: 7px; }
                .mp-site-logo-mark { width: 30px !important; height: 30px !important; flex: 0 0 30px !important; border-radius: 9px !important; font-size: 12px !important; }
                .mp-site-logo-text { font-size: 20px !important; }
                #mp-header-address { display: none !important; }
                body.mp-custom-chrome #mp-design-switch { display: none !important; }

                #mp-mobile-menu-btn {
                    display: inline-flex !important;
                    align-items: center; justify-content: center;
                    position: fixed !important;
                    top: calc(8px + env(safe-area-inset-top));
                    left: 10px;
                    width: 40px; height: 40px; padding: 0; margin: 0;
                    border: 1px solid var(--mpc-line); border-radius: 12px;
                    background: rgba(255, 255, 255, .96); color: var(--mpc-primary-2);
                    font: 700 20px/1 var(--mpc-font);
                    box-shadow: var(--mpc-shadow-3);
                    cursor: pointer; z-index: 9490;
                    -webkit-tap-highlight-color: transparent;
                }
                #mp-mobile-menu-btn:active { background: var(--mpc-primary-soft); }
                #mp-manager-btn {
                    top: calc(8px + env(safe-area-inset-top)) !important;
                    right: 10px !important;
                    width: 40px !important;
                    height: 40px !important;
                    padding: 0 !important;
                    border-radius: 12px !important;
                    font-size: 0 !important;
                    line-height: 0 !important;
                    opacity: 1 !important;
                    display: inline-flex !important;
                    align-items: center !important;
                    justify-content: center !important;
                    z-index: 9490 !important;
                    -webkit-tap-highlight-color: transparent;
                }
                #mp-manager-btn::before { content: '⚙'; font: 400 19px/1 var(--mpc-font); }

                body.mp-custom-chrome #container {
                    display: block !important;
                    width: 100% !important;
                    max-width: none !important;
                    margin: 0 !important;
                    padding: 0 10px calc(26px + env(safe-area-inset-bottom)) !important;
                    box-sizing: border-box !important;
                }
                body.mp-custom-chrome #content {
                    grid-column: auto !important; grid-row: auto !important;
                    float: none !important;
                    width: 100% !important; max-width: 100% !important; min-width: 0 !important;
                    margin: 0 !important; padding: 0 !important;
                    min-height: 0 !important;
                }
                body.mp-custom-chrome #column-right { display: none !important; }
                body.mp-custom-chrome footer { padding: 0 10px; margin-bottom: 16px !important; font-size: 11px; line-height: 1.5; }

                /* Меню-шторка */
                body.mp-custom-chrome #column-left {
                    display: block !important;
                    position: fixed !important;
                    top: 0 !important; left: 0 !important; bottom: auto !important;
                    height: 100vh !important;
                    height: 100dvh !important;
                    max-height: 100vh !important;
                    max-height: 100dvh !important;
                    min-height: 0 !important;
                    width: min(86vw, 330px) !important;
                    max-width: 330px !important;
                    margin: 0 !important;
                    padding: calc(10px + env(safe-area-inset-top)) 10px calc(32px + env(safe-area-inset-bottom)) !important;
                    background: var(--mpc-bg);
                    overflow-y: auto !important;
                    overflow-x: hidden !important;
                    -webkit-overflow-scrolling: touch;
                    overscroll-behavior: contain;
                    touch-action: pan-y;
                    box-sizing: border-box !important;
                    z-index: 10030 !important;
                    transform: translateX(-105%) !important;
                    transition: transform .22s ease, visibility .22s ease;
                    visibility: hidden;
                    box-shadow: 20px 0 60px rgba(15, 23, 42, .28);
                }
                html.mp-mobile-menu-open body.mp-custom-chrome #column-left {
                    transform: translateX(0) !important;
                    visibility: visible;
                }
                #mp-mobile-backdrop {
                    display: none;
                    position: fixed; inset: 0;
                    background: rgba(15, 23, 42, .45);
                    z-index: 10020;
                    -webkit-tap-highlight-color: transparent;
                }
                html.mp-mobile-menu-open #mp-mobile-backdrop { display: block; }
                #mp-mobile-drawer-head {
                    display: flex; align-items: center; justify-content: space-between; gap: 8px;
                    padding: 2px 4px 10px; margin-bottom: 2px;
                    font: 800 17px/1.2 var(--mpc-font); color: var(--mpc-ink);
                }
                #mp-mobile-drawer-close {
                    width: 38px; height: 38px; border: 1px solid var(--mpc-line); border-radius: 11px;
                    background: #fff; color: var(--mpc-ink-2); font-size: 16px; cursor: pointer;
                }
                body.mp-custom-chrome #column-left .box {
                    width: auto !important; max-width: none !important; margin: 0 !important; padding: 0 !important;
                    background: transparent !important; border: none !important; box-shadow: none !important; border-radius: 0 !important;
                }
                #mp-today-stats { margin: 0 0 10px !important; padding: 12px 12px 10px !important; border-radius: 14px !important; }
                #mp-menu-wrap { background: transparent !important; padding: 0 !important; }
                #mp-menu-brand { padding: 2px 4px 10px !important; }
                #mp-menu-switch { width: 38px; height: 38px; margin: 0 0 6px 0 !important; }
                #column-left .mp-left-menu > li > a,
                body.mp-custom-chrome #column-left ul.box-category > li > a {
                    min-height: 44px; padding: 12px !important; box-sizing: border-box;
                    font-size: 14px !important; line-height: 1.3 !important;
                    display: flex; align-items: center; gap: 9px;
                }
                #column-left .mp-menu-more > details > summary {
                    min-height: 44px; padding: 12px !important; box-sizing: border-box;
                    font-size: 14px !important; line-height: 1.3 !important;
                }
                #column-left .mp-left-menu .mp-submenu > li > a {
                    min-height: 40px; padding: 10px 10px 10px 31px !important; box-sizing: border-box; font-size: 13px !important;
                }
                #column-left .mp-left-menu > li { margin-bottom: 6px; }
                #column-left .mp-left-menu .mp-submenu { padding: 6px !important; }

                /* Контент сайта */
                body.mp-custom-chrome #content > .box {
                    border-radius: 14px !important;
                    overflow-x: auto !important;
                    overflow-y: hidden !important;
                    -webkit-overflow-scrolling: touch;
                }
                body.mp-custom-chrome #content > .box > .box-heading {
                    padding: 13px 14px !important;
                    font-size: 18px !important;
                    line-height: 1.3 !important;
                }
                body.mp-custom-chrome #content > .box > .box-data {
                    padding: 12px 14px !important;
                    overflow-x: auto !important;
                    -webkit-overflow-scrolling: touch;
                }
                body.mp-custom-chrome #content > .box > .box-controls { padding: 10px 12px !important; }
                body.mp-custom-chrome #content .box-data input[type="text"],
                body.mp-custom-chrome #content .box-data input[type="number"],
                body.mp-custom-chrome #content .box-data input[type="search"],
                body.mp-custom-chrome #content .box-data input[type="password"],
                body.mp-custom-chrome #content .box-data select,
                body.mp-custom-chrome #content .box-data textarea {
                    font-size: 16px !important;
                    min-height: 42px;
                    padding: 9px 10px !important;
                }
                body.mp-custom-chrome #content .flat-button {
                    min-height: 42px; padding: 10px 14px !important; font-size: 13px !important;
                }
                body.mp-custom-chrome #content .box-controls .center {
                    display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; align-items: stretch;
                }
                body.mp-custom-chrome #content .box-controls .center > .flat-button,
                body.mp-custom-chrome #content .box-controls .center > button { flex: 1 1 auto; }
                body.mp-custom-chrome #content table.list { min-width: 540px; }
                body.mp-custom-chrome #content .items table { min-width: 460px; }
                body.mp-custom-chrome #content ul.list { padding: 8px 10px 12px !important; }
                body.mp-custom-chrome #content ul.list > li { padding: 12px !important; }
                body.mp-custom-chrome #content ul.list > li > div:not(.buttons):not(.image) {
                    white-space: normal !important; overflow: visible !important; text-overflow: clip !important; line-height: 1.5 !important;
                }
                body.mp-custom-chrome #content ul.list > li .buttons {
                    position: static !important;
                    width: auto !important; top: auto !important; right: auto !important;
                    margin-top: 8px !important;
                    display: flex; flex-wrap: wrap; gap: 6px; align-items: center;
                }
                body.mp-custom-chrome #content ul.list > li .buttons > .flat-button {
                    float: none !important; margin-top: 0 !important; flex: 1 1 auto; min-width: 110px;
                }
                body.mp-custom-chrome #content .box .image {
                    float: none !important; margin: 0 0 6px 0 !important; padding: 0 !important;
                }
                #content ul.list > li.mp-mp-row > .image { float: left !important; margin: 0 10px 4px 0 !important; }
                #content ul.list > li.mp-issue-row .mp-issue-cell-big,
                .mp-issue-cell-big {
                    position: static !important; transform: none !important;
                    flex-direction: row !important; gap: 7px !important;
                    width: auto !important; margin: 8px 0 0 0 !important; justify-content: flex-start !important;
                }
                .mp-issue-cell-big b { font-size: 24px !important; }
                .mp-issue-assign-btn { min-height: 42px; padding: 10px 14px !important; font-size: 13px !important; }
                #content .box ul.list .right {
                    position: static !important; min-width: 0 !important; margin: 8px 0 0 0 !important;
                    padding: 0 !important; border-left: 0 !important;
                }
                body.mp-custom-chrome #content .box-filter {
                    margin: 8px 10px !important; padding: 8px !important; border-radius: 11px !important;
                }
                body.mp-custom-chrome #content .box-filter input.search {
                    padding: 12px 108px 12px 30px !important;
                    font-size: 16px !important; min-height: 44px;
                    background-position: 8px center;
                }
                body.mp-custom-chrome #content .box-filter-actions { right: 8px !important; }
                body.mp-custom-chrome #content .box-filter-actions > .flat-button { padding: 9px 10px !important; font-size: 12px !important; }
                body.mp-custom-chrome #content .box-data.group:has(> .box-filter-actions) { padding-right: 52px !important; }
                .pagination { padding-top: 4px; margin-bottom: 12px; }
                .pagination .results { font-size: 11.5px; }

                /* Удобные списки и фильтры */
                .mp-smart-toolbar, #mp-list-toolbar { margin: 10px 0 !important; padding: 10px !important; border-radius: 12px !important; }
                .mp-smart-toolbar input[type="text"], #mp-list-search {
                    flex: 1 1 100% !important; min-width: 0 !important; width: 100% !important;
                    font-size: 16px !important; min-height: 44px;
                }
                .mp-smart-row, .mp-list-tools { gap: 7px !important; }
                .mp-smart-toolbar label { min-height: 34px; font-size: 12.5px; }
                .mp-smart-counter { margin-left: 0 !important; width: 100%; white-space: normal; }
                .mp-list-search-row { flex-wrap: wrap; }
                .mp-list-tools .mp-list-btn, #mp-list-toolbar .mp-list-btn { flex: 1 1 auto; min-height: 38px; font-size: 12.5px; }

                /* Корзина и окно выдачи */
                #mp-cart-ui { width: 100% !important; max-width: 100% !important; gap: 10px !important; }
                .mp-cart-item { padding: 13px 12px !important; border-radius: 14px; }
                .mp-cart-head { font-size: 14.5px; }
                .mp-cart-pay button, .mp-cart-sub-actions button, .mp-cart-packs button { min-height: 42px; }
                .mp-cart-gen { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; }
                .mp-cart-gen button { min-height: 40px; font-size: 12px; white-space: normal !important; }
                .mp-cart-row input, .mp-cart-comment, .mp-cart-pack-qty { font-size: 16px !important; }
                .mp-cart-row input { min-height: 42px; }
                .mp-cart-row button { width: 42px !important; flex-basis: 42px !important; min-height: 42px; }
                .mp-cart-comment { min-height: 74px; }
                .mp-cart-exec-all { min-height: 48px; font-size: 15px; }
                .mp-cart-result-btn { min-height: 44px; }
                body.mp-order-inline #mp-order-panel {
                    width: 100% !important; max-width: 100% !important; margin: 0 0 12px 0 !important; border-radius: 14px !important;
                }
                #mp-order-panel { font-size: 14px; }
                #mp-op-header { padding: 12px 12px !important; min-height: 48px; }
                #mp-op-body { padding: 10px !important; -webkit-overflow-scrolling: touch; }
                #mp-op-footer { padding: 10px !important; }
                .mp-op-section { padding: 11px 10px !important; margin-bottom: 9px; }
                .mp-op-btn, .mp-op-secondary {
                    min-height: 42px; font-size: 12.5px !important; padding: 9px 8px !important;
                }
                .mp-op-cash-btn { min-height: 42px; font-size: 12px !important; }
                .mp-op-refusal-row input, .mp-op-yandex-row input { font-size: 16px !important; min-height: 42px; }
                #mp-op-comment { font-size: 16px !important; min-height: 78px; }
                #mp-op-execute-btn { min-height: 48px; font-size: 15px !important; }
                #mp-op-report-actions .mp-op-secondary { min-height: 44px; }
                .mp-op-pack-row button { width: 42px; height: 42px; }
                .mp-op-pack-row input { height: 42px; width: 68px; font-size: 16px; }

                /* Панель «Ячейка в работе» — нижняя шторка */
                body.mp-custom-chrome #mp-accept-panel {
                    left: 8px !important;
                    right: 8px !important;
                    top: auto !important;
                    bottom: calc(8px + env(safe-area-inset-bottom)) !important;
                    width: auto !important;
                    max-width: none !important;
                    max-height: 62vh !important;
                    border-radius: 16px !important;
                    z-index: 9300 !important;
                }
                #mp-accept-header { padding: 13px 14px !important; cursor: default !important; font-size: 14px !important; touch-action: manipulation; }
                #mp-accept-header #mp-accept-collapse { padding: 4px 10px !important; font-size: 18px !important; }
                #mp-accept-body { padding: 12px 14px !important; -webkit-overflow-scrolling: touch; }
                #mp-accept-panel.mp-collapsed #mp-accept-header { border-radius: 16px; }
                #mp-accept-panel .mp-acc-btn { min-height: 44px; font-size: 13.5px !important; }
                #mp-accept-panel .mp-acc-placement-row .mp-acc-btn {
                    min-height: 44px; font-size: 12px !important; padding: 9px 6px !important;
                }

                /* Модальные окна — на весь экран телефона */
                .mp-modal {
                    position: fixed !important;
                    top: 8px !important; left: 8px !important; right: 8px !important; bottom: 8px !important;
                    width: auto !important; height: auto !important;
                    max-width: none !important; max-height: none !important;
                    transform: none !important; margin: 0 !important;
                    padding: 16px 14px calc(18px + env(safe-area-inset-bottom)) !important;
                    border-radius: 18px !important;
                    overflow: auto !important;
                    -webkit-overflow-scrolling: touch;
                    font-size: 14px !important;
                }
                .mp-modal-close { float: right; min-height: 40px; padding: 9px 13px !important; font-size: 12.5px !important; }
                .mp-modal h2 { font-size: 19px !important; line-height: 1.25; }
                .mp-modal h3 { font-size: 11.5px !important; }
                .mp-modal input[type="text"], .mp-modal input[type="password"], .mp-modal input[type="number"],
                .mp-modal input[type="datetime-local"], .mp-modal input[type="file"], .mp-modal select, .mp-modal textarea {
                    font-size: 16px !important; min-height: 42px;
                }
                .mp-modal .mp-tools-btn { min-height: 42px; font-size: 13px !important; padding: 10px 13px !important; }
                .mp-modal .mp-tools-row { align-items: stretch; }
                .mp-tools-stat { grid-template-columns: 1fr !important; gap: 8px !important; }
                .mp-tools-table, .mp-history-table { min-width: 620px; }
                .mp-storage-add-row input, .mp-storage-add-row select { font-size: 16px !important; min-height: 42px; }
                .mp-storage-cell-actions .mp-tools-btn { min-height: 38px; }
                .mp-grid-container { grid-template-columns: repeat(auto-fill, minmax(58px, 1fr)) !important; max-height: 190px !important; }
                .mp-cell { min-height: 42px; padding: 10px 4px; font-size: 13.5px; }
                .mp-grid-header { gap: 8px; align-items: flex-start; }
                .mp-grid-header > div:first-child { flex: 1; min-width: 0; }
                .mp-controls { display: flex; flex: 0 0 auto; gap: 6px; }
                .mp-controls button { width: 36px; height: 36px; margin-left: 0 !important; }
                #mp-manager-modal .mp-manager-row { min-height: 44px; font-size: 14px; gap: 12px; }
                #mp-manager-modal input[type="checkbox"] { width: 22px; height: 22px; flex-basis: 22px; }
                #mp-manager-modal input[type="checkbox"]:checked::after { left: 4px; line-height: 20px; font-size: 14px; }
                .mp-yandex-actions .mp-tools-btn { flex: 1 1 100%; }
                .mp-legacy-actions .mp-tools-btn { flex: 1 1 100%; }

                /* Полноэкранная касса */
                #mp-cash-modal.mp-cash-full {
                    top: 0 !important; left: 0 !important; right: 0 !important; bottom: 0 !important;
                    border: 0 !important; border-radius: 0 !important;
                    padding: 0 !important;
                    overflow: hidden !important;
                    background: var(--mpc-surface-2) !important;
                }
                .mp-cash-head {
                    padding: calc(10px + env(safe-area-inset-top)) 10px 10px !important;
                    gap: 8px !important; flex-wrap: nowrap !important; align-items: center !important;
                }
                .mp-cash-title { flex: 1 1 auto; min-width: 0; gap: 8px !important; }
                .mp-cash-title > div:last-child { min-width: 0; }
                .mp-cash-title .mp-brand-mark { width: 34px !important; height: 34px !important; flex: 0 0 34px !important; border-radius: 10px !important; font-size: 11px !important; }
                .mp-cash-title h2 { font-size: 19px !important; }
                .mp-cash-sub { white-space: nowrap !important; overflow: hidden !important; text-overflow: ellipsis !important; max-width: 100% !important; font-size: 10.5px !important; line-height: 1.3; }
                .mp-cash-head-actions { gap: 6px !important; flex: 0 0 auto; }
                .mp-cash-pill { display: none !important; }
                .mp-cash-close { float: none !important; padding: 9px 12px !important; min-height: 40px; font-size: 12.5px !important; }
                .mp-cash-kpis {
                    display: flex !important; overflow-x: auto !important; -webkit-overflow-scrolling: touch;
                    grid-template-columns: none !important; gap: 7px !important; padding: 8px 10px !important;
                    scrollbar-width: thin;
                }
                .mp-cash-kpi { flex: 0 0 46%; min-width: 150px; padding: 8px 9px !important; }
                .mp-cash-kpi .label { font-size: 9.5px !important; }
                .mp-cash-kpi .value { font-size: 16px !important; }
                .mp-cash-kpi .sub { font-size: 9.5px !important; }
                .mp-cash-tabs { padding: 0 6px !important; }
                .mp-cash-tab { padding: 12px 10px 10px !important; font-size: 12.5px !important; min-height: 44px; }
                .mp-cash-toolbar { padding: 8px 10px !important; }
                .mp-cash-toolbar-fields { gap: 6px !important; }
                .mp-cash-field, .mp-cash-search-field, .mp-cash-field-grow { flex: 1 1 100% !important; min-width: 0 !important; }
                .mp-cash-toolbar-fields > .mp-cash-field { flex: 1 1 calc(50% - 4px) !important; }
                .mp-cash-toolbar-fields > .mp-cash-search-field { flex: 1 1 100% !important; }
                .mp-modal .mp-cash-field input[type="text"], .mp-modal .mp-cash-field input[type="datetime-local"],
                .mp-modal .mp-cash-field input[type="number"], .mp-modal .mp-cash-field select {
                    height: 42px !important; font-size: 16px !important;
                }
                .mp-cash-toolbar .mp-tools-btn { height: 42px !important; padding: 0 12px !important; flex: 1 1 auto; font-size: 12.5px !important; }
                .mp-cash-toolbar-count { margin-left: 0 !important; width: 100%; padding-top: 2px !important; }
                .mp-cash-content { padding: 9px 10px calc(14px + env(safe-area-inset-bottom)) !important; -webkit-overflow-scrolling: touch; }
                .mp-cash-layout { grid-template-columns: 1fr !important; gap: 9px !important; }
                .mp-cash-detail { order: -1; position: static !important; }
                .mp-cash-table-wrap { max-height: none !important; overflow-x: auto !important; -webkit-overflow-scrolling: touch; }
                .mp-cash-table { min-width: 980px !important; }
                .mp-cash-report-summary { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; gap: 7px !important; }
                .mp-cash-report-stat { padding: 8px 9px !important; }
                .mp-cash-report-stat b { font-size: 15px !important; }
                .mp-cash-quick-grid { grid-template-columns: 1fr !important; gap: 9px !important; }
                .mp-cash-form-row { padding: 10px !important; gap: 7px !important; }
                .mp-cash-form-row .mp-tools-btn { height: 42px !important; flex: 1 1 auto; }
                .mp-cash-card-head { padding: 10px !important; flex-wrap: wrap; }
                .mp-cash-detail-grid { grid-template-columns: 1fr 1fr !important; }
                .mp-cash-cell-history { max-height: 240px !important; }

                #mp-toast-host {
                    left: 8px; right: 8px; bottom: calc(8px + env(safe-area-inset-bottom));
                    align-items: center;
                }
                .mp-toast { max-width: calc(100vw - 16px); font-size: 13px; }
            }

            /* ================= Центр обновлений ================= */
            .mp-upd-status-card {
                margin: 14px 0 18px; padding: 14px 15px; border: 1px solid var(--mpc-line);
                border-left: 4px solid var(--mpc-primary); border-radius: 12px;
                background: var(--mpc-surface-2);
            }
            .mp-upd-status-card.available { border-left-color: var(--mpc-warning); background: #fffaf0; }
            .mp-upd-status-card.current { border-left-color: var(--mpc-success); background: var(--mpc-success-soft); }
            .mp-upd-status-card.error { border-left-color: var(--mpc-danger); background: var(--mpc-danger-soft); }
            .mp-upd-status-top { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
            .mp-upd-kicker { font-size: 10.5px; text-transform: uppercase; letter-spacing: .06em; color: var(--mpc-ink-3); font-weight: 700; }
            .mp-upd-current { font-size: 22px; font-weight: 800; color: var(--mpc-ink); line-height: 1.2; margin-top: 2px; }
            .mp-upd-badge {
                display: inline-flex; align-items: center; padding: 4px 10px; border-radius: 999px;
                font-size: 11px; font-weight: 700; white-space: nowrap; border: 1px solid var(--mpc-line);
                background: #fff; color: var(--mpc-ink-2);
            }
            .mp-upd-badge.checking { background: var(--mpc-primary-soft); border-color: var(--mpc-primary-line); color: var(--mpc-primary-2); }
            .mp-upd-badge.available { background: #fff3d6; border-color: #f0cf8a; color: #8a5a00; }
            .mp-upd-badge.current { background: #fff; border-color: var(--mpc-success-line); color: var(--mpc-success-2); }
            .mp-upd-badge.error { background: #fff; border-color: var(--mpc-danger-line); color: var(--mpc-danger-2); }
            .mp-upd-status-text { margin-top: 10px; font-size: 13px; line-height: 1.45; font-weight: 600; color: var(--mpc-ink); }
            .mp-upd-status-card.error .mp-upd-status-text { color: var(--mpc-danger-2); }
            .mp-upd-meta { margin-top: 4px; font-size: 11px; color: var(--mpc-ink-3); min-height: 15px; }
            .mp-upd-actions { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 12px; }
            .mp-upd-actions .mp-tools-btn { flex: 1 1 200px; min-height: 40px; }
            .mp-upd-note { margin-top: 9px; font-size: 11.5px; line-height: 1.45; color: var(--mpc-ink-2); }
            .mp-upd-note:empty { display: none; }
            .mp-upd-manual { margin-top: 7px; font-size: 11.5px; }
            .mp-upd-manual-sep { margin: 0 4px; color: var(--mpc-ink-3); }
            .mp-upd-manual a { color: var(--mpc-primary-2); text-decoration: underline; font-weight: 600; }
            .mp-upd-release {
                margin-bottom: 8px; border: 1px solid var(--mpc-line); border-radius: 11px;
                background: #fff; overflow: hidden;
            }
            .mp-upd-release > summary {
                display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 10px 12px;
                cursor: pointer; list-style: none; font-weight: 700; color: var(--mpc-ink); font-size: 12.5px;
            }
            .mp-upd-release > summary::-webkit-details-marker { display: none; }
            .mp-upd-release > summary::after { content: '▾'; margin-left: auto; color: var(--mpc-ink-3); }
            .mp-upd-release[open] > summary::after { content: '▴'; }
            .mp-upd-release > summary:hover { background: var(--mpc-surface-2); }
            .mp-upd-release.is-current { border-color: var(--mpc-primary-line); }
            .mp-upd-release.is-current > summary { background: var(--mpc-primary-soft); }
            .mp-upd-release-ver {
                display: inline-flex; align-items: center; padding: 2px 7px; border-radius: 6px;
                background: var(--mpc-surface-3); color: var(--mpc-primary-2); font-size: 11.5px; font-weight: 800;
            }
            .mp-upd-release-title { color: var(--mpc-ink-2); font-weight: 600; }
            .mp-upd-tag-current {
                font-size: 10px; font-weight: 700; padding: 2px 6px; border-radius: 6px;
                background: #fff; border: 1px solid var(--mpc-primary-line); color: var(--mpc-primary-2);
            }
            .mp-upd-release-body { padding: 0 13px 11px 13px; border-top: 1px solid var(--mpc-line); }
            .mp-upd-release-date { margin-top: 8px; font-size: 10.5px; color: var(--mpc-ink-3); font-weight: 600; }
            .mp-upd-release-body ul { margin: 8px 0 0 0; padding-left: 18px; color: var(--mpc-ink-2); font-size: 12.5px; line-height: 1.5; }
            .mp-upd-release-body li { margin-bottom: 4px; }
            .mp-upd-release-body li:last-child { margin-bottom: 0; }
            @media (max-width: 640px) {
                .mp-upd-actions { flex-direction: column; }
                .mp-upd-actions .mp-tools-btn { flex: 1 1 auto; width: 100%; }
                .mp-upd-current { font-size: 20px; }
                .mp-upd-release > summary { font-size: 13px; padding: 11px 12px; }
                .mp-upd-release-body ul { font-size: 13px; }
                .mp-upd-manual a { display: inline-block; padding: 6px 0; }
                .mp-upd-manual-sep { display: none; }
                .mp-upd-manual #mp-upd-stable { display: block; padding-top: 2px; }
            }

            /* ================= Тестовая сборка 1.3.6-testing: улучшения дизайна ================= */
            body.mp-custom-chrome {
                background:
                    radial-gradient(900px 420px at 8% -8%, rgba(99, 102, 241, .11), transparent 60%),
                    radial-gradient(760px 380px at 100% 0%, rgba(14, 165, 233, .08), transparent 58%),
                    var(--mpc-bg) !important;
                background-attachment: fixed !important;
            }
            body.mp-custom-chrome header {
                background: rgba(255, 255, 255, .9) !important;
                -webkit-backdrop-filter: blur(12px) saturate(1.15);
                backdrop-filter: blur(12px) saturate(1.15);
                border-bottom: 1px solid rgba(215, 223, 241, .85);
                box-shadow: 0 6px 24px rgba(31, 41, 55, .05);
            }
            body.mp-custom-chrome #content > .box {
                border-color: #dbe2f1;
                box-shadow: 0 10px 30px rgba(31, 41, 55, .07), 0 1px 2px rgba(31, 41, 55, .04);
            }
            body.mp-custom-chrome #content > .box > .box-heading {
                padding: 17px 20px;
                background: linear-gradient(180deg, #ffffff 0%, #fbfcff 100%);
                font-weight: 800;
            }
            #column-left .mp-left-menu > li {
                border-color: #dfe6f4;
                border-radius: 12px;
                box-shadow: 0 1px 2px rgba(31, 41, 55, .03);
                transition: border-color .14s ease, box-shadow .14s ease, background .14s ease;
            }
            #column-left .mp-left-menu > li.active {
                background: linear-gradient(135deg, #eef0ff 0%, #f4f1ff 100%);
                box-shadow: 0 4px 14px rgba(91, 91, 214, .10);
            }
            #column-left .mp-left-menu > li > a > i,
            #column-left .mp-menu-more > details > summary > i {
                width: 24px; height: 24px; flex: 0 0 24px; border-radius: 8px;
                display: inline-flex; align-items: center; justify-content: center;
                background: var(--mpc-surface-3); color: var(--mpc-ink-2); font-size: 12px;
                transition: background .14s, color .14s;
            }
            #column-left .mp-left-menu > li > a:hover > i { background: #e5e8ff; color: var(--mpc-primary-2); }
            #column-left .mp-left-menu > li.active > a > i { background: var(--mpc-primary); color: #fff; }
            @media (hover: hover) and (pointer: fine) {
                #column-left .mp-left-menu > li:hover {
                    transform: translateY(-1px);
                    box-shadow: 0 6px 16px rgba(79, 70, 229, .10);
                }
            }
            .mp-tools-btn {
                border-radius: 10px;
                box-shadow: 0 2px 7px rgba(79, 70, 229, .16);
                transition: background .15s, border-color .15s, box-shadow .15s, transform .1s;
            }
            .mp-tools-btn:hover { box-shadow: 0 5px 14px rgba(79, 70, 229, .22); }
            .mp-tools-btn:active { transform: translateY(1px); }
            .mp-tools-btn.gray { box-shadow: 0 1px 2px rgba(31, 41, 55, .05); }
            .mp-tools-btn.gray:hover { box-shadow: 0 3px 8px rgba(31, 41, 55, .08); }
            body.mp-custom-chrome #content ul.list > li:not([class*="mp-"]) {
                border-color: #e0e6f2;
                border-radius: 13px;
                box-shadow: 0 1px 2px rgba(31, 41, 55, .03);
                transition: border-color .14s, box-shadow .14s, transform .14s;
            }
            @media (hover: hover) and (pointer: fine) {
                body.mp-custom-chrome #content ul.list > li:not([class*="mp-"]):hover {
                    border-color: var(--mpc-primary-line);
                    box-shadow: 0 5px 16px rgba(31, 41, 55, .08);
                    transform: translateY(-1px);
                }
            }
            .mp-upd-status-card { border-radius: 14px; box-shadow: 0 4px 16px rgba(31, 41, 55, .05); }
            .mp-upd-test-note {
                margin: 12px 0 0; padding: 10px 12px; border-radius: 11px;
                border: 1px solid #e6d9ff;
                background: linear-gradient(135deg, #f7f1ff 0%, #f1f4ff 100%);
                color: #4b3b7a; font-size: 12px; line-height: 1.45;
            }
            .mp-upd-test-note b { color: #3d2d6b; }
            .mp-upd-release { transition: border-color .14s, box-shadow .14s; }
            .mp-upd-release:hover { border-color: var(--mpc-primary-line); box-shadow: 0 3px 10px rgba(31, 41, 55, .05); }

            /* ================= Новогодний режим (1 декабря — 31 января) ================= */
            #mp-ny-snow {
                position: fixed; inset: 0; width: 100vw; height: 100vh;
                pointer-events: none; z-index: 10040; display: none;
            }
            html.mp-newyear #mp-ny-snow { display: block; }
            #mp-ny-banner {
                display: flex; align-items: center; justify-content: center; gap: 8px; flex-wrap: wrap;
                width: 100%; margin: 0 0 12px 0; padding: 11px 14px;
                border: 1px solid rgba(253, 224, 71, .78); border-radius: 14px;
                background:
                    radial-gradient(circle at 10% 25%, rgba(255,255,255,.22) 0 2px, transparent 3px),
                    radial-gradient(circle at 90% 72%, rgba(255,255,255,.18) 0 2px, transparent 3px),
                    radial-gradient(circle at 32% 82%, rgba(255,255,255,.14) 0 1.5px, transparent 2.5px),
                    linear-gradient(110deg, #991b1b 0%, #c81e1e 42%, #6d28d9 100%);
                color: #fff; font-family: var(--mpc-font); font-size: 13px; line-height: 1.35;
                font-weight: 700; letter-spacing: .01em; cursor: pointer; text-align: center;
                box-shadow: 0 6px 20px rgba(153, 27, 27, .22), inset 0 1px 0 rgba(255,255,255,.18);
                transition: transform .14s ease, box-shadow .14s ease, filter .14s ease;
                -webkit-tap-highlight-color: transparent;
            }
            #mp-ny-banner:hover { transform: translateY(-1px); box-shadow: 0 9px 24px rgba(153, 27, 27, .28), inset 0 1px 0 rgba(255,255,255,.22); filter: saturate(1.08); }
            #mp-ny-banner:active { transform: translateY(0); }
            #mp-ny-banner:focus-visible { outline: 3px solid rgba(253, 224, 71, .55); outline-offset: 2px; }
            #mp-ny-banner .mp-ny-title { font-size: 15px; font-weight: 800; letter-spacing: -.01em; white-space: nowrap; color: #fff7d6; text-shadow: 0 1px 2px rgba(0, 0, 0, .18); }
            #mp-ny-banner .mp-ny-joke { color: #fff; font-weight: 600; opacity: .97; }
            #mp-ny-banner .mp-ny-icon { font-size: 17px; line-height: 1; flex: 0 0 auto; }
            html.mp-newyear .mp-site-logo-mark { position: relative; overflow: visible; }
            html.mp-newyear .mp-site-logo-mark::after {
                content: ''; position: absolute; top: -12px; right: -3px; width: 32px; height: 29px;
                background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 58'%3E%3Cdefs%3E%3ClinearGradient id='hat' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop offset='0' stop-color='%23ff5a5f'/%3E%3Cstop offset='.55' stop-color='%23e11d2e'/%3E%3Cstop offset='1' stop-color='%23b3121f'/%3E%3C/linearGradient%3E%3C/defs%3E%3Cpath d='M10 42C12 30 20 18 32 10 41 4 52 3 58 10c4 5 2 12-4 15-5 3-9 6-10 11-1 3 0 5 2 7z' fill='url(%23hat)'/%3E%3Cpath d='M44 36c3-7 9-10 15-13-3 8-8 14-13 19z' fill='%239f0f1b' opacity='.45'/%3E%3Cpath d='M12 38c5-12 15-22 27-29-10 4-20 13-24 29z' fill='%23ff8a8a' opacity='.35'/%3E%3Cpath d='M3 44c-1-5 3-9 8-7 2-5 9-6 13-2 3-5 11-5 14 0 4-4 11-3 13 2 5-2 11 2 9 7-2 5-10 5-14 3-8 4-20 4-28 0-6 2-13 2-15-3z' fill='%23fffaf3' stroke='%23e6ddd3' stroke-width='1.2'/%3E%3Cpath d='M9 43c9 3 31 3 45-1' fill='none' stroke='%23e8dfd4' stroke-width='1.2' stroke-linecap='round' opacity='.8'/%3E%3Ccircle cx='57' cy='12' r='7.5' fill='%23fffaf3' stroke='%23e6ddd3' stroke-width='1.2'/%3E%3Ccircle cx='54' cy='9' r='2' fill='%23fff' opacity='.9'/%3E%3C/svg%3E") center / contain no-repeat;
                transform: rotate(9deg); transform-origin: 62% 88%;
                filter: drop-shadow(0 2px 2px rgba(0, 0, 0, .16));
                pointer-events: none; z-index: 2;
            }
            html.mp-newyear body.mp-custom-chrome {
                isolation: isolate;
                background:
                    radial-gradient(900px 420px at 8% -8%, rgba(99, 102, 241, .11), transparent 60%),
                    radial-gradient(760px 380px at 100% 0%, rgba(14, 165, 233, .08), transparent 58%),
                    var(--mpc-bg) !important;
                background-attachment: fixed !important;
            }
            #mp-ny-scene,
            #mp-ny-snowman-layer {
                position: fixed; bottom: 0; line-height: 0; pointer-events: none; z-index: -1; display: none;
            }
            #mp-ny-scene { inset: 0; width: 100vw; height: 100vh; right: 0; overflow: hidden; }
            #mp-ny-snowman-layer { right: -10px; width: min(38vw, 560px); }
            html.mp-newyear #mp-ny-scene,
            html.mp-newyear #mp-ny-snowman-layer { display: block; }
            #mp-ny-scene > svg { display: block; width: 100%; height: 100%; overflow: hidden; pointer-events: none; }
            #mp-ny-snowman-layer > svg { display: block; width: 100%; height: auto; overflow: visible; pointer-events: none; }
            #mp-ny-snowman { pointer-events: none; outline: none; -webkit-tap-highlight-color: transparent; }
            #mp-ny-snowman:focus-visible { filter: drop-shadow(0 0 4px rgba(91, 91, 214, .7)); }
            @media (min-width: 1211px) {
                #mp-ny-snowman-layer { z-index: 5; }
                #mp-ny-snowman { pointer-events: auto; cursor: pointer; }
            }
            #mp-ny-snowman-head { transform-box: fill-box; transform-origin: 50% 100%; will-change: transform; }
            #mp-ny-snowman.mp-ny-jumping #mp-ny-snowman-head { animation: mp-ny-head-jump .72s cubic-bezier(.28, .84, .42, 1) both; }
            @keyframes mp-ny-head-jump {
                0% { transform: translateY(0) rotate(0deg); }
                16% { transform: translateY(-24px) rotate(-7deg); }
                34% { transform: translateY(-12px) rotate(6deg); }
                52% { transform: translateY(-18px) rotate(-4deg); }
                70% { transform: translateY(-7px) rotate(2deg); }
                86% { transform: translateY(-2px) rotate(-1deg); }
                100% { transform: translateY(0) rotate(0deg); }
            }
            html.mp-newyear #mp-accept-do,
            html.mp-newyear #mp-op-execute-btn,
            html.mp-newyear .mp-cart-exec-all,
            html.mp-newyear .mp-issue-assign-btn { position: relative; overflow: visible; }
            html.mp-newyear #mp-accept-do::before,
            html.mp-newyear #mp-op-execute-btn::before,
            html.mp-newyear .mp-cart-exec-all::before,
            html.mp-newyear .mp-issue-assign-btn::before {
                content: ''; position: absolute; top: -7px; left: 12%; width: 76%; height: 12px;
                pointer-events: none; z-index: 3; opacity: .97; border-radius: 10px;
                background:
                    radial-gradient(circle at 8% 78%, #ffffff 0 4.5px, transparent 5px),
                    radial-gradient(circle at 24% 48%, #ffffff 0 5.5px, transparent 6px),
                    radial-gradient(circle at 42% 72%, #ffffff 0 6.5px, transparent 7px),
                    radial-gradient(circle at 60% 44%, #ffffff 0 5px, transparent 5.5px),
                    radial-gradient(circle at 78% 70%, #ffffff 0 6px, transparent 6.5px),
                    radial-gradient(circle at 93% 82%, #ffffff 0 4px, transparent 4.5px),
                    linear-gradient(180deg, rgba(255, 255, 255, 0) 0 50%, #ffffff 50% 100%);
                filter: drop-shadow(0 1px 2px rgba(79, 70, 229, .22));
            }
            html.mp-newyear .mp-issue-assign-btn::before { top: -6px; left: 10%; width: 80%; height: 10px; }
            @media (max-width: 960px) {
                html.mp-newyear body.mp-custom-chrome {
                    background:
                        radial-gradient(900px 420px at 8% -8%, rgba(99, 102, 241, .11), transparent 60%),
                        var(--mpc-bg) !important;
                    background-attachment: fixed !important;
                }
                #mp-ny-snowman-layer { right: -80px; width: 360px; }
            }
            @media (max-width: 640px) {
                #mp-ny-banner { padding: 10px 12px; font-size: 12.5px; gap: 5px; margin-bottom: 10px; }
                #mp-ny-banner .mp-ny-title { font-size: 14px; }
                #mp-ny-banner .mp-ny-joke { font-size: 12px; }
                html.mp-newyear .mp-site-logo-mark::after { top: -10px; right: -2px; width: 28px; height: 25px; }
            }
            @media (prefers-reduced-motion: reduce) {
                #mp-ny-banner { transition: none; }
                #mp-ny-snowman.mp-ny-jumping #mp-ny-snowman-head { animation-duration: .01s; }
            }
`;
        (document.head || document.documentElement).appendChild(st);
    }

    // ============================================================
    // 4. ЯЧЕЙКИ
    // ============================================================

    // Ячейки: обычные номера 1..N, отдельный ряд габаритных (Nг)
    // и отдельный ряд крупногабаритных (Nкг).
    // Составная ячейка «N+г» (габарит+обычная) занимает и обычную N, и N+г.
    const GABARIT_SUFFIX = 'г';
    const BULKY_SUFFIX = 'кг';
    const CELL_GROUPS = [
        { id: 'normal', title: 'Обычные ячейки', suffix: '', cls: 'mp-section-normal', manual: true },
        { id: 'g', title: 'Габаритные ячейки', suffix: GABARIT_SUFFIX, cls: 'mp-section-g', manual: true },
        { id: 'kg', title: 'Крупногабаритные (выбираются автоматически)', suffix: BULKY_SUFFIX, cls: 'mp-section-kg', manual: false }
    ];

    function getGridState() {
        const s = GM.get('mp_grid_state', {}) || {};
        const normal = parseInt(s.normal, 10);
        const g = parseInt(s.g, 10);
        const kg = parseInt(s.kg, 10);

        return {
            normal: normal > 0 ? normal : 20,
            g: g > 0 ? g : 10,
            kg: kg > 0 ? kg : 10
        };
    }

    // Сохраняем реальные типы ячеек: «5» — обычная, «5г» — габаритная,
    // «5+г» — габарит+обычная, «5кг» — крупногабаритная.
    function normalizeCellName(cell) {
        let s = String(cell == null ? '' : cell).trim();
        if (!s) return '';
        const compact = s.replace(/\s+/g, '');
        const revCombined = compact.match(/^г\+(\d+)$/i);
        if (revCombined) return revCombined[1] + '+г';
        const combined = compact.match(/^(\d+)\+г$/i);
        if (combined) return combined[1] + '+г';
        const bulky = compact.match(/^(\d+)кг$/i);
        if (bulky) return bulky[1] + 'кг';
        const gabarit = compact.match(/^(\d+)г$/i);
        if (gabarit) return gabarit[1] + 'г';
        return s;
    }

    function isBulkyCell(cell) {
        return /^\d+кг$/i.test(normalizeCellName(cell));
    }

    function isGabCell(cell) {
        return /^\d+г$/i.test(normalizeCellName(cell));
    }

    function parseCombinedCellName(cell) {
        const name = normalizeCellName(cell);
        const m = name.match(/^(\d+)\+г$/i);
        if (!m) return null;
        return { cell: m[1] + '+г', base: m[1] };
    }

    function isCombinedCell(cell) {
        return !!parseCombinedCellName(cell);
    }

    // Какие записи занятости создаёт ячейка: «5+г» занимает и «5+г», и «5».
    function getCellOccupancyKeys(cell) {
        const name = normalizeCellName(cell);
        if (!name) return [];
        const combined = parseCombinedCellName(name);
        if (combined) return [combined.cell, combined.base];
        return [name];
    }

    function getCellExtraCells(cell) {
        const combined = parseCombinedCellName(cell);
        return combined ? [combined.base] : [];
    }

    // Все ячейки, которые занимает запись истории (основная и парная).
    function getItemCellKeys(item) {
        if (!item) return [];
        const keys = [];
        const add = (raw) => {
            const name = normalizeCellName(raw);
            if (name && keys.indexOf(name) === -1) keys.push(name);
        };
        add(item.cell);
        getCellOccupancyKeys(item.cell).forEach(add);
        if (Array.isArray(item.extraCells)) item.extraCells.forEach(add);
        return keys;
    }

    function itemOccupiesCell(item, cell) {
        const name = normalizeCellName(cell);
        return !!name && getItemCellKeys(item).indexOf(name) !== -1;
    }

    // Поставщик «Крупногабарит» — заказ едет в крупногабаритную ячейку
    function isBulkyItem(item) {
        if (!item) return false;
        const text = [item.supplier, item.sender].filter(Boolean).join(' ');
        return /крупногабарит/i.test(text);
    }

    let gridState = getGridState();

    function saveGridState() {
        GM.set('mp_grid_state', gridState);
    }

    function getOccupiedCells() {
        const v = GM.get('mp_occupied_cells', {});
        if (!v || typeof v !== 'object') return {};
        const out = {};
        Object.keys(v).forEach(key => {
            const name = normalizeCellName(key);
            if (!name) return;
            const src = v[key] || {};
            if (!out[name]) out[name] = { count: 0, items: [] };
            // «5» и «5+г» когда-то были зеркалами — берём максимум, не сумму
            out[name].count = Math.max(out[name].count, Number(src.count) || 0);
            if (Array.isArray(src.items)) {
                src.items.forEach(it => {
                    if (it && !out[name].items.some(x => x && x.barcode === it.barcode)) {
                        out[name].items.push(it);
                    }
                });
            }
        });
        return out;
    }

    function saveOccupiedCells(cells) {
        GM.set('mp_occupied_cells', cells);
    }

    function cellVariants(cell) {
        const name = normalizeCellName(cell);
        return name ? [name] : [];
    }

    function bumpCell(cells, cell, delta, item) {
        const name = normalizeCellName(cell);
        if (!name) return;
        if (!cells[name]) cells[name] = { count: 0, items: [] };
        cells[name].count = Math.max(0, (cells[name].count || 0) + delta);
        if (delta > 0 && item) {
            if (!Array.isArray(cells[name].items)) cells[name].items = [];
            if (!cells[name].items.some(x => x && x.barcode === item.barcode)) {
                cells[name].items.push({ barcode: item.barcode, at: Date.now() });
            }
        }
        if (delta < 0 && item) {
            if (Array.isArray(cells[name].items)) {
                cells[name].items = cells[name].items.filter(x => !x || x.barcode !== item.barcode);
            }
        }
        if (cells[name].count <= 0) delete cells[name];
    }

    // Реальная занятость по истории: счётчик mp_occupied_cells мог устареть
    function getHistoryCellCounts() {
        const history = GM.get('mp_item_history', {});
        const counts = {};
        Object.keys(history).forEach(k => {
            const it = history[k];
            if (!it || isItemIssued(it)) return;
            getItemCellKeys(it).forEach(name => {
                counts[name] = (counts[name] || 0) + 1;
            });
        });
        return counts;
    }

    // Пересобирает занятость указанных ячеек по активной истории.
    function rebuildOccupiedForCells(occupied, history, cellNames) {
        (cellNames || []).forEach(raw => {
            const name = normalizeCellName(raw);
            if (!name) return;
            Object.keys(occupied).forEach(k => {
                if (normalizeCellName(k) === name) delete occupied[k];
            });
            Object.keys(history || {}).forEach(key => {
                const it = history[key];
                if (!it || isItemIssued(it)) return;
                if (getItemCellKeys(it).indexOf(name) !== -1) bumpCell(occupied, name, +1, it);
            });
        });
    }

    function getCellCount(cell) {
        const name = normalizeCellName(cell);
        if (!name) return 0;
        const cells = getOccupiedCells();
        const historyCounts = getHistoryCellCounts();
        const c = cells[name] && cells[name].count ? cells[name].count : 0;
        const h = historyCounts[name] || 0;
        return Math.max(c, h);
    }

    let cellsModal = null;
    let cellsBackdrop = null;
    let cellsPickHandler = null;

    function ensureCellsModal() {
        ensureStyles();
        if (cellsModal && cellsModal.isConnected) return;
        cellsBackdrop = document.createElement('div');
        cellsBackdrop.id = 'mp-cells-backdrop';
        document.body.appendChild(cellsBackdrop);

        cellsModal = document.createElement('div');
        cellsModal.id = 'mp-cells-modal';
        cellsModal.className = 'mp-modal';
        document.body.appendChild(cellsModal);

        cellsBackdrop.addEventListener('click', closeCellsModal);
    }

    function centerScriptModal(modal) {
        if (!modal || modal.classList.contains('mp-cash-full')) return;
        if (isCompactLayout()) {
            modal.style.left = '';
            modal.style.top = '';
            modal.style.right = '';
            modal.style.bottom = '';
            modal.style.transform = '';
            return;
        }
        const vw = document.documentElement.clientWidth || window.innerWidth;
        const vh = document.documentElement.clientHeight || window.innerHeight;
        modal.style.left = Math.round(vw / 2) + 'px';
        modal.style.top = Math.round(vh / 2) + 'px';
        modal.style.right = 'auto';
        modal.style.bottom = 'auto';
        modal.style.transform = 'translate(-50%, -50%)';
    }

    let modalCenterResizeBound = false;

    // Показываем только одно окно расширения за раз — иначе они
    // накладываются друг на друга. Центр — по всему окну браузера,
    // левое боковое меню в расчёте не участвует.
    function showScriptModal(id) {
        document.querySelectorAll('.mp-modal').forEach(m => {
            if (m.id !== id) m.style.display = 'none';
        });
        if (id !== 'mp-cells-modal' && cellsBackdrop) {
            cellsBackdrop.style.display = 'none';
            cellsPickHandler = null;
        }
        const modal = document.getElementById(id);
        if (modal) {
            modal.style.display = 'block';
            modal.style.zIndex = '10050';
            centerScriptModal(modal);
        }
        if (!modalCenterResizeBound) {
            modalCenterResizeBound = true;
            window.addEventListener('resize', () => {
                document.querySelectorAll('.mp-modal').forEach(m => {
                    if (m.style.display === 'block') centerScriptModal(m);
                });
            });
        }
    }

    function openCellsModal(onPick, activeCell) {
        ensureCellsModal();
        cellsPickHandler = typeof onPick === 'function' ? onPick : null;
        renderCellsModal(activeCell);
        showScriptModal('mp-cells-modal');
        cellsBackdrop.style.display = 'block';
    }

    function closeCellsModal() {
        if (cellsModal) cellsModal.style.display = 'none';
        if (cellsBackdrop) cellsBackdrop.style.display = 'none';
        cellsPickHandler = null;
    }

    function renderCellsModal(activeCell) {
        if (!cellsModal) return;
        const scrollPositions = {};
        cellsModal.querySelectorAll('.mp-grid-container').forEach((cont, idx) => {
            if (CELL_GROUPS[idx]) scrollPositions[CELL_GROUPS[idx].id] = cont.scrollTop;
        });

        let html = `<button type="button" class="mp-modal-close" id="mp-cells-close">✖ Закрыть</button>
            <h2>🗂 Выбор ячейки</h2>
            <p style="color:var(--mpc-ink-2);margin:0 0 12px 0;">Нажмите на обычную или габаритную ячейку — она станет активной. Занятые подсвечены красным, число внутри — сколько мест сейчас хранится. Крупногабаритные ячейки назначаются автоматически.</p>`;

        CELL_GROUPS.forEach(grid => {
            const count = gridState[grid.id];
            let cellsHtml = '';
            for (let i = 1; i <= count; i++) {
                const value = `${i}${grid.suffix}`;
                const occ = getCellCount(value);
                const cls = ['mp-cell'];
                if (occ) cls.push('occupied');
                if (!grid.manual) cls.push('mp-cell-locked');
                if (activeCell && cellVariants(activeCell).includes(value)) cls.push('active');
                cellsHtml += `<div class="${cls.join(' ')}" data-cell="${escHtml(value)}"${grid.manual ? '' : ' data-locked="1"'}>${escHtml(value)}${occ ? `<div class="mp-cell-badge">${occ}</div>` : ''}</div>`;
            }
            html += `<div class="mp-grid-section ${grid.cls}">
                <div class="mp-grid-header">
                    <div>${escHtml(grid.title)}</div>
                    <div class="mp-controls">
                        <button type="button" data-grid-minus="${grid.id}">−</button>
                        <button type="button" data-grid-plus="${grid.id}">+</button>
                    </div>
                </div>
                <div class="mp-grid-container" data-grid="${grid.id}">${cellsHtml}</div>
            </div>`;
        });

        cellsModal.innerHTML = html;

        cellsModal.querySelector('#mp-cells-close').onclick = closeCellsModal;

        cellsModal.querySelectorAll('[data-grid-minus]').forEach(btn => {
            btn.onclick = () => {
                const id = btn.getAttribute('data-grid-minus');
                if (gridState[id] > 1) {
                    gridState[id]--;
                    saveGridState();
                    renderCellsModal(activeCell);
                }
            };
        });
        cellsModal.querySelectorAll('[data-grid-plus]').forEach(btn => {
            btn.onclick = () => {
                const id = btn.getAttribute('data-grid-plus');
                gridState[id]++;
                saveGridState();
                renderCellsModal(activeCell);
            };
        });

        cellsModal.querySelectorAll('.mp-cell').forEach(cell => {
            cell.onclick = () => {
                if (cell.getAttribute('data-locked') === '1') {
                    showNotification('Крупногабаритная ячейка назначается автоматически', 'warn');
                    return;
                }
                const value = cell.getAttribute('data-cell');
                const handler = cellsPickHandler;
                closeCellsModal();
                if (handler) handler(value);
            };
        });

        CELL_GROUPS.forEach(grid => {
            const cont = cellsModal.querySelector(`.mp-grid-container[data-grid="${grid.id}"]`);
            if (cont && scrollPositions[grid.id] !== undefined) cont.scrollTop = scrollPositions[grid.id];
        });
    }

    // ============================================================
    // 5. РАЗБОР СТРОК САЙТА
    // ============================================================

    function cleanLine(line) {
        let s = String(line || '').replace(/\s+/g, ' ').trim();
        // Сайт иногда дублирует подпись: «Получатель: Получатель: Иванов»
        s = s.replace(/^([^:]{1,45}):\s*\1:\s*/i, '$1: ');
        return s;
    }

    function parseItemLines(li) {
        const raw = String(li && li.innerText ? li.innerText : '')
            .split('\n')
            .map(cleanLine)
            .filter(Boolean);

        const get = (label) => {
            const low = label.toLowerCase();
            const line = raw.find(x => x.toLowerCase().indexOf(low) === 0);
            return line ? line.slice(label.length).trim() : '';
        };

        const supplierNum = get('Номер поставщика:') || get('Заказ:');
        const supplier = get('Поставщик:');
        const sender = get('Отправитель:');
        const recipient = get('Получатель:');
        const phone = get('Телефон:');
        const sumRaw = get('Сумма к оплате:') || get('Стоимость:');
        const quantity = get('Количество мест:');
        const shipmentDate = get('Дата отгрузки:');
        const nativeCell = normalizeCellName(get('Ячейка:'));

        const infoLines = raw.filter(x => !/^(Открыть|В корзину|Присвоить|Убрать)$/i.test(x) && !/^Ячейка\s*:/i.test(x));
        const info = infoLines.map(x => escHtml(x)).join('<br>');
        return {
            supplierNum,
            parcelNumber: supplierNum,
            supplier,
            sender,
            recipient,
            phone,
            sumRaw,
            quantity,
            shipmentDate,
            cell: nativeCell,
            info,
            marketplace: detectMarketplace(sender + ' ' + raw.join(' '))
        };
    }

    function findRowByBarcode(barcode) {
        if (!barcode) return null;
        const b = String(barcode);
        const boxes = document.querySelectorAll('#form input[name^="parcels"], #form input[name^="packages"], input[data-barcode]');
        for (const el of boxes) {
            const val = el.value || el.getAttribute('data-barcode') || '';
            if (val && (val === b || b.indexOf(val) !== -1 || val.indexOf(b) !== -1)) {
                return el.closest('li') || el.closest('.box-data') || el.parentElement;
            }
        }
        return null;
    }

    function buildItemFromBarcode(barcode) {
        const li = findRowByBarcode(barcode);
        const parsed = li ? parseItemLines(li) : {};
        let parcelId = '';
        let companyId = '';

        if (li) {
            const boxes = Array.from(li.querySelectorAll('input[name^="parcels"]'));
            const cb = boxes.find(el => (el.value || '') === String(barcode)) || boxes[0];
            if (cb && cb.name) {
                const m = cb.name.match(/parcels\[(\d+)\]/);
                if (m) parcelId = m[1];
            }
            const storageInput = li.querySelector('input[name="storage[]"]');
            if (storageInput && storageInput.dataset) {
                if (storageInput.dataset.companyId) companyId = storageInput.dataset.companyId;
                const pid = storageInput.dataset.parcelId || '';
                if (!parcelId && /^\d+$/.test(pid)) parcelId = pid;
            }
        }

        if (!companyId) {
            const companyInput = document.querySelector('#form input[name="company_id"]');
            if (companyInput && companyInput.value) {
                companyId = companyInput.value;
            } else {
                const m = location.search.match(/[?&]company_id=(\d+)/);
                if (m) companyId = m[1];
            }
        }

        return Object.assign({ barcode: String(barcode) }, parsed, {
            marketplace: parsed.marketplace || 'Другое',
            parcelId,
            companyId
        });
    }

    function getCheckedItems() {
        const out = [];
        const seen = new Set();
        document.querySelectorAll('#form input[name^="parcels"]:checked, #form input[name^="packages"]:checked').forEach(cb => {
            const barcode = cb.value || cb.getAttribute('data-barcode') || '';
            if (!barcode || seen.has(barcode)) return;
            seen.add(barcode);
            out.push(buildItemFromBarcode(barcode));
        });
        return out;
    }

    // ============================================================
    // 6. УЧЁТ ПРИЁМА / ВЫДАЧИ
    // ============================================================

    function recordAccepted(items, cell) {
        const cellName = normalizeCellName(cell);
        if (!cellName || !Array.isArray(items) || items.length === 0) return;
        const history = GM.get('mp_item_history', {});
        const occupied = getOccupiedCells();
        const now = Date.now();
        const combined = parseCombinedCellName(cellName);
        const newCellKeys = getCellOccupancyKeys(cellName);
        let added = 0;

        items.forEach(item => {
            if (!item || !item.barcode) return;
            const prev = history[item.barcode];
            if (prev && normalizeCellName(prev.cell) === cellName && prev.status === 'принят на хранение' && Math.abs(now - (prev.acceptedTs || 0)) < 120000) {
                return;
            }
            // Если заказ переприняли в другую ячейку — снимаем старые счётчики
            // (включая обычную ячейку из пары «5+г»).
            if (prev && !isItemIssued(prev) && prev.cell) {
                getItemCellKeys(prev).forEach(key => bumpCell(occupied, key, -1, item));
            }
            const nextHistory = {
                barcode: item.barcode,
                cell: cellName,
                info: item.info || '',
                status: 'принят на хранение',
                acceptedAt: new Date().toLocaleString(),
                acceptedTs: now,
                marketplace: item.marketplace || detectMarketplace(item.info || ''),
                parcelNumber: item.parcelNumber || item.supplierNum || '',
                parcelId: item.parcelId || '',
                companyId: item.companyId || '',
                issuedAt: null,
                issuedTs: null
            };
            if (combined) nextHistory.extraCells = [combined.base];
            history[item.barcode] = nextHistory;
            newCellKeys.forEach(key => bumpCell(occupied, key, +1, nextHistory));
            added++;
        });

        if (!added) return;
        GM.set('mp_item_history', history);
        saveOccupiedCells(occupied);
        if (combined) {
            showNotification(`✅ Принято в ячейку ${cellName} (заняты ${combined.base} и ${cellName}): ${added} шт.`, 'ok');
        } else {
            showNotification(`✅ Принято в ячейку ${cellName}: ${added} шт.`, 'ok');
        }
    }

    function normalizeOrderMatchValue(s) {
        return String(s || '')
            .replace(/\s*товаров\s*$/i, '')
            .replace(/\s+/g, ' ')
            .trim()
            .toLowerCase();
    }

    function historyEntryMatchesOrder(item, key, opts) {
        if (!item) return false;
        const o = opts || {};
        const wantPid = String(o.parcelId || '').trim();
        const rawKey = String(key || '');
        const idFromKey = (rawKey.match(/^ID\s+(\d+)$/i) || [])[1] || '';
        const itemPid = String(item.parcelId || item.parcel_id || idFromKey || '').trim();
        if (wantPid && itemPid) return itemPid === wantPid;

        const wantNums = [];
        [o.orderNum, o.parcelNumber].forEach(v => {
            const n = normalizeOrderMatchValue(v);
            if (n && wantNums.indexOf(n) === -1) wantNums.push(n);
        });
        if (!wantNums.length) return false;

        const itemNums = [item.parcelNumber, item.supplierNum, item.parcel_number, rawKey]
            .map(normalizeOrderMatchValue)
            .filter(Boolean);
        return wantNums.some(n => itemNums.indexOf(n) !== -1);
    }

    function releaseItems(barcodes, cellHint, opts) {
        const history = GM.get('mp_item_history', {});
        const occupied = getOccupiedCells();
        const options = opts || {};
        const barcodeList = (barcodes || []).map(v => String(v || '').trim()).filter(Boolean);
        const barcodeSet = new Set(barcodeList);
        const keys = [];
        const seen = new Set();
        const addKey = key => {
            if (!key || seen.has(key) || !history[key]) return;
            seen.add(key);
            keys.push(key);
        };

        barcodeList.forEach(addKey);
        Object.keys(history).forEach(key => {
            const it = history[key];
            if (!it || isItemIssued(it)) return;
            if (it.barcode && barcodeSet.has(String(it.barcode))) {
                addKey(key);
                return;
            }
            if (options.parcelId || options.orderNum || options.parcelNumber) {
                if (historyEntryMatchesOrder(it, key, options)) addKey(key);
            }
        });

        let changed = false;
        const affectedCells = new Set();
        keys.forEach(key => {
            const item = history[key];
            if (!item || isItemIssued(item)) return;
            const itemCells = getItemCellKeys(item);
            if (itemCells.length) itemCells.forEach(cell => affectedCells.add(cell));
            else if (cellHint) getCellOccupancyKeys(cellHint).forEach(cell => affectedCells.add(cell));
            item.status = options.status || 'выдан';
            item.issuedAt = new Date().toLocaleString();
            item.issuedTs = Date.now();
            history[key] = item;
            changed = true;
        });

        if (changed) {
            // Пересобираем затронутые ячейки по активной истории: так счётчик
            // не остаётся завышенным, даже если раньше он разошёлся с историей.
            rebuildOccupiedForCells(occupied, history, affectedCells);
            GM.set('mp_item_history', history);
            saveOccupiedCells(occupied);
            refreshTodayStatsWidget();
        }
        return changed;
    }

    function releaseCellManually(cellName) {
        const occupied = getOccupiedCells();
        const history = GM.get('mp_item_history', {});
        const now = Date.now();
        const cell = normalizeCellName(cellName);
        let changed = false;
        const affectedCells = new Set([cell]);

        // Освобождаем не только счётчик, но и позиции в истории
        Object.keys(history).forEach(k => {
            const it = history[k];
            if (it && itemOccupiesCell(it, cell) && !isItemIssued(it)) {
                getItemCellKeys(it).forEach(c => affectedCells.add(c));
                it.status = 'выдан';
                it.issuedAt = new Date().toLocaleString();
                it.issuedTs = now;
                changed = true;
            }
        });
        if (changed) GM.set('mp_item_history', history);

        rebuildOccupiedForCells(occupied, history, affectedCells);
        saveOccupiedCells(occupied);
        refreshTodayStatsWidget();
        showNotification(`🔓 Ячейка ${cell} освобождена вручную`, 'warn');
        return true;
    }

    function manualIssueFromHistory(barcode) {
        const history = GM.get('mp_item_history', {});
        const item = history[barcode];
        if (!item) return;
        if (isItemIssued(item)) {
            alert('Этот элемент уже выдан!');
            return;
        }
        releaseItems([barcode], item.cell);
        showNotification(`✅ Заказ ${barcode} выдан вручную, ячейка освобождена`, 'ok');
    }

    // ============================================================
    // 7. КАССА (ДАННЫЕ)
    // ============================================================

    function recordCashTransaction(amount, method, orderNum, note, meta) {
        const sum = Math.round((Number(amount) || 0) * 100) / 100;
        if (!Number.isFinite(sum) || sum < 0) return;
        const transactions = GM.get('mp_cash_transactions', []);
        const now = Date.now();
        const cleanOrder = String(orderNum || '').replace(/^№\s*/i, '').replace(/\s*товаров\s*$/i, '').trim();
        if (cleanOrder) {
            const dup = transactions.some(t => String(t.orderNum || '').replace(/^№\s*/i, '').trim() === cleanOrder && Math.abs(t.amount - sum) < 0.01 && now - t.timestamp < 120000);
            if (dup) return;
        }
        const entry = {
            id: now + '_' + Math.random().toString(36).slice(2, 8),
            timestamp: now,
            amount: sum,
            method: ['cash', 'card', 'qr'].includes(method) ? method : 'cash',
            orderNum: cleanOrder,
            note: note || ''
        };
        if (sum === 0) entry.zeroPayment = true;
        if (meta && typeof meta === 'object') {
            ['recipient', 'phone', 'marketplace', 'cell', 'barcode', 'barcodes', 'parcelNumber', 'parcelId', 'companyId', 'packages', 'comment', 'source'].forEach(key => {
                const value = meta[key];
                if (value !== undefined && value !== null && value !== '') entry[key] = value;
            });
        }
        transactions.push(entry);
        GM.set('mp_cash_transactions', transactions);
        refreshTodayStatsWidget();
    }

    function getCashState() {
        return GM.get('mp_cash_state', { encashmentSerial: 1, lastEncashmentAt: null });
    }

    function saveCashState(state) {
        GM.set('mp_cash_state', state);
        try { refreshTodayStatsWidget(); } catch (e) { /* ignore */ }
    }

    function sumTransactionsInRange(start, end) {
        const transactions = GM.get('mp_cash_transactions', []);
        const adjustments = GM.get('mp_cash_adjustments', []);
        const result = { cash: 0, card: 0, qr: 0, adjust: 0, adjCash: 0, adjCard: 0, adjQr: 0, total: 0 };
        transactions.forEach(t => {
            if (t.timestamp >= start && t.timestamp <= end) {
                const method = ['cash', 'card', 'qr'].includes(t.method) ? t.method : 'cash';
                result[method] += t.amount;
                result.total += t.amount;
            }
        });
        const adjKeys = { cash: 'adjCash', card: 'adjCard', qr: 'adjQr' };
        adjustments.forEach(a => {
            if (a.timestamp >= start && a.timestamp <= end) {
                const method = adjKeys[a.method] ? a.method : 'cash';
                result[adjKeys[method]] += a.amount;
                result.adjust += a.amount;
                result.total += a.amount;
            }
        });
        return result;
    }

    function addManualCashAdjustment(amount, note, method) {
        if (!amount) return;
        const adjustments = GM.get('mp_cash_adjustments', []);
        adjustments.push({
            id: Date.now() + '_' + Math.random().toString(36).slice(2, 8),
            timestamp: Date.now(),
            amount: amount,
            method: ['cash', 'card', 'qr'].includes(method) ? method : 'cash',
            note: note || ''
        });
        GM.set('mp_cash_adjustments', adjustments);
        showNotification(`🧾 Корректировка кассы: ${amount > 0 ? '+' : ''}${amount}р`, 'ok');
        try { refreshTodayStatsWidget(); } catch (e) { /* ignore */ }
    }

    // ============================================================
    // 8. ПАКЕТЫ
    // ============================================================

    const PAY_LABELS = { cash: 'Наличные', card: 'Карта', qr: 'QR-код' };
    let packPayMethod = 'cash';

    function getPackagesState() {
        const s = GM.get('mp_packages', null);
        return Object.assign({ stock: 0, price: 10, sold: 0 }, s || {});
    }

    function savePackagesState(s) {
        if (s && typeof s === 'object') s.updatedAt = Date.now();
        GM.set('mp_packages', s);
    }

    function addPackagesLog(entry) {
        const log = GM.get('mp_packages_log', []);
        log.push(Object.assign({
            id: Date.now() + '_' + Math.random().toString(36).slice(2, 8),
            timestamp: Date.now()
        }, entry));
        GM.set('mp_packages_log', log.slice(-500));
    }

    function sellPackages(qty, method, orderNote, meta) {
        const st = getPackagesState();
        if (!(qty > 0)) return false;
        if (qty > st.stock) {
            alert(`На остатке только ${st.stock} шт.!`);
            return false;
        }
        if (!(st.price > 0)) {
            alert('Не задана цена пакета!');
            return false;
        }
        const amount = Math.round(qty * st.price * 100) / 100;
        st.stock -= qty;
        st.sold += qty;
        savePackagesState(st);
        const packMeta = Object.assign({}, meta || {}, { source: 'package', packages: qty });
        recordCashTransaction(amount, method, orderNote || '', `Пакет ×${qty}` + (orderNote ? `, к заказу ${orderNote}` : ''), packMeta);
        addPackagesLog({ type: 'sale', qty: qty, price: st.price, amount: amount, method: method, order: orderNote || '' });
        showNotification(`📦 Продано пакетов: ${qty} шт. на ${amount}р`, 'ok');
        return true;
    }

    function addPackagesStock(qty) {
        if (!(qty > 0)) {
            alert('Укажите количество для добавления!');
            return false;
        }
        const st = getPackagesState();
        st.stock += qty;
        savePackagesState(st);
        addPackagesLog({ type: 'restock', qty: qty });
        showNotification(`📦 На остаток добавлено: ${qty} шт. (теперь ${st.stock})`, 'ok');
        return true;
    }

    function setPackagesStock(newStock) {
        const st = getPackagesState();
        const diff = newStock - st.stock;
        st.stock = newStock;
        savePackagesState(st);
        addPackagesLog({ type: 'correct', qty: diff });
        showNotification(`📦 Остаток исправлен: ${newStock} шт.`, 'ok');
    }

    // ============================================================
    // 9. РЕЗЕРВНАЯ КОПИЯ
    // ============================================================

    const BACKUP_KNOWN_KEYS = [
        'mp_module_settings', 'mp_grid_state', 'mp_occupied_cells', 'mp_item_history',
        'mp_cash_transactions', 'mp_cash_adjustments', 'mp_cash_encashments', 'mp_cash_state',
        'mp_packages', 'mp_packages_log', 'mp_ui_prefs'
    ];
    const BACKUP_EXCLUDED_KEYS = [
        'mp_panel_state', 'mp_order_panel_state', 'mp_accept_panel_state', 'mp_last_pre_import',
        'mp_yandex_sync_token', 'mp_yandex_sync_enabled', 'mp_yandex_sync_meta', 'mp_yandex_device_id',
        'mp_user_agreement_accepted_v1', 'mp_last_seen_version'
    ];
    const BACKUP_ARRAY_KEYS = ['mp_cash_transactions', 'mp_cash_adjustments', 'mp_cash_encashments', 'mp_packages_log'];

    function isBackupKey(k) {
        return typeof k === 'string' && k.indexOf('mp_') === 0 && BACKUP_EXCLUDED_KEYS.indexOf(k) === -1;
    }

    function collectBackupData() {
        const keys = new Set(BACKUP_KNOWN_KEYS);
        GM.list().forEach(k => { if (isBackupKey(k)) keys.add(k); });
        const data = {};
        keys.forEach(k => {
            const v = GM.get(k, undefined);
            if (v !== undefined) data[k] = v;
        });
        const now = new Date();
        return {
            app: BACKUP_FORMAT,
            formatVersion: 1,
            scriptVersion: SCRIPT_VERSION,
            siteVersion: SITE_VERSION,
            createdAt: now.toISOString(),
            createdAtLocal: now.toLocaleString(),
            data: data
        };
    }

    function downloadBackupFile() {
        const backup = collectBackupData();
        const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `multipointcolor-backup-${new Date().toISOString().slice(0, 10)}.json`;
        document.body.appendChild(a);
        a.click();
        setTimeout(() => {
            URL.revokeObjectURL(a.href);
            a.remove();
        }, 1000);
        showNotification('💾 Резервная копия скачана', 'ok');
    }

    function validateBackup(obj) {
        if (!obj || typeof obj !== 'object') return { ok: false, error: 'Файл не похож на резервную копию.' };
            if (obj.app !== BACKUP_FORMAT) return { ok: false, error: 'Это не резервная копия MultipointColor.' };
        if (!obj.data || typeof obj.data !== 'object') return { ok: false, error: 'В файле нет данных.' };
        const data = obj.data;
        for (const k of Object.keys(data)) {
            if (!isBackupKey(k)) return { ok: false, error: `Неизвестный ключ в копии: ${k}` };
            if (BACKUP_ARRAY_KEYS.indexOf(k) !== -1 && !Array.isArray(data[k])) {
                return { ok: false, error: `Ключ ${k} должен быть массивом.` };
            }
        }
        return { ok: true, data, meta: obj };
    }

    function summarizeBackupData(data) {
        const rows = [];
        const history = data.mp_item_history && typeof data.mp_item_history === 'object' ? Object.keys(data.mp_item_history).length : 0;
        const cash = Array.isArray(data.mp_cash_transactions) ? data.mp_cash_transactions.length : 0;
        const cells = data.mp_occupied_cells && typeof data.mp_occupied_cells === 'object' ? Object.keys(data.mp_occupied_cells).length : 0;
        const packs = data.mp_packages && typeof data.mp_packages === 'object' ? data.mp_packages : null;
        rows.push(['Заказов в истории', history]);
        rows.push(['Занятых ячеек', cells]);
        rows.push(['Операций кассы', cash]);
        if (packs) rows.push(['Пакетов на остатке', packs.stock + ' шт. по ' + packs.price + 'р']);
        return rows;
    }

    function applyBackupData(data) {
        GM.set('mp_last_pre_import', collectBackupData());
        const current = collectBackupData().data;
        Object.keys(current).forEach(k => {
            if (!(k in data)) GM.del(k);
        });
        Object.keys(data).forEach(k => GM.set(k, data[k]));
        showNotification('✅ Данные применены. Перезагрузка...', 'ok');
        setTimeout(() => window.location.reload(), 1200);
    }

    // ============================================================
    // 9.2. СИНХРОНИЗАЦИЯ С ЯНДЕКС ДИСКОМ
    // ============================================================

    const YANDEX_SYNC_TOKEN_KEY = 'mp_yandex_sync_token';
    const YANDEX_SYNC_ENABLED_KEY = 'mp_yandex_sync_enabled';
    const YANDEX_SYNC_META_KEY = 'mp_yandex_sync_meta';
    const YANDEX_DEVICE_ID_KEY = 'mp_yandex_device_id';
    const YANDEX_SYNC_FILE = 'app:/multipointcolor-sync.json';
    const YANDEX_API_BASE = 'https://cloud-api.yandex.net/v1/disk';
    const YANDEX_SYNC_APP = 'multipointcolor-sync';
    const YANDEX_SYNC_FORMAT = 1;
    const SYNC_DATA_KEYS = [
        'mp_item_history', 'mp_occupied_cells', 'mp_grid_state',
        'mp_cash_transactions', 'mp_cash_adjustments', 'mp_cash_encashments', 'mp_cash_state',
        'mp_packages', 'mp_packages_log', 'mp_module_settings'
    ];
    const SYNC_SETTING_KEYS = ['mp_grid_state', 'mp_module_settings'];

    let syncPushTimer = null;
    let syncPollTimer = null;
    let syncInFlight = false;
    let syncQueued = false;
    let syncLastFocus = 0;

    function getYandexSyncToken() {
        return String(GM.get(YANDEX_SYNC_TOKEN_KEY, '') || '').trim();
    }

    function isYandexSyncEnabled() {
        return GM.get(YANDEX_SYNC_ENABLED_KEY, true) !== false;
    }

    function getSyncMeta() {
        const meta = GM.get(YANDEX_SYNC_META_KEY, null);
        return (meta && typeof meta === 'object') ? meta : {};
    }

    function saveSyncMeta(patch) {
        const meta = Object.assign({}, getSyncMeta(), patch || {});
        GM.set(YANDEX_SYNC_META_KEY, meta);
        return meta;
    }

    function getSyncDeviceId() {
        let id = String(GM.get(YANDEX_DEVICE_ID_KEY, '') || '');
        if (!id) {
            id = 'dev_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
            GM.set(YANDEX_DEVICE_ID_KEY, id);
        }
        return id;
    }

    function onLocalSyncDataChanged(key) {
        if (!syncReady || syncApplying) return;
        if (SYNC_DATA_KEYS.indexOf(key) === -1) return;
        const meta = getSyncMeta();
        const times = Object.assign({}, meta.localTimes || {});
        times[key] = Date.now();
        saveSyncMeta({ localTimes: times });
        scheduleSyncPush(3500);
    }

    function scheduleSyncPush(delay) {
        if (!syncReady) return;
        if (!isYandexSyncEnabled() || !getYandexSyncToken()) return;
        if (syncPushTimer) clearTimeout(syncPushTimer);
        syncPushTimer = setTimeout(() => {
            syncPushTimer = null;
            syncNow({ reason: 'local' });
        }, typeof delay === 'number' ? delay : 3500);
    }

    function updateYandexSyncStatusUi() {
        const el = document.getElementById('mp-yandex-status');
        if (!el) return;
        const token = getYandexSyncToken();
        const enabled = isYandexSyncEnabled();
        const meta = getSyncMeta();
        let text = '';
        let cls = 'idle';
        if (!token) {
            text = 'Токен не указан — синхронизация не настроена.';
        } else if (syncInFlight || meta.status === 'syncing') {
            text = 'Синхронизация…';
            cls = 'sync';
        } else if (meta.status === 'error' && meta.lastError) {
            text = 'Ошибка: ' + meta.lastError;
            cls = 'err';
        } else if (meta.lastSyncAt) {
            text = 'Синхронизировано: ' + formatDateTime(meta.lastSyncAt) + (enabled ? '' : ' · автосинхронизация выключена');
            cls = 'ok';
        } else {
            text = enabled ? 'Готова к первой синхронизации.' : 'Автосинхронизация выключена.';
        }
        if (el.textContent !== text) el.textContent = text;
        el.className = 'mp-yandex-status ' + cls;
        document.querySelectorAll('#mp-yandex-save, #mp-yandex-sync').forEach(btn => {
            btn.disabled = syncInFlight;
        });
    }

    function syncHttpRequest(method, url, options) {
        const opts = options || {};
        return new Promise((resolve, reject) => {
            if (typeof GM_xmlhttpRequest === 'function') {
                try {
                    GM_xmlhttpRequest({
                        method: method,
                        url: url,
                        headers: opts.headers || {},
                        data: opts.data,
                        timeout: opts.timeout || 30000,
                        onload: res => resolve({ status: Number(res.status) || 0, text: String(res.responseText || '') }),
                        onerror: () => reject(new Error('Нет соединения с Яндекс Диском')),
                        ontimeout: () => reject(new Error('Превышено время ожидания ответа Яндекс Диска'))
                    });
                } catch (e) {
                    reject(new Error('Не удалось выполнить запрос к Яндекс Диску'));
                }
                return;
            }
            const fetchFn = (PAGE && typeof PAGE.fetch === 'function')
                ? PAGE.fetch.bind(PAGE)
                : (typeof fetch === 'function' ? fetch : null);
            if (!fetchFn) {
                reject(new Error('Браузер не поддерживает сетевые запросы'));
                return;
            }
            fetchFn(url, { method: method, headers: opts.headers || {}, body: opts.data })
                .then(async res => ({ status: Number(res.status) || 0, text: await res.text() }))
                .then(resolve)
                .catch(() => reject(new Error('Нет соединения с Яндекс Диском')));
        });
    }

    async function yandexApiRequest(token, method, apiPath, body) {
        const headers = {
            'Authorization': 'OAuth ' + token,
            'Accept': 'application/json'
        };
        let data;
        if (body !== undefined) {
            headers['Content-Type'] = 'application/json';
            data = typeof body === 'string' ? body : JSON.stringify(body);
        }
        const res = await syncHttpRequest(method, YANDEX_API_BASE + apiPath, { headers: headers, data: data, timeout: 30000 });
        let json = null;
        try { json = res.text ? JSON.parse(res.text) : null; } catch (e) { json = null; }
        return { status: res.status, json: json, text: res.text };
    }

    function yandexSyncErrorText(res, fallback) {
        const status = Number(res && res.status) || 0;
        const desc = res && res.json && (res.json.description || res.json.message || res.json.error_description);
        if (status === 401) return 'Токен недействителен или истёк — получите новый токен';
        if (status === 403) return 'Нет доступа к папке приложения на Яндекс Диске (нужно разрешение cloud_api:disk.app_folder)';
        if (status === 507) return 'Недостаточно места на Яндекс Диске';
        if (status >= 500) return 'Яндекс Диск временно недоступен (' + status + ')';
        return (fallback || 'Ошибка Яндекс Диска') + (status ? ' (' + status + ')' : '') + (desc ? ': ' + String(desc).slice(0, 120) : '');
    }

    async function downloadYandexSyncData(token) {
        const query = encodeURIComponent(YANDEX_SYNC_FILE);
        const info = await yandexApiRequest(token, 'GET', '/resources/download?path=' + query);
        if (info.status === 404) return null;
        if (info.status < 200 || info.status >= 300) {
            throw new Error(yandexSyncErrorText(info, 'Не удалось получить файл синхронизации'));
        }
        const href = info.json && info.json.href;
        if (!href) throw new Error('Яндекс Диск не вернул ссылку на скачивание');
        const file = await syncHttpRequest('GET', href, { headers: {}, timeout: 60000 });
        if (file.status === 404) return null;
        if (file.status < 200 || file.status >= 300) {
            throw new Error('Не удалось скачать файл синхронизации с Яндекс Диска (' + file.status + ')');
        }
        let payload;
        try {
            payload = JSON.parse(file.text || 'null');
        } catch (e) {
            throw new Error('Файл синхронизации повреждён: это не JSON');
        }
        if (!payload || payload.app !== YANDEX_SYNC_APP || !payload.data || typeof payload.data !== 'object') {
            throw new Error('Файл в папке приложения имеет неверный формат синхронизации');
        }
        return payload;
    }

    async function uploadYandexSyncData(token, payload) {
        const query = encodeURIComponent(YANDEX_SYNC_FILE);
        const info = await yandexApiRequest(token, 'GET', '/resources/upload?path=' + query + '&overwrite=true');
        if (info.status < 200 || info.status >= 300) {
            throw new Error(yandexSyncErrorText(info, 'Не удалось подготовить загрузку на Яндекс Диск'));
        }
        const href = info.json && info.json.href;
        if (!href) throw new Error('Яндекс Диск не вернул ссылку на загрузку');
        const res = await syncHttpRequest(info.json.method || 'PUT', href, {
            headers: { 'Content-Type': 'application/json' },
            data: JSON.stringify(payload),
            timeout: 60000
        });
        if (res.status < 200 || res.status >= 300) {
            throw new Error('Не удалось загрузить данные на Яндекс Диск (' + res.status + ')');
        }
    }

    function collectSyncData() {
        const data = {};
        SYNC_DATA_KEYS.forEach(key => {
            const value = GM.get(key, undefined);
            if (value !== undefined) data[key] = value;
        });
        return data;
    }

    function syncItemTime(item) {
        if (!item) return 0;
        return Math.max(Number(getAcceptedTs(item)) || 0, Number(getIssuedTs(item)) || 0);
    }

    function mergeSyncHistory(localHistory, remoteHistory) {
        const out = {};
        const local = (localHistory && typeof localHistory === 'object') ? localHistory : {};
        const remote = (remoteHistory && typeof remoteHistory === 'object') ? remoteHistory : {};
        Object.keys(local).forEach(key => { if (local[key]) out[key] = local[key]; });
        Object.keys(remote).forEach(key => {
            const remoteItem = remote[key];
            if (!remoteItem) return;
            const localItem = out[key];
            if (!localItem) {
                out[key] = remoteItem;
                return;
            }
            const lt = syncItemTime(localItem);
            const rt = syncItemTime(remoteItem);
            if (rt > lt || (rt === lt && isItemIssued(remoteItem) && !isItemIssued(localItem))) {
                out[key] = remoteItem;
            }
        });
        return out;
    }

    function syncRecordKey(item) {
        if (item && item.id !== undefined && item.id !== null && String(item.id) !== '') return 'id:' + String(item.id);
        return 'raw:' + JSON.stringify(item);
    }

    function mergeSyncArray(localList, remoteList, maxLen) {
        const map = new Map();
        [localList, remoteList].forEach(list => {
            if (!Array.isArray(list)) return;
            list.forEach(item => {
                if (!item) return;
                const key = syncRecordKey(item);
                if (!map.has(key)) map.set(key, item);
            });
        });
        let out = Array.from(map.values()).sort((a, b) => (Number(a.timestamp) || 0) - (Number(b.timestamp) || 0));
        if (maxLen && out.length > maxLen) out = out.slice(-maxLen);
        return out;
    }

    function mergeSyncOccupied(history, localCells, remoteCells) {
        const base = {};
        [localCells, remoteCells].forEach(cells => {
            if (!cells || typeof cells !== 'object') return;
            Object.keys(cells).forEach(key => {
                const name = normalizeCellName(key);
                if (!name) return;
                const src = cells[key] || {};
                if (!base[name]) base[name] = { count: 0, items: [] };
                base[name].count = Math.max(Number(base[name].count) || 0, Number(src.count) || 0);
                if (Array.isArray(src.items)) {
                    src.items.forEach(it => {
                        if (it && !base[name].items.some(x => x && x.barcode === it.barcode)) base[name].items.push(it);
                    });
                }
            });
        });

        const out = {};
        const cellsInHistory = new Set();
        Object.keys(history || {}).forEach(key => {
            const item = history[key];
            if (!item) return;
            const itemCells = getItemCellKeys(item);
            if (!itemCells.length) return;
            itemCells.forEach(cell => {
                cellsInHistory.add(cell);
                if (isItemIssued(item)) return;
                if (!out[cell]) out[cell] = { count: 0, items: [] };
                out[cell].count++;
                if (item.barcode && !out[cell].items.some(x => x && x.barcode === item.barcode)) {
                    out[cell].items.push({ barcode: item.barcode, at: Number(item.acceptedTs) || Date.now() });
                }
            });
        });
        Object.keys(base).forEach(cell => {
            if (!cellsInHistory.has(cell)) out[cell] = base[cell];
        });
        return out;
    }

    function mergeSyncAll(localData, remotePayload, localTimes) {
        const remoteData = (remotePayload && remotePayload.data && typeof remotePayload.data === 'object') ? remotePayload.data : {};
        const payloadTime = remotePayload ? (Number(remotePayload.updatedAt) || 0) : 0;
        const rTimes = (remotePayload && remotePayload.keyUpdatedAt && typeof remotePayload.keyUpdatedAt === 'object')
            ? remotePayload.keyUpdatedAt : {};
        const out = {};
        const times = {};

        const historyExists = localData.mp_item_history !== undefined || remoteData.mp_item_history !== undefined;
        const occupiedExists = localData.mp_occupied_cells !== undefined || remoteData.mp_occupied_cells !== undefined;
        if (historyExists || occupiedExists) {
            if (historyExists) out.mp_item_history = mergeSyncHistory(localData.mp_item_history, remoteData.mp_item_history);
            out.mp_occupied_cells = mergeSyncOccupied(out.mp_item_history || {}, localData.mp_occupied_cells, remoteData.mp_occupied_cells);
            times.mp_item_history = Math.max(Number(localTimes.mp_item_history) || 0, Number(rTimes.mp_item_history) || payloadTime);
            times.mp_occupied_cells = Math.max(Number(localTimes.mp_occupied_cells) || 0, Number(rTimes.mp_occupied_cells) || payloadTime);
        }

        [['mp_cash_transactions', 0], ['mp_cash_adjustments', 0], ['mp_cash_encashments', 0], ['mp_packages_log', 500]]
            .forEach(pair => {
                const key = pair[0];
                const maxLen = pair[1];
                if (localData[key] === undefined && remoteData[key] === undefined) return;
                out[key] = mergeSyncArray(localData[key], remoteData[key], maxLen);
                times[key] = Math.max(Number(localTimes[key]) || 0, Number(rTimes[key]) || payloadTime);
            });

        if (localData.mp_cash_state !== undefined || remoteData.mp_cash_state !== undefined) {
            const l = localData.mp_cash_state || {};
            const r = remoteData.mp_cash_state || {};
            const serial = Math.max(Number(l.encashmentSerial) || 1, Number(r.encashmentSerial) || 1);
            const last = Math.max(Number(l.lastEncashmentAt) || 0, Number(r.lastEncashmentAt) || 0);
            out.mp_cash_state = { encashmentSerial: serial, lastEncashmentAt: last || null };
            times.mp_cash_state = Math.max(Number(localTimes.mp_cash_state) || 0, Number(rTimes.mp_cash_state) || payloadTime);
        }

        if (localData.mp_packages !== undefined || remoteData.mp_packages !== undefined) {
            const l = localData.mp_packages || null;
            const r = remoteData.mp_packages || null;
            const lt = (l && Number(l.updatedAt)) || Number(localTimes.mp_packages) || 0;
            const rt = (r && Number(r.updatedAt)) || Number(rTimes.mp_packages) || payloadTime || 0;
            let chosen = l;
            let chosenTime = lt;
            if (r && (!l || rt > lt)) {
                chosen = r;
                chosenTime = rt;
            }
            if (chosen) {
                out.mp_packages = chosen;
                times.mp_packages = Math.max(lt, rt, chosenTime);
            }
        }

        SYNC_SETTING_KEYS.forEach(key => {
            const l = localData[key];
            const r = remoteData[key];
            if (l === undefined && r === undefined) return;
            const lt = Number(localTimes[key]) || 0;
            const rt = Number(rTimes[key]) || payloadTime || 0;
            if (r !== undefined && (l === undefined || rt > lt)) {
                out[key] = r;
                times[key] = rt;
            } else {
                out[key] = l;
                times[key] = lt;
            }
        });

        return { data: out, times: times };
    }

    function buildSyncPayload(data, times) {
        const now = Date.now();
        const finalTimes = {};
        SYNC_DATA_KEYS.forEach(key => {
            if (data[key] === undefined) return;
            const t = Number(times[key]) || 0;
            finalTimes[key] = t > 0 ? t : now;
        });
        return {
            app: YANDEX_SYNC_APP,
            formatVersion: YANDEX_SYNC_FORMAT,
            scriptVersion: SCRIPT_VERSION,
            updatedAt: now,
            updatedAtLocal: new Date(now).toLocaleString(),
            deviceId: getSyncDeviceId(),
            keyUpdatedAt: finalTimes,
            data: data
        };
    }

    function applySyncData(data) {
        const changed = [];
        syncApplying = true;
        try {
            SYNC_DATA_KEYS.forEach(key => {
                if (!(key in data)) return;
                const current = GM.get(key, undefined);
                if (JSON.stringify(current) !== JSON.stringify(data[key])) {
                    GM.set(key, data[key]);
                    changed.push(key);
                }
            });
        } finally {
            syncApplying = false;
        }
        return changed;
    }

    function refreshUiAfterSync(changed) {
        if (!changed || !changed.length) return;
        try { refreshTodayStatsWidget(); } catch (e) { /* ignore */ }
        try { if (typeof updateAcceptPanel === 'function') updateAcceptPanel(); } catch (e) { /* ignore */ }
        try {
            const cashModal = document.getElementById('mp-cash-modal');
            if (cashModal && cashModal.style.display === 'block' && typeof renderCashModalContent === 'function') {
                renderCashModalContent({ keepScroll: true });
            }
        } catch (e) { /* ignore */ }
        try {
            const packModal = document.getElementById('mp-pack-modal');
            if (packModal && packModal.style.display === 'block' && typeof renderPackagesModal === 'function') {
                renderPackagesModal();
            }
        } catch (e) { /* ignore */ }
    }

    async function performYandexSync(token, manual) {
        const remote = await downloadYandexSyncData(token);
        const localData = collectSyncData();
        const meta = getSyncMeta();
        const merged = mergeSyncAll(localData, remote, Object.assign({}, meta.localTimes || {}));
        const changed = applySyncData(merged.data);
        const payload = buildSyncPayload(merged.data, merged.times);
        const remoteComparable = remote
            ? JSON.stringify({ data: remote.data || {}, keyUpdatedAt: remote.keyUpdatedAt || {} })
            : '';
        const mergedComparable = JSON.stringify({ data: payload.data, keyUpdatedAt: payload.keyUpdatedAt });
        let uploaded = false;
        if (!remote || remoteComparable !== mergedComparable) {
            await uploadYandexSyncData(token, payload);
            uploaded = true;
        }
        saveSyncMeta({
            status: 'ok',
            lastError: '',
            lastSyncAt: Date.now(),
            lastRemoteUpdatedAt: payload.updatedAt,
            localTimes: payload.keyUpdatedAt
        });
        if (changed.length) {
            refreshUiAfterSync(changed);
            showNotification('🔄 Данные обновлены с Яндекс Диска', 'ok');
        } else if (manual) {
            showNotification(uploaded ? '☁️ Данные отправлены в Яндекс Диск' : '☁️ Данные уже синхронизированы', 'ok');
        }
        return { changed: changed, uploaded: uploaded };
    }

    async function syncNow(options) {
        const opts = options || {};
        const token = getYandexSyncToken();
        if (!token) {
            saveSyncMeta({ status: 'idle', lastError: '' });
            updateYandexSyncStatusUi();
            if (opts.manual) showNotification('Укажите OAuth-токен Яндекса в менеджере', 'warn');
            return false;
        }
        if (syncInFlight) {
            syncQueued = true;
            return false;
        }
        syncInFlight = true;
        saveSyncMeta({ status: 'syncing', lastError: '' });
        updateYandexSyncStatusUi();
        try {
            await performYandexSync(token, !!opts.manual);
            return true;
        } catch (e) {
            const msg = (e && e.message) ? e.message : String(e);
            console.warn('[MP Sync]', msg);
            saveSyncMeta({ status: 'error', lastError: msg });
            if (opts.manual) showNotification('❌ Синхронизация: ' + msg, 'err');
            return false;
        } finally {
            syncInFlight = false;
            updateYandexSyncStatusUi();
            if (syncQueued) {
                syncQueued = false;
                scheduleSyncPush(1200);
            }
        }
    }

    function initYandexSync() {
        if (syncReady) return;
        syncReady = true;
        updateYandexSyncStatusUi();
        if (isYandexSyncEnabled() && getYandexSyncToken()) {
            setTimeout(() => { syncNow({ reason: 'startup' }); }, 1500);
        }
        if (!syncPollTimer) {
            syncPollTimer = setInterval(() => {
                if (document.hidden) return;
                if (!isYandexSyncEnabled() || !getYandexSyncToken()) return;
                syncNow({ reason: 'poll' });
            }, 60000);
        }
        window.addEventListener('focus', () => {
            if (document.hidden || !isYandexSyncEnabled() || !getYandexSyncToken()) return;
            const now = Date.now();
            if (now - syncLastFocus < 15000) return;
            syncLastFocus = now;
            const meta = getSyncMeta();
            if (!meta.lastSyncAt || now - meta.lastSyncAt > 15000) syncNow({ reason: 'focus' });
        });
        document.addEventListener('visibilitychange', () => {
            if (document.hidden || !isYandexSyncEnabled() || !getYandexSyncToken()) return;
            const meta = getSyncMeta();
            if (!meta.lastSyncAt || Date.now() - meta.lastSyncAt > 15000) syncNow({ reason: 'visible' });
        });
    }

    // ============================================================
    // 10. МАРШРУТИЗАТОР
    // ============================================================

    function getRoute() {
        const m = location.search.match(/[?&]route=([^&]+)/);
        if (!m) return '';
        try {
            return decodeURIComponent(m[1].replace(/\+/g, ' '));
        } catch (e) {
            return m[1];
        }
    }

    function isOrderPage() {
        return /^parcel\/balance\/update$/.test(getRoute());
    }

    function getAcceptanceMode() {
        const route = getRoute();
        if (/^parcel\/shipment\/update$/.test(route) || /^parcel\/module\/shipment\/default$/.test(route)) return 'shipment';
        if (/^parcel\/storage$/.test(route)) return 'storage';
        return null;
    }

    function isLoginPage() {
        if (/[?&]route=common\/login(?:&|$)/i.test(location.search)) return true;
        if (/\/login(?:\/|$)/i.test(location.pathname)) return true;
        if (document.querySelector('input[type="password"]')) return true;
        return !document.querySelector('#content') && !document.querySelector('.box-category');
    }

    // ============================================================
    // 11. НАБЛЮДЕНИЕ ЗА СЕТЕВЫМИ ОТВЕТАМИ
    //     Записи в историю/кассу делаются только после успешного
    //     ответа сайта, а не в момент нажатия кнопки.
    // ============================================================

    let pendingAcceptCtx = null;
    let pendingHandoverCtx = null;
    const ACCEPT_CELL_MODE_KEY = 'mp_accept_cell_mode';
    let activeAcceptCell = normalizeCellName(GM.get('activeCellForNextOrder', null)) || null;
    const savedAcceptCellMode = activeAcceptCell ? String(GM.get(ACCEPT_CELL_MODE_KEY, 'auto') || 'auto') : 'auto';
    const restoredPinnedMode = (
        (savedAcceptCellMode === 'gabarit' && isGabCell(activeAcceptCell)) ||
        (savedAcceptCellMode === 'combined' && isCombinedCell(activeAcceptCell))
    ) ? savedAcceptCellMode : 'auto';
    let manualAcceptCell = restoredPinnedMode !== 'auto';
    let acceptCellMode = restoredPinnedMode;
    let autoAcceptInFlight = false;
    let scannerSelecting = false;
    let scannerAcceptResetTimer = null;

    function parseBodyParams(body) {
        const params = new URLSearchParams();
        if (!body) return params;
        if (typeof body === 'string') return new URLSearchParams(body);
        try {
            if (body instanceof URLSearchParams) return body;
            if (typeof FormData !== 'undefined' && body instanceof FormData) {
                body.forEach((v, k) => params.append(k, v));
                return params;
            }
        } catch (e) { /* ignore */ }
        return params;
    }

    function normalizeOrderNum(s) {
        return String(s || '').replace(/\s*товаров\s*$/i, '').trim();
    }

    function parseTakenFromComment(comment) {
        const m = String(comment || '').match(/взято\s*([\d\s\u00a0]+(?:[.,]\d+)?)\s*р/i);
        // null — в комментарии нет суммы; 0 — оператор явно взял 0 (флаер/отказ)
        return m ? toNumber(m[1]) : null;
    }

    function buildAcceptContext(body) {
        const p = parseBodyParams(body);
        const cell = p.get('storage') || activeAcceptCell || '';
        const barcodes = [];
        for (const [k, v] of p.entries()) {
            if (/^parcels\[/.test(k) && v) barcodes.push(v);
            if (/^packages\[/.test(k) && v) barcodes.push(v);
        }
        const uniq = Array.from(new Set(barcodes));
        return {
            cell,
            barcodes: uniq,
            items: uniq.map(buildItemFromBarcode),
            at: Date.now(),
            handled: false
        };
    }

    function buildHandoverContext(body) {
        const p = parseBodyParams(body);
        const barcodes = [];
        for (const [k, v] of p.entries()) {
            if (/^packages\[/.test(k) && v) barcodes.push(v);
        }
        const uniqBarcodes = Array.from(new Set(barcodes));
        const qtyInput = document.getElementById('mp-op-pack-qty');
        const packagesQty = qtyInput ? Math.max(0, parseInt(qtyInput.value, 10) || 0) : 0;
        const comment = p.get('comment') || '';
        const rec = getOrderRecipient();
        const history = GM.get('mp_item_history', {});
        let cell = '';
        let historyMp = '';
        let historyName = '';
        let historyPhone = '';
        for (const barcode of uniqBarcodes) {
            const item = history[barcode];
            if (!item) continue;
            if (!cell && item.cell) cell = normalizeCellName(item.cell);
            if (!historyMp && item.marketplace && item.marketplace !== 'Другое') historyMp = item.marketplace;
            if (!historyName || !historyPhone) {
                const info = parseItemInfo(item);
                if (!historyName && info.name) historyName = info.name;
                if (!historyPhone && info.phone) historyPhone = info.phone;
                if (!historyMp && info.marketplace && info.marketplace !== 'Другое') historyMp = info.marketplace;
            }
        }
        const domMp = getMpShortText();
        const marketplace = (domMp && domMp !== 'Другое') ? domMp : (historyMp || 'Другое');
        return {
            barcodes: uniqBarcodes,
            comment: comment,
            amount: toNumber(p.get('amount')),
            totalAmount: toNumber(p.get('total_amount')),
            payment: p.get('payment_method') || '',
            orderNum: normalizeOrderNum(p.get('parcel_number') || ''),
            packagesQty: packagesQty,
            taken: parseTakenFromComment(comment),
            meta: {
                recipient: rec.name || historyName || '',
                phone: rec.phone || historyPhone || '',
                marketplace: marketplace,
                cell: cell,
                barcode: uniqBarcodes[0] || '',
                barcodes: uniqBarcodes,
                parcelNumber: normalizeOrderNum(p.get('parcel_number') || ''),
                parcelId: p.get('parcel_id') || '',
                companyId: p.get('company_id') || '',
                packages: packagesQty,
                comment: comment,
                source: 'sale'
            },
            at: Date.now(),
            handled: false
        };
    }

    function buildStorageContext(body) {
        const p = parseBodyParams(body);
        const barcode = p.get('barcode') || '';
        const cell = p.get('storage') || '';
        return {
            barcode: barcode,
            cell: cell,
            item: barcode ? buildItemFromBarcode(barcode) : null,
            at: Date.now(),
            handled: false
        };
    }

    // Звук успешной приёмки. Создаём/разблокируем AudioContext синхронно
    // в обработчике нажатия кнопки, иначе мобильные браузеры не дадут звук
    // после асинхронного ответа сайта.
    let acceptAudioCtx = null;

    function getAcceptAudioCtor() {
        try {
            const ctor = (PAGE && (PAGE.AudioContext || PAGE.webkitAudioContext)) ||
                window.AudioContext || window.webkitAudioContext;
            return typeof ctor === 'function' ? ctor : null;
        } catch (e) {
            return window.AudioContext || window.webkitAudioContext || null;
        }
    }

    function primeAcceptSound() {
        try {
            const Ctor = getAcceptAudioCtor();
            if (!Ctor) return;
            if (!acceptAudioCtx) acceptAudioCtx = new Ctor();
            const ctx = acceptAudioCtx;
            if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
                const p = ctx.resume();
                if (p && typeof p.catch === 'function') p.catch(() => {});
            }
            const now = ctx.currentTime;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            gain.gain.value = 0.0001;
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(now);
            osc.stop(now + 0.02);
        } catch (e) { /* звук не критичен */ }
    }

    function playAcceptSound() {
        try {
            const Ctor = getAcceptAudioCtor();
            if (!Ctor) return;
            if (!acceptAudioCtx) acceptAudioCtx = new Ctor();
            const ctx = acceptAudioCtx;
            if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
                const p = ctx.resume();
                if (p && typeof p.catch === 'function') p.catch(() => {});
            }
            const start = ctx.currentTime + 0.03;
            const playTone = (freq, offset, duration, volume) => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(freq, start + offset);
                gain.gain.setValueAtTime(0.0001, start + offset);
                gain.gain.exponentialRampToValueAtTime(volume, start + offset + 0.018);
                gain.gain.exponentialRampToValueAtTime(0.0001, start + offset + duration);
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start(start + offset);
                osc.stop(start + offset + duration + 0.03);
            };
            playTone(659.25, 0, 0.16, 0.28);      // E5
            playTone(987.77, 0.13, 0.28, 0.32);   // B5
        } catch (e) { /* звук не критичен */ }
    }

    function handleAcceptResponse(json, ctx) {
        if (!ctx || ctx.handled) return;
        if (!json || json.error || json.error_token || !json.success) return;
        ctx.handled = true;
        playAcceptSound();
        if (!moduleSettings.acceptance) {
            pendingAcceptCtx = null;
            return;
        }
        if (ctx.cell) {
            recordAccepted(ctx.items, ctx.cell);
        } else if (ctx.items.length) {
            showNotification('⚠️ Заказ принят без ячейки: на сайте не было кода хранения', 'warn');
        }
        pendingAcceptCtx = null;
    }

    function handleHandoverResponse(json, ctx) {
        if (!ctx || ctx.handled) return;
        if (!json) return;
        if (json.error || json.error_token) {
            ctx.handled = true;
            markOrderPanelError(json);
            pendingHandoverCtx = null;
            return;
        }
        if (!json.success) return;
        ctx.handled = true;

        releaseItems(ctx.barcodes, null, {
            parcelId: ctx.meta && ctx.meta.parcelId,
            orderNum: ctx.orderNum || (ctx.meta && ctx.meta.parcelNumber),
            parcelNumber: ctx.meta && ctx.meta.parcelNumber
        });

        if (moduleSettings.cash) {
            const revenue = (ctx.taken === null || ctx.taken === undefined) ? ctx.amount : ctx.taken;
            const payMethod = ctx.payment || '';
            if (revenue > 0 && payMethod && payMethod !== 'without-pay') {
                recordCashTransaction(revenue, payMethod, ctx.orderNum, '', ctx.meta);
            } else {
                const zeroMethod = payMethod && payMethod !== 'without-pay' ? payMethod : 'cash';
                const zeroNote = payMethod === 'without-pay' ? 'Без оплаты' : 'Оплата 0 ₽';
                recordCashTransaction(0, zeroMethod, ctx.orderNum, zeroNote, ctx.meta);
            }
            if (ctx.packagesQty > 0) {
                sellPackages(ctx.packagesQty, ctx.payment || 'cash', ctx.orderNum, ctx.meta);
            }
            const qtyInput = document.getElementById('mp-op-pack-qty');
            if (qtyInput) {
                qtyInput.value = '0';
                refreshPackagesSection();
            }
        }
        markOrderPanelDone();
        pendingHandoverCtx = null;
    }

    function handleRefuseResponse(json, ctx) {
        if (!ctx || ctx.handled) return;
        if (!json || json.error || json.error_token || !json.success) return;
        ctx.handled = true;
        releaseItems(ctx.barcodes, null, {
            parcelId: ctx.meta && ctx.meta.parcelId,
            orderNum: ctx.orderNum || (ctx.meta && ctx.meta.parcelNumber),
            parcelNumber: ctx.meta && ctx.meta.parcelNumber,
            status: 'отказ'
        });
        markOrderPanelRefused();
    }

    function handleStorageResponse(json, ctx) {
        if (!ctx || ctx.handled) return;
        if (!json || json.error || json.error_token || !json.success) return;
        ctx.handled = true;
        if (!moduleSettings.acceptance) return;
        if (ctx.item && ctx.cell) recordAccepted([ctx.item], ctx.cell);
        markStorageRowDone(ctx.barcode, ctx.cell);
    }

    function installNetworkHooks() {
        try {
            if (PAGE.__MP_NET_HOOKS_V2__) return;
            PAGE.__MP_NET_HOOKS_V2__ = true;
        } catch (e) { /* игнорируем: хуки всё равно попробуем поставить */ }

        const origFetch = PAGE.fetch;
        if (typeof origFetch === 'function') {
            try {
                PAGE.fetch = async function (input, init) {
                let url = typeof input === 'string' ? input : (input && input.url) || '';
                const body = init && init.body;
                const isAccept = /route=parcel\/module\/shipment\/default\/update/.test(url);
                const isHandover = /route=parcel\/module\/handover\/default\/setHandover/.test(url);
                const isRefuse = /route=parcel\/module\/handover\/default\/setRefuse/.test(url);
                const isStorage = /route=parcel\/storage\/update/.test(url);

                if (isAccept) pendingAcceptCtx = buildAcceptContext(body);
                if (isHandover) pendingHandoverCtx = buildHandoverContext(body);
                const refuseCtx = isRefuse ? buildHandoverContext(body) : null;
                const storageCtx = isStorage ? buildStorageContext(body) : null;

                const response = await origFetch.apply(PAGE, arguments);

                if (isAccept || isHandover || isRefuse || isStorage) {
                    try {
                        const json = await response.clone().json();
                        if (isAccept) handleAcceptResponse(json, pendingAcceptCtx);
                        if (isHandover) handleHandoverResponse(json, pendingHandoverCtx);
                        if (isRefuse) handleRefuseResponse(json, refuseCtx);
                        if (isStorage) handleStorageResponse(json, storageCtx);
                    } catch (e) { /* ответ не JSON — ничего не пишем */ }
                }
                return response;
                };
            } catch (e) {
                console.warn('[MP] Не удалось перехватить fetch', e);
            }
        }

        const XHR = PAGE.XMLHttpRequest || XMLHttpRequest;
        const origOpen = XHR.prototype.open;
        const origSend = XHR.prototype.send;

        try {
        XHR.prototype.open = function (method, url) {
            this.__mpUrl = typeof url === 'string' ? url : '';
            return origOpen.apply(this, arguments);
        };

        XHR.prototype.send = function (body) {
            const url = this.__mpUrl || '';
            const isAccept = /route=parcel\/module\/shipment\/default\/update/.test(url);
            const isHandover = /route=parcel\/module\/handover\/default\/setHandover/.test(url);
            const isRefuse = /route=parcel\/module\/handover\/default\/setRefuse/.test(url);
            const isStorage = /route=parcel\/storage\/update/.test(url);
            const acceptCtx = isAccept ? buildAcceptContext(body) : null;
            const handoverCtx = isHandover ? buildHandoverContext(body) : null;
            const refuseCtx = isRefuse ? buildHandoverContext(body) : null;
            const storageCtx = isStorage ? buildStorageContext(body) : null;

            if (isAccept || isHandover || isRefuse || isStorage) {
                this.addEventListener('load', function () {
                    try {
                        if (this.status < 200 || this.status >= 300) return;
                        const json = this.responseType === 'json'
                            ? this.response
                            : JSON.parse(this.responseText || '{}');
                        if (isAccept) handleAcceptResponse(json, acceptCtx);
                        if (isHandover) handleHandoverResponse(json, handoverCtx);
                        if (isRefuse) handleRefuseResponse(json, refuseCtx);
                        if (isStorage) handleStorageResponse(json, storageCtx);
                    } catch (e) { /* ignore */ }
                });
            }
            return origSend.apply(this, arguments);
        };
        } catch (e) {
            console.warn('[MP] Не удалось перехватить XMLHttpRequest', e);
        }

        // Разблокировка звука приёмки по нажатию кнопки (в т.ч. родной).
        if (!PAGE.__MP_ACCEPT_SOUND_PRIME__) {
            PAGE.__MP_ACCEPT_SOUND_PRIME__ = true;
            document.addEventListener('click', (e) => {
                try {
                    const target = e.target && e.target.closest
                        ? e.target.closest('#mp-accept-do, #button-download') : null;
                    if (target) primeAcceptSound();
                } catch (err) { /* ignore */ }
            }, true);
        }
    }

    // ============================================================
    // 12. МОДУЛЬ ПРИЁМА: ПАНЕЛЬ, СЕТКА, ФИЛЬТР, СТРОКИ
    // ============================================================

    let acceptPanel = null;
    let acceptMode = null;
    let syncingFromNative = false;

    function acceptPanelStateKey() {
        return 'mp_accept_panel_state';
    }

    function saveAcceptPanelState() {
        if (!acceptPanel) return;
        const compact = isCompactLayout();
        const rect = acceptPanel.getBoundingClientRect();
        GM.set(acceptPanelStateKey(), {
            left: compact ? null : Math.round(rect.left),
            top: compact ? null : Math.round(rect.top),
            collapsed: acceptPanel.classList.contains('mp-collapsed'),
            mobile: compact
        });
    }

    function makeAcceptPanelDraggable(panel, handle) {
        let dragging = false;
        let startX = 0, startY = 0, startLeft = 0, startTop = 0;

        handle.addEventListener('mousedown', (e) => {
            if (isCompactLayout()) return;
            if (e.target.closest('#mp-accept-collapse')) return;
            dragging = true;
            const rect = panel.getBoundingClientRect();
            panel.style.left = rect.left + 'px';
            panel.style.top = rect.top + 'px';
            panel.style.right = 'auto';
            startX = e.clientX;
            startY = e.clientY;
            startLeft = rect.left;
            startTop = rect.top;
            e.preventDefault();
        });

        document.addEventListener('mousemove', (e) => {
            if (!dragging) return;
            const left = Math.max(0, Math.min(window.innerWidth - 80, startLeft + (e.clientX - startX)));
            const top = Math.max(0, Math.min(window.innerHeight - 40, startTop + (e.clientY - startY)));
            panel.style.left = left + 'px';
            panel.style.top = top + 'px';
        });

        document.addEventListener('mouseup', () => {
            if (!dragging) return;
            dragging = false;
            saveAcceptPanelState();
        });
    }

    function clampAcceptPanel() {
        if (!acceptPanel || isCompactLayout()) return;
        const rect = acceptPanel.getBoundingClientRect();
        const maxLeft = Math.max(8, window.innerWidth - rect.width - 8);
        const maxTop = Math.max(8, window.innerHeight - rect.height - 8);
        const left = Math.min(maxLeft, Math.max(8, rect.left));
        const top = Math.min(maxTop, Math.max(8, rect.top));
        acceptPanel.style.left = left + 'px';
        acceptPanel.style.top = top + 'px';
        acceptPanel.style.right = 'auto';
    }

    function ensureAcceptPanel(mode) {
        acceptMode = mode;
        if (acceptPanel && acceptPanel.isConnected) {
            updateAcceptPanel();
            return;
        }

        acceptPanel = document.createElement('div');
        acceptPanel.id = 'mp-accept-panel';
        acceptPanel.innerHTML = `
            <div id="mp-accept-header">
                <span id="mp-accept-header-title">📍 Ячейка в работе</span>
                <span class="mp-acc-actions"><span id="mp-accept-collapse" title="Свернуть/развернуть">—</span></span>
            </div>
            <div id="mp-accept-body">
                <div class="mp-acc-label">Активная ячейка</div>
                <div id="mp-accept-cell" class="mp-empty">не выбрана</div>
                <div id="mp-accept-meta"></div>
                <button type="button" id="mp-accept-pick" class="mp-acc-btn blue">🗂 Выбрать ячейку</button>
                <div class="mp-acc-placement-row" id="mp-accept-placement-row">
                    <button type="button" id="mp-accept-gabarit" class="mp-acc-btn mode gabarit" aria-pressed="false" title="Выбрать минимальную свободную габаритную ячейку">📦 Габарит</button>
                    <button type="button" id="mp-accept-combined" class="mp-acc-btn mode combined" aria-pressed="false" title="Занять обычную ячейку и её габаритную пару">📦 Габарит+обычная</button>
                </div>
                <button type="button" id="mp-accept-do" class="mp-acc-btn primary">⬇️ Скачать АПП и принять</button>
                <button type="button" id="mp-accept-clear" class="mp-acc-btn gray">✖ Сбросить ячейку</button>
                <div id="mp-accept-hint"></div>
                <div id="mp-accept-selected-section" class="mp-acc-selected">
                    <div class="mp-acc-label" id="mp-accept-selected-count">Ничего не выбрано</div>
                    <div id="mp-accept-selected-list"><div class="mp-acc-empty">Отметьте заказы в списке</div></div>
                </div>
            </div>`;
        document.body.appendChild(acceptPanel);
        lastSelectedSignature = '';

        const saved = GM.get(acceptPanelStateKey(), null);
        const compact = isCompactLayout();
        if (saved) {
            if (!compact) {
                if (typeof saved.left === 'number') {
                    acceptPanel.style.left = Math.max(0, Math.min(window.innerWidth - 80, saved.left)) + 'px';
                    acceptPanel.style.right = 'auto';
                }
                if (typeof saved.top === 'number') {
                    acceptPanel.style.top = Math.max(0, Math.min(window.innerHeight - 40, saved.top)) + 'px';
                }
            }
            const collapsedOnPhone = compact ? (saved.mobile === true ? !!saved.collapsed : true) : !!saved.collapsed;
            if (collapsedOnPhone) acceptPanel.classList.add('mp-collapsed');
        } else if (compact) {
            acceptPanel.classList.add('mp-collapsed');
        }

        makeAcceptPanelDraggable(acceptPanel, acceptPanel.querySelector('#mp-accept-header'));

        acceptPanel.querySelector('#mp-accept-collapse').onclick = () => {
            acceptPanel.classList.toggle('mp-collapsed');
            clampAcceptPanel();
            saveAcceptPanelState();
        };
        acceptPanel.querySelector('#mp-accept-pick').onclick = () => {
            openCellsModal(cell => setActiveAcceptCell(cell, { manual: true }), activeAcceptCell);
        };
        const gabaritBtn = acceptPanel.querySelector('#mp-accept-gabarit');
        if (gabaritBtn) gabaritBtn.onclick = chooseGabaritAcceptCell;
        const combinedBtn = acceptPanel.querySelector('#mp-accept-combined');
        if (combinedBtn) combinedBtn.onclick = chooseCombinedAcceptCell;
        acceptPanel.querySelector('#mp-accept-clear').onclick = () => {
            setActiveAcceptCell(null);
        };
        acceptPanel.querySelector('#mp-accept-do').onclick = acceptShipment;

        updateAcceptPanel();
        clampAcceptPanel();
        window.addEventListener('resize', clampAcceptPanel);
    }

    function updateAcceptPanel() {
        if (!acceptPanel) return;
        const cellEl = acceptPanel.querySelector('#mp-accept-cell');
        const metaEl = acceptPanel.querySelector('#mp-accept-meta');
        const doBtn = acceptPanel.querySelector('#mp-accept-do');
        const hintEl = acceptPanel.querySelector('#mp-accept-hint');
        const titleEl = acceptPanel.querySelector('#mp-accept-header-title');
        const placementRow = acceptPanel.querySelector('#mp-accept-placement-row');
        const gabaritBtn = acceptPanel.querySelector('#mp-accept-gabarit');
        const combinedBtn = acceptPanel.querySelector('#mp-accept-combined');
        const combinedActive = parseCombinedCellName(activeAcceptCell);
        const gabaritOn = !!activeAcceptCell && acceptCellMode === 'gabarit';
        const combinedOn = !!activeAcceptCell && acceptCellMode === 'combined';
        if (titleEl) {
            titleEl.textContent = activeAcceptCell
                ? ((gabaritOn || combinedOn) ? '📌 Ячейка: ' : '📍 Ячейка: ') + activeAcceptCell
                : '📍 Ячейка в работе';
        }
        if (placementRow) placementRow.classList.toggle('mp-hidden', acceptMode === 'storage');
        if (gabaritBtn) {
            gabaritBtn.classList.toggle('active', gabaritOn);
            gabaritBtn.setAttribute('aria-pressed', gabaritOn ? 'true' : 'false');
            gabaritBtn.title = gabaritOn ? 'Снять фиксацию габаритной ячейки' : 'Выбрать минимальную свободную габаритную ячейку и зафиксировать';
        }
        if (combinedBtn) {
            combinedBtn.classList.toggle('active', combinedOn);
            combinedBtn.setAttribute('aria-pressed', combinedOn ? 'true' : 'false');
            combinedBtn.title = combinedOn ? 'Снять фиксацию «Габарит+обычная»' : 'Занять обычную ячейку и её габаритную пару (зафиксировать)';
        }

        if (activeAcceptCell) {
            cellEl.textContent = activeAcceptCell;
            cellEl.classList.remove('mp-empty');
            if (combinedActive) {
                metaEl.textContent = `Габарит + обычная ${combinedActive.base}: будут заняты ${combinedActive.base} и ${combinedActive.cell}`;
            } else {
                const n = getCellCount(activeAcceptCell);
                metaEl.textContent = n > 0 ? `Занято: ${n} ${placesWord(n)}` : 'Свободна';
            }
        } else {
            cellEl.textContent = 'не выбрана';
            cellEl.classList.add('mp-empty');
            metaEl.textContent = 'Сначала выберите ячейку';
        }

        if (acceptMode === 'storage') {
            doBtn.classList.add('mp-hidden');
            hintEl.innerHTML = activeAcceptCell
                ? 'Отсканируйте заказ в родном поле, затем нажмите кнопку <b>→ ' + escHtml(activeAcceptCell) + '</b> у нужной строки.'
                : 'Выберите ячейку, затем нажмите кнопку <b>→</b> у строки заказа.';
        } else {
            doBtn.classList.remove('mp-hidden');
            doBtn.disabled = false;
            doBtn.textContent = activeAcceptCell ? '⬇️ Скачать АПП и принять' : '🗂 Выбрать ячейку и принять';
            if (combinedActive) {
                hintEl.innerHTML = combinedOn
                    ? `Габарит+обычная <b>${escHtml(combinedActive.cell)}</b> зафиксирована: сканируйте заказы подряд. Повторное нажатие «Габарит+обычная» снимет фиксацию; займутся <b>${escHtml(combinedActive.base)}</b> и <b>${escHtml(combinedActive.cell)}</b>.`
                    : `Габарит+обычная: после принятия займутся <b>${escHtml(combinedActive.base)}</b> и <b>${escHtml(combinedActive.cell)}</b>.`;
            } else if (gabaritOn) {
                hintEl.innerHTML = `Габарит <b>${escHtml(activeAcceptCell)}</b> зафиксирован: сканируйте заказы подряд. Повторное нажатие «Габарит» снимет фиксацию. Обычная ячейка не занимается.`;
            } else if (activeAcceptCell) {
                hintEl.innerHTML = 'Отметьте места и нажмите «Принять». Ячейка подставится в родную форму.';
            } else {
                hintEl.innerHTML = 'Нажмите «Принять» — сначала откроется выбор ячейки, затем заказ уйдёт на приём.';
            }
        }

        updateStorageRowButtons();
        updateSelectedItemsList();
    }

    // Список выбранных заказов в панели «Ячейка в работе»
    let lastSelectedSignature = '';

    function getCheckedBarcodes() {
        const out = [];
        const seen = new Set();
        document.querySelectorAll('#form input[name^="parcels"]:checked, #form input[name^="packages"]:checked').forEach(cb => {
            const barcode = cb.value || cb.getAttribute('data-barcode') || '';
            if (!barcode || seen.has(barcode)) return;
            seen.add(barcode);
            out.push(barcode);
        });
        return out;
    }

    function updateSelectedItemsList() {
        const section = document.getElementById('mp-accept-selected-section');
        if (!section) return;

        if (acceptMode === 'storage') {
            section.classList.add('mp-hidden');
            return;
        }
        section.classList.remove('mp-hidden');

        const countEl = document.getElementById('mp-accept-selected-count');
        const listEl = document.getElementById('mp-accept-selected-list');
        if (!listEl) return;

        // Перерисовываем только при изменении набора заказов,
        // иначе список дёргался бы и сбрасывал прокрутку каждую секунду.
        const barcodes = getCheckedBarcodes();
        const signature = barcodes.join('|');
        if (signature === lastSelectedSignature) return;
        lastSelectedSignature = signature;

        const items = barcodes.map(buildItemFromBarcode);
        if (acceptMode === 'shipment' && items.length) {
            autoCellForBatch(items, true);
        }
        if (countEl) {
            countEl.textContent = items.length ? `Выбрано: ${items.length}` : 'Ничего не выбрано';
        }

        if (!items.length) {
            listEl.innerHTML = '<div class="mp-acc-empty">Отметьте заказы в списке</div>';
            return;
        }

        listEl.innerHTML = items.map((it, idx) => {
            const name = it.recipient || '';
            const phone = it.phone || '';
            const num = it.parcelNumber || it.supplierNum || '';
            const sum = it.sumRaw
                ? String(it.sumRaw).replace(/^Сумма к оплате:\s*/i, '').replace(/^Стоимость:\s*/i, '').trim()
                : '';
            return `<div class="mp-acc-item">
                <div class="mp-acc-item-bc">${idx + 1}. ${escHtml(it.barcode)}</div>
                ${name ? `<div class="mp-acc-item-name">${escHtml(name)}</div>` : ''}
                ${phone ? `<div class="mp-acc-item-phone">${escHtml(phone)}</div>` : ''}
                ${num ? `<div class="mp-acc-item-num">Заказ: ${escHtml(num)}</div>` : ''}
                ${sum ? `<div class="mp-acc-item-num">${escHtml(sum)}</div>` : ''}
            </div>`;
        }).join('');
    }

    function setActiveAcceptCell(cell, opts) {
        const options = opts || {};
        const previousCell = activeAcceptCell;
        const previousMode = acceptCellMode;
        const nextCell = normalizeCellName(cell) || null;
        let nextMode = 'auto';

        if (nextCell) {
            if (options.mode) nextMode = options.mode;
            else if (options.manual) {
                if (isCombinedCell(nextCell)) nextMode = 'combined';
                else if (isGabCell(nextCell)) nextMode = 'gabarit';
                else nextMode = 'manual';
            } else if (options.auto) nextMode = 'auto';
            else nextMode = acceptCellMode;
        }

        activeAcceptCell = nextCell;
        acceptCellMode = nextMode;
        manualAcceptCell = acceptCellMode !== 'auto';
        const pinnedMode = (activeAcceptCell && (acceptCellMode === 'gabarit' || acceptCellMode === 'combined'))
            ? acceptCellMode
            : 'auto';
        GM.set('activeCellForNextOrder', activeAcceptCell);
        GM.set(ACCEPT_CELL_MODE_KEY, pinnedMode);
        updateAcceptPanel();

        if (acceptMode === 'shipment' && !options.skipBanner) {
            applyStorageBanner(activeAcceptCell);
        }
        if (activeAcceptCell && !options.silent) {
            showNotification(`📍 Активная ячейка: ${activeAcceptCell}`, 'ok');
        }
        const changed = activeAcceptCell !== previousCell || acceptCellMode !== previousMode;
        if (changed && activeAcceptCell && !options.noSpeech) {
            speakAcceptCell(activeAcceptCell);
        }
    }

    function hasPinnedAcceptOverride() {
        return acceptCellMode === 'gabarit' || acceptCellMode === 'combined';
    }

    // «Габарит»: минимальная свободная габаритная ячейка (1г, 2г, …),
    // обычная ячейка при этом остаётся свободной. Повторное нажатие снимает фиксацию.
    function chooseGabaritAcceptCell() {
        if (acceptCellMode === 'gabarit' && activeAcceptCell && isGabCell(activeAcceptCell)) {
            setActiveAcceptCell(null);
            showNotification('📦 Фиксация габаритной ячейки снята', 'ok');
            return;
        }
        const cell = findNearestFreeCell({ gabarit: true });
        if (!cell) {
            showNotification('⚠️ Свободной габаритной ячейки нет', 'warn');
            return;
        }
        setActiveAcceptCell(cell, { manual: true, mode: 'gabarit', silent: true });
        showNotification(`📦 Габарит → ячейка ${cell} (зафиксирована)`, 'ok');
    }

    function getCombinedBaseCell() {
        const current = normalizeCellName(activeAcceptCell);
        if (current) {
            const parsed = parseCombinedCellName(current);
            if (parsed) {
                if (getCellCount(parsed.cell) === 0) return parsed.base;
            } else if (/^\d+$/.test(current)) {
                return current;
            }
        }
        return findNearestFreeCell();
    }

    // «Габарит+обычная»: берём обычную ячейку из предложения системы
    // (например, 5) и занимаем обе — 5 и 5+г. Повторное нажатие снимает фиксацию.
    function chooseCombinedAcceptCell() {
        if (acceptCellMode === 'combined' && activeAcceptCell && isCombinedCell(activeAcceptCell)) {
            setActiveAcceptCell(null);
            showNotification('📦 Фиксация «Габарит+обычная» снята', 'ok');
            return;
        }
        const base = getCombinedBaseCell();
        if (!base) {
            showNotification('⚠️ Нет обычной ячейки для «Габарит+обычная»', 'warn');
            return;
        }
        const cell = base + '+г';
        setActiveAcceptCell(cell, { manual: true, mode: 'combined', silent: true });
        showNotification(`📦 Габарит+обычная → ${cell} (займёт ${base} и ${cell}, зафиксирована)`, 'ok');
    }

    function applyStorageBanner(cell) {
        const content = document.getElementById('content');
        if (!content) return false;
        const list = content.querySelector('.list');
        if (!list) return false;

        content.querySelectorAll('.js-storage-info').forEach(el => el.remove());
        if (!cell) return true;

        const banner = document.createElement('div');
        banner.className = 'info js-storage-info';
        banner.style.margin = '15px';
        banner.innerHTML = `<b>Внимание!</b> Всем отмеченным заказам будет назначена ячейка: <b>${escHtml(cell)}</b>
            <input type="hidden" name="storage" value="${escHtml(cell)}" />`;
        list.parentNode.insertBefore(banner, list);
        return true;
    }

    function syncActiveCellFromNative() {
        if (syncingFromNative) return;
        const input = document.querySelector('#content .js-storage-info input[name="storage"]');
        if (!input) return;
        const cell = input.value;
        if (!cell || cell === activeAcceptCell) return;
        syncingFromNative = true;
        setActiveAcceptCell(cell, { skipBanner: true, silent: true });
        syncingFromNative = false;
    }

    function acceptShipment() {
        primeAcceptSound();
        const items = getCheckedItems();
        if (!items.length) {
            alert('Отметьте хотя бы одно место в списке заказов.');
            return;
        }

        const choice = chooseCellForItems(items);
        if (choice.mixed) {
            alert('Крупногабаритные и обычные заказы нельзя принять в одну ячейку. Примите их отдельно.');
            return;
        }
        if (choice.bulky) {
            if (!hasPinnedAcceptOverride() && !isBulkyCell(activeAcceptCell)) {
                setActiveAcceptCell(choice.cell, { silent: true, auto: true });
            }
        } else if (!manualAcceptCell && choice.cell && choice.cell !== activeAcceptCell) {
            setActiveAcceptCell(choice.cell, { silent: true, auto: true });
        }

        if (!activeAcceptCell) {
            openCellsModal(cell => {
                setActiveAcceptCell(cell, { manual: true });
                setTimeout(acceptShipment, 60);
            }, activeAcceptCell);
            return;
        }

        if (!applyStorageBanner(activeAcceptCell)) {
            showNotification('⚠️ Не найден список заказов на странице', 'err');
            return;
        }

        const btn = document.getElementById('button-download') || document.getElementById('button-submit');
        if (!btn) {
            showNotification('⚠️ Кнопка приёма не найдена на странице', 'err');
            return;
        }

        showNotification(`⏳ Принимаем ${items.length} шт. в ячейку ${activeAcceptCell}...`);
        btn.click();
    }

    // ---------- Фильтр списка ----------

    function getListElement() {
        return document.querySelector('#content ul.list') || document.querySelector('ul.list');
    }

    function hideNativeAcceptanceSearch() {
        // Верхний блок сканирования/поиска сайта
        document.querySelectorAll('#content .box-filter').forEach(box => {
            if (box.querySelector('#scan-input, input[name="barcode"]')) {
                box.classList.add('mp-native-hidden');
            }
        });

        // Поиск «Трекинг» в правой колонке — на приёме он тоже не нужен
        document.querySelectorAll('#column-right input[name="tracking"], #content input[name="tracking"]').forEach(input => {
            const box = input.closest('.box');
            if (box && box.querySelectorAll('input, button, a, select, textarea').length === 1) {
                box.classList.add('mp-native-hidden');
            } else {
                input.classList.add('mp-native-hidden');
            }
        });
    }

    // Передаём запрос в скрытое родное поле: сайт сам обработает
    // штрих-код, номер заказа или код полки.
    function speechCellLabel(cell) {
        const s = normalizeCellName(cell);
        if (!s) return '';
        const combined = parseCombinedCellName(s);
        if (combined) return `${combined.base} плюс габарит`;
        if (isGabCell(s)) {
            const gab = s.match(/^(\d+)г$/i);
            if (gab) return `${gab[1]} габарит`;
        }
        return s.replace(/^(\d+)\s*([а-яёa-z]+)$/i, '$1 $2');
    }

    function speakAcceptCell(cell) {
        const label = speechCellLabel(cell);
        return new Promise(resolve => {
            try {
                const synth = (PAGE && PAGE.speechSynthesis) ||
                    (typeof speechSynthesis !== 'undefined' ? speechSynthesis : null);
                const Utterance = (PAGE && PAGE.SpeechSynthesisUtterance) ||
                    (typeof SpeechSynthesisUtterance !== 'undefined' ? SpeechSynthesisUtterance : null);
                if (!label || !synth || !Utterance || typeof synth.speak !== 'function') {
                    resolve(false);
                    return;
                }
                const u = new Utterance(label);
                u.lang = 'ru-RU';
                u.rate = 1.08;
                u.pitch = 1;
                u.volume = 1;
                let done = false;
                let fallback = null;
                const finish = ok => {
                    if (done) return;
                    done = true;
                    if (fallback) clearTimeout(fallback);
                    resolve(ok);
                };
                u.onend = () => finish(true);
                u.onerror = () => finish(false);
                try {
                    if (synth.speaking || synth.pending) synth.cancel();
                } catch (e) { /* ignore */ }
                fallback = setTimeout(() => finish(true), 1200);
                synth.speak(u);
            } catch (e) {
                resolve(false);
            }
        });
    }

    function bindScannerInputTracker(input) {
        if (!input || input.__mpScanTracker) return;
        input.__mpScanTracker = true;
        input.__mpScanTimes = [];
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.keyCode === 13) {
                const times = input.__mpScanTimes || [];
                const val = String(input.value || '').trim();
                let scanned = false;
                if (times.length >= 4 && val.length >= 4) {
                    const span = times[times.length - 1] - times[0];
                    const avg = times.length > 1 ? span / (times.length - 1) : 9999;
                    scanned = span <= 1000 && avg <= 55;
                }
                input.__mpScanInfo = { scanned, query: val, chars: times.length, span: times.length > 1 ? times[times.length - 1] - times[0] : 0 };
                input.__mpScanTimes = [];
            } else if (e.key && e.key.length === 1) {
                const now = performance.now();
                const arr = input.__mpScanTimes || (input.__mpScanTimes = []);
                if (arr.length && now - arr[arr.length - 1] > 150) arr.length = 0;
                arr.push(now);
            } else if (e.key === 'Backspace' || e.key === 'Delete') {
                input.__mpScanTimes = [];
            }
        }, true);
    }

    function focusScannerSearch(force) {
        const s = document.getElementById('mp-list-search');
        if (!s) return false;
        const active = document.activeElement;
        if (!force && active && active !== s) {
            const allowed = active === document.body || active === document.documentElement ||
                active.id === 'scan-input' ||
                (active.closest && active.closest('.box-filter, .mp-native-hidden')) ||
                (active.classList && active.classList.contains('mp-native-hidden'));
            if (!allowed) return false;
        }
        try { s.focus({ preventScroll: true }); } catch (e) { try { s.focus(); } catch (e2) { /* ignore */ } }
        return document.activeElement === s;
    }

    function completeScannedRow(row, cb) {
        if (!row || !cb) return;
        const boxes = row
            ? Array.from(row.querySelectorAll('input[name^="parcels"], input[name^="packages"]')).filter(x => !x.disabled)
            : [cb];
        updateListCounter();
        updateSelectedItemsList();
        const rowItems = boxes.map(b => buildItemFromBarcode(scannerCheckboxBarcode(b))).filter(Boolean);
        const previousCell = activeAcceptCell;
        const choice = autoCellForBatch(rowItems, true);
        if (choice && choice.mixed) {
            showNotification('Крупногабаритные и обычные заказы принимаются отдельно', 'warn');
            return;
        }
        const cell = activeAcceptCell || '';
        const complete = boxes.length > 0 && boxes.every(b => b.checked);
        if (cell === previousCell) speakAcceptCell(cell);
        if (!complete || !cell) return;
        autoAcceptInFlight = true;
        showNotification(`✅ Заказ отсканирован полностью — принимаем в ячейку ${cell}`, 'ok');
        if (!row.isConnected || !activeAcceptCell) {
            autoAcceptInFlight = false;
            return;
        }
        focusScannerSearch(true);
        acceptShipment();
        if (scannerAcceptResetTimer) clearTimeout(scannerAcceptResetTimer);
        scannerAcceptResetTimer = setTimeout(() => {
            autoAcceptInFlight = false;
            scannerAcceptResetTimer = null;
        }, 5000);
    }

    function handleNativeScannedQuery(query) {
        if (!query || autoAcceptInFlight) return;
        const cb = findScannerCheckbox(query);
        if (!cb || !cb.checked) return;
        const row = cb.closest('li');
        if (row) {
            try { row.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { /* ignore */ }
        }
        completeScannedRow(row, cb);
    }

    function scannerCheckboxBarcode(cb) {
        return String(cb.getAttribute('data-barcode') || cb.getAttribute('barcode') || cb.value || '').trim();
    }

    function scannerCheckboxParcelNumber(cb) {
        return String(cb.getAttribute('data-parcel-number') || cb.getAttribute('parcel-number') || '').trim();
    }

    function findScannerCheckbox(query) {
        const q = String(query || '').trim().toLowerCase();
        if (!q) return null;
        const boxes = Array.from(document.querySelectorAll(
            '#content ul.list input[name^="parcels"], #content ul.list input[name^="packages"]'
        )).filter(cb => !cb.disabled);
        let cb = boxes.find(x => scannerCheckboxBarcode(x).toLowerCase() === q);
        if (!cb) cb = boxes.find(x => scannerCheckboxParcelNumber(x).toLowerCase() === q);
        if (!cb) cb = boxes.find(x => {
            const b = scannerCheckboxBarcode(x).toLowerCase();
            const n = scannerCheckboxParcelNumber(x).toLowerCase();
            return (b && b.includes(q)) || (n && n.includes(q));
        });
        return cb || null;
    }

    function handleScannerShipmentQuery(query, input, mode) {
        const clearAndFocus = () => {
            if (!input) return;
            input.value = '';
            applyListFilter(mode);
            input.focus({ preventScroll: true });
        };
        if (autoAcceptInFlight) {
            showNotification('⏳ Принимаем заказ, подождите…', 'warn');
            clearAndFocus();
            return true;
        }
        const cb = findScannerCheckbox(query);
        if (!cb) return false;
        if (cb.checked) {
            showNotification('⚠️ Место с таким штрихкодом уже отмечено ранее', 'warn');
            clearAndFocus();
            return true;
        }

        const row = cb.closest('li');
        const boxes = row
            ? Array.from(row.querySelectorAll('input[name^="parcels"], input[name^="packages"]')).filter(x => !x.disabled)
            : [cb];

        scannerSelecting = true;
        try {
            cb.checked = true;
            cb.dispatchEvent(new Event('change', { bubbles: true }));
        } finally {
            scannerSelecting = false;
        }

        if (row) {
            try { row.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { /* ignore */ }
        }
        clearAndFocus();
        completeScannedRow(row, cb);
        return true;
    }

    function forwardToNativeScan(query) {
        const scan = document.getElementById('scan-input') || document.querySelector('input[name="barcode"].search');
        if (!scan) return false;
        scan.value = query;
        scan.dispatchEvent(new Event('input', { bubbles: true }));
        const opts = { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true };
        scan.dispatchEvent(new KeyboardEvent('keydown', opts));
        scan.dispatchEvent(new KeyboardEvent('keypress', opts));
        scan.dispatchEvent(new KeyboardEvent('keyup', opts));
        return true;
    }

    function ensureListToolbar(mode) {
        if (document.getElementById('mp-list-toolbar')) return true;
        const list = getListElement();
        if (!list) return false;

        const bar = document.createElement('div');
        bar.id = 'mp-list-toolbar';
        bar.dataset.mode = mode;
        bar.innerHTML = `
            <div class="mp-list-search-row">
                <input id="mp-list-search" type="text" autocomplete="off" placeholder="🔍 Поиск: получатель, телефон, номер заказа, штрих-код…" />
            </div>
            <div class="mp-list-tools">
                <span id="mp-list-counter"></span>
                ${mode === 'shipment' ? `
                    <button type="button" class="mp-list-btn" id="mp-list-select">☑ Отметить найденные</button>
                    <button type="button" class="mp-list-btn gray" id="mp-list-clear">☐ Снять всё</button>
                ` : ''}
            </div>`;
        list.parentNode.insertBefore(bar, list);

        const search = bar.querySelector('#mp-list-search');
        bindScannerInputTracker(search);
        search.addEventListener('input', () => applyListFilter(mode));
        search.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                search.value = '';
                applyListFilter(mode);
                search.focus({ preventScroll: true });
            }
            if (e.key === 'Enter') {
                e.preventDefault();
                handleListSearchEnter(mode);
            }
        });

        if (mode === 'shipment') {
            bar.querySelector('#mp-list-select').onclick = selectVisibleRows;
            bar.querySelector('#mp-list-clear').onclick = clearAllRows;
        }

        list.addEventListener('change', (e) => {
            if (e.target && e.target.matches && e.target.matches('input[type="checkbox"]')) updateListCounter();
        });

        applyListFilter(mode);

        // Родное поле сканирования скрыто — сразу активируем наше поле,
        // чтобы сканер работал с первой секунды и после перерисовок сайта.
        focusScannerSearch(true);
        [0, 60, 180, 400, 800, 1400, 2200, 3200].forEach(ms => {
            setTimeout(() => focusScannerSearch(false), ms);
        });

        return true;
    }

    function getListRows() {
        const list = getListElement();
        if (!list) return [];
        return Array.from(list.children).filter(el => {
            if (el.tagName !== 'LI') return false;
            return !!el.querySelector('input[name^="parcels"], input[name^="packages"], input[name="storage[]"]');
        });
    }

    function getMarketplaceLists() {
        if (getRoute() === 'report/viewed') {
            return Array.from(document.querySelectorAll('#content ul.list'));
        }
        const list = getListElement();
        return list ? [list] : [];
    }

    function getMarketplaceRows() {
        const rows = [];
        getMarketplaceLists().forEach(list => {
            Array.from(list.children).forEach(el => {
                if (el.tagName !== 'LI') return;
                if (el.classList.contains('mp-issue-group') || el.classList.contains('center')) return;
                const hasInput = !!el.querySelector('input[name^="parcels"], input[name^="packages"], input[name="storage[]"], input[name^="selected"]');
                const hasButtons = !!el.querySelector('.buttons');
                const text = String(el.innerText || el.textContent || '');
                if (hasInput || hasButtons || /(номер поставщика|отправитель|получатель|поставщик|заказ)\s*:/i.test(text)) rows.push(el);
            });
        });
        return rows;
    }

    function boldRowValues(li) {
        const amountLabels = ['сумма к оплате', 'сумма оплаты'];
        const strongLabels = ['получатель', 'фио'];
        li.querySelectorAll('div').forEach(div => {
            if (div.querySelector('.mp-strong-value')) return;
            const label = div.firstElementChild;
            if (!label || label.tagName !== 'B') return;

            const labelText = String(label.textContent || '').replace(/:/g, '').trim().toLowerCase();
            const isAmount = amountLabels.some(text => labelText.indexOf(text) === 0);
            const isStrong = strongLabels.some(text => labelText.indexOf(text) === 0);
            if (!isAmount && !isStrong) return;

            let hasValue = false;
            for (let node = label.nextSibling; node; node = node.nextSibling) {
                if (String(node.textContent || '').trim()) {
                    hasValue = true;
                    break;
                }
            }
            if (!hasValue) return;

            const strong = document.createElement('b');
            strong.className = isAmount ? 'mp-strong-value mp-amount-value' : 'mp-strong-value';
            while (label.nextSibling) strong.appendChild(label.nextSibling);
            label.after(strong);
        });
    }

    const MP_ROW_BADGES = {
        'ВБ': { key: 'wb', label: 'WB', title: 'Wildberries' },
        'O-н': { key: 'ozon', label: 'OZ', title: 'Ozon' },
        'ЯМ': { key: 'yandex', label: 'ЯМ', title: 'Яндекс Маркет' },
        'Авито': { key: 'avito', label: 'A', title: 'Авито' },
        'ЗЯ': { key: 'goldapple', label: 'ЗЯ', title: 'Золотое яблоко' },
        'Али': { key: 'aliexpress', label: 'Ali', title: 'AliExpress' },
        'КГ': { key: 'kg', label: 'КГ', title: 'Крупногабарит' },
        'Другое': { key: 'other', label: 'МП', title: 'Маркетплейс не определён' }
    };

    function enhanceMarketplaceRows() {
        getMarketplaceRows().forEach(li => {
            const parsed = parseItemLines(li);
            const meta = MP_ROW_BADGES[parsed.marketplace] || MP_ROW_BADGES['Другое'];
            const existingBadge = li.querySelector('.mp-mp-badge');
            boldRowValues(li);

            if (li.dataset.mpMarketplace === meta.key && existingBadge && existingBadge.dataset.mp === meta.key) {
                return;
            }

            Object.keys(MP_ROW_BADGES).forEach(code => {
                li.classList.remove('mp-mp-' + MP_ROW_BADGES[code].key);
            });
            li.classList.add('mp-mp-row', 'mp-mp-' + meta.key);
            li.dataset.mpMarketplace = meta.key;

            let host = li.querySelector(':scope > .image') || li.querySelector('.image');
            if (!host) {
                host = document.createElement('div');
                host.className = 'image';
                li.insertBefore(host, li.firstChild);
            }

            let badge = host.querySelector('.mp-mp-badge');
            if (!badge) {
                badge = document.createElement('div');
                host.appendChild(badge);
            }
            badge.className = 'mp-mp-badge mp-mp-badge-' + meta.key;
            badge.dataset.mp = meta.key;
            badge.dataset.label = meta.label;
            badge.textContent = '';
            badge.title = parsed.sender && parsed.sender !== meta.title
                ? `${meta.title}: ${parsed.sender}`
                : meta.title;
            badge.setAttribute('role', 'img');
            badge.setAttribute('aria-label', meta.title);
        });
    }

    function rowMatches(li, tokens) {
        if (!tokens.length) return true;
        const text = normText(li.innerText);
        const digits = digitsOnly(li.innerText);
        return tokens.every(tok => {
            if (text.indexOf(tok) !== -1) return true;
            const d = digitsOnly(tok);
            return d.length >= 3 && digits.indexOf(d) !== -1;
        });
    }

    function clearListFilter() {
        const bar = document.getElementById('mp-list-toolbar');
        if (!bar) return;
        const input = bar.querySelector('#mp-list-search');
        if (input && input.value) {
            input.value = '';
            applyListFilter(bar.dataset.mode || acceptMode || 'shipment');
        }
    }

    function applyListFilter(mode) {
        const bar = document.getElementById('mp-list-toolbar');
        if (!bar) return;
        const input = bar.querySelector('#mp-list-search');
        const tokens = normText(input ? input.value : '').split(/\s+/).filter(Boolean);
        getListRows().forEach(li => {
            li.classList.toggle('mp-row-filtered', !rowMatches(li, tokens));
        });
        updateListCounter();
    }

    function updateListCounter() {
        const bar = document.getElementById('mp-list-toolbar');
        if (!bar) return;
        const counter = bar.querySelector('#mp-list-counter');
        if (!counter) return;
        const rows = getListRows();
        const visible = rows.filter(li => !li.classList.contains('mp-row-filtered')).length;
        const checked = document.querySelectorAll('#content input[name^="parcels"]:checked, #content input[name^="packages"]:checked').length;
        const filledCells = Array.from(document.querySelectorAll('#content input[name="storage[]"]'))
            .filter(input => String(input.value || '').trim() !== '').length;
        const text = bar.dataset.mode === 'storage'
            ? `Показано ${visible} из ${rows.length} · заполнено ячеек: ${filledCells}`
            : `Показано ${visible} из ${rows.length} · отмечено мест: ${checked}`;
        // Не переписываем текст без изменения: иначе MutationObserver на #content
        // будет вызывать сам себя бесконечно.
        if (counter.textContent !== text) counter.textContent = text;
    }

    let bulkSelecting = false;

    function selectVisibleRows() {
        bulkSelecting = true;
        try {
            getListRows().forEach(li => {
                if (li.classList.contains('mp-row-filtered')) return;
                li.querySelectorAll('input[name^="parcels"], input[name^="packages"]').forEach(cb => {
                    if (!cb.checked && !cb.disabled) {
                        cb.checked = true;
                        cb.dispatchEvent(new Event('change', { bubbles: true }));
                    }
                });
            });
        } finally {
            bulkSelecting = false;
        }
        updateListCounter();
        updateSelectedItemsList();
        showNotification('☑ Отмечены все места в найденных заказах', 'ok');
    }

    function clearAllRows() {
        document.querySelectorAll('#content input[name^="parcels"]:checked, #content input[name^="packages"]:checked').forEach(cb => {
            cb.checked = false;
            cb.dispatchEvent(new Event('change', { bubbles: true }));
        });
        updateListCounter();
        updateSelectedItemsList();
    }

    function handleListSearchEnter(mode) {
        const bar = document.getElementById('mp-list-toolbar');
        if (!bar) return;
        const input = bar.querySelector('#mp-list-search');
        const query = (input.value || '').trim();
        const scanInfo = input.__mpScanInfo || null;
        input.__mpScanInfo = null;
        if (!query) return;
        if (mode === 'shipment' && scanInfo && scanInfo.scanned) {
            if (handleScannerShipmentQuery(query, input, mode)) return;
        }
        const tokens = normText(query).split(/\s+/).filter(Boolean);
        const row = getListRows().find(li => rowMatches(li, tokens));
        if (!row) {
            // Нет в текущем списке — отдаём запрос скрытому родному полю:
            // оно умеет искать заказ в базе и распознавать код полки.
            if (forwardToNativeScan(query)) {
                input.value = '';
                applyListFilter(mode);
                input.focus({ preventScroll: true });
                showNotification(`🔎 Запрос передан на сайт: ${query}`, 'ok');
            } else {
                showNotification(`⚠️ Заказ «${query}» не найден`, 'warn');
            }
            return;
        }

        if (mode === 'shipment') {
            row.scrollIntoView({ behavior: 'smooth', block: 'center' });
            row.querySelectorAll('input[name^="parcels"], input[name^="packages"]').forEach(cb => {
                if (!cb.checked && !cb.disabled) {
                    cb.checked = true;
                    cb.dispatchEvent(new Event('change', { bubbles: true }));
                }
            });
            updateSelectedItemsList();
            showNotification('☑ Место отмечено', 'ok');
        } else {
            const storageInput = row.querySelector('input[name="storage[]"]');
            if (storageInput) {
                row.scrollIntoView({ behavior: 'smooth', block: 'center' });
                storageInput.focus({ preventScroll: true });
                suggestForStorageInput(storageInput);
            }
        }

        if (mode === 'shipment') {
            input.value = '';
            applyListFilter(mode);
            input.focus({ preventScroll: true });
        }
    }

    // ---------- Адресное хранение: кнопки в строках ----------

    function updateStorageRowButtons() {
        document.querySelectorAll('.mp-row-cell-btn').forEach(btn => {
            if (btn.classList.contains('mp-done')) return;
            if (!activeAcceptCell) {
                btn.disabled = false;
                btn.textContent = '→';
                btn.title = 'Выбрать ячейку и назначить';
                return;
            }
            btn.disabled = false;
            btn.textContent = '→ ' + activeAcceptCell;
            btn.title = 'Назначить ячейку ' + activeAcceptCell;
        });
    }

    function markStorageRowDone(barcode, cell) {
        const inputs = Array.from(document.querySelectorAll('input[name="storage[]"]'));
        const input = inputs.find(el => (el.getAttribute('data-barcode') || '') === barcode);
        if (!input) return;
        const btn = input.parentElement ? input.parentElement.querySelector('.mp-row-cell-btn') : null;
        if (btn) {
            btn.classList.add('mp-done');
            btn.textContent = '✓ ' + cell;
            btn.disabled = false;
            btn.title = 'Ячейка ' + cell + ' назначена';
        }
    }

    function enhanceStorageRows() {
        if (acceptMode !== 'storage') return;
        document.querySelectorAll('input[name="storage[]"]').forEach(input => {
            if (input.dataset.mpEnhanced === '1') return;
            input.dataset.mpEnhanced = '1';

            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'mp-row-cell-btn';
            btn.textContent = activeAcceptCell ? '→ ' + activeAcceptCell : '→';
            btn.disabled = false;
            btn.title = activeAcceptCell ? 'Назначить ячейку ' + activeAcceptCell : 'Выбрать ячейку и назначить';

            input.insertAdjacentElement('afterend', btn);

            btn.addEventListener('click', () => {
                if (!activeAcceptCell) {
                    openCellsModal(cell => {
                        setActiveAcceptCell(cell, { manual: true });
                        assignStorage(input, btn);
                    }, activeAcceptCell);
                    return;
                }
                assignStorage(input, btn);
            });
        });
    }

    function assignStorage(input, btn) {
        const cell = activeAcceptCell;
        if (!cell || !input) return;

        input.value = cell;
        const oldText = btn.textContent;
        btn.disabled = true;
        btn.textContent = '…';

        try {
            if (typeof PAGE.setStorage === 'function') {
                PAGE.setStorage(input);
            } else {
                input.dispatchEvent(new KeyboardEvent('keyup', {
                    key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true
                }));
            }
        } catch (e) {
            console.error('[MP] setStorage', e);
            showNotification('⚠️ Не удалось назначить ячейку', 'err');
        }

        setTimeout(() => {
            if (!btn.classList.contains('mp-done')) {
                btn.disabled = false;
                btn.textContent = oldText;
            }
        }, 1500);
    }

    // Подсказка для строки адресного хранения: свой заказ / заказ того же человека
    function suggestForStorageInput(input) {
        if (!input || input.tagName !== 'INPUT') return;
        const li = input.closest('li');
        if (!li) return;

        const barcode = input.getAttribute('data-barcode') || '';
        const parsed = parseItemLines(li);
        const item = Object.assign({ barcode }, parsed, { marketplace: parsed.marketplace || 'Другое' });

        const history = GM.get('mp_item_history', {});
        const existing = barcode ? history[barcode] : null;
        const cell = pickCellForItem(item);

        if (cell) {
            if (!input.value) input.value = cell;
            if (cell !== activeAcceptCell) setActiveAcceptCell(cell, { silent: true, auto: true });
        }

        if (existing && !isItemIssued(existing) && existing.cell) {
            showNotification(`⚠️ Этот заказ уже лежит в ячейке ${normalizeCellName(existing.cell)}`, 'warn');
        } else if (isBulkyItem(item) && cell) {
            showNotification(`📦 Крупногабарит → ячейка ${cell}`, 'ok');
        } else if (cell && getRecipientCell(item) === cell) {
            showNotification(`⚠️ У получателя уже есть заказ в ячейке ${cell}. Ячейка подставлена`, 'warn');
        }
    }

    function initAcceptanceModule(mode) {
        if (!moduleSettings.acceptance) return;
        try {
            if (PAGE.__MP_ACCEPT_INIT__) return;
            PAGE.__MP_ACCEPT_INIT__ = true;
        } catch (e) { /* игнорируем */ }
        ensureStyles();
        installNetworkHooks();
        ensureAcceptPanel(mode);
        hideNativeAcceptanceSearch();

        // Сайт при сканировании ставит галочку без события change —
        // поэтому список выбранных обновляем ещё и по таймеру.
        setInterval(updateSelectedItemsList, 1000);

        if (mode === 'storage' || mode === 'shipment') {
            const keepPinned = mode === 'shipment' && hasPinnedAcceptOverride() && activeAcceptCell;
            if (keepPinned) {
                updateAcceptPanel();
                applyStorageBanner(activeAcceptCell);
            } else {
                if (hasPinnedAcceptOverride()) {
                    setActiveAcceptCell(null, { silent: true, noSpeech: true });
                }
                const nearest = findNearestFreeCell();
                if (nearest) {
                    const busy = getCellCount(nearest) > 0;
                    setActiveAcceptCell(nearest, { silent: true, auto: true, noSpeech: true });
                    showNotification(
                        busy ? `⚠️ Свободных ячеек нет. Выбрана ${nearest} (меньше всего мест)` : `📍 Ближайшая свободная ячейка: ${nearest}`,
                        busy ? 'warn' : 'ok'
                    );
                }
            }
        }
        if (mode === 'shipment' && activeAcceptCell) {
            setTimeout(() => {
                if (acceptMode === 'shipment' && activeAcceptCell) speakAcceptCell(activeAcceptCell);
            }, 60);
        }
        if (!document.__mpScanFocusRedirect) {
            document.__mpScanFocusRedirect = true;
            document.addEventListener('focusin', (e) => {
                const t = e.target;
                if (!t || t.id !== 'scan-input') return;
                const s = document.getElementById('mp-list-search');
                if (!s) return;
                try { s.focus({ preventScroll: true }); } catch (err) { /* ignore */ }
            }, true);
        }

        if (mode === 'shipment') {
            const st = document.createElement('style');
            st.id = 'mp-hide-native-accept';
            st.textContent = '#button-download, #button-submit { display: none !important; }';
            document.head.appendChild(st);
        }

        if (mode === 'storage') {
            try {
                if (typeof PAGE.searchByBarcode === 'function' && !PAGE.__mpSearchWrapped) {
                    const origSearch = PAGE.searchByBarcode;
                    PAGE.searchByBarcode = function () {
                        clearListFilter();
                        const scan = document.getElementById('scan-input');
                        const q = scan ? String(scan.value || '').trim() : '';
                        const result = origSearch.apply(this, arguments);

                        // Сайт фокусирует поле ячейки — подсказываем ячейку
                        setTimeout(() => {
                            let input = null;
                            if (q) {
                                input = Array.from(document.querySelectorAll('input[name="storage[]"]')).find(i => {
                                    const b = i.getAttribute('data-barcode') || '';
                                    const n = i.getAttribute('data-parcel_number') || '';
                                    return b === q || (n && n.indexOf(q) !== -1);
                                });
                            }
                            if (!input) {
                                const a = document.activeElement;
                                if (a && a.matches && a.matches('input[name="storage[]"]')) input = a;
                            }
                            if (input) suggestForStorageInput(input);
                        }, 60);

                        return result;
                    };
                    PAGE.__mpSearchWrapped = true;
                }
            } catch (e) { /* сайт может запретить переопределение */ }
        }

        const tryInit = () => {
            hideNativeAcceptanceSearch();
            const ok = ensureListToolbar(mode);
            focusScannerSearch(false);
            enhanceMarketplaceRows();
            if (mode === 'storage') enhanceStorageRows();
            syncActiveCellFromNative();

            // Скан не должен теряться в отфильтрованном списке
            const scan = document.getElementById('scan-input') || document.querySelector('input[name="barcode"].search');
            if (scan && !scan.__mpFilterHook) {
                scan.__mpFilterHook = true;
                scan.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter' || e.keyCode === 13) clearListFilter();
                }, true);
            }
            if (scan && !scan.__mpNativeScanHook) {
                scan.__mpNativeScanHook = true;
                bindScannerInputTracker(scan);
                scan.addEventListener('keydown', (e) => {
                    if (e.key !== 'Enter' && e.keyCode !== 13) return;
                    const info = scan.__mpScanInfo;
                    scan.__mpScanInfo = null;
                    if (!info || !info.scanned) return;
                    const scanQuery = info.query || '';
                    setTimeout(() => {
                        handleNativeScannedQuery(scanQuery);
                        focusScannerSearch(false);
                    }, 0);
                }, false);
            }
            return ok;
        };

        tryInit();
        let tries = 0;
        const timer = setInterval(() => {
            tryInit();
            if (++tries > 60) clearInterval(timer);
        }, 500);

        const content = document.getElementById('content');
        if (content && !content.__mpObserver) {
            content.__mpObserver = new MutationObserver(() => {
                if (!document.getElementById('mp-list-toolbar')) {
                    ensureListToolbar(mode);
                } else {
                    const search = document.getElementById('mp-list-search');
                    if (search && search.value) applyListFilter(mode);
                }
                enhanceMarketplaceRows();
                if (mode === 'storage') enhanceStorageRows();
                syncActiveCellFromNative();
                hideNativeAcceptanceSearch();
                updateListCounter();
            });
            content.__mpObserver.observe(content, { childList: true, subtree: true });
        }

        // Подсказка по получателю: если у человека уже лежит заказ,
        // подставляем его ячейку.
        document.addEventListener('change', (e) => {
            const cb = e.target;
            if (!cb || !cb.matches || !cb.matches('#content input[name^="parcels"]')) return;
            if (bulkSelecting || scannerSelecting) return;
            updateSelectedItemsList();
            if (!cb.checked) return;

            // Сайт принимает только все места заказа — отмечаем их разом
            const row = cb.closest('li');
            if (row) {
                row.querySelectorAll('input[name^="parcels"], input[name^="packages"]').forEach(other => {
                    if (!other.checked && !other.disabled) other.checked = true;
                });
                updateSelectedItemsList();
            }

            const barcode = cb.value || cb.getAttribute('data-barcode') || '';
            if (!barcode) return;

            autoCellForBatch(getCheckedItems(), false);
        });

        if (mode === 'storage') {
            const onStorageInput = (e) => {
                const input = e.target;
                if (!input || !input.matches || !input.matches('input[name="storage[]"]')) return;
                suggestForStorageInput(input);
            };
            document.addEventListener('focusin', onStorageInput);
            document.addEventListener('focus', onStorageInput, true);
            document.addEventListener('click', onStorageInput);
        }
    }

    // ============================================================
    // 13. МОДУЛЬ ВЫДАЧИ: ПАНЕЛЬ ЗАКАЗА
    // ============================================================

    let orderPanel = null;
    let orderExecuteBusy = false;
    let orderDone = false;
    let lastPaymentMethod = 'cash';
    let orderStatusTimer = null;

    function getOrderHeading() {
        return document.querySelector('h2.box-heading');
    }

    function getOrderHeadingText() {
        const h = getOrderHeading();
        return h ? (h.innerText || '') : '';
    }

    function getOrderNum() {
        return normalizeOrderNum(getOrderHeadingText().replace(/Выдача заказа PVZ ДонКлик/gi, ''));
    }

    function getOrderRecipient() {
        const content = document.getElementById('content');
        const text = content ? (content.innerText || '') : '';
        const name = (text.match(/Получатель:\s*([^;\n]+)/) || [])[1] || '';
        const phone = (text.match(/Телефон:\s*([+\d\s()\-]+)/) || [])[1] || '';
        return { name: name.trim(), phone: phone.trim() };
    }

    function updateRecipientNote() {
        const note = document.getElementById('mp-op-recipient-note');
        if (!note) return;
        const r = getOrderRecipient();
        if (!r.name && !r.phone) {
            note.classList.add('mp-hidden');
            note.innerHTML = '';
            return;
        }

        const currentBarcodes = new Set();
        document.querySelectorAll('#form input[name^="packages"], #form input[name^="parcels"]').forEach(cb => {
            const b = cb.value || cb.getAttribute('data-barcode') || '';
            if (b) currentBarcodes.add(b);
        });

        const fake = { barcode: '__current_order__', info: `Получатель: ${r.name}<br>Телефон: ${r.phone}` };
        const others = findOtherItemsForRecipient(fake, fake.barcode)
            .filter(it => !currentBarcodes.has(it.barcode));

        if (!others.length) {
            note.classList.add('mp-hidden');
            note.innerHTML = '';
            return;
        }

        const cells = others.slice(0, 4).map(it => `<b>${escHtml(normalizeCellName(it.cell))}</b>`).join(', ');
        const more = others.length > 4 ? ` и ещё ${others.length - 4}` : '';
        note.innerHTML = `⚠️ У этого получателя уже есть заказ на хранении: ячейка ${cells}${more}.`;
        note.classList.remove('mp-hidden');
    }

    function getHeaderData() {
        const headingText = getOrderHeadingText();
        let nz = headingText.replace(/Выдача заказа PVZ ДонКлик/gi, '').trim();
        nz = nz.replace(/\s*товаров\s*$/i, '').trim();

        let kf = 0;
        let m = headingText.match(/№\s*[\d\-]+\s*-\s*(\d+)\s*товаров/i);
        if (m) {
            kf = parseInt(m[1], 10) || 0;
        } else {
            m = headingText.match(/\|\s*(\d+)\s*т\s*$/i);
            if (m) {
                kf = parseInt(m[1], 10) || 0;
            } else {
                const parts = headingText.split('-');
                if (parts.length > 1) {
                    const last = parts[parts.length - 1].replace(/товаров/gi, '').replace(/т/gi, '').trim();
                    kf = parseInt(last, 10) || 1;
                } else {
                    kf = 1;
                }
            }
        }
        if (!kf || kf < 1) kf = 1;
        return { nz, kf };
    }

    function getNativeOrderPageText() {
        const content = document.getElementById('content');
        if (!content) return '';
        if (!document.getElementById('mp-order-panel') && !document.getElementById('mp-cart-ui')) {
            return content.textContent || '';
        }
        const clone = content.cloneNode(true);
        clone.querySelectorAll('#mp-order-panel, #mp-cart-ui, #mp-ny-banner, .mp-toast, #mp-today-stats').forEach(el => el.remove());
        return clone.textContent || '';
    }

    function getOrderMarketplace() {
        const form = document.querySelector('#form');
        if (form) {
            const selectors = [
                'input[name="sender"]', 'select[name="sender"]',
                'input[name="marketplace"]', 'select[name="marketplace"]',
                'input[name="shop"]', 'select[name="shop"]',
                'input[name="sender_name"]', 'select[name="sender_name"]'
            ];
            for (const selector of selectors) {
                const fields = form.querySelectorAll(selector);
                for (const field of fields) {
                    const selected = field.options && field.selectedOptions && field.selectedOptions[0];
                    const raw = field.value || (selected ? selected.textContent : '');
                    const mp = detectMarketplace(raw);
                    if (mp !== 'Другое') return mp;
                }
            }
            const orderBox = form.closest('.box');
            const rawText = ((orderBox && orderBox.textContent) || '') + '\n' + (form.textContent || '');
            const mp = detectMarketplace(rawText);
            if (mp !== 'Другое') return mp;
        }
        const hd = getHeaderData();
        const rec = getOrderRecipient();
        const historyInfo = getHistoryMarketplace(hd.nz, rec && rec.name);
        if (historyInfo && historyInfo.marketplace && historyInfo.marketplace !== 'Другое') {
            return historyInfo.marketplace;
        }
        return detectMarketplace(getNativeOrderPageText());
    }

    function getMpShortText() {
        return getOrderMarketplace();
    }

    function getKgWeight() {
        const text = getOrderHeadingText();
        const m = text.match(/(\d+(?:[.,]\d+)?)\s*(?:кг|kg)(?![а-яa-z])/i);
        return m ? toNumber(m[1]) : 0;
    }

    function calcEmployeeAmount(baseSum) {
        const base = Number(baseSum) || 0;
        const kg = getKgWeight();
        if (!kg) return Math.ceil(base / 2);
        const weightCost = Math.round(kg * KG_PRICE_PER_KG * 100) / 100;
        const delivery = Math.max(0, base - weightCost);
        return Math.min(base, weightCost + Math.ceil(delivery / 2));
    }

    function getBaseSum() {
        const amount = document.querySelector('#form input[name="amount"], input[name="amount"]');
        if (amount) {
            const v = toNumber(amount.value);
            if (v > 0) return v;
        }
        const total = document.querySelector('#form input[name="total"], input[name="total"]');
        return total ? toNumber(total.value) : 0;
    }

    function getWb5RefusalError(baseSum, marketplace) {
        if (marketplace !== 'ВБ') return 'Модуль «Отказ 5% ВБ» доступен только для заказов Wildberries.';
        if ((Number(baseSum) || 0) < 250) return 'Стоимость заказа до отказа должна быть не меньше 250 ₽.';
        return '';
    }

    function calcWb5Refusal(baseSum, refusedSum, isEmployee) {
        const A = Number(baseSum) || 0;
        const B = Number(refusedSum) || 0;
        const C = Math.round((A * 20 - B) * 100) / 100;
        const D = Math.ceil((C >= 5000 ? C / 20 : C / 10) - 1e-9);
        const E = Math.ceil(D / 2);
        return { A, B, C, D, E, taken: isEmployee ? E : D };
    }

    function buildWb5RefusalComment({ nz, kf, count, mp, baseSum, refusedSum, isEmployee }) {
        const kv = Math.max(0, kf - count);
        if (kf <= count) {
            return `${nz} товаров ${mp} выдано 0 из ${kf}, взято 0р, полный отказ на месте`;
        }
        const { taken } = calcWb5Refusal(baseSum, refusedSum, isEmployee);
        return `${nz} товаров ${mp} выдано ${kv} из ${kf}, взято ${taken}р, частичный отказ на месте${isEmployee ? ' (сотрудник)' : ''}`;
    }

    function getPaymentMethod() {
        const checked = document.querySelector('#form input[name="payment_method"]:checked, input[name="payment_method"]:checked');
        return checked ? checked.value : '';
    }

    function setInputValue(el, value) {
        if (!el) return;
        el.value = value;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
    }

    let cashFillTimer = null;

    // Сайт перерисовывает блок оплаты при смене способа — заполняем сумму
    // не один раз, а короткое время после перерисовки.
    function scheduleCashFill(amount) {
        if (!(amount > 0)) return;
        if (cashFillTimer) clearInterval(cashFillTimer);
        const until = Date.now() + 1600;
        const apply = () => {
            const input = document.querySelector('#form input[name="total_amount"], input[name="total_amount"]');
            if (input && !input.readOnly && (!input.value || toNumber(input.value) < amount)) {
                setInputValue(input, amount.toFixed(2));
            }
        };
        apply();
        cashFillTimer = setInterval(() => {
            apply();
            if (Date.now() > until) {
                clearInterval(cashFillTimer);
                cashFillTimer = null;
            }
        }, 100);
    }

    function selectPaymentMethod(type) {
        const radio = document.querySelector(`#form input[name="payment_method"][value="${type}"], input[name="payment_method"][value="${type}"]`);
        if (!radio) {
            showNotification(`⚠️ Способ оплаты «${PAY_LABELS[type] || type}» недоступен`, 'warn');
            return;
        }
        if (!radio.checked) radio.click();
        lastPaymentMethod = type;

        if (type === 'cash') {
            scheduleCashFill(getBaseSum());
        }

        updateOrderStatus();
        updateCashButtons();
        refreshPackagesSection();
    }

    function safeInfoHtml(info) {
        return String(info || '')
            .replace(/<br\s*\/?>/gi, '\n')
            .split('\n')
            .map(line => {
                const m = line.match(/^(\s*(?:Сумма к оплате|Сумма оплаты|Стоимость)\s*:)([\s\S]*)$/i);
                if (m && m[2].trim()) {
                    return escHtml(m[1]) + ' <b class="mp-amount-value">' + escHtml(m[2].trim()) + '</b>';
                }
                return escHtml(line);
            })
            .join('<br>');
    }

    function setCommentValue(text) {
        const value = String(text || '');
        const input = document.querySelector('#form input[name="comment"], #form textarea[name="comment"]') ||
            document.querySelector('input[name="comment"], textarea[name="comment"]');
        if (input) {
            setInputValue(input, value);
            // Дублируем в поле нашего окна
            const panelComment = document.getElementById('mp-op-comment');
            if (panelComment && panelComment.value !== value) panelComment.value = value;
            // Фокус не переводим: оператор часто сразу сканирует следующий заказ,
            // а ввод сканера не должен попадать в комментарий.
        } else {
            showNotification('⚠️ Поле «Комментарий» не найдено', 'err');
            return;
        }

        showNotification('📝 Комментарий подставлен', 'ok');
        updateOrderStatus();
    }

    // ---------- Активная выдача ----------

    function getCurrentOrderCells() {
        const cells = [];
        const addCell = raw => {
            String(raw == null ? '' : raw).split(/\s*,\s*/).forEach(part => {
                const name = normalizeCellName(part);
                if (name && !cells.includes(name)) cells.push(name);
            });
        };
        const history = GM.get('mp_item_history', {});
        document.querySelectorAll('#form input[name^="packages"], #form input[name^="parcels"]').forEach(cb => {
            const barcode = cb.value || cb.getAttribute('data-barcode') || '';
            const item = barcode ? history[barcode] : null;
            if (item && item.cell) addCell(item.cell);
        });
        if (!cells.length) {
            const form = document.querySelector('#form');
            const text = form ? String(form.innerText || form.textContent || '') : '';
            const m = text.match(/Ячейка\s*:\s*([^\n\r<]+)/i);
            if (m) addCell(m[1]);
        }
        if (!cells.length) {
            const cellInput = document.querySelector('#form input[name="cell"], #form input[name="storage"], #form input[name="storage[]"]');
            if (cellInput && cellInput.value) addCell(cellInput.value);
        }
        return cells;
    }

    function updateOrderCellBanner() {
        const card = document.getElementById('mp-op-cell-big');
        const caption = document.getElementById('mp-op-cell-caption');
        if (!card) return;
        const valueEl = card.querySelector('b');
        const cells = getCurrentOrderCells();
        if (cells.length) {
            card.classList.remove('none');
            if (valueEl) valueEl.textContent = cells.join(', ');
            if (caption) caption.textContent = cells.length > 1 ? 'Заказ находится в нескольких ячейках' : 'Заказ находится в этой ячейке';
        } else {
            card.classList.add('none');
            if (valueEl) valueEl.textContent = '—';
            if (caption) caption.textContent = 'Данных о ячейке нет';
        }
    }

    function populateIssuanceSection() {
        const contentEl = document.getElementById('mp-op-issuance-content');
        updateOrderCellBanner();
        if (!contentEl) return;

        const history = GM.get('mp_item_history', {});
        const barcodes = [];
        document.querySelectorAll('#form input[name^="packages"], #form input[name^="parcels"]').forEach(cb => {
            const b = cb.value || cb.getAttribute('data-barcode') || '';
            if (b && !barcodes.includes(b)) barcodes.push(b);
        });

        const items = barcodes
            .map(b => history[b])
            .filter(it => it && !isItemIssued(it));

        if (!items.length) {
            contentEl.innerHTML = '<div class="mp-op-empty">Нет данных о ячейке. Заказ мог быть принят до установки скрипта.</div>';
            updateRecipientNote();
            return;
        }

        contentEl.innerHTML = items.map((item, idx) => `
            <div class="mp-op-item">
                <b>${idx + 1}. <code>${escHtml(item.barcode)}</code></b><br>
                <span class="mp-op-cell-value">Ячейка: ${escHtml(normalizeCellName(item.cell) || '—')}</span><br>
                <span class="mp-op-item-info">${safeInfoHtml(item.info)}</span>
            </div>`).join('');
        updateRecipientNote();
    }

    // ---------- Пакеты ----------

    function getPackagesQty() {
        const input = document.getElementById('mp-op-pack-qty');
        if (!input) return 0;
        const q = parseInt(input.value, 10);
        return q > 0 ? q : 0;
    }

    function refreshPackagesSection() {
        const infoEl = document.getElementById('mp-op-pack-info');
        if (!infoEl) return;

        const st = getPackagesState();
        const qty = getPackagesQty();
        const sum = Math.round(qty * st.price * 100) / 100;
        const noteEl = document.getElementById('mp-op-pack-note');
        const sumEl = document.getElementById('mp-op-pack-sum');

        infoEl.innerHTML = `На остатке: <b>${st.stock} шт.</b> · Цена: <b>${st.price}р</b>`;
        if (sumEl) sumEl.innerText = qty > 0 ? `${sum}р` : '';
        refreshChangeCalc(document.getElementById('mp-order-panel'));

        if (!noteEl) return;
        if (qty > st.stock) {
            noteEl.className = 'warn';
            noteEl.innerText = `⚠️ На остатке только ${st.stock} шт.`;
            return;
        }
        noteEl.className = '';
        if (qty > 0) {
            const orderSum = getBaseSum();
            const payLabel = PAY_LABELS[lastPaymentMethod] || lastPaymentMethod;
            noteEl.innerText = `Оплата: ${payLabel}. Запишется в кассу только после успешного проведения.` +
                (orderSum > 0 ? ` К оплате: заказ ${orderSum}р + пакеты ${sum}р = ${Math.round((orderSum + sum) * 100) / 100}р` : '');
        } else {
            noteEl.innerText = '';
        }
    }

    function wirePackagesSection() {
        const qtyInput = document.getElementById('mp-op-pack-qty');
        if (!qtyInput) return;
        const setQty = (v) => {
            qtyInput.value = Math.max(0, v);
            refreshPackagesSection();
        };
        const minus = document.getElementById('mp-op-pack-minus');
        const plus = document.getElementById('mp-op-pack-plus');
        if (minus) minus.onclick = () => setQty(getPackagesQty() - 1);
        if (plus) plus.onclick = () => setQty(getPackagesQty() + 1);
        qtyInput.oninput = refreshPackagesSection;
        refreshPackagesSection();
    }

    // ---------- Шаблоны ----------

    function wireTemplateButtons() {
        if (!orderPanel) return;
        orderPanel.querySelectorAll('.mp-op-btn[data-type]').forEach(btn => {
            const type = btn.getAttribute('data-type');

            if (type === 'refusal') {
                btn.onclick = () => {
                    const section = document.getElementById('mp-op-refusal-section');
                    if (!section) return;
                    section.classList.toggle('mp-hidden');
                    const yandex = document.getElementById('mp-op-yandex-section');
                    if (yandex) yandex.classList.add('mp-hidden');
                    const wb5 = document.getElementById('mp-op-wb5-section');
                    if (wb5) wb5.classList.add('mp-hidden');
                };
                return;
            }

            if (type === 'wb5') {
                btn.onclick = () => {
                    const section = document.getElementById('mp-op-wb5-section');
                    if (!section) return;
                    section.classList.toggle('mp-hidden');
                    const refusal = document.getElementById('mp-op-refusal-section');
                    if (refusal) refusal.classList.add('mp-hidden');
                    const yandex = document.getElementById('mp-op-yandex-section');
                    if (yandex) yandex.classList.add('mp-hidden');
                };
                return;
            }

            if (type === 'yandex') {
                btn.onclick = () => {
                    const section = document.getElementById('mp-op-yandex-section');
                    if (!section) return;
                    section.classList.toggle('mp-hidden');
                    const refusal = document.getElementById('mp-op-refusal-section');
                    if (refusal) refusal.classList.add('mp-hidden');
                    const wb5 = document.getElementById('mp-op-wb5-section');
                    if (wb5) wb5.classList.add('mp-hidden');
                };
                return;
            }

            btn.onclick = () => {
                const orderNum = getOrderNum();
                const base = getBaseSum();
                if (base <= 0) {
                    alert('Не удалось определить сумму заказа.');
                    return;
                }
                const sumEmployee = calcEmployeeAmount(base);
                const mp = getMpShortText();
                let comment = '';
                if (type === 'employee') {
                    comment = `${orderNum} товаров ${mp} выдано, взято ${sumEmployee}р, 5%, сотрудник`;
                } else if (type === 'flyer') {
                    comment = `${orderNum} товаров ${mp} выдано, взято 0р, флаер`;
                }
                if (comment) setCommentValue(comment);
            };
        });
    }

    // ---------- Отказы ----------

    function wireRefusalPanel() {
        const container = document.getElementById('mp-op-refusal-inputs');
        const closeBtn = document.getElementById('mp-op-refusal-close');
        if (!container) return;

        function updateRowButtons() {
            const rows = container.querySelectorAll('.mp-op-refusal-row');
            rows.forEach((row, index) => {
                const btn = row.querySelector('button');
                if (!btn) return;
                if (index === rows.length - 1) {
                    btn.className = 'mp-op-refusal-add-btn';
                    btn.innerText = '+';
                    btn.onclick = () => {
                        const newRow = document.createElement('div');
                        newRow.className = 'mp-op-refusal-row';
                        newRow.innerHTML = `<input type="number" placeholder="Сумма позиции" class="mp-op-refusal-val" />
                            <button class="mp-op-refusal-add-btn" type="button">+</button>`;
                        container.appendChild(newRow);
                        updateRowButtons();
                    };
                } else {
                    btn.className = 'mp-op-refusal-del-btn';
                    btn.innerText = '✖';
                    btn.onclick = () => {
                        row.remove();
                        updateRowButtons();
                    };
                }
            });
        }
        updateRowButtons();

        if (closeBtn) {
            closeBtn.onclick = () => {
                const section = document.getElementById('mp-op-refusal-section');
                if (section) section.classList.add('mp-hidden');
            };
        }

        function calculate(isEmployeeType) {
            const inputs = container.querySelectorAll('.mp-op-refusal-val');
            let sumValues = 0;
            let count = 0;
            inputs.forEach(input => {
                const val = toNumber(input.value);
                if (val > 0) {
                    sumValues += val;
                    count++;
                }
            });
            if (count === 0) {
                alert('Введите хотя бы одну сумму позиций отказа.');
                return;
            }

            const { nz, kf } = getHeaderData();
            const kv = Math.max(0, kf - count);
            const base = getBaseSum();
            const mp = getMpShortText();
            let comment = '';

            if (kf <= count) {
                comment = `${nz} товаров ${mp} выдано 0 из ${kf}, взято 0р, полный отказ на месте`;
            } else if (!isEmployeeType) {
                const taken = Math.max(0, Math.round(base - sumValues * 0.10));
                comment = `${nz} товаров ${mp} выдано ${kv} из ${kf}, взято ${taken}р, частичный отказ на месте`;
            } else {
                const sumSot = calcEmployeeAmount(base);
                const taken = Math.max(0, Math.round(sumSot - sumValues * 0.05));
                comment = `${nz} товаров ${mp} выдано ${kv} из ${kf}, взято ${taken}р, частичный отказ на месте (сотрудник)`;
            }

            setCommentValue(comment);
            const section = document.getElementById('mp-op-refusal-section');
            if (section) section.classList.add('mp-hidden');
            showNotification('Комментарий подставлен. Для частичного отказа уменьшите количество и нажмите «Провести».', 'warn');
        }

        const std = document.getElementById('mp-op-refusal-standard');
        const emp = document.getElementById('mp-op-refusal-employee');
        if (std) std.onclick = () => calculate(false);
        if (emp) emp.onclick = () => calculate(true);
    }

    function wireWb5RefusalPanel() {
        const container = document.getElementById('mp-op-wb5-inputs');
        const closeBtn = document.getElementById('mp-op-wb5-close');
        if (!container) return;

        function updateRowButtons() {
            const rows = container.querySelectorAll('.mp-op-refusal-row');
            rows.forEach((row, index) => {
                const btn = row.querySelector('button');
                if (!btn) return;
                if (index === rows.length - 1) {
                    btn.className = 'mp-op-refusal-add-btn';
                    btn.innerText = '+';
                    btn.type = 'button';
                    btn.onclick = () => {
                        const newRow = document.createElement('div');
                        newRow.className = 'mp-op-refusal-row';
                        newRow.innerHTML = `<input type="number" placeholder="Сумма позиции" class="mp-op-wb5-val" />
                            <button class="mp-op-refusal-add-btn" type="button">+</button>`;
                        container.appendChild(newRow);
                        updateRowButtons();
                        const input = newRow.querySelector('input');
                        if (input) input.focus();
                    };
                } else {
                    btn.className = 'mp-op-refusal-del-btn';
                    btn.innerText = '✖';
                    btn.onclick = () => {
                        row.remove();
                        updateRowButtons();
                    };
                }
            });
        }
        updateRowButtons();

        if (closeBtn) {
            closeBtn.onclick = () => {
                const section = document.getElementById('mp-op-wb5-section');
                if (section) section.classList.add('mp-hidden');
            };
        }

        function calculate(isEmployeeType) {
            const base = getBaseSum();
            const mp = getMpShortText();
            const validationError = getWb5RefusalError(base, mp);
            if (validationError) {
                alert(validationError);
                return;
            }

            const inputs = container.querySelectorAll('.mp-op-wb5-val');
            let sumValues = 0;
            let count = 0;
            inputs.forEach(input => {
                const val = toNumber(input.value);
                if (val > 0) {
                    sumValues += val;
                    count++;
                }
            });
            if (count === 0) {
                alert('Введите хотя бы одну сумму позиций отказа.');
                return;
            }

            const { nz, kf } = getHeaderData();
            const comment = buildWb5RefusalComment({
                nz, kf, count, mp, baseSum: base, refusedSum: sumValues, isEmployee: isEmployeeType
            });
            setCommentValue(comment);
            const section = document.getElementById('mp-op-wb5-section');
            if (section) section.classList.add('mp-hidden');
            showNotification('Комментарий подставлен. Для частичного отказа уменьшите количество и нажмите «Провести».', 'warn');
        }

        const std = document.getElementById('mp-op-wb5-standard');
        const emp = document.getElementById('mp-op-wb5-employee');
        if (std) std.onclick = () => calculate(false);
        if (emp) emp.onclick = () => calculate(true);
    }

    // ---------- Яндекс Маркет ----------

    function wireYandexPanel() {
        const container = document.getElementById('mp-op-yandex-inputs');
        const closeBtn = document.getElementById('mp-op-yandex-close');
        const choice = document.getElementById('mp-op-yandex-choice');
        if (!container) return;

        let pendingAction = null;

        function updateRowButtons() {
            const rows = container.querySelectorAll('.mp-op-yandex-row');
            rows.forEach((row, index) => {
                const btn = row.querySelector('button');
                if (!btn) return;
                if (index === rows.length - 1) {
                    btn.className = 'mp-op-yandex-add-btn';
                    btn.innerText = '+';
                    btn.onclick = () => {
                        const newRow = document.createElement('div');
                        newRow.className = 'mp-op-yandex-row';
                        newRow.innerHTML = `<input type="number" placeholder="Сумма выкупа" class="mp-op-yandex-val" />
                            <button class="mp-op-yandex-add-btn" type="button">+</button>`;
                        container.appendChild(newRow);
                        updateRowButtons();
                    };
                } else {
                    btn.className = 'mp-op-yandex-del-btn';
                    btn.innerText = '✖';
                    btn.onclick = () => {
                        row.remove();
                        updateRowButtons();
                    };
                }
            });
        }
        updateRowButtons();

        if (closeBtn) {
            closeBtn.onclick = () => {
                const section = document.getElementById('mp-op-yandex-section');
                if (section) section.classList.add('mp-hidden');
                if (choice) choice.style.display = 'none';
                pendingAction = null;
            };
        }

        function getInputData() {
            let sum = 0;
            let filled = 0;
            container.querySelectorAll('.mp-op-yandex-val').forEach(input => {
                const v = toNumber(input.value);
                if (v > 0) {
                    sum += v;
                    filled++;
                }
            });
            return { sum, filled };
        }

        function finalize(role) {
            const percent = role === 'employee' ? 5 : 10;
            const { sum, filled } = getInputData();
            const { nz, kf } = getHeaderData();
            let comment = '';

            if (pendingAction === 'issue') {
                const taken = Math.round(sum * percent / 100);
                comment = `${nz} товаров ЯМ выдано, взято ${taken}р`;
            } else if (pendingAction === 'refusal') {
                if (filled === 0) {
                    comment = `${nz} товаров ЯМ выдано 0 из ${kf}, взято 0р, полный отказ на месте`;
                } else {
                    const taken = Math.round(sum * percent / 100);
                    comment = `${nz} товаров ЯМ выдано ${filled} из ${kf}, взято ${taken}р, частичный отказ на месте`;
                }
            }

            if (comment) setCommentValue(comment);
            if (choice) choice.style.display = 'none';
            const section = document.getElementById('mp-op-yandex-section');
            if (section) section.classList.add('mp-hidden');
            pendingAction = null;
        }

        const issue = document.getElementById('mp-op-yandex-issue');
        const refusal = document.getElementById('mp-op-yandex-refusal');
        if (issue) {
            issue.onclick = () => {
                pendingAction = 'issue';
                if (choice) choice.style.display = 'flex';
            };
        }
        if (refusal) {
            refusal.onclick = () => {
                pendingAction = 'refusal';
                if (choice) choice.style.display = 'flex';
            };
        }
        if (choice) {
            choice.querySelectorAll('button[data-role]').forEach(btn => {
                const role = btn.getAttribute('data-role');
                btn.onclick = () => {
                    if (role === 'cancel') {
                        choice.style.display = 'none';
                        pendingAction = null;
                        return;
                    }
                    finalize(role);
                };
            });
        }
    }

    // ---------- Касса ----------

    function formatMoneyInput(n) {
        const v = Math.round((Number(n) || 0) * 100) / 100;
        const s = v.toFixed(2).replace(/\.?0+$/, '');
        return (s || '0').replace('.', ',');
    }

    function buildChangeBoxHtml(title) {
        return `<div class="mp-change-box">
            <div class="mp-change-title">${escHtml(title || 'Калькулятор сдачи')}</div>
            <div class="mp-change-due">К оплате: <b class="mp-change-due-value">—</b></div>
            <label class="mp-change-label">Клиент даёт</label>
            <div class="mp-change-field">
                <input type="text" inputmode="decimal" autocomplete="off" class="mp-change-given" placeholder="0">
                <span>₽</span>
            </div>
            <div class="mp-change-result">Сдача: —</div>
            <button type="button" class="mp-change-hint mp-hidden"></button>
        </div>`;
    }

    function wireChangeBox(box, getDue) {
        if (!box) return null;
        const input = box.querySelector('.mp-change-given');
        const dueEl = box.querySelector('.mp-change-due-value');
        const result = box.querySelector('.mp-change-result');
        const hint = box.querySelector('.mp-change-hint');
        if (!input || !result || !hint) return null;

        const update = () => {
            const due = Math.max(0, Math.round((Number(typeof getDue === 'function' ? getDue() : 0) || 0) * 100) / 100);
            if (dueEl) dueEl.textContent = due > 0 ? cashMoney(due) + ' ₽' : '—';
            const raw = String(input.value || '').trim();
            hint.classList.add('mp-hidden');
            hint.textContent = '';
            hint.onclick = null;
            result.classList.remove('ok', 'short');

            if (!raw) {
                result.textContent = 'Сдача: —';
                return;
            }
            if (!(due > 0)) {
                result.textContent = 'Сумма к оплате не определена';
                result.classList.add('short');
                return;
            }
            const given = Math.round(toNumber(raw) * 100) / 100;
            if (given < due) {
                result.textContent = 'Не хватает: ' + cashMoney(due - given) + ' ₽';
                result.classList.add('short');
                return;
            }

            const change = Math.round((given - due) * 100) / 100;
            result.textContent = 'Сдача: ' + cashMoney(change) + ' ₽';
            result.classList.add('ok');

            // Если сдача не кратна 50 ₽ — подсказываем, сколько попросить
            // у клиента, чтобы сдача стала ровной (83 ₽ → просим 17 ₽ → 100 ₽).
            const step = 50;
            const mod = ((change % step) + step) % step;
            const modRounded = Math.round(mod * 100) / 100;
            if (change > 0 && modRounded > 0.009) {
                const extra = Math.round((step - modRounded) * 100) / 100;
                const newGiven = Math.round((given + extra) * 100) / 100;
                const newChange = Math.round((change + extra) * 100) / 100;
                hint.textContent = `Спросите у клиента: нет ли ${cashMoney(extra)} ₽ для ровной сдачи? (будет ${cashMoney(newChange)} ₽)`;
                hint.classList.remove('mp-hidden');
                hint.onclick = () => {
                    input.value = formatMoneyInput(newGiven);
                    update();
                    if (!isCompactLayout()) {
                        try { input.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
                    }
                };
            }
        };

        input.addEventListener('input', update);
        input.addEventListener('change', update);
        box.__mpUpdateChange = update;
        update();
        return update;
    }

    function refreshChangeCalc(scope) {
        const root = scope && scope.querySelector ? scope.querySelector('.mp-change-box') : null;
        if (root && typeof root.__mpUpdateChange === 'function') root.__mpUpdateChange();
    }

    function getSinglePayableSum() {
        const base = getBaseSum();
        const qty = typeof getPackagesQty === 'function' ? getPackagesQty() : 0;
        const price = toNumber(getPackagesState().price);
        return Math.max(0, Math.round((base + qty * price) * 100) / 100);
    }

    function getSingleChangeDue() {
        const commentEl = document.getElementById('mp-op-comment');
        const taken = commentEl ? parseTakenFromComment(commentEl.value) : null;
        const base = (taken === null || taken === undefined) ? getBaseSum() : Math.max(0, Number(taken) || 0);
        const qty = typeof getPackagesQty === 'function' ? getPackagesQty() : 0;
        const price = toNumber(getPackagesState().price);
        return Math.max(0, Math.round((base + qty * price) * 100) / 100);
    }

    function updateCashButtons() {
        if (!orderPanel) return;
        const current = getPaymentMethod();
        orderPanel.querySelectorAll('.mp-op-cash-btn').forEach(btn => {
            btn.classList.toggle('active', !!current && btn.getAttribute('data-payment') === current);
        });
        const note = document.getElementById('mp-op-cash-note');
        if (note) {
            const baseAmount = getBaseSum();
            const qty = getPackagesQty();
            const packPrice = toNumber(getPackagesState().price);
            const totalDue = getSinglePayableSum();
            note.innerHTML = totalDue > 0
                ? `К оплате: <b class="mp-amount-value">${totalDue.toFixed(2)}р</b>` +
                  (qty > 0 ? ` (заказ ${baseAmount.toFixed(2)}р + пакеты ${(qty * packPrice).toFixed(2)}р)` : '') +
                  `. «Наличные» подставляют точную сумму, её можно изменить для расчёта сдачи.`
                : 'Сумма заказа ещё не рассчитана сайтом.';
        }
        refreshChangeCalc(orderPanel);
    }

    function wireCashButtons() {
        if (!orderPanel) return;
        orderPanel.querySelectorAll('.mp-op-cash-btn').forEach(btn => {
            btn.onclick = () => selectPaymentMethod(btn.getAttribute('data-payment'));
        });
    }

    function updateOrderStatus() {
        const el = document.getElementById('mp-op-status');
        if (!el) return;
        const num = getOrderNum() || '—';
        const mp = getMpShortText();
        const amount = getBaseSum();
        const payment = getPaymentMethod();
        const payLabel = payment ? (PAY_LABELS[payment] || payment) : 'не выбрана';
        const amountHtml = amount > 0
            ? `<b class="mp-op-status-amount">${amount.toFixed(2)}р</b>`
            : '<b class="mp-op-status-amount">—</b>';
        const html = `Заказ <b>${escHtml(num)}</b> · ${escHtml(mp)} · К оплате ${amountHtml} · Оплата: <b>${escHtml(payLabel)}</b>`;
        if (el.innerHTML !== html) el.innerHTML = html;
        updateRecipientNote();
        refreshChangeCalc(orderPanel);
    }

    // ---------- Проведение ----------

    function markOrderPanelDone() {
        orderDone = true;
        orderExecuteBusy = false;
        if (orderPanel) orderPanel.classList.add('mp-order-done');

        const success = document.getElementById('mp-op-success');
        if (success) success.classList.add('mp-hidden');

        const comment = document.getElementById('mp-op-comment');
        if (comment) comment.readOnly = true;

        const btn = document.getElementById('mp-op-execute-btn');
        if (btn) {
            btn.textContent = '✅ Успешно проведено!';
            btn.disabled = true;
            btn.classList.add('mp-op-grey');
            btn.style.background = 'var(--mpc-ink-3)';
        }
        const reportActions = document.getElementById('mp-op-report-actions');
        if (reportActions) reportActions.classList.remove('mp-hidden');
        showNotification('✅ Заказ успешно выдан', 'ok');
    }

    function markOrderPanelRefused() {
        orderDone = true;
        orderExecuteBusy = false;
        if (orderPanel) orderPanel.classList.add('mp-order-done');
        const btn = document.getElementById('mp-op-execute-btn');
        if (btn) {
            btn.textContent = '✅ Отказ проведён';
            btn.disabled = true;
            btn.classList.add('mp-op-grey');
            btn.style.background = 'var(--mpc-ink-3)';
        }
        const reportActions = document.getElementById('mp-op-report-actions');
        if (reportActions) reportActions.classList.remove('mp-hidden');
        showNotification('✅ Отказ проведён', 'ok');
    }

    function markOrderPanelError(json) {
        orderExecuteBusy = false;
        const btn = document.getElementById('mp-op-execute-btn');
        if (btn && !orderDone) {
            btn.textContent = '✅ Провести';
            btn.disabled = false;
        }
        const msg = json && (json.error || json.error_token);
        if (msg) showNotification('❌ ' + String(msg).replace(/<[^>]*>/g, ''), 'err');
    }

    function ensurePackagesChecked() {
        const all = Array.from(document.querySelectorAll('#form input[name^="packages"]'));
        if (!all.length) return true;
        const checked = all.filter(cb => cb.checked);
        if (checked.length) return true;
        all.forEach(cb => {
            if (!cb.disabled) {
                cb.checked = true;
                cb.dispatchEvent(new Event('change', { bubbles: true }));
            }
        });
        showNotification('☑ Отмечены все места заказа', 'warn');
        return true;
    }

    function executeOrder() {
        if (orderExecuteBusy || orderDone) return;

        const submit = document.getElementById('button-submit') || document.getElementById('button-execute');
        if (!submit) {
            alert('Кнопка «Провести» не найдена. Возможно, заказ уже проведён.');
            return;
        }

        // Комментарий не обязателен: если он сгенерирован — он уже в поле.
        // Переносим текущее значение в форму сайта.
        const commentEl = document.getElementById('mp-op-comment');
        const comment = commentEl ? String(commentEl.value || '').trim() : '';
        const nativeComment = document.querySelector('#form input[name="comment"], #form textarea[name="comment"]');
        if (nativeComment && commentEl) nativeComment.value = comment;

        ensurePackagesChecked();

        if (!getPaymentMethod()) {
            selectPaymentMethod('cash');
        }

        setTimeout(() => {
            if (!getPaymentMethod()) {
                alert('Выберите способ оплаты.');
                return;
            }

            if (getPaymentMethod() === 'cash') {
                scheduleCashFill(getBaseSum());
            }

            const packagesQty = getPackagesQty();
            if (packagesQty > 0) {
                const st = getPackagesState();
                if (packagesQty > st.stock) {
                    alert(`Пакетов на остатке только ${st.stock} шт. Уменьшите количество.`);
                    return;
                }
                if (!(st.price > 0)) {
                    alert('Не задана цена пакета. Задайте её в «Продажа пакетов».');
                    return;
                }
            }

            orderExecuteBusy = true;
            const btn = document.getElementById('mp-op-execute-btn');
            if (btn) {
                btn.disabled = true;
                btn.textContent = '⏳ Проводим...';
            }

            setTimeout(() => {
                if (!orderDone && orderExecuteBusy) {
                    orderExecuteBusy = false;
                    if (btn) {
                        btn.disabled = false;
                        btn.textContent = '✅ Провести';
                    }
                    showNotification('⚠️ Сайт не подтвердил проведение. Проверьте ошибки на странице.', 'warn');
                }
            }, 20000);

            submit.click();
        }, 40);
    }

    // ---------- Панель ----------

    function saveOrderPanelState() {
        if (!orderPanel) return;
        const rect = orderPanel.getBoundingClientRect();
        GM.set('mp_order_panel_state', {
            left: Math.round(rect.left),
            top: Math.round(rect.top),
            width: Math.round(rect.width),
            height: Math.round(rect.height),
            collapsed: orderPanel.classList.contains('mp-collapsed')
        });
    }

    function dockOrderPanelOverLeftMenu() {
        if (!orderPanel) return;
        const col = document.getElementById('column-left');
        const rect = col ? col.getBoundingClientRect() : null;
        const top = rect ? Math.max(8, Math.round(rect.top)) : 80;
        const width = Math.min(340, Math.max(300, window.innerWidth - 10));

        orderPanel.style.width = width + 'px';
        orderPanel.style.height = Math.max(300, window.innerHeight - top - 10) + 'px';
        orderPanel.style.left = Math.max(0, rect ? Math.round(rect.left) : 0) + 'px';
        orderPanel.style.top = top + 'px';

        document.body.classList.add('mp-issuance-left');
    }

    function clampOrderPanel() {
        if (!orderPanel) return;
        orderPanel.style.maxHeight = Math.max(260, window.innerHeight - 16) + 'px';
        const rect = orderPanel.getBoundingClientRect();
        const maxLeft = Math.max(0, window.innerWidth - rect.width - 8);
        const maxTop = Math.max(0, window.innerHeight - rect.height - 8);
        let left = Math.min(maxLeft, Math.max(8, rect.left));
        let top = Math.min(maxTop, Math.max(8, rect.top));
        orderPanel.style.left = left + 'px';
        orderPanel.style.top = top + 'px';
        orderPanel.style.right = 'auto';
    }

    let mpReportBusy = false;
    let mpH2cPromise = null;

    function getOrderReportData() {
        const recipient = getOrderRecipient();
        const commentEl = document.getElementById('mp-op-comment');
        const nativeComment = document.querySelector('input[name="comment"], textarea[name="comment"]');
        const comment = String((commentEl ? commentEl.value : '') ||
            (nativeComment ? nativeComment.value : '') || '').trim();

        const history = GM.get('mp_item_history', {});
        let cell = '';
        document.querySelectorAll('#form input[name^="packages"], #form input[name^="parcels"]').forEach(cb => {
            if (cell) return;
            const barcode = cb.value || cb.getAttribute('data-barcode') || '';
            const item = barcode ? history[barcode] : null;
            if (item && !isItemIssued(item)) cell = normalizeCellName(item.cell) || cell;
        });

        const payment = getPaymentMethod();
        return {
            num: getOrderNum() || '—',
            mp: getMpShortText(),
            name: recipient.name || '—',
            phone: recipient.phone || '—',
            cell: cell || '—',
            amount: getBaseSum(),
            payment,
            paymentLabel: payment ? (PAY_LABELS[payment] || payment) : 'не выбрана',
            comment,
            packages: getPackagesQty(),
            at: new Date(),
            done: !!(orderPanel && orderPanel.classList.contains('mp-order-done'))
        };
    }

    function loadHtml2Canvas() {
        if (PAGE && PAGE.html2canvas) return Promise.resolve(PAGE.html2canvas);
        if (mpH2cPromise) return mpH2cPromise;

        mpH2cPromise = new Promise(resolve => {
            const urls = [
                'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js',
                'https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js'
            ];
            let index = 0;
            let settled = false;

            const done = lib => {
                if (settled) return;
                settled = true;
                mpH2cPromise = null;
                resolve(lib || null);
            };

            const next = () => {
                if (index >= urls.length) {
                    done(null);
                    return;
                }
                const script = document.createElement('script');
                script.src = urls[index++];
                script.async = true;
                const timer = setTimeout(() => {
                    script.remove();
                    next();
                }, 5000);
                script.onload = () => {
                    clearTimeout(timer);
                    done((PAGE && PAGE.html2canvas) || window.html2canvas || null);
                };
                script.onerror = () => {
                    clearTimeout(timer);
                    script.remove();
                    next();
                };
                document.head.appendChild(script);
            };
            next();
        });
        return mpH2cPromise;
    }

    async function captureOrderPanel() {
        const h2c = await loadHtml2Canvas();
        const panel = document.getElementById('mp-order-panel');
        if (!h2c || !panel) return null;

        const clone = panel.cloneNode(true);
        clone.classList.remove('mp-collapsed');
        const width = Math.max(560, Math.round(panel.getBoundingClientRect().width) || 594);
        clone.style.position = 'fixed';
        clone.style.left = '-10000px';
        clone.style.top = '0';
        clone.style.width = width + 'px';
        clone.style.maxHeight = 'none';
        clone.style.height = 'auto';
        clone.style.minHeight = '0';
        clone.style.overflow = 'visible';
        clone.style.resize = 'none';
        clone.style.zIndex = '-1';

        const body = clone.querySelector('#mp-op-body');
        if (body) {
            body.style.overflow = 'visible';
            body.style.maxHeight = 'none';
            body.style.height = 'auto';
            body.style.flex = '0 0 auto';
        }

        const originalFields = panel.querySelectorAll('input, textarea, select');
        clone.querySelectorAll('input, textarea, select').forEach((field, index) => {
            const original = originalFields[index];
            if (!original) return;
            if (field.tagName === 'INPUT') {
                if (field.type === 'checkbox' || field.type === 'radio') field.checked = original.checked;
                else field.value = original.value;
            } else {
                field.value = original.value;
            }
        });

        clone.querySelectorAll('textarea').forEach(area => {
            const view = document.createElement('div');
            view.textContent = area.value;
            view.style.cssText = 'min-height:62px;background:#fff;color:var(--mpc-ink);border:1px solid var(--mpc-line-2);' +
                'border-radius:6px;padding:8px 10px;font:13px/1.35 Arial,sans-serif;white-space:pre-wrap;box-sizing:border-box;';
            area.replaceWith(view);
        });

        const reportActions = clone.querySelector('#mp-op-report-actions');
        if (reportActions) reportActions.style.display = 'none';
        const reportBtn = clone.querySelector('#mp-op-report-btn');
        if (reportBtn) reportBtn.style.display = 'none';
        const refresh = clone.querySelector('#mp-op-refresh');
        if (refresh) refresh.style.display = 'none';

        document.body.appendChild(clone);
        try {
            await new Promise(resolve => setTimeout(resolve, 60));
            return await h2c(clone, {
                backgroundColor: '#f4f6fb',
                scale: 2,
                useCORS: true,
                logging: false,
                width: clone.scrollWidth,
                height: clone.scrollHeight
            });
        } catch (e) {
            console.warn('[MP] Не удалось снять окно выдачи', e);
            return null;
        } finally {
            clone.remove();
        }
    }

    function wrapCanvasLines(ctx, text, maxWidth) {
        const source = String(text || '—');
        const lines = [];
        source.split(/\n/).forEach(paragraph => {
            const words = paragraph.split(/\s+/).filter(Boolean);
            if (!words.length) {
                lines.push('');
                return;
            }
            let line = '';
            words.forEach(word => {
                const candidate = line ? line + ' ' + word : word;
                if (ctx.measureText(candidate).width <= maxWidth) {
                    line = candidate;
                    return;
                }
                if (line) lines.push(line);
                line = word;
                while (line.length > 1 && ctx.measureText(line).width > maxWidth) {
                    let cut = line.length - 1;
                    while (cut > 1 && ctx.measureText(line.slice(0, cut)).width > maxWidth) cut--;
                    lines.push(line.slice(0, cut));
                    line = line.slice(cut);
                }
            });
            if (line) lines.push(line);
        });
        return lines.length ? lines : ['—'];
    }

    function addReportFooter(screenshot, data) {
        const scale = 2;
        const pad = 16 * scale;
        const small = 11 * scale;
        const font = 13 * scale;
        const lineHeight = 18 * scale;
        const width = screenshot.width;
        const measure = document.createElement('canvas').getContext('2d');
        measure.font = `600 ${font}px Arial, sans-serif`;
        const commentLines = wrapCanvasLines(measure, data.comment || '—', width - pad * 2);
        const header = `${data.num} · ${data.mp} · ${data.at.toLocaleString('ru-RU')}`;
        const footerHeight = pad + small + 10 * scale + font + 8 * scale +
            commentLines.length * lineHeight + pad;

        const out = document.createElement('canvas');
        out.width = width;
        out.height = screenshot.height + footerHeight;
        const ctx = out.getContext('2d');
        ctx.fillStyle = '#f4f6fb';
        ctx.fillRect(0, 0, out.width, out.height);
        ctx.drawImage(screenshot, 0, 0);

        ctx.fillStyle = '#5b5bd6';
        ctx.fillRect(0, screenshot.height, width, 3 * scale);

        const top = screenshot.height + pad;
        ctx.fillStyle = '#55637a';
        ctx.font = `600 ${small}px Arial, sans-serif`;
        ctx.fillText(header, pad, top + small);

        ctx.fillStyle = '#1f2937';
        ctx.font = `700 ${font}px Arial, sans-serif`;
        ctx.fillText('Комментарий:', pad, top + small + 10 * scale + font);

        ctx.font = `600 ${font}px Arial, sans-serif`;
        let y = top + small + 10 * scale + font + 8 * scale + font;
        commentLines.forEach(line => {
            ctx.fillText(line, pad, y);
            y += lineHeight;
        });
        return out;
    }

    function buildFallbackReport(data) {
        const scale = 2;
        const width = 594 * scale;
        const pad = 18 * scale;
        const titleSize = 18 * scale;
        const labelSize = 11 * scale;
        const valueSize = 13 * scale;
        const lineHeight = 18 * scale;
        const measure = document.createElement('canvas').getContext('2d');
        measure.font = `600 ${valueSize}px Arial, sans-serif`;

        const rows = [
            ['Получатель', data.name],
            ['Телефон', data.phone],
            ['Ячейка', data.cell],
            ['Сумма к оплате', data.amount > 0 ? data.amount.toFixed(2) + ' ₽' : '—'],
            ['Оплата', data.paymentLabel],
            ['Пакеты', data.packages > 0 ? data.packages + ' шт.' : '—']
        ];
        const rowLines = rows.map(([label, value]) => {
            const lines = wrapCanvasLines(measure, value, width - pad * 2 - 150 * scale);
            return { label, lines };
        });
        measure.font = `600 ${valueSize}px Arial, sans-serif`;
        const commentLines = wrapCanvasLines(measure, data.comment || '—', width - pad * 2);
        const rowsHeight = rowLines.reduce((sum, row) => sum + Math.max(1, row.lines.length) * lineHeight + 7 * scale, 0);
        const height = pad + 28 * scale + rowsHeight + 18 * scale + 18 * scale +
            commentLines.length * lineHeight + pad + 18 * scale;

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#f4f6fb';
        ctx.fillRect(0, 0, width, height);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(12 * scale, 12 * scale, width - 24 * scale, height - 24 * scale);
        ctx.fillStyle = '#5b5bd6';
        ctx.fillRect(12 * scale, 12 * scale, width - 24 * scale, 4 * scale);

        let y = pad + 20 * scale;
        ctx.fillStyle = '#1f2937';
        ctx.font = `700 ${titleSize}px Arial, sans-serif`;
        ctx.fillText('Выдача заказа', pad, y);
        y += 24 * scale;
        ctx.fillStyle = '#55637a';
        ctx.font = `600 ${labelSize}px Arial, sans-serif`;
        ctx.fillText(`${data.num} · ${data.mp} · ${data.at.toLocaleString('ru-RU')}`, pad, y);
        y += 18 * scale;

        rowLines.forEach(row => {
            ctx.fillStyle = '#55637a';
            ctx.font = `600 ${labelSize}px Arial, sans-serif`;
            ctx.fillText(row.label + ':', pad, y + labelSize);
            ctx.fillStyle = '#1f2937';
            ctx.font = `600 ${valueSize}px Arial, sans-serif`;
            row.lines.forEach((line, index) => ctx.fillText(line, pad + 150 * scale, y + valueSize + index * lineHeight));
            y += Math.max(1, row.lines.length) * lineHeight + 7 * scale;
        });

        y += 12 * scale;
        ctx.fillStyle = '#e3e8f2';
        ctx.fillRect(pad, y, width - pad * 2, 1);
        y += 18 * scale;
        ctx.fillStyle = '#1f2937';
        ctx.font = `700 ${valueSize}px Arial, sans-serif`;
        ctx.fillText('Комментарий:', pad, y);
        y += 8 * scale;
        ctx.font = `600 ${valueSize}px Arial, sans-serif`;
        commentLines.forEach(line => {
            ctx.fillText(line, pad, y + valueSize);
            y += lineHeight;
        });

        return canvas;
    }

    function canvasToBlob(canvas) {
        return new Promise((resolve, reject) => {
            canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Не удалось сформировать PNG')), 'image/png');
        });
    }

    async function copyCanvasToClipboardOrDownload(canvasPromise, filename, successMessage) {
        let copied = false;
        const nav = (PAGE && PAGE.navigator) ? PAGE.navigator : navigator;
        const clip = nav && nav.clipboard;
        const ClipboardCtor = PAGE.ClipboardItem || window.ClipboardItem;
        if (clip && typeof clip.write === 'function' && ClipboardCtor) {
            try {
                const item = new ClipboardCtor({
                    'image/png': canvasPromise.then(canvas => canvasToBlob(canvas))
                });
                await clip.write([item]);
                copied = true;
            } catch (e) {
                console.warn('[MP] Буфер обмена недоступен', e);
            }
        }

        if (!copied) {
            const canvas = await canvasPromise;
            const blob = await canvasToBlob(canvas);
            // На телефоне сначала пробуем системное меню «Поделиться»:
            // оттуда изображение можно скопировать или отправить в чат.
            if (IS_MOBILE_DEVICE && nav && typeof nav.share === 'function' && typeof nav.canShare === 'function') {
                try {
                    const file = new File([blob], filename, { type: 'image/png' });
                    if (nav.canShare({ files: [file] })) {
                        try {
                            await nav.share({ files: [file], title: filename });
                            showNotification('📤 Изображение передано через меню «Поделиться»', 'ok');
                            return true;
                        } catch (shareErr) {
                            if (shareErr && shareErr.name === 'AbortError') return false;
                        }
                    }
                } catch (e) { /* ниже обычное сохранение файла */ }
            }
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = filename;
            document.body.appendChild(link);
            link.click();
            link.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            showNotification(IS_MOBILE_DEVICE
                ? '📥 PNG сформирован — сохраните его или вставьте в чат'
                : '📥 PNG сохранён — вставьте его в чат', 'ok');
            return false;
        }
        showNotification(successMessage || '📋 Скриншот скопирован — вставляйте в чат', 'ok');
        return true;
    }

    async function copyPlainText(text) {
        const value = String(text == null ? '' : text);
        const nav = (PAGE && PAGE.navigator) ? PAGE.navigator : navigator;
        const clip = nav && nav.clipboard;
        if (clip && typeof clip.writeText === 'function') {
            try {
                await clip.writeText(value);
                return true;
            } catch (e) { /* ниже резервный способ */ }
        }
        try {
            if (typeof GM_setClipboard === 'function') {
                GM_setClipboard(value, 'text');
                return true;
            }
        } catch (e) { /* ниже резервный способ */ }
        try {
            const ta = document.createElement('textarea');
            ta.value = value;
            ta.setAttribute('readonly', '');
            ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
            document.body.appendChild(ta);
            ta.select();
            const ok = document.execCommand('copy');
            ta.remove();
            return !!ok;
        } catch (e) {
            return false;
        }
    }

    function reportFileName(num) {
        return `выдача-${String(num || 'заказ').replace(/[^\wа-яё-]+/gi, '_')}.png`;
    }

    async function copyOrderScreenshot() {
        if (mpReportBusy) return;
        mpReportBusy = true;
        const btn = document.getElementById('mp-op-shot-btn');
        const originalText = btn ? btn.textContent : '';
        if (btn) {
            btn.disabled = true;
            btn.textContent = '⏳...';
        }

        const data = getOrderReportData();
        const canvasPromise = (async () => {
            const screenshot = await captureOrderPanel();
            return screenshot ? addReportFooter(screenshot, data) : buildFallbackReport(data);
        })();

        try {
            await copyCanvasToClipboardOrDownload(
                canvasPromise,
                reportFileName(data.num),
                '📋 Скриншот скопирован — вставляйте в чат'
            );
        } catch (e) {
            console.error('[MP] Скриншот выдачи', e);
            showNotification('❌ Не удалось сформировать скриншот', 'err');
        } finally {
            mpReportBusy = false;
            if (btn) {
                btn.disabled = false;
                btn.textContent = originalText;
            }
        }
    }

    async function copyOrderComment() {
        const data = getOrderReportData();
        const comment = data.comment || '';
        const ok = await copyPlainText(comment);
        if (!ok) {
            showNotification('❌ Не удалось скопировать комментарий', 'err');
        } else if (!comment) {
            showNotification('Комментарий пуст', 'warn');
        } else {
            showNotification('📝 Комментарий скопирован', 'ok');
        }
    }

    function initOrderPanelModule() {
        if (!moduleSettings.issuance && !moduleSettings.autocalc && !moduleSettings.cash) return;
        if (document.getElementById('mp-order-panel')) return;

        const nativeSubmit = document.getElementById('button-submit') || document.getElementById('button-execute');
        if (!nativeSubmit) return;

        ensureStyles();
        installNetworkHooks();

        const showIssuance = moduleSettings.issuance;
        const showTemplates = moduleSettings.autocalc;
        const showCash = moduleSettings.cash;

        let bodyHtml = '';

        if (showIssuance) {
            bodyHtml += `<div class="mp-op-section mp-op-issuance">
                <div class="mp-op-section-title">📤 Активная выдача</div>
                <div id="mp-op-recipient-note" class="mp-op-warn mp-hidden"></div>
                <div id="mp-op-issuance-content"><div class="mp-op-empty">Загрузка…</div></div>
            </div>`;
        }

        if (showCash) {
            bodyHtml += `<div class="mp-op-section mp-op-packages">
                <div class="mp-op-section-title">📦 Пакеты (добавить к выдаче)</div>
                <div class="mp-op-pack-info" id="mp-op-pack-info"></div>
                <div class="mp-op-pack-row">
                    <button type="button" id="mp-op-pack-minus">−</button>
                    <input type="number" id="mp-op-pack-qty" min="0" step="1" value="0" />
                    <button type="button" id="mp-op-pack-plus">+</button>
                    <span class="mp-op-pack-sum" id="mp-op-pack-sum"></span>
                </div>
                <div id="mp-op-pack-note"></div>
            </div>`;
        }

        if (showTemplates) {
            bodyHtml += `<div class="mp-op-section mp-op-templates">
                <div class="mp-op-section-title">📝 Способ расчёта / Комментарий</div>
                <div class="mp-op-grid">
                    ${showTemplates ? `
                        <button type="button" class="mp-op-btn" data-type="employee">Сотрудник</button>
                        <button type="button" class="mp-op-btn" data-type="flyer">Флаер</button>
                        <button type="button" class="mp-op-btn danger" data-type="refusal">Отказ</button>
                        <button type="button" class="mp-op-btn wb5" data-type="wb5">Отказ 5% ВБ</button>
                        <button type="button" class="mp-op-btn yandex" data-type="yandex">🟡 ЯМ выдача</button>
                    ` : ''}
                </div>
            </div>`;
        }

        if (showTemplates) {
            bodyHtml += `<div class="mp-op-section mp-op-refusal mp-hidden" id="mp-op-refusal-section">
                <div class="mp-op-section-title">
                    <span>❌ Позиции для отказа</span>
                    <span class="mp-op-close-x" id="mp-op-refusal-close">✖</span>
                </div>
                <div id="mp-op-refusal-inputs">
                    <div class="mp-op-refusal-row">
                        <input type="number" placeholder="Сумма позиции" class="mp-op-refusal-val" />
                        <button class="mp-op-refusal-add-btn" type="button">+</button>
                    </div>
                </div>
                <div class="mp-op-refusal-actions">
                    <button type="button" id="mp-op-refusal-standard">Посчитать</button>
                    <button type="button" id="mp-op-refusal-employee">Посчитать (сотрудник)</button>
                </div>
                <div class="mp-op-hint">Это расчёт комментария и суммы: при необходимости уменьшите количество в таблице и нажмите «Провести».</div>
            </div>

            <div class="mp-op-section mp-op-refusal mp-op-wb5 mp-hidden" id="mp-op-wb5-section">
                <div class="mp-op-section-title">
                    <span>Отказ 5% ВБ</span>
                    <span class="mp-op-close-x" id="mp-op-wb5-close">✖</span>
                </div>
                <div id="mp-op-wb5-inputs">
                    <div class="mp-op-refusal-row">
                        <input type="number" placeholder="Сумма позиции" class="mp-op-wb5-val" />
                        <button class="mp-op-refusal-add-btn" type="button">+</button>
                    </div>
                </div>
                <div class="mp-op-refusal-actions">
                    <button type="button" id="mp-op-wb5-standard">Посчитать</button>
                    <button type="button" id="mp-op-wb5-employee">Посчитать (сотрудник)</button>
                </div>
                <div class="mp-op-hint">Только для Wildberries от 250 ₽. Введите суммы позиций на отказ.</div>
            </div>

            <div class="mp-op-section mp-op-yandex mp-hidden" id="mp-op-yandex-section">
                <div class="mp-op-section-title">
                    <span>🛒 Яндекс Маркет — выкуп</span>
                    <span class="mp-op-close-x" id="mp-op-yandex-close">✖</span>
                </div>
                <div id="mp-op-yandex-inputs">
                    <div class="mp-op-yandex-row">
                        <input type="number" placeholder="Сумма выкупа" class="mp-op-yandex-val" />
                        <button class="mp-op-yandex-add-btn" type="button">+</button>
                    </div>
                </div>
                <div class="mp-op-yandex-actions">
                    <button type="button" id="mp-op-yandex-issue">📤 Выдача</button>
                    <button type="button" id="mp-op-yandex-refusal">❌ Отказ</button>
                </div>
                <div class="mp-op-yandex-choice" id="mp-op-yandex-choice">
                    <button type="button" data-role="client">Клиент (10%)</button>
                    <button type="button" data-role="employee">Сотрудник (5%)</button>
                    <button type="button" data-role="cancel">Отмена</button>
                </div>
            </div>`;
        }

        if (showCash) {
            bodyHtml += `<div class="mp-op-section mp-op-cash">
                <div class="mp-op-cash-layout">
                    <div class="mp-op-cash-main">
                        <div class="mp-op-section-title">💳 Оплата</div>
                        <div class="mp-op-cash-grid">
                            <button type="button" class="mp-op-cash-btn" data-payment="cash">💵 Наличные</button>
                            <button type="button" class="mp-op-cash-btn" data-payment="card">💳 Карта</button>
                            <button type="button" class="mp-op-cash-btn" data-payment="qr">📱 QR-код</button>
                        </div>
                        <div id="mp-op-cash-note"></div>
                    </div>
                    <div class="mp-op-change-box">${buildChangeBoxHtml('Калькулятор сдачи')}</div>
                </div>
            </div>`;
        }

        orderPanel = document.createElement('div');
        orderPanel.id = 'mp-order-panel';
        orderPanel.innerHTML = `
            <div id="mp-op-header">
                <span>🛎️ Выдача заказа</span>
                <span class="mp-op-h-actions">
                    <span id="mp-op-refresh" title="Обновить данные" style="cursor:pointer;opacity:.8;">⟳</span>
                </span>
            </div>
            <div id="mp-op-body">
                <div id="mp-op-cell-banner" class="mp-op-cell-banner">
                    <div id="mp-op-cell-big" class="mp-cell-big-card none"><b>—</b><span>ячейка</span></div>
                    <div class="mp-op-cell-banner-text">
                        <b>Ячейка заказа</b>
                        <span id="mp-op-cell-caption">Данных о ячейке нет</span>
                    </div>
                </div>
                <div id="mp-op-status">Загрузка…</div>
                <div id="mp-op-success" class="mp-op-success mp-hidden">✅ Заказ успешно выдан</div>
                ${bodyHtml}
                <div class="mp-op-section mp-op-comment-section">
                    <div class="mp-op-section-title">Комментарий</div>
                    <textarea id="mp-op-comment" placeholder="Можно оставить пустым, если комментарий не сформирован"></textarea>
                </div>
            </div>
            <div id="mp-op-footer">
                <div class="mp-op-native-actions">
                    <button type="button" class="mp-op-secondary" data-native="button-refuse-act">Акт отказа</button>
                    <button type="button" class="mp-op-secondary" data-native="button-label">Этикетка</button>
                    <button type="button" class="mp-op-secondary" data-native="button-waybill">Накладная</button>
                </div>
                <button type="button" id="mp-op-execute-btn">✅ Провести</button>
                <div id="mp-op-report-actions" class="mp-hidden">
                    <button type="button" id="mp-op-shot-btn" class="mp-op-secondary">📸 Скриншот</button>
                    <button type="button" id="mp-op-text-btn" class="mp-op-secondary">📝 Текст</button>
                </div>
            </div>`;

        document.body.classList.add('mp-order-inline');
        const orderContent = document.getElementById('content');
        const nativeBox = orderContent ? orderContent.querySelector('.box') : null;
        if (orderContent) {
            orderContent.insertBefore(orderPanel, nativeBox || orderContent.firstChild);
        } else {
            document.body.appendChild(orderPanel);
        }

        const hideNative = document.createElement('style');
        hideNative.id = 'mp-hide-native-submit';
        hideNative.textContent = '#button-submit, #button-execute { display: none !important; }';
        document.head.appendChild(hideNative);

        orderPanel.querySelector('#mp-op-refresh').onclick = () => {
            populateIssuanceSection();
            updateOrderCellBanner();
            updateOrderStatus();
            refreshPackagesSection();
            updateCashButtons();
            showNotification('⟳ Данные обновлены');
        };

        orderPanel.querySelectorAll('[data-native]').forEach(btn => {
            btn.onclick = () => {
                const native = document.getElementById(btn.getAttribute('data-native'));
                if (native) native.click();
                else showNotification('⚠️ Кнопка сайта не найдена', 'warn');
            };
        });

        // Комментарий: наше поле и поле сайта всегда синхронизированы
        const panelComment = orderPanel.querySelector('#mp-op-comment');
        if (panelComment) {
            const nativeComment = document.querySelector('#form input[name="comment"], #form textarea[name="comment"]');
            if (nativeComment && nativeComment.value) panelComment.value = nativeComment.value;
            panelComment.addEventListener('input', () => {
                const nf = document.querySelector('#form input[name="comment"], #form textarea[name="comment"]');
                if (nf) nf.value = panelComment.value;
                refreshChangeCalc(orderPanel);
            });
        }

        // Начальная отрисовка
        updateOrderCellBanner();
        if (showIssuance) populateIssuanceSection();
        if (showTemplates) wireTemplateButtons();
        if (showTemplates) wireRefusalPanel();
        if (showTemplates) wireWb5RefusalPanel();
        if (showTemplates) wireYandexPanel();
        if (showCash) wireCashButtons();
        if (showCash) wirePackagesSection();
        if (showCash) {
            const changeBox = orderPanel.querySelector('.mp-op-change-box .mp-change-box');
            wireChangeBox(changeBox, getSingleChangeDue);
        }

        const execBtn = document.getElementById('mp-op-execute-btn');
        if (execBtn) execBtn.onclick = executeOrder;

        const shotBtn = document.getElementById('mp-op-shot-btn');
        if (shotBtn) shotBtn.onclick = copyOrderScreenshot;
        const textBtn = document.getElementById('mp-op-text-btn');
        if (textBtn) textBtn.onclick = copyOrderComment;

        updateOrderStatus();
        updateCashButtons();

        document.addEventListener('change', (e) => {
            if (e.target && e.target.name === 'payment_method') {
                lastPaymentMethod = e.target.value || lastPaymentMethod;
                updateCashButtons();
                updateOrderStatus();
                refreshPackagesSection();
            }
        });

        document.addEventListener('change', (e) => {
            if (e.target && (e.target.name === 'packages[]' || /^packages\[/.test(e.target.name || ''))) {
                populateIssuanceSection();
            }
        });

        orderStatusTimer = setInterval(() => {
            if (!orderPanel || !orderPanel.isConnected) {
                clearInterval(orderStatusTimer);
                return;
            }
            updateOrderStatus();
        }, 2000);
    }

    // ============================================================
    // 14. БАЗОВЫЙ МОДУЛЬ: ИСТОРИЯ, КАССА, МЕНЕДЖЕР
    // ============================================================

    let historyTab = 'current';
    let clientsQuery = '';
    let clientsSelectedKey = null;
    let clientsIndex = [];

    function ensureBaseUI() {
        ensureStyles();

        if (!document.getElementById('mp-manager-modal')) {
            const manager = document.createElement('div');
            manager.id = 'mp-manager-modal';
            manager.className = 'mp-modal';
            manager.style.width = '560px';
            document.body.appendChild(manager);
        }

        if (!document.getElementById('mp-updates-modal')) {
            const updates = document.createElement('div');
            updates.id = 'mp-updates-modal';
            updates.className = 'mp-modal';
            updates.style.width = '760px';
            document.body.appendChild(updates);
        }

        if (moduleSettings.history) {
            if (!document.getElementById('mp-history-modal')) {
                const history = document.createElement('div');
                history.id = 'mp-history-modal';
                history.className = 'mp-modal';
                history.style.width = '980px';
                document.body.appendChild(history);
            }
            if (!document.getElementById('mp-cash-modal')) {
                const cash = document.createElement('div');
                cash.id = 'mp-cash-modal';
                cash.className = 'mp-modal';
                cash.style.width = '760px';
                document.body.appendChild(cash);
            }
        }

        if (!document.getElementById('mp-manager-btn')) {
            const btn = document.createElement('button');
            btn.id = 'mp-manager-btn';
            btn.type = 'button';
            btn.textContent = 'MultipointColor';
            btn.title = SCRIPT_NAME + ' — менеджер модулей';
            btn.setAttribute('aria-label', 'Менеджер модулей');
            btn.onclick = openManagerModal;
            document.body.appendChild(btn);
        }
    }

    function initBaseModule() {
        ensureBaseUI();
        if (!moduleSettings.history) return;
        if (document.getElementById('mp-menu-wrap')) return;

        const boxCategory = getNativeMenuCategory();
        if (!boxCategory) return;

        if (!document.getElementById('mp-history-btn')) {
            const li = document.createElement('li');
            li.id = 'mp-history-btn';
            li.style.cssText = 'position:relative;line-height:45px;border-bottom:2px solid #fff;cursor:pointer;';
            li.innerHTML = `<a style="text-decoration:none;color:var(--mpc-ink);display:block;padding-left:15px;font-weight:bold;">🗂️ История ячеек</a>`;
            li.onclick = (e) => { e.preventDefault(); openHistoryModal(); };
            boxCategory.appendChild(li);
        }

        if (!document.getElementById('mp-box-cash-btn')) {
            const li = document.createElement('li');
            li.id = 'mp-box-cash-btn';
            li.style.cssText = 'position:relative;line-height:45px;border-bottom:2px solid #fff;cursor:pointer;';
            li.innerHTML = `<a style="text-decoration:none;color:var(--mpc-ink);display:block;padding-left:15px;font-weight:bold;">💰 Касса</a>`;
            li.onclick = (e) => { e.preventDefault(); openCashRegisterModal(); };
            boxCategory.appendChild(li);
        }
    }

    function getLegacyTransferSummary() {
        const history = GM.get('mp_item_history', {});
        const transactions = GM.get('mp_cash_transactions', []);
        const cells = GM.get('mp_occupied_cells', {});
        const packs = GM.get('mp_packages', null);
        return {
            history: history && typeof history === 'object' ? Object.keys(history).length : 0,
            cash: Array.isArray(transactions) ? transactions.length : 0,
            cells: cells && typeof cells === 'object' ? Object.keys(cells).length : 0,
            packages: packs && typeof packs === 'object' ? (Number(packs.stock) || 0) : 0
        };
    }

    function openManagerModal() {
        ensureBaseUI();
        const modal = document.getElementById('mp-manager-modal');
        if (!modal) return;

        const row = (key, label) => `<div class="mp-manager-row">
            <span>${label}</span>
            <input type="checkbox" data-mod="${key}" ${moduleSettings[key] !== false ? 'checked' : ''} />
        </div>`;

        modal.innerHTML = `
            <button type="button" class="mp-modal-close" id="mp-manager-close">✖ Закрыть</button>
            <div class="mp-brand-line">
                <div class="mp-brand-mark">MC</div>
                <div>
                    <div class="mp-brand-name">${SCRIPT_NAME}</div>
                    <div class="mp-brand-sub">менеджер модулей · сайт ${SITE_VERSION} · сборка <span class="mp-ver">${SCRIPT_VERSION}</span></div>
                </div>
            </div>
            <h2>Менеджер модулей</h2>
            <p class="mp-muted" style="margin-top:0;">Изменения вступают в силу после перезагрузки страницы.</p>
            ${row('acceptance', '📥 Приём заказов: панель ячейки, фильтр, привязка')}
            ${row('issuance', '📤 Выдача: активная выдача и ячейки')}
            ${row('autocalc', '🧮 Автоподсчёт: комментарии, отказы, Яндекс Маркет')}
            ${row('cash', '💰 Касса и пакеты в панели выдачи')}
            ${row('history', '🗂️ История ячеек, касса, база получателей')}
            ${row('tools', '📦 Пакеты, база получателей, копия и импорт')}
            ${row('recipientCellSuggest', '📍 Подставлять ячейку по получателю')}
                <button type="button" id="mp-save-modules" class="mp-tools-btn green" style="width:100%;margin-top:12px;padding:11px;font-size:14px;">Сохранить и перезагрузить</button>
            <div class="mp-tools-section">
                <h3>Перенос данных</h3>
                <p style="color:var(--mpc-ink-2);font-size:12px;margin:0 0 8px 0;">Старый скрипт «Ассистент Multi-Point 2.0» и эта версия используют одни и те же ключи. При замене кода в том же скрипте Tampermonkey данные сохраняются; для отдельной установки загрузите его резервную копию.</p>
                <button type="button" id="mp-open-migration" class="mp-tools-btn violet">⇄ Перенести данные из старого скрипта</button>
            </div>
            <div class="mp-tools-section">
                <h3>Синхронизация с Яндекс Диском</h3>
                <p style="color:var(--mpc-ink-2);font-size:12px;margin:0 0 8px 0;">Данные хранятся в одном JSON-файле в папке приложения на вашем Яндекс Диске. Токен остаётся только в этом браузере и не попадает в резервные копии.</p>
                <input type="password" id="mp-yandex-token" placeholder="OAuth-токен Яндекса (y0_...)" autocomplete="off" spellcheck="false" />
                <label class="mp-yandex-check"><input type="checkbox" id="mp-yandex-enabled" /> Автосинхронизация</label>
                <div id="mp-yandex-status" class="mp-yandex-status idle">Токен не указан — синхронизация не настроена.</div>
                <div class="mp-yandex-actions">
                    <button type="button" id="mp-yandex-save" class="mp-tools-btn green">Сохранить и синхронизировать</button>
                    <button type="button" id="mp-yandex-sync" class="mp-tools-btn">Синхронизировать сейчас</button>
                </div>
            </div>
            <div class="mp-tools-section">
                <h3>Положение окон</h3>
                <p style="color:var(--mpc-ink-2);font-size:12px;margin:0 0 8px 0;">Если панели уехали за край экрана или мешают, сбросьте их положение.</p>
                <button type="button" id="mp-reset-layout" class="mp-tools-btn gray">↺ Сбросить положение окон</button>
            </div>`;

        showScriptModal('mp-manager-modal');
        modal.querySelector('#mp-manager-close').onclick = () => { modal.style.display = 'none'; };

        const yandexTokenInput = modal.querySelector('#mp-yandex-token');
        const yandexEnabledInput = modal.querySelector('#mp-yandex-enabled');
        if (yandexTokenInput) yandexTokenInput.value = getYandexSyncToken();
        if (yandexEnabledInput) yandexEnabledInput.checked = isYandexSyncEnabled();
        updateYandexSyncStatusUi();

        const saveYandexFields = (startSync) => {
            const token = yandexTokenInput ? String(yandexTokenInput.value || '').trim() : '';
            GM.set(YANDEX_SYNC_TOKEN_KEY, token);
            GM.set(YANDEX_SYNC_ENABLED_KEY, !!(yandexEnabledInput && yandexEnabledInput.checked));
            if (startSync) {
                if (!token) {
                    saveSyncMeta({ status: 'idle', lastError: '' });
                    updateYandexSyncStatusUi();
                    showNotification('Укажите OAuth-токен Яндекса', 'warn');
                    return;
                }
                syncNow({ manual: true, reason: 'manual' });
            } else {
                updateYandexSyncStatusUi();
                showNotification('Настройки синхронизации сохранены', 'ok');
            }
        };
        const yandexSaveBtn = modal.querySelector('#mp-yandex-save');
        if (yandexSaveBtn) yandexSaveBtn.onclick = () => saveYandexFields(true);
        const yandexSyncBtn = modal.querySelector('#mp-yandex-sync');
        if (yandexSyncBtn) yandexSyncBtn.onclick = () => saveYandexFields(true);

        modal.querySelector('#mp-save-modules').onclick = () => {
            modal.querySelectorAll('input[type="checkbox"][data-mod]').forEach(chk => {
                moduleSettings[chk.getAttribute('data-mod')] = chk.checked;
            });
            saveModuleSettings();
            modal.style.display = 'none';
            showNotification('✅ Настройки сохранены. Перезагрузка...', 'ok');
            setTimeout(() => window.location.reload(), 900);
        };

        modal.querySelector('#mp-open-migration').onclick = () => {
            modal.style.display = 'none';
            openImportModal();
        };

        modal.querySelector('#mp-reset-layout').onclick = () => {
            GM.del('mp_order_panel_state');
            GM.del('mp_accept_panel_state');
            GM.del('mp_panel_state');
            showNotification('↺ Положение окон сброшено. Перезагрузка...', 'ok');
            setTimeout(() => window.location.reload(), 700);
        };
    }

    // ---------- Обновления ----------

    let updateState = { status: 'idle', latest: '', checkedAt: 0, error: '', pageOpenedAt: 0 };
    let updatesCheckPromise = null;

    function parseUserscriptMeta(text) {
        const src = String(text || '');
        const headerMatch = src.match(/\/\/[ \t]*==UserScript==[\s\S]*?\/\/[ \t]*==\/UserScript==/);
        const block = headerMatch ? headerMatch[0] : src.slice(0, 6000);
        const read = (key) => {
            const re = new RegExp('^[ \\t]*//[ \\t]*@' + key + '[ \\t]+([^\\r\\n]+?)[ \\t]*$', 'im');
            const m = block.match(re);
            return m ? m[1].trim() : '';
        };
        return {
            version: read('version'),
            name: read('name'),
            downloadURL: read('downloadURL'),
            updateURL: read('updateURL')
        };
    }

    function compareScriptVersions(a, b) {
        const parse = (v) => {
            const s = String(v || '').trim().replace(/^v/i, '');
            const m = s.match(/^(\d+(?:\.\d+)*)(?:-([0-9A-Za-z.-]+))?/);
            if (!m) return null;
            return {
                nums: m[1].split('.').map(n => parseInt(n, 10) || 0),
                pre: m[2] || ''
            };
        };
        const pa = parse(a);
        const pb = parse(b);
        if (!pa || !pb) return String(a || '').localeCompare(String(b || ''), 'en', { numeric: true, sensitivity: 'base' });
        const len = Math.max(pa.nums.length, pb.nums.length);
        for (let i = 0; i < len; i++) {
            const x = pa.nums[i] || 0;
            const y = pb.nums[i] || 0;
            if (x !== y) return x > y ? 1 : -1;
        }
        if (pa.pre === pb.pre) return 0;
        if (!pa.pre) return 1;
        if (!pb.pre) return -1;
        const c = pa.pre.localeCompare(pb.pre, 'en', { numeric: true, sensitivity: 'base' });
        return c > 0 ? 1 : (c < 0 ? -1 : 0);
    }

    function fetchUpdateScriptText(url) {
        return new Promise((resolve, reject) => {
            const base = String(url || '');
            const target = base + (base.indexOf('?') === -1 ? '?' : '&') + '_mp_update=' + Date.now();
            if (typeof GM_xmlhttpRequest === 'function') {
                try {
                    GM_xmlhttpRequest({
                        method: 'GET',
                        url: target,
                        headers: { 'Cache-Control': 'no-cache', 'Pragma': 'no-cache' },
                        timeout: 15000,
                        onload: res => {
                            const status = Number(res.status) || 0;
                            if (status >= 200 && status < 300) resolve(String(res.responseText || ''));
                            else reject(new Error('GitHub вернул HTTP ' + status));
                        },
                        onerror: () => reject(new Error('Нет соединения с GitHub')),
                        ontimeout: () => reject(new Error('Превышено время ожидания ответа GitHub'))
                    });
                } catch (e) {
                    reject(new Error('Не удалось выполнить запрос к GitHub'));
                }
                return;
            }
            const fetchFn = (PAGE && typeof PAGE.fetch === 'function')
                ? PAGE.fetch.bind(PAGE)
                : (typeof fetch === 'function' ? fetch : null);
            if (!fetchFn) {
                reject(new Error('Браузер не поддерживает сетевые запросы'));
                return;
            }
            fetchFn(target, { method: 'GET', cache: 'no-store', headers: { 'Cache-Control': 'no-cache' } })
                .then(res => {
                    if (!res.ok) throw new Error('GitHub вернул HTTP ' + res.status);
                    return res.text();
                })
                .then(resolve)
                .catch(e => reject(new Error(e && e.message ? e.message : 'Нет соединения с GitHub')));
        });
    }

    function refreshUpdatesUi() {
        const modal = document.getElementById('mp-updates-modal');
        if (!modal) return;
        const card = modal.querySelector('#mp-upd-card');
        const badge = modal.querySelector('#mp-upd-badge');
        const status = modal.querySelector('#mp-upd-status');
        const meta = modal.querySelector('#mp-upd-meta');
        const note = modal.querySelector('#mp-upd-note');
        const checkBtn = modal.querySelector('#mp-upd-check');
        const installBtn = modal.querySelector('#mp-upd-install');
        const checking = updateState.status === 'checking' || !!updatesCheckPromise;
        let badgeText = 'Не проверялось';
        let badgeCls = 'idle';
        let statusText = 'Нажмите «Проверить обновления», чтобы узнать последнюю версию на GitHub.';
        let installText = '⬇️ Обновить до актуальной версии';

        if (checking) {
            badgeText = 'Проверка…';
            badgeCls = 'checking';
            statusText = 'Проверяю последнюю версию на GitHub…';
        } else if (updateState.status === 'available') {
            badgeText = 'Доступно обновление';
            badgeCls = 'available';
            statusText = `Доступна новая версия ${updateState.latest}. Установлена: ${SCRIPT_VERSION}.`;
            installText = `⬇️ Обновить до ${updateState.latest}`;
        } else if (updateState.status === 'current') {
            badgeText = 'Актуальная версия';
            badgeCls = 'current';
            statusText = `Установлена актуальная версия ${SCRIPT_VERSION}.`;
        } else if (updateState.status === 'error') {
            badgeText = 'Ошибка проверки';
            badgeCls = 'error';
            statusText = 'Не удалось проверить обновления: ' + (updateState.error || 'нет связи с GitHub');
        }

        if (card) card.className = 'mp-upd-status-card ' + badgeCls;
        if (badge) {
            badge.textContent = badgeText;
            badge.className = 'mp-upd-badge ' + badgeCls;
        }
        if (status) status.textContent = statusText;
        if (meta) meta.textContent = updateState.checkedAt ? 'Последняя проверка: ' + formatDateTime(updateState.checkedAt) : '';
        if (checkBtn) {
            checkBtn.disabled = checking;
            checkBtn.textContent = checking ? '⏳ Проверяю…' : '🔄 Проверить обновления';
        }
        if (installBtn) {
            installBtn.disabled = checking;
            installBtn.textContent = checking ? '⏳ Проверяю…' : installText;
        }
        if (note) {
            if (updateState.pageOpenedAt && Date.now() - updateState.pageOpenedAt < 10 * 60 * 1000) {
                note.textContent = 'Страница обновления Tampermonkey открыта. Подтвердите установку в открывшейся вкладке — после этого обновите страницу сайта.';
            } else if (updateState.status === 'error') {
                note.textContent = `Проверьте, что файл ${UPDATE_FILE_NAME} загружен в ветку main репозитория и доступен по ссылке.`;
            } else {
                note.textContent = 'Проверка не заменяет автообновление Tampermonkey: браузер всё равно покажет страницу подтверждения установки.';
            }
        }
    }

    function checkForUpdates(opts) {
        const manual = !!(opts && opts.manual);
        if (updatesCheckPromise) return updatesCheckPromise;
        updateState.status = 'checking';
        updateState.error = '';
        updateState.pageOpenedAt = 0;
        refreshUpdatesUi();
        updatesCheckPromise = (async () => {
            try {
                const text = await fetchUpdateScriptText(UPDATE_SCRIPT_URL);
                const meta = parseUserscriptMeta(text);
                if (!meta.version) {
                    throw new Error(`в файле на GitHub не найден @version — проверьте, что ${UPDATE_FILE_NAME} загружен в репозиторий`);
                }
                const cmp = compareScriptVersions(meta.version, SCRIPT_VERSION);
                updateState = {
                    status: cmp > 0 ? 'available' : 'current',
                    latest: meta.version,
                    checkedAt: Date.now(),
                    error: '',
                    pageOpenedAt: 0
                };
                if (manual) {
                    showNotification(cmp > 0 ? `⬇️ Доступна версия ${meta.version}` : `✅ Установлена актуальная версия ${SCRIPT_VERSION}`, 'ok');
                }
            } catch (e) {
                updateState = {
                    status: 'error',
                    latest: '',
                    checkedAt: Date.now(),
                    error: String(e && e.message ? e.message : e || 'неизвестная ошибка'),
                    pageOpenedAt: 0
                };
                if (manual) showNotification('❌ Не удалось проверить обновления', 'err');
            } finally {
                updatesCheckPromise = null;
                refreshUpdatesUi();
            }
        })();
        return updatesCheckPromise;
    }

    function getUpdatesChangelogHtml() {
        return SCRIPT_CHANGELOG.map((entry, index) => {
            const isCurrent = entry.version === SCRIPT_VERSION;
            const items = (entry.items || []).map(text => `<li>${escHtml(text)}</li>`).join('');
            return `<details class="mp-upd-release${isCurrent ? ' is-current' : ''}"${index === 0 ? ' open' : ''}>
                <summary>
                    <span class="mp-upd-release-ver">v${escHtml(entry.version)}</span>
                    <span class="mp-upd-release-title">${escHtml(entry.title || '')}</span>
                    ${isCurrent ? '<span class="mp-upd-tag-current">установлена</span>' : ''}
                </summary>
                <div class="mp-upd-release-body">
                    <div class="mp-upd-release-date">${escHtml(entry.date || '')}</div>
                    <ul>${items}</ul>
                </div>
            </details>`;
        }).join('');
    }

    function buildUpdatesModalHtml() {
        return `
            <button type="button" class="mp-modal-close" id="mp-upd-close">✖ Закрыть</button>
            <div class="mp-brand-line">
                <div class="mp-brand-mark">MC</div>
                <div>
                    <div class="mp-brand-name">${escHtml(SCRIPT_NAME)}</div>
                    <div class="mp-brand-sub">центр обновлений · ${IS_TEST_BUILD ? 'тестовая сборка' : 'сборка'} <span class="mp-ver">${escHtml(SCRIPT_VERSION)}</span></div>
                </div>
            </div>
            <h2>Обновления</h2>
            <p class="mp-muted" style="margin-top:0;">Проверка идёт по файлу в GitHub. Обновление устанавливается через Tampermonkey: откроется его страница установки, где нужно подтвердить замену версии. Данные и настройки сохраняются.</p>
            ${IS_TEST_BUILD ? `<div class="mp-upd-test-note"><b>Тестовая сборка ${escHtml(SCRIPT_VERSION)} — устанавливается по желанию.</b> Она не заменяет стабильную версию 2.3. После установки обновления скрипт покажет уведомление об успешном автообновлении.</div>` : ''}
            <div class="mp-upd-status-card" id="mp-upd-card">
                <div class="mp-upd-status-top">
                    <div>
                        <div class="mp-upd-kicker">Установленная версия</div>
                        <div class="mp-upd-current">v${escHtml(SCRIPT_VERSION)}</div>
                    </div>
                    <span class="mp-upd-badge" id="mp-upd-badge">Не проверялось</span>
                </div>
                <div class="mp-upd-status-text" id="mp-upd-status"></div>
                <div class="mp-upd-meta" id="mp-upd-meta"></div>
                <div class="mp-upd-actions">
                    <button type="button" class="mp-tools-btn" id="mp-upd-check">🔄 Проверить обновления</button>
                    <button type="button" class="mp-tools-btn green" id="mp-upd-install">⬇️ Обновить до актуальной версии</button>
                </div>
                <div class="mp-upd-note" id="mp-upd-note"></div>
                <div class="mp-upd-manual"><a href="${escHtml(UPDATE_SCRIPT_URL)}" target="_blank" rel="noopener" id="mp-upd-direct">Открыть страницу обновления в Tampermonkey вручную</a>${IS_TEST_BUILD ? ` <span class="mp-upd-manual-sep">·</span> <a href="${escHtml(UPDATE_STABLE_URL)}" target="_blank" rel="noopener" id="mp-upd-stable">Перейти на стабильную ветку</a>` : ''}</div>
            </div>
            <h3>Патчноуты всех версий (${SCRIPT_CHANGELOG.length})</h3>
            <div class="mp-upd-changelog" id="mp-upd-changelog">${getUpdatesChangelogHtml()}</div>`;
    }

    function openUpdateInstallPage() {
        updateState.pageOpenedAt = Date.now();
        refreshUpdatesUi();
        let opened = null;
        try {
            opened = window.open(UPDATE_SCRIPT_URL, '_blank');
        } catch (e) {
            opened = null;
        }
        if (opened) {
            try { opened.opener = null; } catch (e) { /* ignore */ }
            showNotification('⬇️ Открыта страница обновления Tampermonkey — подтвердите установку', 'ok');
            return true;
        }
        showNotification('⬇️ Открываю страницу обновления Tampermonkey…', 'ok');
        window.location.href = UPDATE_SCRIPT_URL;
        return false;
    }

    async function initiateUpdate() {
        if (updatesCheckPromise) return;
        if (updateState.status === 'available') {
            openUpdateInstallPage();
            return;
        }
        if (updateState.status === 'current') {
            showNotification(`✅ Установлена актуальная версия ${SCRIPT_VERSION}`, 'ok');
            return;
        }
        await checkForUpdates({ silent: true });
        if (updateState.status === 'available') {
            updateState.pageOpenedAt = Date.now();
            refreshUpdatesUi();
            showNotification(`⬇️ Открываю обновление до ${updateState.latest}…`, 'ok');
            setTimeout(() => { window.location.href = UPDATE_SCRIPT_URL; }, 300);
        } else if (updateState.status === 'current') {
            showNotification(`✅ Установлена актуальная версия ${SCRIPT_VERSION}`, 'ok');
        } else if (updateState.status === 'error') {
            showNotification('❌ Не удалось проверить обновления: ' + (updateState.error || 'нет связи с GitHub'), 'err');
        }
    }

    function openUpdatesModal() {
        ensureBaseUI();
        const modal = document.getElementById('mp-updates-modal');
        if (!modal) return;
        modal.innerHTML = buildUpdatesModalHtml();
        showScriptModal('mp-updates-modal');
        modal.querySelector('#mp-upd-close').onclick = () => { modal.style.display = 'none'; };
        modal.querySelector('#mp-upd-check').onclick = () => { checkForUpdates({ manual: true }); };
        modal.querySelector('#mp-upd-install').onclick = () => { initiateUpdate(); };
        const direct = modal.querySelector('#mp-upd-direct');
        if (direct) {
            direct.addEventListener('click', () => {
                updateState.pageOpenedAt = Date.now();
                refreshUpdatesUi();
            });
        }
        refreshUpdatesUi();
        const stale = !updateState.checkedAt || Date.now() - updateState.checkedAt > 5 * 60 * 1000;
        if (updateState.status === 'idle' || stale) checkForUpdates({ silent: true });
    }

    // ---------- История ----------

    function openHistoryModal() {
        if (!moduleSettings.history) {
            showNotification('Модуль истории отключён в менеджере', 'warn');
            return;
        }
        ensureBaseUI();
        const modal = document.getElementById('mp-history-modal');
        if (!modal) return;

        const itemHistory = GM.get('mp_item_history', {});
        const now = Date.now();
        const all = Object.keys(itemHistory).map(k => itemHistory[k]).filter(Boolean);
        all.sort((a, b) => (getAcceptedTs(b) || 0) - (getAcceptedTs(a) || 0));

        const archived = all.filter(i => isItemArchived(i, now));
        const current = all.filter(i => !isItemArchived(i, now));
        const list = historyTab === 'archive' ? archived : current;

        let rows = '';
        if (!list.length) {
            rows = `<tr><td colspan="6" class="mp-table-empty">${historyTab === 'archive' ? 'Архив пуст' : 'Актуальных заказов нет'}</td></tr>`;
        } else {
            list.forEach((item, index) => {
                const issued = isItemIssued(item);
                const badge = issued
                    ? '<span class="mp-badge-issued">выдан</span>'
                    : '<span class="mp-badge-storage">на хранении</span>';
                const acceptedAt = item.acceptedAt || item.timestamp || '—';
                const issuedAt = item.issuedAt || '';
                const times = `<div style="font-size:11px;margin-top:3px;">Принят: ${escHtml(acceptedAt)}</div>` +
                    (issuedAt ? `<div style="font-size:11px;">Выдан: ${escHtml(issuedAt)}</div>` : '');
                const action = issued ? '' :
                    `<div style="display:flex;flex-direction:column;gap:5px;">
                        <button type="button" class="mp-history-open-btn mp-tools-btn" data-barcode="${escHtml(item.barcode)}" style="background:var(--mpc-success);border-color:var(--mpc-success);padding:5px 8px;font-size:11px;white-space:nowrap;">↗ Открыть выдачу</button>
                        <button type="button" class="mp-history-issue-btn mp-tools-btn" data-barcode="${escHtml(item.barcode)}" style="background:var(--mpc-violet);border-color:var(--mpc-violet);padding:5px 8px;font-size:11px;">Выдать вручную</button>
                    </div>`;

                rows += `<tr>
                    <td>${index + 1}</td>
                    <td><code>${escHtml(item.barcode || '')}</code></td>
                    <td><b>${escHtml(normalizeCellName(item.cell) || '—')}</b></td>
                    <td><div style="font-size:11px;line-height:1.35;">${safeInfoHtml(item.info)}</div></td>
                    <td>${badge}${times}</td>
                    <td>${action}</td>
                </tr>`;
            });
        }

        const tabStyle = (active) => `border:none;padding:8px 14px;border-radius:4px;font-weight:700;cursor:pointer;font-size:12px;margin-right:6px;` +
            (active ? 'background:var(--mpc-primary);border-color:var(--mpc-primary);color:#fff;' : 'background:var(--mpc-surface-3);color:var(--mpc-ink-2);border:1px solid var(--mpc-line);');

        modal.innerHTML = `
            <button type="button" class="mp-modal-close" id="mp-history-close">✖ Закрыть</button>
            <h2>🗂️ История ячеек и элементов</h2>
            <button type="button" id="mp-history-tab-current" style="${tabStyle(historyTab !== 'archive')}">📋 Актуальные (${current.length})</button>
            <button type="button" id="mp-history-tab-archive" style="${tabStyle(historyTab === 'archive')}">🗄️ Архив (${archived.length})</button>
            ${historyTab === 'archive'
                ? `<p style="font-size:12px;color:var(--mpc-ink-2);margin:8px 0 0 0;">Сюда попадают выданные заказы, принятые ${ARCHIVE_AFTER_DAYS} и более дней назад. Полная информация остаётся в «Базе получателей».</p>`
                : ''}
            <table class="mp-history-table">
                <thead><tr><th>#</th><th>Штрих-код</th><th>Ячейка</th><th>Информация</th><th>Статус</th><th>Действие</th></tr></thead>
                <tbody>${rows}</tbody>
            </table>`;

        showScriptModal('mp-history-modal');
        modal.querySelector('#mp-history-close').onclick = () => { modal.style.display = 'none'; };
        modal.querySelector('#mp-history-tab-current').onclick = () => { historyTab = 'current'; openHistoryModal(); };
        modal.querySelector('#mp-history-tab-archive').onclick = () => { historyTab = 'archive'; openHistoryModal(); };

        modal.querySelectorAll('.mp-history-issue-btn').forEach(btn => {
            btn.onclick = () => {
                const barcode = btn.getAttribute('data-barcode');
                if (!confirm(`Выдать вручную заказ ${barcode} и освободить ячейку?`)) return;
                manualIssueFromHistory(barcode);
                openHistoryModal();
            };
        });

        modal.querySelectorAll('.mp-history-open-btn').forEach(btn => {
            btn.onclick = async () => {
                const barcode = btn.getAttribute('data-barcode');
                const item = GM.get('mp_item_history', {})[barcode];
                if (!item) return;
                const old = btn.textContent;
                btn.disabled = true;
                btn.textContent = '…';
                const url = await resolveOrderUrl(item);
                if (url) {
                    window.location.href = url;
                } else {
                    btn.disabled = false;
                    btn.textContent = old;
                    alert('Заказ не найден в текущей выдаче. Возможно, он уже выдан или ещё не попал на баланс отделения.');
                }
            };
        });
    }

    // ---------- Касса ----------

    function buildCashHistoryRows() {
        const transactions = GM.get('mp_cash_transactions', []);
        const encashments = GM.get('mp_cash_encashments', []);
        const adjustments = GM.get('mp_cash_adjustments', []);
        const methodLabels = { cash: 'наличные', card: 'карта', qr: 'QR-код' };
        const entries = [];

        transactions.forEach(t => {
            entries.push({
                timestamp: t.timestamp,
                type: 'Поступление',
                cls: 'in',
                amount: t.amount,
                comment: `${methodLabels[t.method] || t.method}${t.note ? ', ' + t.note : (t.orderNum ? ', заказ ' + t.orderNum : '')}`
            });
        });
        encashments.forEach(e => {
            entries.push({
                timestamp: e.timestamp,
                type: 'Инкассация',
                cls: 'out',
                amount: -Math.abs(e.amount),
                comment: `Инкассация №${e.serial}`
            });
        });
        adjustments.forEach(a => {
            entries.push({
                timestamp: a.timestamp,
                type: a.amount >= 0 ? 'Корректировка (+)' : 'Корректировка (-)',
                cls: a.amount >= 0 ? 'in' : 'out',
                amount: a.amount,
                comment: ((a.method && a.method !== 'cash') ? methodLabels[a.method] + ': ' : '') + (a.note || '—')
            });
        });

        entries.sort((a, b) => b.timestamp - a.timestamp);
        const list = entries.slice(0, 200);
        if (!list.length) return '<tr><td colspan="4" class="mp-table-empty">История пуста</td></tr>';

        return list.map(e => {
            const sign = e.amount >= 0 ? '+' : '';
            const color = e.cls === 'in' ? 'var(--mpc-success)' : 'var(--mpc-danger)';
            return `<tr>
                <td>${escHtml(e.type)}</td>
                <td style="font-size:11px;white-space:nowrap;">${escHtml(new Date(e.timestamp).toLocaleString())}</td>
                <td style="color:${color};font-weight:700;white-space:nowrap;">${sign}${e.amount.toFixed(2)}р</td>
                <td style="font-size:12px;">${escHtml(e.comment)}</td>
            </tr>`;
        }).join('');
    }

    function computeCashTotals() {
        const day = todayRange();
        const dayTotals = sumTransactionsInRange(day.start, day.end);
        const state = getCashState();
        const weekStart = mondayOfWeek(Date.now());
        const weekTotals = sumTransactionsInRange(weekStart, Date.now());
        const sinceStart = state.lastEncashmentAt || weekStart;
        const sinceTotals = sumTransactionsInRange(sinceStart, Date.now());
        const allTime = sumTransactionsInRange(0, Date.now());
        const encashments = GM.get('mp_cash_encashments', []);
        const totalEncashments = encashments.reduce((acc, e) => acc + (Number(e.amount) || 0), 0);
        const cashBalance = allTime.cash + allTime.adjCash - totalEncashments;
        const cardSince = sinceTotals.card + sinceTotals.adjCard;
        const qrSince = sinceTotals.qr + sinceTotals.adjQr;
        return { dayTotals, weekTotals, cashBalance, cardSince, qrSince, state };
    }

    const cashView = {
        tab: 'operations',
        search: '',
        marketplace: '',
        method: '',
        period: 'all',
        from: '',
        to: '',
        sort: 'date_desc',
        group: 'day',
        selectedId: '',
        message: '',
        messageType: 'ok'
    };

    function cashCleanOrder(value) {
        return String(value || '')
            .replace(/^№\s*/i, '')
            .replace(/\s*товаров\s*$/i, '')
            .replace(/\s+/g, ' ')
            .trim();
    }

    function cashNorm(value) {
        return String(value || '').toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
    }

    function buildCashHistoryIndex() {
        const history = GM.get('mp_item_history', {});
        const byOrder = new Map();
        Object.keys(history || {}).forEach(key => {
            const item = history[key];
            if (!item) return;
            const info = parseItemInfo(item);
            const num = cashCleanOrder(item.parcelNumber || info.parcelNumber || '');
            if (!num) return;
            const ts = Number(item.issuedTs || item.acceptedTs || 0) || 0;
            const prev = byOrder.get(num);
            if (!prev || ts >= prev.__cashTs) {
                byOrder.set(num, Object.assign({}, item, { __cashTs: ts }));
            }
        });
        return { history, byOrder };
    }

    function enrichCashOperations() {
        const transactions = GM.get('mp_cash_transactions', []);
        const index = buildCashHistoryIndex();
        const list = [];
        (transactions || []).forEach(t => {
            if (!t) return;
            let historyItem = null;
            if (t.barcode && index.history[t.barcode]) {
                historyItem = index.history[t.barcode];
            } else {
                const orderNum = cashCleanOrder(t.orderNum || t.parcelNumber || '');
                if (orderNum) historyItem = index.byOrder.get(orderNum) || null;
            }
            const info = historyItem ? parseItemInfo(historyItem) : {};
            const orderNum = cashCleanOrder(t.orderNum || t.parcelNumber || (historyItem && historyItem.parcelNumber) || info.parcelNumber || '');
            let marketplace = t.marketplace || (historyItem && historyItem.marketplace) || info.marketplace || detectMarketplace(info.sender || '');
            if (!marketplace) marketplace = 'Другое';
            const note = String(t.note || '');
            const source = t.source || (/^Пакет/i.test(note) ? 'package' : 'sale');
            list.push({
                id: String(t.id || (t.timestamp + '_' + list.length)),
                timestamp: Number(t.timestamp) || 0,
                amount: Number(t.amount) || 0,
                method: ['cash', 'card', 'qr'].includes(t.method) ? t.method : 'cash',
                orderNum: orderNum,
                parcelNumber: cashCleanOrder(t.parcelNumber || info.parcelNumber || orderNum),
                parcelId: String(t.parcelId || ''),
                recipient: t.recipient || info.name || '',
                phone: t.phone || info.phone || '',
                marketplace: marketplace,
                marketplaceTitle: (MP_ROW_BADGES[marketplace] && MP_ROW_BADGES[marketplace].title) || marketplace,
                cell: normalizeCellName(t.cell || (historyItem && historyItem.cell) || ''),
                barcode: t.barcode || (historyItem && historyItem.barcode) || '',
                packages: Number(t.packages) || 0,
                comment: String(t.comment || t.note || ''),
                note: note,
                source: source,
                raw: t
            });
        });
        return list;
    }

    function cashPeriodRange() {
        const now = Date.now();
        const d = new Date(now);
        const dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
        const weekStart = cashWeekStart(now);
        const monthStart = new Date(d.getFullYear(), d.getMonth(), 1).getTime();
        if (cashView.period === 'today') return [dayStart, now + 1];
        if (cashView.period === 'week') return [weekStart, now + 1];
        if (cashView.period === 'month') return [monthStart, now + 1];
        if (cashView.period === 'custom') {
            const from = cashView.from ? new Date(cashView.from).getTime() : 0;
            const to = cashView.to ? new Date(cashView.to).getTime() + 59999 : now + 1;
            return [Number.isFinite(from) ? from : 0, Number.isFinite(to) ? to : now + 1];
        }
        return [0, Number.MAX_SAFE_INTEGER];
    }

    function cashPeriodLabel() {
        if (cashView.period === 'today') return 'Сегодня';
        if (cashView.period === 'week') return 'Текущая неделя';
        if (cashView.period === 'month') return 'Текущий месяц';
        if (cashView.period === 'custom') {
            return (cashView.from ? formatDateTime(new Date(cashView.from).getTime()) : 'начало') +
                ' — ' + (cashView.to ? formatDateTime(new Date(cashView.to).getTime()) : 'сейчас');
        }
        return 'Весь период';
    }

    function cashFilterOperations(ops) {
        const range = cashPeriodRange();
        const q = cashNorm(cashView.search);
        return (ops || []).filter(op => {
            if (op.timestamp < range[0] || op.timestamp > range[1]) return false;
            if (cashView.marketplace && op.marketplace !== cashView.marketplace) return false;
            if (cashView.method && op.method !== cashView.method) return false;
            if (q) {
                const hay = cashNorm([
                    op.orderNum, op.parcelNumber, op.recipient, op.phone, op.marketplace, op.marketplaceTitle,
                    op.cell, op.barcode, op.comment, op.note, op.source
                ].join(' '));
                if (hay.indexOf(q) === -1) return false;
            }
            return true;
        });
    }

    function sortCashOperations(ops) {
        const list = (ops || []).slice();
        const byText = (a, b) => String(a || '').localeCompare(String(b || ''), 'ru');
        if (cashView.sort === 'date_asc') list.sort((a, b) => a.timestamp - b.timestamp);
        else if (cashView.sort === 'amount_desc') list.sort((a, b) => b.amount - a.amount);
        else if (cashView.sort === 'amount_asc') list.sort((a, b) => a.amount - b.amount);
        else if (cashView.sort === 'recipient_asc') list.sort((a, b) => byText(a.recipient, b.recipient));
        else if (cashView.sort === 'marketplace_asc') list.sort((a, b) => byText(a.marketplace, b.marketplace));
        else if (cashView.sort === 'cell_asc') list.sort((a, b) => naturalCellSort(a.cell, b.cell));
        else if (cashView.sort === 'order_asc') list.sort((a, b) => byText(a.orderNum, b.orderNum));
        else list.sort((a, b) => b.timestamp - a.timestamp);
        return list;
    }

    function cashWeekStart(ts) {
        const d = new Date(ts);
        const mondayOffset = (d.getDay() + 6) % 7;
        return new Date(d.getFullYear(), d.getMonth(), d.getDate() - mondayOffset).getTime();
    }

    function cashMonthStart(ts) {
        const d = new Date(ts);
        return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
    }

    function cashSummary(ops) {
        const result = { count: 0, total: 0, cash: 0, card: 0, qr: 0, packages: 0, average: 0 };
        (ops || []).forEach(op => {
            result.count++;
            result.total += op.amount;
            result[op.method] += op.amount;
            result.packages += op.packages || 0;
        });
        result.average = result.count ? result.total / result.count : 0;
        return result;
    }

    function cashGroupInfo(op, group) {
        const ts = op.timestamp || 0;
        if (group === 'week') {
            const start = cashWeekStart(ts);
            return { label: formatDate(start) + ' — ' + formatDate(start + 6 * 86400000), sort: start };
        }
        if (group === 'month') {
            const start = cashMonthStart(ts);
            const d = new Date(start);
            return { label: d.toLocaleString('ru-RU', { month: 'long', year: 'numeric' }), sort: start };
        }
        if (group === 'marketplace') return { label: op.marketplace || 'Другое', sort: 0 };
        if (group === 'method') return { label: PAY_LABELS[op.method] || op.method, sort: 0 };
        if (group === 'cell') return { label: op.cell || 'Без ячейки', sort: 0 };
        if (group === 'recipient') return { label: op.recipient || 'Без получателя', sort: 0 };
        if (group === 'order') return { label: op.orderNum || 'Без номера', sort: 0 };
        if (group === 'source') return { label: op.source === 'package' ? 'Пакеты' : 'Выдачи', sort: 0 };
        const day = new Date(ts);
        const start = new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime();
        return { label: formatDate(ts), sort: start };
    }

    function cashBuildGroupedReport(ops, group) {
        const map = new Map();
        (ops || []).forEach(op => {
            const info = cashGroupInfo(op, group);
            if (!map.has(info.label)) {
                map.set(info.label, {
                    label: info.label, sort: info.sort, count: 0, total: 0,
                    cash: 0, card: 0, qr: 0, packages: 0, cells: new Set()
                });
            }
            const row = map.get(info.label);
            row.count++;
            row.total += op.amount;
            row[op.method] += op.amount;
            row.packages += op.packages || 0;
            if (op.cell) row.cells.add(op.cell);
        });
        const rows = Array.from(map.values()).map(row => {
            row.cellsCount = row.cells.size;
            row.average = row.count ? row.total / row.count : 0;
            return row;
        });
        if (group === 'day' || group === 'week' || group === 'month') {
            rows.sort((a, b) => b.sort - a.sort);
        } else {
            rows.sort((a, b) => b.total - a.total || a.label.localeCompare(b.label, 'ru'));
        }
        return rows;
    }

    function cashQuickBreakdown(ops, field) {
        const map = new Map();
        (ops || []).forEach(op => {
            let label = '';
            if (field === 'method') label = PAY_LABELS[op.method] || op.method;
            else if (field === 'marketplace') label = op.marketplace || 'Другое';
            else label = op.cell || 'Без ячейки';
            if (!map.has(label)) map.set(label, { label: label, count: 0, total: 0 });
            const row = map.get(label);
            row.count++;
            row.total += op.amount;
        });
        return Array.from(map.values()).sort((a, b) => b.total - a.total || a.label.localeCompare(b.label, 'ru'));
    }

    function cashOptions(items, selected) {
        return items.map(item => {
            const value = typeof item === 'string' ? item : item[0];
            const label = typeof item === 'string' ? item : item[1];
            return '<option value="' + escAttr(value) + '"' + (String(value) === String(selected) ? ' selected' : '') + '>' + escHtml(label) + '</option>';
        }).join('');
    }

    function cashCellHistoryHtml(cell, activeBarcode) {
        if (!cell) return '<div class="mp-cash-empty-note">Ячейка в операции не указана.</div>';
        const history = GM.get('mp_item_history', {});
        const target = normalizeCellName(cell);
        const rows = Object.keys(history || {}).map(key => history[key]).filter(item => {
            return item && normalizeCellName(item.cell) === target;
        }).map(item => {
            const info = parseItemInfo(item);
            return {
                item: item,
                info: info,
                ts: Number(item.issuedTs || item.acceptedTs || 0) || 0
            };
        }).sort((a, b) => b.ts - a.ts).slice(0, 8);
        if (!rows.length) return '<div class="mp-cash-empty-note">По ячейке ' + escHtml(cell) + ' записей нет.</div>';
        return '<div class="mp-cash-cell-history">' + rows.map(row => {
            const item = row.item;
            const status = item.status || '';
            const active = item.barcode && item.barcode === activeBarcode;
            return '<div class="mp-cash-cell-history-row' + (active ? ' active' : '') + '">' +
                '<div class="row-top"><code>' + escHtml(item.barcode || '') + '</code>' +
                '<span class="mp-cash-mini-status ' + (status === 'выдан' ? 'issued' : 'storage') + '">' + escHtml(status || '—') + '</span></div>' +
                '<div class="row-name">' + escHtml(row.info.name || '—') + '</div>' +
                '<div class="row-dates">Принят: ' + escHtml(item.acceptedAt || '—') +
                (item.issuedAt ? ' · Выдан: ' + escHtml(item.issuedAt) : '') + '</div>' +
                '</div>';
        }).join('') + '</div>';
    }

    function cashDetailHtml(op) {
        if (!op) {
            return '<div class="mp-cash-detail"><div class="mp-cash-detail-empty">Выберите операцию в таблице, чтобы увидеть данные чека, получателя и ячейки.</div></div>';
        }
        const cellNow = op.cell ? getCellCount(op.cell) : 0;
        const fields = [
            ['Заказ', op.orderNum || '—'],
            ['Получатель', op.recipient || '—'],
            ['Телефон', op.phone || '—'],
            ['Маркетплейс', op.marketplace || '—'],
            ['Ячейка', op.cell || '—'],
            ['Тип ячейки', op.cell ? (isCombinedCell(op.cell) ? 'Габарит+обычная' : (isBulkyCell(op.cell) ? 'Крупногабаритная' : (isGabCell(op.cell) ? 'Габаритная' : 'Обычная'))) : '—'],
            ['Сейчас в ячейке', op.cell ? cellNow + ' ' + placesWord(cellNow) : '—'],
            ['Штрих-код', op.barcode || '—'],
            ['Оплата', PAY_LABELS[op.method] || op.method],
            ['Время', formatDateTime(op.timestamp)],
            ['Пакеты', op.packages ? String(op.packages) + ' шт.' : '—'],
            ['Источник', op.source === 'package' ? 'Пакеты' : 'Выдача заказа'],
            ['Комментарий', op.comment || '—']
        ];
        return '<div class="mp-cash-detail">' +
            '<div class="mp-cash-detail-head"><div><div class="mp-cash-detail-kicker">Детали операции</div>' +
            '<div class="mp-cash-detail-title">' + escHtml(op.orderNum || 'Без номера') + '</div></div>' +
            '<span class="mp-cash-pay-badge ' + escHtml(op.method) + '">' + escHtml(PAY_LABELS[op.method] || op.method) + '</span></div>' +
            '<div class="mp-cash-detail-amount">' + cashMoney(op.amount) + ' ₽</div>' +
            '<div class="mp-cash-detail-grid">' + fields.map(field => {
                return '<div class="mp-cash-detail-item"><span>' + escHtml(field[0]) + '</span><b>' + escHtml(field[1]) + '</b></div>';
            }).join('') + '</div>' +
            '<div class="mp-cash-detail-sub">История ячейки ' + escHtml(op.cell || '—') + '</div>' +
            cashCellHistoryHtml(op.cell, op.barcode) +
            '</div>';
    }

    function cashOperationsContent(ops, filtered, selected) {
        const summary = cashSummary(filtered);
        if (!filtered.length) {
            return '<div class="mp-cash-empty-card"><b>Операции не найдены</b><span>Измените период, поиск или фильтры.</span></div>';
        }
        const rows = filtered.map(op => {
            const selectedClass = selected && op.id === selected.id ? ' selected' : '';
            const comment = op.comment || op.note || (op.source === 'package' ? 'Продажа пакетов' : '—');
            return '<tr data-cash-op="' + escAttr(op.id) + '" class="mp-cash-row' + selectedClass + '">' +
                '<td class="nowrap">' + escHtml(formatDateTime(op.timestamp)) + '</td>' +
                '<td class="nowrap"><b>' + escHtml(op.orderNum || '—') + '</b></td>' +
                '<td>' + escHtml(op.recipient || '—') + '</td>' +
                '<td class="nowrap">' + escHtml(op.phone || '—') + '</td>' +
                '<td class="nowrap">' + escHtml(op.marketplace || '—') + '</td>' +
                '<td class="nowrap">' + (op.cell ? '<span class="mp-cell-badge mp-cash-cell-badge">' + escHtml(op.cell) + '</span>' : '—') + '</td>' +
                '<td class="num"><b>' + cashMoney(op.amount) + ' ₽</b></td>' +
                '<td class="nowrap"><span class="mp-cash-pay-badge ' + escHtml(op.method) + '">' + escHtml(PAY_LABELS[op.method] || op.method) + '</span></td>' +
                '<td class="num">' + (op.packages ? escHtml(op.packages) + ' шт.' : '—') + '</td>' +
                '<td class="mp-cash-comment-cell">' + escHtml(comment) + '</td>' +
                '</tr>';
        }).join('');
        return '<div class="mp-cash-layout">' +
            '<div class="mp-cash-table-card">' +
            '<div class="mp-cash-card-head"><div><b>Операции кассы</b><span>' + escHtml(cashPeriodLabel()) +
            ' · показано ' + filtered.length + ' из ' + ops.length + '</span></div>' +
            '<div class="mp-cash-card-total">' + cashMoney(summary.total) + ' ₽</div></div>' +
            '<div class="mp-cash-table-wrap"><table class="mp-tools-table mp-cash-table"><thead><tr>' +
            '<th>Дата</th><th>Заказ</th><th>Получатель</th><th>Телефон</th><th>Маркетплейс</th>' +
            '<th>Ячейка</th><th>Сумма</th><th>Оплата</th><th>Пакеты</th><th>Комментарий</th>' +
            '</tr></thead><tbody>' + rows + '</tbody></table></div></div>' +
            cashDetailHtml(selected) +
            '</div>';
    }

    function cashReportsContent(ops, filtered) {
        const summary = cashSummary(filtered);
        const grouped = cashBuildGroupedReport(filtered, cashView.group);
        const reportRows = grouped.map(row => {
            return '<tr><td><b>' + escHtml(row.label) + '</b></td>' +
                '<td class="num">' + row.count + '</td>' +
                '<td class="num"><b>' + cashMoney(row.total) + ' ₽</b></td>' +
                '<td class="num">' + cashMoney(row.cash) + ' ₽</td>' +
                '<td class="num">' + cashMoney(row.card) + ' ₽</td>' +
                '<td class="num">' + (row.qr ? cashMoney(row.qr) + ' ₽' : '—') + '</td>' +
                '<td class="num">' + cashMoney(row.average) + ' ₽</td>' +
                '<td class="num">' + (row.packages ? row.packages + ' шт.' : '—') + '</td>' +
                '<td class="num">' + row.cellsCount + '</td></tr>';
        }).join('');
        const quick = (title, list) => {
            const body = list.length ? list.slice(0, 10).map(row => {
                return '<tr><td>' + escHtml(row.label) + '</td><td class="num">' + row.count + '</td><td class="num">' + cashMoney(row.total) + ' ₽</td></tr>';
            }).join('') : '<tr><td colspan="3" class="mp-table-empty">Нет данных</td></tr>';
            return '<div class="mp-cash-mini-card"><div class="mp-cash-card-head"><div><b>' + escHtml(title) + '</b></div></div>' +
                '<table class="mp-tools-table mp-cash-mini-table"><thead><tr><th>Группа</th><th>Операций</th><th>Сумма</th></tr></thead><tbody>' + body + '</tbody></table></div>';
        };
        return '<div class="mp-cash-report-summary">' +
            '<div class="mp-cash-report-stat"><span>Операций</span><b>' + summary.count + '</b></div>' +
            '<div class="mp-cash-report-stat"><span>Выручка</span><b>' + cashMoney(summary.total) + ' ₽</b></div>' +
            '<div class="mp-cash-report-stat"><span>Средний чек</span><b>' + cashMoney(summary.average) + ' ₽</b></div>' +
            '<div class="mp-cash-report-stat"><span>Наличные</span><b>' + cashMoney(summary.cash) + ' ₽</b></div>' +
            '<div class="mp-cash-report-stat"><span>Карта</span><b>' + cashMoney(summary.card) + ' ₽</b></div>' +
            '<div class="mp-cash-report-stat"><span>QR</span><b>' + cashMoney(summary.qr) + ' ₽</b></div>' +
            '<div class="mp-cash-report-stat"><span>Пакеты</span><b>' + summary.packages + ' шт.</b></div>' +
            '</div>' +
            '<div class="mp-cash-table-card">' +
            '<div class="mp-cash-card-head"><div><b>Сводная таблица</b><span>' + escHtml(cashPeriodLabel()) +
            ' · группировка: ' + escHtml(cashGroupLabel(cashView.group)) + '</span></div>' +
            '<div class="mp-cash-card-total">' + grouped.length + ' строк</div></div>' +
            '<div class="mp-cash-table-wrap"><table class="mp-tools-table mp-cash-table"><thead><tr>' +
            '<th>' + escHtml(cashGroupLabel(cashView.group)) + '</th><th>Операций</th><th>Выручка</th>' +
            '<th>Наличные</th><th>Карта</th><th>QR</th><th>Средний чек</th><th>Пакеты</th><th>Ячеек</th>' +
            '</tr></thead><tbody>' + (reportRows || '<tr><td colspan="9" class="mp-table-empty">Нет данных за выбранный период</td></tr>') +
            '</tbody></table></div></div>' +
            '<div class="mp-cash-quick-grid">' +
            quick('По способу оплаты', cashQuickBreakdown(filtered, 'method')) +
            quick('По маркетплейсам', cashQuickBreakdown(filtered, 'marketplace')) +
            quick('По ячейкам', cashQuickBreakdown(filtered, 'cell')) +
            '</div>';
    }

    function cashGroupLabel(group) {
        if (group === 'week') return 'Неделя';
        if (group === 'month') return 'Месяц';
        if (group === 'marketplace') return 'Маркетплейс';
        if (group === 'method') return 'Оплата';
        if (group === 'cell') return 'Ячейка';
        if (group === 'recipient') return 'Получатель';
        if (group === 'order') return 'Заказ';
        if (group === 'source') return 'Источник';
        return 'День';
    }

    function cashMessageHtml() {
        if (!cashView.message) return '';
        return '<div class="mp-cash-message ' + (cashView.messageType === 'err' ? 'err' : 'ok') + '">' +
            escHtml(cashView.message) + '</div>';
    }

    function cashEncashmentsContent(ops, state, totals) {
        const encashments = GM.get('mp_cash_encashments', []).slice().sort((a, b) => (Number(b.timestamp) || 0) - (Number(a.timestamp) || 0));
        const totalEncashed = encashments.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
        const cashBalance = totals.cashBalance;
        const rows = encashments.map(item => {
            const before = item.cashBefore !== undefined ? cashMoney(item.cashBefore) + ' ₽' : '—';
            const after = item.cashAfter !== undefined ? cashMoney(item.cashAfter) + ' ₽' : '—';
            return '<tr><td class="num"><b>№' + escHtml(item.serial || '—') + '</b></td>' +
                '<td class="nowrap">' + escHtml(item.timestamp ? formatDateTime(item.timestamp) : '—') + '</td>' +
                '<td class="num"><b>' + cashMoney(item.amount) + ' ₽</b></td>' +
                '<td>' + escHtml(item.note || '—') + '</td>' +
                '<td class="num">' + before + '</td><td class="num">' + after + '</td></tr>';
        }).join('');
        return '<div class="mp-cash-form-card">' +
            '<div class="mp-cash-card-head"><div><b>Новая инкассация №' + escHtml(state.encashmentSerial) + '</b>' +
            '<span>Наличные в кассе: ' + cashMoney(cashBalance) + ' ₽</span></div></div>' +
            '<div class="mp-cash-form-row">' +
            '<div class="mp-cash-field mp-cash-field-wide"><label>Сумма инкассации</label>' +
            '<input type="number" id="mp-cash-enc-amount" min="0" step="0.01" value="' + (cashBalance > 0 ? cashBalance.toFixed(2) : '') + '" placeholder="0,00"></div>' +
            '<button type="button" class="mp-tools-btn gray" id="mp-cash-enc-fill">Вся наличная сумма</button>' +
            '<div class="mp-cash-field mp-cash-field-grow"><label>Комментарий</label>' +
            '<input type="text" id="mp-cash-enc-note" placeholder="Например, сдача инкассатору"></div>' +
            '<button type="button" class="mp-tools-btn green" id="mp-cash-enc-submit">Провести инкассацию</button>' +
            '</div><div class="mp-cash-hint">Инкассация проводится здесь же, без всплывающих окон браузера. После операции номер увеличится автоматически.</div></div>' +
            '<div class="mp-cash-table-card"><div class="mp-cash-card-head"><div><b>История инкассаций</b>' +
            '<span>Всего: ' + encashments.length + ' · сумма: ' + cashMoney(totalEncashed) + ' ₽</span></div></div>' +
            '<div class="mp-cash-table-wrap"><table class="mp-tools-table mp-cash-table"><thead><tr>' +
            '<th>№</th><th>Дата</th><th>Сумма</th><th>Комментарий</th><th>Наличные до</th><th>После</th>' +
            '</tr></thead><tbody>' + (rows || '<tr><td colspan="6" class="mp-table-empty">Инкассаций пока нет</td></tr>') +
            '</tbody></table></div></div>';
    }

    function cashAdjustmentsContent() {
        const adjustments = GM.get('mp_cash_adjustments', []).slice().sort((a, b) => (Number(b.timestamp) || 0) - (Number(a.timestamp) || 0));
        const total = adjustments.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
        const rows = adjustments.map(item => {
            const amount = Number(item.amount) || 0;
            return '<tr><td class="nowrap">' + escHtml(item.timestamp ? formatDateTime(item.timestamp) : '—') + '</td>' +
                '<td class="num"><b class="' + (amount >= 0 ? 'mp-cash-plus' : 'mp-cash-minus') + '">' +
                (amount >= 0 ? '+' : '') + cashMoney(amount) + ' ₽</b></td>' +
                '<td class="nowrap">' + escHtml(PAY_LABELS[item.method] || item.method || 'cash') + '</td>' +
                '<td>' + escHtml(item.note || '—') + '</td></tr>';
        }).join('');
        return '<div class="mp-cash-form-card"><div class="mp-cash-card-head"><div><b>Корректировка кассы</b>' +
            '<span>Ручное изменение остатка с комментарием</span></div></div>' +
            '<div class="mp-cash-form-row">' +
            '<div class="mp-cash-field"><label>Сумма</label><input type="number" id="mp-cash-adj-amount" min="0" step="0.01" placeholder="0,00"></div>' +
            '<div class="mp-cash-field"><label>Способ</label><select id="mp-cash-adj-method">' +
            '<option value="cash">Наличные</option><option value="card">Карта</option><option value="qr">QR-код</option></select></div>' +
            '<div class="mp-cash-field mp-cash-field-grow"><label>Комментарий</label><input type="text" id="mp-cash-adj-note" placeholder="Причина корректировки"></div>' +
            '<button type="button" class="mp-tools-btn green" id="mp-cash-adj-add">Внести</button>' +
            '<button type="button" class="mp-tools-btn red" id="mp-cash-adj-sub">Списать</button>' +
            '</div></div>' +
            '<div class="mp-cash-table-card"><div class="mp-cash-card-head"><div><b>История корректировок</b>' +
            '<span>Всего: ' + adjustments.length + ' · итог: ' + (total >= 0 ? '+' : '') + cashMoney(total) + ' ₽</span></div></div>' +
            '<div class="mp-cash-table-wrap"><table class="mp-tools-table mp-cash-table"><thead><tr>' +
            '<th>Дата</th><th>Сумма</th><th>Способ</th><th>Комментарий</th></tr></thead><tbody>' +
            (rows || '<tr><td colspan="4" class="mp-table-empty">Корректировок пока нет</td></tr>') + '</tbody></table></div></div>';
    }

    function cashToolbarHtml(ops, filtered) {
        if (cashView.tab === 'encashments') {
            return '<div class="mp-cash-toolbar-info"><b>Инкассации</b><span>Форма проведения находится ниже. История хранится в расширении.</span></div>';
        }
        if (cashView.tab === 'adjustments') {
            return '<div class="mp-cash-toolbar-info"><b>Корректировки</b><span>Ручные изменения кассы с указанием способа и причины.</span></div>';
        }
        const markets = Array.from(new Set((ops || []).map(op => op.marketplace).filter(Boolean)))
            .sort((a, b) => String(a).localeCompare(String(b), 'ru'));
        const periods = [
            ['all', 'Весь период'], ['today', 'Сегодня'], ['week', 'Текущая неделя'],
            ['month', 'Текущий месяц'], ['custom', 'Свой период']
        ];
        const methods = [['', 'Все способы'], ['cash', 'Наличные'], ['card', 'Карта'], ['qr', 'QR-код']];
        const sortOptions = [
            ['date_desc', 'Сначала новые'], ['date_asc', 'Сначала старые'],
            ['amount_desc', 'Сумма: больше'], ['amount_asc', 'Сумма: меньше'],
            ['recipient_asc', 'Получатель А–Я'], ['marketplace_asc', 'Маркетплейс'],
            ['cell_asc', 'Ячейка'], ['order_asc', 'Номер заказа']
        ];
        const groupOptions = [
            ['day', 'По дням'], ['week', 'По неделям'], ['month', 'По месяцам'],
            ['marketplace', 'По маркетплейсам'], ['method', 'По способу оплаты'],
            ['cell', 'По ячейкам'], ['recipient', 'По получателям'], ['order', 'По заказам'], ['source', 'По источнику']
        ];
        const customDates = cashView.period === 'custom'
            ? '<div class="mp-cash-field"><label>С</label><input type="datetime-local" id="mp-cash-from" value="' + escAttr(cashView.from) + '"></div>' +
              '<div class="mp-cash-field"><label>По</label><input type="datetime-local" id="mp-cash-to" value="' + escAttr(cashView.to) + '"></div>'
            : '';
        return '<div class="mp-cash-toolbar-fields">' +
            '<div class="mp-cash-field mp-cash-search-field"><input type="text" id="mp-cash-search" placeholder="ФИО, заказ, телефон, маркетплейс, ячейка…" value="' + escAttr(cashView.search) + '" autocomplete="off"></div>' +
            '<div class="mp-cash-field"><select id="mp-cash-marketplace">' + cashOptions([['', 'Все маркетплейсы']].concat(markets.map(m => [m, m])), cashView.marketplace) + '</select></div>' +
            '<div class="mp-cash-field"><select id="mp-cash-method">' + cashOptions(methods, cashView.method) + '</select></div>' +
            '<div class="mp-cash-field"><select id="mp-cash-period">' + cashOptions(periods, cashView.period) + '</select></div>' +
            customDates +
            (cashView.tab === 'operations'
                ? '<div class="mp-cash-field"><select id="mp-cash-sort">' + cashOptions(sortOptions, cashView.sort) + '</select></div>'
                : '<div class="mp-cash-field"><select id="mp-cash-group">' + cashOptions(groupOptions, cashView.group) + '</select></div>') +
            '<button type="button" class="mp-tools-btn gray" id="mp-cash-reset-filters">Сбросить</button>' +
            '<button type="button" class="mp-tools-btn" id="mp-cash-export">CSV операций</button>' +
            (cashView.tab === 'reports' ? '<button type="button" class="mp-tools-btn" id="mp-cash-export-report">CSV таблицы</button>' : '') +
            '<span class="mp-cash-toolbar-count">Найдено: <b>' + filtered.length + '</b> из ' + ops.length + '</span>' +
            '</div>';
    }

    function cashDownloadCsv(filename, rows) {
        const text = rows.map(row => row.map(value => {
            return '"' + String(value == null ? '' : value).replace(/"/g, '""') + '"';
        }).join(';')).join('\r\n');
        const blob = new Blob(['\ufeff' + text], { type: 'text/csv;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    function cashExportOperations(ops) {
        const rows = [['Дата', 'Заказ', 'Получатель', 'Телефон', 'Маркетплейс', 'Ячейка', 'Штрих-код', 'Сумма', 'Оплата', 'Пакеты', 'Источник', 'Комментарий']];
        (ops || []).forEach(op => {
            rows.push([
                formatDateTime(op.timestamp), op.orderNum, op.recipient, op.phone, op.marketplace,
                op.cell, op.barcode, cashMoney(op.amount), PAY_LABELS[op.method] || op.method,
                op.packages || '', op.source === 'package' ? 'Пакеты' : 'Выдача', op.comment || ''
            ]);
        });
        cashDownloadCsv('cash-operations-' + todayKey() + '.csv', rows);
        showNotification('CSV с операциями сохранён', 'ok');
    }

    function cashExportReport(ops) {
        const grouped = cashBuildGroupedReport(ops, cashView.group);
        const rows = [[cashGroupLabel(cashView.group), 'Операций', 'Выручка', 'Наличные', 'Карта', 'QR', 'Средний чек', 'Пакеты', 'Ячеек']];
        grouped.forEach(row => {
            rows.push([
                row.label, row.count, cashMoney(row.total), cashMoney(row.cash), cashMoney(row.card),
                cashMoney(row.qr), cashMoney(row.average), row.packages, row.cellsCount
            ]);
        });
        cashDownloadCsv('cash-report-' + cashView.group + '-' + todayKey() + '.csv', rows);
        showNotification('CSV сводной таблицы сохранён', 'ok');
    }

    function openCashRegisterModal() {
        if (!moduleSettings.history) {
            showNotification('Модуль кассы отключён в менеджере', 'warn');
            return;
        }
        ensureBaseUI();
        const modal = document.getElementById('mp-cash-modal');
        if (!modal) return;
        modal.classList.add('mp-cash-full');
        cashView.message = '';
        renderCashModalContent();
        showScriptModal('mp-cash-modal');
    }

    function renderCashModalContent(options) {
        const modal = document.getElementById('mp-cash-modal');
        if (!modal) return;
        const opts = options || {};
        const prevContent = document.getElementById('mp-cash-content');
        const keepScroll = opts.keepScroll && prevContent ? prevContent.scrollTop : 0;

        modal.classList.add('mp-cash-full');
        modal.style.width = '';
        modal.style.height = '';

        const ops = enrichCashOperations();
        const filtered = sortCashOperations(cashFilterOperations(ops));
        const totals = computeCashTotals();
        const state = totals.state;
        const allTotals = sumTransactionsInRange(0, Date.now() + 86400000);
        const packages = getPackagesState();
        const averageAll = ops.length ? allTotals.total / ops.length : 0;
        const summary = cashSummary(filtered);

        let selected = null;
        if (cashView.tab === 'operations') {
            selected = filtered.find(op => op.id === cashView.selectedId) || filtered[0] || null;
            cashView.selectedId = selected ? selected.id : '';
        }

        let contentHtml = '';
        if (cashView.tab === 'reports') contentHtml = cashReportsContent(ops, filtered);
        else if (cashView.tab === 'encashments') contentHtml = cashEncashmentsContent(ops, state, totals);
        else if (cashView.tab === 'adjustments') contentHtml = cashAdjustmentsContent();
        else contentHtml = cashOperationsContent(ops, filtered, selected);

        const tabs = [
            ['operations', 'Операции', ops.length],
            ['reports', 'Отчёты и таблицы', filtered.length],
            ['encashments', 'Инкассации', GM.get('mp_cash_encashments', []).length],
            ['adjustments', 'Корректировки', GM.get('mp_cash_adjustments', []).length]
        ];
        const tabsHtml = tabs.map(tab => {
            const active = cashView.tab === tab[0] ? ' active' : '';
            return '<button type="button" class="mp-cash-tab' + active + '" data-cash-tab="' + tab[0] + '">' +
                escHtml(tab[1]) + (tab[2] !== '' ? ' <span class="mp-cash-tab-count">' + tab[2] + '</span>' : '') + '</button>';
        }).join('');

        const splitText = totals => 'нал ' + cashMoney(totals.cash + totals.adjCash) + ' ₽' +
            ' · карта ' + cashMoney(totals.card + totals.adjCard) + ' ₽' +
            ((totals.qr + totals.adjQr) ? ' · QR ' + cashMoney(totals.qr + totals.adjQr) + ' ₽' : '');

        modal.innerHTML =
            '<div class="mp-cash-shell">' +
            '<div class="mp-cash-head">' +
            '<div class="mp-cash-title"><div class="mp-brand-mark">MC</div>' +
            '<div><h2>Касса</h2><div class="mp-cash-sub">' + escHtml(SCRIPT_NAME) + ' · операций: ' + ops.length + ' · ' + formatDate(Date.now()) + '</div></div></div>' +
            '<div class="mp-cash-head-actions"><span class="mp-cash-pill">Инкассация №' + escHtml(state.encashmentSerial) + '</span>' +
            '<button type="button" class="mp-modal-close mp-cash-close" id="mp-cash-close">✕ Закрыть</button></div>' +
            '</div>' +
            '<div class="mp-cash-kpis">' +
            '<div class="mp-cash-kpi primary"><div class="label">Наличные в кассе</div><div class="value">' + cashMoney(totals.cashBalance) + ' ₽</div><div class="sub">с учётом корректировок</div></div>' +
            '<div class="mp-cash-kpi violet"><div class="label">Карта с инкассации</div><div class="value">' + cashMoney(totals.cardSince) + ' ₽</div><div class="sub">' + (totals.qrSince ? 'QR: ' + cashMoney(totals.qrSince) + ' ₽' : 'QR: 0,00 ₽') + '</div></div>' +
            '<div class="mp-cash-kpi"><div class="label">Сегодня</div><div class="value">' + cashMoney(totals.dayTotals.total) + ' ₽</div><div class="sub">' + splitText(totals.dayTotals) + '</div></div>' +
            '<div class="mp-cash-kpi amber"><div class="label">За неделю</div><div class="value">' + cashMoney(totals.weekTotals.total) + ' ₽</div><div class="sub">' + splitText(totals.weekTotals) + '</div></div>' +
            '<div class="mp-cash-kpi"><div class="label">За всё время</div><div class="value">' + cashMoney(allTotals.total) + ' ₽</div><div class="sub">операций: ' + ops.length + '</div></div>' +
            '<div class="mp-cash-kpi"><div class="label">Средний чек</div><div class="value">' + cashMoney(averageAll) + ' ₽</div><div class="sub">пакетов продано: ' + (Number(packages.sold) || 0) + ' шт.</div></div>' +
            '</div>' +
            '<div class="mp-cash-tabs">' + tabsHtml + '</div>' +
            '<div class="mp-cash-toolbar" id="mp-cash-toolbar">' + cashToolbarHtml(ops, filtered) + '</div>' +
            '<div class="mp-cash-content" id="mp-cash-content">' + cashMessageHtml() + contentHtml + '</div>' +
            '</div>';

        const closeBtn = document.getElementById('mp-cash-close');
        if (closeBtn) closeBtn.onclick = () => { modal.style.display = 'none'; };

        modal.querySelectorAll('[data-cash-tab]').forEach(btn => {
            btn.onclick = () => {
                cashView.tab = btn.getAttribute('data-cash-tab');
                cashView.message = '';
                renderCashModalContent();
            };
        });

        const search = document.getElementById('mp-cash-search');
        if (search) {
            search.oninput = () => {
                cashView.search = search.value;
                cashView.selectedId = '';
                renderCashModalContent({ focusId: 'mp-cash-search', caretEnd: true, keepScroll: true });
            };
        }
        const bindSelect = (id, field, after) => {
            const el = document.getElementById(id);
            if (!el) return;
            el.onchange = () => {
                cashView[field] = el.value;
                if (after) after();
                renderCashModalContent({ keepScroll: true });
            };
        };
        bindSelect('mp-cash-marketplace', 'marketplace', () => { cashView.selectedId = ''; });
        bindSelect('mp-cash-method', 'method', () => { cashView.selectedId = ''; });
        bindSelect('mp-cash-period', 'period', () => { cashView.selectedId = ''; });
        bindSelect('mp-cash-sort', 'sort', () => { cashView.selectedId = ''; });
        bindSelect('mp-cash-group', 'group');
        const fromInput = document.getElementById('mp-cash-from');
        if (fromInput) fromInput.onchange = () => { cashView.from = fromInput.value; renderCashModalContent({ keepScroll: true }); };
        const toInput = document.getElementById('mp-cash-to');
        if (toInput) toInput.onchange = () => { cashView.to = toInput.value; renderCashModalContent({ keepScroll: true }); };

        const resetBtn = document.getElementById('mp-cash-reset-filters');
        if (resetBtn) {
            resetBtn.onclick = () => {
                cashView.search = '';
                cashView.marketplace = '';
                cashView.method = '';
                cashView.period = 'all';
                cashView.from = '';
                cashView.to = '';
                cashView.sort = 'date_desc';
                cashView.selectedId = '';
                cashView.message = '';
                renderCashModalContent();
            };
        }
        const exportBtn = document.getElementById('mp-cash-export');
        if (exportBtn) exportBtn.onclick = () => cashExportOperations(filtered);
        const exportReportBtn = document.getElementById('mp-cash-export-report');
        if (exportReportBtn) exportReportBtn.onclick = () => cashExportReport(filtered);

        modal.querySelectorAll('[data-cash-op]').forEach(row => {
            row.onclick = () => {
                cashView.selectedId = row.getAttribute('data-cash-op');
                renderCashModalContent({ keepScroll: true });
            };
        });

        const encSubmit = document.getElementById('mp-cash-enc-submit');
        if (encSubmit) {
            const encInput = document.getElementById('mp-cash-enc-amount');
            const encNote = document.getElementById('mp-cash-enc-note');
            const fill = document.getElementById('mp-cash-enc-fill');
            if (fill) fill.onclick = () => {
                if (encInput) {
                    encInput.value = Math.max(0, totals.cashBalance).toFixed(2);
                    encInput.focus();
                    encInput.select();
                }
            };
            encSubmit.onclick = () => {
                const amount = toNumber(encInput ? encInput.value : 0);
                if (!(amount > 0)) {
                    cashView.message = 'Введите сумму инкассации больше нуля.';
                    cashView.messageType = 'err';
                    renderCashModalContent({ keepScroll: true });
                    return;
                }
                if (amount > totals.cashBalance + 0.01) {
                    cashView.message = 'Сумма больше остатка наличных в кассе (' + cashMoney(totals.cashBalance) + ' ₽).';
                    cashView.messageType = 'err';
                    renderCashModalContent({ keepScroll: true });
                    return;
                }
                const st = getCashState();
                const encashments = GM.get('mp_cash_encashments', []);
                const before = totals.cashBalance;
                const note = encNote ? String(encNote.value || '').trim() : '';
                encashments.push({
                    id: Date.now() + '_' + Math.random().toString(36).slice(2, 8),
                    serial: st.encashmentSerial,
                    amount: amount,
                    timestamp: Date.now(),
                    note: note,
                    cashBefore: before,
                    cashAfter: before - amount
                });
                GM.set('mp_cash_encashments', encashments);
                const finished = st.encashmentSerial;
                st.lastEncashmentAt = Date.now();
                st.encashmentSerial += 1;
                saveCashState(st);
                cashView.message = 'Инкассация №' + finished + ' на ' + cashMoney(amount) + ' ₽ проведена.';
                cashView.messageType = 'ok';
                showNotification('Инкассация №' + finished + ' на ' + cashMoney(amount) + ' ₽', 'ok');
                renderCashModalContent({ keepScroll: true });
            };
        }

        const adjAdd = document.getElementById('mp-cash-adj-add');
        const adjSub = document.getElementById('mp-cash-adj-sub');
        if (adjAdd || adjSub) {
            const amountInput = document.getElementById('mp-cash-adj-amount');
            const methodInput = document.getElementById('mp-cash-adj-method');
            const noteInput = document.getElementById('mp-cash-adj-note');
            const applyAdjustment = sign => {
                const amount = Math.abs(toNumber(amountInput ? amountInput.value : 0));
                if (!amount) {
                    cashView.message = 'Введите сумму корректировки.';
                    cashView.messageType = 'err';
                    renderCashModalContent({ keepScroll: true });
                    return;
                }
                addManualCashAdjustment(sign * amount, noteInput ? noteInput.value : '', methodInput ? methodInput.value : 'cash');
                cashView.message = (sign > 0 ? 'Внесено ' : 'Списано ') + cashMoney(amount) + ' ₽.';
                cashView.messageType = 'ok';
                renderCashModalContent({ keepScroll: true });
            };
            if (adjAdd) adjAdd.onclick = () => applyAdjustment(1);
            if (adjSub) adjSub.onclick = () => applyAdjustment(-1);
        }

        const newContent = document.getElementById('mp-cash-content');
        if (newContent && keepScroll) newContent.scrollTop = keepScroll;
        if (opts.focusId) {
            const focusEl = document.getElementById(opts.focusId);
            if (focusEl && typeof focusEl.focus === 'function') {
                focusEl.focus();
                if (opts.caretEnd && typeof focusEl.setSelectionRange === 'function') {
                    const len = String(focusEl.value || '').length;
                    try { focusEl.setSelectionRange(len, len); } catch (e) { /* ignore */ }
                }
            }
        }
    }

    // ============================================================
    // 15. ИНСТРУМЕНТЫ: ПАКЕТЫ, ИМПОРТ, ПОЛУЧАТЕЛИ
    // ============================================================

    function ensureToolsUI() {
        ensureStyles();
        const ids = ['mp-pack-modal', 'mp-import-modal', 'mp-clients-modal', 'mp-storage-modal'];
        ids.forEach(id => {
            if (document.getElementById(id)) return;
            const m = document.createElement('div');
            m.id = id;
            m.className = 'mp-modal';
            if (id === 'mp-clients-modal') m.style.width = '900px';
            else if (id === 'mp-storage-modal') m.style.width = '1000px';
            else if (id === 'mp-pack-modal') m.style.width = '560px';
            else m.style.width = '560px';
            document.body.appendChild(m);
        });
    }

    function addSidebarItem(boxCategory, id, label, handler) {
        if (document.getElementById(id)) return;
        const li = document.createElement('li');
        li.id = id;
        li.style.cssText = 'position:relative;line-height:45px;border-bottom:2px solid #fff;cursor:pointer;';
        li.innerHTML = `<a style="text-decoration:none;color:var(--mpc-ink);display:block;padding-left:15px;font-weight:bold;">${label}</a>`;
        li.onclick = (e) => { e.preventDefault(); handler(); };
        boxCategory.appendChild(li);
    }

    function openPackagesModal() {
        if (moduleSettings.tools === false) return;
        ensureToolsUI();
        renderPackagesModal();
        showScriptModal('mp-pack-modal');
    }

    function renderPackagesModal() {
        const modal = document.getElementById('mp-pack-modal');
        if (!modal) return;
        const st = getPackagesState();
        const log = GM.get('mp_packages_log', []).slice(-10).reverse();
        const typeLabels = { sale: 'Продажа', restock: 'Пополнение', correct: 'Корректировка' };

        const logRows = log.length
            ? log.map(l => {
                let detail = '';
                if (l.type === 'sale') detail = `${l.amount}р, ${PAY_LABELS[l.method] || l.method}`;
                const sign = l.type === 'sale' ? '−' : (l.qty >= 0 ? '+' : '');
                return `<tr>
                    <td>${escHtml(typeLabels[l.type] || l.type)}</td>
                    <td style="white-space:nowrap;">${escHtml(new Date(l.timestamp).toLocaleString())}</td>
                    <td><b>${sign}${l.qty} шт.</b></td>
                    <td>${escHtml(detail)}</td>
                </tr>`;
            }).join('')
            : '<tr><td colspan="4" class="mp-table-empty">Операций пока нет</td></tr>';

        const stockColor = st.stock <= 0 ? 'var(--mpc-danger)' : (st.stock <= 5 ? 'var(--mpc-warning)' : 'var(--mpc-success)');

        modal.innerHTML = `
            <button type="button" class="mp-modal-close" id="mp-pack-close">✖ Закрыть</button>
            <h2>📦 Пакеты</h2>
            <div class="mp-tools-stat">
                <div style="border-left-color:${stockColor};"><div class="label">На остатке</div><div class="value" style="color:${stockColor};">${st.stock} шт.</div></div>
                <div><div class="label">Цена за 1 шт.</div><div class="value">${st.price}р</div></div>
                <div style="border-left-color:var(--mpc-violet);"><div class="label">Продано всего</div><div class="value">${st.sold} шт.</div></div>
            </div>
            <div class="mp-tools-section">
                <h3>💰 Продажа (проводится через кассу)</h3>
                <div class="mp-tools-row">
                    <span>Количество:</span>
                    <input type="number" id="mp-pack-qty" min="1" step="1" value="1" />
                    <span>Итого: <b id="mp-pack-total">${st.price}р</b></span>
                </div>
                <div class="mp-tools-row">
                    <span>Оплата:</span>
                    <button type="button" class="mp-tools-btn pay ${packPayMethod === 'cash' ? 'active' : ''}" data-pay="cash">Наличные</button>
                    <button type="button" class="mp-tools-btn pay ${packPayMethod === 'card' ? 'active' : ''}" data-pay="card">Карта</button>
                    <button type="button" class="mp-tools-btn pay ${packPayMethod === 'qr' ? 'active' : ''}" data-pay="qr">QR-код</button>
                </div>
                <button type="button" class="mp-tools-btn green" id="mp-pack-sell" style="width:100%;padding:11px;font-size:14px;">✅ Продать и провести через кассу</button>
            </div>
            <div class="mp-tools-section">
                <h3>➕ Добавить на остаток</h3>
                <div class="mp-tools-row">
                    <input type="number" id="mp-pack-add-qty" min="1" step="1" placeholder="Кол-во" />
                    <button type="button" class="mp-tools-btn" id="mp-pack-add">Добавить</button>
                    <button type="button" class="mp-tools-btn gray" id="mp-pack-price">✏️ Цена</button>
                    <button type="button" class="mp-tools-btn gray" id="mp-pack-correct">✏️ Остаток</button>
                </div>
            </div>
            <div class="mp-tools-section">
                <h3>🕘 Последние операции</h3>
                <table class="mp-tools-table">
                    <thead><tr><th>Операция</th><th>Время</th><th>Кол-во</th><th>Детали</th></tr></thead>
                    <tbody>${logRows}</tbody>
                </table>
            </div>`;

        const qtyInput = modal.querySelector('#mp-pack-qty');
        const totalEl = modal.querySelector('#mp-pack-total');
        qtyInput.oninput = () => {
            const q = parseInt(qtyInput.value, 10);
            totalEl.innerText = (q > 0 ? Math.round(q * st.price * 100) / 100 : 0) + 'р';
        };

        modal.querySelector('#mp-pack-close').onclick = () => { modal.style.display = 'none'; };

        modal.querySelectorAll('.mp-tools-btn.pay').forEach(btn => {
            btn.onclick = () => {
                packPayMethod = btn.getAttribute('data-pay');
                modal.querySelectorAll('.mp-tools-btn.pay').forEach(b => b.classList.toggle('active', b === btn));
            };
        });

        modal.querySelector('#mp-pack-sell').onclick = () => {
            const qty = parseInt(qtyInput.value, 10);
            if (sellPackages(qty, packPayMethod)) renderPackagesModal();
        };
        modal.querySelector('#mp-pack-add').onclick = () => {
            const qty = parseInt(modal.querySelector('#mp-pack-add-qty').value, 10);
            if (addPackagesStock(qty)) renderPackagesModal();
        };
        modal.querySelector('#mp-pack-price').onclick = () => {
            const input = prompt('Новая цена за 1 пакет (р):', String(st.price));
            if (input === null) return;
            const price = toNumber(input);
            if (!(price > 0)) {
                alert('Некорректная цена.');
                return;
            }
            const cur = getPackagesState();
            cur.price = price;
            savePackagesState(cur);
            showNotification(`📦 Цена пакета: ${price}р`, 'ok');
            renderPackagesModal();
        };
        modal.querySelector('#mp-pack-correct').onclick = () => {
            const input = prompt('Точный остаток пакетов (шт.):', String(st.stock));
            if (input === null) return;
            const val = parseInt(input, 10);
            if (isNaN(val) || val < 0) {
                alert('Некорректное количество.');
                return;
            }
            setPackagesStock(val);
            renderPackagesModal();
        };
    }

    function openImportModal() {
        ensureToolsUI();
        renderImportModal();
        showScriptModal('mp-import-modal');
    }

    function renderImportModal() {
        const modal = document.getElementById('mp-import-modal');
        if (!modal) return;
        const prev = GM.get('mp_last_pre_import', null);
        const transfer = getLegacyTransferSummary();
        const hasTransferData = transfer.history || transfer.cash || transfer.cells || transfer.packages;
        const transferChips = [
            ['Заказов', transfer.history],
            ['Касса', transfer.cash],
            ['Ячеек', transfer.cells],
            ['Пакетов', transfer.packages]
        ].map(item => `<span class="mp-legacy-chip">${escHtml(item[0])}: <b>${escHtml(item[1])}</b></span>`).join('');

        modal.innerHTML = `
            <button type="button" class="mp-modal-close" id="mp-import-close">✖ Закрыть</button>
            <h2>📥 Импорт и перенос данных</h2>
            <div class="mp-legacy-box">
                <div class="mp-legacy-head"><b>⇄ Перенос из старого скрипта</b><span>Ассистент Multi-Point 2.0 → MultipointColor</span></div>
                <p class="mp-legacy-text">${hasTransferData
                    ? 'В этом скрипте уже есть данные (в том числе перенесённые из прежней версии). Если код заменён в том же скрипте Tampermonkey, переносить ничего не нужно — записи уже доступны.'
                    : 'В этом скрипте данных прежней версии пока нет. Загрузите резервную копию старого скрипта или файл переноса.'}</p>
                <div class="mp-legacy-counts">${transferChips}</div>
                <div class="mp-legacy-actions">
                    <button type="button" class="mp-tools-btn violet" id="mp-legacy-file">Выбрать копию старого скрипта</button>
                    <button type="button" class="mp-tools-btn gray" id="mp-legacy-bridge">Взять из буфера переноса</button>
                </div>
                <p class="mp-legacy-note">Старый скрипт: «Резервная копия» → скачать JSON. Здесь выберите этот файл: данные заменятся полностью, перед заменой сохранится точка отката.</p>
            </div>
            <p style="color:var(--mpc-ink-2);margin-top:12px;">Или выберите любой файл резервной копии (.json). Текущие данные будут <b>полностью заменены</b>.</p>
            <input type="file" id="mp-import-file" accept=".json,application/json" />
            <div id="mp-import-preview" style="margin-top:14px;"></div>
            ${prev ? `<div class="mp-tools-section">
                <h3>↩️ Откат</h3>
                <p style="color:var(--mpc-ink-2);margin:0 0 8px 0;">Состояние до последнего импорта сохранено (${escHtml(prev.createdAtLocal || '')}).</p>
                <button type="button" class="mp-tools-btn gray" id="mp-import-rollback">Вернуть состояние до импорта</button>
            </div>` : ''}`;

        modal.querySelector('#mp-import-close').onclick = () => { modal.style.display = 'none'; };

        const preview = modal.querySelector('#mp-import-preview');
        const fileInput = modal.querySelector('#mp-import-file');

        const showPreview = (res, sourceLabel) => {
            const rows = summarizeBackupData(res.data)
                .map(r => `<tr><td>${escHtml(r[0])}</td><td><b>${escHtml(r[1])}</b></td></tr>`).join('');
            const source = sourceLabel || 'файл';
            preview.innerHTML = `
                <div class="mp-import-preview-box">
                    <div class="mp-import-preview-title">Проверка: ${escHtml(source)}</div>
                    <div style="margin-bottom:6px;color:var(--mpc-ink-2);font-size:12px;">Копия от: <b>${escHtml(res.meta.createdAtLocal || res.meta.createdAt || '—')}</b></div>
                    <table class="mp-tools-table"><tbody>${rows}</tbody></table>
                    <button type="button" class="mp-tools-btn red" id="mp-import-apply" style="width:100%;margin-top:12px;padding:11px;font-size:14px;">⚠️ Заменить данные данными из копии</button>
                </div>`;
            preview.querySelector('#mp-import-apply').onclick = () => {
                if (!confirm('Текущие данные будут заменены данными из копии. Продолжить?')) return;
                applyBackupData(res.data);
            };
            preview.scrollIntoView({ block: 'nearest' });
        };

        const readBackupFile = file => {
            if (!file) return;
            const reader = new FileReader();
            reader.onerror = () => { preview.innerHTML = '<b style="color:var(--mpc-danger);">Не удалось прочитать файл.</b>'; };
            reader.onload = () => {
                let parsed;
                try {
                    parsed = JSON.parse(reader.result);
                } catch (e) {
                    preview.innerHTML = '<b style="color:var(--mpc-danger);">Файл повреждён: это не корректный JSON.</b>';
                    return;
                }
                const res = validateBackup(parsed);
                if (!res.ok) {
                    preview.innerHTML = `<b style="color:var(--mpc-danger);">${escHtml(res.error)}</b>`;
                    return;
                }
                showPreview(res, file.name || 'файл резервной копии');
            };
            reader.readAsText(file);
        };

        fileInput.onchange = () => readBackupFile(fileInput.files && fileInput.files[0]);

        const legacyFileBtn = modal.querySelector('#mp-legacy-file');
        if (legacyFileBtn) legacyFileBtn.onclick = () => fileInput.click();

        const legacyBridgeBtn = modal.querySelector('#mp-legacy-bridge');
        if (legacyBridgeBtn) {
            legacyBridgeBtn.onclick = () => {
                let raw = '';
                let bridgeKey = '';
                for (const key of LEGACY_BRIDGE_KEYS) {
                    try {
                        const val = localStorage.getItem(key);
                        if (val) { raw = val; bridgeKey = key; break; }
                    } catch (e) { /* ignore */ }
                }
                if (!raw) {
                    showNotification('Буфер переноса пуст. Загрузите JSON старой резервной копии.', 'warn');
                    return;
                }
                let parsed;
                try {
                    parsed = JSON.parse(raw);
                } catch (e) {
                    showNotification('Буфер переноса повреждён.', 'err');
                    return;
                }
                let payload = parsed;
                if (payload && payload.app !== BACKUP_FORMAT) {
                    if (payload.data && typeof payload.data === 'object') {
                        payload = Object.assign({}, payload, { app: BACKUP_FORMAT });
                    } else if (payload && typeof payload === 'object') {
                        payload = { app: BACKUP_FORMAT, formatVersion: 1, createdAtLocal: 'буфер переноса', data: payload };
                    }
                }
                const res = validateBackup(payload);
                if (!res.ok) {
                    showNotification(res.error, 'err');
                    return;
                }
                showPreview(res, 'буфер переноса (' + bridgeKey + ')');
            };
        }

        const rollback = modal.querySelector('#mp-import-rollback');
        if (rollback) {
            rollback.onclick = () => {
                const res = validateBackup(prev);
                if (!res.ok) {
                    alert(res.error);
                    return;
                }
                if (!confirm('Вернуть данные, которые были до последнего импорта? Текущие данные будут заменены.')) return;
                applyBackupData(res.data);
            };
        }
    }

    // ---------- Адресное хранение: обзор занятых ячеек ----------

    function placesWord(n) {
        const a = Math.abs(Number(n) || 0) % 100;
        const b = a % 10;
        if (a > 10 && a < 20) return 'мест';
        if (b === 1) return 'место';
        if (b >= 2 && b <= 4) return 'места';
        return 'мест';
    }

    function ordersWord(n) {
        const a = Math.abs(Number(n) || 0) % 100;
        const b = a % 10;
        if (a > 10 && a < 20) return 'заказов';
        if (b === 1) return 'заказ';
        if (b >= 2 && b <= 4) return 'заказа';
        return 'заказов';
    }

    function naturalCellSort(a, b) {
        const ma = String(a).match(/^(\d+)(.*)$/);
        const mb = String(b).match(/^(\d+)(.*)$/);
        if (ma && mb) {
            const na = parseInt(ma[1], 10);
            const nb = parseInt(mb[1], 10);
            if (na !== nb) return na - nb;
            return String(ma[2]).localeCompare(String(mb[2]), 'ru');
        }
        return String(a).localeCompare(String(b), 'ru');
    }

    function getCellItems(cellName) {
        const target = normalizeCellName(cellName);
        const history = GM.get('mp_item_history', {});
        return Object.keys(history)
            .map(k => history[k])
            .filter(it => it && itemOccupiesCell(it, target) && !isItemIssued(it))
            .sort((a, b) => (getAcceptedTs(b) || 0) - (getAcceptedTs(a) || 0));
    }

    function openStorageOverviewModal() {
        if (moduleSettings.tools === false) return;
        ensureToolsUI();
        renderStorageOverviewModal();
        showScriptModal('mp-storage-modal');
    }

    function renderStorageOverviewModal() {
        const modal = document.getElementById('mp-storage-modal');
        if (!modal) return;

        const occupied = getOccupiedCells();
        const historyCounts = getHistoryCellCounts();
        const cellCount = (name) => {
            const key = normalizeCellName(name);
            return Math.max(
                (occupied[key] && occupied[key].count) || 0,
                historyCounts[key] || 0
            );
        };

        const nameSet = new Set();
        Object.keys(occupied).concat(Object.keys(historyCounts)).forEach(raw => {
            const name = normalizeCellName(raw);
            if (name) nameSet.add(name);
        });
        const names = Array.from(nameSet)
            .filter(name => cellCount(name) > 0)
            .sort(naturalCellSort);
        const cells = names.map(name => {
            const items = getCellItems(name);
            const count = cellCount(name);
            return {
                name: name,
                count: count,
                items: items,
                // Если есть детали — считаем по ним, иначе по счётчику
                displayCount: items.length || count
            };
        });

        const totalPlaces = cells.reduce((n, c) => n + c.displayCount, 0);
        const totalItems = cells.reduce((n, c) => n + c.items.length, 0);

        let cardsHtml = '';
        if (!cells.length) {
            cardsHtml = '<div class="mp-storage-empty">Занятых ячеек нет. Добавьте позицию вручную или примите заказ на сайте.</div>';
        } else {
            cells.forEach(cell => {
                const itemsHtml = cell.items.length
                    ? cell.items.map(it => {
                        const p = parseItemInfo(it);
                        return `<tr>
                            <td><code>${escHtml(it.barcode)}</code></td>
                            <td>${escHtml(p.name || '—')}</td>
                            <td style="font-size:11px;white-space:nowrap;">${escHtml(p.phone || '—')}</td>
                            <td style="font-size:11px;white-space:nowrap;">${escHtml(it.acceptedAt || '—')}</td>
                            <td>
                                <div style="display:flex;gap:5px;flex-wrap:wrap;">
                                    <button type="button" class="mp-tools-btn mp-storage-open-btn" data-barcode="${escHtml(it.barcode)}" style="background:var(--mpc-success);border-color:var(--mpc-success);padding:4px 7px;font-size:11px;">↗ Выдача</button>
                                    <button type="button" class="mp-tools-btn mp-storage-issue-btn" data-barcode="${escHtml(it.barcode)}" style="background:var(--mpc-violet);border-color:var(--mpc-violet);padding:4px 7px;font-size:11px;">Выдать</button>
                                </div>
                            </td>
                        </tr>`;
                    }).join('')
                    : `<tr><td colspan="5" class="mp-table-empty">Детали по позициям не найдены. Ячейка учитывается по счётчику; можно освободить вручную.</td></tr>`;

                const countLabel = `${cell.displayCount} ${placesWord(cell.displayCount)}`;

                cardsHtml += `<div class="mp-storage-cell" data-cell="${escHtml(cell.name)}">
                    <div class="mp-storage-cell-head">
                        <div><b>${escHtml(cell.name)}</b><span class="mp-storage-count">${escHtml(countLabel)}</span></div>
                        <div class="mp-storage-cell-actions">
                            <button type="button" class="mp-tools-btn mp-storage-add-btn" data-cell="${escHtml(cell.name)}" style="padding:5px 8px;font-size:11px;">➕ В эту ячейку</button>
                            <button type="button" class="mp-tools-btn red mp-storage-clear-btn" data-cell="${escHtml(cell.name)}" style="padding:5px 8px;font-size:11px;">Освободить</button>
                        </div>
                    </div>
                    <div class="mp-storage-cell-body">
                        <table class="mp-tools-table">
                            <thead><tr><th>Штрих-код</th><th>Получатель</th><th>Телефон</th><th>Принят</th><th>Действия</th></tr></thead>
                            <tbody>${itemsHtml}</tbody>
                        </table>
                    </div>
                </div>`;
            });
        }

        modal.innerHTML = `
            <button type="button" class="mp-modal-close" id="mp-storage-close">✖ Закрыть</button>
            <h2>🗄️ Адресное хранение</h2>
            <p style="color:var(--mpc-ink-2);margin-top:0;">Заполненные ячейки по данным расширения. «Выдать» обновляет учёт расширения, «Открыть выдачу» ведёт на страницу заказа сайта.</p>

            <div class="mp-tools-stat">
                <div><div class="label">Занятых ячеек</div><div class="value">${cells.length}</div></div>
                <div style="border-left-color:var(--mpc-success);"><div class="label">Мест на хранении</div><div class="value" style="color:var(--mpc-success);">${totalPlaces}</div></div>
                <div style="border-left-color:var(--mpc-violet);"><div class="label">Позиций с деталями</div><div class="value" style="color:var(--mpc-violet);">${totalItems}</div></div>
            </div>

            <div class="mp-storage-add-box">
                <div class="mp-storage-add-title">➕ Добавить позицию вручную</div>
                <div class="mp-storage-add-row">
                    <input type="text" id="mp-storage-add-cell" placeholder="Ячейка" style="max-width:110px;" />
                    <input type="text" id="mp-storage-add-barcode" placeholder="Штрих-код / номер места" />
                    <input type="text" id="mp-storage-add-name" placeholder="Получатель (ФИО)" />
                    <input type="text" id="mp-storage-add-phone" placeholder="Телефон" style="max-width:170px;" />
                    <button type="button" class="mp-tools-btn green" id="mp-storage-add-submit">Добавить</button>
                </div>
                <button type="button" class="mp-tools-btn gray" id="mp-storage-recalc" style="margin-top:8px;">↻ Пересчитать счётчики по истории</button>
                <div class="mp-storage-note" style="padding:8px 0 0 0;">Добавляет позицию в учёт расширения. На сайте ячейку нужно назначить отдельно.</div>
            </div>

            <div id="mp-storage-cells">${cardsHtml}</div>`;

        modal.querySelector('#mp-storage-close').onclick = () => { modal.style.display = 'none'; };

        const cellInput = modal.querySelector('#mp-storage-add-cell');
        const barcodeInput = modal.querySelector('#mp-storage-add-barcode');
        const nameInput = modal.querySelector('#mp-storage-add-name');
        const phoneInput = modal.querySelector('#mp-storage-add-phone');

        if (cellInput && !cellInput.value && activeAcceptCell) {
            cellInput.value = activeAcceptCell;
        }

        modal.querySelector('#mp-storage-add-submit').onclick = () => {
            const ok = addManualStorageItem(
                cellInput.value.trim(),
                barcodeInput.value.trim(),
                nameInput.value.trim(),
                phoneInput.value.trim()
            );
            if (ok) {
                const keepCell = cellInput.value.trim();
                renderStorageOverviewModal();
                const newCell = document.getElementById('mp-storage-add-cell');
                const newBarcode = document.getElementById('mp-storage-add-barcode');
                if (newCell) newCell.value = keepCell;
                if (newBarcode) newBarcode.focus();
            }
        };

        const recalcBtn = modal.querySelector('#mp-storage-recalc');
        if (recalcBtn) {
            recalcBtn.onclick = () => {
                rebuildOccupiedCounts();
                renderStorageOverviewModal();
            };
        }

        modal.querySelectorAll('.mp-storage-add-btn').forEach(btn => {
            btn.onclick = () => {
                cellInput.value = btn.getAttribute('data-cell') || '';
                cellInput.focus();
                barcodeInput.focus();
            };
        });

        modal.querySelectorAll('.mp-storage-clear-btn').forEach(btn => {
            btn.onclick = () => {
                const cell = btn.getAttribute('data-cell');
                if (!confirm(`Освободить ячейку ${cell}? Все позиции в ней будут отмечены как выданные.`)) return;
                clearStorageCell(cell);
                renderStorageOverviewModal();
            };
        });

        modal.querySelectorAll('.mp-storage-issue-btn').forEach(btn => {
            btn.onclick = () => {
                const barcode = btn.getAttribute('data-barcode');
                const item = GM.get('mp_item_history', {})[barcode];
                if (!item) return;
                const cellName = normalizeCellName(item.cell);
                if (!confirm(`Выдать ${barcode} из ячейки ${cellName}?`)) return;
                releaseItems([barcode], cellName);
                showNotification(`✅ ${barcode} выдан, ячейка ${cellName} обновлена`, 'ok');
                renderStorageOverviewModal();
            };
        });

        modal.querySelectorAll('.mp-storage-open-btn').forEach(btn => {
            btn.onclick = async () => {
                const barcode = btn.getAttribute('data-barcode');
                const item = GM.get('mp_item_history', {})[barcode];
                if (!item) return;
                const old = btn.textContent;
                btn.disabled = true;
                btn.textContent = '…';
                const url = await resolveOrderUrl(item);
                if (url) {
                    window.location.href = url;
                } else {
                    btn.disabled = false;
                    btn.textContent = old;
                    alert('Заказ не найден в текущей выдаче. Возможно, он уже выдан или ещё не попал на баланс отделения.');
                }
            };
        });
    }

    function rebuildOccupiedCounts() {
        const history = GM.get('mp_item_history', {});
        const occupied = getOccupiedCells();
        const active = Object.keys(history)
            .map(k => history[k])
            .filter(it => it && it.cell && !isItemIssued(it));

        // Снимаем счётчики во всех ячейках, которые встречаются в истории:
        // включая ячейки только с выданными позициями, чтобы старый счётчик не остался.
        // Ячейки без истории не трогаем — по ним нет данных.
        const historyCells = new Set();
        Object.keys(history).forEach(k => {
            const it = history[k];
            if (!it) return;
            getItemCellKeys(it).forEach(cell => historyCells.add(cell));
        });
        rebuildOccupiedForCells(occupied, {}, historyCells);

        active.forEach(it => getItemCellKeys(it).forEach(cell => bumpCell(occupied, cell, +1, it)));
        saveOccupiedCells(occupied);
        showNotification('↻ Счётчики ячеек пересчитаны по истории', 'ok');
    }

    function addManualStorageItem(cell, barcode, name, phone) {
        const cellName = normalizeCellName(cell);
        if (!cellName) {
            alert('Укажите ячейку.');
            return false;
        }
        if (!barcode) {
            alert('Укажите штрих-код или номер места.');
            return false;
        }

        const history = GM.get('mp_item_history', {});
        const existing = history[barcode];
        if (existing && !isItemIssued(existing)) {
            alert(`Этот штрих-код уже на хранении в ячейке ${existing.cell || '—'}.`);
            return false;
        }

        const lines = [];
        if (name) lines.push('Получатель: ' + name);
        if (phone) lines.push('Телефон: ' + phone);
        const info = lines.map(escHtml).join('<br>');
        const now = Date.now();

        const item = {
            barcode: barcode,
            cell: cellName,
            info: info,
            status: 'принят на хранение',
            acceptedAt: new Date().toLocaleString(),
            acceptedTs: now,
            marketplace: 'Другое',
            parcelNumber: '',
            parcelId: '',
            companyId: '',
            issuedAt: null,
            issuedTs: null,
            manual: true
        };
        const extraCells = getCellExtraCells(cellName);
        if (extraCells.length) item.extraCells = extraCells;

        history[barcode] = item;
        const occupied = getOccupiedCells();
        getCellOccupancyKeys(cellName).forEach(key => bumpCell(occupied, key, +1, item));
        GM.set('mp_item_history', history);
        saveOccupiedCells(occupied);
        showNotification(`✅ ${barcode} добавлен в ячейку ${cellName}`, 'ok');
        return true;
    }

    function clearStorageCell(cell) {
        const name = normalizeCellName(cell);
        const items = getCellItems(name);
        const barcodes = items.map(it => it.barcode);
        if (barcodes.length) releaseItems(barcodes, name);

        const occupied = getOccupiedCells();
        Object.keys(occupied).forEach(key => {
            if (normalizeCellName(key) === name) delete occupied[key];
        });

        saveOccupiedCells(occupied);
        showNotification(`🗄️ Ячейка ${name} освобождена`, 'warn');
    }

    // ---------- База получателей ----------

    function parseItemInfo(item) {
        const lines = String(item.info || '')
            .replace(/<br\s*\/?>/gi, '\n')
            .split('\n')
            .map(s => s.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim())
            .filter(Boolean);
        const get = (label) => {
            const line = lines.find(x => x.toLowerCase().indexOf(label.toLowerCase()) === 0);
            return line ? line.slice(label.length).trim() : '';
        };
        const name = get('Получатель:');
        const phone = get('Телефон:');
        const sender = get('Отправитель:');
        const parcelNumber = get('Номер поставщика:') || get('Заказ:');
        const sumRaw = get('Сумма к оплате:');
        let sum = null;
        if (sumRaw) {
            const m = sumRaw.match(/-?\d[\d\s\u00a0]*(?:[.,]\d+)?/);
            if (m) {
                const n = toNumber(m[0]);
                if (n) sum = n;
            }
        }
        const marketplace = (item.marketplace && item.marketplace !== 'Другое')
            ? item.marketplace
            : detectMarketplace(sender + ' ' + lines.join(' '));
        return { name, phone, sender, sum, sumRaw, marketplace, parcelNumber };
    }

    function normPersonName(name) {
        return String(name || '').toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
    }

    function normPersonPhone(phone) {
        const d = digitsOnly(phone);
        return d.length >= 10 ? d.slice(-10) : '';
    }

    // Другие активные заказы того же получателя (по телефону, затем по ФИО)
    function findOtherItemsForRecipient(item, excludeBarcode) {
        if (!item) return [];
        const history = GM.get('mp_item_history', {});
        const target = parseItemInfo(item);
        const tName = normPersonName(target.name);
        const tPhone = normPersonPhone(target.phone);
        if (!tName && !tPhone) return [];

        return Object.keys(history)
            .map(k => history[k])
            .filter(it => it && it.barcode && it.barcode !== excludeBarcode && !isItemIssued(it) && it.cell)
            .filter(it => {
                const p = parseItemInfo(it);
                if (tPhone && normPersonPhone(p.phone) === tPhone) return true;
                if (tName.length >= 5 && normPersonName(p.name) === tName) return true;
                return false;
            })
            .sort((a, b) => (getAcceptedTs(b) || 0) - (getAcceptedTs(a) || 0));
    }

    // Подставляет ячейку, где уже лежит заказ этого же человека
    function suggestCellForRecipient(item, opts) {
        if (moduleSettings.recipientCellSuggest === false) return '';
        const options = opts || {};
        const others = findOtherItemsForRecipient(item, item && item.barcode);
        if (!others.length) return '';

        const other = others[0];
        const cell = normalizeCellName(other.cell);
        if (!cell || isCombinedCell(cell) || isGabCell(cell)) return '';
        const p = parseItemInfo(item);
        const otherP = parseItemInfo(other);
        const who = p.name || otherP.name || 'получателя';

        if (cell && cell !== activeAcceptCell) {
            setActiveAcceptCell(cell, { silent: true });
        }
        showNotification(`⚠️ У ${who} уже лежит заказ в ячейке ${cell}. Ячейка подставлена: ${cell}`, 'warn');
        return cell;
    }

    // Поиск страницы выдачи заказа: сначала по сохранённым parcel_id,
    // затем по списку текущей выдачи сайта.
    async function resolveOrderUrl(item) {
        if (!item) return '';
        if (item.parcelId && item.companyId) {
            return `${location.origin}/index.php?route=parcel/balance/update&company_id=${encodeURIComponent(item.companyId)}&parcel_id=${encodeURIComponent(item.parcelId)}`;
        }

        const info = parseItemInfo(item);
        const num = String(item.parcelNumber || info.parcelNumber || '').replace(/\s*товаров\s*$/i, '').trim();
        const barcode = String(item.barcode || '').trim();

        try {
            const response = await PAGE.fetch('index.php?route=parcel/balance/getDefaultParcels', {
                headers: { 'X-Requested-With': 'XMLHttpRequest' },
                credentials: 'same-origin'
            });
            const json = await response.json();
            const list = (json && json.parcels) || {};
            const found = Object.keys(list).map(k => list[k]).find(p => {
                if (!p) return false;
                if (barcode && String(p.barcode || '').trim() === barcode) return true;
                if (num && String(p.parcel_number || '').replace(/\s*товаров\s*$/i, '').trim() === num) return true;
                return false;
            });
            if (found) {
                if (found.href) return String(found.href).replace(/&amp;/g, '&');
                if (found.parcel_id && found.company_id) {
                    return `${location.origin}/index.php?route=parcel/balance/update&company_id=${encodeURIComponent(found.company_id)}&parcel_id=${encodeURIComponent(found.parcel_id)}`;
                }
            }
        } catch (e) {
            console.warn('[MP] Не удалось найти заказ в выдаче', e);
        }
        return '';
    }

    // Минимальная свободная ячейка. opts.bulky — только крупногабаритные.
    function findNearestFreeCell(opts) {
        const options = opts || {};
        const targetGroupId = options.bulky ? 'kg' : (options.gabarit ? 'g' : 'normal');
        const targetGroup = CELL_GROUPS.find(g => g.id === targetGroupId);
        if (!targetGroup) return '';
        const occupied = getOccupiedCells();
        const historyCounts = getHistoryCellCounts();
        const groups = [{ suffix: targetGroup.suffix, count: gridState[targetGroup.id] || 0 }];

        const countFor = (cell) => {
            const name = normalizeCellName(cell);
            const c = occupied[name] && occupied[name].count ? occupied[name].count : 0;
            const h = historyCounts[name] || 0;
            return Math.max(c, h);
        };

        const extendGroup = (rawName) => {
            const name = normalizeCellName(rawName);
            const m = name.match(/^(\d+)(.*)$/);
            if (!m) return;
            const idx = parseInt(m[1], 10);
            const suffix = m[2] || '';
            const group = groups.find(g => g.suffix === suffix);
            if (group && idx > group.count) group.count = idx;
        };
        Object.keys(occupied).forEach(extendGroup);
        Object.keys(historyCounts).forEach(extendGroup);

        for (const group of groups) {
            for (let i = 1; i <= group.count; i++) {
                const cell = `${i}${group.suffix}`;
                if (countFor(cell) === 0) return cell;
            }
        }

        // Все заняты — берём ячейку с наименьшим числом мест
        let best = '';
        let bestCount = Infinity;
        groups.forEach(group => {
            for (let i = 1; i <= group.count; i++) {
                const cell = `${i}${group.suffix}`;
                const n = countFor(cell);
                if (n < bestCount) {
                    bestCount = n;
                    best = cell;
                }
            }
        });
        return best;
    }

    // Ячейка, где уже лежит заказ этого же получателя
    function getRecipientCell(item) {
        if (!item) return '';
        const others = findOtherItemsForRecipient(item, item.barcode);
        for (const other of others) {
            const cell = normalizeCellName(other && other.cell);
            if (!cell) continue;
            if (isCombinedCell(cell) || isGabCell(cell)) continue;
            if (isBulkyCell(cell) !== isBulkyItem(item)) continue;
            return cell;
        }
        return '';
    }

    // Выбор ячейки для одной позиции: свой прошлый заказ → получатель → свободная.
    function pickCellForItem(item) {
        if (!item) return '';
        const history = GM.get('mp_item_history', {});
        const existing = item.barcode ? history[item.barcode] : null;
        if (existing && !isItemIssued(existing) && existing.cell) {
            return normalizeCellName(existing.cell);
        }
        if (isBulkyItem(item)) return findNearestFreeCell({ bulky: true });
        const recipientCell = getRecipientCell(item);
        if (recipientCell) return recipientCell;
        return findNearestFreeCell();
    }

    // Выбор ячейки для пачки отмеченных заказов.
    // Возвращает { cell, bulky, mixed, existing, recipient }.
    function chooseCellForItems(items) {
        const list = Array.isArray(items) ? items.filter(Boolean) : [];
        if (!list.length) return { cell: '' };

        const history = GM.get('mp_item_history', {});
        const bulky = list.filter(isBulkyItem);
        if (bulky.length && bulky.length !== list.length) {
            return { cell: '', mixed: true };
        }

        for (const it of list) {
            const h = it.barcode ? history[it.barcode] : null;
            if (h && !isItemIssued(h) && h.cell) {
                return { cell: normalizeCellName(h.cell), existing: true };
            }
        }

        if (bulky.length) {
            return { cell: findNearestFreeCell({ bulky: true }), bulky: true };
        }

        for (const it of list) {
            const rc = getRecipientCell(it);
            if (rc) return { cell: rc, recipient: true };
        }

        return { cell: findNearestFreeCell() };
    }

    // Подставляет ячейку для отмеченной пачки и (необязательно) поясняет выбор.
    function autoCellForBatch(items, silent) {
        const choice = chooseCellForItems(items);
        if (choice.mixed) {
            if (!silent) showNotification('Крупногабаритные и обычные заказы принимаются отдельно', 'warn');
            return choice;
        }
        if (choice.bulky) {
            if (!hasPinnedAcceptOverride() && !isBulkyCell(activeAcceptCell)) {
                setActiveAcceptCell(choice.cell, { silent: true, auto: true });
            }
        } else if (!manualAcceptCell && choice.cell && choice.cell !== activeAcceptCell) {
            setActiveAcceptCell(choice.cell, { silent: true, auto: true });
        }
        if (!silent) {
            if (choice.bulky) {
                if (!hasPinnedAcceptOverride()) {
                    showNotification(`📦 Крупногабарит → ячейка ${choice.cell}`, 'ok');
                }
            } else if (choice.existing) {
                showNotification(`⚠️ Заказ уже лежит в ячейке ${choice.cell}`, 'warn');
            } else if (choice.recipient) {
                showNotification(`⚠️ У получателя уже есть заказ в ячейке ${choice.cell}. Ячейка подставлена`, 'warn');
            }
        }
        return choice;
    }

    function buildRecipientsIndex() {
        const history = GM.get('mp_item_history', {});
        const map = new Map();
        Object.keys(history).forEach(bc => {
            const it = history[bc];
            if (!it) return;
            const p = parseItemInfo(it);
            const name = p.name || 'Без имени';
            const key = name.toLowerCase().replace(/\s+/g, ' ');
            let r = map.get(key);
            if (!r) {
                r = { key, name, phones: new Set(), orders: [], total: 0, lastTs: 0 };
                map.set(key, r);
            }
            if (p.phone) r.phones.add(p.phone);
            const aTs = getAcceptedTs(it);
            r.orders.push({
                barcode: it.barcode || bc,
                sum: p.sum,
                sumRaw: p.sumRaw,
                marketplace: p.marketplace,
                acceptedAt: it.acceptedAt || '',
                acceptedTs: aTs,
                issuedAt: it.issuedAt || '',
                issuedTs: getIssuedTs(it),
                issued: isItemIssued(it)
            });
            if (p.sum) r.total += p.sum;
            if (aTs && aTs > r.lastTs) r.lastTs = aTs;
        });
        const arr = Array.from(map.values());
        arr.forEach(r => r.orders.sort((a, b) => (b.acceptedTs || 0) - (a.acceptedTs || 0)));
        arr.sort((a, b) => (b.lastTs - a.lastTs) || a.name.localeCompare(b.name, 'ru'));
        return arr;
    }

    function fmtTs(ts, fallback) {
        return ts ? new Date(ts).toLocaleString() : (fallback || '—');
    }

    function openClientsModal() {
        ensureToolsUI();
        clientsIndex = buildRecipientsIndex();
        clientsQuery = '';
        clientsSelectedKey = null;
        renderClientsModal();
        showScriptModal('mp-clients-modal');
    }

    function renderClientsModal() {
        const modal = document.getElementById('mp-clients-modal');
        if (!modal) return;
        if (clientsSelectedKey) {
            renderClientDetail(modal);
            return;
        }

        modal.innerHTML = `
            <button type="button" class="mp-modal-close" id="mp-clients-close">✖ Закрыть</button>
            <h2>👥 База получателей</h2>
            <div class="mp-tools-row">
                <input type="text" id="mp-clients-search" placeholder="🔍 Поиск по имени, телефону или номеру заказа" value="${escHtml(clientsQuery)}" style="flex:1;" />
            </div>
            <div id="mp-clients-count" style="color:var(--mpc-ink-2);margin-bottom:8px;"></div>
            <div style="max-height:58vh;overflow-y:auto;">
                <table class="mp-tools-table">
                    <thead><tr><th>Получатель</th><th>Телефон</th><th>Заказов</th><th>На хранении</th><th>Сумма</th><th>Последний приём</th></tr></thead>
                    <tbody id="mp-clients-body"></tbody>
                </table>
            </div>`;

        modal.querySelector('#mp-clients-close').onclick = () => { modal.style.display = 'none'; };
        const search = modal.querySelector('#mp-clients-search');
        search.oninput = () => {
            clientsQuery = search.value;
            fillClientsList();
        };
        modal.querySelector('#mp-clients-body').onclick = (e) => {
            const tr = e.target.closest('tr[data-key]');
            if (!tr) return;
            clientsSelectedKey = tr.getAttribute('data-key');
            renderClientsModal();
        };
        fillClientsList();
        if (!isCompactLayout()) search.focus();
    }

    function fillClientsList() {
        const modal = document.getElementById('mp-clients-modal');
        const body = modal && modal.querySelector('#mp-clients-body');
        if (!body) return;
        const q = clientsQuery.trim().toLowerCase();
        const found = q === '' ? clientsIndex : clientsIndex.filter(r =>
            r.name.toLowerCase().indexOf(q) !== -1 ||
            Array.from(r.phones).join(' ').toLowerCase().indexOf(q) !== -1 ||
            r.orders.some(o => String(o.barcode).toLowerCase().indexOf(q) !== -1)
        );
        const LIMIT = 200;
        const shown = found.slice(0, LIMIT);

        const count = modal.querySelector('#mp-clients-count');
        if (count) {
            count.textContent = `Найдено получателей: ${found.length}` + (found.length > LIMIT ? ` (показаны первые ${LIMIT})` : '');
        }

        body.innerHTML = shown.length
            ? shown.map(r => {
                const active = r.orders.filter(o => !o.issued).length;
                return `<tr class="mp-clients-row" data-key="${escHtml(r.key)}">
                    <td><b>${escHtml(r.name)}</b></td>
                    <td style="font-size:11px;">${escHtml(Array.from(r.phones).join(', ') || '—')}</td>
                    <td>${r.orders.length}</td>
                    <td>${active ? `<b style="color:var(--mpc-success);">${active}</b>` : '0'}</td>
                    <td style="white-space:nowrap;">${money(r.total)}</td>
                    <td style="font-size:11px;white-space:nowrap;">${escHtml(fmtTs(r.lastTs, '—'))}</td>
                </tr>`;
            }).join('')
            : '<tr><td colspan="6" class="mp-table-empty">Ничего не найдено</td></tr>';
    }

    function renderClientDetail(modal) {
        const r = clientsIndex.find(x => x.key === clientsSelectedKey);
        if (!r) {
            clientsSelectedKey = null;
            renderClientsModal();
            return;
        }
        const active = r.orders.filter(o => !o.issued).length;

        const rows = r.orders.map(o => `<tr>
            <td><code>${escHtml(o.barcode)}</code></td>
            <td style="white-space:nowrap;"><b>${o.sum != null ? money(o.sum) : escHtml(o.sumRaw || '—')}</b></td>
            <td>${escHtml(o.marketplace)}</td>
            <td style="font-size:11px;white-space:nowrap;">${escHtml(fmtTs(o.acceptedTs, o.acceptedAt))}</td>
            <td style="font-size:11px;white-space:nowrap;">${o.issued
                ? escHtml(fmtTs(o.issuedTs, o.issuedAt))
                : '<span style="color:var(--mpc-success);font-weight:700;">на хранении</span>'}</td>
        </tr>`).join('');

        modal.innerHTML = `
            <button type="button" class="mp-modal-close" id="mp-clients-close">✖ Закрыть</button>
            <button type="button" class="mp-tools-btn gray" id="mp-clients-back" style="margin-right:8px;">← К списку</button>
            <h2 style="margin:14px 0 4px 0;font-size:18px;">👤 ${escHtml(r.name)}</h2>
            <div style="color:var(--mpc-ink-2);margin-bottom:10px;">${escHtml(Array.from(r.phones).join(', ') || 'Телефон не указан')}</div>
            <div class="mp-tools-stat">
                <div><div class="label">Всего заказов</div><div class="value">${r.orders.length}</div></div>
                <div style="border-left-color:var(--mpc-success);"><div class="label">Сейчас на хранении</div><div class="value" style="color:var(--mpc-success);">${active}</div></div>
                <div style="border-left-color:var(--mpc-violet);"><div class="label">Общая сумма</div><div class="value">${money(r.total)}</div></div>
            </div>
            <h3 style="font-size:14px;margin:16px 0 8px 0;">Заказы (от новых к старым)</h3>
            <div style="max-height:50vh;overflow-y:auto;">
                <table class="mp-tools-table">
                    <thead><tr><th>№ заказа</th><th>Стоимость</th><th>Маркетплейс</th><th>Принят</th><th>Выдан</th></tr></thead>
                    <tbody>${rows}</tbody>
                </table>
            </div>`;

        modal.querySelector('#mp-clients-close').onclick = () => { modal.style.display = 'none'; };
        modal.querySelector('#mp-clients-back').onclick = () => {
            clientsSelectedKey = null;
            renderClientsModal();
        };
    }

    // ============================================================
    // 15.1. СВОЁ ЛЕВОЕ МЕНЮ И ШАПКА
    // ============================================================

    const SITE_MENU_ROUTES = {
        home: 'common/home',
        viewed: 'report/viewed',
        balance: 'parcel/balance',
        shipment: 'parcel/shipment',
        return: 'parcel/return',
        reception: 'parcel/reception',
        storage: 'parcel/storage',
        inventory: 'parcel/inventory',
        history: 'parcel/history',
        registry: 'parcel/registry',
        supplierTurnover: 'report/supplier_turnover',
        turnover: 'report/turnover'
    };

    function getHrefRoute(href) {
        const m = String(href || '').match(/[?&]route=([^&]+)/);
        if (!m) return '';
        try {
            return decodeURIComponent(m[1].replace(/\+/g, ' '));
        } catch (e) {
            return m[1];
        }
    }

    function makeMenuLink(opts) {
        if (opts && opts.sep) {
            const sep = document.createElement('li');
            sep.className = 'mp-menu-sep';
            sep.setAttribute('aria-hidden', 'true');
            return sep;
        }

        const li = document.createElement('li');
        li.className = 'mp-menu-item' + (opts.active ? ' active' : '');

        const a = document.createElement('a');
        a.href = opts.href || '#';

        const icon = document.createElement('i');
        icon.className = 'fa ' + (opts.icon || 'fa-angle-right');
        icon.setAttribute('aria-hidden', 'true');

        const text = document.createElement('span');
        text.className = 'mp-menu-text';
        text.textContent = opts.label || '';

        a.appendChild(icon);
        a.appendChild(text);

        if (opts.countHtml) {
            const holder = document.createElement('span');
            holder.innerHTML = opts.countHtml;
            if (holder.firstElementChild) a.appendChild(holder.firstElementChild);
        }

        if (typeof opts.onClick === 'function') {
            a.addEventListener('click', (e) => {
                e.preventDefault();
                opts.onClick();
            });
        }

        li.appendChild(a);
        return li;
    }

    function isOldDesign() {
        return GM.get('mp_old_design', false) === true;
    }

    function applyDesignPreference() {
        const old = isOldDesign();
        document.body.classList.toggle('mp-old-design', old);
        const btn = document.getElementById('mp-design-switch');
        if (btn) {
            btn.textContent = old ? '↻ Наш' : '↺ Старый';
            btn.title = old ? 'Вернуть оформление расширения' : 'Показать сайт в старом оформлении';
        }
    }

    function ensureDesignSwitch() {
        let btn = document.getElementById('mp-design-switch');
        if (!btn) {
            btn = document.createElement('button');
            btn.type = 'button';
            btn.id = 'mp-design-switch';
            btn.onclick = () => {
                GM.set('mp_old_design', !isOldDesign());
                location.reload();
            };
            document.body.appendChild(btn);
        }
        applyDesignPreference();
    }

    let mobileMenuBound = false;

    function closeMobileMenu() {
        document.documentElement.classList.remove('mp-mobile-menu-open');
    }

    function openMobileMenu() {
        document.documentElement.classList.add('mp-mobile-menu-open');
    }

    function setupMobileChrome() {
        if (!document.getElementById('mp-mobile-menu-btn')) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.id = 'mp-mobile-menu-btn';
            btn.textContent = '☰';
            btn.title = 'Открыть меню';
            btn.setAttribute('aria-label', 'Открыть меню');
            btn.onclick = openMobileMenu;
            document.body.appendChild(btn);
        }

        if (!document.getElementById('mp-mobile-backdrop')) {
            const backdrop = document.createElement('div');
            backdrop.id = 'mp-mobile-backdrop';
            backdrop.onclick = closeMobileMenu;
            document.body.appendChild(backdrop);
        }

        const left = document.getElementById('column-left');
        if (left && !document.getElementById('mp-mobile-drawer-head')) {
            const head = document.createElement('div');
            head.id = 'mp-mobile-drawer-head';
            head.innerHTML = '<span>Меню</span><button type="button" id="mp-mobile-drawer-close" aria-label="Закрыть меню">✕</button>';
            left.insertBefore(head, left.firstChild);
            const closeBtn = head.querySelector('#mp-mobile-drawer-close');
            if (closeBtn) closeBtn.onclick = closeMobileMenu;
        }

        if (!mobileMenuBound) {
            mobileMenuBound = true;
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape') closeMobileMenu();
            });
            window.addEventListener('resize', () => {
                if (!isCompactLayout()) closeMobileMenu();
            });
            if (left) {
                left.addEventListener('click', (e) => {
                    if (!isCompactLayout()) return;
                    const target = e.target && e.target.closest ? e.target.closest('a[href], button') : null;
                    if (!target || target.id === 'mp-menu-switch') return;
                    closeMobileMenu();
                });
            }
        }
    }

    function initSiteChrome() {
        ensureStyles();
        document.body.classList.add('mp-custom-chrome');

        // Логотип сайта заменяем на аккуратную надпись MultiPoint.
        const logoLink = document.querySelector('header #logo a');
        if (logoLink && !logoLink.querySelector('.mp-site-logo-text')) {
            logoLink.innerHTML = '<span class="mp-site-logo-mark">M</span><span class="mp-site-logo-text">MultiPoint</span>';
            logoLink.setAttribute('aria-label', 'MultiPoint');
            logoLink.setAttribute('title', 'MultiPoint');
        }

        // Верхние кнопки сайта прячем, вместо них — адрес отделения
        const header = document.querySelector('header');
        if (header && !document.getElementById('mp-header-address')) {
            const src = document.querySelector('header #sidebar-toggler') || document.querySelector('#sidebar-toggler');
            const address = src ? String(src.textContent || '').replace(/\s+/g, ' ').trim() : '';

            const addr = document.createElement('div');
            addr.id = 'mp-header-address';
            addr.title = 'Адрес отделения';

            const icon = document.createElement('i');
            icon.className = 'fa fa-map-marker';
            icon.setAttribute('aria-hidden', 'true');

            const span = document.createElement('span');
            span.textContent = address || 'Адрес отделения';

            addr.appendChild(icon);
            addr.appendChild(document.createTextNode(' '));
            addr.appendChild(span);
            header.appendChild(addr);
        }

        const leftBox = document.querySelector('#column-left .box');
        if (leftBox) ensureTodayStatsWidget(leftBox);
        renderLeftMenu();
        setupMobileChrome();
    }

    function applyMenuMode(native) {
        const isNative = !!native;
        document.body.classList.toggle('mp-menu-native', isNative);
        const btn = document.getElementById('mp-menu-switch');
        if (btn) {
            btn.title = isNative ? 'Вернуть меню расширения' : 'Поменять на привычное меню сайта';
            btn.setAttribute('aria-label', btn.title);
        }
    }

    function getTodayStatsData() {
        const now = new Date();
        const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
        const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();

        // Выполненные заказы = количество успешных операций в кассе за сегодня.
        let operations = 0;
        let cash = 0;
        let card = 0;
        const transactions = GM.get('mp_cash_transactions', []);
        (Array.isArray(transactions) ? transactions : []).forEach(t => {
            if (!t) return;
            const ts = Number(t.timestamp) || 0;
            if (ts < start || ts >= end) return;
            operations++;
            const amount = Number(t.amount) || 0;
            if (t.method === 'cash') cash += amount;
            else if (t.method === 'card') card += amount;
        });

        // Текущая касса: все поступления наличными + корректировки − инкассации.
        const cashTotals = computeCashTotals();
        const cashbox = Number(cashTotals && cashTotals.cashBalance) || 0;

        return { issued: operations, cash, card, cashbox, start, end };
    }

    function refreshTodayStatsWidget() {
        const el = document.getElementById('mp-today-stats');
        if (!el) return;
        const data = getTodayStatsData();
        const d = new Date();
        const setText = (id, value) => {
            const node = document.getElementById(id);
            if (node && node.textContent !== value) node.textContent = value;
        };
        setText('mp-ts-date', pad2(d.getDate()) + '.' + pad2(d.getMonth() + 1));
        setText('mp-ts-issued', String(data.issued));
        setText('mp-ts-cashbox', cashMoney(data.cashbox) + ' ₽');
        setText('mp-ts-cash', cashMoney(data.cash) + ' ₽');
        setText('mp-ts-card', cashMoney(data.card) + ' ₽');
        el.title = 'Выдано заказов: ' + data.issued + ' · Наличные в кассе: ' + cashMoney(data.cashbox) +
            ' ₽ · Наличные за сегодня: ' + cashMoney(data.cash) +
            ' ₽ · Карта за сегодня: ' + cashMoney(data.card) + ' ₽';
    }

    let todayStatsTimer = null;
    let todayStatsListeners = false;
    function ensureTodayStatsAutoRefresh() {
        if (!todayStatsTimer) {
            todayStatsTimer = setInterval(refreshTodayStatsWidget, 15000);
        }
        if (!todayStatsListeners) {
            todayStatsListeners = true;
            document.addEventListener('visibilitychange', () => {
                if (!document.hidden) refreshTodayStatsWidget();
            });
            window.addEventListener('focus', refreshTodayStatsWidget);
        }
    }

    function ensureTodayStatsWidget(parent) {
        const host = parent || document.querySelector('#column-left .box');
        if (!host) return null;
        const oldSlot = document.getElementById('mp-today-stats-slot');
        if (oldSlot) oldSlot.remove();
        let el = document.getElementById('mp-today-stats');
        if (!el) {
            el = document.createElement('aside');
            el.id = 'mp-today-stats';
            el.setAttribute('aria-label', 'Сводка за сегодня');
            el.innerHTML = `
                <div class="mp-ts-head">
                    <span class="mp-ts-live" aria-hidden="true"></span>
                    <span class="mp-ts-title">Итоги дня</span>
                    <span class="mp-ts-date" id="mp-ts-date"></span>
                </div>
                <div class="mp-ts-orders">
                    <span class="mp-ts-orders-label">Выдано заказов</span>
                    <b id="mp-ts-issued">0</b>
                </div>
                <div class="mp-ts-row mp-ts-balance-row">
                    <span class="mp-ts-dot cashbox" aria-hidden="true"></span>
                    <span class="mp-ts-label" title="Общая сумма наличных в кассе с учётом инкассаций и корректировок">В кассе</span>
                    <b id="mp-ts-cashbox">0 ₽</b>
                </div>
                <div class="mp-ts-row">
                    <span class="mp-ts-dot cash" aria-hidden="true"></span>
                    <span class="mp-ts-label" title="Поступления наличными за сегодня">Наличные</span>
                    <b id="mp-ts-cash">0 ₽</b>
                </div>
                <div class="mp-ts-row">
                    <span class="mp-ts-dot card" aria-hidden="true"></span>
                    <span class="mp-ts-label">Карта</span>
                    <b id="mp-ts-card">0 ₽</b>
                </div>`;
        }
        if (el.parentNode !== host || host.firstElementChild !== el) {
            host.insertBefore(el, host.firstChild);
        }
        refreshTodayStatsWidget();
        ensureTodayStatsAutoRefresh();
        return el;
    }

    function getNativeMenuCategory() {
        return document.querySelector('#column-left ul.box-category:not(.mp-left-menu)');
    }

    function renderLeftMenu() {
        const nativeUl = getNativeMenuCategory();
        if (!nativeUl) return;
        ensureTodayStatsWidget(nativeUl.parentNode);
        if (document.getElementById('mp-menu-wrap')) return;

        const native = {};
        nativeUl.querySelectorAll(':scope > li > a[href]').forEach(a => {
            const route = getHrefRoute(a.getAttribute('href'));
            if (!route) return;

            const iconEl = a.querySelector('i');
            const countEl = a.querySelector('.count');
            const clone = a.cloneNode(true);
            clone.querySelectorAll('.count').forEach(el => el.remove());
            const li = a.closest('li');

            native[route] = {
                href: a.getAttribute('href'),
                label: String(clone.textContent || '').replace(/\s+/g, ' ').trim(),
                icon: iconEl ? iconEl.className.replace(/(^|\s)fa(\s|$)/, ' ').trim() : 'fa-angle-right',
                countHtml: countEl ? countEl.outerHTML : '',
                active: !!(li && li.classList.contains('active'))
            };
        });

        if (!native[SITE_MENU_ROUTES.home]) return;

        const routeNow = getRoute();
        const toolsOn = moduleSettings.tools !== false;
        const historyOn = moduleSettings.history !== false;
        const cashOn = moduleSettings.cash !== false;

        const wrap = document.getElementById('mp-menu-wrap') || document.createElement('div');
        wrap.id = 'mp-menu-wrap';
        wrap.innerHTML = '';

        const switchBtn = document.createElement('button');
        switchBtn.type = 'button';
        switchBtn.id = 'mp-menu-switch';
        switchBtn.textContent = '↻';
        switchBtn.title = 'Поменять на привычное меню сайта';
        switchBtn.setAttribute('aria-label', switchBtn.title);
        switchBtn.onclick = () => {
            const next = !document.body.classList.contains('mp-menu-native');
            GM.set('mp_left_menu_native', next);
            applyMenuMode(next);
        };

        const brand = document.createElement('div');
        brand.id = 'mp-menu-brand';
        brand.title = SCRIPT_NAME;
        brand.innerHTML = `
            <div class="mp-brand-mark">MC</div>
            <div>
                <div class="mp-brand-name">MultipointColor</div>
                <div class="mp-brand-sub"><span class="mp-ver">v${SCRIPT_VERSION}</span></div>
            </div>`;

        const ul = document.createElement('ul');
        ul.className = 'box-category mp-left-menu';

        wrap.appendChild(switchBtn);
        wrap.appendChild(brand);
        wrap.appendChild(ul);
        nativeUl.parentNode.insertBefore(wrap, nativeUl);
        nativeUl.classList.add('mp-native-menu');

        const add = (item) => { if (item) ul.appendChild(item); };
        const routeMatches = (now, target) => !!target && (now === target || now.indexOf(target + '/') === 0);
        const nativeItem = (key) => {
            const n = native[SITE_MENU_ROUTES[key]];
            if (!n) return null;
            return makeMenuLink({
                href: n.href,
                label: n.label,
                icon: n.icon,
                active: n.active || routeMatches(routeNow, SITE_MENU_ROUTES[key]),
                countHtml: n.countHtml
            });
        };

        ['home', 'viewed', 'balance', 'shipment'].forEach(key => add(nativeItem(key)));
        add(makeMenuLink({ sep: true }));

        if (historyOn) add(makeMenuLink({ label: 'История ячеек', icon: 'fa-folder-open', onClick: openHistoryModal }));
        if (historyOn && cashOn) add(makeMenuLink({ label: 'Касса', icon: 'fa-money', onClick: openCashRegisterModal }));
        if (toolsOn) {
            add(makeMenuLink({ label: 'Продажа пакетов', icon: 'fa-archive', onClick: openPackagesModal }));
            add(makeMenuLink({ label: 'База получателей', icon: 'fa-users', onClick: openClientsModal }));
        }
        if (historyOn) add(makeMenuLink({ label: 'Адресное хранение', icon: 'fa-database', onClick: openStorageOverviewModal }));

        const extra = [];
        ['return', 'reception', 'history', 'registry', 'supplierTurnover', 'turnover'].forEach(key => {
            const item = nativeItem(key);
            if (item) extra.push(item);
        });
        if (toolsOn) {
            extra.push(makeMenuLink({ label: 'Резервная копия', icon: 'fa-download', onClick: downloadBackupFile }));
            extra.push(makeMenuLink({ label: 'Импорт данных', icon: 'fa-upload', onClick: openImportModal }));
        }
        const updatesItem = makeMenuLink({ label: 'Обновления', icon: 'fa-refresh', onClick: openUpdatesModal });
        updatesItem.id = 'mp-menu-updates';
        extra.push(updatesItem);
        extra.push(makeMenuLink({
            label: 'Выйти',
            icon: 'fa-sign-out',
            onClick: () => {
                const logout = document.getElementById('logout');
                if (logout) logout.click();
                else showNotification('⚠️ Кнопка выхода не найдена', 'warn');
            }
        }));

        const more = document.createElement('li');
        more.className = 'mp-menu-more';

        const details = document.createElement('details');
        const summary = document.createElement('summary');

        const moreIcon = document.createElement('i');
        moreIcon.className = 'fa fa-bars';
        moreIcon.setAttribute('aria-hidden', 'true');

        const moreText = document.createElement('span');
        moreText.textContent = 'Дополнительно';

        summary.appendChild(moreIcon);
        summary.appendChild(document.createTextNode(' '));
        summary.appendChild(moreText);

        const sub = document.createElement('ul');
        sub.className = 'mp-submenu';
        extra.forEach(item => sub.appendChild(item));

        details.appendChild(summary);
        details.appendChild(sub);
        more.appendChild(details);
        ul.appendChild(more);

        add(nativeItem('inventory'));
        const bottomItem = ul.lastElementChild;
        if (bottomItem && bottomItem.classList.contains('mp-menu-item')) {
            bottomItem.classList.add('mp-menu-bottom');
        }

        applyMenuMode(GM.get('mp_left_menu_native', false) === true);
    }

    // ============================================================
    // 15.2. УДОБНЫЕ СПИСКИ «ВЫДАТЬ ЗАКАЗ» И «ИНВЕНТАРИЗАЦИЯ»
    // ============================================================

    function normSearchText(s) {
        return normText(s).replace(/\s+/g, ' ').trim();
    }

    function normOrderNumber(s) {
        return String(s || '')
            .replace(/\s*товаров\s*$/i, '')
            .replace(/\s+/g, ' ')
            .trim()
            .toLowerCase();
    }

    function getHistoryCellIndex() {
        const history = GM.get('mp_item_history', {});
        const byBarcode = new Map();
        const byParcel = new Map();
        const byNumber = new Map();
        const byRecipient = new Map();

        Object.keys(history).forEach(key => {
            const it = history[key];
            if (!it || isItemIssued(it)) return;
            const cell = normalizeCellName(it.cell);
            if (!cell) return;

            if (it.barcode) byBarcode.set(String(it.barcode), cell);
            if (it.parcelId) byParcel.set(String(it.parcelId), cell);

            // Номер заказа может быть в поле или в тексте карточки
            const p = parseItemInfo(it);
            const num = normOrderNumber(p.parcelNumber || it.parcelNumber);
            if (num) byNumber.set(num, cell);

            const rec = normPersonName(p.name);
            if (rec) byRecipient.set(rec, cell);
        });

        return { byBarcode, byParcel, byNumber, byRecipient };
    }

    function readSiteOrderRow(li) {
        const parsed = parseItemLines(li);
        let pid = '';
        let cid = '';

        const link = li.querySelector('a[href*="parcel_id="]');
        if (link) {
            const href = link.getAttribute('href') || '';
            const mp = href.match(/[?&]parcel_id=(\d+)/);
            const mc = href.match(/[?&]company_id=(\d+)/);
            if (mp) pid = mp[1];
            if (mc) cid = mc[1];
        }

        if (!pid) {
            const btn = li.querySelector('[onclick*="addParcelToCart"]');
            const code = btn ? String(btn.getAttribute('onclick') || '') : '';
            const m = code.match(/addParcelToCart\(\s*'(\d+)'\s*,\s*'(\d+)'/);
            if (m) {
                cid = m[1];
                pid = m[2];
            }
        }

        const cb = li.querySelector('input[name^="selected"]');
        const barcode = cb ? String(cb.getAttribute('data-barcode') || '') : '';
        if (!pid && cb) pid = String(cb.value || '');

        return Object.assign({}, parsed, { pid, cid, barcode });
    }

    // Ячейки из корзины сайта: addParcel возвращает storages с именами ячеек
    function getSiteCartCells() {
        const out = {};
        try {
            const cart = PAGE.cart;
            if (!cart || typeof cart !== 'object') return out;
            Object.keys(cart).forEach(pid => {
                const item = cart[pid];
                const storages = item && item.storages;
                if (!storages) return;
                const keys = Object.keys(storages);
                const first = keys.length ? storages[keys[0]] : null;
                const name = first && (first.name || first);
                if (name) out[String(pid)] = normalizeCellName(name);
            });
        } catch (e) { /* корзина недоступна */ }
        return out;
    }

    function findSiteRowCell(row, index) {
        if (row.barcode && index.byBarcode.has(row.barcode)) return index.byBarcode.get(row.barcode);

        const siteCells = getSiteCartCells();
        if (row.pid && siteCells[row.pid]) return siteCells[row.pid];

        if (row.pid && index.byParcel.has(row.pid)) return index.byParcel.get(row.pid);

        const num = normOrderNumber(row.supplierNum);
        if (num && index.byNumber.has(num)) return index.byNumber.get(num);

        // Ячейка, которую сайт уже показывает в самой строке заказа.
        const nativeCell = normalizeCellName(row.cell);
        if (nativeCell) return nativeCell;

        // Запасной вариант: у получателя уже есть заказ в какой-то ячейке
        const rec = normPersonName(row.recipient);
        return (rec && index.byRecipient.get(rec)) || '';
    }

    function assignIssuanceOrderCell(li, cell) {
        const cellName = normalizeCellName(cell);
        if (!li || !cellName) return;

        const row = readSiteOrderRow(li);
        const rowPid = String(row.pid || li.dataset.mpPid || '').trim();
        const rowCid = String(row.cid || li.dataset.mpCid || '').trim();
        const rowNum = row.parcelNumber || row.supplierNum || li.dataset.mpParcelNumber || '';
        const normNum = normOrderNumber(row.supplierNum || rowNum);
        const history = GM.get('mp_item_history', {});
        let barcode = String(li.dataset.mpBarcode || row.barcode || '').trim();
        if (!barcode) {
            const bcEl = li.querySelector('[data-barcode]');
            if (bcEl) barcode = String(bcEl.getAttribute('data-barcode') || '').trim();
        }

        let existingKey = '';
        if (barcode && history[barcode]) existingKey = barcode;
        if (!existingKey) {
            Object.keys(history).some(key => {
                const it = history[key];
                if (!it) return false;
                if (rowPid && String(it.parcelId || '') === rowPid) {
                    existingKey = key;
                    return true;
                }
                if (normNum && normOrderNumber(it.parcelNumber || it.supplierNum || '') === normNum) {
                    existingKey = key;
                    return true;
                }
                return false;
            });
        }

        if (!barcode) {
            if (existingKey) barcode = existingKey;
            else if (rowPid) barcode = 'ID ' + rowPid;
            else if (rowNum) barcode = String(rowNum).trim();
            else barcode = 'order-' + Date.now();
        }

        const key = existingKey || barcode;
        const prev = history[key] || null;
        const prevActive = !!(prev && !isItemIssued(prev));
        const now = Date.now();
        const info = li.dataset.mpInfo || row.info || (prev && prev.info) || '';
        const item = Object.assign({}, prev || {}, {
            barcode: prev && prev.barcode ? prev.barcode : barcode,
            cell: cellName,
            info: info,
            status: 'принят на хранение',
            acceptedAt: prevActive && prev.acceptedAt ? prev.acceptedAt : new Date().toLocaleString(),
            acceptedTs: prevActive && prev.acceptedTs ? prev.acceptedTs : now,
            marketplace: prevActive && prev.marketplace && prev.marketplace !== 'Другое'
                ? prev.marketplace
                : (row.marketplace || (prev && prev.marketplace) || 'Другое'),
            parcelNumber: rowNum || (prev && prev.parcelNumber) || '',
            supplierNum: row.supplierNum || rowNum || (prev && prev.supplierNum) || '',
            parcelId: rowPid || (prev && prev.parcelId) || '',
            companyId: rowCid || (prev && prev.companyId) || '',
            recipient: row.recipient || li.dataset.mpRecipient || (prev && prev.recipient) || '',
            phone: row.phone || li.dataset.mpPhone || (prev && prev.phone) || '',
            sender: row.sender || li.dataset.mpSender || (prev && prev.sender) || '',
            supplier: row.supplier || li.dataset.mpSupplier || (prev && prev.supplier) || '',
            sumRaw: row.sumRaw || li.dataset.mpSumRaw || (prev && prev.sumRaw) || '',
            issuedAt: null,
            issuedTs: null,
            cellAssignedManually: true,
            cellAssignedAt: now
        });
        const extraCells = getCellExtraCells(cellName);
        if (extraCells.length) item.extraCells = extraCells;
        else delete item.extraCells;

        const occupied = getOccupiedCells();
        if (prevActive && prev.cell && normalizeCellName(prev.cell) !== cellName) {
            getItemCellKeys(prev).forEach(cellKey => bumpCell(occupied, cellKey, -1, { barcode: item.barcode }));
        }
        getCellOccupancyKeys(cellName).forEach(cellKey => bumpCell(occupied, cellKey, +1, item));
        history[key] = item;
        GM.set('mp_item_history', history);
        saveOccupiedCells(occupied);

        li.dataset.mpCell = cellName;
        li.dataset.mpSearch = (li.dataset.mpBaseSearch || normSearchText(li.textContent)) + ' ' + cellName;
        ensureOrderCellBadge(li, cellName, 'big');
        applyIssuanceList();
        showNotification(`📍 Заказ ${row.supplierNum || item.barcode} перемещён в ячейку ${cellName}`, 'ok');
    }

    function ensureOrderCellBadge(li, cell, place) {
        if (place === 'big') {
            let big = li.querySelector(':scope > .mp-issue-cell-big');
            if (!big) {
                big = document.createElement('div');
                big.className = 'mp-issue-cell-big';
                li.appendChild(big);
            }
            if (cell) {
                big.classList.remove('mp-assignable');
                big.innerHTML = `<b>${escHtml(cell)}</b><span>ячейка</span>`;
            } else {
                big.classList.add('mp-assignable');
                big.innerHTML = '<button type="button" class="mp-issue-assign-btn" title="Назначить ячейку заказу">Присвоить</button>';
                const assignBtn = big.querySelector('.mp-issue-assign-btn');
                if (assignBtn) {
                    assignBtn.onclick = (e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        openCellsModal(chosen => assignIssuanceOrderCell(li, chosen), '');
                    };
                }
            }
            big.classList.toggle('none', !cell);
            return;
        }

        const host = place === 'buttons'
            ? li.querySelector('.buttons')
            : Array.from(li.children).find(el => !el.classList.contains('image') && !el.classList.contains('buttons'));
        if (!host) return;

        let badge = li.querySelector('.mp-issue-cell');
        if (!badge) {
            badge = document.createElement('span');
            badge.className = 'mp-issue-cell';
            host.insertBefore(badge, host.firstChild);
        } else if (badge.parentElement !== host) {
            host.insertBefore(badge, host.firstChild);
        }

        badge.textContent = cell ? 'Ячейка ' + cell : 'Без ячейки';
        badge.classList.toggle('none', !cell);
    }

    // ---------- «Выдать заказ»: список заказов на хранении ----------

    function ensureIssuanceRows() {
        const list = document.querySelector('#content ul.list');
        if (!list) return [];

        const index = getHistoryCellIndex();
        const rows = Array.from(list.querySelectorAll(':scope > li')).filter(li => {
            return li.querySelector('.buttons') || li.querySelector('input[name^="selected"]');
        });

        rows.forEach((li, i) => {
            if (li.classList.contains('mp-issue-row')) return;
            li.classList.add('mp-issue-row');
            if (!li.dataset.mpOrder) li.dataset.mpOrder = String(i);

            const row = readSiteOrderRow(li);
            const cell = findSiteRowCell(row, index);
            li.dataset.mpPid = row.pid || '';
            li.dataset.mpCid = row.cid || '';
            li.dataset.mpOrderNum = normOrderNumber(row.supplierNum);
            li.dataset.mpParcelNumber = row.parcelNumber || row.supplierNum || '';
            li.dataset.mpBarcode = row.barcode || '';
            li.dataset.mpMarketplace = row.marketplace || '';
            li.dataset.mpInfo = row.info || '';
            li.dataset.mpRecipient = row.recipient || '';
            li.dataset.mpPhone = row.phone || '';
            li.dataset.mpSender = row.sender || '';
            li.dataset.mpSupplier = row.supplier || '';
            li.dataset.mpSumRaw = row.sumRaw || '';
            li.dataset.mpBaseSearch = normSearchText(li.textContent);
            li.dataset.mpCell = cell;
            li.dataset.mpSearch = li.dataset.mpBaseSearch + ' ' + cell;
            ensureOrderCellBadge(li, cell, 'big');
        });

        enhanceMarketplaceRows();
        return rows;
    }

    function initIssuanceListUI() {
        if (getRoute() !== 'parcel/balance') return;
        const content = document.getElementById('content');
        if (!content) return;

        const list = content.querySelector('ul.list');
        if (!list || !list.querySelector('li')) return;
        if (document.getElementById('mp-issue-toolbar')) {
            applyIssuanceList();
            return;
        }

        document.body.classList.add('mp-smart-list');
        ensureIssuanceRows();

        const tb = document.createElement('div');
        tb.id = 'mp-issue-toolbar';
        tb.className = 'mp-smart-toolbar';
        tb.innerHTML = `
            <div class="mp-smart-row">
                <input type="text" id="mp-issue-search" placeholder="Поиск: получатель, заказ, ячейка, штрих-код…" autocomplete="off">
                <span id="mp-issue-counter" class="mp-smart-counter"></span>
            </div>
            <div class="mp-smart-row">
                <label><input type="checkbox" id="mp-issue-onlycell"> Только с ячейкой</label>
                <label><input type="checkbox" id="mp-issue-group"> По ячейкам</label>
                <button type="button" id="mp-issue-reset" class="mp-list-btn gray">Сбросить</button>
            </div>`;

        const filterBox = content.querySelector('.box-filter');
        if (filterBox && filterBox.parentNode) {
            filterBox.parentNode.insertBefore(tb, filterBox.nextSibling);
        } else {
            list.parentNode.insertBefore(tb, list);
        }

        tb.querySelector('#mp-issue-search').addEventListener('input', applyIssuanceList);
        tb.querySelector('#mp-issue-onlycell').addEventListener('change', applyIssuanceList);
        tb.querySelector('#mp-issue-group').addEventListener('change', applyIssuanceList);
        tb.querySelector('#mp-issue-reset').addEventListener('click', () => {
            tb.querySelector('#mp-issue-search').value = '';
            tb.querySelector('#mp-issue-onlycell').checked = false;
            tb.querySelector('#mp-issue-group').checked = false;
            applyIssuanceList();
        });

        tb.querySelector('#mp-issue-search').addEventListener('keydown', (e) => {
            if (e.key !== 'Enter') return;
            e.preventDefault();
            const first = rows.find(li => !li.classList.contains('mp-row-filtered'));
            const link = first && first.querySelector('.buttons a[href]');
            if (link) link.click();
        });

        applyIssuanceList();
        refreshIssuanceCellsFromSite();

        if (!isCompactLayout()) {
            setTimeout(() => {
                const search = document.getElementById('mp-issue-search');
                if (search) search.focus({ preventScroll: true });
            }, 150);
        }

        if (!window.__mpIssueWatch) {
            window.__mpIssueWatch = setInterval(() => {
                if (getRoute() !== 'parcel/balance') return;
                const hasNew = Array.from(document.querySelectorAll('#content ul.list > li')).some(li => {
                    const isRow = li.querySelector('.buttons') || li.querySelector('input[name^="selected"]');
                    return isRow && !li.classList.contains('mp-issue-row');
                });
                // Если сайт показал ячейку в строке позже (или подгрузил строки
                // асинхронно) — подхватываем её вместо кнопки «Присвоить».
                let nativeCellUpdated = false;
                document.querySelectorAll('#content ul.list > li.mp-issue-row').forEach(li => {
                    if (li.dataset.mpCell) return;
                    const nativeCell = normalizeCellName(readSiteOrderRow(li).cell);
                    if (!nativeCell) return;
                    li.dataset.mpCell = nativeCell;
                    li.dataset.mpBaseSearch = li.dataset.mpBaseSearch || normSearchText(li.textContent);
                    li.dataset.mpSearch = li.dataset.mpBaseSearch + ' ' + nativeCell;
                    ensureOrderCellBadge(li, nativeCell, 'big');
                    nativeCellUpdated = true;
                });
                if (hasNew || nativeCellUpdated) {
                    ensureIssuanceRows();
                    lastIssuanceRefresh = 0;
                    applyIssuanceList();
                }
            }, 1000);
        }
    }

    let lastIssuanceRefresh = 0;

    // Догружаем ячейки по странице хранения: она связывает номер заказа и штрих-код
    async function refreshIssuanceCellsFromSite() {
        try {
            const fetcher = (typeof PAGE.fetch === 'function') ? PAGE.fetch : fetch;
            const response = await fetcher.call(PAGE, 'index.php?route=parcel/storage/getDefaultParcels', {
                headers: { 'X-Requested-With': 'XMLHttpRequest' },
                credentials: 'same-origin'
            });
            const json = await response.json();
            const list = Array.isArray(json) ? json : (json.parcels || []);

            const history = GM.get('mp_item_history', {});
            const byBarcode = new Map();
            const byNumber = new Map();
            Object.keys(history).forEach(k => {
                const it = history[k];
                if (!it || isItemIssued(it)) return;
                const cell = normalizeCellName(it.cell);
                if (!cell) return;
                if (it.barcode) byBarcode.set(String(it.barcode), cell);
                const num = normOrderNumber(it.parcelNumber);
                if (num) byNumber.set(num, cell);
            });

            // На странице хранения parcel_id — это штрих-код, а в выдаче —
            // числовой ID. Связываем по номеру заказа.
            const cellByNumber = new Map();
            const barcodesByNumber = new Map();
            list.forEach(item => {
                if (!item) return;
                const num = normOrderNumber(item.parcel_number);
                if (!num) return;
                const barcode = String(item.barcode || '');
                const cell = (barcode && byBarcode.get(barcode)) || byNumber.get(num);

                if (barcode) {
                    const arr = barcodesByNumber.get(num) || [];
                    if (!arr.includes(barcode)) arr.push(barcode);
                    barcodesByNumber.set(num, arr);
                }
                if (cell) cellByNumber.set(num, cell);
            });

            document.querySelectorAll('#content ul.list > li.mp-issue-row').forEach(li => {
                const num = li.dataset.mpOrderNum || '';
                const cell = cellByNumber.get(num) || '';
                const barcodes = barcodesByNumber.get(num) || [];

                let baseSearch = li.dataset.mpBaseSearch || '';
                barcodes.forEach(barcode => {
                    if (baseSearch.indexOf(barcode) === -1) {
                        baseSearch += ' ' + normSearchText(barcode);
                    }
                });
                li.dataset.mpBaseSearch = baseSearch;

                if (!cell) return;
                li.dataset.mpCell = cell;
                li.dataset.mpSearch = baseSearch + ' ' + cell;
                ensureOrderCellBadge(li, cell, 'big');
            });

            applyIssuanceList();
        } catch (e) {
            console.warn('[MP] Не удалось получить ячейки со страницы хранения', e);
        }
    }

    function applyIssuanceList() {
        const tb = document.getElementById('mp-issue-toolbar');
        const list = document.querySelector('#content ul.list');
        if (!tb || !list) return;

        const rows = ensureIssuanceRows();
        if (!rows.length) return;
        enhanceMarketplaceRows();

        if (Date.now() - lastIssuanceRefresh > 5000) {
            lastIssuanceRefresh = Date.now();
            refreshIssuanceCellsFromSite();
        }

        const q = normSearchText(tb.querySelector('#mp-issue-search').value);
        const onlyCell = tb.querySelector('#mp-issue-onlycell').checked;
        const groupOn = tb.querySelector('#mp-issue-group').checked;

        let visible = 0;
        let withCell = 0;
        rows.forEach(li => {
            const cell = li.dataset.mpCell || '';
            const match = (!q || (li.dataset.mpSearch || '').indexOf(q) !== -1) && (!onlyCell || !!cell);
            li.classList.toggle('mp-row-filtered', !match);
            if (match) visible++;
            if (cell) withCell++;
        });

        tb.querySelector('#mp-issue-counter').textContent =
            `Показано ${visible} из ${rows.length} · в ячейках: ${withCell}`;

        layoutIssuanceGroups(list, rows, groupOn);
    }

    function layoutIssuanceGroups(list, rows, groupOn) {
        list.querySelectorAll(':scope > li.mp-issue-group').forEach(el => el.remove());

        if (!groupOn) {
            rows.slice()
                .sort((a, b) => Number(a.dataset.mpOrder) - Number(b.dataset.mpOrder))
                .forEach(li => list.appendChild(li));
            return;
        }

        const groups = new Map();
        rows.forEach(li => {
            const key = li.dataset.mpCell || '';
            if (!groups.has(key)) groups.set(key, []);
            groups.get(key).push(li);
        });

        const keys = Array.from(groups.keys()).filter(Boolean).sort(naturalCellSort);
        if (groups.has('')) keys.push('');

        keys.forEach(key => {
            const items = groups.get(key);
            const shown = items.filter(li => !li.classList.contains('mp-row-filtered')).length;
            const head = document.createElement('li');
            head.className = 'mp-issue-group' + (shown ? '' : ' mp-row-filtered');
            head.textContent = `${key ? 'Ячейка ' + key : 'Без ячейки'} · ${shown} ${ordersWord(shown)}`;
            list.appendChild(head);
            items.forEach(li => list.appendChild(li));
        });
    }

    // ---------- «Инвентаризация»: чек-лист по заказам ----------

    function initInventoryUI() {
        if (getRoute() !== 'parcel/inventory') return;
        const content = document.getElementById('content');
        if (!content) return;

        document.body.classList.add('mp-smart-list');

        const run = () => {
            const list = content.querySelector('ul.list');
            if (!list) return;
            if (!document.getElementById('mp-inv-toolbar')) buildInventoryToolbar(content, list);
            enhanceInventoryRows(list);
            enhanceMarketplaceRows();
            applyInventoryView();
        };

        run();

        const list = content.querySelector('ul.list');
        if (list && !list.__mpInvObserver) {
            list.__mpInvObserver = new MutationObserver(() => run());
            list.__mpInvObserver.observe(list, { childList: true });
        }
        setTimeout(run, 700);
        setTimeout(run, 1600);
    }

    function initViewedMarketplaceUI() {
        if (getRoute() !== 'report/viewed') return;
        const run = () => {
            try {
                enhanceMarketplaceRows();
                document.querySelectorAll('#content ul.list').forEach(list => {
                    if (!list.__mpViewedObserver) {
                        list.__mpViewedObserver = new MutationObserver(run);
                        list.__mpViewedObserver.observe(list, { childList: true });
                    }
                });
            } catch (e) {
                console.warn('[MP] Иконки маркетплейсов в заказах в работе', e);
            }
        };
        run();
        setTimeout(run, 350);
        setTimeout(run, 900);
        setTimeout(run, 1800);
        if (!window.__mpViewedWatch) {
            window.__mpViewedWatch = setInterval(() => {
                if (getRoute() !== 'report/viewed') return;
                run();
            }, 1500);
        }
    }

    function buildInventoryToolbar(content, list) {
        const tb = document.createElement('div');
        tb.id = 'mp-inv-toolbar';
        tb.className = 'mp-smart-toolbar';
        tb.innerHTML = `
            <div class="mp-smart-row">
                <input type="text" id="mp-inv-search" placeholder="Поиск: получатель, заказ, штрих-код, ячейка…" autocomplete="off">
                <span id="mp-inv-counter" class="mp-smart-counter"></span>
            </div>
            <div class="mp-smart-row">
                <label><input type="checkbox" id="mp-inv-hide-checked"> Скрывать отмеченные</label>
                <button type="button" id="mp-inv-mark" class="mp-list-btn">Отметить найденные</button>
                <button type="button" id="mp-inv-clear" class="mp-list-btn gray">Снять всё</button>
            </div>`;

        const filterBox = content.querySelector('.box-filter');
        if (filterBox && filterBox.parentNode) {
            filterBox.parentNode.insertBefore(tb, filterBox.nextSibling);
        } else {
            list.parentNode.insertBefore(tb, list);
        }

        tb.querySelector('#mp-inv-search').addEventListener('input', applyInventoryView);
        tb.querySelector('#mp-inv-search').addEventListener('keydown', (e) => {
            if (e.key !== 'Enter') return;
            e.preventDefault();
            const first = Array.from(document.querySelectorAll('#content ul.list > li.mp-inv-row'))
                .find(li => !li.classList.contains('mp-row-filtered') && !li.classList.contains('mp-inv-hide'));
            const cb = first && first.querySelector('input[name^="selected"]');
            if (cb) {
                cb.checked = !cb.checked;
                cb.dispatchEvent(new Event('change', { bubbles: true }));
            }
        });
        tb.querySelector('#mp-inv-hide-checked').addEventListener('change', applyInventoryView);
        tb.querySelector('#mp-inv-mark').addEventListener('click', markInventoryFound);
        tb.querySelector('#mp-inv-clear').addEventListener('click', clearInventoryMarks);
    }

    function enhanceInventoryRows(list) {
        const index = getHistoryCellIndex();

        list.querySelectorAll(':scope > li').forEach((li, i) => {
            if (li.classList.contains('mp-issue-group') || li.classList.contains('center') || !li.querySelector('input[name^="selected"]')) return;

            li.classList.add('mp-inv-row');
            if (!li.dataset.mpOrder) li.dataset.mpOrder = String(i);

            if (!li.dataset.mpSearch) {
                const row = readSiteOrderRow(li);
                const cell = findSiteRowCell(row, index);
                li.dataset.mpCell = cell;
                li.dataset.mpSearch = normSearchText(li.textContent + ' ' + cell);
                ensureOrderCellBadge(li, cell);
            }

            const cb = li.querySelector('input[name^="selected"]');
            if (cb && !li.dataset.mpHooked) {
                li.dataset.mpHooked = '1';
                // Не даём сайту скрывать строку при отметке
                li.addEventListener('click', (e) => {
                    if (e.target && e.target.matches && e.target.matches('input[name^="selected"]')) {
                        e.stopPropagation();
                    }
                }, true);
                cb.addEventListener('change', () => {
                    li.classList.toggle('mp-inv-checked', cb.checked);
                    applyInventoryView();
                });
            }
            li.classList.toggle('mp-inv-checked', !!(cb && cb.checked));
        });
    }

    function applyInventoryView() {
        const list = document.querySelector('#content ul.list');
        const tb = document.getElementById('mp-inv-toolbar');
        if (!list || !tb) return;

        const q = normSearchText(tb.querySelector('#mp-inv-search').value);
        const hideChecked = tb.querySelector('#mp-inv-hide-checked').checked;

        list.querySelectorAll(':scope > li.mp-inv-row').forEach(li => {
            const cb = li.querySelector('input[name^="selected"]');
            const checked = !!(cb && cb.checked);
            const match = !q || (li.dataset.mpSearch || '').indexOf(q) !== -1;
            li.classList.toggle('mp-row-filtered', !match);
            li.classList.toggle('mp-inv-hide', hideChecked && checked);
            li.classList.toggle('mp-inv-checked', checked);
        });

        updateInventoryCounter();
    }

    function updateInventoryCounter() {
        const list = document.querySelector('#content ul.list');
        if (!list) return;
        const rows = Array.from(list.querySelectorAll(':scope > li.mp-inv-row'));
        const checked = rows.filter(li => {
            const cb = li.querySelector('input[name^="selected"]');
            return !!(cb && cb.checked);
        }).length;

        const withCell = rows.filter(li => !!li.dataset.mpCell).length;
        const el = document.getElementById('mp-inv-counter');
        if (el) {
            const text = `Отмечено ${checked} из ${rows.length} · в ячейках: ${withCell}`;
            if (el.textContent !== text) el.textContent = text;
        }
        const marked = document.getElementById('marked');
        if (marked) marked.textContent = String(checked);
    }

    function markInventoryFound() {
        const list = document.querySelector('#content ul.list');
        if (!list) return;
        let n = 0;
        list.querySelectorAll(':scope > li.mp-inv-row').forEach(li => {
            if (li.classList.contains('mp-row-filtered') || li.classList.contains('mp-inv-hide')) return;
            const cb = li.querySelector('input[name^="selected"]');
            if (cb && !cb.checked) {
                cb.checked = true;
                li.classList.add('mp-inv-checked');
                n++;
            }
        });
        applyInventoryView();
        showNotification(`✅ Отмечено: ${n}`, 'ok');
    }

    function clearInventoryMarks() {
        const list = document.querySelector('#content ul.list');
        if (!list) return;
        list.querySelectorAll(':scope > li.mp-inv-row input[name^="selected"]').forEach(cb => {
            cb.checked = false;
            const li = cb.closest('li');
            if (li) li.classList.remove('mp-inv-checked');
        });
        applyInventoryView();
    }

    // «Поставить на баланс»: сразу открываем заказы, минуя выбор поставщика
    function autoOpenShipmentSupplier() {
        if (getRoute() !== 'parcel/shipment') return;
        const link = document.querySelector('#content ul.list li .buttons a[href*="shipment/update"], #content ul.list li a[href*="shipment/update"]');
        if (!link) return;
        const href = link.getAttribute('href');
        if (href && location.href.indexOf(href) === -1) location.replace(href);
    }

    // ============================================================
    // 15.3. СВОЯ КОРЗИНА
    // ============================================================

    let mpCartBusy = false;

    function initCartUI() {
        if (getRoute() !== 'parcel/cart') return;
        const content = document.getElementById('content');
        if (!content) return;

        const build = () => {
            const form = document.getElementById('form-cart');
            if (!form) return;
            if (document.getElementById('mp-cart-ui')) return;

            const cards = form.querySelectorAll('.cart-list');
            if (!cards.length) return;

            let cartData = {};
            try {
                cartData = JSON.parse(localStorage.getItem('cart') || '{}');
            } catch (e) {
                return;
            }
            const keys = Object.keys(cartData);
            if (!keys.length) return;

            document.body.classList.add('mp-cart-custom');

            const wrap = document.createElement('div');
            wrap.id = 'mp-cart-ui';

            keys.forEach(key => {
                const item = cartData[key];
                if (!item) return;
                const nativeCard = document.getElementById('parcel-' + (item.parcel_key || key));
                if (!nativeCard) return;
                wrap.appendChild(buildCartCard(key, item, nativeCard));
            });

            if (!wrap.children.length) return;

            const totalBox = document.createElement('div');
            totalBox.id = 'mp-cart-total';
            totalBox.className = 'mp-cart-total';
            totalBox.innerHTML = `
                <div class="mp-cart-total-main">
                    <div class="mp-cart-total-label">Общая стоимость корзины</div>
                    <div class="mp-cart-total-value">0 ₽</div>
                    <div class="mp-cart-total-sub"></div>
                </div>
                <div class="mp-cart-total-change">${buildChangeBoxHtml('Сдача со всей корзины')}</div>`;
            wireChangeBox(totalBox.querySelector('.mp-change-box'), getCartTotalChangeDue);
            wrap.appendChild(totalBox);

            const footer = document.createElement('div');
            footer.className = 'mp-cart-footer';
            footer.innerHTML = `<button type="button" class="mp-cart-exec-all">✅ Провести все</button>`;
            footer.querySelector('.mp-cart-exec-all').onclick = executeAllCartItems;
            wrap.appendChild(footer);

            form.parentNode.insertBefore(wrap, form);
            updateCartAllButton();
        };

        build();
        setTimeout(build, 300);
        setTimeout(build, 1000);

        if (!content.__mpCartObserver) {
            content.__mpCartObserver = new MutationObserver(() => build());
            content.__mpCartObserver.observe(content, { childList: true, subtree: true });
        }
    }

    function personNameMatches(a, b) {
        const at = String(a || '').split(' ').filter(Boolean);
        const bt = String(b || '').split(' ').filter(Boolean);
        if (at.length < 2 || bt.length < 2) return false;
        const small = at.length <= bt.length ? at : bt;
        const large = at.length <= bt.length ? bt : at;
        return small.every(token => large.includes(token));
    }

    function getHistoryMarketplace(orderNum, recipient) {
        const targetNum = normOrderNumber(orderNum);
        const targetName = normPersonName(recipient);
        if (!targetNum && !targetName) return null;

        const history = GM.get('mp_item_history', {});
        const byNumber = [];
        const byExactName = [];
        const byPartialName = [];

        Object.keys(history).forEach(key => {
            const entry = history[key];
            if (!entry) return;

            const parsed = parseItemInfo(entry);
            let mp = entry.marketplace && entry.marketplace !== 'Другое'
                ? entry.marketplace
                : parsed.marketplace;
            if (mp && mp !== 'Другое' && !MP_ROW_BADGES[mp]) {
                mp = detectMarketplace([mp, parsed.sender].filter(Boolean).join(' '));
            }

            const info = {
                marketplace: mp || 'Другое',
                sender: parsed.sender || entry.sender || '',
                name: normPersonName(parsed.name || entry.recipient || ''),
                acceptedTs: Number(entry.acceptedTs) || 0
            };

            const num = normOrderNumber(entry.parcelNumber || entry.supplierNum || '');
            if (targetNum && num === targetNum) byNumber.push(info);

            if (targetName && info.name) {
                if (info.name === targetName) byExactName.push(info);
                else if (personNameMatches(targetName, info.name)) byPartialName.push(info);
            }
        });

        const pick = list => {
            if (!list.length) return null;
            const actual = list.filter(item => item.marketplace && item.marketplace !== 'Другое');
            const pool = actual.length ? actual : list;
            return pool.slice().sort((a, b) => b.acceptedTs - a.acceptedTs)[0];
        };
        const toResult = item => item ? { marketplace: item.marketplace, sender: item.sender } : null;

        const numberPick = pick(byNumber);
        if (numberPick && numberPick.marketplace !== 'Другое') return toResult(numberPick);

        const exactNamePick = pick(byExactName);
        if (exactNamePick && exactNamePick.marketplace !== 'Другое') return toResult(exactNamePick);

        const partialNamePick = pick(byPartialName);
        if (partialNamePick && partialNamePick.marketplace !== 'Другое') return toResult(partialNamePick);

        return toResult(numberPick || exactNamePick || partialNamePick);
    }

    function getCartContext(item, nativeCard) {
        const sum = Number(item.total || (Number(item.price || 0) + Number(item.storage_price || 0)) || 0);
        const num = normalizeOrderNum(item.parcel_number || '');
        let kf = 0;
        const countMatch = String(item.parcel_number || '').match(/-\s*(\d+)\s*товаров/i);
        if (countMatch) kf = parseInt(countMatch[1], 10) || 0;
        if (!kf) kf = parseInt(item.quantity, 10) || 0;
        if (!kf) kf = 1;

        const storageText = (item.storages || []).map(s => s && s.name).filter(Boolean).join(' ');
        const itemSender = String(item.sender || item.marketplace || '').trim();
        let recipient = String(item.recipient || item.name || '').trim();
        if (!recipient && nativeCard) {
            const recipientMatch = String(nativeCard.innerText || '').match(/Получатель:\s*([^\n]+)/i);
            if (recipientMatch) recipient = recipientMatch[1].trim();
        }
        const source = [
            itemSender, item.supplier, item.store, recipient, storageText,
            nativeCard ? (nativeCard.innerText || '') : ''
        ].filter(Boolean).join(' ');

        let phone = String(item.telephone || item.phone || '').trim();
        if (!phone && nativeCard) {
            const phoneMatch = String(nativeCard.innerText || '').match(/Телефон:\s*([+\d\s()\-]+)/i);
            if (phoneMatch) phone = phoneMatch[1].trim();
        }
        const cellNames = (item.storages || []).map(s => s && s.name).filter(Boolean);
        let barcodes = Array.isArray(item.barcodes)
            ? item.barcodes.filter(Boolean)
            : (item.barcode ? [item.barcode] : []);
        if (!barcodes.length && nativeCard) {
            barcodes = Array.from(nativeCard.querySelectorAll('input[name^="packages"], input[name^="parcels"]'))
                .map(cb => cb.value).filter(Boolean);
        }
        const parcelId = String(item.parcel_id || '');

        const historyInfo = getHistoryMarketplace(num, recipient);
        const mp = historyInfo && historyInfo.marketplace && historyInfo.marketplace !== 'Другое'
            ? historyInfo.marketplace
            : detectMarketplace(source);
        const sender = (historyInfo && historyInfo.sender) || itemSender;

        let kg = 0;
        const kgMatch = source.match(/(\d+(?:[.,]\d+)?)\s*(?:кг|kg)(?![а-яa-z])/i);
        if (kgMatch) kg = toNumber(kgMatch[1]);

        return { sum, num, kf, mp, kg, sender, recipient, phone, cell: cellNames.join(', '), parcelId, barcodes };
    }

    function calcCartEmployee(base, kg) {
        const sum = Number(base) || 0;
        if (!(kg > 0)) return Math.ceil(sum / 2);
        const weightCost = Math.round(kg * KG_PRICE_PER_KG * 100) / 100;
        const delivery = Math.max(0, sum - weightCost);
        return Math.min(sum, weightCost + Math.ceil(delivery / 2));
    }

    function getCartCardPayable(card, ctxOverride) {
        if (!card) return 0;
        const ctx = ctxOverride || card.__mpCtx || {};
        const base = Math.max(0, Number(ctx.sum) || 0);
        const packInput = card.querySelector('.mp-cart-pack-qty');
        const qty = Math.max(0, Math.floor(toNumber(packInput ? packInput.value : 0)));
        const price = toNumber(getPackagesState().price);
        return Math.max(0, Math.round((base + qty * price) * 100) / 100);
    }

    function getCartCardChangeDue(card) {
        if (!card) return 0;
        const ctx = card.__mpCtx || {};
        const commentEl = card.querySelector('.mp-cart-comment');
        const taken = commentEl ? parseTakenFromComment(commentEl.value) : null;
        const base = (taken === null || taken === undefined) ? Math.max(0, Number(ctx.sum) || 0) : Math.max(0, Number(taken) || 0);
        const packInput = card.querySelector('.mp-cart-pack-qty');
        const qty = Math.max(0, Math.floor(toNumber(packInput ? packInput.value : 0)));
        const price = toNumber(getPackagesState().price);
        return Math.max(0, Math.round((base + qty * price) * 100) / 100);
    }

    function getCartActiveCards() {
        return Array.from(document.querySelectorAll('#mp-cart-ui .mp-cart-item'))
            .filter(card => !card.classList.contains('mp-cart-done'));
    }

    function getCartTotalDue() {
        return Math.round(getCartActiveCards()
            .reduce((sum, card) => sum + getCartCardPayable(card), 0) * 100) / 100;
    }

    function getCartTotalChangeDue() {
        return Math.round(getCartActiveCards()
            .reduce((sum, card) => sum + getCartCardChangeDue(card), 0) * 100) / 100;
    }

    function updateCartTotalBox() {
        const totalBox = document.getElementById('mp-cart-total');
        if (!totalBox) return;
        const active = getCartActiveCards();
        const total = active.reduce((sum, card) => sum + getCartCardPayable(card), 0);
        const val = totalBox.querySelector('.mp-cart-total-value');
        if (val) val.textContent = cashMoney(total) + ' ₽';
        const sub = totalBox.querySelector('.mp-cart-total-sub');
        if (sub) {
            sub.textContent = active.length
                ? `Заказов к оплате: ${active.length}` + (total > 0 ? ` · в том числе пакеты, если выбраны` : '')
                : 'Все заказы проведены';
        }
        const root = totalBox.querySelector('.mp-change-box');
        if (root && typeof root.__mpUpdateChange === 'function') root.__mpUpdateChange();
    }

    function renderCartPackInfo(card) {
        const packInput = card.querySelector('.mp-cart-pack-qty');
        const packInfo = card.querySelector('.mp-cart-pack-info');
        if (!packInput || !packInfo) return;

        const state = getPackagesState();
        const price = toNumber(state.price);
        const stock = Math.max(0, parseInt(state.stock, 10) || 0);
        let qty = Math.max(0, Math.floor(toNumber(packInput.value)));
        if (qty > stock) qty = stock;
        if (String(qty) !== packInput.value) packInput.value = qty;

        const priceText = price > 0 ? `${money(price)}/шт` : 'цена не задана';
        packInfo.textContent = `${qty} шт × ${priceText} = ${money(qty * price)} · остаток ${stock}`;
        refreshChangeCalc(card);
        updateCartTotalBox();
    }

    function refreshCartPackages() {
        document.querySelectorAll('.mp-cart-item').forEach(renderCartPackInfo);
    }

    function getCartReportData(card) {
        const ctx = card.__mpCtx || {};
        const item = card.__mpItem || {};
        const commentEl = card.querySelector('.mp-cart-comment');
        const comment = commentEl ? String(commentEl.value || '').trim() : '';
        const method = (card.__mpGetMethod && card.__mpGetMethod()) || '';
        const packInput = card.querySelector('.mp-cart-pack-qty');
        const packages = Math.max(0, Math.floor(toNumber(packInput ? packInput.value : 0)));
        const mpMeta = MP_ROW_BADGES[ctx.mp] || MP_ROW_BADGES['Другое'];
        return {
            num: ctx.num || normalizeOrderNum(item.parcel_number || '') || '—',
            mp: mpMeta.title || ctx.mp || '—',
            name: ctx.recipient || item.recipient || '—',
            phone: ctx.phone || item.telephone || '—',
            cell: ctx.cell || '—',
            amount: Number(ctx.sum) || 0,
            payment: method,
            paymentLabel: method === 'without-pay' ? 'Без оплаты' : (PAY_LABELS[method] || (method ? method : 'не выбрана')),
            comment,
            packages,
            at: new Date(),
            done: card.classList.contains('mp-cart-done')
        };
    }

    async function captureCartCard(card) {
        const h2c = await loadHtml2Canvas();
        if (!h2c || !card) return null;
        const commentEl = card.querySelector('.mp-cart-comment');
        const comment = commentEl ? String(commentEl.value || '').trim() : '';
        const rect = card.getBoundingClientRect();
        const clone = card.cloneNode(true);
        clone.classList.add('mp-cart-done');
        clone.querySelectorAll('.mp-cart-result-actions, .mp-cart-error, .mp-cart-pay, .mp-cart-packs, .mp-cart-gen, .mp-cart-sub')
            .forEach(el => el.remove());
        clone.querySelectorAll('textarea').forEach(area => {
            const view = document.createElement('div');
            view.className = 'mp-cart-comment-view';
            view.textContent = comment || 'Без комментария';
            view.style.cssText = 'width:100%;min-height:56px;background:#fff;color:#1f2937;' +
                'border:1px solid #d3dbea;border-radius:9px;padding:9px 11px;font:13px/1.4 Arial,sans-serif;' +
                'white-space:pre-wrap;box-sizing:border-box;';
            area.replaceWith(view);
        });
        const width = Math.max(320, Math.round(rect.width) || 594);
        clone.style.position = 'fixed';
        clone.style.left = '-10000px';
        clone.style.top = '0';
        clone.style.width = width + 'px';
        clone.style.maxWidth = 'none';
        clone.style.margin = '0';
        clone.style.boxSizing = 'border-box';
        clone.style.zIndex = '-1';
        document.body.appendChild(clone);
        try {
            await new Promise(resolve => setTimeout(resolve, 60));
            return await h2c(clone, {
                backgroundColor: '#ffffff',
                scale: 2,
                useCORS: true,
                logging: false,
                width: clone.scrollWidth,
                height: clone.scrollHeight
            });
        } catch (e) {
            console.warn('[MP] Не удалось снять карточку корзины', e);
            return null;
        } finally {
            clone.remove();
        }
    }

    async function copyCartScreenshot(card, btn) {
        if (mpReportBusy) return;
        mpReportBusy = true;
        const originalText = btn ? btn.textContent : '';
        if (btn) {
            btn.disabled = true;
            btn.textContent = '⏳...';
        }
        const data = getCartReportData(card);
        const canvasPromise = (async () => {
            const shot = await captureCartCard(card);
            return shot || buildFallbackReport(data);
        })();
        try {
            await copyCanvasToClipboardOrDownload(
                canvasPromise,
                reportFileName(data.num),
                '📋 Скриншот скопирован — вставляйте в чат'
            );
        } catch (e) {
            console.error('[MP] Скриншот корзины', e);
            showNotification('❌ Не удалось сформировать скриншот', 'err');
        } finally {
            mpReportBusy = false;
            if (btn) {
                btn.disabled = false;
                btn.textContent = originalText;
            }
        }
    }

    async function copyCartComment(card, btn) {
        const commentEl = card.querySelector('.mp-cart-comment');
        const comment = commentEl ? String(commentEl.value || '').trim() : '';
        const ok = await copyPlainText(comment);
        if (!ok) showNotification('❌ Не удалось скопировать комментарий', 'err');
        else if (!comment) showNotification('Комментарий пуст', 'warn');
        else showNotification('📝 Комментарий скопирован', 'ok');
    }

    function buildCartCard(key, item, nativeCard) {
        const parcelId = String(item.parcel_id || '');
        const storageItems = Array.isArray(item.storages)
            ? item.storages
            : (item.storages && typeof item.storages === 'object' ? Object.values(item.storages) : []);
        const cells = [];
        const addCell = raw => {
            String(raw == null ? '' : raw).split(/\s*,\s*/).forEach(part => {
                const name = normalizeCellName(part);
                if (name && !cells.includes(name)) cells.push(name);
            });
        };
        storageItems.forEach(s => addCell(s && (s.name || s.cell || s)));
        addCell(item.cell);
        addCell(item.storage);
        addCell(item.cell_name);
        const methods = (item.payment_methods || []).filter(m => m === 'cash' || m === 'card');
        const sum = Number(item.total || (Number(item.price || 0) + Number(item.storage_price || 0)) || 0);
        const ctx = getCartContext(item, nativeCard);
        if (!cells.length && ctx.cell) addCell(ctx.cell);
        if (!cells.length && nativeCard) {
            const nativeText = String(nativeCard.innerText || nativeCard.textContent || '');
            const cellMatch = nativeText.match(/Ячейка\s*:\s*([^\n\r]+)/i);
            if (cellMatch) addCell(cellMatch[1].split(/[;]/)[0]);
        }
        const cellText = cells.length ? cells.join(', ') : '—';
        const mpMeta = MP_ROW_BADGES[ctx.mp] || MP_ROW_BADGES['Другое'];
        const mpTitle = ctx.sender && ctx.sender !== mpMeta.title
            ? `${mpMeta.title}: ${ctx.sender}`
            : mpMeta.title;

        const card = document.createElement('div');
        card.className = 'mp-cart-item';
        card.dataset.key = key;
        card.__mpItem = item;
        card.__mpNativeCard = nativeCard;
        card.__mpCtx = ctx;

        card.innerHTML = `
            <div class="mp-cart-main">
            <div class="mp-cart-top">
                <div class="mp-cart-head">Выдача заказа ${escHtml(item.supplier || '')} № ${escHtml(item.parcel_number || '')}</div>
                <div class="mp-cell-big-card mp-cart-cell-big${cells.length ? '' : ' none'}" title="Ячейка заказа"><b>${escHtml(cellText)}</b><span>ячейка</span></div>
                <div class="mp-cart-mp mp-mp-badge mp-mp-badge-${mpMeta.key}" data-mp="${mpMeta.key}"
                     data-label="${escHtml(mpMeta.label)}" title="${escHtml(mpTitle)}"
                     role="img" aria-label="${escHtml(mpMeta.title)}"></div>
            </div>
            <div class="mp-cart-meta">
                Ячейка: <span class="mp-cart-cell">${escHtml(cellText)}</span><br>
                ${item.recipient ? 'Получатель: ' + escHtml(item.recipient) + '<br>' : ''}
                ${item.telephone ? 'Телефон: ' + escHtml(item.telephone) + '<br>' : ''}
                ${item.quantity ? 'Мест: ' + escHtml(item.quantity) + '<br>' : ''}
                Сумма: <b class="mp-amount-value">${sum.toFixed(2)} ₽</b>
            </div>
            ${methods.length ? `<div class="mp-cart-pay">${methods.map(m => `<button type="button" data-method="${m}">${m === 'cash' ? '💵 Наличные' : '💳 Карта'}</button>`).join('')}</div>` : ''}
            <div class="mp-cart-gen">
                <button type="button" data-gen="employee">Сотрудник</button>
                <button type="button" data-gen="flyer">Флаер</button>
                <button type="button" data-gen="refusal">Отказ</button>
                <button type="button" data-gen="wb5">Отказ 5% ВБ</button>
                <button type="button" data-gen="yandex">ЯМ</button>

            </div>
            <div class="mp-cart-sub mp-cart-refusal mp-hidden">
                <div class="mp-cart-rows">
                    <div class="mp-cart-row"><input type="number" class="mp-cart-refuse-val" placeholder="Сумма позиции отказа"><button type="button">+</button></div>
                </div>
                <div class="mp-cart-sub-actions">
                    <button type="button" data-refuse="std">Посчитать</button>
                    <button type="button" data-refuse="emp">Посчитать (сотрудник)</button>
                </div>
            </div>
            <div class="mp-cart-sub mp-cart-wb5 mp-hidden">
                <div class="mp-cart-rows">
                    <div class="mp-cart-row"><input type="number" class="mp-cart-wb5-val" placeholder="Сумма позиции отказа"><button type="button">+</button></div>
                </div>
                <div class="mp-cart-sub-actions">
                    <button type="button" data-wb5="std">Посчитать</button>
                    <button type="button" data-wb5="emp">Посчитать (сотрудник)</button>
                </div>
            </div>
            <div class="mp-cart-sub mp-cart-yandex mp-hidden">
                <div class="mp-cart-rows">
                    <div class="mp-cart-row"><input type="number" class="mp-cart-yandex-val" placeholder="Сумма выкупа"><button type="button">+</button></div>
                </div>
                <div class="mp-cart-sub-actions">
                    <button type="button" data-yandex-act="issue">Выдача</button>
                    <button type="button" data-yandex-act="refusal">Отказ</button>
                </div>
                <div class="mp-cart-yandex-choice mp-hidden">
                    <button type="button" data-role="client">Клиент (10%)</button>
                    <button type="button" data-role="employee">Сотрудник (5%)</button>
                    <button type="button" data-role="cancel">Отмена</button>
                </div>
            </div>
            <div class="mp-cart-packs">
                <span class="mp-cart-packs-label">📦 Пакеты</span>
                <button type="button" class="mp-cart-pack-minus">−</button>
                <input type="number" class="mp-cart-pack-qty" min="0" step="1" value="0">
                <button type="button" class="mp-cart-pack-plus">+</button>
                <span class="mp-cart-pack-info"></span>
            </div>
            <textarea class="mp-cart-comment" placeholder="Комментарий к заказу (можно оставить пустым)"></textarea>
            <div class="mp-cart-result-actions mp-hidden">
                <button type="button" class="mp-cart-result-btn mp-cart-shot-btn">📸 Скриншот</button>
                <button type="button" class="mp-cart-result-btn mp-cart-text-btn">📝 Текст</button>
            </div>
            <div class="mp-cart-error mp-hidden"></div>
            </div>
            <div class="mp-cart-side">
                ${buildChangeBoxHtml('Сдача по заказу')}
            </div>`;

        const cardChangeBox = card.querySelector('.mp-cart-side .mp-change-box');
        wireChangeBox(cardChangeBox, () => getCartCardChangeDue(card));

        let method = methods.includes('cash') ? 'cash' : (methods[0] || '');

        const applyMethod = (m) => {
            method = m;
            card.querySelectorAll('.mp-cart-pay button').forEach(btn => {
                btn.classList.toggle('active', btn.getAttribute('data-method') === m);
            });
            if (!parcelId || !m) return;
            const radio = nativeCard.querySelector(`input[name="parcels[${parcelId}][payment_method]"][value="${m}"]`);
            if (radio) {
                radio.checked = true;
                radio.dispatchEvent(new Event('change', { bubbles: true }));
            }
        };

        card.querySelectorAll('.mp-cart-pay button').forEach(btn => {
            btn.onclick = () => applyMethod(btn.getAttribute('data-method'));
        });
        applyMethod(method);

        const commentEl = card.querySelector('.mp-cart-comment');
        const shotBtn = card.querySelector('.mp-cart-shot-btn');
        const textBtn = card.querySelector('.mp-cart-text-btn');
        if (shotBtn) shotBtn.onclick = () => copyCartScreenshot(card, shotBtn);
        if (textBtn) textBtn.onclick = () => copyCartComment(card, textBtn);
        const refusalPanel = card.querySelector('.mp-cart-refusal');
        const wb5Panel = card.querySelector('.mp-cart-wb5');
        const yandexPanel = card.querySelector('.mp-cart-yandex');
        const yandexChoice = card.querySelector('.mp-cart-yandex-choice');
        const refreshCommentChange = () => {
            refreshChangeCalc(card);
            updateCartTotalBox();
        };
        if (commentEl) {
            commentEl.addEventListener('input', refreshCommentChange);
            commentEl.addEventListener('change', refreshCommentChange);
        }
        const setComment = (text) => {
            if (commentEl) commentEl.value = text;
            refreshCommentChange();
        };

        const setupRows = (container, inputClass) => {
            const update = () => {
                const rows = container.querySelectorAll('.mp-cart-row');
                rows.forEach((row, index) => {
                    const btn = row.querySelector('button');
                    if (!btn) return;
                    const isLast = index === rows.length - 1;
                    btn.textContent = isLast ? '+' : '✖';
                    btn.title = isLast ? 'Добавить позицию' : 'Удалить позицию';
                    btn.onclick = () => {
                        if (!isLast) {
                            row.remove();
                            update();
                            return;
                        }
                        const newRow = document.createElement('div');
                        newRow.className = 'mp-cart-row';
                        newRow.innerHTML = `<input type="number" class="${inputClass}" placeholder="${inputClass === 'mp-cart-yandex-val' ? 'Сумма выкупа' : 'Сумма позиции отказа'}"><button type="button">+</button>`;
                        container.appendChild(newRow);
                        update();
                        const input = newRow.querySelector('input');
                        if (input) input.focus();
                    };
                });
            };
            update();
        };
        setupRows(card.querySelector('.mp-cart-refusal .mp-cart-rows'), 'mp-cart-refuse-val');
        setupRows(card.querySelector('.mp-cart-wb5 .mp-cart-rows'), 'mp-cart-wb5-val');
        setupRows(card.querySelector('.mp-cart-yandex .mp-cart-rows'), 'mp-cart-yandex-val');

        const calcRefusal = (isEmployee) => {
            const values = [];
            refusalPanel.querySelectorAll('.mp-cart-refuse-val').forEach(input => {
                const v = toNumber(input.value);
                if (v > 0) values.push(v);
            });
            if (!values.length) {
                alert('Введите хотя бы одну сумму позиций отказа.');
                return;
            }
            const refusedSum = values.reduce((a, b) => a + b, 0);
            const count = values.length;
            const kv = Math.max(0, ctx.kf - count);
            let comment = '';

            if (ctx.kf <= count) {
                comment = `${ctx.num} товаров ${ctx.mp} выдано 0 из ${ctx.kf}, взято 0р, полный отказ на месте`;
            } else if (!isEmployee) {
                const taken = Math.max(0, Math.round(ctx.sum - refusedSum * 0.10));
                comment = `${ctx.num} товаров ${ctx.mp} выдано ${kv} из ${ctx.kf}, взято ${taken}р, частичный отказ на месте`;
            } else {
                const sumEmployee = calcCartEmployee(ctx.sum, ctx.kg);
                const taken = Math.max(0, Math.round(sumEmployee - refusedSum * 0.05));
                comment = `${ctx.num} товаров ${ctx.mp} выдано ${kv} из ${ctx.kf}, взято ${taken}р, частичный отказ на месте (сотрудник)`;
            }

            setComment(comment);
            refusalPanel.classList.add('mp-hidden');
        };

        card.querySelector('[data-refuse="std"]').onclick = () => calcRefusal(false);
        card.querySelector('[data-refuse="emp"]').onclick = () => calcRefusal(true);

        const calcCartWb5 = (isEmployee) => {
            const validationError = getWb5RefusalError(ctx.sum, ctx.mp);
            if (validationError) {
                alert(validationError);
                return;
            }
            const values = [];
            wb5Panel.querySelectorAll('.mp-cart-wb5-val').forEach(input => {
                const v = toNumber(input.value);
                if (v > 0) values.push(v);
            });
            if (!values.length) {
                alert('Введите хотя бы одну сумму позиций отказа.');
                return;
            }
            const refusedSum = values.reduce((a, b) => a + b, 0);
            const comment = buildWb5RefusalComment({
                nz: ctx.num, kf: ctx.kf, count: values.length, mp: ctx.mp,
                baseSum: ctx.sum, refusedSum, isEmployee
            });
            setComment(comment);
            wb5Panel.classList.add('mp-hidden');
        };
        card.querySelector('[data-wb5="std"]').onclick = () => calcCartWb5(false);
        card.querySelector('[data-wb5="emp"]').onclick = () => calcCartWb5(true);

        let yandexAction = null;

        const getYandexData = () => {
            let total = 0;
            let filled = 0;
            yandexPanel.querySelectorAll('.mp-cart-yandex-val').forEach(input => {
                const v = toNumber(input.value);
                if (v > 0) {
                    total += v;
                    filled++;
                }
            });
            return { total, filled };
        };

        const finishYandex = (role) => {
            const percent = role === 'employee' ? 5 : 10;
            const { total, filled } = getYandexData();
            let comment = '';

            if (yandexAction === 'issue') {
                const taken = Math.round(total * percent / 100);
                comment = `${ctx.num} товаров ЯМ выдано, взято ${taken}р`;
            } else if (yandexAction === 'refusal') {
                if (filled === 0) {
                    comment = `${ctx.num} товаров ЯМ выдано 0 из ${ctx.kf}, взято 0р, полный отказ на месте`;
                } else {
                    const taken = Math.round(total * percent / 100);
                    comment = `${ctx.num} товаров ЯМ выдано ${filled} из ${ctx.kf}, взято ${taken}р, частичный отказ на месте`;
                }
            }

            if (comment) setComment(comment);
            yandexChoice.classList.add('mp-hidden');
            yandexPanel.classList.add('mp-hidden');
            yandexAction = null;
        };

        card.querySelector('[data-yandex-act="issue"]').onclick = () => {
            yandexAction = 'issue';
            yandexChoice.classList.remove('mp-hidden');
        };
        card.querySelector('[data-yandex-act="refusal"]').onclick = () => {
            yandexAction = 'refusal';
            yandexChoice.classList.remove('mp-hidden');
        };
        yandexChoice.querySelectorAll('button[data-role]').forEach(btn => {
            btn.onclick = () => {
                const role = btn.getAttribute('data-role');
                if (role === 'cancel') {
                    yandexChoice.classList.add('mp-hidden');
                    yandexAction = null;
                    return;
                }
                finishYandex(role);
            };
        });

        card.querySelectorAll('[data-gen]').forEach(btn => {
            btn.onclick = () => {
                const type = btn.getAttribute('data-gen');

                if (type === 'refusal') {
                    refusalPanel.classList.toggle('mp-hidden');
                    wb5Panel.classList.add('mp-hidden');
                    yandexPanel.classList.add('mp-hidden');
                    return;
                }
                if (type === 'wb5') {
                    wb5Panel.classList.toggle('mp-hidden');
                    refusalPanel.classList.add('mp-hidden');
                    yandexPanel.classList.add('mp-hidden');
                    yandexChoice.classList.add('mp-hidden');
                    yandexAction = null;
                    return;
                }
                if (type === 'yandex') {
                    yandexPanel.classList.toggle('mp-hidden');
                    refusalPanel.classList.add('mp-hidden');
                    wb5Panel.classList.add('mp-hidden');
                    yandexChoice.classList.add('mp-hidden');
                    yandexAction = null;
                    return;
                }
                if (ctx.sum <= 0) {
                    alert('Не удалось определить сумму заказа.');
                    return;
                }

                const sumEmployee = calcCartEmployee(ctx.sum, ctx.kg);
                let comment = '';
                if (type === 'employee') {
                    comment = `${ctx.num} товаров ${ctx.mp} выдано, взято ${sumEmployee}р, 5%, сотрудник`;
                } else if (type === 'flyer') {
                    comment = `${ctx.num} товаров ${ctx.mp} выдано, взято 0р, флаер`;
                }
                if (comment) setComment(comment);
            };
        });

        const packInput = card.querySelector('.mp-cart-pack-qty');
        const updatePackInfo = () => renderCartPackInfo(card);
        packInput.addEventListener('input', updatePackInfo);
        card.querySelector('.mp-cart-pack-minus').onclick = () => {
            packInput.value = Math.max(0, (parseInt(packInput.value, 10) || 0) - 1);
            updatePackInfo();
        };
        card.querySelector('.mp-cart-pack-plus').onclick = () => {
            const state = getPackagesState();
            const stock = Math.max(0, parseInt(state.stock, 10) || 0);
            packInput.value = Math.min(stock, (parseInt(packInput.value, 10) || 0) + 1);
            updatePackInfo();
        };
        updatePackInfo();

        card.__mpItem = item;
        card.__mpNativeCard = nativeCard;
        card.__mpGetMethod = () => method;
        card.__mpCtx = ctx;

        return card;
    }

    function getCartNativeCard(card) {
        const item = card.__mpItem || {};
        const key = card.dataset.key || '';
        return document.getElementById('parcel-' + (item.parcel_key || key)) || card.__mpNativeCard;
    }

    function updateCartAllButton() {
        const btn = document.querySelector('.mp-cart-exec-all');
        if (!btn) return;
        const cards = Array.from(document.querySelectorAll('#mp-cart-ui .mp-cart-item'));
        const active = cards.filter(card => !card.classList.contains('mp-cart-done'));
        updateCartTotalBox();
        if (mpCartBusy) {
            btn.disabled = true;
            return;
        }
        btn.disabled = active.length === 0;
        btn.textContent = active.length ? `✅ Провести все (${active.length})` : '✅ Все проведены';
    }

    function buildCartCashMeta(ctx, comment) {
        const c = ctx || {};
        return {
            recipient: c.recipient || '',
            phone: c.phone || '',
            marketplace: c.mp || '',
            cell: c.cell || '',
            barcode: (c.barcodes && c.barcodes[0]) || '',
            barcodes: c.barcodes || [],
            parcelNumber: c.num || '',
            parcelId: c.parcelId || '',
            packages: 0,
            comment: comment || '',
            source: 'sale'
        };
    }

    function recordCartCash(card, amount, method, comment, ctx) {
        if (!moduleSettings.cash || card.dataset.mpCashRecorded === '1') return;
        const taken = parseTakenFromComment(comment);
        const revenue = (taken === null || taken === undefined) ? toNumber(amount) : taken;
        const payMethod = method || 'cash';
        const orderNum = ctx && ctx.num ? ctx.num : '';
        const meta = buildCartCashMeta(ctx, comment);
        if (revenue > 0 && payMethod && payMethod !== 'without-pay') {
            recordCashTransaction(revenue, payMethod, orderNum, '', meta);
        } else {
            const zeroMethod = payMethod && payMethod !== 'without-pay' ? payMethod : 'cash';
            const zeroNote = payMethod === 'without-pay' ? 'Без оплаты' : 'Оплата 0 ₽';
            recordCashTransaction(0, zeroMethod, orderNum, zeroNote, meta);
        }
        card.dataset.mpCashRecorded = '1';
    }

    function executeCartItem(key, item, card, nativeCard, getMethod, ctx) {
        return new Promise(resolve => {
            if (card.classList.contains('mp-cart-done')) {
                resolve(true);
                return;
            }

            const err = card.querySelector('.mp-cart-error');
            if (err) {
                err.textContent = '';
                err.classList.add('mp-hidden');
            }

            const liveNativeCard = getCartNativeCard(card) || nativeCard;
            const paymentMethod = getMethod() || 'cash';
            const parcelId = String(item.parcel_id || '');
            const commentEl = card.querySelector('.mp-cart-comment');
            const comment = commentEl ? String(commentEl.value || '').trim() : '';

            const packInput = card.querySelector('.mp-cart-pack-qty');
            const packQty = Math.max(0, Math.floor(toNumber(packInput ? packInput.value : 0)));
            if (packQty > 0) {
                const packState = getPackagesState();
                const packStock = Math.max(0, parseInt(packState.stock, 10) || 0);
                if (!(toNumber(packState.price) > 0)) {
                    showCartError(card, 'Не задана цена пакета');
                    resolve(false);
                    return;
                }
                if (packQty > packStock) {
                    showCartError(card, `На остатке только ${packStock} шт. пакетов`);
                    resolve(false);
                    return;
                }
            }

            let amount = '';
            if (parcelId && liveNativeCard) {
                const amountInput = liveNativeCard.querySelector(`input[name="parcels[${parcelId}][amount]"]`);
                if (amountInput) amount = amountInput.value;
            }
            if (!amount) {
                amount = Number(item.total || (Number(item.price || 0) + Number(item.storage_price || 0)) || 0).toFixed(2);
            }

            const footer = document.getElementById('cart-footer');
            if (footer) {
                const c = footer.querySelector('input[name="comment"]');
                if (c) {
                    c.disabled = false;
                    c.value = comment;
                }
                const t = footer.querySelector('input[name="total_amount"]');
                if (t) {
                    t.disabled = false;
                    t.value = amount;
                    t.readOnly = true;
                }
                const s = footer.querySelector('input[name="surrender"]');
                if (s) {
                    s.disabled = false;
                    s.value = '0.00';
                }
            }

            const nativeFn = (PAGE && typeof PAGE.setIssued === 'function') ? PAGE.setIssued : window.setIssued;
            if (typeof nativeFn !== 'function') {
                showCartError(card, 'Не найдена функция проведения корзины');
                resolve(false);
                return;
            }

            let timer = null;
            let settled = false;
            const finish = (ok, message) => {
                if (settled) return;
                settled = true;
                if (timer) clearInterval(timer);
                card.classList.remove('mp-cart-processing');

                if (!ok) {
                    if (message) showCartError(card, message);
                    resolve(false);
                    return;
                }

                finishCartItem(card, commentEl);
                recordCartCash(card, amount, paymentMethod, comment, ctx);

                if (packQty > 0 && !card.dataset.mpPackSold) {
                    card.dataset.mpPackSold = '1';
                    sellPackages(packQty, paymentMethod, ctx && ctx.num ? ctx.num : '', buildCartCashMeta(ctx, ''));
                    refreshCartPackages();
                }
                resolve(true);
            };

            card.classList.add('mp-cart-processing');
            const started = Date.now();
            timer = setInterval(() => {
                const success = liveNativeCard ? liveNativeCard.querySelector('.success') : null;
                const warning = liveNativeCard ? liveNativeCard.querySelector('.warning') : null;
                let stillInCart = true;
                try {
                    stillInCart = !!JSON.parse(localStorage.getItem('cart') || '{}')[key];
                } catch (e) { /* ignore */ }

                if (success || !stillInCart) {
                    finish(true);
                    return;
                }
                if (warning) {
                    finish(false, String(warning.textContent || 'Ошибка проведения').trim());
                    return;
                }
                if (Date.now() - started > 20000) {
                    finish(false, 'Сайт не подтвердил проведение');
                }
            }, 400);

            nativeFn.call(PAGE, [key], 0);
        });
    }

    function waitMs(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    // Родной setIssued сам последовательно проводит все ключи корзины.
    // Перехватываем только его AJAX-запросы, чтобы подставить комментарий
    // конкретного заказа; токен и остальные поля остаются родными.
    function installCartCommentBridge(entries) {
        const jq = (PAGE && (PAGE.jQuery || PAGE.$)) || null;
        if (!jq || typeof jq.ajax !== 'function') return () => {};

        const byParcel = new Map();
        entries.forEach(entry => {
            const pid = String((entry.item && entry.item.parcel_id) || '');
            if (pid) byParcel.set(pid, entry);
        });

        const origAjax = jq.ajax;
        const wrapped = function (settings) {
            try {
                if (settings && typeof settings === 'object' && typeof settings.data === 'string') {
                    const params = new URLSearchParams(settings.data);
                    let parcelId = '';
                    for (const key of params.keys()) {
                        const match = key.match(/^parcels\[(\d+)\]/);
                        if (match) {
                            parcelId = match[1];
                            break;
                        }
                    }
                    const entry = parcelId ? byParcel.get(parcelId) : null;
                    if (entry) {
                        params.set('comment', entry.comment);
                        settings.data = params.toString();
                    }
                }
            } catch (e) { /* не ломаем родной запрос */ }
            return origAjax.apply(this, arguments);
        };

        jq.ajax = wrapped;
        return () => {
            if (jq.ajax === wrapped) jq.ajax = origAjax;
        };
    }

    function buildCartBatchEntries(cards) {
        const entries = [];
        for (const card of cards) {
            const item = card.__mpItem;
            if (!item) continue;
            const nativeCard = getCartNativeCard(card);
            const err = card.querySelector('.mp-cart-error');
            if (err) {
                err.textContent = '';
                err.classList.add('mp-hidden');
            }

            const packInput = card.querySelector('.mp-cart-pack-qty');
            const packQty = Math.max(0, Math.floor(toNumber(packInput ? packInput.value : 0)));
            if (packQty > 0) {
                const packState = getPackagesState();
                const packStock = Math.max(0, parseInt(packState.stock, 10) || 0);
                if (!(toNumber(packState.price) > 0)) {
                    showCartError(card, 'Не задана цена пакета');
                    return null;
                }
                if (packQty > packStock) {
                    showCartError(card, `На остатке только ${packStock} шт. пакетов`);
                    return null;
                }
            }

            const parcelId = String(item.parcel_id || '');
            let amount = '';
            if (parcelId && nativeCard) {
                const amountInput = nativeCard.querySelector(`input[name="parcels[${parcelId}][amount]"]`);
                if (amountInput) amount = amountInput.value;
            }
            if (!amount) {
                amount = Number(item.total || (Number(item.price || 0) + Number(item.storage_price || 0)) || 0).toFixed(2);
            }

            const commentEl = card.querySelector('.mp-cart-comment');
            entries.push({
                card,
                key: card.dataset.key || '',
                item,
                nativeCard,
                commentEl,
                comment: commentEl ? String(commentEl.value || '').trim() : '',
                amount,
                paymentMethod: (card.__mpGetMethod && card.__mpGetMethod()) || 'cash',
                ctx: card.__mpCtx || {},
                packQty,
                checked: false,
                ok: false
            });
        }
        return entries;
    }

    function finalizeCartBatchSuccess(entry) {
        finishCartItem(entry.card, entry.commentEl);
        recordCartCash(entry.card, entry.amount, entry.paymentMethod, entry.comment, entry.ctx);

        if (entry.packQty > 0 && !entry.card.dataset.mpPackSold) {
            entry.card.dataset.mpPackSold = '1';
            sellPackages(entry.packQty, entry.paymentMethod, entry.ctx && entry.ctx.num ? entry.ctx.num : '', buildCartCashMeta(entry.ctx, ''));
            refreshCartPackages();
        }
    }

    function waitForCartBatch(entries) {
        return new Promise(resolve => {
            const started = Date.now();
            let timer = null;

            const finishAll = timedOut => {
                if (timer) clearInterval(timer);
                entries.forEach(entry => {
                    if (entry.checked) return;
                    entry.checked = true;
                    entry.ok = false;
                    if (timedOut) showCartError(entry.card, 'Сайт не подтвердил проведение');
                });
                resolve(entries);
            };

            timer = setInterval(() => {
                entries.forEach(entry => {
                    if (entry.checked) return;
                    const live = getCartNativeCard(entry.card) || entry.nativeCard;
                    const success = live ? live.querySelector('.success') : null;
                    const warning = live ? live.querySelector('.warning') : null;
                    let stillInCart = true;
                    try {
                        stillInCart = !!JSON.parse(localStorage.getItem('cart') || '{}')[entry.key];
                    } catch (e) { /* ignore */ }

                    if (success || !stillInCart) {
                        entry.checked = true;
                        entry.ok = true;
                        finalizeCartBatchSuccess(entry);
                        return;
                    }
                    if (warning) {
                        entry.checked = true;
                        entry.ok = false;
                        showCartError(entry.card, String(warning.textContent || 'Ошибка проведения').trim());
                    }
                });

                if (entries.every(entry => entry.checked)) {
                    finishAll(false);
                } else if (Date.now() - started > 90000) {
                    finishAll(true);
                }
            }, 250);
        });
    }

    async function executeAllCartItems() {
        if (mpCartBusy) return;
        const cards = Array.from(document.querySelectorAll('#mp-cart-ui .mp-cart-item'))
            .filter(card => !card.classList.contains('mp-cart-done'));
        if (!cards.length) {
            updateCartAllButton();
            return;
        }

        const entries = buildCartBatchEntries(cards);
        if (!entries || !entries.length) {
            updateCartAllButton();
            return;
        }

        let cart = {};
        try {
            cart = JSON.parse(localStorage.getItem('cart') || '{}');
        } catch (e) { /* ignore */ }
        const active = entries.filter(entry => cart[entry.key]);
        if (!active.length) {
            updateCartAllButton();
            return;
        }

        const nativeFn = (PAGE && typeof PAGE.setIssued === 'function') ? PAGE.setIssued : window.setIssued;
        if (typeof nativeFn !== 'function') {
            showCartError(active[0].card, 'Не найдена функция проведения корзины');
            return;
        }

        active.forEach(entry => {
            const live = getCartNativeCard(entry.card) || entry.nativeCard;
            if (live) live.querySelectorAll('.warning').forEach(el => el.remove());
        });

        const footer = document.getElementById('cart-footer');
        if (footer) {
            footer.querySelectorAll('input').forEach(input => { input.disabled = false; });
            const commentInput = footer.querySelector('input[name="comment"]');
            const fallbackComment = (active.find(entry => entry.comment) || {}).comment || '';
            if (commentInput) commentInput.value = fallbackComment;
        }

        mpCartBusy = true;
        const btn = document.querySelector('.mp-cart-exec-all');
        if (btn) {
            btn.disabled = true;
            btn.textContent = '⏳ Проводим все...';
        }

        const restoreBridge = installCartCommentBridge(active);
        try {
            nativeFn.call(PAGE, active.map(entry => entry.key), 0);
            await waitForCartBatch(active);
        } catch (e) {
            active.forEach(entry => {
                if (entry.checked) return;
                entry.checked = true;
                entry.ok = false;
                showCartError(entry.card, 'Ошибка запуска проведения');
            });
            console.error('[MP] Проведение корзины', e);
        }

        const anyFailed = active.some(entry => !entry.ok);
        // Даём родному setIssued завершить финальную очистку формы,
        // после чего возвращаем исходный $.ajax.
        await waitMs(anyFailed ? 1400 : 1000);
        restoreBridge();

        mpCartBusy = false;
        updateCartAllButton();

        const done = active.filter(entry => entry.ok).length;
        const failed = active.length - done;
        if (failed) {
            showNotification(`⚠️ Проведено: ${done}, с ошибкой: ${failed}`, 'warn');
        } else if (done > 0) {
            showNotification(`✅ Проведено заказов: ${done}`, 'ok');
        }
    }

    function releaseCartCardCells(card) {
        if (!card || card.dataset.mpCellsReleased === '1') return false;
        const ctx = card.__mpCtx || {};
        const item = card.__mpItem || {};
        const liveNativeCard = getCartNativeCard(card);
        const nativeCard = liveNativeCard || card.__mpNativeCard || null;
        let barcodes = Array.isArray(ctx.barcodes) ? ctx.barcodes.slice() : [];
        if (!barcodes.length && nativeCard) {
            barcodes = Array.from(nativeCard.querySelectorAll('input[name^="packages"], input[name^="parcels"]'))
                .map(cb => cb.value || cb.getAttribute('data-barcode') || '')
                .filter(Boolean);
        }
        if (!barcodes.length && Array.isArray(item.barcodes)) {
            barcodes = item.barcodes.slice();
        }
        if (!barcodes.length && item.barcode) barcodes = [item.barcode];

        const released = releaseItems(barcodes, null, {
            parcelId: ctx.parcelId || String(item.parcel_id || ''),
            orderNum: ctx.num || item.parcel_number || '',
            parcelNumber: ctx.num || item.parcel_number || ''
        });
        card.dataset.mpCellsReleased = '1';
        return released;
    }

    function finishCartItem(card, commentEl) {
        if (!card) return;
        try {
            releaseCartCardCells(card);
        } catch (e) {
            console.error('[MP] Не удалось освободить ячейку после выдачи из корзины', e);
        }
        card.classList.add('mp-cart-done');
        if (commentEl) commentEl.readOnly = true;
        const actions = card.querySelector('.mp-cart-result-actions');
        if (actions) actions.classList.remove('mp-hidden');
        updateCartAllButton();
    }

    function showCartError(card, text) {
        const err = card.querySelector('.mp-cart-error');
        if (!err) return;
        err.textContent = String(text).replace(/<[^>]*>/g, '');
        err.classList.remove('mp-hidden');
    }

    function initMainScreenTools() {
        if (moduleSettings.tools === false) return;
        if (document.getElementById('mp-menu-wrap')) return;
        const boxCategory = getNativeMenuCategory();
        if (!boxCategory) return;
        ensureToolsUI();
        addSidebarItem(boxCategory, 'mp-box-packages-btn', '📦 Продажа пакетов', openPackagesModal);
        addSidebarItem(boxCategory, 'mp-box-clients-btn', '👥 База получателей', openClientsModal);
        addSidebarItem(boxCategory, 'mp-box-backup-btn', '💾 Резервная копия', downloadBackupFile);
        addSidebarItem(boxCategory, 'mp-box-import-btn', '📥 Импорт данных', openImportModal);
        addSidebarItem(boxCategory, 'mp-box-storage-btn', '🗄️ Адресное хранение', openStorageOverviewModal);
    }

    // ============================================================
    // 15.9. НОВОГОДНИЙ РЕЖИМ (1 декабря — 31 января)
    // ============================================================

    const NEW_YEAR_JOKES = [
        'Пусть ячейки будут свободными, а сдача — ровной!',
        'Дед Мороз уже принял заказы — осталось только выдать!',
        'Снежинки летят, а очередь пусть тает!',
        'Пусть в кассе будет порядок, а клиенты — с улыбкой!',
        'Новый год — новое настроение и только удачные выдачи!',
        'Пусть каждый заказ находится быстро, а получатель уходит довольным!',
        'Тёплой атмосферы на смене и спокойного рабочего дня!',
        'Пусть морозы обходят стороной, а в кассе всегда будет баланс!',
        'Хорошего настроения, лёгкой смены и приятных сюрпризов!',
        'Пусть в новом году будет больше поводов для радости и меньше хлопот!',
        'Сказочного настроения и уютных зимних вечеров!',
        'Пусть весь год будет таким же светлым, как праздничная ёлка!',
        'Мира, тепла и достатка вам и вашим близким!',
        'Пусть удача сопутствует во всех начинаниях и рабочих планах!',
        'С Новым годом! Пусть он принесёт здоровье, радость и исполнение желаний!',
        'Пусть праздничная суета дарит только приятные моменты!',
        'Пусть зимние дни будут снежными, а новости — только хорошими!',
        'Пусть работа приносит удовольствие, а выходные — отдых!'
    ];
    const NEW_YEAR_LANDSCAPE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMax slice">
  <defs>
    <radialGradient id="moonGlow" cx=".5" cy=".5" r=".5">
      <stop offset="0" stop-color="#fff7d6" stop-opacity=".9"/>
      <stop offset=".45" stop-color="#fff7d6" stop-opacity=".32"/>
      <stop offset="1" stop-color="#fff7d6" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="nySkyTint" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#0b1b3a" stop-opacity=".22"/>
      <stop offset=".58" stop-color="#0b1b3a" stop-opacity="0"/>
      <stop offset="1" stop-color="#bfdbfe" stop-opacity=".10"/>
    </linearGradient>
    <g id="nyPine">
      <rect x="26" y="150" width="12" height="46" rx="4" fill="#7a5643"/>
      <path d="M32 6 L58 62 L6 62 Z" fill="#2f6b55"/>
      <path d="M32 42 L70 112 L-6 112 Z" fill="#2b5f4c"/>
      <path d="M32 88 L84 164 L-20 164 Z" fill="#245441"/>
      <path d="M32 6 L45 32 L37 29 L32 35 L26 29 L19 32 Z" fill="#ffffff" opacity=".9"/>
      <path d="M32 42 L52 79 L42 75 L33 84 L24 76 L14 79 Z" fill="#ffffff" opacity=".8"/>
      <path d="M32 88 L58 133 L47 128 L34 139 L21 129 L8 133 Z" fill="#ffffff" opacity=".72"/>
    </g>
  </defs>
  <rect width="1920" height="1080" fill="url(#nySkyTint)"/>
  <circle cx="1630" cy="170" r="230" fill="url(#moonGlow)"/>
  <circle cx="1630" cy="170" r="64" fill="#fff8dc" opacity=".95"/>
  <g fill="#ffffff">
    <circle cx="86" cy="96" r="2.4" opacity=".55"/><circle cx="168" cy="188" r="1.8" opacity=".42"/>
    <circle cx="252" cy="68" r="2.2" opacity=".52"/><circle cx="338" cy="152" r="1.7" opacity=".4"/>
    <circle cx="472" cy="102" r="2.5" opacity=".55"/><circle cx="560" cy="212" r="1.6" opacity=".35"/>
    <circle cx="662" cy="72" r="2" opacity=".45"/><circle cx="760" cy="168" r="1.7" opacity=".38"/>
    <circle cx="846" cy="108" r="2.3" opacity=".5"/><circle cx="948" cy="52" r="1.6" opacity=".46"/>
    <circle cx="1042" cy="184" r="2" opacity=".38"/><circle cx="1148" cy="88" r="2.2" opacity=".48"/>
    <circle cx="1246" cy="156" r="1.8" opacity=".42"/><circle cx="1328" cy="64" r="2.4" opacity=".5"/>
    <circle cx="1436" cy="122" r="1.6" opacity=".42"/><circle cx="1512" cy="46" r="2.2" opacity=".55"/>
    <circle cx="1760" cy="118" r="2" opacity=".58"/><circle cx="1852" cy="64" r="2.4" opacity=".5"/>
    <circle cx="1874" cy="236" r="1.8" opacity=".42"/><circle cx="1738" cy="300" r="1.5" opacity=".34"/>
    <circle cx="1180" cy="264" r="1.7" opacity=".32"/><circle cx="710" cy="278" r="1.5" opacity=".3"/>
    <circle cx="392" cy="258" r="1.8" opacity=".34"/><circle cx="138" cy="316" r="1.6" opacity=".3"/>
  </g>
  <path d="M0 742 C210 678 424 688 640 738 C860 790 1070 720 1310 696 C1550 672 1754 710 1920 690 L1920 1080 L0 1080 Z" fill="#dbeafe" opacity=".5"/>
  <path d="M0 828 C250 780 476 796 704 840 C924 882 1180 810 1440 798 C1660 788 1812 820 1920 800 L1920 1080 L0 1080 Z" fill="#dbeafe" opacity=".76"/>
  <use href="#nyPine" transform="translate(62 694) scale(1.02)"/>
  <use href="#nyPine" transform="translate(222 742) scale(.74)"/>
  <use href="#nyPine" transform="translate(380 770) scale(.58)"/>
  <use href="#nyPine" transform="translate(1456 724) scale(.86)"/>
  <use href="#nyPine" transform="translate(1708 686) scale(1.06)"/>
  <use href="#nyPine" transform="translate(1830 752) scale(.7)"/>
  <path d="M0 922 C240 882 474 898 726 932 C984 968 1224 914 1484 908 C1692 904 1828 918 1920 910 L1920 1080 L0 1080 Z" fill="#e7f1ff" opacity=".95"/>
  <path d="M0 996 C260 966 522 984 802 1006 C1084 1028 1344 990 1604 988 C1762 986 1858 994 1920 992 L1920 1080 L0 1080 Z" fill="#f8fcff" opacity=".98"/>
</svg>`;    const NEW_YEAR_SNOWMAN_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 620 560">
  <g id="mp-ny-snowman" class="mp-ny-snowman" tabindex="0" role="button" aria-label="Снеговик — нажми, чтобы он подпрыгнул">
    <ellipse cx="438" cy="506" rx="64" ry="11" fill="#9fb9da" opacity=".32"/>
    <path d="M404 382 L366 356 M366 356 L351 365 M366 356 L358 339" stroke="#7b5b45" stroke-width="5" stroke-linecap="round" fill="none"/>
    <path d="M472 382 L512 354 M512 354 L526 364 M512 354 L519 337" stroke="#7b5b45" stroke-width="5" stroke-linecap="round" fill="none"/>
    <circle cx="438" cy="454" r="52" fill="#ffffff" stroke="#c9d8ec" stroke-width="2"/>
    <circle cx="438" cy="383" r="38" fill="#ffffff" stroke="#c9d8ec" stroke-width="2"/>
    <path d="M392 464 C404 492 438 502 476 490" fill="none" stroke="#dbe7f5" stroke-width="5" stroke-linecap="round" opacity=".7"/>
    <path d="M408 352 C424 366 452 367 468 351 L470 365 C452 381 424 381 405 366 Z" fill="#dc2626"/>
    <path d="M457 366 L470 367 L467 402 L454 398 Z" fill="#b91c1c"/>
    <path d="M459 366 L464 367 L461 399 L456 398 Z" fill="#ef4444" opacity=".6"/>
    <circle cx="438" cy="371" r="4" fill="#334155"/>
    <circle cx="438" cy="393" r="4" fill="#334155"/>
    <circle cx="438" cy="443" r="5" fill="#334155"/>
    <circle cx="438" cy="467" r="5" fill="#334155"/>
    <g id="mp-ny-snowman-head" class="mp-ny-snowman-head">
      <circle cx="438" cy="325" r="27" fill="#ffffff" stroke="#c9d8ec" stroke-width="2"/>
      <circle cx="427" cy="320" r="3.4" fill="#273449"/>
      <circle cx="449" cy="320" r="3.4" fill="#273449"/>
      <path d="M438 325 L458 331 L438 334 Z" fill="#f97316"/>
      <path d="M425 339 C432 345 444 345 451 339" fill="none" stroke="#3b4a61" stroke-width="2.2" stroke-linecap="round"/>
      <circle cx="420" cy="331" r="4" fill="#fca5a5" opacity=".5"/>
      <circle cx="456" cy="331" r="4" fill="#fca5a5" opacity=".5"/>
      <rect x="412" y="276" width="52" height="32" rx="5" fill="#303b4f"/>
      <rect x="402" y="303" width="72" height="9" rx="4.5" fill="#1e293b"/>
      <rect x="412" y="295" width="52" height="8" fill="#dc2626"/>
      <path d="M412 283 H464" stroke="#ffffff" stroke-width="3" opacity=".2"/>
    </g>
  </g>
</svg>`;
    const NEW_YEAR_HILLS_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 160" preserveAspectRatio="none">
  <path d="M0 82 C150 38 300 44 440 78 C590 115 730 58 910 50 C1040 44 1130 72 1200 62 L1200 160 L0 160 Z" fill="#dbe8fb" opacity=".72"/>
  <path d="M0 112 C170 86 330 92 480 116 C640 142 820 98 1020 96 C1100 95 1160 108 1200 104 L1200 160 L0 160 Z" fill="#f8fcff" opacity=".9"/>
</svg>`;
    let nySnowCanvas = null;
    let nySnowCtx = null;
    let nySnowFlakes = [];
    let nySnowW = 0;
    let nySnowH = 0;
    let nySnowRaf = 0;
    let nySnowLastTs = 0;
    let nySnowRunning = false;
    let nyJokeIndex = 0;
    let nyJokeTimer = null;
    let nyModeTimer = null;
    let nyResizeBound = false;
    let nySnowmanJumpTimer = null;

    function isNewYearSeason(date) {
        let seasonalPref = null;
        try { seasonalPref = getUiPrefs().seasonal; } catch (e) { /* ignore */ }
        if (seasonalPref === false) return false;
        if (seasonalPref === true) return true;
        const d = date instanceof Date ? date : new Date();
        if (isNaN(d.getTime())) return false;
        const month = d.getMonth();
        const day = d.getDate();
        return month === 11 || (month === 0 && day >= 1 && day <= 31);
    }

    function newYearSnowReducedMotion() {
        try {
            return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
        } catch (e) {
            return false;
        }
    }

    function makeNewYearFlake(burst) {
        const w = Math.max(1, nySnowW || window.innerWidth || 1000);
        const h = Math.max(1, nySnowH || window.innerHeight || 800);
        return {
            x: Math.random() * w,
            y: burst ? -8 - Math.random() * 80 : Math.random() * h,
            r: 1.4 + Math.random() * 2.8,
            vy: 0.35 + Math.random() * 0.95,
            vx: -0.22 + Math.random() * 0.44,
            phase: Math.random() * Math.PI * 2,
            sway: 0.35 + Math.random() * 0.85,
            alpha: 0.68 + Math.random() * 0.32,
            blue: Math.random() < 0.35,
            burst: !!burst
        };
    }

    function resizeNewYearSnow() {
        if (!nySnowCanvas) return;
        const w = Math.max(1, window.innerWidth || document.documentElement.clientWidth || 1);
        const h = Math.max(1, window.innerHeight || document.documentElement.clientHeight || 1);
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const pixelW = Math.floor(w * dpr);
        const pixelH = Math.floor(h * dpr);
        if (nySnowCanvas.width === pixelW && nySnowCanvas.height === pixelH && nySnowW === w && nySnowH === h) return;
        nySnowW = w;
        nySnowH = h;
        nySnowCanvas.width = pixelW;
        nySnowCanvas.height = pixelH;
        nySnowCanvas.style.width = w + 'px';
        nySnowCanvas.style.height = h + 'px';
        if (nySnowCtx) nySnowCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function rebuildNewYearFlakes() {
        const w = Math.max(1, nySnowW || window.innerWidth || 1);
        const count = Math.max(18, Math.min(64, Math.round(w / 24)));
        nySnowFlakes = [];
        for (let i = 0; i < count; i++) nySnowFlakes.push(makeNewYearFlake(false));
    }

    function drawNewYearSnow(dt) {
        if (!nySnowCtx || !nySnowCanvas) return;
        const step = dt > 0 ? Math.min(2.5, dt / 16.667) : 0;
        nySnowCtx.clearRect(0, 0, nySnowW, nySnowH);
        for (let i = nySnowFlakes.length - 1; i >= 0; i--) {
            const f = nySnowFlakes[i];
            if (step > 0) {
                f.phase += 0.012 * step;
                f.x += (f.vx + Math.sin(f.phase) * f.sway * 0.35) * step;
                f.y += f.vy * step;
                if (f.x < -18) f.x = nySnowW + 12;
                else if (f.x > nySnowW + 18) f.x = -12;
                if (f.y > nySnowH + 14) {
                    if (f.burst) {
                        nySnowFlakes.splice(i, 1);
                        continue;
                    }
                    f.y = -12;
                    f.x = Math.random() * nySnowW;
                }
            }
            nySnowCtx.beginPath();
            nySnowCtx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
            nySnowCtx.shadowColor = f.blue ? 'rgba(96, 165, 250, .65)' : 'rgba(99, 102, 241, .42)';
            nySnowCtx.shadowBlur = f.r * 2.8;
            nySnowCtx.fillStyle = f.blue
                ? `rgba(191, 219, 254, ${f.alpha})`
                : `rgba(238, 246, 255, ${f.alpha})`;
            nySnowCtx.fill();
        }
        nySnowCtx.shadowBlur = 0;
    }

    function newYearSnowTick(ts) {
        if (!nySnowRunning) return;
        const dt = nySnowLastTs ? ts - nySnowLastTs : 16.667;
        nySnowLastTs = ts;
        drawNewYearSnow(dt);
        nySnowRaf = requestAnimationFrame(newYearSnowTick);
    }

    function startNewYearSnow() {
        if (!nySnowCanvas) return;
        resizeNewYearSnow();
        if (!nySnowFlakes.length) rebuildNewYearFlakes();
        if (newYearSnowReducedMotion()) {
            drawNewYearSnow(0);
            return;
        }
        if (!nySnowRunning) {
            nySnowRunning = true;
            nySnowLastTs = 0;
            nySnowRaf = requestAnimationFrame(newYearSnowTick);
        }
    }

    function stopNewYearSnow() {
        nySnowRunning = false;
        if (nySnowRaf) {
            try { cancelAnimationFrame(nySnowRaf); } catch (e) { /* ignore */ }
            nySnowRaf = 0;
        }
        nySnowLastTs = 0;
    }

    function ensureNewYearSnow() {
        if (!nySnowCanvas || !nySnowCanvas.isConnected) {
            nySnowCanvas = document.createElement('canvas');
            nySnowCanvas.id = 'mp-ny-snow';
            nySnowCanvas.setAttribute('aria-hidden', 'true');
            document.body.appendChild(nySnowCanvas);
            nySnowCtx = nySnowCanvas.getContext('2d');
            nySnowFlakes = [];
        }
        if (!nySnowCtx) nySnowCtx = nySnowCanvas.getContext('2d');
        resizeNewYearSnow();
        if (!nySnowFlakes.length) rebuildNewYearFlakes();
        if (!nyResizeBound) {
            nyResizeBound = true;
            window.addEventListener('resize', () => {
                if (!document.documentElement.classList.contains('mp-newyear')) return;
                resizeNewYearSnow();
                if (newYearSnowReducedMotion()) drawNewYearSnow(0);
            });
        }
    }

    function rotateNewYearJoke(forceNext) {
        const el = document.getElementById('mp-ny-joke');
        if (!el) return;
        let next = nyJokeIndex;
        if (NEW_YEAR_JOKES.length > 1) {
            if (forceNext) {
                next = (nyJokeIndex + 1 + Math.floor(Math.random() * Math.max(1, NEW_YEAR_JOKES.length - 1))) % NEW_YEAR_JOKES.length;
            } else {
                next = (nyJokeIndex + 1) % NEW_YEAR_JOKES.length;
            }
        } else {
            next = 0;
        }
        nyJokeIndex = next;
        el.textContent = NEW_YEAR_JOKES[next];
    }

    function triggerNewYearBurst() {
        rotateNewYearJoke(true);
        const joke = NEW_YEAR_JOKES[nyJokeIndex] || NEW_YEAR_JOKES[0];
        showNotification('🎄 ' + joke, 'ok');
        if (newYearSnowReducedMotion()) return;
        ensureNewYearSnow();
        const extra = Math.max(10, Math.min(28, Math.round((window.innerWidth || 1000) / 45)));
        for (let i = 0; i < extra; i++) {
            const f = makeNewYearFlake(true);
            f.vy += 0.15;
            f.r += 0.3;
            nySnowFlakes.push(f);
        }
        if (!nySnowRunning) startNewYearSnow();
    }

    function addSnowPuffAt(clientX, clientY, count) {
        if (newYearSnowReducedMotion()) return;
        ensureNewYearSnow();
        const x = Math.max(0, Math.min(nySnowW || window.innerWidth || 1000, clientX));
        const y = Math.max(0, Math.min(nySnowH || window.innerHeight || 800, clientY));
        for (let i = 0; i < count; i++) {
            const f = makeNewYearFlake(true);
            f.x = x + (Math.random() - 0.5) * 72;
            f.y = y + (Math.random() - 0.5) * 34;
            f.vy = 0.45 + Math.random() * 1.15;
            f.vx = (Math.random() - 0.5) * 1.7;
            f.r = 1.6 + Math.random() * 2.2;
            f.burst = true;
            nySnowFlakes.push(f);
        }
        if (!nySnowRunning) startNewYearSnow();
    }

    function triggerSnowmanJump() {
        const snowman = document.getElementById('mp-ny-snowman');
        if (!snowman) return;
        snowman.classList.remove('mp-ny-jumping');
        void snowman.getBoundingClientRect();
        snowman.classList.add('mp-ny-jumping');
        if (nySnowmanJumpTimer) clearTimeout(nySnowmanJumpTimer);
        nySnowmanJumpTimer = setTimeout(() => {
            snowman.classList.remove('mp-ny-jumping');
            nySnowmanJumpTimer = null;
        }, 760);
        const head = snowman.querySelector('#mp-ny-snowman-head') || snowman;
        const r = head.getBoundingClientRect();
        addSnowPuffAt(r.left + r.width / 2, r.top + r.height * 0.22, 14);
    }

    function ensureNewYearScene() {
        let host = document.getElementById('mp-ny-scene');
        if (!host || !host.isConnected) {
            host = document.createElement('div');
            host.id = 'mp-ny-scene';
            host.setAttribute('aria-hidden', 'true');
            host.innerHTML = NEW_YEAR_LANDSCAPE_SVG;
            document.body.appendChild(host);
        }
        let layer = document.getElementById('mp-ny-snowman-layer');
        if (!layer || !layer.isConnected) {
            layer = document.createElement('div');
            layer.id = 'mp-ny-snowman-layer';
            layer.innerHTML = NEW_YEAR_SNOWMAN_SVG;
            document.body.appendChild(layer);
        }
        const snowman = layer.querySelector('#mp-ny-snowman');
        if (snowman && snowman.getAttribute('data-mp-bound') !== '1') {
            snowman.setAttribute('data-mp-bound', '1');
            snowman.addEventListener('click', (e) => {
                e.stopPropagation();
                triggerSnowmanJump();
            });
            snowman.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    triggerSnowmanJump();
                }
            });
        }
        return host;
    }

    function ensureNewYearBanner() {
        const content = document.getElementById('content');
        if (!content) return;
        let banner = document.getElementById('mp-ny-banner');
        if (banner && banner.parentElement !== content) {
            banner.remove();
            banner = null;
        }
        if (!banner) {
            banner = document.createElement('button');
            banner.type = 'button';
            banner.id = 'mp-ny-banner';
            banner.className = 'mp-ny-banner';
            banner.title = 'Нажми для снежного прикола';
            banner.setAttribute('aria-label', 'С Новым годом! Нажми для снежного прикола');
            banner.innerHTML = '<span class="mp-ny-icon" aria-hidden="true">🎄</span>' +
                '<span class="mp-ny-title">С Новым годом!</span>' +
                '<span class="mp-ny-joke" id="mp-ny-joke"></span>' +
                '<span class="mp-ny-icon" aria-hidden="true">🎁</span>';
            banner.addEventListener('click', triggerNewYearBurst);
        }
        if (content.firstElementChild !== banner) {
            content.insertBefore(banner, content.firstChild);
        }
        const jokeEl = banner.querySelector('#mp-ny-joke');
        if (jokeEl && !jokeEl.textContent) {
            nyJokeIndex = Math.abs(new Date().getDate() + new Date().getMonth()) % NEW_YEAR_JOKES.length;
            jokeEl.textContent = NEW_YEAR_JOKES[nyJokeIndex];
        }
    }

    function syncNewYearUi() {
        const active = isNewYearSeason();
        const root = document.documentElement;
        if (!active) {
            if (root.classList.contains('mp-newyear')) root.classList.remove('mp-newyear');
            stopNewYearSnow();
            if (nyJokeTimer) {
                clearInterval(nyJokeTimer);
                nyJokeTimer = null;
            }
            const staleBanner = document.getElementById('mp-ny-banner');
            if (staleBanner) staleBanner.remove();
            const staleSnow = document.getElementById('mp-ny-snow');
            if (staleSnow) staleSnow.remove();
            const staleScene = document.getElementById('mp-ny-scene');
            if (staleScene) staleScene.remove();
            const staleSnowman = document.getElementById('mp-ny-snowman-layer');
            if (staleSnowman) staleSnowman.remove();
            if (nySnowmanJumpTimer) {
                clearTimeout(nySnowmanJumpTimer);
                nySnowmanJumpTimer = null;
            }
            nySnowCanvas = null;
            nySnowCtx = null;
            nySnowFlakes = [];
            return;
        }
        applyNewYearBackdrop();
        if (!root.classList.contains('mp-newyear')) root.classList.add('mp-newyear');
        ensureNewYearScene();
        ensureNewYearSnow();
        startNewYearSnow();
        ensureNewYearBanner();
        if (!nyJokeTimer) {
            nyJokeTimer = setInterval(() => {
                if (!isNewYearSeason()) return;
                rotateNewYearJoke(false);
            }, 120000);
        }
    }

    function applyNewYearBackdrop() {
        const root = document.documentElement;
        if (root.dataset.mpNyBg === '1') return;
        try {
            root.style.removeProperty('--mp-ny-landscape');
            root.style.setProperty('--mp-ny-hills', 'url("data:image/svg+xml,' + encodeURIComponent(NEW_YEAR_HILLS_SVG) + '")');
            root.dataset.mpNyBg = '1';
        } catch (e) { /* ignore */ }
    }

    function initNewYearMode() {
        syncNewYearUi();
        if (!nyModeTimer) nyModeTimer = setInterval(syncNewYearUi, 1000);
    }

    // ============================================================
    // 15.8. ТЕМА И СТУДИЯ ДИЗАЙНА
    // ============================================================

    let designPreviewTab = 'accept';

    function ensureThemeStyles() {
        if (document.getElementById('mp-theme-ui-styles')) return;
        const st = document.createElement('style');
        st.id = 'mp-theme-ui-styles';
        st.textContent = `
            /* ---------- Верхняя левая панель оформления ---------- */
            #mp-theme-controls {
                position: fixed; top: 10px; left: 10px; z-index: 10072;
                display: flex; align-items: center; gap: 7px; font-family: var(--mpc-font);
            }
            body.mp-old-design #mp-theme-controls { display: none !important; }
            body.mp-custom-chrome header .container { padding-left: 252px !important; }
            .mp-theme-switch {
                display: inline-flex; align-items: center; gap: 6px; height: 34px; padding: 0 9px;
                background: var(--mpc-surface); color: var(--mpc-ink); border: 1px solid var(--mpc-line);
                border-radius: 999px; box-shadow: var(--mpc-shadow-3); cursor: pointer;
                font: 650 11px/1 var(--mpc-font); transition: border-color .15s, box-shadow .15s, background .15s;
            }
            .mp-theme-switch:hover { border-color: var(--mpc-primary-line); box-shadow: var(--mpc-shadow-2); }
            .mp-theme-ic { font-size: 12px; line-height: 1; transition: opacity .15s; }
            .mp-theme-switch:not(.is-dark) .mp-theme-moon { opacity: .35; }
            .mp-theme-switch.is-dark .mp-theme-sun { opacity: .35; }
            .mp-theme-track {
                position: relative; width: 38px; height: 20px; border-radius: 999px;
                background: var(--mpc-surface-3); border: 1px solid var(--mpc-line); transition: background .18s, border-color .18s;
            }
            .mp-theme-knob {
                position: absolute; top: 2px; left: 2px; width: 14px; height: 14px; border-radius: 50%;
                background: var(--mpc-primary); box-shadow: 0 1px 4px rgba(0,0,0,.22); transition: transform .18s ease;
            }
            .mp-theme-switch.is-dark .mp-theme-track { background: var(--mpc-primary-soft); border-color: var(--mpc-primary-line); }
            .mp-theme-switch.is-dark .mp-theme-knob { transform: translateX(18px); }
            #mp-design-open {
                display: inline-flex; align-items: center; gap: 5px; height: 34px; padding: 0 12px;
                background: var(--mpc-surface); color: var(--mpc-primary-2); border: 1px solid var(--mpc-line);
                border-radius: 999px; box-shadow: var(--mpc-shadow-3); cursor: pointer;
                font: 700 11px/1 var(--mpc-font); white-space: nowrap; transition: border-color .15s, background .15s;
            }
            #mp-design-open:hover { background: var(--mpc-primary-soft); border-color: var(--mpc-primary-line); }
            @media (max-width: 960px) {
                body.mp-custom-chrome header .container { padding-left: 54px !important; }
                #mp-theme-controls { top: 62px; left: 8px; transform: scale(.92); transform-origin: top left; }
                body.mp-custom-chrome #container { padding-top: 48px !important; }
            }

            /* ---------- Полноэкранная студия дизайна ---------- */
            body.mp-design-open { overflow: hidden !important; }
            #mp-design-modal {
                position: fixed; inset: 0; z-index: 2147483600; display: none;
                background: rgba(2, 6, 23, .72); -webkit-backdrop-filter: blur(8px); backdrop-filter: blur(8px);
                font-family: var(--mpc-font);
            }
            #mp-design-modal.mp-design-open { display: flex; }
            .mp-design-shell {
                width: 100vw; height: 100vh; max-width: none; max-height: none; margin: 0;
                display: flex; flex-direction: column; overflow: hidden;
                background: var(--mpc-bg); color: var(--mpc-ink);
            }
            .mp-design-header {
                flex: 0 0 auto; display: flex; align-items: center; justify-content: space-between; gap: 16px;
                padding: 15px 24px; background: var(--mpc-surface); border-bottom: 1px solid var(--mpc-line);
            }
            .mp-design-kicker { font-size: 10px; text-transform: uppercase; letter-spacing: .1em; font-weight: 800; color: var(--mpc-primary); }
            .mp-design-header h2 { margin: 3px 0 0; font-size: 22px; line-height: 1.15; letter-spacing: -.03em; color: var(--mpc-ink); }
            .mp-design-header p { margin: 4px 0 0; font-size: 12px; color: var(--mpc-ink-2); }
            .mp-design-header-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; justify-content: flex-end; }
            .mp-design-btn {
                border: 1px solid var(--mpc-line); border-radius: 10px; padding: 9px 13px;
                background: var(--mpc-surface-2); color: var(--mpc-ink-2); font: 700 12px/1 var(--mpc-font); cursor: pointer;
            }
            .mp-design-btn:hover { border-color: var(--mpc-primary-line); background: var(--mpc-primary-soft); color: var(--mpc-primary-2); }
            .mp-design-btn.primary { background: var(--mpc-primary); border-color: var(--mpc-primary); color: #fff; }
            .mp-design-btn.close { background: var(--mpc-surface-3); color: var(--mpc-ink); }
            .mp-design-main { flex: 1 1 auto; min-height: 0; display: grid; grid-template-columns: 318px minmax(0, 1fr); }
            .mp-design-side {
                min-height: 0; overflow-y: auto; padding: 18px 18px 24px;
                background: var(--mpc-surface); border-right: 1px solid var(--mpc-line);
            }
            .mp-design-section { margin-bottom: 21px; }
            .mp-design-section:last-child { margin-bottom: 0; }
            .mp-design-section h3 {
                margin: 0 0 9px; font-size: 11px; text-transform: uppercase; letter-spacing: .07em;
                color: var(--mpc-ink-2); font-weight: 800;
            }
            .mp-design-seg { display: grid; grid-template-columns: 1fr 1fr; gap: 7px; }
            .mp-design-seg button {
                border: 1px solid var(--mpc-line); border-radius: 10px; padding: 10px 8px;
                background: var(--mpc-surface-2); color: var(--mpc-ink-2); font: 700 12px/1 var(--mpc-font); cursor: pointer;
            }
            .mp-design-seg button:hover { border-color: var(--mpc-primary-line); }
            .mp-design-seg button.active { background: var(--mpc-primary); border-color: var(--mpc-primary); color: #fff; box-shadow: 0 5px 14px rgba(var(--mpc-primary-rgb), .25); }
            .mp-design-swatches { display: flex; flex-wrap: wrap; gap: 9px; }
            .mp-design-swatch {
                width: 32px; height: 32px; border-radius: 50%; border: 2px solid transparent;
                padding: 0; cursor: pointer; box-shadow: 0 0 0 1px var(--mpc-line), inset 0 0 0 2px var(--mpc-surface);
            }
            .mp-design-swatch:hover { transform: scale(1.06); }
            .mp-design-swatch.active { border-color: var(--mpc-ink); box-shadow: 0 0 0 2px var(--mpc-surface), 0 0 0 4px var(--mpc-primary); }
            .mp-design-color-row { display: flex; align-items: center; gap: 9px; margin-top: 12px; font-size: 12px; color: var(--mpc-ink-2); }
            .mp-design-color-row input[type="color"] {
                width: 42px; height: 30px; padding: 2px; border-radius: 8px; border: 1px solid var(--mpc-line);
                background: var(--mpc-surface-2); cursor: pointer;
            }
            .mp-design-range { width: 100%; accent-color: var(--mpc-primary); cursor: pointer; }
            .mp-design-range-meta { display: flex; justify-content: space-between; margin-top: 5px; font-size: 11px; color: var(--mpc-ink-3); }
            .mp-design-range-meta output { color: var(--mpc-ink); font-weight: 800; }
            .mp-design-note {
                padding: 11px 12px; border-radius: 11px; background: var(--mpc-surface-2);
                border: 1px solid var(--mpc-line); color: var(--mpc-ink-3); font-size: 11px; line-height: 1.45;
            }
            .mp-design-preview { min-width: 0; min-height: 0; display: flex; flex-direction: column; background: var(--mpc-bg); }
            .mp-design-preview-top {
                flex: 0 0 auto; display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
                padding: 12px 20px; border-bottom: 1px solid var(--mpc-line); background: var(--mpc-surface);
            }
            .mp-design-preview-title { font-size: 12px; font-weight: 800; color: var(--mpc-ink-2); }
            .mp-design-tabs { display: flex; gap: 5px; flex-wrap: wrap; }
            .mp-design-tabs button {
                border: 1px solid var(--mpc-line); background: var(--mpc-surface-2); color: var(--mpc-ink-2);
                border-radius: 8px; padding: 7px 10px; font: 700 11px/1 var(--mpc-font); cursor: pointer;
            }
            .mp-design-tabs button.active { background: var(--mpc-primary-soft); border-color: var(--mpc-primary-line); color: var(--mpc-primary-2); }
            .mp-design-stage {
                flex: 1 1 auto; min-height: 0; overflow: auto; padding: 24px;
                background:
                    radial-gradient(700px 320px at 15% 0%, rgba(var(--mpc-primary-rgb), .10), transparent 62%),
                    radial-gradient(500px 260px at 100% 10%, rgba(14,165,233,.08), transparent 60%),
                    var(--mpc-bg);
            }
            .mp-prev-app {
                width: min(1180px, 100%); margin: 0 auto; overflow: hidden;
                background: var(--mpc-bg); border: 1px solid var(--mpc-line); border-radius: var(--mpc-radius);
                box-shadow: var(--mpc-shadow-2);
            }
            .mp-prev-top {
                height: 54px; display: flex; align-items: center; justify-content: space-between; gap: 12px;
                padding: 0 16px; background: var(--mpc-surface); border-bottom: 1px solid var(--mpc-line);
            }
            .mp-prev-logo { display: flex; align-items: center; gap: 8px; color: var(--mpc-ink); font-weight: 800; font-size: 16px; letter-spacing: -.03em; }
            .mp-prev-logo-mark {
                width: 30px; height: 30px; display: inline-flex; align-items: center; justify-content: center;
                border-radius: 9px; color: #fff; font-size: 11px; font-weight: 800;
                background: linear-gradient(135deg, var(--mpc-primary), var(--mpc-violet));
            }
            .mp-prev-org { display: inline-flex; align-items: center; gap: 6px; padding: 6px 10px; border-radius: 999px; background: var(--mpc-surface-2); border: 1px solid var(--mpc-line); color: var(--mpc-ink-2); font-size: 11px; font-weight: 650; }
            .mp-prev-shell { display: grid; grid-template-columns: 154px minmax(0, 1fr); min-height: 510px; }
            .mp-prev-side { padding: 12px 10px; background: var(--mpc-bg); border-right: 1px solid var(--mpc-line); }
            .mp-prev-nav-item {
                display: flex; align-items: center; gap: 7px; padding: 9px 9px; margin-bottom: 5px;
                border: 1px solid transparent; border-radius: var(--mpc-radius-2); color: var(--mpc-ink-2);
                font-size: 11px; font-weight: 650; background: transparent;
            }
            .mp-prev-nav-item.active { background: var(--mpc-primary-soft); border-color: var(--mpc-primary-line); color: var(--mpc-primary-2); }
            .mp-prev-nav-item b { width: 19px; height: 19px; border-radius: 6px; background: var(--mpc-surface-3); display: inline-flex; align-items: center; justify-content: center; font-size: 10px; }
            .mp-prev-nav-item.active b { background: var(--mpc-primary); color: #fff; }
            .mp-prev-content { padding: 16px; min-width: 0; }
            .mp-prev-card {
                background: var(--mpc-surface); border: 1px solid var(--mpc-line); border-radius: var(--mpc-radius);
                padding: 14px; box-shadow: var(--mpc-shadow-3);
            }
            .mp-prev-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; padding-bottom: 10px; margin-bottom: 10px; border-bottom: 1px solid var(--mpc-line); }
            .mp-prev-head h3 { margin: 0; font-size: 15px; font-weight: 800; color: var(--mpc-ink); letter-spacing: -.02em; }
            .mp-prev-head p { margin: 3px 0 0; font-size: 10.5px; color: var(--mpc-ink-3); }
            .mp-prev-chip { display: inline-flex; align-items: center; justify-content: center; min-width: 26px; height: 24px; padding: 0 8px; border-radius: 999px; background: var(--mpc-primary-soft); color: var(--mpc-primary-2); font-size: 10px; font-weight: 800; }
            .mp-prev-search { padding: 9px 11px; border: 1px solid var(--mpc-line-2); border-radius: 9px; background: var(--mpc-surface-2); color: var(--mpc-ink-3); font-size: 11px; margin-bottom: 10px; }
            .mp-prev-order { display: flex; align-items: center; gap: 9px; padding: 9px 0; border-bottom: 1px solid var(--mpc-line); }
            .mp-prev-order:last-of-type { border-bottom: none; }
            .mp-prev-mp { width: 34px; height: 34px; flex: 0 0 34px; border-radius: 9px; background: var(--mpc-primary); color: #fff; display: inline-flex; align-items: center; justify-content: center; font-size: 9px; font-weight: 800; }
            .mp-prev-order div { flex: 1; min-width: 0; }
            .mp-prev-order b { display: block; color: var(--mpc-ink); font-size: 11.5px; }
            .mp-prev-order span:not(.mp-prev-mp) { display: block; color: var(--mpc-ink-3); font-size: 10px; margin-top: 2px; }
            .mp-prev-order em { font-style: normal; padding: 4px 7px; border-radius: 7px; background: var(--mpc-success-soft); color: var(--mpc-success-2); font-size: 9px; font-weight: 750; white-space: nowrap; }
            .mp-prev-btns { display: flex; gap: 7px; margin-top: 12px; flex-wrap: wrap; }
            .mp-prev-btn { border: 1px solid var(--mpc-line); border-radius: var(--mpc-radius-3); padding: 8px 11px; background: var(--mpc-surface-3); color: var(--mpc-ink-2); font: 700 10.5px/1.2 var(--mpc-font); }
            .mp-prev-btn.primary { background: var(--mpc-success); border-color: var(--mpc-success); color: #fff; }
            .mp-prev-btn.blue { background: var(--mpc-primary); border-color: var(--mpc-primary); color: #fff; }
            .mp-prev-btn.big { width: 100%; padding: 11px; font-size: 12px; }
            .mp-prev-panel { padding: 0; overflow: hidden; }
            .mp-prev-panel-head { display: flex; justify-content: space-between; align-items: center; padding: 12px 14px; background: var(--mpc-surface); border-bottom: 1px solid var(--mpc-line); color: var(--mpc-ink); font-size: 13px; font-weight: 800; }
            .mp-prev-panel-body { padding: 12px 14px; display: flex; flex-direction: column; gap: 9px; }
            .mp-prev-status { padding: 8px 10px; background: var(--mpc-surface-2); border: 1px solid var(--mpc-line); border-radius: 9px; color: var(--mpc-ink-2); font-size: 10.5px; }
            .mp-prev-status b { color: var(--mpc-ink); }
            .mp-prev-section { padding: 10px; background: var(--mpc-surface); border: 1px solid var(--mpc-line); border-left: 3px solid var(--mpc-primary); border-radius: var(--mpc-radius-2); }
            .mp-prev-section.warm { border-left-color: var(--mpc-warning); }
            .mp-prev-section.green { border-left-color: var(--mpc-success); }
            .mp-prev-section.violet { border-left-color: var(--mpc-violet); }
            .mp-prev-section h4 { margin: 0 0 7px; font-size: 10px; text-transform: uppercase; letter-spacing: .06em; color: var(--mpc-ink-2); }
            .mp-prev-section p { margin: 0; color: var(--mpc-ink-2); font-size: 10.5px; line-height: 1.45; }
            .mp-prev-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
            .mp-prev-grid span { text-align: center; padding: 8px 5px; border: 1px solid var(--mpc-line); border-radius: 8px; background: var(--mpc-surface-3); color: var(--mpc-ink-2); font-size: 9.5px; font-weight: 700; }
            .mp-prev-pay { display: flex; gap: 6px; }
            .mp-prev-pay span { flex: 1; text-align: center; padding: 8px 5px; border-radius: 8px; background: var(--mpc-success-soft); color: var(--mpc-success-2); border: 1px solid var(--mpc-success-line); font-size: 9.5px; font-weight: 750; }
            .mp-prev-pay span.alt { background: var(--mpc-primary); color: #fff; border-color: var(--mpc-primary); }
            .mp-prev-comment { min-height: 56px; padding: 8px 10px; border-radius: 9px; border: 1px solid var(--mpc-line-2); background: var(--mpc-surface-2); color: var(--mpc-ink); font-size: 10.5px; line-height: 1.4; resize: none; }
            .mp-prev-cart-top { display: flex; align-items: flex-start; gap: 10px; padding-bottom: 9px; margin-bottom: 10px; border-bottom: 1px solid var(--mpc-line); }
            .mp-prev-cart-top div:first-child { flex: 1; }
            .mp-prev-cart-top b { display: block; color: var(--mpc-ink); font-size: 12.5px; }
            .mp-prev-cart-top small { display: block; margin-top: 4px; color: var(--mpc-ink-3); font-size: 10px; }
            .mp-prev-cart-mp { width: 42px; height: 42px; flex: 0 0 42px; border-radius: 10px; background: var(--mpc-primary); color: #fff; display: inline-flex; align-items: center; justify-content: center; font-size: 10px; font-weight: 800; }
            .mp-prev-cart-meta { display: grid; grid-template-columns: 1fr 1fr; gap: 5px 10px; color: var(--mpc-ink-2); font-size: 10.5px; }
            .mp-prev-cart-meta b { color: var(--mpc-ink); }
            .mp-prev-kpis { display: grid; grid-template-columns: repeat(3, 1fr); gap: 9px; margin-bottom: 11px; }
            .mp-prev-kpi { padding: 12px; background: var(--mpc-surface); border: 1px solid var(--mpc-line); border-radius: var(--mpc-radius-2); }
            .mp-prev-kpi small { display: block; color: var(--mpc-ink-3); font-size: 9.5px; font-weight: 650; }
            .mp-prev-kpi b { display: block; margin-top: 4px; color: var(--mpc-ink); font-size: 19px; letter-spacing: -.03em; }
            .mp-prev-kpi:nth-child(1) b { color: var(--mpc-success); }
            .mp-prev-kpi:nth-child(2) b { color: var(--mpc-primary); }
            .mp-prev-kpi:nth-child(3) b { color: var(--mpc-warning); }
            .mp-prev-table { width: 100%; border-collapse: collapse; font-size: 10.5px; color: var(--mpc-ink-2); }
            .mp-prev-table th { text-align: left; padding: 7px 8px; color: var(--mpc-ink-3); font-size: 9px; text-transform: uppercase; letter-spacing: .05em; border-bottom: 1px solid var(--mpc-line); }
            .mp-prev-table td { padding: 8px; border-bottom: 1px solid var(--mpc-line); }
            .mp-prev-table tr:last-child td { border-bottom: none; }
            .mp-prev-table b { color: var(--mpc-ink); }
            .mp-prev-table .plus { color: var(--mpc-success); font-weight: 800; }
            @media (max-width: 900px) {
                .mp-design-main { grid-template-columns: 1fr; grid-template-rows: minmax(0, 40vh) minmax(0, 1fr); }
                .mp-design-side { border-right: none; border-bottom: 1px solid var(--mpc-line); }
                .mp-design-header { padding: 12px 14px; }
                .mp-design-header h2 { font-size: 18px; }
                .mp-design-stage { padding: 12px; }
                .mp-prev-shell { grid-template-columns: 112px minmax(0, 1fr); }
                .mp-prev-side { padding: 8px 6px; }
                .mp-prev-nav-item { padding: 8px 6px; font-size: 10px; }
                .mp-prev-content { padding: 10px; }
            }

            body.mp-custom-chrome .mp-site-logo-mark {
                background: linear-gradient(135deg, var(--mpc-primary), var(--mpc-violet)) !important;
            }
            .mp-cash-head {
                background: linear-gradient(135deg, var(--mpc-primary), var(--mpc-violet)) !important;
            }

            /* ---------- Тёмная тема ---------- */
            html[data-mp-ui-theme="dark"] body.mp-custom-chrome {
                background:
                    radial-gradient(900px 420px at 8% -8%, rgba(var(--mpc-primary-rgb), .16), transparent 60%),
                    radial-gradient(760px 380px at 100% 0%, rgba(14,165,233,.08), transparent 58%),
                    var(--mpc-bg) !important;
            }
            html[data-mp-ui-theme="dark"] body.mp-custom-chrome header {
                background: rgba(11, 18, 32, .9) !important;
                border-bottom-color: var(--mpc-line) !important;
                box-shadow: 0 6px 24px rgba(0,0,0,.25) !important;
            }
            html[data-mp-ui-theme="dark"] body.mp-custom-chrome #content > .box,
            html[data-mp-ui-theme="dark"] body.mp-custom-chrome #content > .box > .box-heading,
            html[data-mp-ui-theme="dark"] body.mp-custom-chrome #content ul.list > li:not([class*="mp-"]),
            html[data-mp-ui-theme="dark"] #mp-list-toolbar,
            html[data-mp-ui-theme="dark"] #mp-today-stats,
            html[data-mp-ui-theme="dark"] #mp-order-panel,
            html[data-mp-ui-theme="dark"] #mp-accept-panel,
            html[data-mp-ui-theme="dark"] .mp-modal,
            html[data-mp-ui-theme="dark"] .mp-cart-item,
            html[data-mp-ui-theme="dark"] .mp-cart-total,
            html[data-mp-ui-theme="dark"] #mp-manager-btn,
            html[data-mp-ui-theme="dark"] #mp-design-switch,
            html[data-mp-ui-theme="dark"] .mp-upd-release,
            html[data-mp-ui-theme="dark"] .mp-cash-empty-card {
                background: var(--mpc-surface) !important; color: var(--mpc-ink) !important; border-color: var(--mpc-line) !important;
            }
            html[data-mp-ui-theme="dark"] #content > .box > .box-heading,
            html[data-mp-ui-theme="dark"] .mp-op-section,
            html[data-mp-ui-theme="dark"] .mp-op-section-title,
            html[data-mp-ui-theme="dark"] .mp-cart-head { color: var(--mpc-ink) !important; }
            html[data-mp-ui-theme="dark"] #column-left .mp-left-menu > li,
            html[data-mp-ui-theme="dark"] #column-left .mp-left-menu .mp-submenu > li {
                background: var(--mpc-surface) !important; border-color: var(--mpc-line) !important;
            }
            html[data-mp-ui-theme="dark"] #column-left .mp-left-menu > li.active {
                background: var(--mpc-primary-soft) !important; border-color: var(--mpc-primary-line) !important;
            }
            html[data-mp-ui-theme="dark"] .mp-toast { background: var(--mpc-surface) !important; color: var(--mpc-ink) !important; border-color: var(--mpc-line) !important; }
            html[data-mp-ui-theme="dark"] input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="color"]),
            html[data-mp-ui-theme="dark"] textarea,
            html[data-mp-ui-theme="dark"] select {
                background: var(--mpc-surface-2) !important; color: var(--mpc-ink) !important; border-color: var(--mpc-line-2) !important;
            }
            html[data-mp-ui-theme="dark"] .mp-cart-comment,
            html[data-mp-ui-theme="dark"] #mp-op-comment { background: var(--mpc-surface-2) !important; color: var(--mpc-ink) !important; }
            html[data-mp-ui-theme="dark"] .mp-tools-table tbody tr:hover td,
            html[data-mp-ui-theme="dark"] .mp-history-table tbody tr:hover td { background: var(--mpc-surface-2) !important; }
            html[data-mp-ui-theme="dark"] .mp-list-btn.gray,
            html[data-mp-ui-theme="dark"] .mp-op-btn,
            html[data-mp-ui-theme="dark"] .mp-op-cash-btn { color: var(--mpc-ink-2); }
            html[data-mp-ui-theme="dark"] .mp-cash-kpi,
            html[data-mp-ui-theme="dark"] .mp-cash-tabs,
            html[data-mp-ui-theme="dark"] .mp-cash-toolbar,
            html[data-mp-ui-theme="dark"] .mp-cash-table-card,
            html[data-mp-ui-theme="dark"] .mp-cash-detail,
            html[data-mp-ui-theme="dark"] .mp-cash-form-card,
            html[data-mp-ui-theme="dark"] .mp-cash-mini-card,
            html[data-mp-ui-theme="dark"] .mp-cash-card-head,
            html[data-mp-ui-theme="dark"] .mp-cash-report-stat,
            html[data-mp-ui-theme="dark"] .mp-upd-release,
            html[data-mp-ui-theme="dark"] .mp-tools-section {
                background: var(--mpc-surface) !important; color: var(--mpc-ink) !important; border-color: var(--mpc-line) !important;
            }
            html[data-mp-ui-theme="dark"] .mp-cash-close { background: var(--mpc-surface-3) !important; color: var(--mpc-danger) !important; border-color: var(--mpc-line-2) !important; }
            html[data-mp-ui-theme="dark"] .mp-cash-close:hover { background: var(--mpc-danger-soft) !important; }
            html[data-mp-ui-theme="dark"] .mp-cash-row:hover td { background: var(--mpc-surface-2) !important; }
            html[data-mp-ui-theme="dark"] .mp-upd-release > summary:hover { background: var(--mpc-surface-2) !important; }
            html[data-mp-ui-theme="dark"] .mp-upd-badge,
            html[data-mp-ui-theme="dark"] .mp-upd-release-ver,
            html[data-mp-ui-theme="dark"] .mp-upd-tag-current { background: var(--mpc-surface-3) !important; color: var(--mpc-ink-2) !important; border-color: var(--mpc-line) !important; }
            html[data-mp-ui-theme="dark"] .mp-upd-status-card { background: var(--mpc-surface-2) !important; border-color: var(--mpc-line) !important; box-shadow: none !important; }
            html[data-mp-ui-theme="dark"] .mp-upd-status-card.available { background: var(--mpc-warning-soft) !important; border-color: var(--mpc-warning-line) !important; border-left-color: var(--mpc-warning) !important; }
            html[data-mp-ui-theme="dark"] .mp-upd-status-card.current { background: var(--mpc-success-soft) !important; border-color: var(--mpc-success-line) !important; border-left-color: var(--mpc-success) !important; }
            html[data-mp-ui-theme="dark"] .mp-upd-status-card.error { background: var(--mpc-danger-soft) !important; border-color: var(--mpc-danger-line) !important; border-left-color: var(--mpc-danger) !important; }
            html[data-mp-ui-theme="dark"] .mp-upd-badge.available { background: rgba(230, 173, 39, .16) !important; border-color: var(--mpc-warning-line) !important; color: #f1c86b !important; }
            html[data-mp-ui-theme="dark"] .mp-upd-badge.current { background: rgba(46, 196, 143, .12) !important; border-color: var(--mpc-success-line) !important; color: var(--mpc-success) !important; }
            html[data-mp-ui-theme="dark"] .mp-upd-badge.error { background: var(--mpc-danger-soft) !important; border-color: var(--mpc-danger-line) !important; color: var(--mpc-danger) !important; }
            html[data-mp-ui-theme="dark"] .mp-upd-test-note { background: var(--mpc-surface-3) !important; border-color: var(--mpc-line) !important; color: var(--mpc-ink-2) !important; }
            html[data-mp-ui-theme="dark"] .mp-upd-test-note b { color: var(--mpc-ink) !important; }

            /* ---------- Скругления из настроек ---------- */
            html[data-mp-ui-radius] #mp-order-panel,
            html[data-mp-ui-radius] #mp-accept-panel,
            html[data-mp-ui-radius] .mp-cart-item,
            html[data-mp-ui-radius] .mp-cart-total,
            html[data-mp-ui-radius] #mp-list-toolbar,
            html[data-mp-ui-radius] .mp-modal,
            html[data-mp-ui-radius] .mp-op-section,
            html[data-mp-ui-radius] #content > .box { border-radius: var(--mpc-radius) !important; }
            html[data-mp-ui-radius] .mp-op-btn,
            html[data-mp-ui-radius] #mp-op-execute-btn,
            html[data-mp-ui-radius] .mp-cart-exec-all,
            html[data-mp-ui-radius] .mp-list-btn,
            html[data-mp-ui-radius] .mp-acc-btn { border-radius: var(--mpc-radius-3) !important; }

            /* ---------- Исправления тёмной темы и левой колонки ---------- */
            body.mp-custom-chrome #column-left .box {
                width: auto !important; max-width: none !important; margin: 0 !important; padding: 0 !important;
                background: transparent !important; border: none !important; box-shadow: none !important; border-radius: 0 !important;
            }
            body.mp-custom-chrome #column-left .box > .box-content { background: transparent !important; padding: 0 !important; border: none !important; box-shadow: none !important; }
            html[data-mp-ui-theme="dark"] body.mp-custom-chrome #content ul.list > li.mp-issue-row,
            html[data-mp-ui-theme="dark"] body.mp-custom-chrome #content ul.list > li.mp-inv-row {
                background-color: var(--mpc-surface) !important; color: var(--mpc-ink) !important; border-color: var(--mpc-line) !important;
            }
            html[data-mp-ui-theme="dark"] body.mp-custom-chrome #content ul.list > li.mp-mp-row {
                background-color: var(--mpc-surface) !important; color: var(--mpc-ink) !important;
                border-top-color: var(--mpc-line) !important; border-right-color: var(--mpc-line) !important; border-bottom-color: var(--mpc-line) !important;
            }
            html[data-mp-ui-theme="dark"] body.mp-custom-chrome #content ul.list > li:not([class*="mp-"]) > div:not(.image):not(.buttons),
            html[data-mp-ui-theme="dark"] body.mp-custom-chrome #content ul.list > li:not([class*="mp-"]) > div:not(.image):not(.buttons) div,
            html[data-mp-ui-theme="dark"] body.mp-custom-chrome #content ul.list > li:not([class*="mp-"]) > div:not(.image):not(.buttons) span,
            html[data-mp-ui-theme="dark"] body.mp-custom-chrome #content ul.list > li:not([class*="mp-"]) > div:not(.image):not(.buttons) b,
            html[data-mp-ui-theme="dark"] body.mp-custom-chrome #content ul.list > li.mp-issue-row > div:not(.image):not(.buttons):not(.mp-issue-cell-big),
            html[data-mp-ui-theme="dark"] body.mp-custom-chrome #content ul.list > li.mp-issue-row > div:not(.image):not(.buttons):not(.mp-issue-cell-big) div,
            html[data-mp-ui-theme="dark"] body.mp-custom-chrome #content ul.list > li.mp-issue-row > div:not(.image):not(.buttons):not(.mp-issue-cell-big) span,
            html[data-mp-ui-theme="dark"] body.mp-custom-chrome #content ul.list > li.mp-issue-row > div:not(.image):not(.buttons):not(.mp-issue-cell-big) b,
            html[data-mp-ui-theme="dark"] body.mp-custom-chrome #content ul.list > li.mp-mp-row > div:not(.image):not(.buttons),
            html[data-mp-ui-theme="dark"] body.mp-custom-chrome #content ul.list > li.mp-inv-row > div:not(.image):not(.buttons),
            html[data-mp-ui-theme="dark"] body.mp-custom-chrome #content ul.list > li.mp-inv-row > div:not(.image):not(.buttons) div,
            html[data-mp-ui-theme="dark"] body.mp-custom-chrome #content ul.list > li.mp-inv-row > div:not(.image):not(.buttons) span,
            html[data-mp-ui-theme="dark"] body.mp-custom-chrome #content ul.list > li.mp-inv-row > div:not(.image):not(.buttons) b,
            html[data-mp-ui-theme="dark"] body.mp-custom-chrome #content ul.list > li.mp-mp-row > div:not(.image):not(.buttons) div,
            html[data-mp-ui-theme="dark"] body.mp-custom-chrome #content ul.list > li.mp-mp-row > div:not(.image):not(.buttons) span,
            html[data-mp-ui-theme="dark"] body.mp-custom-chrome #content ul.list > li.mp-mp-row > div:not(.image):not(.buttons) b {
                color: var(--mpc-ink) !important;
            }
            html[data-mp-ui-theme="dark"] body.mp-custom-chrome #content ul.list > li.mp-issue-row > .buttons button.cart { background: var(--mpc-surface-3) !important; color: var(--mpc-ink-2) !important; border-color: var(--mpc-line) !important; }
            html[data-mp-ui-theme="dark"] body.mp-custom-chrome .box-data,
            html[data-mp-ui-theme="dark"] body.mp-custom-chrome .box-data.group,
            html[data-mp-ui-theme="dark"] body.mp-custom-chrome .info { background: var(--mpc-surface-2) !important; border-color: var(--mpc-line) !important; color: var(--mpc-ink) !important; }
            html[data-mp-ui-theme="dark"] body.mp-custom-chrome .box-data label,
            html[data-mp-ui-theme="dark"] body.mp-custom-chrome .box-data span { color: var(--mpc-ink-2) !important; }

            /* ---------- Предпросмотр: рабочее меню и брендовые иконки ---------- */
            .mp-prev-nav-item {
                width: 100%; appearance: none; -webkit-appearance: none; text-align: left; cursor: pointer;
                font-family: var(--mpc-font); transition: background .14s, border-color .14s, color .14s;
            }
            .mp-prev-nav-item:hover { background: var(--mpc-surface-2); border-color: var(--mpc-line); }
            .mp-prev-nav-item:focus-visible { outline: 2px solid var(--mpc-primary); outline-offset: 2px; }
            .mp-prev-mp { background: transparent; color: #fff; overflow: hidden; }
            .mp-prev-cart-mp { background: transparent; color: #fff; overflow: hidden; }
            .mp-prev-mp.mp-mp-badge-wb, .mp-prev-cart-mp.mp-mp-badge-wb { background-color: #cb11ab; color: #fff; }
            .mp-prev-mp.mp-mp-badge-ozon, .mp-prev-cart-mp.mp-mp-badge-ozon { background-color: #005bff; color: #fff; }
            .mp-prev-mp.mp-mp-badge-yandex, .mp-prev-cart-mp.mp-mp-badge-yandex { background-color: #ffcc00; color: #1a1a1a; }
            .mp-prev-mp.mp-mp-badge-avito, .mp-prev-cart-mp.mp-mp-badge-avito { background-color: #965eeb; color: #fff; background-image: conic-gradient(#ff6163 0 25%, #00aaff 0 50%, #97cf26 0 75%, #965eeb 0); }
            .mp-prev-mp.mp-mp-badge-goldapple, .mp-prev-cart-mp.mp-mp-badge-goldapple { background-color: #111; color: #b6d43a; }
            .mp-prev-mp.mp-mp-badge-aliexpress, .mp-prev-cart-mp.mp-mp-badge-aliexpress { background-color: #ff5a5a; color: #fff; background-image: linear-gradient(135deg, #ff5a5a, #ff9a3d); }
            .mp-prev-mp.mp-mp-badge-kg, .mp-prev-cart-mp.mp-mp-badge-kg { background-color: #8d6e63; color: #fff; }
            .mp-prev-mp.mp-mp-badge-other, .mp-prev-cart-mp.mp-mp-badge-other { background-color: #94a3b8; color: #fff; }
            .mp-prev-mp.mp-prev-more-ic { background-color: var(--mpc-surface-3); color: var(--mpc-ink); font-size: 14px; }
            .mp-design-small-btn:disabled { opacity: .35; cursor: default; }

            /* ---------- Настройки фона, микса, сезона и иконок ---------- */
            .mp-design-sub { margin: 0 0 8px; font-size: 11px; line-height: 1.4; color: var(--mpc-ink-3); }
            .mp-design-mix-row { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
            .mp-design-mix-row label { display: flex; align-items: center; gap: 7px; font-size: 11px; color: var(--mpc-ink-2); }
            .mp-design-mix-row input[type="color"] {
                width: 38px; height: 30px; padding: 2px; border-radius: 8px; border: 1px solid var(--mpc-line);
                background: var(--mpc-surface-2); cursor: pointer;
            }
            .mp-design-mix-meta { display: flex; justify-content: space-between; margin-top: 6px; font-size: 11px; color: var(--mpc-ink-3); }
            .mp-design-mix-meta output { color: var(--mpc-ink); font-weight: 800; }
            .mp-design-bg-preview {
                height: 64px; margin-bottom: 8px; border-radius: 10px; border: 1px solid var(--mpc-line);
                background-color: var(--mpc-surface-2); background-size: cover; background-position: center;
                display: flex; align-items: center; justify-content: center; color: var(--mpc-ink-3);
                font-size: 10px; overflow: hidden;
            }
            .mp-design-bg-actions { display: flex; gap: 7px; flex-wrap: wrap; margin-bottom: 8px; }
            .mp-design-file {
                position: relative; display: inline-flex; align-items: center; gap: 5px; padding: 8px 10px;
                border: 1px solid var(--mpc-primary-line); border-radius: 9px; background: var(--mpc-primary-soft);
                color: var(--mpc-primary-2); font: 700 11px/1 var(--mpc-font); cursor: pointer; overflow: hidden;
            }
            .mp-design-file input[type="file"] { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; }
            .mp-design-small-btn {
                border: 1px solid var(--mpc-line); border-radius: 9px; padding: 8px 10px;
                background: var(--mpc-surface-2); color: var(--mpc-ink-2); font: 700 11px/1 var(--mpc-font); cursor: pointer;
            }
            .mp-design-small-btn:hover { border-color: var(--mpc-primary-line); color: var(--mpc-primary-2); background: var(--mpc-primary-soft); }
            .mp-design-icons { display: grid; gap: 6px; max-height: 236px; overflow-y: auto; padding-right: 2px; }
            .mp-design-icon-row {
                display: flex; align-items: center; gap: 7px; padding: 5px 6px;
                border: 1px solid var(--mpc-line); border-radius: 9px; background: var(--mpc-surface-2);
            }
            .mp-design-icon-row .mp-mp-badge { width: 28px; height: 28px; flex: 0 0 28px; border-radius: 8px; font-size: 9px; }
            .mp-design-icon-name { flex: 1 1 auto; min-width: 0; font-size: 10px; font-weight: 700; color: var(--mpc-ink-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
            .mp-design-icon-row .mp-design-file { padding: 6px 7px; font-size: 10px; }
            .mp-design-icon-row .mp-design-small-btn { padding: 6px 7px; font-size: 11px; }
            .mp-design-season-status { margin-top: 7px; font-size: 11px; line-height: 1.4; color: var(--mpc-ink-3); }

            /* ---------- Пользовательские иконки маркетплейсов ---------- */
            ${UI_MP_ICONS.map(({ key }) => `
            html.mp-has-icon-${key} .mp-mp-badge[data-mp="${key}"] {
                background-image: var(--mp-mp-icon-${key}, none) !important;
                background-color: transparent !important; background-size: contain !important;
                background-repeat: no-repeat !important; background-position: center !important; box-shadow: none !important;
            }
            html.mp-has-icon-${key} .mp-mp-badge[data-mp="${key}"]::before { content: '' !important; }
            `).join('')}

            /* ---------- Пользовательский фон рабочего стола ---------- */
            html.mp-has-custom-bg body.mp-custom-chrome {
                isolation: isolate; background: transparent !important;
            }
            html.mp-has-custom-bg body.mp-custom-chrome::before {
                content: ''; position: fixed; inset: -48px; z-index: -1; pointer-events: none;
                background-image: var(--mpc-custom-bg, none); background-size: cover; background-position: center;
                background-repeat: no-repeat; filter: blur(var(--mpc-bg-blur, 0px)); transform: scale(1.04);
            }
            html.mp-has-custom-bg .mp-prev-app { position: relative; }
            html.mp-has-custom-bg .mp-prev-app::before {
                content: ''; position: absolute; inset: -16px; z-index: 0; pointer-events: none;
                background-image: var(--mpc-custom-bg, none); background-size: cover; background-position: center;
                filter: blur(var(--mpc-bg-blur, 0px));
            }
            html.mp-has-custom-bg .mp-prev-app > * { position: relative; z-index: 1; }
            html.mp-has-custom-bg .mp-prev-side { background: var(--mpc-bg); }
        `;
        (document.head || document.documentElement).appendChild(st);
    }

    function ensureThemeUI() {
        ensureThemeStyles();
        if (!document.getElementById('mp-theme-controls')) {
            const controls = document.createElement('div');
            controls.id = 'mp-theme-controls';
            controls.innerHTML = `
                <button type="button" class="mp-theme-switch" id="mp-theme-toggle" role="switch" aria-checked="false" title="Переключить светлую или тёмную тему">
                    <span class="mp-theme-ic mp-theme-sun">☀️</span>
                    <span class="mp-theme-track"><span class="mp-theme-knob"></span></span>
                    <span class="mp-theme-ic mp-theme-moon">🌙</span>
                </button>
                <button type="button" id="mp-design-open" title="Открыть настройки дизайна">🎨 Дизайн</button>`;
            document.body.appendChild(controls);
            controls.querySelector('#mp-theme-toggle').onclick = () => {
                const prefs = getUiPrefs();
                prefs.theme = prefs.theme === 'dark' ? 'light' : 'dark';
                saveUiPrefs(prefs);
                syncThemeUI();
                if (document.getElementById('mp-design-modal')?.classList.contains('mp-design-open')) {
                    renderDesignStudio();
                }
            };
            controls.querySelector('#mp-design-open').onclick = openDesignStudio;
        }
        ensureDesignStudio();
        syncThemeUI();
    }

    function syncThemeUI() {
        const prefs = getUiPrefs();
        const toggle = document.getElementById('mp-theme-toggle');
        if (toggle) {
            toggle.classList.toggle('is-dark', prefs.theme === 'dark');
            toggle.setAttribute('aria-checked', prefs.theme === 'dark' ? 'true' : 'false');
            toggle.title = prefs.theme === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему';
        }
        const btn = document.getElementById('mp-design-open');
        if (btn) btn.title = 'Дизайн: тема, акцент и скругления';
    }

    function previewMpBadge(key, cls) {
        const meta = UI_MP_ICONS.find(item => item.key === key) || UI_MP_ICONS[UI_MP_ICONS.length - 1];
        return `<span class="${cls} mp-mp-badge mp-mp-badge-${meta.key}" data-mp="${meta.key}" data-label="${escAttr(meta.label)}"></span>`;
    }

    function uiReadDesignFile(file, maxW, maxH, mime, quality) {
        return new Promise((resolve, reject) => {
            if (!file || !/^image\/(png|jpe?g|webp|gif)$/i.test(file.type || '')) {
                reject(new Error('format'));
                return;
            }
            const reader = new FileReader();
            reader.onerror = () => reject(new Error('read'));
            reader.onload = () => {
                const raw = String(reader.result || '');
                if (!uiIsSafeImageDataUrl(raw)) {
                    reject(new Error('data'));
                    return;
                }
                const img = new Image();
                img.onerror = () => reject(new Error('image'));
                img.onload = () => {
                    try {
                        const w = img.naturalWidth || img.width;
                        const h = img.naturalHeight || img.height;
                        if (!w || !h) {
                            reject(new Error('size'));
                            return;
                        }
                        const scale = Math.min(1, maxW / w, maxH / h);
                        const cw = Math.max(1, Math.round(w * scale));
                        const ch = Math.max(1, Math.round(h * scale));
                        const canvas = document.createElement('canvas');
                        canvas.width = cw;
                        canvas.height = ch;
                        const ctx = canvas.getContext('2d');
                        if (!ctx) {
                            resolve(raw);
                            return;
                        }
                        ctx.drawImage(img, 0, 0, cw, ch);
                        const out = canvas.toDataURL(mime, quality);
                        resolve(uiIsSafeImageDataUrl(out) ? out : raw);
                    } catch (e) {
                        reject(e);
                    }
                };
                img.src = raw;
            };
            reader.readAsDataURL(file);
        });
    }

    function setDesignMediaStatus(text) {
        const el = document.getElementById('mp-design-media-status');
        if (el) el.textContent = text || '';
    }

    function ensureDesignStudio() {
        if (document.getElementById('mp-design-modal')) return;
        const modal = document.createElement('div');
        modal.id = 'mp-design-modal';
        modal.innerHTML = `
            <div class="mp-design-shell" role="dialog" aria-modal="true" aria-labelledby="mp-design-title">
                <div class="mp-design-header">
                    <div>
                        <div class="mp-design-kicker">${SCRIPT_NAME} ${SCRIPT_VERSION}</div>
                        <h2 id="mp-design-title">Дизайн и оформление</h2>
                        <p>Настраивайте тему, цвета, фон и иконки маркетплейсов — изменения применяются сразу.</p>
                    </div>
                    <div class="mp-design-header-actions">
                        <button type="button" class="mp-design-btn" id="mp-design-reset">Сбросить</button>
                        <button type="button" class="mp-design-btn close" id="mp-design-close">✖ Закрыть</button>
                    </div>
                </div>
                <div class="mp-design-main">
                    <aside class="mp-design-side">
                        <div class="mp-design-section">
                            <h3>Тема</h3>
                            <div class="mp-design-seg" id="mp-design-theme-seg">
                                <button type="button" data-set-theme="light">☀️ Светлая</button>
                                <button type="button" data-set-theme="dark">🌙 Тёмная</button>
                            </div>
                        </div>
                        <div class="mp-design-section">
                            <h3>Акцент</h3>
                            <div class="mp-design-swatches" id="mp-design-swatches"></div>
                            <label class="mp-design-color-row">Свой цвет <input type="color" id="mp-design-custom-color" value="#5b5bd6"></label>
                        </div>
                        <div class="mp-design-section">
                            <h3>Микширование цветов</h3>
                            <div class="mp-design-mix-row">
                                <label>Основной <input type="color" id="mp-design-mix-a" value="#5b5bd6"></label>
                                <label>Второй <input type="color" id="mp-design-mix-b" value="#7c3aed"></label>
                            </div>
                            <input type="range" class="mp-design-range" id="mp-design-mix" min="0" max="100" step="1" value="0" aria-label="Доля второго цвета">
                            <div class="mp-design-mix-meta"><span>Только основной</span><output id="mp-design-mix-val">0%</output><span>Только второй</span></div>
                        </div>
                        <div class="mp-design-section">
                            <h3>Скругление</h3>
                            <input type="range" class="mp-design-range" id="mp-design-radius" min="0" max="24" step="1" value="16">
                            <div class="mp-design-range-meta"><span>Острые углы</span><output id="mp-design-radius-val">16 px</output><span>Мягкие</span></div>
                        </div>
                        <div class="mp-design-section">
                            <h3>Сезонная тема</h3>
                            <div class="mp-design-seg" id="mp-design-season-seg">
                                <button type="button" data-seasonal="on">Включить</button>
                                <button type="button" data-seasonal="off">Отключить</button>
                            </div>
                            <div class="mp-design-season-status" id="mp-design-season-status"></div>
                        </div>
                        <div class="mp-design-section">
                            <h3>Свой фон</h3>
                            <div class="mp-design-bg-preview" id="mp-design-bg-preview">Фон не выбран</div>
                            <div class="mp-design-bg-actions">
                                <label class="mp-design-file">Выбрать фото<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" id="mp-design-bg-upload"></label>
                                <button type="button" class="mp-design-small-btn" id="mp-design-bg-remove">Убрать</button>
                            </div>
                            <input type="range" class="mp-design-range" id="mp-design-bg-blur" min="0" max="40" step="1" value="0" aria-label="Размытие фона">
                            <div class="mp-design-range-meta"><span>Без размытия</span><output id="mp-design-bg-blur-val">0 px</output><span>Сильное</span></div>
                        </div>
                        <div class="mp-design-section">
                            <h3>Иконки маркетплейсов</h3>
                            <div class="mp-design-sub">Свои PNG, JPG, WebP или GIF. Если иконка не загружена, остаётся фирменный цвет.</div>
                            <div class="mp-design-icons" id="mp-design-icons"></div>
                        </div>
                        <div class="mp-design-note">Настройки сохраняются автоматически. Тема, цвета, фон и иконки применяются к панелям, карточкам, кнопкам и полям.</div>
                        <div class="mp-design-season-status" id="mp-design-media-status"></div>
                    </aside>
                    <main class="mp-design-preview">
                        <div class="mp-design-preview-top">
                            <span class="mp-design-preview-title">👀 Живой предпросмотр</span>
                            <span class="mp-design-sub" style="margin:0;">Нажимайте пункты меню слева</span>
                        </div>
                        <div class="mp-design-stage" id="mp-design-preview-stage"></div>
                    </main>
                </div>
            </div>`;
        document.body.appendChild(modal);

        const swatches = modal.querySelector('#mp-design-swatches');
        UI_ACCENTS.forEach(acc => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'mp-design-swatch';
            b.dataset.accent = acc.color;
            b.style.background = acc.color;
            b.title = acc.name;
            b.setAttribute('aria-label', acc.name);
            b.onclick = () => {
                const prefs = getUiPrefs();
                prefs.accent = acc.color;
                saveUiPrefs(prefs);
                renderDesignStudio();
            };
            swatches.appendChild(b);
        });

        modal.querySelectorAll('#mp-design-theme-seg [data-set-theme]').forEach(btn => {
            btn.onclick = () => {
                const prefs = getUiPrefs();
                prefs.theme = btn.dataset.setTheme === 'dark' ? 'dark' : 'light';
                saveUiPrefs(prefs);
                renderDesignStudio();
            };
        });

        modal.querySelector('#mp-design-custom-color').oninput = e => {
            const prefs = getUiPrefs();
            prefs.accent = e.target.value;
            saveUiPrefs(prefs);
            renderDesignStudio();
        };

        modal.querySelector('#mp-design-mix-a').oninput = e => {
            const prefs = getUiPrefs();
            prefs.accent = e.target.value;
            saveUiPrefs(prefs);
            renderDesignStudio();
        };

        modal.querySelector('#mp-design-mix-b').oninput = e => {
            const prefs = getUiPrefs();
            prefs.accent2 = e.target.value;
            saveUiPrefs(prefs);
            renderDesignStudio();
        };

        modal.querySelector('#mp-design-mix').oninput = e => {
            const prefs = getUiPrefs();
            prefs.accentMix = Number(e.target.value);
            saveUiPrefs(prefs);
            renderDesignStudio();
        };

        modal.querySelector('#mp-design-radius').oninput = e => {
            const prefs = getUiPrefs();
            prefs.radius = Number(e.target.value);
            saveUiPrefs(prefs);
            renderDesignStudio();
        };

        modal.querySelectorAll('#mp-design-season-seg [data-seasonal]').forEach(btn => {
            btn.onclick = () => {
                const prefs = getUiPrefs();
                prefs.seasonal = btn.dataset.seasonal === 'on';
                saveUiPrefs(prefs);
                try { syncNewYearUi(); } catch (err) { console.warn('[MP] Сезонная тема', err); }
                renderDesignStudio();
            };
        });

        modal.querySelector('#mp-design-bg-upload').onchange = e => {
            const file = e.target.files && e.target.files[0];
            if (!file) return;
            setDesignMediaStatus('Загружаем фон…');
            uiReadDesignFile(file, 1920, 1080, 'image/jpeg', 0.86).then(dataUrl => {
                const prefs = getUiPrefs();
                prefs.backgroundImage = dataUrl;
                saveUiPrefs(prefs);
                setDesignMediaStatus('Фон установлен.');
                renderDesignStudio();
            }).catch(() => {
                setDesignMediaStatus('Не удалось загрузить фон. Подойдут PNG, JPG, WebP или GIF.');
            });
        };

        modal.querySelector('#mp-design-bg-remove').onclick = () => {
            const prefs = getUiPrefs();
            prefs.backgroundImage = '';
            saveUiPrefs(prefs);
            setDesignMediaStatus('Фон убран.');
            renderDesignStudio();
        };

        modal.querySelector('#mp-design-bg-blur').oninput = e => {
            const prefs = getUiPrefs();
            prefs.backgroundBlur = Number(e.target.value);
            saveUiPrefs(prefs);
            const out = modal.querySelector('#mp-design-bg-blur-val');
            if (out) out.textContent = prefs.backgroundBlur + ' px';
        };

        modal.querySelector('#mp-design-icons').addEventListener('change', e => {
            const input = e.target.closest('[data-icon-upload]');
            if (!input) return;
            const key = input.dataset.iconUpload;
            const file = input.files && input.files[0];
            if (!key || !file) return;
            setDesignMediaStatus('Загружаем иконку…');
            uiReadDesignFile(file, 128, 128, 'image/png', 0.92).then(dataUrl => {
                const prefs = getUiPrefs();
                prefs.icons = Object.assign({}, prefs.icons, { [key]: dataUrl });
                saveUiPrefs(prefs);
                setDesignMediaStatus('Иконка установлена.');
                renderDesignStudio();
            }).catch(() => {
                setDesignMediaStatus('Не удалось загрузить иконку. Подойдут PNG, JPG, WebP или GIF.');
            });
        });

        modal.querySelector('#mp-design-icons').addEventListener('click', e => {
            const btn = e.target.closest('[data-icon-reset]');
            if (!btn) return;
            const key = btn.dataset.iconReset;
            const prefs = getUiPrefs();
            const nextIcons = Object.assign({}, prefs.icons);
            delete nextIcons[key];
            prefs.icons = nextIcons;
            saveUiPrefs(prefs);
            setDesignMediaStatus('Возвращена стандартная иконка.');
            renderDesignStudio();
        });

        modal.querySelector('#mp-design-reset').onclick = () => {
            saveUiPrefs(UI_DEFAULT_PREFS);
            try { syncNewYearUi(); } catch (err) { console.warn('[MP] Сезонная тема', err); }
            setDesignMediaStatus('');
            renderDesignStudio();
        };

        modal.querySelector('#mp-design-close').onclick = closeDesignStudio;
        modal.querySelector('#mp-design-preview-stage').addEventListener('click', e => {
            const btn = e.target.closest('[data-preview]');
            if (!btn) return;
            designPreviewTab = btn.dataset.preview || 'accept';
            renderDesignStudio();
        });
        modal.addEventListener('click', e => {
            if (e.target === modal) closeDesignStudio();
        });
        document.addEventListener('keydown', e => {
            if (e.key === 'Escape' && modal.classList.contains('mp-design-open')) closeDesignStudio();
        });
    }

    function openDesignStudio() {
        ensureDesignStudio();
        const modal = document.getElementById('mp-design-modal');
        if (!modal) return;
        modal.classList.add('mp-design-open');
        document.body.classList.add('mp-design-open');
        setDesignMediaStatus('');
        renderDesignStudio();
    }

    function closeDesignStudio() {
        const modal = document.getElementById('mp-design-modal');
        if (modal) modal.classList.remove('mp-design-open');
        document.body.classList.remove('mp-design-open');
    }

    function themePreviewContent(tab) {
        if (tab === 'issue') {
            return `
                <div class="mp-prev-card mp-prev-panel">
                    <div class="mp-prev-panel-head"><span>🛎️ Выдача заказа</span><span>⟳</span></div>
                    <div class="mp-prev-panel-body">
                        <div class="mp-prev-status">Заказ <b>544697-1</b> · ВБ · К оплате <b>319 ₽</b> · Оплата: наличные</div>
                        <div class="mp-prev-section warm"><h4>📤 Активная выдача</h4><p><b>Ячейка 5</b><br>Гусакова Анастасия Германовна</p></div>
                        <div class="mp-prev-section"><h4>📝 Способ расчёта</h4><div class="mp-prev-grid"><span>Сотрудник</span><span>Флаер</span><span>Отказ</span><span>ЯМ</span><span>Бесплатный Ozon</span></div></div>
                        <div class="mp-prev-section green"><h4>💳 Оплата</h4><div class="mp-prev-pay"><span class="alt">💵 Наличные</span><span>💳 Карта</span><span>📱 QR-код</span></div></div>
                        <textarea class="mp-prev-comment" readonly>№ 544697-1 товаров ВБ выдано, взято 160р, 5%, сотрудник</textarea>
                        <button type="button" class="mp-prev-btn primary big">✅ Провести</button>
                    </div>
                </div>`;
        }
        if (tab === 'cart') {
            return `
                <div class="mp-prev-card">
                    <div class="mp-prev-cart-top">
                        <div><b>Выдача заказа PVZ ДонКлик № 544697-1 товаров</b><small>Ячейка: 5 · Мест: 2 · Сумма: 319,00 ₽</small></div>
                        ${previewMpBadge('wb', 'mp-prev-cart-mp')}
                    </div>
                    <div class="mp-prev-cart-meta"><span><b>Получатель:</b> Гусакова Анастасия</span><span><b>Телефон:</b> +7 949 332-08-74</span><span><b>Маркетплейс:</b> Wildberries</span><span><b>Оплата:</b> наличные</span></div>
                    <div class="mp-prev-grid" style="margin-top:11px;"><span>Сотрудник</span><span>Флаер</span><span>Отказ</span><span>ЯМ</span><span>Бесплатный Ozon</span></div>
                    <div class="mp-prev-pay" style="margin:10px 0;"><span class="alt">💵 Наличные</span><span>💳 Карта</span></div>
                    <textarea class="mp-prev-comment" readonly>№ 544697-1 товаров ВБ выдано, взято 160р, 5%, сотрудник</textarea>
                    <button type="button" class="mp-prev-btn primary big" style="margin-top:10px;">✅ Провести все</button>
                </div>`;
        }
        if (tab === 'cash') {
            return `
                <div class="mp-prev-kpis">
                    <div class="mp-prev-kpi"><small>Наличные в кассе</small><b>24 850 ₽</b></div>
                    <div class="mp-prev-kpi"><small>Картой за неделю</small><b>18 420 ₽</b></div>
                    <div class="mp-prev-kpi"><small>Касса за сегодня</small><b>6 383 ₽</b></div>
                </div>
                <div class="mp-prev-card">
                    <div class="mp-prev-head"><div><h3>Последние операции</h3><p>Поступления, пакеты и корректировки</p></div><span class="mp-prev-chip">Сегодня</span></div>
                    <table class="mp-prev-table">
                        <thead><tr><th>Операция</th><th>Заказ</th><th>Сумма</th></tr></thead>
                        <tbody>
                            <tr><td>Поступление · наличные</td><td>544697-1</td><td class="plus">+160 ₽</td></tr>
                            <tr><td>Поступление · карта</td><td>542859-2</td><td class="plus">+104 ₽</td></tr>
                            <tr><td>Продажа пакета</td><td>544697-1</td><td class="plus">+10 ₽</td></tr>
                            <tr><td>Поступление · наличные</td><td>541971-1</td><td class="plus">+83 ₽</td></tr>
                        </tbody>
                    </table>
                </div>`;
        }
        if (tab === 'more') {
            return `
                <div class="mp-prev-card">
                    <div class="mp-prev-head"><div><h3>Дополнительно</h3><p>Продажа пакетов, база получателей, резервная копия и хранение</p></div><span class="mp-prev-chip">Меню</span></div>
                    <div class="mp-prev-order"><span class="mp-prev-mp mp-prev-more-ic">📦</span><div><b>Продажа пакетов</b><span>Оформление и оплата пакетов</span></div><em>Открыть</em></div>
                    <div class="mp-prev-order"><span class="mp-prev-mp mp-prev-more-ic">👥</span><div><b>База получателей</b><span>Поиск и история получателей</span></div><em>Открыть</em></div>
                    <div class="mp-prev-order"><span class="mp-prev-mp mp-prev-more-ic">💾</span><div><b>Резервная копия</b><span>Сохранение данных расширения</span></div><em>Открыть</em></div>
                </div>`;
        }
        return `
            <div class="mp-prev-card">
                <div class="mp-prev-head"><div><h3>Приём заказов у курьера</h3><p>Сегодня · 14 заказов · 28 мест</p></div><span class="mp-prev-chip">14</span></div>
                <div class="mp-prev-search">🔍 Поиск: получатель, номер заказа, штрих-код…</div>
                <div class="mp-prev-order">${previewMpBadge('wb', 'mp-prev-mp')}<div><b>544697-1 товаров</b><span>Гусакова Анастасия · 319 ₽</span></div><em>Ячейка 5</em></div>
                <div class="mp-prev-order">${previewMpBadge('ozon', 'mp-prev-mp')}<div><b>543493-1 товаров</b><span>Звягинцева Наталья · 284 ₽</span></div><em>Ячейка 2</em></div>
                <div class="mp-prev-order">${previewMpBadge('yandex', 'mp-prev-mp')}<div><b>541729-1 товаров</b><span>Куроедова Оксана · 113 ₽</span></div><em>Ячейка 1</em></div>
                <div class="mp-prev-btns"><button type="button" class="mp-prev-btn blue">Скачать АПП и принять</button><button type="button" class="mp-prev-btn">Выбрать ячейку</button></div>
            </div>`;
    }

    function renderDesignStudio() {
        const modal = document.getElementById('mp-design-modal');
        if (!modal) return;
        const prefs = getUiPrefs();

        modal.querySelectorAll('#mp-design-theme-seg [data-set-theme]').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.setTheme === prefs.theme);
        });
        modal.querySelectorAll('.mp-design-swatch').forEach(btn => {
            btn.classList.toggle('active', String(btn.dataset.accent).toLowerCase() === prefs.accent.toLowerCase());
        });
        const custom = modal.querySelector('#mp-design-custom-color');
        if (custom && document.activeElement !== custom) custom.value = prefs.accent;
        const mixA = modal.querySelector('#mp-design-mix-a');
        if (mixA && document.activeElement !== mixA) mixA.value = prefs.accent;
        const mixB = modal.querySelector('#mp-design-mix-b');
        if (mixB && document.activeElement !== mixB) mixB.value = prefs.accent2;
        const mixRange = modal.querySelector('#mp-design-mix');
        if (mixRange) mixRange.value = String(prefs.accentMix);
        const mixOut = modal.querySelector('#mp-design-mix-val');
        if (mixOut) mixOut.textContent = prefs.accentMix + '%';
        const range = modal.querySelector('#mp-design-radius');
        if (range) range.value = String(prefs.radius);
        const out = modal.querySelector('#mp-design-radius-val');
        if (out) out.textContent = prefs.radius + ' px';

        const seasonOn = modal.querySelector('#mp-design-season-seg [data-seasonal="on"]');
        const seasonOff = modal.querySelector('#mp-design-season-seg [data-seasonal="off"]');
        let seasonActive = false;
        try { seasonActive = isNewYearSeason(); } catch (e) { seasonActive = false; }
        if (seasonOn) seasonOn.classList.toggle('active', prefs.seasonal !== false && seasonActive);
        if (seasonOff) seasonOff.classList.toggle('active', prefs.seasonal === false);
        const seasonStatus = modal.querySelector('#mp-design-season-status');
        if (seasonStatus) {
            if (prefs.seasonal === false) seasonStatus.textContent = 'Сезонная тема отключена. Снег, баннер и украшения скрыты.';
            else if (prefs.seasonal === true) seasonStatus.textContent = 'Сезонная тема включена принудительно и работает в любой день года.';
            else seasonStatus.textContent = seasonActive
                ? 'Сейчас сезонная тема включена автоматически (1 декабря — 31 января).'
                : 'Сейчас вне сезона. Можно включить сезонную тему вручную.';
        }

        const bgPreview = modal.querySelector('#mp-design-bg-preview');
        if (bgPreview) {
            if (prefs.backgroundImage) {
                bgPreview.style.backgroundImage = 'url("' + prefs.backgroundImage + '")';
                bgPreview.textContent = '';
            } else {
                bgPreview.style.backgroundImage = '';
                bgPreview.textContent = 'Фон не выбран';
            }
        }
        const bgBlur = modal.querySelector('#mp-design-bg-blur');
        if (bgBlur) bgBlur.value = String(prefs.backgroundBlur);
        const bgBlurOut = modal.querySelector('#mp-design-bg-blur-val');
        if (bgBlurOut) bgBlurOut.textContent = prefs.backgroundBlur + ' px';

        const iconsHost = modal.querySelector('#mp-design-icons');
        if (iconsHost) {
            iconsHost.innerHTML = UI_MP_ICONS.map(({ key, label, title }) => {
                const has = !!prefs.icons[key];
                return `<div class="mp-design-icon-row" data-key="${key}">
                    <span class="mp-mp-badge mp-mp-badge-${key}" data-mp="${key}" data-label="${escAttr(label)}"></span>
                    <span class="mp-design-icon-name" title="${escAttr(title)}">${escAttr(title)}</span>
                    <label class="mp-design-file">${has ? 'Заменить' : 'Своя'}<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" data-icon-upload="${key}"></label>
                    <button type="button" class="mp-design-small-btn" data-icon-reset="${key}"${has ? '' : ' disabled'} title="Вернуть стандартную иконку">↺</button>
                </div>`;
            }).join('');
        }

        const stage = modal.querySelector('#mp-design-preview-stage');
        if (!stage) return;
        const nav = [
            ['accept', '📥', 'Приёмка'],
            ['issue', '📤', 'Выдача'],
            ['cart', '🛒', 'Корзина'],
            ['cash', '💰', 'Касса'],
            ['more', '⚙', 'Дополнительно']
        ].map(([key, icon, label]) =>
            `<button type="button" class="mp-prev-nav-item${key === designPreviewTab ? ' active' : ''}" data-preview="${key}"><b>${icon}</b>${label}</button>`
        ).join('');
        stage.innerHTML = `
            <div class="mp-prev-app">
                <div class="mp-prev-top">
                    <div class="mp-prev-logo"><span class="mp-prev-logo-mark">MC</span>MultipointColor</div>
                    <span class="mp-prev-org">📍 славы шахтерской</span>
                </div>
                <div class="mp-prev-shell">
                    <aside class="mp-prev-side">${nav}</aside>
                    <div class="mp-prev-content">${themePreviewContent(designPreviewTab)}</div>
                </div>
            </div>`;
    }
    // ============================================================
    // 15.10. СОГЛАШЕНИЕ, УВЕДОМЛЕНИЕ ОБ ОБНОВЛЕНИИ И ПОДВАЛ
    // ============================================================

    const AGREEMENT_ACCEPTED_KEY = 'mp_user_agreement_accepted_v1';
    const LAST_SEEN_VERSION_KEY = 'mp_last_seen_version';
    const AUTHOR_EMAIL = 'umpelevnikita98@gmail.com';
    const AUTHOR_VK_URL = 'https://vk.ru/nitronron';
    const AUTHOR_OZON_PHONE = '+7949991309';

    function isAgreementAccepted() {
        return GM.get(AGREEMENT_ACCEPTED_KEY, false) === true;
    }

    function ensureNoticeModals() {
        if (!document.getElementById('mp-agreement-backdrop')) {
            const backdrop = document.createElement('div');
            backdrop.id = 'mp-agreement-backdrop';
            backdrop.className = 'mp-agreement-backdrop';
            document.body.appendChild(backdrop);
        }
        if (!document.getElementById('mp-agreement-modal')) {
            const agreement = document.createElement('div');
            agreement.id = 'mp-agreement-modal';
            agreement.className = 'mp-modal';
            document.body.appendChild(agreement);
        }
        if (!document.getElementById('mp-update-welcome-modal')) {
            const welcome = document.createElement('div');
            welcome.id = 'mp-update-welcome-modal';
            welcome.className = 'mp-modal';
            document.body.appendChild(welcome);
        }
    }

    function agreementBodyHtml() {
        return `
            <p><b>1. Общие положения.</b> MultipointColor — неофициальное пользовательское расширение (userscript) для личного удобства работы с кабинетом оператора ПВЗ. Автор не является представителем, партнёром или аффилированным лицом ООО «Мультипоинт», владельцев сайта, маркетплейсов и иных сервисов. Скрипт не одобрен и не поддерживается ими.</p>
            <p><b>2. Предоставление «как есть».</b> Скрипт предоставляется «как есть» (as is), без каких-либо гарантий. Автор не гарантирует бесперебойную работу, отсутствие ошибок, совместимость с будущими версиями сайта, сохранность данных и пригодность для конкретных целей.</p>
            <p><b>3. Осторожное использование.</b> Пользуясь скриптом, вы принимаете риски: возможны сбои, ошибки в ячейках, кассе, истории, синхронизации и отчётах, потеря или искажение данных, конфликт с правилами сайта или работодателя. Используйте скрипт осторожно, проверяйте результат, делайте резервные копии и не полагайтесь на него как на единственный источник данных.</p>
            <p><b>4. Контент и нейросеть.</b> Код, интерфейс и тексты подготовлены с использованием нейросети (искусственного интеллекта). Несмотря на проверку, возможны ошибки, неточности и устаревшие сведения. Автор не гарантирует полноту и достоверность содержимого.</p>
            <p><b>5. Отказ от ответственности.</b> Автор не несёт ответственности за любые прямые и косвенные убытки, упущенную выгоду, штрафы, блокировки, претензии третьих лиц, утрату данных или иные последствия использования либо невозможности использования скрипта, включая действия по установке обновлений.</p>
            <p><b>6. Законность.</b> Вы используете скрипт на собственный риск и обязуетесь соблюдать законодательство Российской Федерации, правила сайта и работодателя. Не используйте скрипт для нарушения прав других лиц и запрещённых действий.</p>
            <p><b>7. Данные и доступы.</b> Данные хранятся в вашем браузере и, при включении синхронизации, на вашем Яндекс Диске. OAuth-токены, пароли и доступы вы указываете самостоятельно; автор их не запрашивает и не получает. Резервное копирование и защита доступа — ваша ответственность.</p>
            <p><b>8. Изменения.</b> Скрипт и соглашение могут обновляться и изменяться без отдельного уведомления; актуальная версия соглашения доступна по ссылке в подвале сайта. Продолжение использования после изменений означает согласие с ними.</p>
            <p><b>9. Добровольная поддержка.</b> Переводы по указанным реквизитам являются добровольной поддержкой автора, не оплатой услуг и не создают гарантий; возврат не предусмотрен.</p>
            <p><b>10. Несогласие.</b> Если вы не согласны с условиями, прекратите использование скрипта и удалите его.</p>
            <p><b>Обратная связь:</b> жалобы и предложения — почта <a href="mailto:${escHtml(AUTHOR_EMAIL)}">${escHtml(AUTHOR_EMAIL)}</a>, ВКонтакте: <a href="${escHtml(AUTHOR_VK_URL)}" target="_blank" rel="noopener noreferrer">${escHtml(AUTHOR_VK_URL)}</a>.</p>`;
    }

    function closeAgreementModal() {
        const modal = document.getElementById('mp-agreement-modal');
        if (modal) modal.style.display = 'none';
        const backdrop = document.getElementById('mp-agreement-backdrop');
        if (backdrop) backdrop.classList.remove('show');
    }

    function openAgreementModal(opts) {
        const options = opts || {};
        ensureNoticeModals();
        const modal = document.getElementById('mp-agreement-modal');
        if (!modal) return;
        const already = isAgreementAccepted();
        const blocking = options.blocking === true || !already;
        modal.innerHTML = `
            <h2>📜 Пользовательское соглашение и отказ от ответственности</h2>
            <p class="mp-agreement-lead">${blocking
                ? 'Пожалуйста, внимательно прочитайте условия и примите их, чтобы продолжить работу с MultipointColor.'
                : 'Условия соглашения уже приняты. Вы можете перечитать их в любое время.'}</p>
            <div class="mp-agreement-text">${agreementBodyHtml()}</div>
            <div class="mp-agreement-actions">
                <span class="mp-agreement-status">${blocking
                    ? 'Принятие требуется один раз — больше окно само не появится.'
                    : 'Условия приняты. Соглашение также доступно по ссылке в подвале сайта.'}</span>
                ${blocking
                    ? '<button type="button" class="mp-tools-btn green" id="mp-agreement-accept">Я принимаю условия</button>'
                    : '<button type="button" class="mp-tools-btn gray" id="mp-agreement-close">Закрыть</button>'}
            </div>`;
        const backdrop = document.getElementById('mp-agreement-backdrop');
        if (backdrop) backdrop.classList.toggle('show', blocking);
        showScriptModal('mp-agreement-modal');
        const acceptBtn = modal.querySelector('#mp-agreement-accept');
        if (acceptBtn) {
            acceptBtn.onclick = () => {
                GM.set(AGREEMENT_ACCEPTED_KEY, true);
                closeAgreementModal();
                showNotification('✅ Условия соглашения приняты', 'ok');
                setTimeout(maybeShowUpdateWelcome, 220);
            };
        }
        const closeBtn = modal.querySelector('#mp-agreement-close');
        if (closeBtn) closeBtn.onclick = closeAgreementModal;
    }

    function maybeShowUpdateWelcome() {
        if (!isAgreementAccepted()) return;
        const seen = String(GM.get(LAST_SEEN_VERSION_KEY, '') || '');
        if (seen === String(SCRIPT_VERSION)) return;
        ensureNoticeModals();
        const modal = document.getElementById('mp-update-welcome-modal');
        if (!modal) return;
        GM.set(LAST_SEEN_VERSION_KEY, String(SCRIPT_VERSION));
        modal.innerHTML = `
            <div class="mp-upd-welcome-icon">🎉</div>
            <h2>Обновление установлено!</h2>
            <div class="mp-upd-welcome-ver">Версия ${escHtml(SCRIPT_VERSION)}</div>
            <div class="mp-upd-welcome-text">Если вы видите это сообщение, значит авто обновление скрипта работает, ура!</div>
            <div class="mp-agreement-actions">
                <span class="mp-agreement-status">Это уведомление показывается один раз после установки каждого обновления.</span>
                <button type="button" class="mp-tools-btn green" id="mp-update-welcome-ok">Отлично!</button>
            </div>`;
        showScriptModal('mp-update-welcome-modal');
        const okBtn = modal.querySelector('#mp-update-welcome-ok');
        if (okBtn) okBtn.onclick = () => { modal.style.display = 'none'; };
    }

    function ensureFooterInfo() {
        const footer = document.querySelector('footer');
        if (!footer) return;
        let box = document.getElementById('mp-footer-extra');
        if (!box) {
            box = document.createElement('div');
            box.id = 'mp-footer-extra';
            box.className = 'mp-footer-extra';
            footer.appendChild(box);
        }
        if (box.dataset.mpBuilt === '1') return;
        box.dataset.mpBuilt = '1';
        box.innerHTML = `
            <div class="mp-footer-version">MultipointColor · версия ${escHtml(SCRIPT_VERSION)}</div>
            <div class="mp-footer-links">Жалобы и предложения: почта <a href="mailto:${escHtml(AUTHOR_EMAIL)}">${escHtml(AUTHOR_EMAIL)}</a> · <a href="${escHtml(AUTHOR_VK_URL)}" target="_blank" rel="noopener noreferrer">ВКонтакте</a></div>
            <div class="mp-footer-donate">Поддержать автора: Озон Банк, номер <b>${escHtml(AUTHOR_OZON_PHONE)}</b></div>
            <div class="mp-footer-disclaimer">Автор не несёт ответственности за возможные последствия использования скрипта. Используйте осторожно: код и тексты подготовлены с помощью нейросети и могут содержать ошибки. <button type="button" class="mp-footer-agreement-link" id="mp-footer-agreement-open">Пользовательское соглашение</button>.</div>`;
        const link = box.querySelector('#mp-footer-agreement-open');
        if (link) {
            link.onclick = (e) => {
                e.preventDefault();
                openAgreementModal({ blocking: false });
            };
        }
    }

    let scriptNoticesInitialized = false;

    function initScriptNotices() {
        if (scriptNoticesInitialized) return;
        scriptNoticesInitialized = true;
        ensureNoticeModals();
        ensureFooterInfo();
        waitForElement('footer', ensureFooterInfo, 20, 300);
        if (!isAgreementAccepted()) {
            openAgreementModal({ blocking: true });
        } else {
            setTimeout(maybeShowUpdateWelcome, 220);
        }
    }

    // ============================================================
    // 16. ЗАПУСК
    // ============================================================

    function waitForElement(selector, callback, tries, interval) {
        let left = typeof tries === 'number' ? tries : 30;
        const step = typeof interval === 'number' ? interval : 300;
        const tick = () => {
            if (document.querySelector(selector)) {
                callback();
                return;
            }
            if (--left <= 0) return;
            setTimeout(tick, step);
        };
        tick();
    }

    function startRouter() {
        if (isLoginPage()) return;

        ensureStyles();
        applyUiPreferences(getUiPrefs());
        ensureDesignSwitch();

        // Старый дизайн: оставляем сайт как есть, только кнопка возврата
        if (isOldDesign()) return;

        if (document.body) document.body.classList.add('mp-custom-chrome');
        ensureThemeUI();
        installNetworkHooks();
        initSiteChrome();

        if (moduleSettings.history) initBaseModule();
        else ensureBaseUI();

        initMainScreenTools();
        // Необязательные модули запускаем после первых кадров: интерфейс
        // появляется быстрее, а снег и синхронизация не задерживают старт.
        setTimeout(() => { try { initNewYearMode(); } catch (e) { console.error('[MP] Новый год', e); } }, 260);
        autoOpenShipmentSupplier();
        initIssuanceListUI();
        initInventoryUI();
        initViewedMarketplaceUI();
        initCartUI();
        setTimeout(() => { try { initYandexSync(); } catch (e) { console.error('[MP] Яндекс Диск', e); } }, 420);

        if (isOrderPage()) {
            waitForElement('#button-submit, #button-execute', () => initOrderPanelModule(), 40, 300);
        }

        const mode = getAcceptanceMode();
        if (mode) initAcceptanceModule(mode);
    }

    // Запускаемся после появления оболочки кабинета. Пока она не готова,
    // непрозрачный загрузочный экран скрывает старый интерфейс сайта.
    let appStarted = false;
    let bootAttempts = 0;
    let appStartFinishedAt = 0;

    function hasAppShell() {
        return !!(document.querySelector('#content') || document.querySelector('.box-category'));
    }

    function runAppStart() {
        if (appStarted) return;
        appStarted = true;
        try {
            startRouter();
        } catch (err) {
            console.error('[MultipointColor] Ошибка запуска:', err);
        }
        appStartFinishedAt = Date.now();
        // В фоновой вкладке requestAnimationFrame может не сработать — таймер
        // гарантированно снимает загрузочный экран после построения темы.
        setTimeout(() => hideBootScreen(), 60);
        requestAnimationFrame(() => requestAnimationFrame(() => hideBootScreen()));
        setTimeout(() => {
            try { initScriptNotices(); } catch (e) { console.error('[MP] Соглашение/уведомление', e); }
        }, 550);
    }

    function waitForAppAndStart() {
        if (appStarted) return;
        if (isLoginPage() && !hasAppShell()) {
            appStarted = true;
            hideBootScreen();
            return;
        }
        if (hasAppShell()) {
            runAppStart();
            return;
        }
        if (++bootAttempts >= 240) {
            runAppStart();
            return;
        }
        setTimeout(waitForAppAndStart, 35);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', waitForAppAndStart, { once: true });
    } else {
        waitForAppAndStart();
    }
})();
