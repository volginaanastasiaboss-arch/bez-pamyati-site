/**
 * design_pack.js — исполняемая часть проектного пака «Браконьер» (12.11.2026).
 *
 * Здесь только правила и данные, без сюжета и без UI:
 *   • реестр 180 предметов и поиск по коду/русскому названию;
 *   • цены продажи/покупки с курсом и надбавками, округление
 *     «покупка вверх, продажа вниз» (economy.json);
 *   • три правила продажи (неприкосновенное / личное / обычный товар);
 *   • разрешение события с люком по приоритетам event_rules.json;
 *   • паритет оплаты: 1 звезда = 120 серебра;
 *   • selfTest() — самопроверка всех правил пака (16 случаев люка,
 *     структура каталога, отсутствие ценового арбитража).
 *
 * Модуль ничего не решает за игру: он отвечает на вопросы, а вызывающий код
 * (магазин, инвентарь, сцены) сам применяет ответ одной операцией.
 */
(function (global) {
    'use strict';

    const D = global.DesignPackData || {};
    const ITEMS = Array.isArray(D.items) ? D.items : [];
    const QUESTS = Array.isArray(D.quests) ? D.quests : [];
    const MINIGAMES = Array.isArray(D.minigames) ? D.minigames : [];
    const CUTSCENES = Array.isArray(D.cutscenes) ? D.cutscenes : [];
    const ECONOMY = D.economy || {};
    const EVENT_RULES = D.eventRules || {};
    const SPAWN_PLAN = D.spawnPlan || {};

    const BY_ID = Object.create(null);
    ITEMS.forEach(it => { if (it && it.id) BY_ID[it.id] = it; });

    // ----------------------------------------------------------------------
    // ИМЕНА И ПОИСК
    // ----------------------------------------------------------------------
    /** Убирает эмодзи/пунктуацию и приводит к нижнему регистру для сверки. */
    function normalizeName(text) {
        return String(text == null ? '' : text)
            .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, ' ')
            .replace(/[«»"'`.,:;!?()[\]{}\/\\|—–-]+/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
            .toLowerCase();
    }

    const BY_NAME = Object.create(null);
    ITEMS.forEach(it => {
        if (!it || !it.name_ru) return;
        const key = normalizeName(it.name_ru);
        if (key && !BY_NAME[key]) BY_NAME[key] = it;
    });

    /** Предмет по коду или названию (регистр и эмодзи не важны). */
    function item(ref) {
        if (!ref) return null;
        if (typeof ref === 'string' && BY_ID[ref]) return BY_ID[ref];
        const key = normalizeName(ref);
        if (!key) return null;
        if (BY_NAME[key]) return BY_NAME[key];
        const found = ITEMS.find(it => it.name_ru && normalizeName(it.name_ru).indexOf(key) >= 0);
        return found || null;
    }

    // Названия из старых сохранений и авторских сцен.
    const LEGACY_ITEM_NAMES = Object.freeze({
        'фонарик': 'flashlight',
        'фонарь': 'flashlight',
        'ключи': 'bathroom_keys',
        'ключи от квартиры': 'bathroom_keys',
        'ключи от двери': 'bathroom_keys',
        'ключ гаечный': 'wrench',
        'связка ключей': 'bathroom_keys',
        'пистолет': 'pistol',
        'батарейки': 'battery',
        'батарейка': 'battery',
        'элемент питания': 'battery',
        'вода': 'raw_water',
        'канистра': 'raw_water',
        'верёвка': 'rope',
        'веревка': 'rope',
        'крепёж': 'bolts',
        'крепеж': 'bolts',
        'хомут': 'bolts',
        'болты': 'bolts',
        'гайки': 'nuts',
        'металлолом': 'scrap_metal',
        'провод': 'wire',
        'медный провод': 'wire',
        'изолента': 'rubber',
        'резина': 'rubber',
        'планка': 'plank',
        'деревянная планка': 'plank',
        'петля': 'hinge',
        'отвёртка': 'screwdriver',
        'отвертка': 'screwdriver',
        'ткань': 'cloth',
        'платок': 'clean_cloth',
        'бинт': 'bandage',
        'таблетки': 'tablets',
        'тушёнка': 'canned_food',
        'тушенка': 'canned_food',
        'медный кабель': 'wire',
        'паёк хлеба': 'bread',
        'акб': 'accumulator',
        'запчасти': 'bolts',
        'перевязочный набор': 'first_aid_pack',
        'медицинский пакет': 'first_aid_pack',
        'стекло': 'glass_sheet',
        'клей': 'glue',
        'мыло': 'soap',
        'спички': 'matches',
        'патроны': 'ammo',
        'крюк': 'hook',
        'карабин': 'carabiner',
        'динамик': 'speaker',
        'плата': 'circuit_board',
        'пружина': 'spring',
        'выключатель': 'switch',
        'разъём': 'connector',
        'разъем': 'connector',
        'контакты': 'contacts',
        'аккумулятор': 'accumulator',
        'катушка': 'copper_coil',
        'проволока': 'fine_wire',
        'жесть': 'tin_sheet',
        'брезент': 'tarpaulin',
        'папка': 'paper_folder',
        'тетрадь': 'blank_notebook'
    });

    /** Код из новой записи, точное название или название из старого сохранения. */
    function inventoryCode(entry) {
        if (!entry) return null;
        if (BY_ID[entry.code]) return entry.code;
        const name = typeof entry === 'string' ? entry : entry.name;
        const key = normalizeName(name);
        if (!key) return null;
        const exact = BY_NAME[key];
        return exact?.id || LEGACY_ITEM_NAMES[key] || item(name)?.id || null;
    }

    function itemId(ref) {
        const it = item(ref);
        return it ? it.id : null;
    }

    function itemsByCategory(category) {
        return ITEMS.filter(it => it.category === category);
    }

    function categories() {
        const seen = Object.create(null);
        const out = [];
        ITEMS.forEach(it => {
            if (!it.category || seen[it.category]) return;
            seen[it.category] = true;
            out.push({ id: it.category, title: it.category_ru, count: itemsByCategory(it.category).length });
        });
        return out;
    }

    // ----------------------------------------------------------------------
    // ЦЕНЫ
    // ----------------------------------------------------------------------
    const TRADE = ECONOMY.trade || {};
    const RATE_MIN = TRADE.daily_rate_min != null ? TRADE.daily_rate_min : 0.6;
    const RATE_MAX = TRADE.daily_rate_max != null ? TRADE.daily_rate_max : 1.6;
    const SPECIALIST_MAX = TRADE.specialist_sell_max != null ? TRADE.specialist_sell_max : 1.25;
    const TRUST_MAX = TRADE.trust_sell_max != null ? TRADE.trust_sell_max : 1.1;
    const DISCOUNT_MAX = TRADE.buy_discount_max != null ? TRADE.buy_discount_max : 0.1;

    function clamp(n, lo, hi) { return Math.min(hi, Math.max(lo, n)); }

    function rateOf(opts) {
        const r = opts && typeof opts.rate === 'number' ? opts.rate : 1;
        return clamp(r, RATE_MIN, RATE_MAX);
    }

    /** Продажа: base_sell × курс × специалист × доверие, вниз, но не выше 2.2× базы. */
    function sellPrice(ref, opts) {
        const it = item(ref);
        if (!it || !(it.base_sell > 0)) return 0;
        const o = opts || {};
        let price = it.base_sell * rateOf(o);
        if (o.specialist) price *= SPECIALIST_MAX;
        if (o.trust) price *= TRUST_MAX;
        const cap = it.base_sell * 2.2;
        if (price > cap) price = cap;
        return Math.floor(price);
    }

    /** Покупка: base_buy × курс × (1 − скидка), вверх; null — обычной покупки нет. */
    function buyPrice(ref, opts) {
        const it = item(ref);
        if (!it || it.base_buy == null) return null;
        const o = opts || {};
        const discount = clamp(typeof o.discount === 'number' ? o.discount : 0, 0, DISCOUNT_MAX);
        return Math.ceil(it.base_buy * rateOf(o) * (1 - discount));
    }

    // ----------------------------------------------------------------------
    // ПРАВИЛА ПРОДАЖИ
    // ----------------------------------------------------------------------
    /**
     * canSell(id, ctx) → { ok, reason, warning }
     *   ctx.gateDone  — обязательная проверка вещи завершена
     *   ctx.reserved  — экземпляр зарезервирован активным заданием
     *   ctx.owner / ctx.promise — у вещи есть владелец или личное обещание
     */
    function canSell(ref, ctx) {
        const it = item(ref);
        if (!it) return { ok: false, reason: 'unknown' };
        const c = ctx || {};
        if (it.protection === 'never') return { ok: false, reason: 'protected' };
        if (it.sell_policy === 'protected_until_gate' && !c.gateDone) {
            return { ok: false, reason: 'protected' };
        }
        if (it.sell_policy === 'reserve_for_active_quest' && c.reserved) {
            return { ok: false, reason: 'reserved' };
        }
        if (it.sell_policy === 'warn_if_personal' && (c.owner || c.promise)) {
            return { ok: true, warning: c.promise || c.owner };
        }
        if (it.sell_policy === 'ordinary') return { ok: true };
        return { ok: true };
    }

    // ----------------------------------------------------------------------
    // ОПЛАТА ДЕЙСТВИЙ (паритет валют)
    // ----------------------------------------------------------------------
    const ACTION_PRICES = Array.isArray(ECONOMY.action_prices) ? ECONOMY.action_prices : [
        { stars: 1, silver: 120 }, { stars: 2, silver: 240 }, { stars: 3, silver: 360 }
    ];
    const NEW_GAME_SILVER = typeof ECONOMY.new_game_silver === 'number' ? ECONOMY.new_game_silver : 240;
    const SAFE_ORDER_REWARD = (ECONOMY.safe_order && ECONOMY.safe_order.reward) || 60;

    function actionPrice(stars) {
        const n = clamp(stars | 0, 1, ACTION_PRICES.length);
        const row = ACTION_PRICES[n - 1];
        return { stars: row.stars, silver: row.silver };
    }

    // ----------------------------------------------------------------------
    // СОБЫТИЕ С ЛЮКОМ
    // ----------------------------------------------------------------------
    /**
     * resolveHatch(state) — приоритеты event_rules.json:
     * closed → usable_light_on → detour → anchored_rope → available_ally →
     * self_escape (climb_with_injury) → ending_20.
     * «Верёвка в сумке» и «союзник обещал» сами по себе не спасают.
     */
    function resolveHatch(state) {
        const s = state || {};
        if (!s.open) return 'cross';
        if (s.light_on && s.light_usable) return 'see_and_stop';
        if (s.detour) return 'detour';
        if (s.rope_anchored) return 'rope_escape';
        if (s.ally_available && !s.ally_arrested) return 'ally_escape';
        if (!s.severe_wound) return 'climb_with_injury';
        return 'ending_20_proposal';
    }

    /** Флаги мира → состояние люка для resolveHatch. */
    function hatchStateFromFlags(flags) {
        const f = flags || {};
        return {
            open: !!f.hatch_open,
            light_on: !!f.light_on,
            light_usable: !!f.light_usable,
            detour: !!f.hatch_detour,
            rope_anchored: !!f.rope_anchored,
            ally_available: !!f.ally_available && !f.ally_arrested,
            ally_arrested: !!f.ally_arrested,
            severe_wound: !!f.severe_wound,
            rope_in_bag: !!f.rope_in_bag
        };
    }

    // ----------------------------------------------------------------------
    // ЗАДАНИЯ (только чтение)
    // ----------------------------------------------------------------------
    function questChains() { return QUESTS; }

    function questStep(stepId) {
        for (let i = 0; i < QUESTS.length; i++) {
            const step = (QUESTS[i].steps || []).find(s => s.id === stepId);
            if (step) return { chain: QUESTS[i], step: step };
        }
        return null;
    }

    // ----------------------------------------------------------------------
    // САМОПРОВЕРКА ПРАВИЛ
    // ----------------------------------------------------------------------
    function selfTest() {
        const checks = [];
        const add = (name, ok, detail) => checks.push({ name: name, ok: !!ok, detail: detail });

        // 1. Каталог
        add('180 уникальных типов', ITEMS.length === 180 && new Set(ITEMS.map(i => i.id)).size === 180, ITEMS.length);
        const cats = Object.create(null);
        ITEMS.forEach(i => { cats[i.category] = (cats[i.category] | 0) + 1; });
        const catKeys = Object.keys(cats);
        add('12 групп по 15', catKeys.length === 12 && catKeys.every(k => cats[k] === 15), cats);

        // 3. Задания и сцены
        add('10 цепочек по 4 этапа',
            QUESTS.length === 10 && QUESTS.every(q => (q.steps || []).length === 4), QUESTS.length);
        add('40 уникальных этапов',
            new Set([].concat.apply([], QUESTS.map(q => (q.steps || []).map(s => s.id)))).size === 40, null);
        add('12 постановочных сцен', CUTSCENES.length === 12, CUTSCENES.length);
        add('9 мини-игр', MINIGAMES.length === 9, MINIGAMES.length);

        // 4. Экономика
        add('старт новой игры 240 серебра', NEW_GAME_SILVER === 240, NEW_GAME_SILVER);
        add('1★ = 120с, 2★ = 240с, 3★ = 360с',
            actionPrice(1).silver === 120 && actionPrice(2).silver === 240 && actionPrice(3).silver === 360, null);
        add('два заказа = 120с', SAFE_ORDER_REWARD * 2 === 120, SAFE_ORDER_REWARD);
        add('покупка дороже продажи (×2.7..)',
            ITEMS.filter(i => (i.base_buy || 0) > 0 && (i.base_sell || 0) > 0)
                .every(i => i.base_buy >= i.base_sell * 2.7), null);
        add('арбитража нет в пределах надбавок', (function () {
            // худшая закупка vs лучшая продажа одного и того же товара
            return ITEMS.filter(i => (i.base_buy || 0) > 0 && (i.base_sell || 0) > 0).every(i => {
                const cheapest = Math.ceil(i.base_buy * RATE_MIN * (1 - DISCOUNT_MAX));
                const dearest = Math.floor(i.base_sell * 2.2);
                return dearest < cheapest;
            });
        })(), null);
        add('продажа 0 у защищённых вещей',
            (BY_ID.diary && BY_ID.diary.base_sell === 0) &&
            (BY_ID.bathroom_keys && BY_ID.bathroom_keys.base_sell === 0), null);
        add('дневник и ключи защищены навсегда',
            canSell('diary').ok === false && canSell('bathroom_keys').ok === false, null);
        add('покупка вверх / продажа вниз',
            buyPrice('wire', { rate: 0.61 }) === Math.ceil((item('wire').base_buy) * 0.61) &&
            sellPrice('wire', { rate: 0.61 }) === Math.floor((item('wire').base_sell) * 0.61), null);

        // 5. Люк — все 16 контрольных случаев пака
        const tests = EVENT_RULES.tests || [];
        const hatchFail = tests.filter(t => resolveHatch(t.state) !== t.expected);
        add('люк: 16 контрольных случаев',
            tests.length === 16 && hatchFail.length === 0,
            hatchFail.map(t => t.id + '→' + resolveHatch(t.state) + '≠' + t.expected));
        add('верёвка в сумке не спасает',
            resolveHatch({ open: true, rope_in_bag: true, severe_wound: true }) === 'ending_20_proposal', null);
        add('арестованный союзник не спасает',
            resolveHatch({ open: true, ally_promised: true, ally_arrested: true, ally_available: false, severe_wound: true }) === 'ending_20_proposal', null);

        // 6. Спавн первой главы
        const lots = SPAWN_PLAN.guaranteed_sale_lots || [];
        add('13 стопок гарантированной продажи', lots.length === 13, lots.length);
        add('гарантированная продажа = 360с',
            lots.reduce((sum, l) => sum + (l.minimum_silver | 0), 0) === 360,
            lots.reduce((sum, l) => sum + (l.minimum_silver | 0), 0));

        const failed = checks.filter(c => !c.ok);
        return { ok: failed.length === 0, passed: checks.length - failed.length, total: checks.length, checks: checks };
    }

    global.DesignPack = {
        version: '2026-11-12',
        source: 'Brakoner_Game_Design_Pack',
        ECONOMY: ECONOMY,
        NEW_GAME_SILVER: NEW_GAME_SILVER,
        SAFE_ORDER_REWARD: SAFE_ORDER_REWARD,
        items: ITEMS,
        quests: QUESTS,
        minigames: MINIGAMES,
        cutscenes: CUTSCENES,
        eventRules: EVENT_RULES,
        spawnPlan: SPAWN_PLAN,
        item: item,
        itemId: itemId,
        itemsByCategory: itemsByCategory,
        categories: categories,
        normalizeName: normalizeName,
        inventoryCode: inventoryCode,
        sellPrice: sellPrice,
        buyPrice: buyPrice,
        canSell: canSell,
        actionPrice: actionPrice,
        resolveHatch: resolveHatch,
        hatchStateFromFlags: hatchStateFromFlags,
        questChains: questChains,
        questStep: questStep,
        selfTest: selfTest
    };

    console.log('[design_pack] загружено: ' + ITEMS.length + ' предметов, ' +
        QUESTS.length + ' цепочек заданий, ' +
        CUTSCENES.length + ' сцен');
})(typeof window !== 'undefined' ? window : globalThis);
