// ==========================================================================
// match3.js — ПОЛНЫЙ КИНЕМАТОГРАФИЧЕСКИЙ ДВИЖОК ИГРЫ "БРАКОНЬЕР"
// Подробная архитектура с пошаговым комментированием всех процессов
// ==========================================================================

(function() {
    // ----------------------------------------------------------------------
    // РАЗДЕЛ 1: КОНСТАНТЫ И НАСТРОЙКИ СЕТКИ
    // ----------------------------------------------------------------------
    let COLS = 9;  // Ширина игрового поля (столбцов) — динамическая для уровней с разным размером
    let ROWS = 11; // Высота игрового поля (строк) — динамическая для уровней с разным размером
    const APPLES_PER_DISH = 8; // Homescapes Apples L51: 8 yellow apples per platter
    // Версия картинок images/*.webp — бампать при перерисовке арта (иначе браузер отдаёт кэш)
    const IMG_V = '?v=16';

    // ДОБАВЛЕНО: ПРЕДЗАГРУЗКА ГРАФИКИ ФИШЕК И ПРЕПЯТСТВИЙ
    // Раньше картинки подгружались браузером "по требованию" — то есть именно в тот момент,
    // когда конкретный тип фишки первый раз появлялся на поле. На мобильном интернете это
    // ощущалось как "тяжёлые, долго грузящиеся картинки" (пустая/белая клетка на пару кадров,
    // пока грузится PNG). Теперь мы запускаем загрузку ВСЕХ картинок фишек одним пакетом сразу
    // при открытии игры — браузер закачивает и кэширует их параллельно в фоне, и к моменту,
    // когда игрок доходит до первого уровня, картинки уже лежат в кэше и вставляются мгновенно.
    (function preloadTileArtwork() {
        const files = [
            'heart','bullet','garlic','stake','vial','coin','donut',
            'box_1','box_2','box_3',
            'vase_1','vase_2',
            'nut_1','nut_2','nut_3',
            'cookie_1','cookie_2','cookie_3',
            'plaid_1','plaid_2','plaid_3','plaid_4',
            'ringCase_1','ringCase_2','ringCase_3',
            'stone_1','stone_2','stone_3',
            'surpriseBox_1','surpriseBox_2','surpriseBox_3','surpriseBox_4','surpriseBox_5',
            'carpetRoll_6','ribbon','ivy','foam','purpleFoam',
            'ice_1','ice_2','chain_1','chain_2',
            'bomb','plane','rainbow','rocketRow','rocketCol',
            'carpet'
        ];
        files.forEach(name => {
            const img = new Image();
            img.src = name === 'carpet' ? 'images/carpet.png?v=11' : `images/${name}.webp${IMG_V}`;
        });
    })();

    // Базовая база типов обычных игровых элементов (фишек) и их визуальные иконки
    const TYPES = [
        {id:'heart', icon:'🫀'},  // Вампирское Сердце (основная цель сбора)
        {id:'bullet', icon:'🔫'}, // Патрон / Пистолет
        {id:'garlic', icon:'🧄'}, // Чеснок
        {id:'stake', icon:'🗡️'},  // Серебряный клинок / Орудие
        {id:'vial', icon:'🧪'},   // Колба со святой водой
        {id:'coin', icon:'💰'},   // Монета браконьера
        {id:'holy_water', icon:'💧'} // Святая вода (L1 обучение)
    ];

    // Список уникальных идентификаторов специальных бустеров-суперэлементов
    const SPECIALS = ['rocketRow', 'rocketCol', 'bomb', 'plane', 'rainbow'];
    // Разблокировка создания бустеров (Homescapes-уровни обучения)
    const BOOSTER_UNLOCK_LEVEL = {
        rocketRow: 2,
        rocketCol: 2,
        bomb: 2,
        plane: 2,
        rainbow: 5
    };
    function canCreateBooster(type) {
        const need = BOOSTER_UNLOCK_LEVEL[type];
        if (need == null) return true;
        return (currentLevelId | 0) >= need;
    }
// Вспомогательные хелперы вычислений (Стрелочные математические функции)
    const isSpecial = t => SPECIALS.includes(t); // Проверка: является ли элемент спец-бустером
    /** Все возможные цвета в игре (каталог) */
    const ALL_COLOR_IDS = () => TYPES.map(t => t.id);
    /**
     * Палитра текущего уровня: 3 или 4 цвета (реже 5).
     * Как в Homescapes после 2021 — меньше цветов, плотнее матчи.
     */
    let levelColorIds = ALL_COLOR_IDS().slice(0, 4);
    let levelColorCount = 4;

    const NORMAL_COLORS = () => (levelColorIds && levelColorIds.length
        ? levelColorIds.slice()
        : ALL_COLOR_IDS());
    const isNormalColor = t => !!t && ALL_COLOR_IDS().includes(t);
    const randType = () => {
        const pool = NORMAL_COLORS();
        return pool[Math.floor(Math.random() * pool.length)];
    };

    /**
     * Сколько цветов на уровне (3–4 типично, 5 редко, никогда 6).
     * @param {number} levelId
     * @param {string} difficulty
     * @param {function():number} [rng]
     */
    function colorCountForLevel(levelId, difficulty, rng) {
        const r = typeof rng === 'function' ? rng : Math.random;
        const id = levelId | 0;
        const diff = (difficulty || 'normal').toLowerCase();
        // Обучение: 3 цвета
        if (id <= 8) return 3;
        // Ранние уровни: в основном 3, иногда 4
        if (id <= 25) return r() < 0.65 ? 3 : 4;
        // Сложные: чаще 4, иногда 5
        if (diff === 'extreme' || diff === 'challenge') return r() < 0.28 ? 5 : 4;
        if (diff === 'hard') return r() < 0.18 ? 5 : (r() < 0.45 ? 3 : 4);
        // normal / medium: 3 или 4
        return r() < 0.55 ? 3 : 4;
    }

    /**
     * Собирает палитру уровня. Целевой цвет (heart и т.п.) всегда входит, если он «нормальный».
     */
    function setupLevelColorPalette(levelId, difficulty, target, forcedCount) {
        const all = ALL_COLOR_IDS();
        let n = forcedCount != null ? forcedCount : colorCountForLevel(levelId, difficulty);
        n = Math.max(3, Math.min(5, n | 0));

        const pool = [];
        if (target && all.includes(target)) pool.push(target);

        // Монеты и святая вода — не обычные матчевые фишки, в случайную палитру не попадают
        const rest = all.filter(id => !pool.includes(id) && id !== 'coin' && id !== 'holy_water');
        // лёгкий shuffle
        for (let i = rest.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [rest[i], rest[j]] = [rest[j], rest[i]];
        }
        while (pool.length < n && rest.length) {
            pool.push(rest.shift());
        }
        levelColorIds = pool;
        levelColorCount = pool.length;
        return levelColorIds;
    }

    // --------------------------------------------------------------------------
    // «ДОБРЫЙ» ГЕНЕРАТОР: чаще достраивает 4+ / 2×2 / L — чтобы чаще падали бустеры
    // (ракеты, самолётики, бомбы, радуга). Стартовое поле по-прежнему без готовых троек.
    // --------------------------------------------------------------------------
    const SPAWN_ASSIST = {
        pairToTriple: 0.0,    // XX_ → XXX — не помогаем, игрок сам ищет
        tripleToQuad: 0.0,    // XXX_ → XXXX — только от игрока
        quadToPenta: 0.0,     // XXXX_ → XXXXX — только от игрока
        squareFill: 0.0,      // добить 2×2 — нет
        elbowBomb: 0.0,       // угол L/T — нет
        goalColor: 0.0,       // целевой цвет — не подкидываем
        reduceColors: 0.0     // не вмешиваемся
    };

    function pickWeighted(weightMap) {
        let sum = 0;
        const entries = [];
        Object.keys(weightMap).forEach(k => {
            const w = weightMap[k];
            if (w > 0) { entries.push([k, w]); sum += w; }
        });
        if (sum <= 0 || !entries.length) return randType();
        let r = Math.random() * sum;
        for (let i = 0; i < entries.length; i++) {
            r -= entries[i][1];
            if (r <= 0) return entries[i][0];
        }
        return entries[entries.length - 1][0];
    }

    /** Сколько одинаковых нормальных фишек подряд в направлении (dr,dc) начиная с соседа */
    function runLengthFrom(r, c, dr, dc) {
        const t0 = getType(r + dr, c + dc);
        if (!isNormalColor(t0)) return { type: null, len: 0 };
        let len = 0;
        let rr = r + dr, cc = c + dc;
        while (rr >= 0 && rr < ROWS && cc >= 0 && cc < COLS) {
            if (getType(rr, cc) !== t0) break;
            // пустые клетки layout не считаем
            if (levelLayout[rr] && levelLayout[rr][cc] === 0) break;
            len++;
            rr += dr; cc += dc;
        }
        return { type: t0, len: len };
    }

    /**
     * Умный спавн в клетку (r,c): смотрит соседей и чаще подкладывает цвет
     * под ракету (4), радугу (5), самолёт (2×2) и каскады.
     */
    function smartSpawnType(r, c) {
        // Только цвета текущего уровня (3–5)
        const colors = NORMAL_COLORS();
        const weights = {};
        colors.forEach(col => { weights[col] = 1; });

        // На 5-цветных чуть приглушаем самый редкий в палитре — поле плотнее
        if (Math.random() < SPAWN_ASSIST.reduceColors && colors.length >= 5) {
            weights[colors[colors.length - 1]] *= 0.4;
        }

        // Цель уровня (сердца и т.п.)
        // Во время туториала НЕ бустим — иначе после ракеты из ниоткуда
        // появляется фишка цели (fanтомный heart/stake).
        if (isNormalColor(targetType) && (!tutorialState || tutorialState.phase === 'free')) {
            const remaining = Math.max(0, GOAL_HEARTS - hearts);
            const movesLeft = Math.max(1, moves);
            const pace = remaining / movesLeft;
            weights[targetType] += 1.2 + Math.min(2.5, pace * 1.4);
            if (Math.random() < SPAWN_ASSIST.goalColor + Math.min(0.2, pace * 0.08)) {
                return targetType;
            }
        }

        // Горизонтальные серии слева / справа
        const left = runLengthFrom(r, c, 0, -1);
        const right = runLengthFrom(r, c, 0, 1);
        const up = runLengthFrom(r, c, -1, 0);
        const down = runLengthFrom(r, c, 1, 0);

        function boostRun(side, chanceTriple, chanceQuad, chancePenta) {
            if (!side.type) return;
            if (side.len >= 4 && Math.random() < chancePenta) {
                // добить до 5+ → радуга
                weights[side.type] += 14;
            } else if (side.len === 3 && Math.random() < chanceQuad) {
                // добить до 4 → ракета
                weights[side.type] += 12;
            } else if (side.len === 2 && Math.random() < chanceTriple) {
                weights[side.type] += 8;
            } else if (side.len === 1) {
                weights[side.type] += 2.2;
            }
        }

        boostRun(left, SPAWN_ASSIST.pairToTriple, SPAWN_ASSIST.tripleToQuad, SPAWN_ASSIST.quadToPenta);
        boostRun(right, SPAWN_ASSIST.pairToTriple * 0.9, SPAWN_ASSIST.tripleToQuad * 0.9, SPAWN_ASSIST.quadToPenta * 0.9);
        boostRun(down, SPAWN_ASSIST.pairToTriple, SPAWN_ASSIST.tripleToQuad, SPAWN_ASSIST.quadToPenta);
        boostRun(up, SPAWN_ASSIST.pairToTriple * 0.7, SPAWN_ASSIST.tripleToQuad * 0.7, SPAWN_ASSIST.quadToPenta * 0.7);

        // Склейка left+right через эту клетку (X _ X или XX _ X)
        if (left.type && left.type === right.type) {
            const total = left.len + right.len + 1;
            if (total >= 5) weights[left.type] += 16;
            else if (total === 4) weights[left.type] += 13;
            else if (total === 3) weights[left.type] += 9;
        }
        if (up.type && up.type === down.type) {
            const total = up.len + down.len + 1;
            if (total >= 5) weights[up.type] += 16;
            else if (total === 4) weights[up.type] += 13;
            else if (total === 3) weights[up.type] += 9;
        }

        // 2×2 самолётик: если 3 угла квадрата одного цвета — добить 4-й
        const squareOffsets = [
            [[0, 1], [1, 0], [1, 1]],           // мы в NW
            [[0, -1], [1, 0], [1, -1]],         // NE
            [[0, 1], [-1, 0], [-1, 1]],         // SW
            [[0, -1], [-1, 0], [-1, -1]]        // SE
        ];
        squareOffsets.forEach(offs => {
            const types = offs.map(([dr, dc]) => getType(r + dr, c + dc));
            if (types.every(isNormalColor) && types[0] === types[1] && types[1] === types[2]) {
                if (Math.random() < SPAWN_ASSIST.squareFill) {
                    weights[types[0]] += 15;
                } else {
                    weights[types[0]] += 6;
                }
            }
            // 2 из 3 — мягкий намёк
            const normals = types.filter(isNormalColor);
            if (normals.length === 2 && normals[0] === normals[1]) {
                weights[normals[0]] += 3.5;
            }
        });

        // L-угол (бомба): две перпендикулярные «палочки»
        if (left.len >= 2 && down.len >= 2 && left.type === down.type) {
            if (Math.random() < SPAWN_ASSIST.elbowBomb) weights[left.type] += 11;
            else weights[left.type] += 4;
        }
        if (right.len >= 2 && down.len >= 2 && right.type === down.type) {
            if (Math.random() < SPAWN_ASSIST.elbowBomb) weights[right.type] += 11;
        }
        if (left.len >= 2 && up.len >= 2 && left.type === up.type) {
            weights[left.type] += 5;
        }

        // Глобальный «бустерный» уклон: чаще цвета, которых уже много на поле
        const counts = {};
        colors.forEach(col => { counts[col] = 0; });
        for (let rr = 0; rr < ROWS; rr++) {
            for (let cc = 0; cc < COLS; cc++) {
                const t = getType(rr, cc);
                if (isNormalColor(t)) counts[t]++;
            }
        }
        // Балансировка вместо обратной связи: редкие цвета чуть вероятнее,
        // иначе «популярные ещё популярнее» раскручивает бесконечный каскад.
        const maxCount = Math.max(1, ...colors.map(col => counts[col] || 0));
        colors.forEach(col => {
            weights[col] += ((maxCount - (counts[col] || 0)) / maxCount) * 0.6;
        });

        return pickWeighted(weights);
    }

    // Совместимость: старые вызовы без координат
    function weightedRandType() {
        return smartSpawnType(0, Math.floor(Math.random() * COLS));
    }
    const key = (r, c) => r + ',' + c; // Конвертация координат строки и столбца в строковый ключ словаря "row,col"
    // Паутина: матчить можно, свайп нельзя, падает с фишкой (wiki)
    const getType = (r, c) => {
        const t = grid[r] && grid[r][c];
        if (!t || t._dead) return null;
        return t.type;
    };
    // Временные задержки (в миллисекундах) для плавной синхронизации анимаций.
    // Держим «живой» ритм Homescapes, но без вязкого простоя между звеньями каскада.
    const SWAP_MS = 220;  // EaseInOut свап
    const SWAP_BACK_MS = 170; // EaseOutBack откат
    const CLEAR_MS = 95;  // уничтожение: scale→0 (раньше 150 — тормозило каждое звено)
    const FALL_MS = 135;  // падение Ease.OutQuad
    const CASCADE_STAGGER_MS = 12; // микро-задержка «звена» каскада
    const HIT_STOP_MS = 24; // микро-пауза взрыва
    // Футляр: на ring-уровне ровно GOAL колец среди футляров (не рандом 55%).
    // RING_CASE_EMPTY_EXTRA — сколько пустых сверху для «напряжения».
    const RING_CASE_EMPTY_EXTRA = 4;
    const RING_REVEAL_MS = 900; // сколько держать открытый art (empty/ring)

    // Цвета фишек для VFX
    const TILE_VFX_COLORS = {
        heart: '#ff2e93', bullet: '#2ecc71', garlic: '#f1c40f',
        stake: '#3498db', vial: '#9b59b6', coin: '#f39c12',
        holy_water: '#00bfff',
        box: '#c48a4a', donut: '#e8a0c0', plane: '#9fd3ff',
        bomb: '#ff9f43', rainbow: '#ff6b9d', rocketRow: '#74b9ff',
        rocketCol: '#74b9ff'
    };
    const pendingLandTiles = new Set();
    /** Длительность последней cascade-анимации (для wait после gravity) */
    let lastCascadeAnimMs = 0;
    let cascadePlaying = false;
// Гравитация (ТЗ CellOverlay): цепи держат; лёд/паутина падают вместе с фишкой.
    // Свайп игрока — отдельно (isPlayerMovable).
    function isMovable(tile) {
        if (!tile) return false;
        // Бустер в процессе цепной активации — не падает, ждёт свой FX
        if (tile._firing || tile._activating || (campaignLevel && tile.frozen)) return false;
        if (window.Match3Elements) return window.Match3Elements.canGravityMoveTile(tile);
        if (tile.chained) return false;
        const staticObstacles = [
            'box', 'vase', 'carpetRoll', 'cookie', 'surpriseBox',
            'nut', 'purpleFoam', 'ringCase', 'ribbon', 'stone', 'plaid', 'ivy', 'foam', 'fuse', 'grate'
        ];
        if (staticObstacles.includes(tile.type)) return false;
        return true;
    }
    /** Свайп/тап: цепи, лёд, паутина, статик-блокеры — нельзя */
    function isPlayerMovable(tile) {
        if (!tile) return false;
        if (window.Match3Elements) return window.Match3Elements.canPlayerMoveTile(tile);
        if (tile.frozen || tile.chained || tile.webbed) return false;
        return isMovable(tile) && !tile.frozen;
    }
    // ----------------------------------------------------------------------
    // РАЗДЕЛ 2: ДИНАМИЧЕСКИЕ ПЕРЕМЕННЫЕ СОСТОЯНИЯ ТЕКУЩЕЙ ИГРЫ
    // ----------------------------------------------------------------------
    let currentLevelId = 1;      // Номер текущего запущенного уровня
    let GOAL_HEARTS = 12;         // Цель сбора (количество нужных элементов для победы)
    let START_MOVES = 20;         // Стартовое количество ходов, выданное на уровень
    let levelDifficulty = "normal"; // Сложность уровня (normal, medium, hard, extreme)
    /** Сколько «ходов игрока» сделано в текущей попытке (свайп/бустер) */
    let levelMovesMade = 0;
    /** true, пока игрок на поле и попытка не закрыта (win/lose/exit) */
    let levelAttemptActive = false;
    let levelLayout = [];         // Двумерная карта проходимости поля (0 - дыра, 1 - плитка, 2 - ящик)
    /** Заданная раскладка стартовых фишек: индексы палитры (0..N) или -1 = пусто */
    let startChipsData = null;
    let campaignLevel = null;
    const REGIONAL_OBSTACLES = { fuse: 30, grate: 31 };
    const EXTRA_CAMPAIGN_GOALS = { fuse: '🔌', grate: '🔩', jelly: '🟦', cache: '🔶', bombs: '💣', rockets: '🚀', planes: '✈️', combos: '💥' };
    let campaignBoostersMade = { rockets: 0, planes: 0, bombs: 0, combos: 0 };
    let fieldCaches = [];
    let cachesOpened = 0;
    let phonesAnswered = 0;
    let serviceMoves = 0;
    let lastServiceUpdate = 0;
    let oilClearedOnMove = false;
    let startingOil = 0;
    let equipmentCleared = { fuse: 0, grate: 0 };
    let startingJellyCells = 0;

    let targetType = "heart";     // Тип цели текущего уровня (heart, box, ice, dual…)
    /** dualGoals: [{type, need, got, label}] — две цветовые цели (L2/L3) */
    let dualGoals = null;
    let carpetGrid = [];          // FieldLayer: газон (true/false)
    /** Накопленный газон с прошлых секций (multi-zone carpet) */
    let carpetLifetime = 0;
    /** Самолётик «уносит» газон, если взлетел с ковра */
    let planeCarpetCarry = false;
    let oilGrid = [];             // FieldLayer: масло (true/false) — LVL 161+
    let ceramicGrid = [];         // StaticBlocker stages 0|1|2 — LVL 1356+
    let iceGrid = [];             // CellOverlay: лёд (0/1)
    let chainGrid = [];           // CellOverlay: цепи (0/1)
    let chainBlockGrid = [];      // Клетки под цепями: igraebelны, но пусты (барьер для гравитации)
    let hazardDamagedThisTurn = false; // DynamicHazard: если трогали пену/масло/плющ — не растут
    let clearWaveToken = 0;            // анти-мультихит блюда за один clear
    let portals = {};             // Словарь связей порталов на поле (ключ: "вход", значение: "выход")

    let grid = [];                // Двумерный массив объектов плиток (основная матрица состояния)
    let selected = null;          // Ссылка на первую выбранную фишку для совершения обмена
    /**
     * Клетка «куда переложили» фишку игрока (после свапа).
     * Бустеры (ракета/бомба/самолёт/радуга) спавнятся сюда, а не в «центр» линии.
     * primary = перетащенная/первая выбранная; secondary = партнёр (fallback).
     * null — каскад/авто-матч без хода игрока.
     */
    let lastSwapFocus = null;
    let hearts = 0;               // Текущее собранное количество целевых элементов игроком
    let moves = 20;               // Текущее оставшееся количество ходов у игрока
    let boxesBroken = 0;          // Сколько деревянных коробок уничтожено за уровень
    let chainsBroken = 0;
    let iceMelted = 0;            // Сколько блоков льда растоплено за уровень
    let donutsCollected = 0;      // Сколько пончиков доведено до самого низа поля
    let vasesBroken = 0;          // Счетчик разбитых ваз на уровне
    let cookiesBroken = 0;        // ИСПРАВЛЕНО: Счетчик разбитого печенья 🍪
    let applesCollected = 0;      // Яблоки с блюда 🍎
    let cherriesCollected = 0;    // ИСПРАВЛЕНО: Счетчик освобожденных вишен 🍒
    // jellyCherry[r][c]: true = внутри вишня; false = пустое желе (поздние уровни)
    let nutsBroken = 0;           // Разбитые орехи 🌰
    let ringsCollected = 0;       // Собранные кольца из футляров 💍
    let stoneFiguresCreated = 0;  // Собранные каменные фигурки 🗿
    let iviesCleared = 0;         // Срезанные ветки плюща 🥀
    let plaidsCleared = 0;        // Собранные пледы 🛏️

    let jellyGrid = [];           // Слои желе 0..6 (Homescapes Cherries & Jelly)
    let jellyCherry = [];         // true = вишня внутри (цель); false = пустое желе
    /** Скрытые бомбы под желе: 1 = ещё не взорвалась */
    let jellyBombGrid = [];
    // Gravitation (L25+): направление падения; flicker на поле
    let gravityDir = 'down';      // 'down' | 'up' | 'left' | 'right'
    // Гравитация по частям поля (L25): [{r0,r1,c0,c1,dir}] — у каждой зоны своё направление
    let gravityZones = [];
    // Walls (L71+): рёбра между клетками — блок свайпа, матчи сквозь них
    // wallH[r][c] = стена между (r,c) и (r+1,c); wallV[r][c] = между (r,c) и (r,c+1)
    let wallH = [];
    let wallV = [];
    // Жалюзи (L401): blindGrid[r][c] = true — клетка закрыта; поднимаются снизу вверх
    let blindGrid = [];
    let blindsCleared = 0;        // сколько клеток жалюзи поднято (для цели)
    /** Подарок кота: очередь типов бустеров, если на старте не хватило клеток */
    let catGiftQueue = [];
    let catGiftPendingCount = 0;  // сколько обещано на этот заход (для UI)
    /**
     * Туториал L1 (Homescapes-style):
     * phase: 'force_swap' | 'speech2' | 'free' | null
     * forced: { r1,c1,r2,c2 } — единственный разрешённый свап
     */
    let tutorialState = null;
    let busy = false;             // Флаг блокировки интерфейса во время анимаций взрывов/падений
    let tileIdCounter = 0;        // Генератор уникальных ID для DOM-элементов плиток
    let ignoreClicksUntil = 0;    // анти-даблтап после свайпа (timestamp)

    // ==========================================================================
    // ЕДИНЫЙ ШЛЮЗ РАЗБОРА ПОЛЯ (общий замок).
    // Раньше каждый источник разбора (свайп, одиночный бустер, комбо, прилёт
    // самолётика, каскад) сам дёргал clearAndContinue() и переключал общий флаг
    // busy. Из-за этого несколько корневых цепочек могли крутить
    // applyGravityAndRefill() одновременно и накладывать гравитации друг на друга
    // — поле "осыпалось" и рассинхронизировалось.
    //
    // Теперь ВСЕ внешние запросы на разбор кладутся в очередь chainQueue, и в
    // каждый момент выполняется ровно одна корневая цепочка (chainActive).
    // Каскады ВНУТРИ цепочки (applyResolutionFull) идут напрямую через
    // runClearChain(), не проходя очередь, — иначе цепочка ждала бы саму себя
    // (дедлок). pendingWork держит замок закрытым, пока в воздухе есть
    // самолётики или отложенные (setTimeout) разборы.
    // ==========================================================================
    let chainActive = false;      // true, пока крутится корневая цепочка разбора
    const chainQueue = [];        // очередь корневых запросов [args...]
    let pendingWork = 0;          // отложенная работа (планы в полёте, задержанные разборы)

    // ДОБАВЛЕНО: поддержка уровней из НЕСКОЛЬКИХ частей поля («зон»).
    // Когда у уровня есть zoneQueue — по достижении локальной цели текущей части
    // поле "перекатывается" (используются готовые CSS-классы #board.scroll-out/scroll-in)
    // на следующую часть. Общий пул ходов один на весь уровень, а панель бустеров
    // внизу экрана не является частью #board, поэтому всегда остаётся на месте.
    let zoneQueue = [];            // Оставшиеся впереди части поля (без учета текущей)
    let currentZoneNumber = 1;     // Номер текущей части поля (1, 2, ...)
    let totalZonesForLevel = 1;    // Сколько всего частей в этом уровне

    // Бустеры и комбо
    let activeBooster = null;     // Имя выбранного активного инструмента (glove, hammer и т.д.)
    let activePlanesCount = 0;    // Счетчик летящих в данный момент самолетиков
    let doublePlanesActive = false; // Флаг удвоения самолетиков (активируется пре-бустером)

    // Выбранные бустеры перед началом раунда (на пре-экране)
    let selectedPreBoosters = {
        rainbow: false,       // Старт с радужным шаром
        combo: false,         // Старт с бомбой и ракетой
        doublePlanes: false   // Удвоение всех самолетиков во время игры
    };

    let hintTimeout = null;       // Таймер ожидания для показа автоматической подсказки
    let dragStartX = 0, dragStartY = 0; // Координаты начала свайпа пальцем/мышкой
    let dragActiveTile = null;    // Ссылка на фишку, которую игрок начал тянуть пальцем

    // Ссылки на DOM-элементы интерфейса
    const boardEl = document.getElementById('board');
    const m3GoalText = document.getElementById('m3GoalText');
    const m3GoalIcon = document.getElementById('m3GoalIcon');
    const m3MovesText = document.getElementById('m3MovesText');
    const toastEl = document.getElementById('toast');

    // Кнопки панели активных внутриигровых инструментов
    const btnHammer = document.getElementById('btnHammer');
    const btnGlove = document.getElementById('btnGlove');
    const btnBroom = document.getElementById('btnBroom');
    const btnWeight = document.getElementById('btnWeight');
    const btnFan = document.getElementById('btnFan');

    const overlayResults = document.getElementById('overlayResults');
    const resultsTitle = document.getElementById('resultsTitle');
    const resultsText = document.getElementById('resultsText');
    const overlayPreLevel = document.getElementById('overlayPreLevel');
    const btnResultsClose = document.getElementById('btnResultsClose');
    const btnStartMatch3 = document.getElementById('btnStartMatch3');
    const btnCancelPreLevel = document.getElementById('btnCancelPreLevel');

    // ----------------------------------------------------------------------
    // РАЗДЕЛ 3: ЭКРАН РЕЗУЛЬТАТОВ (ВЫИГРЫШ / ПРОИГРЫШ)
    // ----------------------------------------------------------------------
    let pendingResultIsWin = null; // Флаг, хранящий статус завершения раунда

    // Отображение оверлея победы/поражения
    const showOverlay = function(title, text, isWin) {
        pendingResultIsWin = !!isWin;
        try { if (window.BPTrack) window.BPTrack.end(isWin ? 'win' : 'lose', { movesLeft: moves }); } catch (e) { /* ignore */ }
        if (resultsTitle) resultsTitle.textContent = title;
        if (resultsText) {
            // Поддержка HTML для красивого блока наград
            if (typeof text === 'string' && text.includes('<')) {
                resultsText.innerHTML = text;
            } else {
                resultsText.textContent = text;
                // Преобразуем эмодзи в картинки
                if (resultsText.textContent) {
                    const html = emojisToImages(resultsText.textContent);
                    if (html !== resultsText.textContent) resultsText.innerHTML = html;
                }
            }
        }
        if (overlayResults) {
            overlayResults.classList.remove('hidden');
            overlayResults.classList.toggle('overlay-win', !!isWin);
            overlayResults.classList.toggle('overlay-lose', !isWin);
        }
        // Поле должно оставаться заблокированным, пока игрок не закроет результат
        busy = true;
        chainActive = false;
        chainQueue.length = 0;
        pendingWork = 0;
        dragActiveTile = null;
        selected = null;
    };

    // ---------- Victory Transition: SFX (Web Audio, без файлов) ----------
    let _audioCtx = null;
    function getSfxCtx() {
        try {
            if (!_audioCtx) _audioCtx = new (window.AudioContext || window.webkitAudioContext)();
            if (_audioCtx.state === 'suspended') _audioCtx.resume();
            return _audioCtx;
        } catch (e) { return null; }
    }
    function playSfx(kind) {
        // Настройка «Звук» в главном меню
        if (window.SFX_MUTED) return;
        const ctx = getSfxCtx();
        if (!ctx) return;
        const t0 = ctx.currentTime;
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.connect(g); g.connect(ctx.destination);
        if (kind === 'coin') {
            o.type = 'triangle';
            o.frequency.setValueAtTime(880, t0);
            o.frequency.exponentialRampToValueAtTime(1320, t0 + 0.08);
            g.gain.setValueAtTime(0.0001, t0);
            g.gain.exponentialRampToValueAtTime(0.12, t0 + 0.02);
            g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.18);
            o.start(t0); o.stop(t0 + 0.2);
        } else if (kind === 'pop') {
            o.type = 'sine';
            o.frequency.setValueAtTime(420, t0);
            o.frequency.exponentialRampToValueAtTime(180, t0 + 0.1);
            g.gain.setValueAtTime(0.0001, t0);
            g.gain.exponentialRampToValueAtTime(0.1, t0 + 0.01);
            g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.12);
            o.start(t0); o.stop(t0 + 0.13);
        } else if (kind === 'star') {
            o.type = 'sine';
            o.frequency.setValueAtTime(523, t0);
            o.frequency.exponentialRampToValueAtTime(784, t0 + 0.12);
            o.frequency.exponentialRampToValueAtTime(1046, t0 + 0.28);
            g.gain.setValueAtTime(0.0001, t0);
            g.gain.exponentialRampToValueAtTime(0.14, t0 + 0.04);
            g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.45);
            o.start(t0); o.stop(t0 + 0.48);
        } else if (kind === 'win') {
            // короткий фанфарный аккорд
            [523, 659, 784].forEach((f, i) => {
                const o2 = ctx.createOscillator();
                const g2 = ctx.createGain();
                o2.type = 'triangle';
                o2.frequency.value = f;
                o2.connect(g2); g2.connect(ctx.destination);
                const st = t0 + i * 0.07;
                g2.gain.setValueAtTime(0.0001, st);
                g2.gain.exponentialRampToValueAtTime(0.1, st + 0.03);
                g2.gain.exponentialRampToValueAtTime(0.0001, st + 0.35);
                o2.start(st); o2.stop(st + 0.38);
            });
            o.disconnect(); g.disconnect();
            return;
        } else {
            o.disconnect(); g.disconnect();
            return;
        }
    }

    let victorySequenceActive = false;
    /**
     * Победная последовательность живёт дольше уровня: её таймеры нельзя
     * оставлять на новом поле. Токен прогона + реестр таймеров дают честную отмену.
     */
    let victoryRunId = 0;
    const victoryTimers = new Set();
    function vTimeout(fn, ms) {
        const run = victoryRunId;
        const id = setTimeout(() => {
            victoryTimers.delete(id);
            if (run !== victoryRunId) return;
            fn();
        }, ms);
        victoryTimers.add(id);
        return id;
    }
    function cancelVictorySequence() {
        victoryRunId++;
        victoryTimers.forEach((id) => clearTimeout(id));
        victoryTimers.clear();
        victorySequenceActive = false;
        _victorySkipRequested = true;
        hideVictoryFxLayer();
    }
    let _victorySkipRequested = false;
    // Homescapes-style: умеренно (не 1:1 на 15+ ходов) — иначе «слишком много бонусит»
    const VICTORY_MAX_BOOSTERS = 5;

    function waitForBoardIdle(cb, guard) {
        guard = (guard == null) ? 160 : guard;
        if (guard <= 0) { try { cb(); } catch (e) {} return; }
        const idle = !chainActive && chainQueue.length === 0 && pendingWork === 0
            && !gravityRunning && !cascadePlaying;
        if (idle) {
            // двойная проверка — не ловим «дыру» между setTimeout clear и chainActive
            setTimeout(() => {
                const idle2 = !chainActive && chainQueue.length === 0 && pendingWork === 0
                    && !gravityRunning && !cascadePlaying;
                if (idle2) {
                    try { cb(); } catch (e) { console.error(e); }
                } else {
                    waitForBoardIdle(cb, guard - 1);
                }
            }, 40);
            return;
        }
        setTimeout(() => waitForBoardIdle(cb, guard - 1), 40);
    }

    function pickVictoryBoosterType(index, total) {
        // В основном ракеты/бомбы — без россыпи радуг/самолётов
        const roll = Math.random();
        if (total >= 4 && index === 0 && roll < 0.2) return 'bomb';
        if (roll < 0.42) return 'rocketRow';
        if (roll < 0.84) return 'rocketCol';
        if (roll < 0.95) return 'bomb';
        return 'plane';
    }

    function collectVictoryReplaceCells() {
        const cells = [];
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                if (!isPlayableCell(r, c)) continue;
                const t = grid[r] && grid[r][c];
                if (!t || t._dead) continue;
                // Только обычные цветные фишки (не препятствия/бустеры)
                if (!isNormalColor(t.type)) continue;
                if (!isMovable(t)) continue;
                cells.push({ r, c });
            }
        }
        for (let i = cells.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [cells[i], cells[j]] = [cells[j], cells[i]];
        }
        return cells;
    }

    function collectSpecialsOnBoard() {
        const list = [];
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                const t = grid[r] && grid[r][c];
                if (t && !t._dead && isSpecial(t.type) && grid[r][c] === t) list.push(t);
            }
        }
        return list;
    }

    /** Сколько бустеров из оставшихся ходов (не 1:1 при большом остатке) */
    function victoryBoosterCountFromMoves(remaining) {
        remaining = Math.max(0, remaining | 0);
        if (remaining <= 0) return 0;
        // 1–2 → 1; 3–4 → 2; 5–7 → 3; 8–11 → 4; 12+ → 5
        if (remaining <= 2) return 1;
        if (remaining <= 4) return 2;
        if (remaining <= 7) return 3;
        if (remaining <= 11) return 4;
        return VICTORY_MAX_BOOSTERS;
    }

    /** Превращаем оставшиеся ходы в бустеры на поле */
    function convertRemainingMovesToBoosters(count, done) {
        const run = victoryRunId;
        count = Math.min(VICTORY_MAX_BOOSTERS, Math.max(0, count | 0));
        const savedMoves = moves;
        moves = 0;
        updateMatch3HUD();
        let _done = false;
        const safeDone = () => { if (!_done) { _done = true; done(); } };

        if (count === 0) {
            safeDone();
            return;
        }

        pulseToast(`✨ ${savedMoves} ходов → ${count} бустер${count === 1 ? '' : (count < 5 ? 'а' : 'ов')}!`);
        playSfx('win');

        const cells = collectVictoryReplaceCells();
        const plan = [];
        for (let i = 0; i < count && i < cells.length; i++) {
            plan.push({ r: cells[i].r, c: cells[i].c, type: pickVictoryBoosterType(i, count) });
        }
        if (!plan.length) {
            safeDone();
            return;
        }

        plan.forEach((item, idx) => {
            vTimeout(() => {
                if (run !== victoryRunId) return;
                // Skip: убить все оставшиеся спавны мгновенно
                if (_victorySkipRequested) {
                    plan.forEach(p2 => {
                        if (grid[p2.r] && grid[p2.r][p2.c]) {
                            killTile(grid[p2.r][p2.c], false);
                            grid[p2.r][p2.c] = null;
                        }
                    });
                    moves = 0;
                    updateMatch3HUD();
                    safeDone();
                    return;
                }
                const { r, c, type } = item;
                const cur = grid[r] && grid[r][c];
                if (cur) {
                    killTile(cur, false);
                    grid[r][c] = null;
                }
                const nt = createTile(r, c, type, r);
                grid[r][c] = nt;
                if (nt.el) {
                    nt.el.classList.add('victory-booster-spawn');
                    vTimeout(() => {
                        if (run !== victoryRunId) return;
                        if (nt.el) nt.el.classList.remove('victory-booster-spawn');
                    }, 500);
                }
                playSfx('pop');
                spawnMatchParticles(r, c, type);
                if (idx === plan.length - 1) {
                    vTimeout(safeDone, 320);
                }
            }, idx * 120);
        });
    }

    /**
     * Активация бустера в victory-каскаде.
     * onQueued — когда clear/plane реально поставлены в очередь (не раньше FX-delay).
     */
    function activateVictoryBooster(tile, onQueued) {
        const finish = () => { try { if (onQueued) onQueued(); } catch (e) {} };
        if (!tile || tile._dead || !isSpecial(tile.type)) {
            finish();
            return false;
        }
        // Уже не на клетке
        if (!grid[tile.row] || grid[tile.row][tile.col] !== tile) {
            finish();
            return false;
        }
        if (tile._victoryFiring) {
            finish();
            return false;
        }
        tile._victoryFiring = true;
        tile._firing = true;
        tile._activating = true;

        if (tile.el) {
            tile.el.classList.add('victory-booster-fire');
            setTimeout(() => { if (tile.el) tile.el.classList.remove('victory-booster-fire'); }, 400);
        }
        playSfx('pop');

        if (tile.type === 'plane') {
            startPlaneBoosterAt(tile.row, tile.col, doublePlanesActive ? 2 : 1);
            // plane ставит pendingWork сразу
            finish();
            return true;
        }
        if (tile.type === 'rainbow') {
            const colors = presentColors();
            const color = colors.length ? colors[Math.floor(Math.random() * colors.length)] : null;
            let cells = color ? cellsOfColor(color) : new Set();
            cells.add(key(tile.row, tile.col));
            const targets = [];
            if (color) {
                for (let r = 0; r < ROWS; r++) {
                    for (let c = 0; c < COLS; c++) {
                        if (grid[r][c] && grid[r][c].type === color) targets.push({ r, c });
                    }
                }
            }
            animateRainbowTentacles(tile.row, tile.col, targets, color, tile);
            setTimeout(() => {
                if (!tile._dead && grid[tile.row] && grid[tile.row][tile.col] === tile) {
                    clearAndContinue(cells, [], null, null, false, false, true);
                }
                finish();
            }, RAINBOW_FX_MS + 40);
            return true;
        }
        if (tile.type === 'bomb') {
            animateBombEffect(tile.row, tile.col);
            // footprint в момент взрыва (с цепной реакцией соседних бустеров)
            setTimeout(() => {
                if (tile._dead || !grid[tile.row] || grid[tile.row][tile.col] !== tile) {
                    finish();
                    return;
                }
                const cells = computeActivationFootprint(tile);
                clearAndContinue(cells, [], null, null, false, false, true);
                finish();
            }, BOMB_INFLATE_MS + 40);
            return true;
        }
        if (tile.type === 'rocketRow' || tile.type === 'rocketCol') {
            const forceCarpHit = !!(carpetGrid[tile.row] && carpetGrid[tile.row][tile.col]);
            animateRocketEffect(tile.row, tile.col, tile.type === 'rocketRow', forceCarpHit);
            setTimeout(() => {
                if (tile._dead || !grid[tile.row] || grid[tile.row][tile.col] !== tile) {
                    finish();
                    return;
                }
                const cells = computeActivationFootprint(tile);
                // Ковёр уже при пролёте; forceCarpet — добить остаток (spreadCarpetAt no-op на уже застеленных)
                clearAndContinue(cells, [], null, null, false, forceCarpHit, true);
                finish();
            }, ROCKET_FX_TOTAL_MS);
            return true;
        }
        finish();
        return false;
    }

    /** Во время victory: матчи сносим БЕЗ спавна новых бустеров (4/5 → просто clear) */
    function clearVictoryLeftoverMatches() {
        const result = analyzeMatches();
        const has = result.bombs.length || result.rockets.length ||
            result.rainbows.length || result.squares.length || result.normalCells.size;
        if (!has) return false;

        const scoreSet = new Set();
        const addCells = (arr) => {
            (arr || []).forEach(item => {
                (item.cells || []).forEach(c => {
                    const k = Array.isArray(c) ? key(c[0], c[1]) : c;
                    scoreSet.add(k);
                });
            });
        };
        addCells(result.bombs);
        addCells(result.rockets);
        addCells(result.rainbows);
        addCells(result.squares);
        result.normalCells.forEach(k => scoreSet.add(k));

        // Без specialSpawns — не плодим «новые» бустеры, которые забывают взорвать
        clearAndContinue(scoreSet, [], scoreSet, null, false, false, false);
        return true;
    }

    /**
     * Victory cascade:
     * 1) взорвать ВСЕ бустеры на поле (в т.ч. оставшиеся после каскада)
     * 2) снести матчи без спавна новых бустеров
     * 3) повторять, пока поле не «тихое»
     */
    function activateVictoryBoostersInSequence(done) {
        const run = victoryRunId;
        let steps = 0;
        const MAX_STEPS = 48;

        const step = () => {
            if (run !== victoryRunId) return;
            if (!victorySequenceActive || _victorySkipRequested) {
                // Skip: force-kill all remaining specials
                collectSpecialsOnBoard().forEach(t => {
                    if (grid[t.row] && grid[t.row][t.col] === t) {
                        grid[t.row][t.col] = null;
                        killTile(t, true);
                    }
                });
                done();
                return;
            }
            if (steps++ > MAX_STEPS) {
                // force-kill leftover specials so we don't leave them on board
                collectSpecialsOnBoard().forEach(t => {
                    if (grid[t.row] && grid[t.row][t.col] === t) {
                        grid[t.row][t.col] = null;
                        killTile(t, true);
                    }
                });
                done();
                return;
            }
            waitForBoardIdle(() => {
                if (!victorySequenceActive) {
                    done();
                    return;
                }

                // Сначала бустеры — каждый дожидается постановки в очередь + idle
                const specials = collectSpecialsOnBoard().filter(t => !t._victoryFiring);
                if (specials.length) {
                    specials.sort((a, b) => {
                        const rank = t => ({ bomb: 0, rocketRow: 1, rocketCol: 1, plane: 2, rainbow: 3 }[t.type] ?? 5);
                        return rank(a) - rank(b);
                    });
                    activateVictoryBooster(specials[0], () => {
                        waitForBoardIdle(step);
                    });
                    return;
                }

                // Матчи после усадки — clear без новых бустеров
                try {
                    if (clearVictoryLeftoverMatches()) {
                        waitForBoardIdle(step);
                        return;
                    }
                } catch (e) { /* ignore */ }

                // Ещё остались «в процессе»?
                if (collectSpecialsOnBoard().length) {
                    waitForBoardIdle(step);
                    return;
                }
                done();
            });
        };
        step();
    }

    /** Монеты летят по кривой в левый верх (HUD cash) */
    function flyVictoryCoins(coinAmount, done) {
        const run = victoryRunId;
        if (_victorySkipRequested) { done(); return; }
        const layer = ensureVictoryFxLayer();
        // Летящие монеты летят в слот серебра (₽-слота больше нет)
        const targetEl = document.querySelector('.silver-stat') || document.querySelector('.cash-stat') || document.querySelector('.global-hud');
        const tr = targetEl ? targetEl.getBoundingClientRect() : { left: 24, top: 16, width: 40, height: 28 };
        const endX = tr.left + tr.width * 0.5;
        const endY = tr.top + tr.height * 0.5;

        const boardRect = boardEl ? boardEl.getBoundingClientRect() : { left: window.innerWidth / 2, top: window.innerHeight / 2, width: 200, height: 200 };
        const originX = boardRect.left + boardRect.width * 0.5;
        const originY = boardRect.top + boardRect.height * 0.45;

        const count = Math.min(14, Math.max(5, Math.ceil(coinAmount / 25)));
        let finished = 0;

        for (let i = 0; i < count; i++) {
            const coin = document.createElement('div');
            coin.className = 'victory-fly-coin';
            coin.innerHTML = iconHtml('coin');
            layer.appendChild(coin);

            const scatter = (Math.random() - 0.5) * 90;
            const startX = originX + (Math.random() - 0.5) * 80;
            const startY = originY + (Math.random() - 0.5) * 60;
            // контрольная точка Безье — дуга вверх/вбок
            const midX = (startX + endX) / 2 + scatter;
            const midY = Math.min(startY, endY) - 60 - Math.random() * 80;

            coin.style.left = startX + 'px';
            coin.style.top = startY + 'px';

            const dur = 650 + Math.random() * 280;
            const delay = i * 55;
            const t0 = performance.now() + delay;

            setTimeout(() => playSfx('coin'), delay);

            const anim = (now) => {
                const t = Math.min(1, (now - t0) / dur);
                if (t < 0) {
                    requestAnimationFrame(anim);
                    return;
                }
                // ease-in-out
                const te = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
                const u = 1 - te;
                const x = u * u * startX + 2 * u * te * midX + te * te * endX;
                const y = u * u * startY + 2 * u * te * midY + te * te * endY;
                const s = 1 - te * 0.35;
                coin.style.transform = `translate(-50%, -50%) scale(${s}) rotate(${te * 180}deg)`;
                coin.style.left = x + 'px';
                coin.style.top = y + 'px';
                coin.style.opacity = String(1 - te * 0.15);
                if (te < 1) requestAnimationFrame(anim);
                else {
                    coin.remove();
                    finished++;
                    if (finished >= count) {
                        // лёгкий «пульс» счётчика монет
                        if (targetEl) {
                            targetEl.classList.add('hud-cash-pulse');
                            setTimeout(() => targetEl.classList.remove('hud-cash-pulse'), 400);
                        }
                        if (run === victoryRunId) done();
                    }
                }
            };
            setTimeout(() => requestAnimationFrame(anim), delay);
        }
    }

    function ensureVictoryFxLayer() {
        let layer = document.getElementById('victoryFxLayer');
        if (!layer) {
            layer = document.createElement('div');
            layer.id = 'victoryFxLayer';
            layer.className = 'victory-fx-layer';
            document.body.appendChild(layer);
        }
        layer.innerHTML = '';
        layer.classList.remove('hidden');
        return layer;
    }

    function hideVictoryFxLayer() {
        const layer = document.getElementById('victoryFxLayer');
        if (layer) {
            layer.classList.add('hidden');
            layer.innerHTML = '';
        }
    }

    /** Баннер «Победа!» / «Отлично!» + золотая звезда */
    function showVictoryBanner(rewards, done) {
        if (_victorySkipRequested) { done(); return; }
        const layer = ensureVictoryFxLayer();
        const title = ((rewards.rating != null ? rewards.rating : rewards.stars) >= 3) ? 'Отлично!' : 'Победа!';

        const banner = document.createElement('div');
        banner.className = 'victory-banner';
        banner.innerHTML = `
            <div class="victory-star-wrap">
                <div class="victory-star">⭐</div>
                <div class="victory-star-glow"></div>
            </div>
            <div class="victory-title">${title}</div>
            <div class="victory-sub">${rewards.starLabel || '⭐'} · +1⭐ · +${rewards.coins} г</div>
        `;
        layer.appendChild(banner);

        playSfx('star');
        // золотые искры вокруг звезды
        const wrap = banner.querySelector('.victory-star-wrap');
        for (let i = 0; i < 12; i++) {
            const sp = document.createElement('div');
            sp.className = 'victory-gold-spark';
            const ang = (Math.PI * 2 * i) / 12 + Math.random() * 0.3;
            const dist = 36 + Math.random() * 40;
            sp.style.setProperty('--sx', Math.cos(ang) * dist + 'px');
            sp.style.setProperty('--sy', Math.sin(ang) * dist + 'px');
            sp.style.animationDelay = (i * 30) + 'ms';
            wrap.appendChild(sp);
        }

        requestAnimationFrame(() => banner.classList.add('victory-banner-on'));

        setTimeout(() => {
            banner.classList.add('victory-banner-out');
            setTimeout(() => {
                try { banner.remove(); } catch (e) {}
                done();
            }, 320);
        }, 1100);
    }

    /** Сейф: разовый бонус монет (L13+), UI + начисление */
    function showSafeBonusPopup(amount, then) {
        amount = amount | 0;
        if (amount <= 0 || _victorySkipRequested) {
            if (then) then();
            return;
        }
        let layer = document.getElementById('safeBonusLayer');
        if (!layer) {
            layer = document.createElement('div');
            layer.id = 'safeBonusLayer';
            layer.className = 'safe-bonus-layer';
            document.body.appendChild(layer);
        }
        layer.innerHTML =
            `<div class="safe-bonus-card">` +
            `<div class="safe-bonus-icon">🔐</div>` +
            `<div class="safe-bonus-glow"></div>` +
            `<div class="safe-bonus-title">Сейф!</div>` +
            `<div class="safe-bonus-coins">+${amount}с</div>` +
            `</div>`;
        layer.classList.remove('hidden');
        requestAnimationFrame(() => layer.classList.add('safe-on'));
        setTimeout(() => {
            layer.classList.add('safe-out');
            setTimeout(() => {
                layer.classList.add('hidden');
                layer.classList.remove('safe-on', 'safe-out');
                if (then) then();
            }, 420);
        }, 1600);
    }

    /**
     * Полный Victory Transition:
     * ходы→бустеры → очередь активаций/каскады → летящие монеты → баннер → оверлей наград
     */
    function startVictorySequence() {
        if (victorySequenceActive) return;
        victorySequenceActive = true;
        _victorySkipRequested = false;
        const _run = ++victoryRunId;
        busy = true;
        clearTimeout(hintTimeout);
        selected = null;
        dragActiveTile = null;
        activeBooster = null;
        gloveSelectedTile = null;

        // --- Пропуск по двойному тапу: сразу к посчитанным наградам ---
        const DOUBLE_TAP_MS = 380;
        let _victoryFinalShown = false;
        let _lastVictoryTapAt = 0;
        const _victoryT0 = (window.performance && performance.now) ? performance.now() : Date.now();
        const _victoryTimers = [];
        const _victoryTimeout = (fn, ms) => {
            const id = vTimeout(fn, ms);
            _victoryTimers.push(id);
            return id;
        };
        const _victorySkipHandler = () => {
            if (!victorySequenceActive || _victoryFinalShown) return;
            const now = (window.performance && performance.now) ? performance.now() : Date.now();
            if (now - _lastVictoryTapAt > DOUBLE_TAP_MS) {
                _lastVictoryTapAt = now;
                return;
            }
            _lastVictoryTapAt = 0;
            pulseToast('⏭ Пропуск!');
            showFinalResults();
        };
        // pointerdown ловит и мышь, и палец одним событием — тап не считается дважды
        document.body.addEventListener('pointerdown', _victorySkipHandler, { passive: true });
        const _cleanupSkip = () => {
            document.body.removeEventListener('pointerdown', _victorySkipHandler);
        };
        // Подсказка: награды уже посчитаны, их можно показать сразу
        _victoryTimeout(() => {
            if (!_victoryFinalShown) pulseToast('⏭ Двойной тап по экрану — сразу к награде');
        }, 700);

        const remainingMoves = Math.max(0, moves | 0);
        const rewards = getRewards(levelDifficulty, remainingMoves);
        // L13 сейф: +256 к награде
        const safeBonus = (window.__levelSafeBonus | 0) || 0;
        if (safeBonus > 0) rewards.coins = (rewards.coins | 0) + safeBonus;
        const boosterCount = victoryBoosterCountFromMoves(remainingMoves);

        rewards.coins += window.StoryMods?.matchVictorySilver(rewards, remainingMoves) || 0;
        const catStreak = window.GameState?.finishMatchVictory(currentLevelId, rewards) || 0;

        pulseToast(rewards.challengeFirstTry
            ? '🏅 Испытание с 1-й попытки! ⭐⭐⭐'
            : (catStreak > 0
                ? `🎉 Победа! 🐱 серия ${catStreak}/3`
                : '🎉 Заказ выполнен!'));

        /**
         * Финальный экран с уже посчитанными наградами.
         * Вызывается один раз: либо по концу анимаций, либо сразу по двойному тапу.
         */
        const showFinalResults = () => {
            if (_victoryFinalShown) return;
            if (_run !== victoryRunId) return;
            _victoryFinalShown = true;
            _victorySkipRequested = true;
            _victoryTimers.splice(0).forEach(id => clearTimeout(id));
            hideVictoryFxLayer();
            _cleanupSkip();
            victorySequenceActive = false;
            try {
                const _victoryMs = Math.round(((window.performance && performance.now) ? performance.now() : Date.now()) - _victoryT0);
                console.log('[match3] награды посчитаны и показаны за ' + _victoryMs + ' мс');
            } catch (e) { /* ignore */ }

            // Победа: только «Отлично!» и сколько серебра заработано
            showOverlay(
                'Отлично!',
                `<div class="results-win-block">
                    <div class="results-total">Заработано <b id="resultsEarnedSilver">${rewards.coins}</b> серебра</div>
                </div>`,
                true
            );
        };

        convertRemainingMovesToBoosters(boosterCount, () => {
            if (_victoryFinalShown) return;
            activateVictoryBoostersInSequence(() => {
                if (_victoryFinalShown) return;
                const afterSafe = () => {
                    if (_victoryFinalShown) return;
                    flyVictoryCoins(rewards.coins, () => {
                        if (_victoryFinalShown) return;
                        showVictoryBanner(rewards, showFinalResults);
                    });
                };
                if (safeBonus > 0) showSafeBonusPopup(safeBonus, afterSafe);
                else afterSafe();
            });
        });
    }

    // Закрытие экрана результатов и переход на глобальную карту
    if (btnResultsClose) {
        btnResultsClose.addEventListener('click', () => {
            if (overlayResults) {
                overlayResults.classList.add('hidden');
                overlayResults.classList.remove('overlay-win', 'overlay-lose');
            }
            cancelVictorySequence();
            pendingResultIsWin = null;
            if (window.MapEngine && window.MapEngine.refreshPlayButtons) {
                window.MapEngine.refreshPlayButtons();
            }
            // После боя — обратно в текущую локацию (убежище / улица)
            if (window.showScreen) window.showScreen('screenHideout');
        });
    }

    /**
     * Награды match-3:
     * — starCurrency: всегда +1 ⭐ за пройденный уровень (единственный источник ресурса)
     * — rating 1–3: оценка забега (UI), на испытании с 1-й попытки = 3
     * — coins: база по сложности + бонус ходов
     */
    const getRewards = function(diff, movesCount) {
        let baseCoins = 100;
        if (diff === "medium") baseCoins = 150;
        else if (diff === "hard") baseCoins = 250;
        else if (diff === "extreme") baseCoins = 400;
        else if (diff === "challenge") baseCoins = 300;

        const currentMoves = (movesCount !== undefined) ? movesCount : moves;
        // Оценка забега (не путать с ресурсом ⭐)
        let rating = 1;
        const ratio = START_MOVES > 0 ? currentMoves / START_MOVES : 0;
        if (ratio >= 0.4 || currentMoves >= 8) rating = 3;
        else if (ratio >= 0.15 || currentMoves >= 3) rating = 2;

        let challengeFirstTry = false;
        if (diff === "challenge") {
            const first = window.GameState && window.GameState.isChallengeFirstAttempt
                ? window.GameState.isChallengeFirstAttempt(currentLevelId)
                : true;
            if (first) {
                rating = 3; // особая оценка с 1-й попытки
                challengeFirstTry = true;
                baseCoins += 150;
            }
        }

        // Ресурс звёзд: только match-3, +1 за уровень
        const starCurrency = 1;

        const bonusCoins = currentMoves * 10;
        const ratingBonus = (rating - 1) * 25;
        const challengeBonus = challengeFirstTry ? 150 : 0;
        return {
            stars: starCurrency,       // для addStars
            starCurrency: starCurrency,
            rating: rating,
            coins: baseCoins + bonusCoins + ratingBonus,
            base: baseCoins - (challengeFirstTry ? 150 : 0),
            bonus: bonusCoins + ratingBonus + challengeBonus,
            starLabel: "⭐".repeat(rating),
            challengeFirstTry: challengeFirstTry
        };
    };

    /** Сжечь 1-ю попытку испытания (проигрыш / выход) */
    function burnChallengeIfNeeded(reason) {
        if (levelDifficulty !== 'challenge') return;
        if (!window.GameState || !window.GameState.burnChallengeAttempt) return;
        if (window.GameState.burnChallengeAttempt(currentLevelId)) {
            pulseToast('Испытание: попытка на 3★ использована' + (reason ? ' (' + reason + ')' : ''));
        }
    }

    /** Подарок кота: проигрыш/выход → серия с нуля */
    function resetCatGiftOnFail() {
        if (!window.GameState || !window.GameState.resetCatGiftStreak) return;
        const had = window.GameState.getCatGiftStreak ? window.GameState.getCatGiftStreak() : 0;
        window.GameState.resetCatGiftStreak();
        if (had > 0) pulseToast('🐱 Серия подарка кота сброшена');
    }
// Встряска «камеры» (#board). Сила зависит от бустера.
    /** Лёгкая вибрация телефона (Vibration API, работает только на мобильных) */
    function vibrateDevice(pattern) {
        try {
            if (navigator && typeof navigator.vibrate === 'function') {
                navigator.vibrate(pattern);
            }
        } catch (e) { /* не поддерживается — игнорируем */ }
    }

    // Shake на #boardWrap (не #board): иначе CSS-animation transform сбивает
    // scroll translateX и transition #board → поле «коробит» при залпе.
    let _shakeTimer = null;
    let _lastShakeAt = 0;
    const SHAKE_MIN_GAP_MS = 100;
    function triggerBoardShake(intensityClass = 'shake-mild') {
        const el = document.getElementById('boardWrap') || boardEl;
        if (!el) return;
        const now = performance.now();
        // При залпе ✈️✈️✈️ не дёргаем камеру каждый хит — иначе резиновое «коробление»
        if (now - _lastShakeAt < SHAKE_MIN_GAP_MS && intensityClass === 'shake-mild') {
            return;
        }
        _lastShakeAt = now;
        const classes = ['shake-mild', 'shake-intense', 'shake-bomb', 'shake-rocket', 'shake-rainbow'];
        el.classList.remove(...classes);
        void el.offsetWidth; // reflow → перезапуск keyframes
        el.classList.add(intensityClass);
        const dur = intensityClass === 'shake-rainbow' ? 220
            : (intensityClass === 'shake-bomb' || intensityClass === 'shake-intense') ? 170
            : 160;
        // Вибрация телефона: лёгкая для обычных разрушений, заметнее для бустеров
        if (intensityClass === 'shake-bomb' || intensityClass === 'shake-rocket' || intensityClass === 'shake-rainbow') {
            vibrateDevice([22, 30, 22]);
        } else if (intensityClass === 'shake-intense') {
            vibrateDevice([30, 20, 30]);
        } else {
            vibrateDevice([14]);
        }
        if (_shakeTimer) clearTimeout(_shakeTimer);
        _shakeTimer = setTimeout(() => {
            el.classList.remove(...classes);
            _shakeTimer = null;
        }, dur);
    }

    /** Hit-stop: микро-пауза «тяжести» перед screen-shake */
    function hitStop(ms = HIT_STOP_MS) {
        if (!boardEl) return;
        boardEl.classList.add('m3-hit-stop');
        setTimeout(() => {
            if (boardEl) boardEl.classList.remove('m3-hit-stop');
        }, ms);
    }

    function setBoardMoveMode(mode) {
        if (!boardEl) return;
        boardEl.classList.remove('board-mode-swap', 'board-mode-swapback', 'board-mode-cascade');
        if (mode) boardEl.classList.add(mode);
    }
    function cellCenterPx(r, c) {
        if (!boardEl) return { x: 0, y: 0, cw: 40, ch: 40 };
        const cw = boardEl.offsetWidth / COLS;
        const ch = boardEl.offsetHeight / ROWS;
        return { x: (c + 0.5) * cw, y: (r + 0.5) * ch, cw, ch };
    }

    function vfxColor(type) {
        return TILE_VFX_COLORS[type] || '#ffffff';
    }

    /**
     * VFX уничтожения: радиальная вспышка (scale→2 / 0.1s) + 4–6 осколков
     * с начальной скоростью и гравитацией вниз + fade.
     */
    function spawnMatchParticles(r, c, type) {
        if (!boardEl) return;
        const { x: startX, y: startY } = cellCenterPx(r, c);
        const pColor = vfxColor(type);
        const count = 4 + Math.floor(Math.random() * 3); // 4–6

        // Радиальная вспышка (glow)
        const flash = document.createElement('div');
        flash.className = 'm3-vfx-flash';
        flash.style.left = startX + 'px';
        flash.style.top = startY + 'px';
        flash.style.background =
            `radial-gradient(circle, #ffffff 0%, ${pColor}cc 28%, ${pColor}44 55%, transparent 72%)`;
        boardEl.appendChild(flash);
        requestAnimationFrame(() => flash.classList.add('m3-vfx-flash-on'));
        setTimeout(() => {
            if (flash.parentNode) {
                flash.style.opacity = '0';
                flash.style.transform = 'translate(-50%, -50%) scale(2.15)';
            }
        }, 70);
        setTimeout(() => { try { flash.remove(); } catch (e) {} }, 160);

        for (let i = 0; i < count; i++) {
            const spark = document.createElement('div');
            spark.className = 'm3-spark';
            spark.style.backgroundColor = pColor;
            spark.style.boxShadow = `0 0 6px ${pColor}`;
            spark.style.left = startX + 'px';
            spark.style.top = startY + 'px';
            // вариация формы «осколка»
            const w = 5 + Math.random() * 6;
            const h = 4 + Math.random() * 5;
            spark.style.width = w + 'px';
            spark.style.height = h + 'px';
            spark.style.marginLeft = (-w / 2) + 'px';
            spark.style.marginTop = (-h / 2) + 'px';
            boardEl.appendChild(spark);

            const angle = (Math.PI * 2 / count) * i + (Math.random() * 0.55 - 0.28);
            const force = 30 + Math.random() * 40;
            const dx = Math.cos(angle) * force;
            const dy0 = Math.sin(angle) * force - 12; // чуть вверх
            const grav = 28 + Math.random() * 22; // гравитация вниз

            requestAnimationFrame(() => {
                spark.style.transition =
                    'transform 0.48s cubic-bezier(0.2, 0.55, 0.35, 1), opacity 0.48s ease-out';
                spark.style.transform =
                    `translate(${dx}px, ${dy0 + grav}px) scale(0.15) rotate(${Math.random() * 220 - 110}deg)`;
                spark.style.opacity = '0';
            });
            setTimeout(() => { try { spark.remove(); } catch (e) {} }, 520);
        }
    }

    /** 5 шариков — выпадают из схлопнувшейся фишки (position: fixed на body) */
    function spawnCollapseBalls(r, c, type) {
        if (!boardEl) return;
        // Глубокий каскад: шарики-косметика не должны забивать DOM и main thread
        // (на 26/33 в поле накапливалось 150+ живых таймеров за один разбор).
        if (chainQueue.length > 3) return;
        if (document.querySelectorAll('.m3-collapse-ball').length > 60) return;
        const { x: sx, y: sy } = cellCenterPx(r, c);
        const boardRect = boardEl.getBoundingClientRect();
        const absX = boardRect.left + sx;
        const absY = boardRect.top + sy;
        const pColor = vfxColor(type);

        for (let i = 0; i < 5; i++) {
            const ball = document.createElement('div');
            ball.className = 'm3-collapse-ball';
            const sz = 6 + Math.random() * 4;
            ball.style.width = sz + 'px';
            ball.style.height = sz + 'px';
            ball.style.backgroundColor = pColor;
            ball.style.boxShadow = `0 0 4px ${pColor}`;
            ball.style.left = absX + 'px';
            ball.style.top = absY + 'px';
            ball.style.marginLeft = (-sz / 2) + 'px';
            ball.style.marginTop = (-sz / 2) + 'px';
            document.body.appendChild(ball);

            // Разлёт в разные стороны + гравитация
            const angle = (Math.PI * 2 / 5) * i + (Math.random() - 0.5) * 0.6;
            const force = 18 + Math.random() * 28;
            const dx = Math.cos(angle) * force;
            const dy0 = Math.sin(angle) * force - 6;
            const grav = 25 + Math.random() * 20;

            requestAnimationFrame(() => {
                ball.style.transition =
                    `transform ${0.45 + Math.random() * 0.2}s cubic-bezier(0.2,0.6,0.3,1), opacity ${0.3 + Math.random() * 0.15}s ease-out`;
                ball.style.transform =
                    `translate(${dx}px, ${dy0 + grav}px) scale(${0.3 + Math.random() * 0.4})`;
                ball.style.opacity = '0';
            });
            setTimeout(() => { try { ball.remove(); } catch (e) {} }, 750);
        }
    }

    /** Щепки/пыль коробки */
    function spawnBoxDebris(r, c, fullBreak) {
        if (!boardEl) return;
        const { x, y } = cellCenterPx(r, c);
        const n = fullBreak ? 8 : 4;
        for (let i = 0; i < n; i++) {
            const chip = document.createElement('div');
            chip.className = fullBreak ? 'm3-box-chunk' : 'm3-box-chip';
            chip.style.left = x + 'px';
            chip.style.top = y + 'px';
            const ang = (Math.PI * 2 * i) / n + Math.random() * 0.4;
            const dist = (fullBreak ? 36 : 18) + Math.random() * (fullBreak ? 40 : 22);
            const dx = Math.cos(ang) * dist;
            const dy = Math.sin(ang) * dist + (fullBreak ? 28 : 12);
            boardEl.appendChild(chip);
            requestAnimationFrame(() => {
                chip.style.transform =
                    `translate(${dx}px, ${dy}px) rotate(${(Math.random() * 240 - 120)}deg) scale(${fullBreak ? 0.3 : 0})`;
                chip.style.opacity = '0';
            });
            setTimeout(() => { try { chip.remove(); } catch (e) {} }, fullBreak ? 520 : 360);
        }
        // пыль
        for (let i = 0; i < 3; i++) {
            const dust = document.createElement('div');
            dust.className = 'm3-box-dust';
            dust.style.left = x + 'px';
            dust.style.top = y + 'px';
            boardEl.appendChild(dust);
            const dx = (Math.random() - 0.5) * 40;
            const dy = (Math.random() - 0.5) * 24;
            requestAnimationFrame(() => {
                dust.style.transform = `translate(${dx}px, ${dy}px) scale(1.6)`;
                dust.style.opacity = '0';
            });
            setTimeout(() => { try { dust.remove(); } catch (e) {} }, 400);
        }
    }

    /** Звенья цепи разлетаются по параболе */
    function spawnChainBreakVfx(r, c) {
        if (!boardEl) return;
        // --- Фрагменты звеньев (вылетают из центра клетки на board) ---
        const { x, y, cw } = cellCenterPx(r, c);
        const fragmentCount = 7 + Math.floor(Math.random() * 4); // 7-10 кусочков
        for (let i = 0; i < fragmentCount; i++) {
            const frag = document.createElement('div');
            frag.className = 'm3-chain-frag';
            const fw = 6 + Math.random() * 8;
            const fh = 4 + Math.random() * 6;
            frag.style.width = fw + 'px';
            frag.style.height = fh + 'px';
            frag.style.left = x + 'px';
            frag.style.top = y + 'px';
            boardEl.appendChild(frag);
            const angle = (Math.PI * 2 * i / fragmentCount) + (Math.random() - 0.5) * 0.6;
            const dist = cw * (0.35 + Math.random() * 0.45);
            const dx = Math.cos(angle) * dist;
            const dy = Math.sin(angle) * dist;
            const upForce = -12 - Math.random() * 18;
            const rot = (Math.random() - 0.5) * 540;
            frag.style.transition = 'transform 0.15s cubic-bezier(0.15, 0.85, 0.35, 1.1), opacity 0.15s linear';
            requestAnimationFrame(() => {
                frag.style.transform = `translate(${dx * 0.4}px, ${dy * 0.4 + upForce}px) rotate(${rot * 0.3}deg) scale(1.15)`;
            });
            setTimeout(() => {
                frag.style.transition =
                    'transform 0.38s cubic-bezier(0.35, 0, 0.85, 0.35), opacity 0.38s ease-out';
                frag.style.transform =
                    `translate(${dx}px, ${dy + 32 + Math.random() * 18}px) rotate(${rot}deg) scale(0.55)`;
                frag.style.opacity = '0';
            }, 150);
            setTimeout(() => { try { frag.remove(); } catch (e) {} }, 540);
        }
    }

    /** Squash & stretch приземление + волна затухания вверх по столбцу */
    function playLandBounce(tile) {
        if (!tile || tile._dead || !tile.el) return;
        const inner = tile.inner || tile.el.querySelector('.tile-inner');
        if (!inner) return;
        inner.classList.remove('tile-land-bounce', 'tile-neighbor-wobble');
        void inner.offsetWidth;
        inner.classList.add('tile-land-bounce');
        const r = tile.row, c = tile.col;
        // Волна: 4–5 клеток вверх, амплитуда затухает
        for (let ur = r - 1, k = 0; ur >= 0 && k < 5; ur--, k++) {
            if (!isPlayableCell(ur, c)) break;
            const above = grid[ur] && grid[ur][c];
            if (!above || above._dead || !above.el) break;
            const ai = above.inner || above.el.querySelector('.tile-inner');
            if (!ai) continue;
            const amp = Math.max(0.18, 1 - k * 0.2);
            ai.classList.remove('tile-neighbor-wobble');
            void ai.offsetWidth;
            ai.style.setProperty('--wobble-amp', String(amp));
            ai.style.setProperty('--wobble-delay', (k * 38) + 'ms');
            ai.classList.add('tile-neighbor-wobble');
            setTimeout(() => {
                if (ai) {
                    ai.classList.remove('tile-neighbor-wobble');
                    ai.style.removeProperty('--wobble-delay');
                    ai.style.removeProperty('--wobble-amp');
                }
            }, 380 + k * 38);
        }
        setTimeout(() => {
            if (inner) inner.classList.remove('tile-land-bounce');
        }, 200);
    }

    function markTileLanded(tile, fallRows) {
        if (!tile || fallRows <= 0) return;
        tile._landFall = Math.max(tile._landFall || 0, fallRows);
        pendingLandTiles.add(tile);
    }

    function playPendingLandBounces() {
        if (!pendingLandTiles.size) return;
        const list = Array.from(pendingLandTiles);
        pendingLandTiles.clear();
        // Снизу вверх — сначала те, кто упал ниже
        list.sort((a, b) => (b.row || 0) - (a.row || 0));
        list.forEach((t, i) => {
            setTimeout(() => playLandBounce(t), Math.min(i * 16, 80));
            t._landFall = 0;
        });
    }

    /** Снимок позиций до усадки (для FLIP-каскада) */
    function captureTileOrigins() {
        const m = new Map();
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                const t = grid[r] && grid[r][c];
                if (t && !t._dead && t.el) m.set(t.id, { r: t.row, c: t.col });
            }
        }
        return m;
    }

    /**
     * FLIP-каскад: после snap-усадки визуально «уронить» фишки
     * с Ease.OutQuad и микро-задержкой 0.04s между звеньями столбца.
     * @returns {number} длительность анимации (ms)
     */
    function animateCascadeFromOrigins(origins) {
        if (!boardEl) {
            lastCascadeAnimMs = 0;
            return 0;
        }
        const dir = gravityDir || 'down';
        const movers = [];
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                const t = grid[r] && grid[r][c];
                if (!t || t._dead || !t.el) continue;
                const o = origins && origins.get(t.id);
                let fromR, fromC;
                if (o) {
                    if (o.r === t.row && o.c === t.col) continue;
                    fromR = o.r;
                    fromC = o.c;
                } else {
                    // новый спавн — влетает «сверху» по гравитации
                    const fall = Math.max(1, Math.min(4, t._landFall || 2));
                    if (dir === 'down') { fromR = t.row - fall; fromC = t.col; }
                    else if (dir === 'up') { fromR = t.row + fall; fromC = t.col; }
                    else if (dir === 'right') { fromR = t.row; fromC = t.col - fall; }
                    else { fromR = t.row; fromC = t.col + fall; }
                }
                movers.push({ t, fromR, fromC, toR: t.row, toC: t.col });
            }
        }
        if (!movers.length) {
            lastCascadeAnimMs = 0;
            return 0;
        }

        // Группы по столбцу/ряду → delay снизу вверх
        const groups = new Map();
        movers.forEach(m => {
            const gk = (dir === 'left' || dir === 'right') ? m.toR : m.toC;
            if (!groups.has(gk)) groups.set(gk, []);
            groups.get(gk).push(m);
        });
        let maxDelay = 0;
        groups.forEach(list => {
            if (dir === 'down') list.sort((a, b) => b.toR - a.toR);
            else if (dir === 'up') list.sort((a, b) => a.toR - b.toR);
            else if (dir === 'right') list.sort((a, b) => b.toC - a.toC);
            else list.sort((a, b) => a.toC - b.toC);
            list.forEach((m, i) => {
                m.delay = i * CASCADE_STAGGER_MS;
                if (m.delay > maxDelay) maxDelay = m.delay;
            });
        });

        setBoardTileAnim(false);
        setBoardMoveMode(null);
        movers.forEach(m => {
            m.t.el.style.transition = 'none';
            m.t.el.style.transitionDelay = '0ms';
            setTilePos(m.t.el, m.fromR, m.fromC);
        });
        void boardEl.offsetWidth;

        cascadePlaying = true;
        setBoardMoveMode('board-mode-cascade');
        setBoardTileAnim(true); /* убираем no-tile-anim, чтобы cascade transition заработал */
        requestAnimationFrame(() => {
            movers.forEach(m => {
                if (m.t._dead || !m.t.el) return;
                m.t.el.style.transition =
                    `top ${FALL_MS}ms cubic-bezier(0.33, 0, 0.2, 1), ` +
                    `left ${FALL_MS}ms cubic-bezier(0.33, 0, 0.2, 1)`;
                m.t.el.style.transitionDelay = m.delay + 'ms';
                setTilePos(m.t.el, m.toR, m.toC);
            });
        });

        lastCascadeAnimMs = FALL_MS + maxDelay;
        setTimeout(() => {
            cascadePlaying = false;
            movers.forEach(m => {
                if (!m.t.el) return;
                m.t.el.style.transition = '';
                m.t.el.style.transitionDelay = '0ms';
            });
            setBoardMoveMode(null);
        }, lastCascadeAnimMs + 16);

        return lastCascadeAnimMs;
    }
// ----------------------------------------------------------------------
    // РАЗДЕЛ 4: ВНЕДРЕНИЕ СТИЛЕЙ КИНЕМАТОГРАФИЧЕСКИХ АНИМАЦИЙ
    // ----------------------------------------------------------------------
    (function injectStyles() {
        const style = document.createElement('style');
        style.textContent = `
            /* Препятствия: БЕЗ цветных подложек/рамок (только PNG из style.css).
               Раньше background/border-color рисовали «квадраты» под прозрачными краями art. */
            .tile.box .tile-inner,
            .tile.vase .tile-inner,
            .tile.cookie .tile-inner,
            .tile.nut .tile-inner,
            .tile.plaid .tile-inner,
            .tile.stone .tile-inner,
            .tile.surprise-box .tile-inner,
            .tile.carpet-roll .tile-inner,
            .tile.purple-foam .tile-inner,
            .tile.foam .tile-inner,
            .tile.ring-case .tile-inner,
            .tile.ribbon .tile-inner,
            .tile.ivy .tile-inner,
            .tile.layer-1 .tile-inner,
            .tile.layer-2 .tile-inner,
            .tile.layer-3 .tile-inner,
            .tile.layer-4 .tile-inner,
            .tile.layer-5 .tile-inner,
            .tile.layer-6 .tile-inner {
                background-color: transparent !important;
                border: none !important;
                border-color: transparent !important;
                box-shadow: none !important;
                outline: none !important;
            }

            /* Лёд/цепи — только PNG (::after), без цветных куполов и emoji */
            .tile.frozen-2 .tile-inner::after,
            .tile.frozen-1 .tile-inner::after,
            .tile.chain-2 .tile-inner::after,
            .tile.chain-1 .tile-inner::after {
                background-color: transparent !important;
                border: none !important;
                box-shadow: none !important;
                content: "" !important;
            }

            /* Pre-boosters: стили в style.css (стеклянные сферы Homescapes).
               Здесь НЕ перебиваем — иначе возвращается «схематичный» UI. */
            
            .booster-btn { position: relative; }
            .booster-btn .b-count {
                position: absolute;
                top: -5px;
                right: -5px;
                background: radial-gradient(circle at 38% 28%, #ffd0e0 0%, #ff80a0 25%, #f05070 50%, #d03058 75%, #b01840 100%);
                color: #fff;
                font-size: 10px;
                font-family: 'Rubik', sans-serif;
                font-weight: 800;
                border-radius: 50%;
                width: 22px;
                height: 22px;
                display: flex;
                align-items: center;
                justify-content: center;
                border: 2.5px solid #fff;
                box-shadow:
                    0 2px 6px rgba(160, 20, 50, 0.4),
                    inset 0 1px 2px rgba(255, 220, 230, 0.6),
                    inset 0 -1px 2px rgba(120, 10, 30, 0.15);
                z-index: 5;
            }

            /* 🌈 Idle радуги — в style.css (spin + sparkle); здесь не перебиваем */

            /* ✨ Слияние бустеров: исходные фишки прячем, крутятся .m3-merge-orbiter */
            .tile.merging,
            .tile.merge-orbit-src {
                z-index: 1 !important;
                pointer-events: none !important;
            }
            .tile.merge-orbit-src {
                opacity: 0 !important;
            }

            /* Две плоские картинки на эллиптической орбите (3D depth через scale/z-index) */
            .m3-merge-orbiter {
                position: absolute;
                pointer-events: none;
                z-index: 70;
                background-size: contain;
                background-repeat: no-repeat;
                background-position: center;
                will-change: transform, filter, left, top;
                transform: translate(-50%, -50%) scale(1);
                transform-origin: 50% 50%;
            }
            .m3-merge-orbit-glow {
                position: absolute;
                width: 28px; height: 28px;
                border-radius: 50%;
                pointer-events: none;
                z-index: 64;
                background: radial-gradient(circle,
                    rgba(255,255,255,0.85) 0%,
                    rgba(255,220,120,0.45) 32%,
                    rgba(255,180,80,0.12) 58%,
                    transparent 72%);
                transform: translate(-50%, -50%) scale(1);
                animation: mergeOrbitGlowPulse 0.9s ease-in-out infinite alternate;
            }
            @keyframes mergeOrbitGlowPulse {
                from { transform: translate(-50%, -50%) scale(1);    opacity: 0.7; }
                to   { transform: translate(-50%, -50%) scale(1.55); opacity: 1; }
            }

            /* Яркая вспышка в конце слияния */
            .m3-merge-flash {
                position: absolute;
                width: 10px; height: 10px;
                border-radius: 50%;
                pointer-events: none;
                z-index: 80;
                background: radial-gradient(circle, #fff 0%, #ffe27a 35%, rgba(255,226,122,0) 70%);
                transform: translate(-50%, -50%) scale(0);
                opacity: 0;
            }
            .m3-merge-flash.merge-flash-go {
                animation: mergeFlashPop 0.42s ease-out forwards;
            }
            @keyframes mergeFlashPop {
                0%   { transform: translate(-50%, -50%) scale(0);  opacity: 0.95; }
                55%  { transform: translate(-50%, -50%) scale(10); opacity: 0.75; }
                100% { transform: translate(-50%, -50%) scale(14); opacity: 0; }
            }
        `;
        document.head.appendChild(style);
    })();
// ----------------------------------------------------------------------
    // РАЗДЕЛ 5: КИНЕМАТОГРАФИЧЕСКИЕ АНИМАЦИИ И ЭФФЕКТЫ ВЗРЫВОВ
    // ----------------------------------------------------------------------

    /** Снаряд-картинка (PNG), без emoji */
    function makeSpriteProjectile(extraClass, imgFile) {
        const el = document.createElement('div');
        el.className = 'm3-projectile m3-sprite' + (extraClass ? ' ' + extraClass : '');
        el.style.backgroundImage = "url('images/" + imgFile + "')";
        el.style.backgroundSize = 'contain';
        el.style.backgroundRepeat = 'no-repeat';
        el.style.backgroundPosition = 'center';
        el.textContent = '';
        return el;
    }

    // Полёт: взлёт по дуге Безье → рывок к цели + trail
    const PLANE_FOLD_MS = 110;
    const PLANE_DASH_MS = 750; // взлёт + петля + нырок к цели
    const PLANE_FLIGHT_MS = PLANE_FOLD_MS + PLANE_DASH_MS;
    const PLANE_STAGGER_MS = 70;

    function bezier2(t, p0, p1, p2) {
        const u = 1 - t;
        return u * u * p0 + 2 * u * t * p1 + t * t * p2;
    }
    function bezier3(t, p0, p1, p2, p3) {
        const u = 1 - t;
        return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3;
    }

    function animatePlaneEffect(fromRow, fromCol, toRow, toCol, callback) {
        let finished = false;
        const done = () => {
            if (finished) return;
            finished = true;
            try { if (callback) callback(); } catch (err) { console.error('plane cb', err); }
        };
        const failSafe = setTimeout(done, PLANE_FLIGHT_MS + 220);

        if (!boardEl) {
            clearTimeout(failSafe);
            done();
            return;
        }

        const { x: startX, y: startY, cw: cellWidth, ch: cellHeight } = cellCenterPx(fromRow, fromCol);
        const endX = (toCol + 0.5) * cellWidth;
        const endY = (toRow + 0.5) * cellHeight;

        const projectile = makeSpriteProjectile('m3-plane-fly', 'plane_top.webp');
        projectile.style.left = startX + 'px';
        projectile.style.top = startY + 'px';
        projectile.style.transition = 'none';
        projectile.style.transform = 'translate(-50%, -50%) scale(0.55)';
        projectile.style.opacity = '0.85';
        boardEl.appendChild(projectile);

        // Реактивная струя за хвостом
        const jet = document.createElement('div');
        jet.className = 'm3-plane-jet';
        boardEl.appendChild(jet);

        // Взлёт: расправление/появление
        requestAnimationFrame(() => {
            projectile.style.transition =
                `transform ${PLANE_FOLD_MS}ms cubic-bezier(0.34, 1.4, 0.64, 1), opacity ${PLANE_FOLD_MS}ms ease-out`;
            projectile.style.transform = 'translate(-50%, -50%) scale(1)';
            projectile.style.opacity = '1';
        });

        const trailPool = [];
        const spawnTrail = (x, y) => {
            const t = document.createElement('div');
            t.className = 'm3-plane-trail';
            t.style.left = x + 'px';
            t.style.top = y + 'px';
            boardEl.appendChild(t);
            trailPool.push(t);
            requestAnimationFrame(() => t.classList.add('m3-plane-trail-fade'));
            setTimeout(() => { try { t.remove(); } catch (e) {} }, 320);
        };

        const t0 = performance.now() + PLANE_FOLD_MS;
        const bez = (t, a, b, c) => (1 - t) * (1 - t) * a + 2 * (1 - t) * t * b + t * t * c;

        // Взлёт → плавная дуга → нырок к цели (без петли)
        const lift = Math.max(cellHeight * 0.7, Math.abs(endY - startY) * 0.3);
        const midX = (startX + endX) / 2;
        const ctrl = { x: midX, y: Math.min(startY, endY) - lift };

        const posAt = (tt) => {
            const te = tt * tt * (3 - 2 * tt);
            return { x: bez(te, startX, ctrl.x, endX), y: bez(te, startY, ctrl.y, endY) };
        };

        let lastTrail = 0;
        function frame(now) {
            if (finished) return;
            const elapsed = now - t0;
            if (elapsed < 0) {
                requestAnimationFrame(frame);
                return;
            }

            const t = Math.min(1, elapsed / PLANE_DASH_MS);
            const p = posAt(t);
            const eps = 0.012;
            const pn = posAt(Math.min(1, t + eps));
            const x = p.x;
            const y = p.y;
            // Касательная к траектории — по ней ориентируем нос
            const ang = Math.atan2(pn.y - p.y, pn.x - p.x) * 180 / Math.PI;

            projectile.style.transition = 'none';
            projectile.style.left = x + 'px';
            projectile.style.top = y + 'px';
            // Спрайт — вид сверху: нос можно поворачивать на любой угол,
            // перспектива не ломается. Лёгкое «дыхание» бумаги в полёте.
            const wobble = Math.sin(now / 55) * 3.5;
            projectile.style.transform =
                `translate(-50%, -50%) rotate(${ang + wobble}deg)`;

            // Струя: тянется за хвостом строго назад по направлению полёта
            const backRad = (ang + 180) * Math.PI / 180;
            jet.style.transition = 'none';
            jet.style.left = (x + Math.cos(backRad) * cellWidth * 0.32) + 'px';
            jet.style.top = (y + Math.sin(backRad) * cellHeight * 0.32) + 'px';
            jet.style.transform = `rotate(${ang + 180}deg)`;

            if (now - lastTrail > 28) {
                spawnTrail(x, y);
                lastTrail = now;
            }

            if (elapsed < PLANE_DASH_MS) {
                requestAnimationFrame(frame);
            } else {
                if (projectile.parentNode) projectile.remove();
                if (jet.parentNode) jet.remove();
                spawnMatchParticles(toRow, toCol, 'plane');
                triggerBoardShake('shake-mild');
                clearTimeout(failSafe);
                done();
            }
        }
        setTimeout(() => requestAnimationFrame(frame), PLANE_FOLD_MS);
    }

    /** Найти живую фишку по id (после падений координаты могли смениться). */
    function findTileByIdOnBoard(id) {
        if (id == null) return null;
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                const t = grid[r] && grid[r][c];
                if (t && !t._dead && t.id === id) return t;
            }
        }
        return null;
    }

    /**
     * Удар только по ЗАБРОНИРОВАННОЙ цели (tileId), а не по «что сейчас в клетке».
     * Иначе после гравитации самолёт сносит уже новую партию — это баг.
     * Крест по соседям НЕ даём: соседи после refill почти всегда новые.
     */
    function resolvePlaneHitSet(locked) {
        const hit = new Set();
        if (!locked) return hit;

        if (locked.tileId != null) {
            const live = findTileByIdOnBoard(locked.tileId);
            if (live) {
                hit.add(key(live.row, live.col));
                return hit;
            }
            // Цель умерла по пути — промах, новую партию не трогаем
            return hit;
        }

        // Пустая клетка-цель: бьём координату (если playable)
        if (typeof locked.r === 'number' && typeof locked.c === 'number') {
            if (isPlayableCell(locked.r, locked.c)) hit.add(key(locked.r, locked.c));
        }
        return hit;
    }

    /**
     * Собрать N целей с ТЕКУЩЕГО поля (до/вне refill).
     * usedKeys — клетки, уже занятые (взлёт, другие самолёты).
     */
    function pickPlaneTargets(fromRow, fromCol, count, usedKeys) {
        const used = usedKeys || new Set();
        const out = [];
        const n = Math.max(1, count | 0);
        for (let i = 0; i < n; i++) {
            const t = findBestTargetForPlane(fromRow, fromCol, used);
            if (!t) break;
            used.add(key(t.r, t.c));
            out.push(t);
        }
        return out;
    }

    /**
     * Залп по заранее выбранным целям (или выбор сейчас, если не передали).
     * pendingWork держит busy, пока все не прилетят и не разберут удар.
     */
    function launchPlaneVolley(fromRow, fromCol, count, preselectedTargets) {
        count = Math.max(1, count | 0);
        let targets = Array.isArray(preselectedTargets) ? preselectedTargets.slice(0, count) : null;
        if (!targets || !targets.length) {
            targets = pickPlaneTargets(fromRow, fromCol, count, new Set([key(fromRow, fromCol)]));
        }
        if (!targets.length) {
            pumpChainQueue();
            return;
        }

        pendingWork += targets.length;

        targets.forEach((target, i) => {
            const delay = i * PLANE_STAGGER_MS;
            setTimeout(() => {
                // Куда лететь: актуальная клетка tileId, иначе снимок r,c
                let flyR = target.r, flyC = target.c;
                if (target.tileId != null) {
                    const live = findTileByIdOnBoard(target.tileId);
                    if (live) {
                        flyR = live.row;
                        flyC = live.col;
                    }
                }
                animatePlaneEffect(fromRow, fromCol, flyR, flyC, () => {
                    // Ещё раз резолв — фишка могла упасть за время полёта
                    const hit = resolvePlaneHitSet(target);
                    if (hit.size === 0) {
                        pendingWork = Math.max(0, pendingWork - 1);
                        pumpChainQueue();
                        return;
                    }
                    // Попадание в бустер → активируем его (с анимацией), не silent-kill
                    if (target.tileId != null) {
                        const live = findTileByIdOnBoard(target.tileId);
                        if (live && isSpecial(live.type) && !live._firing) {
                            fireBoosterFromHit(live, () => {
                                pendingWork = Math.max(0, pendingWork - 1);
                                pumpChainQueue();
                            });
                            return;
                        }
                    }
                    clearAndContinue(hit, [], null, () => {
                        pendingWork = Math.max(0, pendingWork - 1);
                    }, false, planeCarpetCarry, true);
                });
            }, delay);
        });
    }

    function planeTakeoffFootprint(row, col) {
        const footprint = new Set([key(row, col)]);
        [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(([dr, dc]) => {
            const rr = row + dr, cc = col + dc;
            if (rr >= 0 && rr < ROWS && cc >= 0 && cc < COLS && isPlayableCell(rr, cc) &&
                isInCurrentScrollPhase(rr, cc)) {
                footprint.add(key(rr, cc));
            }
        });
        return footprint;
    }

    /**
     * Крест на взлёте + залп. Цели бронируем ДО clear/gravity — только «старая» партия.
     * Полёт стартует сразу, не ждём усадку (иначе тормоза + цели уже из refill).
     * extraCells — доп. клетки в clear (партнёр по свапу и т.п.).
     */
    function startPlaneBoosterAt(row, col, count, extraCells) {
        count = Math.max(1, count | 0);
        const planeTile = grid[row] && grid[row][col];
        if (planeTile && planeTile.type === 'plane') {
            planeTile._firing = true;
            planeTile._activating = true;
            hideBoosterTileVisual(planeTile);
        }
        const footprint = planeTakeoffFootprint(row, col);
        if (extraCells) {
            extraCells.forEach(k => footprint.add(k));
        }

        // Газон: если взлёт с ковра / рядом — несём на цели
        planeCarpetCarry = false;
        footprint.forEach(k => {
            const [r, c] = String(k).split(',').map(Number);
            if (carpetGrid[r] && carpetGrid[r][c]) planeCarpetCarry = true;
        });
        if (!planeCarpetCarry) {
            [[row - 1, col], [row + 1, col], [row, col - 1], [row, col + 1]].forEach(([rr, cc]) => {
                if (carpetGrid[rr] && carpetGrid[rr][cc]) planeCarpetCarry = true;
            });
        }

        // Важно: цели с текущего поля, клетки взлёта исключаем
        const targets = pickPlaneTargets(row, col, count, new Set(footprint));

        pulseToast(count > 1 ? `✈️×${count} Самолётики взлетают!` : '✈️ Самолётик взлетает!');

        // Взлётный крест — в очередь; самолёты летят параллельно, не после refill
        clearAndContinue(footprint, [], null, null, false, planeCarpetCarry, true);
        if (targets.length) {
            launchPlaneVolley(row, col, targets.length, targets);
        }
    }

    /**
     * Несколько самолётов разом (радуга→plane и т.п.):
     * все цели бронируются сразу, один clear взлётов, полёты со сдвигом.
     */
    function startPlanesAtOrigins(origins, perOriginCount) {
        if (!origins || !origins.length) return;
        perOriginCount = Math.max(1, perOriginCount | 0);

        const footprint = new Set();
        const reserved = new Set();
        origins.forEach(p => {
            planeTakeoffFootprint(p.r, p.c).forEach(k => {
                footprint.add(k);
                reserved.add(k);
            });
        });

        const volleys = [];
        origins.forEach(p => {
            const targets = pickPlaneTargets(p.r, p.c, perOriginCount, reserved);
            volleys.push({ r: p.r, c: p.c, targets });
        });

        pulseToast(origins.length > 1
            ? `✈️×${origins.length} Самолётики взлетают!`
            : '✈️ Самолётик взлетает!');

        clearAndContinue(footprint, [], null, null, false, false, true);
        volleys.forEach((v, idx) => {
            if (!v.targets.length) return;
            setTimeout(() => {
                launchPlaneVolley(v.r, v.c, v.targets.length, v.targets);
            }, idx * PLANE_STAGGER_MS);
        });
    }

    // Бомба (bomb.webp): поднимается над полем, растёт, затем взрыв + ударная волна
    const BOMB_INFLATE_MS = 280;
    function animateBombEffect(row, col) {
        if (!boardEl) return;
        const cellWidth = Math.max(8, boardEl.offsetWidth / COLS);
        const cellHeight = Math.max(8, boardEl.offsetHeight / ROWS);
        const x = (col + 0.5) * cellWidth;
        const y = (row + 0.5) * cellHeight;

        const tempBomb = makeSpriteProjectile('m3-bomb-inflate', 'bomb.webp?v=3');
        tempBomb.style.left = x + 'px';
        tempBomb.style.top = y + 'px';
        tempBomb.style.zIndex = '120';
        tempBomb.style.transform = 'translate(-50%, -50%) scale(1)';
        tempBomb.style.transition =
            `transform ${BOMB_INFLATE_MS}ms cubic-bezier(0.175, 0.885, 0.32, 1.275), ` +
            `filter ${BOMB_INFLATE_MS}ms ease-out`;
        boardEl.appendChild(tempBomb);

        // Над полем + увеличение
        requestAnimationFrame(() => {
            requestAnimationFrame(() => {
                tempBomb.style.transform = 'translate(-50%, -120%) scale(2.15)';
                tempBomb.style.filter = 'drop-shadow(0 8px 10px rgba(0,0,0,0.45)) brightness(1.15)';
            });
        });

        setTimeout(() => {
            if (tempBomb.parentNode) tempBomb.remove();
            // Hit-stop → затем радиальная встряска
            hitStop(HIT_STOP_MS);
            setTimeout(() => {
                triggerBoardShake('shake-bomb');

                const shockwave = document.createElement('div');
                shockwave.className = 'bomb-shockwave';
                shockwave.style.left = x + 'px';
                shockwave.style.top = y + 'px';
                boardEl.appendChild(shockwave);

                requestAnimationFrame(() => {
                    requestAnimationFrame(() => {
                        shockwave.style.transform = 'translate(-50%, -50%) scale(5.2)';
                        shockwave.style.opacity = '0';
                    });
                });

                setTimeout(() => { if (shockwave.parentNode) shockwave.remove(); }, 400);

                for (let i = 0; i < 10; i++) {
                    spawnMatchParticles(row, col, 'bomb');
                }
            }, HIT_STOP_MS);
        }, BOMB_INFLATE_MS);
    }

    // ═══════════════════════════════════════════════════════════
    // РАКЕТЫ: тайминг-параметры
    // ═══════════════════════════════════════════════════════════
    // Обычная ракета (отдельная или 2→крест)
    const ROCKET_FLIGHT_MS = 380;
    const ROCKET_FX_TOTAL_MS = ROCKET_FLIGHT_MS + 24;

    // 2 ракеты → крест (оставляем как есть)
    const ROCKET_COMBO_STAGGER_MAX_MS = 50;
    const ROCKET_COMBO_GAP_MS = 50;
    const ROCKET_COMBO_PHASE_MS = ROCKET_FLIGHT_MS;
    const ROCKET_COMBO_FX_MS =
        ROCKET_COMBO_STAGGER_MAX_MS + ROCKET_COMBO_PHASE_MS +
        ROCKET_COMBO_GAP_MS +
        ROCKET_COMBO_STAGGER_MAX_MS + ROCKET_COMBO_PHASE_MS + 80;

    // Бомба + ракета: два последовательных залпа (Н then V)
    const BOMB_ROCKET_FLIGHT_MS = 380;   // время полёта каждой ракеты
    const BOMB_ROCKET_PHASE_GAP_MS = 55;  // пауза между H и V залпами
    // Smoothstep: мягкий старт → ровный полёт → мягкое торможение
    // При t=0.5 ракета ровно на полпути (vs старый quartic: 93.75%)
    const BOMB_ROCKET_EASING = t => t * t * (3 - 2 * t);

    /** rocketRow = нос вправо; rocketCol = нос вверх */
    function rocketSpriteRot(angle) {
        if (Math.abs(angle) === 90) return angle === 90 ? 180 : 0;
        return angle;
    }

    function rocketImgPath(file) {
        return 'images/' + file + (file.indexOf('?') >= 0 ? '' : '');
    }

    /**
     * Видимый снаряд: <img> нашей ракеты + trail + искры.
     * Кладутся в #board, z-index высокий, без mix-blend (он «съедал» картинку).
     */
    function makeRocketFlyer(imgFile, sizePx) {
        // Упрощённый flyer: только обёртка + img.
        // Хвост, свечение, частицы — на Canvas (RocketVFX).
        const wrap = document.createElement('div');
        wrap.className = 'm3-rocket-flyer';
        wrap.style.width = sizePx + 'px';
        wrap.style.height = sizePx + 'px';
        wrap.style.zIndex = '220';

        const img = document.createElement('img');
        img.className = 'm3-rocket-img';
        img.src = rocketImgPath(imgFile);
        img.alt = '';
        img.draggable = false;
        wrap.appendChild(img);

        return { wrap, img };
    }

    function spawnRocketSpark(x, y, angDeg) {
        if (!boardEl) return;
        const s = document.createElement('div');
        s.className = 'm3-rocket-spark';
        const jitter = (Math.random() - 0.5) * 10;
        const rad = (angDeg + 180) * Math.PI / 180; // назад от носа
        const back = 6 + Math.random() * 10;
        s.style.left = (x + Math.cos(rad) * back + jitter * 0.3) + 'px';
        s.style.top = (y + Math.sin(rad) * back + jitter) + 'px';
        s.style.setProperty('--spark-dx', ((Math.random() - 0.5) * 18).toFixed(1) + 'px');
        s.style.setProperty('--spark-dy', ((Math.random() - 0.5) * 18).toFixed(1) + 'px');
        boardEl.appendChild(s);
        setTimeout(() => { try { s.remove(); } catch (e) {} }, 280);
    }

    /**
     * Предрассчёт reachable-множества для ракеты на позиции (row,col) по углу angle.
     * Читает grid ОДИН РАЗ — результат фиксирован и не зависит от изменений поля.
     */
    function computeReachable(row, col, angle) {
        const rad = angle * Math.PI / 180;
        const s = new Set([key(row, col)]);
        const dR = Math.round(Math.sin(rad));
        const dC = Math.round(Math.cos(rad));
        let rr = row + dR, cc = col + dC;
        while (rr >= 0 && rr < ROWS && cc >= 0 && cc < COLS) {
            if (!isInCurrentScrollPhase(rr, cc)) break;
            if (!isPlayableCell(rr, cc)) { rr += dR; cc += dC; continue; }
            s.add(key(rr, cc));
            const hit = grid[rr] && grid[rr][cc];
            if (hit && (hit.type === 'cookie' ||
                (window.Match3Elements && window.Match3Elements.absorbsRocket(hit.type)))) break;
            rr += dR; cc += dC;
        }
        return s;
    }

    // ═══════════════════════════════════════════════════════════════
    // ROCKET VFX — Canvas-based procedural trail + particles
    // Гомескейпс-стиль: charge → launch → flight → impact → fade
    // ═══════════════════════════════════════════════════════════════

    // ── Конфигурация (все параметры для тонкой настройки) ──
    const ROCKET_VFX = {
        // Фазы
        chargeDuration:     0.08,   // сек — подготовка перед стартом
        impactDuration:     0.12,   // сек — вспышка при ударе
        fadeSpeed:          5.0,    // скорость затухания после impact

        // Хвост
        trailPoints:        32,     // количество точек истории
        trailLifetime:      0.38,   // сек — жизнь точки хвоста
        trailHeadWidth:     5,      // px — ширина у носа
        trailMaxWidth:      16,     // px — максимальная ширина хвоста
        trailGlowWidth:     44,     // px — ширина мягкого свечения

        // Движение
        launchEasingPower:  4.5,    // степень easing (резкий старт)
        chargeScaleBump:    1.12,   // макс. масштаб при charge

        // Частицы
        particlePoolMax:    600,
        particleSpawnRate:  0.028,  // частиц на px пролёта
        particleFriction:   0.95,   // замедление частиц за кадр

        // Impact
        impactFlashRadius:  60,     // px — макс. радиус вспышки
        impactFlashAlpha:   0.85,   // макс. прозрачность вспышки
        impactParticles:    14,     // количество частиц при impact
        impactGlowExpand:   50,     // px — расширение glow при impact

        // Noise
        noiseAmplitude:     2.8,    // px — амплитуда деформации хвоста
        noiseFrequency:     0.15,   // пространственная частота
    };

    const _rvfx = (() => {
        const V = ROCKET_VFX; // alias

        // ── Particle pool ──
        const particles = [];
        function spawnParticle(x, y, vx, vy, size, life, r, g, b, type) {
            if (particles.length >= V.particlePoolMax) {
                let oldest = null, oldestAge = -1;
                for (let i = 0; i < particles.length; i++) {
                    const p = particles[i];
                    if (p.life <= 0) { oldest = i; break; }
                    const age = p.maxLife - p.life;
                    if (age > oldestAge) { oldestAge = age; oldest = i; }
                }
                if (oldest != null) {
                    const p = particles[oldest];
                    p.x = x; p.y = y; p.vx = vx; p.vy = vy;
                    p.size = size; p.maxLife = life; p.life = life;
                    p.r = r; p.g = g; p.b = b; p.type = type;
                    p.rotation = Math.random() * 6.2832;
                    return p;
                }
                return null;
            }
            const p = { x, y, vx, vy, size, maxLife: life, life, r, g, b, type, rotation: Math.random() * 6.2832 };
            particles.push(p);
            return p;
        }

        // ── RocketTrail instance ──
        function createTrail(angleDeg, spriteSize, startX, startY) {
            const rad = angleDeg * Math.PI / 180;
            return {
                alive: true,
                fading: false,
                fadeAlpha: 1,
                angleRad: rad,
                dx: Math.cos(rad),
                dy: Math.sin(rad),
                spriteSize: spriteSize,
                history: [],
                totalDist: 0,
                lastX: startX || 0,
                lastY: startY || 0,
                phase: 'charge',
                phaseTime: 0,
                flightAge: 0,
                spawnAccum: 0,
                speed: 0,
                chargeGlow: 0
            };
        }

        function feedPosition(trail, x, y, now) {
            if (!trail.alive) return;
            if (trail.phase === 'impact') return;
            if (trail.history.length === 0) {
                trail.lastX = x; trail.lastY = y;
                trail.flightAge = 0;
            } else {
                const dx = x - trail.lastX, dy = y - trail.lastY;
                const dist = Math.hypot(dx, dy);
                trail.totalDist += dist;
                trail.speed = dist / 0.016; // px/sec approx
                trail.flightAge += 0.016;
            }
            trail.history.push({ x, y, t: now });
            while (trail.history.length > V.trailPoints) trail.history.shift();
            trail.lastX = x; trail.lastY = y;
        }

        function startImpact(trail) {
            if (!trail.alive) return;
            trail.phase = 'impact';
            trail.phaseTime = 0;
        }

        function destroyTrail(trail) {
            trail.alive = false;
            trail.fading = true;
            trail.fadeAlpha = 1;
        }

        // ── Canvas ──
        let canvas = null, ctx = null, dpr = 1;
        let boardRef = null;
        let _rafId = 0, _lastFrameTime = 0;
        const trails = [];

        function ensureCanvas(board) {
            if (canvas && canvas.parentElement === board) return;
            boardRef = board;
            canvas = document.createElement('canvas');
            canvas.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:215;';
            board.appendChild(canvas);
            ctx = canvas.getContext('2d');
            dpr = Math.min(window.devicePixelRatio || 1, 2);
            resizeCanvas();
        }

        function resizeCanvas() {
            if (!canvas || !boardRef) return;
            const w = boardRef.offsetWidth, h = boardRef.offsetHeight;
            if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
                canvas.width = w * dpr;
                canvas.height = h * dpr;
                canvas.style.width = w + 'px';
                canvas.style.height = h + 'px';
            }
        }

        // ── Noise ──
        function noise(x, y, t) {
            return Math.sin(x * V.noiseFrequency + t * 7) *
                   Math.cos(y * V.noiseFrequency * 1.13 + t * 5) *
                   V.noiseAmplitude;
        }

        // ── Render one trail ──
        function renderTrail(tr, now) {
            const hist = tr.history;
            if (hist.length < 2 && tr.phase !== 'impact') return;
            const alpha = tr.fading ? tr.fadeAlpha : 1;
            if (alpha <= 0.01) return;

            const nx = -tr.dy, ny = tr.dx; // нормаль к направлению полёта
            // Скорость влияет на интенсивность
            const speedFactor = Math.min(1.0, tr.speed / 600);

            // ════════════════════════════════════════════════════
            // 1. SOFT GLOW — широкий мягкий ореол
            // ════════════════════════════════════════════════════
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            const glowStep = hist.length > 14 ? 2 : 1;
            for (let i = hist.length - 1; i >= 1; i -= glowStep) {
                const pt = hist[i];
                const age = (now - pt.t) / 1000;
                const life = Math.max(0, 1 - age / V.trailLifetime);
                if (life <= 0) continue;
                const w = V.trailGlowWidth * life * life * (0.7 + speedFactor * 0.3);
                const a = life * life * 0.15 * alpha * (0.6 + speedFactor * 0.4);
                if (a < 0.006) continue;
                const nOff = noise(pt.x, pt.y, now / 1000 + i * 0.3);
                const gx = pt.x + nx * nOff;
                const gy = pt.y + ny * nOff;
                ctx.globalAlpha = a;
                ctx.fillStyle = 'rgba(255,110,25,1)';
                ctx.beginPath();
                ctx.arc(gx, gy, w, 0, 6.2832);
                ctx.fill();
            }
            ctx.restore();

            // ════════════════════════════════════════════════════
            // 2. HOT TRAIL — polygon strip с градиентом
            // ════════════════════════════════════════════════════
            if (hist.length >= 2) {
                ctx.save();
                ctx.globalCompositeOperation = 'lighter';
                ctx.globalAlpha = alpha;

                // Собрать точки с life > 0 — oldest→newest (tail→head)
                const pts = [];
                for (let i = 1; i < hist.length; i++) {
                    const pt = hist[i];
                    const age = (now - pt.t) / 1000;
                    const life = Math.max(0, 1 - age / V.trailLifetime);
                    if (life <= 0) continue;
                    const nOff = noise(pt.x, pt.y, now / 1000 + i * 0.3);
                    pts.push({
                        x: pt.x + nx * nOff,
                        y: pt.y + ny * nOff,
                        life: life
                    });
                }
                // Нос ракеты — последняя точка (life ≈ 1)
                if (hist.length >= 1) {
                    pts.push({ x: hist[hist.length - 1].x, y: hist[hist.length - 1].y, life: 1 });
                }

                if (pts.length >= 2) {
                    // Построить polygon: левая и правая границы хвоста
                    const leftSide = [], rightSide = [];
                    for (let i = 0; i < pts.length; i++) {
                        const p = pts[i];
                        const w = V.trailMaxWidth * Math.pow(p.life, 0.65) * (0.7 + speedFactor * 0.3);
                        leftSide.push({ x: p.x + nx * w * 0.5, y: p.y + ny * w * 0.5 });
                        rightSide.push({ x: p.x - nx * w * 0.5, y: p.y - ny * w * 0.5 });
                    }

                    // Рисуем polygon: left forward → right backward
                    ctx.beginPath();
                    ctx.moveTo(leftSide[0].x, leftSide[0].y);
                    for (let i = 1; i < leftSide.length; i++) {
                        ctx.lineTo(leftSide[i].x, leftSide[i].y);
                    }
                    for (let i = rightSide.length - 1; i >= 0; i--) {
                        ctx.lineTo(rightSide[i].x, rightSide[i].y);
                    }
                    ctx.closePath();

                    // Gradient вдоль хвоста: белый → оранжевый → красный → прозрачный
                    const headX = pts[pts.length - 1].x, headY = pts[pts.length - 1].y;
                    const tailX = pts[0].x, tailY = pts[0].y;
                    const grad = ctx.createLinearGradient(tailX, tailY, headX, headY);
                    grad.addColorStop(0,    'rgba(180,30,5,0)');
                    grad.addColorStop(0.15, 'rgba(220,50,15,0.4)');
                    grad.addColorStop(0.35, 'rgba(255,100,25,0.7)');
                    grad.addColorStop(0.6,  'rgba(255,170,50,0.85)');
                    grad.addColorStop(0.82, 'rgba(255,220,120,0.95)');
                    grad.addColorStop(1,    'rgba(255,250,230,1)');
                    ctx.fillStyle = grad;
                    ctx.fill();

                    // Внутреннее ядро — тонкий белый стержень
                    ctx.beginPath();
                    const coreScale = 0.28 + speedFactor * 0.12;
                    ctx.moveTo(leftSide[0].x + (rightSide[0].x - leftSide[0].x) * (0.5 - coreScale / 2),
                               leftSide[0].y + (rightSide[0].y - leftSide[0].y) * (0.5 - coreScale / 2));
                    for (let i = 1; i < leftSide.length; i++) {
                        const t = pts[i].life;
                        const cs = coreScale * t;
                        ctx.lineTo(
                            leftSide[i].x + (rightSide[i].x - leftSide[i].x) * (0.5 - cs / 2),
                            leftSide[i].y + (rightSide[i].y - leftSide[i].y) * (0.5 - cs / 2)
                        );
                    }
                    for (let i = rightSide.length - 1; i >= 0; i--) {
                        const t = pts[i].life;
                        const cs = coreScale * t;
                        ctx.lineTo(
                            leftSide[i].x + (rightSide[i].x - leftSide[i].x) * (0.5 + cs / 2),
                            leftSide[i].y + (rightSide[i].y - leftSide[i].y) * (0.5 + cs / 2)
                        );
                    }
                    ctx.closePath();
                    ctx.fillStyle = 'rgba(255,255,245,0.55)';
                    ctx.fill();
                }
                ctx.restore();
            }

            // ════════════════════════════════════════════════════
            // 3. ENGINE CORE — яркое ядро за носом
            // ════════════════════════════════════════════════════
            if (hist.length >= 1) {
                const head = hist[hist.length - 1];
                const pulse = 1 + Math.sin(now / 60) * 0.1 + speedFactor * 0.15;
                const coreW = V.trailHeadWidth * pulse;
                const coreA = (0.8 + speedFactor * 0.2) * alpha;
                ctx.save();
                ctx.globalCompositeOperation = 'lighter';
                if (!Number.isFinite(head.x) || !Number.isFinite(head.y) || !Number.isFinite(coreW) || coreW <= 0) { ctx.restore(); return; }
                const cg = ctx.createRadialGradient(head.x, head.y, 0, head.x, head.y, coreW);
                cg.addColorStop(0,    'rgba(255,255,250,' + coreA.toFixed(3) + ')');
                cg.addColorStop(0.3,  'rgba(255,235,150,' + (coreA * 0.9).toFixed(3) + ')');
                cg.addColorStop(0.65, 'rgba(255,170,50,' + (coreA * 0.55).toFixed(3) + ')');
                cg.addColorStop(1,    'rgba(255,100,20,0)');
                ctx.fillStyle = cg;
                ctx.beginPath();
                ctx.arc(head.x, head.y, coreW, 0, 6.2832);
                ctx.fill();
                ctx.restore();
            }

            // ════════════════════════════════════════════════════
            // 4. PARTICLES
            // ════════════════════════════════════════════════════
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            for (let i = 0; i < particles.length; i++) {
                const p = particles[i];
                if (p.life <= 0) continue;
                const t = p.life / p.maxLife;
                const a = t * t;
                if (a < 0.008) continue;

                if (p.type === 0) {
                    // Bright spark
                    const r = p.size * (0.3 + t * 0.7);
                    ctx.globalAlpha = a * alpha;
                    ctx.fillStyle = 'rgb(' + p.r + ',' + p.g + ',' + p.b + ')';
                    ctx.beginPath();
                    ctx.arc(p.x, p.y, r, 0, 6.2832);
                    ctx.fill();
                } else if (p.type === 1) {
                    // Soft glow particle
                    const r = p.size * (0.5 + (1 - t) * 0.7);
                    ctx.globalAlpha = a * 0.3 * alpha;
                    ctx.fillStyle = 'rgba(' + p.r + ',' + p.g + ',' + p.b + ',1)';
                    ctx.beginPath();
                    ctx.arc(p.x, p.y, r, 0, 6.2832);
                    ctx.fill();
                } else {
                    // Elongated spark
                    ctx.globalAlpha = a * alpha;
                    ctx.fillStyle = 'rgb(' + p.r + ',' + p.g + ',' + p.b + ')';
                    ctx.save();
                    ctx.translate(p.x, p.y);
                    ctx.rotate(p.rotation);
                    const sw = p.size * (0.3 + t * 0.7);
                    const sh = p.size * 2.8 * t;
                    ctx.fillRect(-sw / 2, -sh / 2, sw, sh);
                    ctx.restore();
                }
            }
            ctx.restore();
        }

        // ── Spawn trail particles ──
        function spawnTrailParticles(tr, x, y, speed, dt) {
            const backX = -tr.dx, backY = -tr.dy;
            const norm = tr.spriteSize * 0.45;
            const speedFactor = Math.min(1.0, speed / 600);
            const rate = V.particleSpawnRate * (0.5 + speedFactor * 1.5);
            tr.spawnAccum += rate * dt * 60;

            while (tr.spawnAccum >= 1) {
                tr.spawnAccum -= 1;
                const behind = norm * (0.2 + Math.random() * 0.8);
                const spread = (Math.random() - 0.5) * tr.spriteSize * (0.3 + speedFactor * 0.3);
                const tangX = -tr.dy, tangY = tr.dx;
                const px = x + backX * behind + tangX * spread;
                const py = y + backY * behind + tangY * spread;

                const rnd = Math.random();
                if (rnd < 0.35) {
                    // Bright
                    spawnParticle(
                        px, py,
                        backX * (25 + Math.random() * 40 * (0.5 + speedFactor * 0.5)) + tangX * (Math.random() - 0.5) * 30,
                        backY * (25 + Math.random() * 40 * (0.5 + speedFactor * 0.5)) + tangY * (Math.random() - 0.5) * 30,
                        1.0 + Math.random() * 1.8,
                        0.12 + Math.random() * 0.18,
                        255, 210 + Math.random() * 45 | 0, 80 + Math.random() * 100 | 0,
                        0
                    );
                } else if (rnd < 0.65) {
                    // Soft
                    spawnParticle(
                        px, py,
                        backX * (10 + Math.random() * 18) + tangX * (Math.random() - 0.5) * 14,
                        backY * (10 + Math.random() * 18) + tangY * (Math.random() - 0.5) * 14,
                        2.5 + Math.random() * 4,
                        0.2 + Math.random() * 0.25,
                        255, 130 + Math.random() * 70 | 0, 25 + Math.random() * 35 | 0,
                        1
                    );
                } else {
                    // Spark
                    spawnParticle(
                        px, py,
                        backX * (35 + Math.random() * 55 * (0.5 + speedFactor * 0.5)) + tangX * (Math.random() - 0.5) * 45,
                        backY * (35 + Math.random() * 55 * (0.5 + speedFactor * 0.5)) + tangY * (Math.random() - 0.5) * 45,
                        0.8 + Math.random() * 1.4,
                        0.08 + Math.random() * 0.14,
                        255, 235 + Math.random() * 20 | 0, 170 + Math.random() * 70 | 0,
                        2
                    );
                }
            }
        }

        // ── Launch burst ──
        function spawnLaunchBurst(x, y) {
            for (let i = 0; i < 14; i++) {
                const ang = Math.random() * 6.2832;
                const spd = 50 + Math.random() * 100;
                const type = Math.random() < 0.4 ? 0 : (Math.random() < 0.6 ? 2 : 1);
                spawnParticle(
                    x, y,
                    Math.cos(ang) * spd, Math.sin(ang) * spd,
                    type === 1 ? 3 + Math.random() * 3 : 1.2 + Math.random() * 1.8,
                    0.12 + Math.random() * 0.15,
                    255, 200 + Math.random() * 55 | 0, 80 + Math.random() * 100 | 0,
                    type
                );
            }
        }

        // ── Impact ──
        function renderImpact(tr, now) {
            const t = Math.min(1, tr.phaseTime / V.impactDuration);
            if (t >= 1) { tr.fading = false; return; }

            const hx = tr.lastX, hy = tr.lastY;
            const ease = 1 - (1 - t) * (1 - t);
            const fade = 1 - t * t;

            ctx.save();
            ctx.globalCompositeOperation = 'lighter';

            // Расширяющийся glow-ring
            const glowR = 10 + ease * V.impactGlowExpand;
            const glowA = fade * 0.4;
            if (!Number.isFinite(hx) || !Number.isFinite(hy) || !Number.isFinite(glowR) || glowR <= 0) { ctx.restore(); return; }
            const gg = ctx.createRadialGradient(hx, hy, 0, hx, hy, glowR);
            gg.addColorStop(0, 'rgba(255,200,80,' + glowA.toFixed(3) + ')');
            gg.addColorStop(0.5, 'rgba(255,100,30,' + (glowA * 0.5).toFixed(3) + ')');
            gg.addColorStop(1, 'rgba(200,40,10,0)');
            ctx.fillStyle = gg;
            ctx.beginPath();
            ctx.arc(hx, hy, glowR, 0, 6.2832);
            ctx.fill();

            // Яркое белое ядро
            const flashR = 8 + ease * V.impactFlashRadius * 0.6;
            const flashA = fade * V.impactFlashAlpha;
            const fg = ctx.createRadialGradient(hx, hy, 0, hx, hy, flashR);
            fg.addColorStop(0,   'rgba(255,255,245,' + flashA.toFixed(3) + ')');
            fg.addColorStop(0.3, 'rgba(255,240,180,' + (flashA * 0.8).toFixed(3) + ')');
            fg.addColorStop(0.6, 'rgba(255,180,60,' + (flashA * 0.4).toFixed(3) + ')');
            fg.addColorStop(1,   'rgba(255,80,20,0)');
            ctx.fillStyle = fg;
            ctx.beginPath();
            ctx.arc(hx, hy, flashR, 0, 6.2832);
            ctx.fill();

            ctx.restore();
        }

        function spawnImpactParticles(x, y) {
            for (let i = 0; i < V.impactParticles; i++) {
                const ang = Math.random() * 6.2832;
                const spd = 40 + Math.random() * 100;
                const type = Math.random() < 0.35 ? 2 : (Math.random() < 0.55 ? 0 : 1);
                spawnParticle(
                    x, y,
                    Math.cos(ang) * spd, Math.sin(ang) * spd,
                    type === 1 ? 3 + Math.random() * 4 : 1 + Math.random() * 1.8,
                    0.15 + Math.random() * 0.2,
                    255, 200 + Math.random() * 55 | 0, 80 + Math.random() * 100 | 0,
                    type
                );
            }
        }

        // ── Main render loop ──
        function renderLoop(now) {
            _rafId = 0;
            if (!ctx || !boardRef) return;
            const dt = Math.min(0.05, (_lastFrameTime ? (now - _lastFrameTime) / 1000 : 0.016));
            _lastFrameTime = now;

            resizeCanvas();
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.save();
            ctx.scale(dpr, dpr);

            // Update particles
            for (let j = 0; j < particles.length; j++) {
                const p = particles[j];
                if (p.life <= 0) continue;
                p.x += p.vx * dt;
                p.y += p.vy * dt;
                p.vx *= V.particleFriction;
                p.vy *= V.particleFriction;
                p.life -= dt;
            }

            // Render trails
            let hasActive = false;
            for (let i = trails.length - 1; i >= 0; i--) {
                const tr = trails[i];

                if (tr.phase === 'impact') {
                    tr.phaseTime += dt;
                    renderImpact(tr, now);
                    if (tr.phaseTime >= V.impactDuration) {
                        tr.fading = true;
                        tr.phase = 'fade';
                        tr.fadeAlpha = 1;
                    }
                    hasActive = true;
                    continue;
                }

                if (tr.phase === 'fade') {
                    tr.fadeAlpha -= dt * V.fadeSpeed;
                    if (tr.fadeAlpha <= 0) { tr.alive = false; tr.fading = false; continue; }
                }

                // Charge phase: glow на месте, ракета не двигается
                if (tr.phase === 'charge') {
                    tr.phaseTime += dt;
                    tr.chargeGlow = Math.min(1, tr.phaseTime / V.chargeDuration);
                    // Рисуем только charge-glow (без trail)
                    if (hist_len(tr) > 0) {
                        const cx = tr.lastX, cy = tr.lastY;
                        const cw = tr.spriteSize * 0.4 * tr.chargeGlow;
                        ctx.save();
                        ctx.globalCompositeOperation = 'lighter';
                        ctx.globalAlpha = tr.chargeGlow * 0.5;
                        const cg = ctx.createRadialGradient(cx, cy, 0, cx, cy, cw);
                        cg.addColorStop(0, 'rgba(255,240,180,1)');
                        cg.addColorStop(0.5, 'rgba(255,160,50,0.6)');
                        cg.addColorStop(1, 'rgba(255,80,20,0)');
                        ctx.fillStyle = cg;
                        ctx.beginPath();
                        ctx.arc(cx, cy, cw, 0, 6.2832);
                        ctx.fill();
                        ctx.restore();
                    }
                    hasActive = true;
                    continue;
                }

                if (tr.alive || tr.history.length > 0) {
                    renderTrail(tr, now);
                    hasActive = true;
                }

                if (!tr.alive && !tr.fading && tr.history.length > 0) {
                    tr.history.length = 0;
                }
            }

            ctx.restore();

            // Compact particles periodically
            if (now % 2000 < 16) {
                for (let i = particles.length - 1; i >= 0; i--) {
                    if (particles[i].life <= 0) particles.splice(i, 1);
                }
            }

            if (hasActive) _rafId = requestAnimationFrame(renderLoop);
        }

        function hist_len(tr) { return tr.history.length; }

        function startLoop() {
            if (!_rafId) { _lastFrameTime = 0; _rafId = requestAnimationFrame(renderLoop); }
        }

        return {
            ensureCanvas,
            createTrail,
            feedPosition,
            startImpact,
            destroyTrail,
            spawnTrailParticles,
            spawnLaunchBurst,
            spawnImpactParticles,
            startLoop,
            trails,
            particles
        };
    })();

    /**
     * Залп ракет. reachable строится из preReachable (если задан) или на лету.
     * collectOnly: не лопает тайлы, только собирает клетки в cellsCollector.
     * @param {Array<{row,col,angle,img?,delay?}>} shots
     * @param {{paintCarpet?,originR?,originC?,flightMs?,popTiles?,onDone?,visitedPaint?,
     *          preReachable?,collectOnly?,cellsCollector?,easing?}} opts
     */
    function launchRocketBarrage(shots, opts) {
        if (!boardEl || !shots || !shots.length) {
            if (opts && opts.onDone) opts.onDone();
            return;
        }
        opts = opts || {};
        const paintCarpet = !!opts.paintCarpet;
        const popTiles = opts.popTiles !== false;
        const flightMs = Math.max(200, opts.flightMs || ROCKET_FLIGHT_MS);
        const originR = opts.originR != null ? opts.originR : shots[0].row;
        const originC = opts.originC != null ? opts.originC : shots[0].col;
        const visitedPaint = opts.visitedPaint || new Set();
        const onDone = typeof opts.onDone === 'function' ? opts.onDone : null;
        const collectOnly = !!opts.collectOnly;
        const cellsCollector = opts.cellsCollector || null;

        // Canvas VFX overlay
        _rvfx.ensureCanvas(boardEl);

        // старт: ковёр под эпицентром сразу
        if (paintCarpet && !visitedPaint.has(key(originR, originC))) {
            visitedPaint.add(key(originR, originC));
            try { spreadCarpetAt(originR, originC, originR, originC); } catch (e) {}
        }

        const cellWidth = Math.max(8, boardEl.offsetWidth / COLS);
        const cellHeight = Math.max(8, boardEl.offsetHeight / ROWS);
        const cellMin = Math.min(cellWidth, cellHeight);
        const spriteSize = Math.max(28, cellMin * 1.22);
        const boardSpan = Math.max(boardEl.offsetWidth, boardEl.offsetHeight) * 1.2;
        const defaultEaseOutCubic = t => 1 - Math.pow(1 - t, 3);
        const easing = typeof opts.easing === 'function' ? opts.easing : defaultEaseOutCubic;

        const projectiles = [];
        shots.forEach((shot, idx) => {
            const angle = shot.angle;
            const isRow = Math.abs(angle) !== 90;
            const img = shot.img || (isRow ? 'rocketRow.webp' : 'rocketCol.webp');
            const startX = (shot.col + 0.5) * cellWidth;
            const startY = (shot.row + 0.5) * cellHeight;
            const rad = angle * Math.PI / 180;
            const endX = startX + Math.cos(rad) * boardSpan;
            const endY = startY + Math.sin(rad) * boardSpan;
            const rot = rocketSpriteRot(angle);
            const delay = shot.delay != null ? shot.delay : 0;

            // Луч клеток: из preReachable (фиксированный) или вычисляем на лету
            let reachable;
            if (opts.preReachable && opts.preReachable[idx]) {
                reachable = opts.preReachable[idx];
            } else {
                reachable = new Set([key(shot.row, shot.col)]);
                const dR = Math.round(Math.sin(rad));
                const dC = Math.round(Math.cos(rad));
                let rr = shot.row + dR, cc = shot.col + dC;
                while (rr >= 0 && rr < ROWS && cc >= 0 && cc < COLS) {
                    if (!isInCurrentScrollPhase(rr, cc)) break;
                    if (!isPlayableCell(rr, cc)) { rr += dR; cc += dC; continue; }
                    reachable.add(key(rr, cc));
                    const hit = grid[rr] && grid[rr][cc];
                    if (hit && (hit.type === 'cookie' ||
                        (window.Match3Elements && window.Match3Elements.absorbsRocket(hit.type)))) break;
                    rr += dR; cc += dC;
                }
            }

            // DOM: только обёртка + img (хвост на Canvas)
            const flyer = makeRocketFlyer(img, spriteSize);
            flyer.wrap.style.left = startX + 'px';
            flyer.wrap.style.top = startY + 'px';
            flyer.wrap.style.transform =
                'translate(-50%,-50%) rotate(' + rot + 'deg) scale(0.7)';
            flyer.wrap.style.opacity = '1';
            boardEl.appendChild(flyer.wrap);

            // Canvas trail instance
            const vfxTrail = _rvfx.createTrail(angle, spriteSize, startX, startY);
            _rvfx.trails.push(vfxTrail);
            _rvfx.startLoop();

            projectiles.push({
                wrap: flyer.wrap,
                vfxTrail,
                startX, startY, endX, endY, rot, angle,
                isRow, delay,
                lastR: shot.row,
                lastC: shot.col,
                lastKey: key(shot.row, shot.col),
                reachable,
                started: false,
                lastSpeed: 0
            });
        });

        const t0 = performance.now();
        const chargeMs = ROCKET_VFX.chargeDuration * 1000;
        const hitCell = (trRow, trCol, reachable) => {
            const k = key(trRow, trCol);
            if (reachable && !reachable.has(k)) return;
            if (cellsCollector) cellsCollector.add(k);
            if (!collectOnly && popTiles) {
                try { rocketPopTile(trRow, trCol); } catch (e) {}
            }
            if (paintCarpet && !visitedPaint.has(k)) {
                visitedPaint.add(k);
                try { spreadCarpetAt(trRow, trCol, originR, originC); } catch (e) {}
            }
        };

        function frame(now) {
            let allDone = true;

            for (let i = 0; i < projectiles.length; i++) {
                const p = projectiles[i];
                const rawLocal = now - t0 - p.delay;
                if (rawLocal < 0) {
                    allDone = false;
                    p.wrap.style.opacity = '0';
                    continue;
                }

                p.wrap.style.opacity = '1';

                // ═══ CHARGE PHASE ═══
                const chargeT = Math.min(1, rawLocal / chargeMs);
                if (chargeT < 1) {
                    allDone = false;
                    // Scale bump: 0.7 → chargeScaleBump → 0.7
                    const cs = chargeT < 0.5
                        ? 0.7 + (ROCKET_VFX.chargeScaleBump - 0.7) * (chargeT * 2)
                        : ROCKET_VFX.chargeScaleBump - (ROCKET_VFX.chargeScaleBump - 0.7) * ((chargeT - 0.5) * 2);
                    p.wrap.style.left = p.startX.toFixed(1) + 'px';
                    p.wrap.style.top = p.startY.toFixed(1) + 'px';
                    p.wrap.style.transform =
                        'translate(-50%,-50%) rotate(' + p.rot + 'deg) scale(' + cs.toFixed(3) + ')';
                    // Feed position for charge glow (stationary)
                    if (!p.started) {
                        p.started = true;
                        _rvfx.feedPosition(p.vfxTrail, p.startX, p.startY, now);
                        _rvfx.spawnLaunchBurst(p.startX, p.startY);
                    }
                    continue;
                }

                // ═══ LAUNCH: первый кадр после charge ═══
                if (p.started && p.vfxTrail.phase === 'charge') {
                    p.vfxTrail.phase = 'flight';
                    // Вычисляем flightStart так, чтобы на ЭТОМ кадре уже была ненулевая flightLocal
                    p.flightStart = now - 16;
                    // Стартовая клетка (эпицентр) — hitCell до движения, чтобы не пропустить
                    hitCell(p.lastR, p.lastC, p.reachable);
                }

                // ═══ FLIGHT PHASE ═══
                const flightLocal = Math.max(1, now - p.flightStart);
                const t = Math.min(1, flightLocal / flightMs);
                if (t < 1) allDone = false;
                const e = easing(t);
                const scale = t < 0.08 ? 0.7 + t * 4.5 : (t > 0.92 ? 1.05 - (t - 0.92) * 1.5 : 1.05);
                const px = p.startX + (p.endX - p.startX) * e;
                const py = p.startY + (p.endY - p.startY) * e;

                // DOM
                p.wrap.style.left = px.toFixed(1) + 'px';
                p.wrap.style.top = py.toFixed(1) + 'px';
                p.wrap.style.transform =
                    'translate(-50%,-50%) rotate(' + p.rot + 'deg) scale(' + scale.toFixed(3) + ')';

                // Canvas VFX
                _rvfx.feedPosition(p.vfxTrail, px, py, now);
                const speed = Math.hypot(px - p.startX, py - p.startY) / Math.max(0.001, flightLocal / 1000);
                p.lastSpeed = speed;
                _rvfx.spawnTrailParticles(p.vfxTrail, px, py, speed, 0.016);

                // Клетки по пути (clamp к доске, чтобы крайние клетки попадали)
                const rawRow = Math.floor(py / cellHeight);
                const rawCol = Math.floor(px / cellWidth);
                const trRow = Math.max(0, Math.min(ROWS - 1, rawRow));
                const trCol = Math.max(0, Math.min(COLS - 1, rawCol));
                const k = key(trRow, trCol);
                if (k === p.lastKey) continue;
                if (p.isRow && trRow === p.lastR && trCol !== p.lastC) {
                    const step = trCol > p.lastC ? 1 : -1;
                    for (let c = p.lastC + step; c !== trCol; c += step) hitCell(trRow, c, p.reachable);
                } else if (!p.isRow && trCol === p.lastC && trRow !== p.lastR) {
                    const step = trRow > p.lastR ? 1 : -1;
                    for (let r = p.lastR + step; r !== trRow; r += step) hitCell(r, trCol, p.reachable);
                }
                p.lastKey = k;
                p.lastR = trRow;
                p.lastC = trCol;
                hitCell(trRow, trCol, p.reachable);
            }

            if (!allDone) {
                requestAnimationFrame(frame);
            } else {
                // Impact phase
                for (let i = 0; i < projectiles.length; i++) {
                    const p = projectiles[i];
                    _rvfx.startImpact(p.vfxTrail);
                    _rvfx.spawnImpactParticles(p.vfxTrail.lastX, p.vfxTrail.lastY);
                    p.wrap.style.transition = 'opacity 0.1s ease-out';
                    p.wrap.style.opacity = '0';
                }
                setTimeout(() => {
                    for (let i = 0; i < projectiles.length; i++) {
                        try { projectiles[i].wrap.remove(); } catch (e) {}
                    }
                }, 130);
                if (onDone) onDone();
            }
        }
        requestAnimationFrame(frame);
    }

    function animateRocketEffect(row, col, isRowDirection, carryCarpet) {
        if (!boardEl) return;

        const rocketTile = grid[row] && grid[row][col];
        if (rocketTile && !rocketTile._dead && rocketTile.el &&
            (rocketTile.type === 'rocketRow' || rocketTile.type === 'rocketCol')) {
            rocketTile.el.style.opacity = '0';
        }

        const paintCarpet = !!(carryCarpet || (carpetGrid[row] && carpetGrid[row][col]));
        const shots = isRowDirection
            ? [
                { row, col, angle: 0, img: 'rocketRow.webp' },
                { row, col, angle: 180, img: 'rocketRow.webp' }
              ]
            : [
                { row, col, angle: 90, img: 'rocketCol.webp' },
                { row, col, angle: -90, img: 'rocketCol.webp' }
              ];

        launchRocketBarrage(shots, {
            paintCarpet,
            originR: row,
            originC: col,
            flightMs: ROCKET_FLIGHT_MS,
            popTiles: true
        });
    }

    /**
     * Бомба + ракета: два последовательных залпа — горизонтальный → вертикальный.
     * Архитектура (ТЗ v2):
     *   0. Pre-calculate ВСЕ 12 траекторий ОДИН РАЗ (Grid не мутирует).
     *   1. Горизонтальный залп: 6 ракет (3← + 3→) параллельно, delay=0.
     *   2. Пауза BOMB_ROCKET_PHASE_GAP_MS (100ms).
     *   3. Вертикальный залп: 6 ракет (3↑ + 3↓) параллельно, delay=0.
     *   4. onComplete(cellsCollector) — ВСЕ 12 ракет завершены.
     *
     * Параметры тайминга (константы выше):
     *   BOMB_ROCKET_FLIGHT_MS    — время полёта каждой ракеты (500ms)
     *   BOMB_ROCKET_PHASE_GAP_MS — пауза между залпами (100ms)
     *   BOMB_ROCKET_EASING       — кривая разгона ракет
     *
     * @param {number} row  — строка бомбы (эпицентр)
     * @param {number} col  — столбец бомбы
     * @param {boolean} carryCarpet — ковёр на бомбе/ракете
     * @param {function} onComplete — callback(Set) после завершения всех фаз
     */
    function animateBombRocketCombo(row, col, carryCarpet, onComplete) {
        if (!boardEl) return;
        triggerBoardShake('shake-rocket');

        const paintCarpet = !!carryCarpet;
        const visitedPaint = new Set();
        const cellsCollector = new Set();

        // Тихая центровая вспышка
        spawnCenterFlash(row, col);

        // ШАГ 1: Рассчитать ВСЕ 12 траекторий ОДИН РАЗ
        const hShots = [];
        const hReachable = [];
        for (let dr = -1; dr <= 1; dr++) {
            const rr = row + dr;
            if (rr < 0 || rr >= ROWS) continue;
            hShots.push({ row: rr, col, angle: 180, img: 'rocketRow.webp', delay: 0 });
            hReachable.push(computeReachable(rr, col, 180));
            hShots.push({ row: rr, col, angle: 0,   img: 'rocketRow.webp', delay: 0 });
            hReachable.push(computeReachable(rr, col, 0));
        }

        const vShots = [];
        const vReachable = [];
        for (let dc = -1; dc <= 1; dc++) {
            const cc = col + dc;
            if (cc < 0 || cc >= COLS) continue;
            vShots.push({ row, col: cc, angle: -90, img: 'rocketCol.webp', delay: 0 });
            vReachable.push(computeReachable(row, cc, -90));
            vShots.push({ row, col: cc, angle: 90,  img: 'rocketCol.webp', delay: 0 });
            vReachable.push(computeReachable(row, cc, 90));
        }

        const base = {
            paintCarpet,
            originR: row,
            originC: col,
            flightMs: BOMB_ROCKET_FLIGHT_MS,
            popTiles: false,
            visitedPaint,
            collectOnly: true,
            cellsCollector,
            easing: BOMB_ROCKET_EASING
        };

        // ШАГ 2: горизонтальный залп → пауза → вертикальный → onComplete
        launchRocketBarrage(hShots, {
            ...base,
            preReachable: hReachable,
            onDone: () => {
                triggerBoardShake('shake-mild');
                setTimeout(() => {
                    launchRocketBarrage(vShots, {
                        ...base,
                        preReachable: vReachable,
                        onDone: () => {
                            if (onComplete) onComplete(cellsCollector);
                        }
                    });
                }, BOMB_ROCKET_PHASE_GAP_MS);
            }
        });
    }

    /** Тихая центровая вспышка — маленькая вспышка без «лап» */
    function spawnCenterFlash(row, col) {
        if (!boardEl) return;
        const cellWidth = Math.max(8, boardEl.offsetWidth / COLS);
        const cellHeight = Math.max(8, boardEl.offsetHeight / ROWS);
        const x = (col + 0.5) * cellWidth;
        const y = (row + 0.5) * cellHeight;

        // Маленькая яркая вспышка
        const flash = document.createElement('div');
        flash.style.cssText =
            'position:absolute;left:' + x + 'px;top:' + y + 'px;' +
            'width:16px;height:16px;border-radius:50%;pointer-events:none;z-index:130;' +
            'transform:translate(-50%,-50%) scale(0.3);' +
            'background:radial-gradient(circle,#fff 0%,rgba(255,240,180,0.9) 40%,rgba(255,180,60,0.4) 70%,transparent 100%);' +
            'animation:m3CenterFlash 0.3s ease-out forwards;';
        boardEl.appendChild(flash);
        setTimeout(() => { try { flash.remove(); } catch (e) {} }, 320);

        // 6-8 искр из центра
        for (let i = 0; i < 6; i++) spawnRocketSpark(x, y, i * 60);
    }

    // Проверяет, является ли тип фишки целью уровня (нужна для «улетает в счётчик» при ракете)
    function isGoalChipType(type) {
        if (!type) return false;
        if (dualGoals && dualGoals.length) {
            return dualGoals.some(g => g.type === type);
        }
        return String(targetType || '').trim().toLowerCase() === String(type).trim().toLowerCase();
    }

    // «Лопание» фишки при пролёте ракеты: мгновенный взрыв + пометка _rocketPopped,
    // чтобы runClearChain не дублировал VFX, но корректно убрал фишку и посчитал цели.
    // Бустеры и препятствия не трогаем вручную — их активирует/обработает clearAndContinue.
    function rocketPopTile(r, c) {
        if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return;
        if (!isInCurrentScrollPhase(r, c)) return;
        const t = grid[r] && grid[r][c];
        if (!t || t._dead || t._rocketPopped) return;
        if (isSpecial(t.type)) return;
        if (t.type === 'donut' || t.type === 'soapFoamer' || t.type === 'appleDish' ||
            t.type === 'appleDishPart' || t.type === 'ringCase' || t.type === 'cookie') return;
        if (isStaticLayeredObstacle(t.type)) return;
        if (t.frozen || t.chained || t.webbed) return;
        t._rocketPopped = true;

        // ── Цель-фишка (heart / stake / dualGoal): не лопается,
        //    а сразу улетает в счётчик ──
        const isGoalTile = isGoalChipType(t.type);
        if (isGoalTile) {
            t._goalFlown = true;
            flyTileToGoal(r, c, t.type);
            // Прячем оригинал сразу — позиция уже прочитана, копия летит.
            // runClearChain потом корректно удалит элемент из DOM.
            if (t.el) { t.el.style.opacity = '0'; t.el.style.pointerEvents = 'none'; }
            return;
        }

        const isNormalChip = ALL_COLOR_IDS().includes(t.type) && !isSpecial(t.type) && t.type !== 'coin';
        if (isNormalChip) {
            spawnCollapseBalls(r, c, t.type);
        } else {
            spawnMatchParticles(r, c, t.type);
        }
        if (t.el) t.el.classList.add('tile-pop');
        playSfx('pop');
    }

    // Радуга: поочерёдный обволакивающий дым (зелёный / фиолетовый).
    // Мягкие облака по кривой + «туман» вокруг цели — без лазерных линий.
    const RAINBOW_FX_MS = 920;

    /** Точка на кубической Безье (t ∈ 0..1). */
    function cubicBezierPoint(sx, sy, c1x, c1y, c2x, c2y, ex, ey, t) {
        const u = 1 - t;
        const tt = t * t;
        const uu = u * u;
        const uuu = uu * u;
        const ttt = tt * t;
        return {
            x: uuu * sx + 3 * uu * t * c1x + 3 * u * tt * c2x + ttt * ex,
            y: uuu * sy + 3 * uu * t * c1y + 3 * u * tt * c2y + ttt * ey
        };
    }

    /**
     * Smooth path: S-дымка к цели + мягкая спираль обволакивания
     * (только cubic, без ломаных L — иначе «зубы» на дыме).
     */
    function buildRainbowSmokeCurve(sx, sy, ex, ey, side, cellW, cellH) {
        // fallback-линия, если координаты битые
        if (![sx, sy, ex, ey].every(v => typeof v === 'number' && isFinite(v))) {
            return {
                pts: [{ x: 0, y: 0 }, { x: 1, y: 1 }],
                c1x: 0, c1y: 0, c2x: 1, c2y: 1,
                flyEndIdx: 1
            };
        }
        const dx = ex - sx;
        const dy = ey - sy;
        const dist = Math.max(1, Math.hypot(dx, dy));
        const ux = dx / dist;
        const uy = dy / dist;
        const px = -uy * side;
        const py = ux * side;
        const cw = Math.max(8, cellW || 40);
        const ch = Math.max(8, cellH || 40);
        const wave = Math.min(dist * 0.38, Math.max(cw, ch) * 1.05);

        const c1x = sx + dx * 0.25 + px * wave;
        const c1y = sy + dy * 0.25 + py * wave;
        const c2x = sx + dx * 0.72 + px * (-wave * 0.55);
        const c2y = sy + dy * 0.72 + py * (-wave * 0.55);

        // точки: полёт + 1.2 витка спирали вокруг цели
        const pts = [];
        const flySteps = 14;
        for (let i = 0; i <= flySteps; i++) {
            pts.push(cubicBezierPoint(sx, sy, c1x, c1y, c2x, c2y, ex, ey, i / flySteps));
        }
        const baseAng = Math.atan2(sy - ey, sx - ex);
        const wr0 = Math.min(cw, ch) * 0.52;
        const wrapSteps = 16;
        const turns = 1.25;
        for (let i = 1; i <= wrapSteps; i++) {
            const t = i / wrapSteps;
            const ang = baseAng + side * t * turns * Math.PI * 2;
            // сначала чуть шире (обволакивает), потом мягко сжимается
            const rr = wr0 * (0.92 + 0.18 * Math.sin(t * Math.PI) - t * 0.28);
            pts.push({
                x: ex + Math.cos(ang) * rr,
                y: ey + Math.sin(ang) * rr
            });
        }
        return { pts, c1x, c1y, c2x, c2y, flyEndIdx: flySteps };
    }

    /** SVG path через точки (сглаженные quadratic midpoints). */
    function pointsToSmoothPath(pts) {
        if (!pts || !pts.length) return '';
        const safe = pts.filter(p => p && isFinite(p.x) && isFinite(p.y));
        if (!safe.length) return '';
        if (safe.length === 1) return `M ${safe[0].x.toFixed(1)} ${safe[0].y.toFixed(1)}`;
        let d = `M ${safe[0].x.toFixed(1)} ${safe[0].y.toFixed(1)}`;
        for (let i = 1; i < safe.length - 1; i++) {
            const xc = (safe[i].x + safe[i + 1].x) / 2;
            const yc = (safe[i].y + safe[i + 1].y) / 2;
            d += ` Q ${safe[i].x.toFixed(1)} ${safe[i].y.toFixed(1)} ${xc.toFixed(1)} ${yc.toFixed(1)}`;
        }
        const last = safe[safe.length - 1];
        d += ` T ${last.x.toFixed(1)} ${last.y.toFixed(1)}`;
        return d;
    }

    function animateRainbowTentacles(fromRow, fromCol, targets, color, rainbowTile) {
        if (!boardEl) return;
        hitStop(HIT_STOP_MS);
        setTimeout(() => triggerBoardShake('shake-rainbow'), HIT_STOP_MS);
        const { x: startX, y: startY, cw: cellWidth, ch: cellHeight } = cellCenterPx(fromRow, fromCol);
        const boardW = boardEl.clientWidth || (cellWidth * COLS);
        const boardH = boardEl.clientHeight || (cellHeight * ROWS);
        const cellSize = Math.min(cellWidth, cellHeight);

        // 1) Шар: прячем статичный спрайт, сверху — гифка активации
        const ball = rainbowTile || (grid[fromRow] && grid[fromRow][fromCol]);
        if (ball && ball.el && !ball._dead) {
            ball.el.classList.add('rainbow-activate', 'rainbow-igniting');
            setTimeout(() => {
                if (ball.el) ball.el.classList.remove('rainbow-activate', 'rainbow-igniting');
            }, RAINBOW_FX_MS + 80);
        }

        // 2) GIF + дым по краям (как Homescapes rim-smoke) + кокон/орбиты → схлоп
        const gifSrc = 'images/rainbow_ignite.gif?t=' + Date.now();
        const ignite = document.createElement('div');
        ignite.className = 'm3-projectile m3-sprite m3-rainbow-ignite';
        ignite.style.left = startX + 'px';
        ignite.style.top = startY + 'px';
        ignite.style.transition = 'none';
        ignite.style.transform = 'translate(-50%, -50%) scale(1.05)';

        // слой «дыма по контуру» — размытая копия гифки (как rim-light в HS)
        const rimGhost = document.createElement('img');
        rimGhost.className = 'rainbow-rim-ghost';
        rimGhost.src = gifSrc;
        rimGhost.alt = '';
        rimGhost.draggable = false;
        ignite.appendChild(rimGhost);

        // плотное кольцо дыма прямо по краю шара
        const rimRing = document.createElement('div');
        rimRing.className = 'rainbow-rim-ring';
        ignite.appendChild(rimRing);

        // мягкий внешний ореол
        const rimOuter = document.createElement('div');
        rimOuter.className = 'rainbow-rim-outer';
        ignite.appendChild(rimOuter);

        const igniteImg = document.createElement('img');
        igniteImg.className = 'rainbow-ignite-core';
        igniteImg.src = gifSrc;
        igniteImg.alt = '';
        igniteImg.draggable = false;
        ignite.appendChild(igniteImg);
        boardEl.appendChild(ignite);

        const localFx = [];
        // кокон-туман (кольцо, мягко обнимает шар)
        const cocoon = document.createElement('div');
        cocoon.className = 'rainbow-cocoon';
        cocoon.style.left = startX + 'px';
        cocoon.style.top = startY + 'px';
        cocoon.style.width = (cellSize * 2.55) + 'px';
        cocoon.style.height = (cellSize * 2.55) + 'px';
        boardEl.appendChild(cocoon);
        localFx.push(cocoon);
        requestAnimationFrame(() => cocoon.classList.add('cocoon-on'));

        // орбитальные облачка — кружат близко к краю + чуть дальше
        const orbitN = 9;
        for (let si = 0; si < orbitN; si++) {
            const cloud = document.createElement('div');
            const pal = si % 2 === 0 ? 'violet' : 'green';
            cloud.className = 'rainbow-orbit-smoke rainbow-orbit-' + pal;
            const ang0 = (si / orbitN) * 360;
            // ближе к краю шара (Homescapes: дым «сидит» на силуэте)
            const rad = cellSize * (0.42 + (si % 3) * 0.1);
            const sz = cellSize * (0.75 + (si % 3) * 0.18);
            cloud.style.width = sz + 'px';
            cloud.style.height = sz + 'px';
            cloud.style.left = startX + 'px';
            cloud.style.top = startY + 'px';
            cloud.style.setProperty('--orbit-r', rad + 'px');
            cloud.style.setProperty('--orbit-a0', ang0 + 'deg');
            cloud.style.setProperty('--orbit-dur', (0.95 + (si % 3) * 0.12) + 's');
            cloud.style.animationDelay = (si * 28) + 'ms';
            boardEl.appendChild(cloud);
            localFx.push(cloud);
            requestAnimationFrame(() => cloud.classList.add('orbit-on'));
        }

        // в конце — схлопывание: дым внутрь + шар в точку
        const collapseAt = Math.max(200, RAINBOW_FX_MS - 280);
        setTimeout(() => {
            ignite.classList.add('rainbow-collapse');
            cocoon.classList.add('cocoon-collapse');
            localFx.forEach(el => {
                if (el !== cocoon) el.classList.add('orbit-collapse');
            });
        }, collapseAt);

        setTimeout(() => {
            if (ignite.parentNode) ignite.remove();
            localFx.forEach(el => { if (el.parentNode) el.remove(); });
        }, RAINBOW_FX_MS + 80);

        // 3) Дым к каждой цели по очереди
        const rawList = Array.isArray(targets) ? targets : [];
        // нормализуем {r,c} | {row,col} | [r,c]
        const list = [];
        rawList.forEach((raw) => {
            if (raw == null) return;
            let r, c;
            if (Array.isArray(raw)) { r = raw[0]; c = raw[1]; }
            else { r = raw.r != null ? raw.r : raw.row; c = raw.c != null ? raw.c : raw.col; }
            if (typeof r !== 'number' || typeof c !== 'number' || !isFinite(r) || !isFinite(c)) return;
            list.push({ r, c });
        });
        const n = Math.max(list.length, 1);
        const stagger = n > 1 ? Math.min(52, Math.max(18, 420 / (n - 1))) : 0;
        const streamMs = 420;   // полёт дыма
        const wrapMs = 340;     // обволакивание
        // меньше пуфов на цель, если целей много (производительность)
        const puffsPer = n > 14 ? 4 : (n > 8 ? 5 : 7);

        list.forEach(({ r, c }, idx) => {
            const endX = (c + 0.5) * cellWidth;
            const endY = (r + 0.5) * cellHeight;
            if (!isFinite(endX) || !isFinite(endY) || !isFinite(startX) || !isFinite(startY)) return;
            const delay = 30 + idx * stagger;
            const side = (idx % 2 === 0) ? 1 : -1;
            const palette = (idx % 2 === 0) ? 'green' : 'violet';
            const curve = buildRainbowSmokeCurve(
                startX, startY, endX, endY, side, cellWidth, cellHeight
            );
            const pathD = pointsToSmoothPath(curve.pts);
            // точки полёта: всегда минимум старт → цель
            let flyPts = (curve.pts || []).slice(0, (curve.flyEndIdx | 0) + 1)
                .filter(p => p && isFinite(p.x) && isFinite(p.y));
            if (flyPts.length < 2) {
                flyPts = [
                    { x: startX, y: startY },
                    { x: endX, y: endY }
                ];
            }

            const targetTile = grid[r] && grid[r][c];
            if (targetTile && targetTile.el) {
                setTimeout(() => {
                    if (targetTile.el) {
                        targetTile.el.classList.add('rainbow-target-glow', 'rainbow-target-vibrate');
                        targetTile.el.classList.add(palette === 'green'
                            ? 'rainbow-target-green' : 'rainbow-target-violet');
                    }
                }, delay + streamMs * 0.72);
                setTimeout(() => {
                    if (targetTile.el) {
                        targetTile.el.classList.remove(
                            'rainbow-target-glow', 'rainbow-target-vibrate',
                            'rainbow-target-green', 'rainbow-target-violet'
                        );
                    }
                }, RAINBOW_FX_MS);
            }

            // ── SVG-лента дыма (3 мягких слоя) ──
            const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
            svg.setAttribute('class', `rainbow-smoke rainbow-smoke-${palette}`);
            svg.setAttribute('width', String(boardW));
            svg.setAttribute('height', String(boardH));
            svg.style.cssText = 'position:absolute;left:0;top:0;overflow:visible;pointer-events:none;z-index:99;';

            const layers = [
                { cls: 'rainbow-smoke-haze',  w: Math.max(18, cellSize * 0.55) },
                { cls: 'rainbow-smoke-mid',   w: Math.max(10, cellSize * 0.32) },
                { cls: 'rainbow-smoke-soft',  w: Math.max(5,  cellSize * 0.16) }
            ];
            const paths = layers.map(({ cls, w }) => {
                const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
                p.setAttribute('d', pathD);
                p.setAttribute('class', cls);
                p.setAttribute('stroke-width', String(w));
                p.style.opacity = '0';
                svg.appendChild(p);
                return p;
            });
            boardEl.appendChild(svg);

            let len = 280;
            try { len = paths[1].getTotalLength() || len; } catch (e) { /* */ }
            paths.forEach((p) => {
                p.style.strokeDasharray = String(len);
                p.style.strokeDashoffset = String(len);
            });

            // ── летающие «облачка» по кривой ──
            const puffEls = [];
            for (let pi = 0; pi < puffsPer; pi++) {
                const puff = document.createElement('div');
                puff.className = `rainbow-smoke-puff rainbow-smoke-puff-${palette}`;
                const sz = cellSize * (0.42 + (pi % 3) * 0.12);
                puff.style.width = sz + 'px';
                puff.style.height = sz + 'px';
                puff.style.left = startX + 'px';
                puff.style.top = startY + 'px';
                boardEl.appendChild(puff);
                puffEls.push(puff);
            }

            // ── туман-обволакивание на цели ──
            const wrap = document.createElement('div');
            wrap.className = `rainbow-smoke-wrap rainbow-smoke-wrap-${palette}`;
            wrap.style.left = endX + 'px';
            wrap.style.top = endY + 'px';
            wrap.style.width = (cellSize * 1.55) + 'px';
            wrap.style.height = (cellSize * 1.55) + 'px';
            boardEl.appendChild(wrap);

            // ── wisps (тонкие дымки вокруг) ──
            const wisps = [];
            for (let wi = 0; wi < 3; wi++) {
                const wisp = document.createElement('div');
                wisp.className = `rainbow-smoke-wisp rainbow-smoke-wisp-${palette}`;
                wisp.style.left = endX + 'px';
                wisp.style.top = endY + 'px';
                wisp.style.setProperty('--wisp-rot', `${side * (40 + wi * 55)}deg`);
                wisp.style.setProperty('--wisp-delay', `${wi * 45}ms`);
                boardEl.appendChild(wisp);
                wisps.push(wisp);
            }

            // старт ленты
            setTimeout(() => {
                const ease = 'cubic-bezier(0.18, 0.7, 0.2, 1)';
                paths.forEach((p, li) => {
                    const lag = li * 28;
                    p.style.transition =
                        `stroke-dashoffset ${streamMs + wrapMs - lag}ms ${ease}, opacity 0.22s ease-out`;
                    p.style.strokeDashoffset = '0';
                    p.style.opacity = '1';
                });
            }, delay);

            // пуфы ползут по fly-кривой
            puffEls.forEach((puff, pi) => {
                const puffDelay = delay + pi * (streamMs / (puffsPer + 1));
                setTimeout(() => {
                    if (!puff || !puff.parentNode) return;
                    puff.classList.add('puff-live');
                    const t0 = performance.now();
                    const dur = Math.max(80, streamMs * 0.92);
                    const drift = side * (3 + (pi % 3) * 2);
                    const last = flyPts.length - 1;
                    const step = (now) => {
                        if (!puff.parentNode || last < 0) return;
                        const t = Math.max(0, Math.min(1, (now - t0) / dur));
                        // ease-out
                        const e = 1 - Math.pow(1 - t, 2.2);
                        const idxF = e * last;
                        const i0 = Math.max(0, Math.min(last, Math.floor(idxF)));
                        const i1 = Math.max(0, Math.min(last, i0 + 1));
                        const a = flyPts[i0];
                        const b = flyPts[i1] || a;
                        if (!a || !isFinite(a.x) || !isFinite(a.y)) return;
                        const bx = (b && isFinite(b.x)) ? b.x : a.x;
                        const by = (b && isFinite(b.y)) ? b.y : a.y;
                        const f = idxF - i0;
                        const x = a.x + (bx - a.x) * f + Math.sin(t * Math.PI * 2) * drift;
                        const y = a.y + (by - a.y) * f + Math.cos(t * Math.PI * 1.5) * drift * 0.6;
                        const sc = 0.45 + t * 0.85 + Math.sin(t * Math.PI) * 0.15;
                        const op = t < 0.12 ? t / 0.12 : (t > 0.78 ? (1 - t) / 0.22 : 0.85);
                        puff.style.transform = `translate(-50%, -50%) scale(${sc})`;
                        puff.style.opacity = String(Math.max(0, Math.min(1, op)));
                        puff.style.left = x + 'px';
                        puff.style.top = y + 'px';
                        if (t < 1) requestAnimationFrame(step);
                    };
                    requestAnimationFrame(step);
                }, puffDelay);
            });

            // обволакивание
            setTimeout(() => {
                wrap.classList.add('wrap-on');
                wisps.forEach(w => w.classList.add('wisp-on'));
            }, delay + streamMs * 0.78);

            // финал
            const endAt = Math.min(RAINBOW_FX_MS - 30, delay + streamMs + wrapMs + 40);
            setTimeout(() => {
                paths.forEach((p) => {
                    p.style.transition = 'opacity 0.32s ease-out';
                    p.style.opacity = '0';
                });
                wrap.classList.add('wrap-fade');
                wisps.forEach(w => w.classList.add('wisp-fade'));
                puffEls.forEach(p => {
                    p.style.transition = 'opacity 0.25s ease-out';
                    p.style.opacity = '0';
                });
                spawnMatchParticles(r, c, color || 'coin');
                setTimeout(() => {
                    if (svg.parentNode) svg.remove();
                    if (wrap.parentNode) wrap.remove();
                    wisps.forEach(w => { if (w.parentNode) w.remove(); });
                    puffEls.forEach(p => { if (p.parentNode) p.remove(); });
                }, 300);
            }, endAt);
        });
    }

    // Орбитальное слияние бустеров (ракета+бомба, 💣×2, 🚀×2, 🌈+бустер, 🌈×2 …)
    // Две плоские картинки едут по эллипсу вокруг общего центра; depth (scale/z-index)
    // плавно меняется — поочерёдно выходят вперёд и уходят назад. Без резких скачков.
    const MERGE_ANIM_MS = 480;
    const MERGE_ORBITS = 1.5; // оборотов за анимацию (быстрее, без «тормозов»)

    function specialSpriteFile(type) {
        if (type === 'rocketRow') return 'rocketRow.webp';
        if (type === 'rocketCol') return 'rocketCol.webp';
        if (type === 'bomb') return 'bomb.webp?v=3';
        if (type === 'rainbow') return 'rainbow.webp?v=3';
        if (type === 'plane') return 'plane.webp';
        return null;
    }

    function animateBoosterMerge(a, b) {
        if (!boardEl || !a || !b || !a.el || !b.el) return;
        triggerBoardShake('shake-mild');

        // Прячем исходные фишки — орбитят отдельные спрайты (не ломаем layout сетки)
        a.el.style.display = 'none';
        a.el.style.pointerEvents = 'none';
        b.el.style.display = 'none';
        b.el.style.pointerEvents = 'none';

        const cellW = boardEl.offsetWidth / COLS;
        const cellH = boardEl.offsetHeight / ROWS;
        // Чуть крупнее клетки — сильнее пересекаются при тесной орбите
        const spriteSize = Math.min(cellW, cellH) * 1.08;
        const ax = (a.col + 0.5) * cellW, ay = (a.row + 0.5) * cellH;
        const bx = (b.col + 0.5) * cellW, by = (b.row + 0.5) * cellH;
        const midX = (ax + bx) / 2;
        const midY = (ay + by) / 2;

        // ТЕСНЫЙ эллипс: центры ~0.38–0.45 размера спрайта друг от друга →
        // картинки постоянно перекрываются, «трутся» при смене глубины.
        // (раньше rx ~0.6 клетки — слишком далеко, как два отдельных объекта)
        const rx = spriteSize * 0.20; // полуось X → дистанция центров ≈ 0.40 × size
        const ry = spriteSize * 0.11; // сплюснуто по Y (3D-орбита)

        const makeOrbiter = (type) => {
            const file = specialSpriteFile(type) || 'bomb.webp?v=3';
            const el = document.createElement('div');
            el.className = 'm3-merge-orbiter';
            el.style.width = spriteSize + 'px';
            el.style.height = spriteSize + 'px';
            el.style.backgroundImage = "url('images/" + file + "')";
            el.style.left = midX + 'px';
            el.style.top = midY + 'px';
            boardEl.appendChild(el);
            return el;
        };

        const orbA = makeOrbiter(a.type);
        const orbB = makeOrbiter(b.type);

        const glow = document.createElement('div');
        glow.className = 'm3-merge-orbit-glow';
        glow.style.left = midX + 'px';
        glow.style.top = midY + 'px';
        boardEl.appendChild(glow);

        const flash = document.createElement('div');
        flash.className = 'm3-merge-flash';
        flash.style.left = midX + 'px';
        flash.style.top = midY + 'px';
        boardEl.appendChild(flash);

        // Стартовые фазы: A ближе к своей клетке на эллипсе, B напротив
        const startPhase = Math.atan2((ay - midY) / Math.max(ry, 1), (ax - midX) / Math.max(rx, 1));
        const startTime = performance.now();
        let flashStarted = false;

        const placeOrbiter = (el, ang) => {
            // Параметрический эллипс: x=rx·cos, y=ry·sin
            const x = midX + Math.cos(ang) * rx;
            const y = midY + Math.sin(ang) * ry;
            // Глубина: sin(ang) — плавно −1…+1; >0 = ближе к камере
            const depth = Math.sin(ang);
            const tDepth = (depth + 1) * 0.5; // 0..1
            // «Трение»: когда depth≈0 (боковой проход) — лёгкий наклон + сжатие
            const rub = Math.exp(-(depth * depth) * 6); // 0..1, пик при касании боком
            const scaleX = (0.86 + tDepth * 0.28) * (1 + rub * 0.04);
            const scaleY = (0.86 + tDepth * 0.28) * (1 - rub * 0.06);
            const tilt = Math.sin(ang * 2) * (7 + rub * 5); // покачивание при проходе
            const bright = 0.82 + tDepth * 0.28;
            const shadowY = 1 + tDepth * 5;
            const shadowBlur = 3 + tDepth * 7;
            const shadowAlpha = 0.38 - tDepth * 0.14;
            el.style.left = x.toFixed(2) + 'px';
            el.style.top = y.toFixed(2) + 'px';
            el.style.transform =
                'translate(-50%, -50%) rotate(' + tilt.toFixed(2) + 'deg) ' +
                'scale(' + scaleX.toFixed(4) + ', ' + scaleY.toFixed(4) + ')';
            // z-index непрерывно следует за depth
            el.style.zIndex = String(60 + Math.round(tDepth * 30));
            el.style.filter =
                'brightness(' + bright.toFixed(3) + ') ' +
                'drop-shadow(0 ' + shadowY.toFixed(1) + 'px ' + shadowBlur.toFixed(1) +
                'px rgba(0,0,0,' + shadowAlpha.toFixed(3) + ')) ' +
                'drop-shadow(0 0 ' + (5 + tDepth * 8).toFixed(1) + 'px rgba(255,230,140,' +
                (0.18 + tDepth * 0.32).toFixed(3) + '))';
        };

        function frame(now) {
            const rawT = Math.min(1, (now - startTime) / MERGE_ANIM_MS);
            // Линейный угол = равномерная орбита, без рывков; лёгкий ease только в конце
            const easeEnd = rawT > 0.85
                ? 0.85 + (1 - Math.pow(1 - (rawT - 0.85) / 0.15, 2)) * 0.15
                : rawT;
            const theta = easeEnd * MERGE_ORBITS * Math.PI * 2;

            const angA = startPhase + theta;
            const angB = startPhase + Math.PI + theta;
            placeOrbiter(orbA, angA);
            placeOrbiter(orbB, angB);

            // Вспышка ближе к финалу
            if (!flashStarted && rawT >= 0.82) {
                flashStarted = true;
                flash.classList.add('merge-flash-go');
            }

            if (rawT < 1) {
                requestAnimationFrame(frame);
            } else {
                try { orbA.remove(); } catch (e) {}
                try { orbB.remove(); } catch (e) {}
                try { glow.remove(); } catch (e) {}
                // flash доигрывает сам
                setTimeout(() => { try { flash.remove(); } catch (e) {} }, 420);
                if (a.el) {
                    a.el.classList.remove('merging', 'merge-orbit-src', 'merge-front');
                    a.el.style.display = 'none';
                    a.el.style.opacity = '0';
                    a.el.style.pointerEvents = 'none';
                }
                if (b.el) {
                    b.el.classList.remove('merging', 'merge-orbit-src', 'merge-front');
                    b.el.style.display = 'none';
                    b.el.style.opacity = '0';
                    b.el.style.pointerEvents = 'none';
                }
            }
        }
        // Первый кадр сразу в стартовых позициях
        placeOrbiter(orbA, startPhase);
        placeOrbiter(orbB, startPhase + Math.PI);
        requestAnimationFrame(frame);
    }

    // Вычисление математической зоны поражения (сетки ячеек) для одного конкретного бустера
    function footprintFor(tile){
        const cells = [];
        if(tile.type==='bomb'){
            // Бомба: радиус 2 → область 5×5 (Homescapes)
            for(let dr=-2;dr<=2;dr++) for(let dc=-2;dc<=2;dc++){
                const rr=tile.row+dr, cc=tile.col+dc;
                if(rr>=0&&rr < ROWS&&cc>=0&&cc < COLS) cells.push([rr,cc]);
            }
        } else if(tile.type==='rocketRow' || tile.type==='rocketCol'){
            // Ракета: линия до cookie/absorber (ТЗ: печенье глотает ракету)
            cells.push([tile.row, tile.col]);
            const isRow = tile.type === 'rocketRow';
            const dirs = isRow ? [[0, 1], [0, -1]] : [[1, 0], [-1, 0]];
            dirs.forEach(([dr, dc]) => {
                let rr = tile.row + dr, cc = tile.col + dc;
                while (rr >= 0 && rr < ROWS && cc >= 0 && cc < COLS) {
                    // L6: ракета не уходит в соседнюю фазу
                    if (!isInCurrentScrollPhase(rr, cc)) break;
                    // Дырки (неиграбельные клетки) ракета ПРОЛЕТИВАЕТ,
                    // но cookie/поглотитель останавливают.
                    if (!isPlayableCell(rr, cc)) { rr += dr; cc += dc; continue; }
                    cells.push([rr, cc]);
                    const hit = grid[rr] && grid[rr][cc];
                    if (hit && (
                        hit.type === 'cookie' ||
                        (window.Match3Elements && window.Match3Elements.absorbsRocket(hit.type))
                    )) break;
                    rr += dr; cc += dc;
                }
            });
        } else if(tile.type==='plane'){
            // Самолетик: поражает крестом свою ячейку и 4 соседних перед взлетом
            cells.push([tile.row,tile.col]);
            [[-1,0],[1,0],[0,-1],[0,1]].forEach(([dr,dc])=>{
                const rr=tile.row+dr, cc=tile.col+dc;
                if(rr>=0&&rr < ROWS&&cc>=0&&cc < COLS) cells.push([rr,cc]);
            });
        } else if(tile.type==='rainbow'){
            cells.push([tile.row,tile.col]);
        }
        // L6 scroll: не бьём соседние фазы
        return filterCellsToCurrentPhase(cells);
    }

    /**
     * Зона поражения ОДНОГО бустера.
     * Другие бустеры в зоне НЕ «съедаются» в общий clear — их активирует
     * runClearChain → fireBoosterFromHit (с полной анимацией).
     */
    function computeActivationFootprint(startTile){
        const footprint = new Set();
        if (!startTile) return footprint;
        footprintFor(startTile).forEach(([r, c]) => footprint.add(key(r, c)));
        return footprint;
    }

    /** Сразу убрать спрайт бустера с клетки — дальше идёт FX (полёт/взрыв/гифка). */
    function hideBoosterTileVisual(tile) {
        if (!tile || !tile.el) return;
        tile.el.style.opacity = '0';
        tile.el.style.pointerEvents = 'none';
        tile.el.classList.add('booster-firing-hide');
    }

    /**
     * Цепная активация бустера, когда его задел другой бустер.
     * Без траты хода; с обычной анимацией (бомба/ракета/самолёт/радуга).
     * onDone — когда этот бустер поставил свой clear/полёт в работу.
     */
    function fireBoosterFromHit(tile, onDone) {
        const done = () => { try { if (onDone) onDone(); } catch (e) { console.warn('fireBoosterFromHit done', e); } };
        if (!tile || tile._dead || !isSpecial(tile.type)) { done(); return; }
        if (!grid[tile.row] || grid[tile.row][tile.col] !== tile) { done(); return; }
        // Уже стреляет (свой тап / другая цепь)
        if (tile._firing) { done(); return; }
        // Цепи/паутина: только урон оверлею, не полный запуск
        if (tile.chained || tile.webbed) {
            damageObstacle(tile, tile.row, tile.col, true);
            done();
            return;
        }

        tile._firing = true;
        tile._activating = true;
        // Фишка-картинка на поле пропадает сразу — иначе «висит», пока идёт FX
        hideBoosterTileVisual(tile);
        busy = true;

        if (tile.type === 'plane') {
            startPlaneBoosterAt(tile.row, tile.col, doublePlanesActive ? 2 : 1);
            // plane сам ведёт pendingWork на залп
            done();
            return;
        }
        if (tile.type === 'rainbow') {
            unDimTutorialField();
            const colors = presentColors();
            const color = colors.length ? colors[Math.floor(Math.random() * colors.length)] : null;
            let cells = color ? cellsOfColor(color) : new Set();
            cells.add(key(tile.row, tile.col));
            const targets = [];
            if (color) {
                for (let r = 0; r < ROWS; r++) {
                    for (let c = 0; c < COLS; c++) {
                        if (grid[r][c] && grid[r][c].type === color) targets.push({ r, c });
                    }
                }
            }
            animateRainbowTentacles(tile.row, tile.col, targets, color, tile);
            const forceCarp = !!(carpetGrid[tile.row] && carpetGrid[tile.row][tile.col]);
            setTimeout(() => {
                if (!tile._dead && grid[tile.row] && grid[tile.row][tile.col] === tile) {
                    clearAndContinue(cells, [], null, done, false, forceCarp, true);
                } else {
                    done();
                }
            }, RAINBOW_FX_MS + 40);
            return;
        }
        if (tile.type === 'bomb') {
            unDimTutorialField();
            animateBombEffect(tile.row, tile.col);
            const forceCarp = !!(carpetGrid[tile.row] && carpetGrid[tile.row][tile.col]);
            setTimeout(() => {
                if (tile._dead || !grid[tile.row] || grid[tile.row][tile.col] !== tile) {
                    done();
                    return;
                }
                const cells = computeActivationFootprint(tile);
                clearAndContinue(cells, [], null, done, false, forceCarp, true);
            }, BOMB_INFLATE_MS + 40);
            return;
        }
        if (tile.type === 'rocketRow' || tile.type === 'rocketCol') {
            const forceCarp = !!(carpetGrid[tile.row] && carpetGrid[tile.row][tile.col]);
            animateRocketEffect(tile.row, tile.col, tile.type === 'rocketRow', forceCarp);
            setTimeout(() => {
                if (tile._dead || !grid[tile.row] || grid[tile.row][tile.col] !== tile) {
                    done();
                    return;
                }
                const cells = computeActivationFootprint(tile);
                clearAndContinue(cells, [], null, done, false, forceCarp, true);
            }, ROCKET_FX_TOTAL_MS);
            return;
        }
        done();
    }

// Активация одиночного бустера простым тапом по нему
    function activateStandalone(tile) {
        if (busy) return;
        // Цепной бустер: ТЗ — нельзя тапнуть; только соседний бустер
        if (tile.chained || tile.webbed) {
            pulseToast(tile.chained ? '🔗 Бустер в цепях — взорвите рядом!' : '🕸️ Паутина держит бустер!');
            return;
        }
        hazardDamagedThisTurn = false;
        levelMovesMade++;
        busy = true;
        spendPlayerMove();
        // Помечаем: при clear своей зоны себя убираем, а чужие бустеры — активируем
        tile._firing = true;
        tile._activating = true;
        // ракета/самолёт/бомба: спрайт с клетки уходит сразу (FX — отдельный слой)
        // радуга: animateRainbowTentacles сама рисует гифку поверх
        if (tile.type !== 'rainbow') hideBoosterTileVisual(tile);

        let cells;
        if (tile.type === 'rainbow') {
            // Активация радуги всегда видна — снимаем затемнение туториала
            unDimTutorialField();
            const colors = presentColors();
            const color = colors.length ? colors[Math.floor(Math.random() * colors.length)] : null;
            
            if (color) {
                const targets = [];
                for (let r = 0; r < ROWS; r++) {
                    for (let c = 0; c < COLS; c++) {
                        if (grid[r][c] && grid[r][c].type === color) {
                            targets.push({ r, c });
                        }
                    }
                }
                animateRainbowTentacles(tile.row, tile.col, targets, color, tile);
                cells = cellsOfColor(color);
            } else {
                cells = new Set();
            }
            cells.add(key(tile.row, tile.col));
            pulseToast('🌈 Радуга уничтожает цвет!');
            // Радуга на газоне → forceCarpet на весь цвет
            const forceCarp = !!(carpetGrid[tile.row] && carpetGrid[tile.row][tile.col]);
            
            // Ждём кручение + щупальца
            setTimeout(() => {
                clearAndContinue(cells, [], null, null, false, forceCarp, true);
            }, RAINBOW_FX_MS + 40);
            return;
        } else {
            if (tile.type === 'plane') {
                startPlaneBoosterAt(tile.row, tile.col, doublePlanesActive ? 2 : 1);
                return;
            }

            if (tile.type === 'bomb') {
                // Взрыв бомбы всегда видим — снимаем все слои затемнения туториала
                unDimTutorialField();
                animateBombEffect(tile.row, tile.col);
                cells = computeActivationFootprint(tile);
                const forceCarp = !!(carpetGrid[tile.row] && carpetGrid[tile.row][tile.col]);
                setTimeout(() => {
                    clearAndContinue(cells, [], null, null, false, forceCarp, true);
                }, BOMB_INFLATE_MS + 40);
                return;
            }
            if (tile.type === 'rocketRow') {
                cells = computeActivationFootprint(tile);
                const forceCarp = !!(carpetGrid[tile.row] && carpetGrid[tile.row][tile.col]);
                animateRocketEffect(tile.row, tile.col, true, forceCarp);
                setTimeout(() => {
                    clearAndContinue(cells, [], null, null, false, forceCarp, true);
                }, ROCKET_FX_TOTAL_MS);
                return;
            }
            if (tile.type === 'rocketCol') {
                cells = computeActivationFootprint(tile);
                const forceCarp = !!(carpetGrid[tile.row] && carpetGrid[tile.row][tile.col]);
                animateRocketEffect(tile.row, tile.col, false, forceCarp);
                setTimeout(() => {
                    clearAndContinue(cells, [], null, null, false, forceCarp, true);
                }, ROCKET_FX_TOTAL_MS);
                return;
            }

            cells = computeActivationFootprint(tile);
        }

        clearAndContinue(cells, [], null, null, false, false, true);
    }
// ==========================================================================
    // СИСТЕМА СОЗДАНИЯ ПЛИТОК И DRAG-AND-DROP ОБРАБОТЧИКОВ (Homescapes Physics)
    // ==========================================================================

    function iconFor(type, extraState){
        if (type === 'box') {
            const layers = extraState || 1;
            if (layers === 3) return '📦🔒'; 
            if (layers === 2) return '📦💥'; 
            return '🪵';                      
        }
        if (type === 'vase') {
            const layers = extraState || 1;
            if (layers === 2) return '🏺';   
            return '🏺💥';                    
        }
        // ИСПРАВЛЕНО: Иконка для рулона ковра (имеет 6 слоев прочности)
        if (type === 'carpetRoll') {
            const layers = extraState || 1;
            if (layers >= 5) return '🎀🧻'; // Рулон завязан лентой
            return '🧻'; // Рулон развязан
        }
        // ИСПРАВЛЕНО: Иконка для печенья (3 слоя)
        if (type === 'cookie') {
            const layers = extraState || 1;
            if (layers === 3) return '🍪🍫'; // Шоколадное печенье
            if (layers === 2) return '🍪✨'; // Крошка
            return '🍪'; // Простое печенье
        }
        if (type === 'soapFoamer') return '🧴';
        if (type === 'elementGen') return '⚙️';
        if (type === 'oven') return '🔥';
        if (type === 'phone') return extraState ? '📲' : '📱';
        if (type === 'appleDish') return '🍎';
        if (type === 'appleDishPart') return '';
        // ИСПРАВЛЕНО: Иконки для Коробки-сюрприза (5 уровней прочности)
        if (type === 'surpriseBox') {
            const layers = extraState || 1;
            if (layers === 5) return '🎁⭐'; // Золотая лента
            if (layers === 4) return '🎁🔒'; // Замочек
            if (layers === 3) return '🎁💥'; // Трещина
            if (layers === 2) return '📦🎁'; // Полуоткрытая
            return '📦';                     // Обычная коробка
        }
        // ИСПРАВЛЕНО: Иконки для Орехов (3 уровня прочности)
        if (type === 'nut') {
            const layers = extraState || 1;
            if (layers === 3) return '🌰🔒'; // Сверхпрочная скорлупа
            if (layers === 2) return '🌰💥'; // Треснувший орех
            return '🌰';                     // Обычный орех
        }
        // ИСПРАВЛЕНО: Иконки для Пышной фиолетовой мыльной пены (2 уровня)
        if (type === 'purpleFoam') {
            const layers = extraState || 1;
            if (layers === 2) return '🧼💜'; // Плотная пена
            return '🧼';                     // Обычный пузырь
        }
        // Футляр: картинки ringCase_1/2/3 в CSS; emoji только fallback
        if (type === 'ringCase') {
            if (extraState === 'empty') return '';
            if (extraState === 'ring') return '';
            return ''; // closed — art через CSS
        }
        // ИСПРАВЛЕНО: Иконки для Ленты с бантами (1 уровень)
        if (type === 'ribbon') {
            return '🎀';                     // Красивый бант
        }
        // ИСПРАВЛЕНО: Иконки для Каменных Фигурок (3 уровня)
        if (type === 'stone') {
            const layers = extraState || 1;
            if (layers === 3) return '🗿🔒'; // Необработанный камень
            if (layers === 2) return '🗿💥'; // Треснувший контур фигурки
            return '🗿';                     // Готовая фигурка древнего идола
        }
        // ИСПРАВЛЕНО: Иконки для Плюща (1 уровень)
        if (type === 'ivy') {
            return '🥀';                     // Цепкая ветвь плюща
        }
        // ИСПРАВЛЕНО: Иконки для Пледа (4 уровня сложности)
        if (type === 'plaid') {
            const layers = extraState || 1;
            if (layers === 4) return '🛏️🔒'; // Плотное лоскутное одеяло
            if (layers === 3) return '🛏️💥'; // Распоротый край
            if (layers === 2) return '🛏️✨'; // Нитки
            return '🛏️';                     // Обычное одеялко
        }
        switch(type){
            case 'bomb': return '💣';
            case 'rocketRow': return '🚀';
            case 'rocketCol': return '🚀';
            case 'plane': return '✈️';
            case 'rainbow': return '🌈';
            case 'donut': return '🍩';
            default: return (TYPES.find(t=>t.id===type) || {icon: '❓'}).icon;
        }
    }

    // ----------------------------------------------------------------------
    // КАРТИНКИ ВМЕСТО ЭМОДЗИ (для HUD, тостов, пре-левела, обучения)
    // ----------------------------------------------------------------------
    /** Соответствие type → имя файла PNG (без .webp) */
    const TYPE_IMG_MAP = {
        // базовые фишки
        heart: 'heart', bullet: 'bullet', garlic: 'garlic', stake: 'stake',
        vial: 'vial', coin: 'coin', holy_water: 'vial',
        // бустеры
        bomb: 'bomb', rocketRow: 'rocketRow', rocketCol: 'rocketCol',
        plane: 'plane', rainbow: 'rainbow',
        // препятствия / цели
        box: 'box_1', ice: 'ice_1', donut: 'donut', carpet: 'carpet',
        fuse: 'fuse_1', grate: 'grate_1', vase: 'vase_1', cookie: 'cookie_1', nut: 'nut_1', stone: 'stone_1',
        plaid: 'plaid_1', ivy: 'ivy', cherry: 'berry_blue', phone: 'phone',
        apple: 'apple', oil: 'oil', ring: 'ring', ringCase: 'ringCase_1',
        foam: 'foam', purpleFoam: 'purpleFoam',
        surpriseBox: 'surpriseBox_1', carpetRoll: 'carpetRoll_1',
        ribbon: 'ribbon', chain: 'chain_1',
        // инструменты
        hammer: 'hammer', glove: 'glove', broom: 'broom', weight: 'weight', fan: 'fan',
        // тосты
        hand: 'hand', cat: 'cat', cobweb: 'cobweb', dish: 'dish',
        lock: 'lock', explosion: 'explosion',
        hourglass: 'hourglass', wall: 'wall'
    };

    /** Эмодзи → имя файла (для замены в тостах) */
    const EMOJI_IMG_MAP = {
        '🫀': 'heart', '❤️': 'heart', '🔫': 'bullet', '🧄': 'garlic',
        '🗡️': 'stake', '🧪': 'vial', '💧': 'vial', '💰': 'coin',
        '💣': 'bomb', '🚀': 'rocketRow', '✈️': 'plane', '🌈': 'rainbow',
        '🍩': 'donut', '📦': 'box_1', '🧊': 'ice_1', '🟥': 'carpet',
        '🏺': 'vase_1', '🍪': 'cookie_1', '🌰': 'nut_1', '🗿': 'stone_1',
        '🛏️': 'plaid_1', '🥀': 'ivy', '🍒': 'berry_blue', '📱': 'phone',
        '🍎': 'apple', '🟦': 'jelly_1', '🛢️': 'oil', '💍': 'ring',
        '🧴': 'foam', '🧼': 'purpleFoam', '🎁': 'surpriseBox_1',
        '🧻': 'carpetRoll_1', '🎀': 'ribbon', '🔗': 'chain_1',
        '🔌': 'fuse_2', '🔩': 'grate_2', '🔨': 'hammer', '🧤': 'glove', '🧹': 'broom', '🥌': 'weight',
        '🌪️': 'fan', '👆': 'hand', '🐱': 'cat', '🕸️': 'cobweb',
        '🍽️': 'dish', '🔒': 'lock', '💥': 'explosion',
        '⏳': 'hourglass', '🧱': 'wall',
        '📲': 'phone', '📵': 'phone'
    };

    const TEXT_ICONS = { blinds: '🪟', target: '🎯', generator: '⚙️', shuffle: '🔀' };

    /** Вернуть <img> для типа (с учётом слоёв) */
    function iconHtml(type, layers) {
        let name = TYPE_IMG_MAP[type];
        if (!name) return TEXT_ICONS[type] || TYPES.find(t => t.id === type)?.icon || '❓';
        // для многослойных — подставить номер слоя
        if (layers != null && /_\d+$/.test(name)) {
            name = name.replace(/_\d+$/, '_' + Math.min(layers, 4));
        }
        const ext = (name === 'carpet') ? '.png' : '.webp';
        return '<img src="images/' + name + ext + (ext === '.webp' ? IMG_V : '') + '" class="icon-img" alt="">';
    }

    /** Заменить эмодзи на <img> в тексте */
    function emojisToImages(text) {
        let result = '';
        let i = 0;
        while (i < text.length) {
            const ch = text[i];
            // вариационный селектор (U+FE0F) — пропускаем
            if (ch === '\uFE0F') { i++; continue; }
            const next = text[i + 1] || '';
            let name = null;
            let skip = 1;
            if (next && next !== '\uFE0F') {
                // суррогатная пара, возможно + FE0F (напр. '🗡️' = D83D DDE1 FE0F)
                const pair = ch + next;
                const trio = pair + ((text[i + 2] || '') === '\uFE0F' ? '\uFE0F' : '');
                name = EMOJI_IMG_MAP[trio] || EMOJI_IMG_MAP[pair];
                if (name) skip = EMOJI_IMG_MAP[trio] ? 3 : 2;
            }
            if (!name && next === '\uFE0F') {
                // BMP-символ + FE0F (напр. '❤️' = 2764 FE0F)
                name = EMOJI_IMG_MAP[ch + '\uFE0F'];
                skip = 2;
            }
            if (!name) {
                // одиночный символ
                name = EMOJI_IMG_MAP[ch];
                skip = 1;
            }
            if (name) {
                const ext = (name === 'carpet') ? '.png' : '.webp';
                result += '<img src="images/' + name + ext + (ext === '.webp' ? IMG_V : '') + '" class="icon-img" alt="">';
                i += skip;
            } else {
                result += ch;
                i++;
            }
        }
        return result;
    }
// Применение CSS-классов спецэффектов к бустерам, льду, цепям и вазам на основе их текущего здоровья
// Обновленная функция наложения спецэффектов (БЕЗ ЗАТИРАНИЯ КЛАССОВ)
    function applySpecialClass(t){
        if (!t || !t.el) return;

        if (Object.hasOwn(REGIONAL_OBSTACLES, t.type)) {
            paintEquipment(t);
            return;
        }

        // Футляр: НЕ делаем className=… (сотрёт opening/score и сбросит <img>)
        if (t.type === 'ringCase') {
            paintRingCaseArt(t, t.ringVisual || 'closed');
            if (t.ringOpened) t.el.classList.add('ring-case-opening');
            if (t.hasRing === true) t.el.classList.add('ring-case-score');
            if (t.frozen) t.el.classList.add('frozen', `frozen-${t.frozenLayers}`);
            if (t.chained) t.el.classList.add('chained', `chain-${t.chainedLayers}`);
            return;
        }

        // Сохраняем базовый класс фишки, чтобы не пропадали картинки
        t.el.className = 'tile tile-' + t.type;
        
        if(t.type==='bomb') t.el.classList.add('bomb');
        else if(t.type==='rocketRow') t.el.classList.add('rocket-row');
        else if(t.type==='rocketCol') t.el.classList.add('rocket-col');
        else if(t.type==='plane') t.el.classList.add('plane');
        else if(t.type==='rainbow') t.el.classList.add('rainbow');
        else if(t.type==='box') {
            t.el.classList.add('box', `layer-${t.boxLayers}`);
        }
        else if(t.type==='vase') {
            t.el.classList.add('vase', `layer-${t.vaseLayers}`);
        }
        else if(t.type==='carpetRoll') {
            t.el.classList.add('carpet-roll', `layer-${t.boxLayers}`);
        }
        else if(t.type==='cookie') {
            t.el.classList.add('cookie', `layer-${t.boxLayers}`);
        }
        else if(t.type==='surpriseBox') {
            t.el.classList.add('surprise-box', `layer-${t.boxLayers}`);
        }
        else if(t.type==='nut') {
            t.el.classList.add('nut', `layer-${t.boxLayers}`);
        }
        else if(t.type==='purpleFoam') {
            t.el.classList.add('purple-foam', `layer-${t.boxLayers}`);
        }
        else if(t.type==='soapFoamer') {
            t.el.classList.add('soap-foamer');
            if (t.foamerStun > 0) t.el.classList.add('foamer-stunned');
            if (t.inner) t.inner.innerHTML = t.foamerStun > 0 ? iconHtml('vial') : iconHtml('foam');
        }
        else if(t.type==='elementGen') {
            t.el.classList.add('element-gen');
            if (t.foamerStun > 0) t.el.classList.add('foamer-stunned');
            const prod = t.genProduct || 'cookie';
            const prodIcon = iconHtml(prod, 1);
            if (t.inner) t.inner.innerHTML = t.foamerStun > 0
                ? '💤'
                : `<span class="gen-label">${prodIcon}</span>`;
        }
        else if(t.type==='oven') {
            t.el.classList.add('oven');
            if (t.inner) t.inner.textContent = '🔥';
        }
        else if(t.type==='phone') {
            t.el.classList.add('phone');
            if (t.phoneRinging) t.el.classList.add('phone-ringing');
            else t.el.classList.remove('phone-ringing');
            if (t.inner) t.inner.innerHTML = iconHtml('phone');
        }
        else if(t.type==='appleDish') {
            t.el.classList.add('apple-dish', `apples-${Math.max(0, t.applesLeft|0)}`);
            if (t.inner) t.inner.innerHTML = appleDishInnerHtml(t.applesLeft);
        }
        else if(t.type==='appleDishPart') {
            t.el.classList.add('apple-dish-part');
            if (t.inner) t.inner.textContent = '';
        }
        else if(t.type==='ribbon') {
            t.el.classList.add('ribbon');
        }
        else if(t.type==='stone') {
            t.el.classList.add('stone', `layer-${t.boxLayers}`);
        }
        else if(t.type==='ivy') {
            t.el.classList.add('ivy');
        }
        else if(t.type==='plaid') {
            t.el.classList.add('plaid', `layer-${t.boxLayers}`);
        }
        
        if(t.frozen) t.el.classList.add('frozen', `frozen-${t.frozenLayers}`);
        if(t.chained) t.el.classList.add('chained', `chain-${t.chainedLayers}`);
    }
    // Отрисовка координат + data-атрибуты (нужны для purge «наслоений»)
    function setTilePos(el, row, col){
        if (!el) return;
        /* Фишка 93% ячейки — сдвиг 3.5% для центрирования */
        var offsetX = 100 / COLS * 0.035;
        var offsetY = 100 / ROWS * 0.035;
        el.style.left = (col * 100 / COLS + offsetX) + '%';
        el.style.top = (row * 100 / ROWS + offsetY) + '%';
        el.dataset.row = String(row);
        el.dataset.col = String(col);
    }

    /** Убрать с DOM чужие/мёртвые фишки в клетке (r,c), кроме keepEl */
    function purgeDomAt(row, col, keepEl) {
        if (!boardEl) return;
        boardEl.querySelectorAll(`.tile[data-row="${row}"][data-col="${col}"]`).forEach(el => {
            if (keepEl && el === keepEl) return;
            try { el.remove(); } catch (e) { /* ignore */ }
        });
    }

    /** Мгновенно убрать фишку из логики и DOM (без «призраков» под новыми) */
    function killTile(tile, animated) {
        if (!tile) return;
        tile._dead = true;
        if (!tile.el) return;
        if (animated) {
            // Для обычных цветных фишек VFX уже сделал runClearChain — не дублируем.
            // Бустеры (спец-фишки) тоже удаляем БЕЗ частиц и без clearing-пампа.
            const isNormalChip = ALL_COLOR_IDS().includes(tile.type) && !isSpecial(tile.type) && tile.type !== 'coin';
            if (!isNormalChip && !isSpecial(tile.type)) {
                spawnMatchParticles(tile.row, tile.col, tile.type);
            }
            if (!isSpecial(tile.type)) {
                tile.el.classList.add('clearing');
                tile.el.style.pointerEvents = 'none';
                tile.el.style.zIndex = '40';
                const el = tile.el;
                setTimeout(() => { try { if (el.parentNode) el.remove(); } catch (e) {} }, CLEAR_MS);
            } else {
                // Бустер мгновенно исчезает — без памп-анимации
                try { if (tile.el.parentNode) tile.el.remove(); } catch (e) {}
            }
        } else {
            try { if (tile.el.parentNode) tile.el.remove(); } catch (e) {}
        }
    }

    // Поиск объекта фишки в двумерной матрице grid по её строковому ID
    function findTileById(id){
        for(let r=0;r < ROWS;r++) for(let c=0;c < COLS;c++){
            const t = grid[r][c];
            if(t && t.id===id) return t;
        }
        return null;
    }
    // ==========================================================================
    // СИСТЕМА ИСКУССТВЕННОГО ИНТЕЛЛЕКТА (АВТОМАТИЧЕСКИЕ ПОДСКАЗКИ ХОДОВ)
    // ==========================================================================

    // Сброс таймера ожидания подсказки при любом действии игрока
    function resetHintTimer() {
        clearTimeout(hintTimeout);
        removeCurrentHints(); // Убираем старую подсветку
        if (isTutorialLocked()) return; // Во время туториала автоподсказку не запускаем
        hintTimeout = setTimeout(highlightPossibleMove, 4500); // Запуск таймера на 4.5 секунды
    }

    // Удаление визуального класса покачивания со всех подсказанных ранее фишек
    function removeCurrentHints() {
        document.querySelectorAll('.match-hint').forEach(el => el.classList.remove('match-hint'));
    }

    // Подсветка и запуск анимации покачивания для фишек, составляющих возможный ход
    function highlightPossibleMove() {
        if (busy || activeBooster) return; // Не подсказываем во время анимаций или прицеливания бустером
        if (isTutorialLocked()) return; // Во время туториала подсвечиваем только то, что показывает обучение
        const move = findValidSwapMove();
        if (move) {
            move.a.el.classList.add('match-hint');
            move.b.el.classList.add('match-hint');
        }
    }

    // Собирает ВСЕ валидные свапы (а не первый попавшийся). Для ковровых уровней
    // сразу помечает ходы, чей матч касается ковра (матч с фишкой на ковре
    // стелет ковёр на все клетки матча — такой ход двигает цель уровня).
    function collectValidSwapMoves() {
        const carpetActive = (typeof hasCarpetAt === 'function') &&
            carpetGrid && carpetGrid.some(row => !!(row && row.some(v => v)));
        const moves = [];
        const tryPair = (a, b) => {
            if (!a || !b) return;
            if (campaignLevel && (!isPlayerMovable(a) || !isPlayerMovable(b) || a.type === b.type)) return;
            if (a.type === 'box' || b.type === 'box') return;
            if (a.frozen || b.frozen || a.chained || b.chained) return;
            swapInGrid(a, b); // Виртуально меняем местами
            const runs = collectRuns();
            if (campaignLevel && !runs.length) {
                for (const { row, col, type } of [a, b]) {
                    if (isNotMatchable(type)) continue;
                    for (const dy of [-1, 1]) for (const dx of [-1, 1]) {
                        if (getType(row + dy, col) === type && getType(row, col + dx) === type &&
                            getType(row + dy, col + dx) === type) {
                            runs.push({ cells: [[row, col], [row + dy, col], [row, col + dx], [row + dy, col + dx]] });
                        }
                    }
                }
            }
            swapInGrid(a, b); // Возвращаем обратно
            if (!runs.length) return;
            moves.push({
                a, b,
                touchesCarpet: carpetActive
                    ? runs.some(run => run.cells.some(([r, c]) => hasCarpetAt(r, c)))
                    : false
            });
        };
        // 1. Горизонтальные обмены
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS - 1; c++) {
                if (wallBetween(r, c, r, c + 1)) continue;
                tryPair(grid[r]?.[c], grid[r]?.[c+1]);
            }
        }
        // 2. Вертикальные обмены
        for (let r = 0; r < ROWS - 1; r++) {
            for (let c = 0; c < COLS; c++) {
                if (wallBetween(r, c, r + 1, c)) continue;
                tryPair(grid[r]?.[c], grid[r+1]?.[c]);
            }
        }
        return moves;
    }

    /** Ход-подсказка: случайный из всех валидных; на ковровых уровнях —
     *  в первую очередь из ходов, прирастающих ковёр. */
    function findValidSwapMove() {
        const moves = collectValidSwapMoves();
        if (!moves.length) return null; // Если возможных ходов вообще нет
        if (campaignLevel?.drillSwap && levelMovesMade === 0) {
            const [r, c, y, x] = campaignLevel.drillSwap;
            const drill = moves.find(({ a, b }) =>
                (a.row === r && a.col === c && b.row === y && b.col === x) ||
                (b.row === r && b.col === c && a.row === y && a.col === x));
            if (drill) return drill;
        }
        const advancing = moves.filter(m => m.touchesCarpet);
        const pool = advancing.length ? advancing : moves;
        return pool[(Math.random() * pool.length) | 0];
    }

    /**
     * Пакетная перестановка фишек без purge посередине.
     * Важно: последовательный moveTileTo + purgeDomAt убивает DOM соседей
     * (у них data-row/col ещё старые, пока их самих не сдвинули) — поле «ломается».
     */
    function repositionTilesBatch(placements, animate) {
        if (animate) setBoardTileAnim(true);
        else setBoardTileAnim(false);

        for (let i = 0; i < placements.length; i++) {
            const { tile, r, c } = placements[i];
            if (!tile || tile._dead || !tile.el) continue;
            tile.row = r;
            tile.col = c;
            setTilePos(tile.el, r, c);
        }
        // После того как у всех актуальные data-row/col — чистим дубли/сирот
        purgeAndSnapBoard();
    }

    let reshuffleGuard = 0; // анти-зацикливание auto-reshuffle

    // Перемешивание, когда нет валидных ходов. DOM не пересоздаём — только координаты.
    function reshuffleBoard() {
        if (chainActive || pendingWork > 0 || gravityRunning) return;
        if (reshuffleGuard >= 5) {
            busy = false;
            setBoardTileAnim(true);
            pulseToast('Не удалось найти ход — сделайте другой ход или бустер');
            reshuffleGuard = 0;
            return;
        }

        const positions = [];
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                const t = grid[r] && grid[r][c];
                // Только обычные matchable-фишки: препятствия, бустеры, лёд/цепи — на месте
                if (t && !t._dead && !t.frozen && !t.chained && !isNotMatchable(t.type)) {
                    positions.push({ r, c });
                }
            }
        }
        if (positions.length < 4) {
            busy = false;
            return;
        }

        busy = true;
        reshuffleGuard++;
        pulseToast('🔀 Нет ходов — перемешиваем поле!');

        // Снимок ссылок (до мутации grid)
        const originalTiles = positions.map(p => grid[p.r][p.c]);

        let attempts = 0;
        let shuffledTiles = originalTiles.slice();
        do {
            shuffledTiles = originalTiles.slice();
            for (let i = shuffledTiles.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [shuffledTiles[i], shuffledTiles[j]] = [shuffledTiles[j], shuffledTiles[i]];
            }
            positions.forEach((p, idx) => { grid[p.r][p.c] = shuffledTiles[idx]; });
            attempts++;
            // Нет готовых матчей + есть хотя бы один ход
        } while (attempts < 50 && (collectRuns().length > 0 || !findValidSwapMove()));

        // Без purge mid-pass — иначе соседние фишки стираются из DOM
        const placements = positions.map((p, idx) => ({
            tile: shuffledTiles[idx],
            r: p.r,
            c: p.c
        }));
        repositionTilesBatch(placements, true);
        triggerBoardShake('shake-mild');

        setTimeout(() => {
            // На всякий случай выровнять (дыр после permutации быть не должно)
            settleBoardHard();

            const result = analyzeMatches();
            const hasMatch = result.bombs.length || result.rockets.length ||
                result.rainbows.length || result.squares.length || result.normalCells.size;
            if (hasMatch) {
                // Редкий случай: 50 попыток не убрали матч — разбираем цепочкой
                reshuffleGuard = 0;
                applyResolutionFull(result);
                return;
            }

            if (findValidSwapMove()) {
                reshuffleGuard = 0;
                busy = false;
                setBoardTileAnim(true);
                resetHintTimer();
                return;
            }

            // Ещё нет хода — повтор (ограничен reshuffleGuard)
            busy = false;
            setBoardTileAnim(true);
            if (moves > 0) reshuffleBoard();
            else checkEndConditions();
        }, FALL_MS + 80);
    }

    // Начало перетаскивания фишки пальцем (для мобильных) или мышкой (для ПК)
    function handleDragStart(e, tile) {
        if (busy || activeBooster || tile.type === 'box' || tile.frozen || tile.chained) return;
        // L6: как только тронули фишку — затемнение снимаем
        if (tutorialState && tutorialState.level === 6 && /^l6_/.test(tutorialState.phase || '')) {
            unDimTutorialField();
        }
        if (tutorialState && tutorialState.phase === 'l5_moves_info') {
            pulseToast('Сначала прочитай подсказку 👆');
            return;
        }
        if (tutorialState && (tutorialState.phase === 'l9_pick_hammer' || tutorialState.phase === 'l9_hammer_hit')) {
            pulseToast(tutorialState.phase === 'l9_pick_hammer'
                ? 'Сначала нажми Молот 🔨'
                : 'Ударь Молотом по клетке — не свайп');
            return;
        }
        if (tutorialState && (
            tutorialState.phase === 'l2_doubletap' ||
            tutorialState.phase === 'l3_doubletap' ||
            tutorialState.phase === 'l4_doubletap' ||
            tutorialState.phase === 'l6_bomb_dt'
        )) {
            pulseToast(
                tutorialState.phase === 'l3_doubletap' || tutorialState.phase === 'l6_bomb_dt'
                    ? 'Дважды нажми на бомбу 💣'
                    : tutorialState.phase === 'l4_doubletap' ? 'Дважды нажми на самолётик ✈️'
                        : 'Дважды нажми на ракету 🚀'
            );
            return;
        }
        if (isTutorialForcedSwapPhase() && tutorialState.forced) {
            const f = tutorialState.forced;
            const ok =
                (tile.row === f.r1 && tile.col === f.c1) ||
                (tile.row === f.r2 && tile.col === f.c2);
            if (!ok) {
                pulseToast('Сделай ход, как показывает рука 👆');
                return;
            }
            // L1+: как только тронули нужную фишку — поле светлеет (как L3–L6)
            unDimTutorialField();
        }
        dragActiveTile = tile;

        // L3: как только игрок схватил бомбу — все слои затемнения сразу пропадают
        // L4: то же для самолётика (l4_launch — свап, l4_doubletap — дабл-тап)
        // L5: то же для радужного шара (l5_activate — свап)
        if (tile.type === 'bomb' ||
            (tile.type === 'plane' && tutorialState && /^l4_/.test(tutorialState.phase)) ||
            (tile.type === 'rainbow' && tutorialState && /^l5_/.test(tutorialState.phase))) {
            unDimTutorialField();
        }
        
        // Считываем стартовую позицию нажатия в зависимости от типа устройства
        const clientX = e.touches ? e.touches[0].clientX : e.clientX;
        const clientY = e.touches ? e.touches[0].clientY : e.clientY;
        dragStartX = clientX;
        dragStartY = clientY;

        tile.el.classList.add('dragging');
        resetHintTimer(); // Сбрасываем таймер подсказки при активности игрока
    }

    // ИСПРАВЛЕНО: Движение пальца/мыши во время перетаскивания фишки.
    // Раньше эта функция вообще не была подписана ни на один обработчик событий,
    // из-за чего свайпы физически не работали — игра реагировала только на двойной тап.
    // Теперь функция подписана глобально (см. регистрацию ниже) и добавляет визуальное
    // перетаскивание "призрака" фишки за пальцем до момента пересечения порога свайпа.
    const SWIPE_THRESHOLD = 26; // Порог в пикселях, после которого жест засчитывается как свайп
    const DRAG_VISUAL_CLAMP = 34; // Насколько далеко визуально можно "оттянуть" фишку до порога

    function handleDragMove(e) {
        if (!dragActiveTile || busy || chainActive || pendingWork > 0) return;
        
        const clientX = e.touches ? e.touches[0].clientX : e.clientX;
        const clientY = e.touches ? e.touches[0].clientY : e.clientY;
        const dx = clientX - dragStartX;
        const dy = clientY - dragStartY;
        const dist = Math.sqrt(dx * dx + dy * dy);

        // Блокируем скролл страницы пальцем, пока идёт перетаскивание фишки
        if (dist > 4 && e.cancelable) e.preventDefault();

        // Если сдвиг больше порога — фиксируем направление свайпа и запускаем своп
        if (dist > SWIPE_THRESHOLD) { 
            const tile = dragActiveTile;
            let targetRow = tile.row;
            let targetCol = tile.col;

            // Вычисляем, куда был совершен жест: по горизонтали или вертикали
            if (Math.abs(dx) > Math.abs(dy)) {
                if (dx > 0) targetCol++; else targetCol--; // Вправо или влево
            } else {
                if (dy > 0) targetRow++; else targetRow--; // Вниз или вверх
            }

            tile.el.classList.remove('dragging');
            tile.el.style.transition = '';
            tile.el.style.transform = '';
            dragActiveTile = null; // Обнуляем активность перетаскивания сразу, чтобы не задвоить своп

            // Если целевая клетка лежит внутри игрового поля
            if (targetRow >= 0 && targetRow < ROWS && targetCol >= 0 && targetCol < COLS) {
                const partner = grid[targetRow] && grid[targetRow][targetCol];
                // Разрешаем обмен, только если цель не является коробкой, льдом или цепью
                if (partner && isPlayerMovable(partner) && isPlayerMovable(tile) && !busy && !chainActive) {
                    tile.el.classList.remove('selected');
                    if (selected) selected.el.classList.remove('selected');
                    selected = null;
                    ignoreClicksUntil = Date.now() + SWAP_MS + CLEAR_MS + 80;
                    performSwap(tile, partner);
                    return;
                }
            }

            // Некуда свайпать (край поля/препятствие) — упругий отскок фишки на место
            tile.el.classList.add('shake');
            setTimeout(() => tile.el.classList.remove('shake'), 220);
        } else {
            // Визуальное перетаскивание "призрака" фишки за пальцем, ограниченное радиусом ячейки
            const cx = Math.max(-DRAG_VISUAL_CLAMP, Math.min(DRAG_VISUAL_CLAMP, dx));
            const cy = Math.max(-DRAG_VISUAL_CLAMP, Math.min(DRAG_VISUAL_CLAMP, dy));
            dragActiveTile.el.style.transition = 'none';
            dragActiveTile.el.style.transform = `translate(${cx}px, ${cy}px)`;
        }
    }

    // Завершение жеста перетаскивания (отпустили палец/кнопку мыши, не дотянув до порога свайпа)
    function handleDragEnd() {
        if (dragActiveTile) {
            dragActiveTile.el.classList.remove('dragging');
            dragActiveTile.el.style.transition = 'transform .18s cubic-bezier(.34,1.56,.64,1)'; // Упругий отскок
            dragActiveTile.el.style.transform = '';
            dragActiveTile = null;
        }
    }

    // ИСПРАВЛЕНО: Регистрация глобальных обработчиков движения/отпускания — раньше их не было
    // вообще, поэтому handleDragMove/handleDragEnd никогда не вызывались, и свайпы не работали.
    document.addEventListener('mousemove', handleDragMove);
    document.addEventListener('touchmove', handleDragMove, { passive: false });
    document.addEventListener('mouseup', handleDragEnd);
    document.addEventListener('touchend', handleDragEnd);
    document.addEventListener('touchcancel', handleDragEnd);

    // Фабрика создания фишек: генерирует DOM-элемент, рассчитывает слои прочности и вешает обработчики жестов
    function paintEquipment(tile) {
        const isFuse = tile.type === 'fuse';
        tile.el.dataset.layers = String(tile.boxLayers);
        tile.el.setAttribute('aria-label', (isFuse ? 'Предохранитель' : 'Решётка') +
            ' · слоёв: ' + tile.boxLayers);
        tile.inner.innerHTML = iconHtml(tile.type, tile.boxLayers);
        if (!isFuse) return;
        const badge = document.createElement('span');
        badge.className = 'fuse-color';
        badge.innerHTML = iconHtml(tile.fuseColor);
        tile.inner.appendChild(badge);
    }

    function createTile(row, col, type, spawnRow, fallDelay){
        // Не даём двум DOM-фишкам занять одну клетку
        purgeDomAt(row, col, null);
        if (grid[row] && grid[row][col] && grid[row][col].el) {
            killTile(grid[row][col], false);
            grid[row][col] = null;
        }

        const id = 'tile'+(tileIdCounter++);
        const el = document.createElement('div');
        el.className = `tile tile-${type}`;
        el.dataset.id = id;
        
        // Генерация слоев прочности для ящиков, льда, цепей и новых ваз (2 слоя)
        const initVaseLayers = (type === 'vase') ? 2 : 0; // ИСПРАВЛЕНО: Вазы всегда стартуют с 2 слоями прочности
        let initBoxLayers = 0;
        // Коробки: до 6 слоёв (печать→марки→ленты→коробка)
        if (type === 'box' && campaignLevel?.boxLayers) {
            initBoxLayers = campaignLevel.boxLayers;
        } else if (type === 'box') {
            const roll = Math.random();
            initBoxLayers = roll < 0.08 ? 6 : roll < 0.2 ? 5 : roll < 0.4 ? 4 : roll < 0.65 ? 3 : roll < 0.85 ? 2 : 1;
        }
        else if (Object.hasOwn(REGIONAL_OBSTACLES, type)) initBoxLayers = 2;
        else if (type === 'carpetRoll') initBoxLayers = 6;
        else if (type === 'cookie') initBoxLayers = 3;
        else if (type === 'surpriseBox') initBoxLayers = 5;
        else if (type === 'nut') initBoxLayers = 3;
        else if (type === 'purpleFoam') initBoxLayers = 2;
        else if (type === 'ringCase') initBoxLayers = 0;
        else if (type === 'stone') initBoxLayers = 3;
        else if (type === 'plaid') initBoxLayers = 4;
        else if (type === 'ribbon') initBoxLayers = Math.random() < 0.35 ? 2 : 1;
        else if (type === 'appleDish') initBoxLayers = APPLES_PER_DISH;
        else if (type === 'soapFoamer' || type === 'elementGen' || type === 'oven') initBoxLayers = 0;
        else if (type === 'phone') initBoxLayers = 1;
        const iceLayers = iceGrid[row]?.[col] || 0;
        const initFrozenLayers = campaignLevel ? iceLayers : (iceLayers === 1 ? (Math.random() < 0.5 ? 2 : 1) : 0);
        // Цепи: layout 1 → 1 слой, 2+ → 2 слоя (без рандома — детерминизм туториалов)
        let initChainedLayers = 0;
        if (chainGrid[row] && chainGrid[row][col] > 0) {
            initChainedLayers = chainGrid[row][col] >= 2 ? 2 : 1;
        }

        const inner = document.createElement('div');
        inner.className = 'tile-inner';
        
        // Передаем правильный слой в функцию iconFor в зависимости от типа объекта
        const layersState = type === 'box' ? initBoxLayers : (type === 'vase' ? initVaseLayers : 1);
        // Бустеры с CSS-артом в фоне .tile-inner — не кладём мини-иконку (иначе дубль)
        const cssArtBooster = ['bomb', 'rocketRow', 'rocketCol', 'plane', 'rainbow'].includes(type);
        // Для обычных цветных фишек — только фон (чтобы не было мелкой иконки поверх)
        if ((isNormalColor(type) && !isSpecial(type) && type !== 'donut') || cssArtBooster) {
            inner.innerHTML = '';
        } else {
            inner.innerHTML = type === 'ringCase' ? '' : iconHtml(type, layersState);
        }
        el.appendChild(inner);

        // Объект фишки, хранящий все параметры прочности и физические координаты матрицы
        const tile = {
            id, 
            type, 
            row, 
            col, 
            el, 
            inner, 
            frozen: initFrozenLayers > 0, 
            frozenLayers: initFrozenLayers,
            chained: initChainedLayers > 0,
            chainedLayers: initChainedLayers,
            boxLayers: initBoxLayers,
            fuseColor: type === 'fuse'
                ? NORMAL_COLORS().find(color => color === campaignLevel?.fuseColors?.[row]?.[col]) || NORMAL_COLORS()[0]
                : null,
            vaseLayers: initVaseLayers,
            // Футляр (3 PNG-состояния, не HP):
            // closed → open empty/ring. sealedHasRing назначит assignRingCaseContents()
            ringOpened: false,
            ringVisual: 'closed',
            sealedHasRing: (type === 'ringCase') ? false : null,
            hasRing: null, // null пока закрыт; после открытия = sealedHasRing
            // CellOverlay: паутина (ТЗ cobweb) — только бустер
            webbed: false,
            // Ice bomb timer stub (ТЗ IceBomb)
            iceBombTimer: null,
            // Soap foamer / element generator
            foamerStun: 0,
            foamerTick: 0,
            genProduct: type === 'elementGen' ? 'cookie' : null,
            // Oven / phone
            phoneRinging: false,
            phoneTick: type === 'phone' ? Math.floor(Math.random() * 2) : 0,
            // Apple dish
            applesLeft: type === 'appleDish' ? APPLES_PER_DISH : 0,
            dishId: null,
            dishMaster: type === 'appleDish',
            dishOrigin: null,
            _appleHitToken: -1
        };

        // Навешиваем слушатели событий мыши (ПК) и тач-интерфейса (смартфоны)
        el.addEventListener('mousedown', (e) => handleDragStart(e, tile));
        el.addEventListener('touchstart', (e) => handleDragStart(e, tile), {passive: true});
        el.addEventListener('click', onTileClick);

        // Если задана спавн-строка выше поля — фишка упадет плавно сверху
        // ИСПРАВЛЕНО: раньше здесь был `void el.offsetWidth` — принудительный синхронный
        // reflow НА КАЖДУЮ фишку. При старте уровня это вызывалось до 64 раз подряд в одном
        // цикле (по одному на каждую клетку 8х8), что блокировало главный поток и превращало
        // плавное падение фишек в дёрганую, "сыпящуюся" анимацию на слабых телефонах.
        // Теперь вместо принудительного reflow используем двойной requestAnimationFrame —
        // это гарантированно запускает CSS-переход без блокирующего пересчёта layout.
        // ВАЖНО: во время gravityRunning НИКАКИХ rAF-анимаций спавна —
        // они догоняли уже сдвинутую фишку и «тащили» её вверх.
        const allowFallAnim = !gravityRunning && spawnRow !== undefined && spawnRow !== null && spawnRow < row;

        if (allowFallAnim) {
            el.style.transition = 'none';
            el.style.transitionDelay = '0ms';
            setTilePos(el, spawnRow, col);
            if (boardEl) boardEl.appendChild(el);
            const intendedRow = row;
            const intendedCol = col;
            const landTile = () => {
                if (tile._dead || !tile.el) return;
                // Если гравитация уже сдвинула фишку — НЕ откатывать visual
                if (tile.row !== intendedRow || tile.col !== intendedCol) return;
                el.style.transition = '';
                if (fallDelay) el.style.transitionDelay = fallDelay + 'ms';
                setTilePos(el, intendedRow, intendedCol);
            };
            requestAnimationFrame(() => {
                requestAnimationFrame(landTile);
            });
            // Страховка: если кадровый колбэк не пришёл (фоновая вкладка, троттлинг),
            // фишка иначе навсегда остаётся над полем — доска выглядит пустой.
            setTimeout(landTile, 350 + (fallDelay || 0));
        } else {
            // Жёсткий snap в финальную клетку
            setTilePos(el, row, col);
            if (boardEl) boardEl.appendChild(el);
        }

        el.addEventListener('transitionend', (e) => {
            if (e.propertyName !== 'top') return;
            el.style.transitionDelay = '0ms';
            if (el.classList.contains('clearing') || gravityRunning) return;
            const innerEl = el.querySelector('.tile-inner');
            if (!innerEl) return;
            innerEl.classList.remove('tile-land-bounce');
            void innerEl.offsetWidth;
            innerEl.classList.add('tile-land-bounce');
        });
        el.addEventListener('animationend', (e) => {
            if (e.animationName === 'tileLandBounce') {
                el.querySelector('.tile-inner')?.classList.remove('tile-land-bounce');
            }
        });

        applySpecialClass(tile);
        return tile;
    }

    // Сдвиг: всегда обновляет row/col; при gravity — snap без CSS-transition
    function moveTileTo(tile, row, col) {
        if (!tile || tile._dead || !tile.el) return;
        tile.row = row;
        tile.col = col;
        setTilePos(tile.el, row, col);
        purgeDomAt(row, col, tile.el);
    }

    function setBoardTileAnim(on) {
        if (!boardEl) return;
        if (on) boardEl.classList.remove('no-tile-anim');
        else boardEl.classList.add('no-tile-anim');
    }
    /**
     * Футляр — 3 состояния, 3 PNG:
     *   closed → images/ringCase_1.webp  (старт, всегда закрыт)
     *   empty  → images/ringCase_2.webp  (открыт, пусто)  → НЕ в счёт
     *   ring   → images/ringCase_3.webp  (открыт, кольцо) → ringsCollected++
     *
     * Картинку ставим через <img>, не CSS background — иначе классы/инжект
     * ломают смену состояний.
     */
    const RING_CASE_ART = {
        closed: 'images/ringCase_1.webp',
        empty:  'images/ringCase_2.webp',
        ring:   'images/ringCase_3.webp'
    };

    function normalizeRingState(state) {
        if (state === 'empty' || state === 'ring' || state === 'closed') return state;
        return 'closed';
    }

    /** Нарисовать футляр. state: closed | empty | ring */
    function paintRingCaseArt(tile, state) {
        if (!tile || tile.type !== 'ringCase' || !tile.el) return;
        const st = normalizeRingState(state);
        tile.ringVisual = st;

        const el = tile.el;
        // Базовые классы без затирания позиции (dataset row/col живёт на el)
        el.classList.add('tile', 'tile-ringCase', 'ring-case');
        el.classList.remove('ring-closed', 'ring-empty', 'ring-jewel', 'layer-1', 'layer-2', 'layer-3');
        if (st === 'empty') el.classList.add('ring-empty');
        else if (st === 'ring') el.classList.add('ring-jewel');
        else el.classList.add('ring-closed');
        el.dataset.ringState = st;

        const inner = tile.inner || el.querySelector('.tile-inner');
        if (!inner) return;
        tile.inner = inner;
        inner.style.fontSize = '0';
        inner.style.background = 'none';
        inner.style.backgroundImage = 'none';
        inner.style.backgroundColor = 'transparent';
        inner.style.border = 'none';
        inner.style.boxShadow = 'none';

        let img = inner.querySelector('img.ring-case-art');
        if (!img) {
            // Убираем emoji/мусор, оставляем только art
            inner.textContent = '';
            img = document.createElement('img');
            img.className = 'ring-case-art';
            img.alt = st === 'ring' ? 'кольцо' : (st === 'empty' ? 'пустой футляр' : 'закрытый футляр');
            img.draggable = false;
            img.setAttribute('aria-hidden', 'true');
            inner.appendChild(img);
        }
        const src = RING_CASE_ART[st];
        if (img.getAttribute('src') !== src) {
            img.src = src;
        }
        img.alt = st === 'ring' ? 'кольцо' : (st === 'empty' ? 'пустой футляр' : 'закрытый футляр');
        img.dataset.ringState = st;
    }

    function setRingCaseVisual(tile, state) {
        if (!tile || tile.type !== 'ringCase') return;
        paintRingCaseArt(tile, state);
        // Лёд/цепи поверх, если есть
        if (tile.frozen && tile.el) tile.el.classList.add('frozen', `frozen-${tile.frozenLayers}`);
        if (tile.chained && tile.el) tile.el.classList.add('chained', `chain-${tile.chainedLayers}`);
    }

    /** true = открыт и внутри кольцо (картинка ring / hasRing) */
    function ringCaseHasJewel(tile) {
        if (!tile || tile.type !== 'ringCase') return false;
        if (tile.hasRing === true) return true;
        if (tile.hasRing === false) return false;
        return tile.ringVisual === 'ring';
    }

    /**
     * Открыть футляр один раз:
     * закрытый art → empty ИЛИ ring → пауза показа → убрать с поля.
     * Счёт только при ring.
     */
    function openRingCase(tile, r, c) {
        if (!tile || tile.type !== 'ringCase' || tile._dead) return false;
        if (tile.ringOpened) return false;

        tile.ringOpened = true;

        // Содержимое задано assignRingCaseContents (ровно N колец на цели)
        if (typeof tile.sealedHasRing !== 'boolean') {
            tile.sealedHasRing = false;
        }
        tile.hasRing = !!tile.sealedHasRing;

        // 1) Закрытый → открытый art (пусто или с кольцом)
        const visual = tile.hasRing ? 'ring' : 'empty';
        setRingCaseVisual(tile, visual);
        if (tile.el) {
            tile.el.classList.add('ring-case-opening');
            if (tile.hasRing) tile.el.classList.add('ring-case-score');
        }

        const countsAsRing = ringCaseHasJewel(tile);
        spawnMatchParticles(r, c, countsAsRing ? 'heart' : 'coin');

        if (countsAsRing) {
            ringsCollected++;
            pulseToast('💍 Кольцо!');
            updateMatch3HUD();
        } else {
            pulseToast('📦 Пустой футляр');
        }

        // 2) Держим открытую картинку, потом убираем
        const revealR = (typeof r === 'number') ? r : tile.row;
        const revealC = (typeof c === 'number') ? c : tile.col;
        pendingWork++;
        setTimeout(() => {
            try {
                if (grid[revealR] && grid[revealR][revealC] === tile) {
                    grid[revealR][revealC] = null;
                }
                if (levelLayout[revealR]) levelLayout[revealR][revealC] = 1;
                killTile(tile, true);
            } finally {
                pendingWork = Math.max(0, pendingWork - 1);
                if (!chainActive && chainQueue.length === 0 && !gravityRunning) {
                    clearAndContinue(new Set(), [], null, null, false, false, false);
                } else {
                    pumpChainQueue();
                }
            }
        }, RING_REVEAL_MS);
        return true;
    }

    // ---------- Apple dish 2×2 + soap foamer + ceramic helpers ----------
    // Homescapes: 8 yellow apples per platter; clear dish when empty
    function appleDishInnerHtml(n) {
        const left = Math.max(0, n | 0);
        if (left <= 0) return '🍽️';
        if (left === 1) return '🍽️<br>🍎';
        if (left === 2) return '🍎🍎';
        if (left === 3) return '🍎🍎<br>🍎';
        if (left === 4) return '🍎🍎<br>🍎🍎';
        if (left === 5) return '🍎🍎<br>🍎🍎<br><span class="apple-cross">🍎</span>';
        if (left === 6) return '🍎🍎🍎<br>🍎🍎🍎';
        if (left === 7) return '🍎🍎🍎<br>🍎🍎🍎<br>🍎';
        // 8: full platter
        return '🍎🍎🍎<br>🍎🍎🍎<br>🍎🍎';
    }

    function updateAppleDishVisual(master) {
        if (!master || !master.el) return;
        master.boxLayers = master.applesLeft;
        applySpecialClass(master);
    }

    function getDishMaster(tile) {
        if (!tile) return null;
        if (tile.type === 'appleDish' && !tile._dead) return tile;
        if (tile.type === 'appleDishPart' && tile.dishOrigin) {
            const [or, oc] = tile.dishOrigin;
            const m = grid[or] && grid[or][oc];
            if (m && m.type === 'appleDish' && !m._dead) return m;
        }
        return null;
    }

    function flyAppleToHud(r, c) {
        if (!boardEl) return;
        const { x, y } = cellCenterPx(r, c);
        const boardRect = boardEl.getBoundingClientRect();
        const absX = boardRect.left + x;
        const absY = boardRect.top + y;
        const goal = document.getElementById('m3GoalText') || document.querySelector('.global-hud');
        const gr = goal ? goal.getBoundingClientRect() : { left: 80, top: 20, width: 40, height: 24 };
        const el = document.createElement('div');
        el.className = 'fly-apple';
        el.innerHTML = iconHtml('apple');
        el.style.left = absX + 'px';
        el.style.top = absY + 'px';
        document.body.appendChild(el);
        const ex = gr.left + gr.width * 0.5;
        const ey = gr.top + gr.height * 0.5;
        const mx = (absX + ex) / 2 + (Math.random() - 0.5) * 60;
        const my = Math.min(absY, ey) - 50;
        const t0 = performance.now();
        const dur = 520;
        let lastTrail = 0;
        const tick = (now) => {
            const t = Math.min(1, (now - t0) / dur);
            // EaseInOut smoothstep
            const te = t * t * (3 - 2 * t);
            const u = 1 - te;
            const px = u * u * absX + 2 * u * te * mx + te * te * ex;
            const py = u * u * absY + 2 * u * te * my + te * te * ey;
            el.style.left = px + 'px';
            el.style.top = py + 'px';
            el.style.opacity = String(1 - te * 0.2);
            el.style.transform = `translate(-50%,-50%) scale(${1 - te * 0.4})`;
            // Trail renderer — полупрозрачный шлейф
            if (now - lastTrail > 32) {
                lastTrail = now;
                const tr = document.createElement('div');
                tr.className = 'm3-goal-trail';
                tr.style.left = px + 'px';
                tr.style.top = py + 'px';
                tr.style.background = 'radial-gradient(circle, #ff8a65 0%, transparent 70%)';
                document.body.appendChild(tr);
                requestAnimationFrame(() => {
                    tr.style.opacity = '0';
                    tr.style.transform = 'scale(0.3)';
                });
                setTimeout(() => { try { tr.remove(); } catch (e) {} }, 300);
            }
            if (te < 1) requestAnimationFrame(tick);
            else el.remove();
        };
        requestAnimationFrame(tick);
    }

    function destroyAppleDish(master) {
        if (!master || !master.dishOrigin) return;
        const [or, oc] = master.dishOrigin;
        [[0, 0], [0, 1], [1, 0], [1, 1]].forEach(([dr, dc]) => {
            const rr = or + dr, cc = oc + dc;
            const t = grid[rr] && grid[rr][cc];
            if (t && (t.type === 'appleDish' || t.type === 'appleDishPart')) {
                grid[rr][cc] = null;
                killTile(t, true);
            }
            if (levelLayout[rr]) levelLayout[rr][cc] = 1;
        });
        pulseToast('🍽️ Блюдо опустело!');
        spawnMatchParticles(or, oc, 'coin');
    }

    function hitAppleDish(tileOrMaster, r, c) {
        const master = getDishMaster(tileOrMaster) || tileOrMaster;
        if (!master || master.type !== 'appleDish' || master._dead) return false;
        if (master.applesLeft <= 0) return false;
        // один хит на волну clear
        if (master._appleHitToken === clearWaveToken) return false;
        master._appleHitToken = clearWaveToken;
        master.applesLeft = Math.max(0, master.applesLeft - 1);
        applesCollected++;
        flyAppleToHud(master.row, master.col);
        updateAppleDishVisual(master);
        updateMatch3HUD();
        if (master.applesLeft <= 0) destroyAppleDish(master);
        else pulseToast(`🍎 Яблоко! Осталось ${master.applesLeft}`);
        return true;
    }

    function placeAppleDish(r, c) {
        if (r + 1 >= ROWS || c + 1 >= COLS) return false;
        for (const [dr, dc] of [[0, 0], [0, 1], [1, 0], [1, 1]]) {
            if (!isPlayableCell(r + dr, c + dc)) return false;
        }
        // снести что было
        [[0, 0], [0, 1], [1, 0], [1, 1]].forEach(([dr, dc]) => {
            const t = grid[r + dr] && grid[r + dr][c + dc];
            if (t) { killTile(t, false); grid[r + dr][c + dc] = null; }
        });
        const dishId = 'dish' + (tileIdCounter++);
        const master = createTile(r, c, 'appleDish', r);
        master.applesLeft = APPLES_PER_DISH;
        master.boxLayers = APPLES_PER_DISH;
        master.dishId = dishId;
        master.dishMaster = true;
        master.dishOrigin = [r, c];
        grid[r][c] = master;
        updateAppleDishVisual(master);

        [[0, 1], [1, 0], [1, 1]].forEach(([dr, dc]) => {
            const part = createTile(r + dr, c + dc, 'appleDishPart', r + dr);
            part.dishId = dishId;
            part.dishMaster = false;
            part.dishOrigin = [r, c];
            grid[r + dr][c + dc] = part;
            applySpecialClass(part);
        });
        return true;
    }

    function refreshCellLayerVisual(r, c) {
        const cellEl = document.querySelector(`.grid-cell[data-pos="${r},${c}"]`);
        if (!cellEl) return;
        cellEl.classList.remove(
            'oil', 'ceramic', 'ceramic-cracked', 'ceramic-intact',
            'jelly', 'jelly-opaque', 'jelly-empty', 'jelly-see', 'jelly-fruit-visible',
            'jelly-1', 'jelly-2', 'jelly-3', 'jelly-4', 'jelly-5', 'jelly-6'
        );
        if (oilGrid[r] && oilGrid[r][c]) cellEl.classList.add('oil');
        const cer = ceramicGrid[r] && ceramicGrid[r][c];
        if (cer === 2) cellEl.classList.add('ceramic', 'ceramic-intact');
        else if (cer === 1) cellEl.classList.add('ceramic', 'ceramic-cracked');
        // Желе / вишни
        const jl = jellyGrid[r] && jellyGrid[r][c];
        if (!jl) {
            delete cellEl.dataset.jellyLayers;
            cellEl.removeAttribute('aria-label');
        }
        if (jl > 0) {
            cellEl.dataset.jellyLayers = String(jl);
            cellEl.classList.add('jelly', `jelly-${Math.min(6, jl)}`);
            // «Видно внутрь со второго слоя» — слой 1–2: контент, 3+: плотное
            if (jl >= 3) cellEl.classList.add('jelly-opaque');
            else cellEl.classList.add('jelly-see');
            const hasCherry = !!(jellyCherry[r] && jellyCherry[r][c]);
            if (!hasCherry) cellEl.classList.add('jelly-empty');
            const visible = hasCherry && (jl < 3 || !!campaignLevel);
            cellEl.classList.toggle('jelly-fruit-visible', visible);
            cellEl.setAttribute('aria-label', (visible ? 'Желе с ягодой' : 'Желе') + ' · слоёв: ' + jl);
            if (carpetGrid[r] && carpetGrid[r][c]) applyCarpetClass(cellEl, r, c);
        }
    }

    /**
     * Homescapes Cherries & Jelly:
     * — матч на клетке или РЯДОМ снимает 1 слой;
     * — взрыв рядом/по клетке — тоже (желе «нежное»);
     * — вишня засчитывается только при полном снятии, если jellyCherry;
     * — пустое желе (без вишни) просто исчезает.
     */
    function triggerJellyBombAt(r, c) {
        if (!jellyBombGrid[r] || !jellyBombGrid[r][c]) return;
        jellyBombGrid[r][c] = 0;
        pulseToast('💣 Скрытая бомба в желе!');
        // снять желе в эпицентре полностью
        if (jellyGrid[r] && jellyGrid[r][c] > 0) {
            jellyGrid[r][c] = 1;
            damageJellyAt(r, c, 99, { fromBomb: true });
        }
        animateBombEffect(r, c);
        const cells = new Set();
        const chainBombs = [];
        for (let dr = -2; dr <= 2; dr++) {
            for (let dc = -2; dc <= 2; dc++) {
                const rr = r + dr, cc = c + dc;
                if (rr < 0 || rr >= ROWS || cc < 0 || cc >= COLS) continue;
                if (!isPlayableCell(rr, cc)) continue;
                cells.add(key(rr, cc));
                // соседние скрытые бомбы → цепная реакция (L13)
                if ((rr !== r || cc !== c) && jellyBombGrid[rr] && jellyBombGrid[rr][cc]) {
                    chainBombs.push([rr, cc]);
                }
                // желе в радиусе — доп. урон (без авто-бомб; цепь вручную)
                if (jellyGrid[rr] && jellyGrid[rr][cc] > 0) {
                    damageJellyAt(rr, cc, 2, { fromBomb: true });
                }
            }
        }
        // очередь цепных детонаций (слева/справа/рядом)
        chainBombs.forEach((pos, i) => {
            const [br, bc] = pos;
            pendingWork++;
            setTimeout(() => {
                pendingWork = Math.max(0, pendingWork - 1);
                triggerJellyBombAt(br, bc);
            }, 160 + i * 120);
        });
        pendingWork++;
        setTimeout(() => {
            pendingWork = Math.max(0, pendingWork - 1);
            clearAndContinue(cells, [], null, null, false, false, true);
        }, BOMB_INFLATE_MS + 40);
    }

    function damageJellyAt(r, c, dmg, opts) {
        opts = opts || {};
        if (!jellyGrid[r] || !(jellyGrid[r][c] > 0)) return false;
        const before = jellyGrid[r][c];
        jellyGrid[r][c] = Math.max(0, before - Math.max(1, dmg | 0));
        const cellEl = document.querySelector(`.grid-cell[data-pos="${r},${c}"]`);
        if (cellEl) {
            cellEl.classList.remove('jelly-hit');
            void cellEl.offsetWidth;
            cellEl.classList.add('jelly-hit');
        }
        // скрытая бомба: первое повреждение (не рекурсия от самой бомбы)
        if (!opts.fromBomb && jellyBombGrid[r] && jellyBombGrid[r][c] && before > 0) {
            triggerJellyBombAt(r, c);
        }
        if (jellyGrid[r][c] <= 0) {
            const hadCherry = !!(jellyCherry[r] && jellyCherry[r][c]);
            if (jellyCherry[r]) jellyCherry[r][c] = false;
            jellyGrid[r][c] = 0;
            refreshCellLayerVisual(r, c);
            // восстановить edge/carpet классы частично
            if (cellEl) {
                if (carpetGrid[r] && carpetGrid[r][c]) applyCarpetClass(cellEl, r, c);
            }
            if (hadCherry) {
                cherriesCollected++;
                // без тостов/частиц на каждый слой — только HUD + короткий fly
                try {
                    const { x, y } = cellCenterPx(r, c);
                    const boardRect = boardEl.getBoundingClientRect();
                    const el = document.createElement('div');
                    el.className = 'fly-cherry';
                    el.innerHTML = iconHtml('cherry');
                    el.style.left = (boardRect.left + x) + 'px';
                    el.style.top = (boardRect.top + y) + 'px';
                    document.body.appendChild(el);
                    const goalIndex = dualGoals?.findIndex(g => g.type === 'cherry');
                    const goal = document.getElementById(goalIndex === 1 ? 'm3GoalText2' : 'm3GoalText');
                    const gr = goal ? goal.getBoundingClientRect() : { left: 80, top: 20, width: 40, height: 24 };
                    const ex = gr.left + gr.width * 0.5, ey = gr.top + gr.height * 0.5;
                    const t0 = performance.now();
                    const anim = (now) => {
                        const t = Math.min(1, (now - t0) / 380);
                        const te = t * t * (3 - 2 * t);
                        el.style.left = (boardRect.left + x + (ex - boardRect.left - x) * te) + 'px';
                        el.style.top = (boardRect.top + y + (ey - boardRect.top - y) * te) + 'px';
                        el.style.opacity = String(1 - te * 0.35);
                        el.style.transform = 'translate(-50%,-50%)';
                        if (te < 1) requestAnimationFrame(anim);
                        else el.remove();
                    };
                    requestAnimationFrame(anim);
                } catch (e) { /* ignore */ }
                updateMatch3HUD();
            }
            // пустое желе — без тоста
            return true;
        }
        refreshCellLayerVisual(r, c);
        return true;
    }

    /** Урон желе: клетки клира + соседи (матч рядом); взрыв — все clearSet */
    function applyJellyDamageFromClear(clearSet, finalClearSet, isExplosion) {
        const hit = new Set();
        const addAdj = (r, c) => {
            hit.add(key(r, c));
            [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]].forEach(([rr, cc]) => {
                if (rr < 0 || rr >= ROWS || cc < 0 || cc >= COLS) return;
                // Walls block adjacent jelly chip (power-up footprint still hits via clearSet)
                if (!isExplosion && wallBetween(r, c, rr, cc)) return;
                hit.add(key(rr, cc));
            });
        };
        // Матч на клетке / рядом
        if (finalClearSet) {
            finalClearSet.forEach(k => {
                const [r, c] = String(k).split(',').map(Number);
                addAdj(r, c);
            });
        }
        // Взрывы «нежные» — бьют желе по всей зоне
        if (isExplosion && clearSet) {
            clearSet.forEach(k => {
                const [r, c] = String(k).split(',').map(Number);
                hit.add(key(r, c));
                addAdj(r, c);
            });
        }
        // Прямой клир на желе без фишки в final (только explosion footprint)
        if (clearSet) {
            clearSet.forEach(k => {
                const [r, c] = String(k).split(',').map(Number);
                if (jellyGrid[r] && jellyGrid[r][c] > 0) hit.add(k);
            });
        }
        hit.forEach(k => {
            const [r, c] = String(k).split(',').map(Number);
            // взрыв снимает 1 слой (нежное желе), матч — 1 слой
            damageJellyAt(r, c, 1, { silent: true });
        });
    }

    function spawnNormalStartChip(r, c) {
        let t, guard = 0;
        const preferPair = false;
        const poolIds = NORMAL_COLORS();
        do {
            if (preferPair && guard < 12) {
                if (c >= 1 && grid[r][c - 1] && poolIds.includes(grid[r][c - 1].type) &&
                    !(c >= 2 && grid[r][c - 2] && grid[r][c - 2].type === grid[r][c - 1].type)) {
                    t = grid[r][c - 1].type;
                } else if (r >= 1 && grid[r - 1][c] && poolIds.includes(grid[r - 1][c].type) &&
                    !(r >= 2 && grid[r - 2][c] && grid[r - 2][c].type === grid[r - 1][c].type)) {
                    t = grid[r - 1][c].type;
                } else {
                    t = poolIds[Math.floor(Math.random() * poolIds.length)];
                }
            } else {
                t = poolIds[Math.floor(Math.random() * poolIds.length)];
            }
            guard++;
        } while (guard < 40 && (
            (c >= 2 && grid[r][c - 1] && grid[r][c - 2] &&
                grid[r][c - 1].type === t && grid[r][c - 2].type === t) ||
            (r >= 2 && grid[r - 1][c] && grid[r - 2][c] &&
                grid[r - 1][c].type === t && grid[r - 2][c].type === t) ||
            // 2×2 квадрат: 3 соседа слева-сверху того же цвета
            (r >= 1 && c >= 1 && grid[r - 1][c] && grid[r][c - 1] && grid[r - 1][c - 1] &&
                grid[r - 1][c].type === t && grid[r][c - 1].type === t && grid[r - 1][c - 1].type === t)
        ));
        const initialFallDelay = r * 35 + Math.floor(Math.random() * 30);
        return createTile(r, c, t, -2, initialFallDelay);
    }

// Функция послойного разрушения прочных препятствий (коробки, лед, цепи, вазы, печенье, рулоны и т.д.)
    function damageObstacle(tile, r, c, isExplosion, qualifyingNeighbor = false) {
        if (!tile) return;
        if (Object.hasOwn(REGIONAL_OBSTACLES, tile.type)) {
            if (tile._dead || tile._equipmentHit === clearWaveToken) return;
            if (!isExplosion && (tile.type === 'fuse' ? !qualifyingNeighbor : tile.boxLayers < 2)) return;
            tile._equipmentHit = clearWaveToken;
            tile.boxLayers = Math.max(0, tile.boxLayers - (isExplosion ? 2 : 1));
            if (tile.boxLayers > 0) {
                paintEquipment(tile);
                return;
            }
            equipmentCleared[tile.type]++;
            grid[r][c] = null;
            levelLayout[r][c] = 1;
            killTile(tile, true);
            spawnMatchParticles(r, c, 'coin');
            return;
        }
        // Футляр — только открытие, без слоёв урона
        if (tile && tile.type === 'ringCase') {
            openRingCase(tile, r, c);
            return;
        }

        // Блюдо с яблоками
        if (tile && (tile.type === 'appleDish' || tile.type === 'appleDishPart')) {
            hitAppleDish(tile, r, c);
            return;
        }

        // Генератор (пены / элементов) — неразрушим, матч рядом оглушает
        if (tile && (tile.type === 'soapFoamer' || tile.type === 'elementGen')) {
            tile.foamerStun = 1;
            applySpecialClass(tile);
            pulseToast(tile.type === 'elementGen' ? '⚙️ Генератор оглушён!' : '🧴 Генератор оглушён на ход!');
            return;
        }

        // Печка 🔥 — не ломается, соседний матч печёт пончик
        if (tile && tile.type === 'oven') {
            if (tryOvenBake(tile.row, tile.col)) {
                if (tile.el) {
                    tile.el.classList.remove('oven-bake');
                    void tile.el.offsetWidth;
                    tile.el.classList.add('oven-bake');
                }
            }
            return;
        }

        // Телефон 📱 — только когда звонит
        if (tile && tile.type === 'phone') {
            if (!tile.phoneRinging && !(campaignLevel?.serviceRules && isExplosion)) return;
            phonesAnswered++;
            levelLayout[r][c] = 1;
            grid[r][c] = null;
            killTile(tile, true);
            if (targetType === 'phone') { /* optional goal */ }
            pulseToast('📵 Трубку сбросили!');
            return;
        }

        const damage = isExplosion ? 2 : 1; // Взрывы бонусов наносят двойной урон (пробивают сразу 2 слоя)
        
        // 1. Повреждение многослойной коробки (📦)
        if (tile.type === 'box') {
            tile.boxLayers -= damage;
            if (tile.boxLayers > 0) {
                tile.inner.innerHTML = iconHtml('box', tile.boxLayers);
                applySpecialClass(tile);
                spawnBoxDebris(r, c, false);
                if (tile.el) {
                    tile.el.classList.remove('box-hit-flash');
                    void tile.el.offsetWidth;
                    tile.el.classList.add('box-hit-flash');
                }
            } else {
                spawnBoxDebris(r, c, true);
                levelLayout[r][c] = 1;
                grid[r][c] = null;
                killTile(tile, true);
                boxesBroken++;
            }
        }
        
        // 2. Повреждение скованного льда (🧊)
        if (tile.frozen) {
            tile.frozenLayers -= damage;
            if (tile.frozenLayers > 0) {
                applySpecialClass(tile);
            } else {
                tile.frozen = false;
                tile.frozenLayers = 0;
                iceGrid[r][c] = 0;
                applySpecialClass(tile);
                iceMelted++;
            }
        }

        // 3. Повреждение цепей на фишке (🔗)
        if (tile.chained) {
            tile.chainedLayers -= damage;
            if (tile.chainedLayers > 0) {
                applySpecialClass(tile);
                spawnChainBreakVfx(r, c);
            } else {
                spawnChainBreakVfx(r, c);
                tile.chained = false;
                tile.chainedLayers = 0;
                chainGrid[r][c] = 0;
                chainsBroken++;
                recalcChainBlockBelow(r, c); // Разблокировать клетки ниже
                applySpecialClass(tile);
                pulseToast("🔗 Цепь полностью снята!");
            }
        }

        // 4. Повреждение многослойной глиняной Вазы (🏺) (2 уровня сложности)
        if (tile.type === 'vase') {
            tile.vaseLayers -= damage;
            if (tile.vaseLayers > 0) {
                tile.inner.innerHTML = iconHtml('vase', tile.vaseLayers);
                applySpecialClass(tile);
                spawnMatchParticles(r, c, 'coin');
            } else {
                levelLayout[r][c] = 1;
                grid[r][c] = null;
                killTile(tile, true);
                vasesBroken++;
                }
        } // Скобка закрывает блок Вазы

        // 5. Повреждение Рулона Ковра (🧻) (6 уровней прочности)
        if (tile.type === 'carpetRoll') {
            tile.boxLayers -= damage;
            if (tile.boxLayers > 0) {
                tile.inner.innerHTML = iconHtml('carpetRoll', tile.boxLayers);
                applySpecialClass(tile);
                spawnMatchParticles(r, c, 'coin');
            } else {
                // ДЕТОНАЦИЯ: Рулон раскрывается и стреляет ковровым крестом по всему полю!
                levelLayout[r][c] = 1;
                grid[r][c] = null;
                killTile(tile, true);
                // Стреляем ковром по горизонтали и вертикали
                for (let i = 0; i < COLS; i++) {
                    const d = Math.abs(i - tile.col);
                    setTimeout(() => spreadCarpetAt(tile.row, i, tile.row, tile.col), d * 40);
                }
                for (let i = 0; i < ROWS; i++) {
                    const d2 = Math.abs(i - tile.row);
                    setTimeout(() => spreadCarpetAt(i, tile.col, tile.row, tile.col), d2 * 40);
                }
                
                pulseToast("🟥 Ковровый рулон успешно развернут крестом!");
                triggerBoardShake('shake-intense');
                // killTile(tile, true) уже планирует удаление DOM через CLEAR_MS
            }
        } // Скобка закрывает блок Рулона

        // 6. Печенье (🍪): всегда −1 слой за удар; ракета поглощается (footprintFor stop)
        if (tile.type === 'cookie') {
            tile.boxLayers -= 1;
            if (tile.boxLayers > 0) {
                tile.inner.innerHTML = iconHtml('cookie', tile.boxLayers);
                applySpecialClass(tile);
                spawnMatchParticles(r, c, 'coin');
                pulseToast(isExplosion ? '🍪 Ракета/взрыв снят слой!' : '🍪 Хруст!');
            } else {
                levelLayout[r][c] = 1;
                grid[r][c] = null;
                killTile(tile, true);
                cookiesBroken++;
            }
        }

        // 7. Орехи 🌰 — как цепи: 3 соседних комбинации (НЕ только взрыв)
        if (tile.type === 'nut') {
            tile.boxLayers -= 1; // всегда 1 слой за матч/удар (wiki: 3 комбинации)
            if (tile.boxLayers > 0) {
                tile.inner.innerHTML = iconHtml('nut', tile.boxLayers);
                applySpecialClass(tile);
                spawnMatchParticles(r, c, 'coin');
            } else {
                levelLayout[r][c] = 1;
                grid[r][c] = null;
                killTile(tile, true);
                nutsBroken++;
            }
        }

        // 8. Коробка-сюрприз 🎁 — до 5 слоёв; внутри бонус ИЛИ другой блокиратор
        if (tile.type === 'surpriseBox') {
            tile.boxLayers -= damage;
            if (tile.boxLayers > 0) {
                tile.inner.innerHTML = iconHtml('surpriseBox', tile.boxLayers);
                applySpecialClass(tile);
                spawnMatchParticles(r, c, 'coin');
            } else {
                levelLayout[r][c] = 1;
                grid[r][c] = null;
                killTile(tile, false);
                if (Math.random() < 0.72) {
                    const boosterTypes = ['bomb', 'rocketRow', 'rocketCol', 'plane'];
                    const randomType = boosterTypes[Math.floor(Math.random() * boosterTypes.length)];
                    grid[r][c] = createTile(r, c, randomType, r);
                    pulseToast('🎁 Сюрприз: бустер!');
                } else {
                    const blockers = ['box', 'cookie', 'nut'];
                    const b = blockers[Math.floor(Math.random() * blockers.length)];
                    grid[r][c] = createTile(r, c, b, r);
                    pulseToast('🎁 Сюрприз: ' + iconFor(b, 1));
                }
            }
        }

        // 9. Пышная фиолетовая пена 🧼💜 (Требует 2 хита)
        if (tile.type === 'purpleFoam') {
            tile.boxLayers -= damage;
            if (tile.boxLayers > 0) {
                tile.inner.innerHTML = iconHtml('purpleFoam', tile.boxLayers);
                applySpecialClass(tile);
                spawnMatchParticles(r, c, 'coin');
            } else {
                levelLayout[r][c] = 1;
                grid[r][c] = null;
                killTile(tile, true);
                }
            return; // purpleFoam уже обработан — не проваливаться в общий foam-обработчик ниже
        } // Скобка закрывает блок Фиолетовой пены

        // 10. Футляр 💍 — уже обработан в начале damageObstacle (open-once).

        // 11. Лента с бантами 🎀 — слои; развязали один бант → вся лента
        if (tile.type === 'ribbon') {
            tile.boxLayers = Math.max(0, (tile.boxLayers | 0) - 1);
            if (tile.boxLayers > 0) {
                applySpecialClass(tile);
                spawnMatchParticles(r, c, 'coin');
            } else {
                // один бант снят — убираем всю ленту на поле
                for (let rowIdx = 0; rowIdx < ROWS; rowIdx++) {
                    for (let colIdx = 0; colIdx < COLS; colIdx++) {
                        const other = grid[rowIdx][colIdx];
                        if (other && other.type === 'ribbon') {
                            levelLayout[rowIdx][colIdx] = 1;
                            grid[rowIdx][colIdx] = null;
                            killTile(other, true);
                        }
                    }
                }
            }
        }

        // 12. Каменные Фигурки 🗿 — 3 соседние комбинации (wiki), не только взрыв
        if (tile.type === 'stone') {
            tile.boxLayers -= 1;
            if (tile.boxLayers > 0) {
                tile.inner.innerHTML = iconHtml('stone', tile.boxLayers);
                applySpecialClass(tile);
                spawnMatchParticles(r, c, 'coin');
            } else {
                levelLayout[r][c] = 1;
                grid[r][c] = null;
                killTile(tile, true);
                stoneFiguresCreated++;
            }
        }

        // 13. Плющ 🥀 (матч/бустер; иначе растёт — hazardDamagedThisTurn)
        if (tile.type === 'ivy') {
            hazardDamagedThisTurn = true;
            levelLayout[r][c] = 1;
            grid[r][c] = null;
            killTile(tile, true);
            if (targetType === "ivy") iviesCleared++;
        }

        // 13b. Пена
        if (tile.type === 'foam' || tile.type === 'purpleFoam') {
            hazardDamagedThisTurn = true;
            levelLayout[r][c] = 1;
            grid[r][c] = null;
            killTile(tile, true);
        }

        // 14. Плед 🛏️ (4 уровня плотности, лоскутное одеяло)
        if (tile.type === 'plaid') {
            tile.boxLayers -= damage;
            if (tile.boxLayers > 0) {
                tile.inner.innerHTML = iconHtml('plaid', tile.boxLayers);
                applySpecialClass(tile);
                spawnMatchParticles(r, c, 'coin');
            } else {
                levelLayout[r][c] = 1;
                grid[r][c] = null;
                killTile(tile, true);
                if (targetType === "plaid") plaidsCleared++;
                }
        } // Скобка закрывает блок Пледа
    } // Скобка закрывает саму функцию damageObstacle!
    /**
     * Самолёт — приоритет (ТЗ §5 / Match3Elements.BoosterRules):
     * Suds/Oil → цели уровня → лёд/цепи → прочее.
     * Возвращает { r, c, tileId }.
     */
    function findBestTargetForPlane(excludeRow, excludeCol, usedTargets) {
        const pack = (r, c) => {
            const t = grid[r] && grid[r][c];
            if (!t || t._dead) return null;
            return { r, c, tileId: t.id };
        };
        const isValidTarget = (r, c) => {
            if (r === excludeRow && c === excludeCol) return false;
            if (usedTargets && usedTargets.has(key(r, c))) return false;
            // L6: самолёт не целится в соседнюю фазу
            if (!isInCurrentScrollPhase(r, c)) return false;
            const t = grid[r] && grid[r][c];
            if (!t || t._dead) return false;
            if (t.type === 'donut') return false;
            return true;
        };

        // Цель уровня уже выполнена? (по счётчикам типа цели)
        const goalDoneForTarget = () => {
            if (!GOAL_HEARTS) return false;
            switch (targetType) {
                case 'ice': return iceMelted >= GOAL_HEARTS;
                case 'box': return boxesBroken >= GOAL_HEARTS;
                case 'cookie': return cookiesBroken >= GOAL_HEARTS;
                case 'nut': return nutsBroken >= GOAL_HEARTS;
                case 'stone': return stoneFiguresCreated >= GOAL_HEARTS;
                case 'ivy': return iviesCleared >= GOAL_HEARTS;
                case 'ring': return ringsCollected >= GOAL_HEARTS;
                case 'vase': return vasesBroken >= GOAL_HEARTS;
                case 'plaid': return plaidsCleared >= GOAL_HEARTS;
                case 'carpet': return getCarpetProgress() >= GOAL_HEARTS;
                case 'donut': return donutsCollected >= GOAL_HEARTS;
                case 'apples': return applesCollected >= GOAL_HEARTS;
                default: return hearts >= GOAL_HEARTS; // обычные цвета (heart, vial, ...)
            }
        };

        const isLevelGoalCell = (r, c, t) => {
            if (!t) return false;
            if (campaignLevel) {
                const goals = dualGoals || [{ type: targetType, need: GOAL_HEARTS, got: hearts }];
                return goals.some(goal => {
                    if (getDualGoalProgress(goal) >= goal.need) return false;
                    switch (goal.type) {
                        case 'ice': return t.frozen;
                        case 'chain': return t.chained;
                        case 'apples': return !!getDishMaster(t);
                        case 'ring': return t.type === 'ringCase' && !t.ringOpened;
                        case 'cache': return fieldCaches[r]?.[c] > 0;
                        case 'oil': return !!oilGrid[r]?.[c];
                        case 'jelly': return GRAV_NEIGHBORS.some(([y, x]) => jellyGrid[r + y]?.[c + x]);
                        case 'cherry': return GRAV_NEIGHBORS.some(([y, x]) => jellyCherry[r + y]?.[c + x]);
                        case 'carpet': return !carpetGrid[r]?.[c] &&
                            GRAV_NEIGHBORS.some(([y, x]) => carpetGrid[r + y]?.[c + x]);
                        case 'donut': {
                            const [dy, dx] = GRAV_STEP[gravityDir];
                            for (let y = r - dy, x = c - dx; isPlayableCell(y, x); y -= dy, x -= dx) {
                                const tile = grid[y]?.[x];
                                if (tile?.type === 'donut') return true;
                                if (tile && !isMovable(tile)) break;
                            }
                            return false;
                        }
                        default: return t.type === goal.type;
                    }
                });
            }
            // Цель уже собрана — самолётик не должен лететь в «целевые» фишки,
            // он бьёт только по несобранным целям (или по полезному: пена, масло и т.п.)
            if (goalDoneForTarget()) return false;
            if (targetType === 'ice' && t.frozen) return true;
            if (targetType === 'box' && t.type === 'box') return true;
            if (targetType === 'cookie' && t.type === 'cookie') return true;
            if (targetType === 'nut' && t.type === 'nut') return true;
            if (targetType === 'stone' && t.type === 'stone') return true;
            if (targetType === 'ivy' && t.type === 'ivy') return true;
            if (targetType === 'ring' && t.type === 'ringCase' && !t.ringOpened) return true;
            if (targetType === 'vase' && t.type === 'vase') return true;
            if (targetType === 'plaid' && t.type === 'plaid') return true;
            if (targetType === 'heart' && t.type === 'heart') return true;
            if (targetType === 'carpet' && isPlayableCell(r, c) && !(carpetGrid[r] && carpetGrid[r][c])) return true;
            if (targetType === 'donut') {
                // фишка под пончиком
                for (let ur = r - 1; ur >= 0; ur--) {
                    if (grid[ur] && grid[ur][c] && grid[ur][c].type === 'donut') return true;
                    if (grid[ur] && grid[ur][c] && !isMovable(grid[ur][c])) break;
                }
            }
            return t.type === targetType;
        };

        let best = null;
        let bestScore = -1;
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                if (!isValidTarget(r, c)) continue;
                const t = grid[r][c];
                const ctx = {
                    tile: t,
                    tileType: t.type,
                    frozen: !!t.frozen,
                    chained: !!t.chained,
                    webbed: !!t.webbed,
                    oil: !!(oilGrid[r] && oilGrid[r][c]),
                    foam: t.type === 'foam' || t.type === 'purpleFoam',
                    isLevelGoal: isLevelGoalCell(r, c, t),
                    iceBombTimer: t.iceBombTimer != null ? t.iceBombTimer : null
                };
                let score = 1;
                if (window.Match3Elements && window.Match3Elements.BoosterRules) {
                    score = window.Match3Elements.BoosterRules.planeTargetScore(ctx);
                } else {
                    if (ctx.foam) score += 500;
                    if (ctx.oil) score += 480;
                    if (ctx.isLevelGoal) score += 300;
                    if (ctx.frozen) score += 120;
                    if (ctx.chained) score += 100;
                }
                // лёгкий шум, чтобы не всегда бить угол
                score += Math.random() * 3;
                if (score > bestScore) {
                    bestScore = score;
                    best = pack(r, c);
                }
            }
        }
        if (best) return best;
        // Пустая playable-клетка (ТЗ: самолёт может сесть на пустую)
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                if (r === excludeRow && c === excludeCol) continue;
                if (usedTargets && usedTargets.has(key(r, c))) continue;
                if (!isPlayableCell(r, c) || grid[r][c]) continue;
                return { r, c, tileId: null };
            }
        }
        return null;
    }
    // Соседи матча/взрыва: ящики — урон; футляры — открыть один раз
    function checkAndBreakBoxes(clearSet, isExplosion) {
        const boxesToBreak = new Set();
        const ringsToOpen = new Set();

        if (!clearSet || !clearSet.size) return boxesToBreak;

        clearSet.forEach(k => {
            const [r, c] = String(k).split(',').map(Number);
            const neighbors = [
                [r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]
            ];

            neighbors.forEach(([nr, nc]) => {
                if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS) return;
                // Walls: соседний матч НЕ бьёт через стену (power-up — отдельно)
                if (!isExplosion && wallBetween(r, c, nr, nc)) return;
                const tile = grid[nr] && grid[nr][nc];
                if (!tile || tile._dead) return;
                // Wiki: цепи/коробки/печенье/орехи/статуи/… — урон от комбинации РЯДОМ
                if (tile.type === 'fuse') {
                    if (isExplosion || grid[r]?.[c]?.type === tile.fuseColor) boxesToBreak.add(key(nr, nc));
                } else if (tile.type === 'grate' || tile.type === 'box' || tile.type === 'cookie' || tile.type === 'nut' ||
                    tile.type === 'stone' || tile.type === 'vase' || tile.type === 'surpriseBox' ||
                    tile.type === 'carpetRoll' || tile.type === 'plaid' || tile.type === 'ribbon' ||
                    tile.type === 'ivy' || tile.type === 'foam' || tile.type === 'purpleFoam') {
                    boxesToBreak.add(key(nr, nc));
                } else if (tile.type === 'ringCase' && !tile.ringOpened) {
                    ringsToOpen.add(key(nr, nc));
                } else if (tile.type === 'appleDish' || tile.type === 'appleDishPart') {
                    boxesToBreak.add(key(nr, nc));
                } else if (tile.type === 'soapFoamer' || tile.type === 'elementGen') {
                    boxesToBreak.add(key(nr, nc));
                } else if (tile.type === 'oven' || tile.type === 'phone') {
                    boxesToBreak.add(key(nr, nc));
                } else if (tile.chained || tile.frozen) {
                    // цепи/лёд на соседней фишке — урон оверлею
                    boxesToBreak.add(key(nr, nc));
                }
            });
            // Желе — applyJellyDamageFromClear; жалюзи — applyBlindRaiseFromClear
            if (isExplosion) {
                neighbors.forEach(([nr, nc]) => {
                    if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS) return;
                    if (ceramicGrid[nr] && ceramicGrid[nr][nc] === 2) {
                        ceramicGrid[nr][nc] = 1;
                        refreshCellLayerVisual(nr, nc);
                    }
                });
            }
        });

        boxesToBreak.forEach(k => {
            const [br, bc] = String(k).split(',').map(Number);
            const boxTile = grid[br] && grid[br][bc];
            if (boxTile) damageObstacle(boxTile, br, bc, isExplosion, true);
        });

        ringsToOpen.forEach(k => {
            const [rr, rc] = String(k).split(',').map(Number);
            const caseTile = grid[rr] && grid[rr][rc];
            if (caseTile && caseTile.type === 'ringCase' && !caseTile.ringOpened) {
                openRingCase(caseTile, rr, rc);
            }
        });

        return boxesToBreak;
    }
   // ----------------------------------------------------------------------
    // РАЗДЕЛ 6: ИНИЦИАЛИЗАЦИЯ И ПОСТРОЕНИЕ ПОЛЯ
    // ----------------------------------------------------------------------
    function buildInitialGrid(){
        if (!boardEl) return;
        boardEl.innerHTML = '';
        boardEl.classList.toggle('service-oil-board', !!campaignLevel?.oilLayout);
        grid = [];
        for(let r=0;r < ROWS;r++) grid.push(new Array(COLS).fill(null));

// 1. Сначала строим визуальные ячейки-подложки на поле (С АВТОМАТИЧЕСКИМ РАСЧЕТОМ КРАЯ ПОЛЯ)
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                if (levelLayout[r][c] !== 0) {
                    const cell = document.createElement('div');
                    cell.className = 'grid-cell';
                    cell.dataset.pos = `${r},${c}`; 
                    // Позиционирование — плотная плитка без зазоров
                    cell.style.left = (c * 100 / COLS) + '%';
                    cell.style.top = (r * 100 / ROWS) + '%';
                    // Умный расчет внешнего ободка поля (определяем пустоту рядом)
                    if (r === 0 || levelLayout[r - 1][c] === 0) cell.classList.add('edge-top');
                    if (r === ROWS - 1 || levelLayout[r + 1][c] === 0) cell.classList.add('edge-bottom');
                    if (c === 0 || levelLayout[r][c - 1] === 0) cell.classList.add('edge-left');
                    if (c === COLS - 1 || levelLayout[r][c + 1] === 0) cell.classList.add('edge-right');
                    
                    // Рисуем ковер / масло / керамику
                    if (carpetGrid[r] && carpetGrid[r][c]) applyCarpetClass(cell, r, c);
                    if (oilGrid[r] && oilGrid[r][c]) cell.classList.add('oil');
                    if (ceramicGrid[r] && ceramicGrid[r][c] === 2) cell.classList.add('ceramic', 'ceramic-intact');
                    else if (ceramicGrid[r] && ceramicGrid[r][c] === 1) cell.classList.add('ceramic', 'ceramic-cracked');
                    
                    boardEl.appendChild(cell);
                    // Желе/вишни — через refresh (opaque / see / empty)
                    if (jellyGrid[r] && jellyGrid[r][c] > 0) refreshCellLayerVisual(r, c);
                    if (blindGrid[r] && blindGrid[r][c]) cell.classList.add('blind');
                } else {
                    // Пустая клетка (дырка) — прозрачная подложка
                    const empty = document.createElement('div');
                    empty.className = 'grid-cell cell-empty';
                    empty.dataset.pos = `${r},${c}`;
                    empty.style.left = (c * 100 / COLS) + '%';
                    empty.style.top = (r * 100 / ROWS) + '%';
                    boardEl.appendChild(empty);
                }
            }
        }
        applyGravityDirClass();
        refreshWallVisuals();
        // 2. Затем генерируем и выставляем на поле все стартовые фишки и коробки
        for(let r=0;r < ROWS;r++){
            for(let c=0;c < COLS;c++){
                const cellType = levelLayout[r][c];
                // Уже занято блюдом 2×2
                if (grid[r][c] && (grid[r][c].type === 'appleDish' || grid[r][c].type === 'appleDishPart')) {
                    continue;
                }
                if (cellType === 0) {
                    grid[r][c] = null;
                } else if (isCellBlockedForChip(r, c)) {
                    // желе / жалюзи — без фишки
                    grid[r][c] = null;
                } else if (cellType === 2) {
                    grid[r][c] = createTile(r, c, 'box', r);
                } else if (cellType === 3) {
                    const t3 = createTile(r, c, 'bomb', r);
                    grid[r][c] = t3; applySpecialClass(t3);
                } else if (cellType === 4) {
                    const t4 = createTile(r, c, 'rocketRow', r);
                    grid[r][c] = t4; applySpecialClass(t4);
                } else if (cellType === 5) {
                    const t5 = createTile(r, c, 'rocketCol', r);
                    grid[r][c] = t5; applySpecialClass(t5);
                } else if (cellType === 6) {
                    const t6 = createTile(r, c, 'plane', r);
                    grid[r][c] = t6; applySpecialClass(t6);
                } else if (cellType === 7) {
                    const t7 = createTile(r, c, 'rainbow', r);
                    grid[r][c] = t7; applySpecialClass(t7);
                } else if (cellType === 8) {
                    grid[r][c] = createTile(r, c, 'vase', r); 
                } else if (cellType === 9) {
                    grid[r][c] = createTile(r, c, 'carpetRoll', r); 
                } else if (cellType === 10) {
                    const ck = createTile(r, c, 'cookie', r);
                    if (window.__cookieLayerCount) ck.boxLayers = window.__cookieLayerCount;
                    grid[r][c] = ck; 
                } else if (cellType === 11) {
                    grid[r][c] = createTile(r, c, 'surpriseBox', r); // ИСПРАВЛЕНО: Коробка-сюрприз (код 11)
                } else if (cellType === 12) {
                    grid[r][c] = createTile(r, c, 'nut', r); // ИСПРАВЛЕНО: Орех (код 12)
                } else if (cellType === 13) {
                    grid[r][c] = createTile(r, c, 'purpleFoam', r); // ИСПРАВЛЕНО: Фиолетовая пена (код 13)
                } else if (cellType === 14) {
                    grid[r][c] = createTile(r, c, 'ringCase', r); // ИСПРАВЛЕНО: Футляр с кольцом (код 14)
                } else if (cellType === 15) {
                    grid[r][c] = createTile(r, c, 'ribbon', r); // ИСПРАВЛЕНО: Лента с бантами (код 15)
                } else if (cellType === 16) {
                    grid[r][c] = createTile(r, c, 'stone', r); // ИСПРАВЛЕНО: Каменная фигура (код 16)
                } else if (cellType === 17) {
                    grid[r][c] = createTile(r, c, 'ivy', r); // ИСПРАВЛЕНО: Плющ (код 17)
                } else if (cellType === 18) {
                    grid[r][c] = createTile(r, c, 'plaid', r); // Плед (код 18)
                } else if (cellType === 21) {
                    // Масло (FieldLayer) + обычная фишка сверху
                    if (!oilGrid[r]) oilGrid[r] = [];
                    oilGrid[r][c] = true;
                    grid[r][c] = spawnNormalStartChip(r, c);
                } else if (cellType === 22) {
                    // Керамика: 2 = целая глазурь (под фишкой)
                    if (!ceramicGrid[r]) ceramicGrid[r] = [];
                    ceramicGrid[r][c] = 2;
                    grid[r][c] = spawnNormalStartChip(r, c);
                } else if (cellType === 23) {
                    placeAppleDish(r, c);
                } else if (cellType === 25) {
                    grid[r][c] = createTile(r, c, 'soapFoamer', r);
                } else if (cellType === 26) {
                    // Generator (L111+): label product, spawn into free cell «below»
                    const gen = createTile(r, c, 'elementGen', r);
                    gen.genProduct = (targetType === 'donut') ? 'donut'
                        : (targetType === 'cookie') ? 'cookie'
                        : (Math.random() < 0.35 ? 'bomb' : 'cookie');
                    applySpecialClass(gen);
                    grid[r][c] = gen;
                } else if (cellType === 27) {
                    grid[r][c] = createTile(r, c, 'oven', r);
                } else if (cellType === 28) {
                    const ph = createTile(r, c, 'phone', r);
                    ph.phoneRinging = false;
                    ph.phoneTick = 0;
                    applySpecialClass(ph);
                    grid[r][c] = ph;
                } else if (cellType === REGIONAL_OBSTACLES.fuse || cellType === REGIONAL_OBSTACLES.grate) {
                    grid[r][c] = createTile(r, c, cellType === REGIONAL_OBSTACLES.fuse ? 'fuse' : 'grate', r);
                } else if (cellType === 29) {
                    // Старт полосы жалюзи (колонка вниз от этой клетки)
                    if (!blindGrid[r]) blindGrid[r] = [];
                    for (let rr = r; rr < Math.min(ROWS, r + 4); rr++) {
                        if (!isPlayableCell(rr, c)) break;
                        if (!blindGrid[rr]) blindGrid[rr] = [];
                        blindGrid[rr][c] = true;
                    }
                    grid[r][c] = null;
                } else {
                    // Старт: если уровень задаёт раскладку фишек — ставим ровно её,
                    // иначе обычный случайный спавн без готовых троек
                    const preset = (startChipsData && startChipsData[r]) ? startChipsData[r][c] : undefined;
                    if (typeof preset === 'number' && preset >= 0) {
                        const palette = NORMAL_COLORS();
                        grid[r][c] = createTile(r, c, palette[preset % palette.length], r);
                    } else {
                        grid[r][c] = spawnNormalStartChip(r, c);
                    }
                }
            }
        }

        // Подсветить oil/ceramic/jelly на DOM-ячейках (после спавна)
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                refreshCellLayerVisual(r, c);
            }
        }
        // жалюзи/желе — без фишек на клетке
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                if (!isCellBlockedForChip(r, c)) continue;
                const t = grid[r] && grid[r][c];
                if (t) {
                    killTile(t, false);
                    grid[r][c] = null;
                }
            }
        }
        // Пончики из данных уровня (L27): меняем обычную фишку на пончик
        (window.__startDonuts || []).forEach(rc => {
            const r = rc[0], c = rc[1];
            if (!isPlayableCell(r, c) || isCellBlockedForChip(r, c)) return;
            const old = grid[r] && grid[r][c];
            if (old) killTile(old, false);
            grid[r][c] = createTile(r, c, 'donut', r);
        });
        refreshPortalVisuals();
        refreshWallVisuals();
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) refreshBlindVisual(r, c);
        }

        // 3. ИСПРАВЛЕНО: заменяем на Пончики 1-2 фишки у ВЕРХА КАЖДОГО отдельного сегмента поля
        // (а не только у самой верхней строки 0) — на фигурных картах вроде "islands"/"fortress"
        // у поля может быть несколько независимых "заходов" сверху, и пончик должен уметь
        // появиться в любом из них, а не только в самом первом ряду доски.
        if (targetType === "donut" && !startChipsData) {
            let spawned = 0;
            for (let c = 0; c < COLS && spawned < 2; c++) {
                for (let r = 0; r < ROWS && spawned < 2; r++) {
                    const isSegmentTop = levelLayout[r][c] === 1 && (r === 0 || levelLayout[r - 1][c] === 0);
                    if (isSegmentTop && grid[r][c] && grid[r][c].type !== 'box' && Math.random() < 0.3) {
                        grid[r][c].el.remove(); // Безопасно удаляем фишку (так как она уже гарантированно создана)
                        grid[r][c] = createTile(r, c, "donut", r); // Ставим на её место пончик
                        spawned++;
                        break; // Один пончик на колонку максимум при первичной расстановке
                    }
                }
            }
        }

        // После всей расстановки: ровно GOAL колец среди закрытых футляров
        assignRingCaseContents();
        if (campaignLevel?.serviceRules) renderServicePhones();
        fieldCaches.forEach((row, r) => row.forEach((depth, c) => {
            if (depth > 0) updateCacheMarker(r, c);
        }));

    } // Конец функции buildInitialGrid

    function updateCacheMarker(r, c) {
        const selector = '.supply-marker[data-cell="' + key(r, c) + '"]';
        const depth = fieldCaches[r]?.[c];
        let marker = boardEl.querySelector(selector);
        if (!depth) {
            marker?.remove();
            return;
        }
        if (!marker) {
            marker = document.createElement('span');
            marker.className = 'supply-marker';
            marker.dataset.cell = key(r, c);
            marker.style.left = (c + 0.81) * 100 / COLS + '%';
            marker.style.top = (r + 0.81) * 100 / ROWS + '%';
            boardEl.appendChild(marker);
        }
        marker.textContent = '•'.repeat(depth);
        marker.setAttribute('aria-label', 'Тайник · осталось попаданий: ' + depth);
    }

    function damageFieldCaches(cleared, specialSpawns) {
        if (!fieldCaches.length) return;
        const affected = new Set(cleared);
        specialSpawns.forEach(({ at: [r, c] }) => affected.add(key(r, c)));
        affected.forEach(cell => {
            const [r, c] = cell.split(',').map(Number);
            if (!fieldCaches[r]?.[c]) return;
            fieldCaches[r][c]--;
            if (fieldCaches[r][c] === 0) cachesOpened++;
            updateCacheMarker(r, c);
        });
    }

    /**
     * Гарантия: на ring-уровне среди закрытых футляров ровно GOAL_HEARTS с кольцом.
     * Пример: цель 3, на поле 7 футляров → ровно 3 sealedHasRing=true, 4 пустых.
     * Позиции колец перемешиваются, снаружи все закрыты (ringCase_1).
     */
    function ringCaseOrder(tile) {
        const position = tile.row * COLS + tile.col + currentLevelId * 101;
        const shuffled = Math.imul(position ^ (position >>> 16), 0x45d9f3b);
        return Math.imul(shuffled ^ (shuffled >>> 16), 0x45d9f3b) >>> 0;
    }

    function assignRingCaseContents() {
        const cases = [];
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                const t = grid[r] && grid[r][c];
                if (t && t.type === 'ringCase' && !t._dead && !t.ringOpened) {
                    cases.push(t);
                }
            }
        }
        if (!cases.length) return;

        let jewels;
        const ringGoal = campaignLevel && (dualGoals?.find(g => g.type === 'ring') ||
            (targetType === 'ring' ? { need: GOAL_HEARTS } : null));
        if (ringGoal) {
            jewels = Math.min(ringGoal.need, cases.length);
            // Повторная попытка оставляет украшения в тех же футлярах.
            cases.sort((a, b) => ringCaseOrder(a) - ringCaseOrder(b));
        } else if (targetType === 'ring') {
            jewels = Math.max(0, Math.min(Math.max(1, GOAL_HEARTS | 0), cases.length));
        } else {
            // Не ring-цель: футляры декоративные — максимум 1 кольцо, чаще пусто
            jewels = cases.length > 0 && Math.random() < 0.35 ? 1 : 0;
            jewels = Math.min(jewels, cases.length);
        }

        if (!ringGoal) {
            for (let i = cases.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [cases[i], cases[j]] = [cases[j], cases[i]];
            }
        }
        for (let i = 0; i < cases.length; i++) {
            cases[i].sealedHasRing = i < jewels;
            cases[i].hasRing = null; // ещё закрыт
            cases[i].ringOpened = false;
            cases[i].ringVisual = 'closed';
            setRingCaseVisual(cases[i], 'closed');
        }
    }

    // ----------------------------------------------------------------------
    // РАЗДЕЛ 7: ГРАВИТАЦИЯ, ПОРТАЛЫ И ДИАГОНАЛЬНОЕ ОГИБАНИЕ ПРЕПЯТСТВИЙ
    // ----------------------------------------------------------------------

    /** Соседняя клетка — ковёр? (дыра / край доски = нет) */
    function hasCarpetAt(r, c) {
        if (r < 0 || c < 0 || r >= ROWS || c >= COLS) return false;
        if (!isPlayableCell(r, c)) return false;
        return !!(carpetGrid[r] && carpetGrid[r][c]);
    }

    /**
     * Визуал ковра: слой ::after над плитой, под фишками;
     * carpet-edge-* — видимый шов только на краю острова (Homescapes).
     */
    function applyCarpetClass(cellEl, r, c) {
        if (!cellEl) return;
        cellEl.style.setProperty('--carpet-c', String(c | 0));
        cellEl.style.setProperty('--carpet-r', String(r | 0));
        cellEl.classList.add('carpet');
        // края острова ковра (не путать с edge-* контура доски):
        // классы дают кайму/скругление по внешнему контуру (CSS), плюс
        // комбинированный класс для корректного box-shadow на углах
        const eT = !hasCarpetAt(r - 1, c), eB = !hasCarpetAt(r + 1, c);
        const eL = !hasCarpetAt(r, c - 1), eR = !hasCarpetAt(r, c + 1);
        cellEl.classList.toggle('carpet-edge-top', eT);
        cellEl.classList.toggle('carpet-edge-bottom', eB);
        cellEl.classList.toggle('carpet-edge-left', eL);
        cellEl.classList.toggle('carpet-edge-right', eR);
        cellEl.classList.toggle('carpet-corner-tl', eT && eL);
        cellEl.classList.toggle('carpet-corner-tr', eT && eR);
        cellEl.classList.toggle('carpet-corner-bl', eB && eL);
        cellEl.classList.toggle('carpet-corner-br', eB && eR);
        // ::after почти встык (−1px против волосяных щелей); кайма острова — CSS-border
        // по carpet-edge-* (текстура бесшовная, нахлёст ломал бы непрерывность узора)
        cellEl.style.setProperty('--carpet-ext-top',    hasCarpetAt(r - 1, c) ? '-1px' : '0');
        cellEl.style.setProperty('--carpet-ext-right',  hasCarpetAt(r, c + 1) ? '-1px' : '0');
        cellEl.style.setProperty('--carpet-ext-bottom', hasCarpetAt(r + 1, c) ? '-1px' : '0');
        cellEl.style.setProperty('--carpet-ext-left',   hasCarpetAt(r, c - 1) ? '-1px' : '0');
        // canvas перерисовка (debounce)
        if (typeof scheduleCarpetRedraw === 'function') scheduleCarpetRedraw(60);
    }

    /** Пересчитать швы ковра у клетки и 4 соседей (после spread) */
    function refreshCarpetEdgesAround(r, c) {
        const cells = [[r, c], [r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]];
        cells.forEach(([rr, cc]) => {
            if (!hasCarpetAt(rr, cc)) return;
            const el = document.querySelector(`.grid-cell[data-pos="${rr},${cc}"]`);
            if (!el || !el.classList.contains('carpet')) return;
            const eT = !hasCarpetAt(rr - 1, cc), eB = !hasCarpetAt(rr + 1, cc);
            const eL = !hasCarpetAt(rr, cc - 1), eR = !hasCarpetAt(rr, cc + 1);
            el.classList.toggle('carpet-edge-top', eT);
            el.classList.toggle('carpet-edge-bottom', eB);
            el.classList.toggle('carpet-edge-left', eL);
            el.classList.toggle('carpet-edge-right', eR);
            el.classList.toggle('carpet-corner-tl', eT && eL);
            el.classList.toggle('carpet-corner-tr', eT && eR);
            el.classList.toggle('carpet-corner-bl', eB && eL);
            el.classList.toggle('carpet-corner-br', eB && eR);
        });
    }

    // 1. Функция подсчета пончиков (Самостоятельная, на одном уровне со всеми)
    // ИСПРАВЛЕНО: функция вызывалась в damageObstacle (детонация рулона ковра) и других местах, но нигде не была объявлена — это вызывало ReferenceError и зависание игры при разрушении рулона.
    function spreadCarpetAt(r, c, fromR, fromC) {
        // ЗАЩИТА: после завершения матча (победа/выход/поражение) красить ковёр нельзя —
        // поздние каскады victory-последовательности могли доливать ковёр на сетку
        // уже запущенного следующего уровня (баг: L6 почти застелена → выход →
        // L7 стартует с 17 клеток, а каскад докрашивает её до почти полного ковра).
        if (!levelAttemptActive && !victorySequenceActive) return;
        // playable (1 или бустер-код) без ковра; L6 — не на соседнюю фазу
        if (!isPlayableCell(r, c) || (carpetGrid[r] && carpetGrid[r][c])) return;
        if (!isInCurrentScrollPhase(r, c)) return;
        // ТЗ: нельзя на целую керамику
        if (window.Match3Elements && !window.Match3Elements.canPlaceCarpet(r, c, ceramicGrid)) return;
        if (ceramicGrid[r] && ceramicGrid[r][c] > 0) return;
        carpetGrid[r][c] = true;
        // «Раскат» на канвасе (ТЗ: край ковра движется в сторону новой клетки):
        // точка-источник — сторона соседней клетки, откуда пришло распространение
        let fx = 0.5, fy = 0.5;
        if (typeof fromR === 'number' && typeof fromC === 'number') {
            fx = Math.max(0, Math.min(1, 0.5 + (fromC - c) * 0.5));
            fy = Math.max(0, Math.min(1, 0.5 + (fromR - r) * 0.5));
        }
        _carpetCellBirth.set(r + ',' + c, { t0: performance.now(), dur: CARPET_BIRTH_MS, fx, fy, r, c });
        const cellEl = document.querySelector(`.grid-cell[data-pos="${r},${c}"]`);
        if (cellEl) {
            // vars для VFX-элементов (кольцо/искры позиционируются от источника)
            cellEl.style.setProperty('--carpet-ox', Math.round(fx * 100) + '%');
            cellEl.style.setProperty('--carpet-oy', Math.round(fy * 100) + '%');
            applyCarpetClass(cellEl, r, c);
            // соседи: у них мог пропасть/появиться край острова
            refreshCarpetEdgesAround(r, c);
            carpetSpreadVFX(r, c, cellEl);
        }
        drawCarpetCanvas(); // перевыпечь спрайт осевших + запустить живой слой раската
        // dual 🌿-цель / скролл-фаза: HUD сразу
        if (dualGoals && dualGoals.some(g => g.type === 'carpet')) {
            updateMatch3HUD();
        } else if (targetType === 'carpet') {
            updateMatch3HUD();
        }
    }

    /**
     * VFX растекания ковра (Homescapes): золотой край + искры + финальный блик.
     * Элементы кладём ВНУТРЬ клетки — маска .carpet-spread открывает их волной,
     * а z-index ниже .tile держит эффект под фишкой.
     */
    function carpetSpreadVFX(r, c, cellEl) {
        if (!boardEl || !cellEl) return;
        const { cw, ch } = cellCenterPx(r, c);
        const ox = parseFloat(cellEl.style.getPropertyValue('--carpet-ox')) || 50;
        const oy = parseFloat(cellEl.style.getPropertyValue('--carpet-oy')) || 50;

        // 1) Светящееся кольцо на фронте распространения
        const ring = document.createElement('div');
        ring.className = 'carpet-edge-ring';
        ring.style.left = ox + '%';
        ring.style.top = oy + '%';
        cellEl.appendChild(ring);
        setTimeout(() => { try { ring.remove(); } catch (e) {} }, 620);

        // 2) Золотые искры вдоль границы (от источника к краям клетки)
        const size = Math.min(cw, ch);
        const sparks = 8 + Math.floor(Math.random() * 6); // 8–13
        for (let i = 0; i < sparks; i++) {
            const s = document.createElement('div');
            s.className = 'carpet-spark';
            const ang = Math.random() * Math.PI * 2;
            const dist = size * (0.16 + Math.random() * 0.34);
            s.style.left = Math.max(4, Math.min(96, ox + (Math.cos(ang) * dist) / cw * 100)) + '%';
            s.style.top = Math.max(4, Math.min(96, oy + (Math.sin(ang) * dist) / ch * 100)) + '%';
            const d = 2 + Math.random() * 4; // 2–6 px
            s.style.width = d + 'px';
            s.style.height = d + 'px';
            s.style.animationDuration = (0.35 + Math.random() * 0.35) + 's';
            s.style.animationDelay = (Math.random() * 0.18) + 's';
            cellEl.appendChild(s);
            setTimeout(() => { try { s.remove(); } catch (e) {} }, 950);
        }

        // Блеск (carpet-shine) убран — ковёр без sweep-блика
    }

    /* ═══════════════════════════════════════════════════════════════════
       🌿 CANVAS CARPET RENDERER — мягкие закруглённые края
       Рисует ковёр на off-screen canvas с SDF-подобным soft mask.
       ═══════════════════════════════════════════════════════════════════ */
    let _carpetCanvas = null;
    let _carpetCtx = null;
    let _carpetRedrawTimer = null;
    let _carpetImgCache = null;
    let _carpetImgObj = null;

    /* ── ДИНАМИКА (ТЗ «живой ковёр») ─────────────────────────────────────
       Слои: BACKGROUND → КОВЁР (этот канвас, z-0) → ФИШКИ (.tile, z-5) →
       эффекты. Ковёр — самостоятельный игровой объект: объём, ворс, свет,
       анимации появления/растекания, лёгкий idle.
       ─────────────────────────────────────────────────────────────────── */
    const CARPET_IDLE_MS = 3200;   // idle-цикл ворса: 2–4 c, почти незаметно
    const CARPET_BIRTH_MS = 520;   // «раскат → вспышка → bounce» одной клетки
    let _spriteCanvas = null;      // off-screen спрайт: цельный остров осевших клеток
    let _spriteKey = '';
    let _growingSpriteCanvas = null; // спрайт растущих клеток (для живого слоя раската)
    let _growingSpriteKey = '';
    let _islandPathCss = null;     // контур острова (CSS-px) — клип idle-блеска
    let _carpetTime0 = 0;
    const _carpetCellBirth = new Map(); // "r,c" → { t0, fx, fy, dur }
    let _carpetRafId = null;
    let _carpetIdleTimer = null;

    function _easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }

    function _loadCarpetImg() {
        if (_carpetImgCache) return _carpetImgCache;
        _carpetImgCache = new Promise(resolve => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = () => resolve(null);
            img.src = 'images/carpet.png?v=11';
        });
        return _carpetImgCache;
    }

    // Синхронный кэш текстуры для canvas: как только догрузилась — перерисовать полотно
    _loadCarpetImg().then(img => {
        if (img) { _carpetImgObj = img; scheduleCarpetRedraw(0); }
    });

    function ensureCarpetCanvas() {
        if (_carpetCanvas && _carpetCanvas.isConnected) return;
        if (!boardEl) return;
        _carpetCanvas = document.createElement('canvas');
        _carpetCanvas.id = 'carpetCanvas';
        boardEl.insertBefore(_carpetCanvas, boardEl.firstChild);
        _carpetCtx = _carpetCanvas.getContext('2d');
    }

    /**
     * Главная функция отрисовки ковра на canvas (Homescapes-стиль):
     * Остров ковра — ЕДИНОЕ полотно: бесшовная текстура, тёмный кант
     * только по внешнему контуру, скруглённые КОНТУРНЫЕ углы, мягкая тень.
     * Клеточная сетка поля не затрагивается — форма поля не ломается.
     * Клетки .grid-cell.carpet прозрачны и открывают канвас (z-index 0).
     */
    function drawCarpetCanvas() {
        ensureCarpetCanvas();
        if (!_carpetCanvas || !_carpetCtx || !boardEl) return;
        const W = boardEl.clientWidth, H = boardEl.clientHeight;
        if (!W || !H) return; // поле скрыто — перерисуется по resize/показу
        const dpr = window.devicePixelRatio || 1;
        _carpetCanvas.width = Math.round(W * dpr);
        _carpetCanvas.height = Math.round(H * dpr);
        const ctx = _carpetCtx;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, W, H);

        const cells = [];
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                if (carpetGrid[r] && carpetGrid[r][c] && isPlayableCell(r, c)) cells.push([r, c]);
            }
        }
        _carpetCanvas.style.display = cells.length ? 'block' : 'none';
        if (!cells.length) { _stopCarpetLoop(); return; }

        const cw = W / COLS, ch = H / ROWS;
        const mt = _carpetMetrics(cw);                   // { M отступ (0), E кант, R радиус }

        // 0) Поле под ковром: серые квадраты остаются на месте во ВСЕХ клетках
        //    ковра — ковёр стелется поверх них (а не вместо них).
        for (let i = 0; i < cells.length; i++) _paintFieldPlate(ctx, cells[i][0], cells[i][1], cw, ch);

        // Ленивая (пере)выпечка спрайта цельного острова из ОСЕВШИХ клеток
        // (клетки с активным «раскатом» выпекаются позже — их дорисовывает живой слой,
        // а при оседании перевыпекаем — см. _carpetFrame).
        const settled = cells.filter(([r, c]) => !_carpetCellBirth.has(r + ',' + c));
        const key = W + 'x' + H + ':' + dpr + ':' + settled.length + ':' + settled.map(p => p[0] + ',' + p[1]).join(';');
        if (_spriteKey !== key || !_spriteCanvas) {
            _bakeCarpetSprite(W, H, settled, cw, ch, mt, dpr);
            _spriteKey = key;
            // Спрайт «растущих» клеток: живой слой раската рисует настоящую текстуру
            if (_carpetCellBirth.size) {
                const growing = cells.filter(([r, c]) => _carpetCellBirth.has(r + ',' + c));
                _bakeCarpetSpriteInto(_growingSpriteCanvas, W, H, growing, cw, ch, mt, dpr);
                _growingSpriteKey = key + ':G:' + growing.map(p => p[0] + ',' + p[1]).join(';');
            }
        }

        // Внешний контур острова (CSS-px) — клип для idle-блеска и рамки раскат
        _islandPathCss = new Path2D();
        cells.forEach(([r, c]) => _islandPathCss.addPath(_carpetCellPath(r, c, cw, ch, mt.M, mt.R)));

        _startCarpetLoop();
    }

    /** Off-screen спрайт «цельный остров» — статичная часть ковра:
     *  тень «лежания» + тонкий тёмный кант со швом-строчкой + ворс.
     *  Тень/кант/ворс заливаются ОДНИМ union-путём — стыков между клетками нет. */
    function _bakeCarpetSprite(W, H, cells, cw, ch, mt, dpr) {
        _bakeCarpetSpriteInto(null, W, H, cells, cw, ch, mt, dpr);
    }
    /** Выпечка спрайта ковра в заданный canvas (или в новый). Отдельный вход для
     *  спрайта «растущих» клеток: живой слой раската должен рисовать настоящую
     *  текстуру ковра с тенью/кантом/ворсом, а не пустоту. */
    function _bakeCarpetSpriteInto(target, W, H, cells, cw, ch, mt, dpr) {
        const sc = target || document.createElement('canvas');
        sc.width = Math.round(W * dpr);
        sc.height = Math.round(H * dpr);
        const c2 = sc.getContext('2d');
        if (!cells.length) { if (!target) _spriteCanvas = sc; return sc; }
        c2.setTransform(dpr, 0, 0, dpr, 0, 0);
        const union = new Path2D();     // силуэт острова (контур с отступом M)
        const unionTex = new Path2D();  // внутренняя часть под ворс (за кантом)
        cells.forEach(([r, c]) => {
            union.addPath(_carpetCellPath(r, c, cw, ch, mt.M, mt.R));
            unionTex.addPath(_carpetCellPath(r, c, cw, ch, mt.M + mt.E, Math.max(3, mt.R - mt.E)));
        });
        // 1) мягкая тень (ковёр лежит НА поле) + тёмный кант по контуру острова
        c2.save();
        c2.shadowColor = 'rgba(0,0,0,0.42)';
        c2.shadowBlur = 8;
        c2.shadowOffsetY = 4;
        c2.fillStyle = '#470408';
        c2.fill(union);
        c2.restore();
        // 2) ворс — одним куском по всему острову (непрерывный узор, без стыков)
        if (_carpetImgObj) {
            const pat = c2.createPattern(_carpetImgObj, 'repeat');
            try { pat.setTransform(new DOMMatrix().scaleSelf(cw / _carpetImgObj.width, ch / _carpetImgObj.height)); }
            catch (e) { /* старый WebKit: узор в исходном масштабе */ }
            c2.fillStyle = pat;
        } else {
            c2.fillStyle = '#b4231f';
        }
        c2.fill(unionTex);
        // 3) шов-строчка: светлый пунктир чуть внутри канта (только контурные стороны)
        c2.save();
        c2.strokeStyle = 'rgba(255,150,130,0.55)';
        c2.lineWidth = Math.max(1.1, cw * 0.04);
        c2.lineCap = 'round';
        c2.setLineDash([cw * 0.09, cw * 0.08]);
        cells.forEach(([r, c]) => c2.stroke(_carpetContourStroke(r, c, cw, ch, mt.M + mt.E * 0.5, Math.max(2, mt.R - mt.E))));
        c2.restore();
        if (!target) _spriteCanvas = sc;
        return sc;
    }

    /** Метрики ковра (в px клетки).
     *  M = 0: ковёр занимает клетку ЦЕЛИКОМ, стык-в-стык с соседями;
     *  серые квадраты поля никуда не деваются — они рисуются на канвасе
     *  ПОД ковром (_paintFieldPlate), ковёр стелется ПОВЕРХ поля. */
    function _carpetMetrics(cw) {
        return {
            M: 0,                                    // без отступа: полная клетка, швы встык
            E: Math.max(2, cw * 0.055),              // тонкий кант (как на референсе)
            R: Math.max(4, Math.min(10, cw * 0.18))  // радиус ТОЛЬКО контурных углов
        };
    }

    /** Серая лунка поля ПОД ковром: ковёр не заменяет клетку, а лежит на ней.
     *  Силуэт лунки = контур ковра (те же neighbor-aware скругления по внешним
     *  углам острова) — иначе квадратные «уши» серого поля торчат из-под
     *  скруглённых углов ковра.
     *  Рисуется на канвасе до ковра каждый кадр (видна в углах контура
     *  и во время раската, пока ковёр клетки ещё растёт). */
    function _paintFieldPlate(ctx, r, c, cw, ch) {
        const mt = _carpetMetrics(cw);
        const path = _carpetCellPath(r, c, cw, ch, mt.M, mt.R);
        ctx.fillStyle = '#C8C8C8';
        ctx.fill(path);
        // объём «лунки»: светлый верх / тёмный низ — как у .grid-cell в CSS
        const y = r * ch;
        const g = ctx.createLinearGradient(0, y, 0, y + ch);
        g.addColorStop(0, 'rgba(255,255,255,0.50)');
        g.addColorStop(0.45, 'rgba(255,255,255,0)');
        g.addColorStop(1, 'rgba(0,0,0,0.12)');
        ctx.fillStyle = g;
        ctx.fill(path);
    }

    /** Путь клетки: стороны к соседям-коврам смыкаются ВСТЫК (0.5px внахлёст
     *  только против волосяных щелей — шов не виден), контурные стороны идут
     *  ровно по границе клетки (inset=0 — ковёр занимает клетку целиком);
     *  радиус — только на контурных углах острова. */
    function _carpetCellPath(r, c, cw, ch, inset, rad) {
        const hasL = hasCarpetAt(r, c - 1), hasR = hasCarpetAt(r, c + 1);
        const hasT = hasCarpetAt(r - 1, c), hasB = hasCarpetAt(r + 1, c);
        const x0 = c * cw + (hasL ? -0.5 : inset);
        const y0 = r * ch + (hasT ? -0.5 : inset);
        const x1 = (c + 1) * cw + (hasR ? 0.5 : -inset);
        const y1 = (r + 1) * ch + (hasB ? 0.5 : -inset);
        const maxR = Math.max(0, Math.min((x1 - x0) / 2, (y1 - y0) / 2));
        rad = Math.min(rad, maxR);
        const rtl = (!hasT && !hasL) ? rad : 0;
        const rtr = (!hasT && !hasR) ? rad : 0;
        const rbr = (!hasB && !hasR) ? rad : 0;
        const rbl = (!hasB && !hasL) ? rad : 0;
        const p = new Path2D();
        p.moveTo(x0 + rtl, y0);
        p.lineTo(x1 - rtr, y0); if (rtr) p.quadraticCurveTo(x1, y0, x1, y0 + rtr);
        p.lineTo(x1, y1 - rbr); if (rbr) p.quadraticCurveTo(x1, y1, x1 - rbr, y1);
        p.lineTo(x0 + rbl, y1); if (rbl) p.quadraticCurveTo(x0, y1, x0, y1 - rbl);
        p.lineTo(x0, y0 + rtl); if (rtl) p.quadraticCurveTo(x0, y0, x0 + rtl, y0);
        p.closePath();
        return p;
    }

    /** Путь ТОЛЬКО контурных сторон клетки (для шва-строчки): внутренние стыки
     *  острова не прошиваются; двойные контурные углы — скруглённые дуги. */
    function _carpetContourStroke(r, c, cw, ch, i, rad) {
        const hasL = hasCarpetAt(r, c - 1), hasR = hasCarpetAt(r, c + 1);
        const hasT = hasCarpetAt(r - 1, c), hasB = hasCarpetAt(r + 1, c);
        const x0 = c * cw + (hasL ? 0 : i), y0 = r * ch + (hasT ? 0 : i);
        const x1 = (c + 1) * cw + (hasR ? 0 : -i), y1 = (r + 1) * ch + (hasB ? 0 : -i);
        const maxR = Math.max(0, Math.min((x1 - x0) / 2, (y1 - y0) / 2));
        rad = Math.min(rad, maxR);
        const p = new Path2D();
        if (!hasT) { p.moveTo(x0 + (!hasL ? rad : 0), y0); p.lineTo(x1 - (!hasR ? rad : 0), y0); }
        if (!hasB) { p.moveTo(x0 + (!hasL ? rad : 0), y1); p.lineTo(x1 - (!hasR ? rad : 0), y1); }
        if (!hasL) { p.moveTo(x0, y0 + (!hasT ? rad : 0)); p.lineTo(x0, y1 - (!hasB ? rad : 0)); }
        if (!hasR) { p.moveTo(x1, y0 + (!hasT ? rad : 0)); p.lineTo(x1, y1 - (!hasB ? rad : 0)); }
        const arc = (cx, cy, a0, a1) => {
            p.moveTo(cx + rad * Math.cos(a0), cy + rad * Math.sin(a0));
            p.arc(cx, cy, rad, a0, a1);
        };
        if (!hasT && !hasL) arc(x0 + rad, y0 + rad, Math.PI, Math.PI * 1.5);
        if (!hasT && !hasR) arc(x1 - rad, y0 + rad, Math.PI * 1.5, Math.PI * 2);
        if (!hasB && !hasR) arc(x1 - rad, y1 - rad, 0, Math.PI * 0.5);
        if (!hasB && !hasL) arc(x0 + rad, y1 - rad, Math.PI * 0.5, Math.PI);
        return p;
    }

    function scheduleCarpetRedraw(delay) {
        if (_carpetRedrawTimer) clearTimeout(_carpetRedrawTimer);
        _carpetRedrawTimer = setTimeout(drawCarpetCanvas, delay || 30);
    }

    /* ── rAF-цикл живого ковра: idle-блеск ворса + раскаты клеток ────────── */
    function _startCarpetLoop() {
        if (_carpetRafId == null) _carpetRafId = requestAnimationFrame(_carpetFrame);
        // Страховка: если rAF кем-то остановлен — раз в ~секунду будим.
        if (!_carpetIdleTimer) _carpetIdleTimer = setInterval(() => {
            if (_carpetRafId == null && _carpetCanvas && _carpetCanvas.style.display === 'block') _startCarpetLoop();
        }, 1000);
    }
    function _stopCarpetLoop() {
        if (_carpetRafId != null) { cancelAnimationFrame(_carpetRafId); _carpetRafId = null; }
    }
    function _carpetFrame(ts) {
        _carpetRafId = null;
        if (!_carpetCanvas || !_carpetCtx || !_spriteCanvas || !_carpetCanvas.isConnected ||
            _carpetCanvas.style.display !== 'block' || !boardEl) return;
        const W = boardEl.clientWidth, H = boardEl.clientHeight;
        if (!W || !H) return;
        const dpr = window.devicePixelRatio || 1;
        if (_carpetCanvas.width !== Math.round(W * dpr) || _carpetCanvas.height !== Math.round(H * dpr)) {
            _carpetCanvas.width = Math.round(W * dpr);
            _carpetCanvas.height = Math.round(H * dpr);
        }
        if (_spriteKey === '') { drawCarpetCanvas(); return; } // клетка осела: перевыпечь спрайт (без мигания — тот же кадр)
        const ctx = _carpetCtx;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, W, H);

        // 0) Серые лунки поля под ковром (и в каждом кадре живого слоя —
        //    иначе во время раската сквозь прозрачный канвас темнеет комната)
        {
            const cw0 = W / COLS, ch0 = H / ROWS;
            for (let r = 0; r < ROWS; r++) {
                for (let c = 0; c < COLS; c++) {
                    if (carpetGrid[r] && carpetGrid[r][c] && isPlayableCell(r, c)) {
                        _paintFieldPlate(ctx, r, c, cw0, ch0);
                    }
                }
            }
        }

        // 1) Цельный остров (спрайт)
        ctx.drawImage(_spriteCanvas, 0, 0, W, H);

        // 2) Раскаты: каждая новая клетка растёт от точки-источника (раскат
        //    «край ковра движется в сторону новой клетки»), в конце — вспышка + bounce;
        //    по завершении клетка оседает в спрайт (перевыпечка на следующем кадре).
        const now = performance.now();
        if (_carpetCellBirth.size) {
            let settledAny = false;
            const cw = W / COLS, ch = H / ROWS;
            _carpetCellBirth.forEach((b, k) => {
                const raw = (now - b.t0) / b.dur;
                if (raw >= 1) { _carpetCellBirth.delete(k); settledAny = true; return; }
                const p = _easeOutCubic(Math.min(1, Math.max(0, raw)));
                // Геометрия клетки
                const x0 = b.c * cw, y0 = b.r * ch, x1 = x0 + cw, y1 = y0 + ch;
                const g0x = x0 + b.fx * cw, g0y = y0 + b.fy * ch;      // точка-источник
                // текущий фронт раската: от источника наружу по осям
                const exL = g0x - p * (g0x - x0), exR = g0x + p * (x1 - g0x);
                const exT = g0y - p * (g0y - y0), exB = g0y + p * (y1 - g0y);
                //bounce:в конце весь фрагмент чуть подпрыгивает (scale от источника)
                const bounce = raw > 0.75 ? Math.sin((raw - 0.75) / 0.25 * Math.PI) * 0.035 : 0;
                const sc = 1 + bounce;
                ctx.save();
                // ковёр физически не выходит за контур острова
                if (_islandPathCss) ctx.clip(_islandPathCss);
                ctx.translate(g0x, g0y);
                ctx.scale(sc, sc);
                ctx.translate(-g0x, -g0y);
                ctx.beginPath();
                ctx.rect(exL, exT, exR - exL, exB - exT);
                ctx.clip();
                // Живой слой: настоящая текстура растущих клеток (спрайт), а не пустота —
                // ковёр визуально РАСТЁТ от точки-источника, а не появляется скачком
                ctx.drawImage(_growingSpriteCanvas || _spriteCanvas, 0, 0, W, H);
                // мягкая тень на фронте раскатa («край ковра заворачивается»)
                const bandW = Math.max(6, cw * 0.22), bA = 0.38 * (1 - p * 0.55);
                const edgeBand = (ex, ey, w, h, horiz) => {
                    const g = horiz
                        ? ctx.createLinearGradient(ex, 0, ex + w, 0)
                        : ctx.createLinearGradient(0, ey, 0, ey + h);
                    g.addColorStop(0, 'rgba(60,0,5,0)');
                    g.addColorStop(1, 'rgba(60,0,5,' + bA.toFixed(3) + ')');
                    ctx.fillStyle = g;
                    ctx.fillRect(ex, ey, w, h);
                };
                if (exL > x0 + 1) edgeBand(exL - bandW, y0, bandW, ch, true);
                if (exR < x1 - 1) edgeBand(exR, y0, bandW, ch, true);
                if (exT > y0 + 1) edgeBand(x0, exT - bandW, cw, bandW, false);
                if (exB < y1 - 1) edgeBand(x0, exB, cw, bandW, false);
                // тёплая вспышка на фронте (затухает к концу раската)
                if (p < 0.85) {
                    const fa = 0.4 * (1 - p / 0.85);
                    const gg = ctx.createRadialGradient(g0x, g0y, 0, g0x, g0y, Math.max(cw, ch) * (0.35 + p * 0.75));
                    gg.addColorStop(0, 'rgba(255,220,150,' + fa.toFixed(3) + ')');
                    gg.addColorStop(1, 'rgba(255,220,150,0)');
                    ctx.fillStyle = gg;
                    ctx.fillRect(x0 - 4, y0 - 4, cw + 8, ch + 8);
                }
                ctx.restore();
            });
            if (settledAny) _spriteKey = ''; // перевыпечка тем же кадром — см. начало _carpetFrame
        }

        // 3) Idle-блеск ворса: узкая мягкая полоса света скользит по острову (3.2 c)
        if (_islandPathCss) {
            const ph = ((now - _carpetTime0) % CARPET_IDLE_MS) / CARPET_IDLE_MS;
            const bx = -H * 0.4 + ph * (W + H * 0.8);
            ctx.save();
            ctx.clip(_islandPathCss);
            const a = 0.05 * Math.sin(Math.PI * ph); // мягкое появление/затухание
            if (a > 0.002) {
                const g = ctx.createLinearGradient(bx - H * 0.3, 0, bx + H * 0.3, H);
                g.addColorStop(0, 'rgba(255,255,255,0)');
                g.addColorStop(0.5, 'rgba(255,235,220,' + a.toFixed(3) + ')');
                g.addColorStop(1, 'rgba(255,255,255,0)');
                ctx.fillStyle = g;
                ctx.fillRect(0, 0, W, H);
            }
            ctx.restore();
        }

        _carpetRafId = requestAnimationFrame(_carpetFrame);
    }

    function countActiveDonuts() {
        let count = 0;
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                if (grid[r][c] && grid[r][c].type === 'donut') {
                    count++;
                }
            }
        }
        return count;
    }

    // Безопасный доступ к layout (дыры / битый сейв / зона)
    function isPlayableCell(r, c) {
        return !!(levelLayout[r] && levelLayout[r][c] !== 0 && levelLayout[r][c] !== undefined);
    }

    /** Диапазон колонок текущей фазы скролла [cMin, cMax] или null */
    function getScrollPhaseColRange() {
        if (!window.__isScrollField || !window.__phaseRanges || !window.__phaseRanges.length) return null;
        const range = window.__phaseRanges[window.__currentPhase | 0];
        return range || null;
    }

    /** Клетка в текущей видимой/активной фазе скролла (на обычных уровнях — всегда true) */
    function isInCurrentScrollPhase(r, c) {
        const range = getScrollPhaseColRange();
        if (!range) return true;
        return c >= range[0] && c <= range[1];
    }

    /** Оставить только клетки текущей фазы (массив [r,c] или Set ключей "r,c") */
    function filterCellsToCurrentPhase(cells) {
        const range = getScrollPhaseColRange();
        if (!range) return cells;
        if (cells instanceof Set) {
            const out = new Set();
            cells.forEach(k => {
                const parts = String(k).split(',');
                const cc = parseInt(parts[1], 10);
                if (cc >= range[0] && cc <= range[1]) out.add(k);
            });
            return out;
        }
        if (Array.isArray(cells)) {
            return cells.filter(cell => {
                const c = Array.isArray(cell) ? cell[1] : cell.c;
                return c >= range[0] && c <= range[1];
            });
        }
        return cells;
    }

    /** Синхронизация COLS/ROWS с текущим levelLayout + CSS-переменные + aspect-ratio.
     *  Вызывать ПОСЛЕ любого изменения levelLayout (начало уровня, смена зоны). */
    function syncGridDimensions() {
        if (!levelLayout || !levelLayout.length) return;
        ROWS = levelLayout.length;
        COLS = levelLayout[0] ? levelLayout[0].length : COLS;
        const isScroll = !!window.__isScrollField;
        // preferred из уровня; runtime может расширить, если фаза шире (фаза 3)
        let viewCols = isScroll
            ? ((window.__viewCols | 0) || (window.__viewColsConfigured | 0) || 9)
            : COLS;
        if (isScroll) {
            const bounds = getScrollPhaseContentBounds(window.__currentPhase | 0);
            if (bounds && bounds.span > viewCols) {
                viewCols = Math.min(COLS, bounds.span);
            }
            // также не уже phase range, если range ≤ 10 (чтобы «рамка» фазы целиком)
            const range = (window.__phaseRanges || [])[window.__currentPhase | 0];
            if (range) {
                const phaseW = (range[1] | 0) - (range[0] | 0) + 1;
                // не раздуваем выше 10 на узком экране — span уже учтён
                if (phaseW <= 10 && phaseW > viewCols && bounds && bounds.span >= phaseW - 1) {
                    viewCols = Math.min(COLS, Math.max(viewCols, bounds.span));
                }
            }
            window.__viewCols = viewCols;
        }

        document.documentElement.style.setProperty('--cols', String(COLS));
        document.documentElement.style.setProperty('--rows', String(ROWS));
        document.documentElement.style.setProperty('--view-cols', String(viewCols));

        const wrap = document.getElementById('boardWrap');
        if (wrap) wrap.classList.toggle('scroll-field-mode', isScroll);

        /** Размер клетки в px → continuous UV ковра (бесшовный стык). */
        const publishCellSize = (cellPxW, cellPxH) => {
            // без round: дробные px, чтобы UV совпал с реальным layout
            const cw = Math.max(1, +cellPxW || 1);
            const ch = Math.max(1, +cellPxH || 1);
            const cws = cw + 'px';
            const chs = ch + 'px';
            document.documentElement.style.setProperty('--cell-w', cws);
            document.documentElement.style.setProperty('--cell-h', chs);
            if (boardEl) {
                boardEl.style.setProperty('--cell-w', cws);
                boardEl.style.setProperty('--cell-h', chs);
            }
        };

        if (isScroll && boardEl && viewCols > 0) {
            let scrollViewport = window.__scrollViewportEl;
            if (!scrollViewport || !scrollViewport.isConnected) {
                scrollViewport = document.createElement('div');
                scrollViewport.id = 'scrollViewport';
                scrollViewport.className = 'scroll-viewport';
                const parent = boardEl.parentElement;
                if (parent) {
                    if (parent.id === 'scrollViewport') {
                        scrollViewport = parent;
                    } else {
                        parent.insertBefore(scrollViewport, boardEl);
                        scrollViewport.appendChild(boardEl);
                    }
                }
                window.__scrollViewportEl = scrollViewport;
            }

            // Квадратные клетки: cell = min(доступная ширина/viewCols, высота)
            // Окно = viewCols × ROWS клеток; доска = COLS × ROWS клеток.
            const wrapEl = wrap || scrollViewport.parentElement;
            const availW = Math.max(120, (wrapEl && wrapEl.clientWidth) || 320);
            // высота окна ограничим, чтобы не вылезать из экрана
            const availH = Math.max(120, Math.min(
                availW * (ROWS / viewCols),
                (window.innerHeight * 0.55) || 400
            ));
            const cell = Math.max(1, Math.floor(Math.min(availW / viewCols, availH / ROWS)));
            publishCellSize(cell, cell);
            const viewW = cell * viewCols;
            const viewH = cell * ROWS;
            const boardW = cell * COLS;
            const boardH = cell * ROWS;

            // offset: держим полный контент текущей фазы в окне
            if (window.__phaseRanges && window.__phaseRanges.length) {
                window.__viewColOffset = computeScrollOffsetForPhase(window.__currentPhase | 0);
            }

            if (wrap) {
                wrap.style.width = viewW + 'px';
                wrap.style.maxWidth = '100%';
                wrap.style.height = viewH + 'px';
                wrap.style.aspectRatio = 'auto';
            }
            scrollViewport.style.cssText = [
                'overflow:hidden',
                'width:' + viewW + 'px',
                'height:' + viewH + 'px',
                'max-width:100%',
                'position:relative',
                'display:block',
                'flex:0 0 auto'
            ].join(';');

            boardEl.style.setProperty('width', boardW + 'px', 'important');
            boardEl.style.setProperty('height', boardH + 'px', 'important');
            boardEl.style.setProperty('max-width', 'none', 'important');
            boardEl.style.setProperty('aspect-ratio', 'auto', 'important');
            boardEl.style.flex = '0 0 auto';
            boardEl.style.position = 'relative';
            applyScrollTransform();
        } else if (boardEl) {
            if (window.__scrollViewportEl) {
                const vp = window.__scrollViewportEl;
                if (vp.parentElement && boardEl.parentElement === vp) {
                    vp.parentElement.insertBefore(boardEl, vp);
                    vp.remove();
                }
                window.__scrollViewportEl = null;
            }
            if (wrap) {
                wrap.classList.remove('scroll-field-mode');
                wrap.style.width = '';
                wrap.style.height = '';
                wrap.style.maxWidth = '';
                wrap.style.aspectRatio = '';
            }
            boardEl.style.removeProperty('width');
            boardEl.style.removeProperty('max-width');
            boardEl.style.removeProperty('height');
            boardEl.style.removeProperty('aspect-ratio');
            boardEl.style.flex = '';
            boardEl.style.transform = '';
            boardEl.style.transition = '';
            // после сброса scroll-размеров — актуальный размер клетки
            // ПОРТРЕТНОЕ ПОЛЕ (ROWS > COLS): при ширине 100% доска (aspect-ratio
            // cols/rows) вырастает выше экрана — нижние ряды уходят под панель
            // бустеров. Сжимаем клетки так, чтобы ВСЯ доска влезла по высоте
            // (та же математика, что у scroll-поля выше). Квадратные/широкие
            // поля не трогаем — поведение не меняется. Блок идемпотентен:
            // выше размеры уже сброшены, меряем каждый раз заново.
            if (ROWS > COLS) {
                const availW = Math.max(120, (wrap && wrap.clientWidth) || 320);
                const availH = Math.max(160,
                    (wrap && wrap.clientHeight > 100 ? wrap.clientHeight : 0) ||
                    Math.round(window.innerHeight * 0.55));
                const natCell = availW / COLS;
                if (natCell * ROWS > availH) {
                    const cell = Math.max(24, Math.floor(Math.min(natCell, availH / ROWS)));
                    publishCellSize(cell, cell);
                    boardEl.style.setProperty('width', (cell * COLS) + 'px', 'important');
                    boardEl.style.setProperty('height', (cell * ROWS) + 'px', 'important');
                    boardEl.style.setProperty('max-width', 'none', 'important');
                    boardEl.style.setProperty('aspect-ratio', 'auto', 'important');
                    boardEl.style.margin = '0 auto';
                }
            }
            const bw = boardEl.clientWidth || boardEl.offsetWidth || 0;
            const bh = boardEl.clientHeight || boardEl.offsetHeight || 0;
            if (bw > 0 && bh > 0 && COLS > 0 && ROWS > 0) {
                publishCellSize(bw / COLS, bh / ROWS);
            }
        }
    }

    function clampScrollOffset(offset) {
        const viewCols = (window.__viewCols | 0) || COLS;
        const maxOff = Math.max(0, COLS - viewCols);
        return Math.max(0, Math.min(maxOff, offset | 0));
    }

    /** BBox playable-колонок фазы {cMin,cMax,span} или null */
    function getScrollPhaseContentBounds(phaseIdx) {
        const ranges = window.__phaseRanges || [];
        const range = ranges[phaseIdx | 0];
        if (!range || !levelLayout || !levelLayout.length) return null;
        const cLo = range[0] | 0, cHi = range[1] | 0;
        let cMin = Infinity, cMax = -1;
        for (let r = 0; r < levelLayout.length; r++) {
            const row = levelLayout[r];
            if (!row) continue;
            for (let c = cLo; c <= cHi && c < row.length; c++) {
                if (row[c] === 0 || row[c] == null) continue;
                if (c < cMin) cMin = c;
                if (c > cMax) cMax = c;
            }
        }
        if (cMax < 0) return { cMin: cLo, cMax: cHi, span: Math.max(1, cHi - cLo + 1), empty: true };
        return { cMin, cMax, span: cMax - cMin + 1, empty: false };
    }

    /**
     * Offset окна так, чтобы весь playable-контент фазы влез во viewCols.
     * Баг фазы 3: range=[24,33] (10 кол.), viewCols=9, offset=24 → видны 24–32, col 33 обрезан.
     * Контент 25–33 → offset=25, окно 25–33 — всё видно.
     */
    function computeScrollOffsetForPhase(phaseIdx) {
        const viewCols = (window.__viewCols | 0) || 9;
        const bounds = getScrollPhaseContentBounds(phaseIdx);
        if (!bounds) {
            const range = (window.__phaseRanges || [])[phaseIdx | 0];
            return clampScrollOffset(range ? (range[0] | 0) : 0);
        }
        if (bounds.empty) return clampScrollOffset(bounds.cMin);
        const cMin = bounds.cMin, cMax = bounds.cMax;
        // Окно [off, off+viewCols-1] должно покрыть [cMin, cMax]
        const loOff = Math.max(0, cMax - viewCols + 1);
        const hiOff = Math.min(cMin, Math.max(0, COLS - viewCols));
        if (loOff <= hiOff) {
            const mid = (cMin + cMax + 1) / 2;
            const preferred = Math.round(mid - viewCols / 2);
            return clampScrollOffset(Math.max(loOff, Math.min(hiOff, preferred)));
        }
        // Контент шире окна — к правому краю (последняя фаза)
        return clampScrollOffset(loOff);
    }

    function applyScrollTransform() {
        const isScroll = !!(window.__isScrollField && window.__viewCols > 0);
        if (!isScroll || !boardEl) return;
        const offset = clampScrollOffset(window.__viewColOffset || 0);
        window.__viewColOffset = offset;
        // сдвиг в px: offset * (boardWidth / COLS)
        const boardW = boardEl.offsetWidth || parseFloat(boardEl.style.width) || 0;
        if (boardW > 0 && COLS > 0) {
            const px = (boardW / COLS) * offset;
            boardEl.style.transform = 'translateX(' + (-px) + 'px)';
        } else {
            boardEl.style.transform = 'translateX(calc(-100% * ' + offset + ' / ' + COLS + '))';
        }
    }

    /** Для скролл-поля: все ли играбельные клетки в текущей фазе застелены? */
    function isScrollPhaseFull() {
        if (!window.__isScrollField || !window.__phaseRanges.length) return false;
        const phase = window.__currentPhase | 0;
        const range = window.__phaseRanges[phase];
        if (!range) return false;
        const cMin = range[0], cMax = range[1];
        let any = false;
        for (let r = 0; r < ROWS; r++) {
            for (let c = cMin; c <= cMax; c++) {
                if (!isPlayableCell(r, c)) continue;
                any = true;
                if (!(carpetGrid[r] && carpetGrid[r][c])) return false;
            }
        }
        return any; // пустая фаза не считается «завершённой»
    }

    /**
     * Переход к следующей фазе скролл-поля (автоперекат вправо).
     * Вызывается, когда текущая фаза полностью застелена ковром.
     */
    function advanceScrollPhase() {
        if (window.__scrollPhaseChanging) return;
        if (!window.__isScrollField || !window.__phaseRanges.length) return;
        const nextPhase = (window.__currentPhase | 0) + 1;
        const range = window.__phaseRanges[nextPhase];
        if (!range) return;

        window.__scrollPhaseChanging = true;
        busy = true;
        clearTimeout(hintTimeout);
        if (typeof removeCurrentHints === 'function') removeCurrentHints();

        const fromPhase = (window.__currentPhase | 0) + 1;
        const toPhase = nextPhase + 1;
        const total = window.__phaseRanges.length;
        pulseToast(`✅ Фаза ${fromPhase}/${total} готова! Перекат…`);

        // Offset по bbox playable фазы (не сырой range[0] — иначе 3-я фаза обрезается)
        window.__currentPhase = nextPhase;
        const toOffset = computeScrollOffsetForPhase(nextPhase);
        window.__viewColOffset = toOffset;

        if (boardEl) {
            boardEl.classList.remove('scroll-h-out', 'scroll-h-in');
            const boardW = boardEl.offsetWidth || parseFloat(boardEl.style.width) || 0;
            const px = boardW > 0 && COLS > 0 ? (boardW / COLS) * toOffset : 0;
            boardEl.style.transition = 'transform 0.55s cubic-bezier(0.25, 0.9, 0.3, 1)';
            void boardEl.offsetWidth;
            boardEl.style.transform = 'translateX(' + (-px) + 'px)';
        } else {
            applyScrollTransform();
        }

        setTimeout(() => {
            if (boardEl) boardEl.style.transition = '';
            // пересчитать геометрию окна (resize-safe) и offset
            syncGridDimensions();
            // после resize снова прижать окно к полному контенту фазы
            window.__viewColOffset = computeScrollOffsetForPhase(window.__currentPhase | 0);
            applyScrollTransform();
            updateMatch3HUD();
            window.__scrollPhaseChanging = false;
            busy = false;
            pulseToast(`🟥 Фаза ${toPhase}/${total}`);
            resetHintTimer();
            setTimeout(() => checkEndConditions(), 80);
        }, 580);
    }
    /** Wiki: в желе нет фишек — только вишни; клетка занята желе до снятия слоёв */
    function isJellyBlocked(r, c) {
        return !!(jellyGrid[r] && jellyGrid[r][c] > 0);
    }
    /** Жалюзи закрывают клетку — фишки не стоят, пока не поднять */
    function isBlindBlocked(r, c) {
        return !!(blindGrid[r] && blindGrid[r][c]);
    }
    function isCellBlockedForChip(r, c) {
        return isJellyBlocked(r, c) || isBlindBlocked(r, c) || (chainBlockGrid[r] && chainBlockGrid[r][c]);
    }

    const GRAV_NEIGHBORS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    const GRAV_STEP = { down: [1, 0], up: [-1, 0], left: [0, -1], right: [0, 1] };

    /** Направление гравитации конкретной клетки: своя зона (L25) или общее для уровня */
    function cellGravityDir(r, c) {
        if (gravityZones && gravityZones.length) {
            for (let i = 0; i < gravityZones.length; i++) {
                const z = gravityZones[i];
                if (r >= z.r0 && r <= z.r1 && c >= z.c0 && c <= z.c1) return z.dir;
            }
        }
        return gravityDir || 'down';
    }

    function isVerticalGrav(dir) {
        return dir === 'down' || dir === 'up';
    }

    /**
     * Вычислить chainBlockGrid: клетки «за» цепью по направлению гравитации —
     * играбельные, но пустые, пока цепь не сломаем.
     * Цепь блокирует свой отрезок в направлении падения и не выходит за свою зону.
     */
    function computeChainBlockGrid() {
        if (!chainGrid || !chainGrid.length || !levelLayout) return;
        // Сброс
        for (let r = 0; r < ROWS; r++) {
            if (!chainBlockGrid[r]) chainBlockGrid[r] = [];
            for (let c = 0; c < COLS; c++) chainBlockGrid[r][c] = false;
        }
        // В кампании цепь держит только ту фишку, на которой висит.
        if (campaignLevel) return;
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                if (!levelLayout[r] || levelLayout[r][c] !== 1) continue;
                if (!(chainGrid[r] && chainGrid[r][c] > 0)) continue;
                const dir = cellGravityDir(r, c);
                const step = GRAV_STEP[dir] || GRAV_STEP.down;
                let nr = r + step[0], nc = c + step[1];
                while (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS) {
                    if (!levelLayout[nr] || levelLayout[nr][nc] !== 1) break;
                    if (cellGravityDir(nr, nc) !== dir) break;
                    if (chainGrid[nr] && chainGrid[nr][nc] > 0) break; // следующая цепь блокирует сама
                    if (!(carpetGrid[nr] && carpetGrid[nr][nc])) chainBlockGrid[nr][nc] = true;
                    nr += step[0]; nc += step[1];
                }
            }
        }
    }

    /**
     * Пересчитать chain-block после сломанной цепи.
     * Полный пересчёт дешевле, чем хрупкая логика «ниже и правее»: цепей на поле немного.
     */
    function recalcChainBlockBelow(startRow, col) {
        if (!chainBlockGrid || !levelLayout) return;
        computeChainBlockGrid();
    }

    /** Развернуть code 29 / blindLayout в blindGrid до спавна (кот/фишки не ставятся на жалюзи) */
    function prepareBlindGridFromLayout() {
        if (!levelLayout || !levelLayout.length) return;
        if (!blindGrid || !blindGrid.length) {
            blindGrid = [];
            for (let r = 0; r < ROWS; r++) blindGrid.push(new Array(COLS).fill(false));
        }
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                if (levelLayout[r][c] !== 29) continue;
                for (let rr = r; rr < Math.min(ROWS, r + 4); rr++) {
                    if (!levelLayout[rr] || levelLayout[rr][c] === 0) break;
                    if (!blindGrid[rr]) blindGrid[rr] = new Array(COLS).fill(false);
                    blindGrid[rr][c] = true;
                }
            }
        }
    }

    function countBlindsLeft() {
        let n = 0;
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                if (blindGrid[r] && blindGrid[r][c]) n++;
            }
        }
        return n;
    }

    function refreshBlindVisual(r, c) {
        const cellEl = document.querySelector(`.grid-cell[data-pos="${r},${c}"]`);
        if (!cellEl) return;
        cellEl.classList.toggle('blind', !!(blindGrid[r] && blindGrid[r][c]));
    }

    /** Поднять жалюзи в колонке: снимаем нижние закрытые клетки (amount шт.) */
    function raiseBlindInColumn(c, amount) {
        amount = Math.max(1, amount | 0);
        let raised = 0;
        for (let r = ROWS - 1; r >= 0 && raised < amount; r--) {
            if (!blindGrid[r] || !blindGrid[r][c]) continue;
            blindGrid[r][c] = false;
            blindsCleared++;
            refreshBlindVisual(r, c);
            raised++;
        }
        return raised;
    }

    /**
     * Матч рядом → +1 клетка жалюзи в затронутых колонках.
     * Горизонтальная ракета/взрыв → сильнее (несколько клеток / все колонки в footprint).
     */
    function applyBlindRaiseFromClear(clearSet, isExplosion) {
        if (!clearSet || !clearSet.size) return;
        const colAmt = Object.create(null);
        const bump = (c, n) => {
            if (c < 0 || c >= COLS) return;
            colAmt[c] = (colAmt[c] || 0) + n;
        };
        clearSet.forEach(k => {
            const [r, c] = String(k).split(',').map(Number);
            // клетка матча и соседи — если рядом есть жалюзи, колонка поднимается
            [[r, c], [r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]].forEach(([rr, cc]) => {
                if (rr < 0 || rr >= ROWS || cc < 0 || cc >= COLS) return;
                if (isBlindBlocked(rr, cc)) bump(cc, isExplosion ? 2 : 1);
            });
            // гориз. взрыв: вся колонка footprint
            if (isExplosion) bump(c, 1);
        });
        let any = false;
        Object.keys(colAmt).forEach(cs => {
            const c = Number(cs);
            if (raiseBlindInColumn(c, Math.min(4, colAmt[c]))) any = true;
        });
        if (any) {
            updateMatch3HUD();
        }
    }

    /** Телефон: раз в 2 хода игрока — 1 ход «звонит» (уязвим) */
    function tickPhonesAfterPlayerMove() {
        if (campaignLevel?.serviceRules) return;
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                const t = grid[r] && grid[r][c];
                if (!t || t.type !== 'phone' || t._dead) continue;
                if (t.phoneRinging) {
                    t.phoneRinging = false;
                    t.phoneTick = 0;
                } else {
                    t.phoneTick = (t.phoneTick | 0) + 1;
                    if (t.phoneTick >= 2) {
                        t.phoneRinging = true;
                        t.phoneTick = 0;
                    }
                }
                applySpecialClass(t);
            }
        }
    }

    function renderServicePhones() {
        grid.forEach((row, r) => row.forEach((tile, c) => {
            if (tile?.type !== 'phone' || tile._dead) return;
            tile.phoneRinging = (r + c * 2 + serviceMoves) % 3 !== 2;
            applySpecialClass(tile);
            tile.el.classList.toggle('service-phone', true);
            tile.el.title = tile.phoneRinging ? 'Телефон звонит' : 'Телефон в паузе';
            tile.el.setAttribute('aria-label', tile.el.title);
        }));
    }

    function updateServiceObstacles() {
        if (!campaignLevel?.serviceRules || serviceMoves === lastServiceUpdate) return;
        lastServiceUpdate = serviceMoves;
        renderServicePhones();
        if (!campaignLevel.oilLayout || serviceMoves % 3 || oilClearedOnMove) return;
        for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
            if (!oilGrid[r]?.[c]) continue;
            for (const [dr, dc] of GRAV_NEIGHBORS) {
                const y = r + dr, x = c + dc;
                const tile = grid[y]?.[x];
                if (!tile || oilGrid[y]?.[x] || !isNormalColor(tile.type) || wallBetween(r, c, y, x)) continue;
                oilGrid[y][x] = true;
                refreshCellLayerVisual(y, x);
                pulseToast('🛢️ Масло заняло соседнюю клетку');
                return;
            }
        }
    }

    function spendPlayerMove() {
        if (campaignLevel?.serviceRules) {
            serviceMoves++;
            oilClearedOnMove = false;
        }
        moves--;
        updateMatch3HUD();
        tickPhonesAfterPlayerMove();
    }

    /** Печка: соседний матч → пончик в свободную клетку «ниже» по гравитации */
    function tryOvenBake(r, c) {
        const dir = gravityDir || 'down';
        const opts = [];
        const order = dir === 'up' ? [[r - 1, c], [r, c - 1], [r, c + 1], [r + 1, c]]
            : dir === 'left' ? [[r, c - 1], [r - 1, c], [r + 1, c], [r, c + 1]]
            : dir === 'right' ? [[r, c + 1], [r - 1, c], [r + 1, c], [r, c - 1]]
            : [[r + 1, c], [r, c - 1], [r, c + 1], [r - 1, c]];
        order.forEach(([rr, cc]) => {
            if (rr < 0 || rr >= ROWS || cc < 0 || cc >= COLS) return;
            if (!isPlayableCell(rr, cc) || isCellBlockedForChip(rr, cc)) return;
            if (grid[rr][cc] === null) opts.push([rr, cc]);
        });
        if (!opts.length) return false;
        const [tr, tc] = opts[0];
        grid[tr][tc] = createTile(tr, tc, 'donut', tr);
        spawnMatchParticles(tr, tc, 'donut');
        return true;
    }

    let gravityRunning = false;

    /** Стенка между двумя соседними клетками (block swap / adj damage) */
    function wallBetween(r1, c1, r2, c2) {
        if (r1 === r2 && Math.abs(c1 - c2) === 1) {
            const cMin = Math.min(c1, c2);
            return !!(wallV[r1] && wallV[r1][cMin]);
        }
        if (c1 === c2 && Math.abs(r1 - r2) === 1) {
            const rMin = Math.min(r1, r2);
            return !!(wallH[rMin] && wallH[rMin][c1]);
        }
        return false;
    }

    function clearWallBetween(r1, c1, r2, c2) {
        if (r1 === r2 && Math.abs(c1 - c2) === 1) {
            const cMin = Math.min(c1, c2);
            if (wallV[r1]) wallV[r1][cMin] = false;
        } else if (c1 === c2 && Math.abs(r1 - r2) === 1) {
            const rMin = Math.min(r1, r2);
            if (wallH[rMin]) wallH[rMin][c1] = false;
        }
        refreshWallVisuals();
    }

    /** Взрыв/бустер ломает стены вокруг затронутых клеток */
    function damageWallsFromClear(clearSet) {
        if (!clearSet || !clearSet.size) return;
        let any = false;
        clearSet.forEach(k => {
            const [r, c] = String(k).split(',').map(Number);
            [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]].forEach(([nr, nc]) => {
                if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS) return;
                if (wallBetween(r, c, nr, nc)) {
                    clearWallBetween(r, c, nr, nc);
                    any = true;
                }
            });
        });
        if (any) pulseToast('🧱 Стена разрушена!');
    }

    function refreshWallVisuals() {
        if (!boardEl) return;
        boardEl.querySelectorAll('.grid-wall').forEach(el => el.remove());
        const cellPctX = 100 / COLS;
        const cellPctY = 100 / ROWS;
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                if (wallH[r] && wallH[r][c] && isPlayableCell(r, c) && isPlayableCell(r + 1, c)) {
                    const el = document.createElement('div');
                    el.className = 'grid-wall grid-wall-h';
                    el.style.left = (c * cellPctX) + '%';
                    el.style.top = ((r + 1) * cellPctY) + '%';
                    el.style.width = cellPctX + '%';
                    boardEl.appendChild(el);
                }
                if (wallV[r] && wallV[r][c] && isPlayableCell(r, c) && isPlayableCell(r, c + 1)) {
                    const el = document.createElement('div');
                    el.className = 'grid-wall grid-wall-v';
                    el.style.left = ((c + 1) * cellPctX) + '%';
                    el.style.top = (r * cellPctY) + '%';
                    el.style.height = cellPctY + '%';
                    boardEl.appendChild(el);
                }
            }
        }
    }

    function refreshPortalVisuals() {
        if (!boardEl) return;
        boardEl.querySelectorAll('.grid-portal').forEach(el => el.remove());
        if (!portals) return;
        const exits = Object.keys(portals);
        exits.forEach((destKey, pair) => {
            const [dr, dc] = destKey.split(',').map(Number);
            const src = String(portals[destKey]);
            const [sr, sc] = src.split(',').map(Number);
            const destBlocked = !!(grid[dr] && grid[dr][dc]);
            [[sr, sc, 'in'], [dr, dc, 'out']].forEach(([r, c, kind]) => {
                if (!isPlayableCell(r, c)) return;
                const cellEl = boardEl.querySelector(`.grid-cell[data-pos="${r},${c}"]`);
                if (!cellEl) return;
                const mark = document.createElement('div');
                mark.className = `grid-portal grid-portal-${kind}` +
                    (kind === 'out' && destBlocked ? ' portal-blocked' : '');
                mark.textContent = kind === 'in' ? '🔵' : (destBlocked ? '🔒' : '🟣');
                if (exits.length > 1) {
                    mark.classList.add('paired-portal');
                    mark.dataset.pair = String(pair + 1);
                }
                mark.title = kind === 'in' ? `Портал → ${destKey}` : `Выход (${src})`;
                cellEl.appendChild(mark);
            });
        });
    }

    function applyGravityDirClass() {
        if (!boardEl) return;
        boardEl.classList.remove('grav-down', 'grav-up', 'grav-left', 'grav-right', 'gravitation-active');
        const split = campaignLevel && gravityZones.length === 2;
        boardEl.classList.toggle('grav-split', !!split);
        boardEl.classList.add('grav-' + (gravityDir || 'down'));
        if (gravityDir && gravityDir !== 'down') {
            boardEl.classList.add('gravitation-active');
        }
    }

    /**
     * Укладка линии клеток по направлению гравитации.
     * cells: [{r,c}, ...] вдоль оси (low→high index); packToEnd = true для down/right.
     * Клетки с желе — «заняты» (фишки не падают внутрь, пока желе не снято).
     */
    function compactLine(cells, packToEnd) {
        if (!cells.length) return false;
        if (!boardShapeOk('compactLine')) return false;
        const movables = [];
        for (let i = 0; i < cells.length; i++) {
            const { r, c } = cells[i];
            if (!grid[r]) continue;
            // желе / жалюзи — фишки не живут внутри
            if (isCellBlockedForChip(r, c)) {
                if (grid[r][c] && isMovable(grid[r][c])) {
                    const t = grid[r][c];
                    movables.push(t);
                    grid[r][c] = null;
                }
                continue;
            }
            const t = grid[r][c];
            if (!t) continue;
            if (t._dead) {
                killTile(t, false);
                grid[r][c] = null;
                continue;
            }
            if (isMovable(t)) {
                movables.push(t);
                grid[r][c] = null;
            }
        }
        let moved = false;
        const canLand = (r, c) => !!grid[r] && grid[r][c] === null && !isCellBlockedForChip(r, c);
        if (packToEnd) {
            let mi = movables.length - 1;
            for (let i = cells.length - 1; i >= 0; i--) {
                const { r, c } = cells[i];
                if (!canLand(r, c)) continue;
                if (mi < 0) break;
                const t = movables[mi--];
                const oldR = t.row, oldC = t.col;
                if (t.row !== r || t.col !== c) moved = true;
                grid[r][c] = t;
                moveTileTo(t, r, c);
                const dist = Math.abs(r - oldR) + Math.abs(c - oldC);
                if (dist > 0) markTileLanded(t, dist);
            }
            while (mi >= 0) { killTile(movables[mi], false); mi--; }
        } else {
            let mi = 0;
            for (let i = 0; i < cells.length; i++) {
                const { r, c } = cells[i];
                if (!canLand(r, c)) continue;
                if (mi >= movables.length) break;
                const t = movables[mi++];
                const oldR = t.row, oldC = t.col;
                if (t.row !== r || t.col !== c) moved = true;
                grid[r][c] = t;
                moveTileTo(t, r, c);
                const dist = Math.abs(r - oldR) + Math.abs(c - oldC);
                if (dist > 0) markTileLanded(t, dist);
            }
            while (mi < movables.length) { killTile(movables[mi], false); mi++; }
        }
        return moved;
    }

    /** Совместимость: сегмент колонки вниз */
    function compactSegment(c, rows) {
        return compactLine(rows.map(r => ({ r, c })), true);
    }

    function compactColumn(c) {
        let moved = false;
        let r = 0;
        while (r < ROWS) {
            if (!isPlayableCell(r, c)) { r++; continue; }
            const seg = [];
            while (r < ROWS && isPlayableCell(r, c)) { seg.push(r); r++; }
            if (compactSegment(c, seg)) moved = true;
        }
        return moved;
    }

    /** Gravitation: compact along gravityDir (flicker shows direction) */
    function isChainBlocked(r, c) {
        return chainBlockGrid[r] && chainBlockGrid[r][c];
    }

    // Диагностика формы поля: фиксирует момент, когда размеры уровня и grid разошлись
    window.__m3Invariants = [];
    function boardShapeOk(tag) {
        const rows0 = (grid && grid[0]) ? grid[0].length : -1;
        if (!grid || grid.length !== ROWS || rows0 !== COLS) {
            if (window.__m3Invariants.length < 40) {
                window.__m3Invariants.push({ tag, rows: grid ? grid.length : -1, rows0, ROWS, COLS,
                    level: (typeof currentLevelId !== 'undefined' ? currentLevelId : null),
                    stack: String(new Error().stack || '').replace(/\s+/g, ' ').slice(0, 400) });
            }
            return false;
        }
        return true;
    }
    function compactAllColumns() {
        if (!boardShapeOk('compactAllColumns')) return false;
        let moved = false;
        // Вертикальные зоны — по колонкам, горизонтальные — по строкам.
        // Отрезок заканчивается там, где меняется направление гравитации.
        for (let c = 0; c < COLS; c++) {
            let r = 0;
            while (r < ROWS) {
                const dir = cellGravityDir(r, c);
                if (!grid[r] || !isPlayableCell(r, c) || isChainBlocked(r, c) || !isVerticalGrav(dir)) { r++; continue; }
                const seg = [];
                while (r < ROWS && grid[r] && isPlayableCell(r, c) && !isChainBlocked(r, c) && cellGravityDir(r, c) === dir) {
                    seg.push({ r, c });
                    r++;
                }
                if (compactLine(seg, dir === 'down')) moved = true;
            }
        }
        for (let r = 0; r < ROWS; r++) {
            let c = 0;
            while (c < COLS) {
                const dir = cellGravityDir(r, c);
                if (!grid[r] || !isPlayableCell(r, c) || isChainBlocked(r, c) || isVerticalGrav(dir)) { c++; continue; }
                const seg = [];
                while (c < COLS && grid[r] && isPlayableCell(r, c) && !isChainBlocked(r, c) && cellGravityDir(r, c) === dir) {
                    seg.push({ r, c });
                    c++;
                }
                if (compactLine(seg, dir === 'right')) moved = true;
            }
        }
        return moved;
    }

    function applyPortalPulls() {
        if (!portals) return false;
        let moved = false;
        Object.keys(portals).forEach(destKey => {
            const [dr, dc] = destKey.split(',').map(Number);
            // blocked exit: нельзя войти, пока клетка занята
            if (!isPlayableCell(dr, dc) || (grid[dr] && grid[dr][dc])) return;
            const [sr, sc] = String(portals[destKey]).split(',').map(Number);
            const t = grid[sr] && grid[sr][sc];
            if (t && isMovable(t) && !t._dead) {
                grid[dr][dc] = t;
                grid[sr][sc] = null;
                moveTileTo(t, dr, dc);
                moved = true;
            }
        });
        if (moved) refreshPortalVisuals();
        return moved;
    }

    /**
     * Спавн на «источнике» сегмента (против направления гравитации).
     * down → верх; up → низ; left → право; right → лево.
     */
    function spawnAtSegmentTops() {
        let spawned = false;
        const trySpawn = (r, c, spawnFrom) => {
            if (!isPlayableCell(r, c) || grid[r][c] !== null || isCellBlockedForChip(r, c)) return false;
            let spawnType = safeSpawnType(r, c);
            if (!campaignLevel && targetType === 'donut' && countActiveDonuts() < 2 && Math.random() < 0.28) {
                spawnType = 'donut';
            }
            grid[r][c] = createTile(r, c, spawnType, gravityRunning ? undefined : spawnFrom);
            return true;
        };
        for (let c = 0; c < COLS; c++) {
            let r = 0;
            while (r < ROWS) {
                const dir = cellGravityDir(r, c);
                if (!isPlayableCell(r, c) || !isVerticalGrav(dir)) { r++; continue; }
                const segStart = r;
                while (r < ROWS && isPlayableCell(r, c) && cellGravityDir(r, c) === dir) r++;
                const segEnd = r - 1;
                if (dir === 'down') {
                    // верх сегмента
                    if (trySpawn(segStart, c, segStart - 1)) spawned = true;
                } else {
                    // низ сегмента (фишки «падают» вверх)
                    if (trySpawn(segEnd, c, segEnd + 1)) spawned = true;
                }
            }
        }
        for (let r = 0; r < ROWS; r++) {
            let c = 0;
            while (c < COLS) {
                const dir = cellGravityDir(r, c);
                if (!isPlayableCell(r, c) || isVerticalGrav(dir)) { c++; continue; }
                const segStart = c;
                while (c < COLS && isPlayableCell(r, c) && cellGravityDir(r, c) === dir) c++;
                const segEnd = c - 1;
                if (dir === 'right') {
                    if (trySpawn(r, segStart, undefined)) spawned = true;
                } else {
                    // left gravity → спавн справа
                    if (trySpawn(r, segEnd, undefined)) spawned = true;
                }
            }
        }
        return spawned;
    }

    /**
     * true, если фишка типа t в (r,c) сразу собирает тройку/серию с соседями.
     * Рефилл не должен создавать готовые совпадения: иначе каскад раскручивается
     * самоподдерживающе (наблюдалось на 26/33: clears +50 за 30 с без ходов игрока).
     */
    function wouldCompleteRun(r, c, t) {
        if (!isNormalColor(t)) return false;
        const at = (rr, cc) => {
            if (rr < 0 || cc < 0 || rr >= ROWS || cc >= COLS) return null;
            const row = grid[rr];
            const tile = row ? row[cc] : null;
            return tile && !tile._dead && tile.type === t ? t : null;
        };
        let horiz = 1;
        for (let cc = c - 1; at(r, cc); cc--) horiz++;
        for (let cc = c + 1; at(r, cc); cc++) horiz++;
        if (horiz >= 3) return true;
        let vert = 1;
        for (let rr = r - 1; at(rr, c); rr--) vert++;
        for (let rr = r + 1; at(rr, c); rr++) vert++;
        if (vert >= 3) return true;
        return false;
    }

    /** Тип для новой фишки без мгновенной серии: несколько попыток, затем любой безопасный. */
    function safeSpawnType(r, c) {
        let t = smartSpawnType(r, c);
        for (let i = 0; i < 6 && wouldCompleteRun(r, c, t); i++) {
            t = smartSpawnType(r, c);
        }
        if (wouldCompleteRun(r, c, t)) {
            const alt = NORMAL_COLORS().find(col => !wouldCompleteRun(r, c, col));
            if (alt) t = alt;
        }
        return t;
    }

    /** Любая playable null → snap-фишка (закрыть дыры намертво). */
    function fillAllHolesSnap() {
        if (!boardShapeOk('fillAllHolesSnap')) return 0;
        let n = 0;
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                if (!isPlayableCell(r, c)) continue;
                if (grid[r][c] !== null) continue;
                if (isCellBlockedForChip(r, c)) continue; // желе/жалюзи — фишки не ставим
                // donut: оставить путь под пончиком
                if (!campaignLevel && targetType === 'donut') {
                    let donutAbove = false;
                    for (let ur = r - 1; ur >= 0; ur--) {
                        if (!isPlayableCell(ur, c)) break;
                        if (grid[ur][c] && grid[ur][c].type === 'donut') { donutAbove = true; break; }
                        if (grid[ur][c] && !isMovable(grid[ur][c])) break;
                    }
                    if (donutAbove) continue;
                }
                grid[r][c] = createTile(r, c, safeSpawnType(r, c)); // snap (без готовой тройки)
                n++;
            }
        }
        return n;
    }

    /** Убрать дубликаты ссылок, сирот DOM, выровнять координаты. */
    function purgeAndSnapBoard() {
        if (!boardEl || !boardShapeOk('purgeAndSnapBoard')) return;

        // уникальность: один tile-object — одна клетка
        const seen = new Set();
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                if (!grid[r]) continue;
                const t = grid[r][c];
                if (!t) continue;
                if (t._dead || !t.el || !t.el.isConnected) {
                    grid[r][c] = null;
                    continue;
                }
                if (seen.has(t.id)) {
                    grid[r][c] = null; // дубль
                    continue;
                }
                seen.add(t.id);
                moveTileTo(t, r, c);
            }
        }

        const live = new Set();
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                const t = grid[r] && grid[r][c];
                if (t && t.el) {
                    live.add(t.el);
                    purgeDomAt(r, c, t.el);
                } else if (isPlayableCell(r, c)) {
                    purgeDomAt(r, c, null);
                }
            }
        }
        boardEl.querySelectorAll('.tile').forEach(el => {
            if (!live.has(el)) {
                try { el.remove(); } catch (e) {}
            }
        });
    }

    /**
     * Полная стабилизация: snap-логика + FLIP-каскад.
     * Можно звать и вне applyGravity — само включит no-tile-anim.
     */
    function settleBoardHard() {
        const prevG = gravityRunning;
        gravityRunning = true;
        const origins = captureTileOrigins();
        setBoardTileAnim(false);
        try {
            for (let guard = 0; guard < 16; guard++) {
                let progress = false;
                if (compactAllColumns()) progress = true;
                if (applyPortalPulls()) {
                    compactAllColumns();
                    progress = true;
                }
                if (spawnAtSegmentTops()) {
                    compactAllColumns();
                    progress = true;
                }
                if (collectDoughnutsSync()) {
                    progress = true;
                    continue;
                }
                if (!progress) break;
            }
            fillAllHolesSnap();
            compactAllColumns();
            fillAllHolesSnap();
            purgeAndSnapBoard();
        } finally {
            gravityRunning = prevG;
            const ms = animateCascadeFromOrigins(origins);
            setTimeout(() => {
                playPendingLandBounces();
                if (!prevG && !chainActive && pendingWork === 0 && chainQueue.length === 0 && !cascadePlaying) {
                    setBoardTileAnim(true);
                }
            }, Math.max(20, ms + 12));
        }
    }

    function reconcileBoard() {
        settleBoardHard();
    }

    function isDonutCollectSpot(r, c) {
        if (!grid[r] || !grid[r][c] || grid[r][c].type !== 'donut') return false;
        // «Низ» = конец в направлении гравитации
        const dir = gravityDir || 'down';
        let nr = r, nc = c;
        if (dir === 'down') nr = r + 1;
        else if (dir === 'up') nr = r - 1;
        else if (dir === 'right') nc = c + 1;
        else nc = c - 1;
        // L20 (donutCollectBottom): пончик — ведущая цель, а не бонус. Пока под ним
        // есть играбельная клетка, он не собран: его надо ДОВЕСТИ до низа поля,
        // расчищая путь матчами. Иначе первый же каскад «съедал» все пончики
        // в момент, когда они просто лежали на фишках.
        if (window.__donutBottomRule) {
            return !(nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS && isPlayableCell(nr, nc));
        }
        if (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS && isPlayableCell(nr, nc)) {
            // ещё есть клетка «ниже» — не собираем, только если пусто (дождётся усадки)
            if (grid[nr][nc] === null) return false;
            // клетка занята — донат дальше не падает, собираем
            return true;
        }
        // край поля / дыра в layout — точка сбора
        return true;
    }

    function collectDoughnutsSync() {
        let collectedThisTurn = 0;
        for (let c = 0; c < COLS; c++) {
            for (let r = ROWS - 1; r >= 0; r--) {
                if (!isPlayableCell(r, c) || !isDonutCollectSpot(r, c)) continue;
                const t = grid[r][c];
                grid[r][c] = null;
                killTile(t, true);
                donutsCollected++;
                collectedThisTurn++;
            }
        }
        if (collectedThisTurn > 0) {
            updateMatch3HUD();
            pulseToast(`🍩 Собрано пончиков: ${donutsCollected}!`);
        }
        return collectedThisTurn;
    }

    /**
     * Главная усадка после клира.
     * Логика — snap (без гонок), визуал — FLIP-каскад + squash.
     */
    function applyGravityAndRefill() {
        if (gravityRunning) {
            // уже внутри settle — не входим рекурсивно
            return;
        }
        gravityRunning = true;
        const origins = captureTileOrigins();
        setBoardTileAnim(false);
        try {
            for (let guard = 0; guard < 20; guard++) {
                let progress = false;
                if (compactAllColumns()) progress = true;
                if (applyPortalPulls()) {
                    compactAllColumns();
                    progress = true;
                }
                if (spawnAtSegmentTops()) {
                    compactAllColumns();
                    progress = true;
                }
                if (collectDoughnutsSync()) {
                    progress = true;
                    continue;
                }
                if (!progress) break;
            }

            // Угрозы до финального settle — один проход вместо двух полных
            processThreatsAndJesters();
            // Подарок кота: бустеры, которым не хватило клеток на старте
            if (catGiftQueue.length) {
                drainCatGiftQueue();
            }
            fillAllHolesSnap();
            compactAllColumns();
            fillAllHolesSnap();
            purgeAndSnapBoard();

            resetHintTimer();
        } finally {
            gravityRunning = false;
            const ms = animateCascadeFromOrigins(origins);
            // Squash после приземления каскада
            setTimeout(() => {
                playPendingLandBounces();
                // НЕ включаем transition сразу: иначе следующий settle/reconcile
                // в setTimeout снова «потащит» фишки. Включим в pumpChainQueue при idle.
                if (!chainActive && pendingWork === 0 && chainQueue.length === 0 && !cascadePlaying) {
                    setBoardTileAnim(true);
                }
            }, Math.max(20, ms + 12));
        }
    }

    // 4. Обработка движения угроз: перемещение попугаев, рост плюща и мыльной пены
    function processThreatsAndJesters() {
        let spawnedFoam = false;

        // Физика попугая: взлетает вверх, если над ним пусто
        for (let r = 1; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                const t = grid[r][c];
                if (t && t.type === 'parrot' && levelLayout[r-1][c] === 1 && grid[r-1][c] === null) {
                    grid[r-1][c] = t;
                    grid[r][c] = null;
                    moveTileTo(t, r - 1, c);
                }
            }
        }

        // Генератор пены: каждые 2 «тика», если пены нет; оглушение сбрасывает тик
        let foamOnBoard = 0;
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                const t = grid[r] && grid[r][c];
                if (t && (t.type === 'foam' || t.type === 'purpleFoam')) foamOnBoard++;
            }
        }
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                const t = grid[r] && grid[r][c];
                if (!t || t.type !== 'soapFoamer' || t._dead) continue;
                if (t.foamerStun > 0) {
                    t.foamerStun = 0;
                    applySpecialClass(t);
                    continue;
                }
                t.foamerTick = (t.foamerTick || 0) + 1;
                if (foamOnBoard === 0 && t.foamerTick >= 2) {
                    t.foamerTick = 0;
                    const neighbors = [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]];
                    const opts = neighbors.filter(([nr, nc]) => {
                        if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS) return false;
                        if (!isPlayableCell(nr, nc)) return false;
                        const v = grid[nr][nc];
                        if (!v) return true;
                        return isNormalColor(v.type) && isMovable(v);
                    });
                    if (opts.length) {
                        const [nr, nc] = opts[Math.floor(Math.random() * opts.length)];
                        const victim = grid[nr][nc];
                        if (victim) {
                            grid[nr][nc] = null;
                            killTile(victim, false);
                        }
                        grid[nr][nc] = createTile(nr, nc, 'foam', nr);
                        foamOnBoard++;
                        if (t.el) {
                            t.el.classList.remove('foamer-spit');
                            void t.el.offsetWidth;
                            t.el.classList.add('foamer-spit');
                        }
                        pulseToast('🧴 Генератор выдал пену!');
                        spawnMatchParticles(nr, nc, 'coin');
                    }
                }
                applySpecialClass(t);
            }
        }

        // Generator L111+: produce labeled element into free cell in gravity direction
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                const t = grid[r] && grid[r][c];
                if (!t || t.type !== 'elementGen' || t._dead) continue;
                if (t.foamerStun > 0) {
                    t.foamerStun = 0;
                    applySpecialClass(t);
                    continue;
                }
                t.foamerTick = (t.foamerTick || 0) + 1;
                if (t.foamerTick < 1) continue;
                t.foamerTick = 0;
                const dir = gravityDir || 'down';
                let nr = r, nc = c;
                if (dir === 'down') nr = r + 1;
                else if (dir === 'up') nr = r - 1;
                else if (dir === 'right') nc = c + 1;
                else nc = c - 1;
                // free space «below» (gravity sink); else try other empty neighbours
                let targets = [];
                if (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS && isPlayableCell(nr, nc) && !grid[nr][nc]) {
                    targets.push([nr, nc]);
                }
                if (!targets.length) {
                    [[r + 1, c], [r - 1, c], [r, c + 1], [r, c - 1]].forEach(([rr, cc]) => {
                        if (rr >= 0 && rr < ROWS && cc >= 0 && cc < COLS && isPlayableCell(rr, cc) && !grid[rr][cc]) {
                            targets.push([rr, cc]);
                        }
                    });
                }
                if (!targets.length) continue; // no free space — wait
                const [tr, tc] = targets[0];
                const prod = t.genProduct || 'cookie';
                grid[tr][tc] = createTile(tr, tc, prod, tr);
                if (prod === 'cookie' || prod === 'box' || prod === 'nut') {
                    // layered products keep default layers
                }
                pulseToast(`⚙️ Генератор: ${iconFor(prod, 1)}`);
                spawnMatchParticles(tr, tc, 'coin');
                applySpecialClass(t);
            }
        }

        // DynamicHazard (ТЗ): пена/плющ растут только если за ход их НЕ трогали
        if (!hazardDamagedThisTurn) {
            for (let r = 0; r < ROWS; r++) {
                for (let c = 0; c < COLS; c++) {
                    const t = grid[r][c];
                    if (t && (t.type === 'foam' || t.type === 'purpleFoam' || t.type === 'ivy') && !spawnedFoam) {
                        const neighbors = [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]];
                        for (const [nr, nc] of neighbors) {
                            if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS) continue;
                            if (levelLayout[nr][nc] !== 1) continue;
                            if (!grid[nr][nc] || isSpecial(grid[nr][nc].type)) continue;
                            if (grid[nr][nc].type === 'box' || grid[nr][nc].type === 'donut') continue;
                            if (window.Match3Elements && window.Match3Elements.isStaticBlockerType(grid[nr][nc].type)
                                && grid[nr][nc].type !== 'foam') continue;
                            const victim = grid[nr][nc];
                            grid[nr][nc] = null;
                            killTile(victim, false);
                            grid[nr][nc] = createTile(nr, nc, t.type, nr);
                            spawnedFoam = true;
                            pulseToast(t.type === 'ivy' ? '🥀 Плющ расползается!' : '🧼 Пена растекается!');
                            break;
                        }
                    }
                }
            }
            // Масло (FieldLayer): +1 соседняя клетка, если не чистили
            if (!spawnedFoam && !campaignLevel?.serviceRules) {
                const oilCells = [];
                for (let r = 0; r < ROWS; r++) {
                    for (let c = 0; c < COLS; c++) {
                        if (oilGrid[r] && oilGrid[r][c]) oilCells.push({ r, c });
                    }
                }
                if (oilCells.length) {
                    const src = oilCells[Math.floor(Math.random() * oilCells.length)];
                    const neighbors = [[src.r - 1, src.c], [src.r + 1, src.c], [src.r, src.c - 1], [src.r, src.c + 1]];
                    for (const [nr, nc] of neighbors) {
                        if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS) continue;
                        if (!isPlayableCell(nr, nc)) continue;
                        if (oilGrid[nr] && oilGrid[nr][nc]) continue;
                        if (!oilGrid[nr]) oilGrid[nr] = [];
                        oilGrid[nr][nc] = true;
                        const cellEl = document.querySelector(`.grid-cell[data-pos="${nr},${nc}"]`);
                        if (cellEl) {
                            cellEl.classList.add('oil', 'oil-spread');
                            setTimeout(() => cellEl.classList.remove('oil-spread'), 500);
                        }
                        pulseToast('🛢️ Масло растекается…');
                        break;
                    }
                }
            }
        }
        // Сброс флага — следующий ход игрока начнёт с чистого листа
        // (сброс при performSwap / activateStandalone)
    }

    // Показ всплывающих текстовых подсказок по центру поля
    function pulseToast(msg) {
        if (toastEl) {
            toastEl.innerHTML = emojisToImages(msg);
            toastEl.classList.add('show');
            clearTimeout(pulseToast._t);
            pulseToast._t = setTimeout(() => toastEl.classList.remove('show'), 1200);
        }
    }

// Обновление показателей интерфейса HUD во время уровня три в ряд
    function updateMatch3HUD() {
        // dual first — below
        if (m3MovesText) m3MovesText.textContent = moves;
        // Цвет счётчика ходов по сложности + «мало ходов»
        const movesBox = document.getElementById('m3MovesBox');
        if (movesBox) {
            const diff = (levelDifficulty || 'normal').toLowerCase();
            movesBox.setAttribute('data-diff', diff);
            movesBox.classList.toggle('moves-low', moves > 0 && moves <= 5);
        }
        if (!m3GoalText) return;

        // Определяем иконку и число для HUD
        let goalIcon = '';
        let goalNum = '';
        const hdrContainer = document.querySelector('.match3-header-container');
        const goalBox2 = document.getElementById('m3GoalBox2');
        const goalIcon2 = document.getElementById('m3GoalIcon2');
        const goalText2 = document.getElementById('m3GoalText2');
        const isMultiGoal = targetType === "dual" && dualGoals && dualGoals.length >= 2;

        // Мульти-цель: растягиваем HUD, показываем 2 лунки
        if (hdrContainer) hdrContainer.classList.toggle('multi-goal', !!isMultiGoal);
        if (goalBox2) goalBox2.classList.toggle('hidden', !isMultiGoal);

        if (targetType === "dual" && dualGoals && dualGoals.length) {
            // Первая лунка — первый dualGoal
            const g1 = dualGoals[0];
            const left1 = Math.max(0, (g1.need | 0) - getDualGoalProgress(g1));
            goalIcon = g1.label || (g1.type === 'carpet' ? '🟥' : g1.type);
            goalNum = left1 === 0 ? '✓' : String(left1);
            m3GoalText.textContent = left1 === 0 ? '✓' : String(left1);
            if (m3GoalIcon) m3GoalIcon.innerHTML = emojisToImages(goalIcon);

            // Вторая лунка — второй dualGoal (если есть)
            if (isMultiGoal && goalBox2 && goalIcon2 && goalText2) {
                const g2 = dualGoals[1];
                const left2 = Math.max(0, (g2.need | 0) - getDualGoalProgress(g2));
                const ic2 = g2.label || (g2.type === 'carpet' ? '🟥' : g2.type);
                goalIcon2.innerHTML = emojisToImages(ic2);
                goalText2.textContent = left2 === 0 ? '✓' : String(left2);
            }
            // Если dual с 1 целью — обычная лунка, goalIcon/Num уже заполнены выше
            if (!isMultiGoal) {
                m3GoalText.textContent = goalNum;
            }
        } else if (campaignLevel && Object.hasOwn(EXTRA_CAMPAIGN_GOALS, targetType)) {
            const left = Math.max(0, GOAL_HEARTS - getDualGoalProgress({ type: targetType }));
            goalIcon = EXTRA_CAMPAIGN_GOALS[targetType];
            goalNum = left === 0 ? '✓' : String(left);
        } else if (targetType === "carpet") {
            const prog = getCarpetProgress();
            const left = Math.max(0, (GOAL_HEARTS | 0) - prog);
            goalIcon = '🟥';
            goalNum = left === 0 ? '✓' : String(left);
        } else if (targetType === "box") {
            const left = Math.max(0, GOAL_HEARTS - boxesBroken);
            goalIcon = '📦';
            goalNum = left === 0 ? '✓' : String(left);
        } else if (targetType === "chain") {
            const left = Math.max(0, GOAL_HEARTS - chainsBroken);
            goalIcon = '🔗';
            goalNum = left === 0 ? '✓' : String(left);
        } else if (targetType === "ice") {
            const left = Math.max(0, GOAL_HEARTS - iceMelted);
            goalIcon = '🧊';
            goalNum = left === 0 ? '✓' : String(left);
        } else if (targetType === "donut") {
            const left = Math.max(0, GOAL_HEARTS - donutsCollected);
            goalIcon = '🍩';
            goalNum = left === 0 ? '✓' : String(left);
        } else if (targetType === "vase") {
            const left = Math.max(0, GOAL_HEARTS - vasesBroken);
            goalIcon = '🏺';
            goalNum = left === 0 ? '✓' : String(left);
        } else if (targetType === "cookie") {
            const left = Math.max(0, GOAL_HEARTS - cookiesBroken);
            goalIcon = '🍪';
            goalNum = left === 0 ? '✓' : String(left);
        } else if (targetType === "cherry") {
            const left = Math.max(0, GOAL_HEARTS - cherriesCollected);
            goalIcon = '🍒';
            goalNum = left === 0 ? '✓' : String(left);
        } else if (targetType === "blinds") {
            const left = countBlindsLeft();
            goalIcon = '🪟';
            goalNum = left === 0 ? '✓' : String(left);
        } else if (targetType === "phone") {
            let phones = 0;
            for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
                if (grid[r] && grid[r][c] && grid[r][c].type === 'phone') phones++;
            }
            goalIcon = '📱';
            goalNum = phones === 0 ? '✓' : String(phones);
        } else if (targetType === "nut") {
            const left = Math.max(0, GOAL_HEARTS - nutsBroken);
            goalIcon = '🌰';
            goalNum = left === 0 ? '✓' : String(left);
        } else if (targetType === "ring") {
            const left = Math.max(0, GOAL_HEARTS - ringsCollected);
            goalIcon = '💍';
            goalNum = left === 0 ? '✓' : String(left);
        } else if (targetType === "stone") {
            const left = Math.max(0, GOAL_HEARTS - stoneFiguresCreated);
            goalIcon = '🗿';
            goalNum = left === 0 ? '✓' : String(left);
        } else if (targetType === "ivy") {
            const left = Math.max(0, GOAL_HEARTS - iviesCleared);
            goalIcon = '🥀';
            goalNum = left === 0 ? '✓' : String(left);
        } else if (targetType === "plaid") {
            const left = Math.max(0, GOAL_HEARTS - plaidsCleared);
            goalIcon = '🛏️';
            goalNum = left === 0 ? '✓' : String(left);
        } else if (targetType === "apples") {
            const left = Math.max(0, GOAL_HEARTS - applesCollected);
            goalIcon = '🍎';
            goalNum = left === 0 ? '✓' : String(left);
        } else if (targetType === "oil") {
            let oilLeft = 0;
            for (let r = 0; r < ROWS; r++) {
                for (let c = 0; c < COLS; c++) {
                    if (oilGrid[r] && oilGrid[r][c]) oilLeft++;
                }
            }
            goalIcon = '🛢️';
            goalNum = oilLeft === 0 ? '✓' : String(oilLeft);
        } else if (isNormalColor(targetType)) {
            const left = Math.max(0, GOAL_HEARTS - hearts);
            const ic = iconFor(targetType, 0);
            goalIcon = ic;
            goalNum = left === 0 ? '✓' : String(left);
        } else {
            const left = Math.max(0, GOAL_HEARTS - hearts);
            goalIcon = '❤️';
            goalNum = left === 0 ? '✓' : String(left);
        }

        // Обновляем лунку целей: иконка + число (пропускаем для multi-goal — уже заполнено выше)
        if (!isMultiGoal) {
            if (m3GoalIcon) m3GoalIcon.innerHTML = emojisToImages(goalIcon);
            if (m3GoalText) m3GoalText.textContent = goalNum || m3GoalText.textContent;
        }

        // Зональный индикатор убран: игроку не нужно видеть «ч.1/2» на плашке целей

        // ---- Замена эмодзи на PNG-картинки в элементах HUD ----
        [m3GoalIcon, goalIcon2, m3GoalText, goalText2].forEach(el => {
            if (el && el.textContent) {
                const html = emojisToImages(el.textContent);
                if (html !== el.textContent) el.innerHTML = html;
            }
        });
    }
    function getCarpetCount() {
        let count = 0;
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                if (carpetGrid[r] && carpetGrid[r][c]) count++;
            }
        }
        return count;
    }

    function getCarpetProgress() {
        return (carpetLifetime | 0) + getCarpetCount();
    }

    /** Все playable-клетки текущей секции застелены газоном */
    function isCarpetZoneFull() {
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                if (!isPlayableCell(r, c)) continue;
                if (!(carpetGrid[r] && carpetGrid[r][c])) return false;
            }
        }
        return true;
    }

    // ДОБАВЛЕНО: переход к следующей части поля у многочастевых уровней
    function advanceToNextZone() {
        busy = true;
        pulseToast('✅ Часть поля готова! Дальше…');

        if (boardEl) boardEl.classList.add('scroll-out');

        setTimeout(() => {
            const nextZone = zoneQueue.shift();
            currentZoneNumber++;

            const keepCarpet = !!(nextZone && nextZone.keepGlobalCarpet) || currentLevelId === 6;
            if (keepCarpet && targetType === 'carpet') {
                carpetLifetime = (carpetLifetime | 0) + getCarpetCount();
            }

            // Применяем конфигурацию новой части поля поверх текущих глобальных переменных
            levelLayout = JSON.parse(JSON.stringify(nextZone.layout));
            // Синхронизируем COLS/ROWS под новый layout (может отличаться от предыдущей зоны)
            syncGridDimensions();
            targetType = nextZone.targetType || targetType || 'heart';
            if (!keepCarpet || targetType !== 'carpet') {
                GOAL_HEARTS = nextZone.heartsGoal || 12;
            }
            // keepGlobalCarpet: GOAL_HEARTS остаётся глобальной (62)
            portals = nextZone.portals || {};
            gravityDir = nextZone.gravityDir || gravityDir || 'down';

            carpetGrid = []; oilGrid = []; ceramicGrid = []; iceGrid = []; chainGrid = []; chainBlockGrid = []; jellyGrid = []; jellyCherry = [];
            wallH = []; wallV = []; blindGrid = [];
            blindsCleared = 0;
            hazardDamagedThisTurn = false;
            for (let r = 0; r < ROWS; r++) {
                carpetGrid.push(new Array(COLS).fill(false));
                oilGrid.push(new Array(COLS).fill(false));
                ceramicGrid.push(new Array(COLS).fill(0));
                iceGrid.push(new Array(COLS).fill(0));
                chainGrid.push(new Array(COLS).fill(0));
                chainBlockGrid.push(new Array(COLS).fill(false));
                jellyGrid.push(new Array(COLS).fill(0));
                jellyCherry.push(new Array(COLS).fill(false));
                wallH.push(new Array(COLS).fill(false));
                wallV.push(new Array(COLS).fill(false));
                blindGrid.push(new Array(COLS).fill(false));
            }
            if (nextZone.wallH && nextZone.wallH.length) wallH = JSON.parse(JSON.stringify(nextZone.wallH));
            if (nextZone.wallV && nextZone.wallV.length) wallV = JSON.parse(JSON.stringify(nextZone.wallV));
            if (nextZone.blindLayout && nextZone.blindLayout.length) blindGrid = JSON.parse(JSON.stringify(nextZone.blindLayout));
            if (nextZone.iceLayout && nextZone.iceLayout.length) iceGrid = JSON.parse(JSON.stringify(nextZone.iceLayout));
            if (nextZone.carpetLayout && nextZone.carpetLayout.length) carpetGrid = JSON.parse(JSON.stringify(nextZone.carpetLayout));
            if (nextZone.chainLayout && nextZone.chainLayout.length) chainGrid = JSON.parse(JSON.stringify(nextZone.chainLayout));
            if (nextZone.jellyLayout && nextZone.jellyLayout.length) {
                jellyGrid = JSON.parse(JSON.stringify(nextZone.jellyLayout));
                for (let r = 0; r < ROWS; r++) {
                    if (!jellyCherry[r]) jellyCherry[r] = [];
                    for (let c = 0; c < COLS; c++) {
                        jellyCherry[r][c] = !!(jellyGrid[r] && jellyGrid[r][c] > 0);
                    }
                }
            }
            if (nextZone.jellyCherryLayout && nextZone.jellyCherryLayout.length) {
                jellyCherry = JSON.parse(JSON.stringify(nextZone.jellyCherryLayout));
            }
            // Скрытые бомбы под желе
            jellyBombGrid = [];
            for (let r = 0; r < ROWS; r++) jellyBombGrid.push(new Array(COLS).fill(0));
            if (nextZone.jellyBombLayout && nextZone.jellyBombLayout.length > 0) {
                jellyBombGrid = JSON.parse(JSON.stringify(nextZone.jellyBombLayout));
            }

            synchronizeObstaclesAndGoals();
            computeChainBlockGrid(); // Вычисляем пустые клетки под цепями (барьер)
            // carpetLifetime сохраняем при keepGlobalCarpet
            hearts = 0; boxesBroken = 0; iceMelted = 0; donutsCollected = 0; vasesBroken = 0;
            cookiesBroken = 0; cherriesCollected = 0; nutsBroken = 0; ringsCollected = 0; applesCollected = 0;
            stoneFiguresCreated = 0; iviesCleared = 0; plaidsCleared = 0;

            // Зона может нести свои пончики (L20) — ставим ДО сборки поля.
            window.__startDonuts = (nextZone.startDonuts && nextZone.startDonuts.length)
                ? nextZone.startDonuts : [];
            // и свою раскладку фишек: buildInitialGrid использует startChipsData,
            // поэтому без этого новая зона получила бы раскладку предыдущей.
            startChipsData = (nextZone.chipLayout && nextZone.chipLayout.length)
                ? nextZone.chipLayout : null;
            buildInitialGrid();
            // Зона может нести свою раскладку фишек (референс автора) —
            // ставим её поверх случайного спавна, как на старте уровня.
            if (nextZone.chipLayout && nextZone.chipLayout.length) {
                applyChipLayout(nextZone.chipLayout);
            }
            scheduleCarpetRedraw(50);
            updateMatch3HUD();

            if (boardEl) {
                boardEl.classList.remove('scroll-out');
                boardEl.classList.add('scroll-in');
                void boardEl.offsetWidth;
                boardEl.classList.remove('scroll-in');
            }

            setTimeout(() => {
                busy = false;
                resetHintTimer();
                // L6 stage2: подсказка дабл-тап по бомбе
                if (currentLevelId === 6 && tutorialState && tutorialState.level === 6) {
                    setupL6BombDoubleTapStep();
                }
            }, (ROWS - 1) * 35 + 30 + 280 + 120);
        }, 320);
    }

    // Выполнены ли цели уровня прямо сейчас (без учёта анимаций)
    function isGoalCompleteNow() {
        return (targetType === "box" && boxesBroken >= GOAL_HEARTS) ||
                                (targetType === "ice" && iceMelted >= GOAL_HEARTS) ||
                                (targetType === "chain" && chainsBroken >= GOAL_HEARTS) ||
                                (targetType === "donut" && donutsCollected >= GOAL_HEARTS) ||
                                (targetType === "carpet" && (
                                    (zoneQueue.length > 0 && isCarpetZoneFull()) ||
                                    (zoneQueue.length === 0 && (
                                        // скролл: победа только на последней фазе, когда всё застелено
                                        (window.__isScrollField && window.__phaseRanges.length)
                                            ? ((window.__currentPhase | 0) >= window.__phaseRanges.length - 1 &&
                                               isScrollPhaseFull() &&
                                               getCarpetProgress() >= GOAL_HEARTS)
                                            : getCarpetProgress() >= GOAL_HEARTS
                                    ))
                                )) ||
                                (targetType === "vase" && vasesBroken >= GOAL_HEARTS) ||
                                (targetType === "cookie" && cookiesBroken >= GOAL_HEARTS) ||
                                (targetType === "cherry" && cherriesCollected >= GOAL_HEARTS) ||
                                (targetType === "blinds" && countBlindsLeft() === 0) ||
                                (targetType === "phone" && (() => {
                                    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
                                        if (grid[r] && grid[r][c] && grid[r][c].type === 'phone') return false;
                                    }
                                    return true;
                                })()) ||
                                (targetType === "nut" && nutsBroken >= GOAL_HEARTS) ||
                                (targetType === "ring" && ringsCollected >= GOAL_HEARTS) ||
                                (targetType === "stone" && stoneFiguresCreated >= GOAL_HEARTS) ||
                                (targetType === "ivy" && iviesCleared >= GOAL_HEARTS) ||
                                (targetType === "plaid" && plaidsCleared >= GOAL_HEARTS) ||
                                (targetType === "apples" && applesCollected >= GOAL_HEARTS) ||
                                (targetType === "oil" && (() => {
                                    let n = 0;
                                    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (oilGrid[r] && oilGrid[r][c]) n++;
                                    return n === 0;
                                })()) ||
                                (targetType === "heart" && hearts >= GOAL_HEARTS) ||
                                (targetType === "vial" && hearts >= GOAL_HEARTS) ||
                                (targetType === "garlic" && hearts >= GOAL_HEARTS) ||
                                (targetType === "bullet" && hearts >= GOAL_HEARTS) ||
                                (targetType === "stake" && hearts >= GOAL_HEARTS) ||
                                (targetType === "holy_water" && hearts >= GOAL_HEARTS) ||
                                (targetType === "dual" && dualGoalsComplete()) ||
                                (campaignLevel && Object.hasOwn(EXTRA_CAMPAIGN_GOALS, targetType) &&
                                    getDualGoalProgress({ type: targetType }) >= GOAL_HEARTS);
    }

    // Проверка условий победы или поражения (завершение раунда)
    function checkEndConditions(){
        // Не дёргать win/lose, пока ещё крутится разбор / victory cascade / диалог ходов
        if (victorySequenceActive || outOfMovesOpen) return;
        if (chainActive || chainQueue.length > 0 || pendingWork > 0) return;
        // Уже показан результат
        if (pendingResultIsWin !== null && overlayResults && !overlayResults.classList.contains('hidden')) return;

        if (campaignLevel?.serviceRules && lastServiceUpdate !== serviceMoves) {
            updateServiceObstacles();
            updateMatch3HUD();
        }
        let isVictory = isGoalCompleteNow();

        // Скролл-поле: фаза застелена → автоперекат (ещё до общего isVictory)
        if (window.__isScrollField && window.__phaseRanges.length > 0 &&
            !window.__scrollPhaseChanging && targetType === 'carpet') {
            const lastPhase = window.__phaseRanges.length - 1;
            if ((window.__currentPhase | 0) < lastPhase && isScrollPhaseFull()) {
                clearTimeout(hintTimeout);
                advanceScrollPhase();
                return;
            }
        }

        if(isVictory){
            clearTimeout(hintTimeout);
            busy = true;

            // Скролл-поле на последней фазе: только если вся фаза (и поле) застелены
            if (window.__isScrollField && window.__phaseRanges.length > 0) {
                const lastPhase = window.__phaseRanges.length - 1;
                if ((window.__currentPhase | 0) < lastPhase) {
                    // не должны сюда попасть — обработано выше; safety
                    if (isScrollPhaseFull()) {
                        advanceScrollPhase();
                        return;
                    }
                }
                // Последняя фаза — победа только когда прогресс ковра полный
            }

            // Зоны уровня — сначала доигрываем поле, victory sequence только на финале
            if (zoneQueue.length > 0) {
                advanceToNextZone();
                return;
            }

            // Victory Transition: ходы→бустеры→каскад→монеты→баннер→оверлей
            levelAttemptActive = false; // победа — жизнь не тратим
            startVictorySequence();
            return;
        }

        // Нет ходов на поле — решафл (не во время победы)
        if (moves > 0 && !findValidSwapMove()) {
            reshuffleBoard();
            return;
        }

        if (moves <= 0) {
            clearTimeout(hintTimeout);
            busy = true;
            // С 5-го уровня: выбор «монеты (+ходы) или жизнь»
            if (currentLevelId >= 5) {
                openOutOfMovesDialog();
            } else {
                // Обучающие 1–4: сразу поражение без магазина ходов
                levelAttemptActive = false;
                burnChallengeIfNeeded('поражение');
                resetCatGiftOnFail();
                if (window.GameState) window.GameState.loseLife();
                showOverlay('Вурдалаки победили!', `Тебе не хватило ходов. Жизнь -1.`, false);
            }
        }
    }

    // ---------- Кончились ходы (механика с 5-го уровня) ----------
    const EXTRA_MOVES_PACK = 5;
    const EXTRA_MOVES_COST = 900; // серебро
    const OUT_OF_MOVES_FROM_LEVEL = 5;
    let outOfMovesOpen = false;

    const overlayOutOfMoves = document.getElementById('overlayOutOfMoves');
    const btnBuyMoves = document.getElementById('btnBuyMoves');
    const btnLoseLifeMoves = document.getElementById('btnLoseLifeMoves');
    const oomBuyCostEl = document.getElementById('oomBuyCost');
    const oomCashHint = document.getElementById('oomCashHint');

    function openOutOfMovesDialog() {
        if (outOfMovesOpen || victorySequenceActive) return;
        if (pendingResultIsWin !== null && overlayResults && !overlayResults.classList.contains('hidden')) return;
        // Цели могли закрыться этим же ходом — не показываем поражение
        if (isGoalCompleteNow()) {
            levelAttemptActive = false;
            startVictorySequence();
            return;
        }
        outOfMovesOpen = true;
        busy = true;
        if (oomBuyCostEl) oomBuyCostEl.textContent = EXTRA_MOVES_COST + ' г';
        if (oomCashHint && window.GameState) {
            const silver = window.GameState.getSilver ? window.GameState.getSilver() : window.GameState.getCash();
            const lives = window.GameState.getLives ? window.GameState.getLives() : '—';
            oomCashHint.innerHTML = emojisToImages(`У вас: ${silver}с · ❤️ ${lives}`);
        }
        if (overlayOutOfMoves) overlayOutOfMoves.classList.remove('hidden');
        pulseToast('⏳ Ходы на нуле — решай!');
        // Поздняя сверка: счётчики целей иногда догоняют анимацию на ~1 с позже
        setTimeout(function () {
            if (!outOfMovesOpen || victorySequenceActive) return;
            if (!isGoalCompleteNow()) return;
            closeOutOfMovesDialog();
            busy = false;
            levelAttemptActive = false;
            startVictorySequence();
        }, 1400);
    }

    function closeOutOfMovesDialog() {
        outOfMovesOpen = false;
        if (overlayOutOfMoves) overlayOutOfMoves.classList.add('hidden');
    }

    function buyExtraMoves() {
        if (!window.GameState) {
            // без state — бесплатно для отладки
            moves += EXTRA_MOVES_PACK;
            closeOutOfMovesDialog();
            busy = false;
            updateMatch3HUD();
            resetHintTimer();
            if (!findValidSwapMove()) reshuffleBoard();
            pulseToast(`+${EXTRA_MOVES_PACK} ходов!`);
            return;
        }
        if (!window.GameState.spendSilver(EXTRA_MOVES_COST)) {
            pulseToast(`Недостаточно серебра! Нужно ${EXTRA_MOVES_COST}с`);
            if (oomCashHint) {
                const have = window.GameState.getSilver ? window.GameState.getSilver() : 0;
                oomCashHint.textContent = `У вас: ${have}с — не хватает!`;
            }
            return;
        }
        moves += EXTRA_MOVES_PACK;
        closeOutOfMovesDialog();
        busy = false;
        updateMatch3HUD();
        resetHintTimer();
        if (!findValidSwapMove()) reshuffleBoard();
        else checkEndConditions();
        pulseToast(`🪙 Куплено +${EXTRA_MOVES_PACK} ходов за ${EXTRA_MOVES_COST}с`);
        try { playSfx('coin'); } catch (e) {}
    }

    function forfeitLevelForLife() {
        closeOutOfMovesDialog();
        busy = true;
        levelAttemptActive = false;
        burnChallengeIfNeeded('поражение');
        resetCatGiftOnFail();
        if (window.GameState) window.GameState.loseLife();
        const challengeNote = levelDifficulty === 'challenge'
            ? '\n🏅 Испытание: шанс на 3★ с 1-й попытки потерян.'
            : '';
        showOverlay(
            'Вурдалаки победили!',
            `Ходы кончились.\nЖизнь −1.\nМожно было купить +${EXTRA_MOVES_PACK} ходов за ${EXTRA_MOVES_COST}с.` + challengeNote,
            false
        );
    }

    /**
     * Выход с уровня (✕).
     * С окт. 2024 (Homescapes): жизнь теряется даже без единого хода.
     */
    function exitMatch3Level() {
        if (victorySequenceActive || outOfMovesOpen) return;
        if (pendingResultIsWin !== null && overlayResults && !overlayResults.classList.contains('hidden')) return;
        if (!levelAttemptActive && !document.getElementById('screenMatch3')) return;

        const onField = document.getElementById('screenMatch3');
        if (!onField || onField.classList.contains('hidden')) return;

        busy = true;
        clearTimeout(hintTimeout);
        try { if (window.BPTrack) window.BPTrack.quit(); } catch (e) { /* ignore */ }
        levelAttemptActive = false;
        // Выход до первого хода не тратит жизнь и не сжигает испытание:
        // иначе новый игрок теряет ресурс просто за осмотр уровня.
        const noMovesYet = levelMovesMade === 0;
        if (!noMovesYet) {
            burnChallengeIfNeeded('выход');
            resetCatGiftOnFail();
            if (window.GameState) window.GameState.loseLife();
        }
        const challengeNote = (!noMovesYet && levelDifficulty === 'challenge')
            ? '\n🏅 Испытание: шанс на 3★ с 1-й попытки потерян.'
            : '';
        showOverlay(
            'Вылазка прервана',
            (noMovesYet
                ? 'Вы вышли до первого хода.\nЖизнь не потрачена.'
                : `Выход с уровня.\nЖизнь −1.\nХодов сделано: ${levelMovesMade}.`) + challengeNote,
            false
        );
    }

    const btnExitMatch3 = document.getElementById('btnExitMatch3');
    if (btnExitMatch3) btnExitMatch3.addEventListener('click', exitMatch3Level);

    if (btnBuyMoves) btnBuyMoves.addEventListener('click', buyExtraMoves);
    if (btnLoseLifeMoves) btnLoseLifeMoves.addEventListener('click', forfeitLevelForLife);
    // ----------------------------------------------------------------------
    // РАЗДЕЛ 8: АНАЛИЗАТОР МАТЧЕЙ И ГЕНЕРАЦИЯ СУПЕР-ЭЛЕМЕНТОВ
    // ----------------------------------------------------------------------
    const isNotMatchable = type => isSpecial(type) || Object.hasOwn(REGIONAL_OBSTACLES, type) || ['box', 'donut', 'vase', 'brick', 'ring', 'capsule', 'jester', 'foam', 'ivy', 'steam', 'parrot', 'pinata', 'carpetRoll', 'cookie', 'surpriseBox', 'nut', 'purpleFoam', 'ringCase', 'ribbon', 'stone', 'plaid', 'soapFoamer', 'elementGen', 'oven', 'phone', 'appleDish', 'appleDishPart'].includes(type);

    // Сбор всех горизонтальных и вертикальных линий одинаковых фишек (от 3-х в ряд)
    function collectRuns(){
        const runs = [];
        for(let r=0;r < ROWS;r++){
            let runStart=0;
            for(let c=1;c <= COLS;c++){
                const cur = c < COLS ? getType(r,c) : null;
                const prev = getType(r,c-1);
                if(cur!==null && cur===prev && !isNotMatchable(cur)) continue;
                const len = c - runStart;
                if(len>=3 && prev !== null && !isNotMatchable(prev)){
                    const cells=[]; 
                    for(let k=runStart;k<c;k++) cells.push([r,k]);
                    runs.push({cells, dir:'h', length:len, type:prev, used:false});
                }
                runStart = c;
            }
        }
        for(let c=0;c < COLS;c++){
            let runStart=0;
            for(let r=1;r <= ROWS;r++){
                const cur = r < ROWS ? getType(r,c) : null;
                const prev = getType(r-1,c);
                if(cur!==null && cur===prev && !isNotMatchable(cur)) continue;
                const len = r - runStart;
                if(len>=3 && prev !== null && !isNotMatchable(prev)){
                    const cells=[]; 
                    for(let k=runStart;k<r;k++) cells.push([k,c]);
                    runs.push({cells, dir:'v', length:len, type:prev, used:false});
                }
                runStart = r;
            }
        }
        return runs;
    }

    function dedupeCells(cells){
        const seen = new Set(); 
        const out=[];
        cells.forEach(c=>{ 
            const k=key(c[0],c[1]); 
            if(!seen.has(k)){ seen.add(k); out.push(c); } 
        });
        return out;
    }

    /**
     * Клетка спавна бустера: сначала — фишка, которую игрок поменял (Homescapes),
     * иначе fallback (центр / пересечение / угол квадрата).
     */
    function pickBoosterSpawnAt(cells, fallback) {
        if (!cells || !cells.length) return fallback || null;
        const inCells = (rc) => {
            if (!rc || rc.length < 2) return false;
            const r = rc[0] | 0, c = rc[1] | 0;
            return cells.some(cell => cell[0] === r && cell[1] === c);
        };
        if (lastSwapFocus) {
            if (inCells(lastSwapFocus.primary)) return lastSwapFocus.primary.slice();
            if (inCells(lastSwapFocus.secondary)) return lastSwapFocus.secondary.slice();
        }
        if (fallback && fallback.length >= 2) return [fallback[0], fallback[1]];
        // геометрический «центр» линии
        return cells[Math.floor(cells.length / 2)].slice();
    }

// Центральный приоритетный анализатор (Homescapes):
    // 5+ линия → радуга (с ур.5); L/T → бомба (ур.3); 4 → ракета (ур.2); 2×2 → самолёт (ур.4)
    // Спавн бустера: на клетке свапнутой фишки (lastSwapFocus), не «в середине» матча.
    function analyzeMatches(){
        const runs = collectRuns();
        
        const rainbows = [];
        const bombs = [];
        const rockets = [];
        const squares = [];
        const normalCells = new Set();
        const usedCells = new Set();

        // 1. РАДУГА: 5+ в ряд/столбец (unlock 5)
        runs.forEach(run => {
            if (run.length >= 5 && canCreateBooster('rainbow')) {
                const centerCell = run.cells[Math.floor(run.length / 2)];
                const at = pickBoosterSpawnAt(run.cells, centerCell);
                rainbows.push({ type: 'rainbow', at, cells: run.cells });
                run.cells.forEach(c => usedCells.add(key(c[0], c[1])));
                run.used = true;
            }
        });

        // 2. БОМБА: L / T — пересечение h+v одного цвета (unlock 3)
        const hRuns = runs.filter(r => !r.used && r.dir === 'h');
        const vRuns = runs.filter(r => !r.used && r.dir === 'v');

        hRuns.forEach(h => {
            for (const v of vRuns) {
                if (v.used || v.type !== h.type) continue;
                const shared = h.cells.find(hc => v.cells.some(vc => vc[0] === hc[0] && vc[1] === hc[1]));
                if (shared) {
                    h.used = true;
                    v.used = true;
                    const combinedCells = dedupeCells(h.cells.concat(v.cells));
                    if (canCreateBooster('bomb') && combinedCells.length >= 5) {
                        const at = pickBoosterSpawnAt(combinedCells, shared);
                        bombs.push({ type: 'bomb', at, cells: combinedCells });
                        combinedCells.forEach(c => usedCells.add(key(c[0], c[1])));
                    }
                    // если бомба ещё закрыта — линии пойдут в ракеты/тройки ниже
                    else {
                        h.used = false;
                        v.used = false;
                    }
                    break;
                }
            }
        });

        // 3. РАКЕТА: ровно 4 в линию (unlock 2).
        // Горизонтальный матч → вертикальная ракета (rocketCol), и наоборот.
        runs.forEach(run => {
            if (!run.used && run.length === 4 && canCreateBooster('rocketRow')) {
                const centerCell = run.cells[Math.floor(run.length / 2)];
                const at = pickBoosterSpawnAt(run.cells, centerCell);
                const spType = run.dir === 'h' ? 'rocketCol' : 'rocketRow';
                rockets.push({ type: spType, at, cells: run.cells });
                run.cells.forEach(c => usedCells.add(key(c[0], c[1])));
                run.used = true;
            }
        });

        // 4. САМОЛЁТ: квадрат 2×2 (unlock 4)
        if (canCreateBooster('plane')) {
            for (let r = 0; r < ROWS - 1; r++) {
                for (let c = 0; c < COLS - 1; c++) {
                    const cells = [[r,c], [r,c+1], [r+1,c], [r+1,c+1]];
                    if (cells.some(cc => usedCells.has(key(cc[0], cc[1])))) continue;
                    const t0 = getType(r, c);
                    if (!t0 || isNotMatchable(t0)) continue;
                    if (cells.every(cc => getType(cc[0], cc[1]) === t0)) {
                        const at = pickBoosterSpawnAt(cells, [r, c]);
                        squares.push({ type: 'plane', at, cells });
                        cells.forEach(cc => usedCells.add(key(cc[0], cc[1])));
                    }
                }
            }
        }

        // 5. ТРОЙКИ и «сырые» линии без бустера
        runs.forEach(run => {
            if (!run.used) {
                run.cells.forEach(c => {
                    const cellKey = key(c[0], c[1]);
                    if (!usedCells.has(cellKey)) normalCells.add(cellKey);
                });
            }
        });

        return { bombs, rockets, rainbows, squares, normalCells };
    }
// ----------------------------------------------------------------------
    // РАЗДЕЛ 9: ОЧИСТКА КЛЕТОК И СИНХРОННЫЙ СПАВН СУПЕР-ЭЛЕМЕНТОВ
    // ----------------------------------------------------------------------

// Функция очистки совпавших фишек, спавна бустеров и запуска цепной реакции
    // Внешняя точка входа: кладёт корневой запрос разбора в очередь и запускает насос.
    // Каскады внутри цепочки этот путь НЕ используют — они зовут runClearChain() напрямую.
    // Предел шагов разбора одного хода: патологический каскад не должен
    // крутиться десятками секунд и мешать раунду завершиться.
    const CASCADE_MAX_STEPS_PER_MOVE = 15;
    // Только для QA: позволяет принудительно проверить срабатывание предела.
    let cascadeCapOverride = 0;
    function cascadeCap() { return cascadeCapOverride > 0 ? cascadeCapOverride : CASCADE_MAX_STEPS_PER_MOVE; }
    let cascadeStepsThisMove = 0;
    function clearAndContinue(clearSet, specialSpawns, scoreSet, onComplete, preventCarpet, forceCarpet, isExplosion){
        chainQueue.push([clearSet, specialSpawns, scoreSet, onComplete, preventCarpet, forceCarpet, isExplosion]);
        pumpChainQueue();
    }

    // DEV DEBUG: зеркало состояния насоса цепочек (для отладки зависаний в консоли)
    window.__m3ChainDebug = () => ({ busy, chainActive, queue: chainQueue.length, pendingWork, gravity: gravityRunning, tut: tutorialState ? { level: tutorialState.level, phase: tutorialState.phase, forced: tutorialState.forced || null, firstMoveDone: !!tutorialState.firstMoveDone, completed: !!tutorialState.completed } : null });

    // Насос очереди: гарантирует, что одновременно крутится только одна корневая цепочка.
    function pumpChainQueue(){
        if (chainActive) return;
        if (chainQueue.length === 0){
            if (pendingWork === 0){
                // Лёгкий hard-settle (один проход) — полный 5-шаговый раньше
                // заметно тормозил конец каждого каскада.
                setBoardTileAnim(false);
                if (!gravityRunning) {
                    compactAllColumns();
                    fillAllHolesSnap();
                    purgeAndSnapBoard();
                }
                setBoardTileAnim(true);
                try {
                    const leftover = analyzeMatches();
                    console.log('[tf] settle: phase=', tutorialState && tutorialState.phase, 'firstMoveDone=', tutorialState && tutorialState.firstMoveDone, 'leftover=', !!(leftover.bombs.length || leftover.rockets.length || leftover.rainbows.length || leftover.squares.length || leftover.normalCells.size));
                } catch (e) { console.warn('[tf] settle probe', e); }
                // Victory cascade сам крутит бустеры/матчи — не плодим specials и не checkEnd
                if (victorySequenceActive) {
                    busy = true;
                    return;
                }
                busy = false;
                // Короткая защита от «хвостов» touch после цепочки
                ignoreClicksUntil = Math.max(ignoreClicksUntil, Date.now() + 90);
                try {
                    const leftover = analyzeMatches();
                    const hasLeftover = leftover.bombs.length || leftover.rockets.length ||
                        leftover.rainbows.length || leftover.squares.length || leftover.normalCells.size;
                    if (hasLeftover) {
                        applyResolutionFull(leftover);
                        return;
                    }
                } catch (e) { console.warn('leftover match scan', e); }
                // НЕ зовём forceBrighten на каждом idle-каскаде:
                // brightness с фишек убран из CSS, а reflow/сброс transform
                // посреди падений ломал комбо и превращал поле в хаос.
                // Туториал: после принудительного хода — следующий шаг (L1 / L2 / L3)
                if (tutorialState && tutorialState.firstMoveDone) {
                    if (tutorialState.phase === 'force_swap') {
                        onTutorialFirstMatchResolved();
                    } else if (
                        tutorialState.phase === 'l2_match4' ||
                        tutorialState.phase === 'l2_launch' ||
                        tutorialState.phase === 'l2_match4b' ||
                        tutorialState.phase === 'l2_doubletap'
                    ) {
                        advanceL2TutorialAfterIdle();
                    } else if (
                        tutorialState.phase === 'l3_match_t' ||
                        tutorialState.phase === 'l3_launch' ||
                        tutorialState.phase === 'l3_match_l' ||
                        tutorialState.phase === 'l3_doubletap'
                    ) {
                        advanceL3TutorialAfterIdle();
                    } else if (
                        tutorialState.phase === 'l4_match_sq' ||
                        tutorialState.phase === 'l4_launch' ||
                        tutorialState.phase === 'l4_match_sq2' ||
                        tutorialState.phase === 'l4_doubletap'
                    ) {
                        advanceL4TutorialAfterIdle();
                    } else if (
                        tutorialState.phase === 'l5_match5' ||
                        tutorialState.phase === 'l5_activate'
                    ) {
                        advanceL5TutorialAfterIdle();
                    } else if (
                        tutorialState.phase === 'l6_match1' ||
                        tutorialState.phase === 'l6_match2' ||
                        tutorialState.phase === 'l6_plane' ||
                        tutorialState.phase === 'l6_bomb_dt'
                    ) {
                        advanceL6TutorialAfterIdle();
                    } else if (
                        tutorialState.phase === 'l8_chain1' ||
                        tutorialState.phase === 'l8_chain2' ||
                        tutorialState.phase === 'l8_rocket'
                    ) {
                        advanceL8TutorialAfterIdle();
                    } else if (tutorialState.phase === 'l9_hammer_hit') {
                        advanceL9TutorialAfterIdle();
                    } else if (tutorialState.phase === 'l12_jelly') {
                        advanceL12TutorialAfterIdle();
                    } else if (tutorialState.phase === 'l27_glove_swap') {
                        advanceL27TutorialAfterIdle();
                    }
                }
                // Пере-перерисовка tutorial UI после каскада:
                // если ждём действия игрока (firstMoveDone = false),
                // рука/подсветка могли «уплысть» из-за падения фишек — ставим обратно.
                // Не трогаем free/completed — иначе на iOS снова включается dim.
                if (tutorialState && !tutorialState.completed && !tutorialState.firstMoveDone &&
                    tutorialState.level >= 2 && tutorialState.level <= 12 &&
                    tutorialState.phase !== 'free' && tutorialState.phase !== 'l2_speech_free' &&
                    !isSpeechOnlyTutorialPhase(tutorialState.phase) &&
                    tutorialState.phase !== 'l3_wait' &&
                    tutorialState.phase !== 'l4_wait') {
                    showTutorialUI(tutorialState.phase);
                }
                checkEndConditions();
            }
            return;
        }
        chainActive = true;
        busy = true;
        setBoardTileAnim(false); // вся цепочка разбора — без transition
        const [clearSet, specialSpawns, scoreSet, onComplete, preventCarpet, forceCarpet, isExplosion] = chainQueue.shift();
        cascadeStepsThisMove++;
        runClearChain(clearSet, specialSpawns, scoreSet, () => {
            chainActive = false;
            try {
                if (onComplete) onComplete();
            } catch (err) {
                console.error('chain onComplete', err);
            }
            pumpChainQueue();
        }, preventCarpet, forceCarpet, isExplosion);
    }

    /** Анимация: фишка летит в цель (копия настоящей фишки) */
    function flyTileToGoal(r, c, type) {
        if (!boardEl) return;
        // Берём саму фишку с доски
        const srcTile = grid[r] && grid[r][c];
        if (!srcTile || !srcTile.el) return;
        const sr = srcTile.el.getBoundingClientRect();
        const absX = sr.left;
        const absY = sr.top;

        // В какую лунку летим?
        let goalEl;
        if (dualGoals && dualGoals.length) {
            const idx = dualGoals.findIndex(g => g.type === type);
            goalEl = document.getElementById(idx === 1 ? 'm3GoalBox2' : 'm3GoalBox');
        } else {
            goalEl = document.getElementById('m3GoalBox');
        }
        if (!goalEl) goalEl = document.getElementById('m3GoalText') || document.querySelector('.global-hud');
        const gr = goalEl.getBoundingClientRect();

        console.log('flyTileToGoal size:', sr.width, sr.height, type, srcTile.el.className);
        // Создаём летящий элемент — копия фишки по размеру и картинке
        const el = document.createElement('div');
        el.className = 'fly-chip-goal';
        el.style.width = sr.width + 'px';
        el.style.height = sr.height + 'px';
        el.style.left = absX + 'px';
        el.style.top = absY + 'px';
        // Та же PNG-картинка, что и на фишке, через фон (не зависит от .icon-img)
        const imgName = TYPE_IMG_MAP[type] || type;
        el.style.backgroundImage = `url('images/${imgName}.webp${IMG_V}')`;
        el.style.backgroundSize = '100% 100%';
        el.style.backgroundRepeat = 'no-repeat';
        document.body.appendChild(el);

        // Цель: центр лунки в viewport-координатах
        const ex = gr.left + gr.width * 0.5;
        const ey = gr.top + gr.height * 0.5;
        const mx = (absX + sr.width/2 + ex) / 2;
        const my = Math.min(absY + sr.height/2, ey) - 70;

        const t0 = performance.now();
        const dur = 560;
        const tick = (now) => {
            const t = Math.min(1, (now - t0) / dur);
            const te = t * t * (3 - 2 * t);
            const u = 1 - te;
            const cx = absX + sr.width/2;
            const cy = absY + sr.height/2;
            const px = u * u * cx + 2 * u * te * mx + te * te * ex;
            const py = u * u * cy + 2 * u * te * my + te * te * ey;
            el.style.left = (px - sr.width/2) + 'px';
            el.style.top = (py - sr.height/2) + 'px';
            el.style.transform = `scale(${1 - te * 0.3})`;
            if (te < 1) requestAnimationFrame(tick);
            else el.remove();
        };
        requestAnimationFrame(tick);
    }

    /**
     * СЮЖЕТ→ВЫЛАЗКА: криты («Обрез», «Серебряные пули»).
     * story_mods.js заряжает лишние единицы добычи, здесь мы их тратим.
     */
    function storyExtraHarvest() {
        return !!(window.StoryMods && window.StoryMods.consumeHarvestBonus
            && window.StoryMods.consumeHarvestBonus());
    }

    function countGoalIfMatch(tile) {
        if (!tile || tile._dead) return;
        const alreadyFlown = !!tile._goalFlown;   // ракета уже запустила анимацию
        if (dualGoals && dualGoals.length) {
            dualGoals.forEach(g => {
                // carpet считается через getCarpetProgress(), не по фишкам
                if (g.type === 'carpet') return;
                if (g.type === tile.type) {
                    g.got = (g.got | 0) + 1;
                    if (storyExtraHarvest()) g.got = (g.got | 0) + 1;
                    if (!alreadyFlown) flyTileToGoal(tile.row, tile.col, tile.type);
                }
            });
            return;
        }
        const isTargetMatch = String(targetType).trim().toLowerCase() === String(tile.type).trim().toLowerCase();
        if (isTargetMatch) {
            hearts++;
            if (storyExtraHarvest()) hearts++;
            if (!alreadyFlown) flyTileToGoal(tile.row, tile.col, tile.type);
        }
    }

    function countJellyCells(layers) {
        return (layers || []).reduce((total, row) =>
            total + row.filter(value => value > 0).length, 0);
    }

    function getDualGoalProgress(goal) {
        switch (goal.type) {
            case 'carpet': return getCarpetProgress();
            case 'donut': return donutsCollected;
            case 'box': return boxesBroken;
            case 'ice': return iceMelted;
            case 'chain': return chainsBroken;
            case 'cherry': return cherriesCollected;
            case 'apples': return applesCollected;
            case 'cookie': return cookiesBroken;
            case 'nut': return nutsBroken;
            case 'vase': return vasesBroken;
            case 'ring': return ringsCollected;
            case 'stone': return stoneFiguresCreated;
            case 'jelly': return startingJellyCells - countJellyCells(jellyGrid);
            case 'fuse':
            case 'grate': return equipmentCleared[goal.type];
            case 'phone': return phonesAnswered;
            case 'oil': return startingOil - oilGrid.flat().filter(Boolean).length;
            case 'cache': return cachesOpened;
            case 'bombs': return campaignBoostersMade.bombs;
            case 'rockets': return campaignBoostersMade.rockets;
            case 'planes': return campaignBoostersMade.planes;
            case 'combos': return campaignBoostersMade.combos;
            default: return goal.got | 0;
        }
    }

    function dualGoalsComplete() {
        if (!dualGoals || !dualGoals.length) return false;
        return dualGoals.every(g => getDualGoalProgress(g) >= (g.need | 0));
    }

    function formatDualGoalsHud() {
        if (!dualGoals) return '';
        return dualGoals.map(g => {
            const left = Math.max(0, (g.need | 0) - getDualGoalProgress(g));
            const lab = g.label || (g.type === 'carpet' ? '🟥' : g.type);
            return left === 0 ? `✓ ${lab}` : `${left} ${lab}`;
        }).join(' · ');
    }

    function isStaticLayeredObstacle(type) {
        if (window.Match3Elements) return window.Match3Elements.isStaticBlockerType(type);
        return ['box', 'vase', 'carpetRoll', 'cookie', 'surpriseBox', 'nut', 'purpleFoam', 'ribbon', 'stone', 'ivy', 'plaid', 'foam', 'fuse', 'grate'].includes(type);
    }

    function runClearChain(clearSet, specialSpawns, scoreSet, onComplete, preventCarpet, forceCarpet, isExplosion){
        specialSpawns = specialSpawns || [];
        // scoreSet = все клетки матча (включая центр, где появится бустер)
        const scoring = scoreSet || clearSet;
        clearWaveToken++;
        // СЮЖЕТ→ВЫЛАЗКА: крупная линия игрока копит заряды критов
        if (!isExplosion && window.StoryMods && window.StoryMods.noteClear) {
            const cs = clearSet;
            const n = cs ? (cs.size != null ? cs.size : (cs.length | 0)) : 0;
            window.StoryMods.noteClear(n, false);
        }

        const finalClearSet = new Set();
        // Бустеры, задетые чужим взрывом/ударом → активация с анимацией, не silent-kill
        const specialsToActivate = [];

        clearSet.forEach(k => {
            const [r, c] = k.split(',').map(Number);
            const t = grid[r] && grid[r][c];

            // Керамика: взрыв сначала только трещит глазурь (2→1)
            if (isExplosion && ceramicGrid[r] && ceramicGrid[r][c] === 2) {
                ceramicGrid[r][c] = 1;
                refreshCellLayerVisual(r, c);
                spawnMatchParticles(r, c, 'coin');
                // фишку под целой керамикой взрыв всё равно может задеть ниже
            }

            if (t) {
                // Пончик неуязвим к взрывам
                if (t.type === 'donut') {
                    return;
                }
                if (t.type === 'soapFoamer') {
                    damageObstacle(t, r, c, isExplosion);
                    return;
                }
                if (t.type === 'appleDish' || t.type === 'appleDishPart') {
                    damageObstacle(t, r, c, isExplosion);
                    return;
                }

                // ringCase в зоне клира/бустера — только открыть (не «съедать» как фишку)
                if (t.type === 'ringCase') {
                    openRingCase(t, r, c);
                    return;
                }

                // Цепи / лёд / layered — сначала урон оверлею (в т.ч. на бустерах)
                const layered = isStaticLayeredObstacle(t.type);
                if (layered || t.frozen || t.chained || t.webbed) {
                    // webbed без explosion — не трогаем (ниже общая логика)
                    if (t.webbed && !isExplosion && !layered && !t.frozen && !t.chained) {
                        return;
                    }
                    if (t.webbed && isExplosion) t.webbed = false;
                    if (layered || t.frozen || t.chained) {
                        damageObstacle(t, r, c, isExplosion);
                        const still = grid[r] && grid[r][c];
                        if (!(still === t && !t._dead && !t.frozen && !t.chained && !isStaticLayeredObstacle(t.type))) {
                            return;
                        }
                        // оверлей снят — ниже обработаем как обычную/бустер
                    }
                }

                // Бустер: свой (_firing) — убрать; чужой — активировать с FX
                if (isSpecial(t.type)) {
                    if (t._firing) {
                        // источник взрыва/взлёта — клетка освобождается
                        finalClearSet.add(k);
                    } else if (!t._activating) {
                        t._activating = true;
                        // сразу прячем спрайт на клетке (не ждём delay 40+ms до fire)
                        hideBoosterTileVisual(t);
                        specialsToActivate.push(t);
                    } else {
                        // уже в очереди активации — спрайт тоже не должен висеть
                        hideBoosterTileVisual(t);
                    }
                    return;
                }

                // Для обычных цветных фишек — схлопывание + 5 шариков (без вспышек и искр)
                const isNormalChip = ALL_COLOR_IDS().includes(t.type) && !isSpecial(t.type) && t.type !== 'coin';
                if (t._rocketPopped) {
                    // фишка уже «лопнула» при пролёте ракеты — VFX не дублируем
                } else if (isNormalChip) {
                    spawnCollapseBalls(r, c, t.type);
                } else {
                    spawnMatchParticles(r, c, t.type);
                }

                finalClearSet.add(k);
                countGoalIfMatch(t);
            }
        });

        // Цепной запуск задетых бустеров (с анимацией), пока они ещё на клетках
        if (specialsToActivate.length) {
            specialsToActivate.forEach((st, i) => {
                pendingWork++;
                setTimeout(() => {
                    fireBoosterFromHit(st, () => {
                        pendingWork = Math.max(0, pendingWork - 1);
                        pumpChainQueue();
                    });
                }, 16 + i * 40);
            });
        }

        // БАГФИКС подсчёта цели: клетка, на которой спавнится бустер, раньше
        // исключалась из clearSet → цвет там не засчитывался (4 hearts → 3 в счётчике).
        if (scoring && specialSpawns && specialSpawns.length) {
            specialSpawns.forEach(s => {
                const [r, c] = s.at;
                const k = key(r, c);
                if (finalClearSet.has(k)) return; // уже посчитали
                // Уже уничтожена? тогда цвет читаем из scoreSet-логики: только если tile ещё там
                const t = grid[r] && grid[r][c];
                if (t && !t._dead && !isSpecial(t.type) && !isStaticLayeredObstacle(t.type) && t.type !== 'donut' && t.type !== 'ringCase') {
                    countGoalIfMatch(t);
                }
            });
        }

        // ==========================================================
        // ГАЗОН/КОВЁР: матч/взрыв на ковре (или forceCarpet / соседний ковёр)
        // Homescapes: ковёр стелется на ВСЕ клетки матча, включая ту, где
        // появляется бустер (она вычитается из clearSet, но в scoreSet есть).
        // Свайп «с ковра → пустая» + ракета/бомба/✈️/🌈 → ковёр и под бустером.
        // ==========================================================
        damageFieldCaches(finalClearSet, specialSpawns);
        let hasCarpetInMatch = !!forceCarpet;
        // Все клетки матча: clear + spawn-центры бустеров
        const carpetSource = new Set(finalClearSet);
        if (scoring) scoring.forEach(k => carpetSource.add(String(k)));
        (specialSpawns || []).forEach(s => {
            if (s && s.at) carpetSource.add(key(s.at[0], s.at[1]));
        });
        if (!preventCarpet) {
            carpetSource.forEach(k => {
                const [r, c] = String(k).split(',').map(Number);
                if (carpetGrid[r] && carpetGrid[r][c]) hasCarpetInMatch = true;
            });
            // бустер/взрыв рядом с газоном (TЗ L6)
            if (!hasCarpetInMatch && isExplosion) {
                carpetSource.forEach(k => {
                    const [r, c] = String(k).split(',').map(Number);
                    [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]].forEach(([rr, cc]) => {
                        if (carpetGrid[rr] && carpetGrid[rr][cc]) hasCarpetInMatch = true;
                    });
                });
            }
        }

        if (!preventCarpet && hasCarpetInMatch) {
            let sr = 0, sc = 0, n = 0;
            carpetSource.forEach(k => {
                const [r, c] = String(k).split(',').map(Number);
                sr += r; sc += c; n++;
            });
            if (n) { sr = Math.round(sr / n); sc = Math.round(sc / n); }
            carpetSource.forEach(k => {
                const [r, c] = String(k).split(',').map(Number);
                const dist = Math.abs(r - sr) + Math.abs(c - sc);
                setTimeout(() => spreadCarpetAt(r, c, sr, sc), dist * 35);
            });
        }
        // ==========================================================

        // Соседи: ящики + футляры.
        // Берём и finalClearSet, и исходный clearSet — чтобы матч/бустер рядом
        // с футляром всегда открывал его (даже если часть клеток не ушла в final).
        const neighborSource = new Set(finalClearSet);
        clearSet.forEach(k => neighborSource.add(k));
        if (campaignLevel?.serviceRules) {
            for (const { at: [r, c] } of specialSpawns) neighborSource.add(key(r, c));
        }
        checkAndBreakBoxes(neighborSource, isExplosion);

        // FieldLayer oil: матч/взрыв, пересекающий масло — снимает масло
        const oilTouch = new Set(finalClearSet);
        clearSet.forEach(k => oilTouch.add(k));
        if (campaignLevel?.serviceRules) {
            for (const { at: [r, c] } of specialSpawns) oilTouch.add(key(r, c));
        }
        oilTouch.forEach(k => {
            const [r, c] = String(k).split(',').map(Number);
            if (oilGrid[r] && oilGrid[r][c]) {
                oilGrid[r][c] = false;
                oilClearedOnMove = true;
                hazardDamagedThisTurn = true;
                const cellEl = document.querySelector(`.grid-cell[data-pos="${r},${c}"]`);
                if (cellEl) {
                    cellEl.classList.remove('oil');
                    cellEl.classList.add('oil-clear');
                    setTimeout(() => cellEl.classList.remove('oil-clear'), 400);
                }
            }
        });

        // Сразу вычищаем grid + помечаем DOM (не ждём CLEAR_MS — иначе наслоение со спавном)
        finalClearSet.forEach(k => {
            const [r, c] = k.split(',').map(Number);
            const t = grid[r] && grid[r][c];
            if (t) {
                // Паутина: только isExplosion (ТЗ)
                if (t.webbed && !isExplosion) {
                    return;
                }
                if (t.webbed && isExplosion) {
                    t.webbed = false;
                }
                grid[r][c] = null;
                killTile(t, true);
                // Керамика stage2: матч/клир на треснутой плитке убирает её
                if (ceramicGrid[r] && ceramicGrid[r][c] === 1) {
                    ceramicGrid[r][c] = 0;
                    refreshCellLayerVisual(r, c);
                    spawnMatchParticles(r, c, 'coin');
                }
            }
        });

        // Лёгкий «тик» вибрации на сам момент схлопывания матча
        if (finalClearSet.size > 0 && !isExplosion) {
            vibrateDevice([12]);
        }

        // Cherries & Jelly: матч на/рядом + взрыв по зоне
        applyJellyDamageFromClear(clearSet, finalClearSet, isExplosion);
        // Жалюзи: матч рядом поднимает на 1; ракета/взрыв — сильнее
        applyBlindRaiseFromClear(finalClearSet && finalClearSet.size ? finalClearSet : clearSet, isExplosion);
        // Walls (L71): power-ups / explosions destroy walls
        if (isExplosion) damageWallsFromClear(clearSet);
        updateMatch3HUD();
        
        setTimeout(()=>{
            // Спавн бустеров — createTile сам чистит DOM клетки
            specialSpawns.forEach(s => {
                const [r, c] = s.at;
                if (!grid[r] || !isPlayableCell(r, c)) return;
                // Цель по цвету на клетке спавна уже посчитана выше (до destroy).
                // Здесь только замена на бустер.
                if (grid[r][c]) {
                    killTile(grid[r][c], false);
                    grid[r][c] = null;
                }
                grid[r][c] = createTile(r, c, s.type, r);
                if (campaignLevel && !isExplosion && levelMovesMade > 0 && !victorySequenceActive) {
                    if (s.type === 'rocketRow' || s.type === 'rocketCol') campaignBoostersMade.rockets++;
                    if (s.type === 'plane') campaignBoostersMade.planes++;
                    if (s.type === 'bomb') campaignBoostersMade.bombs++;
                }
                // L3 второй урок: запоминаем бомбу, созданную именно ходом игрока
                // (l3_match_l) — первую на этом ходу. Дабл-тап обучение пойдёт по ней,
                // а не по случайной бомбе, если каскад наделал ещё.
                if (s.type === 'bomb' && tutorialState &&
                    tutorialState.phase === 'l3_match_l' &&
                    !tutorialState.createdBombId && grid[r][c]) {
                    tutorialState.createdBombId = grid[r][c].id;
                }
                // L4: запоминаем самолётик, созданный именно НАШИМ квадратом
                // (l4_match_sq / l4_match_sq2) — по позиции 2×2 (угол + 4 клетки).
                // Активируем в туториале его, а не первый попавшийся:
                // каскад/рефилл могли наделать ещё самолётиков.
                if (s.type === 'plane' && tutorialState &&
                    tutorialState.level === 4 &&
                    (tutorialState.phase === 'l4_match_sq' || tutorialState.phase === 'l4_match_sq2') &&
                    grid[r][c]) {
                    const sa = tutorialState.squareAt;
                    let matchesOurSquare = !sa;
                    if (sa) {
                        const [sr, sc] = sa;
                        const ar = s.at[0], ac = s.at[1];
                        // spawn обычно в TL-углу; на всякий — любая клетка нашего 2×2
                        matchesOurSquare =
                            (ar === sr && ac === sc) ||
                            (ar >= sr && ar <= sr + 1 && ac >= sc && ac <= sc + 1);
                    }
                    if (matchesOurSquare) {
                        // наш квадрат всегда перезаписывает id (не «первый каскадный»)
                        tutorialState.createdPlaneId = grid[r][c].id;
                        tutorialState.planeId = grid[r][c].id;
                    }
                }
            });

            applyGravityAndRefill();
            // Ждём cascade-анимацию, затем проверяем новые матчи
            const waitMs = Math.max(36, (lastCascadeAnimMs || 0) + 12);
            setTimeout(()=>{
                setBoardTileAnim(false);
                // Один лёгкий snap перед анализом (полный 5-шаговый settle был лишним —
                // gravity только что уже ужал поле).
                compactAllColumns();
                fillAllHolesSnap();
                purgeAndSnapBoard();
                const result = analyzeMatches();
                const hasAnyMatch = result.bombs.length || result.rockets.length ||
                                     result.rainbows.length || result.squares.length ||
                                     result.normalCells.size;
                if (hasAnyMatch && !victorySequenceActive && cascadeStepsThisMove >= cascadeCap()) {
                    // Предел шагов: доигрываем поле до стабильного и завершаем разбор,
                    // чтобы раунд мог закончиться победой/поражением.
                    compactAllColumns();
                    fillAllHolesSnap();
                    purgeAndSnapBoard();
                    onComplete();
                } else if (hasAnyMatch) {
                    // Victory: только снос матчей, без спавна «новых» бустеров из 4/5
                    if (victorySequenceActive) {
                        const scoreSet = new Set(result.normalCells);
                        const add = (arr) => (arr || []).forEach(item => {
                            (item.cells || []).forEach(c => {
                                scoreSet.add(Array.isArray(c) ? key(c[0], c[1]) : c);
                            });
                        });
                        add(result.bombs);
                        add(result.rockets);
                        add(result.rainbows);
                        add(result.squares);
                        runClearChain(scoreSet, [], scoreSet, onComplete, false, false, false);
                    } else {
                        applyResolutionFull(result, onComplete);
                    }
                } else {
                    onComplete();
                }
            }, waitMs);
        }, CLEAR_MS);
    }
// Сборка карт взрыва по типам бустеров
    function applyResolutionFull(result, done){
        const specialSpawns = [];
        const scoreSet = new Set();
        
        // ДОБАВЛЕНО: Обработка создания радужных шаров (для комбинаций из 5 и более фишек)
        if (result.rainbows) {
            result.rainbows.forEach(rb => { 
                rb.cells.forEach(c => scoreSet.add(key(c[0], c[1]))); 
                specialSpawns.push({ at: rb.at, type: 'rainbow' }); 
            });
        }

        result.bombs.forEach(b=>{ b.cells.forEach(c=>scoreSet.add(key(c[0],c[1]))); specialSpawns.push({at:b.at, type:'bomb'}); });
        result.rockets.forEach(rk=>{ rk.cells.forEach(c=>scoreSet.add(key(c[0],c[1]))); specialSpawns.push({at:rk.at, type:rk.type}); });
        result.squares.forEach(sq=>{ sq.cells.forEach(c=>scoreSet.add(key(c[0],c[1]))); specialSpawns.push({at:sq.at, type:'plane'}); });
        result.normalCells.forEach(k=>scoreSet.add(k));
        
        const atKeys = new Set(specialSpawns.map(s=>key(s.at[0], s.at[1])));
        const clearSet = new Set();
        scoreSet.forEach(k=>{ if(!atKeys.has(k)) clearSet.add(k); });
        
        if (done === undefined) {
            // Корневой вызов (например, из performSwap после удачного свайпа) —
            // проходит через очередь как новая цепочка.
            clearAndContinue(clearSet, specialSpawns, scoreSet);
        } else {
            // Продолжение уже идущей цепочки (каскад) — напрямую, с тем же колбэком.
            runClearChain(clearSet, specialSpawns, scoreSet, done, false, false, false);
        }
    }

    /** Самый частый цвет на поле (для радуга+бустер) */
    function mostCommonColor() {
        const counts = Object.create(null);
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                const t = grid[r] && grid[r][c];
                if (t && isNormalColor(t.type)) {
                    counts[t.type] = (counts[t.type] || 0) + 1;
                }
            }
        }
        let best = null, n = 0;
        Object.keys(counts).forEach(k => {
            if (counts[k] > n) { n = counts[k]; best = k; }
        });
        return best || (presentColors()[0] || randType());
    }

    /**
     * Комбо двух бустеров (Homescapes / Wildscapes — любые пары):
     * 2 ракеты → крест; бомба+ракета → 3×3 полосы; 2 бомбы → r=3;
     * 2 самолёта → 8 вокруг + 3/5 целей; plane+ракета/бомба — в performSwap;
     * 2 радуги / радуга+X — в performSwap.
     */
    function comboFootprint(a, b){
        let cells = new Set();
        const kinds = [a.type, b.type];
        const has = t => kinds.includes(t);
        const isRocketType = t => t === 'rocketRow' || t === 'rocketCol';
        const finish = (set, toast) => {
            if (toast) pulseToast(toast);
            return filterCellsToCurrentPhase(set);
        };

        // 2 бомбы → радиус 3 (7×7), «как динамит»
        if (a.type === 'bomb' && b.type === 'bomb') {
            const cx = Math.round((a.row + b.row) / 2);
            const cy = Math.round((a.col + b.col) / 2);
            for (let dr = -3; dr <= 3; dr++) {
                for (let dc = -3; dc <= 3; dc++) {
                    const rr = cx + dr, cc = cy + dc;
                    if (rr >= 0 && rr < ROWS && cc >= 0 && cc < COLS) cells.add(key(rr, cc));
                }
            }
            return finish(cells, '💥 Двойная бомба: радиус 3!');
        }

        // 2 ракеты → строка + столбец (крест)
        if (isRocketType(a.type) && isRocketType(b.type)) {
            for (let c = 0; c < COLS; c++) { cells.add(key(a.row, c)); cells.add(key(b.row, c)); }
            for (let r = 0; r < ROWS; r++) { cells.add(key(r, a.col)); cells.add(key(r, b.col)); }
            return finish(cells, '🚀 Крест: ряд + столбец!');
        }

        // Бомба + ракета → 3 ряда и 3 столбца
        if ((a.type === 'bomb' && isRocketType(b.type)) || (b.type === 'bomb' && isRocketType(a.type))) {
            const bombTile = a.type === 'bomb' ? a : b;
            for (let dr = -1; dr <= 1; dr++) {
                const rr = bombTile.row + dr;
                if (rr >= 0 && rr < ROWS) for (let c = 0; c < COLS; c++) cells.add(key(rr, c));
            }
            for (let dc = -1; dc <= 1; dc++) {
                const cc = bombTile.col + dc;
                if (cc >= 0 && cc < COLS) for (let r = 0; r < ROWS; r++) cells.add(key(r, cc));
            }
            return finish(cells, '🎯 3 ряда + 3 столбца!');
        }

        // 2 самолёта → 8 соседних (3×3 без дублей) + 3 цели (5 при doublePlanes)
        if (has('plane') && has('plane')) {
            const cx = Math.round((a.row + b.row) / 2);
            const cy = Math.round((a.col + b.col) / 2);
            for (let dr = -1; dr <= 1; dr++) {
                for (let dc = -1; dc <= 1; dc++) {
                    const rr = cx + dr, cc = cy + dc;
                    if (rr >= 0 && rr < ROWS && cc >= 0 && cc < COLS && isPlayableCell(rr, cc)) {
                        cells.add(key(rr, cc));
                    }
                }
            }
            // клетки обоих самолётов
            cells.add(key(a.row, a.col));
            cells.add(key(b.row, b.col));
            cells = filterCellsToCurrentPhase(cells);
            const planeCount = doublePlanesActive ? 5 : 3;
            const fromR = a.row, fromC = a.col;
            const reserved = new Set(cells);
            const targets = pickPlaneTargets(fromR, fromC, planeCount, reserved);
            clearAndContinue(cells, [], null, null, false, false, true);
            if (targets.length) launchPlaneVolley(fromR, fromC, targets.length, targets);
            pulseToast(doublePlanesActive ? '✈️×5 Двойные самолёты!' : '✈️×3 Два самолёта!');
            return new Set();
        }

        // plane + rocket/bomb — не здесь (async в performSwap)
        if (has('plane') && (has('bomb') || isRocketType(a.type) || isRocketType(b.type))) {
            return null; // сигнал: обработать отдельно
        }

        footprintFor(a).forEach(([r,c])=>cells.add(key(r,c)));
        footprintFor(b).forEach(([r,c])=>cells.add(key(r,c)));
        return filterCellsToCurrentPhase(cells);
    }

    /**
     * Самолёт + ракета/бомба (Homescapes):
     * самолёт «хватает» бустер, летит к цели, и В ТОЧКЕ ПРИЗЕМЛЕНИЯ
     * срабатывает взрыв бомбы / залп ракеты (не в точке взлёта).
     */
    function comboPlaneWithBooster(planeTile, boosterTile) {
        const boosterType = boosterTile.type;
        const fromR = planeTile.row, fromC = planeTile.col;
        const isBomb = boosterType === 'bomb';
        const isRocket = boosterType === 'rocketRow' || boosterType === 'rocketCol';
        if (!isBomb && !isRocket) return;

        pulseToast(isBomb ? '✈️+💣 Самолёт с бомбой!' : '✈️+🚀 Самолёт с ракетой!');

        // Оба уходят с поля сразу — полезный груз «в самолёте»
        planeTile._firing = true;
        planeTile._activating = true;
        boosterTile._firing = true;
        boosterTile._activating = true;
        hideBoosterTileVisual(planeTile);
        hideBoosterTileVisual(boosterTile);

        const takeoff = planeTakeoffFootprint(fromR, fromC);
        takeoff.add(key(boosterTile.row, boosterTile.col));

        // Ковёр: если взлёт/бустер на газоне — несём эффект на точку падения
        let carryCarpet = false;
        takeoff.forEach(k => {
            const [r, c] = String(k).split(',').map(Number);
            if (carpetGrid[r] && carpetGrid[r][c]) carryCarpet = true;
        });
        planeCarpetCarry = carryCarpet;

        const reserved = new Set(takeoff);
        const targets = pickPlaneTargets(fromR, fromC, 1, reserved);

        // Крест взлёта + клетка бустера
        clearAndContinue(takeoff, [], null, null, false, false, true);

        /** Активация груза в клетке приземления */
        const detonateAt = (tr, tc) => {
            if (tr == null || tc == null || !isPlayableCell(tr, tc)) {
                tr = fromR;
                tc = fromC;
            }
            const forceCarp = !!(carryCarpet || (carpetGrid[tr] && carpetGrid[tr][tc]));
            pendingWork++;
            if (isBomb) {
                animateBombEffect(tr, tc);
                setTimeout(() => {
                    const cells = new Set();
                    for (let dr = -2; dr <= 2; dr++) {
                        for (let dc = -2; dc <= 2; dc++) {
                            const rr = tr + dr, cc = tc + dc;
                            if (rr >= 0 && rr < ROWS && cc >= 0 && cc < COLS && isPlayableCell(rr, cc)) {
                                cells.add(key(rr, cc));
                            }
                        }
                    }
                    clearAndContinue(
                        filterCellsToCurrentPhase(cells), [], null,
                        () => {
                            pendingWork = Math.max(0, pendingWork - 1);
                            pumpChainQueue();
                        },
                        false, forceCarp, true
                    );
                }, BOMB_INFLATE_MS + 40);
            } else {
                animateRocketEffect(tr, tc, boosterType === 'rocketRow', forceCarp);
                setTimeout(() => {
                    const cells = new Set();
                    footprintFor({ type: boosterType, row: tr, col: tc })
                        .forEach(([r, c]) => cells.add(key(r, c)));
                    clearAndContinue(
                        cells, [], null,
                        () => {
                            pendingWork = Math.max(0, pendingWork - 1);
                            pumpChainQueue();
                        },
                        false, forceCarp, true
                    );
                }, ROCKET_FX_TOTAL_MS);
            }
        };

        if (!targets.length) {
            // Некуда лететь — груз срабатывает на месте взлёта
            setTimeout(() => detonateAt(fromR, fromC), 100);
            return;
        }

        const target = targets[0];
        pendingWork++; // полёт
        let flyR = target.r, flyC = target.c;
        if (target.tileId != null) {
            const live = findTileByIdOnBoard(target.tileId);
            if (live) { flyR = live.row; flyC = live.col; }
        }

        animatePlaneEffect(fromR, fromC, flyR, flyC, () => {
            // Актуализируем клетку приземления (цель могла упасть)
            let tr = flyR, tc = flyC;
            if (target.tileId != null) {
                const live = findTileByIdOnBoard(target.tileId);
                if (live) { tr = live.row; tc = live.col; }
            }
            pendingWork = Math.max(0, pendingWork - 1);
            // Груз взрывается / стреляет ТАМ, куда сел самолёт
            detonateAt(tr, tc);
            pumpChainQueue();
        });
    }

    /** Две радуги: все цветные фишки + 1 препятствие */
    function comboDoubleRainbow(a, b) {
        const cells = new Set([key(a.row, a.col), key(b.row, b.col)]);
        let obstacle = null;
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                const t = grid[r] && grid[r][c];
                if (!t || t._dead) continue;
                if (isNormalColor(t.type) || isSpecial(t.type)) {
                    cells.add(key(r, c));
                } else if (!obstacle && isStaticLayeredObstacle(t.type)) {
                    obstacle = t;
                }
            }
        }
        pulseToast('🌈×2 ВСЁ поле + препятствие!');
        animateRainbowTentacles(a.row, a.col, [], null, a);
        setTimeout(() => {
            clearAndContinue(cells, [], null, () => {
                if (obstacle && !obstacle._dead && grid[obstacle.row] && grid[obstacle.row][obstacle.col] === obstacle) {
                    damageObstacle(obstacle, obstacle.row, obstacle.col, true);
                }
            }, false, false, true);
        }, RAINBOW_FX_MS + 40);
    }

// Функция автоматической адаптации препятствий под цели уровня и выдачи закрепленных бесплатных бустеров
    function synchronizeObstaclesAndGoals() {
        // Для авторской раскладки поле и стартовые фишки уже заданы в levels.js.
        // Автодорисовка масла/пены/бонусных бустеров ломала бы раскладку.
        if (startChipsData) return;

        let playableCells = [];
        let currentBoxes = 0;

        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                if (levelLayout[r][c] === 1) {
                    playableCells.push({r, c});
                } else if (levelLayout[r][c] === 2) {
                    currentBoxes++;
                }
            }
        }

        // ИСПРАВЛЕНО: обобщенная система размещения препятствий-целей на карте.
        // Раньше только "box" реально размещался на поле — vase/cookie/nut/ring/stone/plaid/ivy
        // были полностью реализованы в match3.js, но levels.js никогда не выставлял для них
        // targetType, а сама эта функция не умела их расставлять. Теперь любая цель из карты
        // ниже автоматически получает нужное количество фишек-препятствий на поле.
        const OBSTACLE_TARGET_MAP = {
            box:   { code: 2,  max: 18 },
            vase:  { code: 8,  max: 14 },
            cookie:{ code: 10, max: 14 },
            nut:   { code: 12, max: 12 },
            ring:  { code: 14, max: 10 },
            stone: { code: 16, max: 10 },
            plaid: { code: 18, max: 10 },
            ivy:   { code: 17, max: 12 },
            apples:{ code: 23, max: 3 }, // число блюд (2×2); 8 🍎 each
            cherry:{ code: null, max: 14 } // желе на поле, не layout-code
        };

        // Вишни в желе (Homescapes LVL12+): не layout-code, а jellyGrid
        // Для Level14+ с предопределённым желе — пропускаем автогенерацию
        const hasPrebuiltJelly = jellyGrid.some(row => row && row.some(v => v > 0));
        if (targetType === 'cherry' && !hasPrebuiltJelly) {
            const want = Math.min(OBSTACLE_TARGET_MAP.cherry.max, Math.max(4, GOAL_HEARTS | 0));
            let placed = 0;
            // Сколько слоёв: ранние 1–2, позже до 3–4
            const maxLayer = currentLevelId >= 40 ? 4 : (currentLevelId >= 20 ? 3 : 2);
            while (placed < want && playableCells.length > 0) {
                const rndIdx = Math.floor(Math.random() * playableCells.length);
                const cell = playableCells.splice(rndIdx, 1)[0];
                if (levelLayout[cell.r][cell.c] !== 1) continue;
                if (!jellyGrid[cell.r]) jellyGrid[cell.r] = [];
                if (!jellyCherry[cell.r]) jellyCherry[cell.r] = [];
                const layers = 1 + Math.floor(Math.random() * maxLayer);
                jellyGrid[cell.r][cell.c] = layers;
                // Поздние уровни: иногда пустое желе без вишни
                const emptyChance = currentLevelId >= 50 ? 0.22 : (currentLevelId >= 30 ? 0.12 : 0.05);
                jellyCherry[cell.r][cell.c] = Math.random() >= emptyChance;
                if (jellyCherry[cell.r][cell.c]) placed++;
            }
            // Цель = число вишен (не всех желе); НЕ перезаписываем если goal уже задан зоной
            let cherries = 0;
            for (let r = 0; r < ROWS; r++) {
                for (let c = 0; c < COLS; c++) {
                    if (jellyCherry[r] && jellyCherry[r][c]) cherries++;
                }
            }
            if (GOAL_HEARTS <= 0 || GOAL_HEARTS === undefined) {
                GOAL_HEARTS = Math.max(1, cherries);
            }
        } else if (targetType !== 'cherry' && OBSTACLE_TARGET_MAP[targetType]) {
            // cherry исключена: при готовом желе (L12–L14) цель уже задана levels.js (19/26/32),
            // а cfg.code == null — ветка считала currentCount=0 и затирала GOAL_HEARTS нулём.
            const cfg = OBSTACLE_TARGET_MAP[targetType];
            let currentCount = 0;
            for (let r = 0; r < ROWS; r++) {
                for (let c = 0; c < COLS; c++) {
                    if (cfg.code != null && levelLayout[r][c] === cfg.code) currentCount++;
                }
            }
            // Кольца: цель = число КОЛЕЦ. Ставим GOAL + пустые «обманки».
            let targetCount;
            if (targetType === 'ring') {
                const ringsWanted = Math.max(1, GOAL_HEARTS);
                targetCount = Math.min(cfg.max, ringsWanted + RING_CASE_EMPTY_EXTRA);
            } else {
                targetCount = Math.min(GOAL_HEARTS, cfg.max);
            }
            while (currentCount < targetCount && playableCells.length > 0) {
                const rndIdx = Math.floor(Math.random() * playableCells.length);
                const cell = playableCells.splice(rndIdx, 1)[0];
                if (targetType === 'apples') {
                    if (cell.r + 1 >= ROWS || cell.c + 1 >= COLS) continue;
                    const ok = [[0,0],[0,1],[1,0],[1,1]].every(([dr, dc]) => {
                        const rr = cell.r + dr, cc = cell.c + dc;
                        return levelLayout[rr] && levelLayout[rr][cc] === 1;
                    });
                    if (!ok) continue;
                    levelLayout[cell.r][cell.c] = 23;
                    [[0,1],[1,0],[1,1]].forEach(([dr, dc]) => {
                        const rr = cell.r + dr, cc = cell.c + dc;
                        levelLayout[rr][cc] = 23;
                        playableCells = playableCells.filter(p => !(p.r === rr && p.c === cc));
                    });
                    currentCount++;
                } else if (cfg.code != null) {
                    levelLayout[cell.r][cell.c] = cfg.code;
                    currentCount++;
                }
            }
            if (targetType === 'apples') {
                // Homescapes: 8 yellow apples per platter
                GOAL_HEARTS = Math.max(APPLES_PER_DISH, currentCount * APPLES_PER_DISH);
            } else if (targetType !== 'ring') {
                GOAL_HEARTS = currentCount;
            }
            if (cfg.code === 2) currentBoxes = currentCount;
        }

        // Масло / керамика / генератор пены — по прогрессу уровня (unlock из ТЗ)
        const lvl = currentLevelId | 0;
        const placeExtra = (code, n, minLvl) => {
            if (lvl < minLvl) return;
            for (let i = 0; i < n && playableCells.length > 0; i++) {
                const rndIdx = Math.floor(Math.random() * playableCells.length);
                const cell = playableCells.splice(rndIdx, 1)[0];
                if (levelLayout[cell.r][cell.c] !== 1) continue;
                levelLayout[cell.r][cell.c] = code;
            }
        };
        if (targetType === 'oil' || (lvl >= 161 && Math.random() < 0.4)) {
            placeExtra(21, targetType === 'oil' ? Math.min(GOAL_HEARTS, 10) : 3 + Math.floor(Math.random() * 3), 161);
            if (targetType === 'oil') {
                // цель = очистить масло (считаем плитки)
                let oilN = 0;
                for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (levelLayout[r][c] === 21) oilN++;
                GOAL_HEARTS = Math.max(3, oilN);
            }
        }
        if (lvl >= 1356 && Math.random() < 0.35) placeExtra(22, 4, 1356);
        // Generator L111+: produce cookies/boosters into free space
        if (lvl >= 111 && (targetType === 'cookie' || targetType === 'donut' || Math.random() < 0.22)) {
            placeExtra(26, 1, 111);
        }
        if (lvl >= 301 && (levelDifficulty === 'hard' || levelDifficulty === 'extreme' || Math.random() < 0.25)) {
            placeExtra(25, 1, 301);
        }
        // Печка на donut-уровнях
        if (targetType === 'donut' && lvl >= 18 && Math.random() < 0.45) {
            placeExtra(27, 1, 18);
        }
        // Телефоны
        if (targetType === 'phone' || (lvl >= 80 && Math.random() < 0.12)) {
            placeExtra(28, targetType === 'phone' ? Math.max(2, GOAL_HEARTS | 0) : 1, 80);
        }
        // Жалюзи (полосы code 29)
        if (targetType === 'blinds' || (lvl >= 401 && Math.random() < 0.2)) {
            placeExtra(29, targetType === 'blinds' ? 5 : 2, 401);
        }

        // ИСПРАВЛЕНО: изредка добавляем "бонусные" препятствия без отдельной цели — они просто
        // разнообразят уровень и дают приятные сюрпризы (не были нигде задействованы раньше).
        if (targetType === "carpet" && currentLevelId < 6) {
            // Рулон ковра (🧻) помогает быстрее раскрыть новые клетки ковра при взрыве крестом
            for (let n = 0; n < 2 && playableCells.length > 0; n++) {
                const rndIdx = Math.floor(Math.random() * playableCells.length);
                const cell = playableCells.splice(rndIdx, 1)[0];
                levelLayout[cell.r][cell.c] = 9; // carpetRoll
            }
        } else if (levelDifficulty === "hard" || levelDifficulty === "extreme" || levelDifficulty === "challenge") {
            // На сложных уровнях изредка добавляем коробку-сюрприз и фиолетовую пену для разнообразия
            if (Math.random() < 0.5 && playableCells.length > 0) {
                const rndIdx = Math.floor(Math.random() * playableCells.length);
                const cell = playableCells.splice(rndIdx, 1)[0];
                levelLayout[cell.r][cell.c] = 11; // surpriseBox
            }
            if (Math.random() < 0.35 && playableCells.length > 0) {
                const rndIdx = Math.floor(Math.random() * playableCells.length);
                const cell = playableCells.splice(rndIdx, 1)[0];
                levelLayout[cell.r][cell.c] = 13; // purpleFoam
            }
        }

        // СИСТЕМА ЗАКРЕПЛЕНИЯ БЕСПЛАТНЫХ БУСТЕРОВ ЗА СЛОЖНЫМИ УРОВНЯМИ
        let boostersToSpawn = []; 

        if (levelDifficulty === "challenge") {
            boostersToSpawn = [6, 6, 3]; // 2 Самолетика и Бомба
            setTimeout(() => pulseToast("🎁 Сюжетное испытание! Дарим 2 Самолетика и Бомбу!"), 900);
        } else if (levelDifficulty === "extreme") {
            boostersToSpawn = [7, 3]; // Радуга и Бомба
            setTimeout(() => pulseToast("🎁 Ультра-сложная чистка! Дарим Радужный шар и Бомбу!"), 900);
        } else if (levelDifficulty === "hard") {
            boostersToSpawn = [3, Math.random() < 0.5 ? 4 : 5]; // Бомба и Ракета
            setTimeout(() => pulseToast("🎁 Опасный бой! Дарим Бомбу и Ракету!"), 900);
        } else {
            if (currentBoxes >= 12) {
                boostersToSpawn = [3, Math.random() < 0.5 ? 4 : 5]; 
                setTimeout(() => pulseToast("🎁 Много коробок! Дарим Бомбу и Ракету для прорыва!"), 900);
            } else if (currentBoxes >= 6) {
                boostersToSpawn = [3]; 
                setTimeout(() => pulseToast("🎁 Сложный завал ящиков! Дарим стартовую Бомбу!"), 900);
            }
        }

        boostersToSpawn.forEach(type => {
            if (playableCells.length > 0) {
                const rndIdx = Math.floor(Math.random() * playableCells.length);
                const cell = playableCells.splice(rndIdx, 1)[0];
                levelLayout[cell.r][cell.c] = type; 
            }
        });

        // ==========================================================
        // ДОБАВЛЕНО: КАЛИБРОВКА ЛЬДА И КОВРОВ ПОД РЕАЛЬНОЕ КОЛИЧЕСТВО НА ПОЛЕ
        // ==========================================================
        if (targetType === "ice") {
            let currentIceCount = 0;
            for (let r = 0; r < ROWS; r++) {
                for (let c = 0; c < COLS; c++) {
                    if (iceGrid[r] && iceGrid[r][c] === 1) {
                        currentIceCount++;
                    }
                }
            }
            // Если на поле по какой-то причине нет льда, нанесем его принудительно
            if (currentIceCount === 0) {
                let neededIce = Math.min(GOAL_HEARTS, 12);
                while (currentIceCount < neededIce && playableCells.length > 0) {
                    const rndIdx = Math.floor(Math.random() * playableCells.length);
                    const cell = playableCells.splice(rndIdx, 1)[0];
                    iceGrid[cell.r][cell.c] = 1;
                    currentIceCount++;
                }
            }
            // Корректируем финальную цель под реальное число ледяных ячеек
            GOAL_HEARTS = currentIceCount;
        }

        if (targetType === "carpet") {
            let playableCount = 0;
            for (let r = 0; r < ROWS; r++) {
                for (let c = 0; c < COLS; c++) {
                    // 1 / бустеры 3–7 — всё playable
                    if (isPlayableCell(r, c)) playableCount++;
                }
            }
            // Цель: застелить ВСЕ playable (прогресс = число клеток с ковром)
            GOAL_HEARTS = playableCount > 0 ? playableCount : GOAL_HEARTS;
        }
    }

    /** Предопределённая раскладка фишек (chipLayout: type|null).
     *  Спец из chipLayout (bomb/plane/rocket/…) ставятся принудительно;
     *  уже стоящий спец не затираем обычным цветом. */
    function applyChipLayout(chipLayout) {
        if (!chipLayout || !chipLayout.length) return;
        for (let r = 0; r < ROWS && r < chipLayout.length; r++) {
            const row = chipLayout[r];
            if (!row) continue;
            for (let c = 0; c < COLS && c < row.length; c++) {
                const type = row[c];
                if (!type || !isPlayableCell(r, c)) continue;
                const cur = grid[r] && grid[r][c];
                const placingSpecial = isSpecial(type);
                // не затираем спец обычным цветом; спец из раскладки — всегда
                if (cur && isSpecial(cur.type) && !placingSpecial) continue;
                forceTileTypeAt(r, c, type);
            }
        }
    }
    function isCampaignBonusSpot(r, c) {
        if (!campaignLevel) return true;
        if (campaignLevel.tutorial && r === 6 && c >= 2 && c <= 5) return false;
        if (campaignLevel.drillCells?.some(([y, x]) => r === y && c === x)) return false;
        if (portals[key(r, c)] || Object.values(portals).includes(key(r, c))) return false;
        return startChipsData?.[r]?.[c] >= 0 && !iceGrid[r]?.[c] && !chainGrid[r]?.[c];
    }

    // Функция спавна дополнительных пре-бустеров, выбранных игроком на старте (плюсуются к базовым)
    function applySelectedPreBoosters() {
        let playableCells = [];
        
        // Свободные клетки: code 1, без желе/жалюзи
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                if (levelLayout[r] && levelLayout[r][c] === 1 &&
                    !isJellyBlocked(r, c) && !isBlindBlocked(r, c) && isCampaignBonusSpot(r, c)) {
                    playableCells.push({r, c});
                }
            }
        }

        // Плюсуем выбранный Радужный шар (код 7)
        // L15: слот «Перчатка» — вместо радуги даём +1 🧤 (активный бустер)
        if (selectedPreBoosters.rainbow) {
            if ((currentLevelId | 0) === 15 && window.GameState && window.GameState.addActiveBooster) {
                window.GameState.addActiveBooster('glove', 1);
                pulseToast('🧤 Перчатка готова!');
            } else if (playableCells.length > 0) {
                const rndIdx = Math.floor(Math.random() * playableCells.length);
                const cell = playableCells.splice(rndIdx, 1)[0];
                levelLayout[cell.r][cell.c] = 7;
            }
        }

        // Плюсуем выбранное Комбо (Бомба + Ракета)
        if (selectedPreBoosters.combo && playableCells.length > 1) {
            const cell1 = playableCells.splice(Math.floor(Math.random() * playableCells.length), 1)[0];
            const cell2 = playableCells.splice(Math.floor(Math.random() * playableCells.length), 1)[0];
            levelLayout[cell1.r][cell1.c] = 3; 
            levelLayout[cell2.r][cell2.c] = Math.random() < 0.5 ? 4 : 5; 
        }
        
        // Двойные самолётики + (L10+) спавн ✈️ на свободной клетке
        doublePlanesActive = selectedPreBoosters.doublePlanes;
        if (selectedPreBoosters.doublePlanes && playableCells.length > 0) {
            // предпочитаем клетку без цепи (верх L10)
            let pool = playableCells.filter(p =>
                !(chainGrid[p.r] && chainGrid[p.r][p.c])
            );
            if (!pool.length) pool = playableCells;
            const idx = Math.floor(Math.random() * pool.length);
            const cell = pool[idx];
            // убрать из playableCells
            const pi = playableCells.findIndex(p => p.r === cell.r && p.c === cell.c);
            if (pi >= 0) playableCells.splice(pi, 1);
            levelLayout[cell.r][cell.c] = 6; // plane
        }
    } // Конец функции applySelectedPreBoosters

    /** Типы бустеров от кота (коды layout) */
    function pickCatGiftBoosterCode(i) {
        const pool = [3, 4, 5, 6, 7]; // bomb, rocketRow, rocketCol, plane, rainbow
        // 1-й чаще ракета/бомба, 3-й может быть радуга
        if (i === 0) return Math.random() < 0.55 ? 3 : (Math.random() < 0.5 ? 4 : 5);
        if (i === 2 && Math.random() < 0.4) return 7;
        return pool[Math.floor(Math.random() * pool.length)];
    }

    function codeToBoosterType(code) {
        if (code === 3) return 'bomb';
        if (code === 4) return 'rocketRow';
        if (code === 5) return 'rocketCol';
        if (code === 6) return 'plane';
        if (code === 7) return 'rainbow';
        return 'bomb';
    }

    /**
     * Подарок кота: записать N бустеров в levelLayout (до buildInitialGrid).
     * Нехватка клеток → catGiftQueue на дозаполнение после усадки.
     */
    function applyCatGiftBoosters() {
        catGiftQueue = [];
        catGiftPendingCount = 0;
        if (!window.GameState || !window.GameState.isCatGiftActive || !window.GameState.isCatGiftActive()) {
            return 0;
        }
        const n = window.GameState.getCatGiftBonusCount ? window.GameState.getCatGiftBonusCount() : 0;
        if (n <= 0) return 0;
        catGiftPendingCount = n;

        const free = [];
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                // только «чистые» playable-1, без желе/жалюзи и без code 29
                if (!levelLayout[r] || levelLayout[r][c] !== 1) continue;
                if (isJellyBlocked(r, c) || isBlindBlocked(r, c) || !isCampaignBonusSpot(r, c)) continue;
                free.push({ r, c });
            }
        }
        let placed = 0;
        for (let i = 0; i < n; i++) {
            const code = pickCatGiftBoosterCode(i);
            if (free.length > 0) {
                const idx = Math.floor(Math.random() * free.length);
                const cell = free.splice(idx, 1)[0];
                levelLayout[cell.r][cell.c] = code;
                placed++;
            } else {
                catGiftQueue.push(codeToBoosterType(code));
            }
        }
        return placed;
    }

    /** Досыпать бустеры кота, когда появились свободные клетки */
    function drainCatGiftQueue() {
        if (!catGiftQueue.length || !grid.length) return false;
        let any = false;
        const still = [];
        catGiftQueue.forEach(type => {
            // найти пустую playable без желе/жалюзи/блокера
            const candidates = [];
            for (let r = 0; r < ROWS; r++) {
                for (let c = 0; c < COLS; c++) {
                    if (!isPlayableCell(r, c) || isCellBlockedForChip(r, c)) continue;
                    if (grid[r][c] !== null) continue;
                    candidates.push({ r, c });
                }
            }
            if (!candidates.length) {
                still.push(type);
                return;
            }
            const cell = candidates[Math.floor(Math.random() * candidates.length)];
            grid[cell.r][cell.c] = createTile(cell.r, cell.c, type, cell.r);
            if (grid[cell.r][cell.c].el) {
                grid[cell.r][cell.c].el.classList.add('cat-gift-spawn');
                setTimeout(() => {
                    const t = grid[cell.r] && grid[cell.r][cell.c];
                    if (t && t.el) t.el.classList.remove('cat-gift-spawn');
                }, 600);
            }
            any = true;
        });
        catGiftQueue = still;
        return any;
    }
    // ----------------------------------------------------------------------
    // РАЗДЕЛ 10: ЛОГИКА 5 АКТИВНЫХ ИНСТРУМЕНТОВ БРАКОНЬЕРА
    // ----------------------------------------------------------------------
    const ACTIVE_BOOSTER_COSTS = { hammer: 150, glove: 200, broom: 300, weight: 300, fan: 100 };
    let gloveSelectedTile = null;

    function refreshActiveBoostersHUD() {
        if (!window.GameState) return;
        const bTypes = ['hammer', 'glove', 'broom', 'weight', 'fan'];
        bTypes.forEach(type => {
            const elCount = document.getElementById(`count${type.charAt(0).toUpperCase() + type.slice(1)}`);
            if (elCount) {
                elCount.textContent = window.GameState.getActiveBoosterCount(type);
            }
        });
    }

    function toggleActiveBooster(type) {
        if (busy) return;

        // L27: туториал перчатки — только она, пока не сделали обучающий обмен
        if (tutorialState && tutorialState.level === 27 && !tutorialState.completed) {
            if (tutorialState.phase === 'l27_pick_glove' && type !== 'glove') {
                pulseToast('Выбери Перчатку 🖐');
                return;
            }
            if (tutorialState.phase === 'l27_glove_swap' && type !== 'glove') {
                pulseToast('Поменяй подсвеченные фишки 🖐');
                return;
            }
            if (tutorialState.phase === 'l27_glove_swap' && activeBooster === 'glove') {
                pulseToast('Поменяй подсвеченные фишки 🖐');
                return;
            }
        }

        // L9/L15 туториал: только молот, и только пока фаза pick
        if (tutorialState && (tutorialState.level === 9 || tutorialState.level === 15)) {
            if (tutorialState.phase === 'l9_pick_hammer') {
                if (type !== 'hammer') {
                    pulseToast('Выбери Молот 🔨');
                    return;
                }
            } else if (tutorialState.phase === 'l9_hammer_hit') {
                if (type !== 'hammer' && type !== activeBooster) {
                    pulseToast('Ударь Молотом по подсвеченной клетке 🔨');
                    return;
                }
            } else if (isTutorialLocked() && tutorialState.phase !== 'l9_hammer_hit') {
                return;
            }
        }

        // Короткая анимация "нажатия" на круглую кнопку инструмента
        const tappedBtn = document.getElementById(`btn${type.charAt(0).toUpperCase()}${type.slice(1)}`);
        if (tappedBtn) {
            tappedBtn.classList.remove('tapped');
            void tappedBtn.offsetWidth; // рестарт анимации при повторном клике
            tappedBtn.classList.add('tapped');
            setTimeout(() => tappedBtn.classList.remove('tapped'), 260);
        }
        
        if (type === 'fan') {
            if (tutorialState && (tutorialState.level === 9 || tutorialState.level === 15) && isTutorialLocked()) {
                pulseToast('Сейчас только Молот 🔨');
                return;
            }
            if (window.GameState && window.GameState.useOrBuyActiveBooster('fan', ACTIVE_BOOSTER_COSTS.fan)) {
                shuffleBoard();
                refreshActiveBoostersHUD();
            } else {
                pulseToast("Недостаточно серебра!");
            }
            return;
        }

        if (activeBooster === type) {
            // в туториале L9 нельзя снять молот, пока не ударил
            if (tutorialState && tutorialState.phase === 'l9_hammer_hit' && type === 'hammer') {
                pulseToast('Теперь ударь по клетке с цепью 🔗');
                return;
            }
            activeBooster = null;
            gloveSelectedTile = null;
            setBoosterUI(null);
            return;
        }

        activeBooster = type;
        setBoosterUI(type);

        if (tutorialState && tutorialState.phase === 'l9_pick_hammer' && type === 'hammer') {
            tutorialState.phase = 'l9_hammer_hit';
            tutorialState.freeHammer = true;
            showTutorialUI('l9_hammer_hit');
            pulseToast('🔨 Бесплатно! Выбери закованную клетку');
            return;
        }

        if (tutorialState && tutorialState.phase === 'l27_pick_glove' && type === 'glove') {
            tutorialState.phase = 'l27_glove_swap';
            tutorialState.freeGlove = true;
            showTutorialUI('l27_glove_swap');
            pulseToast('🖐 Бесплатно! Поменяй подсвеченные фишки');
            return;
        }

        pulseToast(`Активирован инструмент. Выберите цель!`);
    }

    function setBoosterUI(type) {
        ['Hammer', 'Glove', 'Broom', 'Weight', 'Fan'].forEach(t => {
            const btn = document.getElementById(`btn${t}`);
            if (btn) btn.classList.toggle('active', type === t.toLowerCase());
        });
        if (boardEl) {
            if (type) boardEl.classList.add('aiming');
            else boardEl.classList.remove('aiming');
        }
    }

    function executeBoosterAction(tile) {
        const type = activeBooster;
        const cost = ACTIVE_BOOSTER_COSTS[type];

        if (type === 'glove') {
            if (!gloveSelectedTile) {
                gloveSelectedTile = tile;
                tile.el.classList.add('selected');
                pulseToast("Теперь выберите соседнюю фишку для обмена!");
                return;
            } else {
                const adjacent = Math.abs(gloveSelectedTile.row - tile.row) + Math.abs(gloveSelectedTile.col - tile.col) === 1
                    && !wallBetween(gloveSelectedTile.row, gloveSelectedTile.col, tile.row, tile.col);
                gloveSelectedTile.el.classList.remove('selected');
                
                // L27: обучающий обмен — только подсвеченная пара и бесплатно
                const tutGlove = !!(tutorialState && tutorialState.level === 27 &&
                    tutorialState.freeGlove && tutorialState.phase === 'l27_glove_swap');
                if (tutGlove) {
                    const gp = tutorialState.glovePair || {};
                    const a = gloveSelectedTile;
                    const okPair = (a.row === gp.r1 && a.col === gp.c1 && tile.row === gp.r2 && tile.col === gp.c2) ||
                        (a.row === gp.r2 && a.col === gp.c2 && tile.row === gp.r1 && tile.col === gp.c1);
                    if (!okPair) {
                        gloveSelectedTile = null;
                        pulseToast('Поменяй подсвеченные фишки 🖐');
                        return;
                    }
                }

                if (adjacent && isPlayerMovable(gloveSelectedTile) && isPlayerMovable(tile) &&
                    (tutGlove || (window.GameState && window.GameState.useOrBuyActiveBooster('glove', cost)))) {
                    // Перчатка: свободный своп (без списания хода), но С разбором матчей через очередь
                    const a = gloveSelectedTile, b = tile;
                    activeBooster = null;
                    gloveSelectedTile = null;
                    setBoosterUI(null);
                    refreshActiveBoostersHUD();
                    if (tutGlove && tutorialState) {
                        tutorialState.firstMoveDone = true;
                        tutorialState.freeGlove = false;
                        const tutHand = document.getElementById('m3TutHand');
                        if (tutHand) tutHand.classList.add('hidden');
                        pulseToast('🖐 Бесплатный обмен! (ход не тратится)');
                    }

                    busy = true;
                    // Как performSwap: только setTilePos, без purge mid-pass
                    // (moveTileTo→purgeDomAt убивает DOM второй фишки)
                    setBoardTileAnim(true);
                    swapInGrid(a, b);
                    if (a.el) setTilePos(a.el, a.row, a.col);
                    if (b.el) setTilePos(b.el, b.row, b.col);

                    setTimeout(() => {
                        const result = analyzeMatches();
                        const hasMatch = result.bombs.length || result.rockets.length ||
                            result.rainbows.length || result.squares.length || result.normalCells.size;
                        if (hasMatch) {
                            // Не тратим ход — только разбор
                            applyResolutionFull(result);
                        } else {
                            busy = false;
                            ignoreClicksUntil = Math.max(ignoreClicksUntil, Date.now() + 200);
                            setBoardTileAnim(true);
                            resetHintTimer();
                            if (!findValidSwapMove()) reshuffleBoard();
                            else checkEndConditions();
                        }
                    }, SWAP_MS);
                } else {
                    gloveSelectedTile = null;
                    pulseToast("Обмен отменен!");
                }
            }
            return;
        }

        // L9: бесплатный молот — только по указанной клетке
        if (tutorialState && tutorialState.phase === 'l9_hammer_hit' && type === 'hammer') {
            const th = tutorialState.hammerTarget;
            if (!th || tile.row !== th.r || tile.col !== th.c) {
                pulseToast('Ударь по подсвеченной клетке 🔗');
                return;
            }
        }

        const freeHammer = !!(tutorialState && tutorialState.freeHammer && type === 'hammer' &&
            tutorialState.phase === 'l9_hammer_hit');
        const paid = freeHammer || (window.GameState && window.GameState.useOrBuyActiveBooster(type, cost));

        if (paid) {
            activeBooster = null;
            setBoosterUI(null);
            busy = true;
            let cells = new Set();
            let forceCarp = false;

            if (type === 'hammer') {
                cells.add(key(tile.row, tile.col));
                // молот на газоне / рядом — разносит газон (L9)
                forceCarp = !!(carpetGrid[tile.row] && carpetGrid[tile.row][tile.col]);
                if (!forceCarp) {
                    [[tile.row - 1, tile.col], [tile.row + 1, tile.col],
                     [tile.row, tile.col - 1], [tile.row, tile.col + 1]].forEach(([rr, cc]) => {
                        if (carpetGrid[rr] && carpetGrid[rr][cc]) forceCarp = true;
                    });
                }
                pulseToast(freeHammer ? "🔨 Бесплатный удар! (ход не тратится)" : "🔨 Нанесен точечный удар!");
                if (freeHammer && tutorialState) {
                    tutorialState.firstMoveDone = true;
                    tutorialState.freeHammer = false;
                    const hand = document.getElementById('m3TutHand');
                    if (hand) hand.classList.add('hidden');
                }
            } else if (type === 'broom') {
                for (let c = 0; c < COLS; c++) cells.add(key(tile.row, c));
                pulseToast("🧹 Горизонтальный ряд сметен!");
            } else if (type === 'weight') {
                for (let r = 0; r < ROWS; r++) cells.add(key(r, tile.col));
                pulseToast("🥌 Вертикальный ряд раздавлен!");
            }

            // Инструменты не списывают ход (как glove) — только clear
            clearAndContinue(cells, [], null, null, false, forceCarp, true);
            refreshActiveBoostersHUD();
            clearHammerFreeUI();
        } else {
            pulseToast("Недостаточно серебра!");
            activeBooster = null;
            setBoosterUI(null);
        }
    }

    function clearHammerFreeUI() {
        const btn = document.getElementById('btnHammer');
        if (btn) {
            btn.classList.remove('tut-hammer-free', 'tut-hammer-glow');
            const tag = btn.querySelector('.b-free-tag');
            if (tag) tag.remove();
        }
        const panel = document.getElementById('m3BoosterPanel');
        if (panel) panel.classList.remove('tut-hammer-only');
    }

    function markHammerFreeUI() {
        const btn = document.getElementById('btnHammer');
        if (!btn) return;
        btn.classList.add('tut-hammer-free', 'tut-hammer-glow');
        if (!btn.querySelector('.b-free-tag')) {
            const tag = document.createElement('span');
            tag.className = 'b-free-tag';
            tag.textContent = 'FREE';
            btn.appendChild(tag);
        }
        const count = document.getElementById('countHammer');
        if (count) count.textContent = '∞';
        const cost = btn.querySelector('.cost');
        if (cost) cost.textContent = 'Free';
    }

    function clearGloveFreeUI() {
        const btn = document.getElementById('btnGlove');
        if (btn) {
            btn.classList.remove('tut-glove-free', 'tut-glove-glow');
            const tag = btn.querySelector('.b-free-tag');
            if (tag) tag.remove();
        }
        const panel = document.getElementById('m3BoosterPanel');
        if (panel) panel.classList.remove('tut-glove-only');
    }

    function markGloveFreeUI() {
        const btn = document.getElementById('btnGlove');
        if (!btn) return;
        btn.classList.add('tut-glove-free', 'tut-glove-glow');
        if (!btn.querySelector('.b-free-tag')) {
            const tag = document.createElement('span');
            tag.className = 'b-free-tag';
            tag.textContent = 'FREE';
            btn.appendChild(tag);
        }
        const count = document.getElementById('countGlove');
        if (count) count.textContent = '∞';
        const cost = btn.querySelector('.cost');
        if (cost) cost.textContent = 'Free';
    }

    if (btnHammer) btnHammer.addEventListener('click', () => toggleActiveBooster('hammer'));
    if (btnGlove) btnGlove.addEventListener('click', () => toggleActiveBooster('glove'));
    if (btnBroom) btnBroom.addEventListener('click', () => toggleActiveBooster('broom'));
    if (btnWeight) btnWeight.addEventListener('click', () => toggleActiveBooster('weight'));
    if (btnFan) btnFan.addEventListener('click', () => toggleActiveBooster('fan'));

    // ----------------------------------------------------------------------
    // РАЗДЕЛ 11: КЛИКИ И СВАЙПЫ (УПРАВЛЕНИЕ)
    // ----------------------------------------------------------------------
    /** Бомба — двойное касание (Homescapes); остальное — одиночный тап */
    let bombTapPending = null; // { id, t }
    const BOMB_DOUBLE_TAP_MS = 420;

    function onTileClick(e){
        if (busy || chainActive || pendingWork > 0) return;
        if (Date.now() < ignoreClicksUntil) return;

        const tile = findTileById(e.currentTarget.dataset.id);
        if (!tile) return;
        // Фишка могла «умереть» в grid, но DOM ещё жив
        if (grid[tile.row] && grid[tile.row][tile.col] !== tile) return;

        resetHintTimer();

        // L6: касание фишки → сразу убрать затемнение
        if (tutorialState && tutorialState.level === 6 && /^l6_/.test(tutorialState.phase || '')) {
            unDimTutorialField();
        }

        // L5: инфо о ходах — только читаем
        if (tutorialState && tutorialState.phase === 'l5_moves_info') {
            pulseToast('Сначала прочитай подсказку 👆');
            return;
        }

        // L9: молот
        if (tutorialState && tutorialState.phase === 'l9_pick_hammer') {
            pulseToast('Сначала нажми Молот 🔨 (FREE)');
            return;
        }
        if (tutorialState && tutorialState.phase === 'l9_hammer_hit') {
            if (activeBooster !== 'hammer') {
                pulseToast('Активируй Молот 🔨 и ударь по клетке');
                return;
            }
            // executeBoosterAction ниже проверит цель
        }

        // Туториал L1–L5: нельзя бустеры / тап по «левым» фишкам без пары
        if (isTutorialForcedSwapPhase() && tutorialState.forced) {
            if (activeBooster) {
                pulseToast('Сначала сделай ход из подсказки');
                activeBooster = null;
                setBoosterUI(null);
                return;
            }
            const f = tutorialState.forced;
            const isForcedCell =
                (tile.row === f.r1 && tile.col === f.c1) ||
                (tile.row === f.r2 && tile.col === f.c2);
            if (!isForcedCell) {
                pulseToast('Сделай ход, как показывает рука 👆');
                return;
            }
            // Тап по нужной клетке (не только свайп) — сразу светлим поле
            unDimTutorialField();
        }

        // L2–L6: только double-tap по целевому бустеру
        if (tutorialState && (
            tutorialState.phase === 'l2_doubletap' ||
            tutorialState.phase === 'l3_doubletap' ||
            tutorialState.phase === 'l4_doubletap' ||
            tutorialState.phase === 'l6_bomb_dt'
        )) {
            if (activeBooster) {
                activeBooster = null;
                setBoosterUI(null);
            }
            const phase = tutorialState.phase;
            const isRocket = tile.type === 'rocketRow' || tile.type === 'rocketCol';
            const isBomb = tile.type === 'bomb';
            const isPlane = tile.type === 'plane';
            let typeOk = false;
            let idOk = true;
            let tipMsg = 'Дважды нажми 👆';
            let againMsg = 'Ещё раз!';
            if (phase === 'l2_doubletap') {
                typeOk = isRocket;
                idOk = tutorialState.rocketId == null || tile.id === tutorialState.rocketId;
                tipMsg = 'Дважды нажми на ракету 🚀';
                againMsg = '🚀 Ещё раз — запуск!';
            } else if (phase === 'l3_doubletap' || phase === 'l6_bomb_dt') {
                typeOk = isBomb;
                idOk = tutorialState.bombId == null || tile.id === tutorialState.bombId;
                tipMsg = 'Дважды нажми на бомбу 💣';
                againMsg = '💣 Ещё раз — взрыв!';
            } else {
                typeOk = isPlane;
                idOk = tutorialState.planeId == null || tile.id === tutorialState.planeId;
                tipMsg = 'Дважды нажми на самолётик ✈️';
                againMsg = '✈️ Ещё раз — взлёт!';
            }
            const ok = typeOk && !tile.chained && !tile.webbed && idOk;
            if (!ok) {
                pulseToast(tipMsg);
                return;
            }
            const now = Date.now();
            if (bombTapPending && bombTapPending.id === tile.id && (now - bombTapPending.t) < BOMB_DOUBLE_TAP_MS) {
                bombTapPending = null;
                if (selected) { selected.el.classList.remove('selected'); selected = null; }
                tutorialState.firstMoveDone = true;
                // L3: после дабл-тапа снимаем все слои затемнения — виден взрыв бомбы;
                // следующий шаг (l3_speech_free) включит их сам.
                unDimTutorialField();
                activateStandalone(tile);
                return;
            }
            bombTapPending = { id: tile.id, t: now };
            // как только нажали на бустер — все слои затемнения сразу пропадают, видно поле
            unDimTutorialField();
            if (selected && selected !== tile) selected.el.classList.remove('selected');
            selected = tile;
            tile.el.classList.add('selected');
            pulseToast(againMsg);
            return;
        }

        if (activeBooster) {
            executeBoosterAction(tile);
            return;
        }

        if (!isPlayerMovable(tile) && !(isSpecial(tile.type) && !tile.chained && !tile.webbed)) {
            // спец можно активировать даже если «не movable»? isPlayerMovable blocks frozen specials
            if (!(isSpecial(tile.type) && !tile.chained && !tile.webbed && !tile.frozen)) return;
        }

        // Бомба: double-tap (кроме фазы l3_launch — там бомбу нужно СВАПНУТЬ с соседом,
        // дабл-тап активацию блокируем, иначе обучение свапу можно «проскочить» тыком)
        if (tile.type === 'bomb' && !tile.chained && !tile.webbed) {
            const now = Date.now();
            const inLaunchTut = !!(tutorialState && tutorialState.phase === 'l3_launch');
            // как только нажали на бомбу — все слои затемнения сразу пропадают
            unDimTutorialField();
            if (!inLaunchTut && bombTapPending && bombTapPending.id === tile.id && (now - bombTapPending.t) < BOMB_DOUBLE_TAP_MS) {
                bombTapPending = null;
                if (selected) { selected.el.classList.remove('selected'); selected = null; }
                activateStandalone(tile);
                return;
            }
            bombTapPending = { id: tile.id, t: now };
            if (selected && selected !== tile) selected.el.classList.remove('selected');
            selected = tile;
            tile.el.classList.add('selected');
            pulseToast(inLaunchTut ? 'Поменяй её с соседней фишкой 👆' : '💣 Ещё раз — взрыв!');
            return;
        }

        // Ракета / самолёт: двойной тап активирует (как бомба)
        // (но НЕ в туториальных фазах forced-свапа — там ждём свап бустера с соседом)
        if ((tile.type === 'rocketRow' || tile.type === 'rocketCol' || tile.type === 'plane') &&
            !tile.chained && !tile.webbed && !isTutorialForcedSwapPhase()) {
            const now = Date.now();
            if (bombTapPending && bombTapPending.id === tile.id && (now - bombTapPending.t) < BOMB_DOUBLE_TAP_MS) {
                bombTapPending = null;
                if (selected) { selected.el.classList.remove('selected'); selected = null; }
                activateStandalone(tile);
                return;
            }
            // Первый тап — запоминаем (как бомба), выбираем + подсказка
            bombTapPending = { id: tile.id, t: now };
            if (selected && selected !== tile) selected.el.classList.remove('selected');
            selected = tile;
            tile.el.classList.add('selected');
            const label = tile.type === 'plane' ? '✈️ Ещё раз — взлёт!' : '🚀 Ещё раз — запуск!';
            pulseToast(label);
            return;
        }

        if (selected === null) {
            // В туториальных фазах forced-свапа одиночный клик по бустеру НЕ активирует его —
            // только выбирает, чтобы затем свапнуть с соседом
            if (isSpecial(tile.type) && !(isTutorialForcedSwapPhase() && tutorialState.forced)) { activateStandalone(tile); return; }
            selected = tile;
            tile.el.classList.add('selected');
            return;
        }
        if (selected === tile) {
            selected = null;
            tile.el.classList.remove('selected');
            return;
        }
        // selected мог исчезнуть с поля
        if (!grid[selected.row] || grid[selected.row][selected.col] !== selected) {
            selected = null;
            if (isSpecial(tile.type) && !(isTutorialForcedSwapPhase() && tutorialState.forced)) { activateStandalone(tile); return; }
            selected = tile;
            tile.el.classList.add('selected');
            return;
        }

        const adjacent = Math.abs(selected.row - tile.row) + Math.abs(selected.col - tile.col) === 1;
        selected.el.classList.remove('selected');
        if (!adjacent) {
            if (isSpecial(tile.type) && !(isTutorialForcedSwapPhase() && tutorialState.forced)) { selected = null; activateStandalone(tile); return; }
            selected = tile;
            tile.el.classList.add('selected');
            return;
        }
        // Walls: нельзя свапнуть через стену (матчи через стены — ок)
        if (wallBetween(selected.row, selected.col, tile.row, tile.col)) {
            pulseToast('🧱 Стена мешает обмену');
            selected = null;
            return;
        }
        if (!isPlayerMovable(selected) || !isPlayerMovable(tile)) {
            selected = null;
            return;
        }
        const a = selected, b = tile;
        selected = null;
        performSwap(a, b);
    }

    function swapInGrid(a,b){
        const ar=a.row, ac=a.col, br=b.row, bc=b.col;
        grid[ar][ac]=b; grid[br][bc]=a;
        a.row=br; a.col=bc;
        b.row=ar; b.col=ac;
    }

    function performSwap(a,b){
        if (!a || !b || busy) return;
        cascadeStepsThisMove = 0;
        // Защита: обе фишки ещё на своих клетках
        if (grid[a.row]?.[a.col] !== a || grid[b.row]?.[b.col] !== b) return;
        if (!isPlayerMovable(a) || !isPlayerMovable(b)) return;

        // Туториал L1/L2: только указанный свайп
        if (isTutorialForcedSwapPhase()) {
            if (!isForcedTutorialSwap(a, b)) {
                pulseToast('Сделай ход, как показывает рука 👆');
                // вернуть selection
                if (a.el) a.el.classList.remove('selected');
                if (b.el) b.el.classList.remove('selected');
                selected = null;
                return;
            }
            console.log('[tf] forced swap accepted: phase=', tutorialState && tutorialState.phase);
            tutorialState.firstMoveDone = true;
            // Любой forced-свайп (L1+) — сразу снимаем ВСЕ слои затемнения
            // (tut-dim + mask + spotlight + руку). На iOS mask раньше оставалась.
            invalidateTutSpotlightSchedule();
            setTutorialDimmingBody(false); // сразу яркие фишки (opt-in снят)
            unDimTutorialField();
            // L1: после обучающего хода dim больше не включаем
            hardHideTutorialDimLayers(tutorialState && tutorialState.level === 1);
            document.querySelectorAll('.tile.tut-highlight').forEach(el => el.classList.remove('tut-highlight'));
            if (tutorialState && tutorialState.phase === 'force_swap') {
                // L1: прячем весь tutorial root до speech2 (после resolve каскада)
                const root = document.getElementById('m3Tutorial');
                if (root) {
                    root.classList.add('hidden');
                    root.classList.add('tut-bright');
                    root.setAttribute('aria-hidden', 'true');
                }
                syncBoosterPanelForLevel();
            }
        }

        hazardDamagedThisTurn = false; // новый ход — hazards могут снова расти
        levelMovesMade++;
        busy = true;
        ignoreClicksUntil = Date.now() + SWAP_MS + 100;
        // EaseInOut свап
        setBoardMoveMode('board-mode-swap');
        setBoardTileAnim(true);
        // Swap elevation: поднять обе фишки визуально
        if (a.el) a.el.classList.add('swapping');
        if (b.el) b.el.classList.add('swapping');
        const fromAR = a.row, fromAC = a.col, fromBR = b.row, fromBC = b.col;
        setTilePos(a.el, fromAR, fromAC);
        setTilePos(b.el, fromBR, fromBC);
        swapInGrid(a, b);
        // a — перетащенная/первая: бустер на её НОВОЙ клетке (куда положили)
        lastSwapFocus = {
            primary: [a.row, a.col],
            secondary: [b.row, b.col]
        };
        requestAnimationFrame(() => {
            if (!a._dead && a.el) setTilePos(a.el, a.row, a.col);
            if (!b._dead && b.el) setTilePos(b.el, b.row, b.col);
        });
        
        setTimeout(()=>{
            // Снять swap elevation с обеих фишек
            if (a.el) a.el.classList.remove('swapping');
            if (b.el) b.el.classList.remove('swapping');
            // Если фишки уже уничтожены параллельной цепочкой — выходим
            if (!a.el || !b.el || grid[a.row]?.[a.col] !== a || grid[b.row]?.[b.col] !== b) {
                lastSwapFocus = null;
                busy = false;
                ignoreClicksUntil = Math.max(ignoreClicksUntil, Date.now() + 200);
                setBoardMoveMode(null);
                setBoardTileAnim(true);
                return;
            }

            const aSpecial = isSpecial(a.type), bSpecial = isSpecial(b.type);
if(aSpecial && bSpecial){
            if (campaignLevel) campaignBoostersMade.combos++;
            lastSwapFocus = null; // комбо бустеров — не создаём матч-бустер
            spendPlayerMove();
            animateBoosterMerge(a, b);
            setTimeout(() => {
            const kinds = [a.type, b.type];
            const isRocketType = t => t === 'rocketRow' || t === 'rocketCol';

            // 2× радуга → все фишки + 1 препятствие
            if (a.type === 'rainbow' && b.type === 'rainbow') {
                comboDoubleRainbow(a, b);
                return;
            }

            // Радуга + бустер → самый частый цвет становится этим бустером
            if (kinds.includes('rainbow')) {
                const rainbowTile = a.type === 'rainbow' ? a : b;
                const boosterTile = a.type === 'rainbow' ? b : a;
                const boosterType = boosterTile.type;

                const targetColor = mostCommonColor();
                const transformCells = [];
                for (let r = 0; r < ROWS; r++) {
                    for (let c = 0; c < COLS; c++) {
                        if (grid[r][c] && grid[r][c].type === targetColor) {
                            transformCells.push({r, c});
                        }
                    }
                }

                const label = boosterType === 'bomb' ? '💣' :
                    boosterType.includes('rocket') ? '🚀' :
                    boosterType === 'plane' ? '✈️' : '✨';
                pulseToast(`🌈→${label} Частый цвет → бустеры!`);
                animateRainbowTentacles(rainbowTile.row, rainbowTile.col, transformCells, targetColor, rainbowTile);

                setTimeout(() => {
                    const clearSet = new Set([key(rainbowTile.row, rainbowTile.col), key(boosterTile.row, boosterTile.col)]);
                    const specialSpawns = transformCells.map(cell => ({
                        at: [cell.r, cell.c],
                        type: boosterType
                    }));

                    // Радуга и партнёр-бустер уходят; новые бустеры на поле
                    // активируем с полной анимацией (не silent mass-clear).
                    // ✈️: один координированный залп (startPlanesAtOrigins) —
                    //    иначе N× fireBoosterFromHit → N крестов + N shake +
                    //    параллельные clearAndContinue → поле «колошматит» и коробит.
                    rainbowTile._firing = true;
                    boosterTile._firing = true;
                    clearAndContinue(clearSet, specialSpawns, null, () => {
                        const planeOrigins = [];
                        const otherSpecials = [];
                        for (let r = 0; r < ROWS; r++) {
                            for (let c = 0; c < COLS; c++) {
                                const t = grid[r][c];
                                if (!t || t._dead || !isSpecial(t.type) || t._firing || t._activating) continue;
                                if (t.type === 'plane') {
                                    planeOrigins.push({ r, c, tile: t });
                                } else {
                                    otherSpecials.push(t);
                                }
                            }
                        }
                        if (!planeOrigins.length && !otherSpecials.length) {
                            pumpChainQueue();
                            return;
                        }
                        if (planeOrigins.length) {
                            planeOrigins.forEach(p => {
                                if (p.tile) {
                                    p.tile._firing = true;
                                    p.tile._activating = true;
                                    hideBoosterTileVisual(p.tile);
                                }
                            });
                            startPlanesAtOrigins(
                                planeOrigins.map(p => ({ r: p.r, c: p.c })),
                                doublePlanesActive ? 2 : 1
                            );
                        }
                        otherSpecials.forEach((t, i) => {
                            pendingWork++;
                            setTimeout(() => {
                                fireBoosterFromHit(t, () => {
                                    pendingWork = Math.max(0, pendingWork - 1);
                                    pumpChainQueue();
                                });
                            }, 60 + i * 55);
                        });
                    }, false, false, true);
                }, RAINBOW_FX_MS + 40);
                return;
            }

            // Самолёт + ракета/бомба: цель, затем бустер
            if (kinds.includes('plane') && (kinds.includes('bomb') || isRocketType(a.type) || isRocketType(b.type))) {
                const planeTile = a.type === 'plane' ? a : b;
                const boosterTile = a.type === 'plane' ? b : a;
                comboPlaneWithBooster(planeTile, boosterTile);
                return;
            }

            // Бомба + ракета: 3×3 полосы + визуальный залп
            // Архитектура: анимация → callback → clearAndContinue (без setTimeout)
            if ((a.type === 'bomb' && isRocketType(b.type)) || (b.type === 'bomb' && isRocketType(a.type))) {
                const bombTile = a.type === 'bomb' ? a : b;
                const rocketTile = a.type === 'bomb' ? b : a;
                a._firing = true; a._activating = true;
                b._firing = true; b._activating = true;
                try { hideBoosterTileVisual(a); } catch (e) {}
                try { hideBoosterTileVisual(b); } catch (e) {}
                const cx = bombTile.row, cy = bombTile.col;
                const cells = comboFootprint(a, b);
                const forceCarp = !!(
                    (carpetGrid[bombTile.row] && carpetGrid[bombTile.row][bombTile.col]) ||
                    (carpetGrid[rocketTile.row] && carpetGrid[rocketTile.row][rocketTile.col])
                );
                animateBombRocketCombo(cx, cy, forceCarp, (rocketCells) => {
                    // Источник истины — полный footprint 3 ряда + 3 столбца.
                    // cellsCollector с траекторий только дополняет (не сужает):
                    // иначе пропуски кадров / cookie-stop давали дырявый клир →
                    // «хромое» комбо и хаотичный leftover-каскад.
                    const destroySet = new Set(cells || []);
                    if (rocketCells) rocketCells.forEach(k => destroySet.add(k));
                    if (destroySet.size > 0) {
                        clearAndContinue(destroySet, [], null, null, false, forceCarp, true);
                    } else {
                        pumpChainQueue();
                    }
                });
                return;
            }

            // 2 ракеты: крест — один залп (4 луча), без двойного pop-лага
            if (isRocketType(a.type) && isRocketType(b.type)) {
                a._firing = true; a._activating = true;
                b._firing = true; b._activating = true;
                try { hideBoosterTileVisual(a); } catch (e) {}
                try { hideBoosterTileVisual(b); } catch (e) {}
                const cells = comboFootprint(a, b);
                const forceCarp = !!(
                    (carpetGrid[a.row] && carpetGrid[a.row][a.col]) ||
                    (carpetGrid[b.row] && carpetGrid[b.row][b.col])
                );
                const cr = Math.round((a.row + b.row) / 2);
                const cc = Math.round((a.col + b.col) / 2);
                launchRocketBarrage([
                    { row: cr, col: cc, angle: 0, img: 'rocketRow.webp' },
                    { row: cr, col: cc, angle: 180, img: 'rocketRow.webp' },
                    { row: cr, col: cc, angle: 90, img: 'rocketCol.webp' },
                    { row: cr, col: cc, angle: -90, img: 'rocketCol.webp' }
                ], {
                    paintCarpet: false,
                    originR: cr,
                    originC: cc,
                    flightMs: ROCKET_COMBO_PHASE_MS,
                    popTiles: false
                });
                setTimeout(() => {
                    if (cells && cells.size > 0) {
                        clearAndContinue(cells, [], null, null, false, forceCarp, true);
                    } else {
                        pumpChainQueue();
                    }
                }, ROCKET_COMBO_FX_MS);
                return;
            }

            const cells = comboFootprint(a, b);
            if (cells && cells.size > 0) {
                a._firing = true; a._activating = true;
                b._firing = true; b._activating = true;
                try { hideBoosterTileVisual(a); } catch (e) {}
                try { hideBoosterTileVisual(b); } catch (e) {}
                clearAndContinue(cells, [], null, null, false, false, true);
            }
            // cells === null уже обработан (plane combo async); size 0 — 2 plane уже в очереди
            }, MERGE_ANIM_MS);
            return;
            }
            if(aSpecial || bSpecial){
                lastSwapFocus = null; // активация бустера, не спавн из матча
                const special = aSpecial ? a : b;
                const partner = aSpecial ? b : a;
                spendPlayerMove();
                special._firing = true;
                special._activating = true;
                if (special.type !== 'rainbow') hideBoosterTileVisual(special);
                let cells;
                if(special.type === 'rainbow'){
                    const targets = [];
                    for (let r = 0; r < ROWS; r++) {
                        for (let c = 0; c < COLS; c++) {
                            if (grid[r][c] && grid[r][c].type === partner.type) {
                                targets.push({ r, c });
                            }
                        }
                    }
                    animateRainbowTentacles(special.row, special.col, targets, partner.type, special);
                    cells = cellsOfColor(partner.type);
                    cells.add(key(special.row, special.col));
                    // партнёр-цвет тоже уходит вместе с радугой
                    cells.add(key(partner.row, partner.col));
                    // TЗ L7: радуга на/с газоном → весь цвет застилается газоном
                    const forceCarp = !!(
                        (carpetGrid[special.row] && carpetGrid[special.row][special.col]) ||
                        (carpetGrid[partner.row] && carpetGrid[partner.row][partner.col])
                    );
                    setTimeout(() => {
                        clearAndContinue(cells, [], null, null, false, forceCarp, true);
                    }, RAINBOW_FX_MS + 40);
                } else if (special.type === 'plane') {
                    // Самолёт + обычная: взлётный крест + партнёр, цели бронируем до refill
                    startPlaneBoosterAt(
                        special.row,
                        special.col,
                        doublePlanesActive ? 2 : 1,
                        new Set([key(partner.row, partner.col)])
                    );
                } else if (special.type === 'bomb') {
                    // Взрыв бомбы всегда видим — снимаем все слои затемнения туториала
                    // (свап бомбы с соседом в l3_doubletap тоже активирует её)
                    unDimTutorialField();
                    animateBombEffect(special.row, special.col);
                    cells = computeActivationFootprint(special);
                    cells.add(key(partner.row, partner.col));
                    const forceCarpBomb = !!(
                        (carpetGrid[special.row] && carpetGrid[special.row][special.col]) ||
                        (carpetGrid[partner.row] && carpetGrid[partner.row][partner.col])
                    );
                    setTimeout(() => {
                        clearAndContinue(cells, [], null, null, false, forceCarpBomb, true);
                    }, BOMB_INFLATE_MS + 40);
                } else if (special.type === 'rocketRow' || special.type === 'rocketCol') {
                    cells = computeActivationFootprint(special);
                    cells.add(key(partner.row, partner.col));
                    const forceCarpRocket = !!(
                        (carpetGrid[special.row] && carpetGrid[special.row][special.col]) ||
                        (carpetGrid[partner.row] && carpetGrid[partner.row][partner.col])
                    );
                    // Ковёр стелется при пролёте над клеткой (не после всего полёта)
                    animateRocketEffect(special.row, special.col, special.type === 'rocketRow', forceCarpRocket);
                    setTimeout(() => {
                        clearAndContinue(cells, [], null, null, false, forceCarpRocket, true);
                    }, ROCKET_FX_TOTAL_MS);
                } else {
                    cells = computeActivationFootprint(special);
                    clearAndContinue(cells, [], null, null, false, false, true);
                }
                return;
            }
            // Фокус свапа только для этого хода (создание бустера на клетке обмена).
            // После analyzeMatches сбрасываем — каскады снова в «центр»/пересечение.
            const result = analyzeMatches();
            lastSwapFocus = null;
            const hasMatch = result.bombs.length || result.rockets.length || result.rainbows.length || result.squares.length || result.normalCells.size;
            if(!hasMatch){
                // откат свапа — EaseOutBack (упругий перелёт)
                swapInGrid(a,b);
                setBoardMoveMode('board-mode-swapback');
                setBoardTileAnim(true);
                requestAnimationFrame(() => {
                    if (!a._dead && a.el) setTilePos(a.el, a.row, a.col);
                    if (!b._dead && b.el) setTilePos(b.el, b.row, b.col);
                });
                if (a.el) a.el.classList.add('shake');
                if (b.el) b.el.classList.add('shake');
                setTimeout(()=>{
                    if (a.el) a.el.classList.remove('shake');
                    if (b.el) b.el.classList.remove('shake');
                    setBoardMoveMode(null);
                    busy = false;
                    ignoreClicksUntil = Math.max(ignoreClicksUntil, Date.now() + 200);
                    setBoardTileAnim(true);
                }, SWAP_BACK_MS + 30);
                pulseToast('Нет совпадения');
                return;
            }
            setBoardMoveMode(null);
            spendPlayerMove();
            applyResolutionFull(result);
        }, SWAP_MS);
    }

    function presentColors() {
        const normalTypes = TYPES.map(t => t.id);
        const colors = new Set();
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                const t = grid[r][c];
                if (t && normalTypes.includes(t.type)) colors.add(t.type);
            }
        }
        return Array.from(colors);
    }

    function cellsOfColor(type) {
        const cells = new Set();
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                // L6: радуга бьёт цвет только в текущей фазе
                if (!isInCurrentScrollPhase(r, c)) continue;
                const t = grid[r][c];
                if (t && t.type === type) cells.add(key(r, c));
            }
        }
        return cells;
    }

    function shuffleBoard() {
        if (busy || chainActive || pendingWork > 0 || gravityRunning) {
            pulseToast('Подождите — поле ещё успокаивается');
            return;
        }
        // Те же критерии, что у auto-reshuffle: только обычные matchable-фишки
        const movableTiles = [];
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                const t = grid[r] && grid[r][c];
                if (t && !t._dead && !t.frozen && !t.chained && !isNotMatchable(t.type) && isPlayableCell(r, c)) {
                    movableTiles.push(t);
                }
            }
        }
        if (movableTiles.length < 2) return;

        const types = movableTiles.map(t => t.type);
        let attempts = 0;
        do {
            for (let i = types.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [types[i], types[j]] = [types[j], types[i]];
            }
            movableTiles.forEach((tile, idx) => { tile.type = types[idx]; });
            attempts++;
            // Стараемся: без готовых матчей, с хотя бы одним ходом
        } while (attempts < 40 && (collectRuns().length > 0 || !findValidSwapMove()));

        movableTiles.forEach((tile) => {
            if (!tile.el || !tile.inner) return;
            if (isNormalColor(tile.type) && !isSpecial(tile.type) && tile.type !== 'donut') {
                tile.inner.innerHTML = '';
            } else {
                tile.inner.innerHTML = iconHtml(tile.type, tile.boxLayers);
            }
            applySpecialClass(tile);
        });
        // Типы меняли in-place — grid/DOM-координаты те же, но подчистим сирот
        setBoardTileAnim(false);
        purgeAndSnapBoard();
        setBoardTileAnim(true);

        triggerBoardShake('shake-mild');
        pulseToast("🌪️ Вентилятор перемешал фишки!");

        // Если после 40 попыток всё же матч — разберём; иначе проверим ходы
        const result = analyzeMatches();
        const hasMatch = result.bombs.length || result.rockets.length ||
            result.rainbows.length || result.squares.length || result.normalCells.size;
        if (hasMatch) {
            busy = true;
            applyResolutionFull(result);
        } else {
            resetHintTimer();
            if (moves > 0 && !findValidSwapMove()) reshuffleBoard();
        }
    }

    // ----------------------------------------------------------------------
    // РАЗДЕЛ 12: КАРТОЧКА ПРЕ-ЛЕВЕЛА И СТАРТ УРОВНЯ
    // ----------------------------------------------------------------------
// Функция подготовки параметров уровня перед показом пре-карточки
    // Полная реинициализация слоёв поля (ковёр/масло/керамика/лёд/цепи/желе/стены/жалюзи)
    // из данных уровня. Вызывается И из openPreLevelScreen, И в самом начале beginMatch:
    // гарантирует, что любой путь входа в матч (карточка, рестарт, быстрый переход)
    // стартует со слоями ровно этого уровня — защита от протечки состояния
    // предыдущего уровня в следующий (баг: после выхода с почти застеленной L6
    // поздние краски каскада падали на свежую сетку L7 и заливали её ковром).
    function initLevelGridLayers(levelData) {
        // Инициализируем чистые базовые двумерные сетки (уже с правильными COLS/ROWS)
        carpetGrid = []; oilGrid = []; ceramicGrid = []; iceGrid = []; chainGrid = []; chainBlockGrid = []; jellyGrid = []; jellyCherry = [];
        wallH = []; wallV = []; blindGrid = [];
        blindsCleared = 0;
        hazardDamagedThisTurn = false;
        gravityDir = levelData.gravityDir || 'down';
        gravityZones = Array.isArray(levelData.gravityZones) ? levelData.gravityZones : [];
        portals = levelData.portals || {};
        // Уникальные уровни: стартовые фишки заданы раскладкой, а не случайностью
        startChipsData = (levelData.startChips && levelData.startChips.length) ? levelData.startChips : null;
        window.__startDonuts = (levelData.startDonuts && levelData.startDonuts.length) ? levelData.startDonuts : [];
        // L20: пончик — ведущая цель: засчитывается только на самом низу поля
        window.__donutBottomRule = !!levelData.donutCollectBottom;
        window.__cookieLayerCount = levelData.cookieLayerCount || 3;
        for (let r = 0; r < ROWS; r++) {
            carpetGrid.push(new Array(COLS).fill(false));
            oilGrid.push(new Array(COLS).fill(false));
            ceramicGrid.push(new Array(COLS).fill(0));
            iceGrid.push(new Array(COLS).fill(0));
            chainGrid.push(new Array(COLS).fill(0));
            chainBlockGrid.push(new Array(COLS).fill(false));
            jellyGrid.push(new Array(COLS).fill(0));
            jellyCherry.push(new Array(COLS).fill(false));
            wallH.push(new Array(COLS).fill(false));
            wallV.push(new Array(COLS).fill(false));
            blindGrid.push(new Array(COLS).fill(false));
        }
        // Копируем данные из шаблона уровня ТОЛЬКО если они реально там заполнены
        if (levelData.carpetLayout && levelData.carpetLayout.length > 0) {
            carpetGrid = JSON.parse(JSON.stringify(levelData.carpetLayout));
        }
        if (levelData.oilLayout?.length) oilGrid = levelData.oilLayout.map(row => row.map(Boolean));
        if (levelData.iceLayout && levelData.iceLayout.length > 0) {
            iceGrid = JSON.parse(JSON.stringify(levelData.iceLayout));
        }
        if (levelData.chainLayout && levelData.chainLayout.length > 0) {
            chainGrid = JSON.parse(JSON.stringify(levelData.chainLayout));
        }
        if (levelData.jellyLayout && levelData.jellyLayout.length > 0) {
            jellyGrid = JSON.parse(JSON.stringify(levelData.jellyLayout));
            // По умолчанию вишня в каждой желе-клетке; пустые задаются отдельно
            for (let r = 0; r < ROWS; r++) {
                if (!jellyCherry[r]) jellyCherry[r] = [];
                for (let c = 0; c < COLS; c++) {
                    jellyCherry[r][c] = !!(jellyGrid[r] && jellyGrid[r][c] > 0);
                }
            }
        }
        if (levelData.jellyCherryLayout && levelData.jellyCherryLayout.length > 0) {
            jellyCherry = JSON.parse(JSON.stringify(levelData.jellyCherryLayout));
            // нормализовать bool
            for (let r = 0; r < ROWS; r++) {
                for (let c = 0; c < COLS; c++) {
                    jellyCherry[r][c] = !!(jellyCherry[r] && jellyCherry[r][c]);
                }
            }
        }
        jellyBombGrid = [];
        for (let r = 0; r < ROWS; r++) jellyBombGrid.push(new Array(COLS).fill(0));
        if (levelData.jellyBombLayout && levelData.jellyBombLayout.length > 0) {
            jellyBombGrid = JSON.parse(JSON.stringify(levelData.jellyBombLayout));
        }
        if (levelData.wallH && levelData.wallH.length) {
            wallH = JSON.parse(JSON.stringify(levelData.wallH));
        }
        if (levelData.wallV && levelData.wallV.length) {
            wallV = JSON.parse(JSON.stringify(levelData.wallV));
        }
        if (levelData.blindLayout && levelData.blindLayout.length) {
            blindGrid = JSON.parse(JSON.stringify(levelData.blindLayout));
        }
        // Принудительно приводим все сетки к размерам ROWS×COLS (несоответствие возможно при смене размера поля)
        [carpetGrid, iceGrid, chainGrid, jellyGrid, jellyCherry, wallH, wallV, blindGrid, oilGrid, ceramicGrid].forEach(function(grid) {
            if (!grid || (grid.length === ROWS && grid[0] && grid[0].length === COLS)) return;
            const oldGrid = grid; // сохраняем ссылку
            const newGrid = [];
            for (let r = 0; r < ROWS; r++) {
                const row = new Array(COLS).fill(0);
                if (oldGrid[r]) {
                    for (let c = 0; c < Math.min(COLS, oldGrid[r].length); c++) {
                        row[c] = oldGrid[r][c];
                    }
                }
                newGrid.push(row);
            }
            // Переназначаем оригинальную переменную через обновление ссылок в объекте
            if (grid === carpetGrid) carpetGrid = newGrid.map(r => r.map(v => !!v));
            else if (grid === iceGrid) iceGrid = newGrid;
            else if (grid === chainGrid) chainGrid = newGrid;
            else if (grid === jellyGrid) jellyGrid = newGrid;
            else if (grid === jellyCherry) jellyCherry = newGrid.map(r => r.map(v => !!v));
            else if (grid === wallH) wallH = newGrid.map(r => r.map(v => !!v));
            else if (grid === wallV) wallV = newGrid.map(r => r.map(v => !!v));
            else if (grid === blindGrid) blindGrid = newGrid.map(r => r.map(v => !!v));
            else if (grid === oilGrid) oilGrid = newGrid;
            else if (grid === ceramicGrid) ceramicGrid = newGrid;
        });
    }

    function openPreLevelScreen(levelId) {
        // Блокировка входа без жизней
        if (window.GameState && !window.GameState.canPlayLevel()) {
            const cd = window.GameState.getLifeRegenLabel ? window.GameState.getLifeRegenLabel() : "";
            pulseToast(cd
                ? `Нет жизней ❤️. Следующая через ${cd}`
                : "Нет жизней ❤️. Подождите восстановления.");
            return;
        }

        const levelData = window.getLevel
            ? window.getLevel(levelId)
            : (window.LEVELS ? window.LEVELS[levelId - 1] : null);
        if (!levelData) return;

        currentLevelId = levelId;
        campaignLevel = levelData.campaign ? levelData : null;
        startingJellyCells = countJellyCells(campaignLevel?.jellyLayout);
        campaignBoostersMade = { rockets: 0, planes: 0, bombs: 0, combos: 0 };
        cachesOpened = 0;
        phonesAnswered = 0;
        serviceMoves = 0;
        lastServiceUpdate = 0;
        oilClearedOnMove = false;
        startingOil = campaignLevel?.oilLayout?.flat().filter(Boolean).length || 0;
        equipmentCleared = { fuse: 0, grate: 0 };
        fieldCaches = campaignLevel?.cacheLayout?.map(row => row.slice()) || [];
        levelDifficulty = levelData.difficulty;
        targetType = levelData.targetType || "heart";
        GOAL_HEARTS = levelData.heartsGoal || 12; // Синхронизируем цель с базой уровней
        // сохраняем chipLayout на сессию матча (beginMatch вне этой области видимости)
        window.__levelChipLayout = levelData.chipLayout || null;

        // Обновляем номер уровня в HUD
        const levelNumEl = document.getElementById('m3LevelNum');
        if (levelNumEl) levelNumEl.textContent = currentLevelId;

        // Dual goals (цвета и/или carpet)
        dualGoals = null;
        if (levelData.dualGoals && levelData.dualGoals.length) {
            dualGoals = levelData.dualGoals.map(g => ({
                type: g.type,
                need: g.count | 0,
                got: 0,
                label: g.label || (g.type === 'carpet' ? '🟥' : iconFor(g.type, 0))
            }));
            targetType = 'dual';
        }

        // Палитра: dual — цветная цель (не carpet)
        const colorGoal = dualGoals && dualGoals.find(g =>
            g.type && g.type !== 'carpet' && ALL_COLOR_IDS().includes(g.type)
        );
        const paletteTarget = colorGoal ? colorGoal.type
            : ((dualGoals && dualGoals[0] && dualGoals[0].type !== 'carpet')
                ? dualGoals[0].type
                : targetType);
        setupLevelColorPalette(
            currentLevelId,
            levelDifficulty,
            paletteTarget === 'carpet' ? 'heart' : paletteTarget,
            levelData.colorCount
        );
        if (dualGoals) {
            dualGoals.forEach(g => {
                if (g.type && g.type !== 'carpet' && levelColorIds.length < 5
                    && !levelColorIds.includes(g.type) && ALL_COLOR_IDS().includes(g.type)) {
                    levelColorIds.push(g.type);
                }
            });
            while (levelColorIds.length < 4) {
                const extra = ALL_COLOR_IDS().find(id => !levelColorIds.includes(id)
                    && id !== 'coin' && id !== 'holy_water');
                if (!extra) break;
                levelColorIds.push(extra);
            }
            levelColorCount = levelColorIds.length;
        }

        // L2: гарантированно 5 обычных видов (сердца, ножи, чеснок, колбы, пули)
        if ((currentLevelId | 0) === 2) {
            levelColorIds = ['heart', 'stake', 'garlic', 'vial', 'bullet'];
            levelColorCount = 5;
        }
        // L6: 5 цветов как в раскладке (банты/лампы/чашки/книги/пуговицы)
        if ((currentLevelId | 0) === 6) {
            levelColorIds = ['heart', 'bullet', 'garlic', 'stake', 'vial'];
            levelColorCount = 5;
        }
        // Ручные уровни по референсам: жёсткий порядок палитры, иначе индексы
        // в startChips указывают на другие фишки (цели переставляют палитру).
        if (levelData.palette && levelData.palette.length) {
            levelColorIds = levelData.palette.slice();
            levelColorCount = levelColorIds.length;
        }

        // ДОБАВЛЕНО: если у уровня заданы дополнительные части поля (levelData.zones),
        // готовим очередь — они будут подключаться одна за другой по ходу игры.
        // deep-копия зон — иначе shift() портит кэш levels при повторном входе
        zoneQueue = (levelData.zones && levelData.zones.length)
            ? JSON.parse(JSON.stringify(levelData.zones))
            : [];
        currentZoneNumber = 1;
        totalZonesForLevel = 1 + zoneQueue.length;
        
        selectedPreBoosters = { rainbow: false, combo: false, doublePlanes: false };
        // unlock-слоты (L10–L11: только ✈️) — до первого updatePreBoostersUI
        window.__preBoosterUnlock = levelData.preBoosterUnlock || null;
        // L10–L14: подарок ✈️×1; L15: ✈️×1 (слоты 🧤+✈️, центр 🔒)
        if ((currentLevelId >= 10 && currentLevelId <= 15) && window.GameState) {
            if ((window.GameState.getPreBoosterCount('doublePlanes') | 0) < 1) {
                window.GameState.addPreBooster('doublePlanes', 1);
            }
        }
        window.__levelSafeBonus = levelData.safeBonus | 0;
        updatePreBoostersUI();

        // Scroll field metadata
        window.__isScrollField = levelData.scrollField || false;
        window.__viewColsConfigured = levelData.viewCols || 0;
        window.__viewCols = levelData.viewCols || 0;
        window.__viewColOffset = 0;
        window.__phaseRanges = levelData.phaseRanges || [];
        window.__currentPhase = 0;
        window.__scrollPhaseChanging = false;

        // Сначала устанавливаем levelLayout — он определяет COLS/ROWS
        levelLayout = JSON.parse(JSON.stringify(levelData.layout));
        // Синхронизируем COLS/ROWS и CSS-переменные под реальный размер поля
        syncGridDimensions();
        // L6: 1-я фаза — offset по bbox (не обрезать края)
        if (window.__isScrollField) {
            window.__viewColOffset = computeScrollOffsetForPhase(0);
            applyScrollTransform();
        }

        // Полная реинициализация слоёв поля из данных уровня (см. функцию ниже)
        initLevelGridLayers(levelData);
        // levelLayout уже установлен выше + syncGridDimensions() вызван

        // Безопасно адаптируем препятствия и цели
        synchronizeObstaclesAndGoals();
        prepareBlindGridFromLayout();
        computeChainBlockGrid(); // Вычисляем пустые клетки под цепями (барьер)
        // СНИМОК слоёв: beginMatch позже восстановит ровно это состояние. Гарантирует,
        // что поздние каскады/таймеры ПРЕДЫДУЩЕГО уровня не протекут в новый матч
        // (баг: после почти застеленной L6 каскад докрашивал свежую сетку L7).
        window.__levelLayersSnapshot = {
            carpetGrid: carpetGrid.map(r => r.slice()),
            oilGrid: oilGrid.map(r => r.slice()),
            ceramicGrid: ceramicGrid.map(r => r.slice()),
            iceGrid: iceGrid.map(r => r.slice()),
            chainGrid: chainGrid.map(r => r.slice()),
            chainBlockGrid: chainBlockGrid.map(r => r.slice()),
            jellyGrid: jellyGrid.map(r => r.slice()),
            jellyCherry: jellyCherry.map(r => r.slice()),
            jellyBombGrid: jellyBombGrid.map(r => r.slice()),
            wallH: wallH.map(r => r.slice()),
            wallV: wallV.map(r => r.slice()),
            blindGrid: blindGrid.map(r => r.slice())
        };

        // Обычный потолок 25; L1=26 L2=27 L3=20 L4=30 L5=20; гайды до 33
        let moveCap = 25;
        if (currentLevelId === 1) moveCap = 26;
        else if (currentLevelId === 2) moveCap = 27;
        else if (currentLevelId === 3) moveCap = 20;
        else if (currentLevelId === 4) moveCap = 30;
        else if (currentLevelId === 5) moveCap = 20;
        else if (currentLevelId === 6) moveCap = 23;
        else if (currentLevelId === 7) moveCap = 22;
        else if (currentLevelId === 8) moveCap = 34;
        else if (currentLevelId === 9) moveCap = 27;
        else if (currentLevelId === 10) moveCap = 22;
        else if (currentLevelId === 11) moveCap = 27;
        else if (currentLevelId === 12) moveCap = 15;
        else if (currentLevelId === 13) moveCap = 22;
        else if (currentLevelId === 14) moveCap = 35;
        else if (currentLevelId === 15) moveCap = 28;
        else if (currentLevelId === 16) moveCap = 21;
        else if (campaignLevel || levelData.tip || (window.HOMESCAPES_GUIDES && window.HOMESCAPES_GUIDES[currentLevelId])) moveCap = 33;
        START_MOVES = Math.min(moveCap, Math.max(1, levelData.moves | 0));
        if (currentLevelId === 1) START_MOVES = 26;
        if (currentLevelId === 2) START_MOVES = 27;
        if (currentLevelId === 3) START_MOVES = 20;
        if (currentLevelId === 4) START_MOVES = 30;
        if (currentLevelId === 5) START_MOVES = 20;
        if (currentLevelId === 6) START_MOVES = 23;
        if (currentLevelId === 7) START_MOVES = 22;
        if (currentLevelId === 8) START_MOVES = 34;
        if (currentLevelId === 9) START_MOVES = 27;
        if (currentLevelId === 10) START_MOVES = 22;
        if (currentLevelId === 11) START_MOVES = 27;
        if (currentLevelId === 12) START_MOVES = 15;
        if (currentLevelId === 13) START_MOVES = 22;
        if (currentLevelId === 14) START_MOVES = 35;
        if (currentLevelId === 15) START_MOVES = 28;
        if (currentLevelId === 16) START_MOVES = 21;
        carpetLifetime = 0;

        const briefing = document.getElementById('preCampaignBriefing');
        if (briefing) {
            // Цели показываем на превью любого уровня, а не только сюжетного:
            // без брифинга игрок не видит, что ему собирать.
            briefing.classList.remove('hidden');
            // Заголовок — номер уровня, пилюля — сложность и ходы (как в макете).
            const DIFF_LABELS = {
                easy: 'EASY', normal: 'NORMAL', medium: 'MEDIUM', hard: 'HARD',
                challenge: 'CHALLENGE', extreme: 'EXTREME', superhard: 'SUPERHARD', expert: 'EXPERT'
            };
            document.getElementById('preLevelTitle').textContent = `Уровень ${currentLevelId}`;
            document.getElementById('preCampaignMeta').textContent =
                `${DIFF_LABELS[levelData.difficulty] || 'NORMAL'} · ${START_MOVES} ходов`;
            const hint = document.getElementById('preCampaignHint');
            hint.textContent = levelData.tip || '';
            hint.classList.toggle('hidden', !levelData.tip);
        }
        const campaignLabels = {
            heart: 'Сердца', stake: 'Фонари', garlic: 'Чеснок', vial: 'Колбы',
            bullet: 'Черепа', chain: 'Цепи'
        };

        // Иконки и подписи целей на карточке.
        const GOAL_ICONS = {
            heart: '❤️', box: '📦', ice: '🧊', donut: '🍩', carpet: '🟥',
            vase: '🏺', cookie: '🍪', cherry: '🍒', nut: '🌰', ring: '💍',
            stone: '🗿', plaid: '🛏️', ivy: '🥀', apples: '🍎', oil: '🛢️',
            blinds: '🪟', phone: '📱', vial: '🧪', garlic: '🧄',
            bullet: '🔫', stake: '🗡️', chain: '🔗'
        };
        const GOAL_LABELS = {
            box: "Ящики", ice: "Лёд", donut: "Пончики",
            carpet: "Ковёр", vase: "Вазы", cookie: "Печенье",
            cherry: "Вишни", nut: "Орехи", ring: "Кольца",
            stone: "Фигурки", plaid: "Пледы", ivy: "Плющ",
            apples: "Яблоки", oil: "Масло", blinds: "Жалюзи",
            phone: "Телефоны", vial: "Пуговицы", garlic: "Чашки",
            bullet: "Стаканы", stake: "Книги", heart: "Сердца"
        };
        if (campaignLevel) {
            Object.assign(GOAL_LABELS, campaignLabels, {
                rockets: 'Создать ракеты', planes: 'Создать самолётики',
                combos: 'Запустить комбо', jelly: 'Снять желе',
                stone: 'Камни', fuse: 'Предохранители', grate: 'Решётки', cache: 'Открыть тайники', bombs: 'Создать бомбы', cherry: 'Ягоды'
            });
            Object.assign(GOAL_ICONS, EXTRA_CAMPAIGN_GOALS);
        }
        const goalsRow = document.getElementById('preLevelGoalsRow');
        const movesNumEl = document.getElementById('preLevelMovesNum');
        if (movesNumEl) movesNumEl.textContent = String(START_MOVES);
        // СЮЖЕТ→ВЫЛАЗКА: чипы модификаторов на карточке пре-уровня
        if (window.StoryMods && window.StoryMods.renderPreLevelMods) {
            window.StoryMods.renderPreLevelMods(currentLevelId);
        }

        /**
         * Сколько по факту нужно «собрать» на превью.
         * Ковёр: только пустые playable (не весь размер поля / не total).
         * Остальное: heartsGoal как есть.
         */
        function preLevelGoalAmount(type, need, level) {
            if (type === 'carpet' && level?.campaign) return Math.max(0, need - level.carpetSeedCount);
            if (type === 'carpet' && level) {
                const layout = level.layout;
                const carp = level.carpetLayout;
                if (layout && layout.length) {
                    let empty = 0;
                    for (let r = 0; r < layout.length; r++) {
                        const row = layout[r];
                        if (!row) continue;
                        for (let c = 0; c < row.length; c++) {
                            if (!row[c]) continue; // дыра
                            const hasCarp = !!(carp && carp[r] && carp[r][c]);
                            if (!hasCarp) empty++;
                        }
                    }
                    // Карточка показывает цель уровня, а не весь пустой запас поля
                    if (empty > 0) return Math.min(empty, need | 0);
                }
            }
            return need | 0;
        }

        const goalChips = [];
        if (targetType === 'dual' && dualGoals && dualGoals.length) {
            dualGoals.forEach(g => {
                goalChips.push({
                    icon: g.label || GOAL_ICONS[g.type] || '🎯',
                    num: preLevelGoalAmount(g.type, g.need, levelData),
                    label: GOAL_LABELS[g.type] || 'Цель'
                });
            });
        } else {
            goalChips.push({
                icon: GOAL_ICONS[targetType] || '❤️',
                num: preLevelGoalAmount(targetType, GOAL_HEARTS, levelData),
                label: GOAL_LABELS[targetType] || 'Цель'
            });
        }
        if (goalsRow) {
            goalsRow.innerHTML = goalChips.map(g =>
                `<div class="pre-goal-chip">` +
                `<span class="pre-goal-icon" aria-hidden="true">${emojisToImages(g.icon)}</span>` +
                `<span class="pre-goal-num">${g.num}</span>` +
                `<span class="pre-campaign-goal-label">${g.label}</span></div>`
            ).join('');
        }

        const goalVal = document.getElementById('preLevelGoalVal');
        if (goalVal) {
            if (targetType === 'dual' && dualGoals && dualGoals.length) {
                goalVal.innerHTML = dualGoals.map(g =>
                    `${preLevelGoalAmount(g.type, g.need, levelData)} ${emojisToImages(g.label || g.type)}`
                ).join(' + ') + ` · ${START_MOVES} ходов`;
            } else {
                const showGoal = preLevelGoalAmount(targetType, GOAL_HEARTS, levelData);
                goalVal.innerHTML = `${showGoal} ` + emojisToImages(GOAL_LABELS[targetType] || '❤️') +
                    ` · ${START_MOVES} ходов`;
            }
        }

        // ТЗ: без текстовых tip/инструкций на pre-level (правила — в геймплее)
        const tipEl = document.getElementById('preLevelTip');
        if (tipEl) {
            tipEl.textContent = '';
            tipEl.classList.add('hidden');
        }
        const catBox = document.getElementById('preCatGift');
        if (catBox) {
            catBox.classList.add('hidden');
            catBox.innerHTML = '';
        }

        const rewardsMax = getRewards(levelDifficulty, START_MOVES);
        const preStars = document.getElementById('preRewardStars');
        const preCoins = document.getElementById('preRewardCoins');
        const isChallenge = levelDifficulty === 'challenge';
        const firstTry = isChallenge && window.GameState && window.GameState.isChallengeFirstAttempt
            ? window.GameState.isChallengeFirstAttempt(currentLevelId)
            : false;
        const alreadyFirstWin = isChallenge && window.GameState && window.GameState.hasChallengeFirstWin
            ? window.GameState.hasChallengeFirstWin(currentLevelId)
            : false;

        const coinAmt = isChallenge && firstTry
            ? (rewardsMax.base + 150)
            : rewardsMax.base;
        const starVal = '+1';

        if (preStars) {
            preStars.innerHTML =
                `<span class="rp-icon rp-star">⭐</span><span class="rp-val">${starVal}</span>`;
        }
        if (preCoins) {
            preCoins.innerHTML =
                `<span class="rp-icon rp-coin">🪙</span><span class="rp-val">+${coinAmt}с</span>`;
        }
        // Left dangler
        const danglerCoins = document.getElementById('preDanglerCoins');
        const danglerStars = document.getElementById('preDanglerStars');
        if (danglerCoins) danglerCoins.textContent = String(coinAmt);
        if (danglerStars) danglerStars.textContent = starVal;

        // Homescapes skins: normal | hard(purple) | superhard(magenta)
        // game difficulty → skin class
        const badge = document.getElementById('preLevelDiffBadge');
        const card = document.getElementById('preLevelCard');
        const stage = document.getElementById('preStage');
        const DIFF_LABELS = {
            normal: 'Обычная',
            medium: 'Сложная',
            hard: 'Очень сложная',
            extreme: 'Очень сложная',
            challenge: 'Испытание'
        };
        // card class: normal / medium(purple Hard) / hard|extreme|challenge (magenta Super Hard)
        let skinClass = 'diff-normal';
        let stageSkin = 'skin-normal';
        const d = levelDifficulty || 'normal';
        if (d === 'medium') {
            skinClass = 'diff-medium';
            stageSkin = 'skin-hard';
        } else if (d === 'hard' || d === 'extreme' || d === 'challenge') {
            skinClass = 'diff-hard'; // magenta Super Hard skin
            stageSkin = 'skin-superhard';
        }
        if (badge) badge.textContent = DIFF_LABELS[d] || DIFF_LABELS.normal;
        if (card) {
            card.classList.remove(
                'diff-normal', 'diff-medium', 'diff-hard', 'diff-extreme',
                'diff-challenge', 'diff-superhard', 'normal-diff'
            );
            card.classList.add(skinClass);
        }
        if (stage) {
            stage.classList.remove('skin-normal', 'skin-hard', 'skin-superhard');
            stage.classList.add(stageSkin);
        }

        const titleEl = document.getElementById('preLevelTitle');
        if (titleEl && !campaignLevel) titleEl.textContent = `Уровень ${currentLevelId}`;

        // Event bracket: кот / серия подарка
        const eventBr = document.getElementById('preEventBracket');
        const eventMeta = document.getElementById('preEventMeta');
        const eventChar = document.getElementById('preEventChar');
        if (eventBr) {
            const active = window.GameState && window.GameState.isCatGiftActive && window.GameState.isCatGiftActive();
            if (active) {
                const st = window.GameState.getCatGiftStreak();
                const mx = window.GameState.getCatGiftMax();
                const n = window.GameState.getCatGiftBonusCount();
                eventBr.classList.remove('hidden');
                eventBr.setAttribute('aria-hidden', 'false');
                if (eventChar) eventChar.innerHTML = iconHtml('cat');
                if (eventMeta) {
                    eventMeta.innerHTML =
                        `<b>${st}/${mx}</b>` +
                        (n > 0 ? `<br>+${n}🎁` : '');
                }
            } else {
                eventBr.classList.add('hidden');
                eventBr.setAttribute('aria-hidden', 'true');
            }
        }

        if (overlayPreLevel) overlayPreLevel.classList.remove('hidden');
        // Пока открыта карточка уровня, экран три-в-ряд за ней не показываем:
        // его HUD («уровень», цели) просвечивал из-под карточки.
        try { document.body.classList.add('pre-level-open'); } catch (e) { /* ignore */ }
    }

    function preBoostersLockedForLevel() {
        // true, если ни один слот не открыт
        return !['rainbow', 'combo', 'doublePlanes'].some(t => !isPreBoosterTypeLocked(t));
    }

    /** Слот пре-бустера закрыт? L1–9 все; L10–14 только ✈️; L15 🌈+✈️; иначе unlock-список / все */
    function isPreBoosterTypeLocked(type) {
        const id = currentLevelId | 0;
        if (id <= 9) return true;
        const unlock = window.__preBoosterUnlock;
        if (unlock && Array.isArray(unlock)) {
            return unlock.indexOf(type) < 0;
        }
        // без списка — все открыты
        return false;
    }

    function updatePreBoostersUI() {
        const row = document.querySelector('.pre-boosters-selection');
        const anyOpen = ['rainbow', 'combo', 'doublePlanes'].some(t => !isPreBoosterTypeLocked(t));
        const partial = anyOpen && !!window.__preBoosterUnlock && window.__preBoosterUnlock.length < 3;
        if (row) {
            row.classList.toggle('pre-boosters-locked', !anyOpen);
            row.classList.toggle('pre-boosters-partial', partial);
        }
        // Замки без объяснения выглядели как баг: говорим, когда откроется.
        const boostHint = document.getElementById('preBoostHint');
        if (boostHint) boostHint.classList.toggle('hidden', anyOpen);
        // L15 ТЗ: слоты «Перчатка» + «Самолётик», центр закрыт
        const rainbowBtn = document.getElementById('preBtnRainbow');
        const rainbowIcon = rainbowBtn && rainbowBtn.querySelector('.b-icon');
        if (rainbowIcon) {
            rainbowIcon.innerHTML = (currentLevelId | 0) === 15 ? iconHtml('glove') : iconHtml('rainbow');
        }
        // Иконки ракеты и самолётика — заменяем эмодзи на PNG
        const comboBtn = document.getElementById('preBtnCombo');
        const comboIcon = comboBtn && comboBtn.querySelector('.b-icon');
        if (comboIcon) comboIcon.innerHTML = iconHtml('rocketRow');
        const planeBtn = document.getElementById('preBtnDoublePlanes');
        const planeIcon = planeBtn && planeBtn.querySelector('.b-icon');
        if (planeIcon) planeIcon.innerHTML = iconHtml('plane');
        ['rainbow', 'combo', 'doublePlanes'].forEach(type => {
            const btn = document.getElementById(`preBtn${type.charAt(0).toUpperCase() + type.slice(1)}`);
            const label = document.getElementById(`label${type.charAt(0).toUpperCase() + type.slice(1)}`);
            if (btn && label) {
                const locked = isPreBoosterTypeLocked(type);
                if (locked) {
                    selectedPreBoosters[type] = false;
                    btn.classList.remove('selected');
                    btn.classList.add('is-locked');
                    btn.setAttribute('aria-disabled', 'true');
                    // счётчик скрыт CSS; золотой замок — .b-lock
                    label.textContent = '';
                } else {
                    btn.classList.remove('is-locked');
                    btn.removeAttribute('aria-disabled');
                    if (window.GameState) {
                        // L15: левый слот «Перчатка» — показываем запас перчаток
                        if ((currentLevelId | 0) === 15 && type === 'rainbow') {
                            const g = window.GameState.getActiveBoosterCount
                                ? (window.GameState.getActiveBoosterCount('glove') | 0)
                                : 0;
                            const pre = window.GameState.getPreBoosterCount('rainbow') | 0;
                            const shown = g > 0 ? g : (pre > 0 ? pre : 0);
                            label.textContent = shown > 0 ? shown : '500 г';
                        } else {
                            const count = window.GameState.getPreBoosterCount(type);
                            label.textContent = count > 0 ? count : "500 г";
                        }
                    }
                    btn.classList.toggle('selected', selectedPreBoosters[type]);
                }
            }
        });
    }

    ['rainbow', 'combo', 'doublePlanes'].forEach(type => {
        const btn = document.getElementById(`preBtn${type.charAt(0).toUpperCase() + type.slice(1)}`);
        if (btn) {
            btn.addEventListener('click', () => {
                if (isPreBoosterTypeLocked(type)) {
                    pulseToast(type === 'doublePlanes'
                        ? 'Бустеры откроются позже 🔒'
                        : 'Этот слот ещё закрыт 🔒');
                    return;
                }
                const cost = 500;
                if (selectedPreBoosters[type]) {
                    selectedPreBoosters[type] = false;
                } else {
                    // L15 «Перчатка»: слот rainbow — достаточно 🧤 или пре-запаса/серебра
                    let canTake = window.GameState.getPreBoosterCount(type) > 0
                        || (window.GameState.getSilver ? window.GameState.getSilver() : window.GameState.getCash()) >= cost;
                    if ((currentLevelId | 0) === 15 && type === 'rainbow'
                        && window.GameState.getActiveBoosterCount
                        && (window.GameState.getActiveBoosterCount('glove') | 0) > 0) {
                        canTake = true;
                    }
                    if (canTake) {
                        selectedPreBoosters[type] = true;
                    } else {
                        pulseToast("Недостаточно серебра для бустера — нужно 500 г!");
                    }
                }
                updatePreBoostersUI();
            });
        }
    });

    if (btnCancelPreLevel) {
        btnCancelPreLevel.addEventListener('click', () => {
            if (overlayPreLevel) overlayPreLevel.classList.add('hidden');
            try { document.body.classList.remove('pre-level-open'); } catch (e) { /* ignore */ }
            if (window.showScreen) window.showScreen('screenMap');
        });
    }

    /** Жалюзи: настройки (как DOTween-аналог в чистом JS) */
    const BLINDS_SLAT_COUNT = 12;
    const BLINDS_DROP_MS = 560;
    const BLINDS_STAGGER_MS = 42;
    const BLINDS_TILT_MS = 280;
    const BLINDS_HOLD_MS = 220;
    const BLINDS_TILT_OPEN = 82; // градусы rotateX «ребро к камере»

    function reduceMotionPreferred() {
        try {
            return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
        } catch (e) { return false; }
    }

    /** Генерация ламелей под размер экрана (с нахлёстом 2px) */
    function ensureBlindsSlats() {
        const container = document.getElementById('m3BlindsContainer');
        if (!container) return [];
        const h = window.innerHeight || document.documentElement.clientHeight || 640;
        const n = BLINDS_SLAT_COUNT;
        const slatH = h / n;
        if (container.dataset.ready === '1' && container.children.length === n) {
            // обновить геометрию (rotate/orientation)
            Array.from(container.children).forEach((s, i) => {
                s.style.top = (i * slatH - 1) + 'px';
                s.style.height = (slatH + 2) + 'px';
            });
            return Array.from(container.children);
        }
        container.innerHTML = '';
        for (let i = 0; i < n; i++) {
            const s = document.createElement('div');
            s.className = 'blind-slat';
            s.style.top = (i * slatH - 1) + 'px';
            s.style.height = (slatH + 2) + 'px';
            s.style.zIndex = String(10 + i);
            container.appendChild(s);
        }
        container.dataset.ready = '1';
        return Array.from(container.children);
    }

    function setSlatTransform(el, ty, rotX) {
        el.style.transform = `translate3d(0, ${ty}px, 0) rotateX(${rotX}deg)`;
    }

    function fillLoadingHint(hint) {
        if (!hint) return;
        const id = currentLevelId | 0;
        const parts = [];

        // 1) Картинка-подсказка уровня: images/hint_l<номер>.webp (если файл положен)
        if (!campaignLevel) {
            parts.push(`<img src="images/hint_l${id}.webp" alt="Подсказка уровня" class="loading-hint-img" onerror="this.remove()">`);
        }

        // 2) Паттерн для туториальных уровней: images/hint_<паттерн>.webp
        const LEVEL_PATTERN_HINT = { 2: 'rocket', 3: 'bomb', 4: 'plane', 5: 'rainbow' };
        const patt = LEVEL_PATTERN_HINT[id];
        if (patt) {
            parts.push(`<img src="images/hint_${patt}.webp" alt="Подсказка" class="loading-hint-img" onerror="this.remove()">`);
        }

        hint.innerHTML = parts.join('');
    }

    /**
     * Жалюзи: закрытие (stagger + tilt) → mid (загрузка) → открытие.
     * Аналог BlindsTransition.PlayTransition без Unity/DOTween.
     */
    function playLoadingCurtain(then) {
        const el = document.getElementById('m3LoadingCurtain');
        if (!el) {
            if (then) then();
            return;
        }
        fillLoadingHint(el.querySelector('.m3-loading-hint'));

        const slats = ensureBlindsSlats();
        const n = slats.length || BLINDS_SLAT_COUNT;
        const h = window.innerHeight || 640;
        const slatH = h / n;
        const offY = -(slatH + 24);

        el.classList.remove('hidden', 'is-open', 'blinds-opening');
        el.setAttribute('aria-hidden', 'false');

        // reduced motion — мгновенно закрыть, mid, открыть
        if (reduceMotionPreferred() || !slats.length) {
            slats.forEach(s => setSlatTransform(s, 0, 0));
            setTimeout(() => {
                if (then) then();
                setTimeout(() => {
                    el.classList.add('hidden');
                    el.setAttribute('aria-hidden', 'true');
                }, 120);
            }, 80);
            return;
        }

        // 1) Старт: ламели над экраном, ребром к камере
        slats.forEach((s, i) => {
            s.style.transition = 'none';
            if (s.getAnimations) s.getAnimations().forEach(a => a.cancel());
            setSlatTransform(s, offY, BLINDS_TILT_OPEN);
            s.style.top = (i * slatH - 1) + 'px';
            s.style.height = (slatH + 2) + 'px';
        });
        void el.offsetWidth;

        // 2) Закрытие: drop (OutQuad) + tilt 82°→0° волной сверху вниз
        const closeEase = 'cubic-bezier(0.25, 0.46, 0.45, 0.94)';
        const openEaseIn = 'cubic-bezier(0.55, 0.06, 0.68, 0.19)';
        slats.forEach((s, i) => {
            const delay = i * BLINDS_STAGGER_MS;
            if (typeof s.animate === 'function') {
                const a1 = s.animate(
                    [
                        { transform: `translate3d(0, ${offY}px, 0) rotateX(${BLINDS_TILT_OPEN}deg)` },
                        { transform: `translate3d(0, 0px, 0) rotateX(${BLINDS_TILT_OPEN * 0.35}deg)` }
                    ],
                    { duration: BLINDS_DROP_MS, delay, easing: closeEase, fill: 'forwards' }
                );
                a1.onfinish = () => {
                    const a2 = s.animate(
                        [
                            { transform: `translate3d(0, 0px, 0) rotateX(${BLINDS_TILT_OPEN * 0.35}deg)` },
                            { transform: 'translate3d(0, 0px, 0) rotateX(0deg)' }
                        ],
                        {
                            duration: BLINDS_TILT_MS,
                            easing: 'cubic-bezier(0.42, 0, 0.58, 1)',
                            fill: 'forwards'
                        }
                    );
                    a2.onfinish = () => setSlatTransform(s, 0, 0);
                };
            } else {
                setTimeout(() => {
                    s.style.transition = `transform ${BLINDS_DROP_MS}ms ${closeEase}`;
                    setSlatTransform(s, 0, BLINDS_TILT_OPEN * 0.35);
                    setTimeout(() => {
                        s.style.transition = `transform ${BLINDS_TILT_MS}ms ease-in-out`;
                        setSlatTransform(s, 0, 0);
                    }, BLINDS_DROP_MS);
                }, delay);
            }
        });

        const closeTotal = (n - 1) * BLINDS_STAGGER_MS + BLINDS_DROP_MS + BLINDS_TILT_MS + 40;

        setTimeout(() => {
            // 3) MID — экран закрыт: стартуем матч под жалюзи
            if (then) then();

            // 4) HOLD + OPEN: tilt → уезд вверх
            setTimeout(() => {
                el.classList.add('blinds-opening');
                slats.forEach((s, i) => {
                    const delay = i * BLINDS_STAGGER_MS;
                    if (typeof s.animate === 'function') {
                        const aTilt = s.animate(
                            [
                                { transform: 'translate3d(0, 0px, 0) rotateX(0deg)' },
                                { transform: `translate3d(0, 0px, 0) rotateX(${BLINDS_TILT_OPEN}deg)` }
                            ],
                            {
                                duration: BLINDS_TILT_MS,
                                delay,
                                easing: openEaseIn,
                                fill: 'forwards'
                            }
                        );
                        aTilt.onfinish = () => {
                            const aUp = s.animate(
                                [
                                    { transform: `translate3d(0, 0px, 0) rotateX(${BLINDS_TILT_OPEN}deg)` },
                                    { transform: `translate3d(0, ${offY}px, 0) rotateX(${BLINDS_TILT_OPEN}deg)` }
                                ],
                                {
                                    duration: BLINDS_DROP_MS,
                                    easing: openEaseIn,
                                    fill: 'forwards'
                                }
                            );
                            aUp.onfinish = () => setSlatTransform(s, offY, BLINDS_TILT_OPEN);
                        };
                    } else {
                        setTimeout(() => {
                            s.style.transition = `transform ${BLINDS_TILT_MS}ms ease-in`;
                            setSlatTransform(s, 0, BLINDS_TILT_OPEN);
                            setTimeout(() => {
                                s.style.transition = `transform ${BLINDS_DROP_MS}ms ease-in`;
                                setSlatTransform(s, offY, BLINDS_TILT_OPEN);
                            }, BLINDS_TILT_MS * 0.5);
                        }, delay);
                    }
                });

                const openTotal = (n - 1) * BLINDS_STAGGER_MS + BLINDS_TILT_MS + BLINDS_DROP_MS + 60;
                setTimeout(() => {
                    el.classList.add('hidden');
                    el.classList.remove('is-open', 'blinds-opening');
                    el.setAttribute('aria-hidden', 'true');
                }, openTotal);
            }, BLINDS_HOLD_MS);
        }, closeTotal);
    }

// Обработчик нажатия кнопки "В бой" на карточке подготовки к уровню
    if (btnStartMatch3) {
        btnStartMatch3.addEventListener('click', () => {
            if (window.GameState && !window.GameState.canPlayLevel()) {
                const cd = window.GameState.getLifeRegenLabel ? window.GameState.getLifeRegenLabel() : "";
                pulseToast(cd
                    ? `Нет жизней ❤️. Следующая через ${cd}`
                    : "Нет жизней ❤️.");
                return;
            }

            // Списываем или покупаем выбранные пре-бустеры перед началом раунда
            ['rainbow', 'combo', 'doublePlanes'].forEach(type => {
                if (selectedPreBoosters[type] && window.GameState) {
                    window.GameState.useOrBuyPreBooster(type, 500);
                }
            });

            // Жалюзи из layout (code 29) — до кота/пре-бустеров
            prepareBlindGridFromLayout();
            // ПРИМЕНЯЕМ И ПЛЮСУЕМ ВЫБРАННЫЕ БУСТЕРЫ К КАРТЕ ПОЛЯ ПЕРЕД СТАРТОМ!
            applySelectedPreBoosters();
            // Подарок кота: бустеры с серии побед (layout → buildInitialGrid)
            applyCatGiftBoosters();

            // Закрываем пре-экран
            if (overlayPreLevel) overlayPreLevel.classList.add('hidden');
            try { document.body.classList.remove('pre-level-open'); } catch (e) { /* ignore */ }

            const beginMatch = () => {
                cancelVictorySequence();
                if (window.showScreen) window.showScreen('screenMatch3');
                try { if (window.BPTrack) window.BPTrack.start(currentLevelId, campaignLevel && campaignLevel.moves); } catch (e) { /* ignore */ }

                // Полностью обнуляем все показатели раунда + runtime-замки
                hearts = 0;
                boxesBroken = 0;
                iceMelted = 0;
                chainsBroken = 0;
                donutsCollected = 0;
                vasesBroken = 0;
                cookiesBroken = 0;
                cherriesCollected = 0;
                nutsBroken = 0;
                ringsCollected = 0;
                applesCollected = 0;
                stoneFiguresCreated = 0;
                iviesCleared = 0;
                plaidsCleared = 0;
                if (dualGoals && dualGoals.length) {
                    dualGoals.forEach(g => { g.got = 0; });
                }
                carpetLifetime = 0;
                resetMatchRuntime();
                // СТРАХОВКА: восстанавливаем слои из снимка карточки этого уровня —
                // любой путь старта матча получает ровно состояние этого уровня,
                // а не остатки предыдущего (см. комментарий к __levelLayersSnapshot).
                const snap = window.__levelLayersSnapshot;
                if (snap) {
                    carpetGrid = snap.carpetGrid.map(r => r.slice());
                    oilGrid = snap.oilGrid.map(r => r.slice());
                    ceramicGrid = snap.ceramicGrid.map(r => r.slice());
                    iceGrid = snap.iceGrid.map(r => r.slice());
                    chainGrid = snap.chainGrid.map(r => r.slice());
                    chainBlockGrid = snap.chainBlockGrid.map(r => r.slice());
                    jellyGrid = snap.jellyGrid.map(r => r.slice());
                    jellyCherry = snap.jellyCherry.map(r => r.slice());
                    jellyBombGrid = snap.jellyBombGrid.map(r => r.slice());
                    wallH = snap.wallH.map(r => r.slice());
                    wallV = snap.wallV.map(r => r.slice());
                    blindGrid = snap.blindGrid.map(r => r.slice());
                }
                levelMovesMade = 0;
                levelAttemptActive = true;
                // СЮЖЕТ→ВЫЛАЗКА: заряды критов и подсветка хода (ходы не трогаем)
                if (window.StoryMods && window.StoryMods.armOpening) {
                    window.StoryMods.armOpening(currentLevelId);
                }

                refreshActiveBoostersHUD();

                moves = START_MOVES;
                buildInitialGrid();
                scheduleCarpetRedraw(50);
                // Предопределённые фишки (L6 и др.)
                if (window.__levelChipLayout) {
                    applyChipLayout(window.__levelChipLayout);
                }
                // L6 скролл: окно 9 колонок + 1-я фаза после сборки DOM
                if (window.__isScrollField) {
                    window.__viewColOffset = 0;
                    window.__currentPhase = 0;
                    syncGridDimensions(); // viewport + width (перебивает #board width:100% !important)
                    applyScrollTransform();
                }
                updateMatch3HUD();
                // L1–L6: туториалы
                // Сброс L1-флага бустеров (кроме старта именно 1-го уровня)
                if (currentLevelId !== 1) {
                    try { document.body.classList.remove('m3-l1-no-boosters'); } catch (e) { /* ignore */ }
                }
                // Отменить отложенные forceBrighten от клика «В бой» / cleanup:
                // иначе они сносят tut-highlight → поле некликабельно на старте.
                cancelPendingTileBrighten();
                // РЕЗЕРВНОЕ ОБУЧЕНИЕ (второй слой): настройка «Обучающие подсказки» должна
                // гасить и уроки на уровнях, а не только карточки перед главой.
                // Иначе игрок выключает подсказки, а ему всё равно показывают обучение.
                let _levelTutorialsOn = true;
                try { _levelTutorialsOn = localStorage.getItem('poacher_tutorials_enabled') !== '0'; } catch (e) { /* ignore */ }
                if (!_levelTutorialsOn) {
                    if (tutorialState) endTutorialCleanup();
                    tutorialState = null;
                    showTutorialUI(null);
                    const _panelNoTut = document.getElementById('m3BoosterPanel');
                    if (_panelNoTut) _panelNoTut.classList.remove('tut-boosters-hidden');
                    try { document.body.classList.remove('m3-l1-no-boosters'); } catch (e) { /* ignore */ }
                } else if (currentLevelId === 1) {
                    startLevel1Tutorial();
                } else if (currentLevelId === 2) {
                    startLevel2Tutorial();
                } else if (currentLevelId === 3) {
                    startLevel3Tutorial();
                } else if (currentLevelId === 4) {
                    startLevel4Tutorial();
                } else if (currentLevelId === 5) {
                    startLevel5Tutorial();
                } else if (currentLevelId === 6) {
                    startLevel6Tutorial();
                } else if (currentLevelId === 9) {
                    startLevel9Tutorial();
                } else if (currentLevelId === 12) {
                    startLevel12Tutorial();
                } else if (currentLevelId === 15) {
                    startLevel9Tutorial();
                } else if (currentLevelId === 27 && (!campaignLevel || campaignLevel.tutorial)) {
                    startLevel27Tutorial();
                } else {
                    tutorialState = null;
                    showTutorialUI(null);
                    const panel = document.getElementById('m3BoosterPanel');
                    if (panel) panel.classList.remove('tut-boosters-hidden');
                    try { document.body.classList.remove('m3-l1-no-boosters'); } catch (e) { /* ignore */ }
                }
                // L16: фиксируем пуговицы на центральном острове после построения сетки
                if (currentLevelId === 16) {
                    seedLevel16HGrid();
                }
                if (catGiftPendingCount > 0) {
                    setTimeout(() => {
                        pulseToast(catGiftPendingCount >= 3
                            ? '🐱 Кот высыпал 3 бонуса на поле!'
                            : `🐱 Подарок кота: ×${catGiftPendingCount}`);
                    }, 350);
                }
                // если часть в очереди — досыпать после стартовой усадки
                if (catGiftQueue.length) {
                    setTimeout(() => {
                        if (drainCatGiftQueue()) {
                            setBoardTileAnim(false);
                            compactAllColumns();
                            setBoardTileAnim(true);
                        }
                    }, 900);
                }
                const tip = document.getElementById('m3FooterTip');
                if (tip) {
                    const guideTip = window.getLevelTip && window.getLevelTip(currentLevelId);
                    if (campaignLevel && guideTip) {
                        tip.textContent = guideTip;
                    } else if (guideTip) {
                        tip.innerHTML = emojisToImages('💡 ' + guideTip);
                    } else {
                        const gLabel = { down: '↓', up: '↑', left: '←', right: '→' }[gravityDir] || '↓';
                        const zonesLabel = (gravityZones && gravityZones.length)
                            ? gravityZones.map(z => ({ down: '↓', up: '↑', left: '←', right: '→' }[z.dir] || '↓')).join(' ')
                            : '';
                        tip.textContent =
                            `Собери 3+ · 4+ → бустеры · комбо · ${levelColorCount} цвета` +
                            (zonesLabel
                                ? ` · гравитация ${zonesLabel}`
                                : (gravityDir && gravityDir !== 'down' ? ` · гравитация ${gLabel}` : ''));
                    }
                }

                // Блокируем ввод, пока фишки падают на старт
                busy = true;
                setTimeout(() => {
                    // Стартовый добор: если после спавна уже есть матчи — разберём
                    // (на L1/L2 туториал уже посеял доску — не решембл)
                    busy = false;
                    if (isTutorialLocked()) {
                        resetHintTimer();
                        return;
                    }
                    const boot = analyzeMatches();
                    const hasBoot = boot.bombs.length || boot.rockets.length ||
                        boot.rainbows.length || boot.squares.length || boot.normalCells.size;
                    if (hasBoot) {
                        applyResolutionFull(boot);
                    } else {
                        resetHintTimer();
                        if (!findValidSwapMove()) reshuffleBoard();
                    }
                }, (ROWS - 1) * 35 + 30 + 280 + 120);
            };

            // L2 (+остальные): короткие театральные шторки → поле
            playLoadingCurtain(beginMatch);
        });
    }

    // Находим самую нижнюю активную ячейку для конкретной колонки
    function getLowestPlayableRow(c) {
        for (let r = ROWS - 1; r >= 0; r--) {
            if (isPlayableCell(r, c)) return r;
        }
        return -1;
    }

    // ======================================================================
    // ТУТОРИАЛ УРОВНЯ 1 (портрет / 6×6 / принудительный первый свайп)
    // ======================================================================
    function isTutorialLocked() {
        return !!(tutorialState && (
            tutorialState.phase === 'force_swap' ||
            tutorialState.phase === 'l2_match4' ||
            tutorialState.phase === 'l2_launch' ||
            tutorialState.phase === 'l2_match4b' ||
            tutorialState.phase === 'l2_doubletap' ||
            tutorialState.phase === 'l3_match_t' ||
            tutorialState.phase === 'l3_launch' ||
            tutorialState.phase === 'l3_wait' ||
            tutorialState.phase === 'l3_match_l' ||
            tutorialState.phase === 'l3_doubletap' ||
            tutorialState.phase === 'l4_match_sq' ||
            tutorialState.phase === 'l4_launch' ||
            tutorialState.phase === 'l4_match_sq2' ||
            tutorialState.phase === 'l4_doubletap' ||
            tutorialState.phase === 'l4_wait' ||
            tutorialState.phase === 'l5_moves_info' ||
            tutorialState.phase === 'l5_match5' ||
            tutorialState.phase === 'l5_activate' ||
            tutorialState.phase === 'l6_match1' ||
            tutorialState.phase === 'l6_match2' ||
            tutorialState.phase === 'l6_plane' ||
            tutorialState.phase === 'l6_bomb_dt' ||
            tutorialState.phase === 'l8_chain1' ||
            tutorialState.phase === 'l8_chain2' ||
            tutorialState.phase === 'l8_rocket' ||
            tutorialState.phase === 'l9_pick_hammer' ||
            tutorialState.phase === 'l9_hammer_hit' ||
            tutorialState.phase === 'l27_pick_glove' ||
            tutorialState.phase === 'l27_glove_swap' ||
            tutorialState.phase === 'l12_jelly'
        ));
    }

    function forceTileTypeAt(r, c, type) {
        if (!isPlayableCell(r, c)) return;
        let t = grid[r] && grid[r][c];
        if (!t || t._dead) {
            t = createTile(r, c, type, r);
            grid[r][c] = t;
            applySpecialClass(t);
        } else {
            t.type = type;
            t.boxLayers = 0;
            if (t.inner) {
                // Бустеры с CSS-артом в фоне .tile-inner — без мини-иконки (иначе дубль)
                const cssArtBooster = ['bomb', 'rocketRow', 'rocketCol', 'plane', 'rainbow'].includes(type);
                if ((isNormalColor(type) && !isSpecial(type) && type !== 'donut') || cssArtBooster) {
                    t.inner.innerHTML = '';
                } else {
                    t.inner.innerHTML = iconHtml(type, 0);
                }
            }
            applySpecialClass(t);
        }
    }

    function ensureChainAt(r, c, layers) {
        layers = layers | 0 || 1;
        if (!isPlayableCell(r, c)) return;
        if (!chainGrid[r]) return;
        chainGrid[r][c] = layers;
        const t = grid[r] && grid[r][c];
        if (!t || t._dead) return;
        t.chained = true;
        t.chainedLayers = layers;
        applySpecialClass(t);
    }

    /**
     * L8 шаг 1: матч с 🧄 в цепи (левая сторона кольца).
     * Свап (3,1) ❤️ ↔ (4,1) 🧄 → ряд (3,0–2) garlic, (3,2) в цепи.
     */
    function seedLevel8StepChain1() {
        // центр газон
        [[3, 3], [3, 4], [4, 3], [4, 4]].forEach(([r, c]) => {
            if (carpetGrid[r]) carpetGrid[r][c] = true;
            const el = document.querySelector(`.grid-cell[data-pos="${r},${c}"]`);
            if (el) applyCarpetClass(el, r, c);
        });
        forceTileTypeAt(3, 0, 'garlic');
        forceTileTypeAt(3, 1, 'heart');
        forceTileTypeAt(3, 2, 'garlic'); // в цепи (кольцо)
        forceTileTypeAt(4, 1, 'garlic');
        ensureChainAt(3, 2, 1);
        // чистка лишних garlic
        [[2, 0], [2, 1], [2, 2], [4, 0], [4, 2], [3, 5]].forEach(([r, c]) => {
            if (!isPlayableCell(r, c)) return;
            if (grid[r] && grid[r][c] && grid[r][c].type === 'garlic' && !(r === 3 && c === 2) && !(r === 4 && c === 1) && !(r === 3 && c === 0)) {
                forceTileTypeAt(r, c, 'bullet');
            }
        });
        tutorialState = {
            level: 8,
            phase: 'l8_chain1',
            forced: { r1: 3, c1: 1, r2: 4, c2: 1 },
            firstMoveDone: false,
            handDir: 'down',
            highlightCells: [[3, 0], [3, 1], [3, 2], [4, 1]]
        };
    }

    /** L8 шаг 2: ещё один матч — снять цепь сверху кольца */
    function seedLevel8StepChain2() {
        forceTileTypeAt(2, 1, 'garlic');
        forceTileTypeAt(2, 2, 'heart');
        forceTileTypeAt(2, 3, 'garlic'); // в цепи
        forceTileTypeAt(1, 2, 'garlic');
        ensureChainAt(2, 3, 1);
        // ring left remains if any
        ensureChainAt(3, 2, 1);
        ensureChainAt(4, 2, 1);
        ensureChainAt(5, 2, 1);
        ensureChainAt(5, 3, 1);
        ensureChainAt(5, 4, 1);
        ensureChainAt(5, 5, 1);
        ensureChainAt(4, 5, 1);
        ensureChainAt(3, 5, 1);
        ensureChainAt(2, 4, 1);
        ensureChainAt(2, 5, 1);
        tutorialState = {
            level: 8,
            phase: 'l8_chain2',
            forced: { r1: 2, c1: 2, r2: 1, c2: 2 },
            firstMoveDone: false,
            handDir: 'up',
            highlightCells: [[2, 1], [2, 2], [2, 3], [1, 2]]
        };
    }

    /** L8: вертикальная ракета в col 4 через газон */
    function setupL8RocketStep() {
        // снять часть цепей на пути col 4 (кольцо)
        [2, 5].forEach(r => {
            const t = grid[r] && grid[r][4];
            if (t && t.chained) {
                t.chained = false;
                t.chainedLayers = 0;
                if (chainGrid[r]) chainGrid[r][4] = 0;
                recalcChainBlockBelow(r, 4);
                applySpecialClass(t);
            }
        });
        // ракета на газоне
        const rr = 3, cc = 4;
        forceTileTypeAt(rr, cc, 'rocketCol');
        const rocket = grid[rr][cc];
        if (rocket) {
            rocket.chained = false;
            rocket.chainedLayers = 0;
            if (chainGrid[rr]) chainGrid[rr][cc] = 0;
            recalcChainBlockBelow(rr, cc);
            applySpecialClass(rocket);
        }
        if (carpetGrid[rr]) carpetGrid[rr][cc] = true;
        const el = document.querySelector(`.grid-cell[data-pos="${rr},${cc}"]`);
        if (el) applyCarpetClass(el, rr, cc);

        // сосед для свапа (вниз, на газоне)
        let nr = 4, nc = 4;
        forceTileTypeAt(nr, nc, 'heart');
        const nt = grid[nr][nc];
        if (nt) {
            nt.chained = false;
            nt.chainedLayers = 0;
            if (chainGrid[nr]) chainGrid[nr][nc] = 0;
            recalcChainBlockBelow(nr, nc);
            applySpecialClass(nt);
        }
        if (carpetGrid[nr]) carpetGrid[nr][nc] = true;

        tutorialState = {
            level: 8,
            phase: 'l8_rocket',
            forced: { r1: rr, c1: cc, r2: nr, c2: nc },
            rocketId: rocket ? rocket.id : null,
            firstMoveDone: false,
            handDir: 'down',
            highlightCells: [[rr, cc], [nr, nc]]
        };
        showTutorialUI('l8_rocket');
    }

    /** Разбить 2×2 квадраты на доске (заменить 1 фишку в каждом) */
    function breakUpSquaresOnBoard() {
        if (ROWS < 2 || COLS < 2) return;
        const pool = NORMAL_COLORS();
        let any = true;
        while (any) {
            any = false;
            for (let r = 0; r < ROWS - 1; r++) {
                for (let c = 0; c < COLS - 1; c++) {
                    const t = grid[r] && grid[r][c];
                    if (!t || t._dead || isSpecial(t.type) || isNotMatchable(t.type)) continue;
                    const type = t.type;
                    if (grid[r][c+1] && !grid[r][c+1]._dead && grid[r][c+1].type === type &&
                        grid[r+1][c] && !grid[r+1][c]._dead && grid[r+1][c].type === type &&
                        grid[r+1][c+1] && !grid[r+1][c+1]._dead && grid[r+1][c+1].type === type) {
                        // Меняем правую-нижнюю на другой цвет из палитры
                        const other = pool.find(id => id !== type) || pool[0];
                        const tile = grid[r+1][c+1];
                        tile.type = other;
                        if (tile.inner) {
                            if (isNormalColor(other) && !isSpecial(other) && other !== 'donut') {
                                tile.inner.innerHTML = '';
                            } else {
                                tile.inner.innerHTML = iconHtml(other, 0);
                            }
                        }
                        applySpecialClass(tile);
                        any = true;
                    }
                }
            }
        }
    }

    /** Убрать готовые матчи (тройки/линии), не ломая клетки туториальной заготовки. */
    function breakUpRunsOnBoard(protectedCells) {
        const pool = NORMAL_COLORS();
        const prot = new Set();
        (protectedCells || []).forEach(([r, c]) => prot.add(key(r, c)));
        let guard = 0;
        let any = true;
        while (any && guard++ < 60) {
            any = false;
            const runs = collectRuns();
            for (const run of runs) {
                // Клетки для замены: любые НЕ защищённые
                const free = run.cells.filter(([r, c]) => !prot.has(key(r, c)));
                if (!free.length) continue; // весь матч — заготовка, не трогаем
                // приоритет — средняя свободная клетка линии
                const [tr, tc] = free[Math.floor(free.length / 2)];
                const tile = grid[tr] && grid[tr][tc];
                if (!tile || tile._dead || isSpecial(tile.type) || isNotMatchable(tile.type)) continue;
                const type = tile.type;
                const other = pool.find(id => id !== type) || pool[0];
                if (other === type) continue;
                tile.type = other;
                if (tile.inner) {
                    if (isNormalColor(other) && !isSpecial(other) && other !== 'donut') {
                        tile.inner.innerHTML = '';
                    } else {
                        tile.inner.innerHTML = iconHtml(other, 0);
                    }
                }
                applySpecialClass(tile);
                any = true;
                break; // после одной замены пересобрать runs
            }
        }
    }

    /** L1: предопределённое поле без готовых троек и 2×2 */
    function seedLevel1TutorialBoard() {
        // Вместо рандомной генерации используем эталонную разметку.
        // Паттерн 6×7, проверен: нет троек, нет 2×2, сбалансирован.
        // Маппинг абстрактных типов (GHSBP) на игровые:
        //   G → vial,  H → heart,  S → stake,  B → garlic,  P → bullet
        const layout = [
            ['vial',  'garlic','vial',  'stake', 'garlic','garlic','bullet'],
            ['stake', 'stake', 'heart', 'stake', 'bullet','vial',  'bullet'],
            ['bullet','vial',  'garlic','vial',  'heart', 'garlic','heart'],
            ['heart', 'garlic','bullet','vial',  'heart', 'bullet','stake'],
            ['bullet','vial',  'heart', 'garlic','vial',  'stake', 'heart'],
            ['stake', 'vial',  'stake', 'garlic','heart', 'stake', 'vial' ]
        ];

        for (let r = 0; r < ROWS && r < layout.length; r++) {
            for (let c = 0; c < COLS && c < layout[r].length; c++) {
                if (isPlayableCell(r, c)) {
                    forceTileTypeAt(r, c, layout[r][c]);
                }
            }
        }

        // Фиксим палитру — чтобы новые падающие фишки совпадали с предопределёнными
        levelColorIds = ['vial', 'heart', 'stake', 'garlic', 'bullet'];
        levelColorCount = 5;

        // Финальная зачистка: убеждаемся что нет 2×2 квадратов
        breakUpSquaresOnBoard();

        // Туториал: подсвечиваем пару (4,3)↔(4,4).
        // После свапа: (4,3)=vial (из (4,4)) → колонка 3: vial на (2,3)+(3,3)+(4,3) — тройка!
        tutorialState = {
            level: 1,
            phase: 'force_swap',
            forced: { r1: 4, c1: 3, r2: 4, c2: 4 },
            highlightCells: [[2, 3], [3, 3], [4, 3], [4, 4]],
            firstMoveDone: false
        };
        // showTutorialUI будет вызван из startLevel1Tutorial (с задержкой 400ms)
    }

    /**
     * L2: 4 ❤️ горизонталь → rocketCol; запуск; 4 🧪 вертикаль → rocketRow; дабл-тап.
     * Поле plus8 (8×8 плюс, 52 кл). Цели: 🫀 + 🗡️.
     */
    /** L2: полная предопределённая доска (plus8, 52 кл, 5 цветов) — раскладка игрока.
     * Цифры: 0=heart, 1=bullet, 2=garlic, 3=stake, 4=vial; '-' = дырка.
     *   r0: 010023   r1: 141404   r2: 224234   r3: 33420103
     *   r4: 020--204 r5: 14230310 r6: 113210   r7: 331231
     * Свап (2,3) ↔ (3,3) → ряд 2: 🧄 на (2,1..2,4) — 4 в ряд → rocketCol.
     * Раскладка проверена: до свапа нет матчей/2×2,
     * после свапа ровно один матч (горизонтальный 4-garlic). */
    function seedLevel2TutorialBoard() {
        const layout = [
            [null,    'heart', 'bullet','heart', 'heart', 'garlic','stake', null   ],
            [null,    'bullet','vial',  'bullet','vial',  'heart', 'vial',  null   ],
            [null,    'garlic','garlic','vial',  'garlic','stake', 'vial',  null   ],
            ['stake', 'stake', 'vial',  'garlic','heart', 'bullet','heart', 'stake'],
            ['heart', 'garlic','heart', null,    null,    'garlic','heart', 'vial' ],
            ['bullet','vial',  'garlic','stake', 'heart', 'stake', 'bullet','heart'],
            [null,    'bullet','bullet','stake', 'garlic','bullet','heart', null   ],
            [null,    'stake', 'stake', 'bullet','garlic','stake', 'bullet',null   ]
        ];

        for (let r = 0; r < ROWS && r < layout.length; r++) {
            for (let c = 0; c < COLS && c < layout[r].length; c++) {
                if (layout[r][c] && isPlayableCell(r, c)) {
                    forceTileTypeAt(r, c, layout[r][c]);
                }
            }
        }

        // Фиксим палитру — чтобы новые падающие фишки совпадали с предопределёнными
        levelColorIds = ['heart', 'stake', 'garlic', 'vial', 'bullet'];
        levelColorCount = 5;

        // Финальная зачистка: убеждаемся что нет 2×2 квадратов
        breakUpSquaresOnBoard();

        tutorialState = {
            level: 2,
            phase: 'l2_match4',
            forced: { r1: 2, c1: 3, r2: 3, c2: 3 },
            // будущий матч (4 чеснока в ряду 2)
            highlightCells: [[2, 1], [2, 2], [2, 3], [2, 4]],
            firstMoveDone: false,
            handDir: 'down'
        };
    }

    /** L2 шаг 4b: та же фиксированная раскладка игрока — собираем вторую Ракету.
     * Свап (5,6) ↔ (5,7) → столбец 7 (c6): 🫀 на (3,6..6,6) — 4 в ряд → rocketRow.
     * Раскладка проверена: до свапа нет матчей/2×2,
     * после свапа ровно один матч (вертикальный 4-heart). */
    function seedLevel2StepMatch4b() {
        const layout = [
            [null,    'heart', 'bullet','heart', 'heart', 'garlic','stake', null   ],
            [null,    'bullet','vial',  'bullet','vial',  'heart', 'vial',  null   ],
            [null,    'garlic','garlic','vial',  'garlic','stake', 'vial',  null   ],
            ['stake', 'stake', 'vial',  'garlic','heart', 'bullet','heart', 'stake'],
            ['heart', 'garlic','heart', null,    null,    'garlic','heart', 'vial' ],
            ['bullet','vial',  'garlic','stake', 'heart', 'stake', 'bullet','heart'],
            [null,    'bullet','bullet','stake', 'garlic','bullet','heart', null   ],
            [null,    'stake', 'stake', 'bullet','garlic','stake', 'bullet',null   ]
        ];

        for (let r = 0; r < ROWS && r < layout.length; r++) {
            for (let c = 0; c < COLS && c < layout[r].length; c++) {
                if (layout[r][c] && isPlayableCell(r, c)) {
                    forceTileTypeAt(r, c, layout[r][c]);
                }
            }
        }

        // Фиксим палитру — чтобы новые падающие фишки совпадали с предопределёнными
        levelColorIds = ['heart', 'stake', 'garlic', 'vial', 'bullet'];
        levelColorCount = 5;

        // Финальная зачистка: убеждаемся что нет 2×2 квадратов
        breakUpSquaresOnBoard();

        tutorialState = {
            level: 2,
            phase: 'l2_match4b',
            forced: { r1: 5, c1: 6, r2: 5, c2: 7 },
            // будущий матч (4 сердца в столбце 7)
            highlightCells: [[3, 6], [4, 6], [5, 6], [6, 6]],
            firstMoveDone: false,
            handDir: 'right'
        };
    }

    function findTutorialRocket() {
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                const t = grid[r] && grid[r][c];
                if (t && (t.type === 'rocketCol' || t.type === 'rocketRow') && !t._dead) return t;
            }
        }
        return null;
    }

    function findTutorialBomb() {
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                const t = grid[r] && grid[r][c];
                if (t && t.type === 'bomb' && !t._dead) return t;
            }
        }
        return null;
    }

    /**
     * L3 шаг 1: предопределённая доска «сердце» (heartTall, 63 кл) с заготовкой T.
     * Цифры раскладки Настюли: 0=heart 🫀, 1=bullet 🔫, 2=garlic 🧄, 3=stake 🗡️, 4=vial 🧪.
     * Свап (4,2) ❤️ ↔ (3,2) 🗡️ → после: T из 5 🗡️ (4,1)+(4,2)+(4,3)+(5,2)+(6,2) → бомба.
     * Проверено симуляцией: до свапа нет матчей/2×2, после свапа ровно один матч (T → бомба).
     * От раскладки Настюли изменено 15 клеток (заготовка T + фиксы коллизий).
     */
    function seedLevel3TutorialBoard() {
        const L = n => ['heart', 'bullet', 'garlic', 'stake', 'vial'][n];
        // Раскладка Настюли как есть (без правок): свап (0,5)🔫↔(1,5)🧄
        // даёт Г из 5 🔫: (1,5)(1,6)(1,7) + (1,5)(2,5)(3,5).
        const layout = [
            [null, null, null, null, L(3), L(1), L(2), null],
            [null, null, null, L(0), L(0), L(2), L(1), L(1)],
            [null, null, null, L(1), L(0), L(1), L(4), L(3)],
            [null, L(2), L(0), L(1), L(2), L(1), L(3), L(4)],
            [L(0), L(4), L(2), L(0), L(2), L(0), L(2), L(2)],
            [L(2), L(2), L(1), L(2), L(1), L(0), L(4), null],
            [L(0), L(1), L(2), L(0), L(0), L(3), L(0), L(2)],
            [null, L(0), L(3), L(2), L(2), L(1), L(0), L(4)],
            [null, null, null, L(1), L(4), L(0), L(2), L(0)],
            [null, null, null, L(1), L(3), L(3), L(0), L(3)],
            [null, null, null, null, L(2), L(1), L(4), null]
        ];

        for (let r = 0; r < ROWS && r < layout.length; r++) {
            for (let c = 0; c < COLS && c < layout[r].length; c++) {
                if (layout[r][c] && isPlayableCell(r, c)) {
                    forceTileTypeAt(r, c, layout[r][c]);
                }
            }
        }

        // Фиксим палитру — чтобы новые падающие фишки совпадали с предопределёнными
        levelColorIds = ['heart', 'bullet', 'garlic', 'stake', 'vial'];
        levelColorCount = 5;

        tutorialState = {
            level: 3,
            phase: 'l3_match_t',
            forced: { r1: 0, c1: 5, r2: 1, c2: 5 },
            firstMoveDone: false,
            handDir: 'down',
            highlightCells: [[1, 5], [2, 5], [3, 5], [1, 6], [1, 7], [0, 5]]
        };
    }

    /** L3 шаг 2: свап бомбы с соседом — бомба взрывается (как у ракеты на L2) */
    function setupL3LaunchStep() {
        const bomb = findTutorialBomb();
        if (!bomb) {
            tutorialState = { level: 3, phase: 'free' };
            showTutorialUI('free');
            const panel = document.getElementById('m3BoosterPanel');
            if (panel) panel.classList.remove('tut-boosters-hidden');
            return;
        }
        // сосед справа (или слева), обычная фишка — чтобы свап активировал бомбу
        let nr = bomb.row, nc = bomb.col + 1;
        if (!isPlayableCell(nr, nc) || !grid[nr][nc] || !isPlayerMovable(grid[nr][nc])) {
            nr = bomb.row;
            nc = bomb.col - 1;
        }
        if (!isPlayableCell(nr, nc) || !grid[nr][nc]) {
            // нет соседа — учим дабл-тапом
            tutorialState = {
                level: 3,
                phase: 'l3_doubletap',
                bombId: bomb.id,
                firstMoveDone: false,
                handDir: 'tap'
            };
            showTutorialUI('l3_doubletap');
            return;
        }
        if (isSpecial(grid[nr][nc].type)) forceTileTypeAt(nr, nc, 'garlic');
        tutorialState = {
            level: 3,
            phase: 'l3_launch',
            forced: { r1: bomb.row, c1: bomb.col, r2: nr, c2: nc },
            bombId: bomb.id,
            firstMoveDone: false,
            handDir: nc > bomb.col ? 'right' : 'left',
            highlightCells: [[bomb.row, bomb.col], [nr, nc]]
        };
        showTutorialUI('l3_launch');
    }

    function setupL3DoubleTapStep() {
        // Дабл-тап учим именно по бомбе, созданной в l3_match_l — «какую изучили,
        // ту и бабахаем». Если она исчезла (каскад) — берём любую с поля.
        let bomb = null;
        const savedId = tutorialState && tutorialState.createdBombId;
        if (savedId) bomb = findTileById(savedId);
        if (!bomb) bomb = findTutorialBomb();
        if (!bomb) {
            tutorialState = { level: 3, phase: 'free' };
            showTutorialUI('free');
            const panel = document.getElementById('m3BoosterPanel');
            if (panel) panel.classList.remove('tut-boosters-hidden');
            return;
        }
        tutorialState = {
            level: 3,
            phase: 'l3_doubletap',
            bombId: bomb.id,
            firstMoveDone: false,
            handDir: 'tap'
        };
        showTutorialUI('l3_doubletap');
    }

    function findTutorialPlane() {
        // L4: только самолётик, который создал НАШ квадрат (createdPlaneId / planeId).
        // Не первый попавшийся: каскад/рефилл могли наделать ещё.
        if (tutorialState && tutorialState.level === 4) {
            const ids = [tutorialState.createdPlaneId, tutorialState.planeId];
            for (let i = 0; i < ids.length; i++) {
                const id = ids[i];
                if (id == null) continue;
                const t = findTileByIdOnBoard(id);
                if (t && t.type === 'plane' && !t._dead) return t;
            }
            // Во время шагов активации/ожидания — без fallback на «любой» самолётик.
            // Иначе рука/подсветка прыгают на чужой plane с каскада.
            const p = tutorialState.phase;
            if (p === 'l4_launch' || p === 'l4_doubletap' || p === 'l4_wait') {
                return null;
            }
        } else if (tutorialState) {
            const ids = [tutorialState.createdPlaneId, tutorialState.planeId];
            for (let i = 0; i < ids.length; i++) {
                const id = ids[i];
                if (id == null) continue;
                const t = findTileByIdOnBoard(id);
                if (t && t.type === 'plane' && !t._dead) return t;
            }
        }
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                const t = grid[r] && grid[r][c];
                if (t && t.type === 'plane' && !t._dead) return t;
            }
        }
        return null;
    }

    /** Правда, если свап (r1,c1)↔(r2,c2) на ТЕКУЩЕМ поле образует бомбу L/T
     *  (пересечение горизонтального и вертикального матча одного цвета, ≥5 клеток).
     *  Используется для выбора запасного свапа второго урока L3: каскад от первого
     *  взрыва может случайно собрать самолётик, фишки перепадают — и основная
     *  Т-заготовка (5,3)↔(5,2) ломается. Тогда показываем запасной свап. */
    function swapCreatesBomb(r1, c1, r2, c2) {
        const a = grid[r1] && grid[r1][c1];
        const b = grid[r2] && grid[r2][c2];
        if (!a || !b || a._dead || b._dead) return false;
        if (isNotMatchable(a.type) || isNotMatchable(b.type)) return false;
        const ta = a.type, tb = b.type;
        a.type = tb; b.type = ta;
        try {
            const runs = collectRuns();
            for (const h of runs) {
                if (h.dir !== 'h') continue;
                for (const v of runs) {
                    if (v.dir !== 'v' || v.type !== h.type) continue;
                    const shared = h.cells.find(hc => v.cells.some(vc => vc[0] === hc[0] && vc[1] === hc[1]));
                    if (!shared) continue;
                    if (dedupeCells(h.cells.concat(v.cells)).length >= 5) return true;
                }
            }
            return false;
        } finally {
            a.type = ta; b.type = tb;
        }
    }

    /**
     * L4: предопределённое поле 9×10 (52 кл) — раскладка Настюли.
     * Цифры: 0=heart 🫀, 1=bullet 🔫, 2=garlic 🧄, 3=stake 🗡️, 4=vial 🧪.
     * Обучение 1 (строки 2–4): свап (1,6) 🗡️ ↔ (2,6) 🧄 →
     *   2×2 🗡️ в (2,5)(2,6)(3,5)(3,6) → самолётик.
     * Раскладка проверена: до свапа нет матчей/2×2, после — ровно один 2×2.
     */
    function seedLevel4TutorialBoard() {
        const L = n => ['heart', 'bullet', 'garlic', 'stake', 'vial'][n];
        const layout = [
            [null, null, null, null, L(0), L(0), null, null, null, null],
            [L(0), L(0), null, L(1), L(3), L(1), L(3), null, L(0), L(0)],
            [L(2), L(0), null, L(2), L(4), L(3), L(2), null, L(0), L(1)],
            [L(0), null, null, L(0), L(2), L(3), L(3), null, null, L(0)],
            [null, null, null, L(4), L(0), L(1), L(2), null, null, null],
            [L(0), null, null, L(0), L(2), L(3), L(2), null, null, L(0)],
            [L(3), L(0), null, L(3), L(4), L(1), L(3), null, L(0), L(2)],
            [L(0), L(0), null, L(4), L(1), L(4), L(1), null, L(0), L(0)],
            [null, null, null, null, L(1), L(1), null, null, null, null]
        ];

        for (let r = 0; r < ROWS && r < layout.length; r++) {
            for (let c = 0; c < COLS && c < layout[r].length; c++) {
                if (layout[r][c] && isPlayableCell(r, c)) {
                    forceTileTypeAt(r, c, layout[r][c]);
                }
            }
        }

        // Фиксим палитру — чтобы новые падающие фишки совпадали с предопределёнными
        levelColorIds = ['vial', 'bullet', 'stake', 'garlic', 'heart'];
        levelColorCount = 5;

        // Финальная зачистка: убеждаемся что нет 2×2 квадратов
        breakUpSquaresOnBoard();

        // Обучение 1: свап (1,6) ↔ (2,6) → 2×2 🗡️ в (2,5)(2,6)(3,5)(3,6)
        tutorialState = {
            level: 4,
            squareAt: [2, 5], // верхний-левый угол нашего квадрата 2×2
            phase: 'l4_match_sq',
            forced: { r1: 1, c1: 6, r2: 2, c2: 6 },
            firstMoveDone: false,
            handDir: 'down',
            highlightCells: [[1, 6], [2, 5], [2, 6], [3, 5], [3, 6]]
        };
    }

    /**
     * L4 шаг 2: поле НЕ пересобираем — раскладка Настюли уже на доске.
     * Самолётик из обучения 1 унёс лишь несколько фишек (взлёт + ~3 цели),
     * поэтому для обучения 2 достаточно точечно гарантировать квадрат:
     * (7,4)(7,5)(8,4)(8,5) = 🔫, партнёр для свапа (6,5) = 🔫, (7,5) = 🧪.
     */
    function seedLevel4StepMatchSq2() {
        forceTileTypeAt(7, 4, 'bullet');
        forceTileTypeAt(7, 5, 'vial');
        forceTileTypeAt(8, 4, 'bullet');
        forceTileTypeAt(8, 5, 'bullet');
        forceTileTypeAt(6, 5, 'bullet');
        // Обучение 2: свап (6,5) ↔ (7,5) → 2×2 🔫 в (7,4)(7,5)(8,4)(8,5)
        tutorialState = {
            level: 4,
            squareAt: [7, 4], // верхний-левый угол нашего квадрата 2×2
            phase: 'l4_match_sq2',
            forced: { r1: 6, c1: 5, r2: 7, c2: 5 },
            firstMoveDone: false,
            handDir: 'down',
            highlightCells: [[6, 5], [7, 4], [7, 5], [8, 4], [8, 5]]
        };
    }

    function setupL4LaunchStep(retryCount) {
        // phase сейчас l4_wait — findTutorialPlane берёт только createdPlaneId/planeId
        const plane = findTutorialPlane();
        if (!plane) {
            // самолётик ещё падает / id не успел — повторяем
            if (!retryCount || retryCount < 6) {
                setTimeout(() => setupL4LaunchStep((retryCount || 0) + 1), 200);
                return;
            }
            tutorialState = { level: 4, phase: 'free' };
            showTutorialUI('free');
            return;
        }
        const planeId = plane.id;
        // свап вниз с красным бантом
        let nr = plane.row + 1, nc = plane.col;
        if (!isPlayableCell(nr, nc) || !grid[nr][nc] || !isPlayerMovable(grid[nr][nc])) {
            nr = plane.row - 1;
            nc = plane.col;
        }
        if (!isPlayableCell(nr, nc) || !grid[nr][nc]) {
            tutorialState = {
                level: 4,
                phase: 'l4_doubletap',
                createdPlaneId: planeId,
                planeId: planeId,
                firstMoveDone: false,
                handDir: 'tap'
            };
            showTutorialUI('l4_doubletap');
            return;
        }
        forceTileTypeAt(nr, nc, 'heart');
        // цель 🧪 для самолёта
        if (!findTutorialVialTarget(plane.row, plane.col)) {
            const spots = [[1, 1], [1, 6], [6, 1], [6, 6], [5, 1], [2, 6]];
            for (const [r, c] of spots) {
                if (isPlayableCell(r, c) && !(r === plane.row && c === plane.col) && !(r === nr && c === nc)) {
                    forceTileTypeAt(r, c, 'vial');
                    break;
                }
            }
        }
        tutorialState = {
            level: 4,
            phase: 'l4_launch',
            forced: { r1: plane.row, c1: plane.col, r2: nr, c2: nc },
            createdPlaneId: planeId,
            planeId: planeId,
            firstMoveDone: false,
            handDir: nr > plane.row ? 'down' : 'up'
        };
        showTutorialUI('l4_launch');
    }

    function findTutorialVialTarget(exR, exC) {
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                if (r === exR && c === exC) continue;
                const t = grid[r] && grid[r][c];
                if (t && t.type === 'vial' && !t._dead) return t;
            }
        }
        return null;
    }

    function setupL4DoubleTapStep(retryCount) {
        // phase сейчас l4_wait — только наш createdPlaneId/planeId, без «рандомного» plane
        const plane = findTutorialPlane();
        if (!plane) {
            if (!retryCount || retryCount < 6) {
                setTimeout(() => setupL4DoubleTapStep((retryCount || 0) + 1), 200);
                return;
            }
            tutorialState = { level: 4, phase: 'free' };
            showTutorialUI('free');
            const panel = document.getElementById('m3BoosterPanel');
            if (panel) panel.classList.remove('tut-boosters-hidden');
            return;
        }
        if (!findTutorialVialTarget(plane.row, plane.col)) {
            forceTileTypeAt(1, 1, 'vial');
        }
        const planeId = plane.id;
        tutorialState = {
            level: 4,
            phase: 'l4_doubletap',
            createdPlaneId: planeId,
            planeId: planeId,
            firstMoveDone: false,
            handDir: 'tap'
        };
        showTutorialUI('l4_doubletap');
    }

    function findTutorialRainbow() {
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                const t = grid[r] && grid[r][c];
                if (t && t.type === 'rainbow' && !t._dead) return t;
            }
        }
        return null;
    }

    /**
     * L5: предопределённое поле 9×9 «микроб» (61 кл) — раскладка Настюли.
     * Цифры: 0=heart 🫀, 1=bullet 🔫, 2=garlic 🧄, 3=stake 🗡️, 4=vial 🧪.
     * Обучение: свап (4,4) 🔫 ↔ (3,4) 🫀 → 5 🫀 в ряд (4,2–6) → радуга.
     * До свапа матчей/2×2 нет; после — ровно один ряд из 5.
     */
    function seedLevel5TutorialBoard() {
        const L = n => ['heart', 'bullet', 'garlic', 'stake', 'vial'][n];
        // Только playable-клетки (null = дыра формы microbe9x9)
        const chips = [
            [null, null, 1, null, 2, null, 4, null, null], // 124
            [null, 3, 4, 3, 2, 1, 0, 3, null],             // 3432103
            [1, 4, 2, 2, 4, 0, 3, 4, 1],                   // 142240341
            [null, 1, 4, 3, 0, 3, 2, 2, null],             // 1430322
            [1, 3, 0, 0, 1, 0, 0, 4, 1],                   // 130010041
            [null, 4, 3, 0, 3, 1, 0, 2, null],             // 4303102
            [1, 2, 3, 4, 2, 4, 3, 0, 1],                   // 123424301
            [null, 0, 2, 3, 2, 3, 2, 0, null],             // 0232320
            [null, null, 1, null, 1, null, 1, null, null]  // 111
        ];

        for (let r = 0; r < ROWS && r < chips.length; r++) {
            for (let c = 0; c < COLS && c < chips[r].length; c++) {
                if (chips[r][c] != null && isPlayableCell(r, c)) {
                    forceTileTypeAt(r, c, L(chips[r][c]));
                }
            }
        }

        // Фиксим палитру — refill совпадает с предопределёнными
        levelColorIds = ['heart', 'bullet', 'garlic', 'stake', 'vial'];
        levelColorCount = 5;

        // Обучение: свап (4,4) ↔ (3,4) → 5 🫀 в (4,2)(4,3)(4,4)(4,5)(4,6)
        tutorialState = {
            level: 5,
            phase: 'l5_match5',
            forced: { r1: 4, c1: 4, r2: 3, c2: 4 },
            firstMoveDone: false,
            handDir: 'up',
            highlightCells: [[4, 2], [4, 3], [4, 4], [4, 5], [4, 6], [3, 4]]
        };
    }

    function setupL5ActivateStep() {
        const rainbow = findTutorialRainbow();
        if (!rainbow) {
            tutorialState = { level: 5, phase: 'free' };
            showTutorialUI('free');
            const panel = document.getElementById('m3BoosterPanel');
            if (panel) panel.classList.remove('tut-boosters-hidden');
            return;
        }
        // Сосед для свапа: НЕ перекрашиваем всё поле «для зрелищности».
        // Берём живую обычную фишку рядом; только если соседа нет / special —
        // один force на эту клетку (максимум 1 тайл, раскладка Настюли не ломается).
        const neighbors = [
            [rainbow.row - 1, rainbow.col],
            [rainbow.row + 1, rainbow.col],
            [rainbow.row, rainbow.col - 1],
            [rainbow.row, rainbow.col + 1]
        ];
        let nr = -1, nc = -1, partnerType = null;
        // 1) уже 🗡️ рядом — идеально под текст «синяя фишка»
        for (const [r, c] of neighbors) {
            if (!isPlayableCell(r, c) || !grid[r] || !grid[r][c] || grid[r][c]._dead) continue;
            const t = grid[r][c];
            if (t.type === 'stake' && isPlayerMovable(t)) {
                nr = r; nc = c; partnerType = 'stake'; break;
            }
        }
        // 2) любая обычная цветная рядом — оставляем как есть
        if (nr < 0) {
            for (const [r, c] of neighbors) {
                if (!isPlayableCell(r, c) || !grid[r] || !grid[r][c] || grid[r][c]._dead) continue;
                const t = grid[r][c];
                if (!isSpecial(t.type) && isPlayerMovable(t)) {
                    nr = r; nc = c; partnerType = t.type; break;
                }
            }
        }
        // 3) крайний случай — пустая/special: ставим ОДНУ 🗡️
        if (nr < 0) {
            for (const [r, c] of neighbors) {
                if (!isPlayableCell(r, c)) continue;
                nr = r; nc = c;
                forceTileTypeAt(nr, nc, 'stake');
                partnerType = 'stake';
                break;
            }
        }
        if (nr < 0) {
            tutorialState = { level: 5, phase: 'free' };
            showTutorialUI('free');
            return;
        }
        tutorialState = {
            level: 5,
            phase: 'l5_activate',
            forced: { r1: rainbow.row, c1: rainbow.col, r2: nr, c2: nc },
            rainbowId: rainbow.id,
            activateColor: partnerType,
            firstMoveDone: false,
            handDir: nr < rainbow.row ? 'up' : (nr > rainbow.row ? 'down' : (nc > rainbow.col ? 'right' : 'left'))
        };
        showTutorialUI('l5_activate');
    }

    /**
     * L6 шаг 1 (фаза 1 / cols 0–11): матч с фишкой на ковре.
     * Раскладка: (4,2) bullet на ковре, (4,3) heart, (4,4) bullet на ковре.
     * Свап (3,3) bullet ↔ (4,3) heart → три bullet (3,3)(4,2? no)
     * Лучше: горизонталь garlic на (1,4к)(1,5)(1,6к) — уже три G G B, не match.
     * Свап (4,3) heart ↔ (3,3) bullet: row4 Y R Y stays; col3: (3,3)Y (4,3)Y need third.
     * Проще: гарантируем матч на ковре точечно.
     * (1,4)Gк (1,5)G (2,6)Gк — не линия.
     * Ставим: (3,3)=garlic, (4,2)=garlic(к), (4,3)=heart, (4,4)=garlic(к),
     * свап (4,3)↔(3,3) → (4,2)(4,3)(4,4) garlic, два на ковре.
     */
    function seedLevel6StepMatch1() {
        // ковры фазы 1 уже из layout; подстраховка
        [[4, 2], [4, 4], [1, 4], [1, 6], [2, 6]].forEach(([r, c]) => {
            if (!isPlayableCell(r, c)) return;
            if (carpetGrid[r]) carpetGrid[r][c] = true;
            const el = document.querySelector(`.grid-cell[data-pos="${r},${c}"]`);
            if (el) applyCarpetClass(el, r, c);
        });
        forceTileTypeAt(4, 2, 'garlic');
        forceTileTypeAt(4, 3, 'heart');
        forceTileTypeAt(4, 4, 'garlic');
        forceTileTypeAt(3, 3, 'garlic'); // свап вниз на (4,3)
        // не дать лишний матч
        [[3, 2], [3, 4], [2, 3], [5, 3]].forEach(([r, c]) => {
            if (!isPlayableCell(r, c)) return;
            if (grid[r] && grid[r][c] && grid[r][c].type === 'garlic') forceTileTypeAt(r, c, 'bullet');
        });
        tutorialState = {
            level: 6,
            phase: 'l6_match1',
            forced: { r1: 3, c1: 3, r2: 4, c2: 3 },
            firstMoveDone: false,
            handDir: 'down',
            highlightCells: [[4, 2], [4, 3], [4, 4], [3, 3]]
        };
    }

    /** L6 шаг 2: ещё один матч на ковре (фаза 1) */
    function seedLevel6StepMatch2() {
        // (5,0) stake на ковре, (6,0) garlic, (6,1) stake, (6,2) stake на ковре
        // свап (5,0)↔(6,0): после — (6,0) stake между? 
        // Проще: (6,0)=heart, (5,0)=stake(к), (6,1)=stake, (6,2)=stake(к)
        // свап (6,0) heart ↔ (5,0) stake → (5,0)(6,1)(6,2) stake, два на ковре
        if (carpetGrid[5]) carpetGrid[5][0] = true;
        if (carpetGrid[6]) carpetGrid[6][2] = true;
        [[5, 0], [6, 2]].forEach(([r, c]) => {
            const el = document.querySelector(`.grid-cell[data-pos="${r},${c}"]`);
            if (el) applyCarpetClass(el, r, c);
        });
        forceTileTypeAt(5, 0, 'stake');
        forceTileTypeAt(6, 0, 'heart');
        forceTileTypeAt(6, 1, 'stake');
        forceTileTypeAt(6, 2, 'stake');
        [[4, 0], [7, 0], [5, 1], [7, 1], [7, 2], [5, 2]].forEach(([r, c]) => {
            if (!isPlayableCell(r, c)) return;
            if (grid[r] && grid[r][c] && grid[r][c].type === 'stake') forceTileTypeAt(r, c, 'bullet');
        });
        tutorialState = {
            level: 6,
            phase: 'l6_match2',
            forced: { r1: 6, c1: 0, r2: 5, c2: 0 },
            firstMoveDone: false,
            handDir: 'up',
            highlightCells: [[5, 0], [6, 0], [6, 1], [6, 2]]
        };
    }

    /** L6: посадить самолётик на газон и попросить активировать */
    function setupL6PlaneStep() {
        // найти клетку с газоном
        let cr = -1, cc = -1;
        for (let r = 0; r < ROWS && cr < 0; r++) {
            for (let c = 0; c < COLS; c++) {
                if (isPlayableCell(r, c) && carpetGrid[r] && carpetGrid[r][c]) {
                    cr = r; cc = c; break;
                }
            }
        }
        if (cr < 0) {
            cr = 4; cc = 6;
            if (carpetGrid[cr]) carpetGrid[cr][cc] = true;
        }
        // поставить plane
        let t = grid[cr] && grid[cr][cc];
        if (!t || t._dead) {
            t = createTile(cr, cc, 'plane', cr);
            grid[cr][cc] = t;
        } else {
            t.type = 'plane';
            // plane рисуется фоном CSS (.tile-inner) — мини-иконка не нужна
            if (t.inner) t.inner.innerHTML = '';
            applySpecialClass(t);
        }
        tutorialState = {
            level: 6,
            phase: 'l6_plane',
            forced: null,
            planeId: t.id,
            firstMoveDone: false,
            handDir: 'tap'
        };
        // forced swap: plane with neighbor to activate
        let nr = cr + 1, nc = cc;
        if (!isPlayableCell(nr, nc) || !grid[nr] || !grid[nr][nc]) {
            nr = cr; nc = cc + 1;
        }
        if (!isPlayableCell(nr, nc) || !grid[nr] || !grid[nr][nc]) {
            nr = cr; nc = cc - 1;
        }
        if (isPlayableCell(nr, nc)) {
            forceTileTypeAt(nr, nc, 'heart');
            tutorialState.forced = { r1: cr, c1: cc, r2: nr, c2: nc };
            tutorialState.handDir = nr > cr ? 'down' : (nc > cc ? 'right' : 'left');
            tutorialState.phase = 'l6_plane';
        }
        showTutorialUI('l6_plane');
    }

    function setupL6BombDoubleTapStep() {
        let bomb = null;
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                const t = grid[r] && grid[r][c];
                if (t && t.type === 'bomb' && !t._dead) { bomb = t; break; }
            }
            if (bomb) break;
        }
        if (!bomb) {
            // fallback free
            tutorialState = { level: 6, phase: 'free' };
            showTutorialUI('l6_speech_free');
            return;
        }
        // газон под бомбой
        if (carpetGrid[bomb.row]) carpetGrid[bomb.row][bomb.col] = true;
        const cellEl = document.querySelector(`.grid-cell[data-pos="${bomb.row},${bomb.col}"]`);
        if (cellEl) applyCarpetClass(cellEl, bomb.row, bomb.col);
        tutorialState = {
            level: 6,
            phase: 'l6_bomb_dt',
            bombId: bomb.id,
            firstMoveDone: false,
            handDir: 'tap'
        };
        showTutorialUI('l6_bomb_dt');
    }

    function setupL2LaunchStep(retryCount) {
        const rocket = findTutorialRocket();
        if (!rocket) {
            if (!retryCount || retryCount < 5) {
                setTimeout(() => setupL2LaunchStep((retryCount || 0) + 1), 250);
                return;
            }
            // fallback free
            tutorialState = { level: 2, phase: 'free' };
            showTutorialUI('free');
            return;
        }
        // сосед справа для свапа
        let nr = rocket.row, nc = rocket.col + 1;
        if (!isPlayableCell(nr, nc) || !grid[nr][nc] || !isPlayerMovable(grid[nr][nc])) {
            nr = rocket.row;
            nc = rocket.col - 1;
        }
        if (!isPlayableCell(nr, nc) || !grid[nr][nc]) {
            // нет соседа для свапа — завершаем обучение
            tutorialState = { level: 2, phase: 'free' };
            showTutorialUI('free');
            const panel = document.getElementById('m3BoosterPanel');
            if (panel) panel.classList.remove('tut-boosters-hidden');
            return;
        }
        // ensure neighbor is normal
        if (isSpecial(grid[nr][nc].type)) forceTileTypeAt(nr, nc, 'garlic');
        tutorialState = {
            level: 2,
            phase: 'l2_launch',
            forced: { r1: rocket.row, c1: rocket.col, r2: nr, c2: nc },
            rocketId: rocket.id,
            firstMoveDone: false,
            handDir: nc > rocket.col ? 'right' : 'left'
        };
        showTutorialUI('l2_launch');
    }

    function setupL2DoubleTapStep(retryCount) {
        const rocket = findTutorialRocket();
        if (!rocket) {
            // Ракета ещё падает / не отрисовалась — повторяем до 5 раз (5×250мс = 1.25с)
            if (!retryCount || retryCount < 5) {
                setTimeout(() => setupL2DoubleTapStep((retryCount || 0) + 1), 250);
            } else {
                tutorialState = { level: 2, phase: 'free' };
                showTutorialUI('free');
                const panel = document.getElementById('m3BoosterPanel');
                if (panel) panel.classList.remove('tut-boosters-hidden');
            }
            return;
        }
        tutorialState = {
            level: 2,
            phase: 'l2_doubletap',
            rocketId: rocket.id,
            firstMoveDone: false,
            handDir: 'tap'
        };
        showTutorialUI('l2_doubletap');
    }

    function cellScreenCenter(r, c) {
        if (!boardEl) return { x: 0, y: 0 };
        const rect = boardEl.getBoundingClientRect();
        const { x, y, cw, ch } = cellCenterPx(r, c);
        return { x: rect.left + x, y: rect.top + y, cw, ch, rect };
    }

    function clearTutHandClasses(hand) {
        if (!hand) return;
        hand.classList.remove('swipe-left', 'swipe-right', 'swipe-up', 'swipe-down', 'tap-pulse');
    }

    function placeTutorialHand(hand, r, c, dir) {
        if (!hand || !boardEl) return;
        hand.classList.remove('hidden');
        clearTutHandClasses(hand);
        // Рука живёт в #m3Tutorial — координаты относительно него, не board
        const root = document.getElementById('m3Tutorial') || boardEl;
        const boardRect = boardEl.getBoundingClientRect();
        const rootRect = root.getBoundingClientRect();
        const { x, y } = cellCenterPx(r, c);
        hand.style.left = (boardRect.left - rootRect.left + x) + 'px';
        hand.style.top = (boardRect.top - rootRect.top + y) + 'px';
        const d = dir || 'left';
        if (d === 'right') hand.classList.add('swipe-right');
        else if (d === 'up') hand.classList.add('swipe-up');
        else if (d === 'down') hand.classList.add('swipe-down');
        else if (d === 'tap') hand.classList.add('tap-pulse');
        else hand.classList.add('swipe-left');
    }

    /**
     * Затемнение с «дырками» ровно по целевым клеткам (clip-path evenodd).
     * Считаем по grid (data-row/col + размеры board), не по getBoundingClientRect
     * фишек — на iPhone/Telegram rect часто «плывёт».
     */
    let spotEmptyRetry = 0;

    function updateTutSpotlight() {
        const spot = document.getElementById('m3TutSpotlight');
        const root = document.getElementById('m3Tutorial');
        if (!spot || !boardEl || !root) return;

        // Показываем окно только по факту подсвеченных клеток: так же, как в
        // старой homescapes-версии — без дополнительных условий на фазы.
        const els = document.querySelectorAll('#board .tile.tut-highlight');
        if (!els.length) {
            spot.classList.add('hidden');
            spot.setAttribute('aria-hidden', 'true');
            spot.style.display = 'none';
            return;
        }

        const wrap = root.getBoundingClientRect();
        let minL = Infinity, minT = Infinity, maxR = -Infinity, maxB = -Infinity;
        els.forEach(el => {
            const r = el.getBoundingClientRect();
            minL = Math.min(minL, r.left - wrap.left);
            minT = Math.min(minT, r.top - wrap.top);
            maxR = Math.max(maxR, r.right - wrap.left);
            maxB = Math.max(maxB, r.bottom - wrap.top);
        });
        if (!isFinite(minL) || !isFinite(minT)) {
            spot.classList.add('hidden');
            spot.style.display = 'none';
            return;
        }

        const pad = 7;
        spot.style.clipPath = 'none';
        spot.style.background = 'transparent';
        spot.style.left = Math.max(0, minL - pad) + 'px';
        spot.style.top = Math.max(0, minT - pad) + 'px';
        spot.style.width = Math.max(8, (maxR - minL) + pad * 2) + 'px';
        spot.style.height = Math.max(8, (maxB - minT) + pad * 2) + 'px';
        const oldSvg = spot.querySelector('svg');
        if (oldSvg) oldSvg.remove();
        spot.style.display = 'block';
        spot.classList.remove('hidden');
        spot.classList.remove('tut-layer-killed');
        spot.setAttribute('aria-hidden', 'false');
    }

    function clearTutHighlights() {
        document.querySelectorAll('.tile.tut-highlight').forEach(el => el.classList.remove('tut-highlight'));
        const spot = document.getElementById('m3TutSpotlight');
        if (spot) {
            spot.classList.add('hidden');
            spot.setAttribute('aria-hidden', 'true');
            spot.style.display = 'none';
            spot.style.clipPath = 'none';
            spot.style.background = 'transparent';
        }
    }

    /** Речевые фазы: только пузырь, поле яркое (без mask/tut-dim/spotlight). */
    function isSpeechOnlyTutorialPhase(phase) {
        if (!phase) return false;
        return phase === 'speech2' || /_speech_free$/.test(phase);
    }

    /** Обучение завершено / free play — нельзя снова включать dim/spotlight. */
    function isTutorialCompletedOrFree() {
        if (!tutorialState) return true;
        if (tutorialState.completed) return true;
        const p = tutorialState.phase;
        return !p || p === 'free';
    }

    /** Инвалидирует отложенный rAF spotlight (критично для iOS: старый rAF
     *  после свайпа снова снимал .hidden со spotlight → box-shadow 9999px). */
    let tutSpotToken = 0;
    function invalidateTutSpotlightSchedule() {
        tutSpotToken++;
    }
    // Окно подсветки считаем каждый кадр, пока обучение активно: на старте
    // фишки «падают» и их координаты меняются, одиночный расчёт давал окно мимо.
    let tutSpotRaf = 0;
    function tutSpotPump() {
        tutSpotRaf = 0;
        if (!document.body.classList.contains('m3-tutorial-dimming')) return;
        updateTutSpotlight();
        tutSpotRaf = requestAnimationFrame(tutSpotPump);
    }
    function startTutSpotPump() {
        if (!tutSpotRaf) tutSpotRaf = requestAnimationFrame(tutSpotPump);
    }

    function scheduleTutSpotlight() {
        const token = ++tutSpotToken;
        // двойной rAF: после layout на iOS (иначе окно 0×0 / мимо клеток)
        requestAnimationFrame(() => {
            requestAnimationFrame(() => {
                if (token !== tutSpotToken) return;
                updateTutSpotlight();
                startTutSpotPump();
            });
        });
        // страховка после шрифтов/картинок
        setTimeout(() => {
            if (token !== tutSpotToken) return;
            updateTutSpotlight();
            startTutSpotPump();
        }, 80);
    }

    /**
     * Opt-in затемнение фишек:
     *   body.m3-tutorial-dimming + #board.tut-dim  →  brightness dim
     * Без m3-tutorial-dimming затемнения НЕТ, даже если .tut-dim «залип».
     * body.m3-no-tutorial-dim — после free (щит).
     */
    function setTutorialDimmingBody(on) {
        try {
            if (on) {
                document.body.classList.add('m3-tutorial-dimming');
                document.body.classList.remove('m3-no-tutorial-dim');
            } else {
                document.body.classList.remove('m3-tutorial-dimming');
            }
        } catch (e) { /* ignore */ }
    }

    function setTutorialDimShield(on) {
        try {
            if (on) {
                document.body.classList.add('m3-no-tutorial-dim');
                document.body.classList.remove('m3-tutorial-dimming'); // критично: выкл dim на фишках
            } else {
                document.body.classList.remove('m3-no-tutorial-dim');
            }
        } catch (e) { /* ignore */ }
    }

    /**
     * Мягкий сброс filter на фишках после undim туториала.
     * НЕ трогаем transform/left/top — иначе срываем падения/свапы → хаос комбо.
     * НЕ делаем per-tile offsetWidth (reflow) — то же самое.
     * Brightness на .tile из CSS уже убран; это страховка от старых inline-стилей.
     */
    let _brightenToken = 0;
    function cancelPendingTileBrighten() {
        _brightenToken++;
    }
    function forceBrightenExistingTiles() {
        // Не во время разбора поля / туториального dim
        if (chainActive || pendingWork > 0 || gravityRunning || cascadePlaying) return;
        if (document.body.classList.contains('m3-tutorial-dimming') &&
            document.querySelector('#board.tut-dim')) {
            return;
        }
        const myToken = _brightenToken;
        document.querySelectorAll('#board .tile').forEach(t => {
            if (!t || !t.isConnected) return;
            if (myToken !== _brightenToken) return;
            // Только filter/opacity; transform/box-shadow/left/top — не трогаем
            t.style.removeProperty('filter');
            t.style.removeProperty('-webkit-filter');
            t.style.removeProperty('opacity');
            const inner = t.querySelector('.tile-inner');
            if (inner) {
                inner.style.removeProperty('filter');
                inner.style.removeProperty('-webkit-filter');
                inner.style.removeProperty('opacity');
            }
        });
    }

    /**
     * Жёстко гасит mask + spotlight + tut-dim.
     * permanent=true → щит после конца обучения.
     * Затемнение фишек через filter БОЛЬШЕ НЕ ИСПОЛЬЗУЕТСЯ — только mask/spotlight.
     */
    function hardHideTutorialDimLayers(permanent) {
        setTutorialDimmingBody(false);

        const root = document.getElementById('m3Tutorial');
        const mask = root ? root.querySelector('.m3-tut-mask') : document.querySelector('.m3-tut-mask');
        const spot = document.getElementById('m3TutSpotlight');
        if (mask) {
            mask.style.cssText =
                'display:none!important;opacity:0!important;visibility:hidden!important;' +
                'pointer-events:none!important;width:0!important;height:0!important;';
            mask.setAttribute('aria-hidden', 'true');
            mask.classList.add('tut-layer-killed');
        }
        if (spot) {
            spot.classList.add('hidden');
            spot.setAttribute('aria-hidden', 'true');
            spot.style.cssText =
                'display:none!important;opacity:0!important;visibility:hidden!important;' +
                'pointer-events:none!important;left:0;top:0;width:0!important;height:0!important;' +
                'clip-path:none!important;background:transparent!important;';
            spot.classList.add('tut-layer-killed');
        }
        document.querySelectorAll('#board').forEach(b => {
            b.classList.remove('tut-dim');
        });
        document.querySelectorAll('.tile.tut-highlight').forEach(el => {
            el.classList.remove('tut-highlight');
            // transform только у highlight-scale — снимаем, если нет активной анимации хода
            if (!el.classList.contains('swapping') && !el.classList.contains('dragging')) {
                el.style.removeProperty('transform');
            }
            el.style.removeProperty('box-shadow');
        });
        // Один мягкий сброс filter (без reflow-thrash и без повторов на 200/500мс —
        // они попадали в середину каскада и ломали комбо).
        cancelPendingTileBrighten();
        forceBrightenExistingTiles();
        if (permanent) setTutorialDimShield(true);
        const brightTok = _brightenToken;
        setTimeout(() => {
            if (brightTok !== _brightenToken) return;
            forceBrightenExistingTiles();
        }, 120);
    }

    /** Показать dim-слои снова (только mask + tut-dim для pointer-events). */
    function hardShowTutorialDimLayers() {
        if (isTutorialCompletedOrFree()) return;
        // Критично: отменить отложенные forceBrighten от предыдущего hardHide
        // (клик «В бой» / cleanup прошлого уровня) — иначе через 200–500мс
        // снимут tut-highlight и поле станет некликабельным.
        cancelPendingTileBrighten();
        setTutorialDimShield(false);
        setTutorialDimmingBody(true);
        const root = document.getElementById('m3Tutorial');
        const mask = root ? root.querySelector('.m3-tut-mask') : null;
        const spot = document.getElementById('m3TutSpotlight');
        if (mask) {
            mask.classList.remove('tut-layer-killed');
            mask.removeAttribute('style');
            mask.removeAttribute('data-tut-killed');
            mask.setAttribute('aria-hidden', 'false');
        }
        if (spot) {
            spot.classList.remove('tut-layer-killed');
            spot.removeAttribute('data-tut-killed');
            spot.style.cssText = '';
            spot.classList.add('hidden');
            spot.setAttribute('aria-hidden', 'true');
        }
    }

    /**
     * Вкл/выкл затемнение туториала (фишки + mask + spotlight).
     */
    function setTutorialDimEnabled(on) {
        const root = document.getElementById('m3Tutorial');
        if (on) {
            if (isTutorialCompletedOrFree()) {
                hardHideTutorialDimLayers(true);
                return;
            }
            hardShowTutorialDimLayers();
            if (boardEl) boardEl.classList.add('tut-dim');
            if (root) root.classList.remove('tut-bright');
            setTutorialDimmingBody(true);
        } else {
            setTutorialDimmingBody(false);
            if (boardEl) boardEl.classList.remove('tut-dim');
            document.querySelectorAll('#board.tut-dim').forEach(el => el.classList.remove('tut-dim'));
            if (root) root.classList.add('tut-bright');
            hardHideTutorialDimLayers(false);
            invalidateTutSpotlightSchedule();
        }
    }

    /**
     * Полное отключение tutorial overlay + затемнения фишек после обучения.
     */
    let _finishTutorialToken = 0;
    function finishTutorialOverlay() {
        invalidateTutSpotlightSchedule();
        const myToken = ++_finishTutorialToken;
        setTutorialDimmingBody(false);
        setTutorialDimShield(true);
        const root = document.getElementById('m3Tutorial');
        if (root) {
            root.classList.add('hidden');
            root.classList.add('tut-bright');
            root.classList.add('m3-tutorial-done');
            root.setAttribute('aria-hidden', 'true');
            root.style.cssText =
                'display:none!important;pointer-events:none!important;' +
                'visibility:hidden!important;opacity:0!important;';
        }
        hardHideTutorialDimLayers(true);
        try {
            document.querySelectorAll('.m3-tut-mask, #m3TutSpotlight, .m3-tut-spotlight').forEach(el => {
                el.style.cssText =
                    'display:none!important;pointer-events:none!important;opacity:0!important;' +
                    'visibility:hidden!important;clip-path:none!important;background:transparent!important;' +
                    'width:0!important;height:0!important;';
                el.setAttribute('data-tut-killed', '1');
            });
        } catch (e) { /* ignore */ }

        const hand = document.getElementById('m3TutHand');
        if (hand) {
            hand.classList.add('hidden');
            clearTutHandClasses(hand);
            hand.style.display = 'none';
        }
        const movesBox = document.getElementById('m3MovesBox');
        if (movesBox) movesBox.classList.remove('tut-moves-glow');
        const arrow = document.getElementById('m3TutArrow');
        if (arrow) {
            arrow.classList.add('hidden');
            arrow.setAttribute('aria-hidden', 'true');
            arrow.style.display = 'none';
        }
        // Бустеры: L1 — обучение по ним ещё не пройдено → панель СПРЯТАНА целиком.
        // Остальные уровни после free — показать панель.
        syncBoosterPanelForLevel();

        if (tutorialState) {
            tutorialState.completed = true;
            tutorialState.phase = 'free';
            try {
                const lvl = tutorialState.level || currentLevelId || 0;
                if (lvl) localStorage.setItem('m3_tutorial_done_L' + lvl, '1');
                localStorage.setItem('m3_tutorialCompleted', '1');
            } catch (e) { /* ignore */ }
        }
        const reClear = () => {
            // Страховка: если уже запущен другой finishTutorialOverlay (новый уровень),
            // старый reClear не должен убивать новый оверлей.
            if (myToken !== _finishTutorialToken) return;
            setTutorialDimmingBody(false);
            hardHideTutorialDimLayers(true);
            document.querySelectorAll('#board').forEach(b => b.classList.remove('tut-dim'));
            setTutorialDimShield(true);
            syncBoosterPanelForLevel();
        };
        requestAnimationFrame(reClear);
        setTimeout(reClear, 50);
        setTimeout(reClear, 300);
        setTimeout(reClear, 800);
    }

    /**
     * L1: бустеры полностью скрыты (нет обучения по инструментам).
     * L2+: после free / вне туториала — видны; во время шагов — tut-boosters-hidden.
     */
    function syncBoosterPanelForLevel() {
        const panel = document.getElementById('m3BoosterPanel');
        if (!panel) return;
        const isL1 = (currentLevelId === 1) || (tutorialState && tutorialState.level === 1);
        if (isL1) {
            panel.classList.add('tut-boosters-hidden');
            try { document.body.classList.add('m3-l1-no-boosters'); } catch (e) { /* ignore */ }
            return;
        }
        try { document.body.classList.remove('m3-l1-no-boosters'); } catch (e) { /* ignore */ }
        // не L1: если обучение закончено / free — показать
        if (!tutorialState || tutorialState.completed || tutorialState.phase === 'free' ||
            isSpeechOnlyTutorialPhase(tutorialState.phase)) {
            panel.classList.remove('tut-boosters-hidden');
        }
    }

    /** Снимает ВСЕ слои затемнения туториала разом:
     *  tut-dim + mask + spotlight + руку.
     *  Вызывается, как только игрок схватил/активировал бустер — поле сразу яркое. */
    function unDimTutorialField() {
        setTutorialDimEnabled(false);
        const hand = document.getElementById('m3TutHand');
        if (hand) {
            hand.classList.add('hidden');
            clearTutHandClasses(hand);
        }
    }

    function highlightForcedPair() {
        if (isTutorialCompletedOrFree()) return;
        clearTutHighlights();
        const f = tutorialState && tutorialState.forced;
        const cells = [];
        // группа матча (как в Homescapes — все фишки, которые «в игре»)
        if (tutorialState && Array.isArray(tutorialState.highlightCells)) {
            tutorialState.highlightCells.forEach(p => cells.push(p));
        }
        if (f) {
            cells.push([f.r1, f.c1], [f.r2, f.c2]);
        }
        const seen = {};
        cells.forEach(([rr, cc]) => {
            const key = rr + ',' + cc;
            if (seen[key]) return;
            seen[key] = true;
            const t = grid[rr] && grid[rr][cc];
            if (t && t.el) t.el.classList.add('tut-highlight');
        });
        // после layout — рамка (cancellable token — iOS)
        scheduleTutSpotlight();
    }

    function showTutorialUI(phase) {
        const root = document.getElementById('m3Tutorial');
        const textEl = document.getElementById('m3TutText');
        const hand = document.getElementById('m3TutHand');
        const speech = document.getElementById('m3TutSpeech');
        if (!root) return;

        if (!phase || phase === 'free') {
            // Конец обучения / free play: overlay + dim полностью выключены
            finishTutorialOverlay();
            clearTutHighlights();
            setTutorialDimEnabled(false);
            return;
        }

        // Нельзя «воскресить» обучение после complete
        if (tutorialState && tutorialState.completed && !isSpeechOnlyTutorialPhase(phase)) {
            finishTutorialOverlay();
            return;
        }

        // Сброс inline-kill с прошлого free (чтобы снова можно было показать UI)
        // Инвалидировать старые reClear от предыдущего finishTutorialOverlay
        _finishTutorialToken++;
        root.style.cssText = '';
        root.classList.remove('m3-tutorial-done');
        if (hand) hand.style.display = '';
        const arrowReset = document.getElementById('m3TutArrow');
        if (arrowReset) arrowReset.style.display = '';

        root.classList.remove('hidden');
        root.setAttribute('aria-hidden', 'false');
        // Речевые фазы — без затемнения, и сразу permanent shield
        // (после speech обучение фактически закончено визуально).
        // Интерактивные — dim, кроме l3_wait/l4_wait.
        if (isSpeechOnlyTutorialPhase(phase) || phase === 'l3_wait' || phase === 'l4_wait') {
            setTutorialDimEnabled(false);
            // speech_free / speech2: dim больше не нужен до конца уровня
            if (isSpeechOnlyTutorialPhase(phase)) {
                hardHideTutorialDimLayers(true);
            } else {
                hardHideTutorialDimLayers(false);
            }
        } else {
            setTutorialDimShield(false);
            setTutorialDimEnabled(true);
        }
        if (speech) {
            speech.classList.remove('tut-speech-free');
            speech.classList.remove('m3-tut-speech-low');
        }

        if (phase === 'force_swap') {
            // L1: "Собери три 💧, поменяв соседние местами."
            if (textEl) {
                textEl.textContent =
                    'Найди три 🧪 и собери их вместе, поменяв соседние фишки местами.';
            }
            highlightForcedPair();
            const f = tutorialState && tutorialState.forced;
            // Для L1: пара (4,3)↔(4,4) — рука на левой фишке, анимация сдвига вправо
            if (f) {
                const dir = (f.r1 === f.r2 && f.c1 < f.c2) ? 'right'
                         : (f.r1 === f.r2 && f.c1 > f.c2) ? 'left'
                         : (f.c1 === f.c2 && f.r1 < f.r2) ? 'down'
                         : (f.c1 === f.c2 && f.r1 > f.r2) ? 'up'
                         : 'left';
                placeTutorialHand(hand, f.r1, f.c1, dir);
            }
        } else if (phase === 'speech2') {
            if (textEl) {
                const remaining = Math.max(0, GOAL_HEARTS - hearts);
                textEl.textContent =
                    'Отлично! 🧪 летят в заказ. Собери ещё ' + remaining + ', чтобы пройти уровень. У тебя ' + moves + ' ходов!';
            }
            if (hand) {
                hand.classList.add('hidden');
                clearTutHandClasses(hand);
            }
            clearTutHighlights();
            hardHideTutorialDimLayers();
            if (boardEl) boardEl.classList.remove('tut-dim');
            if (speech) speech.classList.add('tut-speech-free');
            // free через timeout; + страховка на iOS (Telegram WebView может
            // откладывать setTimeout — дублируем finish по visibility/touch)
            const speech2Token = (tutorialState._speech2Token = (tutorialState._speech2Token || 0) + 1);
            const endSpeech2 = () => {
                if (!tutorialState || tutorialState._speech2Token !== speech2Token) return;
                if (tutorialState.phase !== 'speech2' && tutorialState.phase !== 'free') return;
                tutorialState.phase = 'free';
                tutorialState.completed = true;
                showTutorialUI('free');
            };
            setTimeout(endSpeech2, 2800);
            // iOS: если вкладка/WebView «усыпит» таймер — добьём на следующем кадре после 3с
            if (typeof requestAnimationFrame === 'function') {
                const t0 = Date.now();
                const poll = () => {
                    if (!tutorialState || tutorialState._speech2Token !== speech2Token) return;
                    if (tutorialState.phase === 'free' || tutorialState.completed) return;
                    if (Date.now() - t0 >= 3000) { endSpeech2(); return; }
                    requestAnimationFrame(poll);
                };
                requestAnimationFrame(poll);
            }
        } else if (phase === 'l2_match4') {
            // TЗ: "Match four pieces and see what happens."
            if (textEl) {
                textEl.textContent =
                    'Собери четыре фишки в ряд — и посмотри, что получится!';
            }
            highlightForcedPair();
            const f = tutorialState && tutorialState.forced;
            if (f) placeTutorialHand(hand, f.r1, f.c1, tutorialState.handDir || 'down');
        } else if (phase === 'l2_launch') {
            // TЗ: "Excellent! We got a Rocket… Swap it with an adjacent piece to launch it."
            if (textEl) {
                textEl.textContent =
                    'Отлично! Это Ракета 🚀. Поменяй её с соседней фишкой, чтобы запустить!';
            }
            highlightForcedPair();
            const f = tutorialState && tutorialState.forced;
            if (f) placeTutorialHand(hand, f.r1, f.c1, tutorialState.handDir || 'right');
        } else if (phase === 'l2_match4b') {
            // TЗ: "Let's match these four pieces to make another Rocket."
            if (textEl) {
                textEl.textContent =
                    'Собери эти четыре фишки — получим ещё одну Ракету!';
            }
            highlightForcedPair();
            const f = tutorialState && tutorialState.forced;
            if (f) placeTutorialHand(hand, f.r1, f.c1, tutorialState.handDir || 'right');
        } else if (phase === 'l2_doubletap') {
            // TЗ: "You can also activate power-ups by double-tapping them."
            if (textEl) {
                textEl.textContent =
                    'Бустеры можно активировать двойным нажатием. Попробуй!';
            }
            document.querySelectorAll('.tile.tut-highlight').forEach(el => el.classList.remove('tut-highlight'));
            const rocket = findTutorialRocket();
            if (rocket && rocket.el) {
                rocket.el.classList.add('tut-highlight');
                placeTutorialHand(hand, rocket.row, rocket.col, 'tap');
            } else if (hand) {
                hand.classList.add('hidden');
            }
        } else if (phase === 'l2_speech_free') {
            // TЗ: "Excellent! Beat this level to see what else you have in store!"
            if (textEl) {
                textEl.textContent =
                    'Отлично! Пройди уровень — впереди ещё много сюрпризов!';
            }
            if (hand) {
                hand.classList.add('hidden');
                clearTutHandClasses(hand);
            }
            document.querySelectorAll('.tile.tut-highlight').forEach(el => el.classList.remove('tut-highlight'));
            if (boardEl) boardEl.classList.remove('tut-dim');
            if (speech) speech.classList.add('tut-speech-free');
            const panel = document.getElementById('m3BoosterPanel');
            if (panel) panel.classList.remove('tut-boosters-hidden');
            setTimeout(() => {
                if (tutorialState && tutorialState.phase === 'l2_speech_free') {
                    completeTutorialToFree();
                }
            }, 3200);
        } else if (phase === 'l3_match_t') {
            // TЗ: "Match five pieces and see what happens."
            if (textEl) {
                textEl.textContent =
                    'Собери пять фишек в T или Г — и посмотри, что получится!';
            }
            // Г-заготовка в верхней части поля — опускаем диалог вниз, чтобы его было видно
            if (speech) speech.classList.add('m3-tut-speech-low');
            document.querySelectorAll('.tile.tut-highlight').forEach(el => el.classList.remove('tut-highlight'));
            const cells = (tutorialState && tutorialState.highlightCells) || [];
            cells.forEach(([rr, cc]) => {
                const t = grid[rr] && grid[rr][cc];
                if (t && t.el) t.el.classList.add('tut-highlight');
            });
            // forced-пара уже в highlightCells — не вызываем highlightForcedPair (сбрасывает)
            const f = tutorialState && tutorialState.forced;
            if (f) placeTutorialHand(hand, f.r1, f.c1, tutorialState.handDir || 'up');
        } else if (phase === 'l3_launch') {
            // TЗ: "This is a Bomb power-up. Let's see what it does."
            if (textEl) {
                textEl.textContent =
                    'Это Бомба 💣! Поменяй её с соседней фишкой — она взорвётся!';
            }
            // бомба в верхней части поля — диалог тоже опускаем
            if (speech) speech.classList.add('m3-tut-speech-low');
            document.querySelectorAll('.tile.tut-highlight').forEach(el => el.classList.remove('tut-highlight'));
            const cells = (tutorialState && tutorialState.highlightCells) || [];
            cells.forEach(([rr, cc]) => {
                const t = grid[rr] && grid[rr][cc];
                if (t && t.el) t.el.classList.add('tut-highlight');
            });
            const f2 = tutorialState && tutorialState.forced;
            if (f2) placeTutorialHand(hand, f2.r1, f2.c1, tutorialState.handDir || 'right');
        } else if (phase === 'l3_match_l') {
            // TЗ: "You have to match five pieces to get a Bomb… Let's make another one!"
            if (textEl) {
                textEl.textContent =
                    'Бомба расчистила поле! Собери ещё одну: 5 фишек в T или Г';
            }
            document.querySelectorAll('.tile.tut-highlight').forEach(el => el.classList.remove('tut-highlight'));
            const cells = (tutorialState && tutorialState.highlightCells) || [];
            cells.forEach(([rr, cc]) => {
                const t = grid[rr] && grid[rr][cc];
                if (t && t.el) t.el.classList.add('tut-highlight');
            });
            const f = tutorialState && tutorialState.forced;
            if (f) placeTutorialHand(hand, f.r1, f.c1, tutorialState.handDir || 'right');
        } else if (phase === 'l3_doubletap') {
            // TЗ: "Activate the Bomb by double-tapping it!"
            if (textEl) {
                textEl.textContent =
                    'Активируй Бомбу двойным нажатием!';
            }
            document.querySelectorAll('.tile.tut-highlight').forEach(el => el.classList.remove('tut-highlight'));
            // Подсвечиваем именно ту бомбу, что создали в l3_match_l («какую изучили —
            // ту и бабахаем»), а не первую попавшуюся на поле
            let bomb = null;
            if (tutorialState && tutorialState.bombId) bomb = findTileById(tutorialState.bombId);
            if (!bomb) bomb = findTutorialBomb();
            if (bomb && bomb.el) {
                bomb.el.classList.add('tut-highlight');
                placeTutorialHand(hand, bomb.row, bomb.col, 'tap');
            } else if (hand) {
                hand.classList.add('hidden');
            }
        } else if (phase === 'l3_speech_free') {
            // TЗ: "Excellent! Now try making a few Bombs on your own…"
            if (textEl) {
                textEl.textContent =
                    'Отлично! Теперь попробуй сам собирать Бомбы и пройти уровень!';
            }
            if (hand) {
                hand.classList.add('hidden');
                clearTutHandClasses(hand);
            }
            document.querySelectorAll('.tile.tut-highlight').forEach(el => el.classList.remove('tut-highlight'));
            if (boardEl) boardEl.classList.remove('tut-dim');
            if (speech) speech.classList.add('tut-speech-free');
            const panel = document.getElementById('m3BoosterPanel');
            if (panel) panel.classList.remove('tut-boosters-hidden');
            setTimeout(() => {
                if (tutorialState && tutorialState.phase === 'l3_speech_free') {
                    completeTutorialToFree();
                }
            }, 3400);
        } else if (phase === 'l4_match_sq') {
            // TЗ: "Match 4 pieces in a square!"
            if (textEl) {
                textEl.textContent =
                    'Собери 4 фишки в квадрат 2×2!';
            }
            // Квадрат в верхней части поля (строки 2–4) — опускаем диалог,
            // чтобы он не перекрывал подсветку и руку
            if (speech) speech.classList.add('m3-tut-speech-low');
            document.querySelectorAll('.tile.tut-highlight').forEach(el => el.classList.remove('tut-highlight'));
            const cells = (tutorialState && tutorialState.highlightCells) || [];
            cells.forEach(([rr, cc]) => {
                const t = grid[rr] && grid[rr][cc];
                if (t && t.el) t.el.classList.add('tut-highlight');
            });
            const f = tutorialState && tutorialState.forced;
            if (f) placeTutorialHand(hand, f.r1, f.c1, tutorialState.handDir || 'right');
        } else if (phase === 'l4_launch') {
            // TЗ: "You got a Paper Plane. Move it to activate it."
            if (textEl) {
                textEl.textContent =
                    'Это Самолётик ✈️. Сдвинь его, чтобы активировать!';
            }
            // Самолётик в верхней части поля — диалог тоже опускаем вниз
            if (speech) speech.classList.add('m3-tut-speech-low');
            // После каскада plane мог упасть — синхронизируем forced по planeId,
            // чтобы рука/свайп оставались на НАШЕМ самолётике, не на чужом.
            if (tutorialState) {
                let plane = null;
                if (tutorialState.planeId) plane = findTileByIdOnBoard(tutorialState.planeId);
                if (!plane && tutorialState.createdPlaneId) {
                    plane = findTileByIdOnBoard(tutorialState.createdPlaneId);
                }
                if (plane) {
                    const f = tutorialState.forced;
                    let r2 = f ? f.r2 : plane.row + 1;
                    let c2 = f ? f.c2 : plane.col;
                    // если сосед из forced больше не сосед — ищем новый
                    const stillNeighbor = f && (
                        (Math.abs(plane.row - f.r2) + Math.abs(plane.col - f.c2)) === 1
                    );
                    if (!stillNeighbor) {
                        r2 = plane.row + 1; c2 = plane.col;
                        if (!isPlayableCell(r2, c2) || !grid[r2] || !grid[r2][c2]) {
                            r2 = plane.row - 1; c2 = plane.col;
                        }
                        if (isPlayableCell(r2, c2) && grid[r2] && grid[r2][c2]) {
                            forceTileTypeAt(r2, c2, 'heart');
                        }
                    }
                    if (isPlayableCell(r2, c2) && grid[r2] && grid[r2][c2]) {
                        tutorialState.forced = {
                            r1: plane.row, c1: plane.col, r2, c2
                        };
                        tutorialState.handDir = r2 > plane.row ? 'down' : 'up';
                    }
                }
            }
            highlightForcedPair();
            const f = tutorialState && tutorialState.forced;
            if (f) placeTutorialHand(hand, f.r1, f.c1, tutorialState.handDir || 'down');
        } else if (phase === 'l4_match_sq2') {
            // TЗ: "Fantastic! Now let's make another Paper Plane!"
            if (textEl) {
                textEl.textContent =
                    'Супер! Давай сделаем ещё один Самолётик!';
            }
            document.querySelectorAll('.tile.tut-highlight').forEach(el => el.classList.remove('tut-highlight'));
            const cells = (tutorialState && tutorialState.highlightCells) || [];
            cells.forEach(([rr, cc]) => {
                const t = grid[rr] && grid[rr][cc];
                if (t && t.el) t.el.classList.add('tut-highlight');
            });
            const f = tutorialState && tutorialState.forced;
            if (f) placeTutorialHand(hand, f.r1, f.c1, tutorialState.handDir || 'right');
        } else if (phase === 'l4_doubletap') {
            // TЗ: "Now double-tap it to activate it!"
            if (textEl) {
                textEl.textContent =
                    'Теперь дважды нажми на Самолётик, чтобы запустить!';
            }
            document.querySelectorAll('.tile.tut-highlight').forEach(el => el.classList.remove('tut-highlight'));
            // Подсвечиваем именно тот самолётик, что создали квадратом
            // (planeId / createdPlaneId), а не первый попавшийся на поле
            let plane = null;
            if (tutorialState && tutorialState.planeId) plane = findTileByIdOnBoard(tutorialState.planeId);
            if (!plane && tutorialState && tutorialState.createdPlaneId) {
                plane = findTileByIdOnBoard(tutorialState.createdPlaneId);
            }
            if (!plane) plane = findTutorialPlane();
            // Первый цикл обучения: самолётик в верхней части поля — опускаем диалог,
            // чтобы он не перекрывал его. Во втором цикле (самолётик внизу) — как есть.
            if (speech && plane && plane.row < 6) speech.classList.add('m3-tut-speech-low');
            if (plane && plane.el) {
                plane.el.classList.add('tut-highlight');
                placeTutorialHand(hand, plane.row, plane.col, 'tap');
            } else if (hand) {
                hand.classList.add('hidden');
            }
        } else if (phase === 'l4_speech_free') {
            // TЗ: "Well done! Try making some more Planes while playing this level."
            if (textEl) {
                textEl.textContent =
                    'Отлично! Собирай ещё Самолётики, пока проходишь уровень!';
            }
            if (hand) {
                hand.classList.add('hidden');
                clearTutHandClasses(hand);
            }
            document.querySelectorAll('.tile.tut-highlight').forEach(el => el.classList.remove('tut-highlight'));
            if (boardEl) boardEl.classList.remove('tut-dim');
            if (speech) speech.classList.add('tut-speech-free');
            const panel = document.getElementById('m3BoosterPanel');
            if (panel) panel.classList.remove('tut-boosters-hidden');
            setTimeout(() => {
                if (tutorialState && tutorialState.phase === 'l4_speech_free') {
                    completeTutorialToFree();
                }
            }, 3400);
        } else if (phase === 'l5_moves_info') {
            // TЗ: limited moves, 20 for this level
            if (textEl) {
                textEl.textContent =
                    'На каждый уровень — ограниченное число ходов. Здесь у тебя 20!';
            }
            if (hand) {
                hand.classList.add('hidden');
                clearTutHandClasses(hand);
            }
            document.querySelectorAll('.tile.tut-highlight').forEach(el => el.classList.remove('tut-highlight'));
            // стрелка/подсветка счётчика ходов
            const movesBox = document.getElementById('m3MovesBox');
            if (movesBox) movesBox.classList.add('tut-moves-glow');
            if (boardEl) boardEl.classList.add('tut-dim');
            if (speech) speech.classList.remove('tut-speech-free');
        } else if (phase === 'l5_match5') {
            // TЗ: "Bombs aren't the only thing… Try matching them in a row!"
            if (textEl) {
                textEl.textContent =
                    'Бомба — не единственное, что даёт матч из 5. Попробуй собрать пять в один ряд!';
            }
            const movesBox = document.getElementById('m3MovesBox');
            if (movesBox) movesBox.classList.remove('tut-moves-glow');
            document.querySelectorAll('.tile.tut-highlight').forEach(el => el.classList.remove('tut-highlight'));
            const cells = (tutorialState && tutorialState.highlightCells) || [];
            cells.forEach(([rr, cc]) => {
                const t = grid[rr] && grid[rr][cc];
                if (t && t.el) t.el.classList.add('tut-highlight');
            });
            const f = tutorialState && tutorialState.forced;
            if (f) placeTutorialHand(hand, f.r1, f.c1, tutorialState.handDir || 'down');
        } else if (phase === 'l5_activate') {
            // Свап радуги с соседней цветной (поле не перекрашиваем)
            if (textEl) {
                const col = tutorialState && tutorialState.activateColor;
                const label = col === 'stake' ? 'синей 🗡️'
                    : col === 'bullet' ? 'пистолетами 🔫'
                    : col === 'heart' ? 'сердцам 🫀'
                    : col === 'garlic' ? 'чесноком 🧄'
                    : col === 'vial' ? 'колбами 🧪'
                    : 'цветной фишкой';
                textEl.textContent = col === 'stake'
                    ? 'Радужный шар готов! Поменяй его с синей 🗡️ — все синие исчезнут с поля!'
                    : `Радужный шар готов! Поменяй его с ${label} — все фишки этого цвета исчезнут!`;
            }
            highlightForcedPair();
            const f = tutorialState && tutorialState.forced;
            if (f) placeTutorialHand(hand, f.r1, f.c1, tutorialState.handDir || 'up');
        } else if (phase === 'l5_speech_free') {
            if (textEl) {
                textEl.textContent =
                    'Отлично! Собирай радуги и проходи уровень!';
            }
            if (hand) {
                hand.classList.add('hidden');
                clearTutHandClasses(hand);
            }
            document.querySelectorAll('.tile.tut-highlight').forEach(el => el.classList.remove('tut-highlight'));
            const movesBox = document.getElementById('m3MovesBox');
            if (movesBox) movesBox.classList.remove('tut-moves-glow');
            if (boardEl) boardEl.classList.remove('tut-dim');
            if (speech) speech.classList.add('tut-speech-free');
            const panel = document.getElementById('m3BoosterPanel');
            if (panel) panel.classList.remove('tut-boosters-hidden');
            setTimeout(() => {
                if (tutorialState && tutorialState.phase === 'l5_speech_free') {
                    completeTutorialToFree();
                }
            }, 2800);
        } else if (phase === 'l6_match1') {
            // TЗ: match with at least one piece on Carpet
            if (textEl) {
                textEl.textContent =
                    'Собери матч, где хотя бы одна фишка стоит на Красном ковре 🟥 — ковёр разрастётся!';
            }
            document.querySelectorAll('.tile.tut-highlight').forEach(el => el.classList.remove('tut-highlight'));
            const cells = (tutorialState && tutorialState.highlightCells) || [];
            cells.forEach(([rr, cc]) => {
                const t = grid[rr] && grid[rr][cc];
                if (t && t.el) t.el.classList.add('tut-highlight');
            });
            const f = tutorialState && tutorialState.forced;
            if (f) placeTutorialHand(hand, f.r1, f.c1, tutorialState.handDir || 'right');
        } else if (phase === 'l6_match2') {
            if (textEl) {
                textEl.textContent =
                    'Ещё раз: комбинация с фишкой на Ковре застилает новые клетки!';
            }
            document.querySelectorAll('.tile.tut-highlight').forEach(el => el.classList.remove('tut-highlight'));
            const cells = (tutorialState && tutorialState.highlightCells) || [];
            cells.forEach(([rr, cc]) => {
                const t = grid[rr] && grid[rr][cc];
                if (t && t.el) t.el.classList.add('tut-highlight');
            });
            const f = tutorialState && tutorialState.forced;
            if (f) placeTutorialHand(hand, f.r1, f.c1, tutorialState.handDir || 'right');
        } else if (phase === 'l6_plane') {
            // TЗ: power-ups on/next to carpet
            if (textEl) {
                textEl.textContent =
                    'Активируй бустер на Ковре или рядом — он застелет большую площадь!';
            }
            if (tutorialState && tutorialState.forced) {
                highlightForcedPair();
                const f = tutorialState.forced;
                placeTutorialHand(hand, f.r1, f.c1, tutorialState.handDir || 'down');
            } else {
                document.querySelectorAll('.tile.tut-highlight').forEach(el => el.classList.remove('tut-highlight'));
                const plane = findTutorialPlane && findTutorialPlane();
                if (plane && plane.el) {
                    plane.el.classList.add('tut-highlight');
                    placeTutorialHand(hand, plane.row, plane.col, 'tap');
                }
            }
        } else if (phase === 'l6_fill') {
            // legacy: сразу в free (вторая часть обучения убрана)
            if (textEl) textEl.textContent = 'Застели всё поле ковром 🟥!';
            if (hand) {
                hand.classList.add('hidden');
                clearTutHandClasses(hand);
            }
            document.querySelectorAll('.tile.tut-highlight').forEach(el => el.classList.remove('tut-highlight'));
            if (boardEl) boardEl.classList.remove('tut-dim');
            if (speech) speech.classList.add('tut-speech-free');
            const panel = document.getElementById('m3BoosterPanel');
            if (panel) panel.classList.remove('tut-boosters-hidden');
            setTimeout(() => {
                if (tutorialState && (tutorialState.phase === 'l6_fill' || tutorialState.phase === 'free')) {
                    completeTutorialToFree();
                }
            }, 1400);
        } else if (phase === 'l6_bomb_dt') {
            if (textEl) {
                textEl.textContent =
                    'Дважды нажми на Бомбу в центре — Ковёр укроет область вокруг!';
            }
            document.querySelectorAll('.tile.tut-highlight').forEach(el => el.classList.remove('tut-highlight'));
            let bomb = null;
            for (let r = 0; r < ROWS && !bomb; r++) {
                for (let c = 0; c < COLS; c++) {
                    const t = grid[r] && grid[r][c];
                    if (t && t.type === 'bomb' && !t._dead) { bomb = t; break; }
                }
            }
            if (bomb && bomb.el) {
                bomb.el.classList.add('tut-highlight');
                placeTutorialHand(hand, bomb.row, bomb.col, 'tap');
            }
        } else if (phase === 'l6_speech_free') {
            if (textEl) {
                textEl.textContent = 'Застели всё поле ковром 🟥!';
            }
            if (hand) {
                hand.classList.add('hidden');
                clearTutHandClasses(hand);
            }
            document.querySelectorAll('.tile.tut-highlight').forEach(el => el.classList.remove('tut-highlight'));
            if (boardEl) boardEl.classList.remove('tut-dim');
            if (speech) speech.classList.add('tut-speech-free');
            const panel = document.getElementById('m3BoosterPanel');
            if (panel) panel.classList.remove('tut-boosters-hidden');
            // короткое сообщение, затем free
            setTimeout(() => {
                if (tutorialState && (tutorialState.phase === 'l6_speech_free' || tutorialState.phase === 'free')) {
                    completeTutorialToFree();
                }
            }, 1400);
        } else if (phase === 'l8_chain1') {
            // TЗ: "Unlock the piece by making a match with it."
            if (textEl) {
                textEl.textContent =
                    'Освободи фишку: собери матч вместе с ней — цепь 🔗 треснет и спадёт!';
            }
            document.querySelectorAll('.tile.tut-highlight').forEach(el => el.classList.remove('tut-highlight'));
            const cells = (tutorialState && tutorialState.highlightCells) || [];
            cells.forEach(([rr, cc]) => {
                const t = grid[rr] && grid[rr][cc];
                if (t && t.el) t.el.classList.add('tut-highlight');
            });
            const f = tutorialState && tutorialState.forced;
            if (f) placeTutorialHand(hand, f.r1, f.c1, tutorialState.handDir || 'down');
        } else if (phase === 'l8_chain2') {
            if (textEl) {
                textEl.textContent =
                    'Ещё раз: матч с закованной фишкой снимает цепь. Продолжай рвать кольцо!';
            }
            document.querySelectorAll('.tile.tut-highlight').forEach(el => el.classList.remove('tut-highlight'));
            const cells = (tutorialState && tutorialState.highlightCells) || [];
            cells.forEach(([rr, cc]) => {
                const t = grid[rr] && grid[rr][cc];
                if (t && t.el) t.el.classList.add('tut-highlight');
            });
            const f = tutorialState && tutorialState.forced;
            if (f) placeTutorialHand(hand, f.r1, f.c1, tutorialState.handDir || 'up');
        } else if (phase === 'l8_rocket') {
            if (textEl) {
                textEl.textContent =
                    'Запусти ракету 🚀 через кольцо и ковёр — цепи сорвутся, а ковёр пойдёт по линии!';
            }
            document.querySelectorAll('.tile.tut-highlight').forEach(el => el.classList.remove('tut-highlight'));
            const cells = (tutorialState && tutorialState.highlightCells) || [];
            cells.forEach(([rr, cc]) => {
                const t = grid[rr] && grid[rr][cc];
                if (t && t.el) t.el.classList.add('tut-highlight');
            });
            const f = tutorialState && tutorialState.forced;
            if (f) placeTutorialHand(hand, f.r1, f.c1, tutorialState.handDir || 'down');
        } else if (phase === 'l8_speech_free') {
            if (textEl) {
                textEl.textContent =
                    'Отлично! Рви цепи, расширяй ковёр от центра — и пройди уровень!';
            }
            if (hand) {
                hand.classList.add('hidden');
                clearTutHandClasses(hand);
            }
            document.querySelectorAll('.tile.tut-highlight').forEach(el => el.classList.remove('tut-highlight'));
            if (boardEl) boardEl.classList.remove('tut-dim');
            if (speech) speech.classList.add('tut-speech-free');
            const panel = document.getElementById('m3BoosterPanel');
            if (panel) panel.classList.remove('tut-boosters-hidden');
            setTimeout(() => {
                if (tutorialState && tutorialState.phase === 'l8_speech_free') {
                    completeTutorialToFree();
                }
            }, 3200);
        } else if (phase === 'l9_pick_hammer') {
            // TЗ: "The Hammer clears any tile you want without spending a move."
            if (textEl) {
                textEl.textContent =
                    'Молот 🔨 убирает любую клетку — и не тратит ход! Нажми на Молот (FREE).';
            }
            document.querySelectorAll('.tile.tut-highlight').forEach(el => el.classList.remove('tut-highlight'));
            if (boardEl) boardEl.classList.remove('tut-dim');
            // подсветка кнопки молота + рука к панели
            markHammerFreeUI();
            const btn = document.getElementById('btnHammer');
            const handEl = document.getElementById('m3TutHand');
            if (handEl && btn && boardEl) {
                handEl.classList.remove('hidden');
                clearTutHandClasses(handEl);
                const br = btn.getBoundingClientRect();
                const wrap = boardEl.getBoundingClientRect();
                // рука относительно boardWrap — m3Tutorial is in boardWrap
                const root = document.getElementById('m3Tutorial');
                const rootRect = root ? root.getBoundingClientRect() : wrap;
                handEl.style.left = (br.left + br.width / 2 - rootRect.left) + 'px';
                handEl.style.top = (br.top + br.height / 2 - rootRect.top) + 'px';
                handEl.classList.add('tap-pulse');
            }
            if (speech) speech.classList.remove('tut-speech-free');
        } else if (phase === 'l9_hammer_hit') {
            // TЗ: "Now hit the chained piece with the Hammer."
            if (textEl) {
                textEl.textContent =
                    'Теперь ударь Молотом по закованной клетке 🔗 — ковёр пойдёт дальше!';
            }
            markHammerFreeUI();
            if (boardEl) boardEl.classList.add('tut-dim');
            document.querySelectorAll('.tile.tut-highlight').forEach(el => el.classList.remove('tut-highlight'));
            const th = tutorialState && tutorialState.hammerTarget;
            if (th) {
                const t = grid[th.r] && grid[th.r][th.c];
                if (t && t.el) t.el.classList.add('tut-highlight');
                placeTutorialHand(hand, th.r, th.c, 'tap');
            }
        } else if (phase === 'l9_speech_free') {
            if (textEl) {
                textEl.textContent =
                    'Отлично! Молот не тратит ход. Освобождай цепи и застилай ковёр!';
            }
            clearHammerFreeUI();
            refreshActiveBoostersHUD();
            if (hand) {
                hand.classList.add('hidden');
                clearTutHandClasses(hand);
            }
            document.querySelectorAll('.tile.tut-highlight').forEach(el => el.classList.remove('tut-highlight'));
            if (boardEl) boardEl.classList.remove('tut-dim');
            if (speech) speech.classList.add('tut-speech-free');
            const panel = document.getElementById('m3BoosterPanel');
            if (panel) {
                panel.classList.remove('tut-boosters-hidden', 'tut-hammer-only');
            }
            setTimeout(() => {
                if (tutorialState && tutorialState.phase === 'l9_speech_free') {
                    completeTutorialToFree();
                }
            }, 3000);
        } else if (phase === 'l27_pick_glove') {
            // L27: вторая перчатка (супербустер) — берём её бесплатно
            if (textEl) {
                textEl.textContent =
                    'Перчатка 🖐 меняет две фишки и не тратит ход. Нажми на Перчатку (FREE).';
            }
            document.querySelectorAll('.tile.tut-highlight').forEach(el => el.classList.remove('tut-highlight'));
            if (boardEl) boardEl.classList.remove('tut-dim');
            markGloveFreeUI();
            const gBtn = document.getElementById('btnGlove');
            const gHand = document.getElementById('m3TutHand');
            if (gHand && gBtn) {
                gHand.classList.remove('hidden');
                clearTutHandClasses(gHand);
                const br = gBtn.getBoundingClientRect();
                const root = document.getElementById('m3Tutorial');
                const rootRect = root ? root.getBoundingClientRect() : br;
                gHand.style.left = (br.left + br.width / 2 - rootRect.left) + 'px';
                gHand.style.top = (br.top + br.height / 2 - rootRect.top) + 'px';
                gHand.classList.add('tap-pulse');
            }
            if (speech) speech.classList.remove('tut-speech-free');
        } else if (phase === 'l27_glove_swap') {
            if (textEl) {
                textEl.textContent =
                    'Теперь поменяй подсвеченные фишки — тройка застелит ковёр ещё дальше!';
            }
            markGloveFreeUI();
            if (boardEl) boardEl.classList.add('tut-dim');
            document.querySelectorAll('.tile.tut-highlight').forEach(el => el.classList.remove('tut-highlight'));
            const gp = tutorialState && tutorialState.glovePair;
            if (gp) {
                [[gp.r1, gp.c1], [gp.r2, gp.c2]].forEach(([rr, cc]) => {
                    const t = grid[rr] && grid[rr][cc];
                    if (t && t.el) t.el.classList.add('tut-highlight');
                });
                placeTutorialHand(hand, gp.r1, gp.c1, 'tap');
            }
        } else if (phase === 'l27_speech_free') {
            if (textEl) {
                textEl.textContent =
                    'Отлично! Перчатка не тратит ход — меняй фишки там, где нужно!';
            }
            clearGloveFreeUI();
            refreshActiveBoostersHUD();
            if (hand) {
                hand.classList.add('hidden');
                clearTutHandClasses(hand);
            }
            document.querySelectorAll('.tile.tut-highlight').forEach(el => el.classList.remove('tut-highlight'));
            if (boardEl) boardEl.classList.remove('tut-dim');
            if (speech) speech.classList.add('tut-speech-free');
            const gPanel = document.getElementById('m3BoosterPanel');
            if (gPanel) gPanel.classList.remove('tut-glove-only');
            setTimeout(() => {
                if (tutorialState && tutorialState.phase === 'l27_speech_free') {
                    completeTutorialToFree();
                }
            }, 3000);
        } else if (phase === 'l12_jelly') {
            // TЗ: "Collect Cherries by making matches next to Jelly."
            if (textEl) {
                textEl.textContent =
                    'Собирай вишни 🍒, делая матчи рядом с желе 🩷!';
            }
            document.querySelectorAll('.tile.tut-highlight').forEach(el => el.classList.remove('tut-highlight'));
            const cells = (tutorialState && tutorialState.highlightCells) || [];
            cells.forEach(([rr, cc]) => {
                const t = grid[rr] && grid[rr][cc];
                if (t && t.el) t.el.classList.add('tut-highlight');
            });
            const f = tutorialState && tutorialState.forced;
            if (f) placeTutorialHand(hand, f.r1, f.c1, tutorialState.handDir || 'down');
        } else if (phase === 'l12_speech_free') {
            if (textEl) {
                textEl.textContent =
                    'Отлично! Бей желе матчами и бустерами — вишни полетят в цель!';
            }
            if (hand) {
                hand.classList.add('hidden');
                clearTutHandClasses(hand);
            }
            document.querySelectorAll('.tile.tut-highlight').forEach(el => el.classList.remove('tut-highlight'));
            if (boardEl) boardEl.classList.remove('tut-dim');
            if (speech) speech.classList.add('tut-speech-free');
            const panel = document.getElementById('m3BoosterPanel');
            if (panel) panel.classList.remove('tut-boosters-hidden');
            setTimeout(() => {
                if (tutorialState && tutorialState.phase === 'l12_speech_free') {
                    completeTutorialToFree();
                }
            }, 3000);
        }
        // Замена эмодзи на PNG в тексте обучения
        if (textEl && textEl.textContent) {
            const html = emojisToImages(textEl.textContent);
            if (html !== textEl.textContent) textEl.innerHTML = html;
        }
        // Рамка spotlight — только на интерактивных шагах (не speech/free).
        // schedule с token: на iOS старый rAF после свайпа больше не «воскрешает» dim.
        if (isSpeechOnlyTutorialPhase(phase) || phase === 'l3_wait' || phase === 'l4_wait') {
            invalidateTutSpotlightSchedule();
            hardHideTutorialDimLayers(!!isSpeechOnlyTutorialPhase(phase));
        } else {
            scheduleTutSpotlight();
        }
    }

    function isTutorialForcedSwapPhase() {
        return !!(tutorialState && (
            tutorialState.phase === 'force_swap' ||
            tutorialState.phase === 'l2_match4' ||
            tutorialState.phase === 'l2_launch' ||
            tutorialState.phase === 'l2_match4b' ||
            tutorialState.phase === 'l3_match_t' ||
            tutorialState.phase === 'l3_launch' ||
            tutorialState.phase === 'l3_wait' ||
            tutorialState.phase === 'l3_match_l' ||
            tutorialState.phase === 'l4_match_sq' ||
            tutorialState.phase === 'l4_launch' ||
            tutorialState.phase === 'l4_match_sq2' ||
            tutorialState.phase === 'l4_wait' ||
            tutorialState.phase === 'l5_match5' ||
            tutorialState.phase === 'l5_activate' ||
            tutorialState.phase === 'l6_match1' ||
            tutorialState.phase === 'l6_match2' ||
            tutorialState.phase === 'l6_plane' ||
            tutorialState.phase === 'l8_chain1' ||
            tutorialState.phase === 'l8_chain2' ||
            tutorialState.phase === 'l8_rocket' ||
            tutorialState.phase === 'l12_jelly'
        ));
    }

    function isForcedTutorialSwap(a, b) {
        if (!isTutorialForcedSwapPhase() || !tutorialState.forced) return true;
        const f = tutorialState.forced;
        return (
            (a.row === f.r1 && a.col === f.c1 && b.row === f.r2 && b.col === f.c2) ||
            (a.row === f.r2 && a.col === f.c2 && b.row === f.r1 && b.col === f.c1)
        );
    }

    function onTutorialFirstMatchResolved() {
        if (!tutorialState || tutorialState.phase !== 'force_swap') return;
        if (!tutorialState.firstMoveDone) return;
        // Сразу гасим dim на фишках (permanent) — обучение по матчу сделано.
        invalidateTutSpotlightSchedule();
        setTutorialDimmingBody(false);
        hardHideTutorialDimLayers(true);
        tutorialState.phase = 'speech2';
        showTutorialUI('speech2');
        // L1: бустеры спрятаны до конца уровня
        syncBoosterPanelForLevel();
    }

    /** Единый финал обучения (все уровни) — free + kill overlay. */
    function completeTutorialToFree(expectedPhase) {
        if (!tutorialState) {
            finishTutorialOverlay();
            return;
        }
        if (expectedPhase && tutorialState.phase !== expectedPhase && tutorialState.phase !== 'free') {
            return;
        }
        tutorialState.phase = 'free';
        tutorialState.completed = true;
        showTutorialUI('free');
    }

    /** Страховка iOS: любой touch/pointer на поле при free/speech — добить dim. */
    function ensureTutorialOverlayClearedIfDone(e) {
        // Не реагировать на UI-кнопки / оверлеи / жалюзи: клик «В бой» раньше
        // вызывал hardHide → отложенный forceBrighten сносил tut-highlight на старте.
        try {
            const t = e && e.target;
            if (t && t.closest && t.closest(
                'button, .ui-overlay, .action-btn, #m3LoadingCurtain, .m3-loading-curtain, a, input'
            )) return;
            if (document.getElementById('m3LoadingCurtain') &&
                !document.getElementById('m3LoadingCurtain').classList.contains('hidden')) {
                return;
            }
        } catch (err) { /* ignore */ }
        if (!tutorialState) {
            hardHideTutorialDimLayers(true);
            setTutorialDimShield(true);
            return;
        }
        if (tutorialState.completed || tutorialState.phase === 'free') {
            finishTutorialOverlay();
            return;
        }
        if (isSpeechOnlyTutorialPhase(tutorialState.phase)) {
            // речь — поле яркое, shield on; root с пузырём можно оставить
            hardHideTutorialDimLayers(true);
        }
    }

    // Touch + pointer (Safari iOS / Telegram) — не полагаемся только на click
    document.addEventListener('touchstart', ensureTutorialOverlayClearedIfDone, { passive: true, capture: true });
    document.addEventListener('pointerdown', ensureTutorialOverlayClearedIfDone, { passive: true, capture: true });

    /** L2: после idle-каскада — следующий шаг обучения */
    function advanceL2TutorialAfterIdle() {
        if (!tutorialState || !tutorialState.firstMoveDone) return;
        const p = tutorialState.phase;
        // firstMoveDone сбрасывается ВНУТРИ колбэка, чтобы re-assert
        // не показывал старый UI во время ожидания setupL2*Step.

        if (p === 'l2_match4') {
            // Первую ракету сразу активируем двойным нажатием (тык)
            setTimeout(() => {
                if (!tutorialState || tutorialState.level !== 2) return;
                tutorialState.firstMoveDone = false;
                setupL2DoubleTapStep();
            }, 380);
            return;
        }
        if (p === 'l2_doubletap') {
            // Второй матч — соберём ещё одну ракету
            setTimeout(() => {
                if (!tutorialState || tutorialState.level !== 2) return;
                tutorialState.firstMoveDone = false;
                seedLevel2StepMatch4b();
                showTutorialUI('l2_match4b');
            }, 500);
            return;
        }
        if (p === 'l2_match4b') {
            // Вторую ракету запускаем свапом с соседом
            setTimeout(() => {
                if (!tutorialState || tutorialState.level !== 2) return;
                tutorialState.firstMoveDone = false;
                setupL2LaunchStep();
            }, 380);
            return;
        }
        if (p === 'l2_launch') {
            tutorialState.firstMoveDone = false;
            tutorialState.phase = 'l2_speech_free';
            showTutorialUI('l2_speech_free');
        }
    }

    function startLevel1Tutorial() {
        // Отменить brighten от клика «В бой» / cleanup — иначе до showTutorialUI
        // отложенный forceBrighten успевал снести подсветку → поле некликабельно.
        cancelPendingTileBrighten();
        seedLevel1TutorialBoard();
        // L1: бустеры всегда спрятаны (обучения по ним ещё нет).
        try { document.body.classList.add('m3-l1-no-boosters'); } catch (e) { /* ignore */ }
        if (tutorialState) {
            tutorialState.completed = false;
            setTutorialDimShield(false);
            syncBoosterPanelForLevel();
            setTimeout(() => showTutorialUI(tutorialState.phase), 400);
        } else {
            finishTutorialOverlay();
            syncBoosterPanelForLevel();
        }
    }

    function startLevel2Tutorial() {
        // Палитра L2: цели heart/stake + garlic/vial для туториала, до 5 цветов
        ['garlic', 'vial', 'heart', 'stake'].forEach(id => {
            if (levelColorIds.length < 5 && !levelColorIds.includes(id) && ALL_COLOR_IDS().includes(id)) {
                levelColorIds.push(id);
            }
        });
        levelColorCount = levelColorIds.length;
        seedLevel2TutorialBoard();
        const panel = document.getElementById('m3BoosterPanel');
        if (panel) panel.classList.add('tut-boosters-hidden');
        setTimeout(() => showTutorialUI('l2_match4'), 450);
    }

    /** L3: после idle — следующий шаг (бомба) */
    function advanceL3TutorialAfterIdle() {
        console.log('[tf] advanceL3 enter: phase=', tutorialState && tutorialState.phase, 'firstMoveDone=', tutorialState && tutorialState.firstMoveDone);
        if (!tutorialState || !tutorialState.firstMoveDone) return;
        const p = tutorialState.phase;
        tutorialState.firstMoveDone = false;
        // Переходная фаза: dispatch-перерисовка её пропускает.
        // Иначе после хода сразу снова показывается старый шаг
        // (рука + подсветка «сделай свайп» + затемнение) — выглядит как зацикленный туториал.
        tutorialState.phase = 'l3_wait';

        if (p === 'l3_match_t') {
            // Г-матч → бомба создана → учим запускать её свапом с соседом
            setTimeout(() => {
                if (!tutorialState || tutorialState.level !== 3) return;
                setupL3LaunchStep();
            }, 380);
            return;
        }
        if (p === 'l3_launch') {
            // Бомба взорвалась 5×5 (строки 0–3, колонки 3–7) → Т-заготовка
            // (5,0)(5,1)(5,2)(4,2)(6,2) в колонках 0–2 обычно не тронута.
            // Но каскад может случайно собрать самолётик, фишки перепадают —
            // и заготовка ломается. Тогда второй урок делаем запасным свапом
            // (9,6)↔(8,6): ❤️ на (8,6) даёт Т из 5 ❤️.
            setTimeout(() => {
                if (!tutorialState || tutorialState.level !== 3) return;
                if (swapCreatesBomb(5, 3, 5, 2)) {
                    // основной свап: (5,3)🧄↔(5,2)🔫 → Т из 5 🧄
                    tutorialState = {
                        level: 3,
                        phase: 'l3_match_l',
                        forced: { r1: 5, c1: 3, r2: 5, c2: 2 },
                        firstMoveDone: false,
                        handDir: 'left',
                        highlightCells: [[5, 0], [5, 1], [5, 2], [4, 2], [6, 2], [5, 3]]
                    };
                    showTutorialUI('l3_match_l');
                    return;
                }
                if (swapCreatesBomb(9, 6, 8, 6)) {
                    // запасной свап: (9,6)❤️↔(8,6)🧄 → Т из 5 ❤️ на (8,6)
                    tutorialState = {
                        level: 3,
                        phase: 'l3_match_l',
                        forced: { r1: 9, c1: 6, r2: 8, c2: 6 },
                        firstMoveDone: false,
                        handDir: 'up',
                        highlightCells: [[8, 5], [8, 6], [8, 7], [6, 6], [7, 6], [9, 6]]
                    };
                    showTutorialUI('l3_match_l');
                    return;
                }
                // обе заготовки сломаны — страховка от зависания: если бомба уже
                // есть на поле, учим активации, иначе сразу свободная игра
                const bomb = findTutorialBomb();
                if (bomb) {
                    setupL3DoubleTapStep();
                } else {
                    tutorialState = { level: 3, phase: 'l3_speech_free' };
                    showTutorialUI('l3_speech_free');
                }
            }, 1500);
            return;
        }
        if (p === 'l3_match_l') {
            // Т-матч → бомба создана → активируем дабл-тапом
            setTimeout(() => {
                if (!tutorialState || tutorialState.level !== 3) return;
                setupL3DoubleTapStep();
            }, 380);
            return;
        }
        if (p === 'l3_doubletap') {
            // после активации бомбы — свободная игра
            setTimeout(() => {
                if (!tutorialState || tutorialState.level !== 3) return;
                tutorialState.phase = 'l3_speech_free';
                showTutorialUI('l3_speech_free');
            }, 1500);
            return;
        }
    }

    function startLevel3Tutorial() {
        // Палитра: цели 🗡️/🧪 + ❤️/🧄/🔫 для T/Г
        ['garlic', 'bullet', 'stake', 'heart', 'vial'].forEach(id => {
            if (levelColorIds.length < 5 && !levelColorIds.includes(id) && ALL_COLOR_IDS().includes(id)) {
                levelColorIds.push(id);
            }
        });
        levelColorCount = levelColorIds.length;
        seedLevel3TutorialBoard();
        const panel = document.getElementById('m3BoosterPanel');
        if (panel) panel.classList.add('tut-boosters-hidden');
        setTimeout(() => showTutorialUI('l3_match_t'), 450);
    }

    /** L4: после idle — следующий шаг (самолётик) */
    function advanceL4TutorialAfterIdle() {
        if (!tutorialState || !tutorialState.firstMoveDone) return;
        const p = tutorialState.phase;
        tutorialState.firstMoveDone = false;
        // Переходная фаза: dispatch-перерисовка её пропускает.
        // Иначе после хода сразу снова показывается старый шаг
        // (рука + подсветка «сделай свайп» + затемнение на старом месте) —
        // выглядит как «задержка», подсказка не появляется сразу на самолётике.
        tutorialState.phase = 'l4_wait';

        if (p === 'l4_match_sq') {
            setTimeout(() => {
                if (!tutorialState || tutorialState.level !== 4) return;
                setupL4LaunchStep();
            }, 420);
            return;
        }
        if (p === 'l4_launch') {
            setTimeout(() => {
                if (!tutorialState || tutorialState.level !== 4) return;
                seedLevel4StepMatchSq2();
                showTutorialUI('l4_match_sq2');
            }, 1500);
            return;
        }
        if (p === 'l4_match_sq2') {
            setTimeout(() => {
                if (!tutorialState || tutorialState.level !== 4) return;
                setupL4DoubleTapStep();
            }, 420);
            return;
        }
        if (p === 'l4_doubletap') {
            tutorialState.phase = 'l4_speech_free';
            showTutorialUI('l4_speech_free');
        }
    }

    function startLevel4Tutorial() {
        // Цель 🧪 + 🔫/🗡️/🧄/❤️ для туториала 2×2
        ['vial', 'bullet', 'stake', 'garlic', 'heart'].forEach(id => {
            if (levelColorIds.length < 5 && !levelColorIds.includes(id) && ALL_COLOR_IDS().includes(id)) {
                levelColorIds.push(id);
            }
        });
        levelColorCount = levelColorIds.length;
        seedLevel4TutorialBoard();
        const panel = document.getElementById('m3BoosterPanel');
        if (panel) panel.classList.add('tut-boosters-hidden');
        setTimeout(() => showTutorialUI('l4_match_sq'), 450);
    }

    /** L5: после idle — активация радуги / free */
    function advanceL5TutorialAfterIdle() {
        if (!tutorialState || !tutorialState.firstMoveDone) return;
        const p = tutorialState.phase;
        tutorialState.firstMoveDone = false;

        if (p === 'l5_match5') {
            setTimeout(() => {
                if (!tutorialState || tutorialState.level !== 5) return;
                setupL5ActivateStep();
            }, 450);
            return;
        }
        if (p === 'l5_activate') {
            tutorialState.phase = 'l5_speech_free';
            showTutorialUI('l5_speech_free');
        }
    }

    function startLevel5Tutorial() {
        // Цели 🔫/🗡️ + 🫀/🧄/🧪 — 5 цветов как в раскладке
        ['heart', 'bullet', 'garlic', 'stake', 'vial'].forEach(id => {
            if (!levelColorIds.includes(id) && ALL_COLOR_IDS().includes(id)) {
                levelColorIds.push(id);
            }
        });
        levelColorCount = 5;
        seedLevel5TutorialBoard();
        // фаза «20 ходов» — без ввода, потом матч из 5
        tutorialState.phase = 'l5_moves_info';
        tutorialState.firstMoveDone = false;
        const panel = document.getElementById('m3BoosterPanel');
        if (panel) panel.classList.add('tut-boosters-hidden');
        setTimeout(() => showTutorialUI('l5_moves_info'), 400);
        setTimeout(() => {
            if (!tutorialState || tutorialState.level !== 5) return;
            if (tutorialState.phase !== 'l5_moves_info') return;
            tutorialState.phase = 'l5_match5';
            showTutorialUI('l5_match5');
        }, 4200);
    }

    function advanceL6TutorialAfterIdle() {
        if (!tutorialState || !tutorialState.firstMoveDone) return;
        const p = tutorialState.phase;
        tutorialState.firstMoveDone = false;

        // Только 1-й шаг (матч на ковре) → короткое «застели всё» → free
        if (p === 'l6_match1' || p === 'l6_match2' || p === 'l6_plane' || p === 'l6_bomb_dt') {
            setTimeout(() => {
                if (!tutorialState || tutorialState.level !== 6) return;
                tutorialState.phase = 'l6_speech_free';
                showTutorialUI('l6_speech_free');
            }, 350);
        }
    }

    function startLevel6Tutorial() {
        ['heart', 'bullet', 'garlic', 'stake', 'vial'].forEach(id => {
            if (!levelColorIds.includes(id) && ALL_COLOR_IDS().includes(id)) {
                levelColorIds.push(id);
            }
        });
        levelColorCount = Math.max(levelColorCount, 4);
        seedLevel6StepMatch1();
        const panel = document.getElementById('m3BoosterPanel');
        if (panel) panel.classList.add('tut-boosters-hidden');
        setTimeout(() => showTutorialUI('l6_match1'), 450);
    }

    function advanceL8TutorialAfterIdle() {
        if (!tutorialState || !tutorialState.firstMoveDone) return;
        const p = tutorialState.phase;
        tutorialState.firstMoveDone = false;

        if (p === 'l8_chain1') {
            setTimeout(() => {
                if (!tutorialState || tutorialState.level !== 8) return;
                seedLevel8StepChain2();
                showTutorialUI('l8_chain2');
            }, 420);
            return;
        }
        if (p === 'l8_chain2') {
            setTimeout(() => {
                if (!tutorialState || tutorialState.level !== 8) return;
                setupL8RocketStep();
            }, 450);
            return;
        }
        if (p === 'l8_rocket') {
            tutorialState.phase = 'l8_speech_free';
            showTutorialUI('l8_speech_free');
        }
    }

    function startLevel8Tutorial() {
        ['garlic', 'heart', 'bullet', 'stake', 'vial'].forEach(id => {
            if (!levelColorIds.includes(id) && ALL_COLOR_IDS().includes(id)) {
                levelColorIds.push(id);
            }
        });
        levelColorCount = Math.max(levelColorCount, 4);
        seedLevel8StepChain1();
        const panel = document.getElementById('m3BoosterPanel');
        if (panel) panel.classList.add('tut-boosters-hidden');
        setTimeout(() => showTutorialUI('l8_chain1'), 450);
    }

    function seedLevel9HammerBoard() {
        // центр газон + 🔫 в цепи на (4,4)
        [[3, 3], [3, 4], [4, 3], [4, 4]].forEach(([r, c]) => {
            if (carpetGrid[r]) carpetGrid[r][c] = true;
            const el = document.querySelector(`.grid-cell[data-pos="${r},${c}"]`);
            if (el) applyCarpetClass(el, r, c);
        });
        forceTileTypeAt(4, 4, 'bullet');
        ensureChainAt(4, 4, 1);
        // усилить цепи вокруг
        for (let r = 2; r <= 5; r++) {
            for (let c = 2; c <= 5; c++) {
                if (r === 4 && c === 4) continue;
                if (isPlayableCell(r, c)) ensureChainAt(r, c, 1);
            }
        }
        tutorialState = {
            level: 15,
            phase: 'l9_pick_hammer',
            firstMoveDone: false,
            freeHammer: true,
            hammerTarget: { r: 4, c: 4 }
        };
    }

    function advanceL9TutorialAfterIdle() {
        if (!tutorialState || !tutorialState.firstMoveDone) return;
        if (tutorialState.phase !== 'l9_hammer_hit') return;
        tutorialState.firstMoveDone = false;
        tutorialState.phase = 'l9_speech_free';
        showTutorialUI('l9_speech_free');
    }

    function startLevel9Tutorial() {
        ['bullet', 'garlic', 'heart', 'stake', 'vial'].forEach(id => {
            if (!levelColorIds.includes(id) && ALL_COLOR_IDS().includes(id)) {
                levelColorIds.push(id);
            }
        });
        levelColorCount = Math.max(levelColorCount, 4);
        seedLevel9HammerBoard();
        const panel = document.getElementById('m3BoosterPanel');
        if (panel) {
            panel.classList.remove('tut-boosters-hidden');
            panel.classList.add('tut-hammer-only');
        }
        markHammerFreeUI();
        setTimeout(() => showTutorialUI('l9_pick_hammer'), 450);
    }

    // ======================================================================
    // L27: туториал второй перчатки (супербустер 🖐)
    // ======================================================================
    function seedLevel27GloveBoard() {
        // Пара для перчатки — ряд 6 (сразу под ящичной стеной): (6,4) 🫀 ↔ (6,5) 🗡️.
        // После обмена в ряду собирается 🗡️🗡️🗡️ — под матчем ложится ковёр,
        // а ящики сверху трескаются: видно сразу и цель, и механику.
        if (!campaignLevel) {
            forceTileTypeAt(6, 2, 'stake');
            forceTileTypeAt(6, 3, 'stake');
            forceTileTypeAt(6, 4, 'heart');
            forceTileTypeAt(6, 5, 'stake');
            [[6, 1], [6, 6], [7, 1], [7, 4], [8, 4], [5, 1]].forEach(([r, c]) => {
                if (!isPlayableCell(r, c)) return;
                if (grid[r] && grid[r][c] && grid[r][c].type === 'stake') forceTileTypeAt(r, c, 'garlic');
            });
        }
        tutorialState = {
            level: 27,
            phase: 'l27_pick_glove',
            firstMoveDone: false,
            freeGlove: true,
            glovePair: { r1: 6, c1: 4, r2: 6, c2: 5 }
        };
    }

    function startLevel27Tutorial() {
        levelColorCount = Math.max(levelColorCount, 5);
        seedLevel27GloveBoard();
        const panel = document.getElementById('m3BoosterPanel');
        if (panel) {
            panel.classList.remove('tut-boosters-hidden', 'tut-hammer-only');
            panel.classList.add('tut-glove-only');
        }
        markGloveFreeUI();
        // отложенный показ не должен перебивать шаг, если игрок успел взять перчатку
        setTimeout(() => {
            if (tutorialState && tutorialState.level === 27 && tutorialState.phase === 'l27_pick_glove') {
                showTutorialUI('l27_pick_glove');
            }
        }, 450);
    }

    function advanceL27TutorialAfterIdle() {
        if (!tutorialState || !tutorialState.firstMoveDone) return;
        if (tutorialState.phase !== 'l27_glove_swap') return;
        tutorialState.firstMoveDone = false;
        tutorialState.phase = 'l27_speech_free';
        showTutorialUI('l27_speech_free');
    }

    /**
     * L12: матч 🗡️ вертикаль у границы желе → урон желе → скрытая бомба.
     * Свап (2,3) ❤️ ↔ (3,3) 🗡️ → ряд (1–3,3) stake над желе r4.
     */
    function seedLevel12JellyStep() {
        // Обучающий матч под референсную раскладку L12 (поле 8×9, желе-«веер»).
        // Собираем горизонтальную тройку 🗡️ в ряду 2 — она бьёт желе (3,4),
        // под которым лежит ягода, и ягода сразу засчитывается.
        // По референсу (2,4) уже 🗡️; докладываем 🗡️ в партнёра (2,1) и в (2,3),
        // а (2,2) держим другим цветом, чтобы тройка не собралась до свапа.
        forceTileTypeAt(2, 1, 'stake');
        forceTileTypeAt(2, 3, 'stake');
        if (grid[2] && grid[2][2] && grid[2][2].type === 'stake') {
            forceTileTypeAt(2, 2, 'heart');
        }
        // чистка: лишние 🗡️ рядом собрали бы тройку сами
        [[1, 1], [1, 3], [2, 0], [2, 5], [3, 1], [1, 4]].forEach(([r, c]) => {
            if (!isPlayableCell(r, c) || isJellyBlocked(r, c)) return;
            if (!(grid[r] && grid[r][c])) return;
            if (grid[r][c].type !== 'stake') return;
            if ((r === 2 && c === 1) || (r === 2 && c === 3) || (r === 2 && c === 4)) return;
            forceTileTypeAt(r, c, 'garlic');
        });
        tutorialState = {
            level: 12,
            phase: 'l12_jelly',
            forced: { r1: 2, c1: 2, r2: 2, c2: 1 },
            firstMoveDone: false,
            handDir: 'left',
            highlightCells: [[2, 1], [2, 2], [2, 3], [2, 4]]
        };
    }

    function advanceL12TutorialAfterIdle() {
        if (!tutorialState || !tutorialState.firstMoveDone) return;
        if (tutorialState.phase !== 'l12_jelly') return;
        tutorialState.firstMoveDone = false;
        tutorialState.phase = 'l12_speech_free';
        showTutorialUI('l12_speech_free');
    }

    function startLevel12Tutorial() {
        ['stake', 'heart', 'garlic', 'bullet', 'vial'].forEach(id => {
            if (!levelColorIds.includes(id) && ALL_COLOR_IDS().includes(id)) {
                levelColorIds.push(id);
            }
        });
        levelColorCount = Math.max(levelColorCount, 4);
        seedLevel12JellyStep();
        const panel = document.getElementById('m3BoosterPanel');
        if (panel) panel.classList.add('tut-boosters-hidden');
        setTimeout(() => showTutorialUI('l12_jelly'), 450);
    }

    /**
     * L16: после построения сетки — фиксируем пуговицы vial на центральном острове.
     * Лейаут hGrid уже содержит rocketRow(4,2), rocketCol(4,3), rocketCol(4,5),
     * rocketRow(4,6) и rainbow(5,4) через коды ячеек 4/5/7.
     */
    function seedLevel16HGrid() {
        // пуговицы на центральном острове — (4,4) и (6,4)
        forceTileTypeAt(4, 4, 'vial');
        forceTileTypeAt(6, 4, 'vial');
    }

    function endTutorialCleanup() {
        tutorialState = null;
        showTutorialUI(null);
        clearHammerFreeUI();
        const movesBox = document.getElementById('m3MovesBox');
        if (movesBox) movesBox.classList.remove('tut-moves-glow');
        const panel = document.getElementById('m3BoosterPanel');
        if (panel) panel.classList.remove('tut-hammer-only');
        if (panel && currentLevelId > 12) panel.classList.remove('tut-boosters-hidden');
        // free play levels / after tut
        if (panel && (currentLevelId === 7 || currentLevelId === 9 || currentLevelId === 10 ||
            currentLevelId === 11 || currentLevelId === 12)) {
            panel.classList.remove('tut-boosters-hidden');
        } else if (panel && currentLevelId <= 8) {
            panel.classList.add('tut-boosters-hidden');
        }
    }

    // Сброс «висящего» состояния при новом уровне
    function resetMatchRuntime() {
        cascadeStepsThisMove = 0;
        busy = false;
        chainActive = false;
        chainQueue.length = 0;
        pendingWork = 0;
        gravityRunning = false;
        reshuffleGuard = 0;
        victorySequenceActive = false;
        outOfMovesOpen = false;
        levelAttemptActive = false;
        if (tutorialState) endTutorialCleanup();
        levelMovesMade = 0;
        if (overlayOutOfMoves) overlayOutOfMoves.classList.add('hidden');
        selected = null;
        activeBooster = null;
        gloveSelectedTile = null;
        dragActiveTile = null;
        ignoreClicksUntil = 0;
        activePlanesCount = 0;
        if (boardEl) boardEl.classList.remove('aiming');
        setBoosterUI(null);
        setBoardTileAnim(true);
        hideVictoryFxLayer();
    }

    // Экспортируем функцию открытия пре-экрана глобально для карты
    window.openPreLevelScreen = openPreLevelScreen;

    // story_mods.js: подсветка выгодного хода и признак «ход игрока уже был»
    window.__m3Hint = {
        highlight: highlightPossibleMove,
        reset: resetHintTimer,
        findMove: findValidSwapMove,
        movesMade: () => levelMovesMade
    };

    // ======================================================================
    

    // L6: при ресайзе окна пересчитать квадратные клетки скролл-поля
    let __scrollResizeTimer = null;
    window.addEventListener('resize', () => {
        if (window.__isScrollField) {
            clearTimeout(__scrollResizeTimer);
            __scrollResizeTimer = setTimeout(() => {
                syncGridDimensions();
                applyScrollTransform();
                scheduleCarpetRedraw(60);
            }, 120);
        } else {
            scheduleCarpetRedraw(100);
        }
    });
    // ResizeObserver для ковра (покрывает все изменения размера #board)
    if (window.ResizeObserver && boardEl) {
        new ResizeObserver(() => scheduleCarpetRedraw(80)).observe(boardEl);
    }

    console.log("match3.js: Все модули игры успешно запущены в едином пространстве!");
})();
