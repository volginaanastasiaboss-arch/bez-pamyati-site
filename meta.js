// ================================================
// meta.js — движок локаций: квартира, мир, мебель, поиск
// ================================================

(function() {
    const hideoutRoomTitle = document.getElementById('hideoutRoomTitle');
    const roomBgLayer = document.getElementById('roomBgLayer');
    const hotspotsContainer = document.getElementById('hotspotsContainer');
    const inventorySlots = document.getElementById('inventorySlots');
    const overlayUpgradeSelector = document.getElementById('overlayUpgradeSelector');
    const upgradeItemTitle = document.getElementById('upgradeItemTitle');
    const upgradeOptionsList = document.getElementById('upgradeOptionsList');
    const btnCancelUpgrade = document.getElementById('btnCancelUpgrade');

    const roomPassages = document.getElementById('roomPassages');
    const passageList = document.getElementById('roomPassageList');

    function passageLabel(hs) {
        if (hs.type === 'gated_door') return 'В подъезд';
        const title = getLoc(hs.targetRoom)?.title || hs.label || 'Проход';
        if (/^Подъезд · /.test(title)) return title.replace('Подъезд · ', '');
        if (/^(Аномалия|Северная цитадель|Южный бастион|Мукомольный завод|Восточные склады|Западный редут|Подземный узел|Старый порт) · /.test(title))
            return title.split(' · ').slice(1).join(' · ');
        return title;
    }

    function renderPassages(room) {
        if (!roomPassages || !passageList) return;
        const spots = room.hotspots.filter(hs => hs.targetRoom);
        roomPassages.hidden = !spots.length;
        passageList.replaceChildren();
        for (const hs of spots) {
            const button = document.createElement('button');
            button.type = 'button';
            button.dataset.passage = hs.id;
            const locked = hs.type === 'gated_door' && !evaluateDoor(hs).openable;
            button.textContent = (locked ? '🔒 ' : '') + passageLabel(hs);
            button.addEventListener('click', () => {
                roomPassages.open = false;
                handleHotspotClick(hs, room.id);
            });
            passageList.appendChild(button);
        }
    }

    function backgroundMap(frame) {
        const content = document.getElementById('roomContent');
        if (!frame || !content?.clientWidth || !content.clientHeight) return null;
        const [w, h] = frame;
        const scale = Math.max(content.clientWidth / w, content.clientHeight / h);
        const sx = w * scale / content.clientWidth;
        const sy = h * scale / content.clientHeight;
        return { sx, sy, ox: (1 - sx) * 50, oy: (1 - sy) * 50 };
    }

    /** Подвести панораму к двери или находке по нажатию на указатель сюжета. */
    function revealHotspot(id) {
        const spot = hotspotsContainer?.querySelector('[data-spot-id="' + CSS.escape(id) + '"]');
        const viewport = document.getElementById('hideoutViewport');
        const content = document.getElementById('roomContent');
        if (!spot || !viewport || !content) return false;
        const center = spot.offsetLeft + (spot.matches('.world-passage') ? 0 : spot.offsetWidth / 2);
        content.style.left = Math.min(0, Math.max(viewport.clientWidth - content.clientWidth,
            viewport.clientWidth / 2 - center)) + 'px';
        spot.classList.add('passage-highlight');
        setTimeout(() => spot.classList.remove('passage-highlight'), 2200);
        return true;
    }

    let pendingUpgradeHotspot = null;
    let pendingUpgradeRoomId = null;

    function getLoc(id) {
        if (window.WorldDB) return window.WorldDB.getLocation(id);
        return null;
    }

    function showToast(msg) {
        const toast = document.getElementById('toast');
        if (toast) {
            toast.textContent = msg;
            toast.classList.add('show');
            setTimeout(() => toast.classList.remove('show'), 2000);
        }
    }

    function travelTo(roomId, toastMsg) {
        if (!window.GameState) return;
        const loc = getLoc(roomId);
        if (!loc) {
            showToast("Локация недоступна.");
            return;
        }
        const origin = window.GameState.getActiveRoom();
        // Система ремонта дома убрана — комнаты открываются свободно
        window.GameState.unlockLocation(roomId);
        if (window.GameState.setActiveRoom(roomId) === false) {
            showToast("Комната ещё закрыта.");
            return;
        }

        // флаги прогресса
        if (loc.zone === "street") window.GameState.setWorldFlag("streetAccess", true);
        if (loc.zone === "anomaly") window.GameState.setWorldFlag("anomalyAccess", true);
        if (loc.fortId) window.GameState.unlockFortress(loc.fortId);

        // Сначала устанавливаем панораму, затем ставим точки поверх видимой области.
        const content = document.getElementById('roomContent');
        if (content) content.style.left = "0px";
        if (roomPassages) roomPassages.open = false;
        renderRoom();
        const back = loc.hotspots.find(spot => spot.targetRoom === origin);
        if (back) revealHotspot(back.id);
        showToast(toastMsg || ("→ " + loc.title));

        // Сюжет: дошли до локации — если история ждёт здесь, сцена запустится сама
        if (window.StoryScenes && window.StoryScenes.onEnter) {
            window.StoryScenes.onEnter(roomId);
        }
    }


    // ------------------------------------------------------------------
    // Развод перекрывающихся зон: портал-«подпись» 42×42 px сидит поверх
    // предмета/персонажа, и предмет нельзя взять. Сдвигаем только предмет
    // (или NPC), портал остаётся на своей двери.
    // ------------------------------------------------------------------
    function deCollideHotspots(list) {
        const rect = (h) => ({
            x: h.x, y: h.y,
            w: Math.max(h.w || 8, 11),
            h: Math.max(h.h || 10, 11)
        });
        const overlap = (a, b) => {
            const ix = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
            const iy = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
            return (ix * iy) / Math.max(1, a.w * a.h);
        };
        const passages = (list || []).filter((h) => h.targetRoom).map(rect);
        if (!passages.length) return list;
        const candidates = [[0, 0], [12, 0], [-12, 0], [0, 11], [0, -11], [12, 9], [-12, 9], [12, -9], [-12, -9], [16, 0], [-16, 0]];
        return (list || []).map((h) => {
            if (h.targetRoom) return h;
            const base = rect(h);
            const worst = Math.max(...passages.map((p) => overlap(base, p)));
            if (worst <= 0.35) return h;
            for (const [dx, dy] of candidates) {
                if (!dx && !dy) continue;
                const nx = Math.max(2, Math.min(96 - base.w, (h.x || 0) + dx));
                const ny = Math.max(2, Math.min(96 - base.h, (h.y || 0) + dy));
                const moved = { ...base, x: nx, y: ny };
                const after = Math.max(...passages.map((p) => overlap(moved, p)));
                if (after <= 0.2) {
                    return { ...h, x: nx, y: ny };
                }
            }
            return h;
        });
    }
    // ------------------------------------------------------------------
    // RENDER
    // ------------------------------------------------------------------
    function renderRoom() {
        if (!window.GameState) return;
        let currentRoomId = window.GameState.getActiveRoom() || "living_room";
        let roomData = getLoc(currentRoomId);
        // Сейв мог указывать на удалённую/битую локацию
        if (!roomData) {
            console.warn("meta: нет локации", currentRoomId, "→ living_room");
            currentRoomId = "living_room";
            if (window.GameState._forceActiveRoom) window.GameState._forceActiveRoom(currentRoomId);
            else window.GameState.setActiveRoom(currentRoomId);
            roomData = getLoc(currentRoomId);
            if (!roomData) return;
        }

        if (hideoutRoomTitle) {
            const zone = window.WorldDB && window.WorldDB.getZone(roomData.zone);
            const zoneTitle = zone ? zone.title + " · " : "";
            hideoutRoomTitle.textContent = zoneTitle + roomData.title;
            hideoutRoomTitle.style.display = "block";
        }

        if (roomBgLayer) {
            roomBgLayer.style.backgroundImage = `url('images/${roomData.background}?v=18')`;
            // danger tint
            roomBgLayer.style.filter = roomData.danger >= 2
                ? "saturate(0.7) contrast(1.05)"
                : roomData.danger === 1
                    ? "saturate(0.85)"
                    : "none";
        }

        // danger badge on screen
        updateLocationChrome(roomData);

        if (hotspotsContainer) {
            hotspotsContainer.innerHTML = "";
            // Точная привязка к фону: если локация задаёт bgW/bgH (реальный размер
            // фоновой картинки), координаты хотспотов интерпретируются как % от КАРТИНКИ.
            // Пересчитываем их в % контейнера с учётом cover-масштабирования фона
            // (background-size: cover), иначе при высоте окна ≠ 16:9 точки на фоне
            // расходятся с кнопками.
            const bgMap = backgroundMap(roomData.bgW ? [roomData.bgW, roomData.bgH] : null);
            const passageMap = backgroundMap(window.WorldDB.passageFrame(roomData.background));
            const npcFigures = [];
            // Вещи пака лежат в комнате отдельными находками (supplies.js)
            const extraHotspots = []
                .concat(window.Supplies && window.Supplies.hotspots ? window.Supplies.hotspots(currentRoomId) : [])
                .concat(window.HatchEvent && window.HatchEvent.hotspots ? window.HatchEvent.hotspots(currentRoomId) : [])
                .concat(window.MiniGames && window.MiniGames.hotspots ? window.MiniGames.hotspots(currentRoomId) : []);
            deCollideHotspots((roomData.hotspots || []).concat(extraHotspots)).forEach(hs => {
                if (hs.type === "collectible" && window.GameState.isCollectibleCollected(hs.id)) return;
                if (hs.type === "search" && (!hs.loot || window.GameState.isSpotSearched(hs.id))) return;
                if (hs.loot?.itemId === "apartment_keys" && window.GameState.hasItem("apartment_keys")) return;
                // Ремонт декора убран — upgrade-хотспоты не отображаем и не рендерим
                if (hs.type === "upgrade") return;

                let hx = hs.x, hy = hs.y, hw = (hs.w || 8), hh = (hs.h || 10);
                const pixelMode = !!hs.pixel;
                const isPassage = !!hs.targetRoom;
                const projection = isPassage || hs.backgroundAnchor ? passageMap : bgMap;
                if (!pixelMode && projection) {
                    hx = projection.ox + hx * projection.sx;
                    hy = projection.oy + hy * projection.sy;
                    hw = hw * projection.sx;
                    hh = hh * projection.sy;
                }

                const hsEl = document.createElement(isPassage ? "button" : "div");
                hsEl.className = "hotspot type-" + hs.type;
                hsEl.dataset.spotId = hs.id;
                if (isPassage) {
                    hsEl.type = 'button';
                    hsEl.classList.add('world-passage');
                    if (hs.passageEdge) hsEl.classList.add('passage-edge');
                    hsEl.style.left = Math.max(3, Math.min(97, hx + hw / 2)) + '%';
                    hsEl.style.top = Math.max(12, Math.min(86, hy + hh / 2)) + '%';
                    const label = passageLabel(hs);
                    const locked = hs.type === 'gated_door' && !evaluateDoor(hs).openable;
                    hsEl.title = locked ? evaluateDoor(hs).title : label;
                    hsEl.setAttribute('aria-label', label);
                    if (locked) hsEl.classList.add('door-locked');
                    const badge = document.createElement('span');
                    badge.className = 'passage-sign';
                    badge.setAttribute('aria-hidden', 'true');
                    if (locked) badge.textContent = '🔒';
                    else badge.dataset.direction = hs.passageEdge ? (hx + hw / 2 < 50 ? 'left' : 'right') : 'up';
                    hsEl.append(badge);
                    appendLabel(hsEl, label);
                } else {
                    hsEl.style.left = pixelMode ? (hs.px | 0) + 'px' : hx + '%';
                    hsEl.style.top = pixelMode ? (hs.py | 0) + 'px' : hy + '%';
                    hsEl.style.width = pixelMode ? '92px' : hw + '%';
                    hsEl.style.height = pixelMode ? '66px' : hh + '%';
                }

                if (isPassage) {
                    hsEl.addEventListener('click', () => handleHotspotClick(hs, currentRoomId));
                    hotspotsContainer.append(hsEl);
                    return;
                }
                if (hs.type === "collectible") {
                    hsEl.title = hs.itemName || "Находка";
                    if (!addItemArt(hsEl, hs.itemName)) appendLabel(hsEl, hs.label || "✨");
                } else if (hs.type === "minigame") {
                    hsEl.title = hs.title || "Мини-игра";
                    hsEl.classList.add("type-minigame");
                    appendLabel(hsEl, hs.label || "🎮");
                } else if (hs.type === "hatch") {
                    hsEl.title = hs.label || "Люк";
                    hsEl.classList.add("type-hatch");
                    appendLabel(hsEl, "🕳");
                } else if (hs.type === "search") {
                    hsEl.title = (hs.loot && hs.loot.itemName) || hs.label || "Обыскать";
                    hsEl.classList.add("type-search");
                    if (!addItemArt(hsEl, hs.loot && hs.loot.itemName)) appendLabel(hsEl, "🔍");
                } else if (hs.type === "npc") {
                    hsEl.title = (hs.label || "Человек") + " — поговорить";
                    hsEl.classList.add("type-npc");
                    if (hs.npc) hsEl.dataset.npc = hs.npc;
                    // Фигура персонажа — отдельный элемент, стоит на «полу» комнаты,
                    // поэтому её размер и посадка не зависят от рамки хотспота.
                    if (hs.npc) {
                        const fig = makeNpcFigure(hs, hx + hw / 2, currentRoomId);
                        if (fig) {
                            hsEl.classList.add("npc-with-art");
                            npcFigures.push(fig);
                        }
                    }
                    appendLabel(hsEl, hs.label || "🧍");
                }

                hsEl.addEventListener("click", () => handleHotspotClick(hs, currentRoomId));
                hotspotsContainer.appendChild(hsEl);
            });
            npcFigures.forEach(fig => hotspotsContainer.appendChild(fig));
            // Фигуры стоят на нижней кромке видимой части комнаты:
            // поднимаем их над нижней навигацией, иначе ступни уходят под панель.
            if (npcFigures.length) {
                const contBottom = hotspotsContainer.getBoundingClientRect().bottom;
                const footer = document.querySelector("#screenHideout .screen-navigation");
                const overlap = footer
                    ? Math.max(0, Math.round(contBottom - footer.getBoundingClientRect().top))
                    : 0;
                npcFigures.forEach(fig => { fig.style.bottom = overlap + "px"; });
            }
        }

        renderPassages(roomData);
        renderInventory();
        if (window.Cutscenes && window.Cutscenes.check) {
            try { window.Cutscenes.check(currentRoomId); } catch (e) { /* сцена не должна ломать комнату */ }
        }
        if (window.MapEngine && window.MapEngine.onLocationChanged) {
            window.MapEngine.onLocationChanged(currentRoomId, roomData);
        }
    }

    /**
     * Фигура персонажа в комнате: картинка char_<ключ>.webp с прозрачным фоном,
     * прижата к нижней кромке комнаты, подпись — у ног.
     */
    function makeNpcFigure(hs, centerPct, roomId) {
        if (!hs.npc) return null;
        const artUrl = `images/char_${hs.npc}.webp?v=17`;
        const fig = document.createElement("div");
        fig.className = "npc-figure";
        fig.dataset.npc = hs.npc;
        fig.style.left = centerPct + "%";
        fig.title = (hs.label || "Человек") + " — поговорить";

        const img = document.createElement("img");
        img.className = "npc-figure-img";
        img.alt = hs.label || "";
        img.src = artUrl;
        img.draggable = false;

        const label = document.createElement("span");
        label.className = "npc-figure-label";
        label.textContent = hs.label || "";

        img.addEventListener("error", () => {
            fig.remove();
            const marker = hotspotsContainer.querySelector('.hotspot.type-npc[data-npc="' + hs.npc + '"]');
            if (marker) marker.classList.remove("npc-with-art");
        });
        fig.addEventListener("click", () => handleHotspotClick(hs, roomId));

        // Подсказка-обучение: подсвечиваем только первого встреченного персонажа,
        // пока игрок ни разу не нажал ни одного NPC.
        if (window.GameState && window.GameState.getWorldFlags) {
            const flags = window.GameState.getWorldFlags() || {};
            if (!flags.npcTalkHint) {
                fig.classList.add("npc-hint");
                fig.addEventListener("click", () => {
                    fig.classList.remove("npc-hint");
                    window.GameState.setWorldFlag("npcTalkHint", true);
                    if (window.GameState.save) window.GameState.save();
                }, { once: true });
            }
        }

        fig.appendChild(img);
        if (hs.label) fig.appendChild(label);
        return fig;
    }

    /**
     * Картинка предмета вместо пунктирной рамки: если для названия есть ассет
     * (items.js), зона поиска/находки показывает сам предмет.
     * Возвращает true, если картинка поставлена.
     */
    function addItemArt(el, itemName) {
        if (!itemName) return false;
        const icons = window.ItemIcons;
        const src = icons && icons.file ? icons.file(itemName) : null;
        if (!src) return false;
        const img = document.createElement("img");
        img.className = "hotspot-item";
        img.src = src;
        img.alt = "";
        img.draggable = false;
        img.decoding = "sync";
        img.loading = "eager";
        img.addEventListener("error", () => {
            img.remove();
            el.classList.remove("has-item");
            if (el.classList.contains("type-search")) appendLabel(el, "🔍");
        });
        el.classList.add("has-item");
        el.appendChild(img);
        return true;
    }

    function appendLabel(el, text) {
        const span = document.createElement("span");
        span.className = "hotspot-label";
        span.textContent = text;
        el.appendChild(span);
    }


    function updateObjectiveStrip() {
        const el = document.getElementById("locationObjective");
        if (!el) return;
        const gs = window.GameState;
        if (!gs || !gs.getWorldFlags) { el.classList.add("hidden"); return; }

        let text = "";
        const flags = gs.getWorldFlags() || {};
        if (!flags.doorUnlocked) {
            text = "📜 Найди 🔑 ключи (крючок у двери в ванной) и открой дверь в прихожей";
        } else if (!flags.streetAccess) {
            text = "📜 Спустись по подъезду и выйди во двор";
        } else if (!flags.anomalyAccess) {
            text = "📜 Доберись до КПП и войди в аномальную зону";
        } else if (window.Quests && window.Quests.all) {
            const chains = window.Quests.all() || [];
            for (const c of chains) {
                const step = (c.steps || []).find(x => x.available);
                if (step && step.desc) { text = "📜 " + c.title + ": " + step.desc; break; }
            }
            if (!text) text = "📜 Все задания закрыты · выбери пин на карте";
        }

        el.textContent = text;
        el.classList.toggle("hidden", !text);
    }

    function updateLocationChrome(roomData) {
        let badge = document.getElementById("locationDangerBadge");
        if (!badge) {
            badge = document.createElement("div");
            badge.id = "locationDangerBadge";
            badge.className = "location-danger-badge";
            const screen = document.getElementById("screenHideout");
            if (screen) screen.insertBefore(badge, screen.firstChild);
        }
        if (roomData.danger >= 2) {
            badge.textContent = "☢ Опасная зона";
            badge.className = "location-danger-badge danger-high";
            badge.classList.remove("hidden");
        } else if (roomData.danger === 1) {
            badge.textContent = "⚠ Пограничье";
            badge.className = "location-danger-badge danger-mid";
            badge.classList.remove("hidden");
        } else {
            badge.className = "location-danger-badge hidden";
            badge.textContent = "";
        }

        // Цель задания прямо в комнате: на карте она есть, но игрок сначала
        // оказывается в комнате и не понимает, что делать дальше.
        updateObjectiveStrip();

        // Охота только через глобальную кнопку «Играть» (не дублируем здесь)
        const huntBtn = document.getElementById("btnHuntHere");
        if (huntBtn) huntBtn.style.display = "none";
    }

    function evaluateDoor(hs) {
        const flags = window.GameState.getWorldFlags();
        const decorOk = !hs.requireDecor ||
            (window.GameState.getDecorOwned
                ? window.GameState.getDecorOwned(hs.requireDecor.room, hs.requireDecor.item)
                : window.GameState.getDecorLevel(hs.requireDecor.room, hs.requireDecor.item)
            ) >= (hs.requireDecor.min || 1);
        const hasKeys = !hs.requireItem || window.GameState.hasItem(hs.requireItem);
        const already = flags[hs.unlockFlag];

        if (!decorOk) {
            return { openable: false, reason: "repair", title: hs.lockedMsgs.needRepair };
        }
        if (!hasKeys && !already) {
            return { openable: false, reason: "keys", title: hs.lockedMsgs.needKeys };
        }
        return { openable: true, reason: "ok", title: already ? "Выход в подъезд" : hs.lockedMsgs.ok };
    }

    // ------------------------------------------------------------------
    // CLICKS
    // ------------------------------------------------------------------
    function handleHotspotClick(hs, currentRoomId) {
        if (hs.type === "npc") {
            if (window.StoryScenes) window.StoryScenes.talk(hs.npc, hs.label);
            return;
        }

        if (hs.type === "portal") {
            if (!hs.targetRoom || !getLoc(hs.targetRoom)) {
                showToast("Переход недоступен (локация не найдена).");
                return;
            }
            travelTo(hs.targetRoom, hs.label ? ("→ " + hs.label) : undefined);
            return;
        }

        if (hs.type === "collectible") {
            const id = hs.itemId || hs.id;
            askItemAction({
                itemName: hs.itemName,
                where: hs.where,
                fallbackIcon: hs.label,
                onTake: function () {
                    const code = hs.itemCode || window.Supplies?.authoredItemCode(hs.id);
                    window.GameState.addInventoryItem(id, hs.itemName, code);
                    window.GameState.markCollected(hs.id);
                    if (id !== hs.id) window.GameState.markCollected(id);
                    showToast(hs.toastMsg || "Предмет добавлен!");
                    renderRoom();
                    notifyStoryItem(hs.id);
                },
                onLeave: function () {
                    showToast("Оставил. Вещь останется здесь.");
                    renderRoom();
                }
            });
            return;
        }

        if (hs.type === "minigame") {
            if (window.MiniGames) window.MiniGames.open(hs.gameId);
            return;
        }
        if (hs.type === "hatch") {
            if (window.HatchEvent) window.HatchEvent.open(currentRoomId);
            return;
        }
        if (hs.type === "search") {
            doSearch(hs);
            return;
        }

        if (hs.type === "gated_door") {
            const st = evaluateDoor(hs);
            if (!st.openable) {
                showToast(st.title);
                return;
            }
            const flags = window.GameState.getWorldFlags();
            if (!flags[hs.unlockFlag]) {
                window.GameState.setWorldFlag(hs.unlockFlag, true);
                // ключи остаются — можно открывать снова
                showToast(hs.lockedMsgs.ok);
            }
            window.GameState.unlockLocation(hs.targetRoom);
            travelTo(hs.targetRoom, "Вы выходите в подъезд...");
            return;
        }

        if (hs.type === "fortress_gate") {
            window.GameState.unlockFortress(hs.fortId);
            window.GameState.unlockLocation(hs.targetRoom);
            travelTo(hs.targetRoom, "Проходите КПП: " + (hs.label || "крепость"));
            return;
        }
    }

    function doSearch(hs) {
        if (window.GameState.isSpotSearched(hs.id)) {
            showToast("Здесь уже всё обыскано.");
            return;
        }
        if (hs.loot && hs.loot.itemId) {
            takeFromSpot(hs);
            return;
        }
        window.GameState.markSpotSearched(hs.id);
        showToast("Пусто. Только пыль и разочарование.");
        renderRoom();
        notifyStoryItem(hs.id);
    }

    /** Находка из обыска: сначала плашка с картинкой, потом решение игрока */
    function takeFromSpot(hs) {
        const loot = hs.loot;
        askItemAction({
            itemName: loot.itemName,
            where: hs.where,
            onTake: function () {
                window.GameState.markSpotSearched(hs.id);
                const code = window.Supplies?.authoredItemCode(hs.id);
                window.GameState.addInventoryItem(loot.itemId, loot.itemName, code);
                showToast(loot.toastMsg || ("Найдено: " + loot.itemName));
                renderRoom();
                notifyStoryItem(hs.id);
            },
            onLeave: function () {
                showToast("Оставил. Можно вернуться и забрать.");
                renderRoom();
            }
        });
    }

    /** «🔫 Пистолет» → «Пистолет»: на плашке картинка, эмодзи не нужен */
    function cleanItemName(name) {
        return String(name || "Предмет").replace(/^[^0-9A-Za-zА-Яа-яЁё]+/, "").trim() || "Предмет";
    }

    /**
     * Плашка «Что с ним сделать?» для любой находки.
     * opts: { itemName, onTake(), onLeave() }
     */
    function askItemAction(opts) {
        if (!window.ItemActions) { opts.onTake(); return; }
        window.ItemActions.ask({
            title: cleanItemName(opts.itemName),
            itemName: opts.itemName,
            text: opts.where ? "Лежит " + opts.where + "." : "Что сделать с предметом?",
            fallbackIcon: opts.fallbackIcon,
            options: [
                { key: "take", label: "Забрать с собой" },
                { key: "leave", label: "Оставить здесь" }
            ],
            onPick: function (key) {
                if (key === "take") opts.onTake(); else opts.onLeave();
            }
        });
    }

    /** Сюжет ждёт, пока игрок разберётся с вещами в комнате */
    function notifyStoryItem(spotId) {
        if (window.StoryScenes && window.StoryScenes.onItemCollected) {
            window.StoryScenes.onItemCollected(spotId);
        }
    }

    // ------------------------------------------------------------------
    // FURNITURE — установка ⭐ / смена вида (удержание)
    // Место в комнате фиксировано (wiki Homescapes).
    // ------------------------------------------------------------------
    const DECOR_HOLD_MS = 480;

    function getDecorRoomFor(hs, currentRoomId) {
        if (hs.itemKey === "entrance_door") return "corridor";
        return hs.requireDecorRoom || currentRoomId;
    }

    /**
     * Короткий тап: ещё не установлено → установка.
     * Удержание (~0.5 с): после установки → смена внешнего вида.
     */
    function bindDecorHold(hsEl, hs, currentRoomId, owned) {
        let timer = null;
        let holdFired = false;
        let startX = 0, startY = 0;

        const clear = () => {
            if (timer) { clearTimeout(timer); timer = null; }
            hsEl.classList.remove("decor-holding");
        };

        const onDown = (e) => {
            holdFired = false;
            const pt = e.touches ? e.touches[0] : e;
            startX = pt.clientX;
            startY = pt.clientY;
            if (owned > 0) {
                hsEl.classList.add("decor-holding");
                timer = setTimeout(() => {
                    holdFired = true;
                    hsEl.classList.remove("decor-holding");
                    hsEl.classList.add("decor-hold-done");
                    setTimeout(() => hsEl.classList.remove("decor-hold-done"), 400);
                    openUpgradeSelector(hs, currentRoomId, { mode: "appearance" });
                    try {
                        if (navigator.vibrate) navigator.vibrate(18);
                    } catch (err) { /* ignore */ }
                }, DECOR_HOLD_MS);
            }
        };

        const onUp = (e) => {
            const wasHold = holdFired;
            clear();
            if (wasHold) {
                if (e.cancelable) e.preventDefault();
                return;
            }
            // короткий тап
            if (owned > 0) {
                showToast("⏱ Удерживайте предмет, чтобы сменить внешний вид");
            } else {
                openUpgradeSelector(hs, currentRoomId, { mode: "install" });
            }
        };

        const onMove = (e) => {
            if (!timer) return;
            const pt = e.touches ? e.touches[0] : e;
            if (Math.abs(pt.clientX - startX) > 12 || Math.abs(pt.clientY - startY) > 12) {
                clear();
            }
        };

        hsEl.addEventListener("mousedown", onDown);
        hsEl.addEventListener("touchstart", onDown, { passive: true });
        hsEl.addEventListener("mouseup", onUp);
        hsEl.addEventListener("mouseleave", clear);
        hsEl.addEventListener("touchend", onUp);
        hsEl.addEventListener("touchcancel", clear);
        hsEl.addEventListener("mousemove", onMove);
        hsEl.addEventListener("touchmove", onMove, { passive: true });
        // блокируем context menu на long-press
        hsEl.addEventListener("contextmenu", (e) => e.preventDefault());
    }

    /**
     * @param opts.mode "install" | "appearance"
     *   install — покупка новых тиров за ⭐
     *   appearance — только уже купленные виды (место не меняется)
     */
    function openUpgradeSelector(hs, currentRoomId, opts) {
        opts = opts || {};
        const mode = opts.mode || "install";
        pendingUpgradeHotspot = hs;
        const decorRoom = getDecorRoomFor(hs, currentRoomId);
        pendingUpgradeRoomId = decorRoom;

        const owned = window.GameState.getDecorOwned
            ? window.GameState.getDecorOwned(decorRoom, hs.itemKey)
            : window.GameState.getDecorLevel(decorRoom, hs.itemKey);
        const active = window.GameState.getDecorLevel(decorRoom, hs.itemKey);
        const appearanceMode = mode === "appearance" && owned > 0;

        if (upgradeItemTitle) {
            upgradeItemTitle.textContent = appearanceMode
                ? ("Внешний вид: " + hs.title)
                : ("Установка: " + hs.title);
        }
        const hintEl = document.getElementById("upgradeItemHint");
        if (hintEl) {
            hintEl.textContent = appearanceMode
                ? "Выберите понравившийся вариант. Местоположение в комнате не меняется."
                : "Восстановите предмет за звёзды ⭐. Позже вид можно сменить удержанием.";
        }

        if (upgradeOptionsList) {
            upgradeOptionsList.innerHTML = "";

            // Вариант 0 — исходное / «пустое» — только если уже есть что-то купленное
            if (appearanceMode || owned > 0) {
                const baseCard = document.createElement("div");
                baseCard.className = "upgrade-option-card " + (active === 0 ? "active-decor" : "");
                baseCard.innerHTML = `
                <div class="opt-info">
                  <div class="opt-name">0. Базовый вид</div>
                  <div class="opt-desc">Исходный / простой вариант (место то же).</div>
                </div>
                <div class="opt-action">${active === 0
                    ? '<span class="opt-active-mark">Сейчас ✔</span>'
                    : '<button class="opt-btn switch-btn" data-level="0">Выбрать</button>'}</div>`;
                const baseBtn = baseCard.querySelector(".opt-btn");
                if (baseBtn) {
                    baseBtn.addEventListener("click", (e) => {
                        e.stopPropagation();
                        window.GameState.setDecorActive(decorRoom, hs.itemKey, 0);
                        showToast("Вид: базовый (место не изменилось)");
                        closeUpgradeSelector();
                    });
                }
                upgradeOptionsList.appendChild(baseCard);
            }

            (hs.options || []).forEach((opt, index) => {
                const optLevel = index + 1;
                const isOwned = owned >= optLevel;
                const isActive = active === optLevel;
                const isNext = optLevel === owned + 1;

                // В режиме «только вид» — скрываем то, что ещё не куплено
                if (appearanceMode && !isOwned) return;

                const card = document.createElement("div");
                card.className = "upgrade-option-card " + (isActive ? "active-decor" : "");

                let actionBox = "";
                if (isActive) {
                    actionBox = `<span class="opt-active-mark">Сейчас ✔</span>`;
                } else if (isOwned) {
                    actionBox = `<button class="opt-btn switch-btn" data-level="${optLevel}">Выбрать</button>`;
                } else if (!appearanceMode && isNext) {
                    actionBox = `<button class="opt-btn buy-btn" data-level="${optLevel}">⭐ ${opt.cost}</button>`;
                } else if (!appearanceMode) {
                    actionBox = `<span style="opacity:0.45;font-size:11px;">Сначала ур. ${optLevel - 1}</span>`;
                }

                card.innerHTML = `
                    <div class="opt-info">
                      <div class="opt-name">${optLevel}. ${opt.name}</div>
                      <div class="opt-desc">${opt.desc}</div>
                    </div>
                    <div class="opt-action">${actionBox}</div>`;

                const btn = card.querySelector(".opt-btn");
                if (btn) {
                    btn.addEventListener("click", (e) => {
                        e.stopPropagation();
                        const lvl = parseInt(btn.getAttribute("data-level"), 10);
                        if (btn.classList.contains("buy-btn")) {
                            buyUpgrade(hs, opt, lvl, decorRoom);
                        } else {
                            window.GameState.setDecorActive(decorRoom, hs.itemKey, lvl);
                            showToast("Вид: " + opt.name + " · место то же");
                            closeUpgradeSelector();
                        }
                    });
                }
                upgradeOptionsList.appendChild(card);
            });

            if (appearanceMode && owned > 0) {
                const note = document.createElement("p");
                note.className = "upgrade-pos-note";
                note.textContent = "❗ Меняется только внешний вид, не положение в комнате.";
                upgradeOptionsList.appendChild(note);
            }
        }

        if (overlayUpgradeSelector) overlayUpgradeSelector.classList.remove("hidden");
    }

    function buyUpgrade(hs, opt, level, decorRoom) {
        if (!window.GameState.spendStars(opt.cost)) {
            showToast("Недостаточно звёзд ⭐");
            return;
        }
        if (window.GameState.buyDecorLevel) {
            window.GameState.buyDecorLevel(decorRoom, hs.itemKey, level);
        } else {
            window.GameState.setDecorLevel(decorRoom, hs.itemKey, level);
        }
        if (hs.itemKey === "entrance_door" && level >= 1) {
            window.GameState.setWorldFlag("doorRepaired", true);
            showToast("Дверь починена! Теперь нужен ключ.");
        } else {
            showToast("Куплено: " + opt.name);
        }
        closeUpgradeSelector();
    }

    function closeUpgradeSelector() {
        if (overlayUpgradeSelector) overlayUpgradeSelector.classList.add("hidden");
        pendingUpgradeHotspot = null;
        pendingUpgradeRoomId = null;
        renderRoom();
    }

    // ------------------------------------------------------------------
    // INVENTORY
    // ------------------------------------------------------------------
    // Одинаковые находки собираем в одну карточку: так количество читается.
    function inventoryGroups() {
        const items = (window.GameState && window.GameState.getInventory()) || [];
        const byName = new Map();
        items.forEach(it => {
            if (!it) return;
            const name = typeof it === "string" ? it : it.name;
            if (!name || name === "·") return;
            const key = String(name).trim();
            const found = byName.get(key);
            if (found) {
                found.count += 1;
            } else {
                byName.set(key, { name: key, count: 1, id: typeof it === "object" ? it.id : null });
            }
        });
        return Array.from(byName.values());
    }

    function renderInventory() {
        if (!inventorySlots || !window.GameState) return;
        inventorySlots.innerHTML = "";
        const groups = inventoryGroups();
        if (groups.length === 0) {
            inventorySlots.innerHTML = `<span style="font-size:11px;opacity:0.4;font-style:italic;padding-top:2px;">пусто — ищи 🔍 по комнатам</span>`;
            return;
        }
        groups.forEach(item => {
            const el = document.createElement("div");
            el.className = "inventory-item";
            const icon = window.ItemIcons && window.ItemIcons.image ? window.ItemIcons.image(item.name) : null;
            if (icon) {
                el.appendChild(icon);
            } else {
                const fallback = document.createElement("span");
                fallback.className = "inv-emoji";
                fallback.textContent = window.ItemIcons ? window.ItemIcons.emoji(item.name) : "📦";
                el.appendChild(fallback);
            }
            const label = document.createElement("span");
            label.className = "inv-name";
            label.textContent = item.name;
            el.appendChild(label);
            if (item.count > 1) {
                const count = document.createElement("span");
                count.className = "inv-count";
                count.textContent = "×" + item.count;
                el.appendChild(count);
            }
            el.title = item.id || item.name;
            inventorySlots.appendChild(el);
        });
    }

    // ------------------------------------------------------------------
    // ЭКРАН РЮКЗАКА: крупная картинка, количество и описание предмета
    // ------------------------------------------------------------------
    function inventoryCard(item) {
        const card = document.createElement("article");
        card.className = "inv-card";

        const pic = document.createElement("div");
        pic.className = "inv-card-pic";
        const icon = window.ItemIcons && window.ItemIcons.image
            ? window.ItemIcons.image(item.name, "inv-card-img")
            : null;
        if (icon) {
            pic.appendChild(icon);
        } else {
            const emoji = document.createElement("span");
            emoji.className = "inv-card-emoji";
            emoji.textContent = window.ItemIcons ? window.ItemIcons.emoji(item.name) : "📦";
            pic.appendChild(emoji);
        }
        if (item.count > 1) {
            const badge = document.createElement("span");
            badge.className = "inv-card-count";
            badge.textContent = "×" + item.count;
            pic.appendChild(badge);
        }
        card.appendChild(pic);

        const body = document.createElement("div");
        body.className = "inv-card-body";
        const name = document.createElement("h3");
        name.className = "inv-card-name";
        name.textContent = item.name;
        body.appendChild(name);
        const text = document.createElement("p");
        text.className = "inv-card-desc";
        const description = window.ItemIcons && window.ItemIcons.describe
            ? window.ItemIcons.describe(item.name)
            : "";
        text.textContent = description || "Без описания. Просто вещь, которая зачем-то нужна.";
        body.appendChild(text);
        card.appendChild(body);
        card.title = item.id || item.name;
        return card;
    }

    // Фильтры рюкзака: поиск по названию и тип предмета.
    const invFilter = { query: "", cat: "all" };

    function invCategoryOf(name) {
        return window.ItemIcons && window.ItemIcons.category ? window.ItemIcons.category(name) : "other";
    }

    function renderInventoryChips(groups) {
        const row = document.getElementById("invFilterChips");
        if (!row || !window.ItemIcons || !window.ItemIcons.categories) return;
        const counts = {};
        groups.forEach(g => { counts[g.cat] = (counts[g.cat] || 0) + 1; });
        row.innerHTML = "";
        window.ItemIcons.categories().forEach(cat => {
            const n = cat.id === "all" ? groups.length : (counts[cat.id] || 0);
            // Пустые категории не показываем, чтобы не загромождать строку.
            if (n === 0 && cat.id !== "all" && invFilter.cat !== cat.id) return;
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "inv-chip" + (invFilter.cat === cat.id ? " active" : "");
            const label = document.createElement("span");
            label.textContent = cat.label;
            btn.appendChild(label);
            if (n > 0) {
                const badge = document.createElement("span");
                badge.className = "inv-chip-count";
                badge.textContent = n;
                btn.appendChild(badge);
            }
            btn.addEventListener("click", () => {
                invFilter.cat = cat.id;
                renderInventoryScreen();
            });
            row.appendChild(btn);
        });
    }

    function renderInventoryScreen() {
        const grid = document.getElementById("inventoryGrid");
        const empty = document.getElementById("inventoryEmpty");
        const counter = document.getElementById("invScreenCount");
        if (!grid) return;
        const all = inventoryGroups().map(g => Object.assign({}, g, { cat: invCategoryOf(g.name) }));
        renderInventoryChips(all);
        const query = invFilter.query.trim().toLowerCase();
        const shown = all.filter(g => {
            if (invFilter.cat !== "all" && g.cat !== invFilter.cat) return false;
            if (query && String(g.name).toLowerCase().indexOf(query) === -1) return false;
            return true;
        });
        grid.innerHTML = "";
        shown.forEach(item => grid.appendChild(inventoryCard(item)));
        if (empty) {
            empty.classList.toggle("hidden", shown.length > 0);
            empty.textContent = all.length
                ? "Ничего не найдено. Измените запрос или сбросьте фильтр."
                : "Пока пусто. Обыщи комнаты — 🔍 в углу экрана.";
        }
        if (counter) {
            const total = all.reduce((sum, item) => sum + item.count, 0);
            const found = shown.reduce((sum, item) => sum + item.count, 0);
            counter.textContent = !all.length
                ? "пусто"
                : (shown.length === all.length ? "Всего: " + total + " шт." : "Найдено: " + found + " из " + total + " шт.");
        }
    }

    function openInventoryScreen() {
        const screen = document.getElementById("inventoryScreen");
        if (!screen) return;
        renderInventoryScreen();
        screen.classList.remove("hidden");
    }

    function closeInventoryScreen() {
        const screen = document.getElementById("inventoryScreen");
        if (screen) screen.classList.add("hidden");
    }

    window.InventoryScreen = {
        open: openInventoryScreen,
        close: closeInventoryScreen,
        render: renderInventoryScreen
    };

    if (btnCancelUpgrade) btnCancelUpgrade.addEventListener("click", closeUpgradeSelector);

    window.HideoutUpgradeEngine = {
        render: renderRoom,
        travelTo: travelTo
    };
    window.LocationEngine = window.HideoutUpgradeEngine;

    // Proper collectible marking via state extension
    if (window.GameState) {
        // will be available after DOM; patch on DOMContentLoaded
    }

    document.addEventListener("DOMContentLoaded", () => {
        // extend GameState mark collected if needed
        // Редактор предметов: ?room=kitchen или #editor-loc=kitchen
        try {
            const params = new URLSearchParams(location.search || "");
            let roomHint = params.get("room");
            if (!roomHint && location.hash) {
                const m = String(location.hash).match(/editor-loc=([^&]+)/);
                if (m) roomHint = decodeURIComponent(m[1]);
            }
            if (roomHint && window.GameState && getLoc(roomHint)) {
                window.GameState.unlockLocation(roomHint);
                if (window.GameState._forceActiveRoom) window.GameState._forceActiveRoom(roomHint);
                else window.GameState.setActiveRoom(roomHint);
            }
        } catch (e) { /* ignore */ }

        setTimeout(renderRoom, 120);
        // Стартовая локация из сейва: сюжет тоже должен уметь сработать
        setTimeout(() => {
            if (window.StoryScenes && window.GameState) {
                window.StoryScenes.onEnter(window.GameState.getActiveRoom());
            }
        }, 420);
    });

    function refreshHotspotOverridesFromEditor() {
        if (!window.WorldDB || !window.WorldDB.reloadHotspotOverrides) return;
        try { window.WorldDB.reloadHotspotOverrides(); } catch (e) { /* ignore */ }
        renderRoom();
    }

    // Правки из соседней вкладки редактора — сразу перерисовать комнату.
    window.addEventListener("storage", (e) => {
        if (!e) return;
        const key = window.WorldDB && window.WorldDB.WORLD_OVERRIDES_KEY;
        if (key && e.key === key) refreshHotspotOverridesFromEditor();
    });
    window.addEventListener("focus", refreshHotspotOverridesFromEditor);
    document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") refreshHotspotOverridesFromEditor();
    });

    // При повороте экрана пересчитываем координаты относительно видимой части фона.
    let resizeFrame = 0;
    window.addEventListener("resize", () => {
        if (!window.GameState || document.getElementById('screenHideout')?.classList.contains('hidden')) return;
        cancelAnimationFrame(resizeFrame);
        resizeFrame = requestAnimationFrame(() => {
            const content = document.getElementById('roomContent');
            const viewport = document.getElementById('hideoutViewport');
            content.style.left = Math.min(0, Math.max(viewport.clientWidth - content.clientWidth, content.offsetLeft)) + 'px';
            renderRoom();
        });
    });

    // Рюкзак: значок 🎒 открывает отдельный экран с крупными картинками
    document.addEventListener("DOMContentLoaded", () => {
        const btnInv = document.getElementById("btnOpenInventory");
        const screen = document.getElementById("inventoryScreen");
        if (!btnInv || !screen) return;
        const panel = document.querySelector("#screenHideout .inventory-panel");
        btnInv.addEventListener("click", () => {
            if (panel) panel.classList.remove("inventory-open");
            openInventoryScreen();
        });
        const search = document.getElementById("invSearch");
        if (search) {
            search.addEventListener("input", () => {
                invFilter.query = search.value;
                renderInventoryScreen();
            });
        }
        const closeBtn = document.getElementById("btnCloseInventory");
        if (closeBtn) closeBtn.addEventListener("click", closeInventoryScreen);
        screen.addEventListener("click", (e) => {
            if (e.target === screen) closeInventoryScreen();
        });
        document.addEventListener("keydown", (e) => {
            if (e.key === "Escape" && !screen.classList.contains("hidden")) closeInventoryScreen();
        });
    });

    // Pan drag
    document.addEventListener("DOMContentLoaded", () => {
        const viewport = document.getElementById("hideoutViewport");
        const content = document.getElementById("roomContent");
        const hotspots = document.getElementById("hotspotsContainer");
        if (!viewport || !content) return;

        let isDragging = false;
        let startX = 0;
        let startLeft = 0;
        let dragDistance = 0;

        viewport.addEventListener("mousedown", dragStart);
        viewport.addEventListener("touchstart", dragStart, { passive: true });

        function dragStart(e) {
            isDragging = true;
            dragDistance = 0;
            const clientX = e.touches ? e.touches[0].clientX : e.clientX;
            startX = clientX;
            startLeft = content.offsetLeft;
            document.addEventListener("mousemove", dragMove);
            document.addEventListener("touchmove", dragMove, { passive: false });
            document.addEventListener("mouseup", dragEnd);
            document.addEventListener("touchend", dragEnd);
        }

        function dragMove(e) {
            if (!isDragging) return;
            const clientX = e.touches ? e.touches[0].clientX : e.clientX;
            const dx = clientX - startX;
            dragDistance = Math.abs(dx);
            if (e.cancelable) e.preventDefault();
            let targetLeft = startLeft + dx;
            const maxLeft = 0;
            const minLeft = viewport.offsetWidth - content.offsetWidth;
            if (targetLeft > maxLeft) targetLeft = maxLeft;
            if (targetLeft < minLeft) targetLeft = minLeft;
            content.style.left = targetLeft + "px";
        }

        function dragEnd() {
            isDragging = false;
            document.removeEventListener("mousemove", dragMove);
            document.removeEventListener("touchmove", dragMove);
            document.removeEventListener("mouseup", dragEnd);
            document.removeEventListener("touchend", dragEnd);
        }

        if (hotspots) {
            hotspots.addEventListener("click", (e) => {
                if (dragDistance > 8) {
                    e.stopPropagation();
                    e.preventDefault();
                }
            }, true);
        }
    });

    window.MetaEngine = {
        renderRoom: renderRoom,
        travelTo: travelTo,
        showToast: showToast,
        revealHotspot: revealHotspot,
        passageLabel: passageLabel
    };

    console.log("meta.js: LocationEngine готов (мебель + поиск + мир + дом)");
})();
