/**
 * elements.js — каталог элементов match-3 (Homescapes wiki + наша игра)
 *
 * Иерархия:
 *   FieldElement
 *     ├─ FieldLayer     — подложки (газон, масло) — не мешают движению
 *     ├─ CellOverlay    — путы (цепи, лёд, паутина, плющ)
 *     ├─ StaticBlocker  — блокираторы ячейки (коробки, печенье, статуи…)
 *     ├─ InteractiveObject — сборщики/рецепты (пончики, блюда…)
 *     └─ DynamicHazard  — угрозы/рост (пена, плющ-рост, генератор)
 *
 * match3.js использует window.Match3Elements для правил урона, гравитации,
 * наведения самолёта и level-design metadata (unlock level, conflicts).
 */
(function (global) {
    'use strict';

    // -------------------------------------------------------------------------
    // Базовые классы
    // -------------------------------------------------------------------------
    class FieldElement {
        constructor(id, opts) {
            this.id = id;
            this.name = opts.name || id;
            this.category = opts.category || 'unknown';
            this.unlockLevel = opts.unlockLevel || 1;
            this.maxLayers = opts.maxLayers != null ? opts.maxLayers : 1;
            this.layoutCode = opts.layoutCode != null ? opts.layoutCode : null;
            this.tileType = opts.tileType || id;
            this.combinesWith = opts.combinesWith || [];
            this.conflicts = opts.conflicts || [];
            this.notes = opts.notes || '';
            this.status = opts.status || 'live'; // live | partial | stub
        }
        allowsPlayerMove() { return true; }
        allowsGravity() { return true; }
        allowsMatch() { return true; }
        damageFromAdjacentMatch() { return 1; }
        damageFromExplosion() { return 1; }
        matchImmune() { return false; }
        absorbsRocket() { return false; }
        rainbowClearsOverlay() { return false; }
        spreadsOnIdle() { return false; }
    }

    class FieldLayer extends FieldElement {
        constructor(id, opts) {
            super(id, Object.assign({ category: 'FieldLayer' }, opts));
        }
        allowsPlayerMove() { return true; }
        allowsGravity() { return true; }
    }

    class CellOverlay extends FieldElement {
        constructor(id, opts) {
            super(id, Object.assign({ category: 'CellOverlay' }, opts));
            this.fallsWithChip = !!opts.fallsWithChip;
            this.blocksSwipe = opts.blocksSwipe !== false;
            this.blocksMatch = !!opts.blocksMatch;
        }
        allowsPlayerMove() { return !this.blocksSwipe; }
        allowsGravity() { return this.fallsWithChip; }
        allowsMatch() { return !this.blocksMatch; }
        rainbowClearsOverlay() { return optsSafe(this, 'rainbowClear', true); }
    }

    function optsSafe(self, key, def) {
        return self[key] != null ? self[key] : def;
    }

    class StaticBlocker extends FieldElement {
        constructor(id, opts) {
            super(id, Object.assign({ category: 'StaticBlocker' }, opts));
            this.explosionOnly = !!opts.explosionOnly;
            this.absorbsRocketFlag = !!opts.absorbsRocket;
        }
        allowsPlayerMove() { return false; }
        allowsGravity() { return false; }
        allowsMatch() { return false; }
        matchImmune() { return this.explosionOnly; }
        absorbsRocket() { return this.absorbsRocketFlag; }
        damageFromAdjacentMatch() {
            return this.explosionOnly ? 0 : 1;
        }
    }

    class InteractiveObject extends FieldElement {
        constructor(id, opts) {
            super(id, Object.assign({ category: 'InteractiveObject' }, opts));
            this.collectGoal = opts.collectGoal || null;
            this.falls = !!opts.falls;
        }
        allowsPlayerMove() { return false; }
        allowsGravity() { return this.falls; }
    }

    class DynamicHazard extends FieldElement {
        constructor(id, opts) {
            super(id, Object.assign({ category: 'DynamicHazard' }, opts));
            this.spreadIfIdle = opts.spreadIfIdle !== false;
            this.destroysOccupant = !!opts.destroysOccupant;
        }
        allowsPlayerMove() { return false; }
        allowsGravity() { return false; }
        allowsMatch() { return false; }
        spreadsOnIdle() { return this.spreadIfIdle; }
    }

    // -------------------------------------------------------------------------
    // Каталог
    // -------------------------------------------------------------------------
    const CATALOG = [];

    function reg(Cls, id, opts) {
        const inst = new Cls(id, opts);
        if (opts.rainbowClear != null) inst.rainbowClear = opts.rainbowClear;
        if (opts.falls != null) inst.falls = opts.falls;
        CATALOG.push(inst);
        return inst;
    }

    // --- Field Layers ---
    reg(FieldLayer, 'carpet', {
        name: 'Газон / ковёр', unlockLevel: 6, status: 'live',
        combinesWith: ['chains', 'ice', 'portals'],
        conflicts: ['ceramic'],
        notes: 'Растёт от матча/взрыва, если ≥1 фишка на ковре. Бомба на ковре красит все задетые клетки.'
    });
    reg(FieldLayer, 'oil', {
        name: 'Масло', unlockLevel: 161, layoutCode: 21, status: 'live',
        notes: 'Под фишками, не мешает свайпу. Матч/взрыв по маслу снимает. Иначе +1 сосед/ход. Кувшины — stub.'
    });
    reg(FieldLayer, 'jelly', {
        name: 'Желе (вишни)', unlockLevel: 12, maxLayers: 6, status: 'live',
        notes: 'Пустая клетка (без фишки), внутри иногда 🍒. Соседний матч/взрыв −1 слой. После снятия фишки падают сверху.'
    });

    // --- Cell Overlays ---
    reg(CellOverlay, 'chains', {
        name: 'Цепи', unlockLevel: 8, fallsWithChip: false, blocksSwipe: true, blocksMatch: false,
        rainbowClear: true, maxLayers: 2, status: 'live',
        notes: 'Нельзя свайпать. Матч рядом / на клетке −1 слой. Двойные = 2 комбинации.'
    });
    reg(CellOverlay, 'ice', {
        name: 'Лёд', unlockLevel: 131, fallsWithChip: true, blocksSwipe: true, blocksMatch: false,
        rainbowClear: true, maxLayers: 2, status: 'live',
        notes: 'Падает с фишкой. Матч/бонус −слой. Ледяные бомбы (спавн льда) — stub.'
    });
    reg(CellOverlay, 'cobweb', {
        name: 'Паутина', unlockLevel: 676, fallsWithChip: true, blocksSwipe: true, blocksMatch: false,
        rainbowClear: false, status: 'live',
        notes: 'Нельзя свайпать. Можно матчить и падать, если снизу пусто. Радуга НЕ снимает.'
    });
    reg(CellOverlay, 'ivy', {
        name: 'Плющ', unlockLevel: 4646, tileType: 'ivy', layoutCode: 17,
        fallsWithChip: false, blocksSwipe: true, blocksMatch: false,
        rainbowClear: false, status: 'live',
        notes: 'Снимается матчем/бустером. Если не трогать — расползается.'
    });

    // --- Static Blockers (как цепи: соседняя комбинация) ---
    reg(StaticBlocker, 'box', {
        name: 'Коробки', unlockLevel: 22, maxLayers: 6, layoutCode: 2, tileType: 'box', status: 'live',
        notes: 'До 6 слоёв (печать, марки, ленты, коробка). Соседний матч −1; взрыв может −2.'
    });
    reg(StaticBlocker, 'cookie', {
        name: 'Печенье', unlockLevel: 31, maxLayers: 3, layoutCode: 10, tileType: 'cookie',
        absorbsRocket: true, status: 'live',
        notes: '3 слоя как цепи. Ракета: −1 слой и поглощается.'
    });
    reg(StaticBlocker, 'fuse', {
        name: 'Предохранитель', unlockLevel: 301, maxLayers: 2, layoutCode: 30, tileType: 'fuse', status: 'live'
    });
    reg(StaticBlocker, 'grate', {
        name: 'Решётка', unlockLevel: 324, maxLayers: 2, layoutCode: 31, tileType: 'grate', status: 'live'
    });
    reg(StaticBlocker, 'nut', {
        name: 'Орех', unlockLevel: 351, maxLayers: 3, layoutCode: 12, tileType: 'nut',
        explosionOnly: false, status: 'live',
        notes: 'Как цепи: 3 соседние комбинации. Ракета проходит.'
    });
    reg(StaticBlocker, 'stone', {
        name: 'Фигурки из камня', unlockLevel: 221, maxLayers: 3, layoutCode: 16, tileType: 'stone',
        explosionOnly: false, status: 'live',
        notes: 'Не двигаются. 3 комбинации рядом (wiki).'
    });
    reg(StaticBlocker, 'ceramic', {
        name: 'Плитка', unlockLevel: 1356, maxLayers: 2, layoutCode: 22, status: 'live',
        notes: '1-й слой (глазурь) — только бонус/взрыв; 2-й — комбинация. Блокирует ковёр.'
    });
    reg(StaticBlocker, 'vase', {
        name: 'Ваза', unlockLevel: 1, maxLayers: 2, layoutCode: 8, tileType: 'vase', status: 'live'
    });
    reg(StaticBlocker, 'surpriseBox', {
        name: 'Коробка-сюрприз', unlockLevel: 1, maxLayers: 5, layoutCode: 11, tileType: 'surpriseBox', status: 'live',
        notes: 'До 5 слоёв (бантик→ленты→коробка). После: бустер или другой блокиратор.'
    });
    reg(StaticBlocker, 'plaid', {
        name: 'Плед / покрывало', unlockLevel: 6476, maxLayers: 4, layoutCode: 18, tileType: 'plaid', status: 'partial',
        notes: 'Многослойный покров (стежки). Полные blankets — stub.'
    });
    reg(StaticBlocker, 'ringCase', {
        name: 'Кольца / футляр', unlockLevel: 1, maxLayers: 4, layoutCode: 14, tileType: 'ringCase', status: 'partial',
        notes: 'Wiki: как цепи до 4 слоёв. У нас open-once sealed ring/empty.'
    });
    reg(StaticBlocker, 'ribbon', {
        name: 'Лента с бантами', unlockLevel: 1, maxLayers: 5, layoutCode: 15, tileType: 'ribbon', status: 'live',
        notes: 'Несколько клеток по горизонтали. Слои; развязали 1 бант — вся лента.'
    });
    reg(StaticBlocker, 'carpetRoll', {
        name: 'Рулон ковра', unlockLevel: 1, maxLayers: 6, layoutCode: 9, tileType: 'carpetRoll', status: 'live',
        notes: 'Как цепь до 6 слоёв; в конце кладёт ковёр.'
    });

    // --- Interactive / goals ---
    reg(InteractiveObject, 'donut', {
        name: 'Пончики', unlockLevel: 18, tileType: 'donut', falls: true, collectGoal: 'donut', status: 'live',
        notes: 'Не свайпаются. Падают вниз при пустоте; на нижней границе — сбор.'
    });
    reg(InteractiveObject, 'apples', {
        name: 'Яблоки на блюде', unlockLevel: 51, layoutCode: 23, tileType: 'appleDish', status: 'live',
        notes: '2×2, слои = число яблок. Матч рядом / power-up −1. Пустое блюдо исчезает.'
    });
    reg(StaticBlocker, 'appleDishPart', {
        name: 'Слот блюда', unlockLevel: 51, tileType: 'appleDishPart', maxLayers: 1, status: 'live'
    });
    reg(InteractiveObject, 'safe', {
        name: 'Сейф', unlockLevel: 20276, layoutCode: 24, status: 'stub',
        notes: 'N ударов бустерами → золото.'
    });
    reg(InteractiveObject, 'oven', {
        name: 'Печка', unlockLevel: 18, layoutCode: 27, tileType: 'oven', status: 'live',
        notes: 'Комбинация рядом → появляется пончик в свободной клетке по гравитации. Неразрушима.'
    });
    reg(InteractiveObject, 'alarmClock', {
        name: 'Будильник', unlockLevel: 1, maxLayers: 6, status: 'stub',
        notes: 'Убрать за N ходов (до 6), иначе провал/штраф.'
    });
    reg(InteractiveObject, 'toaster', {
        name: 'Тостер', unlockLevel: 1, maxLayers: 3, status: 'stub',
        notes: '3 комбинации → хлеб для цели.'
    });
    reg(InteractiveObject, 'yarnBall', {
        name: 'Клубок', unlockLevel: 1, status: 'stub',
        notes: 'Комбинации спускают клубок к корзине.'
    });
    reg(InteractiveObject, 'flowerPot', {
        name: 'Цветок в горшке', unlockLevel: 1, maxLayers: 3, status: 'stub',
        notes: '3 комбинации → распускается.'
    });
    reg(InteractiveObject, 'magicHat', {
        name: 'Волшебная шляпа', unlockLevel: 1, status: 'stub',
        notes: 'На лейбле элемент и число; собрать N — шляпа исчезает.'
    });
    reg(InteractiveObject, 'puzzle', {
        name: 'Пазл', unlockLevel: 1, status: 'stub',
        notes: 'Сам блок не бьётся: собирать пакетики с деталями в другом месте.'
    });
    reg(InteractiveObject, 'catTreat', {
        name: 'Кошачье лакомство', unlockLevel: 1, maxLayers: 6, status: 'stub',
        notes: '2×2, до 6 слоёв; сначала общая коробка, потом по клеткам.'
    });
    reg(InteractiveObject, 'cookieBasket', {
        name: 'Корзинка с печеньем', unlockLevel: 1, maxLayers: 3, status: 'stub',
        notes: '3 комбинации → 3 печенья на поле.'
    });
    reg(InteractiveObject, 'cornCan', {
        name: 'Контейнер с кукурузой', unlockLevel: 1, status: 'stub',
        notes: 'Комбинации открывают крышку; без ударов — закрывается обратно.'
    });
    reg(InteractiveObject, 'phone', {
        name: 'Телефон', unlockLevel: 80, layoutCode: 28, tileType: 'phone', status: 'live',
        notes: 'Каждый 2-й ход звонит 1 ход; только тогда снимается матчем/взрывом рядом.'
    });
    reg(InteractiveObject, 'donutMaker', {
        name: 'Пончиковый автомат', unlockLevel: 251, status: 'stub',
        notes: 'Тесто→нагрев→глазурь→посыпка. Жёлтые индикаторы = запас.'
    });
    reg(InteractiveObject, 'plasmaGlobe', {
        name: 'Плазменная лампа', unlockLevel: 1706, status: 'stub',
        notes: '3 комбинации → сжигает самый частый цвет (как радуга; не печенье).'
    });
    reg(InteractiveObject, 'gramophone', {
        name: 'Граммофон', unlockLevel: 1, status: 'stub',
        notes: '3 комбинации → нота на фишке; тип фишки меняется каждый ход.'
    });

    // --- Movement / field mechanics ---
    reg(FieldLayer, 'gravitation', {
        name: 'Гравитация', unlockLevel: 25, status: 'live',
        notes: 'Падение up/left/right/down. Стрелки на краю. Не блокируется.'
    });
    reg(FieldLayer, 'portals', {
        name: 'Порталы', unlockLevel: 41, status: 'live',
        notes: 'Жёлтый вход → синий выход. Выход может быть занят.'
    });
    reg(FieldLayer, 'walls', {
        name: 'Стены', unlockLevel: 71, status: 'live',
        notes: 'Между клетками: блок свайпа, матчи сквозь ок. Wiki: power-up может ломать.'
    });
    reg(FieldLayer, 'windowBlinds', {
        name: 'Жалюзи', unlockLevel: 401, layoutCode: 29, status: 'live',
        notes: 'Закрывают клетки (без фишек); матч рядом поднимает снизу на 1. Взрыв/ракета — сильнее. Цель blinds = все открыть.'
    });
    reg(FieldLayer, 'blankets', {
        name: 'Покрывала', unlockLevel: 6476, status: 'stub',
        notes: 'Снять все стежки. См. plaid partial.'
    });

    // --- Dynamic Hazards ---
    reg(DynamicHazard, 'foam', {
        name: 'Мыльная пена', unlockLevel: 91, tileType: 'foam', status: 'live',
        destroysOccupant: true, spreadIfIdle: true,
        notes: 'Закрывает фишки. Матч рядом. Если не трогать — расползается.'
    });
    reg(DynamicHazard, 'purpleFoam', {
        name: 'Фиолетовая пена', unlockLevel: 91, tileType: 'purpleFoam', layoutCode: 13, status: 'live',
        destroysOccupant: true, spreadIfIdle: true, maxLayers: 2,
        notes: '2 слоя (2 комбинации). Иначе как пена.'
    });
    reg(DynamicHazard, 'elementGen', {
        name: 'Генератор', unlockLevel: 111, layoutCode: 26, tileType: 'elementGen',
        spreadIfIdle: false, status: 'live',
        notes: 'Выдаёт элемент с лейбла, если свободно «ниже» (по гравитации).'
    });
    reg(DynamicHazard, 'soapFoamer', {
        name: 'Флакон пены', unlockLevel: 301, layoutCode: 25, tileType: 'soapFoamer',
        spreadIfIdle: false, status: 'live',
        notes: 'Неуничтожим. Спавнит пену; оглушение матчем рядом.'
    });
    reg(DynamicHazard, 'oilJug', {
        name: 'Кувшин с маслом', unlockLevel: 161, status: 'stub',
        notes: 'Сначала кувшин, потом разлитое масло.'
    });
    reg(DynamicHazard, 'waterBucket', {
        name: 'Ведро с водой', unlockLevel: 1, status: 'stub',
        notes: 'Сначала вся вода вокруг, потом ведро.'
    });
    reg(DynamicHazard, 'ivyHazard', {
        name: 'Плющ (рост)', unlockLevel: 4646, tileType: 'ivy', spreadIfIdle: true, status: 'live'
    });

    // -------------------------------------------------------------------------
    // Индексы
    // -------------------------------------------------------------------------
    const byId = Object.create(null);
    const byTileType = Object.create(null);
    const byLayoutCode = Object.create(null);

    CATALOG.forEach(el => {
        byId[el.id] = el;
        if (el.tileType) byTileType[el.tileType] = el;
        if (el.layoutCode != null) byLayoutCode[el.layoutCode] = el;
    });

    const BoosterRules = {
        rocketHitsCell(tile, overlay) {
            if (!tile && !overlay) return { damage: 0, stop: false, absorb: false };
            if (tile && tile.type === 'cookie') {
                return { damage: 1, stop: true, absorb: true, explosion: false };
            }
            if (tile && byTileType[tile.type] && byTileType[tile.type].absorbsRocket()) {
                return { damage: 1, stop: true, absorb: true, explosion: false };
            }
            if (tile && tile.type === 'stone') {
                return { damage: 1, stop: false, absorb: false, explosion: false };
            }
            if (tile && tile.type === 'nut') {
                return { damage: 1, stop: false, absorb: false, explosion: false };
            }
            return { damage: 1, stop: false, absorb: false, explosion: true };
        },

        planeTargetScore(ctx) {
            let score = 0;
            if (ctx.iceBombTimer != null) score += 1000 - (ctx.iceBombTimer | 0);
            if (ctx.foam || ctx.tileType === 'foam' || ctx.tileType === 'purpleFoam') score += 500;
            if (ctx.oil) score += 480;
            if (ctx.isLevelGoal) score += 300;
            if (ctx.frozen) score += 120;
            if (ctx.chained) score += 100;
            if (ctx.webbed) score += 80;
            if (ctx.tileType === 'box' || ctx.tileType === 'cookie') score += 60;
            return score;
        },

        rainbowClearsOverlayKey(key) {
            if (key === 'cobweb' || key === 'webbed') return false;
            if (key === 'chains' || key === 'chained' || key === 'ice' || key === 'frozen') return true;
            const el = byId[key];
            return el ? !!el.rainbowClearsOverlay() : false;
        }
    };

    const API = {
        FieldElement,
        FieldLayer,
        CellOverlay,
        StaticBlocker,
        InteractiveObject,
        DynamicHazard,
        catalog: CATALOG,
        byId,
        byTileType,
        byLayoutCode,
        BoosterRules,

        isStaticBlockerType(type) {
            if (!type) return false;
            const el = byTileType[type];
            if (el && (el.category === 'StaticBlocker' || el.category === 'DynamicHazard')) return true;
            return [
                'box', 'vase', 'carpetRoll', 'cookie', 'surpriseBox', 'nut',
                'purpleFoam', 'ringCase', 'ribbon', 'stone', 'plaid', 'ivy', 'foam',
                'ceramic', 'soapFoamer', 'elementGen', 'oven', 'phone',
                'safe', 'appleDish', 'appleDishPart'
            ].includes(type);
        },

        isExplosionOnly(type) {
            // Wiki: орех/статуя бьются соседними комбинациями
            const el = byTileType[type];
            return el ? el.matchImmune() : false;
        },

        absorbsRocket(type) {
            const el = byTileType[type];
            return el ? el.absorbsRocket() : type === 'cookie';
        },

        canPlayerMoveTile(tile) {
            if (!tile) return false;
            if (tile.chained || tile.frozen || tile.webbed) return false;
            if (this.isStaticBlockerType(tile.type)) return false;
            if (tile.type === 'donut') return false;
            return true;
        },

        canGravityMoveTile(tile) {
            if (!tile) return false;
            if (tile.chained) return false; // цепи держат
            // лёд и паутина падают с фишкой
            if (this.isStaticBlockerType(tile.type) && tile.type !== 'donut') return false;
            if (tile.type === 'donut') return true;
            return true;
        },

        canPlaceCarpet(r, c, ceramicGrid) {
            if (ceramicGrid && ceramicGrid[r] && ceramicGrid[r][c] > 0) return false;
            return true;
        },

        /** Сводка для дебага / UI */
        summaryByStatus() {
            const out = { live: [], partial: [], stub: [] };
            CATALOG.forEach(e => {
                const s = e.status || 'live';
                if (!out[s]) out[s] = [];
                out[s].push(e.id);
            });
            return out;
        }
    };

    global.Match3Elements = API;
})(typeof window !== 'undefined' ? window : globalThis);
