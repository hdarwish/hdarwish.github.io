// The lens: a second copy of the page, drawn as data, seen through a circle.
(function () {
    const { $, $$, calm, animate } = home;
    const sheet = $('.sheet'), ink = $('.ink');
    const scan = document.createElement('div');
    scan.className = 'sheet scan';
    scan.setAttribute('aria-hidden', 'true');
    scan.inert = true;
    const copy = ink.cloneNode(true);
    copy.querySelectorAll('[data-post]').forEach((n) => n.removeAttribute('data-post'));
    copy.querySelectorAll('a').forEach((n) => n.removeAttribute('href'));
    scan.append(copy, $('.out').cloneNode(true));
    const lens = document.createElement('div');
    lens.className = 'lens';
    sheet.append(scan, lens);
    sheet.classList.add('live');

    const words = Object.fromEntries($$('[data-k]', ink).map((n) => [n.dataset.k, n]));
    const rows = Object.fromEntries($$('[data-read]', $('.out')).map((n) => [n.dataset.read, n]));
    const keys = Object.keys(rows);
    const done = $('.done');
    let R = 0, x = 0, y = 0, tx = 0, ty = 0, box, tour = calm.matches ? [] : [...keys], rest = 0;

    function size() {
        box = sheet.getBoundingClientRect();
        R = Math.max(62, Math.min(135, box.width * 0.105));
        sheet.style.setProperty('--r', R + 'px');
    }
    const spot = (key) => {
        const r = words[key].getClientRects()[0], s = sheet.getBoundingClientRect();
        return [r.left - s.left + Math.min(r.width / 2, R * 1.1), r.top - s.top + r.height / 2];
    };
    function put() {
        sheet.style.setProperty('--x', x.toFixed(1) + 'px');
        sheet.style.setProperty('--y', y.toFixed(1) + 'px');
        const s = sheet.getBoundingClientRect();
        for (const key of keys) {
            const row = rows[key].parentNode;
            if (row.classList.contains('read')) continue;
            const hit = [...words[key].getClientRects()].some((r) => {
                const dx = Math.max(r.left - s.left - x, 0, x - r.right + s.left), dy = Math.max(r.top - s.top - y, 0, y - r.bottom + s.top);
                return Math.hypot(dx, dy) < R * 0.45;
            });
            if (hit) row.classList.add('read');
        }
        if (!done.textContent && keys.every((k) => rows[k].parentNode.classList.contains('read'))) {
            done.textContent = 'Messy page in, clean data out. DocForge does this with real documents.';
        }
    }
    const wake = animate(sheet, (dt) => {
        const k = 1 - Math.exp(-dt / (tour.length || rest ? 170 : 70));
        x += (tx - x) * k;
        y += (ty - y) * k;
        put();
        const there = Math.hypot(tx - x, ty - y) < (tour.length ? 8 : 1);
        if (tour.length && there && (rest += dt) > 180) {
            tour.shift();
            rest = 0;
            if (tour.length) [tx, ty] = spot(tour[0]);
        }
        return tour.length > 0 || !there;
    });
    function go(nx, ny) {
        tx = nx; ty = ny;
        if (calm.matches) { x = nx; y = ny; put(); }
        wake();
    }
    function follow(e) {
        const s = sheet.getBoundingClientRect();
        tour = []; rest = 0;
        go(e.clientX - s.left, e.clientY - s.top);
    }
    sheet.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && !e.target.closest('.out')) follow(e); });
    lens.addEventListener('pointerdown', (e) => { lens.setPointerCapture(e.pointerId); });
    lens.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse' && lens.hasPointerCapture(e.pointerId)) follow(e); });
    // On touch the lens sits on top of the links it reads, so a tap goes through.
    lens.addEventListener('click', (e) => {
        lens.style.pointerEvents = 'none';
        const a = document.elementFromPoint(e.clientX, e.clientY)?.closest('a');
        lens.style.pointerEvents = '';
        if (a) a.click();
    });
    keys.forEach((key) => rows[key].addEventListener('click', () => { tour = []; rest = 0; go(...spot(key)); }));

    addEventListener('fresh', () => {
        const title = $('[data-t]', words.note).textContent;
        $('[data-k="note"]', copy).textContent = title;
        $('.v', rows.note).textContent = title;
        $('time', copy).textContent = $('time', ink).textContent;
    });
    function start() {
        size();
        [tx, ty] = spot(tour[0] || 'name');
        x = tx - (calm.matches ? 0 : R * 1.5); y = ty;
        if (calm.matches) keys.forEach((k) => rows[k].parentNode.classList.add('read'));
        put(); wake();
    }
    document.fonts.ready.then(start);
    addEventListener('resize', () => { size(); [tx, ty] = [Math.min(tx, box.width - R), Math.min(ty, box.height - R)]; x = tx; y = ty; put(); });

    // The pencil draws the route once; an opened job marks its city.
    const map = $('.map');
    if (!calm.matches) {
        map.classList.add('wait');
        new IntersectionObserver(([e], io) => { if (e.isIntersecting) { map.classList.add('go'); io.disconnect(); } }, { threshold: 0.4 }).observe(map);
    }
    const mark = () => {
        const on = new Set($$('.jobs details[open]').map((d) => d.parentNode.dataset.city));
        $$('.stop').forEach((s) => s.classList.toggle('on', on.has(s.dataset.city)));
    };
    $$('.jobs details').forEach((d) => d.addEventListener('toggle', mark));
    mark();
})();
