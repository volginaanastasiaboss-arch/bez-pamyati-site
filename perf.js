// ================================================
// perf.js — счётчик кадров для замера лагов на реальном устройстве.
// Работает только внутри Telegram. Каждые 5 секунд отправляет на сервер:
// средний FPS, худший кадр, текущий экран. Ничего в интерфейсе не меняет.
// ================================================
(function () {
    'use strict';

    var tg = window.Telegram && window.Telegram.WebApp;
    if (!tg) return;

    var WINDOW_MS = 5000;
    var frames = 0;
    var worst = 0;
    var last = 0;
    var start = 0;
    var sent = 0;

    function screenNow() {
        try {
            if (document.body.classList.contains('in-match3')) return 'match3';
            var visible = document.querySelector('.game-screen:not(.hidden)');
            return visible ? (visible.id || 'screen') : 'other';
        } catch (e) { return 'unknown'; }
    }

    function tick(now) {
        if (!start) { start = now; last = now; }
        var dt = now - last;
        last = now;
        frames++;
        if (dt > worst) worst = dt;

        if (now - start >= WINDOW_MS) {
            var fps = Math.round((frames * 1000) / (now - start));
            var payload = {
                platform: tg.platform || '',
                version: tg.version || '',
                src: 'fps',
                fps: fps,
                worstMs: Math.round(worst),
                screen: screenNow(),
                fullscreen: tg.isFullscreen === true
            };
            // первые 20 секунд после запуска не считаем: там загрузка и прогрев
            sent++;
            if (sent > 4) {
                try {
                    fetch('/api/diag', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(payload),
                        keepalive: true
                    }).catch(function () {});
                } catch (e) { /* пусто */ }
            }
            frames = 0;
            worst = 0;
            start = now;
        }
        requestAnimationFrame(tick);
    }

    try { requestAnimationFrame(tick); } catch (e) { /* пусто */ }
})();
