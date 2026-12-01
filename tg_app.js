// ================================================
// tg_app.js — Telegram Mini App: полный экран и безопасные зоны
//
// ready() → expand() → requestFullscreen() (если клиент умеет).
// Если клиент отклоняет fullscreen сразу — пробуем ещё раз позже и на первом
// касании экрана: часть клиентов разрешает разворот только внутри жеста.
// Системные отступы берём из safeAreaInset/contentSafeAreaInset и кладём
// в CSS-переменные --tg-safe-top / --tg-safe-bottom. Берём максимум из двух,
// чтобы не удвоить отступ (Telegram в contentSafeAreaInset уже учитывает вырез).
// Кнопки MainButton/SecondaryButton/BackButton игре не нужны — скрываем.
// ================================================
(function () {
    'use strict';

    var tg = null;

    function setVar(name, value) {
        try { document.documentElement.style.setProperty(name, value); } catch (e) { /* пусто */ }
    }

    var cached = {};
    var scheduled = false;

    /** Отложенный пересчёт: на iOS viewportChanged прилетает десятками раз в секунду. */
    function apply() {
        if (scheduled) return;
        scheduled = true;
        var run = function () { scheduled = false; applyNow(); };
        try { requestAnimationFrame(run); } catch (e) { setTimeout(run, 16); }
    }

    function applyNow() {
        if (!tg) return;
        var root = document.documentElement;

        var height = tg.viewportStableHeight || tg.viewportHeight || window.innerHeight || 0;
        // --tg-vh больше не нужен: высоту задаёт сам Telegram, а лишняя запись
        // переменной на корне заставляет пересчитывать стили всей страницы.

        var sa = tg.safeAreaInset || {};
        var csa = tg.contentSafeAreaInset || {};
        var top = Math.max(sa.top || 0, csa.top || 0);
        var bottom = Math.max(sa.bottom || 0, csa.bottom || 0);
        if (cached.top !== top) { cached.top = top; setVar('--tg-safe-top', top + 'px'); }
        if (cached.bottom !== bottom) { cached.bottom = bottom; setVar('--tg-safe-bottom', bottom + 'px'); }

        root.classList.toggle('tg-fullscreen', tg.isFullscreen === true);
    }

    /** Разворот на весь экран. Повторный вызов безопасен. */
    // Проверка гипотезы: на iOS полноэкранный режим заметно нагружает рендер
    // (высокий viewport + DPR 3), и три-в-ряд начинает дёргаться. Пока выключено.
    var FULLSCREEN_IOS = false;

    function tryFullscreen() {
        if (!tg || typeof tg.requestFullscreen !== 'function') return;
        if (!FULLSCREEN_IOS && /ios/i.test(tg.platform || '')) return;
        try { if (tg.isFullscreen === true) return; } catch (e) { return; }
        try {
            var p = tg.requestFullscreen();
            if (p && typeof p.then === 'function') {
                p.then(function () { apply(); }, function () {
                    // Клиент отказал (старая версия / Desktop): остаёмся на expand().
                    // Верхняя строка Telegram в этом режиме не скрывается — это его правило.
                });
            }
        } catch (e) { /* пусто */ }
    }

    /** Отчёт о клиенте на сервер: в Telegram нельзя открыть ссылку с ?diag=1 вручную. */
    function report() {
        try {
            var info = window.TGApp.info() || { telegram: false };
            info.build = 'tg5';
            fetch('/api/diag', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(info),
                keepalive: true
            }).catch(function () { /* диагностика не критична */ });
        } catch (e) { /* пусто */ }
    }

    function boot() {
        tg = window.Telegram && window.Telegram.WebApp;
        if (!tg) return;

        try { document.documentElement.classList.add('tg-app'); } catch (e) { /* пусто */ }

        try { tg.ready(); } catch (e) { /* старый клиент */ }
        try { tg.expand(); } catch (e) { /* старый клиент */ }

        try { if (tg.MainButton && tg.MainButton.hide) tg.MainButton.hide(); } catch (e) { /* пусто */ }
        try { if (tg.SecondaryButton && tg.SecondaryButton.hide) tg.SecondaryButton.hide(); } catch (e) { /* пусто */ }
        try { if (tg.BackButton && tg.BackButton.hide) tg.BackButton.hide(); } catch (e) { /* пусто */ }

        // Вертикальные свайпы Telegram иначе сворачивают мини-апп при перетаскивании фишек.
        // В обычном (не fullscreen) режиме свайп вниз всё равно закроет приложение —
        // это системное поведение, его не отменяет ни один официальный метод.
        try { if (tg.disableVerticalSwipes) tg.disableVerticalSwipes(); } catch (e) { /* старый клиент */ }

        tryFullscreen();
        setTimeout(tryFullscreen, 900);
        setTimeout(tryFullscreen, 2600);

        var firstGesture = function () {
            document.removeEventListener('pointerdown', firstGesture, true);
            document.removeEventListener('touchstart', firstGesture, true);
            tryFullscreen();
        };
        document.addEventListener('pointerdown', firstGesture, true);
        document.addEventListener('touchstart', firstGesture, true);

        try { tg.onEvent('fullscreenChanged', function () { apply(); setTimeout(report, 400); }); } catch (e) { /* пусто */ }
        try { tg.onEvent('fullscreenFailed', function () { document.documentElement.classList.remove('tg-fullscreen'); }); } catch (e) { /* пусто */ }
        // viewportChanged намеренно не слушаем: в iOS он срабатывает десятками раз
        // в секунду (в том числе во время анимаций поля), и любой пересчёт в этот
        // момент превращается в лаги три-в-ряд.

        try { tg.onEvent('safeAreaChanged', apply); } catch (e) { /* пусто */ }
        try { tg.onEvent('contentSafeAreaChanged', apply); } catch (e) { /* пусто */ }

        apply();
        setTimeout(apply, 250);
        setTimeout(apply, 1200);
        setTimeout(report, 300);
        setTimeout(report, 2000);
    }

    /** Диагностика: /?diag=1 показывает плашку с тем, что сообщает клиент Telegram. */
    function showDiag() {
        try {
            if (!/[?&]diag=1/.test(location.search)) return;
            var info = window.TGApp.info();
            var box = document.createElement('div');
            box.style.cssText = 'position:fixed;left:4px;bottom:4px;z-index:99999;background:#000c;color:#0f0;' +
                'font:11px monospace;padding:4px 6px;border-radius:4px;max-width:96vw;white-space:pre-wrap';
            box.textContent = JSON.stringify(info, null, 1);
            box.addEventListener('click', function () { box.remove(); });
            document.body.appendChild(box);
        } catch (e) { /* пусто */ }
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
    setTimeout(showDiag, 1500);

    window.TGApp = {
        apply: apply,
        fullscreen: tryFullscreen,
        info: function () {
            if (!tg) return { telegram: false };
            return {
                telegram: true,
                fullscreen: tg.isFullscreen === true,
                canFullscreen: typeof tg.requestFullscreen === 'function',
                platform: tg.platform || '',
                version: tg.version || '',
                viewport: tg.viewportHeight || 0,
                stable: tg.viewportStableHeight || 0,
                safe: tg.safeAreaInset || null,
                contentSafe: tg.contentSafeAreaInset || null
            };
        }
    };
})();
