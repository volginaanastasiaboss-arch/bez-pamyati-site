/**
 * story_mods.js — сюжет, который ведёт вылазку, и экономика выживания.
 *
 * Три блока:
 *   БЛОК 1 — модификаторы вылазки от репутации, флагов и дома: только криты
 *            (Обрез/Серебряные пули), подсветка выгодного хода и пошлина.
 *            Число ходов модификаторы НЕ меняют — ни в плюс, ни в минус.
 *            Плюс экран сердца после победы (отдать / продать / оставить).
 *   БЛОК 3 — серебро как вторая валюта: обмен у Жоры по дневному курсу, дерево
 *            апгрейдов Михалыча, восстановленный дом как источник баффов,
 *            патрули Серых плащей на карте с пошлиной.
 *   БЛОК 4, п.14 — «Дневник Паши»: хроника вылазок без спойлеров (сюжетных
 *            записей и списков концовок в нём нет намеренно).
 *
 * Модуль не трогает внутренности match3.js: он читает GameState/HouseSystem/
 * WorldDB и вызывается из хуков, которые match3.js зовёт сам (см. m3/12
 * renderPreLevelMods/armOpening, m3/09 noteClear, m3/03 afterWinOverlay).
 */
(function (global) {
    'use strict';

    // ======================================================================
    // УТИЛИТЫ
    // ======================================================================
    const GS = () => (global.GameState || null);

    /** Ключ игрового дня (как в state.js) — курс Жоры и патрули живут «по дням» */
    function dayKey(now) {
        const d = new Date(now || Date.now());
        return d.getFullYear() + '-' +
            String(d.getMonth() + 1).padStart(2, '0') + '-' +
            String(d.getDate()).padStart(2, '0');
    }

    function hashStr(s) {
        let h = 0;
        for (let i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
        return Math.abs(h);
    }

    function toast(msg) {
        const el = document.getElementById('toast');
        if (!el) return;
        el.textContent = msg;
        el.classList.add('show');
        setTimeout(() => el.classList.remove('show'), 2400);
    }

    // ----------------------------------------------------------------------
    // СТИЛИ (в проекте уже есть прецедент — стили внедряются из JS)
    // ----------------------------------------------------------------------
    function injectStyles() {
        if (document.getElementById('smStyles')) return;
        const st = document.createElement('style');
        st.id = 'smStyles';
        st.textContent = `
.sm-section-title { font-size: 12px; letter-spacing: .04em; text-transform: uppercase;
    opacity: .7; margin: 10px 0 6px; text-align: center; }
.sm-row { display: flex; align-items: center; gap: 8px; padding: 7px 10px; margin: 5px 0;
    border-radius: 10px; background: rgba(0,0,0,.28); border: 1px solid rgba(255,255,255,.08); }
.sm-row .sm-ico { font-size: 17px; line-height: 1; }
.sm-row .sm-main { flex: 1; min-width: 0; }
.sm-row .sm-name { font-size: 13px; font-weight: 600; }
.sm-row .sm-hint { font-size: 11px; opacity: .72; }
.sm-row .sm-val { font-size: 12px; font-weight: 700; opacity: .9; white-space: nowrap; }
.sm-chip-row { display: flex; flex-wrap: wrap; gap: 5px; margin: 8px 0 2px; justify-content: center; }
.sm-chip { display: inline-flex; align-items: center; gap: 4px; font-size: 11px;
    padding: 4px 8px; border-radius: 999px; border: 1px solid rgba(255,255,255,.14);
    background: rgba(0,0,0,.3); }
.sm-chip.good { border-color: rgba(120,220,150,.55); color: #b8f3c9; }
.sm-chip.bad { border-color: rgba(240,120,120,.55); color: #ffc0c0; }
.sm-chip.neutral { border-color: rgba(150,190,255,.45); color: #cfe0ff; }
.sm-btn { border: none; border-radius: 10px; padding: 7px 12px; font-size: 12px; font-weight: 700;
    cursor: pointer; background: linear-gradient(180deg,#4a7fd6,#2f5aa8); color: #fff; }
.sm-btn:disabled { opacity: .45; cursor: default; }
.sm-btn.ghost { background: rgba(255,255,255,.12); }
.sm-btn.gold { background: linear-gradient(180deg,#e0a63a,#b47a18); }
.sm-card-actions { display: flex; gap: 8px; margin: 10px 0 6px; flex-wrap: wrap; justify-content: center; }
.sm-entry { border-radius: 10px; padding: 8px 10px; margin: 6px 0; font-size: 12px; line-height: 1.35;
    background: rgba(0,0,0,.26); border: 1px solid rgba(255,255,255,.08); }
.sm-entry .sm-entry-title { font-weight: 700; margin-bottom: 3px; }
.sm-entry .sm-entry-text { opacity: .85; }
.sm-progress { text-align: center; font-size: 12px; opacity: .82; margin-bottom: 4px; }
.sm-social-strip { text-align: center; font-size: 12px; opacity: .85; margin: 4px 0 8px; }
.sm-scroll { max-height: 56vh; overflow-y: auto; padding-right: 2px; }
.pirate-pin.is-patrolled .pin-dot {
    box-shadow: 0 0 0 2.5px #c9d3e0, 0 0 12px rgba(200,215,240,.8),
        2px 2px 0 rgba(0,0,0,.5), inset 0 1px 0 rgba(255,255,255,.18) !important; }
.pirate-pin.is-patrolled .pin-label::after { content: " 🛡"; }
`;
        document.head.appendChild(st);
    }

    // ----------------------------------------------------------------------
    // ОВЕРЛЕИ (создаются на месте, чтобы не раздувать index.html)
    // ----------------------------------------------------------------------
    function makeOverlay(id, title, tint) {
        let root = document.getElementById(id);
        if (root) return root;
        root = document.createElement('div');
        root.id = id;
        root.className = 'ui-overlay hidden';
        root.innerHTML =
            '<div class="ui-card" style="max-width: 420px; border-color: ' + (tint || 'var(--sky)') + ';">' +
            '<h2 style="color: ' + (tint || 'var(--sky)') + ';">' + title + '</h2>' +
            '<div class="sm-body"></div>' +
            '<button class="action-btn cancel-btn sm-close">Назад</button>' +
            '</div>';
        document.body.appendChild(root);
        root.querySelector('.sm-close').addEventListener('click', () => root.classList.add('hidden'));
        root.addEventListener('click', (e) => { if (e.target === root) root.classList.add('hidden'); });
        return root;
    }

    function overlayBody(root) { return root.querySelector('.sm-body'); }

    // ======================================================================
    // БЛОК 3 · ДОМ КАК ИСТОЧНИК БАФФОВ
    // ======================================================================
    /** Ходов здесь нет ни в одном баффе — только криты, подсказка, пошлина и серебро */
    const HOME_BUFFS = [
        { room: 'living_room', icon: '🛋️', title: 'Гостиная',   hint: 'выгодный ход подсвечен с самого старта' },
        { room: 'kitchen',     icon: '🍲', title: 'Кухня',      hint: '+1 заряд крита на каждой вылазке' },
        { room: 'bedroom',     icon: '🛏️', title: 'Спальня',    hint: '+1 сердце в рюкзак за победу' },
        { room: 'bathroom',    icon: '🚿', title: 'Ванная',     hint: 'смывает метки: пошлина вдвое меньше' },
        { room: 'toilet',      icon: '🚽', title: 'Туалет',     hint: '+2 серебра за победу' },
        { room: 'pantry',      icon: '🥫', title: 'Кладовая',   hint: '+5 серебра за победу' },
        { room: 'corridor',    icon: '🚪', title: 'Прихожая',   hint: 'патруль Серых плащей пропускает даром' },
        { room: 'workshop',    icon: '🔧', title: 'Мастерская', hint: 'Михалыч берёт на 25% меньше серебра' }
    ];

    function homeBuffState() {
        const H = global.HouseSystem;
        const out = {};
        HOME_BUFFS.forEach(b => {
            let on = false;
            try { on = !!(H && H.isRoomRestored && H.isRoomRestored(b.room)); } catch (e) { on = false; }
            out[b.room] = on;
        });
        return out;
    }

    // ======================================================================
    // БЛОК 1 · МОДИФИКАТОРЫ ВЫЛАЗКИ (без ходов)
    // ======================================================================
    /** Заряды критов: Обрез (первые добычи ×2) и Серебряные пули (матч 4+) */
    let openingBolts = 0;
    let harvestCharges = 0;

    /** Обучающие уровни модификаторами не трогаем */
    const TUTORIAL_LEVELS = 5;

    function computeMods() {
        const g = GS();
        const chips = [];
        const buffs = homeBuffState();
        const empty = {
            chips: chips, hint: false, bullets: 0, obrez: 0, toll: 0, silverBonus: 0,
            heartsPerWin: 1, buffs: buffs, people: 0, underground: 0, changed: 0
        };
        if (!g) return empty;

        const flags = g.getWorldFlags ? g.getWorldFlags() : {};
        const people = g.getReputationPeople ? g.getReputationPeople() : 0;
        const underground = g.getReputationUnderground ? g.getReputationUnderground() : 0;
        const changed = g.getReputationChanged ? g.getReputationChanged() : 0;

        // --- Криты ---
        const obrez = g.getUpgrade ? g.getUpgrade('obrez') : 0;
        const bullets = (g.getUpgrade ? g.getUpgrade('bullets') : 0) + (flags.silver_bullets ? 1 : 0);
        const tesak = g.getUpgrade ? g.getUpgrade('tesak') : 0;
        if (obrez > 0) {
            chips.push({ k: 'neutral', icon: '💥', text: '×2 добыча',
                hint: 'Обрез: первые ' + obrez + ' добычи идут вдвойне' });
        }
        if (bullets > 0) {
            chips.push({ k: 'neutral', icon: '🔫', text: '+1 за матч 4+',
                hint: 'Серебряные пули: линии 4+ дают лишнюю добычу' });
        }
        if (buffs.kitchen) {
            chips.push({ k: 'neutral', icon: '🍲', text: '+1 заряд',
                hint: 'Домашняя кухня: сытая рука — лишняя добыча' });
        }

        // --- Подсветка ---
        const hint = !!(buffs.living_room || flags.token_leva || flags.sivy_knows || flags.lis_ally);
        if (hint) {
            chips.push({ k: 'neutral', icon: '🔦', text: 'Подсветка',
                hint: buffs.living_room ? 'Дома светло: выгодный ход подсказан сразу'
                    : 'Свои из истории показывают ход' });
        }

        // --- Пошлина патруля ---
        const toll = computeToll();
        if (toll > 0) {
            chips.push({ k: 'bad', icon: '🛡️', text: 'пошлина ' + toll + ' г',
                hint: 'Серые плащи берут за проход (или обходи дворами)' });
        }

        let silverBonus = 0;
        if (buffs.pantry) silverBonus += 5;
        if (buffs.toilet) silverBonus += 2;
        silverBonus += tesak * 5;          // Тесак Михалыча: трофеи дороже
        if (underground >= 8) silverBonus += 2;
        if (tesak > 0) {
            chips.push({ k: 'good', icon: '🔪', text: '+' + (tesak * 5) + ' г',
                hint: 'Тесак Михалыча: за победу платят больше (ступень ' + tesak + ')' });
        }

        return {
            chips: chips,
            hint: hint,
            obrez: obrez,
            bullets: bullets,
            toll: toll,
            silverBonus: silverBonus,
            heartsPerWin: 1 + (buffs.bedroom ? 1 : 0),
            buffs: buffs,
            people: people,
            underground: underground,
            changed: changed
        };
    }

    /** Пошлина патруля зависит от того, кем тебя считают */
    function computeToll() {
        const g = GS();
        if (!g) return 0;
        const flags = g.getWorldFlags ? g.getWorldFlags() : {};
        const buffs = homeBuffState();
        if (buffs.corridor) return 0;               // свой выход — пропускают
        if (!flags.streetAccess) return 0;          // во дворе патрулей ещё нет
        if ((g.getReputationUnderground ? g.getReputationUnderground() : 0) >= 6) return 0; // проводник
        let toll = 25;
        if (flags.watched) toll += 15;
        if (buffs.bathroom) toll = Math.round(toll / 2);   // смыл метки — меньше придирок
        if ((g.getReputationPeople ? g.getReputationPeople() : 0) >= 10) toll = Math.round(toll / 2);
        return toll;
    }

    /** match3.js зовёт на старте боя: заряды критов + подсветка хода */
    function armOpening(levelId) {
        const m = computeMods();
        openingBolts = (m.obrez | 0) + (m.buffs.kitchen ? 1 : 0);
        harvestCharges = 0;
        if ((levelId | 0) <= TUTORIAL_LEVELS) return;
        if (!m.hint) return;
        // Доска в этот момент ещё «садится» после buildInitialGrid(), поэтому
        // пробуем несколько раз и не ждём бесконечно.
        let tries = 0;
        const tryHint = () => {
            if (tries++ > 5) return;
            try {
                if (global.__m3Hint && global.__m3Hint.highlight) global.__m3Hint.highlight();
            } catch (e) { /* тихо */ }
            if (document.querySelectorAll('.match-hint').length >= 2) return;
            setTimeout(tryHint, 1000);
        };
        setTimeout(tryHint, 2400);
    }

    /**
     * true, когда игрок уже сделал хотя бы один ход.
     * Автоматические стартовые каскады и доборы поля критов не зарабатывают и
     * не тратят: заряды не должны сгорать до первого хода игрока.
     */
    function playerPhase() {
        try {
            const h = global.__m3Hint;
            if (!h || typeof h.movesMade !== 'function') return true;
            return (h.movesMade() | 0) > 0;
        } catch (e) { return true; }
    }

    /** match3.js зовёт из runClearChain: размер разобранной группы */
    function noteClear(size, isExplosion) {
        if (isExplosion) return;
        if ((size | 0) < 4) return;
        if (!playerPhase()) return;
        const m = computeMods();
        let add = m.bullets | 0;
        if (!add) {
            const g = GS();
            if (g && g.getWorldFlags && g.getWorldFlags().silver_bullets) add = 1;
        }
        if (add > 0) harvestCharges += add;
    }

    /** match3.js зовёт при зачёте цели: вернуть true = засчитать лишнюю единицу */
    function consumeHarvestBonus() {
        if (!playerPhase()) return false;
        if (openingBolts > 0) { openingBolts--; return true; }
        if (harvestCharges > 0) { harvestCharges--; return true; }
        return false;
    }

    // ----------------------------------------------------------------------
    // ПРЕ-ЭКРАН: показать модификаторы вылазки
    // ----------------------------------------------------------------------
    function renderPreLevelMods(levelId) {
        injectStyles();
        const card = document.getElementById('preLevelCard');
        if (!card) return;
        let row = document.getElementById('smPreMods');
        if (!row) {
            row = document.createElement('div');
            row.id = 'smPreMods';
            const anchor = card.querySelector('.pre-boosters-selection');
            if (anchor) card.insertBefore(row, anchor);
            else card.appendChild(row);
        }
        if ((levelId | 0) <= TUTORIAL_LEVELS) { row.innerHTML = ''; return; }

        const m = computeMods();
        const g = GS();
        const silver = g && g.getSilver ? g.getSilver() : 0;

        const chips = m.chips.map(c =>
            '<span class="sm-chip ' + c.k + '" title="' + c.hint + '">' + c.icon + ' ' + c.text + '</span>'
        ).join('');

        row.innerHTML =
            (chips ? '<div class="sm-chip-row">' + chips + '</div>' : '') +
            '<div class="sm-social-strip">🪙 <b>' + silver + '</b> г' +
            ' · 🫂 ' + (m.people | 0) + ' · 🕳️ ' + (m.underground | 0) + '</div>';
    }

    // ======================================================================
    // БЛОК 1 · ЭКРАН СЕРДЦА ПОСЛЕ ВЫЛАЗКИ
    // ======================================================================
    let pendingHeartOffer = null;

    function heartOverlay() {
        injectStyles();
        return makeOverlay('overlayHeartChoice', 'Сердце из вылазки', 'var(--blood, #d05a5a)');
    }

    function offerHeart(count) {
        const root = heartOverlay();
        const body = overlayBody(root);
        const g = GS();
        const rate = g && g.getSilverRate ? g.getSilverRate() : 1;
        const sellPrice = Math.max(1, Math.round(55 * rate));
        const donor = (g && g.getWorldFlags && g.getWorldFlags().sivy_knows) ? 'underground' : 'people';
        const donorName = donor === 'underground' ? 'подполью' : 'людям';

        root.dataset.count = String(count | 0);

        const render = () => {
            const left = parseInt(root.dataset.count, 10) || 0;
            if (left <= 0) { root.classList.add('hidden'); return; }
            body.innerHTML =
                '<div class="sm-progress">В рюкзаке: 🫀 <b>' + left + '</b> · 🪙 ' +
                (g && g.getSilver ? g.getSilver() : 0) + 'с (курс Жоры ' + rate.toFixed(2) + ')</div>' +
                '<div class="sm-entry"><div class="sm-entry-text">' +
                'Сердце ещё тёплое. Себе такое не нужно: лучше отдать своим или продать Жоре.' +
                '</div></div>' +
                '<div class="sm-card-actions">' +
                '<button class="sm-btn ghost" data-act="give">🤝 Отдать ' + donorName + ' (+1 репутация)</button>' +                                '<button class="sm-btn gold" data-act="sell">🪙 Продать (+' + sellPrice + 'с)</button>' +
                '<button class="sm-btn ghost" data-act="keep">🎒 Оставить в рюкзаке</button>' +
                '</div>';

            body.querySelectorAll('button[data-act]').forEach(btn => {
                btn.addEventListener('click', () => {
                    const act = btn.getAttribute('data-act');
                    if (act === 'give') {
                        if (g && g.addFactionRep) g.addFactionRep(donor, 1);
                        if (g && g.spendHeartStored) g.spendHeartStored();
                        toast('🤝 Сердце отдано: репутация выросла');
                    } else if (act === 'sell') {
                        if (g && g.spendHeartStored) g.spendHeartStored();
                        if (g && g.addSilver) g.addSilver(sellPrice);
                        toast('🪙 Сердце продано: +' + sellPrice + ' г');
                    } else {
                        root.classList.add('hidden');
                        return;
                    }
                    root.dataset.count = String(Math.max(0, left - 1));
                    render();
                });
            });
        };

        render();
        root.classList.remove('hidden');
    }

    /** Серебро за вылазку входит в общую выплату за победу. */
    function matchVictorySilver(rewards, remainingMoves) {
        const bonus = computeMods().silverBonus | 0;
        return 3 + Math.round((remainingMoves | 0) * 0.4) + bonus + (rewards.rating >= 3 ? 2 : 0);
    }

    /** Экран сердца показываем, когда результаты закрылись */
    function installResultsWatcher() {
        const ov = document.getElementById('overlayResults');
        if (!ov || ov.__smWatched) return;
        ov.__smWatched = true;
        new MutationObserver(() => {
            if (!pendingHeartOffer) return;
            if (!ov.classList.contains('hidden')) return;
            const offer = pendingHeartOffer;
            pendingHeartOffer = null;
            setTimeout(() => offerHeart(offer.count), 260);
        }).observe(ov, { attributes: true, attributeFilter: ['class'] });
    }

    // ======================================================================
    // БЛОК 3 · ЛАВКА: ЖОРА И МИХАЛЫЧ
    // ======================================================================
    function shopOverlay() {
        injectStyles();
        return makeOverlay('overlayShop', 'Лавка', 'var(--gold, #c9a227)');
    }

    function updateHUD() {
        const g = GS();
        if (g && g._refreshHUD) { try { g._refreshHUD(); } catch (e) { /* тихо */ } }
    }

    function openShop() {
        const g = GS();
        if (!g) { toast('Состояние ещё не загружено'); return; }
        const root = shopOverlay();
        const body = overlayBody(root);
        const rate = g.getSilverRate ? g.getSilverRate() : 1;
        const silver = g.getSilver ? g.getSilver() : 0;
        const buffs = homeBuffState();
        const defs = g.getUpgradeDefs ? g.getUpgradeDefs() : {};
        const discount = buffs.workshop ? 0.75 : 1;

        // ₽ убраны из экономики: Жора продаёт товары за серебро,
        // курс дня двигает цену (0.6–1.6)
        const boosterPrice = Math.round(400 * rate);   // +1 бустер каждого типа
        const livesPrice = Math.round(900 * rate);     // полное восстановление ❤️

        let upgradesHtml = '';
        Object.keys(defs).forEach(id => {
            const def = defs[id];
            const lvl = g.getUpgrade ? g.getUpgrade(id) : 0;
            const cost = g.upgradeCost ? g.upgradeCost(id, discount) : null;
            upgradesHtml +=
                '<div class="sm-row">' +
                '<span class="sm-ico">' + (id === 'tesak' ? '🔪' : id === 'obrez' ? '💥' : '🔫') + '</span>' +
                '<div class="sm-main"><div class="sm-name">' + def.title + '</div>' +
                '<div class="sm-hint">' + def.hint + '</div></div>' +
                '<span class="sm-val">' + lvl + '/' + def.max + '</span>' +
                (cost == null
                    ? '<button class="sm-btn" disabled>макс</button>'
                    : '<button class="sm-btn" data-buy="' + id + '"' + (silver < cost ? ' disabled' : '') + '>' +
                      cost + ' г</button>') +
                '</div>';
        });

        body.innerHTML =
            '<div class="sm-progress">🪙 <b>' + silver + '</b> серебра</div>' +

            '<div class="sm-section-title">Жора · лавка</div>' +
            '<div class="sm-row"><span class="sm-ico">📈</span>' +
            '<div class="sm-main"><div class="sm-name">Курс дня: ' + rate.toFixed(2) + '</div>' +
            '<div class="sm-hint">Курс меняется каждый игровой день — от него зависит цена Жоры.</div></div></div>' +
            '<div class="sm-card-actions">' +
            '<button class="sm-btn gold" data-ex="boosters"' + (silver < boosterPrice ? ' disabled' : '') + '>🎁 Набор бустеров · ' + boosterPrice + ' г</button>' +
            '<button class="sm-btn ghost" data-ex="lives"' + (silver < livesPrice ? ' disabled' : '') + '>❤️ Жизни · ' + livesPrice + ' г</button>' +
            '<button class="sm-btn ghost" data-ex="trade">🛒 Купить и продать</button>' +
            "</div>" +

            '<div class="sm-section-title">Михалыч · мастерская' + (buffs.workshop ? ' (−25%)' : '') + '</div>' +
            upgradesHtml +

            '<div class="sm-section-title">Дом · что даёт ремонт</div>' +
            HOME_BUFFS.map(b =>
                '<div class="sm-row"><span class="sm-ico">' + (buffs[b.room] ? b.icon : '🔒') + '</span>' +
                '<div class="sm-main"><div class="sm-name">' + b.title + '</div>' +
                '<div class="sm-hint">' + b.hint + '</div></div>' +
                '<span class="sm-val">' + (buffs[b.room] ? 'готово' : 'ремонт') + '</span></div>'
            ).join('') +

            '<div class="sm-section-title">Отряд</div>' +
            '<div class="sm-social-strip">🫂 люди ' + (g.getReputationPeople ? g.getReputationPeople() : 0) +
            ' · 🕳️ подполье ' + (g.getReputationUnderground ? g.getReputationUnderground() : 0) +
            ' · 🩸 изменённые ' + (g.getReputationChanged ? g.getReputationChanged() : 0) + '</div>';

        body.querySelectorAll('button[data-buy]').forEach(btn => {
            btn.addEventListener('click', () => {
                const id = btn.getAttribute('data-buy');
                const res = g.buyUpgrade ? g.buyUpgrade(id, discount) : { ok: false };
                if (!res.ok && res.reason === 'silver') toast('Михалыч: серебра мало');
                else if (res.ok) toast('Михалыч сделал: ступень ' + res.level);
                openShop();
            });
        });

        body.querySelectorAll('button[data-ex]').forEach(btn => {
            btn.addEventListener('click', () => {
                const act = btn.getAttribute('data-ex');
                if (act === 'trade') {
                    root.classList.add('hidden');
                    if (global.TradeScreen) global.TradeScreen.open();
                    else toast('Торговля ещё не загружена');
                    return;
                }
                if (act === 'boosters') {
                    if (g.spendSilver(boosterPrice)) {
                        ['hammer', 'glove', 'broom', 'weight', 'fan'].forEach(t => {
                            if (g.addActiveBooster) g.addActiveBooster(t, 1);
                        });
                        toast('Жора: набор бустеров выдан · −' + boosterPrice + ' г');
                    } else {
                        toast('Жора: серебра мало');
                    }
                } else if (act === 'lives') {
                    if (g.spendSilver(livesPrice)) {
                        if (g.refillLives) g.refillLives();
                        toast('Жора: жизни восстановлены · −' + livesPrice + ' г');
                    } else {
                        toast('Жора: серебра мало');
                    }
                }
                updateHUD();
                openShop();
            });
        });

        root.classList.remove('hidden');
        updateHUD();
    }

    // ======================================================================
    // БЛОК 3 · ПАТРУЛИ СЕРЫХ ПЛАЩЕЙ
    // ======================================================================
    const PATROL_ZONES = ['street', 'kpp', 'fort_north', 'fort_south', 'fort_east', 'fort_west',
        'fort_mill', 'fort_under', 'fort_port', 'anomaly'];

    function zoneOf(locId) {
        try {
            if (global.WorldDB) {
                if (global.WorldDB.getLocation) {
                    const loc = global.WorldDB.getLocation(locId);
                    if (loc && loc.zone) return loc.zone;
                }
                const zones = global.WorldDB.getAllZones ? global.WorldDB.getAllZones() : [];
                for (let i = 0; i < zones.length; i++) {
                    const locs = global.WorldDB.getLocationsByZone(zones[i].id) || [];
                    if (locs.some(l => l.id === locId)) return zones[i].id;
                }
            }
        } catch (e) { /* тихо */ }
        return null;
    }

    function isPatrolled(locId) {
        const g = GS();
        if (!g) return false;
        if (g.isPatrolPaid && g.isPatrolPaid(locId)) return false;
        const zone = zoneOf(locId);
        if (!zone || PATROL_ZONES.indexOf(zone) < 0) return false;
        const flags = g.getWorldFlags ? g.getWorldFlags() : {};
        if (!flags.streetAccess) return false;
        if (homeBuffState().corridor) return false;

        let chance = 30;
        if (flags.watched) chance += 25;
        if ((g.getReputationPeople ? g.getReputationPeople() : 0) <= -3) chance += 20;
        if ((g.getReputationUnderground ? g.getReputationUnderground() : 0) >= 6) chance -= 20;
        if (chance <= 0) return false;
        return (hashStr(dayKey() + '|' + zone) % 100) < chance;
    }

    /** map.js зовёт для каждого пина локации */
    function decoratePin(pin, locId) {
        try {
            if (!pin || !isPatrolled(locId)) return;
            pin.classList.add('is-patrolled');
            pin.title = (pin.title || '') + ' · 🛡 патруль Серых плащей';
        } catch (e) { /* тихо */ }
    }

    /** Заслон на переход: пошлина / обход / остаться */
    function gateTravel(locId, proceed) {
        const g = GS();
        if (!g || !isPatrolled(locId)) return proceed();
        const m = computeMods();
        const toll = m.toll > 0 ? m.toll : 25;
        const silver = g.getSilver ? g.getSilver() : 0;
        const freePass = homeBuffState().corridor ||
            (g.getReputationUnderground ? g.getReputationUnderground() : 0) >= 6;

        // Свои (проводник подполья / своя прихожая) проходят без разговора
        if (freePass) {
            toast('🛡 Патруль узнал тебя и пропустил');
            return proceed();
        }

        const root = makeOverlay('overlayPatrol', 'Патруль Серых плащей', 'var(--sky)');
        const body = overlayBody(root);
        body.innerHTML =
            '<div class="sm-entry"><div class="sm-entry-text">' +
            'Двое в серых плащах перекрыли дорогу. «Проход платный. Или обходи дворами — найдём.»' +
            '</div></div>' +
            '<div class="sm-progress">🪙 ' + silver + ' г · пошлина ' + toll + ' г</div>' +
            '<div class="sm-card-actions">' +
            '<button class="sm-btn gold" data-pat="pay"' + (silver < toll ? ' disabled' : '') + '>' +
            'Оплатить ' + toll + ' г</button>' +
            '<button class="sm-btn ghost" data-pat="sneak">Обойти дворами (риск быть замеченным)</button>' +
            '<button class="sm-btn ghost" data-pat="stay">Остаться здесь</button>' +
            '</div>';

        const finish = () => { root.classList.add('hidden'); };
        body.querySelectorAll('button[data-pat]').forEach(btn => {
            btn.addEventListener('click', () => {
                const act = btn.getAttribute('data-pat');
                if (act === 'stay') { finish(); return; }
                if (act === 'pay') {
                    if (!g.spendSilver(toll)) return;
                    if (g.payPatrol) g.payPatrol(locId);
                    toast('Пошлина уплачена');
                    finish();
                    proceed();
                    return;
                }
                // обход: без штрафа к ходам — только риск попасть в поле зрения
                if (hashStr(dayKey() + '|sneak|' + locId) % 100 < 35 && g.setWorldFlag) {
                    g.setWorldFlag('watched', true);
                    toast('🏃 Ты проскочил, но тебя запомнили');
                } else {
                    toast('🏃 Ты проскочил дворами');
                }
                finish();
                proceed();
            });
        });

        root.classList.remove('hidden');
    }

    function installTravelGate() {
        const eng = global.HideoutUpgradeEngine;
        if (!eng || eng.__smPatrolGate) return;
        const orig = eng.travelTo;
        if (typeof orig !== 'function') return;
        eng.travelTo = function (locId) {
            const args = Array.prototype.slice.call(arguments);
            const g = GS();
            if (!g || (g.getActiveRoom && g.getActiveRoom() === locId)) return orig.apply(this, args);
            return gateTravel(locId, () => orig.apply(eng, args));
        };
        eng.__smPatrolGate = true;
        global.LocationEngine = eng;
    }

    // ======================================================================
    // БЛОК 4 п.14 · ДНЕВНИК ПАШИ
    // ======================================================================
    function diaryOverlay() {
        injectStyles();
        return makeOverlay('overlayDiary', 'Дневник Паши', 'var(--sky)');
    }

    /** Название локации без эмодзи (world.js → «Гостиная», «Кухня»…) */
    function locLabel(locId) {
        const w = global.WorldDB;
        const loc = w && w.getLocation ? w.getLocation(locId) : null;
        if (loc && loc.title) return String(loc.title).replace(/^[^A-Za-zА-Яа-яЁё0-9]+/, '');
        return String(locId || '');
    }

    /** Русские склонения: 1 уровень / 2 уровня / 5 уровней */
    function plural(n, one, few, many) {
        const a = Math.abs(n) % 100;
        const b = a % 10;
        if (a > 10 && a < 20) return many;
        if (b > 1 && b < 5) return few;
        if (b === 1) return one;
        return many;
    }

    /** Короткая строка дня: что успел за игровой день */
    function dayLine(rec) {
        const parts = [];
        if (rec.wins) parts.push('прошёл ' + rec.wins + ' ' + plural(rec.wins, 'уровень', 'уровня', 'уровней'));
        if (rec.fails) parts.push('потерял ' + rec.fails + ' ' + plural(rec.fails, 'жизнь', 'жизни', 'жизней'));
        if (rec.locs && rec.locs.length) {
            const shown = rec.locs.slice(0, 3).map(locLabel).join(', ');
            const more = rec.locs.length > 3 ? ' +' + (rec.locs.length - 3) : '';
            parts.push('был: ' + shown + more);
        }
        if (rec.finds) parts.push('нашёл ' + rec.finds + ' ' + plural(rec.finds, 'находку', 'находки', 'находок'));
        if (rec.upgrades) parts.push('апгрейдов: ' + rec.upgrades);
        if (rec.silverIn || rec.silverOut) {
            parts.push('🪙' + (rec.silverIn ? ' +' + rec.silverIn : '') +
                (rec.silverOut ? ' −' + rec.silverOut : ''));
        }
        if (rec.cashIn || rec.cashOut) {
            parts.push('💰' + (rec.cashIn ? ' +' + rec.cashIn : '') +
                (rec.cashOut ? ' −' + rec.cashOut : ''));
        }
        return parts.length ? parts.join(' · ') : 'ничего не записано';
    }

    /**
     * «Дневник Паши» — хроника вылазок без спойлеров: что уже сделано,
     * без записей, намёков и списков концовок.
     */
    function openDiary() {
        const g = GS();
        const root = diaryOverlay();
        const body = overlayBody(root);
        if (!g) { root.classList.remove('hidden'); return; }

        const buffs = homeBuffState();
        const roomsDone = HOME_BUFFS.filter(b => buffs[b.room]).length;
        const unlocked = g.getUnlockedLocations ? g.getUnlockedLocations().length : 0;
        const discovered = g.getDiscoveredLocations ? g.getDiscoveredLocations().length : 0;
        const flags = g.getWorldFlags ? g.getWorldFlags() : {};
        const upgrades = g.getUpgrades ? g.getUpgrades() : {};
        const upgTotal = Object.keys(upgrades).reduce((a, k) => a + (upgrades[k] | 0), 0);

        const today = dayKey();
        const journal = g.getDayJournal ? g.getDayJournal() : [];
        const daysHtml = journal.length
            ? journal.map(rec => {
                const label = rec.day.slice(8, 10) + '.' + rec.day.slice(5, 7) +
                    (rec.day === today ? ' · сегодня' : '');
                return '<div class="sm-row"><span class="sm-ico">📅</span>' +
                    '<div class="sm-main"><div class="sm-name">' + label + '</div>' +
                    '<div class="sm-hint">' + dayLine(rec) + '</div></div></div>';
            }).join('')
            : '<div class="sm-row"><span class="sm-ico">📅</span>' +
              '<div class="sm-main"><div class="sm-name">Записей пока нет</div>' +
              '<div class="sm-hint">день пишется с первой вылазки</div></div></div>';

        body.innerHTML =
            '<button class="action-btn" id="diaryOpenBook" style="margin-bottom:8px;">📖 Открыть книгу</button>' +
            '<div class="sm-progress">Дневник Паши · игровой день ' + today + '</div>' +
            '<div class="sm-scroll">' +
            '<div class="sm-section-title">Дни</div>' + daysHtml +
            '<div class="sm-section-title">Мир</div>' +
            '<div class="sm-row"><span class="sm-ico">🗺️</span>' +
            '<div class="sm-main"><div class="sm-name">Локации</div>' +
            '<div class="sm-hint">найдено ' + discovered + ' · открыто ' + unlocked + '</div></div></div>' +
            '<div class="sm-row"><span class="sm-ico">🚪</span>' +
            '<div class="sm-main"><div class="sm-name">Двор</div>' +
            '<div class="sm-hint">' + (flags.streetAccess ? 'выйти из подъезда можно' : 'дверь ещё не открыта') + '</div></div></div>' +

            '<div class="sm-section-title">Выживание</div>' +
            '<div class="sm-row"><span class="sm-ico">🫂</span>' +
            '<div class="sm-main"><div class="sm-name">Люди</div></div>' +
            '<span class="sm-val">' + (g.getReputationPeople ? g.getReputationPeople() : 0) + '</span></div>' +
            '<div class="sm-row"><span class="sm-ico">🕳️</span>' +
            '<div class="sm-main"><div class="sm-name">Подполье</div></div>' +
            '<span class="sm-val">' + (g.getReputationUnderground ? g.getReputationUnderground() : 0) + '</span></div>' +
            '<div class="sm-row"><span class="sm-ico">🩸</span>' +
            '<div class="sm-main"><div class="sm-name">Изменённые</div></div>' +
            '<span class="sm-val">' + (g.getReputationChanged ? g.getReputationChanged() : 0) + '</span></div>' +
            '<div class="sm-row"><span class="sm-ico">🪙</span>' +
            '<div class="sm-main"><div class="sm-name">Серебро</div>' +
            '<div class="sm-hint">обмен у Жоры</div></div>' +
            '<span class="sm-val">' + (g.getSilver ? g.getSilver() : 0) + ' г</span></div>' +
            '<div class="sm-row"><span class="sm-ico">🔧</span>' +
            '<div class="sm-main"><div class="sm-name">Ступени мастерской</div></div>' +
            '<span class="sm-val">' + upgTotal + '</span></div>' +

            '<div class="sm-section-title">Дом</div>' +
            '<div class="sm-row"><span class="sm-ico">🏠</span>' +
            '<div class="sm-main"><div class="sm-name">Комнаты</div>' +
            '<div class="sm-hint">ремонт даёт баффы на вылазку</div></div>' +
            '<span class="sm-val">' + roomsDone + '/' + HOME_BUFFS.length + '</span></div>' +
            '</div>';

        root.classList.remove('hidden');
        const bookBtn = document.getElementById('diaryOpenBook');
        if (bookBtn) bookBtn.addEventListener('click', () => {
            if (window.DiaryBook) window.DiaryBook.open();
        });
    }

    /** Кнопка «Дневник Паши» в нижней панели */
    function installDiaryButton() {
        const btn = document.getElementById('btnOpenDiary');
        if (!btn || btn.__smDiaryBtn) return;
        btn.__smDiaryBtn = true;
        btn.addEventListener('click', openDiary);
    }

    // ======================================================================
    // ПОДКЛЮЧЕНИЕ
    // ======================================================================
    function installShopButton() {
        const pill = document.getElementById('btnSilver');
        if (!pill || pill.__smShop) return;
        pill.__smShop = true;
        pill.style.cursor = 'pointer';
        pill.addEventListener('click', openShop);
    }

    function init() {
        injectStyles();
        installShopButton();
        installDiaryButton();
        installTravelGate();
        installResultsWatcher();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => setTimeout(init, 150));
    } else {
        setTimeout(init, 150);
    }
    // meta.js объявляет HideoutUpgradeEngine позже по порядку загрузки — догоняем
    setTimeout(init, 1200);

    global.StoryMods = {
        // Блок 1
        computeMods: computeMods,
        renderPreLevelMods: renderPreLevelMods,
        armOpening: armOpening,
        noteClear: noteClear,
        consumeHarvestBonus: consumeHarvestBonus,
        offerHeart: offerHeart,
        matchVictorySilver: matchVictorySilver,
        // Блок 3
        homeBuffs: homeBuffState,
        openShop: openShop,
        computeToll: computeToll,
        isPatrolled: isPatrolled,
        decoratePin: decoratePin,
        gateTravel: gateTravel,
        // Блок 4 п.14
        openDiary: openDiary
    };

    console.log('story_mods.js: сюжет ведёт вылазку (криты, подсветка, пошлина, серебро, патрули, дневник)');
})(typeof window !== 'undefined' ? window : globalThis);
