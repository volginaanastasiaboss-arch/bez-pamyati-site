// ================================================
// item_actions.js — плашка «Что с ним сделать?»
//
// Показывается для КАЖДОЙ находки: картинка предмета (images/item_*.webp
// через window.ItemIcons), название и два решения — забрать или оставить.
// Разметка лежит в index.html (#overlayItemAction), стили — в ui_skin.css.
// ================================================

(function () {
    'use strict';

    let pickHandler = null;

    function overlay() {
        return document.getElementById('overlayItemAction');
    }

    function close() {
        const box = overlay();
        if (box) box.classList.add('hidden');
    }

    /** Картинка предмета; если файла нет — крупный запасной значок */
    function renderArt(itemName, fallbackIcon) {
        const box = document.getElementById('itemActionArt');
        if (!box) return;
        const icons = window.ItemIcons;
        const src = icons && icons.file ? icons.file(itemName) : null;
        const emoji = fallbackIcon || (icons && icons.emoji ? icons.emoji(itemName) : '📦');
        box.innerHTML = '';
        box.classList.remove('item-action-art--emoji');

        if (src) {
            const img = document.createElement('img');
            img.className = 'item-action-img';
            img.src = src;
            img.alt = '';
            img.draggable = false;
            img.decoding = 'sync';
            img.loading = 'eager';
            img.addEventListener('error', function () {
                img.remove();
                box.textContent = emoji;
                box.classList.add('item-action-art--emoji');
            });
            box.appendChild(img);
            return;
        }

        box.textContent = emoji;
        box.classList.add('item-action-art--emoji');
    }

    /**
     * ask({ title, itemName, text, options: [{ key, label }], onPick(key) })
     * itemName — «сырое» название («🔫 Пистолет»): по нему ищется картинка.
     */
    function ask(opts) {
        const box = overlay();
        const options = (opts && opts.options && opts.options.length)
            ? opts.options
            : [{ key: 'take', label: 'Забрать' }];

        // Разметки нет — не блокируем игру, сразу берём первый вариант
        if (!box) {
            if (opts && opts.onPick) opts.onPick(options[0].key);
            return;
        }

        const titleEl = document.getElementById('itemActionTitle');
        const textEl = document.getElementById('itemActionText');
        const buttonsEl = document.getElementById('itemActionButtons');

        if (titleEl) titleEl.textContent = (opts && opts.title) || 'Предмет';
        if (textEl) textEl.textContent = (opts && opts.text) || 'Что сделать с предметом?';
        renderArt((opts && (opts.itemName || opts.title)) || '', opts?.fallbackIcon);

        if (buttonsEl) {
            buttonsEl.innerHTML = '';
            options.forEach(function (opt) {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'item-action-btn';
                btn.textContent = opt.label;
                btn.addEventListener('click', function (e) {
                    e.stopPropagation();
                    const cb = pickHandler;
                    pickHandler = null;
                    close();
                    if (cb) cb(opt.key);
                });
                buttonsEl.appendChild(btn);
            });
        }

        pickHandler = (opts && opts.onPick) || null;
        box.classList.remove('hidden');
    }

    window.ItemActions = {
        ask: ask,
        close: close
    };

    console.log('item_actions.js: плашка действий с предметом (картинка + все находки)');
})();
