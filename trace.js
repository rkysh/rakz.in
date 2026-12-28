const diagram = document.querySelector('.diagram');
const control = diagram.querySelector('.diagram-control');
const canvas = control.querySelector('canvas');
const context = canvas.getContext('2d');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

const routes = [
    { points: [[0, .37], [.17, .37], [.22, .24], [.45, .24], [.49, .34], [.55, .34], [.61, .21], [.75, .21], [.81, .31], [.87, .31], [.92, .16], [1, .16]], nodes: [3, 7, 9] },
    { points: [[0, .45], [.12, .45], [.16, .51], [.22, .51], [.28, .35], [.44, .35], [.49, .34], [.55, .34], [.61, .41], [.82, .41], [.88, .24], [1, .24]], nodes: [3, 5, 9] },
    { points: [[0, .60], [.26, .60], [.32, .51], [.39, .51], [.45, .34], [.55, .34], [.61, .41], [.82, .41], [.88, .24], [1, .24]], nodes: [1, 3, 5, 7] },
    { points: [[0, .68], [.18, .68], [.23, .77], [.30, .77], [.36, .57], [.58, .57], [.64, .68], [.73, .68], [.78, .57], [1, .57]], nodes: [3, 5, 7, 8] },
    { points: [[0, .73], [.13, .73], [.19, .83], [.33, .83], [.39, .72], [.58, .72], [.64, .83], [.72, .83], [.78, .66], [.88, .66], [.94, .48], [1, .48]], nodes: [3, 5, 7, 9] },
    { points: [[0, .84], [.19, .84], [.23, .91], [.77, .91], [.82, .78], [.90, .78], [.95, .70], [1, .70]], nodes: [2, 3, 5] },
];

const mainRoute = 2;
const steps = 200;
const samples = routes.map(route => {
    let segment = 0;
    return Array.from({ length: steps + 1 }, (_, index) => {
        const x = index / steps;
        while (x > route.points[segment + 1][0]) segment += 1;
        const [startX, startY] = route.points[segment];
        const [endX, endY] = route.points[segment + 1];
        const progress = (x - startX) / (endX - startX);
        const easing = progress * progress * (3 - 2 * progress);
        return startY + (endY - startY) * easing;
    });
});

const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
const revealDuration = 1550;
const routeDelay = 105;
const introDuration = revealDuration + routeDelay * (routes.length - 1);

if (context) {
    let width = 0;
    let height = 0;
    let frame = 0;
    let selected = mainRoute;
    let hovered = -1;
    let pulse = null;
    let ripple = null;
    let pointer = null;
    let idleTimer;
    let idleRoute = 0;
    const sequence = [4, 0, 3, 1, 5, mainRoute];
    let fade;
    let targetX = 0;
    let targetY = 0;
    let shiftX = 0;
    let shiftY = 0;
    const introStart = performance.now();

    function requestDraw() {
        if (!frame) frame = requestAnimationFrame(draw);
    }

    function project(x, y) {
        const horizontal = Math.min(27, width * 0.032) * shiftX * (0.32 + 0.68 * y);
        const vertical = 15 * shiftY * (0.45 + 0.55 * y) + 16 * shiftX * (x - 0.5);
        const px = x * width + horizontal;
        const py = y * height + vertical;
        if (!pointer) return [px, py];
        const dx = pointer.x - px;
        const dy = pointer.y - py;
        const pull = .18 * Math.max(0, 1 - Math.hypot(dx, dy) / 95);
        return [px + dx * pull, py + dy * pull];
    }

    function drawRoute(route, index, introElapsed) {
        const active = index === selected;
        const highlighted = index === hovered;
        const color = active ? '#148a7d' : highlighted ? '#298c7f' : '#596764';
        const reveal = Math.max(0, Math.min(1, (introElapsed - index * routeDelay) / revealDuration));

        if (reveal < 1) {
            const stroke = context.createLinearGradient(0, 0, width, 0);
            stroke.addColorStop(Math.max(0, reveal - 0.12), color);
            stroke.addColorStop(reveal, active ? '#a7c8be' : '#c6cfca');
            context.strokeStyle = stroke;
        } else {
            context.strokeStyle = color;
        }

        context.lineWidth = active ? 1.9 : highlighted ? 1.45 : 0.85;
        context.beginPath();
        context.moveTo(...project(0, samples[index][0]));
        for (let column = 1; column <= steps; column += 1) {
            context.lineTo(...project(column / steps, samples[index][column]));
        }
        context.stroke();

        for (const stop of route.nodes) {
            const [x, y] = route.points[stop];
            const [centerX, centerY] = project(x, y);
            const distance = pointer ? Math.hypot(pointer.x - centerX, pointer.y - centerY) : Infinity;
            const pull = Math.max(0, 1 - distance / 56);
            const lit = pulse?.route === index && x >= pulse.from
                ? Math.max(0, 1 - Math.abs(x - pulse.progress) * 18) : 0;
            const strength = Math.max(lit, pull);
            if (strength) {
                context.beginPath();
                context.arc(centerX, centerY, 6 + strength * 7, 0, Math.PI * 2);
                context.fillStyle = 'rgba(20, 167, 136, ' + strength * .23 + ')';
                context.fill();
            }
            context.fillStyle = strength ? '#0ca88d' : active ? '#087469' : '#53645e';
            context.globalAlpha = x > reveal ? 0.27 : 1;
            context.beginPath();
            context.arc(centerX, centerY, (active ? 3.9 : 2.4) + strength * 1.8, 0, Math.PI * 2);
            context.fill();
        }
        context.globalAlpha = 1;
    }

    function drawRipple(now) {
        const t = Math.min(1, Math.max(0, (now - ripple.start) / 620));
        context.strokeStyle = 'rgba(20, 167, 136, ' + (1 - t) * .65 + ')';
        context.lineWidth = 1.5;
        context.beginPath();
        context.arc(ripple.x, ripple.y, 5 + 65 * t * (2 - t), 0, Math.PI * 2);
        context.stroke();
        if (t === 1) ripple = null;
    }

    function drawPulse(now) {
        const elapsed = Math.max(0, Math.min(1, (now - pulse.start) / pulse.duration));
        const progress = pulse.from + (1 - pulse.from) * elapsed;
        pulse.progress = progress;
        const column = progress * steps;
        const left = Math.min(steps - 1, Math.floor(column));
        const segment = samples[pulse.route];
        const vertical = segment[left] + (segment[left + 1] - segment[left]) * (column - left);
        const [x, y] = project(progress, vertical);

        const glow = context.createRadialGradient(x, y, 0, x, y, 22);
        glow.addColorStop(0, 'rgba(20, 167, 136, 0.54)');
        glow.addColorStop(1, 'rgba(20, 167, 136, 0)');
        context.fillStyle = glow;
        context.fillRect(x - 22, y - 22, 44, 44);
        context.fillStyle = '#effffc';
        context.strokeStyle = '#098775';
        context.lineWidth = 2;
        context.beginPath();
        context.arc(x, y, 4.6, 0, Math.PI * 2);
        context.fill();

        context.stroke();
        if (elapsed === 1) {
            pulse = null;
            schedulePulse();
        }
    }

    function draw(now) {
        frame = 0;
        if (!width || !height) return;

        shiftX += (targetX - shiftX) * 0.105;
        shiftY += (targetY - shiftY) * 0.105;
        diagram.style.setProperty('--light-x', (shiftX * 88).toFixed(2) + 'px');
        diagram.style.setProperty('--light-y', (shiftY * 35).toFixed(2) + 'px');

        const introElapsed = reducedMotion.matches ? introDuration : now - introStart;
        context.clearRect(0, 0, width, height);
        context.lineCap = 'round';
        routes.forEach((route, index) => drawRoute(route, index, introElapsed));
        if (pulse) drawPulse(now);
        if (ripple) drawRipple(now);

        context.globalCompositeOperation = 'destination-in';
        context.fillStyle = fade;
        context.fillRect(0, 0, width, height);
        context.globalCompositeOperation = 'source-over';

        const settling = Math.abs(targetX - shiftX) + Math.abs(targetY - shiftY) > 0.002;
        if (pulse || ripple || introElapsed < introDuration || settling) requestDraw();
    }

    function resize() {
        width = diagram.clientWidth;
        height = diagram.clientHeight;
        if (!width || !height) return;

        const density = Math.min(devicePixelRatio, 2);
        canvas.width = Math.round(width * density);
        canvas.height = Math.round(height * density);
        context.setTransform(density, 0, 0, density, 0, 0);

        fade = context.createLinearGradient(0, 0, width, 0);
        fade.addColorStop(0, 'transparent');
        fade.addColorStop(0.10, 'black');
        fade.addColorStop(0.90, 'black');
        fade.addColorStop(1, 'transparent');
        requestDraw();
    }

    function nearestRoute(event) {
        const rect = control.getBoundingClientRect();
        const y = (event.clientY - rect.top) / rect.height;
        const [offsetX] = project(0, y);
        const x = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width - offsetX / width));
        const column = Math.round(x * steps);
        const distances = samples.map(route => {
            const [, routeY] = project(x, route[column]);
            return Math.abs(routeY / height - y);
        });
        return { index: distances.indexOf(Math.min(...distances)), x };
    }

    function schedulePulse() {
        clearTimeout(idleTimer);
        if (reducedMotion.matches || document.hidden) return;
        idleTimer = setTimeout(() => {
            const route = sequence[idleRoute++ % sequence.length];
            sendPulse(route, .04, true);
        }, 4400);
    }

    function sendPulse(route, from = 0.04, ambient = false) {
        clearTimeout(idleTimer);
        if (!ambient) selected = route;
        pulse = reducedMotion.matches ? null : {
            route, from, progress: from,
            start: performance.now(),
            duration: Math.max(420, 3300 * (1 - from)),
        };
        requestDraw();
    }

    function centerView() {
        pointer = null;
        targetX = 0;
        targetY = 0;
        requestDraw();
    }

    addEventListener('pointermove', event => {
        if (!finePointer.matches || reducedMotion.matches || event.pointerType === 'touch') return;
        targetX = event.clientX / innerWidth * 2 - 1;
        targetY = event.clientY / innerHeight * 2 - 1;
        requestDraw();
    }, { passive: true });

    document.documentElement.addEventListener('pointerleave', centerView);
    addEventListener('blur', centerView);
    finePointer.addEventListener('change', centerView);

    control.addEventListener('pointermove', event => {
        if (event.pointerType === 'touch') return;
        hovered = nearestRoute(event).index;
        if (!reducedMotion.matches) pointer = { x: event.offsetX, y: event.offsetY };
        requestDraw();
    }, { passive: true });

    control.addEventListener('pointerleave', () => {
        hovered = -1;
        pointer = null;
        requestDraw();
    });

    control.addEventListener('click', event => {
        if (event.detail === 0) {
            sendPulse((selected + 1) % routes.length);
            return;
        }
        if (!reducedMotion.matches) {
            ripple = { x: event.offsetX, y: event.offsetY, start: performance.now() };
        }
        const route = nearestRoute(event);
        sendPulse(route.index, Math.min(route.x, 0.85));
    });

    document.addEventListener('visibilitychange', () => {
        if (!pulse) schedulePulse();
    });

    reducedMotion.addEventListener('change', () => {
        pointer = ripple = null;
        schedulePulse();
        pulse = null;
        shiftX = shiftY = 0;
        centerView();
    });

    control.hidden = false;
    resize();
    diagram.classList.add('is-live');
    new ResizeObserver(resize).observe(diagram);
    sendPulse(mainRoute);
}

