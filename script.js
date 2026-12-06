/* ==========================================================================
   Obsidian Launcher 下载页 — 交互脚本
   01 工具 · 02 背景粒子 · 03 聚光灯/进度条 · 04 导航
   05 滚动出现 · 06 卡片倾斜 · 07 磁吸按钮 · 08 复制密码
   ========================================================================== */

(function () {
  'use strict';

  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => Array.from(c.querySelectorAll(s));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  /* ===== 02 背景粒子 ===== */
  function initDust() {
    const canvas = $('#dust');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let w, h, dust = [];
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };

    function build() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const count = clamp(Math.round((w * h) / 16000), 36, 120);
      dust = Array.from({ length: count }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        r: Math.random() * 1.7 + 0.4,
        vy: -(Math.random() * 0.16 + 0.04),
        vx: (Math.random() - 0.5) * 0.08,
        a: Math.random() * 0.5 + 0.15
      }));
    }

    function draw() {
      ctx.clearRect(0, 0, w, h);
      pointer.x += (pointer.tx - pointer.x) * 0.06;
      pointer.y += (pointer.ty - pointer.y) * 0.06;

      dust.forEach((p, i) => {
        p.x += p.vx;
        p.y += p.vy;
        if (p.y < -12) { p.y = h + 12; p.x = Math.random() * w; }
        if (p.x < -12) p.x = w + 12;
        if (p.x > w + 12) p.x = -12;

        const depth = 0.18 + p.r * 0.14;
        const x = p.x + pointer.x * depth;
        const y = p.y + pointer.y * depth;

        const grad = ctx.createRadialGradient(x, y, 0, x, y, p.r * 5);
        grad.addColorStop(0, 'rgba(200, 180, 255, ' + p.a + ')');
        grad.addColorStop(1, 'rgba(200, 180, 255, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x, y, p.r * 5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = i % 6 === 0 ? 'rgba(94, 240, 168, 0.9)' : 'rgba(226, 220, 255, 0.9)';
        ctx.beginPath();
        ctx.arc(x, y, p.r * 0.7, 0, Math.PI * 2);
        ctx.fill();
      });

      requestAnimationFrame(draw);
    }

    window.addEventListener('mousemove', (e) => {
      pointer.tx = (e.clientX / window.innerWidth - 0.5) * -70;
      pointer.ty = (e.clientY / window.innerHeight - 0.5) * -70;
    }, { passive: true });

    window.addEventListener('resize', () => {
      clearTimeout(build._t);
      build._t = setTimeout(build, 180);
    });

    build();
    if (!reduceMotion) draw();
  }

  /* ===== 03 聚光灯 / 进度条 ===== */
  function initSpotlight() {
    const light = $('#spotlight');
    const bar = $('#progress');

    if (light && finePointer) {
      let lx = -999, ly = -999, cx = -999, cy = -999;
      window.addEventListener('mousemove', (e) => { lx = e.clientX; ly = e.clientY; }, { passive: true });
      (function loop() {
        cx += (lx - cx) * 0.12;
        cy += (ly - cy) * 0.12;
        light.style.transform = `translate3d(${cx}px, ${cy}px, 0)`;
        requestAnimationFrame(loop);
      })();
    }

    if (bar) {
      const update = () => {
        const max = document.documentElement.scrollHeight - window.innerHeight;
        bar.style.width = (max > 0 ? (window.scrollY / max) * 100 : 0) + '%';
      };
      window.addEventListener('scroll', update, { passive: true });
      window.addEventListener('resize', update);
      update();
    }
  }

  /* ===== 04 导航 ===== */
  function initNav() {
    const nav = $('#nav');
    const links = $('#navLinks');
    const burger = $('#burger');

    const onScroll = () => nav && nav.classList.toggle('is-solid', window.scrollY > 24);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    if (burger && links) {
      burger.addEventListener('click', () => {
        const open = links.classList.toggle('is-open');
        burger.classList.toggle('is-open', open);
        document.body.style.overflow = open ? 'hidden' : '';
      });
      $$('a', links).forEach((a) => a.addEventListener('click', () => {
        links.classList.remove('is-open');
        burger.classList.remove('is-open');
        document.body.style.overflow = '';
      }));
    }
  }

  /* ===== 05 滚动出现 ===== */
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
        const sibs = el.parentElement
          ? Array.from(el.parentElement.children).filter((c) => c.hasAttribute('data-reveal'))
          : [];
        el.style.transitionDelay = Math.min(Math.max(sibs.indexOf(el), 0) * 80, 400) + 'ms';
        el.classList.add('is-in');
        io.unobserve(el);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });

    items.forEach((el) => io.observe(el));
  }

  /* ===== 06 卡片倾斜 ===== */
  function initTilt() {
    if (!finePointer || reduceMotion) return;
    $$('.tilt').forEach((card) => {
      card.addEventListener('mousemove', (e) => {
        const r = card.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width;
        const py = (e.clientY - r.top) / r.height;
        card.style.transform =
          `perspective(900px) rotateX(${(0.5 - py) * 8}deg) rotateY(${(px - 0.5) * 9}deg) translateY(-5px)`;
        card.style.setProperty('--mx', px * 100 + '%');
        card.style.setProperty('--my', py * 100 + '%');
      });
      card.addEventListener('mouseleave', () => { card.style.transform = ''; });
    });
  }

  /* ===== 07 磁吸按钮 ===== */
  function initMagnetic() {
    if (!finePointer || reduceMotion) return;
    $$('.magnetic').forEach((el) => {
      el.addEventListener('mousemove', (e) => {
        const r = el.getBoundingClientRect();
        const x = e.clientX - r.left - r.width / 2;
        const y = e.clientY - r.top - r.height / 2;
        el.style.transform = `translate(${x * 0.14}px, ${y * 0.26}px)`;
      });
      el.addEventListener('mouseleave', () => { el.style.transform = ''; });
    });
  }

  /* ===== 08 复制密码 ===== */
  function initCopy() {
    const toast = $('#toast');
    let timer = 0;

    function showToast(msg) {
      if (!toast) return;
      toast.textContent = msg;
      toast.classList.add('is-show');
      clearTimeout(timer);
      timer = setTimeout(() => toast.classList.remove('is-show'), 2400);
    }

    function fallbackCopy(text) {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
      document.body.removeChild(ta);
      return ok;
    }

    function copy(text, btn) {
      const done = (ok) => {
        if (btn) {
          const old = btn.textContent;
          btn.textContent = ok ? '已复制' : '请手动复制';
          btn.classList.toggle('is-done', ok);
          setTimeout(() => {
            btn.textContent = old;
            btn.classList.remove('is-done');
          }, 1600);
        }
        showToast(ok ? '提取密码 obsi 已复制，去下载页粘贴即可。' : '复制失败，请手动选中密码复制：obsi');
      };

      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(text).then(() => done(true)).catch(() => done(fallbackCopy(text)));
      } else {
        done(fallbackCopy(text));
      }
    }

    const pwdBtn = $('#copyPwd');
    if (pwdBtn) {
      pwdBtn.addEventListener('click', () => {
        const code = $('#pwdCode');
        copy(code ? code.textContent.trim() : 'obsi', $('#pwdCopy'));
      });
    }

    $$('[data-copy]').forEach((btn) => {
      btn.addEventListener('click', () => copy(btn.dataset.copy, btn));
    });
  }

  /* ===== 启动 ===== */
  document.addEventListener('DOMContentLoaded', () => {
    initDust();
    initSpotlight();
    initNav();
    initReveal();
    initTilt();
    initMagnetic();
    initCopy();
  });
})();