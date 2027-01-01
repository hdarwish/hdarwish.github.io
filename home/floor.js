// One floor plan for the whole walk. Scrolling moves the camera, a chosen box
// lifts and says one line, and a box that is knocked out is drawn again.
(function () {
    const { $, $$, calm, animate } = home;
    const data = JSON.parse($('#boxes').textContent);
    const view = $('.view'), plan = $('#plan'), panel = $('.panel');
    const typed = $('.typed'), heard = $('.heard'), open = $('#open'), knock = $('#knock');
    const boxes = Object.fromEntries($$('[data-box]').map((b) => [b.dataset.box, b]));
    const words = Object.fromEntries($$('[data-word]').map((w) => [w.dataset.word, w]));
    const wires = $$('[data-wire]'), total = Object.keys(boxes).length;
    const START = 'Point at a box, or tap one. The dashed lines join projects built with the same thing.';
    let chosen = null, busy = false, typing = 0;
    panel.hidden = false;

    // ---- the panel types one line ----
    function write(lines, speed = 14) {
        clearInterval(typing);
        heard.textContent = lines.map((l) => l[0]).join(' ');
        const spans = lines.map(([, kind]) => { const s = document.createElement('span'); if (kind) s.className = kind; return s; });
        typed.replaceChildren(...spans.flatMap((s, i) => (i ? ['\n', s] : [s])));
        if (calm.matches) { spans.forEach((s, i) => { s.textContent = lines[i][0]; }); return; }
        let i = 0, n = 0;
        typing = setInterval(() => {
            n += 2;
            spans[i].textContent = lines[i][0].slice(0, n);
            if (n >= lines[i][0].length) { i++; n = 0; }
            if (i === lines.length) clearInterval(typing);
        }, speed);
    }
    const mark = (key, name, yes) => { boxes[key].classList.toggle(name, yes); words[key].classList.toggle(name, yes); };

    // On a phone the panel scrolls away under the plan, so a chosen box brings it back to the bottom edge.
    const narrow = matchMedia('(max-width: 860px)');
    let dock = null, reached = false;
    function reveal(key) {
        if (!narrow.matches) return;
        if (at === 'all' && !dock) { panel.scrollIntoView({ block: 'nearest' }); return; }
        if (!dock) panel.parentElement.style.setProperty('--gap', panel.offsetHeight + 16 + 'px');
        dock = $('#p-' + key);
        reached = false;
        panel.classList.add('dock');
    }
    function undock() { dock = null; panel.classList.remove('dock'); }
    const inView = () => { const r = panel.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight + 1; };

    function choose(key) {
        if (busy) return;
        reveal(key);
        if (key === chosen) return;
        chosen = key;
        const d = data[key], ties = new Set();
        wires.forEach((w) => {
            const ends = w.dataset.wire.split(' '), on = ends.includes(key);
            w.classList.toggle('on', on);
            if (on) ends.forEach((k) => ties.add(k));
        });
        for (const k in boxes) {
            mark(k, 'on', k === key);
            mark(k, 'tied', k !== key && ties.has(k));
        }
        $$('.here').forEach((li) => li.classList.remove('here'));
        $('#p-' + key).classList.add('here');
        const shares = d.ties.map(([name, why]) => why + ' with ' + name);
        write([[d.n + '. ' + d.t + '.'], ...(shares.length ? [['Shares ' + shares.join(', ') + '.', 'good']] : [])]);
        open.hidden = false;
        open.textContent = 'Open ' + d.n;
        open.href = d.go;
        open.target = d.go.startsWith('http') ? '_blank' : '';
        open.rel = 'noopener';
        knock.textContent = 'Knock it out';
    }
    for (const k in boxes) {
        const b = boxes[k];
        let wasChosen = false, touch = false, rest = 0;
        // Only a resting mouse changes the choice, so the way to the panel does not.
        b.addEventListener('pointermove', (e) => {
            if (e.pointerType !== 'mouse') return;
            clearTimeout(rest);
            if (chosen) rest = setTimeout(choose, 70, k); else choose(k);
        });
        b.addEventListener('pointerleave', () => clearTimeout(rest));
        b.addEventListener('pointerdown', (e) => { wasChosen = chosen === k && inView(); touch = e.pointerType !== 'mouse'; });
        b.addEventListener('focus', () => {
            choose(k);
            if (at !== 'all' && b.matches(':focus-visible')) { at = data[k].on; to = frame(spot[at]); if (calm.matches) look(cam = to); else wake(); }
        });
        // The first tap tells, the second one opens. A mouse has already pointed.
        b.addEventListener('click', (e) => {
            const first = touch && !wasChosen;
            touch = false;
            if (busy || first) {
                e.preventDefault();
                choose(k);
                if (at !== 'all') $('#p-' + k).scrollIntoView();
            }
        });
    }

    // ---- knock a box out: the plan still has it, so it is drawn again ----
    const wait = (ms) => new Promise((done) => setTimeout(done, ms));
    knock.addEventListener('click', async () => {
        if (busy) return;
        if (!chosen) choose('herald');
        busy = true;
        knock.setAttribute('aria-disabled', 'true');
        const key = chosen, name = data[key].n, mine = wires.filter((w) => w.classList.contains('on'));
        write([[name + ' is gone.', 'bad'], ['A demonstration. Nothing real went down.']]);
        mark(key, 'hit', true);
        await wait(450);
        mark(key, 'down', true);
        mine.forEach((w) => w.classList.replace('on', 'cut'));
        await wait(1100);
        write([['The plan has ' + total + ' boxes. ' + (total - 1) + ' are standing. 1 to add.']]);
        mark(key, 'planned', true);
        await wait(1900);
        mark(key, 'hit', false);
        mark(key, 'down', false);
        mark(key, 'above', true);
        void plan.getBoundingClientRect();
        mark(key, 'above', false);
        mark(key, 'planned', false);
        mine.forEach((w) => w.classList.replace('cut', 'on'));
        write([[name + ' is back. ' + total + ' of ' + total + ' standing; nothing else stopped.', 'good']]);
        await wait(700);
        busy = false;
        knock.removeAttribute('aria-disabled');
    });

    // ---- the camera follows the area being read ----
    const areas = $$('[data-area]');
    const spot = { all: [-26, 335, 1130, 790] };
    $$('[data-plate]').forEach((g) => { const r = g.getBBox(); spot[g.dataset.plate] = [r.x + r.width / 2, r.y + r.height / 2 - 18, r.width + 70, r.height + 95]; });
    let cam = null, to = null, at = '';
    function frame([cx, cy, w, h]) {
        const r = view.clientWidth / view.clientHeight;
        const W = Math.max(w, h * r), H = W / r;
        return [cx - W / 2, cy - H / 2, W, H];
    }
    function look(v) {
        plan.setAttribute('viewBox', v.map((n) => n.toFixed(1)).join(' '));
        const u = v[2] / view.clientWidth;
        plan.style.setProperty('--u', u.toFixed(3));
        plan.classList.toggle('far', u > 1.75);
    }
    const wake = animate(view, (dt) => {
        if (!cam || !to) return false;
        const k = 1 - Math.exp(-dt / 210);
        cam = cam.map((n, i) => n + (to[i] - n) * k);
        const near = Math.abs(to[2] - cam[2]) + Math.abs(to[0] - cam[0]) + Math.abs(to[1] - cam[1]) < 0.6;
        if (near) cam = to;
        look(cam);
        return !near;
    });
    function aim(jump) {
        const line = innerWidth > 860 ? innerHeight * 0.55 : innerHeight * 0.72;
        const now = areas.filter((a) => a.getBoundingClientRect().top < line).pop() || areas[0];
        if (dock) {
            const r = dock.getBoundingClientRect(), v = view.getBoundingClientRect(), seen = r.bottom > v.bottom && r.top < innerHeight;
            reached ||= seen;
            if ((reached && !seen) || !narrow.matches || v.top < $('.nav').offsetHeight - 1) undock();
        }
        if (now.dataset.area === at && !jump) return;
        at = now.dataset.area;
        to = frame(spot[at]);
        if (jump || calm.matches) { cam = to; look(cam); } else wake();
    }
    addEventListener('scroll', () => aim(), { passive: true });
    new ResizeObserver(() => aim(true)).observe(view);
    aim(true);

    addEventListener('fresh', (e) => { const p = e.detail.posts[0]; if (p) data.journal.t = 'A new note most mornings. Latest: ' + p.title.replace(/[.?!]$/, ''); });
    write([[START]], 10);
    if (!calm.matches) {
        plan.classList.add('build');
        setTimeout(() => plan.classList.remove('build'), 3600);
    }
})();
