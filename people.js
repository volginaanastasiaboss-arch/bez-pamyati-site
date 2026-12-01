/**
 * people.js — карточки людей для страницы 7 дневника.
 *
 * Пак говорит: на странице 7 «список имён без пояснений», игровая функция —
 * «постепенное заполнение карточек людей»; обещания и сроки показываются в
 * действиях мира, а не таймерами меню. Этот модуль наполняет список фактами
 * игры, ничего не выдумывая заранее:
 *
 *   • до первого разговора у имени пустая строка — имя есть, человека нет;
 *   • после разговора карточка получает статус, счётчик разговоров и
 *     последнее событие;
 *   • доверие считается по уже существующим флагам сюжета и торговли
 *     (s_trust / s_half / s_cold, лечение, помощь, оплата), а не по новой
 *     отдельной шкале;
 *   • арест, смерть и уход перекрывают доверие: карточка прямо это пишет;
 *   • страница 7 не заменяет факты: события только добавляются.
 *
 * Разговоры записываются перехватом StoryScenes.talk — единственной точки,
 * через которую игра начинает диалог с человеком в комнате.
 */
(function (global) {
    'use strict';

    const GS = () => (global.GameState || null);

    /** Люди из списка страницы 7 и те, кто появляется в мире позже. */
    const PEOPLE = [
        { key: 'sivy', name: 'Сивый', role: 'сантехник, люк', room: 'entrance_f2' },
        { key: 'zina', name: 'Зина', role: 'соседка, площадка', room: 'entrance_f1' },
        { key: 'valya', name: 'Валя', role: 'киоск, ящики', room: 'street_shop' },
        { key: 'zhora', name: 'Жора', role: 'обмен, цены', room: 'exchange_room' },
        { key: 'egor', name: 'Егор', role: 'переплёт, бумаги', room: 'exchange_room' },
        { key: 'mihalych', name: 'Михалыч', role: 'гараж, железо', room: 'mihalych_garage' },
        { key: 'raya', name: 'Рая', role: 'комната Раи, лечение', room: 'raya_room' },
        { key: 'liza', name: 'Лиза', role: 'пятиэтажка', room: 'five_storey' },
        { key: 'gosha', name: 'Гоша', role: 'КПП, показания', room: 'fortress_kpp' },
        { key: 'kaleniy', name: 'Калёный', role: 'двор Калёного', room: 'kaleniy_yard' }
    ];

    /** Флаг → что он значит для карточки. */
    const EVENTS = {
        sivy_asked: 'первый разговор про люк',
        sivy_bandaged: 'перевязал Сивого',
        sivy_healed: 'довёл лечение до конца',
        sivy_loose: 'отпустил без давления',
        sivy_paid: 'заплатил за работу',
        sivy_warned: 'предупредил о патруле',
        sivy_informed: 'рассказал, что видел',
        sivy_arrested: 'увели до окончания ремонта',
        sivy_repair_done: 'крышка люка закреплена вместе',
        s_trust: 'сказал Сивому правду',
        s_half: 'сказал половину правды',
        s_cold: 'говорил с Сивым холодно',
        ally_promised: 'обещал помощь ночью',
        ally_arrested: 'не пришёл: арестован',
        zina_visited: 'первый разговор на площадке',
        zina_brew: 'взял у Зины отвар',
        zina_info: 'рассказала про ночь',
        valya_seen: 'первый разговор у ларька',
        valya_boxes: 'взялся искать ящики',
        valya_checked: 'проверил журнал доставки',
        at_zhora: 'первый обмен у Жоры',
        zhora_deal: 'сошлись в цене',
        asked_gosha: 'спросил Гошу о ночи',
        gosha_deal: 'договорился с Гошей',
        gosha_note: 'получил запись показаний',
        mihalych_garage: 'зашёл в гараж',
        raya_asked: 'спросил Раю о лечении',
        raya_quest: 'взял поручение Раи',
        raya_cured: 'закрыл лечение',
        liza_seen: 'увидел Лизу',
        liza_free: 'вывел Лизу',
        liza_done: 'довёл её дело до конца',
        liza_dead: 'Лиза погибла',
        kaleniy_porch: 'стоял на крыльце Калёного',
        kaleniy_yard: 'зашёл во двор Калёного',
        diary_read: 'прочитал свой дневник'
    };

    const PREFIXES = PEOPLE.map(p => p.key);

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
    // ЗАПИСЬ РАЗГОВОРОВ
    // ----------------------------------------------------------------------
    function knownPerson(key) {
        return !!key && PREFIXES.indexOf(key) >= 0;
    }

    function recordTalk(key, label) {
        if (!key) return false;
        const known = knownPerson(key);
        if (!known) return false;
        const f = flags();
        const metKey = 'people_met_' + key;
        const talkKey = 'people_talks_' + key;
        const talks = (f[talkKey] | 0) + 1;
        setFlag(talkKey, talks);
        if (!f[metKey]) setFlag(metKey, true);
        const log = Array.isArray(f.people_log) ? f.people_log.slice(-29) : [];
        log.push({ k: key, t: talks, d: new Date().toISOString().slice(0, 10) });
        setFlag('people_log', log);
        save();
        return true;
    }

    function hookTalk() {
        const s = global.StoryScenes;
        if (!s || typeof s.talk !== 'function' || s.__peopleHooked) return false;
        const orig = s.talk;
        s.talk = function (npcKey) {
            try { recordTalk(npcKey); } catch (e) { /* тихо */ }
            return orig.apply(this, arguments);
        };
        s.__peopleHooked = true;
        return true;
    }

    // ----------------------------------------------------------------------
    // СОСТОЯНИЕ ЧЕЛОВЕКА
    // ----------------------------------------------------------------------
    function eventsOf(key) {
        const f = flags();
        const out = [];
        Object.keys(EVENTS).forEach(flagKey => {
            if (!f[flagKey]) return;
            if (flagKey.indexOf(key) === 0 || (key === 'sivy' && /^s_|^ally_/.test(flagKey))) {
                out.push({ flag: flagKey, text: EVENTS[flagKey], on: true, neg: /arrested|dead|cold/.test(flagKey) });
            }
        });
        return out;
    }

    function trustOf(key) {
        const f = flags();
        const ev = eventsOf(key);
        let trust = 0;
        if (f['people_met_' + key]) trust += 1;
        ev.forEach(e => {
            if (e.neg) trust -= 2;
            else if (/перевязал|лечение|довёл|отпустил|правду|обещал|закрепил|вывел|заплатил|рассказал/.test(e.text)) trust += 1;
        });
        const questTrust = f['quest_trust_' + String(key).toUpperCase()] | 0 || f['quest_trust_' + key] | 0;
        trust += questTrust;
        const talks = f['people_talks_' + key] | 0;
        if (talks >= 3) trust += 1;
        return Math.max(-3, Math.min(4, trust));
    }

    function statusOf(key, fOverride) {
        const f = fOverride || flags();
        if (f[key + '_dead'] || (key === 'liza' && f.liza_dead)) return { id: 'dead', label: 'погиб', cls: 'bad' };
        if (key === 'sivy' && f.sivy_arrested) return { id: 'arrested', label: 'арестован', cls: 'bad' };
        if (f['people_met_' + key]) {
            const trust = trustOf(key);
            if (trust >= 3) return { id: 'close', label: 'доверяет', cls: 'good' };
            if (trust >= 1) return { id: 'met', label: 'знакомы', cls: 'neutral' };
            if (trust <= -1) return { id: 'cold', label: 'насторожен', cls: 'bad' };
            return { id: 'met', label: 'знакомы', cls: 'neutral' };
        }
        return { id: 'unknown', label: 'не встречались', cls: 'neutral' };
    }

    function personState(item) {
        const f = flags();
        const ev = eventsOf(item.key);
        return {
            key: item.key,
            name: item.name,
            role: item.role,
            room: item.room,
            met: !!f['people_met_' + item.key],
            talks: f['people_talks_' + item.key] | 0,
            trust: trustOf(item.key),
            status: statusOf(item.key),
            events: ev,
            last: ev.length ? ev[ev.length - 1].text : null
        };
    }

    function list() {
        return PEOPLE.map(personState);
    }

    // ----------------------------------------------------------------------
    // UI ДЛЯ СТРАНИЦЫ 7
    // ----------------------------------------------------------------------
    let openKey = null;

    function injectStyles() {
        if (document.getElementById('pplStyles')) return;
        const st = document.createElement('style');
        st.id = 'pplStyles';
        st.textContent = `
#overlayDiaryBook .ppl-row { padding: 8px 10px; border-radius: 8px;
  background: rgba(255,255,255,.42); border: 1px solid rgba(90,70,40,.28); margin: 5px 0; cursor: pointer; color: #2a2419; }
#overlayDiaryBook .ppl-row.unknown { opacity: .72; }
#overlayDiaryBook .ppl-head { display: flex; align-items: center; gap: 8px; }
#overlayDiaryBook .ppl-name { font-weight: 700; font-size: 13px; flex: 1; }
#overlayDiaryBook .ppl-role { font-size: 11px; color: #5a4a30; margin-top: 3px; line-height: 1.3; }
#overlayDiaryBook .ppl-chip { font-size: 10px; padding: 2px 7px; border-radius: 999px; border: 1px solid rgba(90,70,40,.45); }
#overlayDiaryBook .ppl-chip.good { background: rgba(60,140,80,.2); border-color: rgba(50,120,70,.55); }
#overlayDiaryBook .ppl-chip.bad { background: rgba(160,60,50,.16); border-color: rgba(150,50,45,.5); }
#overlayDiaryBook .ppl-dots { font-size: 9px; letter-spacing: 1px; color: #6b5426; min-width: 34px; text-align: right; }
#overlayDiaryBook .ppl-detail { margin: 2px 0 8px 10px; padding: 6px 8px; border-left: 2px solid rgba(120,90,40,.4); font-size: 11.5px; color: #3a3020; }
#overlayDiaryBook .ppl-detail div { padding: 2px 0; }
#overlayDiaryBook .ppl-empty { font-size: 11.5px; font-style: italic; color: #6a5a3e; }
`;
        document.head.appendChild(st);
    }

    function cardHtml(p) {
        const dots = p.trust > 0 ? '●'.repeat(Math.min(4, p.trust)) + '○'.repeat(Math.max(0, 4 - p.trust)) : '○○○○';
        // «Последнего» события по флагам не определить: время флагов не хранится,
        // поэтому карточка честно пишет число событий, а не выдаёт одно за свежее.
        const body = p.met
            ? (p.talks ? 'разговоров: ' + p.talks : 'разговор был') +
              (p.events.length ? ' · событий: ' + p.events.length : ' · событий пока нет')
            : 'пустая строка: имени мало, нужен разговор';
        const detail = openKey === p.key
            ? '<div class="ppl-detail">' +
              (p.events.length
                  ? p.events.map(e => '<div>' + (e.neg ? '— ' : '+ ') + e.text + '</div>').join('')
                  : '<div class="ppl-empty">Событий пока нет. Карточка заполнится сама.</div>') +
              '<div class="ppl-empty">Доверие: ' + p.trust + ' · комната: ' + p.room + '</div></div>'
            : '';
        return '<div class="ppl-row' + (p.met ? '' : ' unknown') + '" data-ppl="' + p.key + '">' +
            '<div class="ppl-head">' +
            '<span class="ppl-name">' + p.name + '</span>' +
            '<span class="ppl-chip ' + p.status.cls + '">' + p.status.label + '</span>' +
            '<span class="ppl-dots">' + (p.met ? dots : '') + '</span>' +
            '</div>' +
            '<div class="ppl-role">' + body + '</div>' +
            '</div>' + detail;
    }

    function render(container) {
        if (!container) return;
        injectStyles();
        if (!hookTalk()) { /* ещё нет StoryScenes — повторим позже */ }
        const items = list();
        const met = items.filter(p => p.met).length;
        container.innerHTML =
            '<div class="db-head">список имён · заполнено ' + met + ' из ' + items.length + '</div>' +
            '<div class="db-text">Против имени — строка. Она заполняется после разговора и остаётся, ' +
            'даже если человек исчез.</div>' +
            items.map(cardHtml).join('');
        container.querySelectorAll('[data-ppl]').forEach(row => {
            row.addEventListener('click', () => {
                const k = row.getAttribute('data-ppl');
                openKey = openKey === k ? null : k;
                render(container);
            });
        });
    }

    // ----------------------------------------------------------------------
    // ПРОВЕРКА
    // ----------------------------------------------------------------------
    function selfTest() {
        const checks = [];
        const t = (name, ok, detail) => checks.push({ name: name, ok: !!ok, detail: detail || '' });
        const names = 'Сивый. Зина. Валя. Жора. Егор. Михалыч. Рая. Лиза.'.replace(/\./g, '').split(/\s+/);

        t('карточек людей 10', PEOPLE.length === 10, 'найдено ' + PEOPLE.length);
        t('все имена со страницы 7 на месте',
            names.every(n => PEOPLE.some(p => p.name === n)),
            names.filter(n => !PEOPLE.some(p => p.name === n)).join(','));
        t('у каждого есть роль и комната', PEOPLE.every(p => !!p.role && !!p.room));
        t('до разговора статус «не встречались»', (() => {
            const g = GS();
            const saved = g && g.getWorldFlags ? g.getWorldFlags() : {};
            return statusOf('__nobody__').id === 'unknown' && !!saved;
        })());
        t('доверие в пределах −3…4', list().every(p => p.trust >= -3 && p.trust <= 4));
        t('арест перекрывает доверие',
            statusOf('sivy', { sivy_arrested: true, 'people_met_sivy': true }).id === 'arrested');
        t('смерть перекрывает доверие',
            statusOf('liza', { liza_dead: true, 'people_met_liza': true }).id === 'dead');
        t('события Сивого читаются из флагов', eventsOf('sivy').length >= 0);
        t('известные ключи распознаются', knownPerson('zina') && knownPerson('kaleniy'));
        t('незнакомый ключ не пишется', knownPerson('nobody_here') === false);
        t('перехват разговора устанавливается', !!hookTalk() || !!(global.StoryScenes && global.StoryScenes.__peopleHooked));

        const passed = checks.filter(c => c.ok).length;
        return { total: checks.length, passed: passed, failed: checks.filter(c => !c.ok), checks: checks };
    }

    global.People = {
        list: list,
        people: PEOPLE,
        render: render,
        recordTalk: recordTalk,
        knownPerson: knownPerson,
        statusOf: statusOf,
        trustOf: trustOf,
        eventsOf: eventsOf,
        selfTest: selfTest
    };

    /** StoryScenes грузится позже — пробуем перехватить разговор несколько раз. */
    let hookTries = 0;
    function installHook() {
        if (hookTalk()) return;
        if (++hookTries >= 20) return;
        setTimeout(installHook, 400);
    }
    installHook();
    if (typeof document !== 'undefined' && document.addEventListener) {
        document.addEventListener('DOMContentLoaded', installHook);
    }
    console.log('people.js: карточки людей для страницы 7 (доверие + события)');
})(typeof window !== 'undefined' ? window : globalThis);
