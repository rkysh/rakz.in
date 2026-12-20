const stage = document.querySelector('.trace');
const canvas = stage.querySelector('canvas');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const flightDuration = 3600;
let loading = false;

async function start() {
    if (loading || reducedMotion.matches) return;
    loading = true;
    reducedMotion.removeEventListener('change', start);

    const context = canvas.getContext('webgl2', { alpha: true, antialias: true });
    if (!context) return;

    try {
        const three = await import('https://cdn.jsdelivr.net/npm/three@0.183.2/build/three.module.min.js');
        createTrace(three, context);
    } catch (error) {
        console.warn('The request trace is using its still image.', error);
    }
}

function createTrace(three, context) {
    const scene = new three.Scene();
    const camera = new three.OrthographicCamera(-4, 4, 2.5, -2.5, 0.1, 50);
    camera.position.set(0.4, 2.7, 13);
    camera.lookAt(0, 0, 0);

    const renderer = new three.WebGLRenderer({ canvas, context, alpha: true, antialias: true });
    renderer.setClearColor(0x000000, 0);
    const diagram = new three.Group();
    scene.add(diagram);

    const centers = [
        new three.Vector3(-2.11, 0.18, 0.1),
        new three.Vector3(-0.7, -0.22, 0.03),
        new three.Vector3(0.7, -0.04, -0.03),
        new three.Vector3(2.11, -0.48, -0.1),
    ];
    const plateShape = new three.PlaneGeometry(1.7, 3.42);
    const plateMaterial = new three.MeshBasicMaterial({
        color: 0xcdd5df,
        side: three.DoubleSide,
        transparent: true,
        opacity: 0.075,
        depthWrite: false,
    });
    const edgeShape = new three.EdgesGeometry(plateShape);
    const edgeMaterial = new three.LineBasicMaterial({
        color: 0x9d9a97,
        transparent: true,
        opacity: 0.38,
        depthWrite: false,
    });

    for (const center of centers) {
        const plate = new three.Mesh(plateShape, plateMaterial);
        plate.position.set(center.x, center.y + 0.14, center.z);
        plate.rotation.y = 0.82;
        plate.add(new three.LineSegments(edgeShape, edgeMaterial));
        diagram.add(plate);
    }

    const entry = new three.Vector3(-3.55, 0.19, 0.24);
    const exit = new three.Vector3(3.55, -0.57, 0.17);
    const socketShape = new three.SphereGeometry(0.047, 16, 10);
    const socketMaterial = new three.MeshBasicMaterial({ color: 0xaaa6a2 });
    const endpointMaterial = new three.MeshBasicMaterial({ color: 0xffecd1 });

    for (const end of [entry, exit]) {
        const socket = new three.Mesh(socketShape, endpointMaterial);
        socket.position.copy(end);
        socket.scale.setScalar(1.38);
        diagram.add(socket);
    }

    let activeRoute;
    for (const lane of [0.91, 0, -0.9]) {
        const stops = centers.map(center => new three.Vector3(center.x, center.y + lane, center.z));
        const route = new three.CatmullRomCurve3([entry, ...stops, exit]);
        const active = lane === 0;
        const stroke = new three.Mesh(
            new three.TubeGeometry(route, 96, active ? 0.0115 : 0.007, 6, false),
            new three.MeshBasicMaterial({ color: active ? 0xe7ad71 : 0x777572 })
        );
        diagram.add(stroke);
        for (const stop of stops) {
            const socket = new three.Mesh(socketShape, socketMaterial);
            socket.position.copy(stop);
            diagram.add(socket);
        }
        if (active) activeRoute = route;
    }

    const glowSurface = document.createElement('canvas');
    glowSurface.width = glowSurface.height = 64;
    const glowContext = glowSurface.getContext('2d');
    const gradient = glowContext.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, 'rgba(255, 169, 85, 0.58)');
    gradient.addColorStop(0.26, 'rgba(255, 165, 72, 0.3)');
    gradient.addColorStop(1, 'rgba(255, 143, 45, 0)');
    glowContext.fillStyle = gradient;
    glowContext.fillRect(0, 0, 64, 64);

    const glowTexture = new three.CanvasTexture(glowSurface);
    glowTexture.colorSpace = three.SRGBColorSpace;
    const pulse = new three.Mesh(
        new three.CapsuleGeometry(0.058, 0.22, 5, 12),
        new three.MeshBasicMaterial({ color: 0xffcb89 })
    );
    const glow = new three.Sprite(new three.SpriteMaterial({ map: glowTexture, depthWrite: false }));
    glow.scale.setScalar(1.12);
    diagram.add(pulse, glow);

    const pointer = new three.Vector2();
    const vertical = new three.Vector3(0, 1, 0);
    let flightStart = performance.now();
    let frame = 0;

    function schedule() {
        if (!frame && !reducedMotion.matches && !context.isContextLost()) {
            frame = requestAnimationFrame(draw);
        }
    }

    function draw(now) {
        frame = 0;
        const elapsed = Math.min(1, Math.max(0, (now - flightStart) / flightDuration));
        const rotationX = -pointer.y * 0.085;
        const rotationY = pointer.x * 0.15;
        diagram.rotation.x = three.MathUtils.lerp(diagram.rotation.x, rotationX, 0.12);
        diagram.rotation.y = three.MathUtils.lerp(diagram.rotation.y, rotationY, 0.12);

        activeRoute.getPointAt(elapsed, pulse.position);
        pulse.quaternion.setFromUnitVectors(vertical, activeRoute.getTangentAt(elapsed));
        pulse.scale.setScalar(three.MathUtils.lerp(1, 0.22, three.MathUtils.smoothstep(elapsed, 0.91, 1)));
        glow.position.copy(pulse.position);

        renderer.render(scene, camera);
        stage.classList.add('is-rendered');

        const settling = Math.abs(diagram.rotation.x - rotationX) + Math.abs(diagram.rotation.y - rotationY) > 0.001;
        if (elapsed < 1 || settling) schedule();
    }

    function resize() {
        const { clientWidth: width, clientHeight: height } = stage;
        if (!width || !height) return;
        const aspect = width / height;
        const halfHeight = Math.max(2.33, 3.99 / aspect);
        camera.left = -halfHeight * aspect;
        camera.right = halfHeight * aspect;
        camera.top = halfHeight;
        camera.bottom = -halfHeight;
        camera.updateProjectionMatrix();
        renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
        renderer.setSize(width, height, false);
        schedule();
    }

    function updateMotion() {
        cancelAnimationFrame(frame);
        frame = 0;
        pointer.set(0, 0);
        stage.classList.remove('is-rendered');
        if (reducedMotion.matches) return;
        flightStart = performance.now();
        resize();
    }

    stage.addEventListener('pointerenter', event => {
        if (event.pointerType === 'touch' || reducedMotion.matches) return;
        flightStart = performance.now();
        schedule();
    }, { passive: true });

    stage.addEventListener('pointermove', event => {
        if (event.pointerType === 'touch' || reducedMotion.matches) return;
        const bounds = stage.getBoundingClientRect();
        pointer.set((event.clientX - bounds.left) / bounds.width * 2 - 1,
            (event.clientY - bounds.top) / bounds.height * 2 - 1);
        schedule();
    }, { passive: true });

    stage.addEventListener('pointerleave', () => {
        pointer.set(0, 0);
        schedule();
    });

    canvas.addEventListener('webglcontextlost', () => {
        cancelAnimationFrame(frame);
        frame = 0;
        stage.classList.remove('is-rendered');
    });
    canvas.addEventListener('webglcontextrestored', updateMotion);
    reducedMotion.addEventListener('change', updateMotion);
    new ResizeObserver(resize).observe(stage);
    resize();
}

reducedMotion.addEventListener('change', start);
start();
