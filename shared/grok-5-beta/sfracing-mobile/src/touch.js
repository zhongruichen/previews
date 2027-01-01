// Fallback touch controls with the __sfTouch interface, used only when parts/touch is missing.

export function createTouch() {
  const st = document.createElement('style');
  st.textContent = `#lt{position:fixed;inset:0;z-index:60;pointer-events:none;display:none;font:700 12px system-ui,sans-serif;color:#fff;touch-action:none;-webkit-user-select:none;user-select:none}
#lt.on{display:block}#lt *{touch-action:none;box-sizing:border-box}
#lt .z{position:absolute;left:0;bottom:0;width:42%;height:62%;pointer-events:auto}
#lt .t{position:absolute;left:max(20px,env(safe-area-inset-left));bottom:40px;width:200px;height:60px;border-radius:30px;border:2px solid #fff8;background:#0e101455}
#lt .t i{position:absolute;left:50%;top:50%;width:50px;height:50px;margin:-25px;border-radius:50%;background:#fffc}
#lt .b{position:absolute;pointer-events:auto;display:flex;align-items:center;justify-content:center;border:2px solid #fff9;border-radius:16px;background:#0e101466}
#lt .b.d{background:#e8432ecc}
#lt [data-c=throttle]{right:max(16px,env(safe-area-inset-right));bottom:18px;width:84px;height:150px}
#lt [data-c=brake]{right:calc(max(16px,env(safe-area-inset-right)) + 98px);bottom:18px;width:92px;height:88px}
#lt [data-c=handbrake]{right:calc(max(16px,env(safe-area-inset-right)) + 98px);bottom:118px;width:92px;height:50px}
#lt .bar{position:absolute;top:max(10px,env(safe-area-inset-top));right:max(16px,env(safe-area-inset-right));display:flex;gap:8px}
#lt .bar .b{position:relative;height:44px;padding:0 12px;border-radius:22px}`;
  document.head.appendChild(st);
  const root = document.createElement('div'); root.id = 'lt';
  root.innerHTML = `<div class="z"><div class="t"><i></i></div></div>
<div class="b" data-c="throttle">GAS</div><div class="b" data-c="brake">BRAKE</div><div class="b" data-c="handbrake">E-BRAKE</div>
<div class="bar"><div class="b" data-a="reset">RESET</div><div class="b" data-a="camera">CAM</div><div class="b" data-a="pause">II</div></div>`;
  const input = { throttle: 0, brake: 0, steer: 0, handbrake: 0 };
  const subs = {}, P = new Map(), knob = root.querySelector('i');
  const apply = () => {
    input.throttle = input.brake = input.steer = input.handbrake = 0;
    for (const p of P.values()) input[p.c] = p.c === 'steer' ? p.v : 1;
    knob.style.transform = `translateX(${input.steer * 70}px)`;
    root.querySelectorAll('[data-c]').forEach((e) => e.classList.toggle('d', !!input[e.dataset.c]));
  };
  const release = () => { P.clear(); apply(); };
  root.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const t = e.target;
    if (t.dataset.a) { (subs[t.dataset.a] || []).forEach((f) => f()); return; }
    const c = t.dataset.c || (t.closest('.z') && 'steer');
    if (!c) return;
    try { t.setPointerCapture(e.pointerId); } catch (err) { /* synthetic */ }
    P.set(e.pointerId, { c, x: e.clientX, v: 0 }); apply();
  });
  root.addEventListener('pointermove', (e) => {
    const p = P.get(e.pointerId); if (!p || p.c !== 'steer') return;
    p.v = Math.max(-1, Math.min(1, (e.clientX - p.x) / 70)); apply();
  });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) root.addEventListener(n, (e) => { P.delete(e.pointerId); apply(); });
  const api = {
    input, visible: false, release,
    on(e, f) { (subs[e] = subs[e] || []).push(f); return () => {}; },
    mount(el) { (el || document.body).appendChild(root); return api; },
    show(on) { api.visible = !!on; root.classList.toggle('on', api.visible); release(); return api; },
  };
  window.__sfTouch = api;
  return api;
}
