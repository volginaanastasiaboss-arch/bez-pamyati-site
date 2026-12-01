// ================================================
// state.js — сейв, HUD, жизни с регеном, deep-merge
// ================================================

(function() {
    /** Базовый максимум жизней (попытки прохождения уровней) */
    const BASE_MAX_LIVES = 5;
    /** С «Домашним пропуском» / сезонным билетом — макс. 8 */
    const GOLDEN_TICKET_MAX_LIVES = 8;
    /** 1 жизнь восстанавливается за 30 минут */
    const LIFE_REGEN_MS = 30 * 60 * 1000;
    /** Полное восстановление за серебро */
    const REFILL_LIVES_COST = 900;
    /** Бесплатная просьба жизни у сокомандников — кулдаун 2 часа */
    const FRIEND_ASK_COOLDOWN_MS = 2 * 60 * 60 * 1000;
    /** Обратная совместимость: старый код читал MAX_LIVES */
    const MAX_LIVES = BASE_MAX_LIVES;

    /** Курс обмена серебра у Жоры пересчитывается раз в игровой день (множитель) */
    const SILVER_RATE_MIN = 0.6;
    const SILVER_RATE_MAX = 1.6;
    /**
     * Мастерская Михалыча: постоянные апгрейды, покупаются за серебро.
     * Ступень даёт бонус, который читает story_mods.js при старте вылазки.
     */
    const UPGRADES = {
        tesak:   { title: "Тесак",           hint: "+5 серебра за победу",        max: 3, costs: [120, 300, 700] },
        obrez:   { title: "Обрез",           hint: "крупная добыча идёт вдвойне",    max: 3, costs: [200, 500, 1100] },
        bullets: { title: "Серебряные пули", hint: "матч из 4+ даёт +1 к добыче",  max: 3, costs: [260, 620, 1400] }
    };

    const DEFAULT_STATE = {
        lives: BASE_MAX_LIVES,
        // Пак 12.11.2026: новая игра начинается с 0 звёзд (1 звезда = 120 серебра)
        stars: 0,
        // cash — старый алиас; новая игра получает 240 серебра по economy.json
        cash: 0,
        reputation: 10,

        reputation_people: 0,
        reputation_underground: 0,
        reputation_changed: 0,

        currentLevel: 1,
        activeRoom: "living_room",

        // active = что стоит сейчас, owned = максимальный купленный tier (чтобы можно было менять мебель)
        decor: {
            corridor: { entrance_door: { owned: 0, active: 0 } },
            kitchen: { kitchen_set: { owned: 0, active: 0 } },
            living_room: { sofa: { owned: 0, active: 0 } },
            bedroom: { bed: { owned: 0, active: 0 }, wardrobe: { owned: 0, active: 0 } },
            workshop: { workbench: { owned: 0, active: 0 }, ammo_press: { owned: 0, active: 0 } },
            pantry: { shelves: { owned: 0, active: 0 } },
            toilet: { toilet_plumbing: { owned: 0, active: 0 } },
            bathroom: { shower: { owned: 0, active: 0 } }
        },

        completedTasks: [],
        /** [{id, name}] — предметный инвентарь */
        inventory: [],
        collectedCollectibleIds: [],
        /** Уже обысканные search-споты */
        searchedSpots: [],
        /** Открытые локации: старт — гостиная; остальные открываются через карту/порталы */
        unlockedLocations: [
            "living_room"
        ],
        discoveredLocations: [
            "living_room"
        ],
        worldFlags: {
            doorRepaired: false,   // входная дверь починена (tier >= 1)
            doorUnlocked: false,   // ключи использованы / дверь открыта
            streetAccess: false,   // вышли на чистую улицу хотя бы раз
            anomalyAccess: false,  // прошли КПП крепости
            fortressAccess: {}     // fort_id -> true
        },
        boostersPre: { rainbow: 3, combo: 3, doublePlanes: 3 },
        boostersActive: { hammer: 5, glove: 5, broom: 5, weight: 5, fan: 5 },

        /** Серебро — вторая валюта: апгрейды, обмен у Жоры, пошлины патрулей */
        silver: 240,
        /** Курс Жоры: { dayKey, rate } — пересчитывается раз в игровой день */
        silverRate: null,
        /** Ступени апгрейдов Михалыча: 0..max */
        upgrades: { tesak: 0, obrez: 0, bullets: 0 },
        /** Сердца в рюкзаке: можно съесть, отдать или продать */
        heartsStored: 0,
        /** Служебная отметка пройденных финалов (в интерфейсе не показывается) */
        storyEndings: [],
        /** Оплаченные пошлины патрулей: locId -> dayKey */
        patrolPaid: {},

        /** Timestamp, когда началось восстановление недостающей жизни (null = полные жизни) */
        lifeRegenStartedAt: null,
        /** Домашний пропуск / сезонный билет → max 8 жизней */
        goldenTicket: false,
        /** Подарочные жизни «в очереди», если уже максимум (ТЗ Homescapes) */
        pendingGiftLives: 0,
        /** Когда в последний раз просили жизнь у друзей */
        lastFriendAskAt: null,
        /** До какого timestamp действуют ∞ жизни (0/null = нет) */
        unlimitedLivesUntil: null,
        /** Ключ игрового дня YYYY-MM-DD — в начале нового дня жизни полные */
        lastGameDayKey: null,
        /**
         * Уровни-испытания (challenge):
         * challengeBurned[levelId] = true — «первая попытка» уже сорвана (проигрыш/выход)
         * challengeFirstWin[levelId] = true — прошли с 1-й попытки и получили 3★
         */
        challengeBurned: {},
        challengeFirstWin: {},
        /**
         * Подарок кота (событие): серия побед без проигрыша → 1…3 бустера перед уровнем.
         * eventId смена → прогресс сбрасывается.
         */
        catGift: {
            eventId: 'cat_gift_2026',
            streak: 0,       // 0..3 побед подряд
            unlockLevel: 26  // доступно с 26+
        },
        /**
         * Записи по дням для «Дневника Паши»: dayKey -> счётчики дня
         * (сколько уровней прошёл, где был, что нашёл, сколько ушло/пришло).
         */
        dayJournal: {},
        /**
         * Восстановление дома: задачи за ⭐, комнаты по цепочке.
         * unlockedRooms[0] = стартовая; restoredRooms = полностью готовые.
         */
        houseProgress: {
            unlockedRooms: ['living_room'],
            restoredRooms: [],
            completedTasks: []
        }
    };

    const CAT_GIFT_EVENT_ID = 'cat_gift_2026';
    const CAT_GIFT_UNLOCK = 26;
    const CAT_GIFT_MAX = 3;

    let state = {};
    let regenTimerId = null;

    function deepClone(obj) {
        return JSON.parse(JSON.stringify(obj));
    }

    /** Рекурсивный merge: defaults + saved (массивы берём из saved, если есть) */
    function deepMerge(defaults, saved) {
        if (saved === null || saved === undefined) return deepClone(defaults);
        if (Array.isArray(defaults)) {
            return Array.isArray(saved) ? saved.slice() : deepClone(defaults);
        }
        if (typeof defaults !== 'object' || defaults === null) {
            return saved !== undefined ? saved : defaults;
        }
        // Если в defaults объект (например {owned,active}), а в сейве число — не спускаемся в merge
        if (typeof saved !== 'object' || Array.isArray(saved)) {
            return deepClone(defaults);
        }
        const out = {};
        const keys = new Set([...Object.keys(defaults), ...Object.keys(saved || {})]);
        keys.forEach(key => {
            if (defaults[key] !== undefined && typeof defaults[key] === 'object' && defaults[key] !== null && !Array.isArray(defaults[key])) {
                // если saved[key] — примитив (старый format decor), подставляем defaults и не мержим
                if (saved && saved[key] !== undefined && (typeof saved[key] !== 'object' || saved[key] === null || Array.isArray(saved[key]))) {
                    // number decor: {owned:n, active:n}
                    if (typeof saved[key] === 'number') {
                        out[key] = { owned: saved[key], active: saved[key] };
                    } else {
                        out[key] = deepClone(defaults[key]);
                    }
                } else {
                    out[key] = deepMerge(defaults[key], saved ? saved[key] : undefined);
                }
            } else if (saved && saved[key] !== undefined) {
                out[key] = saved[key];
            } else {
                out[key] = deepClone(defaults[key]);
            }
        });
        return out;
    }

    function saveGame() {
        try {
            localStorage.setItem('poacher_game_save', JSON.stringify(state));
        } catch (e) {
            console.error("Не удалось сохранить игру:", e);
        }
    }

    function clampRep(v) {
        return Math.max(-99, Math.min(99, v | 0));
    }

    function getMaxLives() {
        return state.goldenTicket ? GOLDEN_TICKET_MAX_LIVES : BASE_MAX_LIVES;
    }

    function gameDayKey(now) {
        now = now || Date.now();
        const d = new Date(now);
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return y + '-' + m + '-' + day;
    }

    /** Сколько дней храним в дневнике */
    const DAY_JOURNAL_LIMIT = 21;

    /** Запись текущего игрового дня (создаётся лениво, старые дни вычищаются) */
    function dayJournalRec() {
        if (!state.dayJournal) state.dayJournal = {};
        const key = gameDayKey(Date.now());
        let rec = state.dayJournal[key];
        if (!rec) {
            rec = { wins: 0, fails: 0, finds: 0, upgrades: 0,
                cashIn: 0, cashOut: 0, silverIn: 0, silverOut: 0, locs: [] };
            state.dayJournal[key] = rec;
            const keys = Object.keys(state.dayJournal).sort();
            while (keys.length > DAY_JOURNAL_LIMIT) delete state.dayJournal[keys.shift()];
        }
        return rec;
    }

    /** +N к счётчику дня */
    function dayNote(field, amount) {
        amount = Math.abs(amount | 0);
        if (!amount) return;
        const rec = dayJournalRec();
        rec[field] = (rec[field] | 0) + amount;
    }

    /** Отметить, где Паша был в этот день */
    function dayVisit(locId) {
        if (!locId) return;
        const rec = dayJournalRec();
        if (!rec.locs) rec.locs = [];
        if (!rec.locs.includes(locId)) rec.locs.push(locId);
    }

    /** В начале нового игрового дня — жизни полные (как в Homescapes) */
    function checkNewGameDay(now) {
        now = now || Date.now();
        const key = gameDayKey(now);
        if (state.lastGameDayKey === key) return false;
        state.lastGameDayKey = key;
        state.lives = getMaxLives();
        state.lifeRegenStartedAt = null;
        // pending gifts: при полном max часть остаётся в очереди
        tryApplyPendingGifts();
        return true;
    }

    function hasUnlimitedLives(now) {
        now = now || Date.now();
        if (!state.unlimitedLivesUntil) return false;
        if (now >= state.unlimitedLivesUntil) {
            state.unlimitedLivesUntil = null;
            return false;
        }
        return true;
    }

    function msUnlimitedLeft(now) {
        now = now || Date.now();
        if (!hasUnlimitedLives(now)) return 0;
        return Math.max(0, state.unlimitedLivesUntil - now);
    }

    function formatMsCountdown(ms) {
        if (ms <= 0) return "";
        const totalSec = Math.ceil(ms / 1000);
        const h = Math.floor(totalSec / 3600);
        const m = Math.floor((totalSec % 3600) / 60);
        const s = totalSec % 60;
        if (h > 0) return h + ":" + String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
        return m + ":" + String(s).padStart(2, "0");
    }

    /** Подарок друга при max → в очередь, пока не потеряешь жизнь */
    function tryApplyPendingGifts() {
        const max = getMaxLives();
        let changed = false;
        while ((state.pendingGiftLives | 0) > 0 && state.lives < max) {
            state.pendingGiftLives--;
            state.lives++;
            changed = true;
        }
        if (state.lives >= max) state.lifeRegenStartedAt = null;
        return changed;
    }

    /** Сколько жизней должно восстановиться с lifeRegenStartedAt */
    function applyLifeRegen(now) {
        now = now || Date.now();
        checkNewGameDay(now);
        hasUnlimitedLives(now); // сброс просроченного ∞

        const max = getMaxLives();
        if (state.lives > max) {
            state.lives = max;
        }
        if (state.lives >= max) {
            state.lifeRegenStartedAt = null;
            tryApplyPendingGifts();
            return false;
        }
        // При ∞ жизнях реген «на фоне» не обязателен, но копящиеся жизни полезны после ∞
        if (!state.lifeRegenStartedAt) {
            state.lifeRegenStartedAt = now;
            return true;
        }
        const elapsed = now - state.lifeRegenStartedAt;
        if (elapsed < LIFE_REGEN_MS) return false;

        const gained = Math.floor(elapsed / LIFE_REGEN_MS);
        if (gained <= 0) return false;

        const before = state.lives;
        state.lives = Math.min(max, state.lives + gained);
        if (state.lives >= max) {
            state.lifeRegenStartedAt = null;
        } else {
            state.lifeRegenStartedAt = state.lifeRegenStartedAt + gained * LIFE_REGEN_MS;
        }
        tryApplyPendingGifts();
        return state.lives !== before;
    }

    function msUntilNextLife() {
        applyLifeRegen();
        const max = getMaxLives();
        if (state.lives >= max || !state.lifeRegenStartedAt) return 0;
        const left = LIFE_REGEN_MS - (Date.now() - state.lifeRegenStartedAt);
        return Math.max(0, left);
    }

    function formatRegenCountdown() {
        if (hasUnlimitedLives()) return formatMsCountdown(msUnlimitedLeft());
        return formatMsCountdown(msUntilNextLife());
    }

    function scheduleRegenTicker() {
        if (regenTimerId) clearInterval(regenTimerId);
        regenTimerId = setInterval(() => {
            if (applyLifeRegen()) {
                updateHUD();
                saveGame();
            } else {
                // обновляем подпись таймера на HUD
                updateHUD();
            }
        }, 1000);
    }

    function loadGame() {
        const savedData = localStorage.getItem('poacher_game_save');
        if (savedData) {
            try {
                const parsed = JSON.parse(savedData);
                // ВАЖНО: до merge приводим decor.item=number → {owned,active},
                // иначе deepMerge({owned,active}, 2) затирает прогресс мебели в нули.
                if (parsed && parsed.decor) coerceDecorInPlace(parsed.decor);
                state = deepMerge(DEFAULT_STATE, parsed);
            } catch (e) {
                console.error("Повреждённый сейв, сброс:", e);
                state = deepClone(DEFAULT_STATE);
            }
        } else {
            state = deepClone(DEFAULT_STATE);
        }

        // Нормализация после merge
        if (!Array.isArray(state.completedTasks)) state.completedTasks = [];
        if (!Array.isArray(state.inventory)) state.inventory = [];
        if (!Array.isArray(state.collectedCollectibleIds)) state.collectedCollectibleIds = [];
        if (!Array.isArray(state.searchedSpots)) state.searchedSpots = [];
        if (!Array.isArray(state.unlockedLocations)) state.unlockedLocations = [];
        if (!Array.isArray(state.discoveredLocations)) state.discoveredLocations = [];
        // Объединяем со стартовыми комнатами (старые сейвы не теряют доступ к квартире)
        state.unlockedLocations = uniqueStrings(
            DEFAULT_STATE.unlockedLocations.concat(state.unlockedLocations)
        );
        state.discoveredLocations = uniqueStrings(
            DEFAULT_STATE.discoveredLocations.concat(state.discoveredLocations)
        );
        if (!state.worldFlags) state.worldFlags = deepClone(DEFAULT_STATE.worldFlags);
        if (!state.worldFlags.fortressAccess) state.worldFlags.fortressAccess = {};
        if (!state.boostersPre) state.boostersPre = deepClone(DEFAULT_STATE.boostersPre);
        if (!state.boostersActive) state.boostersActive = deepClone(DEFAULT_STATE.boostersActive);
        if (!state.challengeBurned || typeof state.challengeBurned !== 'object') state.challengeBurned = {};
        if (!state.challengeFirstWin || typeof state.challengeFirstWin !== 'object') state.challengeFirstWin = {};
        if (!state.catGift || typeof state.catGift !== 'object') {
            state.catGift = deepClone(DEFAULT_STATE.catGift);
        }
        // Новый запуск события — старый прогресс не учитывается
        if (state.catGift.eventId !== CAT_GIFT_EVENT_ID) {
            state.catGift = {
                eventId: CAT_GIFT_EVENT_ID,
                streak: 0,
                unlockLevel: CAT_GIFT_UNLOCK
            };
        }
        if (typeof state.catGift.streak !== 'number' || state.catGift.streak < 0) state.catGift.streak = 0;
        state.catGift.streak = Math.min(CAT_GIFT_MAX, state.catGift.streak | 0);
        if (!state.houseProgress || typeof state.houseProgress !== 'object') {
            state.houseProgress = deepClone(DEFAULT_STATE.houseProgress);
        }
        if (!Array.isArray(state.houseProgress.unlockedRooms) || !state.houseProgress.unlockedRooms.length) {
            state.houseProgress.unlockedRooms = ['living_room'];
        }
        if (!Array.isArray(state.houseProgress.restoredRooms)) state.houseProgress.restoredRooms = [];
        if (!Array.isArray(state.houseProgress.completedTasks)) state.houseProgress.completedTasks = [];
        // гарантируем стартовую комнату в unlockedLocations
        if (!state.unlockedLocations.includes('living_room')) {
            state.unlockedLocations.push('living_room');
        }
        if (typeof state.lives !== 'number' || state.lives < 0) state.lives = getMaxLives();
        if (typeof state.pendingGiftLives !== 'number' || state.pendingGiftLives < 0) state.pendingGiftLives = 0;
        if (state.goldenTicket == null) state.goldenTicket = false;
        if (state.unlimitedLivesUntil != null && typeof state.unlimitedLivesUntil !== 'number') {
            state.unlimitedLivesUntil = null;
        }
        if (state.lives > getMaxLives() && !hasUnlimitedLives()) {
            // не режем ниже pending — max cap
            state.lives = getMaxLives();
        }
        if (!state.activeRoom) state.activeRoom = "living_room";

        // Миграция валюты: ₽ убраны из экономики — всё считается в серебре.
        // Старый баланс конвертируем 1:1 (ровно столько же игрок и получал
        // за уровень в новых единицах), дальше cash держим нулём.
        if (typeof state.cash === 'number' && state.cash > 0) {
            state.silver = (state.silver | 0) + (state.cash | 0);
            state.cash = 0;
        }

        normalizeDecorTree();
        normalizeInventory();
        migrateKeyItems();

        checkNewGameDay();
        applyLifeRegen();
        updateHUD();
        scheduleRegenTicker();
        saveGame();
    }

    function uniqueStrings(arr) {
        const out = [];
        const seen = Object.create(null);
        (arr || []).forEach(x => {
            if (x && !seen[x]) { seen[x] = true; out.push(x); }
        });
        return out;
    }

    /** Приводит decor-дерево in-place: number → {owned, active} */
    function coerceDecorInPlace(decor) {
        if (!decor || typeof decor !== 'object') return;
        Object.keys(decor).forEach(room => {
            if (!decor[room] || typeof decor[room] !== 'object') return;
            Object.keys(decor[room]).forEach(item => {
                const val = decor[room][item];
                if (typeof val === 'number') {
                    decor[room][item] = { owned: val, active: val };
                }
            });
        });
    }

    /** Старый формат decor.item = number → {owned, active} */
    function normalizeDecorTree() {
        if (!state.decor) state.decor = deepClone(DEFAULT_STATE.decor);
        Object.keys(DEFAULT_STATE.decor).forEach(room => {
            if (!state.decor[room]) state.decor[room] = deepClone(DEFAULT_STATE.decor[room]);
            Object.keys(DEFAULT_STATE.decor[room]).forEach(item => {
                const val = state.decor[room][item];
                if (typeof val === 'number') {
                    state.decor[room][item] = { owned: val, active: val };
                } else if (!val || typeof val !== 'object') {
                    state.decor[room][item] = { owned: 0, active: 0 };
                } else {
                    if (typeof val.owned !== 'number') val.owned = Number(val.active) || 0;
                    if (typeof val.active !== 'number') val.active = Number(val.owned) || 0;
                    // active не может быть выше owned
                    if (val.active > val.owned) val.active = val.owned;
                }
            });
        });
        // дверь: sync flag
        const door = state.decor.corridor && state.decor.corridor.entrance_door;
        if (door && door.owned >= 1) state.worldFlags.doorRepaired = true;
    }

    function normalizeInventory() {
        state.inventory = (state.inventory || []).map(entry => {
            if (typeof entry === 'string') {
                return { id: 'legacy_' + entry, name: entry };
            }
            if (entry && typeof entry === 'object') {
                return {
                    id: entry.id || ('legacy_' + (entry.name || 'item')),
                    name: entry.name || entry.id || 'предмет',
                    ...(typeof entry.code === 'string' ? { code: entry.code } : {})
                };
            }
            return null;
        }).filter(Boolean);
    }

    function isApartmentKeyName(name) {
        const key = String(name || '').replace(/^[^А-Яа-яЁё]+/, '').trim().toLowerCase();
        return ['ключи', 'связка ключей', 'ключи от квартиры', 'ключи от двери', 'ключи с крючка в ванной'].includes(key);
    }

    /** Старые ключи от квартиры могли храниться только по имени. */
    function migrateKeyItems() {
        const hasId = state.inventory.some(it => it && it.id === 'apartment_keys');
        if (hasId) return;
        const byName = state.inventory.find(it => it && (it.code === 'bathroom_keys' || isApartmentKeyName(it.name)));
        if (byName) {
            byName.id = 'apartment_keys';
            if (!state.collectedCollectibleIds.includes('apartment_keys')) {
                state.collectedCollectibleIds.push('apartment_keys');
            }
        }
    }

    function readDecorSlot(room, item) {
        if (!state.decor[room] || !state.decor[room][item]) {
            return { owned: 0, active: 0 };
        }
        const val = state.decor[room][item];
        if (typeof val === 'number') return { owned: val, active: val };
        return { owned: val.owned || 0, active: val.active || 0 };
    }

    function updateHUD() {
        const hudLives = document.getElementById('hudLives');
        const hudStars = document.getElementById('hudStars');
        const hudRep = document.getElementById('hudRep');
        const livesStat = document.querySelector('.lives-stat');

        if (hudLives) {
            const max = getMaxLives();
            const unlimited = hasUnlimitedLives();
            const cd = formatRegenCountdown();
            const pending = state.pendingGiftLives | 0;

            // Левый верх: «3/5 · 12:34» — попытки + таймер до следующей
            if (unlimited) {
                hudLives.textContent = cd ? ("∞ · " + cd) : "∞";
                hudLives.title = "Неограниченные жизни ещё " + (cd || "…") +
                    "\nОбычные: " + state.lives + "/" + max +
                    (pending ? ("\nПодарки в очереди: +" + pending) : "");
            } else {
                const stock = state.lives + "/" + max + (pending > 0 ? ("+" + pending) : "");
                hudLives.textContent = (cd && state.lives < max) ? (stock + " · " + cd) : stock;
                hudLives.title =
                    "Жизни = попытки прохождения уровней\n" +
                    "Сейчас: " + state.lives + " из " + max +
                    (cd && state.lives < max ? ("\nДо следующей жизни: " + cd + " (30 мин / 1 ❤️)") : "\nЗапас полный") +
                    (pending ? ("\nБесплатные от команды в очереди: +" + pending) : "") +
                    (state.goldenTicket ? "\n🏠 Домашний пропуск: макс. 8" : "\nПо умолчанию макс. 5 (с пропуском — 8)");
            }
            if (livesStat) {
                livesStat.classList.toggle('lives-unlimited', unlimited);
                livesStat.classList.toggle('lives-empty', !unlimited && state.lives <= 0);
            }
        }
        if (hudStars) hudStars.textContent = state.stars;
        const hudSilver = document.getElementById('hudSilver');
        if (hudSilver) {
            hudSilver.textContent = (state.silver | 0) + " г";
            hudSilver.title = "Серебро: " + (state.silver | 0) + " грамм";
        }
        if (hudRep) {
            const total = state.reputation_people + state.reputation_underground + state.reputation_changed;
            hudRep.textContent = total;
            hudRep.title = "Люди: " + state.reputation_people +
                " · Подполье: " + state.reputation_underground +
                " · Изменённые: " + state.reputation_changed;
        }
    }

    const GameState = {
        /** @deprecated use getMaxLives() — база 5, с билетом 8 */
        MAX_LIVES,
        BASE_MAX_LIVES,
        GOLDEN_TICKET_MAX_LIVES,
        LIFE_REGEN_MS,
        REFILL_LIVES_COST,
        FRIEND_ASK_COOLDOWN_MS,

        // Ручные слоты сохранений: отдать актуальный снимок и записать текущий прогресс
        save: () => { saveGame(); return true; },
        getStateSnapshot: () => JSON.parse(JSON.stringify(state)),

        getStars: () => state.stars,
        getLives: () => {
            if (applyLifeRegen()) {
                updateHUD();
                saveGame();
            }
            return state.lives;
        },
        getMaxLives: () => getMaxLives(),
        getMsUntilNextLife: () => msUntilNextLife(),
        getLifeRegenLabel: () => formatRegenCountdown(),
        hasUnlimitedLives: () => hasUnlimitedLives(),
        getUnlimitedMsLeft: () => msUnlimitedLeft(),
        getPendingGiftLives: () => state.pendingGiftLives | 0,
        hasGoldenTicket: () => !!state.goldenTicket,

        canPlayLevel: () => {
            if (applyLifeRegen()) {
                updateHUD();
                saveGame();
            }
            if (hasUnlimitedLives()) return true;
            return state.lives > 0;
        },

        getCash: () => state.silver | 0,
        getCurrentLevel: () => state.currentLevel,

        getReputation: () => state.reputation_people + state.reputation_underground + state.reputation_changed,
        getReputationPeople: () => state.reputation_people,
        getReputationUnderground: () => state.reputation_underground,
        getReputationChanged: () => state.reputation_changed,

        getPreBoosterCount: (type) => state.boostersPre[type] || 0,
        getActiveBoosterCount: (type) => state.boostersActive[type] || 0,

        isTaskCompleted: (taskId) => state.completedTasks.includes(taskId),
        getActiveRoom: () => state.activeRoom || "living_room",
        setActiveRoom: (room) => {
            // Система ремонта дома убрана — комнаты открываются свободно
            state.activeRoom = room;
            dayVisit(room);
            if (!state.discoveredLocations.includes(room)) {
                state.discoveredLocations.push(room);
            }
            if (!state.unlockedLocations.includes(room)) {
                state.unlockedLocations.push(room);
            }
            saveGame();
            return true;
        },
        /** Без проверки house (fallback сейва) */
        _forceActiveRoom: (room) => {
            state.activeRoom = room || 'living_room';
            if (!state.unlockedLocations.includes(state.activeRoom)) {
                state.unlockedLocations.push(state.activeRoom);
            }
            saveGame();
        },

        _ensureHouseProgress: () => {
            if (!state.houseProgress) {
                state.houseProgress = deepClone(DEFAULT_STATE.houseProgress);
            }
            return state.houseProgress;
        },
        _saveHouseProgress: (p) => {
            state.houseProgress = p || state.houseProgress;
            saveGame();
        },
        getHouseProgress: () => deepClone(state.houseProgress || DEFAULT_STATE.houseProgress),

        /** Активный tier мебели (что видно/стоит) */
        getDecorLevel: (room, item) => readDecorSlot(room, item).active,

        /** Максимум купленного tier */
        getDecorOwned: (room, item) => readDecorSlot(room, item).owned,

        /** Переключить уже купленный вариант мебели */
        setDecorActive: (room, item, level) => {
            if (!state.decor[room]) state.decor[room] = {};
            const slot = readDecorSlot(room, item);
            if (level < 0 || level > slot.owned) return false;
            state.decor[room][item] = { owned: slot.owned, active: level };
            saveGame();
            return true;
        },

        /** Купить tier (owned = max, active = этот tier) */
        buyDecorLevel: (room, item, level) => {
            if (!state.decor[room]) state.decor[room] = {};
            const slot = readDecorSlot(room, item);
            const owned = Math.max(slot.owned, level);
            state.decor[room][item] = { owned: owned, active: level };
            if (room === 'corridor' && item === 'entrance_door' && owned >= 1) {
                state.worldFlags.doorRepaired = true;
            }
            saveGame();
            return true;
        },

        /** Совместимость: setDecorLevel = сделать active (если owned хватает) или купить */
        setDecorLevel: (room, item, level) => {
            const slot = readDecorSlot(room, item);
            if (level <= slot.owned) {
                state.decor[room][item] = { owned: slot.owned, active: level };
            } else {
                state.decor[room][item] = { owned: level, active: level };
            }
            if (room === 'corridor' && item === 'entrance_door' && level >= 1) {
                state.worldFlags.doorRepaired = true;
            }
            saveGame();
        },

        getInventory: () => state.inventory || [],

        addInventoryItem: (itemId, itemName, code) => {
            if (!state.inventory) state.inventory = [];
            // не дублируем уникальные id
            if (itemId && state.inventory.some(it => it && it.id === itemId)) {
                return false;
            }
            state.inventory.push({
                id: itemId || ('item_' + Date.now()),
                name: itemName || itemId,
                ...(code ? { code } : {})
            });
            if (!state.collectedCollectibleIds) state.collectedCollectibleIds = [];
            if (itemId && !state.collectedCollectibleIds.includes(itemId)) {
                state.collectedCollectibleIds.push(itemId);
            }
            dayNote('finds', 1);
            saveGame();
            return true;
        },

        hasItem: (itemId) => {
            return (state.inventory || []).some(it => {
                if (!it) return false;
                if (typeof it === 'string') {
                    return it === itemId || (itemId === 'apartment_keys' && isApartmentKeyName(it));
                }
                if (it.id === itemId) return true;
                // fallback по имени для квестовых ключей
                if (itemId === 'apartment_keys' && (it.code === 'bathroom_keys' || isApartmentKeyName(it.name))) return true;
                return false;
            });
        },

        removeItem: (itemId) => {
            const before = state.inventory.length;
            state.inventory = (state.inventory || []).filter(it => !(it && it.id === itemId));
            if (state.inventory.length !== before) {
                saveGame();
                return true;
            }
            return false;
        },

        isCollectibleCollected: (itemId) => {
            return state.collectedCollectibleIds ? state.collectedCollectibleIds.includes(itemId) : false;
        },

        /** Списать конкретные экземпляры одной операцией и вернуть их число. */
        consumeInventoryIds: (ids) => {
            const set = new Set((ids || []).filter(Boolean));
            if (!set.size || !Array.isArray(state.inventory)) return 0;
            const before = state.inventory.length;
            state.inventory = state.inventory.filter(it => !(it && set.has(it.id)));
            const removed = before - state.inventory.length;
            if (removed) { dayNote('finds', 0); saveGame(); }
            return removed;
        },

        markCollected: (itemId) => {
            if (!state.collectedCollectibleIds) state.collectedCollectibleIds = [];
            if (itemId && !state.collectedCollectibleIds.includes(itemId)) {
                state.collectedCollectibleIds.push(itemId);
                saveGame();
            }
        },

        isSpotSearched: (spotId) => (state.searchedSpots || []).includes(spotId),
        markSpotSearched: (spotId) => {
            if (!state.searchedSpots) state.searchedSpots = [];
            if (!state.searchedSpots.includes(spotId)) {
                state.searchedSpots.push(spotId);
                saveGame();
            }
        },

        isLocationUnlocked: (locId) => (state.unlockedLocations || []).includes(locId),
        unlockLocation: (locId) => {
            if (!state.unlockedLocations) state.unlockedLocations = [];
            if (!state.unlockedLocations.includes(locId)) {
                state.unlockedLocations.push(locId);
            }
            if (!state.discoveredLocations.includes(locId)) {
                state.discoveredLocations.push(locId);
            }
            saveGame();
        },
        getUnlockedLocations: () => (state.unlockedLocations || []).slice(),
        getDiscoveredLocations: () => (state.discoveredLocations || []).slice(),

        getWorldFlags: () => deepClone(state.worldFlags || {}),
        setWorldFlag: (key, value) => {
            if (!state.worldFlags) state.worldFlags = deepClone(DEFAULT_STATE.worldFlags);
            state.worldFlags[key] = value;
            saveGame();
        },
        unlockFortress: (fortId) => {
            if (!state.worldFlags) state.worldFlags = deepClone(DEFAULT_STATE.worldFlags);
            if (!state.worldFlags.fortressAccess) state.worldFlags.fortressAccess = {};
            state.worldFlags.fortressAccess[fortId] = true;
            saveGame();
        },
        isFortressUnlocked: (fortId) => !!(state.worldFlags && state.worldFlags.fortressAccess && state.worldFlags.fortressAccess[fortId]),


        addStars: (amount) => {
            amount = Math.max(0, amount | 0);
            if (!amount) return;
            state.stars = (state.stars | 0) + amount;
            updateHUD();
            saveGame();
        },
        spendStars: (amount) => {
            amount = Math.max(0, amount | 0);
            if (amount === 0) return true;
            if (state.stars >= amount) {
                state.stars -= amount;
                updateHUD();
                saveGame();
                return true;
            }
            return false;
        },

        /**
         * ₽ упразднены: старый cash-API работает поверх серебра,
         * чтобы ни один старый вызов не завис на нулевом балансе.
         */
        addCash: (amount) => GameState.addSilver(amount),
        spendCash: (amount) => GameState.spendSilver(amount),

        // ---------------- Серебро (сеттинг-валюта) ----------------
        getSilver: () => state.silver | 0,
        addSilver: (amount) => {
            state.silver = Math.max(0, (state.silver | 0) + (amount | 0));
            if (amount < 0) dayNote('silverOut', amount);
            else dayNote('silverIn', amount);
            updateHUD();
            saveGame();
        },
        spendSilver: (amount) => {
            amount = Math.max(0, amount | 0);
            if ((state.silver | 0) >= amount) {
                state.silver -= amount;
                dayNote('silverOut', amount);
                updateHUD();
                saveGame();
                return true;
            }
            return false;
        },

        /**
         * Курс Жоры на сегодня. Курс устойчив в течение игрового дня
         * и считается от даты — один и тот же в любом прохождении дня.
         */
        getSilverRate: () => {
            const key = gameDayKey(Date.now());
            if (!state.silverRate || state.silverRate.dayKey !== key) {
                const seed = key.split('-').reduce((a, s) => a * 31 + (parseInt(s, 10) || 0), 7);
                const x = Math.abs(Math.sin(seed) * 10000) % 1;
                const rate = SILVER_RATE_MIN + x * (SILVER_RATE_MAX - SILVER_RATE_MIN);
                state.silverRate = { dayKey: key, rate: Math.round(rate * 100) / 100 };
                saveGame();
            }
            return state.silverRate.rate;
        },

        // ---------------- Апгрейды ----------------
        getUpgrade: (id) => (state.upgrades && state.upgrades[id]) | 0,
        getUpgrades: () => deepClone(state.upgrades || {}),
        /** Описания ветвей Михалыча — для витрины story_mods.js */
        getUpgradeDefs: () => deepClone(UPGRADES),
        getSilverRateInfo: () => ({ dayKey: gameDayKey(Date.now()) }),
        /** mult — множитель цены (ремонт мастерской даёт скидку 0.75) */
        upgradeCost: (id, mult) => {
            const def = UPGRADES[id];
            if (!def) return null;
            const lvl = (state.upgrades && state.upgrades[id]) | 0;
            if (lvl >= def.max) return null;
            const raw = def.costs[lvl];
            const m = (typeof mult === "number" && mult > 0 && mult < 1) ? mult : 1;
            return Math.round(raw * m);
        },
        buyUpgrade: (id, mult) => {
            const def = UPGRADES[id];
            if (!def) return { ok: false, reason: "unknown" };
            if (!state.upgrades) state.upgrades = { tesak: 0, obrez: 0, bullets: 0 };
            const lvl = state.upgrades[id] | 0;
            if (lvl >= def.max) return { ok: false, reason: "max" };
            const raw = def.costs[lvl];
            const m = (typeof mult === "number" && mult > 0 && mult < 1) ? mult : 1;
            const cost = Math.round(raw * m);
            if ((state.silver | 0) < cost) return { ok: false, reason: "silver", cost };
            state.silver -= cost;
            state.upgrades[id] = lvl + 1;
            dayNote('silverOut', cost);
            dayNote('upgrades', 1);
            updateHUD();
            saveGame();
            return { ok: true, level: lvl + 1 };
        },

        // ---------------- Сердце как валюта ----------------
        getHeartsStored: () => state.heartsStored | 0,
        addHeartStored: (n) => {
            state.heartsStored = Math.max(0, (state.heartsStored | 0) + (n | 0));
            saveGame();
        },
        spendHeartStored: () => {
            if ((state.heartsStored | 0) > 0) {
                state.heartsStored -= 1;
                saveGame();
                return true;
            }
            return false;
        },
        // ---------------- Дневник Паши ----------------
        /** Записи по дням: новые сверху */
        getDayJournal: () => {
            const journal = state.dayJournal || {};
            return Object.keys(journal).sort().reverse().map(day => {
                const rec = journal[day] || {};
                return {
                    day: day,
                    wins: rec.wins | 0,
                    fails: rec.fails | 0,
                    finds: rec.finds | 0,
                    upgrades: rec.upgrades | 0,
                    cashIn: rec.cashIn | 0,
                    cashOut: rec.cashOut | 0,
                    silverIn: rec.silverIn | 0,
                    silverOut: rec.silverOut | 0,
                    locs: (rec.locs || []).slice()
                };
            });
        },
        getStoryEndings: () => (state.storyEndings || []).slice(),
        markStoryEnding: (name) => {
            if (!state.storyEndings) state.storyEndings = [];
            if (name && !state.storyEndings.includes(name)) {
                state.storyEndings.push(name);
                saveGame();
                return true;
            }
            return false;
        },

        // ---------------- Патрули ----------------
        isPatrolPaid: (locId) => !!(state.patrolPaid && state.patrolPaid[locId] === gameDayKey(Date.now())),
        payPatrol: (locId) => {
            if (!state.patrolPaid) state.patrolPaid = {};
            state.patrolPaid[locId] = gameDayKey(Date.now());
            saveGame();
        },

        addFactionRep: (faction, amount) => {
            if (faction === 'people') state.reputation_people = clampRep(state.reputation_people + amount);
            else if (faction === 'underground') state.reputation_underground = clampRep(state.reputation_underground + amount);
            else if (faction === 'changed') state.reputation_changed = clampRep(state.reputation_changed + amount);
            updateHUD();
            saveGame();
        },

        /**
         * Потеря жизни: проигрыш / выход с уровня.
         * При ∞ жизнях — не тратится. После потери подтягиваются pending gift.
         * @returns {boolean} true если жизнь реально списана
         */
        loseLife: () => {
            applyLifeRegen();
            if (hasUnlimitedLives()) {
                updateHUD();
                saveGame();
                return false;
            }
            if (state.lives > 0) {
                state.lives--;
                dayNote('fails', 1);
                const max = getMaxLives();
                if (state.lives < max && !state.lifeRegenStartedAt) {
                    state.lifeRegenStartedAt = Date.now();
                }
                tryApplyPendingGifts();
                updateHUD();
                saveGame();
                return true;
            }
            return false;
        },

        /** +1 жизнь (не выше max). Если max — в очередь подарков. */
        addLife: (asGift) => {
            applyLifeRegen();
            const max = getMaxLives();
            if (state.lives < max) {
                state.lives++;
                if (state.lives >= max) state.lifeRegenStartedAt = null;
                updateHUD();
                saveGame();
                return true;
            }
            if (asGift) {
                state.pendingGiftLives = (state.pendingGiftLives | 0) + 1;
                updateHUD();
                saveGame();
                return true; // принят в очередь
            }
            return false;
        },

        /** Полностью восстановить жизни до max (магазин / награда) */
        refillLives: () => {
            applyLifeRegen();
            state.lives = getMaxLives();
            state.lifeRegenStartedAt = null;
            tryApplyPendingGifts();
            updateHUD();
            saveGame();
        },

        /** Купить полное восстановление за серебро */
        buyRefillLives: () => {
            applyLifeRegen();
            if (hasUnlimitedLives()) return { ok: false, reason: 'unlimited' };
            if (state.lives >= getMaxLives() && !(state.pendingGiftLives > 0)) {
                return { ok: false, reason: 'full' };
            }
            if ((state.silver | 0) < REFILL_LIVES_COST) return { ok: false, reason: 'silver' };
            state.silver -= REFILL_LIVES_COST;
            state.lives = getMaxLives();
            state.lifeRegenStartedAt = null;
            tryApplyPendingGifts();
            updateHUD();
            saveGame();
            return { ok: true };
        },

        /**
         * Подарок жизни от друга/команды.
         * При max — в очередь (нельзя использовать, пока не потеряешь жизнь).
         */
        receiveGiftLife: (fromName) => {
            applyLifeRegen();
            const max = getMaxLives();
            if (state.lives < max) {
                state.lives++;
                if (state.lives >= max) state.lifeRegenStartedAt = null;
                updateHUD();
                saveGame();
                return { ok: true, queued: false, from: fromName || 'друг' };
            }
            state.pendingGiftLives = (state.pendingGiftLives | 0) + 1;
            updateHUD();
            saveGame();
            return { ok: true, queued: true, from: fromName || 'друг' };
        },

        /** Просьба жизни: раз в 2 часа (соло — симуляция ответа друга) */
        askFriendForLife: () => {
            applyLifeRegen();
            const now = Date.now();
            if (state.lastFriendAskAt && (now - state.lastFriendAskAt) < FRIEND_ASK_COOLDOWN_MS) {
                const left = FRIEND_ASK_COOLDOWN_MS - (now - state.lastFriendAskAt);
                return { ok: false, reason: 'cooldown', msLeft: left, label: formatMsCountdown(left) };
            }
            state.lastFriendAskAt = now;
            // Симуляция: друг присылает жизнь
            const res = GameState.receiveGiftLife('Товарищ');
            saveGame();
            return Object.assign({ ok: true, asked: true }, res);
        },

        getFriendAskCooldownLabel: () => {
            if (!state.lastFriendAskAt) return "";
            const left = FRIEND_ASK_COOLDOWN_MS - (Date.now() - state.lastFriendAskAt);
            if (left <= 0) return "";
            return formatMsCountdown(left);
        },

        /** Домашний пропуск / сезонный билет → max 8 жизней */
        setHomePass: (on) => GameState.setGoldenTicket(on),
        setGoldenTicket: (on) => {
            state.goldenTicket = !!on;
            if (state.lives > getMaxLives() && !hasUnlimitedLives()) {
                state.lives = getMaxLives();
            }
            tryApplyPendingGifts();
            updateHUD();
            saveGame();
        },

        /**
         * Неограниченные жизни (награда квестов/событий): 30 мин … 6 ч.
         * @param {number} ms длительность; кламп 30м–6ч
         */
        grantUnlimitedLives: (ms) => {
            const MIN = 30 * 60 * 1000;
            const MAX = 6 * 60 * 60 * 1000;
            let dur = Math.max(MIN, Math.min(MAX, ms | 0));
            if (!dur || dur < MIN) dur = MIN;
            const now = Date.now();
            const base = hasUnlimitedLives(now) ? state.unlimitedLivesUntil : now;
            state.unlimitedLivesUntil = base + dur;
            updateHUD();
            saveGame();
            return state.unlimitedLivesUntil;
        },

        /** Начало нового дня вручную (отладка / «Начать новый день») */
        forceNewGameDay: () => {
            state.lastGameDayKey = null;
            checkNewGameDay();
            updateHUD();
            saveGame();
        },

        /** Награда и следующий уровень сохраняются до анимации победы одной записью. */
        finishMatchVictory: (levelId, rewards) => {
            if ((levelId | 0) !== (state.currentLevel | 0)) return 0;
            if (rewards.challengeFirstTry) {
                state.challengeFirstWin[levelId] = true;
                delete state.challengeBurned[levelId];
            }
            let streak = 0;
            if (GameState.isCatGiftActive()) {
                streak = Math.min(CAT_GIFT_MAX, (state.catGift.streak | 0) + 1);
                state.catGift.streak = streak;
            }
            const silver = Math.max(0, rewards.coins | 0);
            state.silver = (state.silver | 0) + silver;
            state.stars = (state.stars | 0) + Math.max(0, (rewards.starCurrency ?? 1) | 0);
            state.currentLevel++;
            dayNote('silverIn', silver);
            dayNote('wins', 1);
            updateHUD();
            saveGame();
            return streak;
        },

        nextLevel: () => {
            state.currentLevel++;
            dayNote('wins', 1);
            saveGame();
        },

        /**
         * Испытание: ещё доступна «первая попытка» (не проигрывали и не выходили).
         * Победа с 1-й попытки → особая награда 3★.
         */
        isChallengeFirstAttempt: (levelId) => {
            const id = String(levelId | 0);
            if (state.challengeFirstWin && state.challengeFirstWin[id]) return false;
            if (state.challengeBurned && state.challengeBurned[id]) return false;
            return true;
        },
        hasChallengeFirstWin: (levelId) => {
            const id = String(levelId | 0);
            return !!(state.challengeFirstWin && state.challengeFirstWin[id]);
        },
        /** Проигрыш / выход с испытания — сжигаем шанс на 3★ с 1-й попытки */
        burnChallengeAttempt: (levelId) => {
            const id = String(levelId | 0);
            if (!state.challengeBurned) state.challengeBurned = {};
            if (state.challengeFirstWin && state.challengeFirstWin[id]) return false;
            if (state.challengeBurned[id]) return false;
            state.challengeBurned[id] = true;
            saveGame();
            return true;
        },
        /** Отметить победу с 1-й попытки (3★) */
        markChallengeFirstWin: (levelId) => {
            const id = String(levelId | 0);
            if (!state.challengeFirstWin) state.challengeFirstWin = {};
            state.challengeFirstWin[id] = true;
            if (state.challengeBurned) delete state.challengeBurned[id];
            saveGame();
        },

        // ---------- Подарок кота ----------
        /** Событие активно, если прогресс ≥ 26 */
        isCatGiftActive: () => {
            const unlocked = (state.currentLevel | 0) >= (state.catGift && state.catGift.unlockLevel || CAT_GIFT_UNLOCK);
            return unlocked && state.catGift && state.catGift.eventId === CAT_GIFT_EVENT_ID;
        },
        /** Сколько бустеров выбросить перед уровнем (0…3) = текущая серия */
        getCatGiftBonusCount: () => {
            if (!GameState.isCatGiftActive()) return 0;
            return Math.min(CAT_GIFT_MAX, Math.max(0, state.catGift.streak | 0));
        },
        getCatGiftStreak: () => (state.catGift && state.catGift.streak) | 0,
        getCatGiftMax: () => CAT_GIFT_MAX,
        getCatGiftUnlockLevel: () => CAT_GIFT_UNLOCK,
        /** Победа без проигрыша: серия +1 (кап 3) */
        recordCatGiftWin: () => {
            if (!GameState.isCatGiftActive()) return 0;
            state.catGift.streak = Math.min(CAT_GIFT_MAX, (state.catGift.streak | 0) + 1);
            saveGame();
            return state.catGift.streak;
        },
        /** Проигрыш / выход: серия и «накопленные» бонусы сброшены */
        resetCatGiftStreak: () => {
            if (!state.catGift) return;
            if ((state.catGift.streak | 0) === 0) return;
            state.catGift.streak = 0;
            saveGame();
        },

        completeTask: (taskId) => {
            if (!state.completedTasks.includes(taskId)) {
                state.completedTasks.push(taskId);
                saveGame();
            }
        },

        useOrBuyPreBooster: (type, cost) => {
            if (state.boostersPre[type] > 0) {
                state.boostersPre[type]--;
                saveGame();
                return true;
            } else if ((state.silver | 0) >= cost) {
                state.silver -= cost;
                updateHUD();
                saveGame();
                return true;
            }
            return false;
        },

        useOrBuyActiveBooster: (type, cost) => {
            if (state.boostersActive[type] > 0) {
                state.boostersActive[type]--;
                saveGame();
                return true;
            } else if ((state.silver | 0) >= cost) {
                state.silver -= cost;
                updateHUD();
                saveGame();
                return true;
            }
            return false;
        },

        addPreBooster: (type, amount) => {
            state.boostersPre[type] = (state.boostersPre[type] || 0) + amount;
            saveGame();
        },

        addActiveBooster: (type, amount) => {
            state.boostersActive[type] = (state.boostersActive[type] || 0) + amount;
            saveGame();
        },

        resetAll: () => {
            state = deepClone(DEFAULT_STATE);
            updateHUD();
            saveGame();
        },

        /** Для отладки / UI */
        _refreshHUD: updateHUD
    };

    window.GameState = GameState;

    function openLivesPanel() {
        applyLifeRegen();
        const overlay = document.getElementById('overlayLives');
        const status = document.getElementById('livesStatusText');
        const regen = document.getElementById('livesRegenText');
        const costEl = document.getElementById('livesRefillCost');
        const hint = document.getElementById('livesHint');
        const lead = document.getElementById('livesLeadText');
        const max = getMaxLives();
        if (lead) {
            lead.textContent = "Жизни — попытки прохождения уровней. " +
                "Проигрыш или выход с уровня: −1 ❤️.";
        }
        if (status) {
            if (hasUnlimitedLives()) {
                status.textContent = "∞ неограниченно";
            } else {
                status.textContent = state.lives + " / " + max +
                    (state.pendingGiftLives ? ("  (+" + state.pendingGiftLives + " от команды)") : "");
            }
        }
        if (regen) {
            if (hasUnlimitedLives()) {
                regen.textContent = "∞ ещё " + formatMsCountdown(msUnlimitedLeft());
            } else if (state.lives >= max) {
                regen.textContent = "Запас полный · 1 ❤️ = 30 мин, когда не хватает";
            } else {
                regen.textContent = "До следующей жизни: " + (formatRegenCountdown() || "…") +
                    " · 1 ❤️ = 30 мин";
            }
        }
        if (costEl) costEl.textContent = REFILL_LIVES_COST + " г";
        if (hint) {
            const askCd = GameState.getFriendAskCooldownLabel();
            const pass = state.goldenTicket
                ? "🏠 Домашний пропуск: макс. 8"
                : "По умолчанию макс. 5 (пропуск → 8)";
            hint.textContent = pass + " · " +
                (askCd
                    ? ("бесплатная просьба через " + askCd)
                    : "можно бесплатно попросить у сокомандников") +
                " · либо восстановить за серебро";
        }
        const btnAsk = document.getElementById('btnAskFriendLife');
        if (btnAsk) {
            const askCd = GameState.getFriendAskCooldownLabel();
            btnAsk.disabled = !!askCd;
            btnAsk.textContent = askCd
                ? ("👥 Просьба через " + askCd)
                : "👥 Бесплатно у сокомандников";
        }
        if (overlay) overlay.classList.remove('hidden');
        updateHUD();
    }

    function closeLivesPanel() {
        const overlay = document.getElementById('overlayLives');
        if (overlay) overlay.classList.add('hidden');
    }

    document.addEventListener("DOMContentLoaded", () => {
        loadGame();

        const btnLives = document.getElementById('btnLivesPanel');
        if (btnLives) btnLives.addEventListener('click', openLivesPanel);

        const btnClose = document.getElementById('btnCloseLives');
        if (btnClose) btnClose.addEventListener('click', closeLivesPanel);

        const btnRefill = document.getElementById('btnRefillLives');
        if (btnRefill) {
            btnRefill.addEventListener('click', () => {
                const res = GameState.buyRefillLives();
                if (res.ok) {
                    openLivesPanel();
                    const t = document.getElementById('toast');
                    if (t) { t.textContent = "❤️ Жизни восстановлены!"; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 1800); }
                } else if (res.reason === 'silver' || res.reason === 'cash') {
                    const t = document.getElementById('toast');
                    if (t) { t.textContent = "Недостаточно серебра (" + REFILL_LIVES_COST + " г)"; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 1800); }
                } else if (res.reason === 'full') {
                    const t = document.getElementById('toast');
                    if (t) { t.textContent = "Жизни уже полные"; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 1500); }
                } else if (res.reason === 'unlimited') {
                    const t = document.getElementById('toast');
                    if (t) { t.textContent = "Сейчас действуют ∞ жизни"; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 1500); }
                }
            });
        }

        const btnAsk = document.getElementById('btnAskFriendLife');
        if (btnAsk) {
            btnAsk.addEventListener('click', () => {
                const res = GameState.askFriendForLife();
                const t = document.getElementById('toast');
                if (res.ok) {
                    openLivesPanel();
                    if (t) {
                        t.textContent = res.queued
                            ? "❤️ От сокомандника в очереди (уже макс.)"
                            : "❤️ Сокомандник прислал жизнь — бесплатно!";
                        t.classList.add('show');
                        setTimeout(() => t.classList.remove('show'), 2000);
                    }
                } else if (res.reason === 'cooldown') {
                    if (t) {
                        t.textContent = "Просьба через " + (res.label || "2ч");
                        t.classList.add('show');
                        setTimeout(() => t.classList.remove('show'), 1800);
                    }
                }
            });
        }

        console.log("state.js: жизни = попытки (5/8, реген 30м, команда, единая валюта — серебро)");
    });
})();
