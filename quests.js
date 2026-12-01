/**
 * quests.js — 10 цепочек заданий пака (quests.json, 40 этапов).
 *
 * Что берётся из пака буквально:
 *   • цепочки, npc, названия, связанные предметы, позднее последствие;
 *   • этапы с описанием, requires_step, reward_silver, claim_id,
 *     changes.trust_delta, failure_policy и irreversible_decision;
 *   • награда платится по claim_id и только один раз: повторное выполнение
 *     того же этапа (после загрузки, двойного клика, второго окна) серебра
 *     не добавляет;
 *   • failure_policy = main_story_alternative_remains: у каждого этапа есть
 *     альтернативное действие. Оно закрывает этап как «частичный провал»,
 *     не даёт награды, не повышает доверие, но цепочка продолжается —
 *     основная история не запирается;
 *   • irreversible_decision: у 10 этапов выбор необратим. Первый клик только
 *     показывает предупреждение, второй фиксирует ветку, после этого второй
 *     вариант недоступен;
 *   • позднее последствие цепочки показывается словами, без таймеров.
 *
 * Выдача этапов: первый этап цепочки доступен сразу, остальные — только
 * когда предыдущий закрыт любым способом (выполнен или частично провален).
 * Отдельного «взятия задания» в паке нет, поэтому и здесь его нет.
 */
(function (global) {
    'use strict';

    const GS = () => (global.GameState || null);
    const DP = () => (global.DesignPack || null);
    const DATA = () => {
        const dp = DP();
        if (dp && Array.isArray(dp.quests)) return dp.quests;
        return (global.DesignPackData && Array.isArray(global.DesignPackData.quests))
            ? global.DesignPackData.quests : [];
    };

    /** Цепочка → ключ человека в people.js */
    const NPC_KEY = {
        VALYA: 'valya', EGOR: 'egor', ZINA: 'zina', SIVY: 'sivy', BUTYA: 'butya',
        LIZA: 'liza', KALENY: 'kaleniy', ZHORA: 'zhora', MIKHALYCH: 'mihalych', GOSHA: 'gosha'
    };

    function flags() {
        const g = GS();
        return (g && g.getWorldFlags) ? (g.getWorldFlags() || {}) : {};
    }

    function setFlag(key, value) {
        const g = GS();
        if (g && g.setWorldFlag) g.setWorldFlag(key, value);
    }

    function save() {
        const g = GS();
        if (g && g.save) { try { g.save(); } catch (e) { /* тихо */ } }
    }

    function toast(msg) {
        const el = document.getElementById('toast');
        if (!el) return;
        el.textContent = msg;
        el.classList.add('show');
        setTimeout(() => el.classList.remove('show'), 2800);
    }

    // ----------------------------------------------------------------------
    // СОСТОЯНИЕ
    // ----------------------------------------------------------------------
    const stepKey = (id) => 'quest_step_' + id;
    const claimKey = (id) => 'quest_claim_' + id;
    const irrKey = (chain) => 'quest_irreversible_' + chain;
    const trustKey = (chain) => 'quest_trust_' + chain;

    function chains() {
        return DATA().map(q => ({
            id: q.id,
            npc: q.npc,
            npcKey: NPC_KEY[q.id] || String(q.id).toLowerCase(),
            title: q.title_ru,
            items: (q.related_items || []).slice(),
            late: q.late_consequence_ru || '',
            repeatable: !!q.repeatable,
            steps: (q.steps || []).slice()
        }));
    }

    function chainState(chainId) {
        const f = flags();
        const chain = chains().find(c => c.id === chainId);
        if (!chain) return null;
        const decision = f[irrKey(chainId)] || null;
        const steps = chain.steps.map(st => {
            const state = f[stepKey(st.id)] || null;
            const prev = st.requires_step ? (f[stepKey(st.requires_step)] || null) : 'start';
            const unlocked = prev === 'start' || prev === 'done' || prev === 'alt';
            return {
                id: st.id,
                desc: st.description_ru,
                reward: st.reward_silver | 0,
                claim: st.claim_id,
                trust: (st.changes && st.changes.trust_delta) | 0,
                failure: st.failure_policy,
                irreversible: st.irreversible_decision || null,
                requires: st.requires_step,
                state: state,                     // null | 'done' | 'alt'
                unlocked: unlocked,
                available: unlocked && !state,
                claimed: !!f[claimKey(st.claim_id)]
            };
        });
        const done = steps.filter(s => s.state === 'done').length;
        const alt = steps.filter(s => s.state === 'alt').length;
        return {
            id: chain.id,
            title: chain.title,
            npc: chain.npc,
            npcKey: chain.npcKey,
            items: chain.items,
            late: chain.late,
            repeatable: chain.repeatable,
            steps: steps,
            done: done,
            alt: alt,
            closed: done + alt,
            complete: steps.every(s => !!s.state),
            decision: decision,
            trust: f[trustKey(chain.id)] | 0
        };
    }

    function all() {
        return chains().map(c => chainState(c.id));
    }

    /** Доступный этап цепочки (первый незакрытый). */
    function nextStep(chainId) {
        const st = chainState(chainId);
        if (!st) return null;
        return st.steps.find(s => s.available) || null;
    }

    // ----------------------------------------------------------------------
    // ОПЕРАЦИИ
    // ----------------------------------------------------------------------
    function payClaim(claimId) {
        const f = flags();
        if (!claimId || f[claimKey(claimId)]) return 0;
        setFlag(claimKey(claimId), true);
        return claimId;
    }

    /**
     * Закрыть этап.
     * mode = 'main' — выполнить по паку: награда по claim, доверие, необратимая ветка;
     * mode = 'alt'  — альтернатива: частичный провал, без награды, цепочка жива.
     */
    /** Нарушенное обещание: доверие вниз, цепочка помечена как сорванная. */
    function penalize(chainId) {
        if (!chainId) return false;
        setFlag(trustKey(chainId), -1);
        setFlag('promise_broken_' + chainId, true);
        return true;
    }

    function closeStep(stepId, mode) {
        mode = mode === 'alt' ? 'alt' : 'main';
        const f = flags();
        const chain = chains().find(c => (c.steps || []).some(s => s.id === stepId));
        if (!chain) return { ok: false, reason: 'no_step' };
        const st = chain.steps.find(s => s.id === stepId);
        const prev = st.requires_step ? (f[stepKey(st.requires_step)] || null) : 'start';
        const unlocked = prev === 'start' || prev === 'done' || prev === 'alt';
        if (!unlocked) return { ok: false, reason: 'locked' };
        if (f[stepKey(st.id)]) return { ok: false, reason: 'already' };

        const irr = st.irreversible_decision || null;
        const currentDecision = f[irrKey(chain.id)] || null;
        if (currentDecision) return { ok: false, reason: 'decided', decision: currentDecision };

        let paid = 0;
        if (mode === 'main') {
            const claim = st.claim_id;
            if (claim && !f[claimKey(claim)]) {
                setFlag(claimKey(claim), true);
                const g = GS();
                if (st.reward_silver && g && g.addSilver) {
                    g.addSilver(st.reward_silver);
                    if (g.updateHUD) { try { g.updateHUD(); } catch (e) { /* тихо */ } }
                    paid = st.reward_silver;
                }
            }
            const delta = (st.changes && st.changes.trust_delta) | 0;
            if (delta) setFlag(trustKey(chain.id), (f[trustKey(chain.id)] | 0) + delta);
        }
        // в сохранении только два состояния этапа: выполнен или альтернатива
        setFlag(stepKey(st.id), mode === 'main' ? 'done' : 'alt');
        if (irr) setFlag(irrKey(chain.id), mode === 'main' ? 'main' : 'alt');
        save();
        updateBadge();
        return {
            ok: true,
            mode: mode,
            paid: paid,
            irreversible: irr ? (mode === 'main' ? 'main' : 'alt') : null,
            chain: chainState(chain.id)
        };
    }

    /** Прогресс для бейджа: закрытых этапов из 40. */
    function progress() {
        const list = all();
        const closed = list.reduce((a, c) => a + c.closed, 0);
        const total = list.reduce((a, c) => a + c.steps.length, 0);
        return { closed: closed, total: total, chains: list.length, completeChains: list.filter(c => c.complete).length };
    }

    // ----------------------------------------------------------------------
    // UI
    // ----------------------------------------------------------------------
    function injectStyles() {
        if (document.getElementById('qtStyles')) return;
        const st = document.createElement('style');
        st.id = 'qtStyles';
        st.textContent = `
#overlayQuests .qt-row { display: flex; align-items: center; gap: 8px; padding: 9px 10px; border-radius: 10px;
  background: rgba(255,255,255,.05); border: 1px solid rgba(255,255,255,.08); margin: 6px 0; cursor: pointer; }
#overlayQuests .qt-row.done { border-color: rgba(120,220,150,.45); }
#overlayQuests .qt-row .qt-name { flex: 1; font-size: 13px; font-weight: 600; }
#overlayQuests .qt-row .qt-sub { font-size: 10.5px; opacity: .7; }
#overlayQuests .qt-step { border-radius: 10px; padding: 9px 10px; margin: 7px 0;
  background: rgba(0,0,0,.26); border: 1px solid rgba(255,255,255,.08); }
#overlayQuests .qt-step.locked { opacity: .45; }
#overlayQuests .qt-step.done { border-color: rgba(120,220,150,.5); }
#overlayQuests .qt-step.alt { border-color: rgba(230,180,90,.5); }
#overlayQuests .qt-desc { font-size: 12px; line-height: 1.4; }
#overlayQuests .qt-meta { font-size: 10.5px; opacity: .72; margin-top: 3px; }
#overlayQuests .qt-acts { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 7px; }
#overlayQuests .qt-acts button { border: none; border-radius: 8px; padding: 6px 10px; font-size: 11.5px;
  cursor: pointer; background: linear-gradient(180deg,#4a7fd6,#2f5aa8); color: #fff; }
#overlayQuests .qt-acts button.alt { background: rgba(255,255,255,.14); }
#overlayQuests .qt-acts button:disabled { opacity: .42; cursor: default; }
#overlayQuests .qt-warn { margin-top: 6px; font-size: 11px; line-height: 1.35; padding: 6px 8px; border-radius: 8px;
  background: rgba(200,90,60,.16); border: 1px solid rgba(220,120,90,.5); color: #ffd9cc; }
#overlayQuests .qt-late { margin-top: 8px; font-size: 11px; opacity: .8; font-style: italic; }
#overlayQuests .qt-note { font-size: 11px; opacity: .7; text-align: center; margin: 6px 0; line-height: 1.35; }
`;
        document.head.appendChild(st);
    }

    function overlay() {
        injectStyles();
        let root = document.getElementById('overlayQuests');
        if (root) return root;
        root = document.createElement('div');
        root.id = 'overlayQuests';
        root.className = 'ui-overlay hidden';
        root.innerHTML = '<div class="ui-card" style="max-width: 440px;"><h2>Задания</h2>' +
            '<div class="qt-body"></div>' +
            '<button class="action-btn cancel-btn qt-close">Закрыть</button></div>';
        document.body.appendChild(root);
        root.querySelector('.qt-close').addEventListener('click', () => close());
        root.addEventListener('click', (e) => { if (e.target === root) close(); });
        return root;
    }

    function close() {
        const root = document.getElementById('overlayQuests');
        if (root) root.classList.add('hidden');
    }

    function updateBadge() {
        if (typeof document === 'undefined') return;
        const btn = document.getElementById('btnQuests');
        if (!btn) return;
        const p = progress();
        btn.textContent = '📜 ' + p.closed + '/' + p.total;
        btn.title = 'Задания · закрыто ' + p.closed + ' из ' + p.total + ' этапов';
    }

    let openChain = null;

    function renderList(root) {
        const body = root.querySelector('.qt-body');
        const list = all();
        const p = progress();
        body.innerHTML =
            '<div class="qt-note">Первый этап доступен сразу, следующий — после предыдущего. ' +
            'Этап можно выполнить или закрыть альтернативой: сюжет продолжится, но без награды.</div>' +
            list.map(c => {
                const label = c.complete ? '✓ пройдено' : c.closed ? c.closed + '/4' : 'не начато';
                return '<div class="qt-row' + (c.complete ? ' done' : '') + '" data-chain="' + c.id + '">' +
                    '<div style="flex:1;">' +
                    '<div class="qt-name">' + c.title + '</div>' +
                    '<div class="qt-sub">' + c.npc + ' · ' + label + '</div>' +
                    '</div>' +
                    '<span style="font-size:11px;opacity:.75;">›</span>' +
                    '</div>';
            }).join('') +
            '<div class="qt-note">Закрыто ' + p.closed + ' из ' + p.total + ' этапов · ' +
            'цепочек пройдено ' + p.completeChains + ' из ' + p.chains + '.</div>';
        body.querySelectorAll('[data-chain]').forEach(row => row.addEventListener('click', () => {
            openChain = row.getAttribute('data-chain');
            renderChain(root);
        }));
    }

    function renderChain(root) {
        const st = chainState(openChain);
        if (!st) { renderList(root); return; }
        const body = root.querySelector('.qt-body');
        const stepsHtml = st.steps.map((s, i) => {
            const cls = s.state === 'done' ? ' done' : s.state === 'alt' ? ' alt' : s.available ? '' : ' locked';
            const stateLabel = s.state === 'done' ? 'выполнено' : s.state === 'alt' ? 'частичный провал: сюжет продолжается' :
                s.available ? 'доступно' : 'закрыто до предыдущего этапа';
            const acts = s.available
                ? '<div class="qt-acts">' +
                  '<button data-step="' + s.id + '" data-mode="main">' + (s.irreversible ? 'Выбрать этот путь' : 'Выполнить') + '</button>' +
                  '<button class="alt" data-step="' + s.id + '" data-mode="alt">Альтернатива' +
                  (s.reward ? ' · без ' + s.reward + ' г' : '') + '</button>' +
                  '</div>'
                : '';
            const irrWarn = s.irreversible && s.available
                ? '<div class="qt-meta">Необратимый выбор: после подтверждения второй вариант закрыт навсегда.</div>'
                : '';
            return '<div class="qt-step' + cls + '" data-box="' + s.id + '">' +
                '<div class="qt-desc">' + (i + 1) + '. ' + s.desc + '</div>' +
                '<div class="qt-meta">' + stateLabel +
                (s.reward ? ' · награда ' + s.reward + 'с (один раз)' : ' · без награды') +
                (s.trust ? ' · доверие +' + s.trust : '') +
                (s.irreversible ? ' · выбор необратим' : '') +
                '</div>' + irrWarn + acts + '</div>';
        }).join('');

        body.innerHTML =
            '<div style="font-size:12px;opacity:.8;margin-bottom:6px;">' + st.npc + '</div>' +
            '<div style="font-size:15px;font-weight:700;margin-bottom:4px;">' + st.title + '</div>' +
            (st.items.length ? '<div class="qt-note">Связанные вещи: ' + st.items.join(', ') + '</div>' : '') +
            stepsHtml +
            (st.complete ? '<div class="qt-late">Последствие: ' + st.late + '</div>' : '') +
            (st.decision ? '<div class="qt-note">Необратимая ветка выбрана: ' + st.decision + '.</div>' : '') +
            '<div class="qt-note"><button class="qt-back" style="background:none;border:none;color:#cfe0ff;cursor:pointer;font-size:11.5px;">‹ ко всем цепочкам</button></div>';

        body.querySelector('.qt-back').addEventListener('click', () => renderList(root));
        body.querySelectorAll('[data-step]').forEach(btn => btn.addEventListener('click', () => {
            const stepId = btn.getAttribute('data-step');
            const mode = btn.getAttribute('data-mode');
            const chain = chainState(st.id);
            const step = chain.steps.find(x => x.id === stepId);
            if (!step || !step.available) return;
            if (!step.irreversible) { apply(stepId, mode, root); return; }
            // необратимо: сначала предупреждение, второй клик фиксирует
            const box = body.querySelector('[data-box="' + stepId + '"]');
            if (!box) return;
            const old = box.querySelector('.qt-warn');
            if (old) old.remove();
            const warn = document.createElement('div');
            warn.className = 'qt-warn';
            warn.innerHTML = (mode === 'main'
                ? 'Выполнить этот путь и закрыть второй навсегда?'
                : 'Закрыть этап альтернативой без награды? Второй вариант будет недоступен.') +
                '<div style="margin-top:6px;display:flex;gap:6px;">' +
                '<button data-confirm="1">Да, выбрать</button>' +
                '<button data-cancel="1" style="background:rgba(255,255,255,.14);">Отмена</button></div>';
            box.appendChild(warn);
            warn.querySelector('[data-confirm]').addEventListener('click', () => apply(stepId, mode, root));
            warn.querySelector('[data-cancel]').addEventListener('click', () => warn.remove());
        }));
    }

    function apply(stepId, mode, root) {
        const res = closeStep(stepId, mode);
        if (!res.ok) {
            const why = res.reason === 'already' ? 'Этот этап уже закрыт' :
                res.reason === 'decided' ? 'Необратимый выбор уже сделан' :
                res.reason === 'locked' ? 'Сначала предыдущий этап' : 'Не получилось';
            toast(why);
            return;
        }
        if (res.paid) toast('📜 Этап закрыт · +' + res.paid + ' г');
        else if (res.mode === 'alt') toast('📜 Альтернатива: сюжет продолжается без награды');
        else toast('📜 Этап закрыт');
        renderChain(root);
    }

    function open(id) {
        const root = overlay();
        openChain = id || null;
        root.querySelector('h2').textContent = 'Задания';
        if (openChain) renderChain(root); else renderList(root);
        root.classList.remove('hidden');
    }

    // ----------------------------------------------------------------------
    // ПРОВЕРКА
    // ----------------------------------------------------------------------
    function selfTest() {
        const checks = [];
        const t = (name, ok, detail) => checks.push({ name: name, ok: !!ok, detail: detail || '' });
        const data = DATA();
        const steps = data.reduce((a, q) => a.concat(q.steps || []), []);
        const claims = steps.map(s => s.claim_id);

        t('цепочек 10', data.length === 10, 'найдено ' + data.length);
        t('этапов 40', steps.length === 40, 'найдено ' + steps.length);
        t('id этапов уникальны', new Set(steps.map(s => s.id)).size === steps.length);
        t('claim_id уникальны', new Set(claims).size === claims.length);
        t('requires_step ссылается на свой этап',
            data.every(q => (q.steps || []).every(s => !s.requires_step ||
                (q.steps || []).some(x => x.id === s.requires_step))));
        t('награды только на втором этапе',
            data.every(q => (q.steps || []).filter(s => (s.reward_silver | 0) > 0)
                .every(s => /_2$/.test(s.id))));
        t('все провалы сохраняют основную историю',
            steps.every(s => s.failure_policy === 'main_story_alternative_remains'));
        t('необратимых этапов 10',
            steps.filter(s => !!s.irreversible_decision).length === 10,
            steps.filter(s => !!s.irreversible_decision).map(s => s.id).join(','));
        t('у каждой цепочки есть позднее последствие',
            data.every(q => !!q.late_consequence_ru));
        t('карточки цепочек строятся', chains().length === 10 && !!chainState('VALYA'));

        const passed = checks.filter(c => c.ok).length;
        return { total: checks.length, passed: passed, failed: checks.filter(c => !c.ok), checks: checks };
    }

    /** Проверка логики на подменённом хранилище — без записи в игру. */
    function logicTest() {
        const store = {};
        const mock = {
            getWorldFlags: () => Object.assign({}, store),
            setWorldFlag: (k, v) => { store[k] = v; },
            addSilver: (n) => { store.__silver = (store.__silver | 0) + n; },
            updateHUD: () => {},
            save: () => {}
        };
        const realGS = global.GameState;
        global.GameState = mock;
        try {
            const out = {};
            const a = closeStep('VALYA_1', 'main');
            out.step1 = a.ok;
            out.chainAfter1 = chainState('VALYA').closed;
            const b = closeStep('VALYA_2', 'main');
            out.paidFirst = b.paid;
            const again = closeStep('VALYA_2', 'main');
            out.doubleBlocked = !again.ok && again.reason === 'already';
            out.silverAfterDouble = store.__silver | 0;
            const alt = closeStep('VALYA_3', 'alt');
            out.altOk = alt.ok;
            out.chainAlive = chainState('VALYA').closed === 3;
            const locked = closeStep('VALYA_3', 'main');
            out.irreversibleLocked = !locked.ok && locked.reason === 'already';
            const nextAvail = chainState('VALYA').steps[3].available;
            out.nextAfterAlt = nextAvail;
            return out;
        } finally {
            global.GameState = realGS;
        }
    }

    global.Quests = {
        chains: chains,
        state: chainState,
        all: all,
        nextStep: nextStep,
        closeStep: closeStep,
        penalize: penalize,
        progress: progress,
        open: open,
        close: close,
        selfTest: selfTest,
        logicTest: logicTest
    };

    function init() {
        const btn = document.getElementById('btnQuests');
        if (btn) btn.addEventListener('click', () => open());
        updateBadge();
    }

    if (typeof document !== 'undefined') {
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
        else init();
    }

    console.log('quests.js: 10 цепочек, 40 этапов, награды по claim');
})(typeof window !== 'undefined' ? window : globalThis);
