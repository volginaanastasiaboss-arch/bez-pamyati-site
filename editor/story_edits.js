// ================================================
// editor/story_edits.js — правки сюжета из Студии
//
// Файл собирается автоматически: не правь его руками.
// Открывай editor/serve.py → «Сюжет», там всё редактируется.
// Загружается после story_memory.js и story_expansion.js, поэтому
// заменяет только те сцены, которые ты действительно правила.
// Чтобы убрать все правки — кнопка «Отменить правки в файле».
// ================================================
(function () {
    'use strict';

    var DATA = {
    "stories": {},
    "updatedAt": "2026-11-21T18:05:10"
};

    function targetOf(id) {
        if (id === 'story_memory' && window.STORY_MEMORY) return window.STORY_MEMORY;
        var all = window.gameDialogs || {};
        return all[id] || null;
    }

    function applyEdition(id, ed) {
        var story = targetOf(id);
        if (!story || !story.scenes) {
            console.warn('story_edits.js: история не найдена —', id);
            return 0;
        }
        var scenes = ed.scenes || {};
        var added = ed.added || {};
        (ed.removed || []).forEach(function (sid) { delete story.scenes[sid]; });
        Object.keys(scenes).forEach(function (sid) { story.scenes[sid] = scenes[sid]; });
        Object.keys(added).forEach(function (sid) { story.scenes[sid] = added[sid]; });
        if (ed.startSceneId) story.startSceneId = ed.startSceneId;
        return Object.keys(scenes).length + Object.keys(added).length;
    }

    var total = 0;
    Object.keys(DATA.stories || {}).forEach(function (id) {
        total += applyEdition(id, DATA.stories[id] || {});
    });
    window.EDITOR_STORY_EDITS = DATA;
    if (total) console.log('story_edits.js: правок сюжета применено — ' + total);
})();
