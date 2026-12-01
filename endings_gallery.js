/**
 * endings_gallery.js — галерея концовок (пак §20).
 *
 * Что делает:
 *   • собирает все финалы прямо из графа истории (window.STORY_MEMORY),
 *     поэтому список всегда совпадает с тем, что реально можно пройти;
 *   • показывает 34 карточки: номер, ствол, название, открыт/закрыт;
 *   • у открытого финала показывает маршрут по графу (сцены и тексты выборов);
 *   • у закрытого условия не раскрываются, пока игрок не нажмёт «Подсказку»:
 *     тогда видны только длина маршрута, первый и последний выбор;
 *   • открытость берётся из GameState.getStoryEndings(), отметки ставят
 *     novel.js (markStoryEnding) и hatch_event.js.
 */
(function (global) {
    'use strict';

    const GS = () => (global.GameState || null);
    const STORY = () => (global.STORY_MEMORY || null);

    function scenes() {
        const s = STORY();
        return (s && s.scenes) ? s.scenes : {};
    }

    function startId() {
        const s = STORY();
        return (s && s.startSceneId) || null;
    }

    function numOf(title) {
        const m = /^Финал\s+(\d+)/i.exec(title || '');
        return m ? parseInt(m[1], 10) : 99;
    }

    /** Короткое имя без номера: «Днём в подвале». */
    function shortOf(title) {
        const t = String(title || '');
        const i = t.lastIndexOf('—');
        return i >= 0 ? t.slice(i + 1).trim() : t.replace(/^Финал\s+\d+\s*·?\s*/i, '').trim();
    }

    /** Ствол: «Мясо под известью», «Чистый разум», «Новое гнездо», «Отдельные». */
    function trunkOf(title) {
        const t = String(title || '');
        if (/Мясо под известью/.test(t)) return 'Мясо под известью';
        if (/Чистый разум/.test(t)) return 'Чистый разум';
        if (/Новое гнездо/.test(t)) return 'Новое гнездо';
        return 'Отдельные';
    }

    let cache = null;
    function endings() {
        if (cache) return cache;
        const sc = scenes();
        cache = Object.keys(sc)
            .filter(id => sc[id] && sc[id].ending)
            .map(id => {
                const title = sc[id].ending;
                return {
                    id: id,
                    title: title,
                    short: shortOf(title),
                    num: numOf(title),
                    trunk: trunkOf(title),
                    place: sc[id].location || ''
                };
            })
            .sort((a, b) => a.num - b.num || a.title.localeCompare(b.title));
        return cache;
    }

    /** Открыт ли финал: сравниваем и полное имя, и короткое (люк пишет коротко). */
    function isOpen(e) {
        const g = GS();
        const got = (g && g.getStoryEndings) ? g.getStoryEndings() : [];
        const want = [e.title, e.short, String(e.title).replace(/^Финал\s+\d+\s*·\s*/i, '').trim()];
        return got.some(x => want.indexOf(String(x)) >= 0);
    }

    function openCount() {
        return endings().filter(isOpen).length;
    }

    const paths = Object.create(null);
    /** BFS по выборкам: [{from,text,to}, …] от старта до финала. */
    function pathOf(target) {
        if (paths[target]) return paths[target];
        const sc = scenes();
        const start = startId();
        if (!start || !sc[start]) return (paths[target] = []);
        const prev = Object.create(null);
        prev[start] = null;
        const queue = [start];
        for (let i = 0; i < queue.length; i++) {
            const from = queue[i];
            const choices = (sc[from] && sc[from].choices) || [];
            for (let c = 0; c < choices.length; c++) {
                const ch = choices[c];
                const to = ch && ch.nextScene;
                if (!to || !sc[to] || prev[to] !== undefined) continue;
                prev[to] = { from: from, text: ch.text || '' };
                if (to === target) { i = queue.length; break; }
                queue.push(to);
            }
        }
        if (prev[target] === undefined) return (paths[target] = []);
        const steps = [];
        let cur = target;
        while (prev[cur]) {
            steps.unshift({ from: prev[cur].from, to: cur, text: prev[cur].text });
            cur = prev[cur].from;
        }
        return (paths[target] = steps);
    }

    // ------------------------------------------------------------------
    // СТИЛИ
    // ------------------------------------------------------------------
    function injectStyles() {
        if (document.getElementById('egStyles')) return;
        const st = document.createElement('style');
        st.id = 'egStyles';
        st.textContent = `
.eg-card { max-height: 88vh; overflow-y: auto; }
.eg-head { display:flex; align-items:baseline; justify-content:space-between; gap:8px; }
.eg-progress { font-size:12px; opacity:.85; }
.eg-lead { font-size:12px; line-height:1.4; opacity:.8; margin:4px 0 8px; }
.eg-chips { display:flex; flex-wrap:wrap; gap:6px; margin-bottom:10px; }
.eg-chip { border:1px solid rgba(255,255,255,.18); background:rgba(0,0,0,.3); color:inherit;
  border-radius:999px; padding:4px 9px; font-size:11.5px; cursor:pointer; }
.eg-chip.is-on { background:#d9a441; border-color:#d9a441; color:#1b1410; font-weight:700; }
.eg-grid { display:grid; grid-template-columns:repeat(2, minmax(0,1fr)); gap:8px; margin-bottom:10px; }
.eg-tile { text-align:left; border:1px solid rgba(255,255,255,.14); border-radius:10px;
  background:rgba(255,255,255,.04); color:inherit; padding:7px 8px; cursor:pointer; min-height:56px; }
.eg-tile.is-open { border-color:rgba(230,180,80,.75); background:rgba(230,180,80,.13); }
.eg-tile.is-locked { opacity:.62; }
.eg-tile.is-selected { outline:2px solid #d9a441; outline-offset:1px; }
.eg-tile-num { font-size:10.5px; opacity:.75; }
.eg-tile-name { font-size:12px; font-weight:600; line-height:1.25; margin-top:2px; }
.eg-tile-trunk { font-size:10.5px; opacity:.65; margin-top:3px; }
.eg-detail { border:1px solid rgba(255,255,255,.16); border-radius:10px; padding:9px;
  margin-bottom:10px; font-size:12.5px; line-height:1.45; }
.eg-detail h3 { margin:0 0 4px; font-size:14px; }
.eg-muted { opacity:.75; font-size:11.5px; }
.eg-route { margin:6px 0 0; padding-left:16px; }
.eg-route li { margin:2px 0; }
.eg-hint-btn { margin-top:8px; border:1px solid rgba(255,255,255,.25); background:rgba(255,255,255,.08);
  color:inherit; border-radius:8px; padding:5px 9px; font-size:12px; cursor:pointer; }
`;
        document.head.appendChild(st);
    }

    // ------------------------------------------------------------------
    // ЭКРАН
    // ------------------------------------------------------------------
    let trunk = 'Все';
    let selected = null;
    let hintOn = false;

    function buildOverlay() {
        if (document.getElementById('overlayEndings')) return;
        const ov = document.createElement('div');
        ov.id = 'overlayEndings';
        ov.className = 'ui-overlay hidden';
        ov.innerHTML =
            '<div class="ui-card eg-card">' +
            '<div class="eg-head"><h2>🏁 Галерея концовок</h2>' +
            '<span class="eg-progress" id="egProgress"></span></div>' +
            '<p class="eg-lead">Открытые финалы показывают свой маршрут. У закрытых условия скрыты — ' +
            'кнопка «Подсказка» открывает только длину пути, первый и последний выбор.</p>' +
            '<div class="eg-chips" id="egChips"></div>' +
            '<div class="eg-grid" id="egGrid"></div>' +
            '<div id="egDetail"></div>' +
            '<button type="button" class="action-btn cancel-btn" id="btnCloseEndings">Закрыть</button>' +
            '</div>';
        document.body.appendChild(ov);
        ov.addEventListener('click', (e) => { if (e.target === ov) close(); });
        ov.querySelector('#btnCloseEndings').addEventListener('click', close);
    }

    const TRUNKS = ['Все', 'Мясо под известью', 'Чистый разум', 'Новое гнездо', 'Отдельные'];

    function render() {
        buildOverlay();
        const ov = document.getElementById('overlayEndings');
        if (!ov) return;
        const all = endings();
        const opened = all.filter(isOpen).length;
        const pr = document.getElementById('egProgress');
        if (pr) pr.textContent = 'Открыто ' + opened + ' / ' + all.length;

        const chips = document.getElementById('egChips');
        chips.innerHTML = TRUNKS.map(t =>
            '<button type="button" class="eg-chip' + (t === trunk ? ' is-on' : '') + '" data-trunk="' + t + '">' + t + '</button>'
        ).join('');

        const shown = all.filter(e => trunk === 'Все' || e.trunk === trunk);
        const grid = document.getElementById('egGrid');
        grid.innerHTML = shown.map(e => {
            const open = isOpen(e);
            return '<button type="button" class="eg-tile' + (open ? ' is-open' : ' is-locked') +
                (selected === e.id ? ' is-selected' : '') + '" data-ending="' + e.id + '">' +
                '<div class="eg-tile-num">' + (open ? '✅' : '🔒') + ' финал ' + e.num + '</div>' +
                '<div class="eg-tile-name">' + e.short + '</div>' +
                '<div class="eg-tile-trunk">' + e.trunk + '</div></button>';
        }).join('');

        grid.querySelectorAll('[data-ending]').forEach(b => b.addEventListener('click', () => {
            selected = b.getAttribute('data-ending');
            hintOn = false;
            renderDetail();
            render();
        }));
        chips.querySelectorAll('[data-trunk]').forEach(b => b.addEventListener('click', () => {
            trunk = b.getAttribute('data-trunk');
            render();
        }));

        renderDetail();
        ov.classList.remove('hidden');
        updateBadge();
    }

    function renderDetail() {
        const box = document.getElementById('egDetail');
        if (!box) return;
        const e = endings().find(x => x.id === selected);
        if (!e) {
            box.innerHTML = '<div class="eg-detail"><span class="eg-muted">Выбери финал в списке — здесь появится маршрут.</span></div>';
            return;
        }
        const open = isOpen(e);
        const steps = pathOf(e.id);
        let html = '<div class="eg-detail"><h3>' + (open ? '✅ ' : '🔒 ') + e.title + '</h3>' +
            '<div class="eg-muted">Ствол: ' + e.trunk + (e.place ? ' · финальная сцена: ' + e.place : '') +
            (open || hintOn ? ' · шагов от старта: ' + (steps.length || '—') : '') + '</div>';

        if (open) {
            html += '<div style="margin-top:6px">Маршрут:</div>';
            if (steps.length) {
                html += '<ol class="eg-route">' + steps.map(s =>
                    '<li>' + (s.text ? s.text : ('→ ' + s.to)) + '</li>'
                ).join('') + '</ol>';
            } else {
                html += '<div class="eg-muted">Маршрут не найден в графе — финал записан другой веткой (например, люком).</div>';
            }
        } else if (hintOn) {
            const first = steps[0];
            const last = steps[steps.length - 1];
            html += '<div style="margin-top:6px">Подсказка (не раскрывает секретные условия):</div>' +
                '<ul class="eg-route">' +
                '<li>Первый шаг: ' + (first ? (first.text || first.to) : '—') + '</li>' +
                '<li>Последний шаг: ' + (last ? (last.text || last.to) : '—') + '</li>' +
                '<li>Всего выборов на пути: ' + (steps.length || '—') + '</li>' +
                '</ul>';
        } else {
            html += '<div class="eg-muted" style="margin-top:6px">Финал ещё не открыт. Условия не показываются, пока не запросишь подсказку.</div>' +
                '<button type="button" class="eg-hint-btn" id="egHint">Показать подсказку</button>';
        }
        html += '</div>';
        box.innerHTML = html;
        const hb = box.querySelector('#egHint');
        if (hb) hb.addEventListener('click', () => { hintOn = true; renderDetail(); });
    }

    function updateBadge() {
        const b = document.getElementById('btnEndings');
        if (!b) return;
        const all = endings();
        b.textContent = '🏁 ' + all.filter(isOpen).length + '/' + all.length;
        b.title = 'Галерея концовок';
    }

    function open() {
        if (!STORY()) { return false; }
        render();
        return true;
    }

    function close() {
        const ov = document.getElementById('overlayEndings');
        if (ov) ov.classList.add('hidden');
    }

    // ------------------------------------------------------------------
    // САМОПРОВЕРКА
    // ------------------------------------------------------------------
    function selfTest() {
        const all = endings();
        const withPath = all.filter(e => pathOf(e.id).length > 0);
        const checks = [
            ['финалов 34', all.length === 34],
            ['номера в диапазоне 1..34', all.every(e => e.num >= 1 && e.num <= 34)],
            ['у всех есть короткое имя', all.every(e => e.short && e.short.length > 1)],
            ['все стволы размечены', all.every(e => TRUNKS.indexOf(e.trunk) > 0)],
            ['маршруты найдены у всех', withPath.length === all.length],
            ['каждый маршрут длиннее 5 шагов', withPath.every(e => pathOf(e.id).length > 5)],
            ['короткое имя люка совпадает с записью люка', isOpen({
                title: 'Финал 20 · Открытый люк', short: 'Открытый люк'
            }) === (GS() && GS().getStoryEndings ? GS().getStoryEndings().indexOf('Открытый люк') >= 0 : false)]
        ];
        const failed = checks.filter(c => !c[1]);
        console.log('endings_gallery selfTest: ' + (checks.length - failed.length) + '/' + checks.length);
        failed.forEach(c => console.warn('  провал: ' + c[0]));
        return { total: checks.length, passed: checks.length - failed.length, failed: failed.map(c => c[0]) };
    }

    function bind() {
        injectStyles();
        const b = document.getElementById('btnEndings');
        if (b) b.addEventListener('click', open);
        updateBadge();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', bind);
    } else {
        bind();
    }

    global.EndingsGallery = {
        endings: endings,
        pathOf: pathOf,
        isOpen: isOpen,
        openCount: openCount,
        open: open,
        close: close,
        selfTest: selfTest
    };
})(typeof window !== 'undefined' ? window : globalThis);
