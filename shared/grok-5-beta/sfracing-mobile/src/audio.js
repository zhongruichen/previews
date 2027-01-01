// Keeps Web Audio working on iOS whatever the drive module does: tracks every AudioContext,
// resumes them inside user gestures, and suspends them while paused, hidden or muted.

export function createAudio() {
  const ctxs = new Set();
  const A = { unlocked: false, muted: false, held: false, drive: null };
  const Native = window.AudioContext || window.webkitAudioContext;

  if (Native) {
    const Tracked = class extends Native {
      constructor(...a) {
        super(...a);
        ctxs.add(this);
        this.addEventListener('statechange', () => { if (this.state === 'closed') ctxs.delete(this); });
        if (A.unlocked) sync(this);
      }
    };
    try { window.AudioContext = Tracked; if (window.webkitAudioContext) window.webkitAudioContext = Tracked; } catch (e) { /* keep native */ }
  }

  // A drive that mutes itself keeps its context running; suspending would fight its own handling.
  const selfManaged = () => !!(A.drive && A.drive.setMuted);
  const quiet = () => document.hidden || (!selfManaged() && (A.muted || A.held));
  const safe = (f) => { try { const p = f(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* audio is optional */ } };
  function sync(c) {
    if (c.state === 'closed') return;
    if (quiet()) { if (c.state === 'running') safe(() => c.suspend()); }
    else if (A.unlocked && c.state !== 'running') safe(() => c.resume());
  }
  const all = () => ctxs.forEach(sync);
  const primed = new WeakSet();

  function unlock() {
    // 'playback' lets sound through the iPhone ring/silent switch (Safari 16.4+).
    try { if (navigator.audioSession && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback'; } catch (e) { /* unsupported */ }
    const first = !A.unlocked;
    A.unlocked = true;
    const d = A.drive;
    if (d && d.context && !ctxs.has(d.context)) ctxs.add(d.context);
    const stuck = !quiet() && [...ctxs].some((c) => c.state !== 'running' && c.state !== 'closed');
    if (d && d.unlock && (first || d !== A.done || stuck)) { A.done = d; safe(() => d.unlock()); if (d.context) ctxs.add(d.context); }
    for (const c of ctxs) {
      if (!primed.has(c)) {
        primed.add(c);
        safe(() => { const s = c.createBufferSource(); s.buffer = c.createBuffer(1, 1, 22050); s.connect(c.destination); s.start(0); });
      }
      sync(c);
    }
    if (first) applyMute();
  }
  // Capture phase: the touch controls stop propagation of their events.
  for (const ev of ['touchend', 'pointerup', 'click', 'keydown']) {
    window.addEventListener(ev, () => { if (A.unlocked) unlock(); }, { capture: true, passive: true });
  }

  function applyMute() {
    const d = A.drive;
    if (d) safe(() => {
      if (d.setMuted) d.setMuted(A.muted);
      else if (d.setEnabled) d.setEnabled(!A.muted);
      else if (d.mute) d.mute(A.muted);
      else if (d.setVolume) d.setVolume(A.muted ? 0 : 1);
    });
    all();
  }

  return {
    ctxs,
    attach(d) { A.drive = d || null; },
    unlock,
    get muted() { return A.muted; },
    setMuted(m) { A.muted = !!m; applyMute(); },
    hold(h) {
      if (A.held === h) return;
      A.held = h;
      const d = A.drive;
      if (d) safe(() => { if (d.setPaused) d.setPaused(h); else if (h && d.pause) d.pause(); else if (!h && d.resume) d.resume(); });
      all();
    },
    sync: all,
    get state() { return [...ctxs].map((c) => c.state).join(',') || 'none'; },
  };
}
