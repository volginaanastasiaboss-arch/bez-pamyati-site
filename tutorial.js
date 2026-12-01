// ================================================
// tutorial.js — обучение перед первой главой
//
// Показывается один раз, когда новый игрок нажимает «Играть»:
// четыре коротких шага о том, как читать историю, двигать комнату пальцем,
// нажимать на двери и предметы и куда ведёт сюжет. После последнего шага
// menu.js открывает спальню и запускает первую сцену (M1_WAKE).
// ================================================

(function () {
    'use strict';

    const STEPS = [
        {
            icon: '📖',
            title: 'Это история',
            text: 'Тап по экрану — следующая реплика. Когда внизу появятся варианты ответа, выбери один: он изменит историю и то, как к тебе отнесутся люди.'
        },
        {
            icon: '👆',
            title: 'Двигай комнату',
            text: 'Комната шире экрана: без сдвига часть дверей и находок остаётся за краем. Веди пальцем по комнате влево или вправо — она поедет за рукой.',
            swipe: true
        },
        {
            icon: '🚪',
            title: 'Нажми, чтобы войти',
            text: 'Короткий тап по двери, ящику или человеку — переход, обыск или разговор. Если палец сдвинул комнату, тап не сработает — просто тапни ещё раз.'
        },
        {
            icon: '⭐',
            title: 'Куда идти',
            text: 'Плашка 📖 сверху подскажет, где ждёт сюжет. Кнопка ▶ внизу — три-в-ряд: первый уровень обучающий, а звёзды с него открывают особые ответы.'
        }
    ];

    const overlay = document.getElementById('overlayIntro');
    const iconEl = document.getElementById('introIcon');
    const titleEl = document.getElementById('introTitle');
    const textEl = document.getElementById('introText');
    const counterEl = document.getElementById('introCounter');
    const dotsEl = document.getElementById('introDots');
    const nextBtn = document.getElementById('introNext');
    const skipBtn = document.getElementById('introSkip');
    const swipeEl = document.getElementById('introSwipe');

    let stepIndex = 0;
    let onDone = null;
    let running = false;
    // Надпись на последней кнопке: в начале игры — «Начать историю»,
    // при повторе из настроек — обычное «Понятно»
    let finalLabel = 'Начать историю';

    function isOpen() {
        return running && !!overlay && !overlay.classList.contains('hidden');
    }

    function render() {
        const step = STEPS[stepIndex];
        if (!step) return;

        if (iconEl) iconEl.textContent = step.icon;
        if (titleEl) titleEl.textContent = step.title;
        if (textEl) textEl.textContent = step.text;
        if (counterEl) counterEl.textContent = (stepIndex + 1) + ' / ' + STEPS.length;
        if (nextBtn) nextBtn.textContent = stepIndex === STEPS.length - 1 ? finalLabel : 'Дальше';
        // Анимация жеста — только на шаге про сдвиг комнаты
        if (swipeEl) swipeEl.classList.toggle('show', !!step.swipe);

        if (dotsEl) {
            dotsEl.innerHTML = '';
            STEPS.forEach((_, i) => {
                const dot = document.createElement('span');
                dot.className = 'intro-dot' + (i === stepIndex ? ' active' : '');
                dotsEl.appendChild(dot);
            });
        }

        if (nextBtn) {
            try { nextBtn.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
        }
    }

    function finish() {
        if (!running) return;
        running = false;
        if (overlay) overlay.classList.add('hidden');

        const cb = onDone;
        onDone = null;
        if (cb) cb();
    }

    function next() {
        if (!running) return;
        if (stepIndex < STEPS.length - 1) {
            stepIndex++;
            render();
            return;
        }
        finish();
    }

    /**
     * Показать обучение с первого шага.
     * @param {Function|null} done — что сделать после последнего шага (в начале игры — открыть первую сцену)
     * @param {{finalLabel?: string}} [opts] — надпись на последней кнопке
     */
    function run(done, opts) {
        if (!overlay) {
            if (done) done();
            return;
        }

        onDone = done || null;
        finalLabel = (opts && opts.finalLabel) || 'Начать историю';
        stepIndex = 0;
        running = true;
        render();
        overlay.classList.remove('hidden');
    }

    if (nextBtn) nextBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        next();
    });

    if (skipBtn) skipBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        finish();
    });

    // Клик по затемнению не закрывает обучение: шаг не должен «теряться»
    if (overlay) {
        overlay.addEventListener('click', (e) => e.stopPropagation());
    }

    document.addEventListener('keydown', (e) => {
        if (!isOpen()) return;
        if (e.key === 'Escape') {
            e.preventDefault();
            finish();
        } else if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight') {
            e.preventDefault();
            next();
        }
    });

    window.IntroTutorial = {
        run: run,
        isOpen: isOpen
    };

    console.log('tutorial.js: обучение перед первой главой готово');
})();
