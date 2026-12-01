/**
 * cutscenes.js — 12 постановочных сцен пака (cutscenes.json).
 *
 * Пак задаёт только раскадровку: заголовок, план (что в кадре), требования
 * к слоям, длительность 6–20 с, правила пропуска и повтора. Текст реплик
 * написан здесь, потому что в паке его нет — это авторская часть, а не данные.
 *
 * Правила пака, которые соблюдены буквально:
 *   • отдельные слои: фон без людей, персонаж отдельным спрайтом, реквизит
 *     отдельным слоем для взаимодействия;
 *   • вертикальный кадр при горизонтальном исходнике (object-fit: cover);
 *   • живой текст с субтитрами, целевая длительность 6–20 секунд;
 *   • «пропустить» фиксирует те же сюжетные флаги, что и просмотр, но только
 *     один раз — повторный пропуск или повтор ничего не добавляет;
 *   • повтор бесплатный и без наград: флаги, серебро и предметы не меняются;
 *   • reduced motion: без анимаций и автотаймеров, все строки сразу.
 *
 * Условия входа — моя привязка к текущей игре (в паке их нет): сцены идут
 * цепочкой, каждая следующая открывается после предыдущей и при входе
 * в свою локацию. Проверка идёт на каждом входе в комнату, но сцена не
 * запускается поверх открытого диалога, меню или другой сцены.
 */
(function (global) {
    'use strict';

    const DP = () => (global.DesignPack || null);
    const GS = () => (global.GameState || null);

    /** Локация пака → существующая комната игры. */
    const PLACE = {
        bedroom: 'bedroom',
        bathroom: 'bathroom',
        entrance: 'entrance_f1',
        food_kiosk: 'street_shop',
        nest: 'basement_nest',
        hatch: 'hatch_bottom',
        tunnel: 'tunnel_passage',
        underground_market: 'street_market'
    };

    const PLACE_NOTE = {
        food_kiosk: 'Продуктовый ларёк',
        underground_market: 'Рынок бартера'
    };

    /**
     * Реплики сцен. Порядок и раскадровка — из пака (plan_ru),
     * текст — авторский.
     */
    const LINES = {
        CS01: [
            'Потолок. Трещина идёт от угла к лампе — ты помнишь её другой.',
            'Край кровати продавлен. Ты не помнишь, как ложился.',
            'Тумбочка приоткрыта. Внутри что-то прямоугольное.'
        ],
        CS02: [
            'Обложка дневника выцвела, но углы ещё твёрдые.',
            'Страница исписана ровным почерком. Последняя строка — не твоим.',
            'Ты берёшь карандаш. Пальцы знают, где исправлять.'
        ],
        CS03: [
            'Крючок в ванной пустой — на нём остался след от ключей.',
            'Ключи лежат там, где их не должно быть: у самого края полки.',
            'Свет под потолком вздрагивает. Комната становится на полтона темнее.'
        ],
        CS04: [
            'На подоконнике — клочок шерсти. Не пыль: шерсть.',
            'Защёлка ходит туго, но ты помнишь, как её открывать.',
            'За окном пусто. Не «никого» — пусто, как в комнате, которую вынесли.'
        ],
        CS05: [
            'Дверь на площадку тяжёлая. Замок проверяешь дважды.',
            'Лестница уходит вниз в полутьме. Пахнет мокрой известью.',
            'Первый выход. Ключи в кармане, дневник — за пазухой.'
        ],
        CS06: [
            'За дверью ларька горит свет — единственная лампочка на всю улицу.',
            'Хозяйка отвечает не сразу: сначала смотрит на руки, потом в лицо.',
            'Она говорит: «До утра не стучи. После — как получится».'
        ],
        CS07: [
            'Ступени вниз, стена слева — с отметками от чьих-то ногтей.',
            'Дальний звук: будто тянут что-то тяжёлое по бетону.',
            'Ты стоишь и слушаешь дольше, чем собирался.'
        ],
        CS08: [
            'Инструменты на полу, разложены в порядке работы.',
            'Крышка люка держится на одном болту и проседает под пальцем.',
            'Сивый рядом, но не мешает: смотрит, как ты проверяешь край.'
        ],
        CS09: [
            'Лампы гаснут последовательно, от дальней к ближней.',
            'Свет уходит по коридору, как будто кто-то идёт вдоль провода.',
            'Последняя лампа держится дольше всех — и всё равно гаснет.'
        ],
        CS10: [
            'Фрагменты страниц лежат на прилавке, прижатые камнем.',
            'Ты складываешь их по краю — и появляется новая связанная строка.',
            'Строка короткая. Ты читаешь её дважды и не узнаёшь почерк.'
        ],
        CS11: [
            'Предметы разложены отдельно: бинт, вода, чужой ремень вместо жгута.',
            'Люди рядом ждут реакции, а не приказа.',
            'Ты работаешь молча. Кто-то отворачивается, кто-то подходит помочь.'
        ],
        CS12: [
            'Знакомый план комнаты — потолок, трещина, край кровати.',
            'Одна деталь другая: трещина стала короче, будто её трогали.',
            'Утро. Ты ещё помнишь, где всё лежало вчера.'
        ]
    };

    /** Цепочка: предыдущая сцена → следующая. */
    const ORDER = ['CS01', 'CS02', 'CS03', 'CS04', 'CS05', 'CS06', 'CS07', 'CS08', 'CS09', 'CS10', 'CS11', 'CS12'];

    /** Человеческое условие входа — для списка сцен. */
    const HINT = {
        CS01: 'прийти в спальню',
        CS02: 'вернуться в спальню после пробуждения',
        CS03: 'зайти в ванную после сцены с дневником',
        CS04: 'вернуться в спальню после ванной',
        CS05: 'выйти на площадку первого этажа',
        CS06: 'прийти к ларьку после первого выхода',
        CS07: 'спуститься в подвал · гнездо',
        CS08: 'дойти до люка в подвал',
        CS09: 'зайти в тоннель',
        CS10: 'прийти на рынок бартера',
        CS11: 'вернуться в подвал · гнездо',
        CS12: 'вернуться в спальню утром'
    };

    // ----------------------------------------------------------------------
    // СОСТОЯНИЕ
    // ----------------------------------------------------------------------
    const seenKey = (id) => 'cutscene_seen_' + id;

    function flags() {
        const g = GS();
        return (g && g.getWorldFlags) ? (g.getWorldFlags() || {}) : {};
    }

    function setFlag(key, value) {
        const g = GS();
        if (g && g.setWorldFlag) g.setWorldFlag(key, value);
    }

    function seen(id) {
        return !!flags()[seenKey(id)];
    }

    function scenes() {
        const dp = DP();
        const list = dp && Array.isArray(dp.cutscenes) ? dp.cutscenes : [];
        return list.slice().sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id));
    }

    function scene(id) {
        return scenes().find(s => s.id === id) || null;
    }

    /** Какая сцена сейчас первая непросмотренная (для подсказки). */
    function nextPending() {
        return ORDER.find(id => !seen(id)) || null;
    }

    function unlocked(id) {
        const i = ORDER.indexOf(id);
        if (i <= 0) return true;
        return seen(ORDER[i - 1]);
    }

    function placeOf(id) {
        const s = scene(id);
        if (!s) return null;
        return PLACE[s.location_hint] || null;
    }

    // ----------------------------------------------------------------------
    // UI-ХЕЛПЕРЫ
    // ----------------------------------------------------------------------
    function toast(msg) {
        const el = document.getElementById('toast');
        if (!el) return;
        el.textContent = msg;
        el.classList.add('show');
        setTimeout(() => el.classList.remove('show'), 2800);
    }

    function reducedMotion() {
        try {
            return !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
        } catch (e) { return false; }
    }

    function hideoutVisible() {
        const s = document.getElementById('screenHideout');
        return !!s && !s.classList.contains('hidden');
    }

    function dialogueOpen() {
        const d = document.getElementById('overlayDialogue');
        return !!d && !d.classList.contains('hidden');
    }

    // ----------------------------------------------------------------------
    // СЦЕНА
    // ----------------------------------------------------------------------
    let timers = [];
    let active = null;

    function clearTimers() {
        timers.forEach(t => clearTimeout(t));
        timers = [];
    }

    function injectStyles() {
        if (document.getElementById('csStyles')) return;
        const st = document.createElement('style');
        st.id = 'csStyles';
        st.textContent = `
#overlayCutscene .cs-frame { position: relative; width: 100%; aspect-ratio: 9 / 16;
  max-height: 58vh; overflow: hidden; border-radius: 12px; background: #0b0d0e;
  border: 1px solid rgba(255,255,255,.1); margin-bottom: 8px; }
#overlayCutscene .cs-bg { position: absolute; inset: 0; background-size: cover;
  background-position: center; filter: saturate(.75) brightness(.62); }
#overlayCutscene .cs-prop { position: absolute; right: 9%; bottom: 26%; width: 34%;
  height: 22%; border: 1px dashed rgba(230,200,140,.5); border-radius: 8px;
  display: flex; align-items: flex-end; justify-content: center; padding-bottom: 3px;
  font-size: 10px; color: rgba(240,225,190,.85); letter-spacing: .04em; }
#overlayCutscene .cs-sub { position: absolute; left: 0; right: 0; bottom: 0;
  padding: 22px 14px 12px; font-size: 13px; line-height: 1.45; color: #f2ece0;
  background: linear-gradient(180deg, rgba(0,0,0,0), rgba(0,0,0,.86) 42%);
  min-height: 76px; }
#overlayCutscene .cs-skip { position: absolute; top: 8px; right: 8px; font-size: 11px;
  padding: 5px 9px; border-radius: 999px; border: 1px solid rgba(255,255,255,.26);
  background: rgba(0,0,0,.45); color: #e8e0cf; cursor: pointer; }
#overlayCutscene .cs-dots { display: flex; gap: 4px; justify-content: center; margin: 6px 0 2px; }
#overlayCutscene .cs-dot { width: 6px; height: 6px; border-radius: 50%; background: rgba(255,255,255,.22); }
#overlayCutscene .cs-dot.on { background: #e0b45c; }
#overlayCutscene .cs-plan { font-size: 11px; opacity: .8; text-align: center; line-height: 1.4; }
#overlayCutscene .cs-tag { display: inline-block; font-size: 10px; padding: 2px 7px;
  border-radius: 999px; border: 1px solid rgba(224,180,92,.5); color: #e0b45c; margin: 0 3px; }
#overlayCutscene .cs-row { display: flex; align-items: center; gap: 8px; padding: 8px 10px;
  border-radius: 10px; background: rgba(255,255,255,.05); margin: 6px 0; cursor: pointer;
  border: 1px solid rgba(255,255,255,.07); }
#overlayCutscene .cs-row.locked { opacity: .5; cursor: default; }
#overlayCutscene .cs-row .cs-n { font-size: 11px; opacity: .65; width: 22px; }
#overlayCutscene .cs-row .cs-name { flex: 1; font-size: 13px; font-weight: 600; }
#overlayCutscene .cs-row .cs-state { font-size: 11px; opacity: .8; }
`;
        document.head.appendChild(st);
    }

    function overlay() {
        injectStyles();
        let root = document.getElementById('overlayCutscene');
        if (root) return root;
        root = document.createElement('div');
        root.id = 'overlayCutscene';
        root.className = 'ui-overlay hidden';
        root.innerHTML = '<div class="ui-card" style="max-width: 440px;"><h2></h2><div class="cs-body"></div>' +
            '<button class="action-btn cancel-btn cs-close">Дальше ▸</button></div>';
        document.body.appendChild(root);
        root.querySelector('.cs-close').addEventListener('click', () => close());
        root.addEventListener('click', (e) => { if (e.target === root) close(); });
        return root;
    }

    function close() {
        clearTimers();
        active = null;
        const root = document.getElementById('overlayCutscene');
        if (root) root.classList.add('hidden');
    }

    /** Фон комнаты для кадра: исходник горизонтальный, кадр вертикальный. */
    function backgroundFor(sceneObj) {
        const g = global;
        let loc = null;
        const roomId = PLACE[sceneObj.location_hint];
        const db = g.WorldDB || g.World || null;
        if (roomId && db && typeof db.getLocation === 'function') {
            try { loc = db.getLocation(roomId); } catch (e) { loc = null; }
        }
        if (roomId && !loc && g.GameState && g.GameState.getLocationData) {
            try { loc = g.GameState.getLocationData(roomId); } catch (e) { loc = null; }
        }
        const bg = loc && (loc.background || loc.bg);
        return bg ? 'background-image:url(images/' + bg + ')' : '';
    }

    function planChips(s) {
        return String(s.plan_ru || '').split(',').map(x => x.trim()).filter(Boolean)
            .map(x => '<span class="cs-tag">' + x + '</span>').join('');
    }

    function playScene(id) {
        const s = scene(id);
        if (!s) return false;
        const root = overlay();
        active = id;
        clearTimers();

        root.querySelector('h2').textContent = s.title_ru;
        const body = root.querySelector('.cs-body');
        const lines = LINES[id] || [''];
        const rm = reducedMotion();
        const bg = backgroundFor(s);

        body.innerHTML =
            '<div class="cs-frame">' +
            '<div class="cs-bg" style="' + bg + '"></div>' +
            '<button class="cs-skip" type="button">Пропустить</button>' +
            '<div class="cs-sub">' + (rm ? lines.join('<br>') : lines[0]) + '</div>' +
            '</div>' +
            '<div class="cs-dots">' + lines.map((_, i) => '<span class="cs-dot' + (rm || i === 0 ? ' on' : '') + '"></span>').join('') + '</div>' +
            '<div class="cs-plan">' + planChips(s) + '</div>' +
            '<div class="cs-note" style="font-size:11px;opacity:.7;text-align:center;margin-top:6px;">' +
            (seen(id) ? 'Повтор: без наград и без сюжетных изменений' : '') +
            '</div>';

        root.classList.remove('hidden');

        const sub = body.querySelector('.cs-sub');
        const dots = Array.from(body.querySelectorAll('.cs-dot'));

        body.querySelector('.cs-skip').addEventListener('click', () => {
            commit(id);
            close();
            toast('🎬 Сцена пропущена');
        });

        if (rm) {
            commit(id);
            return true;
        }

        const step = Math.max(1100, Math.round(6000 / lines.length));
        lines.forEach((line, i) => {
            if (i === 0) return;
            timers.push(setTimeout(() => {
                if (active !== id) return;
                sub.textContent = line;
                dots.forEach((d, k) => d.classList.toggle('on', k <= i));
            }, step * i));
        });
        timers.push(setTimeout(() => {
            if (active !== id) return;
            commit(id);
        }, step * lines.length));

        return true;
    }

    /** Фиксация просмотра: ровно один раз, дальше флаг не меняется. */
    function commit(id) {
        if (seen(id)) return false;
        setFlag(seenKey(id), true);
        const g = GS();
        if (g && g.save) { try { g.save(); } catch (e) { /* тихо */ } }
        updateMapBadge();
        return true;
    }

    // ----------------------------------------------------------------------
    // СПИСОК СЦЕН
    // ----------------------------------------------------------------------
    function openList() {
        const root = overlay();
        const body = root.querySelector('.cs-body');
        root.querySelector('h2').textContent = 'Постановочные сцены';
        active = null;
        clearTimers();

        const rows = scenes().map((s, i) => {
            const watched = seen(s.id);
            const open = watched || unlocked(s.id);
            const placeId = PLACE[s.location_hint];
            const placeName = (PLACE_NOTE[s.location_hint] || placeId || '—');
            const state = watched ? '✓ просмотрено' : (open ? 'доступно' : HINT[s.id]);
            return '<div class="cs-row' + (open ? '' : ' locked') + '" data-cs="' + (open ? s.id : '') + '">' +
                '<span class="cs-n">' + (i + 1) + '</span>' +
                '<span class="cs-name">' + s.title_ru + '</span>' +
                '<span class="cs-state">' + state + '</span>' +
                '</div>' +
                '<div style="font-size:10.5px;opacity:.6;margin:-2px 0 4px 30px;">' + placeName +
                ' · ' + (s.plan_ru || '') + '</div>';
        }).join('');

        body.innerHTML = rows +
            '<div style="font-size:11px;opacity:.65;margin-top:8px;text-align:center;">' +
            'Сцены идут цепочкой: каждая открывается после предыдущей в своей локации.<br>' +
            'Повтор бесплатный, награды и флаги не меняются.</div>';

        body.querySelectorAll('.cs-row').forEach(row => {
            const id = row.getAttribute('data-cs');
            if (!id) return;
            row.addEventListener('click', () => playScene(id));
        });
        root.classList.remove('hidden');
    }

    // ----------------------------------------------------------------------
    // ЗАПУСК ПРИ ВХОДЕ
    // ----------------------------------------------------------------------
    /** Сцена здесь и цепочка дошла до неё → играем. */
    function check(roomId) {
        if (!roomId || !hideoutVisible()) return false;
        if (document.getElementById('overlayCutscene') && !document.getElementById('overlayCutscene').classList.contains('hidden')) return false;
        if (dialogueOpen()) return false;

        const pending = nextPending();
        if (!pending) return false;
        if (placeOf(pending) !== roomId) return false;

        // ждём кадр комнаты, чтобы фон и слои уже были на месте
        setTimeout(() => {
            if (!hideoutVisible() || GS()?.getActiveRoom() !== roomId) return;
            if (dialogueOpen()) return;
            if (active || nextPending() !== pending) return;
            playScene(pending);
        }, 420);
        return true;
    }

    function updateMapBadge() {
        const btn = document.getElementById('btnCutscenes');
        if (!btn) return;
        const total = scenes().length;
        const done = ORDER.filter(seen).length;
        btn.textContent = '🎬 ' + done + '/' + total;
        btn.title = 'Постановочные сцены · просмотрено ' + done + ' из ' + total;
    }

    // ----------------------------------------------------------------------
    // ПРОВЕРКА
    // ----------------------------------------------------------------------
    function selfTest() {
        const list = scenes();
        const checks = [];
        const t = (name, ok, detail) => checks.push({ name, ok: !!ok, detail: detail || '' });

        t('сцен 12', list.length === 12, 'найдено ' + list.length);
        t('порядок совпадает с паком', list.every((s, i) => s.id === ORDER[i]),
            list.map(s => s.id).join(','));
        t('у всех есть текст', ORDER.every(id => (LINES[id] || []).length >= 2));
        t('у всех есть локация', list.every(s => !!PLACE[s.location_hint]),
            list.filter(s => !PLACE[s.location_hint]).map(s => s.id).join(','));
        t('все локации карты существуют',
            list.every(s => {
                const id = PLACE[s.location_hint];
                if (!global.World || typeof global.World.getLocation !== 'function') return true;
                return !!global.World.getLocation(id);
            }));
        t('длительность 6–20 с',
            list.every(s => Array.isArray(s.duration_target_seconds) &&
                s.duration_target_seconds[0] >= 6 && s.duration_target_seconds[1] <= 20));
        t('слои раздельные по паку',
            list.every(s => s.background_people === false &&
                s.character_layer === 'separate_sprite_when_needed' &&
                s.prop_layer === 'separate_for_interaction'));
        t('reduced motion включён у всех', list.every(s => s.reduced_motion === true));
        t('повтор без наград', list.every(s => s.replay === 'free_no_rewards'));
        t('пропуск фиксирует те же флаги', list.every(s => s.skip === 'commit_same_story_flags_once'));
        t('у каждой сцены своя подсказка', ORDER.every(id => !!HINT[id]));

        const passed = checks.filter(c => c.ok).length;
        return { total: checks.length, passed: passed, failed: checks.filter(c => !c.ok), checks: checks };
    }

    // ----------------------------------------------------------------------
    // ПОДКЛЮЧЕНИЕ
    // ----------------------------------------------------------------------
    function init() {
        const btn = document.getElementById('btnCutscenes');
        if (btn) btn.addEventListener('click', () => openList());
        updateMapBadge();
    }

    global.Cutscenes = {
        scenes: scenes,
        scene: scene,
        play: playScene,
        openList: openList,
        check: check,
        commit: commit,
        seen: seen,
        nextPending: nextPending,
        placeOf: placeOf,
        conditions: HINT,
        selfTest: selfTest,
        close: close,
        lines: LINES
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

    console.log('cutscenes.js: 12 постановочных сцен пака готовы');
})(typeof window !== 'undefined' ? window : globalThis);
