// Shared by the two scenes on the home page, plus the light switch, the newest
// posts and videos, and the quiz. The page is complete without it.
(function () {
    const root = document.documentElement;
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    const $ = (sel, el = document) => el.querySelector(sel);
    const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];

    // Same key as theme.js, so the blog list follows the choice.
    const button = $('#mode');
    function label() {
        const dark = root.dataset.mode === 'dark';
        button.textContent = dark ? 'Light' : 'Dark';
        button.setAttribute('aria-label', 'Switch to ' + (dark ? 'light' : 'dark') + ' mode');
    }
    button.addEventListener('click', () => {
        root.dataset.mode = root.dataset.mode === 'dark' ? 'light' : 'dark';
        try { localStorage.setItem('portfolio-theme', root.dataset.mode === 'dark' ? 'lumen-ink' : 'lumen'); } catch (e) {}
        label();
        dispatchEvent(new Event('modechange'));
    });
    label();

    document.addEventListener('keydown', (e) => {
        const menu = $('#nav-toggle');
        if (e.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') { menu.click(); menu.focus(); }
    });

    // Calls frame(dt) only while the section crosses the middle of the window, so
    // two scenes never run together. frame returns false to rest; wake() restarts it.
    function scene(section, frame) {
        let here = false, id = 0, last = 0;
        const tick = (now) => {
            id = 0;
            const dt = Math.min(now - last, 50);
            last = now;
            if (frame(dt) !== false) wake();
        };
        function wake() {
            if (id || !here || document.hidden || calm.matches) return;
            if (performance.now() - last > 100) last = performance.now();
            id = requestAnimationFrame(tick);
        }
        new IntersectionObserver(([e]) => {
            here = e.isIntersecting;
            if (!here) { cancelAnimationFrame(id); id = 0; }
            wake();
        }, { rootMargin: '-50% 0px -50% 0px' }).observe(section);
        document.addEventListener('visibilitychange', wake);
        calm.addEventListener('change', wake);
        return wake;
    }

    const clock = $('#clock');
    const tell = () => { clock.textContent = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Dubai' }).format(new Date()); };
    tell();
    setInterval(tell, 20000);

    // Fills [data-post="n"], [data-video="n"] and [data-short="n"] when the site
    // has something newer than what is written into the page.
    const day = (d) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(d));
    function fill(kind, items) {
        const slots = $$('[data-' + kind + ']');
        const newest = slots.map((s) => $('time', s).dateTime).sort().pop();
        if (!items[0] || items[0].date < newest) return;
        slots.forEach((slot) => {
            const it = items[+slot.dataset[kind]];
            const a = slot.matches('a') ? slot : $('a', slot);
            if (!it || a.getAttribute('href') === it.url) return;
            const time = $('time', slot), img = $('img', slot);
            $('[data-t]', slot).textContent = it.title;
            a.href = it.url;
            time.dateTime = it.date;
            time.textContent = day(it.date);
            if (img) img.src = it.img;
        });
    }
    const get = (u) => fetch(u).then((r) => (r.ok ? r.json() : []));
    async function freshPosts() {
        const posts = await get('blog/posts.json');
        posts.forEach((p) => { p.url = new URL(p.canonical_url).pathname.slice(1); });
        fill('post', posts);
    }
    async function freshVideos() {
        const tube = await get('home/videos.json');
        tube.forEach((v) => {
            const short = v.kind === 'short';
            v.url = 'https://www.youtube.com/' + (short ? 'shorts/' : 'watch?v=') + v.id;
            v.img = 'https://i.ytimg.com/vi/' + v.id + (short ? '/oar2.jpg' : '/maxresdefault.jpg');
        });
        fill('video', tube.filter((v) => v.kind === 'video'));
        fill('short', tube.filter((v) => v.kind === 'short'));
    }
    // The list of posts is long, so it is fetched only when a visitor gets near it.
    function near(section, load) {
        new IntersectionObserver(([e], self) => {
            if (!e.isIntersecting) return;
            self.disconnect();
            load().catch(() => { /* the written items stay */ });
        }, { rootMargin: '1200px 0px' }).observe(section);
    }
    if (location.protocol.startsWith('http')) {
        near($('#notes'), freshPosts);
        near($('#videos'), freshVideos);
    }

    // A number series like the ones CCAT Guru trains.
    const pick = (a) => a[Math.floor(Math.random() * a.length)];
    const between = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
    const SERIES = [
        () => { const s = between(1, 4); return { n: [0, 1, 2, 3, 4, 5].map((i) => (i + s) * (i + s + 1)), why: 'Each gap is 2 bigger than the one before.' }; },
        () => { const k = between(1, 3), n = [between(2, 5)]; while (n.length < 6) n.push(n.at(-1) * 2 + k); return { n, why: 'Double it, then add ' + k + '.' }; },
        () => { const n = [between(1, 5), between(2, 7)]; while (n.length < 7) n.push(n.at(-1) + n.at(-2)); return { n, why: 'Each number is the sum of the two before it.' }; },
        () => { const p = between(5, 9), m = between(1, 4), n = [between(3, 9)]; while (n.length < 7) n.push(n.at(-1) + (n.length % 2 ? p : -m)); return { n, why: 'Add ' + p + ', then take away ' + m + ', and repeat.' }; },
    ];
    const quiz = $('.quiz'), series = $('.series', quiz), opts = $('.opts', quiz), say = $('.say', quiz);
    let right = 0, asked = 0;
    const choice = (text, run) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = text;
        b.addEventListener('click', run);
        return b;
    };
    function ask(q) {
        const answer = q.n.pop(), set = new Set([answer]);
        series.textContent = q.n.join(', ') + ', ?';
        while (set.size < 4) set.add(answer + pick([-7, -5, -4, -2, 2, 3, 4, 6, 8]));
        opts.replaceChildren(...[...set].sort((a, b) => a - b).map((v) => choice(v, (e) => {
            asked++;
            if (v === answer) right++; else e.currentTarget.dataset.wrong = '';
            $$('button', opts).forEach((o) => { o.disabled = true; if (+o.textContent === answer) o.dataset.right = ''; });
            say.textContent = (v === answer ? 'Right. ' : 'It is ' + answer + '. ') + q.why + ' ' + right + ' of ' + asked + ' so far.';
            const next = choice('Another one', () => { ask(pick(SERIES)()); say.textContent = ''; $('button', opts).focus(); });
            opts.append(next);
            next.focus({ preventScroll: true });
        })));
    }
    ask({ n: [2, 6, 12, 20, 30, 42], why: 'Each gap is 2 bigger than the one before.' });
    quiz.classList.add('live');

    window.home = { $, $$, calm, scene };
})();
