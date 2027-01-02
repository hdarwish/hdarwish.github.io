// Motion for the home page under the lumen themes. Without it, or with reduced
// motion, the page is complete and still.
(function () {
    const root = document.documentElement;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const lumen = () => (root.dataset.theme || '').startsWith('lumen');
    const $$ = (sel) => [...document.querySelectorAll(sel)];

    // ---- Hero: a small network of agents passing signals --------------------
    const hero = document.querySelector('.hero');
    const words = hero.querySelector('.hero-content');
    const canvas = document.createElement('canvas');
    canvas.className = 'hero-net';
    canvas.setAttribute('aria-hidden', 'true');
    hero.prepend(canvas);
    hero.classList.add('has-net');
    const g = canvas.getContext('2d');
    const NAMES = ['amber', 'rose', 'purple', 'blue', 'green'];
    let colors = [], ink = '', W = 0, H = 0, reach = 0, nodes = [], signals = [], raf = 0, last = 0;
    const mouse = { x: -1e4, y: -1e4 };

    function readColors() {
        const css = getComputedStyle(root);
        colors = NAMES.map((n) => css.getPropertyValue('--c-' + n).trim());
        ink = css.getPropertyValue('--ink-faint').trim();
    }
    function resize() {
        hero.style.setProperty('--words-end', words.getBoundingClientRect().right - hero.getBoundingClientRect().left + 'px');
        const box = canvas.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
        if (!box.width || (box.width === W && box.height === H)) return;
        W = box.width; H = box.height;
        canvas.width = W * dpr; canvas.height = H * dpr;
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        const n = Math.round(Math.max(18, Math.min(42, W * H / 9500)));
        reach = Math.sqrt(W * H / n) * 1.55;
        const cols = Math.ceil(Math.sqrt(n * W / H)), rows = Math.ceil(n / cols);
        nodes = Array.from({ length: n }, (_, i) => ({
            hx: (i % cols + 0.5 + (Math.random() - 0.5) * 0.8) * W / cols,
            hy: (Math.floor(i / cols) + 0.5 + (Math.random() - 0.5) * 0.8) * H / rows,
            x: 0, y: 0, a: Math.random() * 7, v: 0.25 + Math.random() * 0.4,
            r: i % 6 === 0 ? 8 : 3 + Math.random() * 2.5, c: i % 5, hit: 0,
        }));
        signals = Array.from({ length: Math.round(n / 3) }, () => ({ from: 0, to: Math.floor(Math.random() * n), t: 1, c: 0, ms: 700 + Math.random() * 800 }));
        place(0);
    }
    function place(time) {
        for (const p of nodes) {
            p.x = p.hx + Math.cos(time * p.v / 1000 + p.a) * 16;
            p.y = p.hy + Math.sin(time * p.v / 900 + p.a) * 16;
            const dx = mouse.x - p.x, dy = mouse.y - p.y, d = Math.hypot(dx, dy);
            if (d < 190) { p.x += dx * 0.22 * (1 - d / 190); p.y += dy * 0.22 * (1 - d / 190); }
        }
    }
    function neighbour(i) {
        const near = nodes.map((p, j) => j).filter((j) => j !== i && Math.hypot(nodes[j].x - nodes[i].x, nodes[j].y - nodes[i].y) < reach);
        return near.length ? near[Math.floor(Math.random() * near.length)] : i;
    }
    function draw(dt) {
        g.clearRect(0, 0, W, H);
        g.lineWidth = 1.2;
        for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
            const a = nodes[i], b = nodes[j], d = Math.hypot(a.x - b.x, a.y - b.y);
            if (d > reach) continue;
            g.globalAlpha = (1 - d / reach) * 0.5;
            g.strokeStyle = ink; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
        }
        for (const p of nodes) {
            const d = Math.hypot(mouse.x - p.x, mouse.y - p.y);
            if (d < 190) { g.globalAlpha = (1 - d / 190) * 0.9; g.strokeStyle = colors[p.c]; g.beginPath(); g.moveTo(mouse.x, mouse.y); g.lineTo(p.x, p.y); g.stroke(); }
        }
        for (const s of signals) {
            s.t += dt / s.ms;
            if (s.t >= 1) {
                nodes[s.to].hit = 1;
                s.from = s.to; s.to = neighbour(s.from); s.t = 0; s.c = nodes[s.from].c;
            }
            const a = nodes[s.from], b = nodes[s.to];
            for (let k = 0; k < 7; k++) {
                const t = Math.max(0, s.t - k * 0.035), x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
                g.globalAlpha = 1 - k / 7; g.fillStyle = colors[s.c];
                g.beginPath(); g.arc(x, y, 3.4 - k * 0.35, 0, 7); g.fill();
            }
        }
        for (const p of nodes) {
            g.fillStyle = g.strokeStyle = colors[p.c];
            if (p.hit > 0) { g.globalAlpha = p.hit * 0.7; g.beginPath(); g.arc(p.x, p.y, p.r + (1 - p.hit) * 22, 0, 7); g.stroke(); p.hit -= dt / 900; }
            g.globalAlpha = 0.16; g.beginPath(); g.arc(p.x, p.y, p.r * 2.3, 0, 7); g.fill();
            g.globalAlpha = 1; g.beginPath(); g.arc(p.x, p.y, p.r, 0, 7); g.fill();
        }
        g.globalAlpha = 1;
    }
    function frame(now) {
        const dt = Math.min(now - last, 60); last = now;
        place(now); draw(dt);
        raf = requestAnimationFrame(frame);
    }
    let onScreen = true;
    function update() {
        const want = lumen() && onScreen && !document.hidden && !still;
        if (want && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
        if (!want) { cancelAnimationFrame(raf); raf = 0; }
    }
    function reset() { readColors(); resize(); if (lumen()) draw(0); update(); }
    new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; update(); }).observe(hero);
    document.addEventListener('visibilitychange', update);
    new MutationObserver(reset).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    const sizes = new ResizeObserver(reset);
    [hero, words, canvas].forEach((el) => sizes.observe(el));
    hero.addEventListener('pointermove', (e) => { const r = canvas.getBoundingClientRect(); mouse.x = e.clientX - r.x; mouse.y = e.clientY - r.y; });
    hero.addEventListener('pointerleave', () => { mouse.x = mouse.y = -1e4; });
    reset();

    // ---- Reading progress ---------------------------------------------------
    const bar = document.createElement('div');
    bar.className = 'read-bar';
    document.getElementById('nav').append(bar);
    const timeline = document.querySelector('.timeline');
    function onScroll() {
        root.style.setProperty('--read', (scrollY / Math.max(1, root.scrollHeight - innerHeight)).toFixed(4));
        if (still) return;
        const r = timeline.getBoundingClientRect();
        timeline.style.setProperty('--grow', Math.min(1, Math.max(0, (innerHeight * 0.75 - r.top) / r.height)).toFixed(3));
    }
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('resize', onScroll);
    onScroll();

    // ---- Light under the pointer on project cards ----------------------------
    $$('.project-card').forEach((card) => card.addEventListener('pointermove', (e) => {
        const r = card.getBoundingClientRect();
        card.style.setProperty('--mx', e.clientX - r.x + 'px');
        card.style.setProperty('--my', e.clientY - r.y + 'px');
    }));
    if (still) return;

    // ---- A signal that travels the route on the map --------------------------
    const route = document.getElementById('flight-path');
    const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    dot.setAttribute('r', '4');
    dot.setAttribute('class', 'journey-traveller');
    dot.innerHTML = '<animateMotion dur="15s" repeatCount="indefinite" path="' + route.getAttribute('d') + '"/>';
    route.after(dot);
    const map = document.getElementById('journey-map');
    new IntersectionObserver(([e]) => {
        map.classList.toggle('resting', !e.isIntersecting);
        if (e.isIntersecting) map.unpauseAnimations(); else map.pauseAnimations();
    }).observe(map);

    // ---- Sections arrive as you reach them, and the numbers count up ----------
    const arrivals = $$('.section-title, .timeline-item, .project-card, .about-text, .about-stats, .consulting-box, .skill-group, .contact-box');
    const seen = new IntersectionObserver((entries) => entries.forEach((e) => {
        if (!e.isIntersecting) return;
        const el = e.target;
        seen.unobserve(el);
        el.classList.remove('wait');
        if (!lumen()) return;
        const order = el.matches('.project-card, .skill-group') ? [...el.parentNode.children].indexOf(el) % 3 : 0;
        el.animate([{ opacity: 0, transform: 'translateY(34px)' }, { opacity: 1, transform: 'none' }], { duration: 700, delay: order * 90, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)', fill: 'backwards' });
        el.querySelectorAll('.stat-number').forEach(count);
    }));
    // The fonts move the page, so what is below the screen is only known after them.
    document.fonts.ready.then(() => {
        arrivals.forEach((el) => {
            if (el.getBoundingClientRect().top < innerHeight) return;
            el.classList.add('wait');
            seen.observe(el);
        });
    });
    addEventListener('beforeprint', () => arrivals.forEach((el) => el.getAnimations().forEach((a) => a.finish())));
    function count(el) {
        const text = el.textContent, end = parseInt(text, 10), start = performance.now();
        addEventListener('beforeprint', () => { el.textContent = text; }, { once: true });
        (function tick(now) {
            const t = Math.min(1, (now - start) / 1100);
            el.textContent = t < 1 ? Math.round(end * (1 - (1 - t) ** 3)) + text.replace(/^\d+/, '') : text;
            if (t < 1) requestAnimationFrame(tick);
        })(start);
    }
})();
