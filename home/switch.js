// A small queueing simulation of a shop chatbot. Questions arrive, call a model
// that is sometimes slow or broken, and are drawn on the tape as they finish.
// The switch adds retries, a second model, a queue and more workers.
(function () {
    const { $, calm, scene } = home;
    const stage = $('.stage'), nav = $('#nav'), canvas = $('.tape'), layer = $('#layer'), crowd = $('#crowd'), outage = $('#outage');
    const rate = $('#rate'), gist = $('#gist');
    const g = canvas.getContext('2d');
    const OK = 0, SAVED = 1, LOST = 2;
    const STEP = 9, BAR = 6, CAP = 12, WINDOW = 100;
    const MAIN_FAILS = 0.08, MAIN_SLOW = 0.08, SECOND_FAILS = 0.05, TOO_SLOW = 900;
    const CROWD = 500;
    const FLIPS_ITSELF_AFTER = 7000;

    let on = true, touched = false, clock = 0, due = 0, busy = [], queue = [], tape = [], shown = 0, sent = 0, left = 0, saved = 0, W = 0, H = 0, sinceText = 0, open = 0, fail = -1, ink = '', pale = '', mark = '';
    const dead = () => 'on' in outage.dataset;
    const workers = () => (on ? 24 + queue.length / 4 : 15);

    // One model call: how long it takes, and whether it fails or takes too long.
    function call(second) {
        if (!second && dead()) return { ms: 90, failed: true };
        const failed = Math.random() < (second ? SECOND_FAILS : MAIN_FAILS), slow = !failed && !second && Math.random() < MAIN_SLOW;
        return { ms: slow ? TOO_SLOW : 260 + Math.random() * 420, failed, slow };
    }
    // Everything that happens to a question once a worker takes it.
    function serve(waited, guest) {
        let r = call(false), ms = waited + r.ms, tries = 1;
        while (on && (r.failed || r.slow) && tries < 5) {
            r = call(r.failed || tries > 1);
            ms += 60 * tries + r.ms;
            tries++;
        }
        return { ends: clock + ms - waited, ms, guest, lit: on, kind: r.failed || r.slow ? LOST : tries > 1 || waited > 40 ? SAVED : OK };
    }
    function finish(r) {
        tape.push(r);
        if (!r.guest || !left) return;
        if (r.kind !== LOST) saved++;
        if (!--left) explain();
    }
    function arrive(guest) {
        if (busy.length < workers()) busy.push(serve(0, guest));
        else if (on) queue.push({ since: clock, guest });
        else finish({ ms: 40, kind: LOST, guest });
    }
    function step(dt) {
        clock += dt;
        busy = busy.filter((r) => { if (r.ends > clock) return true; finish(r); return false; });
        while (queue.length && busy.length < workers()) { const q = queue.shift(); busy.push(serve(clock - q.since, q.guest)); }
        due -= dt;
        while (due <= 0) {
            due += -Math.log(1 - Math.random()) * 45;
            arrive(false);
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
            const h = Math.max(10, (base - 4) * (1 - Math.exp(-r.ms / 1000)));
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
        rate.textContent = Math.round(a * WINDOW);
    }
    function story() {
        const many = sent.toLocaleString('en');
        if (left) return on ? `${many} customers came at once. They are waiting in line.` : `${many} customers came at once.`;
        if (sent) return saved === sent ? `${many} customers came at once. They waited in line, and all of them got an answer.`
            : `${many} customers came at once. ${saved.toLocaleString('en')} got an answer, ${(sent - saved).toLocaleString('en')} were lost.`;
        if (dead()) return on ? 'The AI broke. The backup took over, and customers still get an answer.' : 'The AI broke. Nothing takes over, so every question is lost.';
        return on ? 'If the AI is slow, we ask again. If it fails, a backup answers. If everyone comes at once, they wait in line.' : 'Just the AI, nothing around it. Slow or failed questions are lost.';
    }
    function explain() {
        const part = document.createElement('b');
        part.textContent = `My part, the production layer: ${on ? 'on' : 'off'}.`;
        gist.replaceChildren(part, ' ' + story());
        outage.textContent = dead() ? 'Fix the AI' : 'Break the AI';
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
        const crowded = left;
        for (let t = 0; t < 26000 && (left || !crowded); t += 8) step(8);
        shown = tape.length - 1;
        tell(true);
        paint();
    }
    // Without motion, each choice jumps straight to its result.
    const settle = () => (calm.matches ? rehearse() : wake());
    function flip(to) {
        on = to;
        layer.setAttribute('aria-checked', on);
        sent = left = 0;
        if (!on) queue.splice(0).forEach(() => tape.push({ ms: 40, kind: LOST }));
        explain();
        settle();
    }
    layer.addEventListener('click', () => { touched = true; flip(!on); });
    outage.addEventListener('click', () => { touched = true; sent = left = 0; outage.toggleAttribute('data-on'); explain(); settle(); });
    crowd.addEventListener('click', () => {
        touched = true;
        if (!left) sent = saved = 0;
        sent += CROWD; left += CROWD;
        for (let i = 0; i < CROWD; i++) arrive(true);
        explain();
        settle();
    });
    // A browser may turn the ring on for a clicked switch, for example after changing windows.
    layer.addEventListener('pointerdown', () => { layer.dataset.pointed = ''; });
    addEventListener('keydown', (e) => { if (['Tab', 'Enter', ' '].includes(e.key)) delete layer.dataset.pointed; });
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
