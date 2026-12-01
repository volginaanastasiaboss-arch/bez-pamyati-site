/** Находки со своим местом в комнате и стабильным ID для сохранений. */
(function (global) {
    'use strict';

    const BOX_W = 6;
    const BOX_H = 8;
    const CATEGORY_EMOJI = {
        story: '📄', archive: '📄', materials: '🧵', electrics: '🔌', tools: '🔧',
        field: '🧭', food: '🥫', medical: '💊', valuables: '💰', home: '🏠',
        anomaly: '☢️', equipment: '🧰'
    };
    const ITEM_EMOJI = {
        window_fur: '🧶', medicine_label: '🏷️', hatch_schedule: '📋', shop_receipt: '🧾',
        vinyl: '💿', broken_radio: '📻', diary: '📓', knife: '🔪', sugar: '🫙', soap: '🧼', honey: '🍯',
        ring: '💍', porcelain_cup: '☕', work_gloves: '🧤', boots: '🥾', signal_reflector: '🔆',
        rope_hook: '🪢', first_aid_box: '🩹', weatherproof_pouch: '👝'
    };

    function plan() {
        return global.SuppliesPlan;
    }

    function stockFor(locId) {
        return (plan()?.stock[locId] || []).map(([code, id]) => {
            const item = global.DesignPack.item(code);
            return { code, id, name: item.name_ru, label: ITEM_EMOJI[code] || CATEGORY_EMOJI[item.category] || '📦' };
        });
    }

    function intersects(a, b) {
        const gap = 0.8;
        return a.x + a.w + gap > b.x && b.x + b.w + gap > a.x &&
            a.y + a.h + gap > b.y && b.y + b.h + gap > a.y;
    }

    function fixedSpots(locId) {
        return (global.WorldDB.getLocation(locId)?.hotspots || [])
            .filter(h => h.type !== 'upgrade' && (h.type !== 'search' || h.loot?.itemId))
            .map(h => ({ x: h.x, y: h.y, w: h.w || 8, h: h.h || 10 }));
    }

    /** Предметы на мебели и у стен. Свободные точки выбираются один раз для всей комнаты. */
    function spots(locId, count) {
        const occupied = fixedSpots(locId);
        const anchors = (plan().surfaces[locId] || []).map(([x, y, where]) =>
            ({ x: x - BOX_W / 2, y: y - BOX_H / 2, w: BOX_W, h: BOX_H, where }));
        const free = spot => occupied.every(box => !intersects(spot, box));
        const lower = [59, 68, 76, 49, 85, 39, 29];
        const lanes = [17, 27, 39, 50, 61, 73, 83, 9, 93];
        const fallback = lower.flatMap(y => lanes.map(x =>
            ({ x: x - BOX_W / 2, y: y - BOX_H / 2, w: BOX_W, h: BOX_H })));
        // Сдвиг внутри каждого ряда даёт разный порядок в одинаковых по форме комнатах.
        const offset = [...locId].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % lanes.length;
        const choose = index => {
            const anchor = anchors.shift();
            if (anchor && free(anchor)) return anchor;
            if (anchor) {
                // Рядом с той же полкой или тумбой, если точка закрыта дверью либо другим предметом.
                const shifts = [[0, -6], [0, 6], [-7, 0], [7, 0], [-7, -6], [7, 6]];
                for (const [dx, dy] of shifts) {
                    const shifted = { ...anchor, x: anchor.x + dx, y: anchor.y + dy };
                    if (shifted.x > 1 && shifted.y > 8 && shifted.x + BOX_W < 99 &&
                        shifted.y + BOX_H < 92 && free(shifted)) return shifted;
                }
            }
            const i = (offset + index * 3) % lanes.length;
            for (let j = 0; j < fallback.length; j++) {
                const row = ((index * 2 + Math.floor(j / lanes.length)) % lower.length) * lanes.length;
                const spot = fallback[row + (i + j) % lanes.length];
                if (free(spot)) return spot;
            }
            return null;
        };
        const out = [];
        for (let i = 0; i < count; i++) {
            const spot = choose(i);
            if (!spot) break;
            occupied.push(spot);
            out.push(spot);
        }
        return out;
    }

    function hotspots(locId) {
        const stock = stockFor(locId);
        return spots(locId, stock.length).map((spot, i) => {
            const { id, code, name, label } = stock[i];
            return { ...spot, id, type: 'collectible', itemId: id, itemCode: code, itemName: name,
                label, toastMsg: 'Взято: ' + name };
        });
    }

    // Сюжетные предметы, которые уже лежат в мире и имеют особые ID или обработчики.
    function authoredItemCode(spotId) {
        const entries = Object.entries(plan()?.authored || {});
        return entries.find(([, id]) => id === spotId)?.[0] || null;
    }

    function selfTest() {
        const checks = [];
        const add = (name, ok, detail) => checks.push({ name, ok: !!ok, detail });
        if (!plan() || !global.DesignPack || !global.WorldDB) {
            add('данные находок загружены', false);
        } else {
            const codes = new Set(Object.keys(plan().authored));
            const ids = new Set();
            const missingSpots = [];
            const roomIds = Object.keys(plan().stock);
            for (const locId of roomIds) {
                const stock = stockFor(locId);
                const points = hotspots(locId);
                if (points.length !== stock.length) missingSpots.push(locId);
                stock.forEach(row => { codes.add(row.code); ids.add(row.id); });
            }
            const missing = global.DesignPack.items.filter(item => !codes.has(item.id)).map(item => item.id);
            const authored = new Set(Object.values(global.WorldDB.LOCATIONS).flatMap(room => room.hotspots.map(spot => spot.id)));
            add('все типы предметов разложены', missing.length === 0, missing);
            add('у каждой находки отдельная точка', missingSpots.length === 0, missingSpots);
            add('id находок уникальны', ids.size === roomIds.reduce((n, id) => n + plan().stock[id].length, 0), ids.size);
            add('все локации существуют', roomIds.every(id => !!global.WorldDB.getLocation(id)));
            add('авторские сюжетные находки на месте', Object.values(plan().authored).every(id => authored.has(id)));
        }
        const passed = checks.filter(check => check.ok).length;
        return { ok: passed === checks.length, passed, total: checks.length, checks };
    }

    global.Supplies = { plan, stockFor, hotspots, authoredItemCode, selfTest };
})(typeof window !== 'undefined' ? window : globalThis);
