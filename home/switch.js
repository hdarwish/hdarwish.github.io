// A small queueing simulation. Requests arrive, call a model that is sometimes
// slow or broken, and are drawn on the tape as they finish. The switch adds
// retries, a second model, a queue and more workers.
(function () {
    const { $, calm, scene } = home;
    const stage = $('.stage'), nav = $('#nav'), canvas = $('.tape'), layer = $('#layer'), crowd = $('#crowd'), outage = $('#outage');
    const rate = $('#rate'), mood = $('.mood'), word = $('#mood'), gist = $('#gist');
    const g = canvas.getContext('2d');
    const OK = 0, SAVED = 1, LOST = 2;
    const STEP = 9, BAR = 6, CAP = 12, WINDOW = 100;
    const MAIN_FAILS = 0.16, SECOND_FAILS = 0.05;
    const FLIPS_ITSELF_AFTER = 5000;

    let on = true, touched = false, clock = 0, due = 0, busy = [], queue = [], tape = [], shown = 0, W = 0, H = 0, sinceText = 0, open = 0, fail = -1, ink = '', pale = '', mark = '';
    const crowded = () => 'on' in crowd.dataset, dead = () => 'on' in outage.dataset;
    const workers = () => (on ? (crowded() ? 70 : 24) : 15);

    // One model call: how long it takes and whether it answers.
    function call(second) {
        const gone = !second && dead();
        const fails = gone || Math.random() < (second ? SECOND_FAILS : MAIN_FAILS);
        return { ms: gone ? 90 : 260 + Math.random() * 420 + (fails ? 240 : 0), fails };
    }
    // Everything that happens to a request once a worker takes it.
    function serve(waited) {
        let r = call(false), ms = waited + r.ms, tries = 1;
        while (on && r.fails && tries < 5) {
            r = call(tries > 1 || dead());
            ms += 60 * tries + r.ms;
            tries++;
        }
        return { ends: clock + ms - waited, ms, lit: on, kind: r.fails ? LOST : tries > 1 || waited > 40 ? SAVED : OK };
    }
    function step(dt) {
        clock += dt;
        busy = busy.filter((r) => { if (r.ends > clock) return true; tape.push(r); return false; });
        while (queue.length && busy.length < workers()) busy.push(serve(clock - queue.shift()));
        due -= dt;
        while (due <= 0) {
            due += -Math.log(1 - Math.random()) * (crowded() ? 15 : 45);
            if (busy.length < workers()) busy.push(serve(0));
            else if (on) queue.push(clock);
            else tape.push({ ms: 40, kind: LOST });
        }
        if (tape.length > 1200) { shown -= tape.length - 900; tape.splice(0, tape.length - 900); }
    }
    const answered = () => { const l = tape.slice(-WINDOW); return l.length ? l.filter((r) => r.kind !== LOST).length / l.length : 1; };

    function size() {
        const dpr = Math.min(devicePixelRatio || 1, 2);
        W = canvas.clientWidth; H = canvas.clientHeight;
        canvas.width = W * dpr; canvas.height = H * dpr;
    }
    function paint() {
        // Set on every draw: a browser may reset the canvas when it is short of memory.
        const scale = canvas.width / W;
        g.setTransform(scale, 0, 0, scale, 0, 0);
        g.clearRect(0, 0, W, H);
        g.fillStyle = g.strokeStyle = ink;
        g.lineWidth = 1.5;
        const base = H - 10;
        g.fillRect(0, base + 4, W, 2);
        for (let i = Math.floor(shown), x = W - 2 - BAR - (shown % 1) * STEP; i >= 0 && x > -STEP; i--, x -= STEP) {
            const r = tape[i];
            if (!r) continue;
            const h = Math.max(10, Math.min(base - 4, r.ms / 1500 * base));
            // What was answered while the switch was off stays pale, so turning it on sweeps in from the right.
            g.fillStyle = r.lit ? ink : pale;
            if (r.kind === LOST) {
                g.beginPath();
                g.moveTo(x, base - BAR - 3); g.lineTo(x + BAR, base - 3);
                g.moveTo(x + BAR, base - BAR - 3); g.lineTo(x, base - 3);
                g.stroke();
            } else if (r.kind === SAVED) {
                g.strokeRect(x + 0.75, base - h, BAR - 1.5, h);
                g.fillStyle = mark;
                g.fillRect(x, base - h - 1, BAR, CAP);
            } else {
                g.fillRect(x, base - h, BAR, h);
            }
        }
    }
    function tell(now) {
        const a = answered(), f = Math.min(1, Math.max(0, (0.985 - a) / 0.1)).toFixed(3);
        if (f !== fail || now) {
            fail = f;
            stage.style.setProperty('--fail', f);
        }
        if (now) {
            const css = getComputedStyle(stage);
            [ink, pale, mark] = ['--ink', '--pale', '--mark'].map((name) => css.getPropertyValue(name));
        }
        if (!now && sinceText < 350) return;
        sinceText = 0;
        rate.textContent = (a === 1 ? '100' : (a * 100).toFixed(1)) + '%';
        mood.dataset.mood = a >= 0.96 ? 'good' : on ? 'busy' : 'bad';
        word.textContent = a >= 0.96 ? 'got an answer' : on ? 'answered, and catching up' : 'answered, the rest got lost';
    }
    function explain() {
        gist.textContent = on
            ? dead() ? 'Switch on. The AI is unplugged, its stand-in took over, and people still get an answer.'
                : crowded() ? 'Switch on. The crowd waits in a short line while more hands arrive. A bit slower, but nobody is sent home.'
                    : 'Switch on. A slow answer gets a second try, a broken one gets a stand-in, and a crowd gets a line to wait in.'
            : dead() ? 'Switch off, and the AI is unplugged. Nobody takes over. This is a demo on a bad day.'
                : crowded() ? 'Switch off, and a crowd at the door. There is no line to wait in, so most are sent home.'
                    : 'Switch off. Every slow or broken answer is simply lost. Go on, flip it.';
        crowd.textContent = crowded() ? 'Send the crowd home' : 'Send a crowd';
        outage.textContent = dead() ? 'Plug the AI back in' : 'Unplug the AI';
    }
    const wake = scene(stage, (dt) => {
        open += dt;
        if (!on && !touched && open > FLIPS_ITSELF_AFTER) flip(true);
        for (let t = 0; t < dt; t += 8) step(Math.min(8, dt - t));
        // The tape follows the newest request without jumping.
        shown += (tape.length - 1 - shown) * Math.min(1, dt / 260);
        sinceText += dt;
        tell();
        paint();
    });
    function rehearse() {
        for (let t = 0; t < 26000; t += 8) step(8);
        shown = tape.length - 1;
        tell(true);
        paint();
    }
    // Without motion, each choice jumps straight to its result.
    const settle = () => (calm.matches ? rehearse() : wake());
    function flip(to) { on = to; layer.setAttribute('aria-checked', on); if (!on) queue = []; explain(); settle(); }
    layer.addEventListener('click', () => { touched = true; flip(!on); });
    [crowd, outage].forEach((b) => b.addEventListener('click', () => { touched = true; b.toggleAttribute('data-on'); explain(); settle(); }));
    new ResizeObserver(() => { size(); paint(); }).observe(canvas);
    canvas.addEventListener('contextrestored', paint);
    addEventListener('modechange', () => { tell(true); paint(); });
    new IntersectionObserver(([e]) => nav.classList.toggle('plain', !e.isIntersecting), { rootMargin: '-60px 0px 0px' }).observe(stage);

    // Open on trouble, then show once what the switch does.
    stage.classList.add('live');
    on = calm.matches;
    layer.setAttribute('aria-checked', on);
    size();
    explain();
    rehearse();
})();
