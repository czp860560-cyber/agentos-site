(function () {
  var canvas = document.getElementById('scene2d');
  if (!canvas) return;

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var started = false;

  var timer = setInterval(function () {
    if (document.body.classList.contains('scene-ready')) {
      clearInterval(timer);
      return;
    }
    if (document.body.classList.contains('no-webgl') || document.body.classList.contains('scene-2d')) {
      clearInterval(timer);
      start();
    }
  }, 280);

  function start() {
    if (started) return;
    started = true;
    document.body.classList.add('no-webgl', 'scene-2d');

    var ctx = canvas.getContext('2d');
    if (!ctx) return;

    var hero = document.getElementById('top');
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = 0;
    var h = 0;
    var particles = [];
    var palette = ['255,162,107', '250,224,132', '158,197,255'];
    var mouse = { x: -9999, y: -9999 };
    var rafId = 0;
    var visible = true;

    function resize() {
      w = hero.clientWidth || window.innerWidth;
      h = hero.clientHeight || window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      build();
    }

    function build() {
      var count = Math.max(36, Math.min(90, Math.round((w * h) / 16000)));
      particles = [];
      for (var i = 0; i < count; i++) {
        particles.push({
          x: Math.random() * w,
          y: Math.random() * h,
          vx: (Math.random() - 0.5) * 0.45,
          vy: (Math.random() - 0.5) * 0.45,
          r: 1 + Math.random() * 2.2,
          c: palette[i % palette.length],
          ph: Math.random() * Math.PI * 2,
        });
      }
    }

    window.addEventListener('pointermove', function (e) {
      var rect = canvas.getBoundingClientRect();
      mouse.x = e.clientX - rect.left;
      mouse.y = e.clientY - rect.top;
    }, { passive: true });

    function frame(t) {
      if (!visible || document.hidden || document.body.classList.contains('scene-ready')) {
        rafId = 0;
        return;
      }
      rafId = requestAnimationFrame(frame);
      ctx.clearRect(0, 0, w, h);

      for (var i = 0; i < particles.length; i++) {
        var p = particles[i];
        var dx = p.x - mouse.x;
        var dy = p.y - mouse.y;
        var d2 = dx * dx + dy * dy;
        if (d2 < 16000 && d2 > 0.01) {
          var f = (1 - d2 / 16000) * 0.6;
          var d = Math.sqrt(d2);
          p.vx += (dx / d) * f * 0.35;
          p.vy += (dy / d) * f * 0.35;
        }

        p.vx *= 0.985;
        p.vy *= 0.985;
        p.x += p.vx;
        p.y += p.vy;

        if (p.x < -20) p.x = w + 20;
        if (p.x > w + 20) p.x = -20;
        if (p.y < -20) p.y = h + 20;
        if (p.y > h + 20) p.y = -20;
      }

      for (var a = 0; a < particles.length; a++) {
        var pa = particles[a];
        for (var b = a + 1; b < particles.length; b++) {
          var pb = particles[b];
          var lx = pa.x - pb.x;
          var ly = pa.y - pb.y;
          var dist2 = lx * lx + ly * ly;
          if (dist2 < 15000) {
            var alpha = (1 - dist2 / 15000) * 0.32;
            ctx.strokeStyle = 'rgba(255,178,140,' + alpha.toFixed(3) + ')';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(pa.x, pa.y);
            ctx.lineTo(pb.x, pb.y);
            ctx.stroke();
          }
        }
      }

      for (var k = 0; k < particles.length; k++) {
        var q = particles[k];
        var tw = 0.65 + 0.35 * Math.sin(t * 0.0016 + q.ph);
        ctx.beginPath();
        ctx.fillStyle = 'rgba(' + q.c + ',' + (0.75 * tw).toFixed(3) + ')';
        ctx.arc(q.x, q.y, q.r * tw, 0, Math.PI * 2);
        ctx.fill();

        ctx.beginPath();
        ctx.fillStyle = 'rgba(' + q.c + ',' + (0.12 * tw).toFixed(3) + ')';
        ctx.arc(q.x, q.y, q.r * 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function startLoop() {
      if (rafId) return;
      rafId = requestAnimationFrame(frame);
    }

    function stopLoop() {
      if (!rafId) return;
      cancelAnimationFrame(rafId);
      rafId = 0;
    }

    resize();
    window.addEventListener('resize', resize, { passive: true });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) stopLoop();
      else startLoop();
    });

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        visible = entries[0].isIntersecting;
        if (visible) startLoop();
        else stopLoop();
      }, { threshold: 0.02 }).observe(hero);
    }

    startLoop();
  }
})();
