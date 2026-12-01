// ================================================
// feedback.js — «Сообщить о баге / предложить идею»
//
// Одна форма на два режима. Сообщение уходит в /api/feedback:
// сервер кладёт его в базу и пересылает в Telegram-бота игры.
// Игроку ничего вводить не обязательно, кроме текста.
// Черновик хранится в localStorage, чтобы не потерялся при закрытии.
// ================================================
(function () {
  'use strict';

  var ENDPOINT = '/api/feedback';
  var DRAFT_KEY = 'poacher_feedback_draft';
  var TIMEOUT = 15000;

  var kind = 'bug';
  var overlay = null;
  var busy = false;

  function $(id) { return document.getElementById(id); }

  function setStatus(text, tone) {
    var el = $('fbStatus');
    if (!el) return;
    el.textContent = text || '';
    el.className = 'fb-status' + (tone ? ' is-' + tone : '');
  }

  function setKind(next) {
    kind = next === 'idea' ? 'idea' : 'bug';
    document.querySelectorAll('#overlayFeedback .fb-tab').forEach(function (btn) {
      var on = btn.getAttribute('data-kind') === kind;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    var ta = $('fbText');
    if (ta) {
      ta.placeholder = kind === 'bug'
        ? 'Что случилось и на каком шаге? Чем подробнее, тем быстрее починим.'
        : 'Какая идея сделает игру лучше? Можно в двух словах.';
    }
    setStatus('');
  }

  function draftSave() {
    try {
      var ta = $('fbText');
      var c = $('fbContact');
      localStorage.setItem(DRAFT_KEY, JSON.stringify({
        kind: kind,
        text: ta ? ta.value : '',
        contact: c ? c.value : ''
      }));
    } catch (e) { /* приватный режим — просто не сохраняем */ }
  }

  function draftLoad() {
    var raw = null;
    try { raw = localStorage.getItem(DRAFT_KEY); } catch (e) { raw = null; }
    if (!raw) return;
    try {
      var d = JSON.parse(raw);
      var ta = $('fbText');
      var c = $('fbContact');
      if (ta && d.text) ta.value = d.text;
      if (c && d.contact) c.value = d.contact;
      if (d.kind) setKind(d.kind);
    } catch (e) { /* мусор в черновике — игнорируем */ }
  }

  function draftClear() {
    try { localStorage.removeItem(DRAFT_KEY); } catch (e) { /* пусто */ }
  }

  function telegramUser() {
    try {
      var tg = window.Telegram && window.Telegram.WebApp;
      var u = tg && tg.initDataUnsafe && tg.initDataUnsafe.user;
      if (!u) return '';
      var nick = u.username ? '@' + u.username : '';
      var name = [u.first_name, u.last_name].filter(Boolean).join(' ');
      return [name, nick].filter(Boolean).join(' ');
    } catch (e) { return ''; }
  }

  function gameContext() {
    var level = 0;
    var location = '';
    try {
      var st = window.GameState && (window.GameState.state || window.GameState.getState && window.GameState.getState());
      if (st) {
        level = st.currentLevel | 0;
        location = st.activeRoom || '';
      }
    } catch (e) { /* состояние могло не загрузиться */ }

    if (!level) {
      try {
        var raw = localStorage.getItem('poacher_game_save');
        if (raw) {
          var s = JSON.parse(raw);
          level = (s && s.currentLevel) | 0;
          location = location || (s && s.activeRoom) || '';
        }
      } catch (e) { /* пусто */ }
    }

    var platform = '';
    try {
      if (window.Telegram && window.Telegram.WebApp && window.Telegram.WebApp.initData) platform = 'Telegram Mini App';
      else if (/android/i.test(navigator.userAgent)) platform = 'Android';
      else if (/iphone|ipad|ipod/i.test(navigator.userAgent)) platform = 'iOS';
      else platform = 'браузер';
    } catch (e) { platform = 'браузер'; }

    return { level: level || null, location: location || '', platform: platform };
  }

  function send() {
    if (busy) return;
    var ta = $('fbText');
    var contactEl = $('fbContact');
    var message = ta ? ta.value.trim() : '';
    var contact = contactEl ? contactEl.value.trim() : '';

    if (message.length < 3) {
      setStatus('Напишите хотя бы пару слов.', 'error');
      if (ta) ta.focus();
      return;
    }

    busy = true;
    var btn = $('fbSend');
    if (btn) { btn.disabled = true; btn.textContent = 'Отправляем…'; }
    setStatus('');

    var ctx = gameContext();
    var payload = {
      kind: kind,
      text: message,
      contact: contact || telegramUser(),
      level: ctx.level,
      location: ctx.location,
      platform: ctx.platform
    };

    var timer = null;
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    if (ctrl) timer = setTimeout(function () { ctrl.abort(); }, TIMEOUT);

    fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      cache: 'no-store',
      signal: ctrl ? ctrl.signal : undefined
    })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (data) {
          if (!r.ok || !data.ok) throw new Error((data && data.error) || 'HTTP ' + r.status);
          return data;
        });
      })
      .then(function () {
        draftClear();
        if (ta) ta.value = '';
        setStatus('Спасибо! Сообщение ушло разработчику.', 'ok');
        setTimeout(close, 1800);
      })
      .catch(function (e) {
        var msg = e && e.name === 'AbortError'
          ? 'Сеть не отвечает. Черновик сохранён — попробуйте ещё раз.'
          : 'Не удалось отправить: ' + ((e && e.message) || 'ошибка сети') + '. Черновик сохранён.';
        setStatus(msg, 'error');
      })
      .then(function () {
        if (timer) clearTimeout(timer);
        busy = false;
        if (btn) { btn.disabled = false; btn.textContent = 'Отправить'; }
      });
  }

  function open(initialKind) {
    if (!overlay) overlay = $('overlayFeedback');
    if (!overlay) return;
    setKind(initialKind || 'bug');
    draftLoad();
    overlay.classList.remove('hidden');
    setStatus('');
    var ta = $('fbText');
    if (ta) setTimeout(function () { try { ta.focus(); } catch (e) { /* пусто */ } }, 60);
  }

  function close() {
    if (!overlay) overlay = $('overlayFeedback');
    if (!overlay) return;
    draftSave();
    overlay.classList.add('hidden');
  }

  function bind() {
    overlay = $('overlayFeedback');
    if (!overlay) return;

    var menuBtn = $('btnMenuFeedback');
    if (menuBtn) menuBtn.addEventListener('click', function () { open('bug'); });

    overlay.querySelectorAll('.fb-tab').forEach(function (btn) {
      btn.addEventListener('click', function () { setKind(btn.getAttribute('data-kind')); });
    });

    var ta = $('fbText');
    if (ta) {
      ta.addEventListener('input', function () {
        var left = $('fbCounter');
        if (left) left.textContent = ta.value.length + ' / 2000';
      });
      ta.addEventListener('input', draftSave);
    }
    var contact = $('fbContact');
    if (contact) contact.addEventListener('input', draftSave);

    var sendBtn = $('fbSend');
    if (sendBtn) sendBtn.addEventListener('click', send);

    var closeBtn = $('btnCloseFeedback');
    if (closeBtn) closeBtn.addEventListener('click', close);

    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) close();
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !overlay.classList.contains('hidden')) close();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bind);
  } else {
    bind();
  }

  window.FeedbackScreen = { open: open, close: close };
})();
