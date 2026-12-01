// ================================================
// items.js — иконки предметов из набора Bez_pamyati_WebP
//
// Сопоставляет название предмета из сюжета (по-русски, как его видит игрок)
// с картинкой images/item_*.webp. Порядок правил важен: частное раньше общего,
// иначе «серебряный патрон» станет обычным патроном.
//
// Используется инвентарём (meta.js) и наградами в развилках (novel.js).
// ================================================

(function () {
    'use strict';

    const RULES = [
        // --- Готовое снаряжение ---
        [/исправн[а-яё]*\s*фонар/i, 'item_flashlight', '🔦'],
        [/переплёт\s+дневник|переплет\s+дневник/i, 'item_notebook', '📓'],
        [/дверн[а-яё]*\s*защёлк|дверн[а-яё]*\s*защелк/i, 'item_clamp_kit', '🔩'],
        [/изолированн[а-яё]*\s*кабел/i, 'item_blue_tape', '🧵'],
        [/вставк[а-яё]*\s*фильтр/i, 'item_white_cloth', '🧣'],
        [/чист[а-яё]*\s*вод/i, 'item_water', '💧'],
        [/прошит[а-яё]*\s*лямк/i, 'item_truck_belt', '🪡'],
        [/^рабоч[а-яё]*\s*радиопри[её]мник/i, 'item_radio_receiver', '📻'],
        [/верёвк[а-яё]*\s*с\s*крюком|веревк[а-яё]*\s*с\s*крюком/i, 'item_rope', '🪢'],
        [/защищённ[а-яё]*\s*футляр|защищенн[а-яё]*\s*футляр/i, 'item_sealed_parcel', '📦'],
        [/комплект\s+полевого\s+ремонт/i, 'item_clamp_kit', '🧰'],
        [/коробк[а-яё]*\s+помощ/i, 'item_medical_pack', '🩹'],
        [/сигнальн[а-яё]*\s*отражат/i, 'item_flashlight', '🔆'],
        [/звуков[а-яё]*\s*манок/i, 'item_fishing_line', '🎣'],
        [/сигнализатор\s+прохода/i, 'item_candle_tin', '🕯'],
        [/серебрян[а-яё]*\s*патрон/i, 'item_silver_cartridge', '🔫'],
        [/патрон/i, 'item_cartridges', '🔩'],
        [/тетрад|дневник/i, 'item_notebook', '📓'],
        [/карандаш/i, 'item_pencils', '✏️'],
        [/платок|платк/i, 'item_white_cloth', '🧣'],
        [/пистолет/i, 'item_pistol', '🔫'],
        [/изолент/i, 'item_blue_tape', '🧵'],
        [/перевязочн|бинт|медицинск[а-яё]*\s*пакет/i, 'item_medical_pack', '🩹'],
        [/спичк/i, 'item_matches', '🔥'],
        [/керосин|фляг/i, 'item_kerosene', '⛽'],
        [/батарейк/i, 'item_batteries', '🔋'],
        [/свеч/i, 'item_candle_tin', '🕯'],
        [/пассатиж/i, 'item_pliers', '🔧'],
        [/леск/i, 'item_fishing_line', '🎣'],
        [/верёвк|веревк/i, 'item_rope', '🪢'],
        [/хомут|крепёж|крепеж/i, 'item_clamp_kit', '🔩'],
        [/фонар/i, 'item_flashlight', '🔦'],
        [/сигарет|папирос/i, 'item_cigarettes', '🚬'],
        [/специ|приправ/i, 'item_spices', '🌿'],
        [/консерв/i, 'item_canned_food', '🥫'],
        [/вод[ауы](?![а-яё])|канистр/i, 'item_water', '💧'],
        [/хлеб|рыб/i, 'item_bread_fish', '🍞'],
        [/ключ[а-яё]*\s*Бути|ключ\s+от\s+решётк|ключ\s+от\s+решетк/i, 'item_butya_key', '🗝'],
        [/карт[аы]\s+маршрут|карт[аы]\s+под|маршрутн[а-яё]*\s+карт/i, 'item_map', '🗺'],
        [/фотограф|фотокарточк/i, 'item_photo', '🖼'],
        [/браслет/i, 'item_olya_bracelet', '📿'],
        [/учётн[а-яё]*\s+книг|учетн[а-яё]*\s+книг|книг[а-яё]*\s+Марин|журнал/i, 'item_marina_ledger', '📒'],
        [/вырванн[а-яё]*\s+страниц|страниц/i, 'item_torn_page', '📄'],
        [/сверенн[а-яё]*\s+коп|проверенн[а-яё]*\s+коп/i, 'item_verified_copy', '📃'],
        [/запис[а-яё]*\s+Антона|полоск[а-яё]*\s+обоев|обои/i, 'item_radio_note', '📝'],
        [/очк/i, 'item_denis_glasses', '👓'],
        [/тесак/i, 'item_cleaver', '🔪'],
        [/топор/i, 'item_axe', '🪓'],
        [/сердц/i, 'item_black_heart', '🖤'],
        [/ампул|лекарств/i, 'item_medicine_box', '💊'],
        [/настойк/i, 'item_zina_brew', '🍶'],
        [/пакет|свёрток|сверток|посылк/i, 'item_sealed_parcel', '📦'],
        [/ремень|ремн[яи]/i, 'item_truck_belt', '🔗'],
        [/связк[а-яё]*\s+ключ/i, 'item_keys', '🗝'],
        [/рюкзак/i, 'item_backpack', '🎒'],
        [/серебр/i, 'item_silver', '🪙'],
        [/билет|жетон/i, 'item_ticket', '🎫'],
        // --- Лут из локаций мира: названия из world.js ---
        [/тушёнк|тушенк|консерв/i, 'item_canned_food', '🥫'],
        [/монет/i, 'coin', '🪙'],
        [/ветошь|тряпк/i, 'item_white_cloth', '🧻'],
        [/кабель|провод|изолент/i, 'item_blue_tape', '🧵'],
        [/гильз/i, 'item_cartridges', '🔫'],
        [/оружейн[а-яё]*\s*масл|масл/i, 'oil', '🛢'],
        [/схем|табличк|маршрут/i, 'item_map', '🗺'],
        [/запчаст|запчасть|болт|гайк|винт|металлолом|арматур/i, 'item_clamp_kit', '🔩'],
        [/трав|специ|приправ/i, 'item_spices', '🌿'],
        [/гаечн|инструмент/i, 'item_pliers', '🔧'],
        [/ключ/i, 'item_keys', '🗝'],
        [/пульт/i, 'phone', '📺'],
        [/письм/i, 'item_torn_page', '✉'],
        [/газет/i, 'item_radio_note', '📰'],
        [/паёк|паек/i, 'item_bread_fish', '🍞'],
        [/акб|аккумулятор|батаре/i, 'item_batteries', '🔋'],
        [/пропуск|удостоверен|документ/i, 'item_verified_copy', '🪪'],
        [/таблет|лекарств/i, 'item_medicine_box', '💊'],
        [/знак\s+крепости|жетон/i, 'ring', '👑'],
        // --- Лут без своей картинки: ближайший по смыслу арт ---
        [/оскол/i, 'item_black_heart', '☢'],
        [/трофей\s+крепост/i, 'item_sealed_parcel', '📦'],
        [/обломок|обломк/i, 'item_clamp_kit', '🧱'],
    ];

    /** Файл картинки для названия предмета или null. */
    function file(name) {
        if (!name) return null;
        for (let i = 0; i < RULES.length; i++) {
            if (RULES[i][0].test(String(name))) return 'images/' + RULES[i][1] + '.webp';
        }
        return null;
    }

    /** Запасной значок, если картинки для предмета нет (например, жетон Лёвы). */
    function emoji(name) {
        if (name) {
            for (let i = 0; i < RULES.length; i++) {
                if (RULES[i][0].test(String(name))) return RULES[i][2];
            }
        }
        return '📦';
    }

    /** Готовый <img> для инвентаря/наград; при отсутствии картинки — null. */
    function image(name, className) {
        const src = file(name);
        if (!src) return null;
        const img = document.createElement('img');
        img.className = className || 'inv-icon';
        img.src = src;
        img.alt = '';
        // Инвентарь открывается поверх игры: с lazy-загрузкой браузер не
        // успевает отрисовать картинку, и карточка остаётся пустой.
        img.decoding = 'sync';
        img.loading = 'eager';
        img.onerror = () => { img.remove(); };
        return img;
    }


    // Короткие описания для экрана рюкзака: ключ — файл картинки.
    const DESCRIPTIONS = {
        item_silver_cartridge: 'Серебряный патрон. Говорят, серебро держит тех, кто перестал быть человеком.',
        item_cartridges: 'Обычные патроны. Считаные — как и всё остальное в этом городе.',
        item_notebook: 'Тетрадь в клетку. Половина страниц вырвана, но обложка ещё держит.',
        item_pencils: 'Огрызки карандашей. Хватит на пару записей, если не давить.',
        item_white_cloth: 'Белый платок. Чистый — пока не коснулся крови.',
        item_pistol: 'Тяжёлый пистолет с потёртой рукоятью. Помнит больше выстрелов, чем ты.',
        item_blue_tape: 'Синяя изолента. Держит рукоять, провода и чужие обещания.',
        item_medical_pack: 'Медицинский пакет: бинт, вата, немного йода. На одну серьёзную дырку.',
        item_matches: 'Коробок спичек. Считаные — береги от сырости.',
        item_kerosene: 'Фляга с керосином. Пахнет так, что голова кружится.',
        item_batteries: 'Батарейки. В темноте они дороже серебра.',
        item_candle_tin: 'Свеча в жестяной банке. Даёт свет на час и тень на всю стену.',
        item_pliers: 'Пассатижи. Гнуть, тянуть, выдирать — всё, что угодно.',
        item_fishing_line: 'Леска. Тонкая, прочная, почти невидимая.',
        item_rope: 'Верёвка. Мокрая, узловатая, но ещё держит вес человека.',
        item_clamp_kit: 'Хомут и крепёж. Такой ставили на трубы до того, как всё встало.',
        item_flashlight: 'Фонарь с треснувшим стеклом. Луч узкий, зато честный.',
        item_cigarettes: 'Пачка сигарет. Мятая, но половина ещё есть.',
        item_spices: 'Специи в бумажных кулёчках. Роскошь, за которую тут платят.',
        item_canned_food: 'Банка консервов. Без ножа не открыть, без голода не съесть.',
        item_water: 'Вода. Мутная, но фильтр и кипячение делают её водой.',
        item_bread_fish: 'Хлеб и вяленая рыба. Пахнет домом, которого больше нет.',
        item_butya_key: 'Ключ от решётки Бути. Железо тяжёлое, как его хозяин.',
        item_map: 'Карта маршрута. Линии карандашом, крестики — там, где не прошли.',
        item_photo: 'Фотография. Люди на ней ещё улыбаются и ещё живы.',
        item_olya_bracelet: 'Браслет Оли. Дешёвый металл, дорогая память.',
        item_marina_ledger: 'Учётная книга Марины. Цифры, имена, долги — всё, что она не говорит вслух.',
        item_torn_page: 'Вырванная страница. Край рваный, буквы ещё читаются.',
        item_verified_copy: 'Сверенная копия. Бумага с печатью — в этом городе почти оружие.',
        item_radio_note: 'Записка Антона на полоске обоев. Почерк быстрый, будто писал на ходу.',
        item_denis_glasses: 'Очки Дениса. Одно стекло треснуло, оправа держится на честном слове.',
        item_cleaver: 'Тесак. Тяжёлый, тупой с одного края и слишком знакомый в руке.',
        item_axe: 'Топор. Ржавый обух, зато лезвие кто-то точил недавно.',
        item_black_heart: 'Чёрное сердце. Не бьётся, но тёплое — и это хуже всего.',
        item_medicine_box: 'Коробка с ампулами. Этикетки стёрты, дозы неизвестны.',
        item_zina_brew: 'Настойка Зины. Тёмная, пахнет травами и спиртом.',
        item_sealed_parcel: 'Запечатанный пакет. Чужой, и вскрывать его без нужды не стоит.',
        item_truck_belt: 'Ремень от грузовика. Кусок кожи, который держал что-то большое.',
        item_keys: 'Связка ключей. Половина уже ни к чему не подходит.',
        item_backpack: 'Рюкзак. Лямка подшита проволокой, но своё несёт.',
        item_silver: 'Серебро. Здесь им платят за жизнь, еду и молчание.',
        item_ticket: 'Билет. Бумажка, которая когда-то что-то значила.'
    };

    // Правки из студии: раздел «Мир» -> вещи (editor/item_edits.js).
    (function applyEditorItemEdits() {
        const patch = (typeof window !== "undefined") ? window.EDITOR_ITEM_EDITS : null;
        if (!patch || typeof patch !== "object") return;
        Object.keys(patch).forEach(function (key) {
            if (patch[key] == null) return;
            DESCRIPTIONS[key] = String(patch[key]);
        });
    })();

    /** Короткое описание предмета для экрана рюкзака. */
    function describe(name) {
        const src = file(name);
        if (!src) return '';
        const key = src.replace('images/', '').replace('.webp', '');
        return DESCRIPTIONS[key] || '';
    }


    // Категории для фильтров рюкзака: id + подпись в интерфейсе.
    const CATEGORIES = [
        { id: 'all', label: 'Все' },
        { id: 'weapon', label: 'Оружие' },
        { id: 'supply', label: 'Припасы' },
        { id: 'tool', label: 'Инструменты' },
        { id: 'doc', label: 'Бумаги' },
        { id: 'personal', label: 'Личное' },
        { id: 'other', label: 'Прочее' }
    ];

    const CATEGORY_OF = {
        item_pistol: 'weapon', item_cleaver: 'weapon', item_axe: 'weapon',
        item_cartridges: 'weapon', item_silver_cartridge: 'weapon',
        item_matches: 'supply', item_kerosene: 'supply', item_batteries: 'supply',
        item_candle_tin: 'supply', item_flashlight: 'supply', item_water: 'supply',
        item_canned_food: 'supply', item_bread_fish: 'supply', item_spices: 'supply',
        item_cigarettes: 'supply', item_medical_pack: 'supply', item_medicine_box: 'supply',
        item_zina_brew: 'supply',
        item_pliers: 'tool', item_fishing_line: 'tool', item_rope: 'tool',
        item_clamp_kit: 'tool', item_blue_tape: 'tool', item_backpack: 'tool',
        item_truck_belt: 'tool', item_keys: 'tool', item_butya_key: 'tool',
        item_notebook: 'doc', item_pencils: 'doc', item_map: 'doc', item_photo: 'doc',
        item_torn_page: 'doc', item_verified_copy: 'doc', item_radio_note: 'doc',
        item_marina_ledger: 'doc',
        item_white_cloth: 'personal', item_olya_bracelet: 'personal',
        item_denis_glasses: 'personal', item_black_heart: 'personal',
        item_ticket: 'personal', item_silver: 'personal', item_sealed_parcel: 'personal'
    };

    /** id категории предмета: weapon, supply, tool, doc, personal или other. */
    function category(name) {
        const src = file(name);
        if (!src) return 'other';
        const key = src.replace('images/', '').replace('.webp', '');
        return CATEGORY_OF[key] || 'other';
    }

    window.ItemIcons = { file: file, emoji: emoji, image: image, describe: describe, category: category, categories: function () { return CATEGORIES.slice(); }, descriptions: function () { return DESCRIPTIONS; } };
    console.log('items.js: иконки предметов готовы — ' + RULES.length + ' правил');
})();
