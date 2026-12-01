/**
 * safe_orders.js — безопасные заказы (economy.json / пак 12.11.2026).
 *
 * Правила пака:
 *   • новый заказ даёт 60 серебра, два заказа покрывают действие за 120;
 *   • нет стоимости входа, энергии, cooldown и обязательного инструмента;
 *   • заказ можно взять при нулевом балансе и пустом рюкзаке;
 *   • каждый выполненный заказ — отдельная квитанция: повторное нажатие,
 *     перезагрузка и смена экрана не выдают оплату второй раз.
 *
 * Очередь заказа хранится в worldFlags.safeOrderPending, квитанции —
 * в worldFlags.safeOrderReceipts (обе структуры сохраняются штатным saves.js).
 */
(function (global) {
    'use strict';

    const FALLBACK_REWARD = 60;

    const KINDS = [
        { id: 'sort', icon: '📦', title: 'Рассортировать склад',
          hint: 'Разложить ящики по маркировке. Без риска и без инструмента.' },
        { id: 'check', icon: '📋', title: 'Проверить упаковки',
          hint: 'Сверить накладные с коробками на рампе.' },
        { id: 'deliver', icon: '🚚', title: 'Доставить между точками',
          hint: 'Отнести груз по открытым безопасным адресам.' }
    ];

    function gs() { return global.GameState || null; }
    function reward() {
        return (global.DesignPack && global.DesignPack.SAFE_ORDER_REWARD) || FALLBACK_REWARD;
    }
    function flags() {
        const g = gs();
        return (g && g.getWorldFlags) ? g.getWorldFlags() : {};
    }
    function setFlag(key, value) {
        const g = gs();
        if (g && g.setWorldFlag) g.setWorldFlag(key, value);
    }
    function pending() {
        const p = flags().safeOrderPending;
        return (p && p.id) ? p : null;
    }
    function receipts() {
        const list = flags().safeOrderReceipts;
        return Array.isArray(list) ? list : [];
    }
    function nextSeq() {
        const n = (flags().safeOrderSeq | 0) + 1;
        setFlag('safeOrderSeq', n);
        return n;
    }
    function toast(msg) {
        const el = document.getElementById('toast');
        if (!el) return;
        el.textContent = msg;
        el.classList.add('show');
        setTimeout(() => el.classList.remove('show'), 2400);
    }
    function refreshHUD() {
        const g = gs();
        if (g && g._refreshHUD) { try { g._refreshHUD(); } catch (e) { /* тихо */ } }
    }

    function injectStyles() {
        if (document.getElementById('soStyles')) return;
        const st = document.createElement('style');
        st.id = 'soStyles';
        st.textContent = `
.so-head { text-align: center; font-size: 13px; opacity: .9; margin: 2px 0 8px; }
.so-head b { font-size: 16px; }
.so-note { font-size: 11.5px; line-height: 1.35; opacity: .75; margin: 8px 0 4px; text-align: center; }
.so-row { display: flex; align-items: center; gap: 9px; padding: 8px 10px; margin: 6px 0;
  border-radius: 11px; background: rgba(0,0,0,.28); border: 1px solid rgba(255,255,255,.09); }
.so-row .so-ico { font-size: 19px; line-height: 1; width: 22px; text-align: center; }
.so-row .so-main { flex: 1; min-width: 0; }
.so-row .so-name { font-size: 13px; font-weight: 700; }
.so-row .so-hint { font-size: 11px; opacity: .72; line-height: 1.3; }
.so-row.is-taken { border-color: rgba(232, 204, 140, .6); background: rgba(120, 95, 40, .18); }
.so-badge { font-size: 11px; font-weight: 700; color: #f0d9a4; white-space: nowrap; }
.so-actions { display: flex; gap: 8px; margin: 10px 0 4px; flex-wrap: wrap; justify-content: center; }
.so-btn { border: none; border-radius: 10px; padding: 8px 13px; font-size: 12.5px; font-weight: 700;
  cursor: pointer; background: linear-gradient(180deg, #4a7fd6, #2f5aa8); color: #fff; }
.so-btn.gold { background: linear-gradient(180deg, #e0a63a, #b47a18); }
.so-btn.ghost { background: rgba(255,255,255,.12); }
.so-btn:disabled { opacity: .45; cursor: default; }
.so-receipts { font-size: 11px; opacity: .7; text-align: center; margin-top: 8px; }
`;
        document.head.appendChild(st);
    }

    function overlay() {
        injectStyles();
        let root = document.getElementById('overlaySafeOrders');
        if (root) return root;
        root = document.createElement('div');
        root.id = 'overlaySafeOrders';
        root.className = 'ui-overlay hidden';
        root.innerHTML =
            '<div class="ui-card" style="max-width: 420px;">' +
            '<h2>Заказы</h2>' +
            '<div class="so-body"></div>' +
            '<button class="action-btn cancel-btn so-close">Назад</button>' +
            '</div>';
        document.body.appendChild(root);
        root.querySelector('.so-close').addEventListener('click', () => root.classList.add('hidden'));
        root.addEventListener('click', (e) => { if (e.target === root) root.classList.add('hidden'); });
        return root;
    }

    function render() {
        const root = overlay();
        const body = root.querySelector('.so-body');
        const g = gs();
        const silver = (g && g.getSilver) ? g.getSilver() : 0;
        const cur = pending();
        const done = receipts().length;
        const pay = reward();

        const rows = KINDS.map(k => {
            const taken = cur && cur.kind === k.id;
            return '<div class="so-row' + (taken ? ' is-taken' : '') + '">' +
                '<span class="so-ico">' + k.icon + '</span>' +
                '<div class="so-main"><div class="so-name">' + k.title + '</div>' +
                '<div class="so-hint">' + k.hint + '</div></div>' +
                (taken
                    ? '<span class="so-badge">взят</span>'
                    : '<button class="so-btn ghost" data-take="' + k.id + '">Взять</button>') +
                '</div>';
        }).join('');

        body.innerHTML =
            '<div class="so-head">🪙 <b>' + silver + '</b> серебра · квитанций: ' + done + '</div>' +
            rows +
            (cur
                ? '<div class="so-actions">' +
                  '<button class="so-btn gold" data-do="complete">Выполнить заказ · +' + pay + ' г</button>' +
                  '<button class="so-btn ghost" data-do="cancel">Отказаться</button>' +
                  '</div>' +
                  '<div class="so-note">Работа без входа и без таймера. Оплата — один раз за квитанцию.</div>'
                : '<div class="so-note">Возьмите один заказ. Работа не требует инструмента, жизней и серебра на вход.</div>') +
            '<div class="so-receipts">Учебные и обычные заказы не ограничены по количеству новых выдач.</div>';

        body.querySelectorAll('button[data-take]').forEach(btn => {
            btn.addEventListener('click', () => {
                if (pending()) return;
                const kind = btn.getAttribute('data-take');
                const seq = nextSeq();
                setFlag('safeOrderPending', { id: 'SO-' + seq, kind: kind, seq: seq, at: Date.now() });
                render();
            });
        });

        body.querySelectorAll('button[data-do]').forEach(btn => {
            btn.addEventListener('click', () => {
                const act = btn.getAttribute('data-do');
                const order = pending();
                if (!order) { render(); return; }
                if (act === 'cancel') {
                    setFlag('safeOrderPending', null);
                    render();
                    return;
                }
                const already = receipts().some(r => r && r.id === order.id);
                if (already) {
                    setFlag('safeOrderPending', null);
                    toast('Эта квитанция уже оплачена');
                    render();
                    return;
                }
                const sum = reward();
                if (!g || !g.addSilver) { toast('Состояние ещё не загружено'); return; }
                g.addSilver(sum);
                const list = receipts().slice();
                list.push({ id: order.id, kind: order.kind, silver: sum, at: Date.now() });
                if (list.length > 120) list.splice(0, list.length - 120);
                setFlag('safeOrderReceipts', list);
                setFlag('safeOrderPending', null);
                toast('📋 Заказ выполнен: +' + sum + 'с · квитанция ' + order.id);
                refreshHUD();
                render();
            });
        });

        root.classList.remove('hidden');
        refreshHUD();
    }

    function installButton() {
        const btn = document.getElementById('btnSafeOrders');
        if (!btn || btn.__soBound) return;
        btn.__soBound = true;
        btn.addEventListener('click', open);
    }

    function open() {
        if (!gs()) { toast('Состояние ещё не загружено'); return; }
        render();
    }

    function init() {
        injectStyles();
        installButton();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => setTimeout(init, 400));
    } else {
        setTimeout(init, 400);
    }
    setTimeout(init, 1400);

    global.SafeOrders = {
        open: open,
        kinds: KINDS,
        reward: reward,
        pending: pending,
        receipts: receipts
    };
})(typeof window !== 'undefined' ? window : globalThis);
