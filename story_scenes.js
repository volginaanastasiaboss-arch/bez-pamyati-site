// ================================================
// story_scenes.js — сюжет, привязанный к локациям
//
// Сценарий «Без памяти» (story_memory.js) — граф из сцен, у каждой есть
// scene.location. Этот модуль:
//   1) знает, какая локация мира соответствует локации сценария;
//   2) помнит, где сюжет ждёт Пашу (GameState worldFlags.story_v2_scene);
//   3) запускает сцену, как только герой доходит до нужного места
//      или подходит к человеку (хотспот типа npc);
//   4) если выбор в диалоге ведёт в другую локацию — закрывает окно,
//      запоминает следующую сцену и подсказывает, куда идти.
//
// Сам диалог показывает novel.js; здесь только триггеры и прогресс.
// ================================================

(function () {
    'use strict';

    const STORY_KEY = 'story_memory';
    const FLAG_SCENE = 'story_v2_scene';

    // Локация сценария → локация мира (world.js)
    const PLACES = {
        room_bedroom: 'bedroom',
        hallway: 'entrance_f2',
        checkpoint: 'fortress_kpp',
        checkpoint_night: 'fortress_kpp',
        wastelands_day: 'city_street',
        wastelands_night: 'city_street',
        hallway_flat: 'five_storey',
        yard: 'third_yard',
        yard_night: 'third_yard',
        basement_stairs: 'basement_stairs',
        basement_nest: 'basement_nest',
        kaleniy_yard: 'kaleniy_yard',
        kaleniy_porch: 'kaleniy_yard',
        exchange_room: 'exchange_room',
        mihalych_garage: 'mihalych_garage',
        garage_day: 'mihalych_garage',
        sivy_flat: 'sivy_flat',
        flat_blood: 'flat_blood'
    };

    // Зина живёт этажом ниже: её сцены в сценарии помечены общей «площадкой»,
    // но происходят на первом этаже — иначе герой будет искать её не там.
    const NPC_LOWER_FLOOR = { 'Зина': 'entrance_f1' };

    let activeSceneId = null;

    // Гейты: сцена не начнётся, пока игрок не разберётся с вещами в комнате.
    const GATES = {
        bedroom_items: {
            flag: 'gate_bedroom_items_done',
            items: ['collectible_flashlight', 'search_bed_drawer', 'search_bed_under'],
            hint: 'Осмотрись: фонарик, пистолет в тумбочке и фотография под кроватью.'
        }
    };

    function gateOf(sceneId) {
        const s = story();
        const scene = (s && s.scenes) ? s.scenes[sceneId] : null;
        return (scene && scene.gate) ? (GATES[scene.gate] || null) : null;
    }

    function itemTaken(itemId) {
        const GS = window.GameState;
        if (!GS) return false;
        if (GS.isSpotSearched && GS.isSpotSearched(itemId)) return true;
        if (GS.isCollectibleCollected && GS.isCollectibleCollected(itemId)) return true;
        if (GS.getInventory && GS.getInventory().some(function (it) { return it && it.id === itemId; })) return true;
        return false;
    }

    function gateLeft(gate) {
        if (!gate || !gate.items) return [];
        return gate.items.filter(function (id) { return !itemTaken(id); });
    }

    function gateDone(gate) {
        if (!gate) return true;
        const flags = (window.GameState && window.GameState.getWorldFlags) ? (window.GameState.getWorldFlags() || {}) : {};
        if (flags[gate.flag]) return true;
        if (gateLeft(gate).length) return false;
        if (window.GameState && window.GameState.setWorldFlag) window.GameState.setWorldFlag(gate.flag, true);
        return true;
    }

    // ------------------------------------------------------------------
    // СЛУЖЕБНОЕ
    // ------------------------------------------------------------------
    function story() {
        return (window.gameDialogs && window.gameDialogs[STORY_KEY]) || null;
    }

    function startSceneId() {
        const s = story();
        return s ? s.startSceneId : null;
    }

    function currentRoom() {
        return window.GameState ? window.GameState.getActiveRoom() : null;
    }

    function isDialogueOpen() {
        const overlay = document.getElementById('overlayDialogue');
        return !!overlay && !overlay.classList.contains('hidden');
    }

    /** Сцены запускаются только когда игрок реально в локации, а не в меню/карте/матче */
    function isHideoutVisible() {
        const screen = document.getElementById('screenHideout');
        return !!screen && !screen.classList.contains('hidden');
    }

    function toast(msg) {
        const el = document.getElementById('toast');
        if (!el) return;
        el.textContent = msg;
        el.classList.add('show');
        setTimeout(() => el.classList.remove('show'), 2400);
    }

    /** Сцена, которую сюжет ждёт следующей. null — история закончена. */
    function pendingScene() {
        if (!window.GameState) return startSceneId();
        const flags = window.GameState.getWorldFlags() || {};
        if (Object.prototype.hasOwnProperty.call(flags, FLAG_SCENE)) return flags[FLAG_SCENE];
        return startSceneId();
    }

    function setPending(sceneId) {
        if (window.GameState && window.GameState.setWorldFlag) {
            window.GameState.setWorldFlag(FLAG_SCENE, sceneId);
        }
        // Куда сюжет зовёт — то место открываем и подписываем на карте,
        // иначе герой не найдёт пин среди «Неизвестно».
        if (sceneId && window.GameState && window.GameState.unlockLocation) {
            const place = scenePlace(sceneId);
            if (place) window.GameState.unlockLocation(place);
        }
    }

    /** Где по миру происходит сцена */
    function scenePlace(sceneId) {
        const s = story();
        if (!s || !s.scenes || !s.scenes[sceneId]) return null;
        const scene = s.scenes[sceneId];

        // Человек, который находится не там, где остальные сцены этой локации
        const speakers = (scene.slides || []).map(sl => sl.name).filter(Boolean);
        for (let i = 0; i < speakers.length; i++) {
            if (NPC_LOWER_FLOOR[speakers[i]]) return NPC_LOWER_FLOOR[speakers[i]];
        }

        // Расширение (story_expansion.js) сразу хранит id локации мира,
        // поэтому известное место пропускаем как есть.
        const mapped = PLACES[scene.location];
        if (mapped) return mapped;
        if (window.WorldDB && window.WorldDB.getLocation && window.WorldDB.getLocation(scene.location)) {
            return scene.location;
        }
        return null;
    }

    function placeTitle(placeId) {
        const loc = window.WorldDB && window.WorldDB.getLocation(placeId);
        return loc ? loc.title : placeId;
    }

    // ------------------------------------------------------------------
    function nextStoryStep(place) {
        const here = currentRoom();
        const game = window.GameState;
        const world = window.WorldDB;
        if (world.getLocation(here)?.zone === 'apartment' && world.getLocation(place)?.zone !== 'apartment'
                && !game.getWorldFlags().doorUnlocked && !game.hasItem('apartment_keys')) {
            if (here === 'bathroom') return { id: 'search_bat_hook', label: 'Ключи на крючке' };
            place = 'bathroom';
        }
        const passage = world.nextPassage(here, place);
        return passage && { id: passage.id, label: window.MetaEngine.passageLabel(passage) };
    }

    // УКАЗАТЕЛЬ: куда идти, если история ждёт в другой локации
    // ------------------------------------------------------------------
    function updateChip() {
        const chip = document.getElementById('storyGoalChip');
        if (!chip) return;

        const id = pendingScene();
        const here = currentRoom();
        if (!id || isDialogueOpen()) {
            chip.classList.add('hidden');
            chip.textContent = '';
            return;
        }

        const place = scenePlace(id);
        if (!place) {
            chip.classList.add('hidden');
            chip.textContent = '';
            return;
        }

        const gate = gateOf(id);
        if (place === here && gate && !gateDone(gate)) {
            const total = (gate.items || []).length;
            const left = gateLeft(gate).length;
            chip.textContent = '📖 Собери вещи ' + (total - left) + '/' + total;
            chip.dataset.mode = 'wait';
            chip.title = gate.hint;
            chip.classList.remove('hidden');
            return;
        }

        // Сцена уже здесь, но окно закрыто крестиком — даём вернуться в неё
        if (place === here) {
            chip.textContent = '📖 Продолжить';
            chip.dataset.mode = 'resume';
            chip.title = 'Продолжить сцену на этом месте.';
            chip.classList.remove('hidden');
            return;
        }

        const step = nextStoryStep(place);
        chip.textContent = step ? '📖 ' + step.label : '📖 ' + placeTitle(place);
        chip.dataset.mode = step ? 'passage' : 'map';
        chip.title = step ? 'Показать, куда идти дальше' : 'Показать на карте';
        chip.classList.remove('hidden');
    }

    // ------------------------------------------------------------------
    // ЗАПУСК СЦЕНЫ
    // ------------------------------------------------------------------
    function startScene(sceneId) {
        const s = story();
        if (!s || !s.scenes || !s.scenes[sceneId]) return false;
        if (!window.NovelEngine || isDialogueOpen() || document.querySelector('#overlayCutscene:not(.hidden)')) return false;

        const gate = gateOf(sceneId);
        if (gate && !gateDone(gate)) {
            setPending(sceneId);
            updateChip();
            return false;
        }

        activeSceneId = sceneId;
        setPending(sceneId);
        updateChip();
        window.NovelEngine.run(s, null, STORY_KEY, sceneId);
        // Окно уже открыто — прячем указатель под ним
        updateChip();
        return true;
    }

    /**
     * Пришли в локацию: если сюжет ждёт именно здесь — сцена стартует сама.
     * Повторный вход тоже запускает (сцена не сгорает).
     */
    function onEnter(roomId) {
        if (!isHideoutVisible()) return;
        if (isDialogueOpen()) return;

        const here = roomId || currentRoom();
        const id = pendingScene();
        if (!id) {
            updateChip();
            return;
        }
        if (scenePlace(id) === here) {
            startScene(id);
        } else {
            updateChip();
        }
    }

    /**
     * Тап по человеку: продолжаем сюжет, если он ждёт именно тут.
     * Иначе — короткая отговорка, чтобы хотспот не выглядел сломанным.
     */
    function talk(npcKey, label) {
        if (isDialogueOpen()) return;

        const id = pendingScene();
        if (!id) {
            toast('Больше он ничего не скажет.');
            return;
        }
        if (scenePlace(id) === currentRoom()) {
            startScene(id);
            return;
        }
        toast((label || 'Он') + ' молчит. Сейчас разговор не к месту.');
    }

    /**
     * Хук novel.js: выбор ведёт в другую сцену.
     * Возвращает true, если переход обработан здесь.
     * В той же локации — играем дальше; в другой — закрываем окно и ждём.
     */
    function handleNextScene(nextId, playScene, endDialogue) {
        const s = story();
        if (!s || !s.scenes || !s.scenes[nextId]) return false;

        const gate = gateOf(nextId);
        if (gate && !gateDone(gate)) {
            setPending(nextId);
            endDialogue();
            setTimeout(() => {
                toast(gate.hint);
                updateChip();
            }, 260);
            return true;
        }

        const place = scenePlace(nextId);
        if (!place || place === currentRoom()) {
            setPending(nextId);
            playScene(nextId);
            return true;
        }

        setPending(nextId);
        endDialogue();
        setTimeout(() => {
            toast('📖 Дальше: ' + placeTitle(place));
            updateChip();
        }, 260);
        return true;
    }

    /** Хук novel.js: окно закрылось (финал, крестик или переход в другую локацию) */
    function onDialogueEnd(finishedSceneId) {
        const s = story();
        const finished = (s && s.scenes) ? s.scenes[finishedSceneId] : null;

        if (finished && finished.ending) {
            setPending(null);
            toast(finished.ending);
        }
        activeSceneId = null;
        updateChip();
    }

    // ------------------------------------------------------------------
    // UI: указатель и крестик в окне диалога
    // ------------------------------------------------------------------
    document.addEventListener('DOMContentLoaded', () => {
        const chip = document.getElementById('storyGoalChip');
        if (chip) {
            chip.addEventListener('click', () => {
                if (chip.dataset.mode === 'wait') {
                    const gate = gateOf(pendingScene());
                    const next = gateLeft(gate)[0];
                    if (next) window.MetaEngine?.revealHotspot(next);
                    toast(gate ? gate.hint : 'Сначала разберись с вещами.');
                    return;
                }
                if (chip.dataset.mode === 'resume') {
                    onEnter(currentRoom());
                    return;
                }
                const place = scenePlace(pendingScene());
                if (chip.dataset.mode === 'passage') {
                    const step = nextStoryStep(place);
                    if (step && window.MetaEngine?.revealHotspot(step.id)) return;
                }
                if (window.showScreen) window.showScreen('screenMap');
            });
        }

        const closeBtn = document.getElementById('dialogueClose');
        if (closeBtn) {
            closeBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                if (window.NovelEngine && window.NovelEngine.close) window.NovelEngine.close();
            });
        }

        updateChip();
    });

    /**
     * Игрок разобрался с вещью: если история ждёт именно этих предметов,
     * сцена продолжается сама, без дополнительных тапов.
     */
    function onItemCollected(spotId) {
        const id = pendingScene();
        if (!id) return;
        const gate = gateOf(id);
        if (!gate) { updateChip(); return; }
        if (!gateDone(gate)) { updateChip(); return; }
        updateChip();
        if (isDialogueOpen()) return;
        if (scenePlace(id) !== currentRoom()) return;
        setTimeout(function () {
            if (!isDialogueOpen() && isHideoutVisible() && pendingScene() === id && scenePlace(id) === currentRoom()) startScene(id);
        }, 100);
    }

    window.StoryScenes = {
        onEnter: onEnter,
        onItemCollected: onItemCollected,
        talk: talk,
        handleNextScene: handleNextScene,
        onDialogueEnd: onDialogueEnd,
        pendingScene: pendingScene,
        scenePlace: scenePlace,
        updateChip: updateChip
    };

    console.log('story_scenes.js: сюжет привязан к локациям');
})();
