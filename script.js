/* ==========================================================================
   NEXUS / studio — 交互脚本（原生 JS，无依赖）
   模块：
   01 工具函数
   02 星空粒子画布
   03 自定义光标
   04 导航（吸顶 / 移动端菜单 / 当前区块高亮）
   05 首屏打字机 + 视差
   06 滚动出现动画
   07 数字滚动
   08 卡片 3D 倾斜 + 光斑跟随
   09 磁吸按钮
   10 邮箱表单
   ========================================================================== */

(function () {
  'use strict';

  /* ===== 01 工具函数 ===== */
  const $ = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  /* ===== 02 星空粒子画布 ===== */
  function initStarfield() {
    const canvas = $('#stars');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let w = 0;
    let h = 0;
    let dpr = 1;
    let particles = [];
    const pointer = { x: -9999, y: -9999, active: false };

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      build();
    }

    function build() {
      const count = clamp(Math.round((w * h) / 12000), 40, 150);
      particles = Array.from({ length: count }, () => {
        const z = Math.random() * 0.7 + 0.3;
        return {
          x: Math.random() * w,
          y: Math.random() * h,
          vx: (Math.random() - 0.5) * 0.22 * z,
          vy: (Math.random() - 0.5) * 0.22 * z,
          r: (Math.random() * 1.5 + 0.5) * z,
          z: z,
          hue: Math.random() > 0.72 ? 'pink' : 'cyan'
        };
      });
    }

    function draw() {
      ctx.clearRect(0, 0, w, h);

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];

        // 鼠标斥力
        if (pointer.active) {
          const dx = p.x - pointer.x;
          const dy = p.y - pointer.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < 22000 && d2 > 1) {
            const f = (22000 - d2) / 22000;
            const dist = Math.sqrt(d2);
            p.vx += (dx / dist) * f * 0.9;
            p.vy += (dy / dist) * f * 0.9;
          }
        }

        p.vx *= 0.965;
        p.vy *= 0.965;
        p.x += p.vx;
        p.y += p.vy;

        // 边界回绕
        if (p.x < -20) p.x = w + 20;
        if (p.x > w + 20) p.x = -20;
        if (p.y < -20) p.y = h + 20;
        if (p.y > h + 20) p.y = -20;

        ctx.beginPath();
        ctx.fillStyle = p.hue === 'pink'
          ? 'rgba(255, 45, 149, 0.75)'
          : 'rgba(160, 230, 255, 0.8)';
        ctx.shadowBlur = 10 * p.z;
        ctx.shadowColor = p.hue === 'pink' ? 'rgba(255,45,149,0.6)' : 'rgba(34,230,255,0.55)';
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // 连线
      ctx.shadowBlur = 0;
      for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
          const a = particles[i];
          const b = particles[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < 16000) {
            const alpha = (1 - d2 / 16000) * 0.24;
            ctx.strokeStyle = 'rgba(120, 190, 255, ' + alpha + ')';
            ctx.lineWidth = 0.6;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
      }

      raf = requestAnimationFrame(draw);
    }

    let raf = 0;

    window.addEventListener('mousemove', (e) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = true;
    }, { passive: true });

    window.addEventListener('mouseout', () => { pointer.active = false; });

    window.addEventListener('resize', debounce(resize, 180));

    resize();
    if (!reduceMotion) draw();
    else {
      // 静态一帧
      ctx.clearRect(0, 0, w, h);
      particles.forEach((p) => {
        ctx.beginPath();
        ctx.fillStyle = 'rgba(160, 230, 255, 0.7)';
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      });
    }
  }

  function debounce(fn, wait) {
    let t = 0;
    return function () {
      clearTimeout(t);
      t = setTimeout(fn, wait);
    };
  }

  /* ===== 03 自定义光标 ===== */
  function initCursor() {
    if (!finePointer) return;
    const dot = $('#cursor');
    const ring = $('#cursorRing');
    if (!dot || !ring) return;

    let mx = window.innerWidth / 2;
    let my = window.innerHeight / 2;
    let rx = mx;
    let ry = my;

    window.addEventListener('mousemove', (e) => {
      mx = e.clientX;
      my = e.clientY;
      dot.style.transform = `translate3d(${mx}px, ${my}px, 0) translate(-50%, -50%)`;
    }, { passive: true });

    (function loop() {
      rx = lerp(rx, mx, 0.18);
      ry = lerp(ry, my, 0.18);
      ring.style.transform = `translate3d(${rx}px, ${ry}px, 0) translate(-50%, -50%)`;
      requestAnimationFrame(loop);
    })();

    const hoverables = 'a, button, input, .card, .panel, .stat';
    document.addEventListener('mouseover', (e) => {
      if (e.target.closest(hoverables)) document.body.classList.add('is-hover');
    });
    document.addEventListener('mouseout', (e) => {
      if (e.target.closest(hoverables)) document.body.classList.remove('is-hover');
    });
  }

  /* ===== 04 导航 ===== */
  function initNav() {
    const nav = $('#nav');
    const links = $('#navLinks');
    const burger = $('#burger');
    const navAnchors = $$('#navLinks a');

    const onScroll = () => {
      if (!nav) return;
      nav.classList.toggle('is-solid', window.scrollY > 30);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    if (burger && links) {
      burger.addEventListener('click', () => {
        const open = links.classList.toggle('is-open');
        burger.classList.toggle('is-open', open);
        document.body.style.overflow = open ? 'hidden' : '';
      });
      navAnchors.forEach((a) => a.addEventListener('click', () => {
        links.classList.remove('is-open');
        burger.classList.remove('is-open');
        document.body.style.overflow = '';
      }));
    }

    // 当前区块高亮
    const sections = ['capability', 'showcase', 'stats', 'contact']
      .map((id) => document.getElementById(id))
      .filter(Boolean);

    if ('IntersectionObserver' in window && sections.length) {
      const navObserver = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          navAnchors.forEach((a) => {
            a.classList.toggle('is-active', a.getAttribute('href') === '#' + entry.target.id);
          });
        });
      }, { rootMargin: '-45% 0px -50% 0px' });
      sections.forEach((s) => navObserver.observe(s));
    }
  }

  /* ===== 05 首屏打字机 + 视差 ===== */
  function initTyping() {
    const el = $('#typed');
    if (!el) return;
    const text = '我们不做「还行」的页面。只做让人停下滑动、忍不住多看两眼的那种。';
    if (reduceMotion) { el.textContent = text; return; }

    let i = 0;
    let forward = true;
    let timer = 0;

    function tick() {
      if (forward) {
        i++;
        el.textContent = text.slice(0, i);
        if (i >= text.length) {
          forward = false;
          timer = setTimeout(tick, 2600);
          return;
        }
        timer = setTimeout(tick, 78);
      } else {
        i -= 3;
        if (i <= 0) {
          i = 0;
          el.textContent = '';
          forward = true;
          timer = setTimeout(tick, 620);
          return;
        }
        el.textContent = text.slice(0, i);
        timer = setTimeout(tick, 22);
      }
    }
    tick();
    window.addEventListener('beforeunload', () => clearTimeout(timer));
  }

  function initHeroParallax() {
    if (!finePointer || reduceMotion) return;
    const hero = $('.hero');
    const title = $('.hero h1');
    const sub = $('.hero-sub');
    if (!hero || !title) return;

    hero.addEventListener('mousemove', (e) => {
      const r = hero.getBoundingClientRect();
      const nx = (e.clientX - r.left) / r.width - 0.5;
      const ny = (e.clientY - r.top) / r.height - 0.5;
      title.style.transform = `translate3d(${nx * -14}px, ${ny * -10}px, 0)`;
      if (sub) sub.style.transform = `translate3d(${nx * 10}px, ${ny * 8}px, 0)`;
    });

    hero.addEventListener('mouseleave', () => {
      title.style.transform = '';
      if (sub) sub.style.transform = '';
    });
  }

  /* ===== 06 滚动出现 ===== */
  function initReveal() {
    const items = $$('[data-reveal]');
    if (!items.length) return;

    if (!('IntersectionObserver' in window) || reduceMotion) {
      items.forEach((el) => el.classList.add('is-in'));
      return;
    }

    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const el = entry.target;
        const siblings = el.parentElement ? Array.from(el.parentElement.children).filter((c) => c.hasAttribute('data-reveal')) : [];
        const index = Math.max(0, siblings.indexOf(el));
        el.style.transitionDelay = Math.min(index * 90, 450) + 'ms';
        el.classList.add('is-in');
        io.unobserve(el);
      });
    }, { threshold: 0.14, rootMargin: '0px 0px -8% 0px' });

    items.forEach((el) => io.observe(el));
  }

  /* ===== 07 数字滚动 ===== */
  function initCounters() {
    const nums = $$('.stat-num');
    if (!nums.length) return;

    function run(el) {
      const target = parseFloat(el.dataset.target || '0');
      const suffix = el.dataset.suffix || '';
      const duration = 1600;
      const start = performance.now();

      function step(now) {
        const p = clamp((now - start) / duration, 0, 1);
        const eased = 1 - Math.pow(1 - p, 3);
        el.textContent = Math.round(target * eased) + suffix;
        if (p < 1) requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    }

    if (!('IntersectionObserver' in window) || reduceMotion) {
      nums.forEach((el) => { el.textContent = el.dataset.target + (el.dataset.suffix || ''); });
      return;
    }

    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        run(e.target);
        io.unobserve(e.target);
      });
    }, { threshold: 0.5 });

    nums.forEach((el) => io.observe(el));
  }

  /* ===== 08 卡片倾斜 + 光斑 ===== */
  function initTilt() {
    if (!finePointer || reduceMotion) return;
    const cards = $$('.tilt');

    cards.forEach((card) => {
      card.addEventListener('mousemove', (e) => {
        const r = card.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width;
        const py = (e.clientY - r.top) / r.height;
        const rx = (0.5 - py) * 10;
        const ry = (px - 0.5) * 12;
        card.style.transform = `perspective(900px) rotateX(${rx}deg) rotateY(${ry}deg) translateY(-6px)`;
        card.style.setProperty('--mx', px * 100 + '%');
        card.style.setProperty('--my', py * 100 + '%');
      });

      card.addEventListener('mouseleave', () => {
        card.style.transform = '';
      });
    });
  }

  /* ===== 09 磁吸按钮 ===== */
  function initMagnetic() {
    if (!finePointer || reduceMotion) return;
    const targets = $$('.magnetic');

    targets.forEach((el) => {
      el.addEventListener('mousemove', (e) => {
        const r = el.getBoundingClientRect();
        const x = e.clientX - r.left - r.width / 2;
        const y = e.clientY - r.top - r.height / 2;
        el.style.transform = `translate(${x * 0.22}px, ${y * 0.34}px)`;
      });
      el.addEventListener('mouseleave', () => {
        el.style.transform = '';
      });
    });
  }

  /* ===== 10 邮箱表单 ===== */
  function initForm() {
    const form = $('#subscribe');
    const input = $('#email');
    const toast = $('#toast');
    if (!form || !input || !toast) return;

    let hideTimer = 0;

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const value = input.value.trim();
      const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

      toast.classList.add('is-show');
      toast.style.color = valid ? '' : '#ff6aa8';
      toast.textContent = valid
        ? `收到！${value} 已登记，第一条预览会在 24 小时内发出。`
        : '这个邮箱看起来不太对，再检查一下？';

      if (valid) {
        input.value = '';
        input.blur();
      } else {
        input.focus();
      }

      clearTimeout(hideTimer);
      hideTimer = setTimeout(() => toast.classList.remove('is-show'), 4200);
    });
  }

  /* ===== 启动 ===== */
  document.addEventListener('DOMContentLoaded', () => {
    initStarfield();
    initCursor();
    initNav();
    initTyping();
    initHeroParallax();
    initReveal();
    initCounters();
    initTilt();
    initMagnetic();
    initForm();
  });
})();