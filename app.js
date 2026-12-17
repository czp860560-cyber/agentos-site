import * as THREE from 'three';

const canvas = document.getElementById('scene');
const hero = document.getElementById('top');
const stage = document.getElementById('stage') || hero;
const heroInner = document.getElementById('heroInner');
const progressBar = document.getElementById('progressBar');
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
/* reduced-motion no longer freezes the scene: it only slows it down */
const MS = reduceMotion ? 0.5 : 1;

const CORE_VS = /* glsl */ `
  uniform float uTime;
  varying vec3 vNormal;
  varying vec3 vViewDir;
  varying float vDisp;

  float wave(vec3 p, float t) {
    return sin(p.x * 2.1 + t) * sin(p.y * 2.4 - t * 0.8) * sin(p.z * 1.9 + t * 0.6);
  }

  void main() {
    vec3 n = normalize(position);
    float w1 = wave(n * 1.6, uTime * 0.8);
    float w2 = wave(n * 3.4, uTime * 1.1);
    float disp = w1 * 0.13 + w2 * 0.04;

    vec3 displaced = position + normal * disp;
    vec4 mv = modelViewMatrix * vec4(displaced, 1.0);

    vNormal = normalize(normalMatrix * normal);
    vViewDir = normalize(-mv.xyz);
    vDisp = disp;

    gl_Position = projectionMatrix * mv;
  }
`;

const CORE_FS = /* glsl */ `
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform float uTime;
  varying vec3 vNormal;
  varying vec3 vViewDir;
  varying float vDisp;

  void main() {
    vec3 n = normalize(vNormal);
    float fres = pow(1.0 - clamp(dot(n, normalize(vViewDir)), 0.0, 1.0), 2.0);

    vec3 base = mix(vec3(0.02, 0.035, 0.075), uColorA * 0.2, smoothstep(-0.22, 0.32, vDisp));
    vec3 glow = mix(uColorA, uColorB, fres);
    vec3 col = base + glow * fres * 1.6;
    col += uColorB * 0.07 * (0.5 + 0.5 * sin(vDisp * 20.0 + uTime * 2.0));

    gl_FragColor = vec4(col, 1.0);
  }
`;

const GALAXY_VS = /* glsl */ `
  attribute float aScale;
  attribute float aPhase;
  attribute float aRadius;
  attribute vec3 aColor;
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uSpin;
  varying float vTwinkle;
  varying vec3 vColor;

  void main() {
    vec3 p = position;
    float ang = uTime * uSpin * (0.9 / (0.7 + aRadius * 0.16));
    float c = cos(ang);
    float s = sin(ang);
    p.xz = mat2(c, -s, s, c) * p.xz;
    p.y += sin(uTime * 0.6 + aPhase) * 0.07;

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;

    float tw = 0.6 + 0.4 * sin(uTime * 1.6 + aPhase);
    vTwinkle = tw;
    vColor = aColor;
    gl_PointSize = aScale * uPixelRatio * (46.0 / max(-mv.z, 0.001)) * tw;
  }
`;

const GALAXY_FS = /* glsl */ `
  varying float vTwinkle;
  varying vec3 vColor;

  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c);
    float a = smoothstep(0.5, 0.0, d);
    a = pow(a, 1.5);
    gl_FragColor = vec4(vColor, a * (0.3 + 0.7 * vTwinkle));
  }
`;

boot();
initReveal();
initCounters();
initTilt();
initScrollUI();
initNav();
initRail();
initTimeline();
initTerminal();
initConsole();
initRoundtable();

function boot() {
  const narrowInit = window.innerWidth < 900;
  const rawDpr = window.devicePixelRatio || 1;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: rawDpr < 1.5,
      alpha: true,
      powerPreference: 'high-performance',
    });
  } catch (err) {
    document.body.classList.add('no-webgl');
    return;
  }

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 120);
  const world = new THREE.Group();
  scene.add(world);

  let dpr = Math.min(rawDpr, narrowInit ? 1.25 : 1.5);
  renderer.setPixelRatio(dpr);
  renderer.setClearColor(0x000000, 0);

  const coreUniforms = {
    uTime: { value: 0 },
    uColorA: { value: new THREE.Color('#9ec5ff') },
    uColorB: { value: new THREE.Color('#ffb27a') },
  };
  const core = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.02, window.innerWidth < 900 ? 4 : 5),
    new THREE.ShaderMaterial({
      uniforms: coreUniforms,
      vertexShader: CORE_VS,
      fragmentShader: CORE_FS,
    })
  );
  world.add(core);

  const wire = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.62, 1),
    new THREE.MeshBasicMaterial({
      color: 0xffd9b0,
      wireframe: true,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  world.add(wire);

  const glowTex = makeGlowTexture();
  const glowA = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xffb27a,
      transparent: true,
      opacity: 0.4,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  glowA.scale.setScalar(4.8);
  glowA.position.z = -0.4;
  world.add(glowA);

  const glowB = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: 0x9ec5ff,
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  glowB.scale.setScalar(6.4);
  glowB.position.z = -1.4;
  world.add(glowB);

  const satellites = [];
  const ringDefs = [
    { r: 1.62, tiltX: 1.2, tiltZ: 0.25, speed: 0.55, color: 0xffb27a },
    { r: 1.98, tiltX: 1.5, tiltZ: -0.5, speed: -0.38, color: 0x9ec5ff },
    { r: 2.36, tiltX: 0.72, tiltZ: 0.8, speed: 0.28, color: 0xfae084 },
  ];

  ringDefs.forEach((def) => {
    const tilt = new THREE.Group();
    tilt.rotation.set(def.tiltX, 0, def.tiltZ);
    const spin = new THREE.Group();

    const torus = new THREE.Mesh(
      new THREE.TorusGeometry(def.r, 0.006, 6, 140),
      new THREE.MeshBasicMaterial({
        color: def.color,
        transparent: true,
        opacity: 0.4,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const dot = new THREE.Mesh(
      new THREE.SphereGeometry(0.035, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    dot.position.x = def.r;

    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: def.color,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    halo.scale.setScalar(0.4);
    dot.add(halo);

    spin.add(torus, dot);
    tilt.add(spin);
    world.add(tilt);
    satellites.push({ spin, speed: def.speed });
  });

  const galaxy = new THREE.Group();
  galaxy.rotation.set(0.34, 0, 0.1);
  world.add(galaxy);

  const count = window.innerWidth < 900 ? 1500 : 3200;
  const positions = new Float32Array(count * 3);
  const scales = new Float32Array(count);
  const phases = new Float32Array(count);
  const radii = new Float32Array(count);
  const colors = new Float32Array(count * 3);

  const cInner = new THREE.Color('#ff9f6b');
  const cMid = new THREE.Color('#fae084');
  const cOuter = new THREE.Color('#9ec5ff');
  const tmpColor = new THREE.Color();
  const arms = 4;

  for (let i = 0; i < count; i++) {
    const t = Math.pow(Math.random(), 0.72);
    const radius = 1.35 + t * 7.4;
    const arm = Math.floor(Math.random() * arms);
    const angle = arm * ((Math.PI * 2) / arms) + t * 4.4 + (Math.random() - 0.5) * 0.6;

    const jitter = (Math.random() - 0.5) * (0.35 + t * 1.4);
    const r = radius + jitter * 0.45;

    positions[i * 3] = Math.cos(angle) * r;
    positions[i * 3 + 1] = (Math.random() - 0.5) * (0.3 + (1 - t) * 0.55);
    positions[i * 3 + 2] = Math.sin(angle) * r;

    scales[i] = 0.45 + Math.random() * 1.5;
    phases[i] = Math.random() * Math.PI * 2;
    radii[i] = radius;

    if (t < 0.55) tmpColor.copy(cInner).lerp(cMid, t / 0.55);
    else tmpColor.copy(cMid).lerp(cOuter, (t - 0.55) / 0.45);

    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }

  const galaxyGeo = new THREE.BufferGeometry();
  galaxyGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  galaxyGeo.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));
  galaxyGeo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  galaxyGeo.setAttribute('aRadius', new THREE.BufferAttribute(radii, 1));
  galaxyGeo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));

  const galaxyUniforms = {
    uTime: { value: 0 },
    uPixelRatio: { value: dpr },
    uSpin: { value: 0.36 },
  };
  const stars = new THREE.Points(
    galaxyGeo,
    new THREE.ShaderMaterial({
      uniforms: galaxyUniforms,
      vertexShader: GALAXY_VS,
      fragmentShader: GALAXY_FS,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  galaxy.add(stars);

  const net = buildConstellation(window.innerWidth < 900 ? 34 : 58);
  world.add(net);

  const clock = new THREE.Clock();
  let rafId = 0;
  let frameAcc = 0;
  let perfFrames = 0;
  let perfTime = 0;
  let heroVisible = true;
  let heroH = stage.clientHeight || 1;
  let baseZ = 6.5;
  let scrollP = 0;
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  const drag = { active: false, id: -1, lastX: 0, lastY: 0, yaw: 0, pitch: 0, vy: 0, vp: 0 };

  function applyLayout() {
    const w = stage.clientWidth || 1;
    const h = stage.clientHeight || 1;
    const aspect = w / h;
    const narrow = w < 900;
    heroH = h;

    renderer.setSize(w, h, false);
    camera.aspect = aspect;
    camera.updateProjectionMatrix();

    if (narrow) {
      world.position.set(0, -1.45, 0);
      world.scale.setScalar(clamp(aspect * 0.78, 0.4, 0.6));
      baseZ = 7.6;
    } else {
      world.position.set(2.05, 0, 0);
      world.scale.setScalar(1);
      baseZ = 6.5;
    }
  }
  applyLayout();

  window.addEventListener('pointermove', (e) => {
    pointer.tx = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.ty = (e.clientY / window.innerHeight) * 2 - 1;
  }, { passive: true });

  stage.addEventListener('pointerdown', (e) => {
    if (e.target.closest('a, button')) return;
    drag.active = true;
    drag.id = e.pointerId;
    drag.lastX = e.clientX;
    drag.lastY = e.clientY;
    drag.vy = 0;
    drag.vp = 0;
    document.body.classList.add('dragging');
    if (stage.setPointerCapture) {
      try { stage.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    }
    const hint = document.getElementById('dragHint');
    if (hint) hint.classList.add('hide');
  });

  stage.addEventListener('pointermove', (e) => {
    if (!drag.active || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.lastX;
    const dy = e.clientY - drag.lastY;
    drag.lastX = e.clientX;
    drag.lastY = e.clientY;
    const k = 0.005;
    drag.yaw += dx * k;
    drag.pitch = clamp(drag.pitch + dy * k, -0.6, 0.6);
    drag.vy = dx * k * 0.55;
    drag.vp = dy * k * 0.55;
  });

  function endDrag() {
    if (!drag.active) return;
    drag.active = false;
    document.body.classList.remove('dragging');
  }
  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);
  stage.addEventListener('lostpointercapture', endDrag);

  function shouldRun() {
    return !document.hidden && heroVisible;
  }

  function renderFrame(dt, t) {
    coreUniforms.uTime.value = t;
    galaxyUniforms.uTime.value = t;

    if (!drag.active) {
      drag.yaw += drag.vy;
      drag.pitch = clamp(drag.pitch + drag.vp, -0.6, 0.6);
      drag.vy *= 0.93;
      drag.vp *= 0.93;
      drag.yaw += dt * 0.07 * MS;
    }

    const k = Math.min(1, dt * 3);
    pointer.x += (pointer.tx - pointer.x) * k;
    pointer.y += (pointer.ty - pointer.y) * k;

    const targetScroll = clamp((window.scrollY || 0) / heroH, 0, 1);
    scrollP += (targetScroll - scrollP) * Math.min(1, dt * 4);

    core.rotation.y += dt * 0.16 * MS;
    core.rotation.x = Math.sin(t * 0.25) * 0.12;
    wire.rotation.y -= dt * 0.07 * MS;
    wire.rotation.x += dt * 0.035 * MS;
    net.rotation.y -= dt * 0.03 * MS;
    net.rotation.x += dt * 0.012 * MS;
    galaxyUniforms.uSpin.value = 0.36 + scrollP * 0.5;

    for (let i = 0; i < satellites.length; i++) {
      satellites[i].spin.rotation.z += dt * satellites[i].speed * MS;
    }

    world.rotation.y = drag.yaw + pointer.x * 0.12 * MS;
    world.rotation.x = drag.pitch + pointer.y * 0.08 * MS + scrollP * 0.3;

    camera.position.x = pointer.x * 0.35 * MS;
    camera.position.y = -pointer.y * 0.25 * MS;
    camera.position.z = baseZ + scrollP * 2.4;
    camera.lookAt(0, 0, 0);

    renderer.render(scene, camera);
  }

  function loop() {
    if (!shouldRun()) {
      rafId = 0;
      return;
    }
    rafId = requestAnimationFrame(loop);
    const raw = clock.getDelta();
    const dt = Math.min(raw, 0.05);
    frameAcc += dt;

    perfFrames++;
    perfTime += raw;
    if (perfFrames >= 75) {
      const avg = perfTime / perfFrames;
      perfFrames = 0;
      perfTime = 0;
      if (avg > 0.024 && dpr > 0.8) {
        dpr = Math.max(0.8, dpr - 0.25);
        renderer.setPixelRatio(dpr);
        galaxyUniforms.uPixelRatio.value = dpr;
        applyLayout();
      }
    }

    if (frameAcc < 0.014) return;
    const step = Math.min(frameAcc, 0.05);
    frameAcc = 0;
    renderFrame(step, clock.elapsedTime);
  }

  function start() {
    if (rafId) return;
    clock.getDelta();
    rafId = requestAnimationFrame(loop);
  }

  function stop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function onResize() {
    applyLayout();
  }

  if ('ResizeObserver' in window) {
    new ResizeObserver(onResize).observe(stage);
  } else {
    window.addEventListener('resize', onResize, { passive: true });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
    else start();
  });

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(
      (entries) => {
        heroVisible = entries[0].isIntersecting;
        if (heroVisible) start();
        else stop();
      },
      { threshold: 0.02 }
    ).observe(stage);
  }

  renderer.render(scene, camera);
  document.body.classList.remove('no-webgl');
  document.body.classList.add('scene-ready');
  start();
}

function makeGlowTexture() {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.5)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.12)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildConstellation(nodeCount) {
  const group = new THREE.Group();
  const pts = [];

  for (let i = 0; i < nodeCount; i++) {
    const r = 2.7 + Math.random() * 2.2;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    pts.push(
      new THREE.Vector3(
        r * Math.sin(phi) * Math.cos(theta),
        r * Math.cos(phi) * 0.8,
        r * Math.sin(phi) * Math.sin(theta)
      )
    );
  }

  const verts = [];
  const maxEdges = 90;
  let edges = 0;

  for (let i = 0; i < pts.length && edges < maxEdges; i++) {
    for (let j = i + 1; j < pts.length && edges < maxEdges; j++) {
      if (pts[i].distanceTo(pts[j]) < 1.55) {
        verts.push(pts[i].x, pts[i].y, pts[i].z, pts[j].x, pts[j].y, pts[j].z);
        edges++;
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  const lines = new THREE.LineSegments(
    geo,
    new THREE.LineBasicMaterial({
      color: 0xffd9b0,
      transparent: true,
      opacity: 0.18,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  group.add(lines);
  return group;
}

/* ---------- scroll reveal (up / scale / left / mask) ---------- */
function initReveal() {
  const els = Array.from(document.querySelectorAll('[data-reveal]'));
  if (!els.length) return;

  els.forEach((el) => {
    if (el.dataset.reveal !== 'mask') return;
    if (el.querySelector(':scope > .mask-inner')) return;
    const wrap = document.createElement('span');
    wrap.className = 'mask-inner';
    while (el.firstChild) wrap.appendChild(el.firstChild);
    el.appendChild(wrap);
  });

  if (!('IntersectionObserver' in window)) {
    els.forEach((el) => el.classList.add('in'));
    return;
  }
  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('in');
          io.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.12, rootMargin: '0px 0px -36px 0px' }
  );
  els.forEach((el) => io.observe(el));
}

function initCounters() {
  const els = Array.from(document.querySelectorAll('[data-count]'));
  if (!els.length) return;

  function run(el) {
    const target = parseFloat(el.dataset.count);
    const decimals = parseInt(el.dataset.decimals || '0', 10);
    const start = performance.now();
    const duration = reduceMotion ? 1600 : 1200;

    function step(now) {
      const p = clamp((now - start) / duration, 0, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = (target * eased).toFixed(decimals);
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  if (!('IntersectionObserver' in window)) {
    els.forEach((el) => { el.textContent = el.dataset.count; });
    return;
  }

  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          run(entry.target);
          io.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.4 }
  );
  els.forEach((el) => io.observe(el));
}

function initTilt() {
  document.querySelectorAll('[data-tilt]').forEach((card) => {
    card.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const r = card.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width - 0.5;
      const py = (e.clientY - r.top) / r.height - 0.5;
      card.style.setProperty('--rx', (-py * 7).toFixed(2) + 'deg');
      card.style.setProperty('--ry', (px * 9).toFixed(2) + 'deg');
      card.style.setProperty('--mx', ((px + 0.5) * 100).toFixed(1) + '%');
      card.style.setProperty('--my', ((py + 0.5) * 100).toFixed(1) + '%');
    });
    card.addEventListener('pointerleave', () => {
      card.style.setProperty('--rx', '0deg');
      card.style.setProperty('--ry', '0deg');
    });
  });
}

function initScrollUI() {
  let ticking = false;

  function update() {
    ticking = false;
    const y = window.scrollY || 0;
    const h = hero.offsetHeight || 1;
    const doc = document.documentElement;
    const max = doc.scrollHeight - window.innerHeight;

    if (progressBar) {
      progressBar.style.transform = 'scaleX(' + (max > 0 ? clamp(y / max, 0, 1) : 0) + ')';
    }

    if (heroInner) {
      const p = clamp(y / h, 0, 1);
      heroInner.style.transform =
        'translate3d(0, ' + (y * 0.2).toFixed(1) + 'px, 0) scale(' + (1 - p * 0.06).toFixed(4) + ')';
      heroInner.style.opacity = String(clamp(1 - y / (h * 0.78), 0, 1));
    }
  }

  window.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(update);
  }, { passive: true });

  update();
}

function initNav() {
  const nav = document.getElementById('nav');
  const burger = document.getElementById('navBurger');
  if (!nav) return;

  let ticking = false;
  window.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      nav.classList.toggle('solid', (window.scrollY || 0) > 30);
    });
  }, { passive: true });

  if (burger) {
    burger.addEventListener('click', () => {
      const open = nav.classList.toggle('open');
      burger.setAttribute('aria-expanded', String(open));
    });
  }

  const panel = document.getElementById('navPanel');
  if (panel) {
    panel.querySelectorAll('a').forEach((a) => {
      a.addEventListener('click', () => {
        nav.classList.remove('open');
        if (burger) burger.setAttribute('aria-expanded', 'false');
      });
    });
  }
}

function initRail() {
  const rail = document.getElementById('rail');
  const links = Array.from(document.querySelectorAll('[data-nav]'));
  if (!rail || !links.length) return;

  const sections = links
    .map((a) => document.querySelector(a.getAttribute('href')))
    .filter(Boolean);

  sections.forEach((sec) => {
    const a = document.createElement('a');
    a.href = '#' + sec.id;
    a.setAttribute('aria-label', sec.id);
    rail.appendChild(a);
  });

  const dots = Array.from(rail.children);

  if (!('IntersectionObserver' in window)) return;

  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const id = '#' + entry.target.id;
        links.forEach((a) => a.classList.toggle('active', a.getAttribute('href') === id));
        dots.forEach((d) => d.classList.toggle('active', d.getAttribute('href') === id));
      });
    },
    { rootMargin: '-45% 0px -50% 0px' }
  );
  sections.forEach((s) => io.observe(s));
}

function initTimeline() {
  const tl = document.querySelector('.timeline');
  if (!tl) return;
  if (!('IntersectionObserver' in window)) {
    tl.classList.add('in');
    return;
  }
  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          tl.classList.add('in');
          io.unobserve(tl);
        }
      });
    },
    { threshold: 0.18 }
  );
  io.observe(tl);
}

function initTerminal() {
  const body = document.getElementById('termBody');
  const replay = document.getElementById('termReplay');
  if (!body) return;

  const lines = [
    { p: '$', t: 'agentos init my-agent' },
    { t: '✓ 创建项目骨架 · 12 个文件', c: 'ok' },
    { p: '$', t: 'agentos run --watch' },
    { t: '● 模型路由  →  claude-sonnet / gpt-4o（自动回退）', c: 'info' },
    { t: '● 工作流    →  research → plan → act', c: 'info' },
    { t: '● 工具挂载  →  search · code · browser', c: 'info' },
    { t: '✓ 智能体已启动 · 首字节 118ms', c: 'ok' },
    { p: '$', t: '' },
  ];

  let timer = null;

  function renderStatic() {
    body.innerHTML = '';
    lines.forEach((L) => {
      const el = document.createElement('div');
      el.className = 'term-line' + (L.c ? ' ' + L.c : '');
      if (L.p) {
        const prompt = document.createElement('span');
        prompt.className = 'term-prompt';
        prompt.textContent = L.p + ' ';
        el.appendChild(prompt);
      }
      el.appendChild(document.createTextNode(L.t));
      body.appendChild(el);
    });
  }

  function play() {
    clearTimeout(timer);
    body.innerHTML = '';

    const cursor = document.createElement('span');
    cursor.className = 'term-cursor';

    let li = 0;
    let ci = 0;
    let textEl = null;

    function nextLine() {
      if (li >= lines.length) {
        cursor.remove();
        return;
      }
      const L = lines[li];
      const lineEl = document.createElement('div');
      lineEl.className = 'term-line' + (L.c ? ' ' + L.c : '');
      if (L.p) {
        const prompt = document.createElement('span');
        prompt.className = 'term-prompt';
        prompt.textContent = L.p + ' ';
        lineEl.appendChild(prompt);
      }
      textEl = document.createElement('span');
      lineEl.appendChild(textEl);
      lineEl.appendChild(cursor);
      body.appendChild(lineEl);
      ci = 0;
      typeChar();
    }

    function typeChar() {
      const L = lines[li];
      if (ci < L.t.length) {
        textEl.textContent += L.t[ci++];
        timer = setTimeout(typeChar, 18);
      } else {
        li++;
        timer = setTimeout(nextLine, 170);
      }
    }

    nextLine();
  }

  if (replay) replay.addEventListener('click', play);

  if (!('IntersectionObserver' in window)) {
    renderStatic();
    return;
  }

  let started = false;
  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting && !started) {
          started = true;
          play();
          io.unobserve(body);
        }
      });
    },
    { threshold: 0.3 }
  );
  io.observe(body);
}

function initConsole() {
  const steps = Array.from(document.querySelectorAll('.cstep'));
  const panels = Array.from(document.querySelectorAll('.cpanel'));
  if (!steps.length || !panels.length) return;

  const sideItems = Array.from(document.querySelectorAll('.app-side .side-item'));

  function setActive(idx) {
    steps.forEach((s) => s.classList.toggle('is-active', s.dataset.panel === String(idx)));
    panels.forEach((p) => p.classList.toggle('is-on', p.dataset.panel === String(idx)));
    sideItems.forEach((s, i) => s.classList.toggle('is-on', i === idx));
  }

  steps.forEach((s) => {
    s.addEventListener('click', () => setActive(Number(s.dataset.panel)));
  });

  if (window.innerWidth < 900 || !('IntersectionObserver' in window)) {
    setActive(0);
    return;
  }

  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) setActive(Number(entry.target.dataset.panel));
      });
    },
    { rootMargin: '-42% 0px -46% 0px', threshold: 0 }
  );

  steps.forEach((s) => io.observe(s));
}

function initRoundtable() {
  const root = document.getElementById('roundtable');
  if (!root) return;
  const seats = Array.from(root.querySelectorAll('.rt-seat'));
  const rows = Array.from(root.querySelectorAll('.rt-row'));
  const arcs = Array.from(root.querySelectorAll('.rt-arc'));
  const packets = Array.from(root.querySelectorAll('.rt-packet'));
  const steps = Array.from(root.querySelectorAll('.rt-step'));
  const quote = document.getElementById('rtQuote');
  const qAvatar = document.getElementById('rtAvatar');
  const qName = document.getElementById('rtName');
  const qRole = document.getElementById('rtRole');
  const qText = document.getElementById('rtText');
  const qMeta = document.getElementById('rtMeta');
  const qRound = document.getElementById('rtRound');
  const qThink = document.getElementById('rtThink');
  const badge = document.getElementById('rtBadge');
  const badgeText = document.getElementById('rtBadgeText');
  const ping = document.getElementById('rtPing');
  if (!seats.length || !quote) return;

  const speakers = [
    {
      name: '主持', role: 'Moderator · 开场与收敛', av: '主', cls: 'av-1',
      think: ['读取当前工单队列', '定位瓶颈：排队慢还是返工多', '确定讨论框架与轮次'],
      text: '先把问题拆开：响应慢，是排队慢，还是回答不准导致的返工？',
      meta: '延迟 0.8s · 128 tokens · 置信度 0.93',
    },
    {
      name: '研究员', role: 'Researcher · 数据与事实', av: '研', cls: 'av-2',
      think: ['拉取近 7 天 1,284 条工单', '按意图聚类 → 8 个高频问题', '比对知识库命中率 74%'],
      text: '过去 7 天 62% 的工单集中在 8 个问题，知识库里其实已有现成答案。',
      meta: '延迟 1.1s · 216 tokens · 置信度 0.95',
    },
    {
      name: '工程师', role: 'Builder · 方案与落地', av: '工', cls: 'av-3',
      think: ['评估检索增强的改造成本', '设计自动分流 + 人工长尾', '规划灰度：1 周内放量 10%'],
      text: '那就先上检索增强加自动分流，人工只接长尾，一周内可以灰度。',
      meta: '延迟 0.9s · 184 tokens · 置信度 0.90',
    },
    {
      name: '评审', role: 'Critic · 风险与兜底', av: '评', cls: 'av-4',
      think: ['检查误答风险与兜底策略', '置信度低于 0.7 必须转人工', '确认上下文完整传递'],
      text: '风险在兜底：置信度低于 0.7 必须转人工，并且保留完整上下文。',
      meta: '延迟 1.0s · 156 tokens · 置信度 0.94',
    },
  ];

  const timers = [];
  let idx = 0;
  let visible = false;
  let paused = false;
  let started = false;

  function later(fn, ms) {
    const t = setTimeout(fn, ms);
    timers.push(t);
    return t;
  }

  function clearTimers() {
    for (let i = 0; i < timers.length; i++) clearTimeout(timers[i]);
    timers.length = 0;
  }

  function setFlow(k) {
    arcs.forEach((a, i) => a.classList.toggle('is-flowing', i === k));
    packets.forEach((p, i) => p.classList.toggle('is-flowing', i === k));
  }

  function setBadge(thinking) {
    if (!badge) return;
    badge.classList.toggle('is-think', thinking);
    if (badgeText) badgeText.textContent = thinking ? '思考中' : '发言中';
  }

  function setSteps() {
    steps.forEach((s, k) => {
      if (k < 4) {
        const active = idx < 3 && k === idx;
        const done = idx === 3 ? true : k < idx;
        s.classList.toggle('is-active', active);
        s.classList.toggle('is-done', done && !active);
      } else {
        s.classList.toggle('is-active', idx === 3);
      }
    });
  }

  function scheduleNext(ms) {
    later(function step() {
      if (paused || document.hidden || !visible) {
        later(step, 700);
        return;
      }
      show(idx + 1);
    }, ms);
  }

  function show(i) {
    clearTimers();
    idx = (i + speakers.length) % speakers.length;
    const sp = speakers[idx];
    const prev = (idx + speakers.length - 1) % speakers.length;

    seats.forEach((s, k) => s.classList.toggle('is-speaking', k === idx));
    rows.forEach((r, k) => r.classList.toggle('is-active', k === idx));

    if (qAvatar) {
      qAvatar.textContent = sp.av;
      qAvatar.className = 'rt-avatar rt-avatar-sm ' + sp.cls;
    }
    if (qName) qName.textContent = sp.name;
    if (qRole) qRole.textContent = sp.role;
    if (qMeta) qMeta.textContent = sp.meta;
    if (qRound) qRound.textContent = 'Round ' + (idx + 1) + ' / ' + speakers.length;
    if (qText) qText.textContent = '';
    if (qThink) qThink.innerHTML = '';

    setSteps();
    setBadge(true);
    setFlow(prev);

    if (ping) {
      ping.classList.remove('is-on');
      void ping.offsetWidth;
      ping.classList.add('is-on');
    }

    sp.think.forEach((line, k) => {
      later(() => {
        if (!qThink) return;
        const li = document.createElement('li');
        li.textContent = line;
        qThink.appendChild(li);
      }, 140 + k * 430);
    });

    later(() => {
      setBadge(false);
      setFlow(idx);
      let c = 0;
      function type() {
        if (c <= sp.text.length) {
          if (qText) qText.textContent = sp.text.slice(0, c);
          c++;
          later(type, 24);
        } else {
          scheduleNext(1600);
        }
      }
      type();
    }, 1560);
  }

  seats.concat(rows).forEach((el) => {
    el.addEventListener('click', () => show(Number(el.dataset.i)));
  });

  root.addEventListener('pointerenter', () => { paused = true; });
  root.addEventListener('pointerleave', () => { paused = false; });
  root.addEventListener('focusin', () => { paused = true; });
  root.addEventListener('focusout', () => { paused = false; });

  if (!('IntersectionObserver' in window)) {
    started = true;
    visible = true;
    show(0);
    return;
  }

  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        visible = entry.isIntersecting;
        if (visible && !started) {
          started = true;
          show(0);
        }
      });
    },
    { threshold: 0.2 }
  );
  io.observe(root);
}
