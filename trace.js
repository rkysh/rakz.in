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

if (context) {
    let width = 0;
    let height = 0;
    let frame = 0;
    let selected = mainRoute;
    let hovered = -1;
    let pulse = null;
    let fade;

    function requestDraw() {
        if (!frame) frame = requestAnimationFrame(draw);
    }

    function draw(now) {
        frame = 0;
        context.clearRect(0, 0, width, height);
        context.lineCap = 'round';

        for (const [index, route] of routes.entries()) {
            const active = index === selected;
            const highlighted = index === hovered;
            context.strokeStyle = active ? '#178479' : highlighted ? '#37867a' : '#64685e';
            context.lineWidth = active ? 1.85 : highlighted ? 1.45 : 0.85;
            context.beginPath();
            context.moveTo(0, samples[index][0] * height);
            for (let column = 1; column <= steps; column += 1) {
                context.lineTo(column / steps * width, samples[index][column] * height);
            }
            context.stroke();

            context.fillStyle = active ? '#077166' : '#5f615a';
            for (const stop of route.nodes) {
                const [x, y] = route.points[stop];
                context.beginPath();
                context.arc(x * width, y * height, active ? 3.8 : 2.45, 0, Math.PI * 2);
                context.fill();
            }
        }

        if (pulse) {
            const elapsed = Math.max(0, Math.min(1, (now - pulse.start) / pulse.duration));
            const progress = pulse.from + (1 - pulse.from) * elapsed;
            const column = progress * steps;
            const left = Math.min(steps - 1, Math.floor(column));
            const segment = samples[selected];
            const x = progress * width;
            const y = (segment[left] + (segment[left + 1] - segment[left]) * (column - left)) * height;
            const glow = context.createRadialGradient(x, y, 0, x, y, 15);
            glow.addColorStop(0, 'rgba(17, 128, 111, 0.38)');
            glow.addColorStop(1, 'rgba(17, 128, 111, 0)');
            context.fillStyle = glow;
            context.fillRect(x - 15, y - 15, 30, 30);
            context.fillStyle = '#00564e';
            context.beginPath();
            context.arc(x, y, 4.4, 0, Math.PI * 2);
            context.fill();

            if (elapsed < 1) requestDraw();
            else pulse = null;
        }

        context.globalCompositeOperation = 'destination-in';
        context.fillStyle = fade;
        context.fillRect(0, 0, width, height);
        context.globalCompositeOperation = 'source-over';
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
        const x = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
        const y = (event.clientY - rect.top) / rect.height;
        const column = Math.round(x * steps);
        const distances = samples.map(route => Math.abs(route[column] - y));
        return { index: distances.indexOf(Math.min(...distances)), x };
    }

    function sendPulse(route, from = 0.04) {
        selected = route;
        pulse = reducedMotion.matches ? null : {
            from,
            start: performance.now(),
            duration: Math.max(420, 3300 * (1 - from)),
        };
        requestDraw();
    }

    control.addEventListener('pointermove', event => {
        if (event.pointerType === 'touch') return;
        hovered = nearestRoute(event).index;
        requestDraw();
    });

    control.addEventListener('pointerleave', () => {
        hovered = -1;
        requestDraw();
    });

    control.addEventListener('click', event => {
        if (event.detail === 0) {
            sendPulse((selected + 1) % routes.length);
            return;
        }
        const route = nearestRoute(event);
        sendPulse(route.index, Math.min(route.x, 0.85));
    });

    reducedMotion.addEventListener('change', () => {
        pulse = null;
        requestDraw();
    });

    control.hidden = false;
    resize();
    diagram.classList.add('is-live');
    new ResizeObserver(resize).observe(diagram);
    sendPulse(mainRoute);
}
