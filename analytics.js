/* Аналитика: старт/победа/провал/выход с уровня уходят на /api/track. */
(function () {
    var ENDPOINT = '/api/track';
    var level = null;
    var startedAt = 0;
    var movesAtStart = null;

    function send(payload) {
        var body;
        try {
            body = JSON.stringify(payload);
        } catch (e) {
            return;
        }
        try {
            if (navigator.sendBeacon) {
                var blob = new Blob([body], { type: 'application/json' });
                if (navigator.sendBeacon(ENDPOINT, blob)) return;
            }
        } catch (e) { /* падаем в fetch */ }
        try {
            fetch(ENDPOINT, {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: body,
                keepalive: true,
                credentials: 'same-origin'
            }).catch(function () {});
        } catch (e) { /* офлайн — не страшно */ }
    }

    window.BPTrack = {
        start: function (levelId, moves) {
            level = Number(levelId) || 0;
            startedAt = Date.now();
            movesAtStart = Number.isFinite(Number(moves)) ? Number(moves) : null;
            send({ kind: 'start', level: level, moves: movesAtStart });
        },
        end: function (outcome, info) {
            if (!level || !startedAt) return;
            var payload = {
                kind: outcome === 'win' ? 'win' : 'lose',
                level: level,
                durationMs: Date.now() - startedAt
            };
            if (info && Number.isFinite(Number(info.movesLeft))) payload.movesLeft = Number(info.movesLeft);
            send(payload);
            level = null;
            startedAt = 0;
        },
        quit: function () {
            if (!level || !startedAt) return;
            send({ kind: 'quit', level: level, durationMs: Date.now() - startedAt });
            level = null;
            startedAt = 0;
        }
    };
})();
