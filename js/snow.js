// Новорічний сніг на сцені з лампою (20.12–14.01). Один canvas на весь час роботи застосунку:
// після кожного перерендеру його просто переносимо в нову .stage, тож анімація не скидається.
// Сніжинки напівпрозорі й лежать під лампою та текстом, щоб не заважати читати.
export const isNY = (n = new Date()) => {
  if (/[?&]ny=1/.test(location.search)) return true;
  const m = n.getMonth() + 1, d = n.getDate();
  return (m === 12 && d >= 20) || (m === 1 && d <= 14);
};

let cv, ctx, flakes = [], raf = 0, w = 0, h = 0, dpr = 1, ro;
const reduce = matchMedia('(prefers-reduced-motion: reduce)');

function size() {
  const r = cv.parentElement?.getBoundingClientRect(); if (!r) return;
  dpr = Math.min(2, devicePixelRatio || 1); w = r.width; h = r.height;
  cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
  const n = Math.round(Math.min(70, w * h / 6000));
  while (flakes.length < n) flakes.push(flake(true));
  flakes.length = n;
}
function flake(anywhere) {
  return { x: Math.random() * w, y: anywhere ? Math.random() * h : -6, r: 0.8 + Math.random() * 1.8,
    v: 12 + Math.random() * 26, sway: Math.random() * 6.28, sw: 0.4 + Math.random() * 0.8, a: 0.12 + Math.random() * 0.28 };
}
let last = 0;
function frame(t) {
  raf = 0;
  if (!cv.isConnected || document.hidden) return;
  const dt = Math.min(0.05, (t - (last || t)) / 1000); last = t;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h); ctx.fillStyle = '#fff';
  for (const f of flakes) {
    f.y += f.v * dt; f.sway += f.sw * dt; f.x += Math.sin(f.sway) * 8 * dt;
    if (f.y > h + 6) Object.assign(f, flake(false), { x: Math.random() * w });
    ctx.globalAlpha = f.a; ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.283); ctx.fill();
  }
  raf = requestAnimationFrame(frame);
}
function start() { if (!raf && cv?.isConnected && !document.hidden) { last = 0; raf = requestAnimationFrame(frame); } }

export function mountSnow() {
  const stage = document.querySelector('.stage');
  if (!stage || !isNY() || reduce.matches) return;
  if (!cv) {
    cv = document.createElement('canvas'); cv.className = 'snow'; cv.setAttribute('aria-hidden', 'true');
    ctx = cv.getContext('2d');
    ro = new ResizeObserver(size);
    document.addEventListener('visibilitychange', start);
  }
  if (cv.parentElement !== stage) { stage.prepend(cv); ro.disconnect(); ro.observe(stage); size(); }
  start();
}
