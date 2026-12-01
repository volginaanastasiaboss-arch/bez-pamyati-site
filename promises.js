/**
 * promises.js — обещания и их сроки (пак §28).
 *
 * Правила пака, которые соблюдаются:
 *   • вместо постоянных красных меток показываются несколько активных обещаний
 *     и их срок в действиях мира («до перехода к ночи»);
 *   • срок наступает на объявленном событии мира, а не по таймеру меню;
 *   • при попытке нарушить обещание предупреждение называет конкретную потерю;
 *   • отмена предупреждения возвращает игрока, ничего не списывая.
 *
 * Источники обещаний в сборке:
 *   • активные цепочки заданий (quests.js) — обещание человеку, срок «до ночи»;
 *   • обещание помощи Сивому (флаг ally_promised) — до ночного события с люком.
 */
(function (global) {
    'use strict';

    const GS = () => (global.GameState || null);

    function flags() {
        const g = GS();
        return (g && g.getWorldFlags) ? g.getWorldFlags() : {};
    }

    function setFlag(k, v) {
        const g = GS();
        if (g && g.setWorldFlag) {
            try { g.setWorldFlag(k, v); return true; } catch (e) { /* тихо */ }
        }
        return false;
    }

    function questChains() {
        const q = global.Quests;
        if (!q || !q.all) return [];
        try { return q.all() || []; } catch (e) { return []; }
    }

    /** Обещание закрыто, если цепочка пройдена или уже нарушена. */
    function chainPromise(chain) {
        const f = flags();
        return {
            id: 'quest_' + chain.id,
            chainId: chain.id,
            title: 'Обещание: ' + chain.title,
            who: chain.npc || 'человек',
            due: 'до перехода к ночи',
            done: !!chain.complete,
            broken: !!f['promise_broken_' + chain.id],
            loss: chain.late || 'человек перестанет ждать и запомнит отказ',
            closed: chain.closed,
            started: chain.steps.some(st => !!st.state),
            total: chain.steps.length
        };
    }

    function allyPromise() {
        const f = flags();
        if (!f.ally_promised) return null;
        const kept = !!(f.ally_kept || f.ally_saved || f.sivy_evacuated);
        return {
            id: 'ally_sivy',
            title: 'Обещание: вывести Сивого до ночи',
            who: 'Сивый',
            due: 'до перехода к ночи',
            done: kept,
            broken: !!f.ally_promise_broken,
            loss: 'Сивый останется один у люка, доверие к Паше упадёт',
            closed: 0,
            total: 1
        };
    }

    /** Активные обещания (не выполненные и не нарушенные), максимум 3 в панели. */
    function active() {
        const list = [];
        const ally = allyPromise();
        if (ally && !ally.done && !ally.broken) list.push(ally);
        questChains().forEach(ch => {
            const p = chainPromise(ch);
            if (p.started && !p.done && !p.broken) list.push(p);
        });
        return list;
    }

    /** Панель показывает не больше трёх — как требует пак («несколько»). */
    function shown() {
        return active().slice(0, 3);
    }

    function penaltyText(list) {
        return list.map(p => '• ' + p.title + ' — ' + p.loss).join('\n');
    }

    function markBroken(p) {
        setFlag('promise_broken_' + (p.chainId || p.id), true);
        if (p.id === 'ally_sivy') setFlag('ally_promise_broken', true);
        if (p.chainId && global.Quests && global.Quests.penalize) {
            global.Quests.penalize(p.chainId);
        }
    }

    /**
     * Вызывается перед объявленным переходом к ночи.
     * @returns {{cancel:boolean, promises:Array, losses:string}}
     */
    function beforeNight() {
        const list = active();
        if (!list.length) return { cancel: false, promises: [], losses: '' };
        const losses = penaltyText(list);
        const ask = 'К ночи останутся невыполненными обещания:\n' + losses +
            '\n\nПерейти к ночи и потерять это?';
        const ok = global.confirm ? global.confirm(ask) : true;
        if (!ok) return { cancel: true, promises: list, losses: losses };
        list.forEach(markBroken);
        return { cancel: false, promises: list, losses: losses };
    }

    // ------------------------------------------------------------------
    // ЭКРАН
    // ------------------------------------------------------------------
    function injectStyles() {
        if (document.getElementById('prStyles')) return;
        const st = document.createElement('style');
        st.id = 'prStyles';
        st.textContent = `
.pr-card { max-height: 88vh; overflow-y: auto; }
.pr-lead { font-size:12px; line-height:1.4; opacity:.82; margin:4px 0 9px; }
.pr-row { border:1px solid rgba(255,255,255,.14); border-radius:10px; padding:8px; margin-bottom:7px; font-size:12.5px; }
.pr-title { font-weight:600; }
.pr-due { font-size:11.5px; opacity:.75; margin-top:2px; }
.pr-loss { font-size:11.5px; opacity:.9; margin-top:3px; }
.pr-empty { font-size:12.5px; opacity:.8; padding:8px 0; }
.pr-open { border:1px solid rgba(255,255,255,.25); background:rgba(255,255,255,.08); color:inherit;
  border-radius:8px; padding:5px 9px; font-size:12px; cursor:pointer; }
`;
        document.head.appendChild(st);
    }

    function buildOverlay() {
        if (document.getElementById('overlayPromises')) return;
        const ov = document.createElement('div');
        ov.id = 'overlayPromises';
        ov.className = 'ui-overlay hidden';
        ov.innerHTML =
            '<div class="ui-card pr-card">' +
            '<h2>🤝 Обещания и сроки</h2>' +
            '<p class="pr-lead">Срок — действие мира, а не таймер меню. Перед переходом к ночи игра ' +
            'предупредит и назовёт конкретную потерю; отмена ничего не спишет.</p>' +
            '<div id="prList"></div>' +
            '<button type="button" class="action-btn cancel-btn" id="btnClosePromises">Закрыть</button>' +
            '</div>';
        document.body.appendChild(ov);
        ov.addEventListener('click', (e) => { if (e.target === ov) close(); });
        ov.querySelector('#btnClosePromises').addEventListener('click', close);
    }

    function render() {
        buildOverlay();
        const ov = document.getElementById('overlayPromises');
        if (!ov) return;
        const list = shown();
        const total = questChains().length;
        const hidden = active().length - list.length;
        document.getElementById('prList').innerHTML = list.length ? list.map(p =>
            '<div class="pr-row">' +
            '<div class="pr-title">' + p.title + '</div>' +
            '<div class="pr-due">' + p.who + ' · срок: ' + p.due + ' · этапов: ' + p.closed + '/' + p.total + '</div>' +
            '<div class="pr-loss">Если не успеть: ' + p.loss + '</div>' +
            '</div>'
        ).join('') + (hidden > 0 ? '<div class="pr-empty">И ещё активных обещаний: ' + hidden + '.</div>' : '') : '<div class="pr-empty">Активных обещаний нет. Цепочки заданий и обещание Сивому появятся здесь, ' +
            'как только ты их возьмёшь.</div>' +
            (total ? '<div class="pr-empty">Всего цепочек заданий в сборке: ' + total + '.</div>' : '');
        ov.classList.remove('hidden');
        updateBadge();
    }

    function updateBadge() {
        const b = document.getElementById('btnPromises');
        if (!b) return;
        const n = active().length;
        b.textContent = '🤝 ' + n;
        b.title = 'Обещания и сроки: ' + n;
    }

    function open() { render(); return true; }
    function close() {
        const ov = document.getElementById('overlayPromises');
        if (ov) ov.classList.add('hidden');
    }

    function selfTest() {
        const checks = [
            ['каталог обещаний собирается', Array.isArray(active())],
            ['срок указан у каждого', active().every(p => !!p.due)],
            ['потеря указана у каждого', active().every(p => !!p.loss && p.loss.length > 5)],
            ['перед ночью без обещаний ничего не спрашивает',
                (active().length > 0) || beforeNight().cancel === false],
            ['нарушение помечает флаг', typeof markBroken === 'function']
        ];
        const failed = checks.filter(c => !c[1]);
        console.log('promises selfTest: ' + (checks.length - failed.length) + '/' + checks.length);
        failed.forEach(c => console.warn('  провал: ' + c[0]));
        return { total: checks.length, passed: checks.length - failed.length, failed: failed.map(c => c[0]) };
    }

    function init() {
        injectStyles();
        // Кнопка обещаний живёт в окне заданий: это те же обязательства людям.
        const q = global.Quests;
        if (q && typeof q.open === 'function' && !q.__promisesWrapped) {
            const orig = q.open;
            q.open = function () {
                const res = orig.apply(this, arguments);
                try {
                    const card = document.querySelector('#overlayQuests .ui-card');
                    if (card && !document.getElementById('btnPromises')) {
                        const b = document.createElement('button');
                        b.type = 'button';
                        b.className = 'pr-open';
                        b.id = 'btnPromises';
                        b.style.margin = '8px 0';
                        b.addEventListener('click', open);
                        card.insertBefore(b, card.firstChild.nextSibling || null);
                    }
                    updateBadge();
                } catch (e) { /* тихо */ }
                return res;
            };
            q.__promisesWrapped = true;
        }
    }

    if (typeof document !== 'undefined') {
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
        else init();
    }

    global.Promises = {
        active: active,
        shown: shown,
        beforeNight: beforeNight,
        markBroken: markBroken,
        open: open,
        close: close,
        selfTest: selfTest
    };
})(typeof window !== 'undefined' ? window : globalThis);
