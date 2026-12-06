/* ==========================================================================
   Obsidian Launcher 下载页 — 交互脚本
   00 配置 · 01 工具 · 02 进站验证（Turnstile）
   03 背景粒子 · 04 聚光灯/进度条 · 05 导航
   06 滚动出现 · 07 卡片倾斜 · 08 磁吸按钮 · 09 复制密码
   ========================================================================== */

/* ===== 00 配置 ===== */
const CONFIG = {
  // 在 Cloudflare 控制台 → Turnstile → 添加站点 里拿到的 Site Key
  // 留空或保持 YOUR_SITE_KEY 时，页面会进入演示模式（按钮点一下就进）。
  turnstileSiteKey: 'YOUR_SITE_KEY',

  // 可选：服务端校验地址（Cloudflare Worker），例如 'https://xxx.workers.dev/verify'
  // 填了以后，浏览器端拿到 token 还要 Worker 用 secret 校验通过才放行，安全性更高。
  verifyEndpoint: '',

  // 验证通过后，多少小时内不再重复验证
  sessionHours: 8
};

(function () {
  'use strict';

  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => Array.from(c.querySelectorAll(s));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  /* ===== 02 进站验证 ===== */
  function initGate() {
    const gate = $('#gate');
    if (!gate) return;

    const box = $('#turnstileBox');
    const statusEl = $('#gateStatus');
    const noteEl = $('#gateNote');
    const STORE_KEY = 'obsidian_gate_pass';
    const HOURS = Number(CONFIG.sessionHours) || 8;
    const keyMissing = !CONFIG.turnstileSiteKey || CONFIG.turnstileSiteKey.indexOf('YOUR_SITE_KEY') === 0;

    function setStatus(text, type) {
      if (!statusEl) return;
      statusEl.textContent = text;
      statusEl.className = 'gate-status' + (type ? ' is-' + type : '');
    }

    function verifiedRecently() {
      try {
        const t = parseInt(sessionStorage.getItem(STORE_KEY) || '0', 10);
        return !!t && Date.now() - t < HOURS * 3600 * 1000;
      } catch (err) {
        return false;
      }
    }

    function unlock(instant) {
      if (instant) gate.classList.add('no-anim');
      gate.classList.add('is-hidden');
      document.body.classList.remove('is-locked');
      gate.setAttribute('aria-hidden', 'true');
      try { sessionStorage.setItem(STORE_KEY, String(Date.now())); } catch (err) {}
      if (!instant) setStatus('已验证 ', 'ok');
    }

    // 本会话已通过，直接放行，不闪一下
    if (verifiedRecently()) {
      unlock(true);
      return;
    }

    document.body.classList.add('is-locked');

    function onFail(msg) {
      setStatus(msg || '验证出错，请刷新页面重试', 'err');
    }

    // 浏览器端通过后的回调
    async function pass(token) {
      setStatus('验证通过，正在进入…', 'ok');

      if (CONFIG.verifyEndpoint) {
        try {
          const res = await fetch(CONFIG.verifyEndpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token: token })
          });
          const data = await res.json().catch(() => ({}));
          if (!data || !data.ok) {
            onFail('服务端校验未通过，请再试一次');
            if (window.turnstile) window.turnstile.reset();
            return;
          }
        } catch (err) {
          onFail('连不上校验服务，请稍后重试');
          return;
        }
      }

      setTimeout(() => unlock(false), 400);
    }

    // 演示模式：还没填 Site Key
    if (keyMissing) {
      const demo = document.createElement('button');
      demo.type = 'button';
      demo.className = 'gate-demo';
      demo.innerHTML = '<span class="gate-check"></span><span>我是真人，点击进入</span>';
      demo.addEventListener('click', () => {
        if (demo.classList.contains('is-checking')) return;
        demo.classList.add('is-checking');
        setStatus('验证中…', '');
        setTimeout(() => unlock(false), 620);
      });
      if (box) box.appendChild(demo);
      setStatus('演示模式：尚未配置 Site Key', 'warn');
      if (noteEl) noteEl.textContent = '在 script.js 顶部填入 Turnstile Site Key 后，这里会自动换成正式验证组件。';
      return;
    }

    // 正式模式：动态加载 Turnstile，显式渲染
    window.obsidianTurnstileReady = function () {
      if (!window.turnstile || !box) {
        onFail('验证组件未就绪，请刷新页面');
        return;
      }
      try {
        window.turnstile.render(box, {
          sitekey: CONFIG.turnstileSiteKey,
          theme: 'dark',
          language: 'zh-cn',
          size: 'flexible',
          callback: function (token) { pass(token); },
          'error-callback': function () { onFail('验证组件出错，请刷新页面重试'); },
          'expired-callback': function () { setStatus('验证已过期，请重新验证', 'warn'); },
          'timeout-callback': function () { setStatus('验证超时，请重新点击', 'warn'); }
        });
        setStatus('请完成上方验证');
      } catch (err) {
        onFail('验证组件初始化失败，请刷新页面');
      }
    };

    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=obsidianTurnstileReady';
    script.async = true;
    script.defer = true;
    script.onerror = function () {
      onFail('验证组件加载失败，检查网络或广告拦截插件');
    };
    document.head.appendChild(script);
  }

  /* ===== 03 背景粒子 ===== */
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

  /* ===== 04 聚光灯 / 进度条 ===== */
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

  /* ===== 05 导航 ===== */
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

  /* ===== 07 卡片倾斜 ===== */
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

  /* ===== 08 磁吸按钮 ===== */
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

  /* ===== 09 复制密码 ===== */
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
    initGate();
    initDust();
    initSpotlight();
    initNav();
    initReveal();
    initTilt();
    initMagnetic();
    initCopy();
  });
})();