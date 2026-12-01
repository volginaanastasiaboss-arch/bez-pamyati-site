// ================================================
// tg_save.js — сохранение прогресса в Telegram
//
// Два уровня, в порядке приоритета:
//   1) Сервер (/api/save на server.py) — сейв проверяется по подписи initData,
//      хранится в SQLite, валюты зажимаются, прогресс не может откатиться.
//   2) Telegram CloudStorage — если сервера нет или он недоступен.
//   3) localStorage — если игра открыта в обычном браузере.
//
// В мини-аппе при старте: тянем сейв с сервера; если на сервере версия новее
// (играли на другом устройстве) — применяем её и один раз перезагружаем
// страницу. Иначе отправляем локальный сейв: сервер сам сливает его со своей
// копией и возвращает канонический вариант.
//
// Каждое сохранение игры (localStorage.setItem('poacher_game_save')) уходит
// наверх с задержкой 1.2 с. Конфликты решает версия сервера + метка времени.
// ================================================

(function () {
    'use strict';

    var SAVE_KEY = 'poacher_game_save';
    var TS_KEY = 'poacher_save_ts';        // когда сейв менялся локально
    var SV_KEY = 'poacher_server_version'; // какую версию сервера мы уже видели
    var META_KEY = 'p_save_meta';          // запасной канал: CloudStorage
    var CHUNK_PREFIX = 'p_save_';
    var MAX_CHUNK_BYTES = 3500;
    var MAX_CHUNKS = 300;
    var PUSH_DELAY = 1200;
    var RESTORE_FLAG = 'poacher_tg_restored';
    var REQUEST_TIMEOUT = 12000;

    var cloud = null;          // Telegram.WebApp.CloudStorage
    var serverUrl = null;      // '/api/save'
    var initData = '';
    var sessionToken = '';      // токен серверной сессии из /api/auth
    var authTried = false;
    var serverDown = false;
    var useServer = false;     // сервер доступен и в браузере (cookie-игрок), не только в Telegram
    var userId = null;
    var pullSettled = false;
    var pullFailed = false;
    var pushQueued = false;
    var pushTimer = null;
    var lastPushedN = 0;
    var bootLocalTs = 0;

    function log() {
        if (!window.__tgSaveDebug) return;
        var args = Array.prototype.slice.call(arguments);
        args.unshift('[tg-save]');
        try { console.log.apply(console, args); } catch (e) { /* пусто */ }
    }

    function byteLen(str) {
        try { return unescape(encodeURIComponent(str)).length; } catch (e) { return str.length; }
    }

    function readLocal(key) {
        try { return localStorage.getItem(key); } catch (e) { return null; }
    }

    function writeLocal(key, val) {
        try { localStorage.setItem(key, val); return true; } catch (e) { return false; }
    }

    function localTs() {
        var n = parseInt(readLocal(TS_KEY), 10);
        return isNaN(n) ? 0 : n;
    }

    function serverVersion() {
        var n = parseInt(readLocal(SV_KEY), 10);
        return isNaN(n) ? 0 : n;
    }

    /** iOS иногда отдаёт tg.initData пустым: тогда берём данные прямо из hash. */
    function recoverInitData(tg) {
        try { if (tg && tg.initData) return tg.initData; } catch (e) { /* пусто */ }
        try {
            var m = location.hash.match(/tgWebAppData=([^&]+)/);
            if (m) return decodeURIComponent(m[1]);
        } catch (e) { /* пусто */ }
        return '';
    }

    function readToken() {
        try { return localStorage.getItem('poacher_session') || ''; } catch (e) { return ''; }
    }

    function storeToken(t) {
        try { localStorage.setItem('poacher_session', t); } catch (e) { /* пусто */ }
    }

    /** Сообщить на сервер, почему авторизация не началась. */
    function diag(why) {
        try {
            var tg = window.Telegram && window.Telegram.WebApp;
            fetch('/api/diag', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    src: 'auth_skip',
                    screen: why,
                    initLen: initData ? initData.length : 0,
                    platform: (tg && tg.platform) || 'none',
                    version: (tg && tg.version) || '',
                    ua: (location.hash || '').length + '#' + (navigator.userAgent || '').slice(0, 40)
                }),
                keepalive: true
            }).catch(function () {});
        } catch (e) { /* пусто */ }
    }

    function authUrl() {
        if (!serverUrl) return null;
        return serverUrl.replace(/\/api\/save\/?$/, '/api/auth');
    }

    /** Обмен подписанного initData на серверную сессию. Ошибка не блокирует игру. */
    function authServer(done) {
        var url = authUrl();
        if (!url) { diag('no-auth-url'); done(); return; }
        if (!initData) { diag('no-initdata'); done(); return; }
        diag('auth-post-' + initData.length);
        authTried = true;
        fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ initData: initData }),
            cache: 'no-store',
            signal: timeoutSignal()
        })
            .then(function (r) {
                return r.json().catch(function () { return {}; }).then(function (d) {
                    if (!r.ok || !d || !d.ok || !d.token) throw new Error((d && d.error) || ('HTTP ' + r.status));
                    return d;
                });
            })
            .then(function (d) {
                sessionToken = d.token;
                storeToken(d.token);
                diag('auth-ok:' + (userId || '?'));
                log('сессия сервера получена, версия сейва', d.version);
            })
            .catch(function (e) {
                log('авторизация не удалась:', e && e.message);
                diag('auth-fail:' + ((e && e.message) || 'net'));
            })
            .then(function () { done(); });
    }

    function safeParse(str) {
        try { return JSON.parse(str); } catch (e) { return null; }
    }

    /** Режем JSON на куски, не разрывая многобайтовые символы (кириллица — 2 байта). */
    function chunkJson(json) {
        var chunks = [];
        var buf = '';
        var bytes = 0;
        var chars = Array.from(json);
        for (var i = 0; i < chars.length; i++) {
            var ch = chars[i];
            var len = byteLen(ch);
            if (bytes + len > MAX_CHUNK_BYTES) {
                chunks.push(buf);
                buf = '';
                bytes = 0;
            }
            buf += ch;
            bytes += len;
        }
        if (buf) chunks.push(buf);
        return chunks;
    }

    function chunkKeys(n) {
        var keys = [];
        for (var i = 0; i < n; i++) keys.push(CHUNK_PREFIX + i);
        return keys;
    }

    function timeoutSignal() {
        try {
            if (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) return AbortSignal.timeout(REQUEST_TIMEOUT);
        } catch (e) { /* пусто */ }
        return undefined;
    }

    // ------------------------------------------------------------------
    // ПРИМЕНЕНИЕ ЧУЖОГО СЕЙВА
    // ------------------------------------------------------------------
    function applyRemoteSave(json, when) {
        // Пока шла загрузка, игрок мог что-то сохранить — тогда свежий локальный главнее.
        if (localTs() > when) { log('локальный сейв стал новее за время загрузки — не применяю'); return false; }
        if (!writeLocal(SAVE_KEY, json)) return false;
        writeLocal(TS_KEY, String(when || Date.now()));
        window.__poacherHadSave = true;

        var restoredOnce = false;
        try { restoredOnce = sessionStorage.getItem(RESTORE_FLAG) === '1'; } catch (e) { /* пусто */ }
        if (!restoredOnce) {
            try { sessionStorage.setItem(RESTORE_FLAG, '1'); } catch (e) { /* пусто */ }
            // Перезагрузка один раз: так меню и state.js увидят уже восстановленный сейв.
            try { window.location.reload(); } catch (e) { /* пусто */ }
        }
        return true;
    }

    // ------------------------------------------------------------------
    // СЕРВЕР
    // ------------------------------------------------------------------
    function pullServer() {
        var headers = { 'X-Telegram-Init-Data': initData };
        if (sessionToken) headers['Authorization'] = 'Bearer ' + sessionToken;
        fetch(serverUrl, { headers: headers, cache: 'no-store', signal: timeoutSignal() })
            .then(function (r) {
                if (!r.ok) throw new Error('HTTP ' + r.status);
                return r.json();
            })
            .then(function (data) {
                if (!data || !data.ok) throw new Error((data && data.error) || 'bad response');
                var known = serverVersion();
                if (data.save && (data.version | 0) > known) {
                    log('на сервере версия', data.version, 'новее локальной', known);
                    writeLocal(SV_KEY, String(data.version | 0));
                    applyRemoteSave(JSON.stringify(data.save), (data.updatedAt ? data.updatedAt * 1000 : Date.now()));
                }
                settle(false);
                schedulePush();
            })
            .catch(function (e) {
                log('сервер недоступен:', e && e.message);
                serverDown = true;
                pullCloud(0);
            });
    }

    function pushServer() {
        var json = readLocal(SAVE_KEY);
        if (!json) return;
        var saveObj = safeParse(json);
        if (!saveObj) return;
        var body;
        try {
            body = JSON.stringify({ baseVersion: serverVersion(), save: saveObj });
        } catch (e) { log('сейв не сериализуется'); return; }

        fetch(serverUrl, {
            method: 'POST',
            headers: (function () {
                var h = { 'Content-Type': 'application/json', 'X-Telegram-Init-Data': initData };
                if (sessionToken) h['Authorization'] = 'Bearer ' + sessionToken;
                return h;
            })(),
            body: body,
            cache: 'no-store',
            signal: timeoutSignal()
        })
            .then(function (r) {
                return r.json().catch(function () { return {}; }).then(function (data) {
                    if (!r.ok || !data.ok) throw new Error((data && data.error) || ('HTTP ' + r.status));
                    return data;
                });
            })
            .then(function (data) {
                if (typeof data.version === 'number') writeLocal(SV_KEY, String(data.version));
                log('сервер принял сейв, версия', data.version);
                if (data.save) {
                    var canonical = JSON.stringify(data.save);
                    if (canonical !== json) {
                        log('сервер слил сейв со своей копией — применяю канонический');
                        applyRemoteSave(canonical, Date.now());
                    }
                }
            })
            .catch(function (e) {
                log('отправка на сервер не удалась:', e && e.message);
                serverDown = true;
                pushCloud();
            });
    }

    function deleteServerSave(done) {
        if (!useServer) { done(); return; }
        fetch(serverUrl, {
            method: 'DELETE',
            headers: (function () {
                var h = { 'X-Telegram-Init-Data': initData };
                if (sessionToken) h['Authorization'] = 'Bearer ' + sessionToken;
                return h;
            })(),
            cache: 'no-store',
            signal: timeoutSignal()
        })
            .then(function () { done(); })
            .catch(function () { done(); });
    }

    // ------------------------------------------------------------------
    // ОТПРАВКА (общая очередь)
    // ------------------------------------------------------------------
    function schedulePush() {
        if (!cloud && !useServer) return;
        if (!pullSettled) { pushQueued = true; return; }
        if (pushTimer) clearTimeout(pushTimer);
        pushTimer = setTimeout(pushNow, PUSH_DELAY);
    }

    function pushNow() {
        pushTimer = null;
        if (useServer && !serverDown) pushServer();
        else if (cloud) pushCloud();
    }

    // ------------------------------------------------------------------
    // ЗАПАСНОЙ КАНАЛ: Telegram CloudStorage
    // ------------------------------------------------------------------
    function settle(failed) {
        pullSettled = true;
        pullFailed = !!failed;
        if (pushQueued) { pushQueued = false; schedulePush(); }
    }

    function pushCloud() {
        if (!cloud) return;
        var json = readLocal(SAVE_KEY);
        if (!json) return;

        var chunks;
        try { chunks = chunkJson(json); } catch (e) { return; }
        if (!chunks.length || chunks.length > MAX_CHUNKS) {
            log('сейв слишком большой для CloudStorage:', chunks.length, 'кусков');
            return;
        }

        var ts = Date.now();
        var payload = {};
        chunks.forEach(function (chunk, i) { payload[CHUNK_PREFIX + i] = chunk; });
        payload[META_KEY] = JSON.stringify({ ts: ts, n: chunks.length, bytes: byteLen(json) });

        var prevN = lastPushedN;
        try {
            cloud.setValues(payload, function (err) {
                if (err) { log('setValues: ошибка', err); return; }
                lastPushedN = chunks.length;
                writeLocal(TS_KEY, String(ts));
                log('в облако ушло', chunks.length, 'кусков,', byteLen(json), 'байт');
                if (prevN > chunks.length) {
                    try { cloud.removeValues(chunkKeys(prevN).slice(chunks.length), function () {}); } catch (e) { /* пусто */ }
                }
            });
        } catch (e) {
            log('setValues выбросил исключение', e);
        }
    }

    function pullCloud(attempt) {
        attempt = attempt || 0;
        if (!cloud) { settle(true); return; }
        try {
            cloud.getValues([META_KEY], function (err, values) {
                if (err) { retryPull(attempt, 'getValues meta: ' + err); return; }
                var metaRaw = values && values[META_KEY];
                if (!metaRaw) {
                    log('в облаке пусто — заливаю локальный прогресс');
                    settle(false);
                    schedulePush();
                    return;
                }

                var meta = safeParse(metaRaw);
                if (!meta || !meta.n || !meta.ts) { log('мета повреждена'); settle(false); return; }
                if (meta.n > MAX_CHUNKS) { log('мета: слишком много кусков'); settle(false); return; }

                var tsLocal = Math.max(localTs(), bootLocalTs);
                if (meta.ts <= tsLocal) {
                    log('локальный сейв новее (или равен) — облако не трогаю');
                    settle(false);
                    schedulePush();
                    return;
                }

                cloud.getValues(chunkKeys(meta.n), function (err2, parts) {
                    if (err2) { retryPull(attempt, 'getValues chunks: ' + err2); return; }
                    var json = '';
                    for (var i = 0; i < meta.n; i++) {
                        var piece = parts && parts[CHUNK_PREFIX + i];
                        if (typeof piece !== 'string') { log('кусок', i, 'потерян'); settle(false); return; }
                        json += piece;
                    }
                    lastPushedN = meta.n;
                    if (byteLen(json) !== meta.bytes) log('размер не совпал с метой', byteLen(json), meta.bytes);
                    if (!safeParse(json)) { log('облачный сейв не парсится — оставляю локальный'); settle(false); return; }
                    var applied = applyRemoteSave(json, meta.ts);
                    log(applied ? 'облачный сейв применён' : 'облачный сейв не применён');
                    settle(false);
                });
            });
        } catch (e) {
            log('pull выбросил исключение', e);
            settle(true);
        }
    }

    function retryPull(attempt, reason) {
        log(reason, '— попытка', attempt + 1);
        if (attempt >= 2) { log('облако недоступно, работаем локально'); settle(true); return; }
        setTimeout(function () { pullCloud(attempt + 1); }, 1500 * (attempt + 1));
    }

    // ------------------------------------------------------------------
    // ПЕРЕХВАТ СОХРАНЕНИЙ
    // ------------------------------------------------------------------
    function hookWrites() {
        if (typeof Storage === 'undefined' || !Storage.prototype.setItem) return;
        var rawSet = Storage.prototype.setItem;
        Storage.prototype.setItem = function (key, value) {
            rawSet.call(this, key, value);
            if (key !== SAVE_KEY) return;
            if (typeof localStorage !== 'undefined' && this !== localStorage) return;
            // До первой сверки метку не двигаем: автосейв при запуске
            // не должен «перебивать» более новый серверный/облачный прогресс.
            if (!pullSettled) { log('запись до синхронизации — удалённый сейв главнее'); return; }
            writeLocal(TS_KEY, String(Date.now()));
            schedulePush();
        };
    }

    // ------------------------------------------------------------------
    // СТИРАНИЕ (кнопка «Сбросить прогресс»)
    // ------------------------------------------------------------------
    function cloudForget(done) {
        var finish = function () {
            try { localStorage.removeItem(TS_KEY); } catch (e) { /* пусто */ }
            lastPushedN = 0;
            if (done) done();
        };
        if (!cloud) { finish(); return; }
        try {
            cloud.getValues([META_KEY], function (err, values) {
                var n = 0;
                if (!err && values && values[META_KEY]) {
                    var meta = safeParse(values[META_KEY]);
                    if (meta && meta.n) n = meta.n;
                }
                try {
                    cloud.removeValues([META_KEY].concat(chunkKeys(n)), function () { finish(); });
                } catch (e) { finish(); }
            });
        } catch (e) { finish(); }
    }

    function forget(done) {
        try { localStorage.removeItem(SV_KEY); } catch (e) { /* пусто */ }
        deleteServerSave(function () { cloudForget(done); });
    }

    // ------------------------------------------------------------------
    // СТАРТ
    // ------------------------------------------------------------------
    function resolveServerUrl() {
        if (window.POACHER_SAVE_API === false) return null;
        if (typeof window.POACHER_SAVE_API === 'string') return window.POACHER_SAVE_API;
        try {
            if (location && /^https?:$/.test(location.protocol)) return '/api/save';
        } catch (e) { /* пусто */ }
        return null;
    }

    function activate(tg) {
        cloud = tg.CloudStorage || null;
        initData = recoverInitData(tg);
        try { userId = tg.initDataUnsafe && tg.initDataUnsafe.user ? tg.initDataUnsafe.user.id : null; } catch (e) { userId = null; }
        serverUrl = resolveServerUrl();
        useServer = !!serverUrl && (!!initData || !!window.POACHER_SERVER_SAVE);
        sessionToken = readToken();
        bootLocalTs = localTs();
        diag('activate-' + (initData ? initData.length : 0));
        log('Telegram найден, user', userId || '—', 'сервер:', serverUrl || 'нет');

        hookWrites();
        if (useServer) {
            authServer(function () { pullServer(); });
            // iOS отдаёт initData с задержкой: если пусто — пробуем ещё раз
            setTimeout(function () {
                if (sessionToken) return;
                var fresh = recoverInitData(window.Telegram && window.Telegram.WebApp);
                if (fresh && fresh !== initData) {
                    initData = fresh;
                    diag('retry-' + fresh.length);
                    authServer(function () { /* сессия получена */ });
                } else if (!fresh) {
                    diag('still-empty');
                }
            }, 3000);
        }
        else if (cloud) pullCloud(0);
        else settle(true);
    }

    /** Обычный браузер: Telegram нет, но сервер сохранений работает по cookie. */
    function activateBrowser() {
        cloud = null;
        initData = '';
        serverUrl = resolveServerUrl();
        useServer = !!serverUrl && !!window.POACHER_SERVER_SAVE;
        bootLocalTs = localTs();
        sessionToken = readToken();
        log('браузерный режим, сервер:', serverUrl || 'нет');
        hookWrites();
        if (useServer) authServer(function () { pullServer(); });
        else settle(true);
    }

    function waitForTelegram(tries) {
        tries = tries || 0;
        var tg = window.Telegram && window.Telegram.WebApp;
        if (tg && (tg.CloudStorage || tg.initData)) {
            if (tg.initData || (tg.initDataUnsafe && tg.initDataUnsafe.user)) activate(tg);
            else if (window.POACHER_SERVER_SAVE) activateBrowser();
            else log('открыто не из Telegram — работаю только с localStorage');
            return;
        }
        if (!tg && tries >= 12) { log('Telegram не найден — браузерный режим'); activateBrowser(); return; }
        if (tries >= 60) { log('Telegram WebApp не загрузился'); activateBrowser(); return; }
        setTimeout(function () { waitForTelegram(tries + 1); }, 50);
    }

    window.TGSave = {
        /** Принудительно отправить текущий сейв наверх */
        push: function () { if (serverUrl || cloud) pushNow(); },
        /** Принудительно перечитать удалённый сейв */
        pull: function () {
            if (useServer) pullServer();
            else if (cloud) pullCloud(0);
        },
        /** Стереть сейв на сервере и в облаке */
        forget: forget,
        status: function () {
            return {
                mode: useServer ? (serverDown ? 'cloud' : 'server') : (cloud ? 'cloud' : 'local'),
                active: !!(serverUrl || cloud),
                server: serverUrl,
                serverVersion: serverVersion(),
                userId: userId,
                session: !!sessionToken,
                authTried: authTried,
                pullSettled: pullSettled,
                pullFailed: pullFailed,
                localTs: localTs(),
                chunks: lastPushedN
            };
        }
    };

    if (typeof window !== 'undefined') waitForTelegram(0);
})();
