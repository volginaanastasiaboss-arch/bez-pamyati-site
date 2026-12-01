// ================================================
// novel.js (ИСПРАВЛЕННЫЙ, ИНТЕРАКТИВНЫЙ И СТАБИЛЬНЫЙ)
// ================================================

(function() {
    // Внутреннее состояние движка новеллы
    let activeStoryData = null;     // Данные текущей истории (массив или граф)
    let currentSceneId = null;      // ID текущей сцены (для графа)
    let currentSlideIndex = 0;      // Номер текущего слайда внутри сцены или линейного массива
    let onEndCallback = null;       // Функция обратного вызова после завершения новеллы
    
    let isTyping = false;           // Идет ли анимация печати текста
    let typingTimeoutId = null;     // ID таймера печатной машинки
    let currentText = "";           // Полный текст текущей строки
    let choiceHandled = false;      // Выбор в текущей развилке уже сделан (защита от двойного тапа)

    // HTML-элементы
    const overlayDialogue = document.getElementById('overlayDialogue');
    const dialogueBox = document.getElementById('dialogueBox');
    const speakerNameEl = document.getElementById('dialogueSpeaker');
    const dialogueTextEl = document.getElementById('dialogueText');
    const sceneTitleEl = document.getElementById('dialogueSceneTitle');
    const dialogueChoicesEl = document.getElementById('dialogueChoices');
    const dialogueHintEl = document.getElementById('dialogueHint');
    
    // Новые элементы для графики
    const dialogueBg = document.getElementById('dialogueBg');
    const dialogueSprite = document.getElementById('dialogueSprite');

    // Фон-заглушка: если картинка сцены ещё не нарисована, показываем её,
    // чтобы глава не выглядела сломанной.
    const FALLBACK_BG = "bg_wastelands_night.webp";

    // Ставит фон сцены; если файла ещё нет — тихо подставляет заглушку
    function setSceneBackground(file) {
        if (!dialogueBg || !file) return;
        const url = `images/${file}`;
        dialogueBg.style.backgroundImage = `url('${url}')`;
        const probe = new Image();
        probe.onerror = () => {
            dialogueBg.style.backgroundImage = `url('images/${FALLBACK_BG}')`;
        };
        probe.src = url;
    }

    // Портреты лежат в /images/ как char_<Файл>.webp, а в сценах говорящий
    // записан по-русски. Список файлов — единственный источник истины:
    // всё остальное (регистр, ё, пояснения в скобках, транслит) разрешается ниже.
    const SPRITE_FILES = [
        "Brak", "Kolyan", "Mitrich", "Muzhik", "Oleg", "Privratnik", "Vanya",
        "Zombie", "anton", "bledny", "butya", "denis", "dog", "gosha",
        "kaleniy", "lis", "liza", "marina", "mikhalych", "nina", "olya",
        "pasha", "petrovich", "raya", "rzhavy", "shilo", "sivy", "starshiy",
        "tamara", "vera", "zhora", "zina"
    ];

    // Имя в сцене → файл портрета (без char_ и .webp).
    // Дубли имён нужны для прозвищ, фамилий и старых сцен.
    const SPRITE_FILE_MAP = {
        "Брак": "Brak",
        "Гена": "Brak",
        "Привратник": "Privratnik",
        "Мужик в камуфляже": "Muzhik",
        "Митрич": "Mitrich",
        "Голос из темноты": "Mitrich",
        "Колян": "Kolyan",
        "Олег": "Oleg",
        "Иван": "Vanya",
        "Бледная тварь": "Zombie",
        "Бледный": "bledny",
        "Изменённый": "Zombie",
        "Паша": "pasha",
        "Сивый": "sivy",
        "Калёный": "kaleniy",
        "Михалыч": "mikhalych",
        "Бутя": "butya",
        "Гоша": "gosha",
        "Жора": "zhora",
        "Зина": "zina",
        "Лиза": "liza",
        "Лис": "lis",
        "Ржавый": "rzhavy",
        "Рая": "raya",
        "Старший": "starshiy",
        "Марина": "marina",
        "Марина Савельева": "marina",
        "Пётр Петрович": "petrovich",
        "Пётр Петрович Мелехов": "petrovich",
        "Петрович": "petrovich",
        "Антон": "anton",
        "Антон Дроздов": "anton",
        "Нина": "nina",
        "Нина Сергеевна": "nina",
        "Вера": "vera",
        "Вера Ланская": "vera",
        "Тамара": "tamara",
        "Тамара Климова": "tamara",
        "Денис": "denis",
        "Денис Кривой": "denis",
        "Оля": "olya",
        "Оля Савельева": "olya",
        "Шило": "shilo",
        "Собака": "dog",
        "Дворняга": "dog",
        "Чёрная дворняга": "dog"
    };

    // Нормализация имени: регистр, ё, кавычки, пояснения в скобках, лишние пробелы.
    function normalizeSpeaker(name) {
        return String(name || "")
            .toLowerCase()
            .replace(/ё/g, "е")
            .replace(/[«»"'`]/g, "")
            .replace(/\([^)]*\)/g, " ")
            .replace(/\s+/g, " ")
            .trim();
    }

    // Русское имя → латиница: на случай новых сцен без записи в карте.
    const TRANSLIT = {
        а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "e", ж: "zh",
        з: "z", и: "i", й: "y", к: "k", л: "l", м: "m", н: "n", о: "o",
        п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "h", ц: "ts",
        ч: "ch", ш: "sh", щ: "sch", ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya"
    };
    const SPRITE_BY_LOWER_FILE = {};
    SPRITE_FILES.forEach(file => { SPRITE_BY_LOWER_FILE[file.toLowerCase()] = file; });
    const SPRITE_BY_NORMALIZED_NAME = {};
    Object.keys(SPRITE_FILE_MAP).forEach(name => {
        SPRITE_BY_NORMALIZED_NAME[normalizeSpeaker(name)] = SPRITE_FILE_MAP[name];
    });

    function transliterateLatin(text) {
        return Array.from(text)
            .map(ch => (TRANSLIT[ch] !== undefined ? TRANSLIT[ch] : ch))
            .join("")
            .replace(/[^a-z0-9]/g, "");
    }

    // Возвращает реально существующий файл портрета или null.
    // null означает «портрета нет» — плашку-заглушку в этом случае не показываем.
    function resolveSpeakerSprite(speakerName) {
        const key = normalizeSpeaker(speakerName);
        if (!key) return null;

        const mapped = SPRITE_BY_NORMALIZED_NAME[key] ||
            SPRITE_BY_NORMALIZED_NAME[key.replace(/\s+/g, "")];
        if (mapped) {
            return SPRITE_BY_LOWER_FILE[mapped.toLowerCase()] || null;
        }

        const latin = transliterateLatin(key);
        if (!latin) return null;
        const variants = [
            latin,
            latin.replace(/(.)\1+/g, "$1"),   // sivyy → sivy
            latin.replace(/yy$/, "y"),
            latin.replace(/iy$/, "y"),
            latin.replace(/y$/, "i")
        ];
        for (const variant of variants) {
            if (SPRITE_BY_LOWER_FILE[variant]) return SPRITE_BY_LOWER_FILE[variant];
        }
        // «марина савельева» → marina: совпадение по началу имени файла
        for (const variant of variants) {
            const hit = SPRITE_FILES.find(file =>
                file.length > 2 && variant.startsWith(file.toLowerCase()));
            if (hit) return hit;
        }
        return null;
    }

    // ID текущей главы (для отметки completed_ после конца)
    let activeChapterId = null;

    // 1. ЗАПУСК ДИАЛОГА (Универсальная точка входа)
    function startDialogue(storyData, onEnd, chapterId, fromSceneId) {
        if (!storyData) {
            if (onEnd) onEnd();
            return;
        }

        activeStoryData = storyData;
        activeChapterId = chapterId || null;
        onEndCallback = onEnd;

        // Показываем оверлей новеллы
        if (overlayDialogue) {
            overlayDialogue.classList.remove('hidden');
        }

        // Проверяем тип данных диалога: ветвящийся граф или простой массив
        if (storyData.isGraph) {
            // Режим графа: можно начать не с корня, а с конкретной сцены
            // (story_scenes.js запускает ту, до которой дошёл герой)
            currentSceneId = (fromSceneId && storyData.scenes[fromSceneId])
                ? fromSceneId
                : storyData.startSceneId;
            currentSlideIndex = 0;
            playScene(currentSceneId);
        } else {
            // Линейный режим (старый формат массива)
            currentSceneId = null;
            currentSlideIndex = 0;
            
            // Сбрасываем фоны и спрайты
            if (dialogueBg) dialogueBg.style.backgroundImage = "none";
            if (dialogueSprite) dialogueSprite.classList.remove('active');
            
            showLinearLine();
        }
    }

// 2. ВОСПРОИЗВЕДЕНИЕ СЦЕНЫ ИЗ ГРАФА
    function playScene(sceneId) {
        // Ищем сцену СТРОГО внутри запущенного в данный момент графа
        if (!activeStoryData || !activeStoryData.isGraph || !activeStoryData.scenes || !activeStoryData.scenes[sceneId]) {
            console.error(`novel.js: Сцена ${sceneId} не найдена в текущей главе.`);
            endDialogue();
            return;
        }

        currentSceneId = sceneId;
        currentSlideIndex = 0;

        const scene = activeStoryData.scenes[sceneId];

        // Установка фонового изображения сцены (с заглушкой для ненарисованных)
        setSceneBackground(scene.background);

        showGraphSlide();
    }

    // 3. ОТОБРАЖЕНИЕ СЛАЙДА В СЦЕНЕ ГРАФА
    function showGraphSlide() {
        const scene = activeStoryData.scenes[currentSceneId];
        const slide = scene.slides[currentSlideIndex];

        // Очищаем старые кнопки выбора
        if (dialogueChoicesEl) {
            dialogueChoicesEl.classList.add('hidden');
            dialogueChoicesEl.innerHTML = "";
        }
        if (dialogueHintEl) {
            dialogueHintEl.classList.remove('hidden');
        }

        // Названия глав («Глава 1. Без памяти» и дальше) в окне не показываем:
        // история идёт без заголовков, тексту это только мешало.
        // Плашку оставляем только для финала — это событие, а не нумерация глав.
        if (sceneTitleEl) {
            if (scene.ending) {
                sceneTitleEl.textContent = 'ФИНАЛ: ' + scene.ending;
                sceneTitleEl.classList.remove('hidden');
                sceneTitleEl.classList.add('scene-title-ending');
                // Сюжет: фиксируем факт пройденного финала (без показа игроку)
                if (window.GameState && window.GameState.markStoryEnding) {
                    try { window.GameState.markStoryEnding(scene.ending); } catch (e) { /* ignore */ }
                }
            } else {
                sceneTitleEl.textContent = "";
                sceneTitleEl.classList.add('hidden');
            }
        }

        // Имя говорящего
        if (speakerNameEl) {
            speakerNameEl.textContent = slide.name ? slide.name : "";
        }

        // Управление отображением спрайтов персонажей
        updateCharacterSprite(slide.name);

        currentText = slide.text || "";
        typewriteText(currentText, () => {
            // Если слайды закончились, проверяем наличие развилок
            if (currentSlideIndex === scene.slides.length - 1) {
                showSceneChoices(scene);
            }
        });
    }

    // 4. ОТОБРАЖЕНИЕ РЕПЛИКИ ДЛЯ ЛИНЕЙНОГО СЮЖЕТА
    function showLinearLine() {
        const slide = activeStoryData[currentSlideIndex];
        if (!slide) {
            endDialogue();
            return;
        }

        if (speakerNameEl) {
            speakerNameEl.textContent = slide.name ? slide.name : "";
        }

        // В линейных сюжетах плашки главы нет
        if (sceneTitleEl) {
            sceneTitleEl.textContent = "";
            sceneTitleEl.classList.add('hidden');
        }

        updateCharacterSprite(slide.name);

        currentText = slide.text || "";
        typewriteText(currentText, null);
    }

    // 5. ВЫВОД ТЕКСТА
    // Печатающая машинка убрана: при частых тапах строка застревала на одном
    // символе, а каждая реплика требовала двух нажатий. Текст выводится сразу,
    // тап всегда листает ровно одну реплику.
    function typewriteText(text, callback) {
        if (typingTimeoutId) {
            clearTimeout(typingTimeoutId);
            typingTimeoutId = null;
        }
        isTyping = false;
        if (dialogueTextEl) dialogueTextEl.textContent = text || "";
        if (callback) callback();
    }

    // Мгновенный пропуск вывода букв
    function skipTyping() {
        if (typingTimeoutId) {
            clearTimeout(typingTimeoutId);
        }
        if (dialogueTextEl) dialogueTextEl.textContent = currentText;
        isTyping = false;
        typingTimeoutId = null;

        // Если это граф и слайды закончились — выводим кнопки
        if (activeStoryData.isGraph) {
            const scene = activeStoryData.scenes[currentSceneId];
            if (currentSlideIndex === scene.slides.length - 1) {
                showSceneChoices(scene);
            }
        }
    }

// 6. УПРАВЛЕНИЕ СПРАЙТОМ ПЕРСОНАЖА (ИСПРАВЛЕНО)
    function updateCharacterSprite(speakerName) {
        if (!dialogueSprite) return;

        const spriteFile = resolveSpeakerSprite(speakerName);
        const speakerHasPortrait = !!spriteFile;

        // Плашка имени — только вместе с портретом: без портрета остаётся текст.
        if (speakerNameEl) {
            speakerNameEl.classList.toggle("speaker-no-portrait", !speakerHasPortrait);
        }

        if (spriteFile) {
            const spriteUrl = `images/char_${spriteFile}.webp?v=17`;
            dialogueSprite.src = spriteUrl;
            dialogueSprite.classList.remove('hidden');
            dialogueSprite.classList.add('active');
            // Файла нет или он битый — прячем спрайт, а не показываем «битую» иконку
            const probe = new Image();
            probe.onerror = () => {
                dialogueSprite.classList.remove('active');
                dialogueSprite.classList.add('hidden');
                if (speakerNameEl) speakerNameEl.classList.add('speaker-no-portrait');
            };
            probe.src = spriteUrl;
        } else {
            dialogueSprite.classList.remove('active');
            dialogueSprite.classList.add('hidden');
        }
    }

    // Проверка условий выбора: флаги мира и пороги репутации.
    // choice.need = { flags: ["liza_alive"], anyFlags: ["diary_read","scribe"], rep: { changed: 2 }, anyRep: { people: 3, underground: 3 } }
    function flagList() {
        return window.GameState && window.GameState.getWorldFlags ? window.GameState.getWorldFlags() : {};
    }
    function repValue(faction) {
        const names = { people: 'getReputationPeople', underground: 'getReputationUnderground', changed: 'getReputationChanged' };
        const fn = names[faction];
        return window.GameState && window.GameState[fn] ? window.GameState[fn]() : 0;
    }
    function needMet(need) {
        if (!need) return true;
        const flags = flagList();
        // need.any — список альтернатив: подходит любая из них
        if (need.any && !need.any.some(variant => needMet(variant))) return false;
        if (need.flags && !need.flags.every(f => !!flags[f])) return false;
        if (need.anyFlags && !need.anyFlags.some(f => !!flags[f])) return false;
        // notFlags — условие «этого ещё не было»
        if (need.notFlags && need.notFlags.some(f => !!flags[f])) return false;
        if (need.rep) {
            for (const f in need.rep) if (repValue(f) < need.rep[f]) return false;
        }
        if (need.anyRep) {
            const ok = Object.keys(need.anyRep).some(f => repValue(f) >= need.anyRep[f]);
            if (!ok) return false;
        }
        return true;
    }
    // Человеческое описание того, чего не хватает — если автор не написал своё (lockedHint)
    function needText(need) {
        const parts = [];
        const faction = { people: 'Люди', underground: 'Подполье', changed: 'Изменённые' };
        if (!need) return '';
        if (need.any) parts.push(need.any.map(needText).join(' или '));
        (need.flags || []).concat(need.anyFlags || []).forEach(f => parts.push(FLAG_LABELS[f] || f));
        (need.notFlags || []).forEach(f => parts.push('пока не: ' + (FLAG_LABELS[f] || f)));
        for (const f in (need.rep || {})) parts.push(`${faction[f] || f} ≥ ${need.rep[f]}`);
        if (need.anyRep) {
            const list = Object.keys(need.anyRep).map(f => `${faction[f] || f} ≥ ${need.anyRep[f]}`).join(' или ');
            parts.push(list);
        }
        return parts.join(' · ');
    }
    const FLAG_LABELS = {
        diary_read: 'Прочитан дневник',
        note_kept: 'Сохранена страница из подвала',
        sivy_knows: 'Сивый знает правду',
        debt_mikhalych: 'Долг Михалычу',
        silver_bullets: 'Серебряные пули',
        liza_alive: 'Лиза жива',
        scribe: 'Сивый ведёт записи',
        watched: 'Ты знаешь, что в доме были',
        marks: 'Меловые метки',
        butya_note: 'Записка Бути',
        lis_ally: 'Лис с тобой',
        sivy_alive: 'Сивый жив',
        zina_brew: 'Настойка Зины',
        zina_info: 'Сведения о подвале',
        token_leva: 'Жетон Лёвы'
    };

    // 7. ВЫВОД ВАРИАНТОВ ВЫБОРА НА ЭКРАН
    function showSceneChoices(scene) {
        // Если это терминальный конец (нет выборов)
        if (!scene.choices || scene.choices.length === 0) {
            if (dialogueHintEl) {
                dialogueHintEl.textContent = "История закончена. Нажмите на экран, чтобы вернуться.";
                dialogueHintEl.classList.remove('hidden');
            }
            return;
        }

        if (dialogueHintEl) {
            dialogueHintEl.classList.add('hidden');
        }

        if (dialogueChoicesEl) {
            dialogueChoicesEl.innerHTML = "";
            dialogueChoicesEl.classList.remove('hidden');
            // Новая развилка — выбор снова доступен
            choiceHandled = false;

            scene.choices.forEach(choice => {
                const btn = document.createElement('button');
                btn.className = 'choice-btn';
                const starCost = starCostOf(choice);
                const have = window.GameState && window.GameState.getStars
                    ? window.GameState.getStars() : 0;
                // Текст выбора + строчка-подсказка под ним (что этот выбор значит)
                const textEl = document.createElement('span');
                textEl.className = 'choice-text';
                textEl.textContent = starCost > 0
                    ? (choice.text + '  ·  ⭐ ' + starCost)
                    : choice.text;
                btn.appendChild(textEl);

                if (choice.hint) {
                    const hintEl = document.createElement('span');
                    hintEl.className = 'choice-hint';
                    hintEl.textContent = '💡 ' + choice.hint;
                    btn.appendChild(hintEl);
                }

                if (starCost > 0) {
                    btn.classList.add('premium');
                }

                // Награда предметом: картинка и название прямо в кнопке выбора
                appendRewardRow(btn, choice);

                // Выбор, до которого надо дожить: флаги мира и пороги репутации
                if (choice.need && !needMet(choice.need)) {
                    const req = document.createElement('span');
                    req.className = 'choice-req';
                    req.textContent = '🔒 ' + (choice.lockedHint || ('Нужно: ' + needText(choice.need)));
                    btn.appendChild(req);
                    btn.classList.add('choice-locked');
                    btn.disabled = true;
                    btn.title = 'Пока закрыто. Нужно: ' + (needText(choice.need) || 'другая линия истории') + '.';
                }

                if (starCost > 0 && have < starCost) {
                    btn.classList.add('choice-locked');
                    btn.disabled = true;
                    btn.title = 'Нужно ⭐ ' + starCost + ' (сейчас ' + have + '). Звёзды — только с match-3.';
                }

                btn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    handleChoiceSelection(choice);
                });

                dialogueChoicesEl.appendChild(btn);
            });
        }
    }

    // 8. ОБРАБОТКА ВЫБРАННОГО ВАРИАНТА ОТВЕТА
    /** Только авторская цена выбора. Изменение репутации само по себе бесплатно. */
    function starCostOf(choice) {
        return Math.max(0, (choice.stars ?? choice.starCost ?? 0) | 0);
    }

    /** Какие предметы даёт выбор: choice.items или флаги «в рюкзаке: …». */
    function grantedItems(choice) {
        const out = [];
        (choice.items || []).forEach(it => {
            const name = typeof it === 'string' ? it : (it && (it.name || it.id));
            if (name) out.push(name);
        });
        for (const key in (choice.flags || {})) {
            if (!choice.flags[key]) continue;
            const m = key.match(/^(?:ru:)?в рюкзаке:\s*(.+)$/i);
            if (m && m[1]) out.push(m[1].trim());
        }
        return out;
    }

    /** Подпись под выбором: что игрок получит, с картинками предметов. */
    function appendRewardRow(btn, choice) {
        const granted = grantedItems(choice);
        if (!granted.length) return;
        const row = document.createElement('span');
        row.className = 'choice-reward';
        granted.forEach(name => {
            const icon = window.ItemIcons && window.ItemIcons.image ? window.ItemIcons.image(name, 'reward-icon') : null;
            if (icon) row.appendChild(icon);
            else {
                const emoji = document.createElement('span');
                emoji.className = 'reward-emoji';
                emoji.textContent = window.ItemIcons ? window.ItemIcons.emoji(name) : '📦';
                row.appendChild(emoji);
            }
            const label = document.createElement('span');
            label.className = 'reward-name';
            label.textContent = name;
            row.appendChild(label);
        });
        btn.appendChild(row);
    }

    function handleChoiceSelection(choice) {
        // Один выбор — один раз: быстрый двойной тап не должен начислить
        // репутацию дважды или списать звёзды за выбор два раза.
        if (choiceHandled) return;

        if (choice.need && !needMet(choice.need)) return;

        const starCost = starCostOf(choice);
        if (starCost > 0) {
            if (!window.GameState || !window.GameState.spendStars(starCost)) {
                showToast('Недостаточно ⭐ (нужно ' + starCost + '). Играйте match-3!');
                return;
            }
        }

        // Флаги мира: что Паша знает или сделал — это помнит игра, а не он
        if (choice.flags && window.GameState && window.GameState.setWorldFlag) {
            for (const key in choice.flags) window.GameState.setWorldFlag(key, choice.flags[key]);
        }

        // Предмет из выбора — в инвентарь, чтобы он появился с картинкой в «Находках»
        grantedItems(choice).forEach(name => {
            if (window.GameState && window.GameState.addInventoryItem) {
                window.GameState.addInventoryItem('story:' + name, name);
            }
        });

        choiceHandled = true;
        // Гасим кнопки развилки, чтобы повторный тап ни на что не попадал
        if (dialogueChoicesEl) {
            dialogueChoicesEl.querySelectorAll('.choice-btn').forEach(btn => { btn.disabled = true; });
        }

        // Начисление фракционной репутации
        if (choice.effects && window.GameState) {
            let changesText = [];
            if (starCost > 0) changesText.push('⭐ −' + starCost);
            if (choice.effects.people) {
                window.GameState.addFactionRep('people', choice.effects.people);
                changesText.push(`Люди: ${choice.effects.people > 0 ? '+' : ''}${choice.effects.people} 📈`);
            }
            if (choice.effects.underground) {
                window.GameState.addFactionRep('underground', choice.effects.underground);
                changesText.push(`Подполье: ${choice.effects.underground > 0 ? '+' : ''}${choice.effects.underground} 📈`);
            }
            if (choice.effects.changed) {
                window.GameState.addFactionRep('changed', choice.effects.changed);
                changesText.push(`Измененные: ${choice.effects.changed > 0 ? '+' : ''}${choice.effects.changed} 📈`);
            }
            if (changesText.length > 0) {
                const pretty = changesText.map(line => {
                    if (line.includes('-') && !line.startsWith('⭐')) return line.replace('📈', '📉');
                    return line;
                });
                showToast(pretty.join('\n'));
            }
        } else if (starCost > 0) {
            showToast('⭐ −' + starCost);
        }

        if (choice.nextScene) {
            // Сюжетный режим: если следующая сцена в другой локации —
            // не играем её здесь, а закрываем окно и ждём, пока Паша дойдёт.
            if (window.StoryScenes && window.StoryScenes.handleNextScene &&
                window.StoryScenes.handleNextScene(choice.nextScene, playScene, endDialogue)) {
                return;
            }
            playScene(choice.nextScene);
        } else {
            endDialogue();
        }
    }

    // 9. ПРОДВИЖЕНИЕ СЮЖЕТА ПО КЛИКУ НА ЭКРАН
    function advanceDialogue() {
        if (!activeStoryData) return;

        if (isTyping) {
            skipTyping();
            return;
        }

        if (activeStoryData.isGraph) {
            // Режим графа
            const scene = activeStoryData.scenes[currentSceneId];
            if (currentSlideIndex < scene.slides.length - 1) {
                currentSlideIndex++;
                showGraphSlide();
            } else {
                // Если слайды закончились и выборов нет — это финал
                if (!scene.choices || scene.choices.length === 0) {
                    endDialogue();
                }
            }
        } else {
            // Линейный режим
            if (currentSlideIndex < activeStoryData.length - 1) {
                currentSlideIndex++;
                showLinearLine();
            } else {
                endDialogue();
            }
        }
    }

    // 10. ЗАВЕРШЕНИЕ ДИАЛОГА
    function endDialogue() {
        if (overlayDialogue) {
            overlayDialogue.classList.add('hidden');
        }

        // Отмечаем главу прочитанной только после полного прохождения
        if (activeChapterId && window.GameState) {
            window.GameState.completeTask("completed_" + activeChapterId);
        }

        const cb = onEndCallback;
        const finishedChapter = activeChapterId;
        const finishedScene = currentSceneId;

        // Сбрасываем состояние
        activeStoryData = null;
        currentSceneId = null;
        currentSlideIndex = 0;
        onEndCallback = null;
        activeChapterId = null;

        // Сюжет: сообщаем, какой сценой закончили (финал/выход из диалога)
        if (window.StoryScenes && window.StoryScenes.onDialogueEnd) {
            window.StoryScenes.onDialogueEnd(finishedScene);
        }

        if (cb) cb(finishedChapter);
    }

    function showToast(msg) {
        const toast = document.getElementById('toast');
        if (toast) {
            toast.textContent = msg;
            toast.classList.add('show');
            setTimeout(() => toast.classList.remove('show'), 2000);
        }
    }

    // Тап по всей сцене (не только по текстовому окну) — следующая реплика.
    // Игрок читает «ТАП — ДАЛЬШЕ» и тапает по картинке; раньше это не работало.
    const dialogueOverlay = document.getElementById('overlayDialogue');
    if (dialogueOverlay) {
        dialogueOverlay.addEventListener('click', (e) => {
            const t = e.target;
            // Кнопки (выбор ответа, закрытие) и окно текста обрабатываются отдельно
            if (t && t.closest && t.closest('button, a, input, select, #dialogueBox')) return;
            if (isTyping) { skipTyping(); return; }
            if (activeStoryData && activeStoryData.isGraph) {
                const scene = activeStoryData.scenes[currentSceneId];
                if (currentSlideIndex === scene.slides.length - 1 && scene.choices && scene.choices.length > 0) return;
            }
            advanceDialogue();
        });
    }

    // Вешаем клик на окно диалога для продвижения по сюжету
    if (dialogueBox) {
        dialogueBox.addEventListener('click', (e) => {
            // Печать текста можно скипнуть всегда — иначе игрок ждёт последний
            // слайд перед развилкой вхолостую
            if (isTyping) {
                skipTyping();
                return;
            }
            // Если открыты кнопки развилок — клик мимо них не должен продвигать слайд
            if (activeStoryData && activeStoryData.isGraph) {
                const scene = activeStoryData.scenes[currentSceneId];
                if (currentSlideIndex === scene.slides.length - 1 && scene.choices && scene.choices.length > 0) {
                    return;
                }
            }
            advanceDialogue();
        });
    }

// ================================================
    // МЕНЕДЖЕР ВЫБОРА И СТАРТА ГЛАВ СЮЖЕТА
    // ================================================
    document.addEventListener("DOMContentLoaded", () => {
        const btnOpenStory = document.getElementById('btnOpenStory');
        const btnCloseStory = document.getElementById('btnCloseStory');
        const overlayStory = document.getElementById('overlayStory');
        const storyListContainer = document.getElementById('storyListContainer');

        // Открытие книги сюжетов
        if (btnOpenStory && overlayStory) {
            btnOpenStory.addEventListener('click', () => {
                renderStoryChapters();
                overlayStory.classList.remove('hidden');
            });
        }

        // Закрытие книги сюжетов
        if (btnCloseStory && overlayStory) {
            btnCloseStory.addEventListener('click', () => {
                overlayStory.classList.add('hidden');
            });
        }

        // Отрисовка списка глав
        function renderStoryChapters() {
            if (!storyListContainer) return;
            storyListContainer.innerHTML = "";

            const chapters = [
                { id: "story_prologue", title: "Пролог: Черное Сердце", desc: "Прибытие в крепость к кочегару Митричу.", cost: 0 },
                { id: "story_memory", title: "Без памяти", desc: "Паша, тетрадь и гнездо в подвале. Четыре главы подряд — выборы внутри истории.", cost: 0 },
                { id: "story_chapter1", title: "Глава 1: Пир", desc: "Кровавый Праздник молодежи на площади.", cost: 1 },
                { id: "story_chapter2", title: "Глава 2: Братан", desc: "Спасение Коляна из лап измененных.", cost: 2 }
            ];

            chapters.forEach(chap => {
                const item = document.createElement('div');
                item.className = "task-item";

                const isCompleted = window.GameState && window.GameState.isTaskCompleted("completed_" + chap.id);
                const isUnlocked = chap.cost === 0 || isCompleted ||
                    (window.GameState && window.GameState.isTaskCompleted("unlocked_" + chap.id));

                let btnText;
                if (isCompleted) btnText = "Читать снова";
                else if (isUnlocked || chap.cost === 0) btnText = "Читать";
                else btnText = `Открыть за ⭐ ${chap.cost}`;

                item.innerHTML = `
                    <div class="task-info">
                        <div class="task-title" style="color:var(--sky); font-weight:800; font-size:14px;">${chap.title}${isCompleted ? " ✔" : ""}</div>
                        <div style="font-size:11px; opacity:0.8; margin-top:2px;">${chap.desc}</div>
                    </div>
                    <button class="task-btn" id="btn_start_${chap.id}">${btnText}</button>
                `;

                storyListContainer.appendChild(item);

                const btnStart = item.querySelector(`#btn_start_${chap.id}`);
                if (btnStart) {
                    btnStart.addEventListener('click', () => {
                        if (isUnlocked || chap.cost === 0 || isCompleted) {
                            startChapter(chap.id);
                        } else if (window.GameState && window.GameState.spendStars(chap.cost)) {
                            // Покупка только открывает главу; complete — после прочтения
                            window.GameState.completeTask("unlocked_" + chap.id);
                            startChapter(chap.id);
                        } else {
                            showToast("Недостаточно звёзд ⭐! Добудьте их на Охоте.");
                        }
                    });
                }
            });
        }

        // Запуск конкретного диалога
        function startChapter(chapId) {
            if (overlayStory) overlayStory.classList.add('hidden');
            const dialogData = window.gameDialogs ? window.gameDialogs[chapId] : null;
            if (dialogData && window.NovelEngine) {
                window.NovelEngine.run(dialogData, (finishedId) => {
                    console.log(`Глава ${finishedId || chapId} успешно завершена.`);
                    showToast("Глава пройдена ✔");
                }, chapId);
            } else {
                showToast("Не удалось загрузить диалоги (dialogs.js)");
            }
        }
    });

    // Экспорт run с поддержкой chapterId
    window.NovelEngine = {
        run: startDialogue,
        close: endDialogue,
        // Для проверки соответствия имён и файлов в images/
        spriteFileFor: resolveSpeakerSprite,
        spriteFiles: SPRITE_FILES
    };

    console.log("novel.js: Графовый движок интерактивной новеллы с поддержкой спрайтов запущен!");
})();

