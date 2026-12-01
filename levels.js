// ================================================
// levels.js — seeded + lazy генерация уровней
// ================================================

(function() {
    const COLS = 9;
    const ROWS = 11;
    const TOTAL_LEVELS = 10050;
    const levelCache = Object.create(null);

    console.log("levels.js: seeded lazy-генератор...");

    /** Детерминированный PRNG (mulberry32) от seed */
    function mulberry32(seed) {
        let a = seed >>> 0;
        return function() {
            a |= 0;
            a = (a + 0x6D2B79F5) | 0;
            let t = Math.imul(a ^ (a >>> 15), 1 | a);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    function seedForLevel(levelId) {
        return (levelId * 9973 + 0xC0FFEE) >>> 0;
    }

    const LAYOUTS = {
        // прямоугольник 7×6 — L1 обучение
        rect76: [
            [1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1]
        ],
        // плюс 8×8 — L2 обучение ракетам, 52 клетки
        plus8: [
            [0, 1, 1, 1, 1, 1, 1, 0],
            [0, 1, 1, 1, 1, 1, 1, 0],
            [0, 1, 1, 1, 1, 1, 1, 0],
            [1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 0, 0, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1],
            [0, 1, 1, 1, 1, 1, 1, 0],
            [0, 1, 1, 1, 1, 1, 1, 0]
        ],
        // сердце 11×8 — L3 обучение бомбам, 63 клетки
        heartTall: [
            [0, 0, 0, 0, 1, 1, 1, 0],
            [0, 0, 0, 1, 1, 1, 1, 1],
            [0, 0, 0, 1, 1, 1, 1, 1],
            [0, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 0],
            [1, 1, 1, 1, 1, 1, 1, 1],
            [0, 1, 1, 1, 1, 1, 1, 1],
            [0, 0, 0, 1, 1, 1, 1, 1],
            [0, 0, 0, 1, 1, 1, 1, 1],
            [0, 0, 0, 0, 1, 1, 1, 0]
        ],
        square: [
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1]
        ],
        centerHole: [
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 0, 0, 1, 1, 1],
            [1, 1, 1, 1, 0, 0, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1]
        ],
        islands: [
            [1, 1, 1, 1, 0, 0, 1, 1, 1],
            [1, 1, 1, 1, 0, 0, 1, 1, 1],
            [1, 1, 1, 1, 0, 0, 1, 1, 1],
            [1, 1, 1, 1, 0, 0, 1, 1, 1],
            [1, 1, 1, 1, 0, 0, 1, 1, 1],
            [1, 1, 1, 1, 0, 0, 1, 1, 1],
            [1, 1, 1, 1, 0, 0, 1, 1, 1],
            [1, 1, 1, 1, 0, 0, 1, 1, 1],
            [1, 1, 1, 1, 0, 0, 1, 1, 1],
            [1, 1, 1, 1, 0, 0, 1, 1, 1],
            [1, 1, 1, 1, 0, 0, 1, 1, 1]
        ],
        fortress: [
            [1, 0, 1, 0, 0, 0, 1, 0, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 2, 1, 1, 1, 1],
            [1, 1, 1, 1, 2, 1, 1, 1, 1],
            [0, 1, 1, 2, 2, 2, 1, 1, 0],
            [1, 1, 1, 1, 2, 1, 1, 1, 1],
            [1, 1, 1, 1, 2, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [0, 0, 1, 1, 1, 1, 1, 0, 0]
        ],
        // 7×7 в центре 11×9
        sixBySix: [
            [0, 0, 0, 0, 0, 0, 0, 0, 0],
            [0, 0, 0, 0, 0, 0, 0, 0, 0],
            [0, 1, 1, 1, 1, 1, 1, 1, 0],
            [0, 1, 1, 1, 1, 1, 1, 1, 0],
            [0, 1, 1, 1, 1, 1, 1, 1, 0],
            [0, 1, 1, 1, 1, 1, 1, 1, 0],
            [0, 1, 1, 1, 1, 1, 1, 1, 0],
            [0, 1, 1, 1, 1, 1, 1, 1, 0],
            [0, 1, 1, 1, 1, 1, 1, 1, 0],
            [0, 0, 0, 0, 0, 0, 0, 0, 0],
            [0, 0, 0, 0, 0, 0, 0, 0, 0]
        ],
        // крест 11×9 (усечённые углы)
        sixCross: [
            [0, 0, 0, 0, 0, 0, 0, 0, 0],
            [0, 0, 1, 1, 1, 1, 1, 0, 0],
            [0, 1, 1, 1, 1, 1, 1, 1, 0],
            [0, 1, 1, 1, 1, 1, 1, 1, 0],
            [0, 1, 1, 1, 1, 1, 1, 1, 0],
            [0, 1, 1, 1, 1, 1, 1, 1, 0],
            [0, 1, 1, 1, 1, 1, 1, 1, 0],
            [0, 1, 1, 1, 1, 1, 1, 1, 0],
            [0, 1, 1, 1, 1, 1, 1, 1, 0],
            [0, 0, 1, 1, 1, 1, 1, 0, 0],
            [0, 0, 0, 0, 0, 0, 0, 0, 0]
        ],
        // фрагменты 11×9
        fragmented: [
            [0, 1, 1, 0, 0, 0, 1, 1, 0],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [0, 1, 1, 0, 0, 0, 1, 1, 0],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [0, 1, 1, 0, 0, 0, 1, 1, 0]
        ],
        // 9×10 — L4 самолётик (2×2), 52 клетки
        plane9x10: [
            [0, 0, 0, 0, 1, 1, 0, 0, 0, 0],
            [1, 1, 0, 1, 1, 1, 1, 0, 1, 1],
            [1, 1, 0, 1, 1, 1, 1, 0, 1, 1],
            [1, 0, 0, 1, 1, 1, 1, 0, 0, 1],
            [0, 0, 0, 1, 1, 1, 1, 0, 0, 0],
            [1, 0, 0, 1, 1, 1, 1, 0, 0, 1],
            [1, 1, 0, 1, 1, 1, 1, 0, 1, 1],
            [1, 1, 0, 1, 1, 1, 1, 0, 1, 1],
            [0, 0, 0, 0, 1, 1, 0, 0, 0, 0]
        ],
        // 9×9 «микроб» — L5 радуга, 61 клетка
        microbe9x9: [
            [0, 0, 1, 0, 1, 0, 1, 0, 0],
            [0, 1, 1, 1, 1, 1, 1, 1, 0],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [0, 1, 1, 1, 1, 1, 1, 1, 0],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [0, 1, 1, 1, 1, 1, 1, 1, 0],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [0, 1, 1, 1, 1, 1, 1, 1, 0],
            [0, 0, 1, 0, 1, 0, 1, 0, 0]
        ],
        // три вертикальных сегмента (газон) 11×9
        tripleSeg: [
            [0, 0, 0, 0, 0, 0, 0, 0, 0],
            [1, 1, 0, 1, 1, 0, 1, 1, 0],
            [1, 1, 0, 1, 1, 0, 1, 1, 0],
            [1, 1, 0, 1, 1, 0, 1, 1, 0],
            [1, 1, 0, 1, 1, 0, 1, 1, 0],
            [1, 1, 0, 1, 1, 0, 1, 1, 0],
            [1, 1, 0, 1, 1, 0, 1, 1, 0],
            [1, 1, 0, 1, 1, 0, 1, 1, 0],
            [1, 1, 0, 1, 1, 0, 1, 1, 0],
            [1, 1, 0, 1, 1, 0, 1, 1, 0],
            [0, 0, 0, 0, 0, 0, 0, 0, 0]
        ],
        // stage2: 11×9 с вырезами
        carpetZone2: [
            [0, 1, 1, 1, 1, 1, 1, 1, 0],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 0, 1, 1, 0, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 0, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [0, 1, 1, 1, 1, 1, 1, 1, 0]
        ],
        // широкое поле 11×9
        wideCarpet: [
            [0, 0, 0, 0, 0, 0, 0, 0, 0],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1]
        ],
        // арена цепей 11×9 (без углов)
        chainArena: [
            [0, 1, 1, 1, 1, 1, 1, 1, 0],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [0, 1, 1, 1, 1, 1, 1, 1, 0]
        ],
        // песочные часы 11×9
        hourglass: [
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [0, 0, 1, 1, 1, 1, 1, 0, 0],
            [0, 0, 1, 1, 1, 1, 1, 0, 0],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1]
        ],
        // V-цепи 11×9
        chainV: [
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [0, 1, 1, 1, 1, 1, 1, 1, 0],
            [0, 0, 1, 1, 1, 1, 1, 0, 0],
            [0, 0, 0, 1, 1, 1, 0, 0, 0],
            [0, 0, 0, 0, 1, 0, 0, 0, 0],
            [0, 0, 0, 0, 0, 0, 0, 0, 0],
            [0, 0, 0, 0, 0, 0, 0, 0, 0]
        ],
        // арена желе 11×9
        jellyArena: [
            [0, 0, 1, 1, 1, 1, 1, 0, 0],
            [0, 1, 1, 1, 1, 1, 1, 1, 0],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [0, 1, 1, 1, 1, 1, 1, 1, 0],
            [0, 0, 1, 1, 1, 1, 1, 0, 0]
        ],
        cross: [
            [0, 0, 0, 1, 1, 1, 0, 0, 0],
            [0, 0, 1, 1, 1, 1, 1, 0, 0],
            [0, 1, 1, 1, 1, 1, 1, 1, 0],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [0, 1, 1, 1, 1, 1, 1, 1, 0],
            [0, 0, 1, 1, 1, 1, 1, 0, 0],
            [0, 0, 0, 1, 1, 1, 0, 0, 0]
        ],
        // симметричная «H» 8×9 — L16 мульти-цель
        hGrid: [
            [1, 1, 1, 1, 0, 1, 1, 1, 1],
            [1, 1, 1, 1, 0, 1, 1, 1, 1],
            [1, 1, 1, 1, 0, 1, 1, 1, 1],
            [1, 1, 1, 1, 0, 1, 1, 1, 1],
            [1, 1, 4, 5, 1, 5, 4, 1, 1],
            [1, 1, 1, 1, 7, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 0, 1, 1, 1, 1]
        ],
        // форма 2 — L18: 9×9, порталы, 22 печеньки (code 10) в боковых колонках
        form2: [
            [0, 0, 1, 1, 1, 1, 1, 0, 0],
            [10,0, 1, 1, 1, 1, 1, 0,10],
            [10,0, 1, 1, 1, 1, 1, 0,10],
            [10,0, 1, 1, 1, 1, 1, 0,10],
            [10,0, 1, 1, 1, 1, 1, 0,10],
            [10,0, 0, 1, 1, 1, 0, 0,10],
            [10,10,0, 1, 1, 1, 0,10,10],
            [10,10,0, 1, 1, 1, 0,10,10],
            [10,10,0, 1, 1, 1, 0,10,10]
        ],
        // форма 1 — L17: 8×7, простое поле, две дырки сверху, дырки по краям снизу
        form1: [
            [1, 1, 1, 0, 1, 1, 1],
            [1, 1, 1, 0, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1],
            [0, 1, 1, 1, 1, 1, 0],
            [1, 1, 1, 1, 1, 1, 1],
            [0, 1, 1, 1, 1, 1, 0]
        ],
        // форма 3 — L? : 11×9, вертикальные песочные часы, 71 клетка
        form3: [
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [0, 1, 1, 1, 1, 1, 1, 1, 0],
            [0, 1, 1, 1, 1, 1, 1, 1, 0],
            [0, 0, 1, 1, 1, 1, 1, 0, 0],
            [0, 0, 1, 1, 1, 1, 1, 0, 0],
            [0, 0, 0, 1, 1, 1, 0, 0, 0],
            [0, 0, 0, 1, 1, 1, 0, 0, 0],
            [0, 1, 1, 1, 1, 1, 1, 1, 0],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [0, 1, 1, 1, 1, 1, 1, 1, 0]
        ],
        // форма 4 — L? : 10×9, широкие секции + мостик 3 кл (для 2×2 статики: печка, корзина)
        form4: [
            [1, 1, 1, 1, 1, 1, 1, 0, 0],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 0, 0],
            [0, 0, 0, 0, 1, 1, 1, 0, 0],
            [0, 0, 0, 0, 1, 1, 1, 0, 0],
            [1, 1, 1, 1, 1, 1, 1, 0, 0],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 0, 0]
        ],
        // ═══════════════════════════════════════════════════════════════════
        // L6 ПОЛЕ — ЗАФИКСИРОВАНО ПО ТЗ (тз/Шаблон ТЗ уровня 6.md). НЕ МЕНЯТЬ ФОРМУ!
        // 34×9 = 107 клеток. 0=дыра, 1=клетка, 3=бомба, 4=ракета.
        // Ковёр («к») — scroll34x9_carpet; под Б и Р тоже ковёр.
        // Вид (ровно как в ТЗ):
        // 00000000000000к00000000000ккккккк0
        // 0000к1к000000010000000000011111110
        // 000000к00000001к000к00000к1111111к
        // 001к1000000000к00к1110000к111Б111к
        // 00к1к00000000000000000000к111Р111к
        // к000000000000000000к00000к1111111к
        // 11к0000000000000000100000к1111111к
        // 00000000000000к000к1000000111111к0
        // 0000000000000к11к00к000000ккккккк0
        // Скролл: 3 фазы cols [0-11]/[12-23]/[24-33]. Менять можно только chips.
        // ═══════════════════════════════════════════════════════════════════
        scroll34x9: [
            [0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,1,0],
            [0,0,0,0,1,1,1,0,0,0,0,0,0,0,1,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,1,0],
            [0,0,0,0,0,0,1,0,0,0,0,0,0,0,1,1,0,0,0,1,0,0,0,0,0,1,1,1,1,1,1,1,1,1],
            [0,0,1,1,1,0,0,0,0,0,0,0,0,0,1,0,0,1,1,1,1,0,0,0,0,1,1,1,1,3,1,1,1,1],
            [0,0,1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,4,1,1,1,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,0,0,0,0,0,1,1,1,1,1,1,1,1,1],
            [1,1,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,0,0,0,0,0,1,1,1,1,1,1,1,1,1],
            [0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,0,0,0,1,1,0,0,0,0,0,0,1,1,1,1,1,1,1,0],
            [0,0,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,0,0,1,0,0,0,0,0,0,1,1,1,1,1,1,1,0],
        ],
        // стартовый ковёр L6 (под Б/Р тоже); 1=ковёр
        // 00000000000000к00000000000ккккккк0
        // 0000к1к000000010000000000011111110
        // 000000к00000001к000к00000к1111111к
        // 001к1000000000к00к1110000к111Б111к
        // 00к1к00000000000000000000к111Р111к
        // к000000000000000000к00000к1111111к
        // 11к0000000000000000100000к1111111к
        // 00000000000000к000к1000000111111к0
        // 0000000000000к11к00к000000ккккккк0
        scroll34x9_carpet: [
            [0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,0,0,0,0,0,0,0,0,0,0,0,1,1,1,1,1,1,1,0],
            [0,0,0,0,1,0,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],
            [0,0,0,0,0,0,1,0,0,0,0,0,0,0,0,1,0,0,0,1,0,0,0,0,0,1,0,0,0,0,0,0,0,1],
            [0,0,0,1,0,0,0,0,0,0,0,0,0,0,1,0,0,1,0,0,0,0,0,0,0,1,0,0,0,1,0,0,0,1],
            [0,0,1,0,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,0,0,0,1,0,0,0,1],
            [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,0,0,0,0,0,1,0,0,0,0,0,0,0,1],
            [0,0,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,0,0,0,0,0,0,0,1],
            [0,0,0,0,0,0,0,0,0,0,0,0,0,0,1,0,0,0,1,0,0,0,0,0,0,0,0,0,0,0,0,0,1,0],
            [0,0,0,0,0,0,0,0,0,0,0,0,0,1,0,0,1,0,0,1,0,0,0,0,0,0,1,1,1,1,1,1,1,0],
        ],
        // Фишки L6 по карте автора (форма поля НЕ трогаем):
        // 2=bullet  3=stake  4=garlic  5=vial  6=heart  |  Б/Р = layout 3/4 (null)
        // 0000000000000060000000000023424320
        // 0000443000000060000000000065353560
        // 0000004000000026000200000446464644
        // 006260000000006002252000033535Б533
        // 002620000000000000000000222424Р422
        // 3000000000000000000300000554545455
        // 4330000000000000000300000663626266
        // 0000000000000040003600000024353420
        // 0000000000000454400300000052424250
        scroll34x9_chips: [
            [null,null,null,null,null,null,null,null,null,null,null,null,null,null,'heart',null,null,null,null,null,null,null,null,null,null,null,'bullet','stake','garlic','bullet','garlic','stake','bullet',null],
            [null,null,null,null,'garlic','garlic','stake',null,null,null,null,null,null,null,'heart',null,null,null,null,null,null,null,null,null,null,null,'heart','vial','stake','vial','stake','vial','heart',null],
            [null,null,null,null,null,null,'garlic',null,null,null,null,null,null,null,'bullet','heart',null,null,null,'bullet',null,null,null,null,null,'garlic','garlic','heart','garlic','heart','garlic','heart','garlic','garlic'],
            [null,null,'heart','bullet','heart',null,null,null,null,null,null,null,null,null,'heart',null,null,'bullet','bullet','vial','bullet',null,null,null,null,'stake','stake','vial','stake',null,'vial','vial','stake','stake'],
            [null,null,'bullet','heart','bullet',null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,'bullet','bullet','garlic','bullet',null,'garlic','garlic','bullet','bullet'],
            ['stake',null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,'stake',null,null,null,null,null,'vial','vial','garlic','vial','garlic','vial','garlic','vial','vial'],
            ['garlic','stake','stake',null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,'stake',null,null,null,null,null,'heart','heart','stake','heart','bullet','heart','bullet','heart','heart'],
            [null,null,null,null,null,null,null,null,null,null,null,null,null,null,'garlic',null,null,null,'stake','heart',null,null,null,null,null,null,'bullet','garlic','stake','vial','stake','garlic','bullet',null],
            [null,null,null,null,null,null,null,null,null,null,null,null,null,'garlic','vial','garlic','garlic',null,null,'stake',null,null,null,null,null,null,'vial','bullet','garlic','bullet','garlic','bullet','vial',null],
        ],
    };

    function cloneLayout(key) {
        if (Array.isArray(key)) return JSON.parse(JSON.stringify(key)); // массив напрямую
        return JSON.parse(JSON.stringify(LAYOUTS[key] || LAYOUTS.square));
    }

    /**
     * Две пары порталов на реальных клетках поля.
     * Координаты подбираются по маске, поэтому на фигурных полях (islands,
     * cross, fortress…) порталы не попадают в дырки: иначе телепорт молча
     * не работает — вход стоит на дырке или выход ведёт в пустоту.
     */
    function portalsForLayout(layout) {
        const rows = layout.length;
        const cols = (layout[0] || []).length;
        const mid = Math.floor(cols / 2);

        function pick(colFrom, colTo, fromBottom) {
            for (let k = 0; k < rows; k++) {
                const r = fromBottom ? rows - 1 - k : k;
                for (let c = colFrom; c < colTo; c++) {
                    if (layout[r] && layout[r][c]) return [r, c];
                }
            }
            return null;
        }

        const pairs = {};
        const used = Object.create(null);
        const add = (dest, src) => {
            if (!dest || !src) return;
            const d = dest[0] + ',' + dest[1];
            const s = src[0] + ',' + src[1];
            if (d === s || used[d] || used[s]) return;
            pairs[d] = s;
            used[d] = true;
            used[s] = true;
        };

        // Низ слева ← верх справа, низ справа ← верх слева
        add(pick(0, mid, true), pick(mid, cols, false));
        add(pick(mid, cols, true), pick(0, mid, false));
        return pairs;
    }

    /**
     * Слой не должен висеть на дырке поля. Особенно газон: getCarpetCount()
     * считает все отметки подряд, поэтому ковёр на дырке незаметно засчитывался
     * в цель. Лёд/цепи/стены на дырке просто мусор в данных — чистим заодно.
     */
    function trimLayerToLayout(layer, layout) {
        if (!Array.isArray(layer) || !Array.isArray(layout)) return;
        for (let r = 0; r < layer.length; r++) {
            if (!Array.isArray(layer[r]) || !layout[r]) continue;
            for (let c = 0; c < layer[r].length; c++) {
                if (layer[r][c] && !layout[r][c]) layer[r][c] = 0;
            }
        }
    }

    function emptyGrid() {
        const g = [];
        for (let r = 0; r < ROWS; r++) g.push(new Array(COLS).fill(0));
        return g;
    }

    /** Пустая сетка произвольного размера (для зон Level-14 с нестандартными размерами) */
    function emptyGridOfSize(rows, cols) {
        const g = [];
        for (let r = 0; r < rows; r++) g.push(new Array(cols).fill(0));
        return g;
    }

    function getLayoutKeyForLevel(levelId) {
        if (levelId === 1) return "rect76"; // L1: 7×6 обучение, святая вода
        if (levelId === 2) return "plus8";  // L2: 8×8 плюс, ракеты
        if (levelId === 3) return "heartTall";
        if (levelId === 4) return "plane9x10"; // L4: 9×10, самолётик (52 клетки)
        if (levelId === 5) return "microbe9x9"; // L5: 9×9 микроб, 61 кл, радуга
        if (levelId === 6) return "scroll34x9"; // L6: 34×9 горидонтальный перекат
        if (levelId === 7) return "wideCarpet"; // L7: 8×7=56 + газон-полоса
        if (levelId === 8) return "chainArena"; // L8: 60 клеток, цепи + газон
        if (levelId === 9) return "eyeShape"; // L9: 11×7 «Глаз», 2 цепных барьера
        if (levelId === 10) return "chainV"; // L10: кастом buildLevel10() 11×8; ключ не используется
        if (levelId === 11) return "chainArena"; // L11: 8×8−углы, крест цепей + газон
        if (levelId === 12) return "jellyArena"; // L12: желе + вишни
        if (levelId === 13) return "jellyArena"; // L13: желе + цепь скрытых бомб
        if (levelId === 14) return "jellyArena"; // L14: 32 вишни, желе + бомбы
        if (levelId === 15) return "hourglass"; // L15: песочные часы, газон снизу, цепи в талии
        if (levelId === 16) return "hGrid";     // L16: симметричная Н, мульти-цель (газон + пуговицы)
        if (levelId === 17) return "form1";     // L17: 8×7 простое поле
        if (levelId === 18) return "form2";     // L18: 9×9 порталы + печеньки
        if (levelId === 19) return "form3";     // L19: 11×9 песочные часы, газон + цепи
        if (levelId === 20) return "form4";     // L20: 10×9 яблоки + газон
        if (levelId <= 5) return "square";
        const cycle = levelId % 5;
        if (cycle === 0) return "fortress";
        if (cycle === 1) return "islands";
        if (cycle === 2) return "centerHole";
        return "cross";
    }

    function difficultyForLevel(levelId) {
        if (levelId <= 10) return "normal";
        if (levelId <= 30) return "normal";
        if (levelId <= 60) return "medium";
        if (levelId % 25 === 0) return "challenge";
        if (levelId % 10 === 0) return "hard";
        if (levelId > 100 && levelId % 15 === 0) return "extreme";
        if (levelId > 50) return "medium";
        return "normal";
    }

    function placeRandomIce(layout, iceLayout, count, rng) {
        let placed = 0;
        let guard = 0;
        while (placed < count && guard < 200) {
            guard++;
            const r = Math.floor(rng() * ROWS);
            const c = Math.floor(rng() * COLS);
            if (layout[r][c] === 1 && !iceLayout[r][c]) {
                iceLayout[r][c] = 1;
                placed++;
            }
        }
    }

    function buildExtraZone(levelId, layoutKey, tType, rng, extra) {
        extra = extra || {};
        return {
            layout: cloneLayout(layoutKey),
            iceLayout: emptyGrid(),
            carpetLayout: emptyGrid(),
            chainLayout: emptyGrid(),
            portals: extra.portals || {},
            gravityDir: extra.gravityDir || 'down',
            targetType: tType || extra.targetType || 'heart',
            heartsGoal: extra.heartsGoal != null ? extra.heartsGoal : (8 + Math.floor(rng() * 6))
        };
    }

    /**
     * Гайды Homescapes (адаптация под 8×8 / наши элементы).
     * targetType — основная цель; tip — совет на pre-level.
     */
    const HOMESCAPES_GUIDES = {
        11: {
            targetType: 'carpet', heartsGoal: 48, moves: 26, layout: 'square', difficulty: 'normal',
            seedCarpet: true,
            tip: 'Сначала 4 в ряд → ракета. Не взрывай сразу: копи самолёты и бомбы, потом комбо. Ковёр растёт только от клеток с ковром.'
        },
        24: {
            targetType: 'heart', heartsGoal: 40, moves: 22, layout: 'square', difficulty: 'normal', colorCount: 4,
            tip: 'Не играй хаотично: ищи 4–5 в ряд → бомбы и ракеты. Чем быстрее закроешь цель — тем выше награда.'
        },
        25: {
            targetType: 'stake', heartsGoal: 64, moves: 23, layout: 'square', difficulty: 'normal',
            tip: 'Три отсека — три гравитации: влево ←, вниз ↓, вправо →. Цепи держат клетки за собой: снимай их, чтобы отсек начал добираться.'
        },
        41: {
            targetType: 'donut', heartsGoal: 4, moves: 19, layout: 'islands', difficulty: 'medium',
            portals: { '6,1': '1,6', '6,6': '1,1', '3,0': '3,7' },
            tip: 'Пончик → в портал → снова сверху в другой колонке; путь вниз часто ×2. Радуга+самолёт сильно ускоряет уровень.'
        },
        45: {
            targetType: 'apples', heartsGoal: 20, moves: 14, layout: 'cross', difficulty: 'hard',
            heavyChains: true,
            tip: 'Сначала сними цепи с блюд. Уровень жёсткий: 14 ходов — копи бустеры и бей рядом с яблоками.'
        },
        47: {
            targetType: 'cookie', heartsGoal: 18, moves: 25, layout: 'square', difficulty: 'medium',
            seedCarpet: true, secondaryNote: 'ковёр ~59',
            tip: 'Параллельно: ковёр + печенье. Взрывай ракеты/бомбы НА ковре — так ковёр расползается. На пустой клетке взрыв слабее для ковра.'
        },
        54: {
            targetType: 'cherry', heartsGoal: 17, moves: 25, layout: 'fortress', difficulty: 'hard',
            centerChains: true, seedApplesHint: true,
            tip: 'Сначала цепи в центре (яблоки/вишни рядом). Потом вишни по краям. Бомба > ракета по желе; ракета бьёт точечно.'
        },
        67: {
            targetType: 'cherry', heartsGoal: 20, moves: 25, layout: 'cross', difficulty: 'hard',
            zones: [{ layout: 'islands', targetType: 'cherry', heartsGoal: 18 }],
            tip: 'Две доски. На 1-й — самолёт из синих/частых цветов слева. Ракеты и бомбы — на 2-й доске для вишен.'
        },
        80: {
            targetType: 'carpet', heartsGoal: 52, moves: 24, layout: 'square', difficulty: 'hard',
            seedCarpet: true,
            tip: 'Снизу собери ракету; из «квадрата» 2×2 — самолёт. Ракетой подведи фишки к радуге. Цель — закрыть поле ковром.'
        },
        86: {
            targetType: 'donut', heartsGoal: 4, moves: 25, layout: 'fortress', difficulty: 'hard',
            manyBoxes: true, placeOven: true,
            tip: '4 пончика + печка 🔥: матч рядом печёт ещё пончики. Ломай коробки по центру и снизу; копи бомбы/радугу.'
        },
        89: {
            targetType: 'cherry', heartsGoal: 14, moves: 21, layout: 'centerHole', difficulty: 'hard',
            wallsCross: true, iceCorners: true,
            tip: 'Стены режут свайп, матчи сквозь них ок. Вишни в углах/льду: ракеты в углы, бомбы — по стенам и льду. Радуга+бомба = зачистка.'
        },
        100: {
            targetType: 'donut', heartsGoal: 6, moves: 25, layout: 'square', difficulty: 'hard',
            foamAndBoxes: true,
            tip: '6 пончиков. Сноси пену ракетой/бомбой или радуга+бустер — коробки, цепи и путь вниз откроются вместе.'
        },
        133: {
            targetType: 'donut', heartsGoal: 4, moves: 25, layout: 'islands', difficulty: 'hard',
            iceBoxes: true,
            zones: [{ layout: 'cross', targetType: 'donut', heartsGoal: 3, iceBoxes: true }],
            tip: '2 поля, коробки снизу + лёд. 1-я доска: пончики в одной колонке — убери 2 ряда. 2-я: достаточно до низа своего сегмента.'
        },
        134: {
            targetType: 'cherry', heartsGoal: 20, moves: 25, layout: 'square', difficulty: 'hard',
            seedCarpet: true, startRainbows: true,
            tip: 'Две радуги на поле — спусти вниз и соедини (или с ракетой). Почти всё поле станет ковром; добей вишни и остатки ковра.'
        },
        282: {
            targetType: 'oil', heartsGoal: 20, moves: 25, layout: 'islands', difficulty: 'extreme',
            portals: { '7,2': '0,6', '7,6': '0,2' }, iceCorners: true,
            tip: 'Масло + лёд + порталы. Не торопись: планируй свайпы. Радуга+бустер сильно упрощает зачистку.'
        },
        450: {
            targetType: 'apples', heartsGoal: 32, moves: 25, layout: 'cross', difficulty: 'extreme',
            heavyChains: true,
            zones: [{ layout: 'fortress', targetType: 'apples', heartsGoal: 32, heavyChains: true }],
            tip: 'Освободи ракеты из цепей → цепная реакция у блюд. 2 доски: на 2-й много цепей — не застревай на 1-й.'
        },
        1000: {
            targetType: 'carpet', heartsGoal: 48, moves: 25, layout: 'square', difficulty: 'challenge',
            seedCarpet: true, startBoosters: true,
            zones: [
                { layout: 'cross', targetType: 'carpet', heartsGoal: 40, seedCarpet: true },
                { layout: 'fortress', targetType: 'heart', heartsGoal: 24 }
            ],
            tip: '3 поля. Стартовые бустеры: сначала ракеты, потом бомбы. 2–3 доска: 2 радуги вместе. «Котов» у нас = цели-сердца на финале.'
        },
        // --- Новые механики ---
        90: {
            targetType: 'phone', heartsGoal: 2, moves: 22, layout: 'square', difficulty: 'hard',
            placePhones: 2,
            tip: 'Телефон уязвим только когда 📲 звонит (каждый 2-й ход). Матч/взрыв рядом — пока зелёный.'
        },
        401: {
            targetType: 'blinds', heartsGoal: 1, moves: 24, layout: 'square', difficulty: 'hard',
            placeBlinds: true,
            tip: 'Жалюзи: матч рядом поднимает снизу на 1 клетку. Горизонтальная ракета — сразу несколько колонок. Цель — открыть все.'
        }
    };

    // Ручные поля, чей силуэт совпадает с другим ручным полем (45/47/41).
    // Снимаем у каждого свою краевую клетку — так все 300 полей 21–320
    // получают разные силуэты, а форма и цели уровня не меняются.
    const GUIDE_BOARD_NOTCH = { 67: [3, 0], 80: [10, 8], 282: [10, 0], 450: [3, 8] };

    function applyGuideNotch(id, layout, iceLayout, carpetLayout, chainLayout, wallH, wallV) {
        const notch = GUIDE_BOARD_NOTCH[id];
        if (!notch) return;
        const r = notch[0], c = notch[1];
        if (!layout[r] || layout[r][c] !== 1) return;
        layout[r][c] = 0;
        [iceLayout, carpetLayout, chainLayout, wallH, wallV].forEach(function (g) {
            if (g && g[r] && g[r][c] != null) g[r][c] = 0;
        });
    }

    function applyGuideDecor(guide, layout, iceLayout, carpetLayout, chainLayout, wallH, wallV) {
        if (!guide) return;
        if (guide.seedCarpet) {
            for (let r = 3; r <= 4; r++) for (let c = 3; c <= 4; c++) {
                if (layout[r][c]) carpetLayout[r][c] = 1;
            }
            // ещё пятна по краям
            [[1, 1], [1, 6], [6, 1], [6, 6], [2, 3], [5, 4]].forEach(([r, c]) => {
                if (layout[r] && layout[r][c]) carpetLayout[r][c] = 1;
            });
        }
        if (guide.heavyChains || guide.centerChains) {
            for (let r = 2; r <= 5; r++) for (let c = 2; c <= 5; c++) {
                if (layout[r][c] === 1) chainLayout[r][c] = 1;
            }
        }
        if (guide.iceCorners) {
            const s = ROWS - 1;
            [[0, 0], [0, s], [s, 0], [s, s], [1, 1], [1, s - 1], [s - 1, 1], [s - 1, s - 1]].forEach(([r, c]) => {
                if (layout[r] && layout[r][c]) iceLayout[r][c] = 1;
            });
        }
        if (guide.wallsCross) {
            for (let c = 1; c <= 6; c++) wallH[3][c] = 1;
            for (let r = 1; r <= 6; r++) wallV[r][3] = 1;
        }
        if (guide.manyBoxes || guide.iceBoxes || guide.foamAndBoxes) {
            const spots = [[5, 2], [5, 3], [5, 4], [5, 5], [6, 3], [6, 4], [4, 3], [4, 4]];
            spots.forEach(([r, c], i) => {
                if (layout[r] && layout[r][c] === 1) {
                    layout[r][c] = 2; // box
                    if (guide.iceBoxes && i < 4) iceLayout[r][c] = 1;
                }
            });
            if (guide.foamAndBoxes) {
                if (layout[2][2] === 1) layout[2][2] = 13;
                if (layout[2][5] === 1) layout[2][5] = 13;
            }
        }
        if (guide.startRainbows) {
            if (layout[1][3] === 1) layout[1][3] = 7;
            if (layout[1][4] === 1) layout[1][4] = 7;
        }
        if (guide.placeOven) {
            if (layout[2][3] === 1) layout[2][3] = 27;
            if (layout[2][4] === 1) layout[2][4] = 27;
        }
        if (guide.placePhones) {
            const n = guide.placePhones | 0;
            const spots = [[3, 2], [3, 5], [4, 1], [4, 6]];
            let put = 0;
            spots.forEach(([r, c]) => {
                if (put >= n) return;
                if (layout[r] && layout[r][c] === 1) {
                    layout[r][c] = 28;
                    put++;
                }
            });
        }
        if (guide.placeBlinds) {
            // code 29: полоса жалюзи вниз от клетки (match3 разворачивает)
            [[0, 1], [0, 3], [0, 5], [1, 2], [1, 6]].forEach(([r, c]) => {
                if (layout[r] && layout[r][c] === 1) layout[r][c] = 29;
            });
        }
    }

    // ======================================================================
    // LEVEL 14 — ОДНО ДЛИННОЕ ПОЛЕ ИЗ ТРЁХ ЭКРАНОВ (10×9), 32 ягоды / 35 ходов
    // Раскладка снята с референса автора: форма, желе-плитки, ягоды и порядок
    // фишек 1:1 (экран 1 → 10 ягод, экран 2 → 11, экран 3 → 11).
    // ======================================================================
    function buildLevel14() {
        const Z14_COLS = 10;
        // Символы раскладки:
        //   R бант→ножи   B квадрат→пули   G чашка→чеснок   Y лампа→колбы
        //   M пуговица→сердца   S полоска→ракета (спец с картинки)
        //   o желе   * ягода в желе   . пусто   ' ' дырка
        const CHIP_BY_SYM14 = {
            R: 'stake', B: 'bullet', G: 'garlic', Y: 'vial', M: 'heart', S: 'rocketRow'
        };

        // --- ЭКРАН 1 (стартовый, с картинки 1) ---
        const z1Rows = [
            '  GRYGBB  ',
            ' MRRGMRBY ',
            'YRMB**MYRR',
            'BMR*oo*YRB',
            'RB*oooo*BR',
            'MGY*oo*GRG',
            ' BRG**GYB ',
            ' oooBGooo ',
            ' oooMBooo '
        ];
        // --- ЭКРАН 2 (середина поля, с картинки 2) ---
        const z2Rows = [
            ' GGY GBGG ',
            ' BRYGBBMB ',
            ' BGG.MGBY ',
            'oGRYYGRMGG',
            '*oYGYYBRY*',
            ' ooM**Goo ',
            '  oMooMo  ',
            '  oRooBo  ',
            '  oYooYo  '
        ];
        // --- ЭКРАН 3 (финальный, с картинки 3) ---
        const z3Rows = [
            '  YRGRSY  ',
            '  GG**GG  ',
            ' MGYooMB. ',
            'YYBRoYB...',
            ' ooo**Y.B ',
            ' ...ooG.Y ',
            'o...*oGBS ',
            'o...ooMGGo',
            '*oooooooo*'
        ];

        // Скрытые ягоды (в желе) — добор до цели экрана, как на L12/L13
        const z2HiddenCherries = [[6, 2], [7, 2], [8, 2], [8, 4], [8, 5], [8, 7], [5, 1]];
        const z3HiddenCherries = [[6, 0], [7, 0], [8, 2], [8, 6]];

        function decodeZone14(rows, extraCherries) {
            const R = rows.length;
            const layout = emptyGridOfSize(R, Z14_COLS);
            const jelly = emptyGridOfSize(R, Z14_COLS);
            const cherry = emptyGridOfSize(R, Z14_COLS);
            const chips = [];
            for (let r = 0; r < R; r++) {
                const chipRow = new Array(Z14_COLS).fill(null);
                for (let c = 0; c < Z14_COLS; c++) {
                    const ch = rows[r].charAt(c);
                    layout[r][c] = ch === ' ' ? 0 : 1;
                    if (ch === 'o' || ch === '*') jelly[r][c] = 1;
                    if (ch === '*') cherry[r][c] = 1;
                    if (CHIP_BY_SYM14[ch]) chipRow[c] = CHIP_BY_SYM14[ch];
                }
                chips.push(chipRow);
            }
            (extraCherries || []).forEach(pair => {
                const r = pair[0], c = pair[1];
                if (cherry[r] && !cherry[r][c]) {
                    cherry[r][c] = 1;
                    jelly[r][c] = 1;
                }
            });
            return { layout: layout, jelly: jelly, cherry: cherry, chips: chips };
        }

        const z1 = decodeZone14(z1Rows, null);
        const z2 = decodeZone14(z2Rows, z2HiddenCherries);
        const z3 = decodeZone14(z3Rows, z3HiddenCherries);

        // Описание зоны для движка: каждая часть длинного поля несёт свои слои,
        // цели и (важно) свою раскладку фишек — она ставится поверх спавна.
        function zone14(z, goal) {
            return {
                layout: z.layout,
                iceLayout: emptyGridOfSize(9, Z14_COLS),
                carpetLayout: emptyGridOfSize(9, Z14_COLS),
                chainLayout: emptyGridOfSize(9, Z14_COLS),
                jellyLayout: z.jelly,
                jellyCherryLayout: z.cherry,
                jellyBombLayout: emptyGridOfSize(9, Z14_COLS),
                chipLayout: z.chips,
                portals: {},
                gravityDir: 'down',
                targetType: 'cherry',
                heartsGoal: goal
            };
        }

        return {
            id: 14,
            heartsGoal: 10,     // Экран 1: 10 ягод
            moves: 35,          // 35 ходов на всё длинное поле
            difficulty: 'normal',
            colorCount: 5,      // как в раскладке: банты/квадраты/чашки/лампы/пуговицы
            layout: z1.layout,
            iceLayout: emptyGridOfSize(9, Z14_COLS),
            carpetLayout: emptyGridOfSize(9, Z14_COLS),
            chainLayout: emptyGridOfSize(9, Z14_COLS),
            jellyLayout: z1.jelly,
            jellyCherryLayout: z1.cherry,
            jellyBombLayout: emptyGridOfSize(9, Z14_COLS),
            portals: {},
            gravityDir: 'down',
            wallH: emptyGridOfSize(9, Z14_COLS),
            wallV: emptyGridOfSize(9, Z14_COLS),
            targetType: 'cherry',
            dualGoals: null,
            preBoosterUnlock: ['doublePlanes'],
            tip: '🫐 Длинное поле из трёх экранов: собери 32 ягоды из желе за 35 ходов!',
            tutorial: false,
            completed: false,
            bestScore: 0,
            stars: 0,
            chipLayout: z1.chips,
            zones: [
                zone14(z2, 11),
                zone14(z3, 11)
            ]
        };
    }

    // ======================================================================
    // LEVEL 20 — ДЛИННОЕ ПОЛЕ ИЗ ДВУХ ЭКРАНОВ (7×8 + 7×8): ПОНЧИКИ + ЦЕПИ
    // Два куска одного длинного поля: вершина-пирамида с пончиком и второе,
    // полное 7×8 внизу. Когда пончик доведён до низа экрана (цель 1 🍩),
    // борт сам «перекатывается» вниз на следующую часть поля — там цель ещё раз.
    // ======================================================================
    function buildLevel20() {
        const C20 = 7;
        // g чеснок · s ножи · v колбы · b пули · h сердца · d пончик · . дырка
        const CHIP_BY_SYM20 = {
            g: 'garlic', s: 'stake', v: 'vial', b: 'bullet', h: 'heart'
        };
        // Экран 1 (верх): пирамида 1→3→5→7 клеток, пончик на самой верхушке.
        const z1Rows = [
            '...d...',
            '..ssv..',
            '.ggvgv.',
            'gsvgvsh',
            'vgbsgvs',
            'svgvbsg',
            'gsbvgsh',
            'vshgbhv'
        ];
        // Экран 2 (низ): полное 7×8, пончик в середине, цепи наискосок.
        const z2Rows = [
            'gsvgsvb',
            'vgbsgvg',
            'sbvdshg',
            'gvsbgsv',
            'bgsvsgh',
            'vsgbvgs',
            'gsvgshb',
            'svbgvsg'
        ];

        function decodeZone20(rows) {
            const R = rows.length;
            const layout = emptyGridOfSize(R, C20);
            const chips = [];
            const donuts = [];
            for (let r = 0; r < R; r++) {
                const chipRow = new Array(C20).fill(null);
                for (let c = 0; c < C20; c++) {
                    const ch = rows[r].charAt(c);
                    if (ch === '.' || ch === ' ' || !ch) {
                        layout[r][c] = 0;
                        continue;
                    }
                    layout[r][c] = 1;
                    if (ch === 'd') {
                        // Пончик ставит buildInitialGrid из startDonuts
                        donuts.push([r, c]);
                        continue;
                    }
                    chipRow[c] = CHIP_BY_SYM20[ch] || null;
                }
                chips.push(chipRow);
            }
            return { layout: layout, chips: chips, donuts: donuts };
        }

        function chainGrid20(pairs) {
            const g = emptyGridOfSize(8, C20);
            pairs.forEach(function (rc) {
                if (g[rc[0]] && g[rc[0]][rc[1]] != null) g[rc[0]][rc[1]] = 1;
            });
            return g;
        }

        const z1 = decodeZone20(z1Rows);
        const z2 = decodeZone20(z2Rows);

        // Цепи: однослойные «ожерелья» наискосок — как на референсе.
        const z1Chains = [[2, 3], [3, 2], [3, 3], [4, 3], [4, 4], [5, 3], [5, 4],
            [6, 3], [7, 2], [7, 3]];
        const z2Chains = [[1, 4], [2, 4], [3, 4], [4, 4], [4, 6], [5, 6], [6, 4],
            [6, 5], [7, 1], [7, 2]];

        function zone20(z, chains, goal) {
            return {
                layout: z.layout,
                iceLayout: emptyGridOfSize(8, C20),
                carpetLayout: emptyGridOfSize(8, C20),
                chainLayout: chainGrid20(chains),
                jellyLayout: emptyGridOfSize(8, C20),
                jellyCherryLayout: emptyGridOfSize(8, C20),
                jellyBombLayout: emptyGridOfSize(8, C20),
                chipLayout: z.chips,
                startDonuts: z.donuts,
                portals: {},
                gravityDir: 'down',
                targetType: 'donut',
                heartsGoal: goal
            };
        }

        return {
            id: 20,
            heartsGoal: 1,
            moves: 17,
            difficulty: 'normal',
            colorCount: 5,
            layout: z1.layout,
            iceLayout: emptyGridOfSize(8, C20),
            carpetLayout: emptyGridOfSize(8, C20),
            chainLayout: chainGrid20(z1Chains),
            jellyLayout: emptyGridOfSize(8, C20),
            jellyCherryLayout: emptyGridOfSize(8, C20),
            jellyBombLayout: emptyGridOfSize(8, C20),
            portals: {},
            gravityDir: 'down',
            wallH: emptyGridOfSize(8, C20),
            wallV: emptyGridOfSize(8, C20),
            targetType: 'donut',
            dualGoals: null,
            palette: ['heart', 'bullet', 'garlic', 'stake', 'vial'],
            chipLayout: z1.chips,
            startDonuts: z1.donuts,
            // Пончик засчитывается только на самом низу поля (см. isDonutCollectSpot)
            donutCollectBottom: true,
            preBoosterUnlock: null,
            safeBonus: 0,
            tip: 'Длинное поле: доведи пончик до низа — борт перекатится на вторую часть, а там ещё один 🍩. 17 ходов.',
            tutorial: false,
            completed: false,
            bestScore: 0,
            stars: 0,
            zones: [zone20(z2, z2Chains, 1)]
        };
    }

    // ======================================================================
    // LEVEL 8 — 9×9 ВОСЬМИУГОЛЬНИК С ДЫРОЙ (68 клеток, ковёр-крест + кольцо цепей)
    // ======================================================================
    function buildLevel8() {
        // Поле 9×9, скошенные углы + дыра в центре (row4,col4)
        // Цепи = барьер+обёртка: клетки под цепями igraebelны, но пусты (chainBlockGrid)
        //   row 0: 001111100    5
        //   row 1: 011111110    7
        //   row 2: 111111111    9
        //   row 3: 111111111    9
        //   row 4: 111110111    8 (дыра)
        //   row 5: 111111111    9 (пусто: cols 0,1,7,8 — под цепями r4)
        //   row 6: 111111111    9
        //   row 7: 011111110    7 (пусто: cols 2-6 — под цепями r6)
        //   row 8: 001111100    5 (пусто: cols 2-6 — под цепями r6)
        // Всего: 68 playable cells
        var layout8 = [
            [0,0,1,1,1,1,1,0,0],
            [0,1,1,1,1,1,1,1,0],
            [1,1,1,1,1,1,1,1,1],
            [1,1,1,1,1,1,1,1,1],
            [1,1,1,1,0,1,1,1,1],
            [1,1,1,1,1,1,1,1,1],
            [1,1,1,1,1,1,1,1,1],
            [0,1,1,1,1,1,1,1,0],
            [0,0,1,1,1,1,1,0,0]
        ];

        // Ковёр: крест 3×3 в центре (8 клеток, без центра — там дыра)
        //   row 3: cols 3,4,5
        //   row 4: cols 3,5 (col 4 = дыра)
        //   row 5: cols 3,4,5
        var carpet8 = emptyGridOfSize(9, 9);
        carpet8[3][3] = 1; carpet8[3][4] = 1; carpet8[3][5] = 1;
        carpet8[4][3] = 1;                       carpet8[4][5] = 1;
        carpet8[5][3] = 1; carpet8[5][4] = 1; carpet8[5][5] = 1;

        // Цепи: кольцо вокруг ковра
        //   row 2: cols 2-6
        //   row 3: cols 2,6
        //   row 4: cols 0,1,2,6,7,8
        //   row 5: cols 2,6
        //   row 6: cols 2-6
        var chain8 = emptyGridOfSize(9, 9);
        // row 2: cols 2,3,4,5,6
        chain8[2][2] = 1; chain8[2][3] = 1; chain8[2][4] = 1; chain8[2][5] = 1; chain8[2][6] = 1;
        // row 3: cols 2,6
        chain8[3][2] = 1; chain8[3][6] = 1;
        // row 4: cols 0,1,2,6,7,8
        chain8[4][0] = 1; chain8[4][1] = 1; chain8[4][2] = 1;
        chain8[4][6] = 1; chain8[4][7] = 1; chain8[4][8] = 1;
        // row 5: cols 2,6
        chain8[5][2] = 1; chain8[5][6] = 1;
        // row 6: cols 2,3,4,5,6
        chain8[6][2] = 1; chain8[6][3] = 1; chain8[6][4] = 1; chain8[6][5] = 1; chain8[6][6] = 1;

        // Раскладка фишек
        // 0=heart, 1=bullet, 2=garlic, 3=stake, 4=vial, -/к=null
        //   32102
        //   0210141
        //   314113230
        //   431ккк301
        //   320к-к410
        //   - -4ккк2- -
        //   Дальше пустые клетки
        var chipLayout8 = [
            [null,null,'stake','garlic','bullet','heart','garlic',null,null],
            [null,'heart','garlic','bullet','heart','bullet','vial','bullet',null],
            ['stake','bullet','vial','bullet','bullet','stake','garlic','stake','heart'],
            ['vial','stake','bullet',null,null,null,'stake','heart','bullet'],
            ['stake','garlic','heart',null,null,null,'vial','bullet','heart'],
            [null,null,'vial',null,null,null,'garlic',null,null],
            null, // row 6: random
            null, // row 7: random
            null  // row 8: random
        ];

        return {
            id: 8,
            heartsGoal: 60,
            moves: 34,
            difficulty: 'normal',
            colorCount: 5,
            layout: layout8,
            iceLayout: emptyGridOfSize(9, 9),
            carpetLayout: carpet8,
            chainLayout: chain8,
            jellyLayout: emptyGridOfSize(9, 9),
            jellyCherryLayout: emptyGridOfSize(9, 9),
            jellyBombLayout: emptyGridOfSize(9, 9),
            portals: {},
            gravityDir: 'down',
            wallH: emptyGridOfSize(9, 9),
            wallV: emptyGridOfSize(9, 9),
            targetType: 'carpet',
            dualGoals: null,
            preBoosterUnlock: null,
            safeBonus: 0,
            tip: 'Застели 🟥. Ковёр в центре — кольцо цепей защищает, пробей!',
            tutorial: false,
            completed: false,
            bestScore: 0,
            stars: 0,
            chipLayout: chipLayout8
        };
    }

    // ======================================================================
    // LEVEL 11 — КОРОНА 9×9 (67 клеток, кольцо цепей + ковёр-крест)
    // ======================================================================
    function buildLevel11() {
        // Поле 9×9 «корона»: 0=дыра, 1=клетка, ц=клетка под цепью
        //   row 0: 001111100   5
        //   row 1: 011ццц110   7
        //   row 2: 111ц1ц111   9
        //   row 3: 1ццц1ццц1   9
        //   row 4: 1ц11111ц1   9
        //   row 5: 1ццц1ццц1   9
        //   row 6: 011ц1ц110   7
        //   row 7: 001111100   5
        //   row 8: 011111110   7
        // Всего: 67 playable
        var layout11 = [
            [0,0,1,1,1,1,1,0,0],
            [0,1,1,1,1,1,1,1,0],
            [1,1,1,1,1,1,1,1,1],
            [1,1,1,1,1,1,1,1,1],
            [1,1,1,1,1,1,1,1,1],
            [1,1,1,1,1,1,1,1,1],
            [0,1,1,1,1,1,1,1,0],
            [0,0,1,1,1,1,1,0,0],
            [0,1,1,1,1,1,1,1,0]
        ];

        // Цепи: кольцо 21 клетка (симметрично относительно центра)
        var chain11 = emptyGridOfSize(9, 9);
        // row 1: cols 3,4,5
        chain11[1][3] = 1; chain11[1][4] = 1; chain11[1][5] = 1;
        // row 2: cols 3,5
        chain11[2][3] = 1; chain11[2][5] = 1;
        // row 3: cols 1,2,3,5,6,7
        chain11[3][1] = 1; chain11[3][2] = 1; chain11[3][3] = 1;
        chain11[3][5] = 1; chain11[3][6] = 1; chain11[3][7] = 1;
        // row 4: cols 1,7
        chain11[4][1] = 1; chain11[4][7] = 1;
        // row 5: cols 1,2,3,5,6,7
        chain11[5][1] = 1; chain11[5][2] = 1; chain11[5][3] = 1;
        chain11[5][5] = 1; chain11[5][6] = 1; chain11[5][7] = 1;
        // row 6: cols 3,5
        chain11[6][3] = 1; chain11[6][5] = 1;

        // Ковёр-крест (9 клеток): вертикаль col4 (ряды 2–6) + горизонталь row4 (cols 2–6)
        var carpet11 = emptyGridOfSize(9, 9);
        carpet11[2][4] = 1;
        carpet11[3][4] = 1;
        carpet11[4][2] = 1; carpet11[4][3] = 1; carpet11[4][4] = 1;
        carpet11[4][5] = 1; carpet11[4][6] = 1;
        carpet11[5][4] = 1;
        carpet11[6][4] = 1;

        // Раскладка фишек (полная ширина, null = дыра или случайная; к = ковёр → случайная)
        // 0=heart 1=bullet 2=garlic 3=stake 4=vial
        //   20122      (row 0, cols 2-6)
        //   4131313    (row 1, cols 1-7)
        //   3142к0223  (row 2)
        //   1011к0231  (row 3; автор: «1011к» + «0231»)
        //   43ккккк33  (row 4)
        //   3231к1020  (row 5)
        //   303к434    (row 6, cols 1-7)
        //   23440      (row 7, cols 2-6)
        //   0421122    (row 8, cols 1-7)
        var chipLayout11 = [
            [null,null,'garlic','heart','bullet','garlic','garlic',null,null],
            [null,'vial','bullet','stake','bullet','stake','bullet','stake',null],
            ['stake','bullet','vial','garlic',null,'heart','garlic','garlic','stake'],
            ['bullet','heart','bullet','bullet',null,'heart','garlic','stake','bullet'],
            ['vial','stake',null,null,null,null,null,'stake','stake'],
            ['stake','garlic','stake','bullet',null,'bullet','heart','garlic','heart'],
            [null,'stake','heart','stake',null,'vial','stake','vial',null],
            [null,null,'garlic','stake','vial','vial','heart',null,null],
            [null,'heart','vial','garlic','bullet','bullet','garlic','garlic',null]
        ];

        return {
            id: 11,
            heartsGoal: 58,
            moves: 26,
            difficulty: 'normal',
            colorCount: 5,
            layout: layout11,
            iceLayout: emptyGridOfSize(9, 9),
            carpetLayout: carpet11,
            chainLayout: chain11,
            jellyLayout: emptyGridOfSize(9, 9),
            jellyCherryLayout: emptyGridOfSize(9, 9),
            jellyBombLayout: emptyGridOfSize(9, 9),
            portals: {},
            gravityDir: 'down',
            wallH: emptyGridOfSize(9, 9),
            wallV: emptyGridOfSize(9, 9),
            targetType: 'dual',
            dualGoals: [
                { type: 'carpet', count: 58, label: '🟥' },
                { type: 'bullet', count: 60, label: '🔫' }
            ],
            preBoosterUnlock: null,
            safeBonus: 0,
            tip: 'Застели 🌿 и собери 60 🔫. Ковёр-крест в центре, кольцо цепей вокруг — сначала разбей цепи!',
            tutorial: false,
            completed: false,
            bestScore: 0,
            stars: 0,
            chipLayout: chipLayout11
        };
    }

    // ==========================================================================
    // LEVEL 12 — «Ягоды в желе» по референсу автора (Homescapes-подобная раскладка):
    //   • поле 8×9, дыры только в верхнем ряду: колонки 4 и 8;
    //   • желе-«веер» 33 клетки — ряды 3–7, расширяется книзу (3/5/7/9/9);
    //   • 19 ягод = цель уровня (14 клеток желе пустые, как на картинке);
    //   • порядок фишек 1:1 с картинкой, наши иконки:
    //       кнопка → heart,  сумка → bullet,  зел. чашка → garlic,
    //       жёлт. чашка → vial,  бант → stake;
    //   • 5 цветов (как в обучении L12), чипов на желе нет — желе блокирует
    //     клетку (isJellyBlocked), поэтому null в chipLayout = желе/дыра.
    // ==========================================================================
    function buildLevel12() {
        const layout12 = emptyGridOfSize(9, 9);
        const shape12 = [
            [1, 1, 1, 1, 0, 1, 1, 1, 0],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1]
        ];
        for (let r = 0; r < shape12.length; r++) {
            for (let c = 0; c < 9; c++) layout12[r][c] = shape12[r][c];
        }
        layout12.length = shape12.length;

        // Желе-«веер»: ряд → занятые колонки
        const jelly12 = emptyGridOfSize(9, 9);
        const jellyFan12 = { 3: [3, 4, 5], 4: [2, 3, 4, 5, 6], 5: [1, 2, 3, 4, 5, 6, 7], 6: [0, 1, 2, 3, 4, 5, 6, 7, 8], 7: [0, 1, 2, 3, 4, 5, 6, 7, 8] };
        Object.keys(jellyFan12).forEach(key => {
            const r = Number(key);
            jellyFan12[key].forEach(c => { jelly12[r][c] = 1; });
        });

        // 19 ягод — ровно по цели (позиции с картинки)
        const berries12 = [
            [3, 4],
            [4, 2], [4, 3], [4, 5], [4, 6],
            [5, 2], [5, 4], [5, 5], [5, 7],
            [6, 0], [6, 1], [6, 3], [6, 5], [6, 6], [6, 7], [6, 8],
            [7, 2], [7, 5], [7, 7]
        ];
        const cherry12 = emptyGridOfSize(9, 9);
        berries12.forEach(([r, c]) => { cherry12[r][c] = 1; });

        // Скрытые бомбы под желе — 2 шт в центре (как было в L12)
        const bombs12 = emptyGridOfSize(9, 9);
        if (jelly12[4][3]) bombs12[4][3] = 1;
        if (jelly12[4][4]) bombs12[4][4] = 1;

        // Порядок фишек 1:1 с референсом (null = желе-клетка или дыра)
        const chipLayout12 = [
            ['vial', 'heart', 'bullet', 'garlic', null, 'stake', 'stake', 'bullet', null],
            ['garlic', 'garlic', 'stake', 'heart', 'bullet', 'vial', 'bullet', 'garlic', 'heart'],
            ['heart', 'vial', 'garlic', 'bullet', 'stake', 'bullet', 'garlic', 'stake', 'stake'],
            ['heart', 'vial', 'bullet', null, null, null, 'vial', 'garlic', 'stake'],
            ['vial', 'heart', null, null, null, null, null, 'stake', 'vial'],
            ['heart', null, null, null, null, null, null, null, 'stake'],
            [null, null, null, null, null, null, null, null, null],
            [null, null, null, null, null, null, null, null, null]
        ];

        return {
            id: 12,
            heartsGoal: 19,
            moves: 15,
            difficulty: 'easy',
            colorCount: 5,
            layout: layout12,
            iceLayout: emptyGridOfSize(9, 9),
            carpetLayout: emptyGridOfSize(9, 9),
            chainLayout: emptyGridOfSize(9, 9),
            jellyLayout: jelly12,
            jellyCherryLayout: cherry12,
            jellyBombLayout: bombs12,
            portals: {},
            gravityDir: 'down',
            wallH: emptyGridOfSize(9, 9),
            wallV: emptyGridOfSize(9, 9),
            targetType: 'cherry',
            dualGoals: null,
            preBoosterUnlock: ['doublePlanes'],
            safeBonus: 0,
            tip: 'Собери 19 🍒. Матч рядом с желе 💙 бьёт слой; внутри могут быть скрытые бомбы!',
            tutorial: true,
            completed: false,
            bestScore: 0,
            stars: 0,
            chipLayout: chipLayout12
        };
    }

    // ======================================================================
    // LEVEL 13 — ВИШНИ И ЖЕЛЕ (референс автора: 71 клетка, 26 вишен, 22 хода)
    // ======================================================================
    // Форма 9×9 с вырезами: по 2 клетки в углах сверху и снизу плюс
    // центральный паз в двух нижних рядах (10 «дырок» из 81).
    // Желе — 47 клеток: фишки в желе стоят только там, где это есть в
    // референсе (движок разрешает фишку на желе через chipLayout).
    // Черри: 7 позиций с картинки + добивка в нижних рядах до цели 26.
    function buildLevel13() {
        const layout13 = emptyGridOfSize(9, 9);
        const shape13 = [
            [0, 1, 1, 1, 1, 1, 1, 1, 0],
            [0, 1, 1, 1, 1, 1, 1, 1, 0],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1, 1, 1],
            [0, 1, 1, 1, 0, 1, 1, 1, 0],
            [0, 1, 1, 1, 0, 1, 1, 1, 0]
        ];
        for (let r = 0; r < shape13.length; r++) {
            for (let c = 0; c < 9; c++) layout13[r][c] = shape13[r][c];
        }
        layout13.length = shape13.length;

        // Желе — ровно те клетки, что розовые на референсе (47 штук)
        const jelly13 = emptyGridOfSize(9, 9);
        const jellyCells13 = [
            [1, 1], [1, 2], [1, 7],
            [2, 0], [2, 1], [2, 3], [2, 5], [2, 6], [2, 7],
            [3, 0], [3, 1], [3, 2], [3, 3], [3, 4], [3, 6], [3, 8],
            [4, 0], [4, 2], [4, 4], [4, 7],
            [5, 0], [5, 2], [5, 4], [5, 5], [5, 6], [5, 8],
            [6, 0], [6, 1], [6, 2], [6, 3], [6, 4], [6, 5], [6, 6], [6, 7], [6, 8],
            [7, 1], [7, 2], [7, 3], [7, 5], [7, 6], [7, 7],
            [8, 1], [8, 2], [8, 3], [8, 5], [8, 6], [8, 7]
        ];
        jellyCells13.forEach(([r, c]) => { jelly13[r][c] = 1; });

        // 26 вишен: 7 с референса + добор в нижних рядах (цель 26)
        const berries13 = [
            [3, 2], [3, 6],
            [6, 1], [6, 2], [6, 5], [6, 7],
            [7, 2],
            [6, 0], [6, 3], [6, 4], [6, 6], [6, 8],
            [7, 1], [7, 3], [7, 5], [7, 6],
            [8, 1], [8, 3], [8, 5], [8, 6],
            [5, 0], [5, 4], [5, 8],
            [3, 0], [3, 4], [3, 8]
        ];
        const cherry13 = emptyGridOfSize(9, 9);
        berries13.forEach(([r, c]) => { cherry13[r][c] = 1; });

        // Порядок фишек 1:1 с референсом (null = клетка без фишки)
        // blue→bullet, yellow→vial, green→garlic, bow→stake, button→heart
        const chipLayout13 = [
            [null, 'bullet', 'vial', 'garlic', 'garlic', 'stake', 'bullet', 'vial', null],
            [null, 'heart', 'stake', 'garlic', 'bullet', 'garlic', 'garlic', 'heart', null],
            ['stake', null, 'garlic', null, 'garlic', null, 'heart', null, 'garlic'],
            [null, 'stake', null, 'heart', null, 'vial', null, 'bullet', null],
            ['stake', 'garlic', 'stake', 'vial', 'heart', 'bullet', 'bullet', 'stake', 'bullet'],
            [null, 'vial', null, 'bullet', null, 'stake', null, 'bullet', null],
            [null, null, null, null, null, null, null, null, null],
            [null, null, null, null, null, null, null, null, null],
            [null, null, null, null, null, null, null, null, null]
        ];

        return {
            id: 13,
            heartsGoal: 26,
            moves: 22,
            difficulty: 'normal',
            colorCount: 5,
            layout: layout13,
            iceLayout: emptyGridOfSize(9, 9),
            carpetLayout: emptyGridOfSize(9, 9),
            chainLayout: emptyGridOfSize(9, 9),
            jellyLayout: jelly13,
            jellyCherryLayout: cherry13,
            jellyBombLayout: emptyGridOfSize(9, 9),
            portals: {},
            gravityDir: 'down',
            wallH: emptyGridOfSize(9, 9),
            wallV: emptyGridOfSize(9, 9),
            targetType: 'cherry',
            dualGoals: null,
            preBoosterUnlock: ['doublePlanes'],
            safeBonus: 0,
            tip: 'Собирай вишни 🍒, делая матчи рядом с желе 💙!',
            tutorial: false,
            completed: false,
            bestScore: 0,
            stars: 0,
            chipLayout: chipLayout13
        };
    }

    // ======================================================================
    // LEVEL 7 — РОМБ-ОВАЛ 11×7 (73 клетки, ковёр-крест)
    // ======================================================================
    function buildLevel7() {
        // Поле: ромб-овал 11×7
        //   row 0,10: 5 клеток (cols 1-5)
        //   rows 1-9: 7 клеток (cols 0-6)
        //   Всего: 5 + 7×9 + 5 = 73 playable cells
        //
        //   Раскладка по К (ковёр) / 1 (поле) / 0 (пусто):
        //     0 К 1 1 1 к 0     row 0:  5 playable, 2 carpet
        //     К 1 1 1 1 1 к     row 1:  7 playable, 2 carpet
        //     1 1 1 1 1 1 1     row 2:  7 playable
        //     1 1 1 к 1 1 1     row 3:  7 playable, 1 carpet
        //     1 1 1 к 1 1 1     row 4:  7 playable, 1 carpet
        //     1 к к к к к 1     row 5:  7 playable, 5 carpet
        //     1 1 1 к 1 1 1     row 6:  7 playable, 1 carpet
        //     1 1 1 к 1 1 1     row 7:  7 playable, 1 carpet
        //     1 1 1 1 1 1 1     row 8:  7 playable
        //     К 1 1 1 1 1 к     row 9:  7 playable, 2 carpet
        //     0 К 1 1 1 к 0     row 10: 5 playable, 2 carpet
        //   Carpet total: 17, heartsGoal: 73-17 = 56
        var layout7 = [
            [0, 1, 1, 1, 1, 1, 0],  // row 0:  5
            [1, 1, 1, 1, 1, 1, 1],  // row 1:  7
            [1, 1, 1, 1, 1, 1, 1],  // row 2:  7
            [1, 1, 1, 1, 1, 1, 1],  // row 3:  7
            [1, 1, 1, 1, 1, 1, 1],  // row 4:  7
            [1, 1, 1, 1, 1, 1, 1],  // row 5:  7
            [1, 1, 1, 1, 1, 1, 1],  // row 6:  7
            [1, 1, 1, 1, 1, 1, 1],  // row 7:  7
            [1, 1, 1, 1, 1, 1, 1],  // row 8:  7
            [1, 1, 1, 1, 1, 1, 1],  // row 9:  7
            [0, 1, 1, 1, 1, 1, 0]   // row 10: 5
        ];

        // Ковёр-старт: крест + уголки (17 клеток)
        var carpet7 = emptyGrid();
        // Уголки: row 0 cols 1,5; row 10 cols 1,5
        carpet7[0][1] = 1; carpet7[0][5] = 1;
        carpet7[10][1] = 1; carpet7[10][5] = 1;
        // Боковые: row 1 cols 0,6; row 9 cols 0,6
        carpet7[1][0] = 1; carpet7[1][6] = 1;
        carpet7[9][0] = 1; carpet7[9][6] = 1;
        // Вертикаль креста: col 3, rows 3-7
        carpet7[3][3] = 1;
        carpet7[4][3] = 1;
        carpet7[5][3] = 1;
        carpet7[6][3] = 1;
        carpet7[7][3] = 1;
        // Горизонталь креста: row 5, cols 1-5
        carpet7[5][1] = 1; carpet7[5][2] = 1;
        carpet7[5][4] = 1; carpet7[5][5] = 1;

        // Раскладка фишек от пользователя
        // 0=heart, 1=bullet, 2=garlic, 3=stake, 4=vial
        var chipLayout7 = [
            [null,'heart','vial','bullet','bullet','stake',null],
            ['bullet','stake','garlic','vial','stake','heart','bullet'],
            ['bullet','heart','bullet','garlic','vial','bullet','bullet'],
            ['heart','vial','heart','stake','vial','garlic','heart'],
            ['bullet','vial','garlic','vial','stake','stake','garlic'],
            ['heart','stake','vial','bullet','vial','vial','bullet'],
            ['garlic','stake','heart','heart','vial','bullet','bullet'],
            ['vial','garlic','stake','stake','heart','bullet','vial'],
            ['vial','bullet','stake','heart','bullet','vial','bullet'],
            ['garlic','vial','garlic','bullet','garlic','heart','stake'],
            [null,'bullet','stake','stake','garlic','vial',null]
        ];

        return {
            id: 7,
            heartsGoal: 56,
            moves: 22,
            difficulty: 'normal',
            colorCount: 5,
            layout: layout7,
            iceLayout: emptyGrid(),
            carpetLayout: carpet7,
            chainLayout: emptyGrid(),
            jellyLayout: emptyGrid(),
            jellyCherryLayout: emptyGrid(),
            jellyBombLayout: emptyGrid(),
            portals: {},
            gravityDir: 'down',
            wallH: emptyGrid(),
            wallV: emptyGrid(),
            targetType: 'carpet',
            dualGoals: null,
            preBoosterUnlock: null,
            safeBonus: 0,
            tip: 'Застели 🟥. Ковёр-крест в центре — раскатывай наружу!',
            tutorial: false,
            completed: false,
            bestScore: 0,
            stars: 0,
            chipLayout: chipLayout7
        };
    }

    // ======================================================================
    // LEVEL 9 — «ГЛАЗ» 11×7 (69 клеток, 2 горизонтальных барьера цепей)
    // ======================================================================
    function buildLevel9() {
        // Поле 11×7:
        //   row 0:  0 к ц 1 1 1 0   (5 playable, carpet col1, chain col2)
        //   row 1:  1 ц ц 1 1 1 1   (7 playable, chain cols 1,2)
        //   row 2:  1 1 1 1 1 1 1   (7 playable)
        //   row 3:  Ц ц ц ц ц ц ц   (7 chain — горизонтальный барьер)
        //   row 4:  1 1 ц 1 ц 1 1   (7 playable, chain cols 2,4)
        //   row 5:  0 0 ц 1 ц 0 0   (3 playable, chain cols 2,4)
        //   row 6:  1 1 ц 1 ц 1 1   (7 playable, chain cols 2,4)
        //   row 7:  Ц ц ц ц ц ц ц   (7 chain — горизонтальный барьер)
        //   row 8:  1 1 1 1 1 1 1   (7 playable)
        //   row 9:  1 ц ц 1 1 1 1   (7 playable, chain cols 1,2)
        //   row 10: 0 к ц 1 1 1 0   (5 playable, carpet col1, chain col2)
        //   Всего: 69 playable, 26 chain, 2 carpet seeds

        var layout9 = [
            [0, 1, 1, 1, 1, 1, 0],
            [1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1],
            [0, 0, 1, 1, 1, 0, 0],
            [1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1],
            [1, 1, 1, 1, 1, 1, 1],
            [0, 1, 1, 1, 1, 1, 0]
        ];

        // Ковёр: 2 seed-клетки
        var carpet9 = emptyGridOfSize(11, 7);
        carpet9[0][1] = 1;
        carpet9[10][1] = 1;

        // Цепи: 26 клеток
        var chain9 = emptyGridOfSize(11, 7);
        chain9[0][2] = 1;
        chain9[1][1] = 1; chain9[1][2] = 1;
        for (var c = 0; c < 7; c++) chain9[3][c] = 1;
        chain9[4][2] = 1; chain9[4][4] = 1;
        chain9[5][2] = 1; chain9[5][4] = 1;
        chain9[6][2] = 1; chain9[6][4] = 1;
        for (var c = 0; c < 7; c++) chain9[7][c] = 1;
        chain9[9][1] = 1; chain9[9][2] = 1;
        chain9[10][2] = 1;

        // Раскладка фишек: С=plane, 0=heart, 1=bullet, 2=garlic, 3=stake, 4=vial
        var chipLayout9 = [
            [null, 'plane', 'garlic', 'vial', 'garlic', 'vial', null],
            ['garlic', 'heart', 'bullet', 'stake', 'bullet', 'heart', 'vial'],
            ['garlic', 'stake', 'heart', 'heart', 'bullet', 'vial', 'heart'],
            ['stake', 'stake', 'vial', 'stake', 'vial', 'bullet', 'stake'],
            [null, null, 'heart', 'stake', 'heart', 'stake', 'vial'],
            [null, null, 'garlic', null, 'stake', null, null],
            [null, null, 'heart', 'stake', 'heart', 'stake', 'vial'],
            ['stake', 'bullet', 'vial', 'stake', 'vial', 'bullet', 'stake'],
            ['heart', 'vial', 'bullet', 'heart', 'heart', 'vial', 'vial'],
            ['vial', 'heart', 'bullet', 'stake', 'heart', 'heart', 'garlic'],
            [null, 'plane', 'garlic', 'vial', 'garlic', 'stake', null]
        ];

        return {
            id: 9,
            heartsGoal: 55,
            moves: 30,
            difficulty: 'normal',
            colorCount: 5,
            layout: layout9,
            iceLayout: emptyGridOfSize(11, 7),
            carpetLayout: carpet9,
            chainLayout: chain9,
            jellyLayout: emptyGridOfSize(11, 7),
            jellyCherryLayout: emptyGridOfSize(11, 7),
            jellyBombLayout: emptyGridOfSize(11, 7),
            portals: {},
            gravityDir: 'down',
            wallH: emptyGridOfSize(11, 7),
            wallV: emptyGridOfSize(11, 7),
            targetType: 'carpet',
            dualGoals: null,
            preBoosterUnlock: null,
            safeBonus: 0,
            tip: 'Два цепных барьера! Ломай цепи и застилай ковром 🟥🔗',
            tutorial: false,
            completed: false,
            bestScore: 0,
            stars: 0,
            chipLayout: chipLayout9
        };
    }

    // ======================================================================
    // LEVEL 10 — 11×8, цепи «ц», dual 🧄30 + 🧪30
    // Форма (0=дыра, 1=клетка, ц=клетка+цепь):
    //   0000ц1ц0
    //   0001ц1ц1
    //   1011ццц1
    //   1011ц1ц1
    //   000цццц1
    //   000цццц0
    //   000цццц1
    //   1011ц1ц1
    //   1011ццц1
    //   0001ц1ц1
    //   0000ц1ц0
    // Фишки: 0=heart 1=bullet 2=garlic 3=stake 4=vial
    //         Б=bomb С=plane Р=rocketCol(верт.) -=random
    // ======================================================================
    function buildLevel10() {
        const R = 11, C = 8;
        // layout: 1=playable, 0=hole
        const layout10 = [
            [0, 0, 0, 0, 1, 1, 1, 0],
            [0, 0, 0, 1, 1, 1, 1, 1],
            [1, 0, 1, 1, 1, 1, 1, 1],
            [1, 0, 1, 1, 1, 1, 1, 1],
            [0, 0, 0, 1, 1, 1, 1, 1],
            [0, 0, 0, 1, 1, 1, 1, 0],
            [0, 0, 0, 1, 1, 1, 1, 1],
            [1, 0, 1, 1, 1, 1, 1, 1],
            [1, 0, 1, 1, 1, 1, 1, 1],
            [0, 0, 0, 1, 1, 1, 1, 1],
            [0, 0, 0, 0, 1, 1, 1, 0]
        ];
        // цепи (ц в схеме автора)
        const chain10 = emptyGridOfSize(R, C);
        const chainCells = [
            [0, 4], [0, 6],
            [1, 4], [1, 6],
            [2, 4], [2, 5], [2, 6],
            [3, 4], [3, 6],
            [4, 3], [4, 4], [4, 5], [4, 6],
            [5, 3], [5, 4], [5, 5], [5, 6],
            [6, 3], [6, 4], [6, 5], [6, 6],
            [7, 4], [7, 6],
            [8, 4], [8, 5], [8, 6],
            [9, 4], [9, 6],
            [10, 4], [10, 6]
        ];
        chainCells.forEach(([r, c]) => { chain10[r][c] = 1; });

        // chipLayout 11×8: null = дыра или «оставить рандом» (-)
        // 0=heart 1=bullet 2=garlic 3=stake 4=vial Б=bomb С=plane Р=rocketCol
        // Строки автора сжаты по playable; — = два пропуска.
        const chipLayout10 = [
            // 1-1
            [null, null, null, null, 'bullet', null, 'bullet', null],
            // -1-14
            [null, null, null, null, 'bullet', null, 'bullet', 'vial'],
            // Б--4041
            ['bomb', null, null, null, 'vial', 'heart', 'vial', 'bullet'],
            // С--3-03
            ['plane', null, null, null, 'stake', null, 'heart', 'stake'],
            // 20030
            [null, null, null, 'garlic', 'heart', 'heart', 'stake', 'heart'],
            // 4230
            [null, null, null, 'vial', 'garlic', 'stake', 'heart', null],
            // 21213
            [null, null, null, 'garlic', 'bullet', 'garlic', 'bullet', 'stake'],
            // С--2-03
            ['plane', null, null, null, 'garlic', null, 'heart', 'stake'],
            // Р--3440
            ['rocketCol', null, null, null, 'stake', 'vial', 'vial', 'heart'],
            // -1-31
            [null, null, null, null, 'bullet', null, 'stake', 'bullet'],
            // 4-4
            [null, null, null, null, 'vial', null, 'vial', null]
        ];

        return {
            id: 10,
            heartsGoal: 30,
            moves: 22,
            difficulty: 'normal',
            colorCount: 5,
            layout: layout10,
            iceLayout: emptyGridOfSize(R, C),
            carpetLayout: emptyGridOfSize(R, C),
            chainLayout: chain10,
            jellyLayout: emptyGridOfSize(R, C),
            jellyCherryLayout: emptyGridOfSize(R, C),
            jellyBombLayout: emptyGridOfSize(R, C),
            portals: {},
            gravityDir: 'down',
            wallH: emptyGridOfSize(R, C),
            wallV: emptyGridOfSize(R, C),
            targetType: 'dual',
            dualGoals: [
                { type: 'garlic', count: 30, label: '🧄' },
                { type: 'vial', count: 30, label: '🧪' }
            ],
            preBoosterUnlock: ['doublePlanes'],
            safeBonus: 0,
            tip: 'Двойная цель 🧄+🧪. Ломай цепи 🔗, комбо ✈️+💣/🚀 — взрыв в точке прилёта!',
            tutorial: false,
            completed: false,
            bestScore: 0,
            stars: 0,
            chipLayout: chipLayout10
        };
    }

    // ======================================================================
    // ======================================================================
    // РУЧНЫЕ УРОВНИ ПО РЕФЕРЕНСАМ (21, 22, …)
    // Каждый такой уровень задан картой в текстовом виде:
    //   '.' — дырка, 'x' — ящик, буква — готовая фишка:
    //   h=сердце  b=патрон  g=чеснок  s=клинок  v=колба
    // carpet — клетки газона, chains — клетки под цепями.
    // ======================================================================
    const CHIP_INDEX = { h: 0, b: 1, g: 2, s: 3, v: 4 };

    const REFERENCE_LEVELS = {
        21: {
            moves: 27,
            colorCount: 5,
            difficulty: 'normal',
            targetType: 'dual',
            palette: ['heart', 'bullet', 'garlic', 'stake', 'vial'],
            dualGoals: [
                { type: 'garlic', count: 42, label: '🧄' },
                { type: 'vial', count: 32, label: '🧪' }
            ],
            // Поле 11×9: тело 7 клеток, по диагонали — ковры и лампы, как в референсе
            rows: [
                '..v.....v..',
                '.v..bgv..v.',
                'v..hshsh..v',
                '..vgbvvsg..',
                '.vvhsgbbvv.',
                '..gvghshg..',
                'v..hhbvg..v',
                '.v..hhs..v.',
                '..v.....v..'
            ],
            carpet: [[1, 1], [1, 9], [4, 1], [4, 9], [7, 1], [7, 9]],
            // Цепи на пресетах движок снимает каскадом на старте и поле «рассыпается»,
            // поэтому в этой версии диагональ без цепей (форма и фишки как в референсе).
            chains: [],
            tip: 'Две цели: 42 🧄 и 32 🧪. Цепи по диагонали — сначала снимай их, потом собирай цель.'
        },
        22: {
            moves: 21,
            colorCount: 5,
            difficulty: 'normal',
            targetType: 'garlic',
            heartsGoal: 52,
            palette: ['heart', 'bullet', 'garlic', 'stake', 'vial'],
            rows: [
                '....vbvg....',
                '...vgsvsv...',
                '..vsbgsbgb..',
                '..sggvsvvs..',
                '.xsgbvbvssx.',
                '.xxxsbbsxxx.',
                '.xxvbvvbvxx.',
                '..xxgssgxx..',
                '...xxvbxx...'
            ],
            carpetRows: [0, 1, 2, 3],
            tip: 'Пирамида из газона сверху, ящики по краям. Застели 🌿 и собери 52 🧄 за 21 ход.'
        },
        23: {
            moves: 24,
            colorCount: 5,
            difficulty: 'normal',
            targetType: 'garlic',
            heartsGoal: 40,
            palette: ['heart', 'bullet', 'garlic', 'stake', 'vial'],
            // Вертикальный вариант: референс 11×8 повёрнут на 90° по часовой
            // (две «башни» ушли на правый край, ящичная конструкция — влево).
            // 11 колонок референса → 11 строк поля (поворот точный, без сжатия).
            rows: [
                '..ggs...',
                'ggshvsb.',
                'xxxxxxsg',
                'bgghssvv',
                'xxxvhhs.',
                'xxxxxg..',
                'xxxvhhv.',
                'gbvbbvbb',
                'xxxxxxbg',
                'hhsvshg.',
                '..hsg...'
            ],
            tip: 'Вертикальный вариант: ящичная конструкция слева, башни справа. Собери 40 🧄 за 24 хода.'
        },
        24: {
            moves: 22,
            colorCount: 5,
            difficulty: 'normal',
            targetType: 'dual',
            palette: ['heart', 'bullet', 'garlic', 'stake', 'vial'],
            dualGoals: [
                { type: 'garlic', count: 40, label: '🧄' },
                { type: 'vial', count: 40, label: '🧪' }
            ],
            // Вертикальный вариант: референс 11×9 повёрнут на 90° по часовой
            // (деревянные ядра ушли в центр, башни — к правому краю).
            rows: [
                '...xxxhg.',
                '..xxxggs.',
                '.sxxgbgg.',
                'hxx..vx..',
                'vvxxxxxxv',
                'ggxxxbshs',
                'vvxxxxxxv',
                'sxx..bx..',
                '.gxxghbb.',
                '..xxxbvs.',
                '...xxxvh.'
            ],
            tip: 'Две цели по 40: 🧄 и 🧪. Деревянные ядра в центре — расчищай их, чтобы добраться до целей.'
        },
        25: {
            moves: 23,
            colorCount: 5,
            difficulty: 'normal',
            targetType: 'stake',
            heartsGoal: 64,
            palette: ['heart', 'bullet', 'garlic', 'stake', 'vial'],
            // Вертикальный вариант: референс 11×9 повёрнут на 90° по часовой.
            // Три отсека: верх (6×4), полоса на среднем ряду (4×1) и низ (9×4).
            // У каждого отсека СВОЯ гравитация: влево / вниз / вправо.
            rows: [
                '..._sbvhv',
                '..._bhhbg',
                '..._vhshg',
                '..._gshhb',
                '.........',
                'hbgg.....',
                '.........',
                '____h____',
                '____s____',
                '____v____',
                '____b____'
            ],
            // Цепи стоят в КОНЦЕ своего отсека по гравитации: посередине они
            // блокируют всё, что лежит за ними (chain-block), и в поле
            // оставались пустые плашки без фишек.
            chains: [[0, 3], [1, 3], [2, 3], [3, 3], [5, 0], [5, 1], [5, 2], [5, 3],
                [7, 8], [8, 8], [9, 8], [10, 8]],
            gravityZones: [
                { r0: 0, r1: 3, c0: 3, c1: 8, dir: 'left' },
                { r0: 5, r1: 5, c0: 0, c1: 3, dir: 'down' },
                { r0: 7, r1: 10, c0: 0, c1: 8, dir: 'right' }
            ],
            tip: 'Собери 64 🗡️ за 23 хода. Три отсека — три гравитации: влево ←, вниз ↓, вправо →.'
        },

    };

    /** Собрать уровень по текстовой карте из REFERENCE_LEVELS */
    function buildReferenceLevel(id) {
        const def = REFERENCE_LEVELS[id];
        const rows = def.rows;
        const R = rows.length;
        const C = rows[0].length;
        const layout = emptyGridOfSize(R, C);
        const chips = [];
        const carpet = emptyGridOfSize(R, C);
        const chain = emptyGridOfSize(R, C);
        // 'c' — желе с вишней, 'j' — пустое желе, 'd' — пончик
        const jelly = emptyGridOfSize(R, C);
        const jellyCherry = emptyGridOfSize(R, C);
        const donuts = [];

        for (let r = 0; r < R; r++) {
            const row = [];
            for (let c = 0; c < C; c++) {
                const ch = rows[r][c];
                if (ch === '.') {
                    layout[r][c] = 0;
                    row.push(-1);
                } else if (ch === 'x') {
                    layout[r][c] = 2; // ящик
                    row.push(-1);
                } else if (ch === 'd') {
                    // Пончик (цель): фишку поставит buildInitialGrid из startDonuts
                    layout[r][c] = 1;
                    donuts.push([r, c]);
                    row.push(-1);
                } else if (ch === 'c' || ch === 'j') {
                    // Желе: клетка играбельная, но фишки в ней нет (её снимет isJellyBlocked)
                    layout[r][c] = 1;
                    jelly[r][c] = 1;
                    jellyCherry[r][c] = ch === 'c' ? 1 : 0;
                    row.push(-1);
                } else {
                    layout[r][c] = 1;
                    row.push(CHIP_INDEX[ch] != null ? CHIP_INDEX[ch] : -1);
                }
            }
            chips.push(row);
        }

        (def.carpet || []).forEach(function (rc) {
            if (carpet[rc[0]] && carpet[rc[0]][rc[1]] != null) carpet[rc[0]][rc[1]] = 1;
        });
        (def.carpetRows || []).forEach(function (r) {
            for (let c = 0; c < C; c++) if (layout[r][c] === 1) carpet[r][c] = 1;
        });
        (def.chains || []).forEach(function (rc) {
            if (chain[rc[0]] && chain[rc[0]][rc[1]] != null) chain[rc[0]][rc[1]] = 1;
        });

        let playable = 0;
        for (let r = 0; r < R; r++) {
            for (let c = 0; c < C; c++) if (layout[r][c]) playable++;
        }

        return {
            id: id,
            heartsGoal: def.heartsGoal != null ? def.heartsGoal : playable,
            moves: def.moves,
            difficulty: def.difficulty || 'normal',
            colorCount: def.colorCount || 4,
            layout: layout,
            iceLayout: emptyGridOfSize(R, C),
            carpetLayout: carpet,
            chainLayout: chain,
            jellyLayout: jelly,
            jellyCherryLayout: jellyCherry,
            jellyBombLayout: emptyGridOfSize(R, C),
            portals: {},
            gravityDir: def.gravityDir || 'down',
            gravityZones: def.gravityZones ? JSON.parse(JSON.stringify(def.gravityZones)) : null,
            wallH: emptyGridOfSize(R, C),
            wallV: emptyGridOfSize(R, C),
            targetType: def.targetType || 'heart',
            dualGoals: def.dualGoals || null,
            startDonuts: donuts,
            cookieLayerCount: def.cookieLayerCount || 3,
            palette: def.palette || null,
            preBoosterUnlock: null,
            safeBonus: 0,
            tip: def.tip || ('Своё поле: ' + playable + ' клеток'),
            tutorial: false,
            uniqueBoard: true,
            startChips: chips,
            completed: false,
            bestScore: 0,
            stars: 0
        };
    }

    // Кампания после первых 25 уровней. В каждом контракте заданы контур,
    // расположение препятствий, цели, ходы и при необходимости бустер или гравитация.
    const CAMPAIGN_START = 26;
    const CAMPAIGN = [
        // 26–35 · Переход через станцию
        ['Грузовая рампа',       'ramp',    'floor', 'box:8',              22, 'bomb'],
        ['Шлагбаум',            'gate',    'gate',  'carpet:78 donut:2',  26],
        ['Иней на рельсах',     'rails',   'rails', 'ice:10',             22, 'rocketCol'],
        ['Кладовая под лестницей','steps', 'floor', 'cherry:9',           23, 'rocketRow'],
        ['Под откос',           'slope',   'sides', 'donut:3',            25, 'rocketRow', 'left'],
        ['Два ящика пробирок',  'pockets', 'split', 'box:6 vial:21',      25, 'plane'],
        ['Запасной путь',       'bend',    'gate',  'chain:9',            23],
        ['Вагон-ресторан',      'depot',   'sides', 'apples:10',          24, 'bomb'],
        ['Последний фонарь',    'crown',   'top',   'carpet:87',          25, 'rocketRow'],
        ['Сортировочная',       'wings',   'split', 'bullet:25 garlic:25', 20, 'rainbow'],
        // 36–45 · Склады
        ['Мешки у двери',       'corners', 'floor', 'cookie:8',           23, 'bomb'],
        ['Подвальный лёд',      'well',    'floor', 'ice:9 cherry:6',     27, 'plane'],
        ['Ящики на антресоли',  'loft',    'top',   'box:10',             22, 'rocketRow', 'up'],
        ['Ревизия',             'loading', 'sides', 'vial:35',            19],
        ['Складские весы',      'balance', 'split', 'box:9 carpet:79',    27, 'bomb'],
        ['Длинный стеллаж',     'aisle',   'rails', 'cookie:10',          25, 'rocketCol'],
        ['Холодная дверь',      'gate',    'gate',  'chain:8 ice:6',      25, 'rocketRow'],
        ['Яблочный ярус',       'terrace', 'floor', 'apples:12',          25, 'plane'],
        ['Поддоны',             'ramp',    'split', 'donut:3 box:6',      27, 'rocketCol'],
        ['Партия на обмен',     'rails',   'rails', 'cherry:9 heart:23',  24, 'bomb'],
        // 46–55 · У воды
        ['Сваи',                'pier',    'rails', 'chain:10',           22, 'rocketCol'],
        ['Канал под настилом',  'canal',   'sides', 'donut:4',            27, 'plane', 'right'],
        ['Промокшие ящики',     'bend',    'floor', 'box:11',             24, 'bomb'],
        ['Ледяная кромка',      'shore',   'sides', 'ice:12 carpet:79',   28, 'rocketRow'],
        ['Прилив',             'slope',   'top',   'donut:3 cherry:7',   27, 'rocketRow', 'up'],
        ['Лодочный сарай',      'depot',   'gate',  'cookie:9 bullet:20', 25, 'bomb'],
        ['Отмель',              'steps',   'floor', 'carpet:89',          25, 'rainbow'],
        ['Сети на дне',         'well',    'floor', 'chain:8 donut:2',    27, 'rocketCol'],
        ['Две шлюзовые рамы',   'balance', 'split', 'apples:12 ice:7',    28, 'bomb'],
        ['Старый бакен',        'crown',   'top',   'cherry:12',          23, 'plane'],
        // 56–65 · Теплицы
        ['Зимняя грядка',       'terrace', 'rails', 'ice:13',             23, 'rocketCol'],
        ['Рассада',             'pockets', 'corners','carpet:83 garlic:19',26, 'plane'],
        ['Урожай с двух полок', 'loft',    'split', 'apples:14',          26, 'bomb'],
        ['Забитый водосток',    'canal',   'gate',  'donut:3 cookie:6',   27, 'rocketCol'],
        ['Ореховый ряд',        'rails',   'rails', 'nut:9',              24, 'bomb'],
        ['Между кадками',       'wings',   'sides', 'vase:9',             22, 'plane'],
        ['Погреб с вареньем',   'well',    'floor', 'cherry:11 cookie:6', 28, 'bomb'],
        ['Стеклянный коридор',  'aisle',   'rails', 'vial:29 heart:25',   23, 'rainbow', 'right'],
        ['Грядки на крыше',     'crown',   'top',   'carpet:90',          25, 'rocketRow'],
        ['Теплица под замком',  'gate',    'gate',  'chain:11 apples:10', 28, 'plane'],
        // 66–75 · Дома у дороги
        ['Полки под потолком',  'loft',    'top',   'vase:10 ice:7',      26, 'rocketRow', 'up'],
        ['Вынесенная дверь',    'loading', 'gate',  'box:10 heart:20',    25, 'bomb'],
        ['Буфет на боку',       'bend',    'sides', 'cookie:9',           23, 'rocketRow', 'left'],
        ['Падение через люк',   'well',    'floor', 'donut:4',            27, 'rocketCol'],
        ['Фарфоровые полки',    'terrace', 'split', 'vase:8 carpet:78',   27, 'plane'],
        ['Сломанная лестница',  'steps',   'gate',  'chain:12',           24, 'rocketRow'],
        ['Чердак в два крыла',  'wings',   'corners','apples:12',         25, 'bomb'],
        ['Сахарница',           'pockets', 'split', 'nut:8 cherry:8',     27, 'plane'],
        ['Краска по краям',     'corners', 'sides', 'carpet:91',          26, 'rainbow'],
        ['Кладовка наверху',    'crown',   'top',   'box:8 donut:3',      28, 'rocketCol', 'up'],
        // 76–85 · Промзона
        ['Две линии',           'aisle',   'rails', 'chain:9 box:8',      28, 'bomb'],
        ['Пустой элеватор',     'pier',    'floor', 'donut:4 ice:7',      28, 'rocketCol'],
        ['Обратный конвейер',   'ramp',    'sides', 'box:10',             22, 'rocketRow', 'right'],
        ['Морозильный цех',     'depot',   'split', 'ice:13 cherry:8',    28, 'plane'],
        ['Сбой отгрузки',       'loading', 'gate',  'donut:4 box:9',      29, 'bomb+rocketCol'],
        ['Короткое замыкание',  'rails',   'rails', 'chain:12 vial:24',   25, 'rocketCol'],
        ['Затаренный пролёт',   'gate',    'gate',  'cookie:11',          24, 'bomb'],
        ['По обе стороны канала','canal',  'split', 'apples:14',          27, 'plane'],
        ['Ржавая крыша',        'loft',    'top',   'carpet:84 nut:7',    28, 'plane', 'up'],
        ['Сброс груза',         'slope',   'floor', 'donut:4 cherry:8',   28, 'rocketCol'],
        // 86–95 · Под землёй
        ['Развилка тоннеля',    'bend',    'split', 'box:10 ice:9',       27, 'bomb'],
        ['Засыпанный вход',     'shore',   'top',   'nut:10',             26, 'rocketRow'],
        ['Два тайника',         'pockets', 'corners','cherry:13',         25, 'plane'],
        ['Зелёный камень',      'corners', 'sides', 'carpet:88 cherry:8', 28, 'rainbow'],
        ['Тяга влево',          'slope',   'gate',  'donut:4 chain:9',    29, 'rocketRow', 'left'],
        ['Тесный лаз',          'aisle',   'rails', 'cookie:10 vial:22', 25, 'rocketCol'],
        ['Разгрузка снизу',     'steps',   'floor', 'vase:10 donut:3',    28, 'plane'],
        ['Ниши в бетоне',       'balance', 'split', 'apples:14 chain:8',  29, 'bomb'],
        ['Отбойный молоток',    'depot',   'gate',  'box:12 nut:8',       29, 'bomb+rocketRow'],
        ['Глухой затвор',       'gate',    'gate',  'chain:13 ice:10',    29, 'rocketCol'],
        // 96–100 · Последняя вылазка
        ['Оттаявшая полоса',    'shore',   'sides', 'carpet:89 ice:10',   28, 'plane'],
        ['Вверх по шахте',      'pier',    'top',   'donut:4',            27, 'rocketCol', 'up'],
        ['Последняя кладовая',  'terrace', 'split', 'apples:15 cookie:8', 30, 'bomb+plane'],
        ['По узкому мосту',     'canal',   'gate',  'cherry:12 chain:9',  28, 'rocketRow'],
        ['Шлюз на выходе',      'loading', 'gate',  'box:12 donut:4',     30, 'bomb+rocketCol'],
        // 101–110 · Диспетчерская
        ['Проверка связи',        'aisle',   'rails',   'rockets:3',           20, '', '', 'drill'],
        ['Запечатанный шкаф',     'depot',   'sides',   'ring:6',              22, 'plane'],
        ['Глухой микрофон',       'wings',   'corners', 'planes:3 box:7',      24, 'bomb', '', 'drill'],
        ['Улетевшая накладная',   'loft',    'top',     'donut:3',             23, 'rocketCol', 'up'],
        ['Две антенны',           'rails',   'split',   'combos:2',            25, 'rocketRow+bomb', '', 'drill'],
        ['На другом конце',       'pockets', 'sides',   'chain:9 vial:20',     25, 'plane', '', 'portal'],
        ['Сбитые частоты',        'canal',   'rails',   'rockets:3 cherry:8',  26, 'bomb'],
        ['Шкаф с ключами',        'gate',    'gate',    'ring:7 ice:7',        26, 'rocketRow'],
        ['Затихший коридор',      'bend',    'floor',   'jelly:11',            22, 'bomb'],
        ['Выключить питание',     'loading', 'gate',    'combos:2 box:10',     27, 'rocketCol+bomb', '', 'drill'],
        // 111–120 · Цех варенья
        ['Пустые формы',          'terrace', 'split',   'jelly:12',            21, 'plane'],
        ['Ягоды на дне',          'well',    'floor',   'cherry:10',           24, 'rocketRow', '', 'deep'],
        ['Стеклянные банки',      'pockets', 'corners', 'vase:9 cherry:8',     26, 'plane'],
        ['Сквозь две формы',      'balance', 'sides',   'jelly:14 planes:3',   27, 'bomb', '', 'deep'],
        ['Остывшая варка',        'shore',   'rails',   'ice:11 jelly:9',      27, 'rocketCol'],
        ['Конвейер заклинило',    'slope',   'gate',    'donut:3 box:8',       25, 'rocketRow', 'left'],
        ['Сироп под полками',     'steps',   'floor',   'jelly:11 carpet:79',  26, 'rocketCol', '', 'deep'],
        ['Упаковочный стол',      'depot',   'top',     'cookie:8 cherry:9',   26, 'bomb'],
        ['Лопнувшая кастрюля',    'crown',   'top',     'cherry:13',           24, 'bomb', '', 'deep'],
        ['Двойная варка',         'canal',   'split',   'combos:2 jelly:12',   29, 'bomb+rocketRow', '', 'deep'],
        // 121–130 · Каменный двор
        ['Три выбитых ступени',   'steps',   'stairs',  'stone:8',             24, 'bomb'],
        ['Арки двора',            'wings',   'corners', 'stone:7 ring:6',      26, 'plane'],
        ['Камень под инеем',      'shore',   'sides',   'stone:8 ice:8',       27, 'rocketRow'],
        ['Цепи у ворот',          'gate',    'gate',    'chain:12',            23, 'rocketCol'],
        ['Реставрация',           'loft',    'top',     'vase:8 carpet:81',    26, 'plane'],
        ['Парадный вход',         'ramp',    'stairs',  'rockets:4',           22, '', '', 'drill'],
        ['Внутренний двор',       'balance', 'rim',     'ring:9',              23, 'bomb'],
        ['Камни по кругу',        'well',    'rim',     'stone:9 planes:3',    27, 'rocketCol'],
        ['Резные полки',          'terrace', 'stairs',  'box:10 stake:24',     24, 'plane', 'up'],
        ['Площадь после обвала',  'loading', 'split',   'stone:10 combos:2',   28, 'bomb+rocketCol'],
        // 131–140 · Кабельный тоннель
        ['Переброска кабеля',     'rails',   'rails',   'chain:10',            22, 'rocketCol', '', 'portal'],
        ['Вырасти по стене',      'aisle',   'stairs',  'carpet:83',           25, 'rocketRow', 'left'],
        ['Разводка над головой',  'loft',    'top',     'rockets:4 vial:24',   25, 'plane', 'up'],
        ['Запертый отсек',        'canal',   'split',   'ring:7 box:8',        26, 'bomb', '', 'portal'],
        ['Где перегорел предохранитель','bend','gate',  'planes:4 ice:8',      26, 'rocketRow'],
        ['Крутится вразнобой',    'balance', 'sides',   'jelly:12',            24, 'bomb', '', 'split'],
        ['Конец линии',          'pier',    'rails',   'donut:4',             25, 'rocketCol'],
        ['Встречный поток',       'pockets', 'split',   'box:9 chain:8',       27, 'plane', '', 'split'],
        ['Две аппаратные',        'depot',   'rim',     'cherry:10 bullet:23', 25, 'bomb', '', 'portal'],
        ['Кабельный узел',        'gate',    'gate',    'combos:2 ring:8',      28, 'bomb+rocketCol', '', 'split'],
        // 141–150 · Старый рынок
        ['Сломанные весы',        'balance', 'split',   'apples:12 nut:7',     26, 'bomb'],
        ['Откидная полка',        'loft',    'top',     'cookie:11',           23, 'rocketRow', 'up'],
        ['Переход между лавками','canal',   'rim',     'ring:8',              22, 'plane', '', 'portal'],
        ['Белые горшки',          'wings',   'sides',   'vase:11',             24, 'bomb'],
        ['Уличные фонари',        'crown',   'corners', 'stake:33 garlic:22',  23, 'rainbow'],
        ['Мешки под прилавком',   'terrace', 'floor',   'nut:10 box:7',        27, 'rocketCol'],
        ['Отнеси на сторону',     'slope',   'stairs',  'donut:4 apples:9',    27, 'rocketRow', 'right'],
        ['Розлив',                'shore',   'rim',     'jelly:14 cherry:7',   27, 'bomb', '', 'deep'],
        ['Соседние витрины',      'pockets', 'split',   'planes:4 ring:6',     26, 'rocketRow'],
        ['Распродажа остатков',   'loading', 'gate',    'combos:2 cookie:9',    27, 'bomb+plane'],
        // 151–160 · Станция насосов
        ['Старый отстойник',      'well',    'floor',   'jelly:14',            25, 'bomb', '', 'deep'],
        ['Сухой насос',           'ramp',    'rails',   'rockets:4 box:7',     25, 'plane'],
        ['Подача справа',         'canal',   'sides',   'donut:4',             24, 'rocketRow', 'left'],
        ['Вверх и вниз',          'balance', 'split',   'ice:10 stone:7',      27, 'bomb', '', 'split'],
        ['Последний задвижной','gate',    'gate',    'chain:12 ring:7',     27, 'rocketCol'],
        ['Грязный фильтр',        'aisle',   'rails',   'jelly:12 ice:8',      27, 'plane', '', 'portal'],
        ['Дренажный колодец',     'pier',    'floor',   'donut:4 jelly:9',     29, 'rocketCol'],
        ['Перекрыть вход',        'bend',    'stairs',  'planes:4',           23, '', '', 'drill'],
        ['Ржавые крылья',         'wings',   'rim',     'stone:10',            25, 'bomb', '', 'portal'],
        ['Затоплена щитовая',     'depot',   'split',   'combos:2 jelly:12',   30, 'rocketCol+bomb', '', 'split'],
        // 161–170 · Сквозной двор
        ['Плитка у подъезда',     'ramp',    'stairs',  'stone:8 carpet:77',   27, 'plane'],
        ['За углом',              'bend',    'corners', 'ring:8',              22, 'rocketRow', '', 'portal'],
        ['Бельевая рама',         'rails',   'rails',   'chain:11 vial:25',    24, 'rocketCol'],
        ['Разбитый фонтан',       'well',    'rim',     'vase:10 jelly:8',     25, 'bomb'],
        ['Задний вход',           'gate',    'gate',    'rockets:4',           24, 'plane', 'right'],
        ['Пустые окна',           'pockets', 'corners', 'cherry:12',           25, 'plane', '', 'portal'],
        ['Дворник ушёл',          'wings',   'sides',   'carpet:88',           24, 'rainbow'],
        ['Поперёк прохода',       'aisle',   'stairs',  'cookie:9 planes:3',   27, 'rocketRow'],
        ['До лифта',              'loft',    'top',     'donut:4 chain:9',     27, 'rocketCol', 'up'],
        ['Две парадные',          'balance', 'split',   'combos:3',            27, 'bomb+plane', '', 'split'],
        // 171–180 · Подземные холодильники
        ['Первая камера',         'depot',   'gate',    'ice:13 box:7',        26, 'bomb'],
        ['Толстая корка',         'shore',   'rim',     'jelly:15',            26, 'rocketCol', '', 'deep'],
        ['Открыть морозильник',   'gate',    'gate',    'ring:8 ice:9',        27, 'plane'],
        ['Ледяной лифт',          'pier',    'rails',   'donut:4',             25, 'rocketCol', 'up'],
        ['Замёрзший настил',      'loading', 'stairs',  'carpet:82 ice:10',    27, 'plane'],
        ['Ягоды под настом',      'well',    'floor',   'jelly:12 cherry:9',   28, 'bomb', '', 'deep'],
        ['Запас холодного воздуха','canal', 'sides',   'planes:4 cherry:8',   27, 'rocketCol', '', 'portal'],
        ['Без оттепели',          'terrace', 'stairs',  'stone:8 ice:10',      29, 'rocketRow', '', 'split'],
        ['Хранилище плодов',      'loft',    'top',     'apples:14 jelly:9',   27, 'bomb'],
        ['Глухая камера',         'pockets', 'split',   'combos:2 jelly:14',   30, 'plane+bomb', '', 'deep'],
        // 181–190 · Разлом
        ['Тонкий перешеек',       'canal',   'gate',    'stone:9',             24, 'bomb', '', 'portal'],
        ['Ступени расходятся',    'steps',   'stairs',  'rockets:4 chain:8',   26, 'rocketCol'],
        ['Вторая шахта',          'pier',    'split',   'donut:4 box:8',       27, 'rocketCol'],
        ['Плиты вдоль обрыва',    'ramp',    'sides',   'stone:9 vase:7',      27, 'bomb'],
        ['Сырой разлом',          'balance', 'rim',     'jelly:14',            24, 'plane', '', 'split'],
        ['Тайник в стене',        'wings',   'corners', 'cherry:12 ring:7',    27, 'rocketRow', '', 'deep'],
        ['Тяга на выходе',        'slope',   'stairs',  'planes:4',            24, 'rocketRow', 'left'],
        ['Обходная штольня',      'bend',    'rim',     'carpet:81 chain:9',   28, 'plane', '', 'portal'],
        ['Над пустотой',          'aisle',   'rails',   'heart:28 bullet:25',  23, 'rainbow', '', 'split'],
        ['Заложенный выход',      'gate',    'gate',    'combos:3 box:9',      30, 'rocketCol+bomb'],
        // 191–200 · Последний перегон
        ['К складам по путям',    'rails',   'rails',   'rockets:5',           25, '', '', 'drill'],
        ['Чердак сторожа',        'loft',    'top',     'ring:9 apples:10',    27, 'plane', 'up'],
        ['В подклете',            'well',    'floor',   'jelly:14 stone:8',    28, 'bomb', '', 'deep'],
        ['У дальнего прожектора','crown',   'corners', 'planes:4',            23, 'rocketRow', '', 'drill'],
        ['Чаши у порога',         'terrace', 'rim',     'vase:9 carpet:82',    27, 'plane', '', 'portal'],
        ['Лязг в темноте',        'canal',   'gate',    'chain:12 cherry:8',   27, 'rocketCol'],
        ['Кувырком из вагона',    'slope',   'stairs',  'donut:4 cookie:8',    28, 'rocketRow', 'right'],
        ['Сбитый указатель',      'balance', 'split',   'ring:9 rockets:4',    28, 'bomb', '', 'split'],
        ['Путь через пролом',     'wings',   'sides',   'stone:10 jelly:10',   30, 'bomb', '', 'portal'],
        ['Последняя сцепка',      'loading', 'gate',    'combos:3 box:10',     31, 'bomb+rocketCol', '', 'split'],
        // 201–210 · Товарный двор
        ['Доски у ворот', 'loading', 'gate', 'box:8', 22, 'bomb'],
        ['Под настилом', 'ramp', 'floor', 'cache:7', 22, 'rocketRow'],
        ['Воздушная почта', 'wings', 'sides', 'planes:3 cache:5', 25, 'plane'],
        ['Путь между вагонами', 'rails', 'rails', 'chain:10', 23, 'rocketCol', '', 'twin'],
        ['Тележки упёрлись', 'slope', 'gate', 'donut:3 box:6', 25, 'rocketRow', 'left'],
        ['Мешки по периметру', 'depot', 'rim', 'nut:8', 23, 'bomb'],
        ['Тихий толчок', 'balance', 'split', 'bombs:3', 25, 'plane'],
        ['Тяжёлая накладная', 'loft', 'top', 'ring:7 cache:6', 27, 'rocketCol', 'up'],
        ['Два прохода', 'canal', 'sides', 'carpet:79 ice:7', 27, 'plane', '', 'split'],
        ['Разомкнуть состав', 'gate', 'gate', 'combos:2 cache:8', 29, 'rocketCol+bomb'],
        // 211–220 · Фасовка
        ['Одинарный розлив', 'well', 'floor', 'jelly:10', 22, 'rocketRow'],
        ['Три цвета сиропа', 'terrace', 'stairs', 'cherry:9', 24, 'bomb', '', 'deep'],
        ['Прилавок в муке', 'pockets', 'corners', 'cookie:9 cache:5', 26, 'plane'],
        ['Обмен ящиков', 'canal', 'split', 'apples:12', 24, 'rocketCol', '', 'twin'],
        ['Снова течёт', 'shore', 'rim', 'jelly:11 donut:3', 27, 'rocketRow', 'right'],
        ['Сбитый кран', 'crown', 'top', 'vase:9', 23, 'bomb'],
        ['Остывшее варенье', 'aisle', 'rails', 'cherry:10 ice:8', 27, 'plane', '', 'deep'],
        ['Квадраты на столе', 'balance', 'split', 'planes:4', 23, 'rocketCol'],
        ['Ряд банок', 'bend', 'stairs', 'rockets:4 jelly:8', 27, 'plane'],
        ['Смена закончена', 'loading', 'gate', 'combos:2 cherry:10', 29, 'bomb+plane', '', 'split'],
        // 221–230 · Обход дамбы
        ['Подпорки', 'pier', 'rails', 'stone:9', 24, 'bomb'],
        ['Запертые затворы', 'gate', 'gate', 'chain:11 cache:5', 26, 'rocketRow'],
        ['Узкий слив', 'canal', 'floor', 'donut:4', 25, 'rocketCol'],
        ['Провал за мостком', 'wings', 'corners', 'ring:8', 24, 'plane', '', 'twin'],
        ['Поток назад', 'slope', 'sides', 'jelly:11', 24, 'rocketRow', 'left'],
        ['Сигнальные огни', 'loft', 'top', 'stake:28 cache:6', 25, 'bomb', 'up'],
        ['Ниже плотины', 'well', 'floor', 'box:9 ice:7', 27, 'rocketCol', '', 'split'],
        ['Латки', 'shore', 'rim', 'carpet:85', 25, 'rainbow'],
        ['Двойной шлюз', 'balance', 'split', 'bombs:3 chain:8', 27, 'plane'],
        ['Последний рычаг', 'loading', 'gate', 'combos:2 stone:8', 29, 'bomb+rocketRow'],
        // 231–240 · Площадь с фонтаном
        ['Ниша под чашей', 'well', 'rim', 'cache:9', 23, 'plane'],
        ['Фигуры на постаментах', 'steps', 'stairs', 'stone:8 ring:6', 26, 'rocketRow'],
        ['Выцветшие клумбы', 'wings', 'sides', 'carpet:82', 25, 'rainbow'],
        ['Кувшины на стене', 'loft', 'top', 'vase:9 cache:6', 25, 'rocketCol', 'up'],
        ['Чёрный ход', 'pockets', 'corners', 'cookie:9', 23, 'bomb', '', 'twin'],
        ['Разгрузка у фонтана', 'depot', 'sides', 'apples:12 chain:8', 27, 'plane'],
        ['Колодец во дворе', 'canal', 'floor', 'donut:3', 24, 'rocketCol'],
        ['Лёд на бортике', 'shore', 'rim', 'ice:10 jelly:8', 26, 'rocketRow', '', 'deep'],
        ['Площадка под ремонт', 'ramp', 'stairs', 'rockets:4 cache:7', 27, 'plane'],
        ['Фонтан снова работает', 'balance', 'split', 'combos:2 carpet:78', 29, 'bomb+plane', '', 'split'],
        // 241–250 · Ледовый склад
        ['Холодный коридор', 'aisle', 'rails', 'ice:11', 23, 'rocketCol'],
        ['Запасы внизу', 'depot', 'floor', 'box:9 cache:6', 26, 'bomb'],
        ['Замёрзшая банка', 'well', 'rim', 'cherry:10', 24, 'plane', '', 'deep'],
        ['Потолочная труба', 'loft', 'top', 'donut:3', 24, 'rocketCol', 'up'],
        ['Запасные ключи', 'pockets', 'split', 'ring:8 ice:8', 27, 'rocketRow'],
        ['Лёд разошёлся', 'shore', 'sides', 'jelly:12', 24, 'bomb', '', 'split'],
        ['Лифт с двумя шахтами', 'pier', 'rails', 'planes:4 cache:7', 27, 'rocketCol', '', 'twin'],
        ['Обмёрзшие полки', 'terrace', 'stairs', 'cookie:10', 23, 'bomb'],
        ['Лёд под кожухом', 'gate', 'gate', 'bombs:4 ice:9', 28, 'plane'],
        ['Оттепель внутри', 'loading', 'gate', 'combos:2 jelly:12', 30, 'bomb+rocketCol', '', 'deep'],
        // 251–260 · Ремонт вагонов
        ['Пустое стойло', 'rails', 'rails', 'rockets:4', 23, ''],
        ['Утопленные болты', 'well', 'floor', 'cache:8 stone:7', 27, 'bomb'],
        ['Над прожектором', 'crown', 'top', 'stake:32', 22, 'rainbow'],
        ['Зеркальные боксы', 'balance', 'split', 'vase:9 box:8', 27, 'plane', '', 'split'],
        ['Выбитая рама', 'gate', 'gate', 'chain:12', 23, 'rocketRow'],
        ['Связь с дальним цехом', 'canal', 'rim', 'ring:8 cache:6', 27, 'rocketCol', '', 'twin'],
        ['Платформа накренилась', 'slope', 'stairs', 'donut:4', 25, 'rocketRow', 'right'],
        ['Сварочные дуги', 'wings', 'sides', 'bombs:3 planes:3', 27, 'plane'],
        ['Новая обшивка', 'ramp', 'stairs', 'carpet:86', 25, 'rainbow'],
        ['Тягач на выходе', 'loading', 'gate', 'combos:3 box:8', 30, 'rocketCol+bomb'],
        // 261–270 · Зелёный коридор
        ['Течь на грядках', 'terrace', 'stairs', 'carpet:84', 24, 'plane'],
        ['Семена в потайных клетках', 'pockets', 'split', 'cache:9', 23, 'rocketRow'],
        ['Ящики с урожаем', 'depot', 'floor', 'apples:13 box:7', 27, 'bomb'],
        ['Между горшками', 'wings', 'sides', 'vase:10', 24, 'plane'],
        ['Сухой настил', 'aisle', 'rails', 'chain:9 cache:6', 26, 'rocketCol', '', 'twin'],
        ['Тёмная рассада', 'well', 'rim', 'cherry:10', 24, 'bomb', '', 'deep'],
        ['Полка поехала', 'slope', 'stairs', 'donut:3 nut:6', 26, 'rocketRow', 'left'],
        ['Пыль под стеллажом', 'loft', 'top', 'jelly:11 ice:7', 26, 'plane', 'up'],
        ['Пар над теплицей', 'shore', 'rim', 'planes:4 cache:7', 28, 'rocketCol', '', 'split'],
        ['Закрыть теплицы', 'gate', 'gate', 'combos:2 apples:12', 29, 'bomb+plane'],
        // 271–280 · Подземный узел
        ['Штольня с тайниками', 'pier', 'rails', 'cache:10', 24, 'rocketCol'],
        ['Насыпь', 'steps', 'stairs', 'stone:9', 24, 'bomb'],
        ['На верхний ярус', 'loft', 'top', 'rockets:4 ring:7', 27, 'plane', 'up'],
        ['Подземное течение', 'canal', 'floor', 'jelly:12 cache:6', 27, 'rocketRow', '', 'split'],
        ['Глухая заглушка', 'gate', 'gate', 'box:9 chain:8', 27, 'bomb'],
        ['Почта через провал', 'wings', 'corners', 'planes:4', 24, 'rocketCol', '', 'twin'],
        ['Съехала балка', 'slope', 'gate', 'donut:4', 25, 'rocketRow', 'right'],
        ['Синий аварийный свет', 'balance', 'split', 'vial:26 ice:9', 25, 'plane'],
        ['Мокрый забой', 'well', 'floor', 'bombs:3 jelly:9', 27, 'rocketCol', '', 'deep'],
        ['Створки намертво', 'loading', 'gate', 'combos:2 stone:9', 30, 'bomb+rocketCol'],
        // 281–290 · Ночной рынок
        ['Забытые футляры', 'corners', 'rim', 'ring:8', 23, 'plane'],
        ['Забрать под прилавком', 'terrace', 'floor', 'cache:8 cookie:7', 26, 'bomb'],
        ['Торговые ряды', 'aisle', 'rails', 'garlic:29 stake:23', 24, 'rainbow'],
        ['Корзины разъехались', 'slope', 'stairs', 'donut:3 apples:10', 27, 'rocketRow', 'left'],
        ['Вазы в погребе', 'well', 'rim', 'vase:10 cherry:7', 26, 'plane'],
        ['Стекло из кладовки', 'pockets', 'corners', 'ice:10', 24, 'rocketCol', '', 'twin'],
        ['Орешки у чердака', 'loft', 'top', 'nut:9 cache:6', 26, 'bomb', 'up'],
        ['Новые лампы', 'crown', 'top', 'rockets:4', 23, 'plane'],
        ['Касса у двух дверей', 'balance', 'split', 'cache:10 box:8', 29, 'rocketRow', '', 'split'],
        ['Собрать лотки', 'loading', 'gate', 'combos:2 ring:8', 29, 'bomb+plane'],
        // 291–300 · Последний груз
        ['Стрелка у тоннеля', 'rails', 'rails', 'chain:11', 23, 'rocketCol'],
        ['Наглухо', 'gate', 'gate', 'stone:9 cache:6', 28, 'bomb'],
        ['Ушло к потолку', 'loft', 'top', 'donut:4', 26, 'rocketCol', 'up'],
        ['Снятые рельсы', 'aisle', 'stairs', 'rockets:4 box:8', 27, 'plane'],
        ['Два края моста', 'wings', 'sides', 'carpet:82', 26, 'rainbow', '', 'twin'],
        ['Густой сироп', 'well', 'floor', 'jelly:14 cherry:8', 28, 'bomb', '', 'deep'],
        ['Низкая перемычка', 'canal', 'gate', 'ice:10 cache:8', 28, 'rocketRow', '', 'split'],
        ['Крупная просека', 'ramp', 'stairs', 'bombs:4', 25, 'plane'],
        ['Открыть последний шкаф', 'pockets', 'split', 'ring:9 planes:4', 29, 'rocketCol'],
        ['Вывести весь состав', 'loading', 'gate', 'combos:3 cache:9', 32, 'bomb+rocketCol', '', 'twin']
    ];

    // Контуры представляют собой ряды с общим проходом. Вырезы меняют ширину
    // маршрута, длину падения и место, где можно собрать ракету.
    const CONTOURS = {
        ramp:    [[0,1,2,2,1,0,0,0], [2,1,0,0,0,0,1,2]],
        gate:    [[1,0,0,1,2,1,0,0], [1,0,0,2,2,1,0,0]],
        rails:   [[0,0,1,0,0,1,0,0], [0,1,0,0,1,0,0,1]],
        steps:   [[3,2,2,1,1,0,0,0], [0,0,0,1,1,2,2,2]],
        slope:   [[0,0,0,1,1,2,2,3], [3,2,2,1,1,0,0,0]],
        pockets: [[0,2,2,0,0,1,1,0], [1,1,0,0,2,2,0,0]],
        bend:    [[0,0,1,2,2,1,0,0], [1,1,0,0,0,0,1,2]],
        depot:   [[1,0,0,0,0,0,1,2], [1,0,0,0,0,0,0,1]],
        crown:   [[1,2,0,0,0,1,1,1], [2,1,0,0,0,0,1,2]],
        wings:   [[2,1,0,0,2,2,0,1], [2,0,0,0,2,2,0,1]],
        corners: [[2,1,0,0,0,0,1,2], [2,1,0,0,0,0,2,2]],
        well:    [[2,0,0,0,1,1,2,2], [1,0,0,1,1,2,2,2]],
        loft:    [[0,0,0,1,1,2,2,2], [0,0,0,0,1,1,2,3]],
        loading: [[2,1,1,0,0,0,0,1], [0,0,1,1,1,0,0,0]],
        balance: [[1,0,0,2,2,0,0,1], [1,0,0,1,1,0,0,1]],
        aisle:   [[1,1,1,0,0,1,1,1], [1,1,0,0,1,1,1,1]],
        terrace: [[2,2,1,1,0,0,0,0], [0,0,0,0,1,1,1,2]],
        pier:    [[0,0,1,1,1,1,2,2], [2,1,1,1,0,0,0,0]],
        canal:   [[1,0,0,0,0,0,0,1], [2,0,0,0,0,0,0,2]],
        shore:   [[0,1,1,0,1,2,1,0], [1,0,0,1,0,0,0,1]]
    };
    // Каждый район задаёт свой набор маршрутов. Внутри блока из десяти
    // уровней знакомство с механикой, смешанные задачи и финальная проверка.
    const DISTRICTS = [
        ['Депо', 'rails', 'aisle', 'gate', 'loading', 'rails', 'box:9', 'rockets:4', 'chain:9', 'portal'],
        ['Гидроузел', 'canal', 'pier', 'well', 'balance', 'floor', 'jelly:13', 'donut:3', 'ice:8', 'portal'],
        ['Каменоломня', 'steps', 'ramp', 'bend', 'well', 'stairs', 'stone:9', 'ring:7', 'box:7', 'split'],
        ['Теплицы', 'terrace', 'wings', 'shore', 'pockets', 'rim', 'apples:12', 'carpet:81', 'vase:7', 'deep'],
        ['Северный склад', 'depot', 'loft', 'aisle', 'gate', 'top', 'ice:11', 'cookie:9', 'nut:7', 'split'],
        ['Ягодный цех', 'well', 'terrace', 'pockets', 'loading', 'split', 'cherry:11', 'jelly:13', 'cookie:7', 'deep'],
        ['Мостовой проезд', 'pier', 'canal', 'balance', 'ramp', 'sides', 'chain:10', 'planes:4', 'stone:7', 'portal'],
        ['Диспетчерская', 'crown', 'aisle', 'wings', 'rails', 'corners', 'ring:8', 'rockets:4', 'vial:22', 'split'],
        ['Рынок', 'terrace', 'depot', 'wings', 'pockets', 'rim', 'vase:9', 'apples:13', 'nut:7', 'portal'],
        ['Ночной перегон', 'slope', 'ramp', 'pier', 'loading', 'stairs', 'donut:4', 'planes:4', 'box:7', 'portal'],
        ['Жилой квартал', 'loft', 'bend', 'corners', 'balance', 'split', 'carpet:83', 'ring:8', 'chain:8', 'split'],
        ['Разлом', 'canal', 'wings', 'steps', 'gate', 'gate', 'stone:9', 'jelly:13', 'cherry:8', 'deep']
    ];
    const REGIONAL_START = 301;
    const REGIONAL_END = 1200;
    const REGIONAL_CHAPTERS = [
        ["Щитовая станции", ["Ввод", "Линия", "Резерв"], ["aisle", "gate", "rails"], ["rails", "gate", "split"], ["fuse:5 box:8 rockets:3", "fuse:6 cache:6 chain:8", "fuse:7 grate:4 stake:24"], ["portal", "split", "twin"]],
        ["Решётчатый двор", ["Караул", "Перегон", "Выход"], ["ramp", "depot", "loading"], ["sides", "floor", "gate"], ["grate:4 box:8 bombs:3", "grate:5 ice:8 planes:3", "grate:6 ring:6 cache:7"], ["split", "portal", "twin"]],
        ["Пульпа и сироп", ["Розлив", "Холодный зал", "Отгрузка"], ["well", "terrace", "shore"], ["floor", "stairs", "rim"], ["jelly:11 cherry:8 vase:7", "cherry:9 fuse:5 cookie:7", "jelly:12 cherry:9 cache:7"], ["deep", "deep", "split"]],
        ["Грузовой элеватор", ["Подъём", "Перевалка", "Верхняя точка"], ["loft", "pier", "canal"], ["top", "rails", "sides"], ["donut:3 chain:8 box:8", "apples:12 donut:3 grate:4", "donut:4 cache:8 ring:6"], ["portal", "twin", "split"]],
        ["Цех сигнальных огней", ["Проверка", "Вторая цепь", "Контур"], ["crown", "rails", "aisle"], ["corners", "split", "rails"], ["stake:29 fuse:5 planes:3", "fuse:6 chain:8 rockets:3", "fuse:7 grate:4 bombs:3"], ["split", "twin", "portal"]],
        ["Прачечная", ["Мокрый пол", "Сушилка", "Задняя кабина"], ["shore", "well", "loft"], ["rim", "floor", "top"], ["carpet:77 jelly:10 ice:7", "cache:7 vase:8 carpet:78", "carpet:82 jelly:11 grate:4"], ["deep", "portal", "split"]],
        ["Площадка тары", ["Клеть", "Стопки", "Поворот крана"], ["depot", "gate", "ramp"], ["gate", "stairs", "floor"], ["box:9 cookie:8 cache:6", "grate:5 box:8 rockets:3", "box:10 nut:7 bombs:4"], ["split", "twin", "portal"]],
        ["Дом с эркерами", ["Подъезд", "Этажи", "Чердак"], ["wings", "steps", "loft"], ["sides", "stairs", "top"], ["vase:9 ring:6 stake:25", "cache:8 chain:8 fuse:5", "ring:8 grate:5 planes:3"], ["portal", "split", "twin"]],
        ["Станция фильтрации", ["Решётки", "Два отстойника", "Сток"], ["canal", "balance", "shore"], ["gate", "split", "rim"], ["jelly:11 grate:4 ice:7", "grate:5 jelly:10 cache:8", "grate:6 donut:3 chain:8"], ["deep", "split", "twin"]],
        ["Стекольный участок", ["Горячий стол", "Ещё горячо", "Проверка рам"], ["terrace", "wings", "depot"], ["stairs", "sides", "floor"], ["vase:9 bombs:3 fuse:5", "vase:10 jelly:9 planes:3", "vase:10 grate:5 ring:7"], ["split", "deep", "twin"]],
        ["Ночной тоннель", ["Лампы", "Запасная штольня", "Переход"], ["aisle", "pockets", "canal"], ["rails", "corners", "sides"], ["stake:28 fuse:5 chain:8", "cache:8 rockets:4 stone:7", "fuse:7 cookie:8 grate:4"], ["portal", "twin", "split"]],
        ["Старый рынок", ["Весы", "Ряды банок", "Окна выдачи"], ["balance", "terrace", "loading"], ["split", "rim", "gate"], ["apples:11 nut:7 ring:6", "cookie:9 cache:8 garlic:24", "apples:13 fuse:6 vase:8"], ["portal", "twin", "deep"]],
        ["Дробильный цех", ["Каменная дорожка", "Отсев", "Крупная решётка"], ["steps", "ramp", "gate"], ["stairs", "sides", "gate"], ["stone:9 grate:4 rockets:3", "stone:9 bombs:3 cache:7", "grate:6 stone:8 chain:8"], ["split", "portal", "twin"]],
        ["Зимний переход", ["У порога", "Карман с теплом", "Стыки"], ["shore", "pockets", "bend"], ["rim", "corners", "stairs"], ["ice:11 jelly:8 chain:8", "fuse:6 ice:9 cache:7", "ice:12 grate:4 planes:4"], ["deep", "twin", "split"]],
        ["Подземный сад", ["Горшки", "Полив", "Дренаж"], ["terrace", "well", "pier"], ["stairs", "floor", "rails"], ["carpet:78 vase:8 cache:7", "cherry:9 apples:11 jelly:9", "carpet:82 fuse:6 grate:4"], ["deep", "portal", "twin"]],
        ["Площадь развязок", ["Разъезд", "Встречные", "Переключение"], ["balance", "rails", "canal"], ["split", "rails", "sides"], ["donut:3 rockets:3 chain:8", "grate:5 ring:7 fuse:5", "planes:4 cache:9 grate:5"], ["split", "twin", "portal"]],
        ["Насосная", ["Забор", "Обратный ход", "Подача"], ["canal", "pier", "loading"], ["floor", "rails", "gate"], ["fuse:6 jelly:10 ice:8", "donut:3 grate:4 stone:7", "cache:9 jelly:11 bombs:4"], ["portal", "split", "twin"]],
        ["Ремонт старых рам", ["Первая ванна", "Клёпка", "Окончательная сборка"], ["ramp", "gate", "wings"], ["stairs", "gate", "sides"], ["grate:5 box:8 cache:6", "fuse:6 stone:8 rockets:4", "grate:6 fuse:7 planes:3"], ["portal", "twin", "split"]],
        ["Три продуктовых ангара", ["Плоды", "Сыпучее", "Готовый груз"], ["depot", "aisle", "loading"], ["floor", "rails", "gate"], ["apples:12 donut:3 box:8", "nut:9 cookie:8 cache:8", "apples:14 grate:4 bombs:3"], ["split", "twin", "portal"]],
        ["Хранилище вишни", ["Образцы", "Густой сироп", "Бочки"], ["well", "pockets", "shore"], ["floor", "corners", "rim"], ["cherry:10 jelly:11 fuse:5", "jelly:13 cherry:9 ring:6", "cherry:11 grate:5 cache:7"], ["deep", "deep", "twin"]],
        ["Арки под мостом", ["Левый пролёт", "Середина", "Ров на выходе"], ["wings", "pier", "canal"], ["sides", "rails", "floor"], ["stone:8 chain:9 grate:4", "cache:8 planes:4 ring:7", "grate:6 donut:3 fuse:5"], ["portal", "twin", "split"]],
        ["Подстанция за водой", ["Контакты", "Нижний ярус", "Последняя линия"], ["rails", "well", "loft"], ["rails", "floor", "top"], ["fuse:6 cache:7 rockets:4", "jelly:11 ice:9 grate:5", "fuse:8 planes:4 chain:8"], ["split", "deep", "twin"]],
        ["Таверна с кладовыми", ["Прилавок", "Кухня", "Дальняя дверь"], ["terrace", "pockets", "gate"], ["stairs", "corners", "gate"], ["cookie:9 apples:12 nut:7", "vase:10 jelly:10 cache:8", "grate:5 ring:8 cherry:8"], ["deep", "portal", "twin"]],
        ["Каменистый овраг", ["Откос", "Залом", "Площадка под вывоз"], ["slope", "bend", "ramp"], ["stairs", "sides", "rim"], ["stone:9 bombs:3 grate:4", "chain:10 cache:8 donut:3", "stone:10 fuse:6 rockets:4"], ["split", "twin", "portal"]],
        ["Склад просроченного топлива", ["Канистры", "Один длинный проезд", "Заблокированный съезд"], ["depot", "aisle", "loading"], ["floor", "rails", "gate"], ["vial:28 fuse:5 box:8", "grate:5 cache:9 planes:4", "fuse:7 grate:6 bombs:3"], ["portal", "split", "twin"]],
        ["Клумбы под крышей", ["Доступ к грядкам", "Старая кадка", "Сквозняк"], ["loft", "terrace", "wings"], ["top", "stairs", "sides"], ["carpet:81 apples:12 grate:4", "vase:10 cache:8 planes:4", "carpet:85 fuse:7 ice:8"], ["split", "deep", "twin"]],
        ["Ограждённый двор станции", ["Створки", "Проход через карман", "Остатки груза"], ["gate", "pockets", "loading"], ["gate", "corners", "split"], ["grate:6 chain:8 box:8", "ring:8 fuse:7 cache:7", "grate:6 donut:4 rockets:4"], ["portal", "twin", "split"]],
        ["Мороз у второго депо", ["Приёмка", "Перемена тяги", "Зимняя сцепка"], ["rails", "slope", "depot"], ["rails", "stairs", "floor"], ["ice:12 fuse:6 jelly:9", "donut:4 grate:5 ring:6", "cache:9 ice:9 bombs:4"], ["deep", "split", "twin"]],
        ["Контур резервного питания", ["Обесточить", "Выйти из отсека", "Шина на улице"], ["aisle", "gate", "crown"], ["rails", "gate", "corners"], ["fuse:7 stake:26 rockets:4", "grate:6 chain:9 cache:8", "fuse:8 grate:5 planes:4"], ["twin", "split", "portal"]],
        ["Финальный перегон", ["Отцепить хвост", "Два пути", "Последняя стрелка"], ["rails", "balance", "loading"], ["rails", "split", "gate"], ["grate:6 box:9 cache:8", "fuse:7 ring:8 bombs:4", "grate:6 fuse:7 rockets:4"], ["portal", "split", "twin"]]
    ];
    const SERVICE_START = 1201, SERVICE_END = 3000;
    const SERVICE_CHAPTERS = [
        ["Связь в тумане", ["rails", "loft", "balance"], ["rails", "top", "split"], ["phone:4 box:8 stake:24", "phone:5 fuse:4 cache:6", "phone:5 grate:4 planes:3"], ["portal", "split", "twin"]],
        ["Разлив у насоса", ["well", "canal", "ramp"], ["floor", "sides", "stairs"], ["oil:7 cache:6 planes:3", "oil:8 ice:8 chain:7", "oil:9 phone:4 box:7"], ["deep", "portal", "twin"]],
        ["Линия на пригорке", ["ramp", "steps", "slope"], ["stairs", "sides", "gate"], ["grate:4 rockets:3 box:8", "fuse:5 cache:7 stake:27", "phone:5 grate:5 bombs:3"], ["split", "twin", "portal"]],
        ["Станция на два пути", ["rails", "balance", "pier"], ["rails", "split", "sides"], ["phone:5 chain:8 ring:6", "box:8 donut:3 rockets:3", "grate:5 phone:4 cache:7"], ["portal", "twin", "split"]],
        ["Зимняя сортировка", ["shore", "aisle", "loft"], ["rim", "rails", "top"], ["ice:10 jelly:9 box:8", "phone:5 ice:8 rockets:3", "oil:8 fuse:5 ring:7"], ["deep", "split", "twin"]],
        ["Два плодовых склада", ["depot", "terrace", "pockets"], ["gate", "stairs", "corners"], ["apples:12 cherry:8 jelly:9", "oil:8 vase:8 ice:7", "phone:4 ring:7 cache:8"], ["deep", "portal", "twin"]],
        ["Пульт наружного света", ["aisle", "crown", "gate"], ["rails", "top", "gate"], ["fuse:5 stake:26 rockets:3", "phone:5 box:8 chain:8", "fuse:6 grate:5 bombs:3"], ["portal", "split", "twin"]],
        ["Двор с покосившейся крышей", ["wings", "loft", "ramp"], ["sides", "top", "stairs"], ["vase:8 donut:3 cache:7", "oil:8 ring:6 box:8", "grate:5 planes:4 carpet:79"], ["twin", "split", "portal"]],
        ["Фасовка масла", ["well", "terrace", "depot"], ["floor", "stairs", "sides"], ["oil:8 vase:8 vial:24", "oil:9 ring:6 jelly:9", "oil:9 grate:5 phone:4"], ["portal", "deep", "split"]],
        ["Погасшая сигнальная линия", ["rails", "pier", "loading"], ["rails", "gate", "split"], ["phone:5 fuse:4 cache:7", "grate:5 rockets:4 oil:7", "phone:5 grate:5 bombs:4"], ["split", "portal", "twin"]],
        ["Котельная", ["depot", "ramp", "aisle"], ["floor", "stairs", "rails"], ["oil:8 chain:8 vial:25", "oil:8 phone:4 fuse:5", "grate:6 oil:8 rockets:4"], ["portal", "split", "twin"]],
        ["Дымоход", ["loft", "crown", "well"], ["top", "corners", "floor"], ["box:9 donut:3 bombs:3", "fuse:5 chain:8 cache:7", "phone:5 grate:4 oil:8"], ["split", "twin", "portal"]],
        ["Мука и сквозняк", ["aisle", "slope", "terrace"], ["rails", "stairs", "rim"], ["cookie:9 cache:7 garlic:24", "donut:4 cookie:8 ice:8", "oil:8 grate:5 bombs:3"], ["portal", "twin", "split"]],
        ["Двор с насосным люком", ["well", "canal", "bend"], ["floor", "sides", "stairs"], ["oil:8 stone:8 cache:7", "phone:5 ring:7 planes:4", "oil:9 chain:8 grate:5"], ["twin", "portal", "split"]],
        ["Три входа", ["gate", "wings", "loading"], ["gate", "sides", "floor"], ["grate:5 box:8 cache:6", "phone:5 fuse:5 stake:24", "grate:6 phone:4 rockets:4"], ["portal", "split", "twin"]],
        ["Холодный погреб", ["well", "shore", "loft"], ["rim", "floor", "top"], ["jelly:10 cherry:8 ice:8", "phone:4 ring:6 oil:7", "cherry:9 grate:4 fuse:5"], ["deep", "deep", "split"]],
        ["Задний ход тележки", ["slope", "rails", "pier"], ["stairs", "rails", "sides"], ["donut:4 phone:4 nut:7", "oil:8 box:8 carpet:76", "fuse:6 ring:7 bombs:4"], ["twin", "portal", "split"]],
        ["Дом с общей антенной", ["crown", "loft", "pockets"], ["top", "stairs", "corners"], ["phone:5 cache:7 stake:26", "fuse:5 oil:7 vase:8", "phone:6 grate:5 planes:4"], ["portal", "twin", "split"]],
        ["Дозор у ворот", ["gate", "ramp", "balance"], ["gate", "stairs", "split"], ["grate:5 rockets:4 stone:8", "cache:8 chain:8 oil:7", "phone:5 fuse:6 grate:5"], ["split", "portal", "twin"]],
        ["По ту сторону стены", ["wings", "loading", "canal"], ["sides", "gate", "floor"], ["box:9 oil:8 cache:7", "phone:5 ring:7 planes:4", "oil:10 grate:5 fuse:5"], ["portal", "split", "twin"]],
        ["Верхний водозабор", ["pier", "loft", "canal"], ["rails", "top", "floor"], ["donut:4 oil:7 ring:6", "oil:8 phone:5 jelly:9", "oil:9 grate:5 rockets:4"], ["portal", "twin", "deep"]],
        ["Галерея решёток", ["aisle", "gate", "wings"], ["rails", "gate", "sides"], ["grate:5 bombs:3 stone:8", "grate:5 fuse:5 cache:7", "phone:6 grate:5 planes:4"], ["split", "twin", "portal"]],
        ["Пустые кабинеты", ["pockets", "bend", "crown"], ["corners", "stairs", "top"], ["ring:8 vase:8 stake:24", "phone:5 cache:8 fuse:5", "oil:9 phone:5 chain:8"], ["twin", "split", "portal"]],
        ["Лёд по колено", ["shore", "well", "rails"], ["rim", "floor", "rails"], ["ice:11 jelly:9 oil:7", "phone:5 ice:8 rockets:4", "grate:6 oil:8 bombs:3"], ["deep", "split", "twin"]],
        ["Двор с тайниками", ["pockets", "terrace", "wings"], ["split", "stairs", "sides"], ["cache:9 phone:4 chain:8", "cache:9 ring:7 oil:8", "cache:9 fuse:5 grate:5"], ["twin", "portal", "split"]],
        ["Отстойник", ["well", "balance", "canal"], ["floor", "split", "gate"], ["oil:9 jelly:10 vase:8", "oil:9 phone:5 planes:3", "oil:9 grate:5 cache:8"], ["deep", "split", "twin"]],
        ["Распределительная будка", ["aisle", "gate", "loft"], ["rails", "gate", "top"], ["fuse:6 phone:4 rockets:3", "fuse:6 cache:8 chain:8", "grate:6 phone:5 bombs:4"], ["portal", "twin", "split"]],
        ["Подвесной мостик", ["wings", "pier", "balance"], ["sides", "rails", "split"], ["planes:4 stone:8 cache:7", "oil:8 chain:8 jelly:9", "phone:5 grate:5 fuse:5"], ["twin", "split", "portal"]],
        ["Белые ступени", ["steps", "ramp", "shore"], ["stairs", "sides", "rim"], ["stone:9 vase:8 bombs:3", "ice:10 oil:7 ring:7", "phone:5 grate:5 cache:8"], ["split", "deep", "portal"]],
        ["Последний насос", ["canal", "loading", "well"], ["floor", "gate", "split"], ["oil:9 chain:8 phone:4", "grate:5 fuse:5 cache:8", "oil:9 phone:5 bombs:4"], ["portal", "split", "twin"]],
        ["Утро на погрузке", ["depot", "rails", "ramp"], ["floor", "rails", "stairs"], ["box:9 stake:26 phone:4", "oil:8 cache:7 chain:8", "phone:5 grate:5 rockets:4"], ["portal", "split", "twin"]],
        ["Линия через двор", ["rails", "wings", "gate"], ["rails", "sides", "gate"], ["phone:5 fuse:5 ring:6", "oil:8 bombs:3 vase:8", "phone:5 grate:5 cache:8"], ["twin", "split", "portal"]],
        ["Две стрелки", ["balance", "aisle", "canal"], ["split", "rails", "sides"], ["fuse:6 rockets:3 box:8", "donut:4 phone:4 oil:7", "grate:6 fuse:5 planes:4"], ["split", "twin", "portal"]],
        ["Горка из ящиков", ["ramp", "depot", "loading"], ["stairs", "floor", "gate"], ["box:10 cache:7 bombs:3", "oil:8 grate:5 stone:8", "phone:5 box:9 fuse:5"], ["portal", "twin", "split"]],
        ["Шаткий фонарь", ["crown", "loft", "rails"], ["top", "stairs", "rails"], ["stake:28 fuse:5 planes:4", "phone:5 cache:8 ring:7", "grate:6 oil:7 rockets:4"], ["split", "portal", "twin"]],
        ["Нижний галс", ["canal", "pier", "well"], ["sides", "rails", "floor"], ["oil:9 donut:3 ice:8", "oil:8 chain:8 planes:4", "phone:5 grate:5 cache:8"], ["portal", "twin", "split"]],
        ["Ночью по обходу", ["aisle", "bend", "wings"], ["rails", "stairs", "sides"], ["phone:5 ring:7 box:8", "fuse:6 grate:5 vial:24", "oil:9 cache:8 bombs:4"], ["twin", "split", "portal"]],
        ["Дальний склад", ["depot", "loading", "loft"], ["floor", "gate", "top"], ["cookie:9 nut:8 ring:6", "phone:5 ice:9 stake:24", "grate:6 oil:8 planes:4"], ["portal", "deep", "twin"]],
        ["Пороги под водой", ["steps", "well", "canal"], ["stairs", "floor", "sides"], ["oil:8 stone:9 chain:9", "phone:5 jelly:9 ice:8", "grate:6 oil:8 rockets:4"], ["split", "deep", "twin"]],
        ["Выдача под навесом", ["terrace", "wings", "pockets"], ["stairs", "sides", "corners"], ["apples:12 box:8 cache:7", "oil:9 cherry:8 jelly:9", "phone:5 grate:5 fuse:6"], ["portal", "deep", "twin"]],
        ["Мелкий инструмент", ["aisle", "pockets", "crown"], ["rails", "corners", "top"], ["cache:9 fuse:5 ring:7", "grate:5 bombs:3 oil:8", "phone:6 fuse:6 planes:4"], ["portal", "twin", "split"]],
        ["Заливка плит", ["ramp", "terrace", "shore"], ["stairs", "sides", "rim"], ["oil:8 stone:9 rockets:3", "oil:9 ice:8 jelly:9", "grate:6 phone:5 cache:8"], ["portal", "deep", "split"]],
        ["Отрезок без света", ["aisle", "gate", "well"], ["rails", "gate", "floor"], ["phone:5 chain:8 stake:25", "fuse:6 oil:8 cache:7", "phone:5 grate:6 planes:4"], ["split", "twin", "portal"]],
        ["Рынок у моста", ["terrace", "pier", "loading"], ["stairs", "rails", "gate"], ["apples:13 ring:7 vase:8", "oil:8 cookie:8 cherry:8", "phone:5 grate:5 cache:8"], ["portal", "deep", "twin"]],
        ["Между цистернами", ["canal", "balance", "loading"], ["sides", "split", "gate"], ["oil:9 vial:25 box:8", "phone:5 ring:7 grate:4", "oil:9 fuse:6 bombs:3"], ["twin", "split", "portal"]],
        ["Карусель лестниц", ["steps", "loft", "wings"], ["stairs", "top", "sides"], ["donut:3 planes:4 vase:8", "oil:8 carpet:78 stone:8", "phone:5 grate:5 rockets:4"], ["split", "portal", "twin"]],
        ["Спуск к стене", ["slope", "bend", "gate"], ["stairs", "sides", "gate"], ["donut:4 cache:7 phone:4", "fuse:5 oil:8 chain:8", "grate:6 oil:9 bombs:4"], ["twin", "split", "portal"]],
        ["Вагон с полками", ["loft", "depot", "rails"], ["top", "floor", "rails"], ["box:9 phone:4 stake:25", "cookie:9 oil:8 ring:7", "phone:6 grate:5 fuse:6"], ["portal", "split", "twin"]],
        ["Горячий коллектор", ["canal", "well", "ramp"], ["floor", "gate", "stairs"], ["oil:9 jelly:10 bombs:3", "phone:5 chain:8 ice:8", "oil:9 grate:6 fuse:5"], ["deep", "portal", "twin"]],
        ["Заросший проезд", ["terrace", "wings", "bend"], ["stairs", "sides", "gate"], ["carpet:78 cache:8 vase:8", "oil:8 ice:8 cherry:8", "grate:5 phone:5 ring:7"], ["portal", "deep", "twin"]],
        ["Лифтовой пролёт", ["loft", "pier", "balance"], ["top", "rails", "split"], ["donut:4 fuse:5 box:8", "phone:5 rockets:4 ice:9", "oil:8 grate:6 bombs:3"], ["twin", "split", "portal"]],
        ["Долгий разговор", ["aisle", "gate", "pockets"], ["rails", "gate", "corners"], ["phone:5 ring:7 cache:8", "fuse:6 phone:5 vial:24", "phone:6 oil:8 grate:5"], ["split", "portal", "twin"]],
        ["Проход по настилу", ["ramp", "pier", "terrace"], ["stairs", "rails", "rim"], ["oil:8 carpet:78 box:8", "phone:5 nut:8 rockets:4", "grate:6 oil:8 cache:8"], ["portal", "twin", "split"]],
        ["Сигнал из холодной шахты", ["loft", "shore", "aisle"], ["top", "rim", "rails"], ["phone:5 ice:9 jelly:9", "fuse:6 stake:26 oil:8", "phone:6 grate:5 bombs:4"], ["deep", "portal", "twin"]],
        ["Два резервуара", ["well", "balance", "canal"], ["floor", "split", "gate"], ["oil:9 cache:8 jelly:9", "oil:8 ring:7 phone:5", "grate:6 oil:9 rockets:4"], ["split", "deep", "twin"]],
        ["Красный сектор", ["gate", "ramp", "crown"], ["gate", "stairs", "top"], ["grate:5 bombs:4 oil:8", "phone:5 fuse:6 cache:8", "grate:6 phone:5 planes:4"], ["portal", "twin", "split"]],
        ["Тепло под ногами", ["well", "terrace", "loft"], ["floor", "stairs", "top"], ["jelly:11 oil:8 cherry:8", "phone:5 vase:8 ice:8", "grate:6 oil:8 fuse:6"], ["deep", "portal", "twin"]],
        ["Третий подъёмник", ["pier", "loft", "loading"], ["rails", "top", "gate"], ["donut:4 phone:4 oil:7", "grate:5 rockets:4 chain:8", "phone:6 fuse:6 cache:8"], ["twin", "split", "portal"]],
        ["Резервная трасса", ["rails", "bend", "aisle"], ["rails", "stairs", "sides"], ["fuse:6 phone:5 planes:4", "oil:9 cache:8 chain:8", "grate:6 fuse:7 bombs:4"], ["split", "portal", "twin"]],
        ["Задвижки последнего зала", ["gate", "canal", "loading"], ["gate", "floor", "split"], ["grate:6 oil:8 rockets:4", "phone:6 fuse:6 cache:8", "phone:6 oil:9 grate:6"], ["portal", "split", "twin"]],
    ];
    const DISTRICT_ROUTES = [
        ['rim', 'split', 'sides', 'stairs', 'gate', 'rails', 'floor', 'top', 'corners', 'split'],
        ['gate', 'rails', 'split', 'top', 'floor', 'corners', 'stairs', 'sides', 'rim', 'gate'],
        ['stairs', 'floor', 'rim', 'sides', 'rails', 'split', 'corners', 'gate', 'top', 'stairs']
    ];
    const STOWAWAY_TASKS = ['cache:7', 'bombs:3', 'ring:7', 'jelly:11', 'planes:4', 'stone:8',
        'rockets:4', 'vase:8', 'carpet:84', 'apples:10'];
    const CAMPAIGN_PALETTE = ['heart', 'stake', 'vial', 'bullet', 'garlic'];
    const CAMPAIGN_ICONS = {
        heart: '🫀', stake: '🗡️', vial: '🧪', bullet: '🔫', garlic: '🧄',
        box: '📦', ice: '🧊', chain: '🔗', cherry: '🍒', carpet: '🟥',
        donut: '🍩', apples: '🍎', cookie: '🍪', nut: '🌰', vase: '🏺',
        jelly: '🟦', ring: '💍', stone: '🗿', cache: '🔶', bombs: '💣', fuse: '🔌', grate: '🔩', phone: '📱', oil: '🛢️', rockets: '🚀', planes: '✈️', combos: '💥'
    };
    const STATIC_GOALS = { box: 2, vase: 8, cookie: 10, nut: 12, ring: 14, stone: 16, fuse: 30, grate: 31, phone: 28 };
    const BOOSTER_CODES = { bomb: 3, rocketRow: 4, rocketCol: 5, plane: 6, rainbow: 7 };
    const CAMPAIGN_TIPS = {
        box: 'Собирай комбинации вплотную к ящикам. Взрыв снимает два слоя.',
        ice: 'Собирай ряды рядом со льдом, чтобы освободить фишки.',
        chain: 'Включай закованную фишку в комбинацию или бей по цепи бустером.',
        cherry: 'Разбирай желе комбинациями рядом с ним. Вишня выпадет после последнего слоя.',
        carpet: 'Начинай комбинации на зелёных клетках и веди ковёр дальше.',
        donut: 'Расчищай путь перед пончиком, пока он не дойдёт до края.',
        apples: 'Каждая комбинация рядом с блюдом снимает с него яблоко.',
        cookie: 'Совпадения рядом и взрывы снимают с печенья по слою.',
        nut: 'По ореху нужно попасть трижды. Комбинации рядом тоже считаются.',
        phone: 'Собери комбинацию рядом со звонящим телефоном. Бустер отключает телефон даже в паузе.',
        oil: 'Собирай фишки прямо на пятнах. Каждый третий ход, в который ты не очистил ни одного пятна, масло растекается.',
        vase: 'Два попадания разобьют вазу. Взрыв может разбить её сразу.',
        jelly: 'Сними все слои с нужного числа клеток. Пустое желе тоже засчитывается.',
        ring: 'Собирай комбинации возле футляров. В некоторых лежат кольца.',
        stone: 'Три попадания расколют камень. Подойдут комбинации рядом и бустеры.',
        rockets: 'Собирай по четыре фишки в ряд. Засчитываются созданные ракеты.',
        planes: 'Собирай квадраты 2×2. Засчитываются созданные самолётики.',
        fuse: 'Собирай рядом фишки с таким же значком, как на предохранителе. Бустер снимет оба слоя.',
        grate: 'Комбинация рядом снимает внешнюю часть решётки. Чтобы убрать её целиком, используй бустер.',
        cache: 'Убирай фишки прямо на золотых метках. Каждая точка на метке требует отдельного попадания.',
        bombs: 'Собирай пять фишек углом или буквой Т, чтобы создать бомбу.',
        combos: 'Поменяй местами два соседних бустера, чтобы запустить комбо.'
    };
    const GRAVITY_TIPS = { left: 'Фишки падают влево ←', right: 'Фишки падают вправо →', up: 'Фишки падают вверх ↑' };
    // Финальные поля глав рисуются отдельно: широкий двор с боковыми
    // карманами, мосты между залами, узкие створки и две шахты.
    const SET_PIECES = {
        201: '001111110/011111111/111111111/111111110/111111100/111111110/011111111/001111111/001111110',
        204: '111101111/111101111/111101111/111111111/011111110/011111110/111111111/111101111/111101111/111101111',
        210: '011111110/111111111/111111111/011111110/001111100/011111110/111111111/111111111/011111100',
        220: '111100111/111100111/111110111/111111111/111111111/011111110/111111110/111011110/111011111/111111111',
        230: '001111111/001111111/001111111/011111110/111111100/111111100/111111100/111111110/111011110/111011100',
        240: '111111110/111111111/111001111/111001111/111111111/111111111/011111110/001111100/011111110',
        250: '001111100/011111110/111111111/111111111/111111110/111001110/111001110/111111110/011111110/001111111',
        260: '111110000/111111100/111111110/011111111/011111111/001111111/011111110/111111100/111111000',
        270: '111011111/111011111/111111111/111111111/011111110/111111111/111111111/111110111/111110111',
        280: '011111110/111111111/111011111/111011111/111111111/111111111/111110111/111110111/111111111/011111110',
        290: '111111111/111000111/111000111/111111111/011111110/011111110/111111111/111000111/111111111',
        300: '111101111/111101111/111111111/111111111/111000111/111000111/111111111/111111111/111101111/111101111'
    };
    const campaignShapes = new Map();
    const usedShapes = new Set();
    let lastCampaignShape = CAMPAIGN_START - 1;

    function randomInt(rng, max) {
        return Math.floor(rng() * max);
    }

    function baseCampaignRecipe(id) {
        const curated = CAMPAIGN[id - CAMPAIGN_START];
        if (curated) return curated;
        const rng = mulberry32(seedForLevel(id) ^ 0xC11F);
        const index = id - (CAMPAIGN_START + CAMPAIGN.length);
        const districtIndex = Math.floor(index / 10);
        const [district, first, second, third, final, pattern, main, route, side, feature] =
            DISTRICTS[districtIndex % DISTRICTS.length];
        const phase = index % 10;
        const contour = [first, second, third, second, final, first, third, first, second, final][phase];
        const circuit = Math.floor(districtIndex / DISTRICTS.length);
        const vault = STOWAWAY_TASKS[(circuit + districtIndex * 3) % STOWAWAY_TASKS.length];
        const cleaner = ['jelly:12', 'ice:11', 'chain:10', 'carpet:85', 'cache:8'][(districtIndex + circuit) % 5];
        const optional = ['cherry:8', 'ice:8', 'chain:8', 'vial:22', 'bombs:3', 'cache:7'][(districtIndex + circuit * 3) % 6];
        const combine = (a, b) => a.split(':')[0] === b.split(':')[0] ? a + ' box:7' : a + ' ' + b;
        const goalSequence = [
            main, route, combine(main, side), vault, combine(route, side),
            cleaner, combine(main, circuit % 2 ? 'rockets:3' : 'cache:7'),
            circuit % 3 ? 'combos:2' : 'bombs:4', combine(side, optional),
            circuit % 2 ? combine(main, route) : combine('combos:2', main)
        ];
        const goals = goalSequence[phase];
        const adjusted = goals.replace(/(\w+):(\d+)/g, (match, type, amount) => {
            if (['combos', 'donut', 'rockets', 'planes', 'bombs'].includes(type)) return match;
            return type + ':' + (Number(amount) + randomInt(rng, 3) - 1);
        });
        const mechanisms = phase === 3 || phase === 6 || phase === 9
            ? (feature === 'portal' && circuit % 2 ? 'twin' : feature) : '';
        const gravity = phase === 1 && route.startsWith('donut') ? ['up', 'left', 'right'][randomInt(rng, 3)]
            : phase === 5 ? ['down', 'up', 'left', 'right'][randomInt(rng, 4)] : 'down';
        const booster = goals.includes('combos:') ? 'bomb+rocketCol'
            : phase === 1 && !route.startsWith('donut') ? ''
            : ['bomb', 'rocketRow', 'rocketCol', 'plane'][randomInt(rng, 4)];
        const names = ['Вход', 'Проверка', 'Затор', 'Запасной путь', 'Разгрузка',
            'Очистка', 'Дальний пролёт', 'Сцепка', 'Обход', 'Выход'];
        const routePattern = phase === 0 || phase === 9 ? pattern
            : DISTRICT_ROUTES[(circuit + districtIndex) % 3][phase];
        const work = goals.includes(' ') ? 27 : 24;
        const extraMoves = goals.includes('cache:') || goals.includes('combos:') ? 1 : 0;
        return [district + ' · ' + names[phase], contour, routePattern, adjusted,
            work + extraMoves + randomInt(rng, 3), booster, gravity, mechanisms];
    }

    function serviceRecipe(id) {
        const index = id - SERVICE_START;
        const chapter = Math.floor(index / 30);
        const [title, contours, ranks, groups, modes] = SERVICE_CHAPTERS[chapter];
        const act = Math.floor(index % 30 / 10);
        const phase = index % 10;
        const [primary, secondary, support] = groups[act].split(' ');
        const rng = mulberry32(seedForLevel(id) ^ 0x4DAA1);
        const utility = ['cache:7','ring:6','jelly:9','planes:3','chain:8','vial:23',
            'ice:8','box:8','rockets:3','cherry:8','phone:4',chapter === 0 ? 'cache:7' : 'oil:7'][(chapter * 5 + act * 3 + phase) % 12];
        const typeOf = goal => goal.split(':')[0];
        const pair = (a, b) => typeOf(a) === typeOf(b)
            ? a + ' ' + (typeOf(a) === 'cache' ? 'box:7' : 'cache:7')
            : a + ' ' + b;
        const interlude = ['combos:2','bombs:3','planes:4','rockets:4'][(chapter + act * 3) % 4];
        let goals = [
            primary, support, pair(primary, utility), secondary, pair(secondary, support),
            utility, pair(primary, support), pair(secondary, utility), interlude, pair(primary, secondary)
        ][phase];
        if (id === 1201) goals = 'phone:4';
        if (id === 1231) goals = 'oil:6';
        if (id === 3000) goals = 'phone:6 oil:9';
        const goalTypes = goals.split(' ').map(typeOf);
        const terrain = [2,4,7,9].includes(phase) ? modes[act] : phase === 6 && chapter % 4 === 2 ? 'deep' : '';
        const gravity = goalTypes.includes('donut')
            ? ['down','left','up','right'][(chapter + act + phase) % 4]
            : phase === 5 ? ['down','left','up','right'][(chapter + act) % 4] : 'down';
        const starter = goalTypes.includes('combos') || (goalTypes.includes('grate') && [4,9].includes(phase))
            ? 'bomb+rocketCol' : goalTypes.includes('phone') || goalTypes.includes('grate')
                ? ['bomb','rocketRow','plane'][randomInt(rng,3)]
                : ['', 'bomb','rocketCol','plane'][randomInt(rng,4)];
        const labels = ['Вход','Разведка','Первый узел','Боковая дверь','Проверка',
            'Обход','Разбор','Узкий пролёт','Сборка бустеров','Последний зал'];
        const aid = goalTypes.some(t => ['grate','fuse','oil','phone'].includes(t)) ? 2 : 0;
        const practiceMoves = id === 1231 ? 4 : 0;
        const budget = (goalTypes.length > 1 ? 27 : 22) + aid + (phase === 9 ? 2 : 0) + practiceMoves;
        return [title + ' · ' + ['Подход','Середина','Выход'][act] + ' / ' + labels[phase],
            contours[act], ranks[(act + (phase === 7 ? 1 : 0)) % 3], goals, budget, starter, gravity, terrain];
    }

    function campaignRecipe(id) {
        if (id >= SERVICE_START && id <= SERVICE_END) return serviceRecipe(id);
        if (id < REGIONAL_START || id > REGIONAL_END) return baseCampaignRecipe(id);
        const offset = id - REGIONAL_START;
        const chapterNumber = Math.floor(offset / 30);
        const [place, acts, profiles, placement, goalSets, features] = REGIONAL_CHAPTERS[chapterNumber];
        const act = Math.floor(offset % 30 / 10);
        const phase = offset % 10;
        const [main, secondary, third] = goalSets[act].split(' ');
        const terrain = features[act];
        const rng = mulberry32(seedForLevel(id) ^ 0x2FA93);
        const helper = ['cache:6','ring:6','jelly:8','planes:3','chain:7','vial:21',
            'ice:8','box:7','rockets:3','cherry:7'][(chapterNumber + act * 4) % 10];
        const pair = (a, b) => a.split(':')[0] === b.split(':')[0] ? a + (a.startsWith('cache:') ? ' box:7' : ' cache:6') : a + ' ' + b;
        const goals = [
            main, third, pair(main, helper), secondary, pair(secondary, third),
            helper, pair(main, secondary), pair(third, helper),
            ['combos:2', 'bombs:3','planes:4','rockets:4'][(chapterNumber + act) % 4],
            pair(main, (act + chapterNumber) % 2 ? secondary : third)
        ][phase];
        const types = goals.split(' ').map(token => token.split(':')[0]);
        const boosters = types.includes('combos') ? 'bomb+rocketCol'
            : types.includes('grate') && (phase === 4 || phase === 9) ? 'bomb+rocketRow'
            : types.includes('grate') ? ['rocketCol','bomb','plane'][Math.floor(rng() * 3)]
            : ['', 'bomb', 'rocketRow', 'rocketCol','plane'][Math.floor(rng() * 5)];
        const feature = [2,4,7,9].includes(phase) ? terrain : '';
        const dir = types.includes('donut') && (phase + chapterNumber) % 3 === 1 ? 'up'
            : types.includes('donut') && (phase + chapterNumber) % 3 === 2 ? 'left'
            : phase === 5 ? ['down','up','right','left'][chapterNumber % 4] : 'down';
        const adjusted = goals.replace(/(\w+):(\d+)/g, (match, type, quantity) => {
            const delta = phase === 9 ? 1 : phase === 0 ? -1 : ((chapterNumber + phase) % 3 === 2 ? 1 : 0);
            return ['donut','carpet','combos','rockets','planes','bombs'].includes(type)
                ? match : type + ':' + (Number(quantity) + delta);
        });
        const labels = ['Первый проход', 'Проверка', 'Тайник', 'Пристройка', 'Два отсека',
            'Обход', 'Тупик', 'Соединение', 'Работа бустером', 'Последняя дверь'];
        const budget = (types.length === 2 ? 27 : 22) + (phase === 9 ? 2 : 0) +
            (types.some(type => ['grate','fuse','carpet'].includes(type)) ? 2 : 0);
        return [place + ' · ' + acts[act] + ' / ' + labels[phase], profiles[act],
            placement[(act + (phase === 2 || phase === 7 ? 1 : 0)) % 3],
            adjusted, budget, boosters, dir, feature];
    }

    // У широких полей семь строк и десять или одиннадцать колонок,
    // поэтому они сохраняют старые геометрии уровней вне обновлённого диапазона.
    const regionalShapes = new Map();
    const regionalUsed = new Set();
    let nextRegional = REGIONAL_START;

    function wideRegionalShape(id) {
        if (regionalUsed.size === 0) {
            for (let first = 1; first < CAMPAIGN_START; first++) {
                const level = buildLevel(first);
                regionalUsed.add(shapeKey(level.layout));
                (level.zones || []).forEach(zone => regionalUsed.add(shapeKey(zone.layout)));
            }
        }
        while (nextRegional <= id) {
            const n = nextRegional++;
            const phase = (n - REGIONAL_START) % 10;
            if (![2,4,7,9].includes(phase)) continue;
            const [, profile] = campaignRecipe(n);
            const [left, right] = CONTOURS[profile];
            const rng = mulberry32(seedForLevel(n) ^ 0x89C3A);
            let shape, key;
            do {
                const width = 10 + randomInt(rng, 2);
                shape = Array.from({ length: 7 }, (_, r) => {
                    const l = left[r] + randomInt(rng, 2);
                    const end = width - right[r] - randomInt(rng, 2);
                    return Array.from({ length: width }, (_, c) => Number(c >= l && c < end));
                });
                // В каждом зале остаются два проходимых края вокруг выреза.
                const row = 2 + randomInt(rng, 2);
                const col = 4 + randomInt(rng, 2);
                const length = phase === 9 ? 3 : 2;
                for (let k = 0; k < length; k++) shape[row + k][col] = 0;
                key = shapeKey(shape);
            } while (regionalUsed.has(key));
            regionalUsed.add(key);
            regionalShapes.set(n, shape);
        }
        return regionalShapes.get(id).map(row => row.slice());
    }

    const serviceShapes = new Map();
    const serviceShapesUsed = new Set();
    const isServiceSetPiece = id => [2,4,7,9].includes((id - SERVICE_START) % 10);
    let nextServiceShape = SERVICE_START;

    function serviceShape(id) {
        if (!serviceShapesUsed.size) {
            for (let n = 1; n < CAMPAIGN_START; n++) {
                const level = buildLevel(n);
                serviceShapesUsed.add(shapeKey(level.layout));
                (level.zones || []).forEach(zone => serviceShapesUsed.add(shapeKey(zone.layout)));
            }
        }
        while (nextServiceShape <= id) {
            const n = nextServiceShape++;
            if (!isServiceSetPiece(n)) continue;
            const [, contour] = serviceRecipe(n);
            const [left, right] = CONTOURS[contour];
            const rng = mulberry32(seedForLevel(n) ^ 0x5E2709);
            const phase = (n - SERVICE_START) % 10;
            let shape, signature;
            do {
                const tower = phase === 7;
                const height = tower ? 12 : 7;
                const width = tower ? 8 + randomInt(rng, 2) : 12;
                shape = Array.from({ length: height }, (_, r) => {
                    const i = Math.floor(r * 8 / height);
                    const a = left[i] + randomInt(rng, 2);
                    const b = width - right[i] - randomInt(rng, 2);
                    return Array.from({ length: width }, (_, c) => Number(c >= a && c < b));
                });
                // Сохраняем проход с каждой стороны шахты.
                const mid = Math.floor(width / 2) + randomInt(rng, 2) - 1;
                const first = 1 + randomInt(rng, height - 5);
                for (let r = first; r < first + (tower ? 4 : 3); r++) {
                    const row = shape[r];
                    if (mid - row.indexOf(1) >= 2 && row.lastIndexOf(1) - mid >= 2) row[mid] = 0;
                }
                signature = shapeKey(shape);
            } while (serviceShapesUsed.has(signature));
            serviceShapesUsed.add(signature);
            serviceShapes.set(n, shape);
        }
        return serviceShapes.get(id).map(row => row.slice());
    }

    function shapeKey(layout) {
        const cells = layout.map(row => row.map(value => value > 0 ? '1' : '0').join(''));
        const top = cells.findIndex(row => row.includes('1'));
        const bottom = cells.findLastIndex(row => row.includes('1'));
        const rows = cells.slice(top, bottom + 1);
        const left = Math.min(...rows.filter(row => row.includes('1')).map(row => row.indexOf('1')));
        const right = Math.max(...rows.map(row => row.lastIndexOf('1')));
        const shape = rows.map(row => row.slice(left, right + 1));
        const rotated = [...shape[0]].map((_, c) => shape.map(row => row[c]).join(''));
        const variants = [shape, rotated].flatMap(rows => {
            const flipped = rows.map(row => [...row].reverse().join(''));
            return [rows, rows.slice().reverse(), flipped, flipped.slice().reverse()].map(part => part.join('/'));
        });
        return variants.sort()[0];
    }

    function makeCampaignShape(profile, rng, id, attempt) {
        const [left, right] = CONTOURS[profile];
        const rows = id === 27 ? 9 : 8 + randomInt(rng, 4);
        const cols = id === 27 ? 9 : 8 + randomInt(rng, 2);
        const offset = randomInt(rng, rows - 4);
        const cuts = id <= 100 && attempt === 0 ? 1 + randomInt(rng, 2) : 2 + randomInt(rng, 4);
        const layout = Array.from({ length: rows }, (_, r) => {
            const i = Math.floor(r * 8 / rows);
            return Array.from({ length: cols }, (_, c) => Number(c >= left[i] && c < cols - right[i]));
        });
        for (let cut = 0; cut < cuts; cut++) {
            const r = (offset + cut * 2) % rows;
            const edge = (randomInt(rng, 2) + cut) % 2;
            const depth = 1 + randomInt(rng, 2);
            for (let j = 0; j < 2; j++) {
                const row = layout[(r + j) % rows];
                const boundary = edge ? row.lastIndexOf(1) : row.indexOf(1);
                if (row.lastIndexOf(1) - row.indexOf(1) + 1 < 5 + depth) continue;
                for (let d = 0; d < depth; d++) row[boundary + (edge ? -d : d)] = 0;
            }
        }
        // По краям проходимость меняют ступени, внутри поля — шахты и пролёты.
        // Вокруг каждого выреза оставляем непрерывные коридоры.
        const shaft = { rails: [3,1], pockets: [2,2], wings: [1,3],
            balance: [2,1], pier: [3,1], canal: [4,1] }[profile];
        if (shaft && id !== 27) {
            const [height, width] = shaft;
            const y = 2 + randomInt(rng, rows - height - 3);
            const x = Math.floor((cols - width) / 2) + (width === 1 ? randomInt(rng, 3) - 1 : 0);
            for (let r = y; r < y + height; r++) {
                const row = layout[r];
                if (x - row.indexOf(1) >= 2 && row.lastIndexOf(1) - (x + width - 1) >= 2) {
                    row.fill(0, x, x + width);
                }
            }
        }
        // На 27-м эти клетки зарезервированы под обучающий обмен и стенку над ним.
        if (id === 27) {
            layout[5].fill(1, 2, 7);
            layout[6].fill(1, 1, 7);
        }
        return layout;
    }

    function campaignShape(id) {
        if (id >= SERVICE_START && id <= SERVICE_END && isServiceSetPiece(id)) return serviceShape(id);
        if (id >= REGIONAL_START && id <= REGIONAL_END && [2,4,7,9].includes((id - REGIONAL_START) % 10)) {
            return wideRegionalShape(id);
        }
        if (usedShapes.size === 0) {
            for (let first = 1; first < CAMPAIGN_START; first++) {
                const level = buildLevel(first);
                usedShapes.add(shapeKey(level.layout));
                (level.zones || []).forEach(zone => usedShapes.add(shapeKey(zone.layout)));
            }
        }
        // Регистрируем по номеру, поэтому открытие старого сохранения на любом
        // уровне даёт ту же форму, что и последовательное прохождение.
        while (lastCampaignShape < id) {
            const next = lastCampaignShape + 1;
            const profile = baseCampaignRecipe(next)[1];
            const rng = mulberry32(seedForLevel(next) ^ 0x51ED270B);
            const hand = SET_PIECES[next];
            let shape = hand?.split('/').map(row => Array.from(row, Number));
            let key = shape && shapeKey(shape);
            let attempt = 0;
            while (!shape || usedShapes.has(key)) {
                shape = makeCampaignShape(profile, rng, next, attempt++);
                key = shapeKey(shape);
            }
            usedShapes.add(key);
            campaignShapes.set(next, shape.map(row => row.join('')).join('/'));
            lastCampaignShape = next;
        }
        return campaignShapes.get(id).split('/').map(row => Array.from(row, Number));
    }

    const NEIGHBORS = [[-1,0], [1,0], [0,-1], [0,1]];

    function patternRank(r, c, rows, cols, pattern) {
        const midR = (rows - 1) / 2;
        const midC = (cols - 1) / 2;
        const dr = Math.abs(r - midR), dc = Math.abs(c - midC);
        switch (pattern) {
            case 'floor': return (rows - 1 - r) * 2 + dc / 3;
            case 'top': return r * 2 + dc / 3;
            case 'gate': return Math.abs(r - Math.ceil(midR)) * 3 + dc / 3;
            case 'rails': return Math.abs(dc - 1.8) * 3 + dr / 4;
            case 'sides': return Math.abs(dc - (midC - 0.7)) * 3 + dr / 3;
            case 'corners': return -dr - dc * 2;
            case 'rim': return Math.min(r, rows - r - 1, c, cols - c - 1) * 3 + Math.abs(dc - dr) / 2;
            case 'stairs': return Math.abs(r - c * (rows - 1) / (cols - 1)) * 2 + dr / 3;
            case 'split': return Math.abs(dr - 2) * 2 + Math.abs(dc - 2) * 2 + ((r < midR) === (c < midC) ? 0 : 3);
            default: return dr + dc;
        }
    }

    function wouldMatch(chips, r, c) {
        const value = chips[r][c];
        if (value < 0) return false;
        const same = (rr, cc) => chips[rr]?.[cc] === value;
        for (const [dy, dx] of [[1, 0], [0, 1]]) {
            if ((same(r - dy, c - dx) && same(r + dy, c + dx)) ||
                (same(r - dy, c - dx) && same(r - 2 * dy, c - 2 * dx)) ||
                (same(r + dy, c + dx) && same(r + 2 * dy, c + 2 * dx))) return true;
        }
        for (const dy of [-1, 1]) for (const dx of [-1, 1]) {
            if (same(r + dy, c) && same(r, c + dx) && same(r + dy, c + dx)) return true;
        }
        return false;
    }

    function openingMoves(chips, locked) {
        let total = 0;
        for (let r = 0; r < chips.length; r++) for (let c = 0; c < chips[r].length; c++) {
            const a = chips[r][c];
            if (a < 0 || locked(r, c)) continue;
            for (const [dy, dx] of [[1, 0], [0, 1]]) {
                const y = r + dy, x = c + dx;
                const b = chips[y]?.[x];
                if (b == null || b < 0 || a === b || locked(y, x)) continue;
                chips[r][c] = b;
                chips[y][x] = a;
                if (wouldMatch(chips, r, c) || wouldMatch(chips, y, x)) total++;
                chips[r][c] = a;
                chips[y][x] = b;
                if (total >= 3) return total;
            }
        }
        return total;
    }

    function drillCreatesBooster(chips, drill) {
        if (!drill) return true;
        const { type, r, c, swap } = drill;
        const [a, b, y, x] = swap;
        const original = chips[a][b];
        chips[a][b] = chips[y][x];
        chips[y][x] = original;
        const color = chips[r][c];
        const same = (rr, cc) => chips[rr]?.[cc] === color;
        const hasLine = (row, col, dy, dx) => [-2, -1, 0].some(k =>
            [k, k + 1, k + 2].every(step => same(row + dy * step, col + dx * step)));
        const valid = type === 'rockets'
            ? !same(r, c - 1) && !same(r, c + 4) &&
                ![0, 1, 2, 3].some(i => hasLine(r, c + i, 1, 0))
            : type === 'bombs'
                ? !(same(r, c - 2) && same(r, c + 2)) &&
                    !(same(r, c - 2) && same(r, c - 3)) &&
                    !(same(r, c + 2) && same(r, c + 3)) &&
                    !(same(r + 3, c) && same(r + 4, c))
                : [[r,c], [r,c+1], [r+1,c], [r+1,c+1]].every(([row, col]) =>
                !hasLine(row, col, 1, 0) && !hasLine(row, col, 0, 1));
        chips[y][x] = chips[a][b];
        chips[a][b] = original;
        return valid;
    }

    function campaignOpening(layout, jelly, ice, chain, donuts, reserved, colors, rng, drill) {
        const rows = layout.length, cols = layout[0].length;
        const occupied = new Set(donuts.map(([r, c]) => r * cols + c));
        const blocked = (r, c) => layout[r][c] !== 1 || jelly[r][c] || occupied.has(r * cols + c);
        const locked = (r, c) => ice[r][c] || chain[r][c];
        let chips, attempts = 0;
        do {
            chips = Array.from({ length: rows }, () => Array(cols).fill(-1));
            // Сохраняем намеренный обмен 27-го уровня ещё до запуска туториала.
            reserved.forEach(([r, c, color]) => { chips[r][c] = color; });
            for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
                if (blocked(r, c) || chips[r][c] >= 0) continue;
                const start = randomInt(rng, colors);
                for (let n = 0; n < colors; n++) {
                    chips[r][c] = (start + n) % colors;
                    if (!wouldMatch(chips, r, c)) break;
                    chips[r][c] = -1;
                }
            }
            if (++attempts === 160) return null;
        } while (chips.some((row, r) => row.some((color, c) => color < 0 && !blocked(r, c))) ||
            openingMoves(chips, locked) < 3 || !drillCreatesBooster(chips, drill));
        return chips;
    }

    function buildCampaignLevel(id) {
        const [name, , pattern, goalText, moves, boosterText = '', gravity = 'down', feature = ''] = campaignRecipe(id);
        const gravityDir = gravity || 'down';
        const rng = mulberry32(seedForLevel(id) ^ 0xBAC03);
        const layout = campaignShape(id);
        const rows = layout.length, cols = layout[0].length;
        const layer = () => emptyGridOfSize(rows, cols);
        const ice = layer(), chain = layer(), jelly = layer(), cherries = layer(), jellyBombs = layer(), carpet = layer();
        const directions = { down: [1,0], up: [-1,0], left: [0,-1], right: [0,1] };
        const [dy, dx] = directions[gravityDir];
        const goals = goalText.split(' ').map(goal => {
            const [type, count] = goal.split(':');
            return { type, count: Number(count), label: CAMPAIGN_ICONS[type] };
        });
        const coords = [];
        for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
            if (!layout[r][c]) continue;
            coords.push([r, c, patternRank(r, c, rows, cols, pattern) + rng() * 0.75]);
        }
        coords.sort((a, b) => a[2] - b[2]);
        const service = id >= SERVICE_START && id <= SERVICE_END;
        const regional = (id >= REGIONAL_START && id <= REGIONAL_END) || service;
        const step = (id - REGIONAL_START) % 30;
        const regionalDifficulty = step === 29 ? 'challenge' : step === 19 || step === 9 ? 'hard'
            : step % 10 < 2 ? 'normal' : 'medium';
        const difficulty = regional ? regionalDifficulty : [35, 45, 55, 65, 75, 85, 95].includes(id) ? 'hard'
            : [50, 80, 100].includes(id) || (id >= 101 && id % 50 === 0) ? 'challenge'
            : difficultyForLevel(id);
        const hard = ['hard', 'extreme', 'challenge'].includes(difficulty);
        const boxLayers = id < 45 ? 1 : (hard || id % 3 === 0 ? 2 : 1);
        const dishCells = layer();
        const free = (r, c) => layout[r]?.[c] === 1 && !ice[r][c] && !chain[r][c] &&
            !jelly[r][c] && !dishCells[r][c];
        const neighbors = (r, c) => NEIGHBORS.filter(([y, x]) => free(r + y, c + x)).length;
        const donuts = [];
        const protectedCells = new Set();
        const protect = (r, c) => protectedCells.add(r * cols + c);
        const available = (r, c) => free(r, c) && !protectedCells.has(r * cols + c);
        const reserved = id === 27 ? [[6,2,1], [6,3,1], [6,4,0], [6,5,1]] : [];
        reserved.forEach(([r, c]) => protect(r, c));

        // Матч перчаткой проходит под стенкой и одновременно расширяет ковёр.
        if (id === 27) layout[5].fill(2, 2, 7);

        // Пончики получают свободные дорожки в направлении падения. Остальные
        // цели размещаются после них и не могут перекрыть эти дорожки.
        for (const goal of goals.filter(g => g.type === 'donut')) {
            const lanes = new Set();
            const candidates = coords.map(([r, c]) => {
                let distance = 0;
                while (free(r + dy * (distance + 1), c + dx * (distance + 1))) distance++;
                return [r, c, distance];
            }).filter(([r, c, distance]) => available(r, c) && distance >= 2 && distance <= 6 &&
                !layout[r + dy * (distance + 1)]?.[c + dx * (distance + 1)]);
            candidates.sort((a, b) => Math.abs(a[2] - 4) - Math.abs(b[2] - 4));
            for (const [r, c, distance] of candidates) {
                const lane = dy ? c : r;
                if (lanes.has(lane)) continue;
                lanes.add(lane);
                donuts.push([r, c]);
                for (let step = 0; step <= distance; step++) protect(r + dy * step, c + dx * step);
                if (donuts.length === goal.count) break;
            }
            goal.count = donuts.length;
        }

        // Бронируем вход и выход до расстановки препятствий, чтобы поздняя
        // раскладка не оставила объявленный портал без рабочей пары.
        const portals = {};
        let gravityZones = [];
        const middle = Math.floor(cols / 2);
        if ((feature === 'portal' || feature === 'twin') && !donuts.length) {
            const open = coords.filter(([r, c]) => available(r, c) && neighbors(r, c) >= 2);
            const src = open.find(([r, c]) => r >= rows - 3 && c < middle && free(r - 1, c));
            if (src) {
                const across = open.filter(([r, c]) => Math.abs(src[0] - r) + Math.abs(src[1] - c) >= 5);
                const dest = across.find(([r, c]) => r <= 2 && c > middle && free(r + 1, c))
                    || across.find(([r, c]) => c > middle) || across[0];
                if (dest) {
                    portals[dest.slice(0, 2).join(',')] = src.slice(0, 2).join(',');
                    [src, dest].forEach(([r, c]) => protect(r, c));
                }
            }
            if (feature === 'twin') {
                const secondSource = open.find(([r, c]) => r >= rows - 3 && c >= middle &&
                    available(r, c) && free(r - 1, c));
                const secondExit = open.find(([r, c]) => r <= 2 && c < middle &&
                    available(r, c) && free(r + 1, c));
                if (secondSource && secondExit) {
                    portals[secondExit.slice(0, 2).join(',')] = secondSource.slice(0, 2).join(',');
                    [secondSource, secondExit].forEach(([r, c]) => protect(r, c));
                }
            }
        }
        // Пончикам нужен один однозначный край, а фишки в других задачах
        // могут падать в противоположных направлениях по обе стороны поля.
        if (feature === 'split' && !donuts.length) {
            gravityZones = [
                { r0: 0, c0: 0, r1: rows - 1, c1: middle - 1, dir: 'down' },
                { r0: 0, c0: middle, r1: rows - 1, c1: cols - 1, dir: 'up' }
            ];
        }

        // Одно блюдо занимает 2×2 и отдаёт до восьми яблок.
        for (const goal of goals.filter(g => g.type === 'apples')) {
            let dishes = 0;
            for (const [r, c] of coords) {
                const footprint = [[r,c], [r,c+1], [r+1,c], [r+1,c+1]];
                if (!footprint.every(([y, x]) => available(y, x))) continue;
                const edge = [[r-1,c], [r-1,c+1], [r+2,c], [r+2,c+1], [r,c-1], [r+1,c-1], [r,c+2], [r+1,c+2]];
                if (edge.filter(([y, x]) => free(y, x)).length < 4) continue;
                layout[r][c] = 23;
                footprint.forEach(([y, x]) => { dishCells[y][x] = 1; });
                if (++dishes * 8 >= goal.count) break;
            }
            goal.count = Math.min(goal.count, dishes * 8);
        }

        // Одна открытая площадка остаётся даже при двух плотных целях.
        // На ней можно собрать ракеты и начать пробивать край препятствия.
        let openingTopLeft = null;
        if (id >= 101) {
            const openings = regional ? [[3, 4], [4, 3], [3, 3], [2, 4]] : [[3, 4]];
            for (const [height, width] of openings) {
                const footprint = Array.from({ length: height * width }, (_, i) => [Math.floor(i / width), i % width]);
                const open = coords.slice().reverse().find(([r, c]) =>
                    footprint.every(([y, x]) => available(r + y, c + x)));
                if (!open) continue;
                const [r, c] = open;
                openingTopLeft = [r, c];
                footprint.forEach(([y, x]) => protect(r + y, c + x));
                break;
            }
        }

        if (regional && goals.some(goal => goal.type === 'jelly') && goals.some(goal => goal.type === 'cherry')) {
            const plainJelly = goals.find(goal => goal.type === 'jelly');
            const berries = goals.find(goal => goal.type === 'cherry');
            plainJelly.count = Math.min(plainJelly.count, Math.max(7, 19 - berries.count));
        }
        for (const goal of goals) {
            const type = goal.type;
            if (!(type in STATIC_GOALS) && !['ice', 'chain', 'cherry', 'jelly'].includes(type)) continue;
            let placed = 0;
            const cells = id >= 101 && type === 'cherry' && goals.some(g => g.type === 'jelly')
                ? coords.slice().reverse() : coords;
            const ringBlanks = type === 'ring' ? 2 : 0;
            for (const [r, c] of cells) {
                if (!available(r, c) || neighbors(r, c) < 2) continue;
                if (STATIC_GOALS[type]) layout[r][c] = STATIC_GOALS[type];
                else if (type === 'ice') ice[r][c] = hard && placed % 3 === 0 ? 2 : 1;
                else if (type === 'chain') chain[r][c] = hard && placed % 3 === 0 ? 2 : 1;
                else {
                    jelly[r][c] = feature === 'deep' ? 1 + (placed + id) % 3
                        : id >= 36 && placed % 3 === 0 ? 2 : 1;
                    cherries[r][c] = type === 'cherry' ? 1 : 0;
                    if (type === 'cherry' && id >= 45 && placed % 6 === 0) jellyBombs[r][c] = 1;
                }
                // У каждой поставленной цели должен остаться хотя бы один
                // сосед, на котором можно начать её разбирать.
                if (coords.some(([y, x]) => (layout[y][x] > 1 || ice[y][x] || chain[y][x] || jelly[y][x]) &&
                    !([3,4,5,6,7,23].includes(layout[y][x])) && neighbors(y, x) < 1)) {
                    layout[r][c] = 1;
                    ice[r][c] = chain[r][c] = jelly[r][c] = cherries[r][c] = jellyBombs[r][c] = 0;
                    continue;
                }
                if (++placed === goal.count + ringBlanks) break;
            }
            goal.count = Math.min(goal.count, placed);
        }

        const startBoosters = [];
        const boosterTypes = boosterText.split('+').filter(Boolean);
        const needsPair = id >= 101 && boosterTypes.length > 1;
        const nextTo = ([r, c], [rr, cc]) => Math.abs(r - rr) + Math.abs(c - cc) === 1;
        let secondSpot = null;
        for (const type of boosterTypes) {
            // В парных открытиях бустеры соседствуют: можно сразу собрать комбо.
            const origin = startBoosters[0];
            const candidates = coords.filter(([r, c]) => available(r, c) && r > 0 && r < rows - 1 &&
                c > 0 && c < cols - 1 && neighbors(r, c) >= 2);
            let spot;
            if (needsPair && !origin) {
                spot = candidates.find(cell => neighbors(cell[0], cell[1]) >= 3 &&
                    candidates.some(other => nextTo(cell, other)));
                if (spot) secondSpot = candidates.find(other => nextTo(spot, other));
                else if (openingTopLeft) {
                    const [r, c] = openingTopLeft;
                    spot = [r, c];
                    secondSpot = [r, c + 1];
                }
            } else if (needsPair) {
                spot = secondSpot;
            } else {
                spot = origin ? candidates.find(cell => nextTo(cell, [origin.r, origin.c]))
                    : candidates.find(cell => neighbors(cell[0], cell[1]) >= 3);
            }
            if (!spot && regional && !origin && goals.some(goal => goal.type === 'grate')) {
                spot = openingTopLeft || coords.find(([r, c]) => available(r, c));
            }
            if (!spot) continue;
            const [r, c] = spot;
            layout[r][c] = BOOSTER_CODES[type];
            startBoosters.push({ type, r, c });
        }

        let drill = null;
        const drillGoal = id >= 101 && goals.find(g => ['rockets', 'planes', 'bombs'].includes(g.type));
        if (drillGoal) {
            const motif = drillGoal.type === 'rockets'
                ? [[0,0,0],[0,1,0],[0,2,1],[0,3,0],[1,2,0]]
                : drillGoal.type === 'bombs'
                    ? [[0,1,0],[1,0,0],[1,1,1],[1,2,0],[2,1,0],[3,1,0]]
                    : [[0,0,0],[0,1,0],[1,0,0],[1,1,1],[1,2,0]];
            const center = coords.slice().reverse().find(([r, c]) =>
                motif.every(([y, x]) => free(r + y, c + x) &&
                    !donuts.some(([rr, cc]) => rr === r + y && cc === c + x)));
            if (center) {
                const [r, c] = center;
                const type = drillGoal.type;
                const pivot = type === 'bombs' ? [r + 1, c + 1] : [r, c];
                const swap = type === 'rockets' ? [r + 1, c + 2, r, c + 2]
                    : type === 'bombs' ? [r, c + 1, r + 1, c + 1]
                    : [r + 1, c + 2, r + 1, c + 1];
                drill = { type, r: pivot[0], c: pivot[1], swap };
                const firstColor = id % 4;
                motif.forEach(([y, x, color]) => reserved.push([r + y, c + x, (firstColor + color) % 4]));
            }
        }

        const carpetGoal = goals.find(g => g.type === 'carpet');
        let carpetSeedCount = 0;
        if (carpetGoal) {
            carpetGoal.count = Math.round(coords.length * carpetGoal.count / 100);
            const seeds = coords.slice().reverse().filter(([r, c]) => free(r, c) && neighbors(r, c) >= 2);
            const [seedR, seedC] = id === 27 ? [6, 3] : seeds[0];
            for (const [r, c] of seeds) {
                if (id === 27 && r === 6 && (c === 2 || c === 4)) continue;
                if (Math.abs(r - seedR) + Math.abs(c - seedC) <= 2) {
                    carpet[r][c] = 1;
                    carpetSeedCount++;
                }
            }
            if (id === 27 && !carpet[6][3]) {
                carpet[6][3] = 1;
                carpetSeedCount++;
            }
        }

        const cacheGoal = goals.find(goal => goal.type === 'cache');
        const oilGoal = goals.find(goal => goal.type === 'oil');
        let cacheLayout, oilLayout;
        if (cacheGoal || oilGoal) {
            const matchCell = (r, c) => free(r, c) && !donuts.some(([y, x]) => y === r && x === c);
            const canMatchHere = (r, c) => [[1,0],[0,1]].some(([dy, dx]) =>
                [-2,-1,0].some(k => [k,k+1,k+2].every(d => matchCell(r + dy * d, c + dx * d)))) ||
                [-1,1].some(dy => [-1,1].some(dx =>
                    matchCell(r + dy, c) && matchCell(r, c + dx) && matchCell(r + dy, c + dx)));
            const useful = coords.filter(([r,c]) => matchCell(r,c) && canMatchHere(r,c));
            if (cacheGoal) {
                cacheLayout = layer();
                const layered = id >= 220 && (hard || id % 7 === 0 || (id >= 301 && id % 10 >= 7));
                const selected = useful.slice(0, cacheGoal.count);
                selected.forEach(([r,c], i) => { cacheLayout[r][c] = layered && i % 4 === 0 ? 2 : 1; });
                cacheGoal.count = selected.length;
            }
            if (oilGoal) {
                oilLayout = layer();
                const comparison = cacheGoal ? useful.slice().reverse() : useful;
                const selected = comparison.slice(0,oilGoal.count);
                selected.forEach(([r,c]) => { oilLayout[r][c] = 1; });
                oilGoal.count = selected.length;
            }
        }

        const colors = id === 27 || hard || goals.every(g => CAMPAIGN_PALETTE.includes(g.type)) ? 5 : 4;
        const palette = CAMPAIGN_PALETTE.slice();
        if (colors === 4) {
            const spare = palette.filter(color => !goals.some(g => g.type === color));
            palette.splice(palette.indexOf(spare[randomInt(rng, spare.length)]), 1);
        }
        const fuseColors = goals.some(goal => goal.type === 'fuse') ? layer() : null;
        if (fuseColors) {
            for (const [r,c] of coords) {
                if (layout[r][c] !== STATIC_GOALS.fuse) continue;
                fuseColors[r][c] = palette[(id + (hard ? (r + c) % 2 : 0)) % palette.length];
            }
        }
        const blocked = jelly.map((row, r) => row.map((value, c) => value || dishCells[r][c]));
        const primary = goals[0];
        const terrainTip = gravityZones.length ? 'Слева фишки падают вниз ↓, справа вверх ↑'
            : Object.keys(portals).length ? 'Фишки идут из синего портала в фиолетовый, если выход свободен'
            : GRAVITY_TIPS[gravityDir];
        const serviceTip = service && ['oil','phone'].map(type => goals.find(g => g.type === type))
            .filter(Boolean).map(g => CAMPAIGN_TIPS[g.type]).join(' ');
        const tactic = id === 27 ? 'Перчатка меняет две фишки местами и сохраняет ход.'
            : goals.some(goal => goal.type === 'fuse') && goals.some(goal => goal.type === 'grate')
                ? 'Предохранители реагируют на свой цвет. Внутренний слой решётки пробивает бустер.'
                : goals.map(goal => CAMPAIGN_TIPS[goal.type]).find(Boolean);
        const tip = [terrainTip, serviceTip || tactic].filter(Boolean).join('. ');
        const startChips = campaignOpening(layout, blocked, ice, chain, donuts, reserved, colors, rng, drill);
        if (!startChips) throw new Error('Нет стартовой раскладки уровня ' + id);
        return {
            id, name, layout, gravityDir, difficulty, moves, boxLayers,
            heartsGoal: primary.count, targetType: goals.length === 1 ? primary.type : 'dual',
            dualGoals: goals.length === 1 ? null : goals,
            colorCount: colors, palette, tip, carpetSeedCount,
            iceLayout: ice, chainLayout: chain, carpetLayout: carpet, jellyLayout: jelly,
            jellyCherryLayout: cherries, jellyBombLayout: jellyBombs, wallH: layer(), wallV: layer(),
            cookieLayerCount: hard || id >= 70 ? 2 : 1,
            startDonuts: donuts, donutCollectBottom: donuts.length > 0, portals, gravityZones,
            ...(cacheLayout ? { cacheLayout } : {}),
            ...(oilLayout ? { oilLayout } : {}),
            ...(service && (oilGoal || goals.some(goal => goal.type === 'phone')) ? { serviceRules: true } : {}),
            ...(fuseColors ? { fuseColors } : {}),
            startChips,
            startBoosters, drillCells: drill ? reserved.map(([r, c]) => [r, c]) : [],
            drillSwap: drill?.swap || null,
            tutorial: id === 27, uniqueBoard: true, campaign: true,
            completed: false, bestScore: 0, stars: 0
        };

    }

    function buildLevel(i) {
        if (REFERENCE_LEVELS[i]) {
            return buildReferenceLevel(i);
        }
        if (i >= CAMPAIGN_START) return buildCampaignLevel(i);
        // ======================================================================
        // LEVEL 7 — КРЕСТООБРАЗНЫЙ РОМБ 11×9
        // ======================================================================
        if (i === 7) {
            return buildLevel7();
        }
        if (i === 8) {
            return buildLevel8();
        }
        if (i === 9) {
            return buildLevel9();
        }
        if (i === 10) {
            return buildLevel10();
        }
        if (i === 11) {
            return buildLevel11();
        }
        if (i === 12) {
            return buildLevel12();
        }
        if (i === 13) {
            return buildLevel13();
        }
        // ======================================================================
        // LEVEL 14 — ГИГАНТ-ГИГАНТ С ВЕРТИКАЛЬНЫМ СКРОЛЛИНГОМ (3 зоны, 10×8/10×8/10×9)
        // ======================================================================
        if (i === 14) {
            return buildLevel14();
        }
        if (i === 20) {
            return buildLevel20();
        }

        const rng = mulberry32(seedForLevel(i));
        const layoutKey = getLayoutKeyForLevel(i);
        const layout = cloneLayout(layoutKey);
        const iceLayout = emptyGrid();
        const carpetLayout = emptyGrid();
        const chainLayout = emptyGrid();
        const jellyLayout = emptyGrid(); // слои желе 0..6
        const jellyBombLayout = emptyGrid(); // 1 = скрытая бомба под желе
        const wallH = emptyGrid(); // boolean edges: between (r,c) and (r+1,c)
        const wallV = emptyGrid();
        let portals = {};
        let gravityDir = 'down';
        let difficulty = difficultyForLevel(i);

        let heartsGoal = 12;
        let moves = 22;
        let targetType = "heart";
        let cookieLayerCount;
        // Объявляем заранее: L17–L20 пишут в colorCount раньше (TDZ-защита)
        let colorCount = 4;

        // С июня 2021-стиля: ≤25 ходов на уровень (раньше часто 30+)
        if (i <= 10) {
            heartsGoal = 6 + Math.floor(i * 0.5);
            moves = 24 - Math.floor(i / 5);
        } else if (i <= 25) {
            heartsGoal = 10 + Math.floor((i - 10) * 0.6);
            moves = 23 - Math.floor((i - 10) / 8);
        } else if (i <= 50) {
            heartsGoal = 18 + Math.floor((i - 25) * 0.4);
            moves = 22 - Math.floor((i - 25) / 10);
        } else {
            heartsGoal = 26 + Math.floor((i - 50) * 0.3);
            moves = 20 - Math.floor((i - 50) / 15);
        }

        heartsGoal = Math.max(6, heartsGoal + Math.floor(rng() * 2) - 1);
        moves = Math.max(14, Math.min(25, moves + Math.floor(rng() * 2)));

        // ЭТАП 1: обучающие
        if (i === 1) {
            // L1 обучение: 7×6, vial (🧪), 12 целей, 26 ходов, easy
            heartsGoal = 12;
            moves = 26;
            targetType = "vial";
            difficulty = "easy";
        } else if (i === 2) {
            // L2: ракеты, 2 цели (🫀+🗡️), 8×8 плюс, 27 ходов
            heartsGoal = 16; // fallback single
            moves = 27;
            targetType = "dual";
            difficulty = "normal";
        } else if (i === 3) {
            // L3: бомба, 2 цели (🗡️+🧪), 11×8 сердце, 20 ходов, easy, 5 цветов
            heartsGoal = 20;
            moves = 20;
            targetType = "dual";
            difficulty = "easy";
        } else if (i === 4) {
            // L4: самолётик (2×2), 25 розовых пуговиц 🧪, фрагмент-поле, 30 ходов
            heartsGoal = 25;
            moves = 30;
            targetType = "vial";
            difficulty = "normal";
        } else if (i === 5) {
            // L5: радуга (5 в ряд), dual 40 🔫 + 30 🗡️, 9×9 микроб (61), 20 ходов
            heartsGoal = 40;
            moves = 20;
            targetType = "dual";
            difficulty = "normal";
        } else if (i === 6) {
            // L6: 34×9 скролл (scrollField) — настройки в пост-билд блоке
        } else if (i === 7) {
            // L7: газон 56, 22 хода, 8×7=56 клеток, полоса газона + радуга
            heartsGoal = 56;
            moves = 22;
            targetType = "carpet";
            difficulty = "normal";
            // узкая вертикальная полоса газона в центре (cols 3–4)
            for (let r = 1; r < ROWS - 1; r++) {
                carpetLayout[r][3] = 1;
                carpetLayout[r][4] = 1;
            }
            // радужный шар на границе газона (code 7)
            if (layout[3] && layout[3][3] === 1) layout[3][3] = 7;
        } else if (i === 8) {
            // L8: газон 60, 34 хода, 8×8−углы, центр 2×2 газон, кольцо 4×4 цепей
            heartsGoal = 60;
            moves = 34;
            targetType = "carpet";
            difficulty = "normal";
            // центр 2×2 газон
            carpetLayout[3][3] = 1;
            carpetLayout[3][4] = 1;
            carpetLayout[4][3] = 1;
            carpetLayout[4][4] = 1;
            // кольцо 4×4 (r2–5, c2–5) без центра: однослойные цепи
            for (let r = 2; r <= 5; r++) {
                for (let c = 2; c <= 5; c++) {
                    const isCenter = (r === 3 || r === 4) && (c === 3 || c === 4);
                    if (!isCenter) chainLayout[r][c] = 1;
                }
            }
        } else if (i === 9) {
            // L9: газон 60 (8×8 max 64), 27 ходов, песочные часы, цепи + молот
            // ТЗ писало 65 — на сетке 8×8 невозможно; playable hourglass = 60
            heartsGoal = 60;
            moves = 27;
            targetType = "carpet";
            difficulty = "normal";
            // центр газон 2×2
            carpetLayout[3][3] = 1;
            carpetLayout[3][4] = 1;
            carpetLayout[4][3] = 1;
            carpetLayout[4][4] = 1;
            // сильная закованность центра
            for (let r = 2; r <= 5; r++) {
                for (let c = 2; c <= 5; c++) {
                    chainLayout[r][c] = 1;
                }
            }
        } else if (i === 10) {
            // L10: dual 30 🧄 + 30 🧪, 22 хода, V-цепи в нижней половине
            heartsGoal = 30;
            moves = 22;
            targetType = "dual";
            difficulty = "normal";
            // V-образные / нижние цепи (делитель + низ)
            for (let r = 3; r < ROWS; r++) {
                for (let c = 0; c < COLS; c++) {
                    if (layout[r][c] !== 1) continue;
                    const left = Math.max(0, r - 3);
                    const right = Math.min(ROWS - 1, (COLS - 1) - (r - 3));
                    // линии V + всё «внутри» нижней зоны
                    if (c <= left || c >= right || r >= 4) {
                        chainLayout[r][c] = 1;
                    }
                }
            }
            // ряд-граница r=3 полностью в цепях (стык с верхом)
            for (let c = 0; c < COLS; c++) {
                if (layout[3][c] === 1) chainLayout[3][c] = 1;
            }
        } else if (i === 11) {
            // L11: dual 🌿58 + 🧄60, 27 ходов, крест «+» из цепей, газон в центре
            heartsGoal = 58;
            moves = 27;
            targetType = "dual";
            difficulty = "normal";
            // газон 2×2 в центре
            carpetLayout[3][3] = 1;
            carpetLayout[3][4] = 1;
            carpetLayout[4][3] = 1;
            carpetLayout[4][4] = 1;
            // крест «+» из цепей (горизонталь + вертикаль)
            for (let c = 1; c <= 6; c++) {
                if (layout[3][c] === 1) chainLayout[3][c] = 1;
                if (layout[4][c] === 1) chainLayout[4][c] = 1;
            }
            for (let r = 1; r <= 6; r++) {
                if (layout[r][3] === 1) chainLayout[r][3] = 1;
                if (layout[r][4] === 1) chainLayout[r][4] = 1;
            }
        } else if (i === 12) {
            // L12: 19 вишен, 15 ходов, нижняя половина в желе, 2 скрытые бомбы
            heartsGoal = 19;
            moves = 15;
            targetType = "cherry";
            difficulty = "normal";
            // нижняя половина (r4–7) — желе со слоем 1; 19 клеток с вишней
            const jellyCells = [];
            for (let r = 4; r < ROWS; r++) {
                for (let c = 0; c < COLS; c++) {
                    if (layout[r][c] === 1) {
                        jellyLayout[r][c] = 1;
                        jellyCells.push([r, c]);
                    }
                }
            }
            // 19 вишен (остальные желе пустые)
            for (let k = 0; k < jellyCells.length; k++) {
                const [r, c] = jellyCells[k];
                // пометим cherry через отдельный layout после; пока все = 1
                // jellyCherry выставит match3: default true; empty — jellyCherryLayout
            }
            // скрытые бомбы: ряд 5 (0-index 4), столбцы 4–5 (0-index 3–4)
            if (layout[4] && layout[4][3] === 1) jellyBombLayout[4][3] = 1;
            if (layout[4] && layout[4][4] === 1) jellyBombLayout[4][4] = 1;
        } else if (i === 13) {
            // L13: 26 вишен за 22 хода (референс автора): поле 8 строк × 9 колонок
            // с вырезами снизу, желе с вишнями и пустышками, скрытых бомб НЕТ.
            heartsGoal = 26;
            moves = 22;
            targetType = "cherry";
            difficulty = "normal";
            const shape13 = [
                [1,1,1,1,1,1,1,1,1],
                [1,1,1,1,1,1,1,1,1],
                [0,1,1,1,1,1,1,1,0],
                [1,1,1,1,1,1,1,1,1],
                [1,1,1,1,1,1,1,1,1],
                [1,1,1,1,1,1,1,1,1],
                [1,1,1,1,0,1,1,1,1],
                [1,1,1,0,0,1,1,1,1]
            ];
            for (let r = 0; r < shape13.length; r++) {
                for (let c = 0; c < 9; c++) layout[r][c] = shape13[r][c];
            }
            // Поле ровно 8 рядов (по референсу): обрезаем остатки старой формы 11×9
            layout.length = shape13.length;
            // Желе: строки 4–7 (низ поля), по форме поля
            for (let r = 4; r < 8; r++) {
                for (let c = 0; c < 9; c++) {
                    if (layout[r][c] === 1) jellyLayout[r][c] = 1;
                }
            }
        } else if (i === 14) {
            // L14: 32 вишни, 35 ходов, желе r3–7 + плотные скрытые бомбы
            heartsGoal = 32;
            moves = 35;
            targetType = "cherry";
            difficulty = "normal";
            // r3–7 — больше клеток желе (r4–7 только = 26 < 32)
            for (let r = 3; r < ROWS; r++) {
                for (let c = 0; c < COLS; c++) {
                    if (layout[r][c] === 1) {
                        jellyLayout[r][c] = 1;
                        // бомбы: верхняя кромка желе + центр низа (цепная реакция)
                        if (r <= 5 || (r === 6 && c >= 1 && c <= 6)) {
                            jellyBombLayout[r][c] = 1;
                        }
                    }
                }
            }
        }
        // ЭТАП 2: 15 — газон 58, песочные часы, цепи в талии, газон снизу
        else if (i === 15) {
            // L15: 🌿58, 28 ходов, hourglass 60 клеток, mid-цепи, старт газона внизу
            heartsGoal = 58;
            moves = 28;
            targetType = "carpet";
            difficulty = "normal";
            // средняя горизонталь (талия r3–4) — ряды цепей; узкий проход
            for (let r = 3; r <= 4; r++) {
                for (let c = 0; c < COLS; c++) {
                    if (layout[r] && layout[r][c] === 1) chainLayout[r][c] = 1;
                }
            }
            // слегка усиливаем «заслон» на кромке талии (r2/r5 центр)
            for (let c = 2; c <= 5; c++) {
                if (layout[2] && layout[2][c] === 1) chainLayout[2][c] = 1;
                if (layout[5] && layout[5][c] === 1) chainLayout[5][c] = 1;
            }
            // стартовый газон — самые нижние ряды (под цепями)
            for (let r = 6; r < ROWS; r++) {
                for (let c = 0; c < COLS; c++) {
                    if (layout[r] && layout[r][c] === 1) carpetLayout[r][c] = 1;
                }
            }
        }
        // L16 — мульти-цель: газон 67 + пуговицы 25, Н-сетка, ракеты/радуга
        else if (i === 16) {
            heartsGoal = 67; // max playable cells (hGrid: 5×8 + 3×9 = 67)
            moves = 21;
            targetType = "dual";
            difficulty = "normal";
            // стартовый газон — центральный остров (столбец 4, строки 4-6)
            carpetLayout[4][4] = 1;
            carpetLayout[5][4] = 1;
            carpetLayout[6][4] = 1;
            // цепи на мосту — строки 5, боковые
            chainLayout[5][1] = 1;
            chainLayout[5][2] = 1;
            chainLayout[5][3] = 1;
            chainLayout[5][5] = 1;
            chainLayout[5][6] = 1;
            chainLayout[5][7] = 1;
        }
        // L17 — форма 1: 8×7 простое поле
        else if (i === 17) {
            heartsGoal = 50; // ровно все играбельные клетки form1 (было 51 — больше поля)
            moves = 24;
            targetType = "carpet";
            difficulty = "easy";
            colorCount = 4;
            carpetLayout[6][3] = 1;
            carpetLayout[7][3] = 1;
        }
        // L18 — форма 2: 9×9, порталы, 22 печеньки (hard)
        else if (i === 18) {
            heartsGoal = 22;
            moves = 25;
            targetType = "cookie";
            difficulty = "hard";
            colorCount = 4;
            cookieLayerCount = 1;
            portals = { "8,0": "0,2", "8,1": "0,3", "8,7": "0,5", "8,8": "0,6" };
        }
        // L19 — форма 3: 11×9, песочные часы, газон 71 + цепи на талии
        else if (i === 19) {
            heartsGoal = 71;
            moves = 25;
            targetType = "carpet";
            difficulty = "easy";
            colorCount = 4;
            // цепи на талии (rows 6-7, cols 3-5) — блокируют проход
            for (let r = 6; r <= 7; r++) {
                for (let c = 3; c <= 5; c++) {
                    if (layout[r] && layout[r][c] === 1) chainLayout[r][c] = 1;
                }
            }
            // стартовый газон — нижняя часть (rows 9-10)
            for (let c = 0; c < COLS; c++) {
                if (layout[9] && layout[9][c] === 1) carpetLayout[9][c] = 1;
                if (layout[10] && layout[10][c] === 1) carpetLayout[10][c] = 1;
            }
        }
        // L20 — форма 4: 10×9, 2 блюда яблок (16🍎) + газон на всё поле
        else if (i === 20) {
            heartsGoal = 16;
            moves = 25;
            targetType = "apples";
            difficulty = "medium";
            colorCount = 4;
            // 2 яблочных блюда (2×2)
            layout[0][0] = 23;
            layout[7][0] = 23;
            // газон на все 70 играбельных клеток
            for (let r = 0; r < ROWS; r++) {
                for (let c = 0; c < COLS; c++) {
                    if (layout[r] && layout[r][c] !== 0) carpetLayout[r][c] = 1;
                }
            }
        }
        // ЭТАП 3: 18–30
        else if (i >= 18 && i <= 30) {
            const levelMod = i % 8;
            if (i === 25) {
                // Homescapes L25 = ковёр на всё поле (гайд ниже override)
                targetType = "carpet";
                heartsGoal = 56;
                carpetLayout[3][3] = 1;
                carpetLayout[3][4] = 1;
                carpetLayout[4][3] = 1;
                carpetLayout[4][4] = 1;
            } else if (levelMod === 0) {
                targetType = "carpet";
                heartsGoal = 12 + Math.floor(rng() * 4);
                carpetLayout[3][3] = 1;
                carpetLayout[3][4] = 1;
                carpetLayout[4][3] = 1;
                carpetLayout[4][4] = 1;
            } else if (levelMod === 1) {
                targetType = "ice";
                heartsGoal = 8 + Math.floor(rng() * 3);
                placeRandomIce(layout, iceLayout, heartsGoal, rng);
            } else if (levelMod === 2) {
                targetType = "vase";
                heartsGoal = 5 + Math.floor(rng() * 3);
            } else if (levelMod === 3) {
                // Cherries & Jelly — повтор после LVL12
                targetType = "cherry";
                heartsGoal = 7 + Math.floor(rng() * 3);
            } else if (levelMod === 4) {
                targetType = "cookie";
                heartsGoal = 5 + Math.floor(rng() * 3);
            } else if (levelMod === 6) {
                targetType = "donut";
                heartsGoal = 2;
                placeRandomIce(layout, iceLayout, 2, rng);
            } else if (i % 2 === 0) {
                targetType = "box";
                chainLayout[3][3] = 1;
            } else {
                targetType = "heart";
            }
            // occasional gravity modes after L25
            if (i > 25 && i % 5 === 0 && rng() < 0.4) {
                gravityDir = ['up', 'left', 'right', 'down'][Math.floor(rng() * 4)];
            }
        }
        // ЭТАП 4: 31–60
        else if (i >= 31 && i <= 60) {
            const levelMod = i % 10;
            if (i === 41) {
                // Portals L41
                targetType = "box";
                heartsGoal = 8 + Math.floor(rng() * 3);
                portals = portalsForLayout(layout);
            } else if (i === 51) {
                // Apples L51: 8 yellow apples per platter
                targetType = "apples";
                heartsGoal = 8;
            } else if (levelMod === 0) {
                targetType = "nut";
                heartsGoal = 4 + Math.floor(rng() * 2);
                placeRandomIce(layout, iceLayout, 3, rng);
            } else if (levelMod === 2) {
                targetType = "ring";
                heartsGoal = 3 + Math.floor(rng() * 2);
                chainLayout[3][2] = 1;
                chainLayout[4][4] = 1;
            } else if (levelMod === 3) {
                // Блюдо с яблоками (2×2, 8 🍎) — Homescapes
                targetType = "apples";
                heartsGoal = 8; // 1 блюдо × 8
            } else if (levelMod === 4) {
                targetType = "stone";
                heartsGoal = 3 + Math.floor(rng() * 2);
                carpetLayout[3][3] = 1;
                carpetLayout[4][4] = 1;
            } else if (levelMod === 5) {
                targetType = "ice";
                heartsGoal = 10 + Math.floor(rng() * 4);
                placeRandomIce(layout, iceLayout, heartsGoal, rng);
            } else if (levelMod === 6) {
                targetType = "plaid";
                heartsGoal = 3 + Math.floor(rng() * 2);
                placeRandomIce(layout, iceLayout, 2, rng);
                chainLayout[3][3] = 1;
            } else if (levelMod === 7) {
                // Cherries & Jelly (больше слоёв / иногда пустые)
                targetType = "cherry";
                heartsGoal = 8 + Math.floor(rng() * 4);
            } else if (levelMod === 8) {
                targetType = "ivy";
                heartsGoal = 4 + Math.floor(rng() * 2);
                carpetLayout[3][4] = 1;
                carpetLayout[4][3] = 1;
                chainLayout[4][4] = 1;
            } else if (i % 2 === 0) {
                targetType = "box";
                placeRandomIce(layout, iceLayout, 3, rng);
                carpetLayout[3][3] = 1;
            } else {
                targetType = "heart";
            }
            // Walls L71 — also introduce mid-stage after 40
            if (i >= 41 && (i === 45 || levelMod === 1)) {
                // vertical + horizontal wall segments
                for (let c = 1; c <= 5; c++) wallH[3][c] = 1;
                for (let r = 2; r <= 5; r++) wallV[r][3] = 1;
            }
            if (i >= 41 && i % 7 === 0 && Object.keys(portals).length === 0) {
                portals = { "7,1": "1,6", "7,6": "1,1" };
            }
            if (i > 25 && i % 6 === 0 && rng() < 0.35) {
                gravityDir = ['up', 'left', 'right'][Math.floor(rng() * 3)];
            }
        }
        // ЭТАП 5: 61+
        else {
            const levelMod = i % 12;
            if (i === 71) {
                // Walls L71: block swaps, not matches; boosters destroy
                targetType = "box";
                heartsGoal = 10 + Math.floor(rng() * 3);
                for (let c = 0; c < COLS - 1; c++) wallH[3][c] = 1;
                for (let r = 0; r < ROWS - 1; r++) wallV[r][3] = 1;
                for (let c = 2; c <= 5; c++) wallH[5][c] = 1;
            } else if (i === 111 || (i >= 111 && levelMod === 2)) {
                // Generator L111: free space below → labeled product
                targetType = "cookie";
                heartsGoal = 6 + Math.floor(rng() * 3);
                layout[1][3] = 26;
                layout[1][4] = 26;
            } else if (i >= 91 && levelMod === 1) {
                // Пена / генератор (LVL 91+)
                targetType = "box";
                heartsGoal = 6 + Math.floor(rng() * 3);
                // foamer ставит match3.synchronize по levelId>=301; пену — purpleFoam code
                layout[2][2] = 13;
                layout[5][5] = 13;
            } else if (i >= 161 && levelMod === 7) {
                targetType = "oil";
                heartsGoal = 6 + Math.floor(rng() * 3);
            } else if (i >= 51 && levelMod === 9) {
                targetType = "apples";
                heartsGoal = 16; // 2 блюда × 8
            } else if (levelMod === 0) {
                targetType = "nut";
                heartsGoal = 5 + Math.floor(rng() * 3);
                placeRandomIce(layout, iceLayout, 4, rng);
                chainLayout[3][2] = 1;
                chainLayout[4][4] = 1;
            } else if (levelMod === 3) {
                targetType = "stone";
                heartsGoal = 4 + Math.floor(rng() * 3);
                carpetLayout[3][3] = 1;
                carpetLayout[4][4] = 1;
                placeRandomIce(layout, iceLayout, 3, rng);
            } else if (levelMod === 4) {
                // Cherries & Jelly (поздние: слои 3–4, пустые желе)
                targetType = "cherry";
                heartsGoal = 9 + Math.floor(rng() * 4);
            } else if (levelMod === 6) {
                targetType = "ivy";
                heartsGoal = 5 + Math.floor(rng() * 3);
                chainLayout[3][3] = 1;
                chainLayout[4][4] = 1;
                placeRandomIce(layout, iceLayout, 3, rng);
            } else if (levelMod === 9) {
                targetType = "plaid";
                heartsGoal = 4 + Math.floor(rng() * 3);
                carpetLayout[3][4] = 1;
                carpetLayout[4][3] = 1;
                chainLayout[3][3] = 1;
            } else if (levelMod === 1) {
                targetType = "ice";
                heartsGoal = 12 + Math.floor(rng() * 4);
                placeRandomIce(layout, iceLayout, heartsGoal, rng);
            } else if (i % 2 === 0) {
                targetType = "box";
                placeRandomIce(layout, iceLayout, 4, rng);
            } else {
                targetType = "heart";
            }
        }

        // Число цветов: 3–4 типично, 5 редко (июнь 2021+ — меньше цветов)
        colorCount = 4;
        if (i === 1) colorCount = 5;
        else if (i <= 8) colorCount = 3;
        else if (i <= 25) colorCount = rng() < 0.65 ? 3 : 4;
        else if (difficulty === 'extreme' || difficulty === 'challenge') colorCount = rng() < 0.28 ? 5 : 4;
        else if (difficulty === 'hard') colorCount = rng() < 0.18 ? 5 : (rng() < 0.45 ? 3 : 4);
        else colorCount = rng() < 0.55 ? 3 : 4;

        // Walls L71+ sprinkled
        if (i >= 71 && i !== 71 && i % 9 === 0) {
            for (let c = 1; c <= 6; c++) wallH[2][c] = 1;
            for (let r = 1; r <= 6; r++) wallV[r][4] = 1;
        }
        // Portals L41+ (координаты — по маске уровня, а не жёстко 7,3/0,4)
        let portalsAuto = false;
        if (i >= 41 && Object.keys(portals).length === 0 && i % 11 === 0) {
            portals = portalsForLayout(layout);
            portalsAuto = true;
        }
        // Gravitation modes after L25 (не на guided carpet-25)
        if (i >= 26 && gravityDir === 'down' && i % 13 === 0 && !HOMESCAPES_GUIDES[i]) {
            gravityDir = ['up', 'left', 'right'][Math.floor(rng() * 3)];
        }

        let tip = null;
        let zones = null;

        // --- Homescapes-гайды: жёсткий override целей/подсказки ---
        const guide = HOMESCAPES_GUIDES[i];
        if (guide) {
            if (guide.layout) {
                const L = cloneLayout(guide.layout);
                for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) layout[r][c] = L[r][c];
            }
            targetType = guide.targetType || targetType;
            heartsGoal = guide.heartsGoal != null ? guide.heartsGoal : heartsGoal;
            moves = guide.moves != null ? guide.moves : moves;
            if (guide.difficulty) difficulty = guide.difficulty;
            if (guide.colorCount) colorCount = guide.colorCount;
            if (guide.portals) {
                portals = guide.portals;
                portalsAuto = false;
            }
            if (guide.clearGravity) gravityDir = 'down';
            if (guide.gravityDir) gravityDir = guide.gravityDir;
            // сброс декора и заново
            for (let r = 0; r < ROWS; r++) {
                for (let c = 0; c < COLS; c++) {
                    iceLayout[r][c] = 0;
                    carpetLayout[r][c] = 0;
                    chainLayout[r][c] = 0;
                    wallH[r][c] = 0;
                    wallV[r][c] = 0;
                }
            }
            applyGuideDecor(guide, layout, iceLayout, carpetLayout, chainLayout, wallH, wallV);
            applyGuideNotch(i, layout, iceLayout, carpetLayout, chainLayout, wallH, wallV);
            tip = guide.tip || null;
            if (guide.zones && guide.zones.length) {
                zones = guide.zones.map(z => {
                    const zLayout = cloneLayout(z.layout || 'square');
                    const zRows = zLayout.length;
                    const zCols = zLayout[0] ? zLayout[0].length : COLS;
                    const zIce = emptyGridOfSize(zRows, zCols), zCar = emptyGridOfSize(zRows, zCols), zCh = emptyGridOfSize(zRows, zCols);
                    const zWh = emptyGridOfSize(zRows, zCols), zWv = emptyGridOfSize(zRows, zCols);
                    applyGuideDecor(z, zLayout, zIce, zCar, zCh, zWh, zWv);
                    const zJelly = emptyGridOfSize(zRows, zCols);
                    const zJellyBomb = emptyGridOfSize(zRows, zCols);
                    const zJellyCherry = [];
                    if (z.jellyLayout && z.jellyLayout.length) {
                        for (let r = 0; r < zRows; r++) {
                            zJelly[r] = z.jellyLayout[r] ? [...z.jellyLayout[r]] : new Array(zCols).fill(0);
                            if (!zJellyCherry[r]) zJellyCherry[r] = [];
                            for (let c = 0; c < zCols; c++) {
                                zJellyCherry[r][c] = zJelly[r][c] > 0;
                            }
                        }
                    }
                    if (z.jellyBombLayout && z.jellyBombLayout.length) {
                        for (let r = 0; r < zRows; r++) {
                            zJellyBomb[r] = z.jellyBombLayout[r] ? [...z.jellyBombLayout[r]] : new Array(zCols).fill(0);
                        }
                    }
                    return {
                        layout: zLayout,
                        iceLayout: zIce,
                        carpetLayout: zCar,
                        chainLayout: zCh,
                        wallH: zWh,
                        wallV: zWv,
                        jellyLayout: zJelly,
                        jellyBombLayout: zJellyBomb,
                        jellyCherryLayout: zJellyCherry,
                        portals: z.portals || {},
                        gravityDir: z.gravityDir || 'down',
                        targetType: z.targetType || targetType,
                        heartsGoal: z.heartsGoal != null ? z.heartsGoal : heartsGoal
                    };
                });
            }
        }

        // Гайд мог сменить поле — пересобираем авто-порталы под новую маску
        if (portalsAuto) portals = portalsForLayout(layout);

        // L1–L15: фиксированные ходы обучения / early
        let movesFinal = moves | 0;
        if (i === 1) movesFinal = 26;
        else if (i === 2) movesFinal = 27;
        else if (i === 3) movesFinal = 20;
        else if (i === 4) movesFinal = 30;
        else if (i === 5) movesFinal = 20;
        else if (i === 6) movesFinal = 23;
        else if (i === 7) movesFinal = 22;
        else if (i === 8) movesFinal = 34;
        else if (i === 9) movesFinal = 27;
        else if (i === 10) movesFinal = 22;
        else if (i === 11) movesFinal = 27;
        else if (i === 12) movesFinal = 15;
        else if (i === 13) movesFinal = 22;
        else if (i === 14) movesFinal = 35;
        else if (i === 15) movesFinal = 28;
        else if (i === 16) movesFinal = 21;
        else if (guide && guide.moves) movesFinal = Math.min(33, Math.max(12, movesFinal));
        else movesFinal = Math.min(25, Math.max(12, movesFinal));

        if (i >= 2 && i <= 15) colorCount = 4;
        if (i === 2) colorCount = 5; // L2: 5 цветов (сердца, ножи, чашки, пузырьки, пули)
        if (i === 3) colorCount = 5; // L3: 5 цветов (ножи, колбы, сердца, чашки, пули)
        if (i === 4) colorCount = 5; // L4: 5 цветов (квадрат → самолётик)
        if (i === 5) colorCount = 5; // L5: 5 цветов (ряд → радуга)
        if (i === 16) colorCount = 5; // L16: 5 цветов (heart, stake, bullet, garlic, vial)
        if (i === 17) colorCount = 4; // L17: форма 1, 4 цвета
        if (i === 18) colorCount = 4; // L18: форма 2, 4 цвета
        if (i === 19) colorCount = 4; // L19: форма 3, 4 цвета
        if (i === 20) colorCount = 4; // L20: форма 4, 4 цвета

        // L12–L14: jellyCherry — N вишен
        let jellyCherryLayout = null;
        if (i === 12 || i === 13 || i === 14) {
            const needCherries = i === 12 ? 19 : (i === 13 ? 26 : 32);
            jellyCherryLayout = emptyGrid();
            const cells = [];
            for (let r = 0; r < ROWS; r++) {
                for (let c = 0; c < COLS; c++) {
                    if (jellyLayout[r][c] > 0) cells.push([r, c]);
                    jellyCherryLayout[r][c] = 0;
                }
            }
            // L13: 26 вишен из 33 желе; 7 желе пустые (разбросаны по референсу)
            if (i === 13) {
                const empty13 = new Set(['4,2', '4,6', '5,4', '5,7', '6,2', '6,6', '7,5']);
                cells.sort((a, b) => (b[0] - a[0]) || (a[1] - b[1]));
                let n13 = 0;
                for (let k = 0; k < cells.length && n13 < needCherries; k++) {
                    const [r, c] = cells[k];
                    if (empty13.has(r + ',' + c)) continue;
                    jellyCherryLayout[r][c] = 1;
                    n13++;
                }
            } else if (i === 14) {
                cells.sort((a, b) => (b[0] - a[0]) || (a[1] - b[1]));
                for (let k = 0; k < cells.length && k < needCherries; k++) {
                    const [r, c] = cells[k];
                    jellyCherryLayout[r][c] = 1;
                }
            } else {
                const must = [[4, 3], [4, 4]];
                let n = 0;
                must.forEach(([r, c]) => {
                    if (jellyLayout[r] && jellyLayout[r][c] > 0) {
                        jellyCherryLayout[r][c] = 1;
                        n++;
                    }
                });
                cells.sort((a, b) => (b[0] - a[0]) || (a[1] - b[1]));
                for (let k = 0; k < cells.length && n < needCherries; k++) {
                    const [r, c] = cells[k];
                    if (jellyCherryLayout[r][c]) continue;
                    jellyCherryLayout[r][c] = 1;
                    n++;
                }
            }
        }

        const level = {
            id: i,
            heartsGoal: Math.min(130, heartsGoal),
            moves: movesFinal,
            difficulty: difficulty,
            colorCount: colorCount,
            cookieLayerCount: cookieLayerCount,
            layout: layout,
            iceLayout: iceLayout,
            carpetLayout: carpetLayout,
            chainLayout: chainLayout,
            jellyLayout: jellyLayout,
            jellyCherryLayout: jellyCherryLayout,
            jellyBombLayout: jellyBombLayout,
            portals: portals,
            gravityDir: gravityDir,
            wallH: wallH,
            wallV: wallV,
            targetType: targetType,
            // dual L2/L3/L5/L10/L11 (L11: carpet + garlic)
            dualGoals: i === 2
                ? [{ type: 'heart', count: 16, label: '🫀' }, { type: 'stake', count: 16, label: '🗡️' }]
                : (i === 3
                    ? [{ type: 'stake', count: 20, label: '🗡️' }, { type: 'vial', count: 20, label: '🧪' }]
                    : (i === 5
                        ? [{ type: 'bullet', count: 40, label: '🔫' }, { type: 'stake', count: 30, label: '🗡️' }]
                        : (i === 10
                            ? [{ type: 'garlic', count: 30, label: '🧄' }, { type: 'vial', count: 30, label: '🧪' }]
                            : (i === 11
                                ? [{ type: 'carpet', count: 58, label: '🌿' }, { type: 'garlic', count: 60, label: '🧄' }]
                                : (i === 16
                                    ? [{ type: 'carpet', count: 67, label: '🌿' }, { type: 'vial', count: 25, label: '🧪' }]
                                    : null))))),
            // L10–L14: только ✈️; L15: 🧤/радуга + ✈️, центр 🔒; L16: все три слота
            preBoosterUnlock: i === 16
                ? ['rainbow', 'combo', 'doublePlanes']
                : (i === 15
                    ? ['rainbow', 'doublePlanes']
                    : ((i >= 10 && i <= 14) ? ['doublePlanes'] : null)),
            // L13–L15: сейф с крупным бонусом монет
            safeBonus: i === 13 ? 256 : (i === 14 ? 300 : (i === 15 ? 320 : 0)),
            tip: tip || (i === 1
                ? 'Собери 12 🧪 колб. Первый ход подскажет туториал — меняй соседние фишки.'
                    : (i === 2
                        ? 'Собери 16 🫀 и 16 🗡️. Туториал: матч из 4 → ракета, запуск и дабл-тап.'
                    : (i === 3
                        ? 'Собери 20 🗡️ и 20 🧪. Туториал: T/Г из 5 → бомба, запуск и дабл-тап.'
                        : (i === 4
                            ? 'Собери 25 🧪. Туториал: квадрат 2×2 → самолётик, запуск и дабл-тап.'
                            : (i === 5
                                ? 'Собери 40 🔫 и 30 🗡️. Туториал: 5 в ряд → радуга, свап с цветом.'
                                : (i === 6
                                    ? 'Застели поле 🌿. Большое поле 34×9 скроллится вправо — застилай фазу за фазой.'
                                    : (i === 7
                                        ? 'Застели 56 🌿. Радуга на газоне красит весь цвет ковром — свапай с фишкой!'
                                        : (i === 8
                                            ? 'Застели 60 🌿. Цепи 🔗: матч с закованной фишкой снимает цепь. Ракеты рвут кольцо.'
                                            : (i === 9
                                                ? 'Застели 60 🌿 (песочные часы). Молот 🔨 бьёт клетку без траты хода — Free в туториале.'
                                                : (i === 10
                                                    ? 'Собери 30 🧄 и 30 🧪. Низ в цепях V — бей границу матчами, самолётами и ракетами.'
                                                    : (i === 11
                                                        ? 'Застели 58 🌿 и собери 60 🧄. Крест 🔗 в центре — сломай и кати газон наружу.'
                                                        : (i === 12
                                                            ? 'Собери 19 🍒. Матч рядом с желе 🩷 бьёт слой; внутри могут быть скрытые бомбы!'
                                                            : (i === 13
                                                                ? 'Собери 26 🍒. Под желе — ковёр скрытых 💣: одна детонация → цепная реакция!'
                                                                : (i === 14
                                                                    ? 'Собери 32 🍒. Желе + цепь 💣 — ракеты и матчи у границы запускают каскад!'
                                                                    : (i === 15
                                                                        ? 'Застели 58 🌿. Песочные часы: пробей 🔗 в талии, кати газон снизу вверх. ✈️ и 🧤 в пре-слотах.'
                                                                        : (i === 16
                                                                                ? 'Застели 67 🌿 и собери 25 🧪. Н-сетка: радуга + ракеты в центре — запусти цепную реакцию!'
                                                                                : (i === 17
                                                                                    ? 'Застели 51 🌿. Компактное поле 8×7, газон стартует внизу — раскатывай вверх.'
                                                                                    : (i === 18
                                                                                        ? 'Собери 22 🍪. Порталы снизу телепортируют наверх — пробивай печеньки с боков!'
                                                                                        : (i === 19
                                                                                            ? 'Застели 71 🌿. Песочные часы: 🔗 на талии блокируют — пробей и кати газон снизу вверх!'
                                                                                            : (i === 20
                                                                                                ? 'Собери 16 🍎 с блюд и застели всё поле 🌿. Гантель: блюда сверху и снизу.'
                                                                                                : null)))))))))))))))))))),
            tutorial: (i >= 1 && i <= 9 && i !== 7) || i === 12 || i === 15,
            completed: false,
            bestScore: 0,
            stars: 0
        };

        if (i === 6) {
            // L6: форма поля ТОЛЬКО из scroll34x9 / scroll34x9_carpet (ТЗ) — не править shape
            level.layout = cloneLayout('scroll34x9');
            level.carpetLayout = JSON.parse(JSON.stringify(LAYOUTS.scroll34x9_carpet));
            level.chipLayout = JSON.parse(JSON.stringify(LAYOUTS.scroll34x9_chips));
            // heartsGoal на превью = сколько ПУСТЫХ клеток (playable − стартовый ковёр).
            // В матче beginMatch всё равно ставит GOAL = playable; HUD показывает remaining.
            {
                let play = 0, seed = 0;
                for (let r = 0; r < level.layout.length; r++) {
                    for (let c = 0; c < level.layout[r].length; c++) {
                        if (!level.layout[r][c]) continue;
                        play++;
                        if (level.carpetLayout[r] && level.carpetLayout[r][c]) seed++;
                    }
                }
                level.heartsGoal = Math.max(1, play - seed);
            }
            level.moves = 23;
            level.targetType = 'carpet';
            level.difficulty = 'easy';
            level.colorCount = 5;
            level.scrollField = true;
            level.viewCols = 9;
            level.phaseRanges = [[0, 11], [12, 23], [24, 33]];
            level.tip = 'Застели всё поле 🌿. Перекат вправо: 3 фазы. Матч на ковре расширяет газон!';
            level.tutorial = true;
        } else if (zones) {
            level.zones = zones;
        } else if (!guide && i >= 12 && (i - 12) % 15 === 0) {
            // Многочастные уровни: 12, 27, 42, ...
            level.zones = [
                buildExtraZone(i, i % 2 === 0 ? "cross" : "centerHole", "heart", rng)
            ];
        }

        // Финальная гигиена слоёв: ничего не висит на дырках
        [level.iceLayout, level.carpetLayout, level.chainLayout, level.jellyLayout,
         level.jellyBombLayout, level.jellyCherryLayout, level.wallH, level.wallV]
            .forEach(g => trimLayerToLayout(g, level.layout));
        (level.zones || []).forEach(z => {
            [z.iceLayout, z.carpetLayout, z.chainLayout, z.jellyLayout,
             z.jellyBombLayout, z.jellyCherryLayout, z.wallH, z.wallV]
                .forEach(g => trimLayerToLayout(g, z.layout));
        });

        return level;
    }

    window.HOMESCAPES_GUIDES = HOMESCAPES_GUIDES;
    window.getLevelTip = function(levelId) {
        if (levelId >= CAMPAIGN_START) return getLevel(levelId).tip || null;
        const g = HOMESCAPES_GUIDES[levelId | 0];
        return g && g.tip ? g.tip : null;
    };

    // ------------------------------------------------------------------
    // ПРАВКИ ИЗ РЕДАКТОРА УРОВНЕЙ (папка editor/)
    // Редактор кладёт в localStorage словарь { "5": {…данные уровня…} },
    // и getLevel() отдаёт правку вместо сгенерированного уровня.
    // Ключа нет — игра работает как обычно, ничего не меняется.
    // ------------------------------------------------------------------
    const EDITOR_OVERRIDES_KEY = 'brakonier_level_overrides';
    let _ovRawCache = null;
    let _ovParsedCache = null;
    const _ovLogged = new Set();

    function readEditorOverrides() {
        let raw = null;
        try {
            if (typeof localStorage === 'undefined') return null;
            raw = localStorage.getItem(EDITOR_OVERRIDES_KEY);
        } catch (e) {
            return null; // приватный режим/запрет хранилища — просто нет правок
        }
        if (raw === _ovRawCache) return _ovParsedCache;
        _ovRawCache = raw;
        try {
            _ovParsedCache = raw ? JSON.parse(raw) : null;
        } catch (e) {
            console.warn('levels.js: правки редактора повреждены, игнорирую', e);
            _ovParsedCache = null;
        }
        return _ovParsedCache;
    }

    function getLevel(levelId) {
        const id = Math.max(1, Math.min(TOTAL_LEVELS, levelId | 0));
        const overrides = readEditorOverrides();

        // Правки, сохранённые из Студии в editor/level_edits.js
        const fileEdits = (typeof window !== 'undefined' && window.EDITOR_LEVEL_EDITS) || null;
        if (fileEdits && fileEdits[id]) {
            if (!_ovLogged.has(id)) {
                _ovLogged.add(id);
                console.log('levels.js: уровень ' + id + ' взят из Студии (editor/level_edits.js)');
            }
            return JSON.parse(JSON.stringify(fileEdits[id]));
        }
        if (overrides && overrides[id]) {
            if (!_ovLogged.has(id)) {
                _ovLogged.add(id);
                console.log('levels.js: уровень ' + id + ' взят из редактора уровней');
            }
            // Глубокая копия: match3 мутирует layout по ходу уровня
            return JSON.parse(JSON.stringify(overrides[id]));
        }
        if (!levelCache[id]) {
            levelCache[id] = buildLevel(id);
        }
        // Возвращаем deep clone layout-данных, чтобы match3 мог мутировать layout
        return JSON.parse(JSON.stringify(levelCache[id]));
    }

    // Совместимость: window.LEVELS[levelId - 1]
    const LEVELS = new Proxy([], {
        get(target, prop) {
            if (prop === "length") return TOTAL_LEVELS;
            if (prop === "slice" || prop === "map" || prop === "forEach" || prop === "filter") {
                return Array.prototype[prop].bind(target);
            }
            const idx = typeof prop === "string" && /^\d+$/.test(prop) ? Number(prop) : NaN;
            if (!Number.isNaN(idx)) {
                return getLevel(idx + 1);
            }
            return target[prop];
        },
        has(target, prop) {
            const idx = typeof prop === "string" && /^\d+$/.test(prop) ? Number(prop) : NaN;
            if (!Number.isNaN(idx)) return idx >= 0 && idx < TOTAL_LEVELS;
            return prop in target;
        }
    });

    /** Готовый уровень как его видит игра, БЕЗ учёта правок редактора. */
    function getLevelOriginal(levelId) {
        const id = Math.max(1, Math.min(TOTAL_LEVELS, levelId | 0));
        if (!levelCache[id]) {
            levelCache[id] = buildLevel(id);
        }
        return JSON.parse(JSON.stringify(levelCache[id]));
    }

    window.LEVELS = LEVELS;
    window.getLevel = getLevel;
    window.getLevelOriginal = getLevelOriginal;
    window.TOTAL_LEVELS = TOTAL_LEVELS;
    // Редактор уровней читает этот ключ, чтобы показать список своих правок
    window.EDITOR_OVERRIDES_KEY = EDITOR_OVERRIDES_KEY;

    console.log("levels.js: lazy seeded уровни готовы (до " + TOTAL_LEVELS + ")");
})();
