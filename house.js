/**
 * house.js — восстановление дома (Homescapes-style)
 *
 * Комнаты открываются по очереди: полностью восстановили одну → доступна следующая.
 * На комнату 3–6 «игровых дней» (задачи). Каждая задача = 1–10 ⭐ с match-3.
 * Прогресс: планшет 📋 в доме.
 */
(function (global) {
    'use strict';

    /**
     * Цепочка комнат. Задания часто многоэтапные:
     * stages[] — каждый этап своя стоимость ⭐ (1–10), может отличаться.
     * ⭐ только с match-3 (+1 за уровень).
     */
    const HOUSE_ROOMS = [
        {
            id: 'living_room',
            title: 'Гостиная',
            days: 4,
            jobs: [
                {
                    id: 'liv_clean',
                    name: 'Расчистить гостиную',
                    stages: [
                        { id: 'liv_sweep', name: 'Вынести хлам', stars: 2 },
                        { id: 'liv_walls', name: 'Почистить стены', stars: 3 }
                    ]
                },
                {
                    id: 'liv_furnish',
                    name: 'Обставить гостиную',
                    stages: [
                        { id: 'liv_sofa', name: 'Поставить диван', stars: 5 },
                        { id: 'liv_light', name: 'Провести свет', stars: 4 }
                    ]
                }
            ]
        },
        {
            id: 'kitchen',
            title: 'Кухня',
            days: 3,
            jobs: [
                {
                    id: 'kit_restore',
                    name: 'Восстановить кухню',
                    stages: [
                        { id: 'kit_clean', name: 'Отмыть кухню', stars: 2 },
                        { id: 'kit_table', name: 'Поставить стол', stars: 4 },
                        { id: 'kit_stove', name: 'Плита и вода', stars: 6 }
                    ]
                }
            ]
        },
        {
            id: 'bedroom',
            title: 'Спальня',
            days: 4,
            jobs: [
                {
                    id: 'bed_setup',
                    name: 'Обустроить спальню',
                    stages: [
                        { id: 'bed_clear', name: 'Расчистить угол', stars: 2 },
                        { id: 'bed_bed', name: 'Собрать кровать', stars: 5 },
                        { id: 'bed_wardrobe', name: 'Поставить шкаф', stars: 4 },
                        { id: 'bed_curtains', name: 'Занавески', stars: 3 }
                    ]
                }
            ]
        },
        {
            id: 'corridor',
            title: 'Прихожая',
            days: 3,
            jobs: [
                {
                    id: 'cor_entry',
                    name: 'Привести прихожую в порядок',
                    stages: [
                        { id: 'cor_floor', name: 'Пол', stars: 3 },
                        { id: 'cor_door', name: 'Входная дверь', stars: 7 },
                        { id: 'cor_shelf', name: 'Вешалка', stars: 4 }
                    ]
                }
            ]
        },
        {
            id: 'bathroom',
            title: 'Ванная',
            days: 5,
            jobs: [
                {
                    id: 'bat_build',
                    name: 'Ремонт ванной',
                    stages: [
                        { id: 'bat_tile', name: 'Плитка', stars: 4 },
                        { id: 'bat_pipe', name: 'Трубы', stars: 5 },
                        { id: 'bat_shower', name: 'Душ', stars: 6 },
                        { id: 'bat_mirror', name: 'Зеркало', stars: 3 },
                        { id: 'bat_finish', name: 'Финиш', stars: 2 }
                    ]
                }
            ]
        },
        {
            id: 'toilet',
            title: 'Туалет',
            days: 3,
            jobs: [
                {
                    id: 'toi_fix',
                    name: 'Ремонт туалета',
                    stages: [
                        { id: 'toi_clean', name: 'Санобработка', stars: 3 },
                        { id: 'toi_plumb', name: 'Сантехника', stars: 5 },
                        { id: 'toi_tile', name: 'Отделка', stars: 4 }
                    ]
                }
            ]
        },
        {
            id: 'pantry',
            title: 'Кладовая',
            days: 3,
            jobs: [
                {
                    id: 'pan_job',
                    name: 'Наладить кладовую',
                    stages: [
                        { id: 'pan_clear', name: 'Завалы', stars: 3 },
                        { id: 'pan_shelf', name: 'Стеллажи', stars: 5 },
                        { id: 'pan_goods', name: 'Запасы', stars: 4 }
                    ]
                }
            ]
        },
        {
            id: 'workshop',
            title: 'Мастерская',
            days: 6,
            jobs: [
                {
                    id: 'wrk_shop',
                    name: 'Поднять мастерскую',
                    stages: [
                        { id: 'wrk_space', name: 'Пространство', stars: 3 },
                        { id: 'wrk_bench', name: 'Верстак', stars: 6 },
                        { id: 'wrk_tools', name: 'Инструменты', stars: 5 },
                        { id: 'wrk_light', name: 'Свет', stars: 4 },
                        { id: 'wrk_press', name: 'Станок', stars: 8 },
                        { id: 'wrk_done', name: 'Наладка', stars: 5 }
                    ]
                }
            ]
        }
    ];

    /** Плоский список этапов комнаты (для прогресса) */
    function flattenStages(room) {
        const out = [];
        (room.jobs || []).forEach(job => {
            (job.stages || []).forEach((st, si) => {
                out.push(Object.assign({}, st, {
                    jobId: job.id,
                    jobName: job.name,
                    stageIndex: si,
                    stageTotal: (job.stages || []).length
                }));
            });
        });
        // legacy: room.tasks
        if (!out.length && room.tasks) {
            room.tasks.forEach((t, i) => out.push(Object.assign({}, t, {
                jobId: room.id + '_job',
                jobName: room.title,
                stageIndex: i,
                stageTotal: room.tasks.length
            })));
        }
        return out;
    }

    function getGS() {
        return global.GameState || null;
    }

    function ensureProgress() {
        const gs = getGS();
        if (!gs || !gs._ensureHouseProgress) return null;
        return gs._ensureHouseProgress();
    }

    function getRoomDef(roomId) {
        return HOUSE_ROOMS.find(r => r.id === roomId) || null;
    }

    function getRoomIndex(roomId) {
        return HOUSE_ROOMS.findIndex(r => r.id === roomId);
    }

    function isTaskDone(taskId) {
        const p = ensureProgress();
        if (!p) return false;
        return (p.completedTasks || []).indexOf(taskId) >= 0;
    }

    function isRoomUnlocked(roomId) {
        const p = ensureProgress();
        if (!p) return roomId === 'living_room';
        // не-квартирные локации (улица и т.д.) — не через дом
        if (!getRoomDef(roomId)) return true;
        return (p.unlockedRooms || []).indexOf(roomId) >= 0;
    }

    function isRoomRestored(roomId) {
        const p = ensureProgress();
        if (!p) return false;
        return (p.restoredRooms || []).indexOf(roomId) >= 0;
    }

    function getRoomTaskStats(roomId) {
        const def = getRoomDef(roomId);
        if (!def) return { total: 0, done: 0, days: 0, dayProgress: 0 };
        const stages = flattenStages(def);
        let done = 0;
        stages.forEach(t => { if (isTaskDone(t.id)) done++; });
        const total = stages.length;
        const dayProgress = total ? Math.min(def.days, Math.ceil((done / total) * def.days)) : 0;
        return { total: total, done: done, days: def.days, dayProgress: dayProgress };
    }

    function getActiveRoomTasks() {
        for (let i = 0; i < HOUSE_ROOMS.length; i++) {
            const room = HOUSE_ROOMS[i];
            if (!isRoomUnlocked(room.id)) continue;
            if (isRoomRestored(room.id)) continue;
            return flattenStages(room).map(t => Object.assign({}, t, {
                roomId: room.id,
                roomTitle: room.title,
                done: isTaskDone(t.id)
            }));
        }
        return [];
    }

    function getAllRoomsSummary() {
        return HOUSE_ROOMS.map(room => {
            const st = getRoomTaskStats(room.id);
            return {
                id: room.id,
                title: room.title,
                days: room.days,
                unlocked: isRoomUnlocked(room.id),
                restored: isRoomRestored(room.id),
                done: st.done,
                total: st.total,
                dayProgress: st.dayProgress
            };
        });
    }

    /**
     * Пак §13: у каждой базовой операции три формы оплаты — звёзды, серебро
     * или конкретный комплект материалов. Нельзя требовать и звёзды, и
     * серебро за одну операцию: игрок выбирает одну форму.
     */
    const SILVER_PER_STAR = 120; // паритет пака: 1★ = 120с

    const MATERIAL_KIT = {
        living_room: { plank: 1, cloth: 1 },
        kitchen: { scrap_metal: 2, bolts: 2 },
        bedroom: { cloth: 2, plank: 1 },
        corridor: { plank: 2, bolts: 2 },
        bathroom: { tin_sheet: 1, rubber: 1 },
        toilet: { tin_sheet: 1, rubber: 1 },
        pantry: { plank: 2, hinge: 1 },
        workshop: { scrap_metal: 2, wire: 1 }
    };

    function entriesForCode(code) {
        const gs = getGS();
        const dp = global.DesignPack;
        if (!gs || !dp) return [];
        return gs.getInventory().filter(entry => entry.id && dp.inventoryCode(entry) === code)
            .map(entry => entry.id);
    }

    /** Сколько комплектов есть в рюкзаке: {code: have/need}. */
    function kitStatus(roomId) {
        const kit = MATERIAL_KIT[roomId];
        if (!kit) return { ok: false, items: [] };
        const items = Object.keys(kit).map(code => {
            const have = entriesForCode(code).length;
            return { code: code, need: kit[code], have: have, ok: have >= kit[code] };
        });
        return { ok: items.every(i => i.ok), items: items };
    }

    /** Списать комплект конкретными записями рюкзака (без частичного списания). */
    function spendKit(roomId) {
        const st = kitStatus(roomId);
        if (!st.ok) return { ok: false, reason: 'materials', items: st.items };
        const gs = getGS();
        const ids = [];
        st.items.forEach(i => { ids.push.apply(ids, entriesForCode(i.code).slice(0, i.need)); });
        const removed = gs && gs.consumeInventoryIds ? gs.consumeInventoryIds(ids) : 0;
        if (removed < ids.length) return { ok: false, reason: 'materials', items: st.items };
        return { ok: true };
    }

    /**
     * Выполнить задачу одной из трёх форм оплаты: stars | silver | materials.
     * @returns {{ok, reason?, roomRestored?, nextRoom?, form?, paid?}}
     */
    function completeTask(taskId, form) {
        const gs = getGS();
        const p = ensureProgress();
        if (!gs || !p) return { ok: false, reason: 'no_state' };

        let task = null;
        let room = null;
        let stages = [];
        for (let i = 0; i < HOUSE_ROOMS.length; i++) {
            const r = HOUSE_ROOMS[i];
            const flat = flattenStages(r);
            const t = flat.find(x => x.id === taskId);
            if (t) { task = t; room = r; stages = flat; break; }
        }
        if (!task || !room) return { ok: false, reason: 'unknown_task' };
        if (!isRoomUnlocked(room.id)) return { ok: false, reason: 'locked' };
        if (isTaskDone(taskId)) return { ok: false, reason: 'already' };

        // этапы по порядку внутри комнаты (и внутри задания)
        const idx = stages.findIndex(t => t.id === taskId);
        for (let j = 0; j < idx; j++) {
            if (!isTaskDone(stages[j].id)) {
                return { ok: false, reason: 'order', need: stages[j].name };
            }
        }

        form = form === 'silver' || form === 'materials' ? form : 'stars';
        let paid = 0;
        if (form === 'stars') {
            if (!gs.spendStars(task.stars)) return { ok: false, reason: 'stars', need: task.stars };
            paid = task.stars;
        } else if (form === 'silver') {
            const cost = task.stars * SILVER_PER_STAR;
            if (!gs.spendSilver || !gs.spendSilver(cost)) {
                return { ok: false, reason: 'silver', need: cost };
            }
            paid = cost;
        } else {
            const kit = spendKit(room.id);
            if (!kit.ok) return { ok: false, reason: 'materials', items: kit.items };
        }

        p.completedTasks.push(taskId);
        // декор: связать с мебелью где возможно
        applyTaskDecorReward(room.id, taskId);

        let roomRestored = false;
        let nextRoom = null;
        const st = getRoomTaskStats(room.id);
        if (st.done >= st.total) {
            roomRestored = true;
            if (p.restoredRooms.indexOf(room.id) < 0) p.restoredRooms.push(room.id);
            const ri = getRoomIndex(room.id);
            if (ri >= 0 && ri + 1 < HOUSE_ROOMS.length) {
                nextRoom = HOUSE_ROOMS[ri + 1];
                if (p.unlockedRooms.indexOf(nextRoom.id) < 0) {
                    p.unlockedRooms.push(nextRoom.id);
                }
                if (gs.unlockLocation) gs.unlockLocation(nextRoom.id);
            }
        }

        if (gs._saveHouseProgress) gs._saveHouseProgress(p);
        if (gs._refreshHUD) gs._refreshHUD();

        return {
            ok: true,
            form: form,
            paid: paid,
            task: task,
            room: room,
            roomRestored: roomRestored,
            nextRoom: nextRoom,
            dayProgress: getRoomTaskStats(room.id).dayProgress,
            days: room.days
        };
    }

    function applyTaskDecorReward(roomId, taskId) {
        const gs = getGS();
        if (!gs || !gs.buyDecorLevel) return;
        const map = {
            liv_sofa: ['living_room', 'sofa', 1],
            kit_table: ['kitchen', 'kitchen_set', 1],
            kit_stove: ['kitchen', 'kitchen_set', 2],
            bed_bed: ['bedroom', 'bed', 1],
            bed_wardrobe: ['bedroom', 'wardrobe', 1],
            cor_door: ['corridor', 'entrance_door', 1],
            bat_shower: ['bathroom', 'shower', 1],
            toi_plumb: ['toilet', 'toilet_plumbing', 1],
            pan_shelf: ['pantry', 'shelves', 1],
            wrk_bench: ['workshop', 'workbench', 1],
            wrk_press: ['workshop', 'ammo_press', 1]
        };
        const m = map[taskId];
        if (!m) return;
        const owned = gs.getDecorOwned(m[0], m[1]) || 0;
        if (owned < m[2]) gs.buyDecorLevel(m[0], m[1], m[2]);
        if (m[0] === 'corridor' && m[1] === 'entrance_door' && gs.setWorldFlag) {
            gs.setWorldFlag('doorRepaired', true);
        }
    }

    // ---------- Tablet UI ----------
    function openTablet() {
        const overlay = document.getElementById('overlayHouseTablet');
        renderTablet();
        if (overlay) overlay.classList.remove('hidden');
    }

    function closeTablet() {
        const overlay = document.getElementById('overlayHouseTablet');
        if (overlay) overlay.classList.add('hidden');
    }

    function renderTablet() {
        const list = document.getElementById('houseTabletList');
        const summary = document.getElementById('houseTabletSummary');
        const starsEl = document.getElementById('houseTabletStars');
        const gs = getGS();
        if (starsEl && gs) starsEl.textContent = '⭐ ' + (gs.getStars() || 0);

        const rooms = getAllRoomsSummary();
        const restored = rooms.filter(r => r.restored).length;
        if (summary) {
            summary.textContent = 'Комнаты: ' + restored + ' / ' + rooms.length + ' восстановлено';
        }

        if (!list) return;
        list.innerHTML = '';

        rooms.forEach(room => {
            const block = document.createElement('div');
            block.className = 'house-room-block' +
                (room.restored ? ' is-restored' : '') +
                (room.unlocked && !room.restored ? ' is-active' : '') +
                (!room.unlocked ? ' is-locked' : '');

            let status = '🔒 Закрыта';
            if (room.restored) status = '✅ Восстановлена';
            else if (room.unlocked) status = '🔧 В работе · день ' + room.dayProgress + '/' + room.days;

            block.innerHTML =
                '<div class="house-room-head">' +
                '<span class="house-room-title">' + room.title + '</span>' +
                '<span class="house-room-status">' + status + '</span>' +
                '</div>' +
                '<div class="house-room-bar"><i style="width:' +
                (room.total ? Math.round(100 * room.done / room.total) : 0) +
                '%"></i></div>';

            if (room.unlocked && !room.restored) {
                const def = getRoomDef(room.id);
                const tasksWrap = document.createElement('div');
                tasksWrap.className = 'house-tasks';
                const flat = flattenStages(def);
                // Группируем по job
                const byJob = {};
                flat.forEach(st => {
                    if (!byJob[st.jobId]) byJob[st.jobId] = { name: st.jobName, stages: [] };
                    byJob[st.jobId].stages.push(st);
                });
                Object.keys(byJob).forEach(jid => {
                    const job = byJob[jid];
                    const jobDone = job.stages.every(s => isTaskDone(s.id));
                    const jobHead = document.createElement('div');
                    jobHead.className = 'house-job-head' + (jobDone ? ' done' : '');
                    const doneN = job.stages.filter(s => isTaskDone(s.id)).length;
                    jobHead.innerHTML =
                        '<span class="house-job-title">' + (jobDone ? '✅ ' : '🕵️ ') + job.name + '</span>' +
                        '<span class="house-job-prog">' + doneN + '/' + job.stages.length + ' эт.</span>';
                    tasksWrap.appendChild(jobHead);

                    job.stages.forEach((t, ti) => {
                        const done = isTaskDone(t.id);
                        const prevOk = ti === 0 || isTaskDone(job.stages[ti - 1].id);
                        // глобальный порядок: предыдущий этап в flat
                        const flatIdx = flat.findIndex(x => x.id === t.id);
                        const globalPrevOk = flatIdx === 0 || isTaskDone(flat[flatIdx - 1].id);
                        const canDo = !done && prevOk && globalPrevOk;
                        const row = document.createElement('div');
                        row.className = 'house-task' + (done ? ' done' : '') + (!canDo && !done ? ' locked' : '');
                        row.innerHTML =
                            '<span class="house-task-name">' +
                            (done ? '✅ ' : '☐ ') +
                            'Эт. ' + (ti + 1) + '/' + job.stages.length + ': ' + t.name +
                            '</span>' +
                            '<span class="house-task-cost">⭐ ' + t.stars + '</span>';
                        if (canDo) {
                            const pay = document.createElement('span');
                            pay.className = 'house-task-pay';
                            pay.style.display = 'inline-flex';
                            pay.style.gap = '4px';
                            const gsNow = getGS();
                            const kit = kitStatus(room.id);
                            const make = (label, form, title, enabled) => {
                                const b = document.createElement('button');
                                b.type = 'button';
                                b.className = 'house-task-btn';
                                b.textContent = label;
                                b.title = title;
                                b.setAttribute('data-pay', form);
                                if (enabled === false) b.disabled = true;
                                b.addEventListener('click', () => {
                                    const res = completeTask(t.id, form);
                                    handleCompleteResult(res);
                                    renderTablet();
                                    if (global.MetaEngine && global.MetaEngine.renderRoom) {
                                        global.MetaEngine.renderRoom();
                                    }
                                });
                                pay.appendChild(b);
                            };
                            const starsNow = gsNow && gsNow.getStars ? gsNow.getStars() : 0;
                            const silverNow = gsNow && gsNow.getSilver ? gsNow.getSilver() : 0;
                            const kitText = MATERIAL_KIT[room.id]
                                ? Object.keys(MATERIAL_KIT[room.id]).map(k => k + ' ×' + MATERIAL_KIT[room.id][k]).join(', ')
                                : 'нет комплекта';
                            make('⭐ ' + t.stars, 'stars', 'Оплатить звёздами', starsNow >= t.stars);
                            make('🪙 ' + (t.stars * SILVER_PER_STAR), 'silver', 'Оплатить серебром',
                                silverNow >= t.stars * SILVER_PER_STAR);
                            make('🔩', 'materials', 'Комплект: ' + kitText, kit.ok);
                            row.appendChild(pay);
                        }
                        tasksWrap.appendChild(row);
                    });
                });
                block.appendChild(tasksWrap);
            } else if (!room.unlocked) {
                const hint = document.createElement('div');
                hint.className = 'house-room-hint';
                hint.textContent = 'Откроется после полной восстановления предыдущей комнаты';
                block.appendChild(hint);
            }

            list.appendChild(block);
        });
    }

    function handleCompleteResult(res) {
        const toast = document.getElementById('toast');
        const show = (msg) => {
            if (!toast) return;
            toast.textContent = msg;
            toast.classList.add('show');
            setTimeout(() => toast.classList.remove('show'), 2200);
        };
        if (!res || !res.ok) {
            if (res && res.reason === 'stars') show('Недостаточно звёзд ⭐ (нужно ' + res.need + ')');
            else if (res && res.reason === 'silver') show('Не хватает серебра 🪙 (нужно ' + res.need + ' г)');
            else if (res && res.reason === 'materials') show('Не хватает материалов 🔩: ' +
                (res.items || []).filter(i => !i.ok).map(i => i.code + ' ' + i.have + '/' + i.need).join(', '));
            else if (res && res.reason === 'order') show('Сначала: ' + res.need);
            else if (res && res.reason === 'already') show('Уже сделано');
            else show('Нельзя выполнить задачу');
            return;
        }
        const stageHint = (res.task.stageTotal > 1)
            ? ' (этап ' + (res.task.stageIndex + 1) + '/' + res.task.stageTotal + ')'
            : '';
        const price = res.form === 'silver' ? ('−' + res.paid + ' г') :
            res.form === 'materials' ? 'комплект материалов' : ('−' + res.task.stars + '⭐');
        show('✅ ' + res.task.name + stageHint + ' (' + price + ')');
        if (res.roomRestored) {
            setTimeout(() => {
                show('🏡 ' + res.room.title + ' восстановлена!' +
                    (res.nextRoom ? (' Открыта: ' + res.nextRoom.title) : ''));
            }, 700);
        }
    }

    function bindUI() {
        const btn = document.getElementById('btnHouseTablet');
        if (btn) btn.addEventListener('click', openTablet);
        const close = document.getElementById('btnCloseHouseTablet');
        if (close) close.addEventListener('click', closeTablet);
        const ov = document.getElementById('overlayHouseTablet');
        if (ov) {
            ov.addEventListener('click', (e) => {
                if (e.target === ov) closeTablet();
            });
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', bindUI);
    } else {
        bindUI();
    }

    global.HouseSystem = {
        HOUSE_ROOMS: HOUSE_ROOMS,
        getRoomDef: getRoomDef,
        isRoomUnlocked: isRoomUnlocked,
        isRoomRestored: isRoomRestored,
        isTaskDone: isTaskDone,
        getRoomTaskStats: getRoomTaskStats,
        getActiveRoomTasks: getActiveRoomTasks,
        getAllRoomsSummary: getAllRoomsSummary,
        completeTask: completeTask,
        kitStatus: kitStatus,
        materials: MATERIAL_KIT,
        silverPerStar: SILVER_PER_STAR,
        openTablet: openTablet,
        closeTablet: closeTablet,
        renderTablet: renderTablet
    };
})(typeof window !== 'undefined' ? window : globalThis);
