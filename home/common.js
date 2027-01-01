// Shared by the home page directions: theme, fresh posts and videos, clock,
// and two small project demos. Each page is complete without it.
(function () {
    const root = document.documentElement;
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    const $ = (sel, el = document) => el.querySelector(sel);
    const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];

    // Same storage key as theme.js, so the blog list follows the choice.
    const button = $('#mode');
    const isDark = () => root.dataset.mode === 'dark';
    function label() {
        button.textContent = isDark() ? 'Light' : 'Dark';
        button.setAttribute('aria-label', 'Switch to ' + (isDark() ? 'light' : 'dark') + ' mode');
    }
    button.addEventListener('click', () => {
        root.dataset.mode = isDark() ? 'light' : 'dark';
        try { localStorage.setItem('portfolio-theme', isDark() ? 'lumen-ink' : 'lumen'); } catch (e) {}
        label();
        dispatchEvent(new Event('modechange'));
    });
    label();

    // Calls frame(dt) only while el is on screen, the tab is visible and motion
    // is wanted. frame returns false to rest; wake() starts it again.
    function animate(el, frame) {
        let seen = false, id = 0, last = 0;
        const tick = (now) => {
            id = 0;
            const dt = Math.min(now - last, 50);
            last = now;
            if (frame(dt) !== false) wake();
        };
        function wake() {
            if (id || !seen || document.hidden || calm.matches) return;
            if (performance.now() - last > 100) last = performance.now();
            id = requestAnimationFrame(tick);
        }
        new IntersectionObserver(([e]) => { seen = e.isIntersecting; wake(); if (!seen) { cancelAnimationFrame(id); id = 0; } }).observe(el);
        document.addEventListener('visibilitychange', wake);
        calm.addEventListener('change', wake);
        return wake;
    }

    const clocks = $$('[data-clock]');
    function tell() {
        const t = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Dubai' }).format(new Date());
        clocks.forEach((c) => { c.textContent = t; });
    }
    tell();
    setInterval(tell, 20000);

    // Fills [data-post="n"], [data-video="n"] and [data-short="n"] when the
    // site has something newer than what was written into the page.
    const day = (d) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(d));
    function fill(kind, items) {
        const slots = $$('[data-' + kind + ']');
        const newest = slots.map((s) => $('time', s).dateTime).sort().pop();
        if (!newest || !items[0] || items[0].date < newest) return;
        slots.forEach((slot) => {
            const it = items[+slot.dataset[kind]];
            const a = slot.matches('a') ? slot : $('a', slot);
            if (!it || a.getAttribute('href') === it.url) return;
            $('[data-t]', slot).textContent = it.title;
            a.href = it.url;
            $$('time', slot).forEach((t) => { t.dateTime = it.date; t.textContent = day(it.date); });
            const x = $('[data-x]', slot), img = $('img', slot);
            if (x) x.textContent = it.excerpt || '';
            if (img && it.img) img.src = it.img;
        });
    }
    async function refresh() {
        if (!location.protocol.startsWith('http')) return;
        try {
            const get = (u) => fetch(u).then((r) => (r.ok ? r.json() : []));
            const [posts, tube] = await Promise.all([get('blog/posts.json'), get('home/videos.json')]);
            posts.forEach((p) => { p.url = new URL(p.canonical_url).pathname.slice(1); });
            tube.forEach((v) => {
                v.url = (v.kind === 'short' ? 'https://www.youtube.com/shorts/' : 'https://www.youtube.com/watch?v=') + v.id;
                v.img = 'https://i.ytimg.com/vi/' + v.id + (v.kind === 'short' ? '/oar2.jpg' : '/maxresdefault.jpg');
            });
            fill('post', posts);
            fill('video', tube.filter((v) => v.kind === 'video'));
            fill('short', tube.filter((v) => v.kind === 'short'));
            dispatchEvent(new CustomEvent('fresh', { detail: { posts, tube } }));
        } catch (e) { /* the written-in items stay */ }
    }
    addEventListener('load', () => (window.requestIdleCallback || setTimeout)(refresh, { timeout: 3000 }));

    // Demo: a number-series question like the ones CCAT Guru trains.
    const pick = (a) => a[Math.floor(Math.random() * a.length)];
    const between = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
    const SERIES = [
        () => { const s = between(1, 4); return { n: [0, 1, 2, 3, 4, 5].map((i) => (i + s) * (i + s + 1)), why: 'Each gap is 2 bigger than the one before.' }; },
        () => { const a = between(2, 5), k = between(1, 3); const n = [a]; while (n.length < 6) n.push(n[n.length - 1] * 2 + k); return { n, why: 'Double it, then add ' + k + '.' }; },
        () => { const a = between(1, 5), b = between(2, 7); const n = [a, b]; while (n.length < 7) n.push(n[n.length - 1] + n[n.length - 2]); return { n, why: 'Each number is the sum of the two before it.' }; },
        () => { const a = between(3, 9), p = between(5, 9), m = between(1, 4); const n = [a]; while (n.length < 7) n.push(n[n.length - 1] + (n.length % 2 ? p : -m)); return { n, why: 'Add ' + p + ', then take away ' + m + ', and repeat.' }; },
    ];
    $$('[data-quiz]').forEach((box) => {
        const series = $('[data-series]', box), opts = $('[data-opts]', box), say = $('[data-say]', box);
        let right = 0, asked = 0;
        function ask(first) {
            const q = first ? { n: [2, 6, 12, 20, 30, 42], why: 'Each gap is 2 bigger than the one before.' } : pick(SERIES)();
            const answer = q.n.pop();
            series.textContent = q.n.join(', ') + ', ?';
            const set = new Set([answer]);
            while (set.size < 4) set.add(answer + pick([-7, -5, -4, -2, 2, 3, 4, 6, 8]));
            opts.replaceChildren(...[...set].sort((a, b) => a - b).map((v) => {
                const b = document.createElement('button');
                b.type = 'button';
                b.textContent = v;
                b.addEventListener('click', () => {
                    asked++;
                    if (v === answer) right++;
                    $$('button', opts).forEach((o) => { o.disabled = true; if (+o.textContent === answer) o.dataset.right = ''; });
                    if (v !== answer) b.dataset.wrong = '';
                    say.textContent = (v === answer ? 'Right. ' : 'It is ' + answer + '. ') + q.why + ' ' + right + ' of ' + asked + ' so far.';
                    const next = document.createElement('button');
                    next.type = 'button';
                    next.className = 'next';
                    next.textContent = 'Next question';
                    next.addEventListener('click', () => { ask(); say.textContent = ''; $('button', opts).focus(); });
                    opts.append(next);
                    next.focus({ preventScroll: true });
                });
                return b;
            }));
        }
        ask(true);
        box.classList.add('on');
    });

    // Demo: a sentence becomes a query, with a word list standing in for GPT.
    const WORDS = {
        color: 'blue red green black white grey gray beige brown yellow pink navy'.split(' '),
        style: 'modern vintage rustic industrial minimalist classic scandinavian'.split(' '),
        material: 'leather wooden oak velvet metal glass linen walnut'.split(' '),
        type: 'sofa couch chair table desk lamp bed shelf bookshelf rug stool dresser'.split(' '),
    };
    $$('[data-ask]').forEach((box) => {
        const input = $('input', box), out = $('output', box);
        function read() {
            const text = input.value.toLowerCase(), words = text.match(/[a-z]+/g) || [], q = [];
            for (const key of ['type', 'color', 'style', 'material']) {
                const hit = words.find((w) => WORDS[key].includes(w) || WORDS[key].includes(w.replace(/s$/, '')));
                if (hit) q.push(key + ': "' + (WORDS[key].includes(hit) ? hit : hit.replace(/s$/, '')) + '"');
            }
            const num = '\\s*\\$?\\s*(\\d+(?:,\\d{3})*)';
            const max = text.match(new RegExp('(?:under|below|less than|up to|max)' + num)), min = text.match(new RegExp('(?:over|above|more than|from)' + num));
            const price = [min && '$gt: ' + min[1].replace(',', ''), max && '$lt: ' + max[1].replace(',', '')].filter(Boolean);
            if (price.length) q.push('price: { ' + price.join(', ') + ' }');
            out.textContent = 'find({\n' + q.map((l) => '  ' + l).join(',\n') + (q.length ? '\n' : '') + '})';
        }
        input.addEventListener('input', read);
        read();
        box.classList.add('on');
    });

    window.home = { $, $$, calm, animate, isDark };
})();
