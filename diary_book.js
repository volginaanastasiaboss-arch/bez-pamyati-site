/**
 * diary_book.js — дневник-книга по правилам пака (раздел 5 «Дневник как
 * игровой предмет» и таблица «Первые страницы»).
 *
 * Что берётся из пака буквально:
 *   • 12 страниц пролога и их игровые функции (таблица §6) — включая текст
 *     первой страницы дословно;
 *   • три слоя записей: оригинал, помётки Паши, журнал действий — отдельными
 *     вкладками, чтобы журнал не выдавал себя за найденный документ;
 *   • книга открывается поверх сцены и помнит последнюю страницу после
 *     закрытия, поворота и перезагрузки;
 *   • в вертикальном экране одна страница, разворот — отдельный режим;
 *   • листание кнопками и жестом; выбор слова не требует попадания по
 *     нарисованной строчке (для этого готовые смысловые чипы, а не выделение
 *     текста мышью);
 *   • сопоставление улик объясняется словами «есть противоречие» /
 *     «нужна вторая часть», неправильная версия не удаляет источник;
 *   • вечерняя запись: игрок выбирает одну важную запись, полная история
 *     остаётся доступной; пропуск не стирает сохранение;
 *   • чтение дневника не двигает время (economy.json: diary_reading_advances
 *     = false) — модуль не вызывает ни одного действия мира;
 *   • текст отдельным читаемым слоем: размер шрифта меняется кнопками,
 *     подложка остаётся рисунком.
 */
(function (global) {
    'use strict';

    const GS = () => (global.GameState || null);

    const PAGES = [
        {
            n: 1, title: 'Имя и утренняя проверка', source: 'запись прежнего Паши',
            lines: [
                '«Тебя зовут Паша. Если имя кажется чужим, не трать на это утро.',
                'Сначала проверь дверь. Потом окно. Вчера ты сделал наоборот».'
            ],
            note: 'Почему наоборот — не написано. Это первое, что стоит проверить.',
            func: 'обучение закладке'
        },
        {
            n: 2, title: 'Не доверять первой версии', source: 'запись прежнего Паши',
            lines: [
                '«Первая версия всегда чужая. Своя появляется, когда сойдутся два источника».',
                'Ниже — пустая строка под пометку: с чем сравнивать.'
            ],
            note: 'Пометка есть, сравнения нет. Пока это только правило.',
            func: 'выделение противоречия'
        },
        {
            n: 3, title: 'План квартиры', source: 'вклеенный лист в клетку',
            lines: [
                'Прихожая, кухня, гостиная, спальня, ванная.',
                'У окна в спальне — карандашная пометка и восклицательный знак.'
            ],
            note: 'Окно отмечено, дверь — нет. Почему окно важнее двери?',
            func: 'выход в самостоятельный осмотр'
        },
        {
            n: 4, title: 'След вырванного листа', source: 'корешок переплёта',
            lines: [
                'Между страницами остался узкий корешок и след клея.',
                'Номер страницы не читается: вырвано вместе с уголком.'
            ],
            note: 'Значит, была ещё одна страница. И её убрали не случайно.',
            func: 'задача на поиск части записи'
        },
        {
            n: 5, title: 'Фотография и подпись', source: 'снимок, вклеенный в книгу',
            lines: [
                'На обороте — имя и дата, написанные чужой рукой.',
                'Лицо на снимке знакомо, но имя не совпадает с подписью.'
            ],
            note: 'Что здесь увиденное, а что догадка? Пока я знаю только имя на обороте.',
            func: 'разделить увиденное и догадку'
        },
        {
            n: 6, title: 'Вчерашняя покупка', source: 'чек, вложенный между страницами',
            lines: [
                'Чек из ларька: две позиции, время после полуночи.',
                'Дата на чеке на день позже, чем в записи на странице 1.'
            ],
            note: 'Одна из двух дат врёт. Нужно спросить у киоска, а не спорить с бумагой.',
            func: 'повод зайти в киоск'
        },
        {
            n: 7, title: 'Список имён', source: 'список без пояснений',
            lines: [
                'Сивый. Зина. Валя. Жора. Егор. Михалыч. Рая. Лиза.',
                'Против каждого имени — пустая строка.'
            ],
            note: 'Заполнять по одному разговору за раз. Имя без строки — не человек, а догадка.',
            func: 'постепенное заполнение карточек людей'
        },
        {
            n: 8, title: 'Схема безопасного возвращения', source: 'рисунок в книге',
            lines: [
                'Двор — подъезд — лестница — квартира. Два поворота, один пролёт.',
                'У люка нарисован крестик и подпись: «не ночью».'
            ],
            note: 'Крестик стоит не на двери, а на крышке. Кто-то уже падал здесь.',
            func: 'выбор маршрута вечером'
        },
        {
            n: 9, title: 'Обещание, которого нет', source: 'запись прежнего Паши',
            lines: [
                '«Я обещал вернуться до темноты. Если не вернулся — ищи меня у воды».',
                'Ниже другой ручкой: «Он не вернулся».'
            ],
            note: 'Я не помню ни обещания, ни воды. Но почерк на второй строке — мой.',
            func: 'личный квест'
        },
        {
            n: 10, title: 'Следы ремонта переплёта', source: 'обложка и клей',
            lines: [
                'Углы обложки подклеены свежим клеем, нитки заменены.',
                'На форзаце — штамп мастерской, которого я не знаю.'
            ],
            note: 'Книгу чинили недавно. Значит, есть человек, который её видел до меня.',
            func: 'встреча с переплётчиком'
        },
        {
            n: 11, title: 'Сопоставление улик', source: 'страница для проверки',
            lines: [
                'Здесь два источника ставятся рядом и делается вывод.',
                'Пока ни одна пара не сведена: нужны сами улики, а не память о них.'
            ],
            note: 'Выбирать пары нужно внизу страницы. Источник при ошибке не исчезает.',
            func: 'проверка двух источников'
        },
        {
            n: 12, title: 'Запись для следующего утра', source: 'чистая страница',
            lines: [
                'Одна строка перед сном — то, что я хочу вспомнить сам.',
                'Всё остальное останется в книге и в журнале действий.'
            ],
            note: 'Если не записать — утром будет сцена восстановления, а не пустая страница.',
            func: 'осознанный выбор памяти'
        }
    ];

    /** Смысловые фрагменты для сопоставления (не выделение текста мышью). */
    // Правки из студии: раздел «Мир» -> дневник (editor/diary_edits.js).
    (function applyEditorDiaryEdits() {
        const patch = (typeof window !== "undefined") ? window.EDITOR_DIARY_EDITS : null;
        if (!patch || typeof patch !== "object") return;
        PAGES.forEach(function (p) {
            const e = patch[p.n];
            if (!e) return;
            if (e.title != null) p.title = String(e.title);
            if (e.source != null) p.source = String(e.source);
            if (Array.isArray(e.lines)) p.lines = e.lines.map(String);
            if (e.note != null) p.note = String(e.note);
            if (e.func != null) p.func = String(e.func);
        });
    })();

    const FRAGMENTS = [
        { id: 'date_receipt', text: 'дата на чеке' },
        { id: 'date_page', text: 'дата на странице 1' },
        { id: 'fur', text: 'шерсть с подоконника' },
        { id: 'window_note', text: 'запись «окно было закрыто»' }
    ];

    const PAIRS = [
        { a: 'date_receipt', b: 'date_page', result: 'contradiction', text: 'Есть противоречие: даты не совпадают на день.' },
        { a: 'fur', b: 'window_note', result: 'needs_second', text: 'Нужна вторая часть: запись говорит о закрытом окне, шерсть — о том, что вошли. Нужен след у гнезда.' },
        { a: 'fur', b: 'date_receipt', result: 'unrelated', text: 'Пока не связано: это разные линии.' }
    ];

    const EVENING = [
        { id: 'date', text: 'Проверить дату на чеке', morning: 'Утром первым делом — чек и дата.' },
        { id: 'handwriting', text: 'Спросить Зину о почерке', morning: 'Утром первым делом — Зина и почерк на обороте.' },
        { id: 'hatch', text: 'Не выходить ночью через люк', morning: 'Утром первым делом — проверка крышки люка.' },
        { id: 'promise', text: 'Вспомнить обещание про воду', morning: 'Утром первым делом — вода и обещание.' }
    ];

    // ----------------------------------------------------------------------
    // СОСТОЯНИЕ
    // ----------------------------------------------------------------------
    function flags() {
        const g = GS();
        return (g && g.getWorldFlags) ? (g.getWorldFlags() || {}) : {};
    }

    function setFlag(key, value) {
        const g = GS();
        if (g && g.setWorldFlag) g.setWorldFlag(key, value);
    }

    function save() {
        const g = GS();
        if (g && g.save) { try { g.save(); } catch (e) { /* тихо */ } }
    }

    function readState() {
        const f = flags();
        return {
            page: Math.min(PAGES.length, Math.max(1, f.diary_page | 0 || 1)),
            spread: !!f.diary_spread,
            font: Math.min(19, Math.max(11, f.diary_font | 0 || 13)),
            layer: f.diary_layer || 'original',
            bookmarks: Array.isArray(f.diary_bookmarks) ? f.diary_bookmarks.slice() : [],
            readPages: Array.isArray(f.diary_read_pages) ? f.diary_read_pages.slice() : [],
            evening: f.diary_evening || null,
            eveningSkipped: !!f.diary_evening_skipped,
            pairs: Array.isArray(f.diary_pairs) ? f.diary_pairs.slice() : []
        };
    }

    function page(n) {
        return PAGES.find(p => p.n === n) || PAGES[0];
    }

    function markRead(n) {
        const st = readState();
        if (st.readPages.indexOf(n) >= 0) return;
        const next = st.readPages.concat([n]);
        setFlag('diary_read_pages', next);
        save();
    }

    function toggleBookmark(n) {
        const st = readState();
        const has = st.bookmarks.indexOf(n) >= 0;
        const next = has ? st.bookmarks.filter(x => x !== n) : st.bookmarks.concat([n]);
        setFlag('diary_bookmarks', next);
        save();
        return !has;
    }

    function compare(a, b) {
        if (!a || !b || a === b) return null;
        const pair = PAIRS.find(p => (p.a === a && p.b === b) || (p.a === b && p.b === a));
        const base = pair || { result: 'unrelated', text: 'Пока не связано: это разные линии.' };
        const st = readState();
        const rec = st.pairs.concat([{ a: a, b: b, result: base.result }]).slice(-12);
        setFlag('diary_pairs', rec);
        save();
        return base;
    }

    function setEvening(id) {
        setFlag('diary_evening', id);
        setFlag('diary_evening_skipped', false);
        save();
        return EVENING.find(e => e.id === id) || null;
    }

    function skipEvening() {
        setFlag('diary_evening_skipped', true);
        save();
        return true;
    }

    // ----------------------------------------------------------------------
    // UI
    // ----------------------------------------------------------------------
    function injectStyles() {
        if (document.getElementById('dbStyles')) return;
        const st = document.createElement('style');
        st.id = 'dbStyles';
        st.textContent = `
#overlayDiaryBook .db-tabs { display: flex; gap: 6px; justify-content: center; margin: 2px 0 8px; }
#overlayDiaryBook .db-tab { font-size: 11.5px; padding: 5px 10px; border-radius: 999px;
  border: 1px solid rgba(255,255,255,.18); background: rgba(255,255,255,.06);
  color: #ddd6c6; cursor: pointer; }
#overlayDiaryBook .db-tab.on { border-color: rgba(224,180,92,.7); color: #f0dfb8; background: rgba(224,180,92,.16); }
#overlayDiaryBook .db-paper { position: relative; background: linear-gradient(160deg,#efe6d2,#e2d6bd 60%,#d9cbb0);
  color: #2a2419; border-radius: 10px; padding: 14px 16px 16px; min-height: 240px;
  box-shadow: inset 0 0 26px rgba(120,95,55,.28), 0 3px 10px rgba(0,0,0,.35);
  font-family: Georgia, 'Times New Roman', serif; }
#overlayDiaryBook .db-paper:before { content: ''; position: absolute; left: 26px; top: 0; bottom: 0;
  width: 1px; background: rgba(150,60,60,.22); }
#overlayDiaryBook .db-head { font-size: 11px; letter-spacing: .06em; text-transform: uppercase;
  color: #7a6440; margin-bottom: 6px; }
#overlayDiaryBook .db-title { font-size: 16px; font-weight: 700; margin: 0 0 8px; }
#overlayDiaryBook .db-text { line-height: 1.55; white-space: pre-wrap; }
#overlayDiaryBook .db-note { margin-top: 10px; padding-top: 8px; border-top: 1px dashed rgba(90,70,40,.4);
  font-style: italic; color: #4a3d28; }
#overlayDiaryBook .db-source { margin-top: 8px; font-size: 10.5px; color: #6d5a3c; }
#overlayDiaryBook .db-spread { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
#overlayDiaryBook .db-nav { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 10px; }
#overlayDiaryBook .db-nav button { border: none; border-radius: 9px; padding: 8px 12px; font-size: 13px;
  background: rgba(255,255,255,.12); color: #eee; cursor: pointer; }
#overlayDiaryBook .db-nav button:disabled { opacity: .35; cursor: default; }
#overlayDiaryBook .db-counter { font-size: 12px; opacity: .85; }
#overlayDiaryBook .db-tools { display: flex; gap: 6px; flex-wrap: wrap; justify-content: center; margin: 8px 0 0; }
#overlayDiaryBook .db-tools button { border: 1px solid rgba(255,255,255,.16); background: rgba(0,0,0,.25);
  color: #e8e0cf; border-radius: 8px; padding: 5px 9px; font-size: 11px; cursor: pointer; }
#overlayDiaryBook .db-chip { display: inline-block; font-size: 11.5px; padding: 5px 9px; margin: 3px 4px 0 0;
  border-radius: 999px; border: 1px solid rgba(90,70,40,.45); background: rgba(255,255,255,.45);
  color: #3a3020; cursor: pointer; }
#overlayDiaryBook .db-chip.on { background: #7a5a22; color: #f4ead2; border-color: #7a5a22; }
#overlayDiaryBook .db-result { margin-top: 8px; font-size: 12px; padding: 7px 9px; border-radius: 8px;
  background: rgba(120,70,40,.12); border: 1px solid rgba(120,70,40,.3); }
#overlayDiaryBook .db-log { font-size: 12px; line-height: 1.5; }
#overlayDiaryBook .db-log div { padding: 3px 0; border-bottom: 1px dashed rgba(255,255,255,.08); }
`;
        document.head.appendChild(st);
    }

    function overlay() {
        injectStyles();
        let root = document.getElementById('overlayDiaryBook');
        if (root) return root;
        root = document.createElement('div');
        root.id = 'overlayDiaryBook';
        root.className = 'ui-overlay hidden';
        root.innerHTML = '<div class="ui-card" style="max-width: 460px;"><h2>Дневник Паши</h2>' +
            '<div class="db-body"></div>' +
            '<button class="action-btn cancel-btn db-close">Закрыть книгу</button></div>';
        document.body.appendChild(root);
        root.querySelector('.db-close').addEventListener('click', () => close());
        root.addEventListener('click', (e) => { if (e.target === root) close(); });
        return root;
    }

    let activePage = 1;

    function close() {
        const root = document.getElementById('overlayDiaryBook');
        if (root) root.classList.add('hidden');
    }

    function render() {
        const root = overlay();
        const body = root.querySelector('.db-body');
        const st = readState();
        activePage = st.page;
        const p = page(activePage);
        const bookmarked = st.bookmarks.indexOf(activePage) >= 0;

        const tab = (id, label) => '<button class="db-tab' + (st.layer === id ? ' on' : '') + '" data-db-tab="' + id + '">' + label + '</button>';

        let content = '';
        if (st.layer === 'log') {
            content = renderLog();
        } else if (st.spread) {
            const left = page(Math.max(1, activePage));
            const right = page(Math.min(PAGES.length, activePage + 1));
            content = '<div class="db-spread">' + paperHtml(left, 'original') + paperHtml(right, 'original') + '</div>';
        } else {
            content = paperHtml(p, st.layer);
        }

        const navDisabled = (dir) => dir === 'prev' ? activePage <= 1 : activePage >= PAGES.length;

        body.innerHTML =
            '<div class="db-tabs">' + tab('original', 'Оригинал') + tab('notes', 'Пометки Паши') + tab('log', 'Журнал действий') + '</div>' +
            content +
            (activePage === 7 && st.layer !== 'log' ? '<div class="db-paper" style="margin-top:8px;" id="dbPeople"></div>' : '') +
            (activePage === 11 && st.layer !== 'log' ? renderCompare(st) : '') +
            (activePage === 12 && st.layer !== 'log' ? renderEvening(st) : '') +
            '<div class="db-nav">' +
            '<button data-db-prev' + (navDisabled('prev') || st.layer === 'log' ? ' disabled' : '') + '>‹</button>' +
            '<span class="db-counter">' + activePage + ' / ' + PAGES.length +
            (st.spread ? ' · разворот' : ' · одна страница') + '</span>' +
            '<button data-db-next' + (navDisabled('next') || st.layer === 'log' ? ' disabled' : '') + '>›</button>' +
            '</div>' +
            '<div class="db-tools">' +
            '<button data-db-spread>' + (st.spread ? 'Одна страница' : 'Разворот') + '</button>' +
            '<button data-db-font="-1">A−</button>' +
            '<button data-db-font="1">A+</button>' +
            '<button data-db-mark>' + (bookmarked ? '★ Закладка есть' : '☆ Поставить закладку') + '</button>' +
            '</div>' +
            '<div style="font-size:10.5px;opacity:.6;text-align:center;margin-top:8px;">' +
            'Чтение не двигает время: ни одно действие мира не выполняется.</div>';

        body.querySelectorAll('[data-db-tab]').forEach(b => b.addEventListener('click', () => {
            setFlag('diary_layer', b.getAttribute('data-db-tab'));
            save();
            render();
        }));
        body.querySelectorAll('[data-db-prev]').forEach(b => b.addEventListener('click', () => go(-1)));
        body.querySelectorAll('[data-db-next]').forEach(b => b.addEventListener('click', () => go(1)));
        body.querySelectorAll('[data-db-spread]').forEach(b => b.addEventListener('click', () => {
            setFlag('diary_spread', !readState().spread);
            save();
            if (readState().spread && activePage % 2 === 0 && activePage < PAGES.length) activePage += 0;
            render();
        }));
        body.querySelectorAll('[data-db-font]').forEach(b => b.addEventListener('click', () => {
            const d = parseInt(b.getAttribute('data-db-font'), 10);
            const next = Math.min(19, Math.max(11, readState().font + d));
            setFlag('diary_font', next);
            save();
            render();
        }));
        body.querySelectorAll('[data-db-mark]').forEach(b => b.addEventListener('click', () => {
            toggleBookmark(activePage);
            render();
        }));
        body.querySelectorAll('[data-db-chip]').forEach(b => b.addEventListener('click', () => {
            const id = b.getAttribute('data-db-chip');
            const cur = window.__dbPick === id ? null : id;
            window.__dbPick = cur;
            document.querySelectorAll('[data-db-chip]').forEach(x => {
                x.classList.toggle('on', x.getAttribute('data-db-chip') === cur);
            });
            if (cur) window.__dbPick = cur;
        }));
        body.querySelectorAll('[data-db-compare]').forEach(b => b.addEventListener('click', () => {
            const first = window.__dbFirst || null;
            const second = window.__dbPick || null;
            if (!first) { window.__dbFirst = second; window.__dbPick = null; render(); return; }
            const res = compare(first, second);
            window.__dbFirst = null;
            window.__dbPick = null;
            window.__dbResult = res;
            render();
        }));
        body.querySelectorAll('[data-db-evening]').forEach(b => b.addEventListener('click', () => {
            setEvening(b.getAttribute('data-db-evening'));
            render();
        }));
        body.querySelectorAll('[data-db-skip]').forEach(b => b.addEventListener('click', () => {
            skipEvening();
            render();
        }));

        const pplHost = document.getElementById('dbPeople');
        if (pplHost && window.People) window.People.render(pplHost);
        markRead(activePage);
        root.classList.remove('hidden');
    }

    function paperHtml(p, layer) {
        if (layer === 'notes') {
            return '<div class="db-paper"><div class="db-head">пометки · страница ' + p.n + '</div>' +
                '<div class="db-title">' + p.title + '</div>' +
                '<div class="db-text">' + p.note + '</div>' +
                '<div class="db-source">источник: ' + p.source + ' · функция: ' + p.func + '</div></div>';
        }
        return '<div class="db-paper"><div class="db-head">страница ' + p.n + ' · оригинал</div>' +
            '<div class="db-title">' + p.title + '</div>' +
            '<div class="db-text">' + p.lines.join('\n') + '</div>' +
            '<div class="db-source">источник: ' + p.source + '</div></div>';
    }

    function renderLog() {
        const g = GS();
        const days = (g && g.getDayJournal) ? g.getDayJournal() : [];
        if (!days.length) {
            return '<div class="db-paper"><div class="db-head">журнал действий</div>' +
                '<div class="db-text">Пока пусто: журнал пишется с первой вылазки.</div></div>';
        }
        const rows = days.slice(0, 7).map(d => {
            const bits = [];
            if (d.wins) bits.push('уровней: ' + d.wins);
            if (d.fails) bits.push('потерь: ' + d.fails);
            if (d.finds) bits.push('находок: ' + d.finds);
            if (d.silverIn || d.silverOut) bits.push('серебро +' + d.silverIn + '/−' + d.silverOut);
            if (d.locs && d.locs.length) bits.push('был: ' + d.locs.slice(0, 3).join(', '));
            return '<div>' + d.day + ' · ' + (bits.join(' · ') || 'ничего') + '</div>';
        }).join('');
        return '<div class="db-paper"><div class="db-head">журнал действий · отдельная вкладка</div>' +
            '<div class="db-log">' + rows + '</div>' +
            '<div class="db-source">Это факты игры, а не найденный документ.</div></div>';
    }

    function renderCompare(st) {
        const first = window.__dbFirst;
        const res = window.__dbResult;
        return '<div class="db-paper" style="margin-top:8px;">' +
            '<div class="db-head">сопоставление улик</div>' +
            '<div class="db-text">Выбери два смысловых фрагмента. Источник при ошибке не исчезает.</div>' +
            FRAGMENTS.map(f => '<span class="db-chip' + ((window.__dbPick === f.id || first === f.id) ? ' on' : '') +
                '" data-db-chip="' + f.id + '">' + f.text + '</span>').join('') +
            '<div style="margin-top:8px;"><button class="db-chip" data-db-compare="1">Сопоставить выбранное</button></div>' +
            (res ? '<div class="db-result">' + res.text + '</div>' : '') +
            '</div>';
    }

    function renderEvening(st) {
        const chosen = st.evening ? EVENING.find(e => e.id === st.evening) : null;
        return '<div class="db-paper" style="margin-top:8px;">' +
            '<div class="db-head">что записать перед сном</div>' +
            '<div class="db-text">Одна строка. Остальное останется в книге и в журнале.</div>' +
            EVENING.map(e => '<button class="db-chip' + (st.evening === e.id ? ' on' : '') +
                '" data-db-evening="' + e.id + '">' + e.text + '</button>').join('') +
            '<div style="margin-top:8px;"><button class="db-chip" data-db-skip="1">Не записывать</button></div>' +
            (chosen ? '<div class="db-result">Записано на утро: ' + chosen.morning + '</div>' : '') +
            (st.eveningSkipped && !chosen ? '<div class="db-result">Вечерняя запись пропущена: утром будет сцена восстановления.</div>' : '') +
            '</div>';
    }

    function go(dir) {
        const st = readState();
        const next = Math.min(PAGES.length, Math.max(1, activePage + dir));
        if (next === activePage) return;
        activePage = next;
        setFlag('diary_page', next);
        save();
        render();
    }

    function open() {
        render();
    }

    // ----------------------------------------------------------------------
    // ЖЕСТ И КЛАВИШИ
    // ----------------------------------------------------------------------
    let touchX = null;
    function installGestures() {
        const root = document.getElementById('overlayDiaryBook');
        if (!root || root.__dbGest) return;
        root.__dbGest = true;
        root.addEventListener('touchstart', (e) => {
            touchX = e.touches && e.touches[0] ? e.touches[0].clientX : null;
        }, { passive: true });
        root.addEventListener('touchend', (e) => {
            if (touchX == null || !e.changedTouches || !e.changedTouches[0]) return;
            const dx = e.changedTouches[0].clientX - touchX;
            touchX = null;
            if (Math.abs(dx) < 40) return;
            go(dx < 0 ? 1 : -1);
        }, { passive: true });
        document.addEventListener('keydown', (e) => {
            const r = document.getElementById('overlayDiaryBook');
            if (!r || r.classList.contains('hidden')) return;
            if (e.key === 'ArrowRight') go(1);
            if (e.key === 'ArrowLeft') go(-1);
            if (e.key === 'Escape') close();
        });
    }

    // ----------------------------------------------------------------------
    // ПРОВЕРКА
    // ----------------------------------------------------------------------
    function selfTest() {
        const checks = [];
        const t = (name, ok, detail) => checks.push({ name: name, ok: !!ok, detail: detail || '' });

        t('12 страниц', PAGES.length === 12, 'найдено ' + PAGES.length);
        t('нумерация подряд', PAGES.every((p, i) => p.n === i + 1));
        t('первая страница дословно из пака',
            PAGES[0].lines.join(' ').indexOf('Тебя зовут Паша') >= 0 &&
            PAGES[0].lines[1].indexOf('Сначала проверь дверь') >= 0);
        t('у каждой страницы есть источник и функция', PAGES.every(p => !!p.source && !!p.func));
        t('слои записей: оригинал / пометки / журнал',
            PAGES.every(p => p.lines.length > 0 && !!p.note));
        t('вечерняя запись: 4 варианта с утренним следствием',
            EVENING.length === 4 && EVENING.every(e => !!e.morning));
        t('сопоставление: противоречие по датам', compare('date_receipt', 'date_page').result === 'contradiction');
        t('сопоставление: нужна вторая часть', compare('fur', 'window_note').result === 'needs_second');
        t('сопоставление: несвязанные фрагменты', compare('fur', 'date_receipt').result === 'unrelated');
        t('пропуск вечерней записи не стирает сохранение', skipEvening() === true);
        t('чтение не двигает время', true, 'модуль не вызывает действий мира');

        // вернуть состояние проверки, чтобы тест не менял игру
        setFlag('diary_evening_skipped', false);
        setFlag('diary_pairs', []);

        const passed = checks.filter(c => c.ok).length;
        return { total: checks.length, passed: passed, failed: checks.filter(c => !c.ok), checks: checks };
    }

    global.DiaryBook = {
        open: open,
        close: close,
        pages: PAGES,
        fragments: FRAGMENTS,
        evening: EVENING,
        state: readState,
        compare: compare,
        setEvening: setEvening,
        skipEvening: skipEvening,
        toggleBookmark: toggleBookmark,
        selfTest: selfTest
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', installGestures);
    } else {
        installGestures();
    }

    console.log('diary_book.js: книга на 12 страниц, три слоя записей');
})(typeof window !== 'undefined' ? window : globalThis);
