/* FELIPE SANTOS — interação e navegação */

// ── THEME ──
const html     = document.documentElement;
const themeBtn = document.getElementById('themeToggle');
let saved = html.dataset.theme || 'light';
try { saved = localStorage.getItem('fs-theme') || saved; } catch (error) { /* preferência opcional */ }
html.setAttribute('data-theme', saved);
themeBtn?.addEventListener('click', () => {
  const next = html.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
  html.setAttribute('data-theme', next);
  try { localStorage.setItem('fs-theme', next); } catch (error) { /* preferência opcional */ }
});

// ── NAV ATIVA ──
const currentPage = document.body.dataset.page;
document.querySelectorAll('.nav-link[data-page]').forEach(l => l.classList.toggle('active', l.dataset.page === currentPage));
document.querySelectorAll('.mobile-nav-link[data-page]').forEach(l => l.classList.toggle('active', l.dataset.page === currentPage));

// ── TOPNAV SCROLL ──
const topnav = document.querySelector('.topnav');
window.addEventListener('scroll', () => {
  topnav?.classList.toggle('scrolled', window.scrollY > 20);
}, { passive: true });

// ── BACK TO TOP ──
const topBtn = document.getElementById('topBtn');
window.addEventListener('scroll', () => topBtn?.classList.toggle('show', window.scrollY > 400), { passive: true });
topBtn?.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));

// ── REVEAL ──
document.querySelectorAll('.simple-process article, .proof-item, .evidence-card, main:not(.fs-tools) .fs-tool-card').forEach((el, i) => {
  el.classList.add('fade-up');
  el.style.transitionDelay = (i % 4) * 0.07 + 's';
  el.addEventListener('transitionend', () => { el.style.transitionDelay = ''; }, { once: true });
});
if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry, i) => {
      if (entry.isIntersecting) {
        setTimeout(() => entry.target.classList.add('visible'), i * 80);
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.1, rootMargin: '0px 0px -40px 0px' });
  document.querySelectorAll('.fade-up').forEach(el => observer.observe(el));
} else {
  document.querySelectorAll('.fade-up').forEach(el => el.classList.add('visible'));
}

// ── NÚMEROS ──
const numbers = document.querySelectorAll('.evidence-numbers strong');
if (numbers.length && 'IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const counter = new IntersectionObserver((entries) => {
    entries.forEach(({ isIntersecting, target }) => {
      if (!isIntersecting) return;
      counter.unobserve(target);
      const end = parseInt(target.textContent, 10);
      const suffix = target.textContent.replace(/^\d+/, '');
      const start = performance.now();
      const step = (now) => {
        const progress = Math.min(1, (now - start) / 1200);
        target.textContent = Math.round(end * (1 - Math.pow(1 - progress, 3))) + suffix;
        if (progress < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }, { threshold: 0.6 });
  numbers.forEach((el) => counter.observe(el));
}

// ── MENU MOBILE ──
const hamburger        = document.getElementById('hamburger');
const mobileNav        = document.getElementById('mobileNav');
const mobileNavOverlay = document.getElementById('mobileNavOverlay');
const closeMobileNav   = document.getElementById('closeMobileNav');

// Garante que o estado começa limpo em cada carregamento de página
html.classList.remove('menu-open');

function openMenu() {
  hamburger?.classList.add('active');
  mobileNav?.classList.add('active');
  mobileNavOverlay?.classList.add('active');
  html.classList.add('menu-open');
  hamburger?.setAttribute('aria-expanded', 'true');
}
function closeMenu() {
  hamburger?.classList.remove('active');
  mobileNav?.classList.remove('active');
  mobileNavOverlay?.classList.remove('active');
  html.classList.remove('menu-open');
  hamburger?.setAttribute('aria-expanded', 'false');
}

hamburger?.addEventListener('click', openMenu);
closeMobileNav?.addEventListener('click', closeMenu);
mobileNavOverlay?.addEventListener('click', closeMenu);
document.querySelectorAll('.mobile-nav-link').forEach(l => l.addEventListener('click', closeMenu));

// Fecha com Escape
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeMenu(); });
