/**
 * trade.js — торговля у Жоры по ценам проектного пака (12.11.2026).
 *
 * Правила пака, которые соблюдаются:
 *   • цена продажи = base_sell × курс дня (0,6–1,6) × доверие (до +10%),
 *     округление вниз, потолок 2,2× базы;
 *   • цена покупки = base_buy × курс × (1 − скидка мастерской до 10%),
 *     округление вверх; базовая покупка не дешевле 2,7× базовой продажи,
 *     поэтому перекупка «туда-обратно» не даёт прибыли;
 *   • неприкосновенные вещи (дневник, ключи) не продаются ни из одного окна;
 *   • вещи «до обязательной проверки» заблокированы до неё;
 *   • личные вещи продаются только с предупреждением о конкретном человеке;
 *   • экземпляр списывается и серебро начисляется одной операцией; повторное
 *     нажатие и перезагрузка не продают вещь дважды.
 */
(function (global) {
    'use strict';

    const GS = () => (global.GameState || null);
    const DP = () => (global.DesignPack || null);

    const SHOP_STOCK = [
        'accumulator', 'bandage', 'battery', 'blank_notebook', 'bolts', 'broken_radio', 'canteen_case', 
        'canvas_bag', 'carabiner', 'charcoal', 'circuit_board', 'clean_cloth', 'cloth', 'connector', 
        'contacts', 'copper_coil', 'door_handle', 'empty_bottle', 'filter_body', 'filter_insert', 'fine_wire', 
        'first_aid_pack', 'flashlight', 'flask', 'glass_sheet', 'glue', 'hinge', 'hook', 
        'insulated_cable', 'medical_gloves', 'nuts', 'paper_folder', 'plank', 'plastic_shell', 'raw_water', 
        'reflective_tag', 'rope', 'rubber', 'scrap_metal', 'sealed_kit', 'small_mirror', 'soap', 
        'sound_thread', 'speaker', 'spring', 'switch', 'tarpaulin', 'tin_sheet', 'upholstery_fabric', 
        'varnish', 'wire'
    ];

    function rate() {
        const g = GS();
        const r = g && g.getSilverRate ? g.getSilverRate() : 1;
        return typeof r === 'number' && r > 0 ? r : 1;
    }

    function trust() {
        const g = GS();
        return !!(g && g.getReputationPeople && g.getReputationPeople() >= 10);
    }

    function workshopDiscount() {
        try {
            const H = global.HouseSystem;
            if (H && H.isRoomRestored && H.isRoomRestored('workshop')) return 0.1;
        } catch (e) { /* тихо */ }
        return 0;
    }

    function codeOf(entry) {
        return DP()?.inventoryCode(entry) || null;
    }

    function labelFor(code) {
        const it = DP() ? DP().item(code) : null;
        return it ? it.name_ru : code;
    }

    function iconFor(code) {
        const name = labelFor(code);
        const f = global.ItemIcons && global.ItemIcons.file ? global.ItemIcons.file(name) : null;
        if (f) return '<img class="tr-ico-img" src="' + f + '" alt="">';
        return '<span class="tr-ico-emoji">📦</span>';
    }

    function toast(msg) {
        const el = document.getElementById('toast');
        if (!el) return;
        el.textContent = msg;
        el.classList.add('show');
        setTimeout(() => el.classList.remove('show'), 2600);
    }

    function refreshHUD() {
        const g = GS();
        if (g && g._refreshHUD) { try { g._refreshHUD(); } catch (e) { /* тихо */ } }
    }

    // ----------------------------------------------------------------------
    // ОЦЕНКА ЗАЩИТЫ
    // ----------------------------------------------------------------------
    function protectionOf(code) {
        const dp = DP();
        if (!dp) return { ok: false, reason: 'no_pack' };
        const it = dp.item(code);
        if (!it) return { ok: false, reason: 'unknown' };
        const flags = (GS() && GS().getWorldFlags) ? GS().getWorldFlags() : {};
        const res = dp.canSell(code, {
            gateDone: !!(flags['gate_' + code] || flags['checked_' + code]),
            reserved: false,
            owner: it.sell_policy === 'warn_if_personal',
            promise: it.sell_policy === 'warn_if_personal' ? it.use_ru : null
        });
        return res;
    }

    function protectionText(res) {
        if (!res) return '';
        if (res.ok && res.warning) return '⚠ личное: ' + String(res.warning).slice(0, 90);
        if (res.ok) return 'обычная вещь · цена по курсу дня';
        if (res.reason === 'protected') return 'неприкосновенно / до проверки';
        if (res.reason === 'reserved') return 'нужно активному заданию';
        if (res.reason === 'unknown') return 'вне реестра';
        return 'не продаётся';
    }

    // ----------------------------------------------------------------------
    // СТИЛИ
    // ----------------------------------------------------------------------
    function injectStyles() {
        if (document.getElementById('trStyles')) return;
        const st = document.createElement('style');
        st.id = 'trStyles';
        st.textContent = `
.tr-head { text-align: center; font-size: 12.5px; opacity: .9; margin-bottom: 8px; }
.tr-head b { font-size: 15px; }
.tr-tabs { display: flex; gap: 6px; margin: 6px 0 10px; }
.tr-tab { flex: 1; border: 1px solid rgba(255,255,255,.12); background: rgba(0,0,0,.3);
  color: inherit; border-radius: 10px; padding: 7px 8px; font-size: 12px; font-weight: 700; cursor: pointer; }
.tr-tab.is-on { border-color: rgba(232,204,140,.7); background: rgba(120,95,40,.28); color: #f4e3b6; }
.tr-scroll { max-height: 52vh; overflow-y: auto; padding-right: 2px; }
.tr-row { display: flex; align-items: center; gap: 8px; padding: 7px 9px; margin: 5px 0;
  border-radius: 10px; background: rgba(0,0,0,.26); border: 1px solid rgba(255,255,255,.08); }
.tr-row.is-blocked { opacity: .62; }
.tr-ico { width: 30px; height: 30px; flex: 0 0 30px; display: flex; align-items: center;
  justify-content: center; border-radius: 7px; background: rgba(255,255,255,.06); overflow: hidden; }
.tr-ico-img { width: 100%; height: 100%; object-fit: contain; }
.tr-ico-emoji { font-size: 17px; }
.tr-main { flex: 1; min-width: 0; }
.tr-name { font-size: 12.5px; font-weight: 700; }
.tr-hint { font-size: 10.5px; opacity: .7; line-height: 1.3; }
.tr-price { font-size: 12px; font-weight: 700; color: #f0d9a4; white-space: nowrap; }
.tr-btn { border: none; border-radius: 9px; padding: 6px 10px; font-size: 11.5px; font-weight: 700;
  cursor: pointer; background: linear-gradient(180deg,#4a7fd6,#2f5aa8); color: #fff; white-space: nowrap; }
.tr-btn.gold { background: linear-gradient(180deg,#e0a63a,#b47a18); }
.tr-btn:disabled { opacity: .4; cursor: default; }
.tr-note { font-size: 10.8px; line-height: 1.35; opacity: .7; text-align: center; margin: 8px 0 2px; }
.tr-empty { text-align: center; font-size: 12px; opacity: .7; padding: 14px 6px; }
.tr-search { width: 100%; box-sizing: border-box; margin: 2px 0 8px; padding: 7px 10px;
  border-radius: 9px; border: 1px solid rgba(255,255,255,.14); background: rgba(0,0,0,.3);
  color: inherit; font-size: 12px; }
`;
        document.head.appendChild(st);
    }

    // ----------------------------------------------------------------------
    // ОВЕРЛЕЙ
    // ----------------------------------------------------------------------
    let tab = 'sell';
    let query = '';
    let busy = false;

    function overlay() {
        injectStyles();
        let root = document.getElementById('overlayTrade');
        if (root) return root;
        root = document.createElement('div');
        root.id = 'overlayTrade';
        root.className = 'ui-overlay hidden';
        root.innerHTML =
            '<div class="ui-card" style="max-width: 430px;">' +
            '<h2>Обмен у Жоры</h2>' +
            '<div class="tr-body"></div>' +
            '<button class="action-btn cancel-btn tr-close">Назад</button>' +
            '</div>';
        document.body.appendChild(root);
        root.querySelector('.tr-close').addEventListener('click', () => root.classList.add('hidden'));
        root.addEventListener('click', (e) => { if (e.target === root) root.classList.add('hidden'); });
        return root;
    }

    // ----------------------------------------------------------------------
    // СПИСКИ
    // ----------------------------------------------------------------------
    function sellRows() {
        const g = GS();
        const dp = DP();
        if (!g || !dp) return [];
        const seen = Object.create(null);
        return (g.getInventory ? g.getInventory() : []).map(entry => {
            const code = codeOf(entry);
            if (!code) return null;
            const it = dp.item(code);
            if (!it) return null;
            const res = protectionOf(code);
            const price = dp.sellPrice(code, { rate: rate(), trust: trust() });
            const key = code + '|' + (entry.id || '');
            if (seen[key]) return null;
            seen[key] = true;
            return {
                code: code,
                entryId: entry.id || null,
                name: it.name_ru,
                price: price,
                res: res,
                sellable: !!(res.ok && price > 0 && entry.id)
            };
        }).filter(Boolean);
    }

    function buyRows() {
        const dp = DP();
        if (!dp) return [];
        const disc = workshopDiscount();
        return SHOP_STOCK.map(code => {
            const it = dp.item(code);
            if (!it || it.base_buy == null) return null;
            const price = dp.buyPrice(code, { rate: rate(), discount: disc });
            if (price == null) return null;
            return { code: code, name: it.name_ru, price: price, use: it.use_ru };
        }).filter(Boolean);
    }

    // ----------------------------------------------------------------------
    // ГАРАНТИРОВАННЫЙ СБЫТ (пак §11)
    // ----------------------------------------------------------------------
    function lotList() {
        const dp = DP();
        const sp = dp && dp.spawnPlan;
        return (sp && Array.isArray(sp.guaranteed_sale_lots)) ? sp.guaranteed_sale_lots : [];
    }

    function lotFlag(id) { return 'lot_sold_' + id; }

    function lotSold(id) {
        const g = GS();
        const flags = (g && g.getWorldFlags) ? g.getWorldFlags() : {};
        return !!flags[lotFlag(id)];
    }

    function entriesOf(code) {
        const g = GS();
        if (!g || !g.getInventory) return [];
        return (g.getInventory() || []).filter(e => codeOf(e) === code);
    }

    /**
     * Лоты пака: количество в стопке — размер одной партии, а не число
     * отдельных находок. В сборке одна запись рюкзака = одна находка,
     * поэтому лот принимает одну единицу и платит гарантированный минимум
     * пака; размер партии показывается как справка.
     */
    /**
     * Гарантированные лоты открываются, когда игрок впервые вышел в город:
     * до этого «сбыт» — абстракция, а не решение игрока (§24 отчёта).
     */
    function lotsUnlocked() {
        const g = GS();
        const f = (g && g.getWorldFlags) ? (g.getWorldFlags() || {}) : {};
        return !!f.streetAccess;
    }

    /**
     * Сколько лот реально заплатит.
     * Гарантированный минимум пака, но не больше цены, по которой Жора сам
     * продаёт эту вещь: иначе «купил за 28 → сдал лот за 60» — печатный станок.
     */
    function lotPay(lot, dp) {
        if (!dp) return lot.minimum_silver || 0;
        const base = Math.max(lot.minimum_silver || 0,
            dp.sellPrice(lot.item, { rate: 1, trust: false }) || 0);
        const buy = dp.buyPrice
            ? dp.buyPrice(lot.item, { rate: rate(), discount: workshopDiscount() })
            : null;
        return (typeof buy === 'number' && buy > 0) ? Math.min(base, buy) : base;
    }

    function lotsRows() {
        const dp = DP();
        if (!dp) return [];
        return lotList().map(lot => {
            const it = dp.item(lot.item);
            if (!it) return null;
            const have = entriesOf(lot.item).length;
            const sold = lotSold(lot.id);
            const res = protectionOf(lot.item);
            return {
                id: lot.id,
                code: lot.item,
                name: it.name_ru,
                place: lot.location_ru || '',
                batch: lot.quantity || 0,
                min: lotPay(lot, dp),
                have: have,
                sold: sold,
                can: !sold && have > 0 && !!res.ok
            };
        }).filter(Boolean);
    }

    function sellLot(id) {
        if (busy) return { ok: false, reason: 'busy' };
        if (!lotsUnlocked()) return { ok: false, reason: 'locked' };
        const g = GS();
        const dp = DP();
        if (!g || !dp) return { ok: false, reason: 'no_state' };
        const lot = lotList().find(l => l.id === id);
        const it = lot && dp.item(lot.item);
        if (!lot || !it) return { ok: false, reason: 'unknown' };
        if (lotSold(id)) { toast('Жора: этот лот уже сдан'); return { ok: false, reason: 'sold' }; }

        const res = protectionOf(lot.item);
        if (!res.ok) { toast('Жора: эту вещь не берём — ' + protectionText(res)); return { ok: false, reason: res.reason }; }

        const entries = entriesOf(lot.item);
        if (!entries.length) { toast('Жора: нужна хотя бы одна единица партии'); return { ok: false, reason: 'need_item' }; }

        busy = true;
        try {
            const removed = g.consumeInventoryIds ? g.consumeInventoryIds([entries[0].id]) : 0;
            if (!removed) { toast('Жора: вещь уже не в рюкзаке'); return { ok: false, reason: 'gone' }; }
            const pay = lotPay(lot, dp);
            g.addSilver(pay);
            if (g.setWorldFlag) g.setWorldFlag(lotFlag(id), true);
            toast('🤝 Лот сдан: ' + it.name_ru + ' · +' + pay + 'с (гарантированный минимум)');
            render();
            return { ok: true, price: pay };
        } finally {
            busy = false;
        }
    }

    function render() {
        const root = overlay();
        const body = root.querySelector('.tr-body');
        const g = GS();
        const dp = DP();
        if (!g || !dp) {
            body.innerHTML = '<div class="tr-empty">Правила торговли не загружены.</div>';
            root.classList.remove('hidden');
            return;
        }
        const silver = g.getSilver ? g.getSilver() : 0;
        const disc = workshopDiscount();
        const head = '<div class="tr-head">🪙 <b>' + silver + '</b> г серебра · курс дня ' + rate().toFixed(2) +
            (trust() ? ' · доверие +10%' : '') + (disc ? ' · мастерская −10%' : '') + '</div>';

        let list = '';
        if (tab === 'lots' && !lotsUnlocked()) {
            list = '<div class="tr-empty">🔒 Лоты откроются, когда впервые выйдешь в город.<br>' +
                'Пока продавай вещи во вкладке «Продать» — курс дня тот же.</div>';
        } else if (tab === 'lots') {
            const rows = lotsRows();
            list = rows.length ? rows.map(r =>
                '<div class="tr-row' + (r.can || r.sold ? '' : ' is-blocked') + '">' +
                '<span class="tr-ico">' + iconFor(r.code) + '</span>' +
                '<div class="tr-main"><div class="tr-name">' + r.name + '</div>' +
                '<div class="tr-hint">партия ' + r.batch + ' шт · ' + r.place +
                    ' · в рюкзаке ' + r.have + (r.sold ? ' · сдан' : '') + '</div></div>' +
                '<span class="tr-price">' + r.min + ' г</span>' +
                '<button class="tr-btn gold" data-lot="' + r.id + '"' +
                (r.can ? '' : ' disabled') + '>' + (r.sold ? 'Сдано' : 'Сдать') + '</button></div>'
            ).join('') : '<div class="tr-empty">Лоты сбыта не загружены.</div>';
        } else if (tab === 'sell') {
            const rows = sellRows();
            list = rows.length ? rows.map(r =>
                '<div class="tr-row' + (r.sellable ? '' : ' is-blocked') + '">' +
                '<span class="tr-ico">' + iconFor(r.code) + '</span>' +
                '<div class="tr-main"><div class="tr-name">' + r.name + '</div>' +
                '<div class="tr-hint">' + protectionText(r.res) + '</div></div>' +
                '<span class="tr-price">' + (r.price > 0 ? r.price + ' г' : '—') + '</span>' +
                '<button class="tr-btn gold" data-sell="' + (r.entryId || '') + '" data-code="' + r.code + '"' +
                (r.sellable ? '' : ' disabled') + '>Продать</button></div>'
            ).join('') : '<div class="tr-empty">В рюкзаке нет вещей из реестра пака.<br>Найденное вне реестра Жора не берёт.</div>';
        } else {
            const rows = buyRows().filter(r => !query || r.name.toLowerCase().indexOf(query) >= 0);
            list = rows.length ? rows.map(r =>
                '<div class="tr-row">' +
                '<span class="tr-ico">' + iconFor(r.code) + '</span>' +
                '<div class="tr-main"><div class="tr-name">' + r.name + '</div>' +
                '<div class="tr-hint">' + (r.use || '') + '</div></div>' +
                '<span class="tr-price">' + r.price + ' г</span>' +
                '<button class="tr-btn" data-buy="' + r.code + '"' + (silver < r.price ? ' disabled' : '') + '>Купить</button>' +
                '</div>'
            ).join('') : '<div class="tr-empty">Ничего не найдено.</div>';
        }

        body.innerHTML = head +
            '<div class="tr-tabs">' +
            '<button class="tr-tab' + (tab === 'sell' ? ' is-on' : '') + '" data-tab="sell">Продать</button>' +
            '<button class="tr-tab' + (tab === 'buy' ? ' is-on' : '') + '" data-tab="buy">Купить</button>' +
            '<button class="tr-tab' + (tab === 'lots' ? ' is-on' : '') + '" data-tab="lots">Лоты' +
                (lotsUnlocked() ? '' : ' 🔒') + '</button>' +
            '</div>' +
            (tab === 'buy' ? '<input class="tr-search" id="trSearch" placeholder="Поиск товара" value="' + query.replace(/"/g, '&quot;') + '">' : '') +
            '<div class="tr-scroll">' + list + '</div>' +
            '<div class="tr-note">Дневник и ключи не продаются. Личные вещи — только с предупреждением.' +
            (tab === 'lots' ? ' Гарантированный сбыт: разовый лот платит минимум пака независимо от курса дня.' : '') +
            (tab === 'buy' ? ' Покупка дороже продажи: перекупка невыгодна.' : '') + '</div>';

        body.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => {
            tab = b.getAttribute('data-tab');
            query = '';
            render();
        }));
        const search = body.querySelector('#trSearch');
        if (search) search.addEventListener('input', () => { query = search.value.trim().toLowerCase(); render(); body.querySelector('#trSearch').focus(); });

        body.querySelectorAll('button[data-sell]').forEach(b => b.addEventListener('click', () => {
            sell(b.getAttribute('data-sell'), b.getAttribute('data-code'));
        }));
        body.querySelectorAll('button[data-buy]').forEach(b => b.addEventListener('click', () => {
            buy(b.getAttribute('data-buy'));
        }));
        body.querySelectorAll('button[data-lot]').forEach(b => b.addEventListener('click', () => {
            sellLot(b.getAttribute('data-lot'));
        }));

        root.classList.remove('hidden');
        refreshHUD();
    }

    // ----------------------------------------------------------------------
    // СДЕЛКИ
    // ----------------------------------------------------------------------
    function sell(entryId, code) {
        if (busy || !entryId) return { ok: false, reason: 'busy' };
        const g = GS();
        const dp = DP();
        if (!g || !dp) return { ok: false, reason: 'no_state' };
        const it = dp.item(code);
        if (!it) return { ok: false, reason: 'unknown' };

        // Защита перепроверяется в момент сделки, а не только при отрисовке
        const res = protectionOf(code);
        if (!res.ok) { toast('Жора: эту вещь не продаём — ' + protectionText(res)); return { ok: false, reason: res.reason }; }
        if (res.warning) {
            // Личная вещь: предупреждение с конкретным человеком и повторное подтверждение
            const ok = global.confirm ? global.confirm('Личная вещь: ' + res.warning + '\nВсё равно продать?') : true;
            if (!ok) return { ok: false, reason: 'declined' };
        }

        const price = dp.sellPrice(code, { rate: rate(), trust: trust() });
        if (!(price > 0)) { toast('Жора: за это ничего не даст'); return { ok: false, reason: 'no_price' }; }

        busy = true;
        try {
            const removed = g.consumeInventoryIds ? g.consumeInventoryIds([entryId]) : 0;
            if (!removed) { toast('Жора: вещь уже не в рюкзаке'); return { ok: false, reason: 'gone' }; }
            g.addSilver(price);
            toast('🪙 Продано: ' + it.name_ru + ' · +' + price + ' г');
            render();
            return { ok: true, price: price };
        } finally {
            busy = false;
        }
    }

    function buy(code) {
        if (busy) return { ok: false, reason: 'busy' };
        const g = GS();
        const dp = DP();
        if (!g || !dp) return { ok: false, reason: 'no_state' };
        const it = dp.item(code);
        const price = dp.buyPrice(code, { rate: rate(), discount: workshopDiscount() });
        if (!it || price == null) return { ok: false, reason: 'not_for_sale' };
        const silver = g.getSilver ? g.getSilver() : 0;
        if (silver < price) { toast('Жора: серебра не хватает'); return { ok: false, reason: 'silver' }; }

        busy = true;
        try {
            if (!g.spendSilver(price)) return { ok: false, reason: 'silver' };
            const uniq = 'buy_' + code + '_' + Date.now().toString(36);
            g.addInventoryItem(uniq, it.name_ru, code);
            toast('🛒 Куплено: ' + it.name_ru + ' · −' + price + ' г');
            render();
            return { ok: true, price: price };
        } finally {
            busy = false;
        }
    }

    function open() {
        if (!GS()) { toast('Состояние ещё не загружено'); return; }
        tab = 'sell';
        query = '';
        render();
    }

    global.TradeScreen = {
        open: open,
        sell: sell,
        buy: buy,
        lots: lotsRows,
        lotsUnlocked: lotsUnlocked,
        lotPay: (id) => { const l = lotList().find(x => x.id === id); return l ? lotPay(l, DP()) : 0; },
        sellLot: sellLot,
        protectionOf: protectionOf,
        sellPrice: (code) => DP() ? DP().sellPrice(code, { rate: rate(), trust: trust() }) : 0,
        buyPrice: (code) => DP() ? DP().buyPrice(code, { rate: rate(), discount: workshopDiscount() }) : null
    };

    console.log('trade.js: обмен у Жоры по ценам пака с защитой вещей');
})(typeof window !== 'undefined' ? window : globalThis);
