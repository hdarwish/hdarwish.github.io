// A small queueing simulation. Requests arrive, call a model that is sometimes
// slow or broken, and are drawn on the tape as they finish. The switch adds
// what Hafs adds: retries, a second model, a queue and more workers.
(function () {
    const { $, calm, animate } = home;
    const root = document.documentElement;
    const stage = $('.stage'), canvas = $('.tape'), layer = $('#layer'), crowd = $('#crowd'), outage = $('#outage');
    const rate = $('#rate'), count = $('#n'), gist = $('#gist');
    const g = canvas.getContext('2d');
    const OK = 0, SAVED = 1, LOST = 2;
    const STEP = 9, BAR = 6, WINDOW = 100;
    const MAIN_FAILS = 0.16, SECOND_FAILS = 0.05;

    let on = true, touched = false, clock = 0, due = 0, busy = [], queue = [], tape = [], shown = 0, shift = 0, W = 0, H = 0, colors = {}, sinceText = 0;
    const flag = (b) => b.getAttribute('aria-pressed') === 'true';
    const workers = () => (on ? (flag(crowd) ? 70 : 24) : 15);

    // One model call: how long it takes and whether it answers.
    function call(second) {
        const dead = !second && flag(outage);
        const fails = dead || Math.random() < (second ? SECOND_FAILS : MAIN_FAILS);
        return { ms: dead ? 90 : 260 + Math.random() * 420 + (fails ? 240 : 0), fails };
    }
    // Everything that happens to a request once a worker takes it.
    function serve(waited) {
        let r = call(false), ms = waited + r.ms, tries = 1;
        while (on && r.fails && tries < 5) {
            r = call(tries > 1 || flag(outage));
            ms += 60 * tries + r.ms;
            tries++;
        }
        return { ends: clock + ms - waited, ms, kind: r.fails ? LOST : tries > 1 || waited > 40 ? SAVED : OK };
    }
    function step(dt) {
        clock += dt;
        busy = busy.filter((r) => { if (r.ends > clock) return true; tape.push(r); return false; });
        while (queue.length && busy.length < workers()) busy.push(serve(clock - queue.shift()));
        due -= dt;
        while (due <= 0) {
            due += -Math.log(1 - Math.random()) * (flag(crowd) ? 15 : 45);
            if (busy.length < workers()) busy.push(serve(0));
            else if (on) queue.push(clock);
            else tape.push({ ms: 40, kind: LOST });
        }
        if (tape.length > 1200) { shown -= tape.length - 900; tape.splice(0, tape.length - 900); }
    }
    const last = () => tape.slice(-WINDOW);
    const answered = () => { const l = last(); return l.length ? l.filter((r) => r.kind !== LOST).length / l.length : 1; };

    function size() {
        const dpr = Math.min(devicePixelRatio || 1, 2);
        W = canvas.clientWidth; H = canvas.clientHeight;
        canvas.width = W * dpr; canvas.height = H * dpr;
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    function paint() {
        const ink = getComputedStyle(stage).color;
        g.clearRect(0, 0, W, H);
        g.fillStyle = g.strokeStyle = ink;
        g.lineWidth = 1.5;
        const base = H - 14;
        g.fillRect(0, base + 4, W, 2);
        for (let i = Math.floor(shown), x = W - 2 - BAR + (shown % 1 ? -(shown % 1) * STEP : 0); i >= 0 && x > -STEP; i--, x -= STEP) {
            const r = tape[i];
            if (!r) continue;
            const h = Math.max(10, Math.min(base - 4, r.ms / 1500 * base));
            if (r.kind === LOST) {
                // A lost request is a gap with a cross where the answer should be.
                g.beginPath();
                g.moveTo(x, base - BAR - 3); g.lineTo(x + BAR, base - 3);
                g.moveTo(x + BAR, base - BAR - 3); g.lineTo(x, base - 3);
                g.stroke();
            } else if (r.kind === SAVED) {
                g.strokeRect(x + 0.75, base - h, BAR - 1.5, h);
            } else {
                g.fillRect(x, base - h, BAR, h);
            }
        }
    }
    function tell(now) {
        const a = answered();
        root.style.setProperty('--fail', Math.min(1, Math.max(0, (0.985 - a) / 0.1)).toFixed(3));
        if (!now && sinceText < 350) return;
        sinceText = 0;
        rate.textContent = (a === 1 ? '100' : (a * 100).toFixed(1)) + '%';
        count.textContent = Math.min(WINDOW, tape.length);
    }
    function explain() {
        const c = flag(crowd), o = flag(outage);
        gist.textContent = on
            ? o ? 'The main model is dead. Requests move to the second model, so people still get an answer.'
                : c ? 'The crowd waits in a short queue while more workers start. Slower for a moment, but nobody is turned away.'
                    : 'With the layer on, slow answers are retried, a dead model is swapped for a second one, and crowds wait in a queue.'
            : o ? 'The only model is dead, and nothing takes over. This is a demo on a bad day.'
                : c ? 'Too many people at once. With no queue, most are turned away.'
                    : 'With the layer off, every slow or broken answer is lost. This is how a demo meets real traffic.';
    }
    const wake = animate(stage, (dt) => {
        for (let t = 0; t < dt; t += 8) step(Math.min(8, dt - t));
        // The tape follows the newest request without jumping.
        shown += (tape.length - 1 - shown) * Math.min(1, dt / 260);
        sinceText += dt;
        tell();
        paint();
    });
    // Without motion, each choice jumps straight to its result.
    function settle() {
        if (!calm.matches) return wake();
        for (let t = 0; t < 26000; t += 8) step(8);
        shown = tape.length - 1;
        tell(true); paint();
    }
    function flip(to) { on = to; layer.setAttribute('aria-checked', on); if (!on) queue = []; explain(); settle(); }
    layer.addEventListener('click', () => { touched = true; flip(!on); });
    [crowd, outage].forEach((b) => b.addEventListener('click', () => { touched = true; b.setAttribute('aria-pressed', !flag(b)); explain(); settle(); }));
    new ResizeObserver(() => { size(); paint(); }).observe(canvas);
    addEventListener('modechange', paint);
    new IntersectionObserver(([e]) => $('.nav').classList.toggle('plain', !e.isIntersecting), { rootMargin: '-60px 0px 0px' }).observe(stage);

    stage.classList.add('live');

    // Open on trouble, then show once what the switch does.
    size();
    on = calm.matches;
    for (let t = 0; t < 26000; t += 8) step(8);
    shown = tape.length - 1;
    layer.setAttribute('aria-checked', on);
    explain(); tell(true); paint();
    if (!on) setTimeout(() => { if (!touched) flip(true); }, 6000);
})();
