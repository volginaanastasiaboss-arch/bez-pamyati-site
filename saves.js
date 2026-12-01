// ================================================
// saves.js — экран «Сохранения»
//
// Автослот (poacher_game_save) + три ручных слота. Слот хранит снимок
// состояния и метку времени; загрузка подменяет автосейв и перезапускает игру.
// Перезапись занятого слота и удаление спрашивают подтверждение в самой панели.
// Оформление — в ui_skin.css (.saves-card и ниже), разметка — в index.html.
// ================================================
(function () {
    const AUTOSAVE_KEY = 'poacher_game_save';
    const SLOT_COUNT = 3;
    const slotKey = (i) => 'poacher_save_slot_' + i;

    let mode = 'load';            // 'load' | 'save'
    let selectedId = 'auto';      // 'auto' | 1..3
    let pending = null;           // { type: 'overwrite' | 'delete', id }
    let overlay = null;

    function $(id) { return document.getElementById(id); }

    function readSlot(key) {
        let raw = null;
        try { raw = localStorage.getItem(key); } catch (e) { return null; }
        if (!raw) return null;
        try {
            const parsed = JSON.parse(raw);
            const state = parsed && parsed.state ? parsed.state : parsed;
            const savedAt = parsed && parsed.savedAt ? parsed.savedAt : null;
            if (!state || typeof state !== 'object') return null;
            return { state, savedAt };
        } catch (e) {
            return null;
        }
    }

    function roomInfo(state) {
        const roomId = (state && state.activeRoom) || 'living_room';
        let title = 'Квартира';
        let bg = 'bg_hallway.webp';
        try {
            const loc = window.WorldDB && window.WorldDB.getLocation
                ? window.WorldDB.getLocation(roomId)
                : null;
            if (loc) {
                title = loc.title || title;
                if (loc.background) bg = loc.background;
            }
        } catch (e) { /* локация могла исчезнуть — оставляем квартиру */ }
        return { title, bg };
    }

    function timeLabel(ms) {
        if (!ms) return '';
        const d = new Date(ms);
        const now = new Date();
        const pad = (n) => String(n).padStart(2, '0');
        const hm = pad(d.getHours()) + ':' + pad(d.getMinutes());
        const dayKey = (x) => x.getFullYear() + '-' + x.getMonth() + '-' + x.getDate();
        if (dayKey(d) === dayKey(now)) return 'сегодня, ' + hm;
        const y = new Date(now.getTime() - 86400000);
        if (dayKey(d) === dayKey(y)) return 'вчера, ' + hm;
        return pad(d.getDate()) + '.' + pad(d.getMonth() + 1) + ', ' + hm;
    }

    function slotDefs() {
        const list = [{ id: 'auto', key: AUTOSAVE_KEY, title: 'Автосохранение', auto: true }];
        for (let i = 1; i <= SLOT_COUNT; i++) {
            list.push({ id: i, key: slotKey(i), title: 'Слот ' + String(i).padStart(2, '0'), auto: false });
        }
        return list;
    }

    function esc(text) {
        return String(text == null ? '' : text)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function slotHtml(def) {
        const save = readSlot(def.key);
        const state = save && save.state;
        const room = state ? roomInfo(state) : null;
        const lvl = state ? (state.currentLevel | 0) : 0;
        const lives = state ? (state.lives | 0) : 0;
        const maxLives = state && state.goldenTicket ? 8 : 5;
        const selected = String(selectedId) === String(def.id);
        const cls = ['save-slot'];
        if (!state) cls.push('is-empty');
        if (selected) cls.push('is-selected');
        const locked = mode === 'save' && def.auto;

        const thumb = state
            ? '<span class="save-thumb" style="background-image:url(\'images/thumbs/' +
                esc(String(room.bg).replace(/\.(webp|png|jpe?g)$/i, '')) + '.webp?v=1\')"></span>'
            : '<span class="save-thumb save-thumb--empty"></span>';

        const body = state
            ? '<span class="save-title">' + esc(def.title) + '</span>' +
              '<span class="save-sub">Уровень ' + lvl + ' · жизни ' + lives + '/' + maxLives + '</span>' +
              '<span class="save-place">' + esc(room.title) + '</span>'
            : '<span class="save-title">Пустой слот</span>' +
              '<span class="save-sub">' + (def.auto ? 'Обновляется автоматически' : 'Сохранить здесь') + '</span>';

        // Удалять можно только ручные заполненные слоты — автослот живёт сам
        const trash = state && !def.auto
            ? '<span class="save-delete" role="button" tabindex="0" data-del="' + esc(def.id) + '" title="Удалить слот" aria-label="Удалить слот ' + esc(def.id) + '"></span>'
            : '';

        return '<div class="' + cls.join(' ') + '" role="button" tabindex="0" data-slot="' + esc(def.id) + '"' +
            (locked ? ' data-locked="1"' : '') + '>' +
            thumb +
            '<span class="save-main">' + body + '</span>' +
            (state && save.savedAt ? '<span class="save-time">' + esc(timeLabel(save.savedAt)) + '</span>' : '') +
            trash +
            '</div>';
    }

    function renderConfirm() {
        const box = $('savesConfirm');
        if (!box) return;
        overlay.classList.toggle('confirm-open', !!pending);
        if (!pending) {
            box.classList.add('hidden');
            return;
        }
        const def = slotDefs().find((d) => String(d.id) === String(pending.id));
        const title = def ? def.title : 'слот';
        const text = pending.type === 'delete'
            ? 'Удалить «' + title + '»? Запись не восстановить.'
            : 'Перезаписать «' + title + '»? Текущая запись заменится.';
        const textEl = $('savesConfirmText');
        if (textEl) textEl.textContent = text;
        const yes = $('btnSavesConfirmYes');
        if (yes) yes.textContent = pending.type === 'delete' ? 'Удалить' : 'Перезаписать';
        box.classList.remove('hidden');
    }

    function render() {
        if (!overlay) return;
        const list = $('savesList');
        if (!list) return;
        list.innerHTML = slotDefs().map(slotHtml).join('');

        overlay.querySelectorAll('.saves-mode').forEach((btn) => {
            btn.classList.toggle('is-active', btn.getAttribute('data-mode') === mode);
        });

        renderConfirm();

        const action = $('btnSavesAction');
        if (!action) return;
        const defs = slotDefs();
        const def = defs.find((d) => String(d.id) === String(selectedId)) || defs[0];
        const save = readSlot(def.key);
        if (mode === 'load') {
            action.textContent = 'Загрузить';
            action.disabled = !save;
        } else if (def.auto) {
            action.textContent = 'Автослот';
            action.disabled = true;
        } else {
            action.textContent = save ? 'Перезаписать' : 'Сохранить';
            action.disabled = false;
        }
    }

    function currentSnapshot() {
        if (!window.GameState || !window.GameState.save) return null;
        try { window.GameState.save(); } catch (e) { /* ignore */ }
        try {
            const raw = localStorage.getItem(AUTOSAVE_KEY);
            return raw ? JSON.parse(raw) : null;
        } catch (e) {
            return null;
        }
    }

    function doSave(force) {
        const def = slotDefs().find((d) => String(d.id) === String(selectedId));
        if (!def || def.auto) return;

        // Занятый слот перезаписываем только после подтверждения
        if (!force && readSlot(def.key)) {
            pending = { type: 'overwrite', id: def.id };
            render();
            return;
        }

        const snapshot = currentSnapshot();
        if (!snapshot) {
            toast('Не удалось сохранить');
            return;
        }
        try {
            localStorage.setItem(def.key, JSON.stringify({ savedAt: Date.now(), state: snapshot }));
        } catch (e) {
            toast('Не удалось сохранить');
            return;
        }
        pending = null;
        toast(def.title + ': сохранено');
        render();
    }

    function doDelete(id) {
        const def = slotDefs().find((d) => String(d.id) === String(id));
        if (!def || def.auto) return;
        try {
            localStorage.removeItem(def.key);
        } catch (e) {
            toast('Не удалось удалить');
            return;
        }
        pending = null;
        toast(def.title + ': удалён');
        render();
    }

    function doLoad() {
        const def = slotDefs().find((d) => String(d.id) === String(selectedId));
        if (!def) return;
        const save = readSlot(def.key);
        if (!save) return;
        try {
            localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(save.state));
        } catch (e) {
            toast('Не удалось загрузить');
            return;
        }
        if (overlay) overlay.classList.add('hidden');
        window.location.reload();
    }

    function toast(text) {
        if (window.StoryMods && window.StoryMods.toast) {
            try { window.StoryMods.toast(text); return; } catch (e) { /* fallback */ }
        }
        const t = $('toast');
        if (!t) return;
        t.textContent = text;
        t.classList.add('show');
        setTimeout(() => t.classList.remove('show'), 1800);
    }

    function setMode(next) {
        mode = next === 'save' ? 'save' : 'load';
        pending = null;
        if (mode === 'save' && selectedId === 'auto') {
            const free = slotDefs().find((d) => !d.auto && !readSlot(d.key));
            if (free) selectedId = free.id;
        }
        render();
    }

    function open(nextMode) {
        if (!overlay) overlay = $('overlaySaves');
        if (!overlay) return;
        mode = nextMode === 'save' ? 'save' : 'load';
        selectedId = 'auto';
        pending = null;

        // Автослот всегда есть: если он пустой, выбираем первый занятый слот
        if (mode === 'load' && !readSlot(AUTOSAVE_KEY)) {
            const first = slotDefs().find((d) => readSlot(d.key));
            selectedId = first ? first.id : 'auto';
        }

        overlay.classList.remove('hidden');
        render();
    }

    function close() {
        if (!overlay) overlay = $('overlaySaves');
        if (!overlay) return;
        pending = null;
        renderConfirm();
        overlay.classList.add('hidden');
    }

    function bind() {
        overlay = $('overlaySaves');
        if (!overlay) return;

        const roomSave = $('btnRoomSaves');
        if (roomSave) roomSave.addEventListener('click', () => open('save'));
        const roomMenu = $('btnRoomMenu');
        if (roomMenu) roomMenu.addEventListener('click', () => {
            window.GameState?.save();
            window.showScreen?.('screenMenu');
            window.MenuScreen?.refresh();
        });
        const btnMenu = $('btnMenuSaves');
        if (btnMenu) btnMenu.addEventListener('click', () => open('load'));

        const btnClose = $('btnCloseSaves');
        if (btnClose) btnClose.addEventListener('click', close);

        overlay.querySelectorAll('.saves-mode').forEach((btn) => {
            btn.addEventListener('click', () => setMode(btn.getAttribute('data-mode')));
        });

        const list = $('savesList');
        if (list) {
            const pick = (btn) => {
                if (!btn) return;
                if (mode === 'save' && btn.getAttribute('data-locked') === '1') {
                    toast('Автослот обновляется сам');
                    return;
                }
                const id = btn.getAttribute('data-slot');
                selectedId = id === 'auto' ? 'auto' : parseInt(id, 10);
                pending = null;
                render();
            };

            list.addEventListener('click', (e) => {
                const del = e.target.closest('.save-delete');
                if (del) {
                    e.stopPropagation();
                    const id = del.getAttribute('data-del');
                    pending = { type: 'delete', id: id === 'auto' ? 'auto' : parseInt(id, 10) };
                    render();
                    return;
                }
                pick(e.target.closest('.save-slot'));
            });

            list.addEventListener('keydown', (e) => {
                if (e.key !== 'Enter' && e.key !== ' ') return;
                const del = e.target.closest('.save-delete');
                if (del) return;
                const slot = e.target.closest('.save-slot');
                if (!slot) return;
                e.preventDefault();
                pick(slot);
            });

            list.addEventListener('dblclick', (e) => {
                const btn = e.target.closest('.save-slot');
                if (!btn || e.target.closest('.save-delete')) return;
                selectedId = btn.getAttribute('data-slot');
                if (mode === 'load') doLoad(); else doSave(false);
            });
        }

        const action = $('btnSavesAction');
        if (action) {
            action.addEventListener('click', () => {
                if (mode === 'save') doSave(false); else doLoad();
            });
        }

        const yes = $('btnSavesConfirmYes');
        if (yes) {
            yes.addEventListener('click', () => {
                if (!pending) return;
                if (pending.type === 'delete') doDelete(pending.id);
                else doSave(true);
            });
        }
        const no = $('btnSavesConfirmNo');
        if (no) {
            no.addEventListener('click', () => {
                pending = null;
                render();
            });
        }

        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) close();
        });
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && !overlay.classList.contains('hidden')) {
                if (pending) { pending = null; render(); return; }
                close();
            }
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', bind);
    } else {
        bind();
    }

    window.SavesScreen = { open, close, render };
})();
