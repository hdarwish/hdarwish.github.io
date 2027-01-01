// The strip: one heartbeat per day, drawn from what was published that day.
// It runs under a fixed needle, LAG pixels after the beat it reads, and the scroll position is the chosen day.
(function () {
    const { $, $$, calm } = home;
    const strip = $('#strip'), paper = $('.paper'), DAY = 58, LAG = 18, MS = 864e5;
    const num = (d) => Date.parse(d + 'T00:00:00Z') / MS;
    const say = (n, opt) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...opt }).format(new Date(n * MS));
    const LONG = { day: 'numeric', month: 'long', year: 'numeric' };
    let days = [], first = 0, at = -1;

    function build(data) {
        first = Math.min(...data.posts.map((p) => num(p[0])));
        const end = Math.max(...data.posts.map((p) => num(p[0])), ...data.tube.map((v) => num(v[0])));
        days = Array.from({ length: end - first + 1 }, () => ({ posts: [], shorts: [], videos: [] }));
        data.posts.forEach((p) => days[num(p[0]) - first].posts.push(p));
        data.tube.forEach((v) => { const d = days[num(v[0]) - first]; if (d) d[v[1] ? 'videos' : 'shorts'].push(v); });
    }
    function draw() {
        const H = paper.clientHeight, base = Math.round(H * 0.66), up = base - 44, W = days.length * DAY;
        let trace = 'M' + (-DAY / 2 - LAG) + ' ' + base, videos = '', text = '';
        days.forEach((d, i) => {
            const x = i * DAY - DAY / 2 - LAG, s = Math.min(d.shorts.length, 4);
            trace += ' H' + (x + 7);
            if (s) trace += ' q6 ' + -(12 + s * 7) + ' 12 0';
            if (d.posts.length) trace += ' H' + (x + 24) + ' l3 6 L' + (x + 31) + ' ' + (base - up) + ' L' + (x + 36) + ' ' + (base + 30) + ' L' + (x + 40) + ' ' + base;
            if (d.videos.length) videos += '<path class="vid" d="M' + (x + 41) + ' ' + base + ' q8 ' + -(up * 0.8) + ' 16 0z"/>';
            const day = new Date((first + i) * MS).getUTCDate();
            if (day === 1 || i === 0) text += '<text x="' + (x + 29 + LAG + 10) + '" y="24">' + say(first + i, { month: 'long' }) + '</text>';
            if (i % 2 === (days.length - 1) % 2) text += '<text class="num" x="' + (x + 29) + '" y="' + (H - 12) + '" text-anchor="middle">' + day + '</text>';
        });
        trace += ' H' + (W - DAY);
        paper.innerHTML = '<svg width="' + (W - DAY) + '" height="' + H + '" viewBox="0 0 ' + (W - DAY) + ' ' + H + '" aria-hidden="true">' + videos + '<path class="trace" d="' + trace + '"/>' + text + '</svg>';
        paper.style.paddingRight = strip.clientWidth - needle() + 'px';
    }
    const needle = () => strip.clientWidth * parseFloat(getComputedStyle(strip).getPropertyValue('--needle')) / 100;
    const link = (href, text) => { const a = document.createElement('a'); a.href = href; a.textContent = text; if (href.startsWith('http')) { a.target = '_blank'; a.rel = 'noopener'; } return a; };

    const watch = (v) => 'https://www.youtube.com/' + (v[1] ? 'watch?v=' : 'shorts/') + v[2];

    function show(i) {
        i = Math.max(0, Math.min(days.length - 1, i));
        if (i === at) return;
        at = i;
        const d = days[i], p = d.posts[0], v = d.videos[0] || d.shorts[0], time = $('#r-day'), title = $('#r-post');
        time.dateTime = new Date((first + i) * MS).toISOString().slice(0, 10);
        time.textContent = say(first + i, LONG);
        if (p) { title.textContent = p[1]; title.href = 'blog/' + (p[2] || p[0]) + '.html'; }
        else if (v) { title.textContent = v[3]; title.href = watch(v); }
        else { title.textContent = 'A missed beat'; title.removeAttribute('href'); }
        $('#r-tube').replaceChildren(...[
            ...d.posts.slice(1).map((q) => ['Also: ', 'blog/' + (q[2] || q[0]) + '.html', q[1]]),
            ...d.videos.map((t) => ['Video: ', watch(t), t[3]]),
            ...d.shorts.map((t) => ['Short: ', watch(t), t[3]]),
        ].slice(0, 3).map(([kind, href, text]) => { const li = document.createElement('li'); li.append(kind, link(href, text)); return li; }));
        strip.setAttribute('aria-valuenow', i);
        strip.setAttribute('aria-valuetext', say(first + i, LONG) + ': ' + (p ? p[1] : v ? v[3] : 'a missed beat'));
        $('#first').disabled = i === 0;
        $('#today').disabled = i === days.length - 1;
    }
    const go = (i, how) => {
        i = Math.max(0, Math.min(days.length - 1, i));
        strip.scrollTo({ left: i * DAY, behavior: calm.matches ? 'instant' : how || 'smooth' });
    };

    let running = 0, quiet = false;
    strip.addEventListener('scroll', () => { if (!quiet) show(Math.round(strip.scrollLeft / DAY)); }, { passive: true });
    // Opening run: the last three weeks pass under the needle and stop at today.
    function run() {
        const from = Math.max(0, days.length - 22) * DAY, t0 = performance.now(), ms = 3600;
        quiet = true;
        show(days.length - 1);
        const tick = (now) => {
            const t = Math.min(1, (now - t0) / ms);
            strip.scrollLeft = from + ((days.length - 1) * DAY - from) * (1 - (1 - t) ** 3);
            if (t < 1) running = requestAnimationFrame(tick); else stop();
        };
        running = requestAnimationFrame(tick);
    }
    new IntersectionObserver(([e]) => { if (running && !e.isIntersecting) { stop(); go(days.length - 1, 'instant'); } }).observe(strip);
    function stop() { cancelAnimationFrame(running); running = 0; quiet = false; }

    const under = (x) => Math.round((strip.scrollLeft + x - strip.getBoundingClientRect().left - needle() + LAG) / DAY);
    let held = null, touch = false;
    strip.addEventListener('pointerdown', (e) => {
        stop();
        touch = e.pointerType !== 'mouse';
        if (e.pointerType !== 'mouse' || e.button) return;
        held = { x: e.clientX, left: strip.scrollLeft, moved: false };
        strip.setPointerCapture(e.pointerId);
        strip.classList.add('held');
    });
    strip.addEventListener('pointermove', (e) => {
        if (!held) return;
        if (Math.abs(e.clientX - held.x) > 4) held.moved = true;
        strip.scrollLeft = held.left - (e.clientX - held.x);
    });
    strip.addEventListener('pointerup', (e) => {
        if (!held) return;
        go(held.moved ? Math.round(strip.scrollLeft / DAY) : under(e.clientX));
        held = null;
        strip.classList.remove('held');
    });
    strip.addEventListener('click', (e) => { if (touch) go(under(e.clientX)); });
    strip.addEventListener('pointercancel', () => { held = null; strip.classList.remove('held'); });
    strip.addEventListener('wheel', stop, { passive: true });
    strip.addEventListener('keydown', (e) => {
        const to = { ArrowLeft: at - 1, ArrowDown: at - 1, ArrowRight: at + 1, ArrowUp: at + 1, PageDown: at - 7, PageUp: at + 7, Home: 0, End: days.length - 1 }[e.key];
        if (to === undefined) return;
        e.preventDefault();
        stop();
        show(to);
        go(to, 'instant');
    });
    $('#first').addEventListener('click', () => { stop(); go(0); });
    $('#today').addEventListener('click', () => { stop(); go(days.length - 1); });

    function sum() {
        const hit = days.filter((d) => d.posts.length || d.shorts.length || d.videos.length).length;
        $('#sum').textContent = hit + ' of ' + days.length + ' days have a beat.';
        strip.setAttribute('aria-valuemax', days.length - 1);
    }
    function start(data) { build(data); draw(); sum(); }
    $('.top').classList.add('live');
    start(PULSE);
    if (calm.matches) { show(days.length - 1); go(days.length - 1); } else run();
    new ResizeObserver(() => { const keep = at; draw(); if (!running) { strip.scrollLeft = keep * DAY; } }).observe(strip);
    addEventListener('fresh', (e) => {
        const { posts, tube } = e.detail;
        const had = days.reduce((n, d) => n + d.posts.length + d.shorts.length + d.videos.length, 0);
        if (posts.length + tube.length <= had) return;
        $$('.days li').forEach((li) => {
            const v = tube.find((t) => t.kind === 'short' && t.date === $('time', li).dateTime);
            const parts = $$(':scope > :not(.sh)', li);
            if (v) {
                const a = link(v.url, ''), img = new Image(), text = document.createElement('span');
                a.className = 'sh';
                img.src = v.img;
                img.alt = '';
                text.textContent = 'Short: ' + v.title;
                a.append(img, text);
                parts.push(a);
            }
            li.replaceChildren(...parts);
        });
        const wasToday = at === days.length - 1;
        start({
            posts: posts.map((p) => [p.date, p.title, p.url.replace(/^blog\/|\.html$/g, '')]),
            tube: tube.map((v) => [v.date, v.kind === 'video' ? 1 : 0, v.id, v.title]),
        });
        at = -1;
        if (wasToday) show(days.length - 1);
        if (wasToday && !running) go(days.length - 1);
    });

    // Headings carry the same trace, drawn once as they arrive.
    if (!calm.matches) {
        const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('go'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -10% 0px' });
        $$('.beat').forEach((b) => { b.classList.add('wait'); io.observe(b); });
    }
    // The map marks the city of the job being read.
    const jobs = $$('.jobs li');
    const near = new IntersectionObserver(() => {
        const mid = innerHeight * 0.45;
        const on = jobs.reduce((a, b) => (Math.abs(b.getBoundingClientRect().top - mid + 120) < Math.abs(a.getBoundingClientRect().top - mid + 120) ? b : a));
        $$('.stop').forEach((s) => s.classList.toggle('on', s.dataset.city === on.dataset.city));
    }, { threshold: [0, 0.25, 0.5, 0.75, 1] });
    jobs.forEach((j) => near.observe(j));
})();
