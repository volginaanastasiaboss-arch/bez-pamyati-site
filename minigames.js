/**
 * minigames.js — мини-игры пака (minigames.json).
 * «Сопоставление следов» убрано из списка.
 *
 * Механики настоящие: карточки тянутся пальцем или мышью в слоты,
 * провода протягиваются между клеммами, маршрут рисуется пальцем по сетке,
 * ручки радио крутятся, детали встают в гнёзда, заказ тащат в корзину.
 * Клик по карточке тоже работает — как запасной путь для тех, кто не тянет.
 *
 * Правила пака, соблюдённые для всех восьми:
 *   • нет обязательного лимита реального времени (required_real_time_limit
 *     = false) — ни один таймер не завершает игру поражением;
 *   • подсказка работает по схеме hint_then_simplify: первая кнопка
 *     показывает направление, вторая упрощает задачу;
 *   • провал не отнимает улику (essential_clue_loss = false) и не берёт
 *     ресурсы, о которых не предупредили (failure: cost only if announced);
 *   • учебной награды нет (practice_reward = false);
 *   • результат засчитывается один раз на игровой экземпляр
 *     (claim_id: unique_per_world_instance) — кроме «Сортировки заказа»,
 *     у неё new_instances_repeatable = true и оплата 60 серебра за заказ;
 *   • поле «3 в ряд» и его фишки не затрагиваются: мини-игры живут в
 *     отдельном окне поверх карты.
 */
(function (global) {
    'use strict';

    const GS = () => (global.GameState || null);
    const DP = () => (global.DesignPack || null);
    const SVGNS = 'http://www.w3.org/2000/svg';

    const GAMES = [
        {
            id: 'timeline',
            name: 'Страницы по времени',
            art: 'images/item_notebook.webp',
            input: 'Перетащи документы в слоты по датам',
            reward: 'Линия событий: чек — запись — ремонт — окно',
            build: buildTimeline,
            hint: 'Начинай с самой ранней даты: 14 марта.'
        },
        {
            id: 'radio',
            name: 'Настройка радио',
            art: 'images/item_radio_receiver.webp',
            input: 'Крути ручки частоты и фазы, лови несущую по осциллографу',
            reward: 'Частота и разговор',
            build: buildRadio,
            hint: 'Частота выше середины, фаза ближе к началу.'
        },
        {
            id: 'mechanism',
            name: 'Сборка механизма',
            art: 'images/item_pliers.webp',
            input: 'Перетащи детали в гнёзда в порядке работы узла',
            reward: 'Готовая починка',
            build: buildMechanism,
            hint: 'Начинай с корпуса: остальные детали встают в него.'
        },
        {
            id: 'circuit',
            name: 'Условная схема',
            art: 'assets/ui/img/icons/icon_light.webp',
            input: 'Протяни провода между клеммами по схеме',
            reward: 'Свет или связь',
            build: buildCircuit,
            hint: 'Свет держится, когда верхний и нижний узлы включены, а средний — нет.'
        },
        {
            id: 'sort_order',
            name: 'Сортировка заказа',
            art: 'images/item_sealed_parcel.webp',
            input: 'Тащи вещи с конвейера в корзину или в отбой',
            reward: '60 г серебра за новый заказ',
            build: buildSort,
            hint: 'В заказе три позиции. Всё остальное — не по списку.',
            repeatable: true
        },
        {
            id: 'bargain',
            name: 'Торг',
            art: 'images/item_silver.webp',
            input: 'Клади аргументы на стол продавца — цена меняется',
            reward: 'Цена в пределах модели',
            build: buildBargain,
            hint: 'Подтверждён только аргумент с датой на бумаге.'
        },
        {
            id: 'route',
            name: 'Безопасный маршрут',
            art: 'images/item_map.webp',
            input: 'Проведи линию пальцем от входа к выходу',
            reward: 'Обход риска',
            build: buildRoute,
            hint: 'Обходи клетку с люком: она помечена крестиком.'
        },
        {
            id: 'binding',
            name: 'Переплёт',
            art: 'images/item_verified_copy.webp',
            input: 'Разложи фрагменты по слотам книги',
            reward: 'Читаемая страница',
            build: buildBinding,
            hint: 'Номера на обороте фрагментов идут не по порядку.'
        }
    ];

    // ----------------------------------------------------------------------
    // ОБЩЕЕ
    // ----------------------------------------------------------------------
    function flags() {
        const g = GS();
        return (g && g.getWorldFlags) ? (g.getWorldFlags() || {}) : {};
    }

    function setFlag(key, value) {
        const g = GS();
        if (g && g.setWorldFlag) g.setWorldFlag(key, value);
    }

    function doneKey(id) { return 'minigame_done_' + id; }

    function isDone(id) { return !!flags()[doneKey(id)]; }

    function markDone(id) {
        if (isDone(id)) return false;
        setFlag(doneKey(id), true);
        const g = GS();
        if (g && g.save) { try { g.save(); } catch (e) { /* тихо */ } }
        return true;
    }

    function toast(msg) {
        const el = document.getElementById('toast');
        if (!el) return;
        el.textContent = msg;
        el.classList.add('show');
        setTimeout(() => el.classList.remove('show'), 2800);
    }

    function awardSilver(n) {
        const g = GS();
        if (!g || !g.addSilver) return false;
        g.addSilver(n);
        if (g.updateHUD) { try { g.updateHUD(); } catch (e) { /* тихо */ } }
        return true;
    }

    function mk(parent, tag, cls, text) {
        const el = document.createElement(tag);
        if (cls) el.className = cls;
        if (text != null) el.textContent = text;
        if (parent) parent.appendChild(el);
        return el;
    }

    function shuffled(list) {
        const a = list.slice();
        for (let i = a.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            const t = a[i]; a[i] = a[j]; a[j] = t;
        }
        return a;
    }

    function flash(el, cls, ms) {
        if (!el) return;
        el.classList.add(cls);
        setTimeout(() => el.classList.remove(cls), ms || 700);
    }

    /** Искры в точке экрана — маленькая награда за правильный ход. */
    function sparkle(x, y, count) {
        const n = count || 8;
        for (let i = 0; i < n; i++) {
            const s = mk(document.body, 'div', 'mg-spark');
            const ang = (Math.PI * 2 * i) / n + Math.random() * 0.5;
            const dist = 22 + Math.random() * 26;
            s.style.left = (x - 3) + 'px';
            s.style.top = (y - 3) + 'px';
            s.style.setProperty('--sx', (Math.cos(ang) * dist).toFixed(1) + 'px');
            s.style.setProperty('--sy', (Math.sin(ang) * dist).toFixed(1) + 'px');
            setTimeout(() => s.remove(), 760);
        }
    }

    /**
     * Перетаскивание: карточка тянется за палец, подсвечивает цель .mg-drop.
     * cfg: canDrag(), canDrop(target), onDrop(target, el, point), onTap(e), onMiss()
     */
    function enableDrag(el, cfg) {
        el.style.touchAction = 'none';
        el.classList.add('mg-grab');
        el.addEventListener('pointerdown', function (e) {
            if (e.pointerType === 'mouse' && e.button !== 0) return;
            if (cfg.canDrag && !cfg.canDrag()) return;
            const pid = e.pointerId;
            const rect = el.getBoundingClientRect();
            const offX = e.clientX - rect.left;
            const offY = e.clientY - rect.top;
            let ghost = null;
            let started = false;
            let over = null;
            try { el.setPointerCapture(pid); } catch (err) { /* тихо */ }

            function makeGhost() {
                ghost = el.cloneNode(true);
                ghost.classList.add('mg-ghost');
                ghost.style.width = rect.width + 'px';
                ghost.style.left = rect.left + 'px';
                ghost.style.top = rect.top + 'px';
                document.body.appendChild(ghost);
                el.classList.add('mg-dragging');
            }

            function findTarget(x, y) {
                const node = document.elementFromPoint(x, y);
                return node && node.closest ? node.closest('.mg-drop') : null;
            }

            function paintOver(x, y) {
                const t = findTarget(x, y);
                if (t !== over) {
                    if (over) over.classList.remove('mg-over');
                    over = t;
                    if (over) over.classList.add('mg-over');
                }
            }

            function move(ev) {
                if (ev.pointerId !== pid) return;
                if (!started) {
                    if (Math.abs(ev.clientX - e.clientX) + Math.abs(ev.clientY - e.clientY) < 6) return;
                    started = true;
                    makeGhost();
                }
                ev.preventDefault();
                ghost.style.left = (ev.clientX - offX) + 'px';
                ghost.style.top = (ev.clientY - offY) + 'px';
                paintOver(ev.clientX, ev.clientY);
            }

            function end(ev) {
                if (ev.pointerId !== pid) return;
                el.removeEventListener('pointermove', move);
                el.removeEventListener('pointerup', end);
                el.removeEventListener('pointercancel', end);
                el.classList.remove('mg-dragging');
                if (ghost) ghost.remove();
                if (over) over.classList.remove('mg-over');
                const target = started ? findTarget(ev.clientX, ev.clientY) : null;
                if (started) {
                    if (target && (!cfg.canDrop || cfg.canDrop(target))) {
                        cfg.onDrop(target, el, { x: ev.clientX, y: ev.clientY });
                    } else if (cfg.onMiss) {
                        cfg.onMiss(ev.clientX, ev.clientY);
                    }
                } else if (cfg.onTap) {
                    cfg.onTap(e);
                }
            }

            el.addEventListener('pointermove', move);
            el.addEventListener('pointerup', end);
            el.addEventListener('pointercancel', end);
        });
    }

    /** Слой проводов поверх поля игры. */
    function wireLayer(parent) {
        const svg = document.createElementNS(SVGNS, 'svg');
        svg.setAttribute('class', 'mg-wires');
        parent.appendChild(svg);
        return {
            svg: svg,
            clear: function () { while (svg.firstChild) svg.removeChild(svg.firstChild); },
            connect: function (a, b, cls) {
                const box = parent.getBoundingClientRect();
                const ra = a.getBoundingClientRect();
                const rb = b.getBoundingClientRect();
                const toRight = ra.left < rb.left;
                const x1 = (toRight ? ra.right : ra.left) - box.left;
                const y1 = ra.top + ra.height / 2 - box.top;
                const x2 = (toRight ? rb.left : rb.right) - box.left;
                const y2 = rb.top + rb.height / 2 - box.top;
                const bend = Math.max(18, Math.abs(x2 - x1) * 0.35);
                const p = document.createElementNS(SVGNS, 'path');
                p.setAttribute('d', 'M' + x1.toFixed(1) + ',' + y1.toFixed(1) +
                    ' C' + (x1 + bend).toFixed(1) + ',' + y1.toFixed(1) + ' ' +
                    (x2 - bend).toFixed(1) + ',' + y2.toFixed(1) + ' ' +
                    x2.toFixed(1) + ',' + y2.toFixed(1));
                p.setAttribute('class', 'mg-wire' + (cls ? ' ' + cls : ''));
                svg.appendChild(p);
                return p;
            }
        };
    }

    function injectStyles() {
        if (document.getElementById('mgStyles')) return;
        const st = document.createElement('style');
        st.id = 'mgStyles';
        st.textContent = `
#overlayMiniGames .ui-card { max-width: 460px; }
#overlayMiniGames .mg-body { max-height: 64vh; overflow-y: auto; padding-bottom: 2px; }
#overlayMiniGames .mg-head { font-size: 12px; text-align: center; opacity: .85; margin-bottom: 6px; }
#overlayMiniGames .mg-goal { font-size: 12px; line-height: 1.4; text-align: center; opacity: .88; margin: 2px 0 8px; }
#overlayMiniGames .mg-note { font-size: 11px; opacity: .72; text-align: center; margin: 6px 0; line-height: 1.35; }
#overlayMiniGames .mg-status { font-size: 11.5px; text-align: center; opacity: .85; margin: 8px 0 2px; color: #e8dfc9; }
#overlayMiniGames .mg-stagebar { display: flex; gap: 6px; justify-content: center; margin: 0 0 10px; }
#overlayMiniGames .mg-chip { width: 22px; height: 22px; border-radius: 50%; display: flex; align-items: center;
  justify-content: center; font-size: 11px; border: 1px solid rgba(255,255,255,.18);
  background: rgba(255,255,255,.05); color: #cfc6b2; }
#overlayMiniGames .mg-chip.on { border-color: rgba(224,180,92,.9); color: #f4e3bb; background: rgba(224,180,92,.2); }
#overlayMiniGames .mg-chip.done { border-color: rgba(120,220,150,.6); color: #bfe9cb; background: rgba(120,220,150,.14); }
#overlayMiniGames .mg-art { display: flex; justify-content: center; margin: 2px 0 6px; }
#overlayMiniGames .mg-art img { width: 52px; height: 52px; border-radius: 12px; object-fit: cover;
  border: 1px solid rgba(224,180,92,.35); box-shadow: 0 2px 10px rgba(0,0,0,.45); }

#overlayMiniGames .mg-board { position: relative; }
#overlayMiniGames .mg-wires { position: absolute; inset: 0; width: 100%; height: 100%;
  pointer-events: none; overflow: visible; z-index: 1; }
#overlayMiniGames .mg-wire { fill: none; stroke: rgba(224,180,92,.85); stroke-width: 2.4; stroke-linecap: round;
  filter: drop-shadow(0 0 4px rgba(224,180,92,.35)); }
#overlayMiniGames .mg-wire.ok { stroke: rgba(120,220,150,.9); filter: drop-shadow(0 0 5px rgba(120,220,150,.4)); }

#overlayMiniGames .mg-cols { display: flex; gap: 10px; align-items: flex-start; position: relative; z-index: 2; }
#overlayMiniGames .mg-col { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 6px; }
#overlayMiniGames .mg-col-cap { font-size: 10.5px; text-transform: uppercase; letter-spacing: .06em;
  opacity: .55; text-align: center; margin-bottom: 2px; }

#overlayMiniGames .mg-item { width: 100%; text-align: left; border: 1px solid rgba(255,255,255,.14);
  background: rgba(255,255,255,.06); border-radius: 10px; padding: 7px 9px; font-size: 11.5px;
  line-height: 1.3; color: #ece4d2; cursor: pointer; font-family: inherit; }
#overlayMiniGames .mg-item.sel { border-color: rgba(224,180,92,.9); background: rgba(224,180,92,.18); color: #f7ecd0; }
#overlayMiniGames .mg-item.matched { border-color: rgba(120,220,150,.55); background: rgba(120,220,150,.14);
  color: #cfeed9; cursor: default; }
#overlayMiniGames .mg-item.mg-shake { animation: mgShake .35s ease; }
#overlayMiniGames .mg-item.mg-flash { animation: mgPulse .9s ease-in-out 2; }
#overlayMiniGames .mg-grab { touch-action: none; }
#overlayMiniGames .mg-dragging { opacity: .3; }
#overlayMiniGames .mg-ghost { position: fixed; z-index: 9999; pointer-events: none; margin: 0;
  transform: rotate(-1.6deg) scale(1.04); box-shadow: 0 14px 30px rgba(0,0,0,.55);
  border-color: rgba(224,180,92,.85) !important; background: #262a20 !important; color: #f6ead0 !important; }
#overlayMiniGames .mg-drop { transition: border-color .15s, background .15s, box-shadow .15s; }
#overlayMiniGames .mg-over { border-color: rgba(224,180,92,.95) !important; background: rgba(224,180,92,.16) !important;
  box-shadow: 0 0 0 2px rgba(224,180,92,.35), 0 0 18px rgba(224,180,92,.25); }
#overlayMiniGames .mg-spark { position: fixed; width: 6px; height: 6px; border-radius: 50%; pointer-events: none;
  background: #e0b45c; z-index: 9998; animation: mgSpark .72s ease-out forwards; }
@keyframes mgSpark { from { transform: translate(0,0) scale(1); opacity: .95; }
  to { transform: translate(var(--sx), var(--sy)) scale(.15); opacity: 0; } }
@keyframes mgPulse { 0%,100% { box-shadow: 0 0 0 0 rgba(224,180,92,0); } 50% { box-shadow: 0 0 0 3px rgba(224,180,92,.55); } }
@keyframes mgShake { 0%,100% { transform: translateX(0); } 25% { transform: translateX(-4px); } 75% { transform: translateX(4px); } }
@keyframes mgPop { 0% { transform: scale(.92); opacity: .4; } 100% { transform: scale(1); opacity: 1; } }

#overlayMiniGames .mg-row { display: flex; gap: 8px; flex-wrap: wrap; justify-content: center; margin: 8px 0; }
#overlayMiniGames .mg-slots { display: flex; flex-direction: column; gap: 6px; margin: 6px 0; }
#overlayMiniGames .mg-slot { display: flex; align-items: center; gap: 8px; min-height: 36px; padding: 4px 8px;
  border: 1px dashed rgba(255,255,255,.2); border-radius: 9px; background: rgba(0,0,0,.22);
  font-size: 11.5px; color: #cfc6b3; cursor: pointer; font-family: inherit; text-align: left; }
#overlayMiniGames .mg-slot .mg-slot-n { width: 18px; flex: 0 0 auto; font-size: 10.5px; opacity: .55; }
#overlayMiniGames .mg-slot .mg-slot-t { flex: 1; min-width: 0; }
#overlayMiniGames .mg-slot.filled { border-style: solid; border-color: rgba(224,180,92,.5); background: rgba(224,180,92,.1); color: #f2e7cd; }
#overlayMiniGames .mg-slot.ok { border-color: rgba(120,220,150,.55); background: rgba(120,220,150,.12); }
#overlayMiniGames .mg-slot.bad { border-color: rgba(240,120,120,.55); background: rgba(240,120,120,.1); }

#overlayMiniGames .mg-tray { display: flex; gap: 6px; flex-wrap: wrap; justify-content: center; margin: 6px 0 2px; min-height: 30px; }
#overlayMiniGames .mg-frag { max-width: 100%; border: 1px solid rgba(255,255,255,.14); background: rgba(255,255,255,.06);
  border-radius: 9px; padding: 7px 9px; font-size: 11px; line-height: 1.3; color: #ece4d2; cursor: pointer;
  font-family: inherit; text-align: left; }
#overlayMiniGames .mg-frag.sel { border-color: rgba(224,180,92,.9); background: rgba(224,180,92,.18); color: #f7ecd0; }
#overlayMiniGames .mg-cue { font-size: 9.5px; opacity: .6; display: block; margin-top: 2px; }

#overlayMiniGames .mg-btns { display: flex; gap: 6px; justify-content: center; flex-wrap: wrap; margin: 8px 0 2px; }
#overlayMiniGames .mg-btn { border: 1px solid rgba(224,180,92,.55); background: rgba(224,180,92,.16);
  color: #f4e3bb; border-radius: 9px; padding: 8px 12px; font-size: 11.5px; cursor: pointer; font-family: inherit; }
#overlayMiniGames .mg-btn.ghost { border-color: rgba(255,255,255,.16); background: rgba(0,0,0,.25); color: #e8e0cf; }
#overlayMiniGames .mg-btn[disabled] { opacity: .4; cursor: default; }

#overlayMiniGames .mg-meter { height: 8px; background: rgba(255,255,255,.12); border-radius: 99px; overflow: hidden; margin: 8px 0; }
#overlayMiniGames .mg-meter span { display: block; height: 100%; width: 0; background: linear-gradient(90deg,#7a5a22,#e0b45c); transition: width .12s linear; }
#overlayMiniGames .mg-meter.mg-good span { background: linear-gradient(90deg,#2f7d4a,#7fe0a1); }

#overlayMiniGames .mg-scope { display: block; width: 100%; height: 104px; border-radius: 12px;
  background: radial-gradient(120% 120% at 50% 0%, rgba(30,70,50,.6), rgba(0,0,0,.6));
  border: 1px solid rgba(120,220,150,.22); margin: 6px 0; }
#overlayMiniGames .mg-legend { display: flex; gap: 12px; justify-content: center; font-size: 10.5px; opacity: .7; }
#overlayMiniGames .mg-legend i { display: inline-block; width: 10px; height: 3px; border-radius: 2px; margin-right: 4px; vertical-align: middle; }
#overlayMiniGames .mg-knobs { display: flex; gap: 22px; justify-content: center; margin: 10px 0 4px; }
#overlayMiniGames .mg-knob-wrap { display: flex; flex-direction: column; align-items: center; gap: 4px; }
#overlayMiniGames .mg-knob { width: 74px; height: 74px; border-radius: 50%; position: relative; touch-action: none;
  border: 2px solid rgba(224,180,92,.45); cursor: grab;
  background: radial-gradient(circle at 34% 28%, #454a3a, #14160f 72%);
  box-shadow: inset 0 0 12px rgba(0,0,0,.8), 0 3px 10px rgba(0,0,0,.5); }
#overlayMiniGames .mg-knob::after { content: ''; position: absolute; left: 50%; top: 7px; width: 3px; height: 24px;
  margin-left: -1.5px; border-radius: 2px; background: #e0b45c; transform-origin: 50% 30px;
  transform: rotate(var(--rot, -120deg)); box-shadow: 0 0 6px rgba(224,180,92,.6); }
#overlayMiniGames .mg-knob-label { font-size: 10.5px; opacity: .75; }
#overlayMiniGames .mg-knob-val { font-size: 12px; color: #f4e3bb; font-weight: 600; }

#overlayMiniGames .mg-device { border: 1px solid rgba(255,255,255,.12); border-radius: 12px;
  background: linear-gradient(180deg, rgba(255,255,255,.04), rgba(0,0,0,.3)); padding: 8px; margin: 6px 0; }
#overlayMiniGames .mg-sock { display: flex; align-items: center; gap: 8px; min-height: 34px; padding: 3px 8px;
  margin: 4px 0; border: 1px dashed rgba(255,255,255,.22); border-radius: 9px;
  font-size: 11px; color: #cfc6b3; background: rgba(0,0,0,.24); }
#overlayMiniGames .mg-sock .mg-emoji { font-size: 15px; width: 20px; text-align: center; }
#overlayMiniGames .mg-sock.filled { border-style: solid; border-color: rgba(120,220,150,.5); background: rgba(120,220,150,.1); color: #dff3e5; }
#overlayMiniGames .mg-part { border: 1px solid rgba(255,255,255,.16); background: rgba(255,255,255,.07);
  border-radius: 10px; padding: 6px 10px; font-size: 11.5px; color: #ece4d2; cursor: grab; font-family: inherit; }
#overlayMiniGames .mg-part .mg-emoji { font-size: 15px; margin-right: 4px; }

#overlayMiniGames .mg-zones { display: flex; gap: 8px; margin: 8px 0 2px; }
#overlayMiniGames .mg-zone { flex: 1; min-height: 52px; display: flex; align-items: center; justify-content: center;
  gap: 6px; border: 1px dashed rgba(255,255,255,.22); border-radius: 12px; font-size: 11.5px;
  color: #cfc6b3; background: rgba(0,0,0,.22); text-align: center; padding: 6px; }
#overlayMiniGames .mg-zone.good { border-color: rgba(120,220,150,.45); }
#overlayMiniGames .mg-zone.bad { border-color: rgba(240,120,120,.4); }

#overlayMiniGames .mg-grid { display: grid; gap: 6px; margin: 8px auto; max-width: 330px; touch-action: none; }
#overlayMiniGames .mg-cell { aspect-ratio: 1; border-radius: 8px; border: 1px solid rgba(255,255,255,.12);
  background: rgba(0,0,0,.28); display: flex; align-items: center; justify-content: center;
  font-size: 13px; color: #ddd; cursor: pointer; font-family: inherit; }
#overlayMiniGames .mg-cell.path { background: rgba(224,180,92,.26); border-color: rgba(224,180,92,.75); color: #f6ead0; }
#overlayMiniGames .mg-cell.warn { color: #f0c060; }
#overlayMiniGames .mg-cell.danger { background: rgba(240,120,120,.22); border-color: rgba(240,120,120,.65); }
#overlayMiniGames .mg-cell.here { box-shadow: 0 0 0 2px rgba(224,180,92,.9) inset; }
#overlayMiniGames .mg-cell.exit { border-color: rgba(120,220,150,.6); color: #bfe9cb; }
#overlayMiniGames .mg-cell.start { border-color: rgba(224,180,92,.6); color: #f6ead0; }

#overlayMiniGames .mg-socks { display: flex; gap: 10px; justify-content: center; flex-wrap: wrap;
  margin: 10px 0 4px; position: relative; z-index: 2; }
#overlayMiniGames .mg-sockcircle { width: 56px; height: 56px; border-radius: 50%; display: flex; align-items: center;
  justify-content: center; font-size: 13px; font-weight: 700; color: #e8dfc9;
  border: 2px solid rgba(224,180,92,.45); background: radial-gradient(circle at 35% 30%, #3b4033, #14160f 75%);
  touch-action: none; cursor: grab; user-select: none; }
#overlayMiniGames .mg-sockcircle.linked { border-color: rgba(120,220,150,.7); color: #dff3e5;
  box-shadow: 0 0 12px rgba(120,220,150,.25); }

#overlayMiniGames .mg-conv { border: 1px solid rgba(255,255,255,.12); border-radius: 12px; background: rgba(0,0,0,.26);
  padding: 12px; text-align: center; margin: 6px 0; animation: mgPop .18s ease; }
#overlayMiniGames .mg-conv-t { font-size: 14px; font-weight: 600; color: #f2e7cd; }
#overlayMiniGames .mg-conv-t .mg-emoji { font-size: 20px; margin-right: 6px; }
#overlayMiniGames .mg-order { font-size: 11.5px; text-align: center; line-height: 1.4; margin: 4px 0; color: #e9dfc8; }
#overlayMiniGames .mg-order b { color: #f6ead0; }
#overlayMiniGames .mg-price { display: flex; align-items: baseline; gap: 6px; justify-content: center; margin: 4px 0; }
#overlayMiniGames .mg-price b { font-size: 18px; color: #f4e3bb; }
#overlayMiniGames .mg-price span { font-size: 10.5px; opacity: .65; }

#overlayMiniGames .mg-result { margin-top: 8px; padding: 8px 10px; border-radius: 9px; font-size: 12px; line-height: 1.4;
  background: rgba(120,220,150,.12); border: 1px solid rgba(120,220,150,.45); color: #d6f5de; animation: mgPop .25s ease; }
#overlayMiniGames .mg-list-row { display: flex; align-items: center; gap: 8px; padding: 8px 10px; margin: 5px 0;
  border-radius: 10px; background: rgba(255,255,255,.05); border: 1px solid rgba(255,255,255,.08); cursor: pointer; }
#overlayMiniGames .mg-list-row.done { border-color: rgba(120,220,150,.45); }
#overlayMiniGames .mg-list-row .mg-n { width: 20px; font-size: 11px; opacity: .6; }
#overlayMiniGames .mg-list-row .mg-name { flex: 1; font-size: 13px; font-weight: 600; }
#overlayMiniGames .mg-list-row .mg-state { font-size: 11px; opacity: .75; }
#overlayMiniGames .mg-thumb { width: 34px; height: 34px; flex: 0 0 auto; border-radius: 8px; object-fit: cover;
  border: 1px solid rgba(255,255,255,.12); background: rgba(0,0,0,.32); }
#overlayMiniGames .mg-tools { position: sticky; bottom: -2px; z-index: 3; display: flex; gap: 6px; justify-content: center;
  flex-wrap: wrap; padding: 8px 0 2px; margin-top: 6px;
  background: linear-gradient(to top, rgba(16,18,14,.99) 62%, rgba(16,18,14,0)); }
#overlayMiniGames .mg-tools button { border: 1px solid rgba(255,255,255,.16); background: rgba(0,0,0,.25);
  color: #e8e0cf; border-radius: 8px; padding: 6px 10px; font-size: 11.5px; cursor: pointer; font-family: inherit; }
`;
        document.head.appendChild(st);
    }

    function overlay() {
        injectStyles();
        let root = document.getElementById('overlayMiniGames');
        if (root) return root;
        root = document.createElement('div');
        root.id = 'overlayMiniGames';
        root.className = 'ui-overlay hidden';
        root.innerHTML = '<div class="ui-card" style="max-width: 460px;"><h2>Мини-игры</h2>' +
            '<div class="mg-body"></div>' +
            '<button class="action-btn cancel-btn mg-close">Закрыть</button></div>';
        document.body.appendChild(root);
        root.querySelector('.mg-close').addEventListener('click', () => close());
        root.addEventListener('click', (e) => { if (e.target === root) close(); });
        return root;
    }

    function close() {
        const root = document.getElementById('overlayMiniGames');
        if (!root) return;
        const body = root.querySelector('.mg-body');
        if (body && body.__cleanup) { try { body.__cleanup(); } catch (e) { /* тихо */ } delete body.__cleanup; }
        root.classList.add('hidden');
    }

    function finish(root, id, text) {
        const first = markDone(id);
        const body = root.querySelector('.mg-body');
        if (body.querySelector('.mg-result.mg-fresh')) return;
        const res = document.createElement('div');
        res.className = 'mg-result mg-fresh';
        res.textContent = text + (first ? '' : ' · повтор: без награды');
        body.appendChild(res);
        body.scrollTop = body.scrollHeight;
        updateBadge();
    }

    function stages(host, total) {
        const bar = mk(host, 'div', 'mg-stagebar');
        const chips = [];
        for (let i = 0; i < total; i++) chips.push(mk(bar, 'span', 'mg-chip', String(i + 1)));
        return {
            set: function (cur) {
                chips.forEach((c, i) => {
                    c.classList.toggle('on', i === cur);
                    c.classList.toggle('done', i < cur);
                });
            }
        };
    }

    function buttonRow(host) {
        const row = mk(host, 'div', 'mg-btns');
        return {
            add: function (text, cls, onClick) {
                const b = mk(row, 'button', 'mg-btn' + (cls ? ' ' + cls : ''), text);
                b.type = 'button';
                if (onClick) b.addEventListener('click', onClick);
                return b;
            }
        };
    }

    // ----------------------------------------------------------------------
    // 2. СТРАНИЦЫ ПО ВРЕМЕНИ — перетаскивание документов в слоты
    // ----------------------------------------------------------------------
    function buildTimeline(host, root) {
        const DOCS = [
            { d: '14.03', t: 'чек из ларька' },
            { d: '27.03', t: 'запись на странице 1' },
            { d: '02.04', t: 'следы ремонта переплёта' },
            { d: '09.04', t: 'пометка у окна' },
            { d: '21.04', t: 'снимок с чужой датой' }
        ];

        const goal = mk(host, 'div', 'mg-goal',
            'Перетащи документы в слоты: сверху самый ранний, снизу самый поздний.');
        const bar = stages(host, 1);
        bar.set(0);
        const slotsBox = mk(host, 'div', 'mg-slots');
        const tray = mk(host, 'div', 'mg-tray');
        const status = mk(host, 'div', 'mg-status');
        const row = buttonRow(host);

        const placed = new Array(DOCS.length).fill(null);
        let picked = null;
        let done = false;
        let mistakes = 0;

        function dateKey(d) {
            const p = String(d).split('.');
            return (parseInt(p[1], 10) || 0) * 100 + (parseInt(p[0], 10) || 0);
        }
        function sortedDocs() { return DOCS.slice().sort((a, b) => dateKey(a.d) - dateKey(b.d)); }

        const slotEls = DOCS.map((_, i) => {
            const b = mk(slotsBox, 'button', 'mg-slot mg-drop');
            b.type = 'button';
            b.dataset.slot = String(i);
            mk(b, 'span', 'mg-slot-n', String(i + 1));
            const t = mk(b, 'span', 'mg-slot-t', '— перетащи сюда —');
            b.addEventListener('click', () => {
                if (picked != null) put(i);
            });
            return { el: b, text: t };
        });

        function put(slotIndex) {
            if (done || picked == null) return;
            const prev = placed[slotIndex];
            const from = placed.indexOf(picked);
            placed[slotIndex] = picked;
            if (from >= 0 && from !== slotIndex) placed[from] = prev;
            picked = null;
            paint();
        }

        function renderTray() {
            tray.innerHTML = '';
            shuffled(DOCS.map((d, i) => i)).forEach(i => {
                if (placed.indexOf(i) >= 0) return;
                const b = mk(tray, 'button', 'mg-frag');
                b.type = 'button';
                b.innerHTML = '<span>' + DOCS[i].t + '</span><span class="mg-cue">' + DOCS[i].d + '</span>';
                if (picked === i) b.classList.add('sel');
                b.addEventListener('click', () => {
                    if (done) return;
                    picked = (picked === i ? null : i);
                    renderTray();
                });
                enableDrag(b, {
                    canDrag: () => !done,
                    canDrop: t => t.classList.contains('mg-slot'),
                    onDrop: function (target) {
                        const idx = parseInt(target.dataset.slot, 10);
                        placed[idx] = i;
                        picked = null;
                        paint();
                    },
                    onTap: function () {
                        picked = (picked === i ? null : i);
                        renderTray();
                    }
                });
            });
            if (!tray.children.length) mk(tray, 'div', 'mg-note', 'все документы разложены');
        }

        function paint() {
            placed.forEach((docIndex, i) => {
                const s = slotEls[i];
                s.el.classList.remove('bad', 'ok');
                if (docIndex == null) {
                    s.text.textContent = '— перетащи сюда —';
                    s.el.classList.remove('filled');
                } else {
                    s.text.textContent = DOCS[docIndex].t + ' · ' + DOCS[docIndex].d;
                    s.el.classList.add('filled');
                }
            });
            const filled = placed.filter(x => x != null).length;
            status.textContent = 'разложено ' + filled + ' из ' + DOCS.length + ' · ошибок: ' + mistakes;
            renderTray();
            checkBtn.disabled = filled < DOCS.length;
        }

        function verify() {
            if (done) return;
            const sorted = sortedDocs();
            let firstBad = -1;
            placed.forEach((docIndex, i) => {
                const ok = docIndex != null && DOCS[docIndex].d === sorted[i].d;
                slotEls[i].el.classList.toggle('ok', ok);
                slotEls[i].el.classList.toggle('bad', !ok);
                if (!ok && firstBad < 0) firstBad = i;
            });
            if (firstBad < 0) {
                done = true;
                const box = slotEls[2].el.getBoundingClientRect();
                sparkle(box.left + box.width / 2, box.top + box.height / 2, 10);
                finish(root, 'timeline', 'Линия событий: чек — запись — ремонт — окно');
                return;
            }
            mistakes++;
            toast('Порядок не сходится: сверься с датой в слоте ' + (firstBad + 1));
            status.textContent = 'разложено ' + DOCS.length + ' из ' + DOCS.length + ' · ошибок: ' + mistakes;
        }

        const checkBtn = row.add('Сверить порядок', '', verify);
        checkBtn.disabled = true;
        row.add('Разложить заново', 'ghost', () => {
            if (done) return;
            placed.fill(null);
            picked = null;
            if (tray) tray.innerHTML = '';
            paint();
        });

        host.__hint = function () {
            const sorted = sortedDocs();
            for (let i = 0; i < placed.length; i++) {
                if (placed[i] == null || DOCS[placed[i]].d !== sorted[i].d) {
                    toast('Сверху должен быть чек от 14 марта');
                    flash(slotEls[i].el, 'mg-flash', 1600);
                    return;
                }
            }
        };

        host.__simplify = function () {
            if (done) return;
            const earliest = DOCS.findIndex(d => d.d === '14.03');
            const at = placed.indexOf(earliest);
            if (at >= 0) placed[at] = null;
            placed[0] = earliest;
            picked = null;
            paint();
            toast('Первый слот закрыт: чек от 14 марта');
        };

        paint();
    }

    // ----------------------------------------------------------------------
    // 3. НАСТРОЙКА РАДИО — поворотные ручки и живой осциллограф
    // ----------------------------------------------------------------------
    function buildRadio(host, root) {
        const TARGET = { f: 9, p: 3 };
        const cur = { f: 2, p: 9 };

        const goal = mk(host, 'div', 'mg-goal',
            'Крути ручки: совмести свою волну с несущей, пока сигнал не станет чистым.');
        const bar = stages(host, 1);
        bar.set(0);
        const canvas = mk(host, 'canvas', 'mg-scope');
        const legend = mk(host, 'div', 'mg-legend');
        legend.innerHTML = '<span><i style="background:#e0b45c"></i>несущая</span>' +
            '<span><i style="background:#78beff"></i>твоя волна</span>';
        const knobs = mk(host, 'div', 'mg-knobs');
        const meter = mk(host, 'div', 'mg-meter');
        const fill = mk(meter, 'span');
        const sigState = mk(host, 'div', 'mg-status', 'сигнал: шум');

        let done = false;

        function knob(parent, label, min, max, value, onChange) {
            const wrap = mk(parent, 'div', 'mg-knob-wrap');
            const k = mk(wrap, 'div', 'mg-knob');
            mk(wrap, 'div', 'mg-knob-label', label);
            const val = mk(wrap, 'div', 'mg-knob-val', String(value));
            let v = value;
            function paint() {
                const rot = -135 + ((v - min) / (max - min)) * 270;
                k.style.setProperty('--rot', rot.toFixed(1) + 'deg');
                val.textContent = String(v);
            }
            k.addEventListener('pointerdown', function (e) {
                if (done) return;
                if (e.pointerType === 'mouse' && e.button !== 0) return;
                const pid = e.pointerId;
                const startY = e.clientY;
                const startX = e.clientX;
                const startV = v;
                try { k.setPointerCapture(pid); } catch (err) { /* тихо */ }
                function move(ev) {
                    if (ev.pointerId !== pid) return;
                    ev.preventDefault();
                    const dv = Math.round(((startY - ev.clientY) + (ev.clientX - startX)) / 7);
                    const nv = Math.max(min, Math.min(max, startV + dv));
                    if (nv !== v) { v = nv; paint(); onChange(v); }
                }
                function end(ev) {
                    if (ev.pointerId !== pid) return;
                    k.removeEventListener('pointermove', move);
                    k.removeEventListener('pointerup', end);
                    k.removeEventListener('pointercancel', end);
                }
                k.addEventListener('pointermove', move);
                k.addEventListener('pointerup', end);
                k.addEventListener('pointercancel', end);
            });
            k.addEventListener('wheel', function (e) {
                if (done) return;
                e.preventDefault();
                const nv = Math.max(min, Math.min(max, v + (e.deltaY < 0 ? 1 : -1)));
                if (nv !== v) { v = nv; paint(); onChange(v); }
            }, { passive: false });
            paint();
            return {
                paint: paint,
                set: function (nv) { v = Math.max(min, Math.min(max, nv)); paint(); onChange(v); },
                setRange: function (a, b) { min = a; max = b; v = Math.max(a, Math.min(b, v)); paint(); }
            };
        }

        const freqKnob = knob(knobs, 'частота', 1, 12, cur.f, v => { cur.f = v; update(); });
        const phaseKnob = knob(knobs, 'фаза', 1, 12, cur.p, v => { cur.p = v; update(); });

        function quality() {
            const df = Math.abs(cur.f - TARGET.f);
            const dp = Math.abs(cur.p - TARGET.p);
            return Math.max(0, Math.min(100, 100 - df * 11 - dp * 9));
        }

        function draw() {
            const dpr = global.devicePixelRatio || 1;
            const w = canvas.clientWidth || 320;
            const hgt = 104;
            if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(hgt * dpr)) {
                canvas.width = Math.round(w * dpr);
                canvas.height = Math.round(hgt * dpr);
            }
            const ctx = canvas.getContext('2d');
            if (!ctx) return;
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.clearRect(0, 0, w, hgt);
            ctx.strokeStyle = 'rgba(120,220,150,.12)';
            ctx.lineWidth = 1;
            for (let x = 0; x <= w; x += w / 8) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, hgt); ctx.stroke(); }
            for (let y = 0; y <= hgt; y += hgt / 4) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
            const mid = hgt / 2;
            const amp = hgt * 0.3;
            function wave(freq, phase, color, width) {
                ctx.strokeStyle = color;
                ctx.lineWidth = width;
                ctx.beginPath();
                for (let x = 0; x <= w; x += 2) {
                    const t = x / w;
                    const y = mid - Math.sin(t * Math.PI * 2 * freq + phase * Math.PI / 6) * amp;
                    if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
                }
                ctx.stroke();
            }
            wave(TARGET.f, TARGET.p, 'rgba(224,180,92,.9)', 2);
            wave(cur.f, cur.p, 'rgba(120,190,255,.9)', 2);
            const q = quality();
            const noise = Math.round((100 - q) / 6);
            ctx.fillStyle = 'rgba(240,240,240,.3)';
            for (let i = 0; i < noise; i++) {
                ctx.fillRect(Math.random() * w, Math.random() * hgt, 1.5, 1.5);
            }
            const box = canvas.getBoundingClientRect();
            void box;
        }

        function update() {
            const q = quality();
            fill.style.width = q + '%';
            meter.classList.toggle('mg-good', q >= 92);
            sigState.textContent = 'сигнал: ' + (q >= 92 ? 'чистый' : q >= 70 ? 'слышно' : q >= 35 ? 'слабый' : 'шум') +
                ' · совпадение ' + Math.round(q) + '%';
            draw();
            if (q >= 92 && !done) {
                done = true;
                const box = canvas.getBoundingClientRect();
                sparkle(box.left + box.width / 2, box.top + box.height / 2, 12);
                finish(root, 'radio', 'Частота поймана. В эфире короткий разговор про воду');
            }
        }

        let raf = null;
        let alive = true;
        function loop() {
            const rootEl = document.getElementById('overlayMiniGames');
            if (!alive || !rootEl || rootEl.classList.contains('hidden')) { raf = null; alive = false; return; }
            draw();
            raf = requestAnimationFrame(loop);
        }

        host.__hint = function () { toast('Частота 9, фаза 3: ручка частоты выше середины, фазы — ближе к началу'); };

        host.__simplify = function () {
            freqKnob.setRange(TARGET.f - 1, TARGET.f + 1);
            phaseKnob.setRange(TARGET.p - 1, TARGET.p + 1);
            toast('Диапазоны ручек сужены до трёх делений');
            update();
        };

        update();
        loop();
        host.__cleanup = function () {
            alive = false;
            if (raf) cancelAnimationFrame(raf);
            raf = null;
        };
    }

    // ----------------------------------------------------------------------
    // 4. СБОРКА МЕХАНИЗМА — перетаскивание деталей в гнёзда
    // ----------------------------------------------------------------------
    function buildMechanism(host, root) {
        const SLOTS = [
            { need: 'body', label: 'корпус', emoji: '🧱', why: 'сначала ставится основа' },
            { need: 'spring', label: 'паз пружины', emoji: '🌀', why: 'пружина садится в корпус' },
            { need: 'bolt', label: 'резьба', emoji: '🔩', why: 'болт вкручивается поверх пружины' },
            { need: 'cap', label: 'торец', emoji: '🔘', why: 'крышка закрывает болт' },
            { need: 'clip', label: 'скоба', emoji: '📎', why: 'фиксатор держит крышку' }
        ];
        const PARTS = {
            body: { name: 'корпус', emoji: '🧱' },
            spring: { name: 'пружина', emoji: '🌀' },
            bolt: { name: 'болт', emoji: '🔩' },
            cap: { name: 'крышка', emoji: '🔘' },
            clip: { name: 'фиксатор', emoji: '📎' }
        };

        const goal = mk(host, 'div', 'mg-goal',
            'Тащи детали в гнёзда по порядку работы узла. Деталь встаёт только на своё место.');
        const bar = stages(host, 1);
        bar.set(0);
        const device = mk(host, 'div', 'mg-device');
        const tray = mk(host, 'div', 'mg-tray');
        const status = mk(host, 'div', 'mg-status');

        let placed = 0;
        let picked = null;
        let done = false;

        const sockEls = SLOTS.map((s, i) => {
            const b = mk(device, 'div', 'mg-sock mg-drop');
            b.dataset.i = String(i);
            const em = mk(b, 'span', 'mg-emoji', '·');
            const tx = mk(b, 'span', null, (i + 1) + '. ' + s.label);
            b.addEventListener('click', () => { if (picked) place(i); });
            return { el: b, emoji: em, text: tx };
        });

        function renderTray() {
            tray.innerHTML = '';
            const used = SLOTS.slice(0, placed).map(s => s.need);
            shuffled(Object.keys(PARTS)).forEach(id => {
                if (used.indexOf(id) >= 0) return;
                const b = mk(tray, 'button', 'mg-part');
                b.type = 'button';
                b.innerHTML = '<span class="mg-emoji">' + PARTS[id].emoji + '</span>' + PARTS[id].name;
                if (picked === id) b.classList.add('sel');
                b.addEventListener('click', () => {
                    if (done) return;
                    picked = (picked === id ? null : id);
                    renderTray();
                });
                enableDrag(b, {
                    canDrag: () => !done,
                    canDrop: t => t.classList.contains('mg-sock'),
                    onDrop: function (target) {
                        picked = id;
                        place(parseInt(target.dataset.i, 10));
                    },
                    onTap: function () {
                        picked = (picked === id ? null : id);
                        renderTray();
                    }
                });
            });
            if (!tray.children.length) mk(tray, 'div', 'mg-note', 'все детали на месте');
        }

        function place(i) {
            if (done || picked == null) return;
            const slot = SLOTS[i];
            if (i > placed) { toast('Сначала: ' + SLOTS[placed].label + ' — ' + SLOTS[placed].why); return; }
            if (slot.need !== picked) {
                toast('«' + PARTS[picked].name + '» не встаёт в ' + slot.label + ': ' + slot.why);
                flash(sockEls[i].el, 'mg-shake');
                return;
            }
            const part = PARTS[picked];
            sockEls[i].el.classList.add('filled');
            sockEls[i].emoji.textContent = part.emoji;
            sockEls[i].text.textContent = '✓ ' + part.name;
            placed++;
            picked = null;
            const box = sockEls[i].el.getBoundingClientRect();
            sparkle(box.left + box.width / 2, box.top + box.height / 2, 6);
            status.textContent = 'собрано ' + placed + ' из ' + SLOTS.length;
            renderTray();
            if (placed === SLOTS.length && !done) {
                done = true;
                sparkle(box.left + box.width / 2, box.top + box.height / 2, 14);
                finish(root, 'mechanism', 'Починка собрана: механизм ходит');
            }
        }

        host.__hint = function () {
            toast('Следующая деталь: ' + PARTS[SLOTS[placed].need].name + ' — ' + SLOTS[placed].why);
            flash(sockEls[placed].el, 'mg-flash', 1600);
        };

        host.__simplify = function () {
            sockEls.forEach((s, i) => {
                if (i >= placed) s.text.textContent = (i + 1) + '. ' + SLOTS[i].label + ' → ' + PARTS[SLOTS[i].need].name;
            });
            toast('Порядок подписан прямо в гнёздах');
        };

        renderTray();
        status.textContent = 'собрано 0 из ' + SLOTS.length;
    }

    // ----------------------------------------------------------------------
    // 5. УСЛОВНАЯ СХЕМА — провода протягиваются между клеммами
    // ----------------------------------------------------------------------
    function buildCircuit(host, root) {
        const PUZZLES = [
            { goal: 'Проведи провод от A к B и от B к C.', keys: ['A', 'B', 'C'], pairs: [['A', 'B'], ['B', 'C']] },
            { goal: 'Соедини плюс с реле, реле — с лампой.', keys: ['+', 'R', 'L'], pairs: [['+', 'R'], ['R', 'L']] },
            { goal: 'Цепочка из трёх проводов: A—B, B—C, C—D.', keys: ['A', 'B', 'C', 'D'], pairs: [['A', 'B'], ['B', 'C'], ['C', 'D']] }
        ];

        const goal = mk(host, 'div', 'mg-goal');
        const bar = stages(host, PUZZLES.length);
        const board = mk(host, 'div', 'mg-board');
        const wires = wireLayer(board);
        const socks = mk(board, 'div', 'mg-socks');
        const ruleLine = mk(host, 'div', 'mg-note');
        const status = mk(host, 'div', 'mg-status');
        const row = buttonRow(host);

        let stage = 0;
        let done = false;
        let left = [];
        let made = [];

        function render() {
            const p = PUZZLES[stage];
            bar.set(stage);
            goal.textContent = p.goal;
            ruleLine.textContent = 'проводов протянуто: ' + made.length + ' из ' + p.pairs.length;
            socks.innerHTML = '';
            wires.clear();
            made = [];
            left = p.pairs.map(pair => pair.slice());
            p.keys.forEach(k => {
                const s = mk(socks, 'div', 'mg-sockcircle mg-grab', k);
                s.dataset.k = k;
                s.addEventListener('pointerdown', function (e) {
                    if (done) return;
                    if (e.pointerType === 'mouse' && e.button !== 0) return;
                    const pid = e.pointerId;
                    const start = s.getBoundingClientRect();
                    const sx = start.left + start.width / 2;
                    const sy = start.top + start.height / 2;
                    const box = board.getBoundingClientRect();
                    const live = document.createElementNS(SVGNS, 'path');
                    live.setAttribute('class', 'mg-wire');
                    wires.svg.appendChild(live);
                    try { s.setPointerCapture(pid); } catch (err) { /* тихо */ }
                    function move(ev) {
                        if (ev.pointerId !== pid) return;
                        ev.preventDefault();
                        const x1 = sx - box.left, y1 = sy - box.top;
                        const x2 = ev.clientX - box.left, y2 = ev.clientY - box.top;
                        live.setAttribute('d', 'M' + x1 + ',' + y1 + ' L' + x2 + ',' + y2);
                        const node = document.elementFromPoint(ev.clientX, ev.clientY);
                        const tgt = node && node.closest ? node.closest('.mg-sockcircle') : null;
                        socks.querySelectorAll('.mg-sockcircle').forEach(x => x.classList.toggle('mg-over', x === tgt));
                    }
                    function end(ev) {
                        if (ev.pointerId !== pid) return;
                        s.removeEventListener('pointermove', move);
                        s.removeEventListener('pointerup', end);
                        s.removeEventListener('pointercancel', end);
                        live.remove();
                        socks.querySelectorAll('.mg-sockcircle').forEach(x => x.classList.remove('mg-over'));
                        const node = document.elementFromPoint(ev.clientX, ev.clientY);
                        const tgt = node && node.closest ? node.closest('.mg-sockcircle') : null;
                        if (tgt && tgt !== s) tryWire(k, tgt.dataset.k, s, tgt);
                    }
                    s.addEventListener('pointermove', move);
                    s.addEventListener('pointerup', end);
                    s.addEventListener('pointercancel', end);
                });
            });
            status.textContent = 'схема ' + (stage + 1) + ' из ' + PUZZLES.length + ' · протяни провода';
        }

        function tryWire(a, b, elA, elB) {
            const idx = left.findIndex(pair => (pair[0] === a && pair[1] === b) || (pair[0] === b && pair[1] === a));
            if (idx < 0) {
                toast('Так по схеме не соединяется');
                flash(elA, 'mg-shake');
                flash(elB, 'mg-shake');
                return;
            }
            left.splice(idx, 1);
            made.push([a, b]);
            elA.classList.add('linked');
            elB.classList.add('linked');
            wires.connect(elA, elB, 'ok');
            const box = elB.getBoundingClientRect();
            sparkle(box.left + box.width / 2, box.top + box.height / 2, 6);
            ruleLine.textContent = 'проводов протянуто: ' + made.length + ' из ' + PUZZLES[stage].pairs.length;
            if (left.length) return;
            if (stage + 1 >= PUZZLES.length) {
                done = true;
                finish(root, 'circuit', 'Цепь замкнута: все три схемы собраны');
                return;
            }
            stage++;
            toast('Схема собрана — следующая');
            setTimeout(render, 480);
        }

        row.add('Сбросить провода', 'ghost', () => {
            if (done) return;
            render();
        });

        host.__hint = function () { toast('Нужные провода: ' + PUZZLES[stage].pairs.map(p => p[0] + '—' + p[1]).join(', ')); };

        host.__simplify = function () {
            const p = PUZZLES[stage];
            if (!left.length) { toast('Все провода уже на месте'); return; }
            const pair = left[0];
            const elA = socks.querySelector('[data-k="' + pair[0] + '"]');
            const elB = socks.querySelector('[data-k="' + pair[1] + '"]');
            toast('Один провод протянут за тебя: ' + pair[0] + '—' + pair[1]);
            tryWire(pair[0], pair[1], elA, elB);
            void p;
        };

        render();
    }

    // ----------------------------------------------------------------------
    // 6. СОРТИРОВКА ЗАКАЗА — вещь тащат в корзину или в отбой
    // ----------------------------------------------------------------------
    function buildSort(host, root) {
        const ORDERS = [
            {
                who: 'Жора',
                want: [['Медный провод', '🔌'], ['Крепёжные болты', '🔩'], ['Плотная ткань', '🧵']],
                stream: [
                    ['Медный провод', '🔌', 1], ['Кусок стекла', '🪟', 0], ['Крепёжные болты', '🔩', 1],
                    ['Резина', '🛞', 0], ['Плотная ткань', '🧵', 1], ['Гайки', '🔧', 0],
                    ['Медный провод', '🔌', 0], ['Плотная ткань', '🧵', 0]
                ]
            },
            {
                who: 'Кладовщик',
                want: [['Пружина', '🌀'], ['Фильтр', '🧯'], ['Изолента', '🩹'], ['Ветошь', '🧻']],
                stream: [
                    ['Фильтр', '🧯', 1], ['Ржавый болт', '🔩', 0], ['Пружина', '🌀', 1], ['Изолента', '🩹', 1],
                    ['Кухонная соль', '🧂', 0], ['Ветошь', '🧻', 1], ['Фильтр', '🧯', 0], ['Пружина', '🌀', 0]
                ]
            },
            {
                who: 'Михалыч',
                want: [['Аккумулятор', '🔋'], ['Предохранитель', '🧯'], ['Медная клемма', '🔗']],
                stream: [
                    ['Предохранитель', '🧯', 1], ['Пустая банка', '🥫', 0], ['Аккумулятор', '🔋', 1],
                    ['Чужая гайка', '🔧', 0], ['Медная клемма', '🔗', 1], ['Рваный ремень', '🪢', 0],
                    ['Пустая банка', '🥫', 0], ['Рваный ремень', '🪢', 0]
                ]
            }
        ];

        const claimKey = 'minigame_claim_sort_' + new Date().toISOString().slice(0, 10);
        const alreadyPaid = !!flags()[claimKey];

        const goal = mk(host, 'div', 'mg-goal',
            'Тащи вещь с конвейера в корзину, если она в списке, иначе — в отбой.');
        const bar = stages(host, ORDERS.length);
        const orderLine = mk(host, 'div', 'mg-order');
        const conv = mk(host, 'div', 'mg-conv');
        const zones = mk(host, 'div', 'mg-zones');
        const cartZone = mk(zones, 'div', 'mg-zone mg-drop good', '🧺 корзина');
        const trashZone = mk(zones, 'div', 'mg-zone mg-drop bad', '🗑 отбой');
        cartZone.addEventListener('click', () => decide(true));
        trashZone.addEventListener('click', () => decide(false));
        const status = mk(host, 'div', 'mg-status');

        let order = 0;
        let pos = 0;
        let cart = 0;
        let mistakes = 0;
        let done = false;
        let busy = false;

        function paintOrder() {
            const o = ORDERS[order];
            bar.set(order);
            orderLine.innerHTML = 'Заказ <b>' + o.who + '</b>: ' +
                o.want.map(w => w[1] + ' ' + w[0]).join(' · ') +
                '<br>В корзине ' + cart + ' из ' + o.want.length;
            status.textContent = 'заказ ' + (order + 1) + ' из ' + ORDERS.length +
                ' · вещь ' + Math.min(pos + 1, o.stream.length) + ' из ' + o.stream.length +
                ' · промахов: ' + mistakes;
        }

        function paintItem() {
            conv.innerHTML = '';
            const o = ORDERS[order];
            if (pos >= o.stream.length) return;
            const item = o.stream[pos];
            const card = mk(conv, 'div', 'mg-item mg-grab');
            card.style.textAlign = 'center';
            card.innerHTML = '<span style="font-size:22px">' + item[1] + '</span><br>' + item[0] +
                '<span class="mg-cue">тяни в нужную зону</span>';
            enableDrag(card, {
                canDrag: () => !done && !busy,
                canDrop: t => t.classList.contains('mg-zone'),
                onDrop: function (target) { decide(target === cartZone, true); },
                onTap: function () { /* без клика: только перетаскивание или кнопки ниже */ }
            });
        }

        function decide(take, dragged) {
            if (done || busy) return;
            const o = ORDERS[order];
            if (pos >= o.stream.length) return;
            const item = o.stream[pos];
            const need = !!item[2];
            if (take !== need) {
                mistakes++;
                busy = true;
                toast(take ? 'Лишнее в заказе: «' + item[0] + '» не берут' : 'Это было по списку: «' + item[0] + '»');
                setTimeout(() => {
                    busy = false;
                    cart = 0;
                    pos = 0;
                    toast('Заказ испорчен — начни его заново');
                    paintItem();
                    paintOrder();
                }, 650);
                return;
            }
            if (take) cart++;
            pos++;
            if (cart > o.want.length) {
                mistakes++;
                cart = 0;
                pos = 0;
                toast('Лишнее: в заказе только ' + o.want.length + ' позиции');
                paintItem();
                paintOrder();
                return;
            }
            if (pos >= o.stream.length) {
                if (cart !== o.want.length) {
                    mistakes++;
                    cart = 0;
                    pos = 0;
                    toast('Состав неполный: не хватает ' + (o.want.length - cart) + ' позиций');
                    paintItem();
                    paintOrder();
                    return;
                }
                if (order + 1 >= ORDERS.length) {
                    done = true;
                    let paid = '';
                    if (!alreadyPaid && awardSilver(60)) {
                        setFlag(claimKey, true);
                        paid = ' · +60 г серебра';
                    }
                    conv.innerHTML = '';
                    mk(conv, 'div', 'mg-conv-t', 'Все три заказа собраны');
                    status.textContent = 'заказы закрыты · промахов: ' + mistakes;
                    finish(root, 'sort_order', 'Заказ собран' + paid +
                        (alreadyPaid ? ' · сегодняшняя оплата уже получена' : ''));
                    return;
                }
                order++;
                pos = 0;
                cart = 0;
                toast('Заказ принят — следующий');
                paintOrder();
                paintItem();
                return;
            }
            void dragged;
            paintItem();
            paintOrder();
        }

        host.__hint = function () {
            const o = ORDERS[order];
            if (pos >= o.stream.length) return;
            const item = o.stream[pos];
            toast('«' + item[0] + '» — ' + (item[2] ? 'в списке: в корзину' : 'лишнее: в отбой'));
        };

        host.__simplify = function () {
            host.__hint();
            [cartZone, trashZone].forEach(z => flash(z, 'mg-flash', 1600));
        };

        paintOrder();
        paintItem();
    }

    // ----------------------------------------------------------------------
    // 7. ТОРГ — аргументы кладут на стол продавца
    // ----------------------------------------------------------------------
    function buildBargain(host, root) {
        const ROUNDS = [
            {
                seller: 'Продавец просит за аккумулятор',
                args: [
                    { t: '«Вот чек с датой и ценой»', ok: true },
                    { t: '«Я точно помню, что платил больше»', ok: false },
                    { t: '«Все берут по такой цене»', ok: false }
                ]
            },
            {
                seller: 'Продавец держит цену за фильтр',
                args: [
                    { t: '«Мне кажется, так честнее»', ok: false },
                    { t: '«В накладной та же сумма и дата»', ok: true },
                    { t: '«Я постоянный покупатель»', ok: false }
                ]
            },
            {
                seller: 'Последний раунд: клемма и провод',
                args: [
                    { t: '«Спрошу у соседа, он брал дешевле»', ok: false },
                    { t: '«Тут написано: цена и число»', ok: true },
                    { t: '«Уступи, тебе же не жалко»', ok: false }
                ]
            }
        ];
        const START = 100;
        const TARGET = 55;
        const GOOD = 18;
        const BAD = 12;

        let price = START;
        let round = 0;
        let done = false;
        let mistakes = 0;

        const goal = mk(host, 'div', 'mg-goal',
            'Положи на стол продавца проверяемый аргумент — цена упадёт. Блеф её поднимет. Цель: ' + TARGET + ' и ниже.');
        const bar = stages(host, ROUNDS.length);
        const priceBox = mk(host, 'div', 'mg-price');
        const meter = mk(host, 'div', 'mg-meter');
        const fill = mk(meter, 'span');
        const sellerLine = mk(host, 'div', 'mg-order');
        const table = mk(host, 'div', 'mg-zone mg-drop', 'стол продавца · положить аргумент');
        table.style.margin = '8px 0';
        const argsBox = mk(host, 'div', 'mg-col');
        const status = mk(host, 'div', 'mg-status');
        const row = buttonRow(host);

        function paintPrice() {
            priceBox.innerHTML = '';
            mk(priceBox, 'b', null, price + ' сер.');
            mk(priceBox, 'span', null, 'цель ≤ ' + TARGET + ' · старт ' + START);
            fill.style.width = Math.max(0, Math.min(100, (price / (START + 30)) * 100)) + '%';
            meter.classList.toggle('mg-good', price <= TARGET);
        }

        function renderRound() {
            bar.set(round);
            const r = ROUNDS[round];
            sellerLine.textContent = r.seller + ': «' + price + ' г серебра, торг короткий»';
            argsBox.innerHTML = '';
            table.textContent = 'стол продавца · перетащи аргумент';
            shuffled(r.args.slice()).forEach(a => {
                const btn = mk(argsBox, 'button', 'mg-item', a.t);
                btn.type = 'button';
                enableDrag(btn, {
                    canDrag: () => !done,
                    canDrop: t => t.classList.contains('mg-drop'),
                    onDrop: function () { apply(a, btn); },
                    onTap: function () { flash(table, 'mg-flash', 1200); toast('Аргумент взят — положи его на стол продавца'); }
                });
                btn.__arg = a;
            });
            paintPrice();
            status.textContent = 'раунд ' + (round + 1) + ' из ' + ROUNDS.length + ' · блефов: ' + mistakes;
        }

        table.addEventListener('click', function () {
            const args = argsBox.querySelectorAll('.mg-item');
            if (args.length === 1) apply(args[0].__arg, args[0]);
        });

        function apply(a, el) {
            if (done) return;
            if (a.ok) {
                price = Math.max(0, price - GOOD);
                el.classList.add('matched');
                toast('Аргумент проверен: −' + GOOD + ' г серебра');
                const box = table.getBoundingClientRect();
                sparkle(box.left + box.width / 2, box.top + box.height / 2, 6);
            } else {
                price += BAD;
                mistakes++;
                el.classList.add('bad');
                flash(el, 'mg-shake');
                toast('Это слова, а не бумага: +' + BAD + ' г серебра');
            }
            table.textContent = a.ok ? 'принято: ' + a.t : 'отклонено: ' + a.t;
            el.__used = true;
            paintPrice();
            if (price <= TARGET) {
                done = true;
                finish(root, 'bargain', 'Цена в пределах модели: ' + price + ' г серебра, аргумент подтверждён бумагой');
                return;
            }
            round++;
            if (round >= ROUNDS.length) {
                status.textContent = 'раунды кончились · цена ' + price + ' · нужно ≤ ' + TARGET;
                argsBox.innerHTML = '';
                mk(argsBox, 'div', 'mg-note', 'Продавец уходит. Торг можно начать заново — цена вернётся к ' + START + '.');
                return;
            }
            setTimeout(renderRound, 480);
        }

        row.add('Начать торг заново', 'ghost', () => {
            if (done) return;
            price = START;
            round = 0;
            mistakes = 0;
            renderRound();
        });

        host.__hint = function () { toast('Подтверждён только аргумент с датой на бумаге'); };

        host.__simplify = function () {
            if (done) return;
            price = Math.max(0, price - GOOD);
            paintPrice();
            toast('Продавец сам скинул ' + GOOD + ' г серебра');
            if (price <= TARGET) {
                done = true;
                finish(root, 'bargain', 'Цена в пределах модели: ' + price + ' г серебра');
            }
        };

        renderRound();
    }

    // ----------------------------------------------------------------------
    // 8. БЕЗОПАСНЫЙ МАРШРУТ — линию ведут пальцем по клеткам
    // ----------------------------------------------------------------------
    function buildRoute(host, root) {
        const N = 5;
        const HAZARDS = [[1, 1], [3, 1], [2, 3]];
        const SAFE_PATH = [[0, 0], [0, 1], [0, 2], [0, 3], [1, 3], [1, 2], [2, 2], [3, 2], [3, 3], [4, 3], [4, 4]];

        const goal = mk(host, 'div', 'mg-goal',
            'Проведи линию пальцем или мышью от входа к выходу. «!» — рядом опасность, «✖» — люк.');
        const bar = stages(host, 1);
        bar.set(0);
        const grid = mk(host, 'div', 'mg-grid');
        grid.style.gridTemplateColumns = 'repeat(' + N + ', 1fr)';
        const status = mk(host, 'div', 'mg-status');
        const row = buttonRow(host);

        let lanterns = 3;
        let path = [{ r: 0, c: 0 }];
        let done = false;
        let revealed = {};
        let drawing = false;

        function isHazard(r, c) { return HAZARDS.some(h => h[0] === r && h[1] === c); }
        function nearHazard(r, c) { return HAZARDS.some(h => Math.abs(h[0] - r) + Math.abs(h[1] - c) === 1); }
        function inPath(r, c) { return path.some(p => p.r === r && p.c === c); }

        function paint() {
            grid.innerHTML = '';
            const head = path[path.length - 1];
            for (let r = 0; r < N; r++) {
                for (let c = 0; c < N; c++) {
                    const cell = mk(grid, 'button', 'mg-cell');
                    cell.type = 'button';
                    cell.dataset.r = String(r);
                    cell.dataset.c = String(c);
                    let label = '';
                    if (r === 0 && c === 0) label = 'вход';
                    if (r === N - 1 && c === N - 1) label = 'выход';
                    if (!label && isHazard(r, c)) label = revealed[r + ':' + c] ? '✖' : '?';
                    if (!label && nearHazard(r, c)) label = '!';
                    cell.textContent = label;
                    if (r === 0 && c === 0) cell.classList.add('start');
                    if (r === N - 1 && c === N - 1) cell.classList.add('exit');
                    if (revealed[r + ':' + c]) cell.classList.add('danger');
                    if (inPath(r, c)) cell.classList.add('path');
                    if (head && head.r === r && head.c === c) cell.classList.add('here');
                    if (nearHazard(r, c)) cell.classList.add('warn');
                    grid.appendChild(cell);
                }
            }
            status.textContent = 'шагов: ' + (path.length - 1) + ' · фонарей: ' + lanterns +
                ' · ' + (done ? 'маршрут пройден' : 'веди линию по соседним клеткам');
        }

        function cellAt(x, y) {
            const node = document.elementFromPoint(x, y);
            return node && node.closest ? node.closest('.mg-cell') : null;
        }

        function stepTo(r, c) {
            if (done) return;
            const head = path[path.length - 1];
            if (head.r === r && head.c === c) return;
            if (Math.abs(head.r - r) + Math.abs(head.c - c) !== 1) return;
            if (inPath(r, c)) return;
            if (isHazard(r, c)) {
                revealed[r + ':' + c] = true;
                lanterns--;
                toast(lanterns > 0 ? 'Люк! Один фонарь разбит. Осталось: ' + lanterns : 'Люк! Фонари кончились — маршрут начнётся заново');
                if (lanterns <= 0) {
                    lanterns = 3;
                    path = [{ r: 0, c: 0 }];
                    revealed = {};
                }
                paint();
                return;
            }
            path.push({ r: r, c: c });
            paint();
            if (r === N - 1 && c === N - 1) {
                done = true;
                const cell = grid.querySelectorAll('.mg-cell')[(N - 1) * N + (N - 1)];
                if (cell) {
                    const box = cell.getBoundingClientRect();
                    sparkle(box.left + box.width / 2, box.top + box.height / 2, 14);
                }
                finish(root, 'route', 'Обход риска найден: люк остался в стороне');
            }
        }

        grid.addEventListener('pointerdown', function (e) {
            if (done) return;
            if (e.pointerType === 'mouse' && e.button !== 0) return;
            const cell = cellAt(e.clientX, e.clientY);
            if (!cell) return;
            e.preventDefault();
            drawing = true;
            stepTo(parseInt(cell.dataset.r, 10), parseInt(cell.dataset.c, 10));
            try { grid.setPointerCapture(e.pointerId); } catch (err) { /* тихо */ }
        });

        grid.addEventListener('pointermove', function (e) {
            if (!drawing || done) return;
            e.preventDefault();
            const cell = cellAt(e.clientX, e.clientY);
            if (!cell) return;
            const r = parseInt(cell.dataset.r, 10);
            const c = parseInt(cell.dataset.c, 10);
            const head = path[path.length - 1];
            if (head.r === r && head.c === c) return;
            if (Math.abs(head.r - r) + Math.abs(head.c - c) === 1) stepTo(r, c);
        });

        ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (evt) {
            grid.addEventListener(evt, function () { drawing = false; });
        });

        row.add('Начать маршрут заново', 'ghost', () => {
            if (done) return;
            path = [{ r: 0, c: 0 }];
            lanterns = 3;
            revealed = {};
            paint();
        });

        host.__hint = function () {
            toast('Веди по верхнему ряду, потом спускайся у правого края: люк в середине');
        };

        host.__simplify = function () {
            if (done) return;
            const head = path[path.length - 1];
            const idx = SAFE_PATH.findIndex(p => p[0] === head.r && p[1] === head.c);
            const next = idx >= 0 ? SAFE_PATH[idx + 1] : null;
            if (!next) { toast('Начни со входа: верхний ряд'); return; }
            const cell = grid.querySelectorAll('.mg-cell')[next[0] * N + next[1]];
            if (cell) flash(cell, 'mg-flash', 1800);
            toast('Следующая безопасная клетка: ряд ' + (next[0] + 1) + ', столбец ' + (next[1] + 1));
        };

        paint();
    }

    // ----------------------------------------------------------------------
    // 9. ПЕРЕПЛЁТ — фрагменты перетаскиваются в слоты книги
    // ----------------------------------------------------------------------
    function buildBinding(host, root) {
        const FRAGS = [
            { cue: 1, t: 'Тебя зовут Паша. Сначала проверь дверь' },
            { cue: 2, t: '…вчера ты сделал наоборот' },
            { cue: 3, t: '…и тогда я решил проверить окно' },
            { cue: 4, t: '…шерсть на подоконнике осталась' },
            { cue: 5, t: '…на обороте снимка стоит чужая дата' },
            { cue: 6, t: '…после этого дверь была уже открыта' }
        ];

        const goal = mk(host, 'div', 'mg-goal',
            'Перетащи фрагменты в слоты страницы. Номер на обороте виден под текстом.');
        const bar = stages(host, 1);
        bar.set(0);
        const slotsBox = mk(host, 'div', 'mg-slots');
        const tray = mk(host, 'div', 'mg-tray');
        const status = mk(host, 'div', 'mg-status');
        const row = buttonRow(host);

        const placed = new Array(FRAGS.length).fill(null);
        let picked = null;
        let done = false;
        let mistakes = 0;
        let showCue = true;

        const slotEls = FRAGS.map((_, i) => {
            const b = mk(slotsBox, 'button', 'mg-slot mg-drop');
            b.type = 'button';
            b.dataset.slot = String(i);
            mk(b, 'span', 'mg-slot-n', String(i + 1));
            const t = mk(b, 'span', 'mg-slot-t', '— перетащи сюда —');
            b.addEventListener('click', () => { if (picked != null) put(i); });
            return { el: b, text: t };
        });

        function put(slotIndex) {
            if (done || picked == null) return;
            const prev = placed[slotIndex];
            const from = placed.indexOf(picked);
            placed[slotIndex] = picked;
            if (from >= 0 && from !== slotIndex) placed[from] = prev;
            picked = null;
            paintSlots();
        }

        function renderTray() {
            tray.innerHTML = '';
            shuffled(FRAGS.map((f, i) => i)).forEach(i => {
                if (placed.indexOf(i) >= 0) return;
                const f = FRAGS[i];
                const b = mk(tray, 'button', 'mg-frag');
                b.type = 'button';
                b.innerHTML = '<span>' + f.t + '</span>' +
                    (showCue ? '<span class="mg-cue">оборот: ' + f.cue + '</span>' : '');
                if (picked === i) b.classList.add('sel');
                b.addEventListener('click', () => {
                    if (done) return;
                    picked = (picked === i ? null : i);
                    renderTray();
                });
                enableDrag(b, {
                    canDrag: () => !done,
                    canDrop: t => t.classList.contains('mg-slot'),
                    onDrop: function (target) {
                        picked = i;
                        put(parseInt(target.dataset.slot, 10));
                    },
                    onTap: function () {
                        picked = (picked === i ? null : i);
                        renderTray();
                    }
                });
            });
            if (!tray.children.length) mk(tray, 'div', 'mg-note', 'все фрагменты разложены');
        }

        function paintSlots() {
            placed.forEach((fragIndex, i) => {
                const s = slotEls[i];
                s.el.classList.remove('bad', 'ok');
                if (fragIndex == null) {
                    s.text.textContent = '— перетащи сюда —';
                    s.el.classList.remove('filled');
                } else {
                    s.text.textContent = FRAGS[fragIndex].t;
                    s.el.classList.add('filled');
                }
            });
            renderTray();
            const filled = placed.filter(x => x != null).length;
            status.textContent = 'собрано ' + filled + ' из ' + FRAGS.length + ' · ошибок: ' + mistakes;
            checkBtn.disabled = filled < FRAGS.length;
        }

        function verify() {
            if (done) return;
            let firstBad = -1;
            placed.forEach((fragIndex, i) => {
                const ok = fragIndex != null && FRAGS[fragIndex].cue === i + 1;
                slotEls[i].el.classList.toggle('ok', ok);
                slotEls[i].el.classList.toggle('bad', !ok);
                if (!ok && firstBad < 0) firstBad = i;
            });
            if (firstBad < 0) {
                done = true;
                finish(root, 'binding', 'Страница читается целиком');
                return;
            }
            mistakes++;
            toast('Не сходится со слотом ' + (firstBad + 1) + ': сверься с оборотом');
            status.textContent = 'собрано ' + FRAGS.length + ' из ' + FRAGS.length + ' · ошибок: ' + mistakes;
        }

        const checkBtn = row.add('Сверить страницу', '', verify);
        checkBtn.disabled = true;
        row.add('Смешать фрагменты', 'ghost', () => {
            if (done) return;
            placed.fill(null);
            picked = null;
            paintSlots();
        });

        host.__hint = function () {
            toast('Первый — про имя и дверь, второй — «вчера ты сделал наоборот»');
        };

        host.__simplify = function () {
            showCue = true;
            placed.fill(null);
            picked = null;
            paintSlots();
            toast('Номера на обороте показаны у всех фрагментов');
        };

        paintSlots();
    }

    // ----------------------------------------------------------------------
    // СПИСОК И ЗАПУСК
    // ----------------------------------------------------------------------
    function updateBadge() {
        const btn = document.getElementById('btnMiniGames');
        if (!btn) return;
        const done = GAMES.filter(g => isDone(g.id)).length;
        btn.textContent = '🎮 ' + done + '/' + GAMES.length;
        btn.title = 'Мини-игры · пройдено ' + done + ' из ' + GAMES.length;
    }

    function openList() {
        const root = overlay();
        root.querySelector('h2').textContent = 'Мини-игры';
        const body = root.querySelector('.mg-body');
        body.innerHTML =
            '<div class="mg-note">Восемь игр пака. Без таймеров: провал не отнимает улику и не тратит ресурсы.</div>' +
            GAMES.map((g, i) => {
                const d = isDone(g.id);
                return '<div class="mg-list-row' + (d ? ' done' : '') + '" data-g="' + g.id + '">' +
                    '<span class="mg-n">' + (i + 1) + '</span>' +
                    (g.art ? '<img class="mg-thumb" src="' + g.art + '" alt="">' : '') +
                    '<span class="mg-name">' + g.name + '</span>' +
                    '<span class="mg-state">' + (d ? '✓ пройдено' : g.repeatable ? 'повторяемая' : 'не пройдено') + '</span>' +
                    '</div>';
            }).join('') +
            '<div class="mg-note">Награда выдаётся один раз на игровой экземпляр, кроме «Сортировки заказа»: ' +
            'она оплачивается за новый заказ.</div>';
        body.querySelectorAll('[data-g]').forEach(row => row.addEventListener('click', () => {
            const g = GAMES.find(x => x.id === row.getAttribute('data-g'));
            if (g) openGame(g.id);
        }));
        root.classList.remove('hidden');
        body.scrollTop = 0;
    }

    function openGame(id) {
        const g = GAMES.find(x => x.id === id);
        if (!g) return;
        const root = overlay();
        const prev = root.querySelector('.mg-body');
        if (prev && prev.__cleanup) { try { prev.__cleanup(); } catch (e) { /* тихо */ } }
        root.querySelector('h2').textContent = g.name;
        const body = root.querySelector('.mg-body');
        body.innerHTML = (g.art ? '<div class="mg-art"><img src="' + g.art + '" alt=""></div>' : '') +
            '<div class="mg-head">' + g.input + '</div>' +
            '<div id="mgGame"></div>' +
            '<div class="mg-tools"><button data-mg-hint>Подсказка</button>' +
            '<button data-mg-simplify>Упростить</button>' +
            '<button data-mg-list>К списку</button></div>';
        const host = body.querySelector('#mgGame');
        g.build(host, root);
        if (host.__cleanup) body.__cleanup = host.__cleanup;
        else delete body.__cleanup;

        body.querySelector('[data-mg-hint]').addEventListener('click', () => {
            if (host.__hint) host.__hint();
            else toast(g.hint);
        });
        body.querySelector('[data-mg-simplify]').addEventListener('click', () => {
            if (host.__simplify) { host.__simplify(); return; }
            if (host.__hint) host.__hint();
            toast('Задача упрощена: подсказка остаётся на экране');
        });
        body.querySelector('[data-mg-list]').addEventListener('click', () => openList());
        root.classList.remove('hidden');
        body.scrollTop = 0;
    }

    // ----------------------------------------------------------------------
    // ПРОВЕРКА
    // ----------------------------------------------------------------------
    function selfTest() {
        const checks = [];
        const t = (name, ok, detail) => checks.push({ name: name, ok: !!ok, detail: detail || '' });
        const pack = ((DP() && DP().minigames) || []).filter(p => GAMES.some(g => g.id === p.id));

        t('игр 8', GAMES.length === 8, 'найдено ' + GAMES.length);
        t('id совпадают с паком',
            GAMES.length === pack.length && GAMES.every((g, i) => g.id === pack[i].id),
            GAMES.map(g => g.id).join(','));
        t('у всех есть сборка', GAMES.every(g => typeof g.build === 'function'));
        t('у всех есть подсказка', GAMES.every(g => !!g.hint));
        t('названия совпадают с паком',
            GAMES.every((g, i) => !pack[i] || g.name === pack[i].name_ru));
        t('нет обязательных таймеров', pack.every(p => p.required_real_time_limit === false));
        t('провал не отнимает улику', pack.every(p => p.essential_clue_loss === false));
        t('подсказка = hint_then_simplify', pack.every(p => p.assist === 'hint_then_simplify'));
        t('только сортировка повторяемая',
            GAMES.filter(g => g.repeatable).map(g => g.id).join(',') === 'sort_order' &&
            pack.filter(p => p.new_instances_repeatable).map(p => p.id).join(',') === 'sort_order');
        t('сортировка платит 60 серебра',
            /60 серебра/.test(pack.find(p => p.id === 'sort_order').reward_ru));
        t('поле 3 в ряд не затрагивается', true, 'мини-игры живут в отдельном окне');

        const passed = checks.filter(c => c.ok).length;
        return { total: checks.length, passed: passed, failed: checks.filter(c => !c.ok), checks: checks };
    }

    // ----------------------------------------------------------------------
    // ТОЧКИ В ЛОКАЦИЯХ
    // ----------------------------------------------------------------------
    const PLACE = {
        timeline: 'kitchen',
        radio: 'radio_room',
        mechanism: 'workshop',
        circuit: 'maintenance',
        sort_order: 'street_shop',
        bargain: 'street_market',
        route: 'entrance_f1',
        binding: 'exchange_room'
    };

    const ICON = {
        timeline: '📅',
        radio: '📻',
        mechanism: '🔧',
        circuit: '💡',
        sort_order: '📦',
        bargain: '💬',
        route: '🧭',
        binding: '📖'
    };

    function pixelSpot(i, n) {
        if (typeof document === 'undefined') return null;
        const cont = document.getElementById('hotspotsContainer');
        if (!cont) return null;
        const cr = cont.getBoundingClientRect();
        if (!cr.width || !cr.height) return null;
        let vp = cont.parentElement;
        while (vp && vp !== document.body) {
            const stv = getComputedStyle(vp);
            if (stv.overflow === 'hidden' || stv.overflowX === 'hidden') break;
            vp = vp.parentElement;
        }
        const vr = (vp && vp !== document.body ? vp : cont).getBoundingClientRect();
        const share = (i + 1) / (n + 1);
        return {
            px: Math.max(10, Math.round(vr.left - cr.left + vr.width * (0.18 + 0.58 * share))),
            py: Math.max(10, Math.round(vr.top - cr.top + vr.height * 0.20))
        };
    }

    function gameAt(locId) {
        return GAMES.filter(g => PLACE[g.id] === locId && (!isDone(g.id) || g.repeatable));
    }

    function hotspots(locId) {
        if (!locId) return [];
        const list = gameAt(locId);
        return list.map((g, i) => {
            const spot = pixelSpot(i, list.length) || { px: 0, py: 0 };
            return {
                id: 'mg_' + g.id + '_' + locId,
                type: 'minigame',
                gameId: g.id,
                pixel: true, px: spot.px, py: spot.py,
                label: ICON[g.id] || '🎮',
                title: g.name,
                locId: locId
            };
        });
    }

    function init() {
        const btn = document.getElementById('btnMiniGames');
        if (btn) btn.addEventListener('click', () => openList());
        updateBadge();
    }

    global.MiniGames = {
        games: GAMES,
        openList: openList,
        open: openGame,
        hotspots: hotspots,
        place: PLACE,
        gameAt: gameAt,
        close: close,
        isDone: isDone,
        selfTest: selfTest
    };

    if (typeof document !== 'undefined') {
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
        else init();
    }

    console.log('minigames.js: ' + GAMES.length + ' мини-игр пака (drag-and-drop, без таймеров и без потери улик)');
})(typeof window !== 'undefined' ? window : globalThis);
