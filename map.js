/** Карта района и переходы между игровыми экранами. */
(function () {
    'use strict';

    const $ = id => document.getElementById(id);
    const screen = $('screenMap');
    const frame = $('atlasFrame');
    const pins = $('atlasPins');
    const roads = $('atlasRoads');
    const heading = $('atlasHeadingPlace');
    const picture = $('atlasPreview');
    const placeTitle = $('atlasPlaceTitle');
    const placeState = $('atlasPlaceState');
    const placeNote = $('atlasPlaceNote');
    const fromDistrict = $('btnAtlasOverview');
    const enter = $('btnAtlasEnter');
    const actions = $('atlasActions');

    const WIDTH = 1086;
    const HEIGHT = 1448;
    const ATLAS = {
        fort_west:  { x: 149, y: 320, name: 'Западный редут', short: 'Редут' },
        fort_north: { x: 519, y: 176, name: 'Северная цитадель', short: 'Цитадель' },
        fort_mill:  { x: 824, y: 211, name: 'Мукомольный завод', short: 'Мельница' },
        fort_east:  { x: 909, y: 431, name: 'Восточные склады', short: 'Склады' },
        anomaly:    { x: 484, y: 488, name: 'Аномальная зона', short: 'Аномалия' },
        kpp:        { x: 261, y: 615, name: 'КПП крепости', short: 'КПП' },
        fort_under: { x: 655, y: 644, name: 'Подземный узел', short: 'Подземье' },
        fort_port:  { x: 855, y: 823, name: 'Старый порт', short: 'Старый порт' },
        street:     { x: 157, y: 807, name: 'Чистая улица', short: 'Улица' },
        entrance:   { x: 371, y: 898, name: 'Подъезд', short: 'Подъезд' },
        apartment:  { x: 219, y: 1087, name: 'Квартира Гены', short: 'Квартира' },
        fort_south: { x: 562, y: 1155, name: 'Южный бастион', short: 'Бастион' }
    };
    const LOCAL_POINTS = {
        corridor: [50, 39], kitchen: [79, 25], living_room: [70, 56], bedroom: [80, 77],
        workshop: [25, 74], pantry: [27, 54], toilet: [22, 30], bathroom: [49, 19],
        entrance_f2: [51, 43], entrance_f1: [52, 66], sivy_flat: [75, 30], flat_blood: [78, 70],
        loot_flat: [28, 28], maintenance: [27, 61], laundry: [39, 81],
        fortress_kpp: [47, 63], radio_room: [58, 30],
        street_yard: [25, 64], street_shop: [15, 80], street_market: [37, 86],
        street_garage: [62, 80], street_park: [41, 69], city_street: [40, 50],
        five_storey: [25, 44], third_yard: [58, 46], basement_stairs: [75, 32],
        basement_nest: [75, 18], kaleniy_yard: [48, 32], exchange_room: [52, 93],
        mihalych_garage: [81, 87], hatch_bottom: [61, 18], tunnel_collapsed: [90, 28],
        tunnel_passage: [88, 12], medical_room: [13, 52], vet_clinic: [13, 65],
        raya_room: [89, 61], pump_exterior: [31, 29], pump_interior: [33, 15],
        pump_cell: [49, 13], caravan: [22, 94], car_interior: [73, 66], evacuation: [14, 25]
    };

    let district = null;
    let selection = null;

    window.showScreen = function (screenId) {
        const target = $(screenId);
        if (!target) return;
        document.querySelectorAll('.game-screen').forEach(el => el.classList.add('hidden'));
        target.classList.remove('hidden');
        document.body.classList.toggle('in-match3', screenId === 'screenMatch3');
        document.body.classList.toggle('in-menu', screenId === 'screenMenu');
        document.body.classList.toggle('in-atlas', target === screen);
        refreshPlayButtons();
        if (screenId === 'screenHideout') window.HideoutUpgradeEngine?.render();
        if (target === screen && window.GameState) openOverview();
    };

    function refreshPlayButtons() {
        if (!window.GameState) return;
        const text = 'Ур. ' + window.GameState.getCurrentLevel();
        for (const id of ['playLevelLabel','playLevelLabelMap']) {
            const label = $(id);
            if (label) label.textContent = text;
        }
    }

    function toast(message) {
        window.MetaEngine?.showToast(message);
    }

    function openPlayFlow() {
        const game = window.GameState;
        if (!game || !window.openPreLevelScreen) {
            toast('Игровой модуль ещё не загружен');
            return;
        }
        if (!game.canPlayLevel()) {
            const delay = game.getLifeRegenLabel?.();
            toast(delay ? 'Следующая жизнь через ' + delay : 'Нет жизней');
            return;
        }
        window.openPreLevelScreen(game.getCurrentLevel());
    }

    function worldState() {
        const game = window.GameState;
        const room = window.WorldDB.getLocation(game.getActiveRoom());
        return {
            room, flags: game.getWorldFlags(),
            discovered: new Set(game.getDiscoveredLocations()),
            unlocked: new Set(game.getUnlockedLocations())
        };
    }

    function roomKnown(room, state) {
        return room.zone === 'apartment' || state.discovered.has(room.id) || state.unlocked.has(room.id);
    }

    function canTravel(room, state) {
        if (room.zone === 'apartment') return true;
        if (state.room?.zone === 'apartment' && !state.flags.doorUnlocked) return false;
        return state.unlocked.has(room.id);
    }

    function districtOpen(zone, state) {
        const flags = state.flags;
        if (zone === 'apartment') return true;
        if (zone === 'entrance' && flags.doorUnlocked) return true;
        if ((zone === 'kpp' || zone === 'street') && flags.streetAccess) return true;
        if (zone === 'anomaly' && flags.anomalyAccess) return true;
        if (zone.startsWith('fort_') && window.GameState.isFortressUnlocked(zone)) return true;
        return window.WorldDB.getLocationsByZone(zone).some(room => state.unlocked.has(room.id));
    }

    function districtName(zone) {
        return ATLAS[zone]?.name || window.WorldDB.getZone(zone)?.title || 'Карта района';
    }

    function roomName(room) {
        if (room.zone === 'anomaly' || room.zone.startsWith('fort_')) {
            return room.title.split(' · ').at(-1);
        }
        return room.title;
    }

    function openOverview() {
        district = null;
        const { room } = worldState();
        selection = room && { room: room.id };
        if (actions) actions.open = false;
        renderAtlas();
    }

    function selectDistrict(zone) {
        const state = worldState();
        if (districtOpen(zone, state)) {
            district = zone;
            const rooms = window.WorldDB.getLocationsByZone(zone);
            const startingRoom = state.room?.zone === zone ? state.room
                : rooms.find(room => canTravel(room, state)) || rooms.find(room => roomKnown(room, state));
            selection = startingRoom ? { room: startingRoom.id } : { zone };
            renderAtlas();
        } else {
            selection = { zone };
            refreshSelection(state);
        }
    }

    function renderCard(state) {
        const room = selection?.room && window.WorldDB.getLocation(selection.room);
        const zone = room?.zone || selection?.zone || district;
        const known = room && roomKnown(room, state);
        const here = room && room.id === state.room?.id;
        const allowed = room && !here && canTravel(room, state);
        const dangerous = known && room.danger >= 2;
        const patrol = allowed && window.StoryMods?.isPatrolled(room.id);

        let status = here ? 'Текущее место' : allowed ? 'Открыто' : room || zone ? 'Закрыто' : '';
        let note = '';
        if (here) {
            note = !state.flags.doorUnlocked
                ? 'Ключи на крючке в ванной.'
                : !state.flags.streetAccess ? 'Выйди из подъезда во двор.' : 'Выбери место на карте.';
        } else if (!allowed && room) {
            note = state.room?.zone === 'apartment' && room.zone !== 'apartment' && !state.flags.doorUnlocked
                ? 'Сначала открой дверь в подъезд.' : 'Сюда можно попасть через соседнюю локацию.';
        } else if (!room && zone) {
            note = 'Исследуй соседние локации, чтобы открыть район.';
        } else if (patrol) {
            status = 'Патруль';
            note = 'На подходе могут остановить Серые плащи.';
        } else if (dangerous) {
            note = 'Опасный участок.';
        }

        placeState.textContent = status;
        placeTitle.textContent = room ? (known ? roomName(room) : 'Неизведанное место') : districtName(zone);
        placeNote.textContent = note;
        placeNote.hidden = !note;
        enter.hidden = !allowed;
        if (known && room.background) {
            picture.src = 'images/thumbs/' + room.background.replace(/\.[^.]+$/, '.webp');
            picture.hidden = false;
        } else {
            picture.hidden = true;
            picture.removeAttribute('src');
        }
    }

    function showSelectedRoom() {
        const id = selection?.room;
        const room = id ? window.WorldDB.getLocation(id) : null;
        const state = worldState();
        if (!room || !canTravel(room, state)) return;
        const proceed = () => {
            window.showScreen('screenHideout');
            window.MetaEngine.travelTo(room.id);
        };
        if (room.id !== state.room?.id && window.StoryMods?.gateTravel) {
            window.StoryMods.gateTravel(room.id, proceed);
        } else {
            proceed();
        }
    }

    function refreshSelection(state) {
        for (const pin of pins.querySelectorAll('button')) {
            const selected = Boolean((selection?.room && pin.dataset.location === selection.room) ||
                (selection?.zone && pin.dataset.zone === selection.zone));
            pin.classList.toggle('is-selected', selected);
            pin.setAttribute('aria-pressed', String(selected));
        }
        renderCard(state);
    }

    function positionOfRoom(room, index, count) {
        const point = LOCAL_POINTS[room.id];
        if (point) return { x: point[0] * WIDTH / 100, y: point[1] * HEIGHT / 100 };
        if (room.zone === 'anomaly') {
            const row = Math.floor(index / 6);
            const col = index % 6;
            return { x: (0.095 + (row % 2 ? 5 - col : col) * 0.161) * WIDTH,
                y: (0.18 + row * 0.158) * HEIGHT };
        }
        if (room.id.endsWith('_hub')) return { x: WIDTH * 0.5, y: HEIGHT * 0.48 };
        const angle = (index - 1) / Math.max(1, count - 1) * Math.PI * 2 - Math.PI / 2;
        return { x: WIDTH * (0.5 + Math.cos(angle) * 0.34),
            y: HEIGHT * (0.48 + Math.sin(angle) * 0.29) };
    }

    function makePin({ point, name, marker, label, current, open, onClick, attribute, id }) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'atlas-pin' + (current ? ' is-here' : '') + (open ? ' is-open' : ' is-closed');
        button.style.left = point.x / WIDTH * 100 + '%';
        button.style.top = point.y / HEIGHT * 100 + '%';
        button.dataset[attribute] = id;
        button.setAttribute('aria-label', name);
        if (current) button.setAttribute('aria-current', 'location');

        const dot = document.createElement('span');
        dot.className = 'atlas-dot' + (marker ? ' ' + marker : '');
        dot.setAttribute('aria-hidden', 'true');
        button.append(dot);
        if (label) {
            const caption = document.createElement('span');
            caption.className = 'atlas-pin-label';
            caption.textContent = label;
            button.append(caption);
        }
        button.addEventListener('click', onClick);
        pins.append(button);
    }

    function trace(a, b, open, curved) {
        const road = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        const line = curved
            ? 'Q ' + (a.x + b.x) / 2 + ' ' + ((a.y + b.y) / 2 - 42) + ' ' + b.x + ' ' + b.y
            : 'L ' + b.x + ' ' + b.y;
        road.setAttribute('d', 'M ' + a.x + ' ' + a.y + ' ' + line);
        road.setAttribute('class', open ? 'atlas-road-open' : 'atlas-road-closed');
        roads.append(road);
    }

    function drawConnections(rooms, pointOf, keyOf, open, curved) {
        const drawn = new Set();
        for (const room of rooms) {
            for (const passage of room.hotspots) {
                const other = passage.targetRoom && window.WorldDB.getLocation(passage.targetRoom);
                if (!other) continue;
                const a = keyOf(room), b = keyOf(other);
                const p = pointOf(a), q = pointOf(b);
                if (a === b || !p || !q) continue;
                const key = [a,b].sort().join('/');
                if (drawn.has(key)) continue;
                drawn.add(key);
                trace(p, q, open(a) && open(b), curved);
            }
        }
    }

    function renderOverview(state) {
        const allRooms = Object.values(window.WorldDB.LOCATIONS);
        drawConnections(allRooms, id => ATLAS[id], room => room.zone, zone => districtOpen(zone, state), true);
        for (const [id, point] of Object.entries(ATLAS)) {
            const here = id === state.room?.zone;
            const open = districtOpen(id, state);
            makePin({ point, name: point.name + (here ? ' · Вы здесь' : open ? '' : ' · Закрыто'),
                marker: id.startsWith('fort_') ? 'atlas-fort-dot' : '',
                label: point.short, open, current: here,
                onClick: () => selectDistrict(id), attribute: 'zone', id });
        }
    }

    function renderDistrict(state) {
        const rooms = window.WorldDB.getLocationsByZone(district);
        const layout = new Map();
        rooms.forEach((room, index) => {
            if (roomKnown(room, state) || !room.storyOnly) layout.set(room.id, positionOfRoom(room, index, rooms.length));
        });
        drawConnections(rooms, id => layout.get(id), room => room.id,
            id => canTravel(window.WorldDB.getLocation(id), state), false);
        for (const [id, point] of layout) {
            const room = window.WorldDB.getLocation(id);
            const current = id === state.room?.id;
            const known = roomKnown(room, state);
            const roomTitle = known ? roomName(room) : 'Неизведанное место';
            const label = current || (known && rooms.length <= 8) ? roomTitle : '';
            makePin({ point, name: roomTitle, marker: known && room.danger >= 2 ? 'atlas-danger-dot' : '',
                label, current, open: canTravel(room, state),
                onClick: () => { selection = { room: id }; refreshSelection(worldState()); },
                attribute: 'location', id });
        }
    }

    function renderAtlas() {
        if (screen.classList.contains('hidden')) return;
        const state = worldState();
        const point = district && ATLAS[district];
        frame.classList.toggle('atlas-district', !!district);
        if (point) {
            frame.style.setProperty('--atlas-x', point.x / WIDTH * 100 + '%');
            frame.style.setProperty('--atlas-y', point.y / HEIGHT * 100 + '%');
        }
        heading.textContent = district ? districtName(district) : '';
        heading.hidden = !district;
        fromDistrict.hidden = !district;
        pins.replaceChildren();
        roads.replaceChildren();
        if (district) renderDistrict(state);
        else renderOverview(state);
        refreshSelection(state);
    }

    $('btnGoToMap')?.addEventListener('click', () => window.showScreen('screenMap'));
    $('btnBackToHideout')?.addEventListener('click', () => window.showScreen('screenHideout'));
    $('btnAtlasHere')?.addEventListener('click', () => {
        const { room } = worldState();
        if (room) selectDistrict(room.zone);
    });
    fromDistrict?.addEventListener('click', openOverview);
    enter?.addEventListener('click', showSelectedRoom);
    actions?.addEventListener('click', event => {
        if (event.target.closest('button')) actions.open = false;
    });
    for (const id of ['btnPlayLevel','btnPlayLevelMap']) $(id)?.addEventListener('click', openPlayFlow);

    window.MapEngine = {
        updateUI: refreshPlayButtons,
        renderWorldMap: renderAtlas,
        refreshPlayButtons,
        onLocationChanged: refreshPlayButtons
    };
    document.addEventListener('DOMContentLoaded', refreshPlayButtons);
})();
