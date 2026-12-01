/**
 * hatch_event.js — ночное событие с люком у Сивого (пак 12.11.2026, §18).
 *
 * Логика исхода взята из event_rules.json и не дублируется здесь: модуль
 * собирает состояние из флагов мира и спрашивает DesignPack.resolveHatch(),
 * у которого проверены все 16 контрольных случаев пака.
 *
 * Порядок приоритетов пака:
 *   люк закрыт → исправный свет включён → выбран обход → закреплена верёвка →
 *   доступен союзник → самостоятельный выход → концовка 20 «Открытый люк».
 *
 * Важные правила, которые соблюдены:
 *   • просто иметь фонарик в сумке недостаточно — нужен включённый исправный
 *     свет (light_on && light_usable);
 *   • просто носить верёвку недостаточно — она должна быть закреплена до входа;
 *   • обещание союзника не работает, если он арестован;
 *   • причина исхода не скрыта: перед прямым путём видно предупреждение,
 *     есть обход и возможность вернуться;
 *   • чтение дневника и настройки не двигают ночь — ночь наступает только
 *     объявленным действием («дождаться темноты» или вызовом из сцены).
 */
(function (global) {
    'use strict';

    const GS = () => (global.GameState || null);
    const DP = () => (global.DesignPack || null);

    function flags() {
        const g = GS();
        return (g && g.getWorldFlags) ? (g.getWorldFlags() || {}) : {};
    }

    function setFlag(key, value) {
        const g = GS();
        if (g && g.setWorldFlag) g.setWorldFlag(key, value);
    }

    function toast(msg) {
        const el = document.getElementById('toast');
        if (!el) return;
        el.textContent = msg;
        el.classList.add('show');
        setTimeout(() => el.classList.remove('show'), 2800);
    }

    function refreshHUD() {
        const g = GS();
        if (g && g._refreshHUD) { try { g._refreshHUD(); } catch (e) { /* тихо */ } }
    }

    function entriesFor(code) {
        const g = GS();
        const dp = DP();
        if (!g || !dp) return [];
        return g.getInventory().filter(entry => dp.inventoryCode(entry) === code);
    }

    function owned(code) {
        return entriesFor(code).length;
    }

    function entryIds(code, n) {
        return entriesFor(code).filter(entry => entry.id).slice(0, n).map(entry => entry.id);
    }

    // ----------------------------------------------------------------------
    // СОСТОЯНИЕ
    // ----------------------------------------------------------------------
    function state() {
        const f = flags();
        const hasFlash = owned('flashlight') > 0 || owned('repaired_flashlight') > 0;
        const hasBattery = owned('battery') > 0 || owned('accumulator') > 0;
        const repaired = owned('repaired_flashlight') > 0;
        const lightOn = !!(f.hatch_light_on && (repaired || (hasFlash && hasBattery)));
        return {
            open: f.hatch_open !== false,
            light_on: lightOn,
            light_usable: !!(lightOn && (repaired || hasFlash)),
            detour: !!f.hatch_detour,
            rope_anchored: !!f.rope_anchored && owned('rope') > 0,
            ally_available: !!f.ally_available && !f.ally_arrested,
            ally_arrested: !!f.ally_arrested,
            severe_wound: !!f.severe_wound,
            rope_in_bag: owned('rope') > 0,
            night: !!f.hatch_night,
            fallen: !!f.hatch_fell,
            arrested: !!f.sivy_arrested,
            closed: f.hatch_open === false
        };
    }

    /** Чистый расчёт исхода — используется и UI, и тестами. */
    function resolve(st) {
        const dp = DP();
        const src = st || state();
        const view = {
            open: !!src.open,
            light_on: !!src.light_on,
            light_usable: !!src.light_usable,
            detour: !!src.detour,
            rope_anchored: !!src.rope_anchored,
            ally_available: !!src.ally_available,
            ally_arrested: !!src.ally_arrested,
            severe_wound: !!src.severe_wound,
            rope_in_bag: !!src.rope_in_bag
        };
        if (dp && dp.resolveHatch) return dp.resolveHatch(view);
        // аварийная копия приоритетов, если пак не загружен
        if (!view.open) return 'cross';
        if (view.light_on && view.light_usable) return 'see_and_stop';
        if (view.detour) return 'detour';
        if (view.rope_anchored) return 'rope_escape';
        if (view.ally_available && !view.ally_arrested) return 'ally_escape';
        if (!view.severe_wound) return 'climb_with_injury';
        return 'ending_20_proposal';
    }

    const OUTCOMES = {
        cross: {
            title: 'Обычный переход',
            text: 'Крышка закреплена. Паша проходит коротким путём, не задерживаясь: темнота остаётся темнотой, но падать некуда.',
            rep: null
        },
        see_and_stop: {
            title: 'Свет успел',
            text: 'Фонарик режет темноту, и Паша видит открытый проём заранее. Он останавливается, обходит люк и записывает: «крышка не закреплена».',
            rep: { faction: 'people', amount: 1 }
        },
        detour: {
            title: 'Обход',
            text: 'Паша выбирает длинный путь по коридору. Встречает соседа с ведром, тот подтверждает: ночью у люка кто-то гремел. Дороже по времени, зато без падения.',
            rep: null
        },
        rope_escape: {
            title: 'Верёвка держит',
            text: 'Провал происходит, но верёвка закреплена до входа. Паша провисает, упирается ногой в трубу и выбирается сам.',
            rep: { faction: 'underground', amount: 1 }
        },
        ally_escape: {
            title: 'Помощь рядом',
            text: 'Человек, которому Паша помог, идёт рядом и успевает схватить его за плечо. Обещание сработало, потому что союзник действительно был здесь.',
            rep: { faction: 'people', amount: 2 }
        },
        climb_with_injury: {
            title: 'Трудный выход',
            text: 'Паша падает, но выбирается сам: ушиб, ссадина, порванный рукав. Тяжёлой травмы нет, но идти дальше тяжело.',
            rep: null,
            wound: true
        },
        ending_20_proposal: {
            title: 'Открытый люк',
            text: 'Темнота, открытая крышка, прямой путь. Паша падает в проём, и помощи рядом нет: верёвка осталась в сумке, союзник не пришёл. Это терминальная ветка «Открытый люк».',
            rep: null,
            ending: 'Открытый люк'
        }
    };

    function applyOutcome(kind) {
        const out = OUTCOMES[kind] || OUTCOMES.climb_with_injury;
        const g = GS();
        if (out.rep && g && g.addFactionRep) g.addFactionRep(out.rep.faction, out.rep.amount);
        if (out.wound) setFlag('severe_wound', true);
        if (out.ending) {
            setFlag('hatch_fell', true);
            setFlag('hatch_outcome', kind);
            recordEnding(out.ending);
        } else {
            setFlag('hatch_outcome', kind);
        }
        refreshHUD();
        return out;
    }

    function recordEnding(name) {
        const g = GS();
        if (!g) return;
        const fns = ['markStoryEnding', 'recordStoryEnding', 'addStoryEnding', 'recordEnding', 'addEnding'];
        fns.forEach(fn => {
            if (typeof g[fn] === 'function') {
                try { g[fn](name); } catch (e) { /* тихо */ }
            }
        });
    }

    // ----------------------------------------------------------------------
    // ХОТСПОТ
    // ----------------------------------------------------------------------
    // Положение люка на фоне: у лестницы, на площадке подвала или над лестницей из люка.
    const HATCH_POINTS = {
        entrance_f2: [16, 77],
        basement_stairs: [56, 75],
        hatch_bottom: [73, 26]
    };
    const HATCH_LOCATIONS = Object.keys(HATCH_POINTS);

    function hotspots(locId) {
        if (!locId || HATCH_LOCATIONS.indexOf(locId) < 0) return [];
        const st = state();
        if (st.fallen) return [];
        const [x, y] = HATCH_POINTS[locId];
        return [{
            id: 'hatch_' + locId,
            type: 'hatch',
            x: x - 3, y: y - 4, w: 6, h: 8, backgroundAnchor: true,
            label: st.closed ? 'Люк закрыт' : 'Люк',
            locId: locId
        }];
    }

    // ----------------------------------------------------------------------
    // UI
    // ----------------------------------------------------------------------
    function injectStyles() {
        if (document.getElementById('htStyles')) return;
        const st = document.createElement('style');
        st.id = 'htStyles';
        st.textContent = `
.ht-head { text-align: center; font-size: 12.5px; opacity: .9; margin-bottom: 8px; }
.ht-head b { font-size: 15px; }
.ht-entry { border-radius: 10px; padding: 8px 10px; margin: 6px 0; font-size: 12px;
  line-height: 1.4; background: rgba(0,0,0,.26); border: 1px solid rgba(255,255,255,.08); }
.ht-entry .ht-t { font-weight: 700; margin-bottom: 3px; }
.ht-chip-row { display: flex; flex-wrap: wrap; gap: 5px; justify-content: center; margin: 8px 0 4px; }
.ht-chip { font-size: 11px; padding: 4px 8px; border-radius: 999px;
  border: 1px solid rgba(255,255,255,.14); background: rgba(0,0,0,.3); }
.ht-chip.good { border-color: rgba(120,220,150,.55); color: #b8f3c9; }
.ht-chip.bad { border-color: rgba(240,120,120,.55); color: #ffc0c0; }
.ht-chip.neutral { border-color: rgba(150,190,255,.45); color: #cfe0ff; }
.ht-actions { display: flex; gap: 8px; margin: 10px 0 4px; flex-wrap: wrap; justify-content: center; }
.ht-btn { border: none; border-radius: 10px; padding: 8px 12px; font-size: 12px; font-weight: 700;
  cursor: pointer; background: linear-gradient(180deg,#4a7fd6,#2f5aa8); color: #fff; }
.ht-btn.gold { background: linear-gradient(180deg,#e0a63a,#b47a18); }
.ht-btn.ghost { background: rgba(255,255,255,.12); }
.ht-btn.danger { background: linear-gradient(180deg,#c2564f,#8f2f2b); }
.ht-btn:disabled { opacity: .42; cursor: default; }
.ht-note { font-size: 11px; line-height: 1.35; opacity: .72; text-align: center; margin: 8px 0 2px; }
.ht-scroll { max-height: 56vh; overflow-y: auto; padding-right: 2px; }
`;
        document.head.appendChild(st);
    }

    function overlay() {
        injectStyles();
        let root = document.getElementById('overlayHatch');
        if (root) return root;
        root = document.createElement('div');
        root.id = 'overlayHatch';
        root.className = 'ui-overlay hidden';
        root.innerHTML =
            '<div class="ui-card" style="max-width: 420px;">' +
            '<h2>Люк у Сивого</h2>' +
            '<div class="ht-body"></div>' +
            '<button class="action-btn cancel-btn ht-close">Назад</button>' +
            '</div>';
        document.body.appendChild(root);
        root.querySelector('.ht-close').addEventListener('click', () => root.classList.add('hidden'));
        root.addEventListener('click', (e) => { if (e.target === root) root.classList.add('hidden'); });
        return root;
    }

    function chips(st) {
        const out = [];
        out.push(st.closed
            ? { k: 'good', t: '🕳 люк закрыт' }
            : { k: 'bad', t: '🕳 люк открыт' });
        out.push(st.light_on && st.light_usable
            ? { k: 'good', t: '🔦 свет работает' }
            : { k: 'bad', t: '🔦 света нет' });
        out.push(st.rope_anchored
            ? { k: 'good', t: '🪢 верёвка закреплена' }
            : (st.rope_in_bag ? { k: 'neutral', t: '🪢 верёвка в сумке' } : { k: 'bad', t: '🪢 верёвки нет' }));
        out.push(st.ally_arrested
            ? { k: 'bad', t: '🙍 союзник арестован' }
            : (st.ally_available ? { k: 'good', t: '🙍 союзник рядом' } : { k: 'neutral', t: '🙍 союзника нет' }));
        if (st.severe_wound) out.push({ k: 'bad', t: '🩸 тяжёлая травма' });
        return out.map(c => '<span class="ht-chip ' + c.k + '">' + c.t + '</span>').join('');
    }

    function render() {
        const root = overlay();
        const body = root.querySelector('.ht-body');
        const st = state();
        const dp = DP();
        const rules = dp ? dp.eventRules : null;

        if (st.fallen) {
            body.innerHTML =
                '<div class="ht-head">🕳 <b>Люк у Сивого</b></div>' +
                '<div class="ht-entry"><div class="ht-t">Открытый люк</div>' +
                '<div>Эта ветка уже закрыта падением. Дальше — по тексту концовки.</div></div>' +
                '<div class="ht-note">Причина исхода записана в дневник: открытая крышка, темнота, прямой путь.</div>';
            root.classList.remove('hidden');
            return;
        }

        if (!st.night) {
            // Дневная стадия: незаконченный ремонт у Сивого
            const canHelp = owned('plank') > 0 && owned('bolts') > 0 && owned('screwdriver') > 0;
            body.innerHTML =
                '<div class="ht-head">🕳 <b>Незакрытый ремонт</b></div>' +
                '<div class="ht-chip-row">' + chips(st) + '</div>' +
                '<div class="ht-entry"><div class="ht-t">Крышка не закреплена</div>' +
                'Сивый возится с петлёй и просит не трогать: «До вечера закреплю». Крышка пока держится на одном болту, и это видно.' +
                (st.arrested ? ' Сивого уже увели до окончания работы — крышка осталась как была.' : '') +
                '</div>' +
                '<div class="ht-actions">' +
                '<button class="ht-btn gold" data-ht="help"' + (canHelp ? '' : ' disabled') + '>Помочь закрепить' +
                (canHelp ? '' : ' (нужны планка, болты, отвёртка)') + '</button>' +
                '<button class="ht-btn danger" data-ht="patrol">Вызвать патруль</button>' +
                '<button class="ht-btn ghost" data-ht="night">Дождаться темноты</button>' +
                '</div>' +
                '<div class="ht-note">Пока крышка открыта, короткий путь опасен только в темноте. Ремонт закрывает риск полностью.</div>';
        } else {
            // Ночная стадия: свет погас, выбор пути
            const out = resolve(st);
            const preview = OUTCOMES[out];
            body.innerHTML =
                '<div class="ht-head">🕳 <b>Ночь. Свет погас</b></div>' +
                '<div class="ht-chip-row">' + chips(st) + '</div>' +
                '<div class="ht-entry"><div class="ht-t">Короткий путь</div>' +
                'Из люка тянет сквозняком. Слышно, как крышка чуть двигается под ногой. ' +
                'Можно пройти напрямую, обойти коридором или вернуться и подготовиться.' +
                '</div>' +
                '<div class="ht-actions">' +
                '<button class="ht-btn ghost" data-ht="rope"' + (st.rope_anchored ? ' disabled' : (st.rope_in_bag ? '' : ' disabled')) + '>🪢 Закрепить верёвку</button>' +
                '<button class="ht-btn ghost" data-ht="light"' + (st.light_on ? ' disabled' : '') + '>🔦 Включить фонарик</button>' +
                '<button class="ht-btn ghost" data-ht="ally"' + (st.ally_available ? ' disabled' : '') + '>🙍 Позвать союзника</button>' +
                '</div>' +
                '<div class="ht-actions">' +
                '<button class="ht-btn gold" data-ht="detour">Обойти коридором</button>' +
                '<button class="ht-btn danger" data-ht="direct">Идти напрямую</button>' +
                '</div>' +
                '<div class="ht-note">Идти напрямую → ' + (preview ? preview.title : out) +
                '. Подготовка меняет исход: свет, закреплённая верёвка и доступный союзник.' +
                (rules ? ' Приоритеты пака: ' + rules.priority.join(' → ') + '.' : '') + '</div>';
        }

        body.querySelectorAll('button[data-ht]').forEach(btn => {
            btn.addEventListener('click', () => act(btn.getAttribute('data-ht')));
        });
        root.classList.remove('hidden');
    }

    function act(action) {
        const g = GS();
        if (!g) return;
        if (action === 'help') {
            const ids = entryIds('plank', 1).concat(entryIds('bolts', 1));
            if (ids.length < 2) { toast('Не хватает планки или болтов'); return; }
            const removed = g.consumeInventoryIds ? g.consumeInventoryIds(ids) : 0;
            if (removed < 2) { toast('Не удалось использовать детали'); return; }
            setFlag('hatch_open', false);
            setFlag('sivy_repair_done', true);
            if (g.addFactionRep) g.addFactionRep('people', 1);
            toast('🕳 Крышка закреплена. Короткий путь безопасен');
            refreshHUD();
            if (global.MetaEngine && global.MetaEngine.renderRoom) { try { global.MetaEngine.renderRoom(); } catch (e) {} }
            render();
            return;
        }
        if (action === 'patrol') {
            setFlag('sivy_arrested', true);
            setFlag('hatch_open', true);
            setFlag('ally_arrested', true);
            setFlag('ally_available', false);
            if (g.addFactionRep) g.addFactionRep('people', -2);
            toast('🛡 Сивого увели до окончания работы. Крышка осталась открытой');
            refreshHUD();
            render();
            return;
        }
        if (action === 'night') {
        // Пак §28: перед объявленным переходом к ночи проверяем обещания.
        if (global.Promises && typeof global.Promises.beforeNight === 'function') {
            const pr = global.Promises.beforeNight();
            if (pr && pr.cancel) return;
        }
            setFlag('hatch_night', true);
            render();
            return;
        }
        if (action === 'rope') {
            if (!owned('rope')) { toast('В сумке нет верёвки'); return; }
            setFlag('rope_anchored', true);
            toast('🪢 Верёвка закреплена до входа');
            render();
            return;
        }
        if (action === 'light') {
            const hasFlash = owned('flashlight') > 0 || owned('repaired_flashlight') > 0;
            const hasPower = owned('battery') > 0 || owned('accumulator') > 0 || owned('repaired_flashlight') > 0;
            if (!hasFlash || !hasPower) { toast('🔦 Фонарик не работает: нужен свет и питание'); return; }
            setFlag('hatch_light_on', true);
            toast('🔦 Фонарик включён');
            render();
            return;
        }
        if (action === 'ally') {
            const people = g.getReputationPeople ? g.getReputationPeople() : 0;
            const f = flags();
            if (f.ally_arrested) { toast('Этот человек арестован и не придёт'); return; }
            if (!(f.ally_promised || people >= 5)) { toast('Никто не обещал идти рядом'); return; }
            setFlag('ally_available', true);
            toast('🙍 Союзник идёт рядом');
            render();
            return;
        }
        if (action === 'detour') {
            setFlag('hatch_detour', true);
            const st = state();
            st.detour = true;
            finish(resolve(st));
            return;
        }
        if (action === 'direct') {
            finish(resolve(state()));
            return;
        }
    }

    function finish(kind) {
        const out = applyOutcome(kind);
        const body = overlay().querySelector('.ht-body');
        body.innerHTML =
            '<div class="ht-head">🕳 <b>' + out.title + '</b></div>' +
            '<div class="ht-entry"><div class="ht-t">' + out.title + '</div>' +
            '<div>' + out.text + '</div></div>' +
            '<div class="ht-note">' + (kind === 'ending_20_proposal'
                ? 'Концовка 20 записана. Это терминальная ветка.'
                : 'Исход записан. Люк остаётся частью мира: его состояние видно на карте.') + '</div>';
        if (global.MetaEngine && global.MetaEngine.renderRoom) { try { global.MetaEngine.renderRoom(); } catch (e) {} }
        return out;
    }

    function open() {
        if (!GS()) { toast('Состояние ещё не загружено'); return; }
        render();
    }

    /** Ночь наступает только объявленным действием (из сцены или кнопки). */
    function startNight() {
        // Пак §28: перед объявленным переходом к ночи проверяем обещания.
        if (global.Promises && typeof global.Promises.beforeNight === 'function') {
            const pr = global.Promises.beforeNight();
            if (pr && pr.cancel) return;
        }
        setFlag('hatch_night', true);
        return state();
    }

    global.HatchEvent = {
        open: open,
        hotspots: hotspots,
        state: state,
        resolve: resolve,
        applyOutcome: applyOutcome,
        startNight: startNight,
        outcomes: OUTCOMES,
        locations: HATCH_LOCATIONS
    };

    console.log('hatch_event.js: люк у Сивого готов (правила event_rules.json)');
})(typeof window !== 'undefined' ? window : globalThis);
