// ================================================
// world.js — граф мира «Браконьер»
// Квартира → Подъезд → Чистая улица → КПП → Аномалия → 7 крепостей
// ================================================

(function() {
    const BG = {
        corridor: "room_corridor.webp",
        kitchen: "room_kitchen.webp",
        living: "room_living_room.webp",
        bedroom: "room_bedroom.webp",
        workshop: "room_workshop.webp",
        pantry: "room_pantry.webp",
        toilet: "room_toilet.webp",
        bathroom: "room_bathroom.webp",
        alley: "bg_alley_night.webp",
        alleyChaos: "bg_alley_chaos.webp",
        hallway: "bg_hallway.webp",
        square: "bg_square_festival.webp",
        garage: "bg_garage_day.webp",
        checkpoint: "bg_checkpoint_night.webp",
        wasteland: "bg_wastelands_night.webp",
        hotel: "bg_hotel_dawn.webp",
        boiler: "bg_boiler_room.webp",
        yard: "bg_boiler_yard.webp",
        kitchenM: "bg_kitchen_morning.webp"
    };

    /** Зоны для UI-карты */
    const ZONES = {
        apartment: { id: "apartment", title: "🏠 Квартира Гены", order: 1 },
        entrance:  { id: "entrance",  title: "🚪 Подъезд", order: 2 },
        street:    { id: "street",    title: "🛡 Чистая улица", order: 3 },
        kpp:       { id: "kpp",       title: "🚧 КПП крепости", order: 4 },
        anomaly:   { id: "anomaly",   title: "☢ Аномальная зона", order: 5 },
        fort_north:   { id: "fort_north",   title: "🏰 Северная цитадель", order: 10 },
        fort_south:   { id: "fort_south",   title: "🏰 Южный бастион", order: 11 },
        fort_mill:    { id: "fort_mill",    title: "🏰 Мукомольный завод", order: 12 },
        fort_east:    { id: "fort_east",    title: "🏰 Восточные склады", order: 13 },
        fort_west:    { id: "fort_west",    title: "🏰 Западный редут", order: 14 },
        fort_under:   { id: "fort_under",   title: "🏰 Подземный узел", order: 15 },
        fort_port:    { id: "fort_port",    title: "🏰 Старый порт", order: 16 }
    };

    const LOCATIONS = {};

    function loc(id, data) {
        LOCATIONS[id] = Object.assign({ id: id, hotspots: [], danger: 0, canHunt: false }, data);
        return LOCATIONS[id];
    }

    function portal(id, target, x, y, w, h, label) {
        return { id: id, type: "portal", targetRoom: target, x: x, y: y, w: w || 10, h: h || 40, label: label || "Перейти" };
    }

    function upgrade(id, itemKey, x, y, w, h, title, options) {
        return { id: id, type: "upgrade", itemKey: itemKey, x: x, y: y, w: w, h: h, title: title, options: options };
    }

    function collectible(id, x, y, w, h, itemName, toastMsg, itemId) {
        return {
            id: id, type: "collectible", x: x, y: y, w: w || 5, h: h || 6,
            itemName: itemName, toastMsg: toastMsg, itemId: itemId || id
        };
    }

    function searchSpot(id, x, y, w, h, label, loot) {
        // loot: { itemId, itemName, toastMsg } | null (пусто)
        return {
            id: id, type: "search", x: x, y: y, w: w || 8, h: h || 10,
            label: label || "Обыскать", loot: loot || null
        };
    }

    /** Человек в локации: тап — разговор по сюжету (запускает story_scenes.js) */
    function npc(id, npcKey, x, y, w, h, label) {
        return {
            id: id, type: "npc", npc: npcKey, x: x, y: y, w: w || 16, h: h || 30,
            label: label || "Поговорить"
        };
    }

    // =====================================================================
    // КВАРТИРА
    // =====================================================================
    loc("corridor", {
        zone: "apartment",
        title: "Прихожая",
        background: BG.corridor,
        // Размер фоновой картинки: хотспоты этой локации заданы в % от КАРТИНКИ
        // (meta.js пересчитывает их в % контейнера с учётом cover-масштабирования)
        bgW: 1920,
        bgH: 1080,
        hotspots: [
            // Двери-переходы: координаты по белым точкам на фоне прихожей
            // (слева направо): вход в подъезд → ванная → туалет → кладовая → гостиная → кухня
            // x/y = левый верхний угол кнопки (центр = точка на фоне), w/h подобраны под текст
            portal("p_cor_bat", "bathroom", 32.8, 44.0, 5, 9, "Ванная"),
            portal("p_cor_toi", "toilet", 39.6, 44.4, 5, 9, "Туалет"),
            portal("p_cor_pan", "pantry", 47.3, 45.5, 5, 9, "Кладовая"),
            portal("p_cor_liv", "living_room", 55.5, 44.5, 5, 9, "Гостиная"),
            portal("p_cor_kit", "kitchen", 67.6, 47.9, 5, 9, "Кухня"),
            // Ремонт двери (отдельная кнопка слева)
            upgrade("upgrade_entrance_door", "entrance_door", 76, 25, 10, 20, "Ремонт входной двери", [
                { name: "Деревянная дверь", desc: "Починенное полотно. Можно ставить замок.", cost: 1 },
                { name: "Стальная сейфовая дверь", desc: "Два замка, толстая сталь.", cost: 2 },
                { name: "Бронированный гермозатвор", desc: "Высший класс защиты.", cost: 3 }
            ]),
            // Входная дверь в подъезд — первая белая точка слева (центр ~20%, 46%)
            {
                id: "door_to_entrance",
                type: "gated_door",
                x: 17.3, y: 41.5, w: 5, h: 9,
                label: "Входная",
                requireItem: "apartment_keys",
                unlockFlag: "doorUnlocked",
                targetRoom: "entrance_f2",
                lockedMsgs: {
                    needKeys: "Замок целый, но нужен ключ. Поищи ключи на крючке у двери в ванной.",
                    ok: "Ключ подошёл. Дверь в подъезд открыта."
                }
            },
            collectible("collectible_map", 35, 70, 5, 6, "🗺️ Схема крепости", "Найдена схема — на ней отмечен мукомольный завод."),
            searchSpot("search_cor_mat", 50, 78, 12, 10, "Коврик", {
                itemId: "rusty_coin", itemName: "🪙 Ржавая монета", toastMsg: "Под ковриком — старая монета. Мелочь, а приятно."
            })
        ]
    });

    loc("kitchen", {
        zone: "apartment",
        title: "Кухня",
        background: BG.kitchen,
        hotspots: [
            portal("p_kit_cor", "corridor", 5, 40, 8, 45, "Коридор"),
            portal("p_kit_liv", "living_room", 87, 40, 8, 45, "Гостиная"),
            upgrade("upgrade_kitchen_set", "kitchen_set", 35, 40, 35, 45, "Кухонный гарнитур", [
                { name: "Советский стол", desc: "Стол с клеёнкой.", cost: 1 },
                { name: "Кухонный шкаф", desc: "Мойка и место для припасов.", cost: 2 },
                { name: "Плита и фильтры", desc: "Автономная вода и готовка.", cost: 3 }
            ]),
            collectible("collectible_canned_food", 75, 65, 4, 6, "🥫 Тушёнка", "Армейская тушёнка — сытный паёк."),
            searchSpot("search_kit_cabinet", 20, 45, 10, 20, "Шкафчик", {
                itemId: "matches", itemName: "🔥 Спички", toastMsg: "Коробок сухих спичек."
            }),
            searchSpot("search_kit_sink", 55, 55, 10, 12, "Под мойкой", null)
        ]
    });

    loc("living_room", {
        zone: "apartment",
        title: "Гостиная",
        background: BG.living,
        hotspots: [
            portal("p_liv_cor", "corridor", 5, 40, 8, 45, "Коридор"),
            portal("p_liv_kit", "kitchen", 45, 40, 8, 45, "Кухня"),
            portal("p_liv_bed", "bedroom", 87, 40, 8, 45, "Спальня"),
            upgrade("upgrade_sofa", "sofa", 18, 55, 22, 32, "Диван", [
                { name: "Простой диван", desc: "Без дыр, можно сесть.", cost: 1 },
                { name: "Кожаный диван", desc: "Легко мыть, солидно.", cost: 2 },
                { name: "Тактический угловой", desc: "Скрытый ящик под сиденьем.", cost: 3 }
            ]),
            collectible("collectible_silver", 60, 78, 5, 6, "🥈 Серебряный кабель", "Моток серебра — на пули."),
            searchSpot("search_liv_tv", 70, 40, 12, 15, "Тумба ТВ", {
                itemId: "remote_junk", itemName: "📺 Пульт", toastMsg: "Пульт от телека. Батареек нет."
            }),
            searchSpot("search_liv_shelf", 40, 30, 10, 12, "Полка", null)
        ]
    });

    loc("bedroom", {
        zone: "apartment",
        title: "Спальня",
        background: BG.bedroom,
        hotspots: [
            portal("p_bed_liv", "living_room", 5, 40, 8, 45, "Гостиная"),
            upgrade("upgrade_bed", "bed", 20, 50, 22, 35, "Кровать", [
                { name: "Раскладушка", desc: "Жёстко, но спать можно.", cost: 1 },
                { name: "Дубовая кровать", desc: "Нормальный матрас.", cost: 2 },
                { name: "Спальный бокс", desc: "Климат и тишина.", cost: 3 }
            ]),
            upgrade("upgrade_wardrobe", "wardrobe", 50, 25, 15, 60, "Шкаф", [
                { name: "Платяной шкаф", desc: "Пара створок.", cost: 1 },
                { name: "Шкаф-купе", desc: "Зеркала и место.", cost: 2 },
                { name: "Гардероб под снарягу", desc: "Неоновая подсветка.", cost: 3 }
            ]),
            { ...collectible("collectible_flashlight", 54, 57, 5, 8, "🔦 Фонарик", "Тяжёлый металлический фонарик."), where: "на подоконнике" },
            // ПИСТОЛЕТ: при подборе плашка «Что с ним сделать?» (см. meta.js)
            { ...searchSpot("search_bed_drawer", 27, 62, 6, 8, "Тумбочка", {
                itemId: "pistol",
                itemName: "🔫 Пистолет",
                toastMsg: "Пистолет. Тяжёлый, магазин полный.",
                action: "pistol"
            }), where: "в прикроватной тумбочке" },
            { ...searchSpot("search_bed_under", 15, 77, 6, 8, "Под кроватью", {
                itemId: "dusty_photo", itemName: "📷 Фотография", toastMsg: "Пыльное семейное фото. Колян ещё ребёнок."
            }), where: "под кроватью" }
        ]
    });

    loc("workshop", {
        zone: "apartment",
        title: "Оружейная мастерская",
        background: BG.workshop,
        hotspots: [
            portal("p_wrk_pan", "pantry", 87, 40, 8, 45, "Кладовая"),
            upgrade("upgrade_workbench", "workbench", 15, 50, 25, 40, "Верстак", [
                { name: "Стол с тисками", desc: "Ручной ремонт.", cost: 1 },
                { name: "Металлический верстак", desc: "Под станок.", cost: 2 },
                { name: "Цифровая станция", desc: "Оптика и механика.", cost: 3 }
            ]),
            upgrade("upgrade_ammo_press", "ammo_press", 50, 40, 22, 45, "Патронный пресс", [
                { name: "Ручной пресс", desc: "Долго, но качественно.", cost: 1 },
                { name: "Авто-станок", desc: "Сам калибрует.", cost: 2 },
                { name: "Снайперская станция", desc: "Точная навеска.", cost: 3 }
            ]),
            collectible("collectible_oil", 42, 72, 4, 6, "🛢️ Оружейное масло", "Маслёнка для чистки стволов."),
            searchSpot("search_wrk_box", 75, 60, 10, 12, "Ящик с болтами", {
                itemId: "spare_parts", itemName: "🔩 Запчасти", toastMsg: "Горсть болтов и пружин."
            })
        ]
    });

    loc("pantry", {
        zone: "apartment",
        title: "Кладовая",
        background: BG.pantry,
        hotspots: [
            portal("p_pan_cor", "corridor", 5, 40, 8, 45, "Коридор"),
            portal("p_pan_wrk", "workshop", 87, 40, 8, 45, "Мастерская"),
            upgrade("upgrade_shelves", "shelves", 25, 25, 45, 65, "Стеллажи", [
                { name: "Деревянные полки", desc: "Хвойные доски.", cost: 1 },
                { name: "Стальные стеллажи", desc: "Под консервы.", cost: 2 },
                { name: "Гермо-ящики", desc: "С кодовыми замками.", cost: 3 }
            ]),
            collectible("collectible_copper_wire", 80, 75, 4, 6, "🔌 Медный кабель", "Толстый медный провод."),
            searchSpot("search_pan_crate", 40, 70, 12, 12, "Ящик", {
                itemId: "rope", itemName: "🪢 Верёвка", toastMsg: "Метров десять крепкой верёвки."
            })
        ]
    });

    loc("toilet", {
        zone: "apartment",
        title: "Туалет",
        background: BG.toilet,
        hotspots: [
            portal("p_toi_cor", "corridor", 5, 40, 8, 45, "Коридор"),
            upgrade("upgrade_toilet_plumbing", "toilet_plumbing", 35, 35, 30, 55, "Санузел", [
                { name: "Простой унитаз", desc: "Вода течёт слабо.", cost: 1 },
                { name: "Биотуалет", desc: "Автономно.", cost: 2 },
                { name: "Био-очистка", desc: "Тактическая кабина.", cost: 3 }
            ]),
            collectible("collectible_rags", 75, 65, 5, 6, "🧻 Ветошь", "Чистые тряпки на чистку стволов."),
            searchSpot("search_toi_tank", 50, 30, 10, 10, "Бачок", null)
        ]
    });

    loc("bathroom", {
        zone: "apartment",
        title: "Ванная",
        background: BG.bathroom,
        hotspots: [
            portal("p_bat_cor", "corridor", 5, 40, 8, 45, "Коридор"),
            upgrade("upgrade_shower", "shower", 30, 45, 40, 45, "Душ и нагрев", [
                { name: "Проточный бойлер", desc: "Тёплая вода.", cost: 1 },
                { name: "Ванна с баком", desc: "Запас горячей воды.", cost: 2 },
                { name: "Фильтр-бокс", desc: "Замкнутый цикл.", cost: 3 }
            ]),
            { ...searchSpot("search_bat_hook", 16, 32, 7, 10, "Крючок у двери", {
                itemId: "apartment_keys",
                itemName: "🔑 Ключи от квартиры",
                toastMsg: "Ключи! Ими можно открыть входную дверь в подъезд."
            }), where: "на крючке у двери" },
            collectible("collectible_medkit", 80, 55, 5, 6, "🩹 Бинт", "Стерильный бинт."),
            searchSpot("search_bat_mirror", 70, 25, 10, 15, "За зеркалом", {
                itemId: "painkillers", itemName: "💊 Таблетки", toastMsg: "Просроченные, но лучше чем ничего."
            })
        ]
    });

    // =====================================================================
    // ПОДЪЕЗД (2 этажа + выход)
    // =====================================================================
    loc("entrance_f2", {
        zone: "entrance",
        title: "Подъезд · 2 этаж",
        background: BG.hallway,
        requiresUnlock: true,
        hotspots: [
            portal("p_entrance_f2_loot_flat", "loot_flat", 30.4, 41.6, 8, 16, "Квартира на этаже"),
            portal("p_ent2_apt", "corridor", 10, 35, 12, 50, "В квартиру"),
            portal("p_ent2_f1", "entrance_f1", 75, 30, 14, 55, "Вниз на 1 этаж"),
            portal("p_ent2_sivy", "sivy_flat", 55, 68, 14, 14, "К Сивому"),
            npc("npc_sivy", "sivy", 43, 40, 10, 18, "Сивый"),
            searchSpot("search_ent2_mail", 61, 40, 12, 15, "Почтовые ящики", {
                itemId: "old_letter", itemName: "✉️ Письмо", toastMsg: "Письмо соседу. Давно не забирали."
            }),
            searchSpot("search_ent2_corner", 22, 70, 8, 12, "Тёмный угол", null)
        ]
    });

    loc("entrance_f1", {
        zone: "entrance",
        title: "Подъезд · 1 этаж",
        background: "bg_hallway.webp",
        requiresUnlock: true,
        hotspots: [
            portal("p_ent1_f2", "entrance_f2", 15, 30, 12, 50, "На 2 этаж"),
            portal("p_ent1_street", "street_yard", 78, 30, 14, 55, "На улицу"),
            portal("p_ent1_flat", "flat_blood", 62, 68, 14, 14, "Квартира на первом"),
            npc("npc_zina", "zina", 35, 38, 10, 18, "Зина"),
            searchSpot("search_ent1_stroller", 49.5, 60, 12, 15, "Хлам у стены", {
                itemId: "scrap_metal", itemName: "⚙️ Металлолом", toastMsg: "Кусок арматуры. Пригодится."
            })
        ]
    });

    // =====================================================================
    // ЧИСТАЯ УЛИЦА (5 локаций, защита от изменённых)
    // =====================================================================
    loc("street_yard", {
        zone: "street",
        title: "Двор у дома",
        background: "bg_wastelands_day.webp",
        requiresUnlock: true,
        danger: 0,
        canHunt: true,
        hotspots: [
            portal("p_street_yard_medical_room", "medical_room", 42.7, 41.6, 8, 16, "Медпункт"),
            portal("p_street_yard_vet_clinic", "vet_clinic", 51.5, 41.6, 8, 16, "Ветклиника"),
            portal("p_yard_ent", "entrance_f1", 8, 35, 10, 45, "В подъезд"),
            portal("p_yard_shop", "street_shop", 70, 40, 12, 40, "Ларёк"),
            portal("p_yard_park", "street_park", 40, 70, 14, 12, "Сквер"),
            portal("p_yard_city", "city_street", 18, 62, 10, 24, "В город"),
            searchSpot("search_yard_bench", 30, 55, 12, 10, "Скамейка", {
                itemId: "newspaper", itemName: "📰 Газета", toastMsg: "Свежий приказ коменданта — комендантский час с 22:00."
            }),
            collectible("col_yard_bolt", 55, 65, 4, 5, "🔧 Болт", "Крепёж с детской площадки.")
        ]
    });

    loc("street_shop", {
        zone: "street",
        title: "Продуктовый ларёк",
        background: "bg_shop_backroom.webp",
        requiresUnlock: true,
        danger: 0,
        hotspots: [
            portal("p_shop_yard", "street_yard", 8, 40, 10, 45, "Во двор"),
            portal("p_shop_market", "street_market", 85, 40, 10, 45, "На рынок"),
            searchSpot("search_shop_counter", 45, 50, 15, 15, "Прилавок", {
                itemId: "bread_ration", itemName: "🍞 Паёк хлеба", toastMsg: "Черствый, но съедобный паёк."
            }),
            searchSpot("search_shop_back", 60, 35, 10, 12, "Задняя полка", null)
        ]
    });

    loc("street_market", {
        zone: "street",
        title: "Рынок бартера",
        background: "bg_market.webp",
        requiresUnlock: true,
        danger: 0,
        canHunt: true,
        hotspots: [
            portal("p_street_market_caravan", "caravan", 25.1, 41.6, 8, 16, "Караван"),
            portal("p_mkt_shop", "street_shop", 8, 40, 10, 45, "К ларьку"),
            portal("p_mkt_garage", "street_garage", 85, 40, 10, 45, "К гаражам"),
            portal("p_mkt_park", "street_park", 45, 75, 14, 12, "В сквер"),
            portal("p_mkt_exch", "exchange_room", 19, 72, 12, 12, "Обменка"),
            searchSpot("search_mkt_stall", 35, 50, 12, 14, "Палатка", {
                itemId: "trade_token", itemName: "🎫 Жетон бартера", toastMsg: "Жетон местного рынка."
            }),
            collectible("col_mkt_herb", 65, 60, 4, 5, "🌿 Сушёные травы", "Пахнут горько — от изменённых не лечат.")
        ]
    });

    loc("street_garage", {
        zone: "street",
        title: "Гаражный кооператив",
        background: BG.garage,
        requiresUnlock: true,
        danger: 0,
        canHunt: true,
        hotspots: [
            portal("p_street_garage_car_interior", "car_interior", 25.1, 41.6, 8, 16, "Сесть в машину"),
            portal("p_gar_mkt", "street_market", 8, 40, 10, 45, "На рынок"),
            portal("p_gar_kpp", "fortress_kpp", 85, 35, 12, 50, "К КПП крепости"),
            portal("p_gar_mih", "mihalych_garage", 20, 72, 14, 12, "Гараж Михалыча"),
            searchSpot("search_gar_hood", 40, 45, 16, 18, "Капот «Жигулей»", {
                itemId: "car_battery", itemName: "🔋 АКБ", toastMsg: "Ещё живая аккумуляторная батарея."
            }),
            searchSpot("search_gar_tool", 60, 55, 10, 12, "Ящик инструментов", {
                itemId: "wrench", itemName: "🔧 Ключ гаечный", toastMsg: "Тяжёлый рожковый ключ."
            })
        ]
    });

    loc("street_park", {
        zone: "street",
        title: "Сквер у памятника",
        background: "bg_nizhny.webp",
        requiresUnlock: true,
        danger: 0,
        hotspots: [
            portal("p_park_yard", "street_yard", 15, 70, 12, 12, "Во двор"),
            portal("p_park_mkt", "street_market", 75, 70, 12, 12, "На рынок"),
            portal("p_park_kpp", "fortress_kpp", 45, 25, 14, 20, "Тропа к КПП"),
            searchSpot("search_park_statue", 45, 45, 14, 16, "Подножие памятника", {
                itemId: "memorial_plaque", itemName: "🪵 Табличка", toastMsg: "«Павшим за крепость». Имена стёрты."
            }),
            collectible("col_park_flower", 30, 60, 4, 5, "🌼 Сухой цветок", "Кто-то всё ещё носит цветы.")
        ]
    });

    // =====================================================================
    // СЮЖЕТНЫЕ ЛОКАЦИИ («Без памяти», v2)
    // Город, пятиэтажка, двор третьего дома, подвал, двор Калёного, обменка,
    // гараж Михалыча, квартира Сивого и квартира на первом.
    // scene.location → локация мира: карта в story_scenes.js.
    // =====================================================================
    loc("city_street", {
        storyOnly: true,
        zone: "street",
        title: "Город · улица",
        background: BG.wasteland,
        requiresUnlock: true,
        danger: 1,
        hotspots: [
            portal("p_city_street_pump_exterior", "pump_exterior", 25.1, 41.6, 8, 16, "Насосная"),
            portal("p_city_street_evacuation", "evacuation", 33.9, 41.6, 8, 16, "Эвакуация"),
            portal("p_city_yard", "street_yard", 8, 40, 10, 45, "Во двор"),
            portal("p_city_five", "five_storey", 44, 26, 14, 18, "Пятиэтажка"),
            portal("p_city_third", "third_yard", 28, 66, 16, 12, "К третьему дому"),
            portal("p_city_kaleniy", "kaleniy_yard", 82, 40, 12, 46, "Двор Калёного")
        ]
    });

    loc("five_storey", {
        storyOnly: true,
        zone: "street",
        title: "Пятиэтажка у гаражей",
        background: "bg_checkpoint_day.webp",
        requiresUnlock: true,
        danger: 1,
        hotspots: [
            portal("p_five_city", "city_street", 8, 40, 10, 45, "На улицу")
        ]
    });

    loc("third_yard", {
        storyOnly: true,
        zone: "street",
        title: "Двор третьего дома",
        background: "bg_council.webp",
        requiresUnlock: true,
        hotspots: [
            portal("p_third_city", "city_street", 82, 40, 12, 46, "На улицу"),
            portal("p_third_base", "basement_stairs", 40, 70, 16, 12, "Спуск в подвал"),
            npc("npc_butya", "butya", 24, 34, 10, 18, "Бутя")
        ]
    });

    loc("basement_stairs", {
        storyOnly: true,
        zone: "street",
        title: "Подвал · лестница",
        background: "bg_basement_stairs.webp",
        requiresUnlock: true,
        danger: 1,
        hotspots: [
            portal("p_basement_stairs_maintenance", "maintenance", 25.1, 41.6, 8, 16, "Подсобка"),
            portal("p_basement_stairs_laundry", "laundry", 33.9, 41.6, 8, 16, "Прачечная"),
            portal("p_basement_stairs_tunnel_collapsed", "tunnel_collapsed", 42.7, 41.6, 8, 16, "Тоннель"),
            portal("p_bst_up", "third_yard", 8, 35, 10, 50, "Наверх"),
            portal("p_bst_down", "basement_nest", 78, 35, 14, 50, "Вниз")
        ]
    });

    loc("basement_nest", {
        storyOnly: true,
        zone: "street",
        title: "Подвал · гнездо",
        background: "bg_basement_nest.webp",
        requiresUnlock: true,
        danger: 2,
        hotspots: [
            portal("p_basement_nest_hatch_bottom", "hatch_bottom", 25.1, 41.6, 8, 16, "Люк в стене"),
            portal("p_bnest_up", "basement_stairs", 8, 35, 10, 50, "К лестнице"),
            npc("npc_liza", "liza", 60, 44, 12, 20, "Лиза")
        ]
    });

    loc("kaleniy_yard", {
        storyOnly: true,
        zone: "street",
        title: "Двор Калёного",
        background: "bg_kaleniy_yard.webp",
        requiresUnlock: true,
        hotspots: [
            portal("p_kal_city", "city_street", 8, 40, 10, 45, "На улицу"),
            npc("npc_kaleniy", "kaleniy", 60, 42, 12, 18, "Калёный")
        ]
    });

    loc("exchange_room", {
        storyOnly: true,
        zone: "street",
        title: "Обменка",
        background: "bg_exchange_room.webp",
        requiresUnlock: true,
        hotspots: [
            portal("p_exch_mkt", "street_market", 8, 40, 10, 45, "На рынок"),
            npc("npc_zhora", "zhora", 54, 38, 12, 18, "Жора")
        ]
    });

    loc("mihalych_garage", {
        storyOnly: true,
        zone: "street",
        title: "Гараж Михалыча",
        background: BG.garage,
        requiresUnlock: true,
        hotspots: [
            portal("p_mih_gar", "street_garage", 8, 40, 10, 45, "К гаражам"),
            npc("npc_mihalych", "mihalych", 56, 40, 12, 18, "Михалыч")
        ]
    });

    loc("sivy_flat", {
        storyOnly: true,
        zone: "entrance",
        title: "Квартира Сивого",
        background: "bg_sivy_flat.webp",
        requiresUnlock: true,
        hotspots: [
            portal("p_sivy_flat_raya_room", "raya_room", 25.1, 41.6, 8, 16, "Комната Раи"),
            portal("p_sivy_ent", "entrance_f2", 82, 40, 12, 46, "На площадку"),
            npc("npc_sivy_flat", "sivy", 44, 42, 12, 18, "Сивый")
        ]
    });

    loc("flat_blood", {
        storyOnly: true,
        zone: "entrance",
        title: "Квартира на первом",
        background: "bg_flat_blood.webp",
        requiresUnlock: true,
        danger: 1,
        hotspots: [
            portal("p_flat_ent", "entrance_f1", 82, 40, 12, 46, "В подъезд")
        ]
    });

    // =====================================================================
    // КПП КРЕПОСТИ
    // =====================================================================
    loc("fortress_kpp", {
        zone: "kpp",
        title: "КПП крепости",
        background: BG.checkpoint,
        requiresUnlock: true,
        danger: 1,
        canHunt: true,
        hotspots: [
            portal("p_fortress_kpp_radio_room", "radio_room", 55.0, 41.6, 8, 16, "Радиорубка"),
            portal("p_kpp_gar", "street_garage", 8, 40, 10, 45, "К гаражам"),
            portal("p_kpp_park", "street_park", 20, 70, 10, 12, "В сквер"),
            portal("p_kpp_anomaly", "anomaly_01", 80, 35, 14, 50, "В аномальную зону"),
            npc("npc_gosha", "gosha", 35, 40, 10, 18, "Гоша"),
            searchSpot("search_kpp_booth", 64, 40, 14, 18, "КПП-будка", {
                itemId: "kpp_pass", itemName: "🪪 Пропуск", toastMsg: "Просроченный пропуск. На КПП могут не спросить."
            }),
            collectible("col_kpp_shell", 55, 70, 4, 5, "🔫 Гильза", "Свежая гильза — стреляли недавно.")
        ]
    });

    // =====================================================================
    // АНОМАЛЬНАЯ ЗОНА — 30 точек, 7 КПП в крепости
    // =====================================================================
    const ANOMALY_NAMES = [
        "Ржавая эстакада", "Сухой канал", "Сгоревший склад", "Туманный пустырь",
        "Сломанный кран", "Вокзальные пути", "Кирпичный тупик", "Вышка связи",
        "Заброшенный АТБ", "Канализационный люк", "Поле обломков", "Чёрная лужа",
        "Склад контейнеров", "Разбитый автобус", "Линия ЛЭП", "Старый ангар",
        "Пепелище рынка", "Бетонные блоки", "Тоннель метро", "Зона радиопомех",
        "Кладбище машин", "Промышленный двор", "Обрушенный мост", "Химический шлейф",
        "Ночной кордон", "Гнилой причал", "Пещера в отвале", "Скрипящие ворота",
        "Мёртвая развилка", "Граница тумана"
    ];

    // Индексы (1-based) где стоят КПП в другие крепости
    const ANOMALY_KPP_AT = {
        5:  "fort_north",
        9:  "fort_south",
        12: "fort_mill",
        16: "fort_east",
        20: "fort_west",
        24: "fort_under",
        28: "fort_port"
    };

    const FORT_META = {
        fort_north: { title: "Северная цитадель", hub: "fort_north_hub", icon: "⬆️" },
        fort_south: { title: "Южный бастион", hub: "fort_south_hub", icon: "⬇️" },
        fort_mill:  { title: "Мукомольный завод", hub: "fort_mill_hub", icon: "🌾" },
        fort_east:  { title: "Восточные склады", hub: "fort_east_hub", icon: "➡️" },
        fort_west:  { title: "Западный редут", hub: "fort_west_hub", icon: "⬅️" },
        fort_under: { title: "Подземный узел", hub: "fort_under_hub", icon: "⬇️" },
        fort_port:  { title: "Старый порт", hub: "fort_port_hub", icon: "⚓" }
    };

    const anomalyBgs = [BG.wasteland, BG.alleyChaos, BG.yard, BG.boiler, BG.alley];

    for (let i = 1; i <= 30; i++) {
        const id = "anomaly_" + String(i).padStart(2, "0");
        const prev = i > 1 ? "anomaly_" + String(i - 1).padStart(2, "0") : "fortress_kpp";
        const next = i < 30 ? "anomaly_" + String(i + 1).padStart(2, "0") : null;
        // ветка каждые 4 клетки
        const branch = (i % 4 === 0 && i + 2 <= 30)
            ? "anomaly_" + String(i + 2).padStart(2, "0")
            : null;

        const hotspots = [];
        hotspots.push(portal("p_" + id + "_back", prev, 6, 40, 10, 45, i === 1 ? "К КПП" : "Назад"));
        if (next) {
            hotspots.push(portal("p_" + id + "_fwd", next, 84, 40, 10, 45, "Дальше"));
        }
        if (branch) {
            hotspots.push(portal("p_" + id + "_br", branch, 45, 72, 14, 12, "Тропа в сторону"));
        }

        const fortId = ANOMALY_KPP_AT[i];
        if (fortId) {
            const fm = FORT_META[fortId];
            hotspots.push({
                id: "kpp_" + fortId,
                type: "fortress_gate",
                fortId: fortId,
                targetRoom: fm.hub,
                x: 40, y: 25, w: 20, h: 30,
                label: fm.icon + " КПП: " + fm.title
            });
        }

        // поиск + иногда collectible
        hotspots.push(searchSpot(
            "search_" + id,
            30 + (i % 5) * 5, 50, 10, 12,
            "Обыскать место",
            i % 3 === 0
                ? { itemId: "anomaly_loot_" + i, itemName: "☢ Аномальный осколок", toastMsg: "Тёплый осколок. Странно пульсирует." }
                : (i % 3 === 1
                    ? { itemId: "scrap_" + i, itemName: "🧱 Обломок", toastMsg: "Бесполезный, но тяжёлый обломок." }
                    : null)
        ));

        if (i % 5 === 0) {
            hotspots.push(collectible(
                "col_anom_" + i, 60, 65, 4, 5,
                "💜 Фиолетовая пыль",
                "Пыльца зоны. Не вдыхать."
            ));
        }

        loc(id, {
            zone: "anomaly",
            title: "Аномалия · " + ANOMALY_NAMES[i - 1],
            background: anomalyBgs[i % anomalyBgs.length],
            requiresUnlock: true,
            danger: 2,
            canHunt: i % 2 === 0,
            anomalyIndex: i,
            hotspots: hotspots
        });
    }

    // =====================================================================
    // 7 КРЕПОСТЕЙ × 6–8 локаций
    // =====================================================================
    function buildFortress(fortId, placeNames, bgList) {
        const zone = fortId;
        const hubId = fortId + "_hub";
        const ids = placeNames.map((_, idx) => idx === 0 ? hubId : fortId + "_" + (idx + 1));

        placeNames.forEach((name, idx) => {
            const id = ids[idx];
            const hotspots = [];
            // связи: линейно + hub со всеми
            if (idx === 0) {
                // hub: выход в аномалию через соответствующий КПП
                const anomIdx = Object.keys(ANOMALY_KPP_AT).find(k => ANOMALY_KPP_AT[k] === fortId);
                const anomId = "anomaly_" + String(anomIdx).padStart(2, "0");
                hotspots.push(portal("p_" + id + "_anom", anomId, 6, 40, 10, 45, "В аномальную зону"));
                // порталы в остальные места крепости
                for (let j = 1; j < ids.length; j++) {
                    const x = 20 + ((j - 1) % 4) * 18;
                    const y = j <= 4 ? 30 : 60;
                    hotspots.push(portal("p_" + id + "_to_" + j, ids[j], x, y, 12, 18, placeNames[j]));
                }
            } else {
                hotspots.push(portal("p_" + id + "_hub", hubId, 6, 40, 10, 45, "К воротам"));
                if (idx > 1) {
                    hotspots.push(portal("p_" + id + "_prev", ids[idx - 1], 40, 75, 12, 12, "← " + placeNames[idx - 1]));
                }
                if (idx < ids.length - 1) {
                    hotspots.push(portal("p_" + id + "_next", ids[idx + 1], 70, 75, 12, 12, placeNames[idx + 1] + " →"));
                }
            }

            hotspots.push(searchSpot(
                "search_" + id, 50, 50, 12, 14, "Обыскать",
                idx % 2 === 0
                    ? { itemId: fortId + "_loot_" + idx, itemName: "📦 Трофей крепости", toastMsg: "Нашёл припасы местного гарнизона." }
                    : null
            ));

            if (idx === placeNames.length - 1) {
                hotspots.push(collectible(
                    "col_" + id, 65, 40, 5, 6,
                    "👑 Знак крепости",
                    "Личный жетон " + FORT_META[fortId].title + "."
                ));
            }

            loc(id, {
                zone: zone,
                title: FORT_META[fortId].title + " · " + name,
                background: bgList[idx % bgList.length],
                requiresUnlock: true,
                danger: 1,
                canHunt: idx % 2 === 1,
                fortId: fortId,
                hotspots: hotspots
            });
        });
    }

    buildFortress("fort_north", [
        "Ворота", "Казармы", "Северная стена", "Арсенал", "Наблюдательный пост", "Столовая", "Подвал дозоров"
    ], [BG.checkpoint, BG.hallway, BG.alley, BG.boiler, BG.yard]);

    buildFortress("fort_south", [
        "Ворота", "Плац", "Южная батарея", "Лазарет", "Склады зерна", "Казарма срочников"
    ], [BG.square, BG.garage, BG.alleyChaos, BG.hotel]);

    buildFortress("fort_mill", [
        "Проходная завода", "Мельничный цех", "Силосная башня", "Котельная", "Лаборатория", "Кабинет инженера", "Двор отгрузки", "Крыша"
    ], [BG.boiler, BG.yard, BG.kitchenM, BG.hallway, BG.wasteland]);

    buildFortress("fort_east", [
        "КПП складов", "Ангар А", "Ангар Б", "Холодильник", "Офис логистики", "Рампа", "Ночной пост"
    ], [BG.garage, BG.alley, BG.hotel, BG.checkpoint]);

    buildFortress("fort_west", [
        "Редут-ворота", "Огневая точка", "Блиндаж", "Связисты", "Склад мин", "Западный вал"
    ], [BG.checkpoint, BG.wasteland, BG.alleyChaos, BG.boiler]);

    buildFortress("fort_under", [
        "Люк входа", "Тоннель А", "Узел вентиляции", "Подземный рынок", "Цистерны", "Серверная", "Чёрный ход", "Катакомбы"
    ], [BG.boiler, BG.hallway, BG.alley, BG.yard, BG.wasteland]);

    buildFortress("fort_port", [
        "Пирс", "Таможня", "Док №3", "Маяк", "Трюм «Зари»", "Склады соли", "Кабак портовый"
    ], [BG.wasteland, BG.alley, BG.hotel, BG.garage, BG.square]);

    // =====================================================================
    // API
    // =====================================================================
    // =====================================================================
    // НОВЫЕ ЛОКАЦИИ ПОД НОВЫЙ АРТ (11.11.2026)
    // =====================================================================
    loc("loot_flat", {
        zone: "entrance",
        title: "Обчищенная квартира",
        background: "bg_loot_flat.webp",
        danger: 0,
        hotspots: [
            portal("p_loot_flat_back", "entrance_f2", 90, 54, 8, 16, "Назад"),
            searchSpot("search_loot_flat_1", 42, 66, 10, 12, "Осмотреть", null)
        ]
    });

    loc("maintenance", {
        zone: "entrance",
        title: "Подсобка",
        background: "bg_maintenance.webp",
        danger: 0,
        hotspots: [
            portal("p_maintenance_back", "basement_stairs", 90, 54, 8, 16, "Назад"),
            searchSpot("search_maintenance_1", 42, 66, 10, 12, "Осмотреть", null)
        ]
    });

    loc("laundry", {
        zone: "entrance",
        title: "Прачечная",
        background: "bg_laundry.webp",
        danger: 0,
        hotspots: [
            portal("p_laundry_back", "basement_stairs", 90, 54, 8, 16, "Назад"),
            searchSpot("search_laundry_1", 42, 66, 10, 12, "Осмотреть", null)
        ]
    });

    loc("hatch_bottom", {
        zone: "street",
        title: "Люк в подвал",
        background: "bg_hatch_bottom.webp",
        danger: 1,
        hotspots: [
            portal("p_hatch_bottom_back", "basement_nest", 90, 54, 8, 16, "Назад"),
            searchSpot("search_hatch_bottom_1", 42, 66, 10, 12, "Осмотреть", null)
        ]
    });

    loc("tunnel_collapsed", {
        zone: "street",
        title: "Заваленный тоннель",
        background: "bg_tunnel_closed.webp",
        danger: 1,
        hotspots: [
            portal("p_tunnel_collapsed_tunnel_passage", "tunnel_passage", 25.1, 41.6, 8, 16, "Расчистить проход"),
            portal("p_tunnel_collapsed_back", "basement_stairs", 90, 54, 8, 16, "Назад"),
            searchSpot("search_tunnel_collapsed_1", 42, 66, 10, 12, "Осмотреть", null)
        ]
    });

    loc("tunnel_passage", {
        zone: "street",
        title: "Тоннель",
        background: "bg_tunnel_open.webp",
        danger: 2,
        hotspots: [
            portal("p_tunnel_passage_back", "tunnel_collapsed", 90, 54, 8, 16, "Назад"),
            searchSpot("search_tunnel_passage_1", 42, 66, 10, 12, "Осмотреть", null)
        ]
    });

    loc("medical_room", {
        zone: "street",
        title: "Медпункт",
        background: "bg_medical_room.webp",
        danger: 0,
        hotspots: [
            portal("p_medical_room_back", "street_yard", 90, 54, 8, 16, "Назад"),
            searchSpot("search_medical_room_1", 42, 66, 10, 12, "Осмотреть", null)
        ]
    });

    loc("vet_clinic", {
        zone: "street",
        title: "Ветклиника",
        background: "bg_vet_clinic.webp",
        danger: 0,
        hotspots: [
            portal("p_vet_clinic_back", "street_yard", 90, 54, 8, 16, "Назад"),
            searchSpot("search_vet_clinic_1", 42, 66, 10, 12, "Осмотреть", null)
        ]
    });

    loc("raya_room", {
        zone: "street",
        title: "Комната Раи",
        background: "bg_raya_room.webp",
        danger: 0,
        hotspots: [
            portal("p_raya_room_back", "sivy_flat", 90, 54, 8, 16, "Назад"),
            searchSpot("search_raya_room_1", 42, 66, 10, 12, "Осмотреть", null)
        ]
    });

    loc("radio_room", {
        zone: "kpp",
        title: "Радиорубка",
        background: "bg_radio_room.webp",
        danger: 0,
        hotspots: [
            portal("p_radio_room_back", "fortress_kpp", 90, 54, 8, 16, "Назад"),
            searchSpot("search_radio_room_1", 42, 66, 10, 12, "Осмотреть", null)
        ]
    });

    loc("pump_exterior", {
        zone: "street",
        title: "Насосная станция",
        background: "bg_pump_exterior.webp",
        danger: 1,
        hotspots: [
            portal("p_pump_exterior_pump_interior", "pump_interior", 25.1, 41.6, 8, 16, "Внутрь"),
            portal("p_pump_exterior_back", "city_street", 90, 54, 8, 16, "Назад"),
            searchSpot("search_pump_exterior_1", 42, 66, 10, 12, "Осмотреть", null)
        ]
    });

    loc("pump_interior", {
        zone: "street",
        title: "Насосная · машинный зал",
        background: "bg_pump_interior.webp",
        danger: 1,
        hotspots: [
            portal("p_pump_interior_pump_cell", "pump_cell", 25.1, 41.6, 8, 16, "Камера"),
            portal("p_pump_interior_back", "pump_exterior", 90, 54, 8, 16, "Назад"),
            searchSpot("search_pump_interior_1", 42, 66, 10, 12, "Осмотреть", null)
        ]
    });

    loc("pump_cell", {
        zone: "street",
        title: "Насосная · камера",
        background: "bg_pump_cell.webp",
        danger: 2,
        hotspots: [
            portal("p_pump_cell_back", "pump_interior", 90, 54, 8, 16, "Назад"),
            searchSpot("search_pump_cell_1", 42, 66, 10, 12, "Осмотреть", null)
        ]
    });

    loc("caravan", {
        zone: "street",
        title: "Торговый караван",
        background: "bg_caravan.webp",
        danger: 0,
        hotspots: [
            portal("p_caravan_back", "street_market", 90, 54, 8, 16, "Назад"),
            searchSpot("search_caravan_1", 42, 66, 10, 12, "Осмотреть", null)
        ]
    });

    loc("car_interior", {
        zone: "street",
        title: "В машине",
        background: "bg_car_interior.webp",
        danger: 0,
        hotspots: [
            portal("p_car_interior_back", "street_garage", 90, 54, 8, 16, "Назад"),
            searchSpot("search_car_interior_1", 42, 66, 10, 12, "Осмотреть", null)
        ]
    });

    loc("evacuation", {
        zone: "street",
        title: "Пункт эвакуации",
        background: "bg_evacuation.webp",
        danger: 0,
        hotspots: [
            portal("p_evacuation_back", "city_street", 90, 54, 8, 16, "Назад"),
            searchSpot("search_evacuation_1", 42, 66, 10, 12, "Осмотреть", null)
        ]
    });

    function getLocation(id) {
        return LOCATIONS[id] || null;
    }

    function getZone(zoneId) {
        return ZONES[zoneId] || null;
    }

    function getLocationsByZone(zoneId) {
        return Object.keys(LOCATIONS)
            .map(k => LOCATIONS[k])
            .filter(l => l.zone === zoneId);
    }

    function getAllZones() {
        return Object.keys(ZONES)
            .map(k => ZONES[k])
            .sort((a, b) => a.order - b.order);
    }

    function getLocationCount() {
        return Object.keys(LOCATIONS).length;
    }


    // =====================================================================
    // НОВЫЕ ФОНЫ (пак 60 шт.): точечная привязка по локациям
    // Локации без своего арта продолжают брать общий фон из bgList.
    // =====================================================================
    const PACK_BACKGROUNDS = {
        anomaly_01: "bg_anomaly_01.webp",
        anomaly_02: "bg_anomaly_02.webp",
        anomaly_03: "bg_anomaly_03.webp",
        anomaly_04: "bg_anomaly_04.webp",
        anomaly_06: "bg_anomaly_06.webp",
        anomaly_07: "bg_anomaly_07.webp",
        anomaly_08: "bg_anomaly_08.webp",
        anomaly_09: "bg_anomaly_09.webp",
        anomaly_11: "bg_anomaly_11.webp",
        anomaly_12: "bg_anomaly_12.webp",
        anomaly_13: "bg_anomaly_13.webp",
        anomaly_14: "bg_anomaly_14.webp",
        anomaly_16: "bg_anomaly_16.webp",
        anomaly_17: "bg_anomaly_17.webp",
        anomaly_18: "bg_anomaly_18.webp",
        anomaly_19: "bg_anomaly_19.webp",
        anomaly_21: "bg_anomaly_21.webp",
        anomaly_22: "bg_anomaly_22.webp",
        anomaly_23: "bg_anomaly_23.webp",
        anomaly_24: "bg_anomaly_24.webp",
        anomaly_26: "bg_anomaly_26.webp",
        anomaly_27: "bg_anomaly_27.webp",
        anomaly_28: "bg_anomaly_28.webp",
        anomaly_29: "bg_anomaly_29.webp",
        fort_north_3: "bg_fort_north_3.webp",
        fort_north_4: "bg_fort_north_4.webp",
        fort_north_5: "bg_fort_north_5.webp",
        fort_south_hub: "bg_fort_south_hub.webp",
        fort_south_3: "bg_fort_south_3.webp",
        fort_south_4: "bg_fort_south_4.webp",
        fort_south_5: "bg_fort_south_5.webp",
        fort_mill_hub: "bg_fort_mill_hub.webp",
        fort_mill_2: "bg_fort_mill_2.webp",
        fort_mill_3: "bg_fort_mill_3.webp",
        fort_mill_6: "bg_fort_mill_6.webp",
        fort_mill_7: "bg_fort_mill_7.webp",
        fort_mill_8: "bg_fort_mill_8.webp",
        fort_east_2: "bg_fort_east_2.webp",
        fort_east_3: "bg_fort_east_3.webp",
        fort_east_6: "bg_fort_east_6.webp",
        fort_east_7: "bg_fort_east_7.webp",
        fort_west_3: "bg_fort_west_3.webp",
        fort_west_4: "bg_fort_west_4.webp",
        fort_under_hub: "bg_fort_under_hub.webp",
        fort_under_3: "bg_fort_under_3.webp",
        fort_under_4: "bg_fort_under_4.webp",
        fort_under_6: "bg_fort_under_6.webp",
        fort_under_8: "bg_fort_under_8.webp",
        fort_port_2: "bg_fort_port_2.webp",
        fort_port_3: "bg_fort_port_3.webp",
        fort_port_5: "bg_fort_port_5.webp",
        fort_port_7: "bg_fort_port_7.webp",

        // ПАК 29: подъезд, гараж, аномалии 05-30, хабы и комнаты крепости
        entrance_f1: "bg_entrance_f1.webp",
        mihalych_garage: "bg_garage_mihalych.webp",
        anomaly_05: "bg_anomaly_05.webp",
        anomaly_10: "bg_anomaly_10.webp",
        anomaly_15: "bg_anomaly_15.webp",
        anomaly_20: "bg_anomaly_20.webp",
        anomaly_25: "bg_anomaly_25.webp",
        anomaly_30: "bg_anomaly_30.webp",
        fort_north_hub: "bg_fort_north_hub.webp",
        fort_north_2: "bg_fort_north_2.webp",
        fort_north_6: "bg_fort_north_6.webp",
        fort_north_7: "bg_fort_north_7.webp",
        fort_south_2: "bg_fort_south_2.webp",
        fort_south_6: "bg_fort_south_6.webp",
        fort_mill_4: "bg_fort_mill_4.webp",
        fort_mill_5: "bg_fort_mill_5.webp",
        fort_east_hub: "bg_fort_east_hub.webp",
        fort_east_4: "bg_fort_east_4.webp",
        fort_east_5: "bg_fort_east_5.webp",
        fort_west_hub: "bg_fort_west_hub.webp",
        fort_west_2: "bg_fort_west_2.webp",
        fort_west_5: "bg_fort_west_5.webp",
        fort_west_6: "bg_fort_west_6.webp",
        fort_under_2: "bg_fort_under_2.webp",
        fort_under_5: "bg_fort_under_5.webp",
        fort_under_7: "bg_fort_under_7.webp",
        fort_port_hub: "bg_fort_port_hub.webp",
        fort_port_4: "bg_fort_port_4.webp",
        fort_port_6: "bg_fort_port_6.webp",
};
    Object.keys(PACK_BACKGROUNDS).forEach(function (id) {
        if (LOCATIONS[id]) LOCATIONS[id].background = PACK_BACKGROUNDS[id];
    });


    // =====================================================================
    // ХОТСПОТЫ ПО НОВЫМ ФОНАМ: координаты из пака (hotspot_suggestions.json)
    // Накладываются поверх сгенерированных зон по id хотспота.
    // =====================================================================
    const PACK_HOTSPOTS = {
        "anomaly_09": {
            "search_anomaly_09": [60, 61, 12, 12],
        },
        "anomaly_12": {
            "search_anomaly_12": [31, 57, 8, 12],
        },
        "anomaly_14": {
            "search_anomaly_14": [50, 71, 10, 12],
        },
        "anomaly_16": {
            "search_anomaly_16": [33, 58, 7, 12],
        },
        "anomaly_22": {
            "search_anomaly_22": [37, 62, 11, 12],
        },
        "anomaly_24": {
            "search_anomaly_24": [61, 57, 10, 12],
        },
        "anomaly_28": {
            "search_anomaly_28": [48, 62, 10, 9],
        },
        "bathroom": {
            "collectible_medkit": [80, 49, 5, 9],
        },
        "car_interior": {
            "search_car_interior_1": [52, 62, 18, 24],
        },
        "corridor": {
            "collectible_map": [25, 75, 6, 7],
            "door_to_entrance": [7, 34, 7, 22],
        },
        "fort_east_2": {
            "p_fort_east_2_next": [80, 40, 9, 31],
            "search_fort_east_2": [50, 62, 12, 17],
        },
        "fort_east_3": {
            "p_fort_east_3_next": [91, 35, 8, 37],
            "p_fort_east_3_prev": [41, 49, 8, 26],
            "search_fort_east_3": [53, 61, 11, 16],
        },
        "fort_east_6": {
            "p_fort_east_6_next": [78, 74, 9, 18],
            "p_fort_east_6_prev": [42, 74, 8, 18],
            "search_fort_east_6": [51, 51, 10, 13],
        },
        "fort_east_7": {
            "col_fort_east_7": [62, 36, 5, 8],
            "p_fort_east_7_prev": [33, 40, 12, 26],
            "search_fort_east_7": [52, 53, 10, 15],
        },
        "fort_mill_2": {
            "p_fort_mill_2_next": [77, 39, 10, 30],
            "search_fort_mill_2": [60, 57, 10, 10],
        },
        "fort_mill_3": {
            "p_fort_mill_3_next": [84, 51, 9, 28],
            "p_fort_mill_3_prev": [39, 51, 8, 28],
            "search_fort_mill_3": [56, 66, 10, 15],
        },
        "fort_mill_6": {
            "p_fort_mill_6_next": [89, 39, 7, 34],
            "p_fort_mill_6_prev": [52, 37, 7, 34],
            "search_fort_mill_6": [62, 54, 9, 12],
        },
        "fort_mill_7": {
            "p_fort_mill_7_next": [81, 51, 9, 25],
            "p_fort_mill_7_prev": [43, 69, 8, 20],
            "search_fort_mill_7": [52, 45, 9, 10],
        },
        "fort_mill_8": {
            "col_fort_mill_8": [65, 47, 5, 6],
            "p_fort_mill_8_prev": [40, 45, 10, 29],
            "search_fort_mill_8": [53, 58, 11, 16],
        },
        "fort_mill_hub": {
            "p_fort_mill_hub_to_1": [22, 17, 8, 18],
            "p_fort_mill_hub_to_2": [40, 17, 8, 18],
            "p_fort_mill_hub_to_3": [58, 17, 8, 18],
            "p_fort_mill_hub_to_4": [76, 17, 8, 18],
            "p_fort_mill_hub_to_5": [22, 58, 9, 19],
            "p_fort_mill_hub_to_6": [40, 58, 9, 19],
            "p_fort_mill_hub_to_7": [77, 58, 10, 21],
            "search_fort_mill_hub": [58, 65, 9, 12],
        },
        "fort_north_3": {
            "p_fort_north_3_next": [76, 53, 9, 28],
            "p_fort_north_3_prev": [41, 53, 8, 28],
            "search_fort_north_3": [55, 70, 11, 14],
        },
        "fort_north_4": {
            "p_fort_north_4_next": [78, 39, 8, 35],
            "p_fort_north_4_prev": [40, 42, 7, 27],
            "search_fort_north_4": [54, 65, 11, 15],
        },
        "fort_north_5": {
            "p_fort_north_5_next": [84, 58, 10, 25],
            "p_fort_north_5_prev": [29, 56, 11, 24],
            "search_fort_north_5": [48, 64, 12, 14],
        },
        "fort_port_2": {
            "p_fort_port_2_next": [66, 58, 12, 23],
            "search_fort_port_2": [41, 65, 11, 15],
        },
        "fort_port_3": {
            "p_fort_port_3_next": [74, 58, 10, 23],
            "p_fort_port_3_prev": [40, 48, 9, 29],
            "search_fort_port_3": [52, 62, 10, 13],
        },
        "fort_port_5": {
            "p_fort_port_5_next": [79, 40, 9, 30],
            "p_fort_port_5_prev": [38, 40, 9, 30],
            "search_fort_port_5": [54, 58, 10, 13],
        },
        "fort_port_7": {
            "p_fort_port_7_prev": [41, 40, 8, 32],
            "search_fort_port_7": [52, 50, 10, 12],
        },
        "fort_south_3": {
            "p_fort_south_3_next": [85, 41, 10, 35],
            "p_fort_south_3_prev": [32, 40, 12, 28],
            "search_fort_south_3": [51, 61, 10, 15],
        },
        "fort_south_4": {
            "p_fort_south_4_next": [76, 42, 7, 28],
            "p_fort_south_4_prev": [46, 43, 7, 24],
            "search_fort_south_4": [55, 64, 11, 15],
        },
        "fort_south_5": {
            "p_fort_south_5_next": [81, 55, 8, 25],
            "p_fort_south_5_prev": [41, 55, 8, 25],
            "search_fort_south_5": [54, 74, 10, 14],
        },
        "fort_south_hub": {
            "search_fort_south_hub": [52, 62, 11, 12],
        },
        "fort_under_3": {
            "p_fort_under_3_next": [75, 57, 9, 27],
            "p_fort_under_3_prev": [31, 58, 9, 26],
            "search_fort_under_3": [52, 71, 11, 13],
        },
        "fort_under_4": {
            "p_fort_under_4_next": [82, 53, 10, 30],
            "p_fort_under_4_prev": [47, 31, 7, 16],
        },
        "fort_under_6": {
            "p_fort_under_6_next": [90, 34, 7, 32],
            "p_fort_under_6_prev": [46, 37, 6, 31],
            "search_fort_under_6": [54, 53, 8, 10],
        },
        "fort_under_8": {
            "search_fort_under_8": [53, 63, 12, 16],
        },
        "fort_under_hub": {
            "p_fort_under_hub_to_7": [80, 62, 12, 18],
            "search_fort_under_hub": [59, 72, 9, 10],
        },
        "fort_west_3": {
            "p_fort_west_3_next": [83, 43, 9, 29],
            "p_fort_west_3_prev": [41, 49, 7, 28],
            "search_fort_west_3": [52, 51, 10, 15],
        },
        "fort_west_4": {
            "p_fort_west_4_next": [87, 42, 8, 30],
            "p_fort_west_4_prev": [41, 66, 13, 20],
            "search_fort_west_4": [54, 46, 9, 10],
        },
        "kitchen": {
            "collectible_canned_food": [75, 67, 5, 7],
            "search_kit_cabinet": [22, 25, 10, 18],
            "search_kit_sink": [58, 72, 12, 14],
        },
        "living_room": {
            "collectible_silver": [63, 80, 5, 6],
            "search_liv_shelf": [33, 30, 7, 12],
        },
        "pantry": {
            "collectible_copper_wire": [75, 58, 7, 10],
        },
        "workshop": {
            "collectible_oil": [33, 71, 6, 10],
            "search_wrk_box": [77, 52, 9, 9],
        },

        // ПАК 29: координаты хотспотов под новые фоны (из coordinate_adjustments.json /
        // PACK_HOTSPOTS_SUGGESTED.json, проценты от картинки 1672x941)
        "entrance_f1": {
            "p_ent1_f2": [91, 47, 8, 23],
            "p_ent1_street": [77, 45, 8, 20],
            "p_ent1_flat": [64, 45, 7, 29],
            "npc_zina": [26, 38, 12, 20],
            "search_ent1_stroller": [46, 67, 12, 11],
        },
        "mihalych_garage": {
            "p_mih_gar": [6, 40, 10, 43],
            "npc_mihalych": [56, 40, 12, 18],
        },
        "anomaly_05": {
            "p_anomaly_05_back": [6, 40, 10, 45],
            "p_anomaly_05_fwd": [84, 40, 10, 45],
            "kpp_fort_north": [40, 25, 20, 30],
            "search_anomaly_05": [50, 60, 12, 12],
        },
        "anomaly_10": {
            "p_anomaly_10_back": [6, 40, 10, 45],
            "p_anomaly_10_fwd": [84, 40, 10, 45],
            "search_anomaly_10": [47, 69, 12, 9],
        },
        "anomaly_15": {
            "p_anomaly_15_back": [6, 40, 10, 45],
            "p_anomaly_15_fwd": [84, 40, 10, 45],
            "search_anomaly_15": [45, 64, 12, 11],
        },
        "anomaly_20": {
            "p_anomaly_20_back": [6, 40, 10, 45],
            "p_anomaly_20_fwd": [84, 40, 10, 45],
            "p_anomaly_20_br": [45, 72, 14, 12],
            "kpp_fort_west": [40, 25, 20, 30],
            "search_anomaly_20": [61, 59, 10, 10],
        },
        "anomaly_25": {
            "p_anomaly_25_back": [6, 40, 10, 45],
            "p_anomaly_25_fwd": [84, 40, 10, 45],
            "search_anomaly_25": [50, 58, 12, 12],
        },
        "anomaly_30": {
            "p_anomaly_30_back": [6, 40, 10, 45],
            "search_anomaly_30": [59, 67, 10, 10],
        },
        "fort_north_hub": {
            "p_fort_north_hub_anom": [6, 40, 10, 45],
            "p_fort_north_hub_to_1": [29, 36, 8, 12],
            "p_fort_north_hub_to_2": [49, 33, 10, 15],
            "p_fort_north_hub_to_3": [67, 36, 8, 12],
            "p_fort_north_hub_to_4": [83, 35, 7, 13],
            "p_fort_north_hub_to_5": [31, 61, 10, 14],
            "p_fort_north_hub_to_6": [47, 63, 9, 15],
            "search_fort_north_hub": [61, 66, 10, 12],
        },
        "fort_north_2": {
            "p_fort_north_2_hub": [6, 40, 10, 45],
            "p_fort_north_2_next": [92, 39, 7, 30],
            "search_fort_north_2": [50, 50, 12, 14],
        },
        "fort_north_6": {
            "p_fort_north_6_hub": [6, 40, 10, 45],
            "p_fort_north_6_prev": [43, 43, 6, 13],
            "p_fort_north_6_next": [89, 44, 7, 20],
            "search_fort_north_6": [55, 61, 10, 10],
        },
        "fort_north_7": {
            "p_fort_north_7_hub": [6, 40, 10, 45],
            "p_fort_north_7_prev": [40, 75, 12, 12],
            "search_fort_north_7": [50, 50, 12, 14],
            "col_fort_north_7": [68, 40, 5, 7],
        },
        "fort_south_2": {
            "p_fort_south_2_hub": [6, 40, 10, 45],
            "p_fort_south_2_next": [87, 46, 9, 23],
            "search_fort_south_2": [49, 60, 12, 10],
        },
        "fort_south_6": {
            "p_fort_south_6_hub": [6, 40, 10, 45],
            "p_fort_south_6_prev": [91, 46, 8, 26],
            "search_fort_south_6": [54, 61, 10, 12],
            "col_fort_south_6": [63, 40, 5, 7],
        },
        "fort_mill_4": {
            "p_fort_mill_4_hub": [6, 40, 10, 45],
            "p_fort_mill_4_prev": [29, 35, 8, 17],
            "p_fort_mill_4_next": [85, 43, 9, 23],
            "search_fort_mill_4": [51, 64, 12, 12],
        },
        "fort_mill_5": {
            "p_fort_mill_5_hub": [6, 40, 10, 45],
            "p_fort_mill_5_prev": [27, 64, 12, 18],
            "p_fort_mill_5_next": [87, 35, 8, 26],
            "search_fort_mill_5": [52, 47, 11, 8],
        },
        "fort_east_hub": {
            "p_fort_east_hub_anom": [6, 40, 10, 45],
            "p_fort_east_hub_to_1": [27, 34, 8, 14],
            "p_fort_east_hub_to_2": [43, 34, 9, 14],
            "p_fort_east_hub_to_3": [66, 34, 7, 14],
            "p_fort_east_hub_to_4": [90, 35, 5, 14],
            "p_fort_east_hub_to_5": [18, 63, 11, 15],
            "p_fort_east_hub_to_6": [47, 61, 6, 16],
            "search_fort_east_hub": [57, 69, 11, 10],
        },
        "fort_east_4": {
            "p_fort_east_4_hub": [6, 40, 10, 45],
            "p_fort_east_4_prev": [32, 68, 12, 16],
            "p_fort_east_4_next": [89, 42, 9, 27],
            "search_fort_east_4": [54, 56, 10, 10],
        },
        "fort_east_5": {
            "p_fort_east_5_hub": [6, 40, 10, 45],
            "p_fort_east_5_prev": [45, 75, 11, 12],
            "p_fort_east_5_next": [83, 48, 10, 22],
            "search_fort_east_5": [53, 54, 11, 10],
        },
        "fort_west_hub": {
            "p_fort_west_hub_anom": [6, 40, 10, 45],
            "p_fort_west_hub_to_1": [23, 43, 6, 13],
            "p_fort_west_hub_to_2": [45, 27, 7, 15],
            "p_fort_west_hub_to_3": [64, 25, 7, 16],
            "p_fort_west_hub_to_4": [82, 25, 8, 16],
            "p_fort_west_hub_to_5": [33, 57, 9, 16],
            "search_fort_west_hub": [54, 67, 11, 10],
        },
        "fort_west_2": {
            "p_fort_west_2_hub": [6, 40, 10, 45],
            "p_fort_west_2_next": [87, 49, 9, 24],
            "search_fort_west_2": [52, 59, 12, 12],
        },
        "fort_west_5": {
            "p_fort_west_5_hub": [6, 40, 10, 45],
            "p_fort_west_5_prev": [45, 74, 10, 12],
            "p_fort_west_5_next": [90, 43, 8, 23],
            "search_fort_west_5": [54, 56, 11, 11],
        },
        "fort_west_6": {
            "p_fort_west_6_hub": [6, 40, 10, 45],
            "p_fort_west_6_prev": [28, 65, 10, 17],
            "search_fort_west_6": [51, 68, 11, 12],
            "col_fort_west_6": [65, 37, 4, 6],
        },
        "fort_under_2": {
            "p_fort_under_2_hub": [6, 40, 10, 45],
            "p_fort_under_2_next": [86, 48, 10, 23],
            "search_fort_under_2": [56, 64, 11, 11],
        },
        "fort_under_5": {
            "p_fort_under_5_hub": [6, 40, 10, 45],
            "p_fort_under_5_prev": [24, 49, 11, 17],
            "p_fort_under_5_next": [84, 48, 11, 20],
            "search_fort_under_5": [54, 61, 11, 11],
        },
        "fort_under_7": {
            "p_fort_under_7_hub": [6, 40, 10, 45],
            "p_fort_under_7_prev": [28, 38, 11, 25],
            "p_fort_under_7_next": [79, 41, 13, 25],
            "search_fort_under_7": [55, 54, 11, 10],
        },
        "fort_port_hub": {
            "p_fort_port_hub_anom": [6, 40, 10, 45],
            "p_fort_port_hub_to_1": [27, 35, 6, 14],
            "p_fort_port_hub_to_2": [41, 34, 8, 14],
            "p_fort_port_hub_to_3": [56, 30, 12, 18],
            "p_fort_port_hub_to_4": [86, 40, 7, 13],
            "p_fort_port_hub_to_5": [22, 64, 9, 13],
            "p_fort_port_hub_to_6": [38, 60, 12, 18],
            "search_fort_port_hub": [52, 68, 11, 10],
        },
        "fort_port_4": {
            "p_fort_port_4_hub": [6, 40, 10, 45],
            "p_fort_port_4_prev": [46, 73, 11, 12],
            "p_fort_port_4_next": [85, 46, 9, 23],
            "search_fort_port_4": [55, 51, 10, 10],
        },
        "fort_port_6": {
            "p_fort_port_6_hub": [6, 40, 10, 45],
            "p_fort_port_6_prev": [45, 76, 11, 10],
            "p_fort_port_6_next": [89, 44, 8, 23],
            "search_fort_port_6": [50, 55, 10, 10],
        },
    };
    function applyHotspotBoxes(source) {
        if (!source) return;
        Object.keys(source).forEach(function (locId) {
            const location = LOCATIONS[locId];
            if (!location || !location.hotspots) return;
            const boxes = source[locId];
            if (!boxes) return;
            location.hotspots.forEach(function (spot) {
                const box = boxes[spot.id];
                if (!box || box.length < 4) return;
                spot.x = Number(box[0]);
                spot.y = Number(box[1]);
                spot.w = Number(box[2]);
                spot.h = Number(box[3]);
            });
        });
    }

    applyHotspotBoxes(PACK_HOTSPOTS);

    // Привязка переходов к видимым дверям, лестницам и краям кадра.
    // Центры даны в процентах фонового изображения. Флаг 1 — тропа за краем кадра.
    const PASSAGE_CENTERS = {
        corridor: [[36,49],[43,49],[50,49],[59,49],[70,52],[12,54]],
        kitchen: [[10,52],[94,50]],
        living_room: [[13,52],[53,49],[92,51]],
        bedroom: [[93,51]],
        workshop: [[94,52]],
        pantry: [[9,51],[94,51]],
        toilet: [[11,54]],
        bathroom: [[11,51]],
        entrance_f2: [[65,52],[35,52],[12,62],[88,52]],
        entrance_f1: [[92,56],[11,51],[28,52]],
        street_yard: [[54,51],[69,55],[91,54],[84,60],[17,70,1],[41,75,1]],
        street_shop: [[86,53],[5,66,1]],
        street_market: [[28,65],[15,51],[5,68,1],[46,64,1],[92,60,1]],
        street_garage: [[46,56],[70,53],[87,59,1],[37,69,1]],
        street_park: [[16,56],[88,60],[54,63]],
        city_street: [[18,58,1],[11,68,1],[40,74,1],[56,50],[74,58],[92,54]],
        five_storey: [[17,64,1]],
        third_yard: [[14,62],[80,60]],
        basement_stairs: [[10,55],[28,55],[73,57],[91,55],[50,55]],
        basement_nest: [[71,53],[20,52]],
        kaleniy_yard: [[18,54]],
        exchange_room: [[6,60,1]],
        mihalych_garage: [[8,55]],
        sivy_flat: [[6,62,1],[94,54]],
        flat_blood: [[90,53]],
        fortress_kpp: [[22,52],[11,66,1],[89,65,1],[54,55]],
        loot_flat: [[6,62,1]],
        maintenance: [[94,53]],
        laundry: [[5,62,1]],
        hatch_bottom: [[75,46]],
        tunnel_collapsed: [[54,58],[8,63,1]],
        tunnel_passage: [[18,53]],
        medical_room: [[94,64,1]],
        vet_clinic: [[6,60,1]],
        raya_room: [[94,64,1]],
        radio_room: [[8,64,1]],
        pump_exterior: [[78,52],[16,58]],
        pump_interior: [[42,57],[6,61,1]],
        pump_cell: [[19,55]],
        caravan: [[17,64]],
        car_interior: [[94,58]],
        evacuation: [[29,62]],
        anomaly_01: [[13,53],[85,52]],
        anomaly_02: [[12,53],[86,55]],
        anomaly_03: [[11,55],[92,56]],
        anomaly_04: [[12,52],[86,55],[54,58]],
        anomaly_05: [[17,54],[87,57],[46,53]],
        anomaly_06: [[13,53],[90,54],[68,57]],
        anomaly_07: [[13,56],[89,55]],
        anomaly_08: [[9,55],[65,52],[90,56]],
        anomaly_09: [[10,54],[92,54],[49,48]],
        anomaly_10: [[15,54],[87,54],[53,65]],
        anomaly_11: [[12,55],[82,56]],
        anomaly_12: [[14,53],[89,51],[61,59],[43,52]],
        anomaly_13: [[10,55],[88,55]],
        anomaly_14: [[12,53],[88,56],[62,63]],
        anomaly_15: [[14,54],[90,57]],
        anomaly_16: [[12,53],[91,55],[52,54],[74,58]],
        anomaly_17: [[13,53],[88,54]],
        anomaly_18: [[9,53],[87,53],[53,57]],
        anomaly_19: [[14,54],[89,56]],
        anomaly_20: [[14,56],[88,56],[66,57],[47,50]],
        anomaly_21: [[14,54],[89,55]],
        anomaly_22: [[12,55],[89,56],[59,56]],
        anomaly_23: [[13,56],[90,56]],
        anomaly_24: [[13,54],[88,56],[74,64],[49,54]],
        anomaly_25: [[14,53],[86,57]],
        anomaly_26: [[12,55],[89,56],[60,58]],
        anomaly_27: [[10,54],[88,55]],
        anomaly_28: [[10,54],[91,56],[68,57],[44,53]],
        anomaly_29: [[14,55],[87,57]],
        anomaly_30: [[13,60,1],[82,62,1]],
        fort_north_hub: [[8,52],[30,60],[29,46],[49,66],[70,44],[69,61],[87,57]],
        fort_north_2: [[13,54],[92,54]],
        fort_north_3: [[10,53],[42,56],[82,54]],
        fort_north_4: [[8,53],[43,55],[81,55]],
        fort_north_5: [[12,53],[48,51],[93,58,1]],
        fort_north_6: [[10,54],[46,54],[94,53]],
        fort_north_7: [[12,53],[43,64]],
        fort_south_hub: [[9,53],[24,65],[42,55],[60,55],[78,55],[94,53]],
        fort_south_2: [[12,55],[93,53]],
        fort_south_3: [[11,54],[42,55],[90,55]],
        fort_south_4: [[10,53],[52,58],[83,56]],
        fort_south_5: [[12,54],[47,55],[88,58]],
        fort_south_6: [[10,54],[94,56]],
        fort_mill_hub: [[10,66],[27,61],[28,40],[46,60],[63,41],[63,61],[78,61],[91,58]],
        fort_mill_2: [[12,53],[83,57]],
        fort_mill_3: [[9,53],[47,60],[90,56]],
        fort_mill_4: [[12,54],[36,53],[91,55]],
        fort_mill_5: [[11,53],[45,64],[92,56]],
        fort_mill_6: [[10,55],[50,54],[93,55]],
        fort_mill_7: [[13,52],[47,50],[91,56]],
        fort_mill_8: [[13,53],[44,54]],
        fort_east_hub: [[10,53],[28,62],[26,42],[44,62],[51,40],[69,42],[86,45]],
        fort_east_2: [[10,55],[88,52]],
        fort_east_3: [[11,53],[45,54],[94,55]],
        fort_east_4: [[12,53],[47,55],[90,55]],
        fort_east_5: [[15,54],[51,68],[87,55]],
        fort_east_6: [[12,54],[53,65],[82,53]],
        fort_east_7: [[11,53],[93,53]],
        fort_west_hub: [[10,54],[24,56],[39,63],[48,41],[66,40],[86,41]],
        fort_west_2: [[15,54],[93,56]],
        fort_west_3: [[11,53],[46,54],[87,55]],
        fort_west_4: [[11,54],[49,68],[87,55]],
        fort_west_5: [[12,54],[49,68],[93,56]],
        fort_west_6: [[14,53],[35,69]],
        fort_under_hub: [[10,55],[26,40],[43,40],[66,40],[85,40],[27,63],[47,63],[83,63]],
        fort_under_2: [[11,53],[88,56]],
        fort_under_3: [[11,55],[43,58],[84,58]],
        fort_under_4: [[9,53],[51,55],[90,57]],
        fort_under_5: [[11,55],[71,50],[87,57]],
        fort_under_6: [[10,54],[53,56],[94,56]],
        fort_under_7: [[10,54],[38,55],[86,55]],
        fort_under_8: [[11,54],[44,55]],
        fort_port_hub: [[10,52],[23,43],[24,67],[44,48],[44,64],[63,58],[88,50]],
        fort_port_2: [[10,53],[65,54]],
        fort_port_3: [[14,54],[41,53],[81,63]],
        fort_port_4: [[11,54],[48,67],[91,55]],
        fort_port_5: [[11,54],[40,58],[80,56]],
        fort_port_6: [[10,53],[50,67],[91,55]],
        fort_port_7: [[11,54],[43,56]],
    };
    const PASSAGE_FRAMES = {
        "room_corridor.webp": [1672,941],
        "room_kitchen.webp": [1672,941],
        "room_living_room.webp": [1672,941],
        "room_bedroom.webp": [1672,941],
        "room_workshop.webp": [1672,941],
        "room_pantry.webp": [1672,941],
        "room_toilet.webp": [1672,941],
        "room_bathroom.webp": [1672,941],
        "bg_second_floor_landing.webp": [1672,941],
        "bg_entrance_f1.webp": [1672,941],
        "bg_wastelands_day.webp": [1672,941],
        "bg_shop_backroom.webp": [1672,941],
        "bg_market.webp": [1672,941],
        "bg_garage_day.webp": [1672,941],
        "bg_nizhny.webp": [1672,941],
        "bg_wastelands_night.webp": [1672,941],
        "bg_checkpoint_day.webp": [1672,941],
        "bg_council.webp": [1672,941],
        "bg_basement_landing.webp": [1672,941],
        "bg_basement_nest.webp": [1672,941],
        "bg_kaleniy_yard.webp": [1672,941],
        "bg_exchange_room.webp": [1672,941],
        "bg_garage_mihalych.webp": [1672,941],
        "bg_sivy_flat.webp": [1672,941],
        "bg_flat_blood.webp": [1672,941],
        "bg_checkpoint_night.webp": [1672,941],
        "bg_anomaly_01.webp": [1672,941],
        "bg_anomaly_02.webp": [1672,941],
        "bg_anomaly_03.webp": [1672,941],
        "bg_anomaly_04.webp": [1672,941],
        "bg_anomaly_05.webp": [1672,941],
        "bg_anomaly_06.webp": [1672,941],
        "bg_anomaly_07.webp": [1672,941],
        "bg_anomaly_08.webp": [1672,941],
        "bg_anomaly_09.webp": [1672,941],
        "bg_anomaly_10.webp": [1672,941],
        "bg_anomaly_11.webp": [1672,941],
        "bg_anomaly_12.webp": [1672,941],
        "bg_anomaly_13.webp": [1672,941],
        "bg_anomaly_14.webp": [1672,941],
        "bg_anomaly_15.webp": [1672,941],
        "bg_anomaly_16.webp": [1672,941],
        "bg_anomaly_17.webp": [1672,941],
        "bg_anomaly_18.webp": [1672,941],
        "bg_anomaly_19.webp": [1672,941],
        "bg_anomaly_20.webp": [1672,941],
        "bg_anomaly_21.webp": [1672,941],
        "bg_anomaly_22.webp": [1672,941],
        "bg_anomaly_23.webp": [1672,941],
        "bg_anomaly_24.webp": [1672,941],
        "bg_anomaly_25.webp": [1672,941],
        "bg_anomaly_26.webp": [1672,941],
        "bg_anomaly_27.webp": [1672,941],
        "bg_anomaly_28.webp": [1672,941],
        "bg_anomaly_29.webp": [1672,941],
        "bg_anomaly_30.webp": [1672,941],
        "bg_fort_north_hub.webp": [1672,941],
        "bg_fort_north_2.webp": [1672,941],
        "bg_fort_north_3.webp": [1672,941],
        "bg_fort_north_4.webp": [1672,941],
        "bg_fort_north_5.webp": [1672,941],
        "bg_fort_north_6.webp": [1672,941],
        "bg_fort_north_7.webp": [1672,941],
        "bg_fort_south_hub.webp": [1672,941],
        "bg_fort_south_2.webp": [1672,941],
        "bg_fort_south_3.webp": [1672,941],
        "bg_fort_south_4.webp": [1672,941],
        "bg_fort_south_5.webp": [1672,941],
        "bg_fort_south_6.webp": [1672,941],
        "bg_fort_mill_hub.webp": [1672,941],
        "bg_fort_mill_2.webp": [1672,941],
        "bg_fort_mill_3.webp": [1672,941],
        "bg_fort_mill_4.webp": [1672,941],
        "bg_fort_mill_5.webp": [1672,941],
        "bg_fort_mill_6.webp": [1672,941],
        "bg_fort_mill_7.webp": [1672,941],
        "bg_fort_mill_8.webp": [1672,941],
        "bg_fort_east_hub.webp": [1672,941],
        "bg_fort_east_2.webp": [1672,941],
        "bg_fort_east_3.webp": [1672,941],
        "bg_fort_east_4.webp": [1672,941],
        "bg_fort_east_5.webp": [1672,941],
        "bg_fort_east_6.webp": [1672,941],
        "bg_fort_east_7.webp": [1672,941],
        "bg_fort_west_hub.webp": [1672,941],
        "bg_fort_west_2.webp": [1672,941],
        "bg_fort_west_3.webp": [1672,941],
        "bg_fort_west_4.webp": [1672,941],
        "bg_fort_west_5.webp": [1672,941],
        "bg_fort_west_6.webp": [1672,941],
        "bg_fort_under_hub.webp": [1672,941],
        "bg_fort_under_2.webp": [1672,941],
        "bg_fort_under_3.webp": [1672,941],
        "bg_fort_under_4.webp": [1672,941],
        "bg_fort_under_5.webp": [1672,941],
        "bg_fort_under_6.webp": [1672,941],
        "bg_fort_under_7.webp": [1672,941],
        "bg_fort_under_8.webp": [1672,941],
        "bg_fort_port_hub.webp": [1672,941],
        "bg_fort_port_2.webp": [1672,941],
        "bg_fort_port_3.webp": [1672,941],
        "bg_fort_port_4.webp": [1672,941],
        "bg_fort_port_5.webp": [1672,941],
        "bg_fort_port_6.webp": [1672,941],
        "bg_fort_port_7.webp": [1672,941],
        "bg_loot_flat.webp": [1672,941],
        "bg_maintenance.webp": [1672,941],
        "bg_laundry.webp": [1672,941],
        "bg_hatch_bottom.webp": [1672,941],
        "bg_tunnel_closed.webp": [1672,941],
        "bg_tunnel_service.webp": [1672,941],
        "bg_medical_room.webp": [1672,941],
        "bg_vet_clinic.webp": [1672,941],
        "bg_raya_room.webp": [1672,941],
        "bg_radio_room.webp": [1672,941],
        "bg_pump_exterior.webp": [1672,941],
        "bg_pump_interior.webp": [1672,941],
        "bg_pump_cell.webp": [1672,941],
        "bg_caravan.webp": [1672,941],
        "bg_car_interior.webp": [1672,941],
        "bg_evacuation.webp": [1672,941],
    };

    const NEW_BACKGROUNDS = {
        entrance_f2: "bg_second_floor_landing.webp",
        basement_stairs: "bg_basement_landing.webp",
        tunnel_passage: "bg_tunnel_service.webp",
    };
    Object.entries(NEW_BACKGROUNDS).forEach(([id, src]) => { LOCATIONS[id].background = src; });
    Object.assign(LOCATIONS.entrance_f2.hotspots.find(h => h.id === "search_ent2_mail"),
        { x: 48, y: 43, w: 9, h: 12 });
    Object.assign(LOCATIONS.entrance_f2.hotspots.find(h => h.id === "npc_sivy"),
        { x: 73, y: 52, w: 8, h: 18 });

    // Боковые тропы через аномалию работают в обе стороны.
    for (let n = 4; n <= 28; n += 4) {
        const back = "anomaly_" + String(n).padStart(2, "0");
        const here = "anomaly_" + String(n + 2).padStart(2, "0");
        LOCATIONS[here].hotspots.push(portal("p_" + here + "_by_" + back, back,
            0, 0, 7, 10, "Обходная тропа"));
    }

    Object.entries(PASSAGE_CENTERS).forEach(([id, centers]) => {
        const all = LOCATIONS[id].hotspots.filter(h => h.targetRoom);
        all.forEach((h, i) => {
            const [cx, cy, edge] = centers[i];
            Object.assign(h, { x: cx - 3.1, y: cy - 4.9, w: 6.2, h: 9.8, passageEdge: !!edge });
        });
    });

    function passageFrame(background) {
        return PASSAGE_FRAMES[background] || null;
    }

    /** Первый физический переход по кратчайшему маршруту. */
    function nextPassage(from, to) {
        const queue = [{ id: from, first: null }];
        const visited = new Set([from]);
        for (let i = 0; i < queue.length; i++) {
            const { id, first } = queue[i];
            if (id === to) return first;
            for (const spot of LOCATIONS[id]?.hotspots || []) {
                const dest = spot.targetRoom;
                if (!LOCATIONS[dest] || visited.has(dest)) continue;
                visited.add(dest);
                queue.push({ id: dest, first: first || spot });
            }
        }
        return null;
    }


    // Снимок координат после пака — «заводские» значения для редактора.
    // Правки из браузера накладываются поверх и не портят этот снимок.
    const BASE_HOTSPOT_BOXES = {};
    Object.keys(LOCATIONS).forEach(function (locId) {
        const location = LOCATIONS[locId];
        if (!location || !location.hotspots) return;
        const boxes = {};
        location.hotspots.forEach(function (spot) {
            boxes[spot.id] = [
                Number(spot.x),
                Number(spot.y),
                Number(spot.w || 5),
                Number(spot.h || 6)
            ];
        });
        BASE_HOTSPOT_BOXES[locId] = boxes;
    });

    // Правки из студии: раздел «Мир» -> карта (editor/world_edits.js).
    (function applyEditorWorldEdits() {
        const patch = (typeof window !== "undefined") ? window.EDITOR_WORLD_EDITS : null;
        if (!patch || typeof patch !== "object") return;
        Object.keys(patch).forEach(function (id) {
            const target = LOCATIONS[id];
            const src = patch[id];
            if (!target || !src) return;
            if (src.title != null) target.title = String(src.title);
            if (src.background != null) target.background = String(src.background);
            if (src.danger != null) target.danger = Number(src.danger) || 0;
            if (src.canHunt != null) target.canHunt = !!src.canHunt;
            if (src.zone != null) target.zone = String(src.zone);
        });
    })();

    // Правки из редактора предметов (editor/world.html):
    // 1) editor/hotspot_overrides.json — пишет editor/serve.py (постоянно в проекте)
    // 2) localStorage brakonier_world_hotspot_overrides — запасной путь в браузере
    // формат: { locId: { hotspotId: [x,y,w,h], ... }, ... }
    const WORLD_OVERRIDES_KEY = 'brakonier_world_hotspot_overrides';
    const WORLD_OVERRIDES_URL = typeof document !== 'undefined' && document.currentScript?.src
        ? new URL('editor/hotspot_overrides.json', document.currentScript.src).href
        : './editor/hotspot_overrides.json';

    function readWorldHotspotOverrides() {
        try {
            if (typeof localStorage === 'undefined') return null;
            const raw = localStorage.getItem(WORLD_OVERRIDES_KEY);
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            return parsed && typeof parsed === 'object' ? parsed : null;
        } catch (e) {
            return null;
        }
    }

    function readFileHotspotOverrides() {
        try {
            if (typeof XMLHttpRequest === 'undefined') return null;
            const xhr = new XMLHttpRequest();
            xhr.open('GET', WORLD_OVERRIDES_URL + '?t=' + Date.now(), false);
            xhr.send(null);
            if (xhr.status > 0 && xhr.status < 400 && xhr.responseText) {
                const text = String(xhr.responseText).replace(/^\uFEFF/, '');
                const parsed = JSON.parse(text);
                return parsed && typeof parsed === 'object' ? parsed : null;
            }
        } catch (e) {
            /* file:// или сервер без файла — ок */
        }
        return null;
    }

    /** Вернуть заводские координаты и снова наложить файл + localStorage. */
    function reloadHotspotOverrides() {
        applyHotspotBoxes(BASE_HOTSPOT_BOXES);
        applyHotspotBoxes(readFileHotspotOverrides());
        applyHotspotBoxes(readWorldHotspotOverrides());
        return true;
    }

    reloadHotspotOverrides();

    window.WorldDB = {
        LOCATIONS: LOCATIONS,
        ZONES: ZONES,
        FORT_META: FORT_META,
        ANOMALY_KPP_AT: ANOMALY_KPP_AT,
        WORLD_OVERRIDES_KEY: WORLD_OVERRIDES_KEY,
        WORLD_OVERRIDES_URL: WORLD_OVERRIDES_URL,
        BASE_HOTSPOT_BOXES: BASE_HOTSPOT_BOXES,
        getLocation: getLocation,
        passageFrame: passageFrame,
        nextPassage: nextPassage,
        getZone: getZone,
        getLocationsByZone: getLocationsByZone,
        getAllZones: getAllZones,
        getLocationCount: getLocationCount,
        applyHotspotBoxes: applyHotspotBoxes,
        readWorldHotspotOverrides: readWorldHotspotOverrides,
        readFileHotspotOverrides: readFileHotspotOverrides,
        reloadHotspotOverrides: reloadHotspotOverrides
    };

    console.log("world.js: локаций в мире —", getLocationCount());
})();
