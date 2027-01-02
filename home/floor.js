// Draws the projects listed in index.html as one floor: a plate per .area, a box
// per project, an arc per data-with. Scrolling moves the camera, a chosen box
// lifts and says one line, and a box that is knocked out is drawn again.
(function () {
    const { $, $$, calm, scene } = home;
    const walk = $('.walk'), stand = $('.stand'), view = $('.view'), panel = $('.panel');
    const typed = $('.typed'), heard = $('.heard'), open = $('#open'), knock = $('#knock');

    // ---- drawing: x and y lie on the floor, z goes up ----
    const KX = 86.6, KY = 55, KZ = 100, SIDE = 1, TALL = 0.28, PITCH = 1.22;
    const at2 = (x, y, z = 0) => [(x - y) * KX, (x + y) * KY - z * KZ];
    const pt = (...p) => at2(...p).map(Math.round).join();
    const path = (cls, pts) => `<path class="${cls}" d="M${pts.map((p) => pt(...p)).join(' L')}Z"/>`;
    function block(x, y, w, d, h) {
        const a = x + w, b = y + d, right = [[a, b], [a, y], [a, y, h], [a, b, h]];
        return path('side', [[x, b], [a, b], [a, b, h], [x, b, h]]) + path('side', right) + path('side r', right) + path('roof', [[x, y, h], [a, y, h], [a, b, h], [x, b, h]]);
    }
    function slab(x, y, w, d) {
        const a = x + w, b = y + d, t = -0.07;
        return path('edge', [[x, b], [a, b], [a, y], [a, y, t], [a, b, t], [x, b, t]]) + path('roof', [[x, y], [a, y], [a, b], [x, b]]);
    }
    const HATCH = '<defs><pattern id="hatch" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(58)"><path d="M0 0H9"/></pattern></defs>';

    const areas = $$('[data-area]');
    const data = {};
    let plates = '';
    areas.slice(1).forEach((area, i) => {
        const x = (i % 2) * 3.3, y = (i >> 1) * 3.6, [X, Y] = at2(x + 0.2, y + 2.86);
        plates += `<g class="plate" data-plate="${area.dataset.area}">${slab(x, y, 2.55, 3)}<text transform="matrix(.866 .55 -.866 .55 ${X.toFixed()} ${(Y + 5).toFixed()})">${area.dataset.plate}</text></g>`;
        $$('[data-box]', area).forEach((li, n) => {
            const a = $('h4 a', li);
            data[li.dataset.box] = {
                li, name: a.textContent, line: $('b', li).textContent, go: a, lines: li.dataset.label.split('|'), ties: [],
                x: x + 0.15 + (n % 2) * PITCH, y: y + 0.15 + (n >> 1) * PITCH, n: i * 3 + n,
            };
        });
    });
    let arcs = '';
    for (const k in data) {
        const { with: other, why } = data[k].li.dataset;
        if (!other) continue;
        data[k].ties.push([other, why]);
        data[other].ties.push([k, why]);
        // From the back corner of one roof to the back corner of the other.
        const [x1, y1] = at2(data[k].x, data[k].y, TALL), [x2, y2] = at2(data[other].x, data[other].y, TALL);
        const lift = 10 + 0.58 * Math.hypot(x2 - x1, y2 - y1);
        arcs += `<path class="wire" data-wire="${k} ${other}" d="M${x1.toFixed()},${y1.toFixed()} Q${((x1 + x2) / 2).toFixed()},${((y1 + y2) / 2 - lift).toFixed()} ${x2.toFixed()},${y2.toFixed()}"/>`;
    }
    const keys = Object.keys(data).sort((a, b) => data[a].x + data[a].y - data[b].x - data[b].y);
    let made = '', names = '';
    for (const k of keys) {
        const { x, y, n, lines, name, line, go } = data[k], a = x + SIDE, b = y + SIDE;
        const [X, Y] = at2(x + SIDE / 2, y + SIDE / 2, TALL).map(Math.round);
        made += `<a class="box" data-go="${k}" href="${go.getAttribute('href')}"${go.target ? ' target="_blank" rel="noopener"' : ''} aria-label="${name}. ${line}" style="--n:${n}">${path('ghost', [[x, y], [a, y], [a, b], [x, b]])}<path class="gone" d="M${pt(x + 0.5, y)} L${pt(x + 0.5, b)} M${pt(x, y + 0.5)} L${pt(a, y + 0.5)}"/><g class="body">${block(x, y, SIDE, SIDE, TALL)}</g></a>`;
        names += `<text class="word" data-word="${k}" style="--n:${n}" x="${X}" y="${Y}" text-anchor="middle">${lines.map((l, i) => `<tspan x="${X}" dy="${i ? 1.02 : lines.length > 1 ? -0.12 : 0.35}em">${l}</tspan>`).join('')}</text>`;
    }
    view.innerHTML = `<svg id="plan" class="ink" role="group" aria-label="My projects as boxes on one floor">${HATCH}<g class="ground">${plates}</g>${made}<g class="wires" aria-hidden="true">${arcs}</g><g aria-hidden="true">${names}</g></svg>`;

    stand.classList.add('live');

    const plan = $('#plan'), total = keys.length;
    const boxes = Object.fromEntries($$('[data-go]').map((b) => [b.dataset.go, b]));
    const words = Object.fromEntries($$('[data-word]').map((w) => [w.dataset.word, w]));
    const wires = $$('[data-wire]');
    let chosen = null, busy = false, typing = 0;

    // ---- the panel types its lines ----
    function write(lines) {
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
        }, 14);
    }
    const mark = (key, name, yes) => { boxes[key].classList.toggle(name, yes); words[key].classList.toggle(name, yes); };

    // On a phone the panel scrolls away under the plan, so a chosen box brings it back to the bottom edge.
    const narrow = matchMedia('(max-width: 860px)');
    let dock = null, reached = false, held = false;
    function reveal(key) {
        held = false;
        if (!narrow.matches) return;
        if (at === 'all' && !dock) { panel.scrollIntoView({ block: 'nearest' }); return; }
        if (!dock) stand.style.setProperty('--gap', panel.offsetHeight + 16 + 'px');
        dock = data[key].li;
        reached = false;
        panel.classList.add('dock');
    }
    function undock() { dock = null; held = false; panel.classList.remove('dock'); }
    const inView = () => { const r = panel.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight + 1; };

    function choose(key) {
        if (busy) return;
        reveal(key);
        if (key === chosen) return;
        chosen = key;
        const d = data[key], tied = new Set(d.ties.map(([k]) => k));
        wires.forEach((w) => w.classList.toggle('on', w.dataset.wire.split(' ').includes(key)));
        keys.forEach((k) => {
            mark(k, 'on', k === key);
            mark(k, 'tied', tied.has(k));
            data[k].li.classList.toggle('here', k === key);
        });
        write([[d.name + '. ' + d.line], ...d.ties.map(([k, why]) => ['Tied to ' + data[k].name + ': ' + why + '.', 'good'])]);
        open.hidden = false;
        open.textContent = 'Open ' + d.name;
        open.href = d.go.getAttribute('href');
        open.target = d.go.target;
        knock.textContent = 'Knock it out';
    }
    for (const k of keys) {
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
            if (at !== 'all' && b.matches(':focus-visible')) { at = data[k].li.closest('.area').dataset.area; to = frame(spot[at]); if (calm.matches) look(cam = to); else wake(); }
        });
        // The first tap tells, the second one opens. A mouse has already pointed.
        b.addEventListener('click', (e) => {
            const first = touch && !wasChosen;
            touch = false;
            if (busy || first) {
                e.preventDefault();
                choose(k);
                if (at === 'all') return;
                dock = data[k].li;
                reached = false;
                held = true;
                dock.scrollIntoView();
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
        const key = chosen, name = data[key].name, mine = wires.filter((w) => w.classList.contains('on'));
        write([[name + ' is gone.', 'bad'], ['Only pretending. Nothing real went down.']]);
        mark(key, 'hit', true);
        await wait(450);
        mark(key, 'down', true);
        mine.forEach((w) => w.classList.replace('on', 'cut'));
        await wait(1100);
        write([['The plan says ' + total + ' boxes. I count ' + (total - 1) + '. Drawing one more.']]);
        mark(key, 'planned', true);
        await wait(1900);
        mark(key, 'hit', false);
        mark(key, 'down', false);
        mark(key, 'above', true);
        void plan.getBoundingClientRect();
        mark(key, 'above', false);
        mark(key, 'planned', false);
        mine.forEach((w) => w.classList.replace('cut', 'on'));
        write([[name + ' is back. All ' + total + ' standing, and nobody had to be woken up.', 'good']]);
        await wait(700);
        busy = false;
        knock.removeAttribute('aria-disabled');
    });

    // ---- the camera follows the area being read ----
    const spot = {};
    const all = $('.ground').getBBox();
    spot.all = [all.x + all.width / 2, all.y + all.height / 2 - 40, all.width + 40, all.height + 130];
    $$('[data-plate]', plan).forEach((g) => { const r = g.getBBox(); spot[g.dataset.plate] = [r.x + r.width / 2, r.y + r.height / 2 - 18, r.width + 70, r.height + 95]; });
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
    const wake = scene(walk, (dt) => {
        if (!cam || !to) return false;
        const k = 1 - Math.exp(-dt / 210);
        cam = cam.map((n, i) => n + (to[i] - n) * k);
        const near = Math.abs(to[2] - cam[2]) + Math.abs(to[0] - cam[0]) + Math.abs(to[1] - cam[1]) < 0.6;
        if (near) cam = to;
        look(cam);
        return !near;
    });
    function aim(jump) {
        const line = innerHeight * (narrow.matches ? 0.72 : 0.55);
        if (dock) {
            const r = dock.getBoundingClientRect(), v = view.getBoundingClientRect(), nav = $('#nav').offsetHeight;
            const seen = r.bottom > (narrow.matches ? v.bottom : nav) && r.top < innerHeight;
            reached ||= seen;
            if ((reached && !seen) || v.top < nav - 1) undock();
        }
        // After a tap the camera stays on that box's area for as long as its text is on screen.
        const read = held ? dock.closest('.area') : areas.filter((a) => a.getBoundingClientRect().top < line).pop() || areas[0];
        const now = read.dataset.area;
        if (now === at && !jump) return;
        at = now;
        to = frame(spot[at]);
        if (jump || calm.matches) look(cam = to); else wake();
    }
    addEventListener('scroll', () => aim(), { passive: true });
    new ResizeObserver(() => aim(true)).observe(view);

    aim(true);
    write([['Point at a box, or tap one. The dashed lines are family ties.']]);
    // The boxes land when a visitor first gets here.
    if (!calm.matches) {
        new IntersectionObserver(([e], self) => {
            if (!e.isIntersecting) return;
            self.disconnect();
            plan.classList.add('build');
            setTimeout(() => plan.classList.remove('build'), 2400);
        }, { threshold: 0.25 }).observe(view);
    }

    // ---- the journey on the same kind of floor: a plate per city, a block per job ----
    const cities = [];
    $$('.jobs li').reverse().forEach((li) => {
        const { city, years } = li.dataset;
        if (cities.at(-1)?.city !== city) cities.push({ city, years: [] });
        cities.at(-1).years.push(+years || (Date.now() - new Date(li.dataset.since)) / 31557600000);
    });
    let x = 0, trip = '', labels = '';
    for (const { city, years } of cities) {
        const w = 1.15 * years.length + 0.15, y = -x * 0.62, [X, Y] = at2(x + w, y + 1.35);
        trip += slab(x, y, w, 1.35) + years.map((h, i) => block(x + 0.15 + i * 1.15, y + 0.2, 0.95, 0.95, h * 0.2)).join('');
        labels += `<text x="${X.toFixed()}" y="${(Y + 52).toFixed()}" text-anchor="middle">${city}</text>`;
        x += w + 0.3;
    }
    $('.trip').innerHTML = `<svg class="ink" viewBox="-130 -170 1330 560" role="img" aria-label="Four city plates: ${cities.map((c) => c.city).join(', ')}. One block per job, and a taller block is a longer stay.">${trip}${labels}</svg>`;
})();
