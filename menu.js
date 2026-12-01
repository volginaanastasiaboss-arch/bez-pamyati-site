// ================================================
// menu.js — главное меню игры
//
// Экран открывается первым при загрузке: афиша игры, сводка прогресса,
// кнопка «Играть» и настройки. HUD и локация под меню скрыты.
// ================================================

(function () {
    'use strict';

    const SAVE_KEY = 'poacher_game_save';
    const SFX_KEY = 'poacher_sfx_muted';
    // Обучение показывается один раз — пока игрок не прошёл его или не сбросил прогресс
    const INTRO_KEY = 'poacher_intro_done';
    // Метка «обучение начато, но не закончено»: перезагрузка посреди него не должна его съесть
    const INTRO_PENDING = 'poacher_intro_pending';
    // Настройка: показывать ли обучающие карточки перед первой главой
    const TUTORIAL_KEY = 'poacher_tutorials_enabled';

    // state.js при загрузке сразу создаёт файл сохранения, поэтому
    // признак «сейв уже был» снят инлайн-скриптом в <head> до state.js.
    const hadSave = (typeof window.__poacherHadSave === 'boolean')
        ? window.__poacherHadSave
        : !!localStorage.getItem(SAVE_KEY);
    // После «Сбросить прогресс» показываем «Играть», а не «Продолжить»
    const justReset = sessionStorage.getItem('poacher_just_reset') === '1';
    if (justReset) sessionStorage.removeItem('poacher_just_reset');

    let resetArmed = false;
    let resetTimer = null;

    /** Новая игра: сохранения не было или прогресс только что сбросили */
    function freshGame() {
        return !hadSave || justReset;
    }

    function introSeen() {
        try { return localStorage.getItem(INTRO_KEY) === '1'; } catch (e) { return false; }
    }

    /** Обучать ли этого игрока: новый сейв или недосмотренное обучение */
    function introPending() {
        if (introSeen()) return false;
        if (freshGame()) return true;
        try { return localStorage.getItem(INTRO_PENDING) === '1'; } catch (e) { return false; }
    }

    function $(id) { return document.getElementById(id); }

    function toast(msg) {
        const el = $('toast');
        if (!el) return;
        el.textContent = msg;
        el.classList.add('show');
        setTimeout(() => el.classList.remove('show'), 2200);
    }

    function money(n) {
        return (n | 0).toLocaleString('ru-RU') + ' г';
    }

    function locTitle(id) {
        const loc = window.WorldDB && window.WorldDB.getLocation ? window.WorldDB.getLocation(id) : null;
        return loc ? loc.title.replace(/^[^A-Za-zА-Яа-яЁё0-9]+/, '') : 'Квартира';
    }

    // ------------------------------------------------------------------
    // СВОДКА ПРОГРЕССА
    // ------------------------------------------------------------------
    function refreshMenu() {
        if (!window.GameState) return;

        const lvl = window.GameState.getCurrentLevel();
        const stars = window.GameState.getStars();
        const lives = window.GameState.getLives();
        const maxLives = window.GameState.getMaxLives ? window.GameState.getMaxLives() : 5;
        const silver = window.GameState.getSilver
            ? window.GameState.getSilver()
            : window.GameState.getCash();

        const set = (id, text) => { const el = $(id); if (el) el.textContent = text; };
        set('menuStatLevel', 'Ур. ' + lvl);
        set('menuStatStars', String(stars));
        set('menuStatLives', lives + '/' + maxLives);
        set('menuStatCash', money(silver));

        const fresh = introPending();
        set('menuPlayLabel', fresh ? 'Играть' : 'Продолжить');

        // Новая игра начинается не в гостиной, а со сцены пробуждения в спальне
        const room = window.GameState.getActiveRoom ? window.GameState.getActiveRoom() : 'living_room';
        set('menuPlaySub', fresh
            ? 'Спальня · начало истории'
            : (locTitle(room) + ' · уровень ' + lvl));
    }

    // ------------------------------------------------------------------
    // ВХОД В ИГРУ
    // ------------------------------------------------------------------
    function openHideout() {
        if (window.showScreen) {
            window.showScreen('screenHideout');
        } else {
            document.querySelectorAll('.game-screen').forEach(s => s.classList.add('hidden'));
            const h = $('screenHideout');
            if (h) h.classList.remove('hidden');
            document.body.classList.remove('in-menu');
        }
    }

    /**
     * Первая глава: Паша просыпается в спальне.
     * Спальню открываем напрямую, без travelTo и его тоста о переходе:
     * игрок всё равно сразу оказывается в окне истории.
     */
    function startOpening() {
        try {
            localStorage.setItem(INTRO_KEY, '1');
            localStorage.removeItem(INTRO_PENDING);
        } catch (e) { /* ignore */ }

        openHideout();

        if (window.GameState) {
            if (window.GameState.unlockLocation) window.GameState.unlockLocation('bedroom');
            window.GameState.setActiveRoom('bedroom');
        }
        if (window.MetaEngine && window.MetaEngine.renderRoom) {
            window.MetaEngine.renderRoom();
        }
        // Сцена M1_WAKE ждёт в спальне — запускается с репликами и первым выбором
        if (window.StoryScenes) window.StoryScenes.onEnter('bedroom');
    }

    function enterGame() {
        // Новый игрок сначала проходит короткое обучение, а не попадает молча в пустую комнату
        if (introPending()) {
            // Обучение выключено в настройках — сразу в историю, без карточек
            if (!tutorialsEnabled()) {
                startOpening();
                return;
            }
            if (window.IntroTutorial) {
                try { localStorage.setItem(INTRO_PENDING, '1'); } catch (e) { /* ignore */ }
                window.IntroTutorial.run(startOpening);
                return;
            }
        }

        openHideout();

        // Сюжет мог ждать в текущей локации, пока висело меню
        if (window.StoryScenes && window.GameState) {
            window.StoryScenes.onEnter(window.GameState.getActiveRoom());
        }
    }

    // ------------------------------------------------------------------
    // ОБУЧЕНИЕ: настройка «показывать подсказки»
    // ------------------------------------------------------------------
    function tutorialsEnabled() {
        try { return localStorage.getItem(TUTORIAL_KEY) !== '0'; } catch (e) { return true; }
    }

    function applyTutorialToggle() {
        const btn = $('btnToggleTutorials');
        if (!btn) return;
        const on = tutorialsEnabled();
        btn.textContent = on ? 'Вкл' : 'Выкл';
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    }

    function toggleTutorials() {
        try { localStorage.setItem(TUTORIAL_KEY, tutorialsEnabled() ? '0' : '1'); } catch (e) { /* ignore */ }
        applyTutorialToggle();
        toast(tutorialsEnabled() ? '🎓 Подсказки включены' : '🎓 Подсказки выключены');
    }

    // ------------------------------------------------------------------
    // ЗВУК
    // ------------------------------------------------------------------
    function sfxMuted() {
        return localStorage.getItem(SFX_KEY) === '1';
    }

    function applySfx() {
        window.SFX_MUTED = sfxMuted();
        const btn = $('btnToggleSfx');
        if (!btn) return;
        const on = !window.SFX_MUTED;
        btn.textContent = on ? 'Вкл' : 'Выкл';
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    }

    function toggleSfx() {
        localStorage.setItem(SFX_KEY, sfxMuted() ? '0' : '1');
        applySfx();
        toast(window.SFX_MUTED ? '🔇 Звук выключен' : '🔊 Звук включён');
    }

    // ------------------------------------------------------------------
    // ПОЛНЫЙ ЭКРАН
    // ------------------------------------------------------------------
    function isFullscreen() {
        return !!(document.fullscreenElement || document.webkitFullscreenElement);
    }

    function applyFullscreen() {
        const btn = $('btnToggleFullscreen');
        if (!btn) return;
        const on = isFullscreen();
        btn.textContent = on ? 'Вкл' : 'Выкл';
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    }

    function toggleFullscreen() {
        const done = () => applyFullscreen();

        try {
            if (isFullscreen()) {
                const exit = document.exitFullscreen || document.webkitExitFullscreen;
                if (exit) {
                    const p = exit.call(document);
                    if (p && p.catch) p.catch(() => {}).then(done);
                    else done();
                }
                return;
            }

            const el = document.documentElement;
            const req = el.requestFullscreen || el.webkitRequestFullscreen;
            if (req) {
                const p = req.call(el);
                if (p && p.catch) p.catch(() => toast('Полный экран недоступен')).then(done);
                else done();
            } else if (window.Telegram && window.Telegram.WebApp) {
                window.Telegram.WebApp.expand();
                toast('Развёрнуто на весь экран');
            } else {
                toast('Полный экран недоступен');
            }
        } catch (e) {
            toast('Полный экран недоступен');
        }
    }

    // ------------------------------------------------------------------
    // СБРОС ПРОГРЕССА (двойное подтверждение)
    // ------------------------------------------------------------------
    function disarmReset() {
        resetArmed = false;
        if (resetTimer) { clearTimeout(resetTimer); resetTimer = null; }
        const btn = $('btnResetProgress');
        if (btn) {
            btn.classList.remove('armed');
            btn.textContent = 'Сбросить';
        }
    }

    function onResetClick() {
        const btn = $('btnResetProgress');
        if (!btn) return;

        // Явное подтверждение: «Точно?» с таймером читалось как диалог,
        // и одиночное нажатие выглядело сломанным.
        const ok = window.confirm
            ? window.confirm('Сбросить весь прогресс?\nУровни, серебро, сюжет и открытые концовки начнутся заново.')
            : true;
        if (!ok) return;
        resetArmed = true;

        if (!resetArmed) {
            resetArmed = true;
            btn.classList.add('armed');
            btn.textContent = 'Точно?';
            resetTimer = setTimeout(disarmReset, 3200);
            return;
        }

        disarmReset();
        // Новый игрок должен получить обучение, даже если раньше его выключили.
        try { localStorage.setItem(TUTORIAL_KEY, '1'); } catch (e) { /* ignore */ }
        try {
            sessionStorage.setItem('poacher_just_reset', '1');
            try {
                localStorage.removeItem(INTRO_KEY);
                localStorage.removeItem(INTRO_PENDING);
            } catch (e) { /* ignore */ }
            if (window.GameState && window.GameState.resetAll) window.GameState.resetAll();
            // Сюжет стартует заново: убираем указатель, флаги сброшены resetAll
            if (window.StoryScenes && window.StoryScenes.updateChip) window.StoryScenes.updateChip();
        } catch (e) { /* ignore */ }
        // В Telegram стираем и облачную копию: иначе после перезагрузки
        // синхронизация вернёт «сброшенный» прогресс обратно.
        if (window.TGSave && window.TGSave.forget) {
            let reloaded = false;
            const go = () => { if (reloaded) return; reloaded = true; location.reload(); };
            window.TGSave.forget(go);
            setTimeout(go, 900);
        } else {
            location.reload();
        }
    }

    // ------------------------------------------------------------------
    // ОКНО НАСТРОЕК
    // ------------------------------------------------------------------
    function openSettings() {
        const ov = $('overlaySettings');
        if (!ov) return;
        applySfx();
        applyFullscreen();
        applyTutorialToggle();
        disarmReset();
        ov.classList.remove('hidden');
    }

    function closeSettings() {
        const ov = $('overlaySettings');
        if (ov) ov.classList.add('hidden');
        disarmReset();
    }

    /** «Как играть»: повтор обучения, без перехода к первой сцене */
    function replayTutorial() {
        closeSettings();
        if (!window.IntroTutorial) {
            toast('Обучение недоступно');
            return;
        }
        window.IntroTutorial.run(null, { finalLabel: 'Понятно' });
    }

    // ------------------------------------------------------------------
    // ИНИЦИАЛИЗАЦИЯ
    // ------------------------------------------------------------------
    document.addEventListener('DOMContentLoaded', () => {
        refreshMenu();
        applySfx();
        applyTutorialToggle();

        const play = $('btnMenuPlay');
        if (play) play.addEventListener('click', enterGame);

        const btnSettings = $('btnMenuSettings');
        if (btnSettings) btnSettings.addEventListener('click', openSettings);

        const btnClose = $('btnCloseSettings');
        if (btnClose) btnClose.addEventListener('click', closeSettings);

        const ov = $('overlaySettings');
        if (ov) {
            ov.addEventListener('click', (e) => {
                if (e.target === ov) closeSettings();
            });
        }

        const btnSfx = $('btnToggleSfx');
        if (btnSfx) btnSfx.addEventListener('click', toggleSfx);

        const btnFs = $('btnToggleFullscreen');
        if (btnFs) btnFs.addEventListener('click', toggleFullscreen);

        const btnReset = $('btnResetProgress');
        if (btnReset) btnReset.addEventListener('click', onResetClick);

        const btnHowTo = $('btnHowToPlay');
        if (btnHowTo) btnHowTo.addEventListener('click', replayTutorial);

        const btnTutorials = $('btnToggleTutorials');
        if (btnTutorials) btnTutorials.addEventListener('click', toggleTutorials);

        document.addEventListener('fullscreenchange', applyFullscreen);
        document.addEventListener('webkitfullscreenchange', applyFullscreen);

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') closeSettings();
        });
    });

    window.MenuScreen = {
        refresh: refreshMenu,
        enterGame: enterGame,
        openSettings: openSettings
    };

    console.log('menu.js: главное меню готово');
})();
