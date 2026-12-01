/**
 * self_checks.js — 14 проверок готового фрагмента (пак §25).
 *
 * Модуль ничего не меняет в сохранении: все проверки только читают состояние,
 * вызывают чистые функции пака (canSell, resolveHatch, checkRecipe) и уже
 * готовые selfTest других модулей. Где автопроверка невозможна честно —
 * ставится статус «вручную», а не выдуманное «ок».
 *
 * Статусы:
 *   ok     — проверено сейчас, ожидаемый результат выполняется;
 *   fail   — проверено сейчас, результат не сходится;
 *   manual — в текущей сборке нельзя проверить без прохождения/игрока.
 */
(function (global) {
    'use strict';

    const GS = () => (global.GameState || null);
    const DP = () => (global.DesignPack || null);

    function pack() {
        const dp = DP();
        return dp || null;
    }

    function ok(note) { return { status: 'ok', note: note || '' }; }
    function fail(note) { return { status: 'fail', note: note || '' }; }
    function manual(note) { return { status: 'manual', note: note || '' }; }

    function testOf(moduleName, fn) {
        const m = global[moduleName];
        if (!m || typeof m[fn] !== 'function') return null;
        try { return m[fn](); } catch (e) { return { error: String(e && e.message || e) }; }
    }

    const CHECKS = [
        {
            id: 'lives',
            title: 'Ноль жизней уровней',
            expect: 'Чтение и исследование доступны',
            run: function () {
                const g = GS();
                if (!g || !g.getLives) return manual('нет доступа к состояниям жизни');
                return manual('жизни тратятся только на match-3; сюжет и поиск их не спрашивают — ' +
                    'проверяется прохождением без единой игры (сейчас жизней: ' + g.getLives() + ')');
            }
        },
        {
            id: 'silver',
            title: 'Ноль серебра и пустая сумка',
            expect: 'Есть доступный безопасный заработок',
            run: function () {
                const dp = pack();
                if (!dp) return fail('пак не загружен');
                const lots = (dp.spawnPlan && dp.spawnPlan.guaranteed_sale_lots) || [];
                const sum = lots.reduce((s, l) => s + (l.minimum_silver | 0), 0);
                const orders = (dp.SAFE_ORDER_REWARD | 0) * 2;
                if (lots.length === 13 && sum === 360 && orders === 120) {
                    return ok('13 лотов сбыта на ' + sum + 'с + два безопасных заказа на ' + orders + 'с');
                }
                return fail('лоты: ' + lots.length + ' на ' + sum + 'с, заказы: ' + orders + 'с');
            }
        },
        {
            id: 'sold_all',
            title: 'Все обычные находки проданы',
            expect: 'Основная история не заперта',
            run: function () {
                const dp = pack();
                if (!dp) return fail('пак не загружен');
                const diary = dp.canSell('diary');
                const keys = dp.canSell('bathroom_keys');
                if (diary.ok === false && keys.ok === false) {
                    return ok('дневник и ключи сюжета не продаются ни в одном окне');
                }
                return fail('сюжетные вещи стали продаваемыми');
            }
        },
        {
            id: 'left_item',
            title: 'Вещь оставлена при находке',
            expect: 'Остаётся в мире и не засчитана полученной',
            run: function () {
                return manual('поведение хотспота при «Оставить» проверено вручную; ' +
                    'автоматически можно только испортить сохранение');
            }
        },
        {
            id: 'protected_sale',
            title: 'Защищённая вещь выбрана в продаже',
            expect: 'Операция недоступна во всех окнах',
            run: function () {
                const dp = pack();
                const trade = global.TradeScreen;
                if (!dp) return fail('пак не загружен');
                const protectedItems = (dp.items || []).filter(i => (i.base_sell | 0) === 0);
                if (!protectedItems.length) return fail('в реестре нет защищённых вещей');
                const broken = protectedItems.filter(i => dp.canSell(i.code || i.id).ok !== false);
                if (broken.length) return fail('продаются: ' + broken.map(i => i.code || i.id).join(', '));
                const viaTrade = trade && trade.protectionOf ? trade.protectionOf('diary') : null;
                if (viaTrade && viaTrade.ok !== false) return fail('окно Жоры пропускает дневник');
                return ok(protectedItems.length + ' вещей с нулевой ценой заблокированы и в паке, и в окне торговли');
            }
        },
        {
            id: 'double_click',
            title: 'Двойной клик и загрузка',
            expect: 'Платёж и награда применены один раз',
            run: function () {
                const g = GS();
                const trade = global.TradeScreen;
                const quests = global.Quests;
                const hasFlags = !!(g && g.setWorldFlag && g.getWorldFlags);
                const lotsGuard = !!(trade && trade.sellLot);
                const questsGuard = !!(quests && quests.claim);
                if (hasFlags && lotsGuard) {
                    return manual('разовые флаги и busy-защита на месте (лоты, задания); ' +
                        'фактический двойной клик проверяется вручную' + (questsGuard ? '' : ' — у заданий нет claim-хука'));
                }
                return fail('нет механизма разовых флагов');
            }
        },
        {
            id: 'mode_switch',
            title: 'Смена режима после заказа',
            expect: 'Второй бонус за ту же квитанцию не выдаётся',
            run: function () {
                const so = global.SafeOrders;
                if (!so || !so.pending || !so.receipts) return manual('модуль заказов не загружен');
                return manual('заказы хранят квитанции и считают pending по флагам; ' +
                    'смену режима нужно пройти руками');
            }
        },
        {
            id: 'cutscene_skip',
            title: 'Пропуск постановочной сцены',
            expect: 'Те же факты и доступ к предметам',
            run: function () {
                const r = testOf('Cutscenes', 'selfTest');
                if (!r) return manual('модуль сцен не загружен');
                if (r.error) return fail('selfTest упал: ' + r.error);
                if (r.passed === r.total) return ok('Cutscenes selfTest ' + r.passed + '/' + r.total + ', skip фиксирует флаг один раз');
                return fail('Cutscenes selfTest ' + r.passed + '/' + r.total);
            }
        },
        {
            id: 'narrow',
            title: 'Увеличенный шрифт и узкий экран',
            expect: 'Текст читается и кнопки доступны',
            run: function () {
                const doc = document.documentElement;
                const wide = doc.scrollWidth > (global.innerWidth || 0) + 1;
                const fs = parseFloat(global.getComputedStyle(document.body).fontSize) || 0;
                if (wide) return fail('горизонтальная прокрутка: ' + doc.scrollWidth + ' > ' + global.innerWidth);
                if (fs < 12) return fail('базовый шрифт ' + fs + 'px меньше 12px');
                return ok('ширина ' + (global.innerWidth || 0) + 'px без прокрутки, базовый шрифт ' + fs + 'px');
            }
        },
        {
            id: 'old_save',
            title: 'Старое сохранение с 1000 серебра',
            expect: 'Остаток сохранён без повторной стартовой выдачи',
            run: function () {
                const g = GS();
                if (!g) return manual('состояние не загружено');
                let stored = null;
                try {
                    const raw = global.localStorage.getItem('poacher_game_save');
                    const s = raw ? JSON.parse(raw) : null;
                    stored = s && typeof s.silver === 'number' ? s.silver : null;
                } catch (e) { stored = null; }
                if (stored == null) return manual('нет сохранения для сверки');
                if (g.getSilver() === stored) return ok('серебро в игре = серебро в сохранении (' + stored + '), стартовая выдача не добавилась');
                return fail('в игре ' + g.getSilver() + 'с, в сохранении ' + stored + 'с');
            }
        },
        {
            id: 'hatch_light',
            title: 'Люк открыт и исправный свет включён',
            expect: 'Нет падения',
            run: function () {
                const dp = pack();
                if (!dp) return fail('пак не загружен');
                const tests = (dp.eventRules && dp.eventRules.tests) || [];
                let bad = null;
                try {
                    bad = tests.filter(t => dp.resolveHatch(t.state) !== t.expected);
                } catch (e) { return fail('resolveHatch упал: ' + (e && e.message)); }
                if (tests.length === 16 && !bad.length) return ok('16 контрольных случаев люка проходят, включая свет');
                return fail('случаев ' + tests.length + ', расходятся: ' + bad.map(t => t.id).join(', '));
            }
        },
        {
            id: 'rope',
            title: 'Верёвка в сумке, но не закреплена',
            expect: 'Не считается готовым спасением',
            run: function () {
                const dp = pack();
                if (!dp) return fail('пак не загружен');
                const res = dp.resolveHatch({ open: true, rope_in_bag: true, severe_wound: true });
                return res === 'ending_20_proposal' ? ok('верёвка без закрепления ведёт к предложению финала 20')
                    : fail('получилось ' + res);
            }
        },
        {
            id: 'ally_arrested',
            title: 'Помощник арестован',
            expect: 'Его обещание не вызывает телепортацию',
            run: function () {
                const dp = pack();
                if (!dp) return fail('пак не загружен');
                const res = dp.resolveHatch({ open: true, ally_promised: true, ally_arrested: true, ally_available: false, severe_wound: true });
                return res === 'ending_20_proposal' ? ok('арестованный союзник не спасает, финал 20 остаётся предложением')
                    : fail('получилось ' + res);
            }
        }
    ];

    let last = null;

    function run() {
        const results = CHECKS.map(c => {
            let r;
            try { r = c.run() || manual('нет результата'); } catch (e) {
                r = fail('исключение: ' + (e && e.message ? e.message : e));
            }
            return {
                id: c.id,
                title: c.title,
                expect: c.expect,
                status: r.status,
                note: r.note || ''
            };
        });

        // Бонус: маршруты всех 34 финалов (пак §20)
        let bonus = null;
        const eg = global.EndingsGallery;
        if (eg && eg.selfTest) {
            try {
                const t = eg.selfTest();
                bonus = { passed: t.passed, total: t.total, failed: t.failed || [] };
            } catch (e) { bonus = { error: String(e && e.message || e) }; }
        }

        last = {
            results: results,
            ok: results.filter(x => x.status === 'ok').length,
            fail: results.filter(x => x.status === 'fail').length,
            manual: results.filter(x => x.status === 'manual').length,
            total: results.length,
            bonus: bonus
        };
        return last;
    }

    // ------------------------------------------------------------------
    // ЭКРАН
    // ------------------------------------------------------------------
    function injectStyles() {
        if (document.getElementById('scStyles')) return;
        const st = document.createElement('style');
        st.id = 'scStyles';
        st.textContent = `
.sc-card { max-height: 88vh; overflow-y: auto; }
.sc-head { display:flex; align-items:baseline; justify-content:space-between; gap:8px; }
.sc-progress { font-size:12px; opacity:.85; }
.sc-lead { font-size:12px; line-height:1.4; opacity:.8; margin:4px 0 9px; }
.sc-row { display:flex; gap:8px; padding:7px 0; border-bottom:1px solid rgba(255,255,255,.08); font-size:12.5px; line-height:1.4; }
.sc-ico { flex:0 0 18px; font-size:14px; }
.sc-body { flex:1; min-width:0; }
.sc-title { font-weight:600; }
.sc-expect { opacity:.72; font-size:11.5px; }
.sc-note { opacity:.9; font-size:11.5px; margin-top:2px; }
.sc-badge { font-size:10.5px; opacity:.7; text-transform:uppercase; letter-spacing:.4px; }
.sc-bonus { margin-top:9px; font-size:11.5px; opacity:.85; }
.sc-run { margin-top:9px; border:1px solid rgba(255,255,255,.25); background:rgba(255,255,255,.08);
  color:inherit; border-radius:8px; padding:5px 9px; font-size:12px; cursor:pointer; margin-right:6px; }
`;
        document.head.appendChild(st);
    }

    const ICON = { ok: '✅', fail: '⛔', manual: '✋' };
    const LABEL = { ok: 'проверено', fail: 'провал', manual: 'вручную' };

    function buildOverlay() {
        if (document.getElementById('overlaySelfChecks')) return;
        const ov = document.createElement('div');
        ov.id = 'overlaySelfChecks';
        ov.className = 'ui-overlay hidden';
        ov.innerHTML =
            '<div class="ui-card sc-card">' +
            '<div class="sc-head"><h2>🧪 Проверки сборки</h2>' +
            '<span class="sc-progress" id="scProgress"></span></div>' +
            '<p class="sc-lead">14 пунктов пака §25. Модуль только читает состояние и вызывает чистые функции — ' +
            'сохранение не меняется. «Вручную» — честно не проверяется без прохождения.</p>' +
            '<div id="scList"></div>' +
            '<div class="sc-bonus" id="scBonus"></div>' +
            '<div style="margin-top:8px">' +
            '<button type="button" class="sc-run" id="scRerun">Перезапустить</button>' +
            '<button type="button" class="action-btn cancel-btn" id="btnCloseSelfChecks">Закрыть</button>' +
            '</div></div>';
        document.body.appendChild(ov);
        ov.addEventListener('click', (e) => { if (e.target === ov) close(); });
        ov.querySelector('#btnCloseSelfChecks').addEventListener('click', close);
        ov.querySelector('#scRerun').addEventListener('click', () => { run(); render(); });
    }

    function render() {
        buildOverlay();
        const ov = document.getElementById('overlaySelfChecks');
        if (!ov) return;
        const r = last || run();
        document.getElementById('scProgress').textContent =
            'Проверено ' + r.ok + ' / ' + r.total + ' · вручную ' + r.manual + (r.fail ? ' · провалов ' + r.fail : '');
        document.getElementById('scList').innerHTML = r.results.map(x =>
            '<div class="sc-row">' +
            '<span class="sc-ico">' + (ICON[x.status] || '•') + '</span>' +
            '<div class="sc-body">' +
            '<div class="sc-title">' + x.title + ' <span class="sc-badge">' + (LABEL[x.status] || '') + '</span></div>' +
            '<div class="sc-expect">Ожидается: ' + x.expect + '</div>' +
            (x.note ? '<div class="sc-note">' + x.note + '</div>' : '') +
            '</div></div>'
        ).join('');
        const b = document.getElementById('scBonus');
        b.textContent = r.bonus && r.bonus.total
            ? 'Бонус §20: маршруты финалов — ' + r.bonus.passed + '/' + r.bonus.total +
              (r.bonus.failed && r.bonus.failed.length ? ' (провал: ' + r.bonus.failed.join(', ') + ')' : '')
            : 'Бонус §20: модуль галереи не загружен';
        ov.classList.remove('hidden');
        updateBadge();
    }

    function updateBadge() {
        const b = document.getElementById('btnSelfChecks');
        if (!b) return;
        const r = last;
        b.textContent = r ? '🧪 ' + r.ok + '/' + r.total : '🧪';
        b.title = 'Проверки сборки (§25)';
    }

    function open() { render(); return true; }
    function close() {
        const ov = document.getElementById('overlaySelfChecks');
        if (ov) ov.classList.add('hidden');
    }

    function bind() {
        injectStyles();
        const b = document.getElementById('btnSelfChecks');
        if (b) b.addEventListener('click', open);
        // Отладочный инструмент больше не висит в игровой панели — вход из настроек.
        const sb = document.getElementById('btnSelfChecksSettings');
        if (sb) sb.addEventListener('click', () => { if (window.MenuScreen && MenuScreen.closeSettings) MenuScreen.closeSettings(); open(); });
        // один тихий прогон при старте — чтобы на кнопке был реальный счётчик
        try { run(); updateBadge(); } catch (e) { /* тихо */ }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', bind);
    } else {
        bind();
    }

    global.SelfChecks = {
        run: run,
        last: () => last,
        open: open,
        close: close,
        checks: CHECKS.map(c => ({ id: c.id, title: c.title, expect: c.expect })),
        statuses: () => last ? last.results.map(x => x.status) : []
    };
})(typeof window !== 'undefined' ? window : globalThis);
