// SF Racing lite: car, physics, chase camera, audio. Built from src/. heading = degrees clockwise from north.

// ../../cursor/stores/bc-ff240138-8372-4223-9327-6912235e230d/internal/sf-racing-vercel/mobile/lite/drive/src/cars.js
var CARS = {
  roadster26: {
    id: "roadster26",
    name: "Tesla Roadster",
    mass: 1770,
    yawInertia: 2600,
    cgHeight: 0.43,
    front: 0.43,
    length: 4.45,
    width: 1.99,
    height: 1.2,
    wheelbase: 2.825,
    wheels: [[-0.825, 0.3425, -1.4125], [0.825, 0.3425, -1.4125], [-0.82, 0.3672, 1.4125], [0.82, 0.3672, 1.4125]],
    torque: 1400,
    power: 1e6,
    ratio: 8.4,
    eff: 0.975,
    falloffRpm: 15e3,
    falloffExp: 0.6,
    maxRpm: 23e3,
    topSpeed: 88,
    reverseSpeed: 10,
    // spec 102.8 m/s; trimmed for phone streaming
    cdA: 0.546,
    clA: 1.2,
    crr: 0.012,
    regen: 1.9,
    pedalExp: 1.3,
    launch: 13.5,
    // m/s^2 traction limit (spec 0-100 in 1.77 s is ~15.7)
    brake: 14.5,
    // spec with fans is ~21
    gripF: 1.38,
    gripR: 1.48,
    // tyres 1.24/1.33 plus a share of fan suction
    maxSteer: 0.5411,
    understeer: 5e-4,
    rideHz: 2.3,
    rollGrad: 0.0131 * 1.9,
    pitchGrad: 0.022,
    travel: 0.075,
    paint: { color: 15001320, metal: 0.1, rough: 0.4, coat: 1, coatRough: 0.06 },
    glass: { color: 7031340, metal: 0.7, rough: 0.12, opacity: 1 },
    lamp: [0.3, 2.5, 0.08, 3],
    // tail, tail braking, brake, brake on
    wing: { pivot: [0, 0.821, 1.8048], lift: [0, 0.1208, 0.236], deg: -16, seconds: 0.6 },
    hood: [0, 1.02, -1.25],
    motorGain: 1
  },
  models: {
    id: "models",
    name: "Tesla Model S Plaid",
    mass: 2269,
    yawInertia: 4021,
    cgHeight: 0.457,
    front: 0.48,
    length: 5.05,
    width: 1.99,
    height: 1.43,
    wheelbase: 2.96,
    wheels: [[-0.845, 0.3595, -1.48], [0.845, 0.3595, -1.48], [-0.845, 0.3552, 1.48], [0.845, 0.3552, 1.48]],
    torque: 1377,
    power: 75e4,
    ratio: 7.56,
    eff: 0.98,
    falloffRpm: 11700,
    falloffExp: 0.73,
    maxRpm: 2e4,
    topSpeed: 80,
    reverseSpeed: 10,
    cdA: 0.538,
    clA: 0.2,
    crr: 0.0103,
    regen: 1.9,
    pedalExp: 1.3,
    launch: 11.5,
    // spec 0-100 in 2.45 s
    brake: 12,
    // spec ~11
    gripF: 1.2,
    gripR: 1.3,
    maxSteer: 0.5928,
    understeer: 12e-4,
    steerRate: 0.85,
    rideHz: 1.6,
    rollGrad: 0.0314 * 1.3,
    pitchGrad: 0.032,
    travel: 0.1,
    paint: { color: 7998488, metal: 0.55, rough: 0.36, coat: 1, coatRough: 0.05 },
    glass: { color: 790548, metal: 0.6, rough: 0.05, opacity: 0.88 },
    hood: [0, 1.36, -0.6],
    motorGain: 1.5
  }
};

// ../../cursor/stores/bc-ff240138-8372-4223-9327-6912235e230d/internal/sf-racing-vercel/mobile/lite/drive/src/physics.js
var G = 9.81;
var STEP = 1 / 120;
var DEG = Math.PI / 180;
var clamp = (x, a, b) => x < a ? a : x > b ? b : x;
var smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
var damp = (x, t, k, dt) => x + (t - x) * (1 - Math.exp(-k * dt));
var approach = (x, t, d) => x < t ? Math.min(t, x + d) : Math.max(t, x - d);
var wrap = (a) => {
  a = (a + Math.PI) % (2 * Math.PI);
  return (a < 0 ? a + 2 * Math.PI : a) - Math.PI;
};
var num = (v) => {
  v = +v;
  return Number.isFinite(v) ? v : 0;
};
function tyre(a, peak, fall) {
  const s = Math.abs(a) / peak;
  const f = s < 1 ? s * (2 - s) : 1 - fall * smooth(1, 4, s);
  return a < 0 ? -f : f;
}
function createVehicle(car, world, onEvent = () => {
}) {
  const v = {
    car,
    x: 0,
    y: 0,
    z: 0,
    h: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    r: 0,
    pitch: 0,
    roll: 0,
    pv: 0,
    rv: 0,
    // pitch + nose up, roll + right side up
    speed: 0,
    lat: 0,
    slip: 0,
    steer: 0,
    steerIn: 0,
    thr: 0,
    brk: 0,
    hb: 0,
    gear: 1,
    load: 0,
    regen: 0,
    rpm: 0,
    accL: 0,
    accT: 0,
    accV: 0,
    grounded: true,
    air: 0,
    skid: 0,
    drift: 0,
    scrape: 0,
    contact: 0,
    waiting: false,
    wheelY: [0, 0, 0, 0],
    spin: [0, 0, 0, 0],
    groundY: 0,
    body: { y: 0, vy: 0, p: 0, vp: 0, r: 0, vr: 0 }
  };
  let C, a, b, half, wb, rad, circR, circO;
  let shiftT = 0, driftHold = 0, driftDir = 0, knock = 0, lastHit = 9, gPrev = 0, gVel = 0;
  let wetT = 0, stuckT = 0, flipT = 0, stuckX = 0, stuckZ = 0, crumbT = 0, recoveries = 0, sinceRecover = 99, home = null;
  const crumbs = [];
  const sea = Number.isFinite(world.waterLevel) ? world.waterLevel : -Infinity;
  const gy = [0, 0, 0, 0], gok = [true, true, true, true];
  function setCar(c) {
    C = v.car = c;
    wb = c.wheelbase;
    a = wb * (1 - c.front);
    b = wb * c.front;
    half = Math.abs(c.wheels[0][0]);
    rad = c.wheels[2][1];
    circR = c.width * 0.5;
    circO = c.length / 2 - circR;
  }
  setCar(car);
  const ground = (x, z, hint) => {
    const g = world.groundAt(x, z, hint);
    return g && Number.isFinite(g.y) ? g : null;
  };
  const wall = (x, y, z, r) => {
    if (!world.collide) return null;
    const c = world.collide(x, y, z, r);
    return c && c.hit !== false && Number.isFinite(c.x) && Number.isFinite(c.z) ? c : null;
  };
  function probe(x, z, h, hint) {
    const fx = Math.sin(h), fz = -Math.cos(h), rx = -fz, rz = fx;
    let n = 0;
    for (let i = 0; i < 4; i++) {
      const w = C.wheels[i], f = -w[2];
      const g = ground(x + rx * w[0] + fx * f, z + rz * w[0] + fz * f, hint + f * Math.tan(v.pitch) + w[0] * Math.tan(v.roll));
      gok[i] = !!g;
      if (g) {
        gy[i] = g.y;
        n++;
      }
    }
    return n;
  }
  function place(x, z, h, y) {
    v.x = x;
    v.z = z;
    v.h = wrap(h);
    v.vx = v.vy = v.vz = v.r = 0;
    v.pitch = v.roll = v.pv = v.rv = 0;
    v.speed = v.lat = v.slip = v.steer = v.steerIn = v.thr = v.brk = v.hb = 0;
    v.load = v.regen = v.rpm = v.accL = v.accT = v.accV = v.skid = v.drift = v.scrape = v.contact = v.air = 0;
    v.gear = 1;
    v.grounded = true;
    driftHold = 0;
    knock = 0;
    shiftT = 0;
    gVel = 0;
    stuckT = flipT = wetT = 0;
    stuckX = x;
    stuckZ = z;
    Object.assign(v.body, { y: 0, vy: 0, p: 0, vp: 0, r: 0, vr: 0 });
    v.wheelY.fill(0);
    const g = ground(x, z, y);
    v.waiting = !g;
    v.y = g ? g.y : y;
    if (g) {
      for (let k = 0; k < 2; k++) {
        probe(x, z, v.h, v.y);
        for (let i = 0; i < 4; i++) if (!gok[i] || Math.abs(gy[i] - v.y) > 1.5) gy[i] = v.y;
        v.pitch = Math.atan((gy[0] + gy[1] - (gy[2] + gy[3])) / 2 / wb);
        v.roll = Math.atan((gy[1] + gy[3] - (gy[0] + gy[2])) / 2 / (2 * half));
      }
      v.y = (gy[0] + gy[1] + gy[2] + gy[3]) / 4;
    }
    v.groundY = gPrev = v.y;
  }
  function clear(x, z, h, y) {
    const g = ground(x, z, y);
    if (!g || g.ny < 0.9 || Math.abs(g.y - y) > 3 || g.y < sea + 0.3) return false;
    const fx = Math.sin(h), fz = -Math.cos(h);
    for (const o of [-circO, 0, circO, circO + 2.5]) if (wall(x + fx * o, g.y, z + fz * o, circR + 0.15)) return false;
    return true;
  }
  function recover(why) {
    if (why === "manual" && v.grounded && !v.waiting && clear(v.x, v.z, v.h, v.y)) {
      place(v.x, v.z, v.h, v.y);
      onEvent("reset", { why });
      return;
    }
    recoveries = sinceRecover < 12 ? recoveries + 1 : 0;
    sinceRecover = 0;
    const want = 6 + recoveries * 12;
    let pick = null;
    for (let i = crumbs.length - 1; i >= 0; i--) {
      const c = crumbs[i];
      if (Math.hypot(c.x - v.x, c.z - v.z) < want && i > 0) continue;
      if (clear(c.x, c.z, c.h, c.y)) {
        pick = c;
        crumbs.length = i + 1;
        break;
      }
    }
    if (!pick) {
      outer: for (let d = 0; d <= 24; d += 4) for (let k = 0; k < (d ? 12 : 1); k++) {
        const ang = k / 12 * 2 * Math.PI, x = v.x + Math.sin(ang) * d, z = v.z - Math.cos(ang) * d;
        for (let t = 0; t < 8; t++) {
          const h = v.h + (t % 2 ? 1 : -1) * Math.ceil(t / 2) * (Math.PI / 4);
          const g = ground(x, z, v.y + 2);
          if (g && clear(x, z, h, g.y)) {
            pick = { x, z, h, y: g.y };
            break outer;
          }
        }
      }
    }
    if (!pick) pick = crumbs[crumbs.length - 1] || home || { x: v.x, z: v.z, h: v.h, y: v.y };
    place(pick.x, pick.z, pick.h, pick.y);
    onEvent("reset", { why });
  }
  function driveForce(sp) {
    const w = Math.max(Math.abs(sp), 0.5) / rad * C.ratio, rpm = w * 30 / Math.PI;
    let P = C.power;
    if (rpm > C.falloffRpm) P *= Math.pow(C.falloffRpm / rpm, C.falloffExp);
    return Math.min(C.torque, P / w) * C.ratio * C.eff / rad;
  }
  function impact(nx, nz, ox, oz, dt) {
    const cvx = v.vx - v.r * oz, cvz = v.vz + v.r * ox;
    const vn = cvx * nx + cvz * nz;
    v.contact = 0.25;
    v.hitNx = nx;
    v.hitX = v.x + ox - nx * circR;
    v.hitZ = v.z + oz - nz * circR;
    const sp = Math.hypot(v.vx, v.vz);
    if (vn < 0) {
      const into2 = -vn;
      const bn = v.vx * nx + v.vz * nz;
      let tx = v.vx - bn * nx, tz = v.vz - bn * nz;
      const tl = Math.hypot(tx, tz);
      if (bn < 0) {
        const hit = -bn, frac = sp > 0.1 ? hit / sp : 1;
        const e = hit > 4 ? 0.12 : 0;
        const carry = 0.45 * hit * (1 - smooth(0.55, 0.9, frac));
        const drag = Math.min(tl, 0.12 * hit);
        const nt = Math.max(0, tl - drag) + (tl > 0.5 ? carry : 0);
        const k = tl > 1e-4 ? nt / tl : 0;
        v.vx = tx * k + nx * hit * e;
        v.vz = tz * k + nz * hit * e;
        if (hit > 1.2 && lastHit > 0.25) {
          lastHit = 0;
          knock = 0.6;
          v.body.vp -= 0.05 * Math.min(hit, 15);
          v.body.vy -= 0.03 * Math.min(hit, 15);
          onEvent("hit", { dv: hit, nx, nz, x: v.hitX, z: v.hitZ });
        }
      }
      const arm = ox * nz - oz * nx;
      v.r += clamp(arm * into2 * 0.25, -1.5, 1.5) * (into2 > 2 ? 0.5 : 0.15);
      v.r = clamp(v.r, -3, 3);
    }
    const dir = v.speed < -0.5 ? -1 : 1;
    const fx = Math.sin(v.h) * dir, fz = -Math.cos(v.h) * dir;
    const into = -(fx * nx + fz * nz);
    if (into > 0.02 && into < 0.93 && (sp > 1.5 || v.thr > 0.2 || v.brk > 0.2)) {
      let tx = -nz, tz = nx;
      if (tx * fx + tz * fz < 0) {
        tx = -tx;
        tz = -tz;
      }
      const cross = fx * tz - fz * tx;
      const rate = (1.2 + 2.2 * smooth(2, 20, sp)) * (1 - 0.5 * smooth(0.7, 0.93, into));
      const turn = Math.min(Math.asin(clamp(into, 0, 1)), rate * dt) * Math.sign(cross);
      v.h += turn;
      if (v.r * turn < 0) v.r *= 0.8;
    }
    v.scrape = Math.max(v.scrape, clamp(sp / 25, 0, 1) * smooth(1, 4, sp));
  }
  function collide(dt) {
    const fx = Math.sin(v.h), fz = -Math.cos(v.h);
    const s = v.speed < -0.5 ? -1 : 1;
    let any = false;
    for (let pass = 0; pass < 2; pass++) {
      let hit = false;
      for (let i = 0; i < 3; i++) {
        const o = (1 - i) * circO * s, ox = fx * o, oz = fz * o;
        const cx = v.x + ox, cz = v.z + oz;
        const c = wall(cx, v.y + o * Math.sin(v.pitch), cz, circR);
        if (!c) continue;
        let dx = c.x - cx, dz = c.z - cz;
        const d = Math.hypot(dx, dz);
        let nx = num(c.nx), nz = num(c.nz);
        const nl = Math.hypot(nx, nz);
        if (nl > 0.1) {
          nx /= nl;
          nz /= nl;
          if (d > 1e-3 && nx * dx + nz * dz < 0) {
            nx = -nx;
            nz = -nz;
          }
        } else if (d > 1e-5) {
          nx = dx / d;
          nz = dz / d;
        } else continue;
        if (d > 3) {
          dx *= 3 / d;
          dz *= 3 / d;
        }
        v.x += dx;
        v.z += dz;
        hit = any = true;
        impact(nx, nz, ox, oz, dt);
      }
      if (!hit) break;
    }
    return any;
  }
  function step(dt, inp) {
    const rawT = clamp(num(inp.throttle), 0, 1), rawB = clamp(num(inp.brake), 0, 1);
    const rawS = clamp(num(inp.steer), -1, 1), rawH = clamp(num(inp.handbrake), 0, 1);
    lastHit += dt;
    sinceRecover += dt;
    knock = Math.max(0, knock - dt);
    v.contact = Math.max(0, v.contact - dt);
    v.scrape = damp(v.scrape, 0, 8, dt);
    let fx = Math.sin(v.h), fz = -Math.cos(v.h), rx = -fz, rz = fx;
    let vf = v.vx * fx + v.vz * fz, vl = v.vx * rx + v.vz * rz;
    const sp = Math.abs(vf), spF = smooth(5, 60, sp);
    const rev = rawS !== 0 && v.steerIn !== 0 && Math.sign(rawS) !== Math.sign(v.steerIn);
    const winding = Math.abs(rawS) > Math.abs(v.steerIn) && !rev;
    let rate = (rev ? 6.5 - 2 * spF : winding ? 4.2 - 2 * spF : 5 - 1.8 * spF) * (C.steerRate || 1);
    if (v.drift > 0.2) rate *= 1.4;
    v.steerIn = approach(v.steerIn, rawS, rate * dt);
    v.thr = approach(v.thr, rawT, (rawT > v.thr ? 5 : 8) * dt);
    v.brk = approach(v.brk, rawB, (rawB > v.brk ? 6 : 10) * dt);
    v.hb = approach(v.hb, rawH, (rawH > v.hb ? 10 : 4) * dt);
    const u = v.steerIn;
    if (v.gear > 0) {
      if (rawB > 0.1 && rawT < 0.1 && vf < 0.8) {
        shiftT += dt;
        if (shiftT > 0.18) {
          v.gear = -1;
          shiftT = 0;
        }
      } else shiftT = 0;
    } else if (rawT > 0.1 && vf > -1.5) {
      v.gear = 1;
      shiftT = 0;
    }
    const pedal = v.gear > 0 ? v.thr : v.brk, stop = v.gear > 0 ? v.brk : v.thr;
    const n = probe(v.x, v.z, v.h, v.y);
    let gC = v.groundY, gP = v.pitch, gR = v.roll;
    if (n > 0) {
      let top = -1e9;
      for (let i = 0; i < 4; i++) if (gok[i] && gy[i] < v.y + 1.3 && gy[i] > top) top = gy[i];
      if (top === -1e9) {
        for (let i = 0; i < 4; i++) if (gok[i]) top = Math.max(top, gy[i]);
      }
      let ok = 0;
      for (let i = 0; i < 4; i++) {
        if (gok[i] && (gy[i] < top - 1.3 || gy[i] > top)) gok[i] = false;
        if (gok[i]) ok++;
      }
      if (ok < 4) {
        const tp2 = Math.tan(v.pitch), tr = Math.tan(v.roll);
        const off = (i) => -C.wheels[i][2] * tp2 + C.wheels[i][0] * tr;
        let m2 = 0;
        for (let i = 0; i < 4; i++) if (gok[i]) m2 += gy[i] - off(i);
        m2 /= ok;
        for (let i = 0; i < 4; i++) if (!gok[i]) gy[i] = m2 + off(i);
      }
      gC = (gy[0] + gy[1] + gy[2] + gy[3]) / 4;
      gP = Math.atan((gy[0] + gy[1] - (gy[2] + gy[3])) / 2 / wb);
      gR = Math.atan((gy[1] + gy[3] - (gy[0] + gy[2])) / 2 / (2 * half));
    }
    const gv = clamp((gC - gPrev) / dt, -40, 40);
    gPrev = gC;
    v.groundY = gC;
    const hs0 = Math.hypot(v.vx, v.vz);
    let roadV = gv, dropAhead = 0;
    if (n > 0 && hs0 > 3) {
      const dx = v.vx / hs0, dz = v.vz / hs0, along = (dx * fx + dz * fz) * Math.tan(gP) + (dx * rx + dz * rz) * Math.tan(gR);
      const base = gC, reach = clamp(hs0 * 0.12, 3, 6);
      const ga = ground(v.x + dx * reach, v.z + dz * reach, base + along * reach), gb = ground(v.x - dx * reach, v.z - dz * reach, base - along * reach);
      let sa = ga ? (ga.y - base) / reach : along, sb = gb ? (base - gb.y) / reach : along;
      if (Math.abs(sa - along) > 0.5) sa = along;
      if (Math.abs(sb - along) > 0.5) sb = along;
      dropAhead = (sb - sa) * reach;
      roadV = hs0 * clamp(0.5 * (sa + sb), -0.8, 0.8);
      if (roadV > 0) roadV = Math.min(roadV, hs0 * Math.max(0, Math.min(sa, sb) + 0.5 * Math.max(0, sb - sa)));
    } else if (hs0 <= 3) roadV = 0;
    gVel = damp(gVel, roadV, 12, dt);
    const prevVy = v.vy;
    if (v.grounded) {
      const stick = G * 1.6 + 6e-3 * sp * sp;
      const ballistic = v.vy - stick * dt;
      const gap = v.y + ballistic * dt - gC;
      if (sp > 10 && n > 0 && (gap > 0.3 && gv < ballistic || gap > 0.08 && dropAhead > 0.9 && gVel < ballistic)) {
        v.grounded = false;
        v.air = 0;
        v.vy = Math.min(ballistic, 8);
        v.y += v.vy * dt;
      } else {
        v.y += gVel * dt;
        const err = gC - v.y;
        v.y += err * (1 - Math.exp(-(err > 0 ? 22 : 16) * dt));
        if (v.y < gC - 0.1) v.y = gC - 0.1;
        if (v.y > gC + 0.35) v.y = gC + 0.35;
        v.vy = damp(v.vy, gVel, 14, dt);
        if (Math.abs(gv - gVel) > 4 && sp > 5) v.body.vy -= clamp((gv - gVel) * 0.01, -0.15, 0.15);
      }
    } else {
      v.air += dt;
      v.vy -= G * (1.5 + Math.min(1, v.air * 0.6)) * dt;
      v.y += v.vy * dt;
      if (v.y <= gC && n > 0) {
        const hitV = Math.max(0, gVel - v.vy);
        v.y = Math.max(v.y, gC - 0.1);
        v.vy = gVel;
        v.grounded = true;
        if (v.air > 0.25 && hitV > 2.5) {
          v.body.vy -= Math.min(hitV, 12) * 0.12;
          v.body.vp -= Math.min(hitV, 10) * 0.04;
          const loss = 1 - clamp((hitV - 5) * 0.012, 0, 0.15);
          vf *= loss;
          vl *= loss;
          onEvent("land", { dv: hitV, air: v.air });
        }
        v.air = 0;
      }
    }
    v.accV = damp(v.accV, clamp((v.vy - prevVy) / dt, -40, 60), 15, dt);
    if (v.grounded) {
      const w2 = 16, z = 1;
      v.pv += (w2 * w2 * clamp(gP - v.pitch, -0.12, 0.12) - 2 * z * w2 * v.pv) * dt;
      v.rv += (w2 * w2 * clamp(gR - v.roll, -0.12, 0.12) - 2 * z * w2 * v.rv) * dt;
    } else {
      const hs2 = Math.max(Math.hypot(v.vx, v.vz), 5);
      const tgt = clamp(Math.atan2(v.vy, hs2) * Math.sign(vf || 1) * 0.8, -0.45, 0.3);
      v.pv += (6 * (tgt - v.pitch) - 2.5 * v.pv) * dt;
      v.rv += (8 * -v.roll - 3 * v.rv) * dt;
    }
    v.pitch = clamp(v.pitch + v.pv * dt, -1.3, 1.3);
    v.roll = clamp(v.roll + v.rv * dt, -1.3, 1.3);
    const m = C.mass, vf0 = vf;
    const down = 0.5 * 1.225 * C.clA * sp * sp / (m * G);
    const gripK = 1 + Math.min(down, 0.35);
    const grade = Math.sin(v.pitch);
    let drive = 0, brakeA = 0, load = 0, regen = 0;
    if (v.grounded) {
      const lim = C.launch * gripK;
      let avail = Math.min(driveForce(sp) / m, lim);
      const along = grade * v.gear;
      if (along > 0) avail = Math.max(avail, G * along + 4.5 * (1 - smooth(20, 45, sp)));
      if (v.gear < 0) avail = Math.min(avail, 4.5 + Math.max(0, G * along)) * (1 - smooth(C.reverseSpeed * 0.7, C.reverseSpeed, sp));
      else avail *= 1 - smooth(C.topSpeed * 0.93, C.topSpeed, sp);
      const p = Math.pow(pedal, C.pedalExp * 0.9);
      const tc = v.drift > 0.2 ? 0.8 : 1 - 0.35 * smooth(0.6, 1.1, Math.abs(v.accT) / (C.gripF * G));
      drive = avail * p * tc * (1 - 0.8 * v.hb) * (stop > 0.1 ? 0 : 1);
      load = p * (stop > 0.1 ? 0 : 1) * (1 - 0.5 * v.hb);
      if (stop > 0.02) {
        brakeA = C.brake * gripK * stop;
        regen = stop * 0.8;
      }
      if (pedal < 0.05 && sp > 0.3) {
        const rg = C.regen * smooth(0.5, 6, sp) * (1 - 0.5 * v.drift);
        brakeA += rg;
        regen = Math.max(regen, rg / C.regen);
      }
      if (v.hb > 0) brakeA += v.hb * (Math.abs(u) > 0.2 || v.drift > 0.3 ? 2.2 : 6);
      brakeA += C.crr * G;
      if (pedal < 0.05 && sp < 2.5) brakeA += 6 * (1 - smooth(1, 2.5, sp));
      if (rawB > 0.1 && rawT > 0.1) brakeA = Math.max(brakeA, C.brake);
    }
    const drag = 0.5 * 1.225 * C.cdA * vf * sp / m;
    if (v.grounded) {
      const gs = -G * grade * Math.cos(v.pitch);
      const gk = gs * v.gear < 0 ? 0.75 : 0.85;
      let accF = drive * v.gear - drag + (pedal < 0.05 && sp < 1 ? 0 : gs * gk);
      vf += accF * dt;
      const dB = brakeA * dt;
      vf = Math.abs(vf) <= dB ? 0 : vf - Math.sign(vf) * dB;
      if (Math.abs(v.roll) > 0.25) vl -= G * Math.sin(v.roll) * dt;
    } else vf -= drag * dt;
    const accLong = (vf - vf0) / dt;
    let accSide = 0;
    v.load = damp(v.load, load, load > v.load ? 12 : 8, dt);
    v.regen = damp(v.regen, regen * smooth(1, 6, sp), 8, dt);
    const beta = sp > 2 ? Math.atan2(vl, Math.abs(vf)) : 0;
    if (v.grounded && v.hb > 0.4 && vf > 7 && Math.abs(u) > 0.25) {
      driftHold = 0.9;
      driftDir = Math.sign(u);
    } else if (driftHold > 0) {
      const keep = pedal > 0.3 && vf > 9 && Math.abs(beta) > 0.1 && stop < 0.3 && u * driftDir > -0.6;
      driftHold = keep && Math.abs(beta) > 0.14 ? Math.max(driftHold - dt * 0.15, 0.5) : driftHold - dt * 1.6;
      if (Math.abs(beta) < 0.06 && v.hb < 0.2) driftHold -= dt * 2;
      if (keep && u * driftDir > 0.3) driftHold = Math.max(driftHold, 0.6);
    }
    v.drift = damp(v.drift, driftHold > 0 ? 1 : 0, driftHold > 0 ? 10 : 3.5, dt);
    const aMax = C.gripF * G * gripK;
    const kin = Math.atan(wb * aMax * 1.08 / Math.max(sp * sp, 1));
    const limS = Math.min(C.maxSteer, kin + (5.85 - 2.25 * smooth(12, 70, sp)) * DEG + 0.3 * v.drift);
    let steer = u * limS;
    if (vf > 4) {
      const fb = Math.atan2(vl + v.r * a, vf);
      steer += fb * (0.35 + 0.55 * v.drift) * smooth(0.04, 0.15, Math.abs(beta));
    }
    steer = clamp(steer, -C.maxSteer * 1.1, C.maxSteer * 1.1);
    v.steer = steer;
    let skid = 0;
    if (v.grounded) {
      const rKin = vf * Math.tan(steer) / (wb * (1 + C.understeer * sp * sp));
      const dyn = smooth(2.5, 7, sp);
      const tr = clamp(v.accL * C.cgHeight / wb / G, -0.2, 0.2) * 0.6;
      const wF = (C.front - tr) * m * G, wR = (1 - C.front + tr) * m * G;
      const used = clamp((drive + brakeA * (stop > 0 ? 1 : 0.2)) / 16, 0, 1);
      const comb = Math.sqrt(1 - 0.35 * used * used);
      const muF = C.gripF * gripK * comb * (1 + 0.1 * v.drift);
      const muR = C.gripR * gripK * comb * (1 - 0.42 * v.drift) * (1 - 0.3 * v.hb * (1 - v.drift * 0.5));
      const vs = Math.max(Math.abs(vf), 3);
      const sg = vf < 0 ? -1 : 1;
      const vlf = vl + v.r * a, vlr = vl - v.r * b;
      const cs = Math.cos(steer), sn = Math.sin(steer);
      const aF = Math.atan2(vlf * cs - vf * sn, Math.max(Math.abs(vf * cs + vlf * sn), 3));
      const aR = Math.atan2(vlr, vs);
      const peak = 0.13;
      const fF = -tyre(aF, peak, 0.12) * muF * wF;
      const fR = -tyre(aR, peak * 0.95, 0.18 + 0.1 * v.drift) * muR * wR;
      const latF = fF * cs;
      let accLat = (latF + fR) / m;
      let accR = (latF * a - fR * b) / C.yawInertia;
      if (dyn > 0) vf -= Math.sign(vf) * Math.min(Math.abs(vf), (Math.abs(fF * Math.sin(aF)) + Math.abs(fR * Math.sin(aR))) / m * dt * dyn * 0.8);
      const rMax = aMax * 1.05 / Math.max(sp, 4);
      const rT = clamp(vf * Math.tan(u * limS) / (wb * (1 + C.understeer * sp * sp)), -rMax, rMax);
      const esc = (1 - v.drift) * (knock > 0 ? 0.5 : 1);
      accR += esc * (5.5 * (rT - v.r)) * (Math.abs(v.r) > Math.abs(rT) || v.r * rT < 0 ? 1.4 : 0.5);
      const ex = beta - rT * b / Math.max(sp, 4);
      if (Math.abs(ex) > 0.1 && sg > 0) accR += esc * 22 * (ex - Math.sign(ex) * 0.1);
      if (v.drift > 0.02 && vf > 5) {
        const want = -driftDir * (0.22 + 0.3 * clamp(u * driftDir, -0.6, 1)) * (v.hb > 0.3 ? 1.1 : 1);
        const e = beta - want;
        accR = accR * (1 - 0.7 * v.drift) + v.drift * clamp(14 * e - 4.5 * (v.r - accLat / Math.max(sp, 5)), -8, 8);
        accLat += v.drift * driftDir * aMax * (0.25 + 0.35 * clamp(u * driftDir, -0.5, 1));
      }
      if (Math.abs(beta) > 0.6 && sg > 0) accR += 25 * (beta - Math.sign(beta) * 0.6);
      const th = v.r * dt, ct = Math.cos(th), st = Math.sin(th), f1 = vf * ct + vl * st;
      vl = vl * ct - vf * st;
      vf = f1;
      let rD = v.r + accR * dt, vlD = vl + accLat * dt;
      if (v.drift < 0.1 && vlD * vl < 0 && Math.abs(vl) < 0.5 && Math.abs(u) < 0.05) vlD = 0;
      const rK = damp(v.r, rKin, 14, dt), vlK = damp(vl, rK * b * 0.6, 12, dt);
      accSide = rK * vf * (1 - dyn) + accLat * dyn;
      v.r = rK + (rD - rK) * dyn;
      vl = vlK + (vlD - vlK) * dyn;
      v.r = clamp(v.r, -3.5, 3.5);
      if (sp < 0.3 && pedal < 0.05) {
        v.r = damp(v.r, 0, 10, dt);
        vl = damp(vl, 0, 10, dt);
      }
      skid = Math.max(smooth(0.13, 0.35, Math.abs(aR)), smooth(0.16, 0.4, Math.abs(aF)) * 0.7) * smooth(3, 9, sp);
      skid = Math.max(skid, v.hb * 0.6 * smooth(3, 10, sp), stop * 0.25 * smooth(15, 40, sp));
      if (C.launch > 12 && pedal > 0.9 && sp < 8 && vf > 0.5) skid = Math.max(skid, 0.3 * (1 - sp / 8));
    } else {
      const th = v.r * dt, ct = Math.cos(th), st = Math.sin(th), f1 = vf * ct + vl * st;
      vl = vl * ct - vf * st;
      vf = f1;
      v.r = damp(v.r + u * 0.8 * dt, 0, 0.8, dt);
    }
    v.skid = damp(v.skid, skid, skid > v.skid ? 12 : 6, dt);
    v.accL = damp(v.accL, clamp(accLong, -25, 25), 10, dt);
    v.accT = damp(v.accT, clamp(accSide, -30, 30), 10, dt);
    v.h = wrap(v.h + v.r * dt);
    fx = Math.sin(v.h);
    fz = -Math.cos(v.h);
    rx = -fz;
    rz = fx;
    v.vx = fx * vf + rx * vl;
    v.vz = fz * vf + rz * vl;
    const px = v.x, pz = v.z;
    v.x += v.vx * dt;
    v.z += v.vz * dt;
    v.speed = vf;
    const hs = Math.hypot(v.vx, v.vz);
    if (hs > 0.01) {
      const dx = v.vx / hs, dz = v.vz / hs, reach = 1.6;
      const ahead = ground(v.x + dx * reach, v.z + dz * reach, v.y + (dx * fx + dz * fz) * reach * Math.tan(v.pitch));
      const here = ground(v.x, v.z, v.y);
      if (!here || !ahead) {
        v.x = px;
        v.z = pz;
        if (hs > 3 && lastHit > 0.5) {
          lastHit = 0;
          onEvent("hit", { dv: hs * 0.6, nx: -dx, nz: -dz });
        }
        v.vx *= -0.1;
        v.vz *= -0.1;
        v.contact = 0.25;
      } else if (v.grounded && ahead.y - (v.y + (dx * fx + dz * fz) * reach * Math.tan(v.pitch)) > 1) {
        v.x = px;
        v.z = pz;
        impact(-dx, -dz, 0, 0, dt);
        v.vx *= 0.5;
        v.vz *= 0.5;
      }
    }
    collide(dt);
    fx = Math.sin(v.h);
    fz = -Math.cos(v.h);
    v.speed = v.vx * fx + v.vz * fz;
    v.lat = -v.vx * fz + v.vz * fx;
    v.slip = beta;
    v.rpm = Math.min(C.maxRpm, Math.abs(v.speed) / rad * C.ratio * 30 / Math.PI);
    const B = v.body, w = 2 * Math.PI * Math.max(1.5, C.rideHz * 0.85), ze = 0.42;
    const tp = clamp(v.accL / G * C.pitchGrad, -0.045, 0.04);
    const trl = clamp(v.accT / G * C.rollGrad, -0.06, 0.06);
    const ty = clamp(-v.accV * 15e-4, -0.05, 0.04);
    B.vp += (w * w * (tp - B.p) - 2 * ze * w * B.vp) * dt;
    B.p = clamp(B.p + B.vp * dt, -0.07, 0.07);
    B.vr += (w * w * (trl - B.r) - 2 * ze * w * B.vr) * dt;
    B.r = clamp(B.r + B.vr * dt, -0.08, 0.08);
    B.vy += (w * w * 1.5 * (ty - B.y) - 2 * 0.5 * w * B.vy) * dt;
    B.y = clamp(B.y + B.vy * dt, -C.travel, C.travel);
    for (let i = 0; i < 4; i++) {
      const wh = C.wheels[i];
      const plane = v.y - wh[2] * Math.tan(v.pitch) + wh[0] * Math.tan(v.roll);
      const t = v.grounded && n > 0 ? clamp(gy[i] - plane, -C.travel, C.travel) : -C.travel * 0.8;
      v.wheelY[i] = damp(v.wheelY[i], t, 25, dt);
      const lock = i >= 2 ? 1 - v.hb : 1;
      v.spin[i] = (v.spin[i] + (v.grounded ? v.speed : v.speed * 0.98) * lock / wh[1] * dt) % (2 * Math.PI);
    }
    if (v.grounded) {
      crumbT += dt;
      const last = crumbs[crumbs.length - 1];
      if (crumbT > 0.5 && (!last || Math.hypot(last.x - v.x, last.z - v.z) > 5)) {
        crumbT = 0;
        if (v.contact <= 0 && Math.abs(v.pitch) < 0.4 && Math.abs(v.roll) < 0.2 && v.skid < 0.5 && n === 4 && clear(v.x, v.z, v.h, v.y)) {
          crumbs.push({ x: v.x, z: v.z, y: v.y, h: v.speed < -1 ? wrap(v.h + Math.PI) : v.h });
          if (crumbs.length > 40) crumbs.shift();
        }
      }
    }
    const tilted = Math.abs(v.roll) > 0.7 || Math.abs(v.pitch) > 0.85 || Math.cos(v.roll) * Math.cos(v.pitch) < 0.6;
    flipT = tilted ? flipT + dt : Math.max(0, flipT - dt);
    if (flipT > 1.2) return recover("flipped");
    if (v.air > 6 || !v.grounded && n === 0) return recover("fell");
    wetT = v.y < sea - 0.6 ? wetT + dt : 0;
    if (wetT > 1) return recover("water");
    const trying = rawT > 0.3 !== rawB > 0.3 && rawH < 0.5;
    if (trying) {
      if (Math.hypot(v.x - stuckX, v.z - stuckZ) > 1.5) {
        stuckX = v.x;
        stuckZ = v.z;
        stuckT = 0;
      } else if ((stuckT += dt) > 3) return recover("stuck");
    } else {
      stuckT = Math.max(0, stuckT - dt * 2);
      if (stuckT === 0) {
        stuckX = v.x;
        stuckZ = v.z;
      }
    }
  }
  return {
    v,
    setCar,
    place(x, z, h, y) {
      home = { x, z, h, y };
      crumbs.length = 0;
      recoveries = 0;
      sinceRecover = 99;
      place(x, z, h, y);
      if (!v.waiting) {
        home.y = v.y;
        crumbs.push({ ...home, h: v.h });
      }
    },
    recover: (why = "manual") => recover(why),
    update(dt, inp) {
      if (v.waiting) {
        if (!ground(v.x, v.z, v.y)) return;
        place(v.x, v.z, v.h, v.y);
        if (home) home.y = v.y;
        crumbs.push({ x: v.x, z: v.z, y: v.y, h: v.h });
        onEvent("placed", {});
      }
      if (!(dt > 0)) return;
      dt = Math.min(dt, 0.1);
      const n = Math.ceil(dt / STEP - 1e-3);
      for (let i = 0; i < n; i++) step(dt / n, inp || {});
      if (!Number.isFinite(v.x + v.y + v.z + v.h + v.vx + v.vy + v.vz + v.r)) {
        const c = crumbs[crumbs.length - 1] || home;
        v.vx = v.vy = v.vz = 0;
        place(c.x, c.z, c.h, c.y);
        onEvent("reset", { why: "nan" });
      }
    }
  };
}

// ../../cursor/stores/bc-ff240138-8372-4223-9327-6912235e230d/internal/sf-racing-vercel/mobile/lite/drive/src/camera.js
var clamp2 = (x, a, b) => x < a ? a : x > b ? b : x;
var smooth2 = (a, b, x) => {
  const t = clamp2((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
var damp2 = (x, t, k, dt) => x + (t - x) * (1 - Math.exp(-k * dt));
var wrap2 = (a) => Math.atan2(Math.sin(a), Math.cos(a));
var VIEWS = [
  // Higher and farther than the desktop rig, so the car clears the speedometer along the bottom of a phone screen.
  { name: "chase", dist: 6.2, height: 1.95, look: 0.8, ahead: 1.5, fov: 50, fovGain: 7, loose: 1 },
  { name: "far", dist: 8.4, height: 2.75, look: 0.9, ahead: 1.5, fov: 48, fovGain: 6, loose: 1.15 },
  { name: "hood", fov: 60, fovGain: 8 }
];
var CLEAR = 0.18;
var Spring = class {
  constructor(x = 0) {
    this.x = x;
    this.v = 0;
  }
  set(x) {
    this.x = x;
    this.v = 0;
    return x;
  }
  to(t, hz, dt) {
    const w = 2 * Math.PI * hz, d = this.x - t, e = Math.exp(-w * dt), c = this.v + w * d;
    this.x = t + (d + c * dt) * e;
    this.v = (this.v - w * c * dt) * e;
    return this.x;
  }
};
function createCamera(THREE, camera, world) {
  let mode = 0, fresh = true, boom = 1, shake = 0, time = 0, lift = 0, tilt = 0, rise = 0, roof = 1e9;
  const yaw = new Spring(), lead = new Spring(), pitch = new Spring(), surge = new Spring(), fov = new Spring(), sway = new Spring(), wide = new Spring();
  const pos = new THREE.Vector3(), aim = new THREE.Vector3(), tmp = new THREE.Vector3(), inv = new THREE.Quaternion();
  let anchorY = 0, anchorV = 0;
  function gAt(x, z, hint) {
    const g = world.groundAt(x, z, hint);
    return g && Number.isFinite(g.y) ? g.y : null;
  }
  const hitAt = (x, y, z) => {
    const c = world.collide(x, y, z, 0.4);
    return c && c.hit !== false ? c : null;
  };
  const solid = (x, y, z) => {
    const c = hitAt(x, y, z);
    if (!c) return false;
    const nx = c.nx || 0, nz = c.nz || 0, px = c.x - nx * 0.15, pz = c.z - nz * 0.15;
    return !!hitAt(px - nz * 0.8, y, pz + nx * 0.8) && !!hitAt(px + nz * 0.8, y, pz - nx * 0.8);
  };
  const track = new Float32Array(16);
  function walk(x0, z0, y0, x1, z1, n) {
    let y = y0, slope = 0;
    const seg = Math.hypot(x1 - x0, z1 - z0) / n;
    for (let i = 1; i <= n; i++) {
      const t = i / n, g = gAt(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, y + slope * seg);
      if (g === null || Math.abs(g - y) > 1.2 + seg * 0.6) {
        for (let k = i; k <= n; k++) track[k] = NaN;
        return i - 1;
      }
      slope = clamp2((g - y) / Math.max(seg, 0.1), -0.6, 0.6) * 0.7;
      y = track[i] = g;
    }
    return n;
  }
  function update(dt, v, obj) {
    const V = VIEWS[mode], C = v.car;
    time += dt;
    const sp = Math.hypot(v.vx, v.vz), aspect = camera.aspect || 1.78;
    const fit = (f) => aspect < 1.5 ? Math.min(95, Math.max(f, 2 * Math.atan(Math.tan(f * Math.PI / 360) * 1.5 / aspect * 0.8) * 180 / Math.PI)) : f;
    const spK = smooth2(8, 70, sp);
    shake = damp2(shake, 0, 6, dt);
    if (V.name === "hood") {
      obj.updateMatrixWorld(true);
      pos.set(C.hood[0], C.hood[1] + v.body.y * 0.5, C.hood[2]).applyMatrix4(obj.matrixWorld);
      aim.set(C.hood[0] + v.steerIn * 0.8 * spK, C.hood[1] - 1.6 + v.body.p * 8, C.hood[2] - 20).applyMatrix4(obj.matrixWorld);
      camera.position.copy(pos);
      camera.up.set(0, 1, 0).applyQuaternion(obj.quaternion).lerp(tmp.set(0, 1, 0), 0.5).normalize();
      camera.lookAt(aim);
      camera.up.set(0, 1, 0);
      setFov(fit(V.fov + V.fovGain * spK));
      fresh = true;
      return;
    }
    let target = v.h;
    if (v.speed > 3) {
      const slip = wrap2(Math.atan2(v.vx, -v.vz) - v.h);
      target = v.h + slip * (0.55 + 0.3 * smooth2(0.07, 0.3, Math.abs(slip))) * smooth2(3, 10, sp);
    }
    const grade = v.grounded ? v.pitch : clamp2(Math.atan2(v.vy, Math.max(sp, 8)) * 0.6, -0.3, 0.25);
    if (fresh) {
      yaw.set(v.h);
      lead.set(0);
      pitch.set(grade);
      surge.set(0);
      fov.set(spK);
      sway.set(0);
      wide.set(0);
      anchorY = v.y;
      anchorV = 0;
      boom = 1;
      lift = 0;
      shake = 0;
      tilt = -1;
      rise = 0;
    }
    const hz = (0.95 + (0.62 - 0.95) * smooth2(2, 14, sp) + 0.2 * smooth2(30, 70, sp) + 0.35 * smooth2(0.5, 1.4, Math.abs(v.r))) / V.loose;
    let lag = wrap2(target - yaw.x);
    yaw.to(yaw.x + lag + clamp2(v.r, -1.5, 1.5) * (1 / (Math.PI * hz)) * 0.45, hz, dt);
    lag = wrap2(target - yaw.x);
    if (Math.abs(lag) > 0.9) yaw.x = target - Math.sign(lag) * 0.9;
    yaw.x = wrap2(yaw.x);
    lead.to(clamp2((v.r * 0.225 + v.steerIn * 0.05) * smooth2(4, 15, sp), -0.2, 0.2), 0.9, dt);
    const g = v.accL / 9.81;
    surge.to(clamp2(g > 0 ? g * 0.5 : g * 0.25, -0.3, 0.6) * V.loose, 0.7, dt);
    sway.to(clamp2(-v.accT / 9.81 * 0.25, -0.4, 0.4), 0.8, dt);
    wide.to(0.6 * v.drift + (v.air > 0.3 ? 0.4 : 0), 0.6, dt);
    fov.to(spK, 0.6, dt);
    const fx = Math.sin(yaw.x), fz = -Math.cos(yaw.x);
    let gT = grade, want = 0;
    if (v.grounded && v.speed > 5) {
      const d = clamp2(sp * 0.6, 6, 30), y1 = walk(v.x, v.z, v.groundY, v.x + fx * d, v.z + fz * d, 5) === 5 ? track[5] : null;
      if (y1 !== null && Math.abs(y1 - v.y) < d * 0.6) {
        const ga = Math.atan2(y1 - v.y, d);
        gT = grade + clamp2((ga - grade) * 0.5, -0.15, 0.07);
        want = 0.55 * smooth2(0.04, 0.2, grade - ga);
      }
    }
    lift = damp2(lift, want, 2, dt);
    pitch.to(gT, v.grounded ? 0.9 : 0.5, dt);
    anchorV = damp2(anchorV, v.vy, v.grounded ? 8 : 4, dt);
    anchorY += anchorV * dt;
    anchorY = damp2(anchorY, v.y, 5, dt);
    anchorY = clamp2(anchorY, v.y - 0.6, v.y + 0.6);
    const extra = Math.max(0, C.height - 1.25), scale = 0.5 + 0.5 * C.length / 4.6;
    const dist = V.dist * scale + extra + surge.x + wide.x - 0.15 * fov.x;
    const hgt = V.height + extra * 0.8 + lift + 0.15 * v.drift - 0.12 * fov.x;
    const p = pitch.x * (pitch.x > 0 ? 0.85 : 0.95);
    const cp = Math.cos(p), spch = Math.sin(p);
    let free = 1;
    if (world.collide) {
      const N2 = Math.ceil(dist / 0.6);
      for (let i = 2; i <= N2; i++) {
        const t = i / N2, d = dist * t * cp;
        const x = v.x - fx * d, y = v.y - spch * dist * t + 1.4, z = v.z - fz * d;
        if (solid(x, y, z)) {
          free = Math.max(0.35, (i - 1) / N2);
          break;
        }
      }
    }
    boom = fresh ? free : free < boom ? damp2(boom, free, 18, dt) : damp2(boom, free, 2.5, dt);
    const D = dist * boom, rx = -fz, rz = fx;
    pos.set(v.x - fx * D * cp + rx * sway.x * boom, anchorY - spch * D + hgt + (1 - boom) * 0.8, v.z - fz * D * cp + rz * sway.x * boom);
    let raise = 0, ceil = Infinity;
    const N = 5, y0 = v.grounded ? v.groundY : v.y;
    const got = walk(v.x, v.z, y0, pos.x, pos.z, N);
    for (let i = 1; i <= got; i++) {
      const t = i / N, y = v.y + 1 + (pos.y - v.y - 1) * t;
      raise = Math.max(raise, (track[i] + (i >= N - 1 ? 0.7 : 0.35) - y) / t);
    }
    const over = (x, z, g2) => {
      const up = gAt(x, z, g2 + 7);
      return up !== null && up > g2 + 3.5 ? up - g2 - 1.8 : 9;
    };
    if (got) ceil = over(v.x + (pos.x - v.x) * got / N, v.z + (pos.z - v.z) * got / N, track[got]);
    ceil = Math.min(ceil, over(v.x, v.z, y0));
    if (v.speed > 5) {
      const d = clamp2(sp * 0.8, 8, 30);
      if (walk(v.x, v.z, y0, v.x + fx * d, v.z + fz * d, 4) === 4) ceil = Math.min(ceil, over(v.x + fx * d, v.z + fz * d, track[4]));
    }
    ceil = Math.max(ceil, 1.3);
    raise = Math.min(raise, 6);
    rise = fresh || raise > rise ? raise : damp2(rise, raise, 4, dt);
    pos.y += rise;
    const base = anchorY - spch * D, cap = Math.min(ceil, 5);
    roof = fresh ? cap : damp2(roof, cap, cap < roof ? 5 : 1.5, dt);
    if (pos.y - base > roof) pos.y = base + roof;
    const ah = yaw.x + lead.x, ahead = V.ahead + 1;
    aim.set(v.x + Math.sin(ah) * ahead, anchorY + (v.y - anchorY) * 0.2 + V.look + extra * 0.5 + Math.sin(p) * ahead * 0.8 - (v.air > 0.3 ? 0.2 : 0), v.z - Math.cos(ah) * ahead);
    if (shake > 0.01) {
      pos.y += Math.sin(time * 47) * shake * 0.08;
      pos.x += Math.sin(time * 39) * shake * 0.06;
    }
    const F = fit(V.fov + V.fovGain * fov.x + Math.max(0, surge.x));
    setFov(F);
    camera.position.copy(pos);
    camera.up.set(0, 1, 0);
    camera.lookAt(aim);
    const half = Math.tan(F * Math.PI / 360), lim = Math.atan((1 - 2 * CLEAR) * half);
    const cfx = Math.sin(v.h), cfz = -Math.cos(v.h), cps = Math.sin(v.pitch), cpc = Math.cos(v.pitch), crs = Math.sin(v.roll);
    let need = 0;
    for (let i = 0; i < 6; i++) {
      const f = (i >> 1) - 1, sd = i & 1 ? 1 : -1, lf = f * C.length * 0.5, ls = sd * C.width * 0.46;
      tmp.set(v.x + cfx * lf * cpc - cfz * ls - pos.x, v.y + lf * cps + ls * crs + 0.05 - pos.y, v.z + cfz * lf * cpc + cfx * ls - pos.z);
      tmp.applyQuaternion(inv.copy(camera.quaternion).invert());
      if (tmp.z < -0.3) need = Math.max(need, Math.atan2(-tmp.y, -tmp.z) - lim);
    }
    need = Math.min(need, 0.35);
    tilt = tilt < 0 ? need : damp2(tilt, need, need > tilt ? 10 : 2.5, dt);
    camera.rotateX(-Math.max(tilt, need - 5e-3));
    camera.rotateZ(clamp2(v.accT / 9.81, -1.5, 1.5) * -0.012);
    fresh = false;
  }
  function setFov(f) {
    if (camera.isPerspectiveCamera !== false && Math.abs(camera.fov - f) > 0.01) {
      camera.fov = f;
      camera.updateProjectionMatrix();
    }
  }
  return {
    update,
    snap() {
      fresh = true;
    },
    kick(k) {
      shake = Math.min(1, Math.max(shake, k));
    },
    next() {
      mode = (mode + 1) % VIEWS.length;
      fresh = true;
      return VIEWS[mode].name;
    },
    set(name) {
      const i = VIEWS.findIndex((q) => q.name === name);
      if (i >= 0) {
        mode = i;
        fresh = true;
      }
      return VIEWS[mode].name;
    },
    get name() {
      return VIEWS[mode].name;
    }
  };
}

// ../../cursor/stores/bc-ff240138-8372-4223-9327-6912235e230d/internal/sf-racing-vercel/mobile/lite/drive/src/audio.js
var clamp3 = (x, a, b) => x < a ? a : x > b ? b : x;
var smooth3 = (a, b, x) => {
  const t = clamp3((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
var rollGain = (v) => v <= 0.3 ? 0 : Math.min(v < 20 ? (v / 20) ** 1.5 : (Math.min(v, 90) / 20) ** 0.9, 3) * smooth3(0.3, 2.5, v);
var windGain = (v) => v <= 4 ? 0 : Math.min(1.2, v < 40 ? 0.55 * (v / 40) ** 2 * smooth3(4, 12, v) : 0.55 * (v / 40) ** 1.3);
var impactGain = (dv) => {
  const d = clamp3(dv, 0.3, 30);
  return 10 ** (Math.min(-0.5, -7.5 + (d < 4 ? 16 : 12.5) * Math.log10(d / 4)) / 20);
};
var MASTER = 3.2;
function createAudio(meta, url, car) {
  let ctx = null, master = null, bus = null, muted = false, volume = 1, unlocked = false, foley = null, motor = null, loading = null, lastUpdate = 0, watchdog = 0, idleT = 0, inside = false, paused = false, live = 0, an = null;
  const raw = {};
  const bytes = (f) => raw[f] ||= fetch(url("audio/" + f)).then((r) => {
    if (!r.ok) throw new Error(f + " " + r.status);
    return r.arrayBuffer();
  }).catch((e) => {
    delete raw[f];
    throw e;
  });
  const decode = async (f) => {
    const b = (await bytes(f)).slice(0);
    return new Promise((res, rej) => {
      const p = ctx.decodeAudioData(b, res, rej);
      if (p && p.catch) p.catch(rej);
    });
  };
  function loop(buf, reg, dest, filt) {
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = buf;
    src.loop = true;
    src.loopStart = reg[0];
    src.loopEnd = reg[0] + reg[1];
    g.gain.value = 0;
    let f = null;
    if (filt) {
      f = ctx.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = filt;
      f.Q.value = 0.5;
      src.connect(f);
      f.connect(g);
    } else src.connect(g);
    g.connect(dest);
    src.start(0, reg[0] + Math.random() * reg[1] * 0.9);
    return {
      f,
      k: reg[2],
      set(gain, rate, cut, tc = 0.06) {
        const t = ctx.currentTime;
        g.gain.setTargetAtTime(Math.max(0, gain) * reg[2], t, tc);
        if (rate) src.playbackRate.setTargetAtTime(clamp3(rate, 0.25, 4), t, 0.03);
        if (f && cut) f.frequency.setTargetAtTime(Math.min(cut, 16e3), t, 0.08);
      },
      stop() {
        try {
          src.stop();
        } catch (e) {
        }
        g.disconnect();
      }
    };
  }
  function shot(buf, reg, gain, rate = 1) {
    if (!buf || !reg) return;
    const s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = buf;
    s.playbackRate.value = rate;
    g.gain.value = gain * reg[2];
    s.connect(g);
    g.connect(bus);
    s.start(0, reg[0], reg[1]);
  }
  function bank(buf, list, dest) {
    const L = list.map(([v, reg]) => ({ v, l: loop(buf, reg, dest) }));
    return {
      set(sp, gain) {
        let i = 0;
        while (i < L.length - 2 && sp > L[i + 1].v) i++;
        const t = clamp3(Math.log(Math.max(sp, 0.1) / L[i].v) / Math.log(L[i + 1].v / L[i].v), 0, 1);
        for (let j = 0; j < L.length; j++) {
          const w = j === i ? Math.cos(t * Math.PI / 2) : j === i + 1 ? Math.sin(t * Math.PI / 2) : 0;
          L[j].l.set(gain * w, w > 0 ? sp / L[j].v : 0);
        }
      },
      stop() {
        for (const q of L) q.l.stop();
      }
    };
  }
  async function loadMotor() {
    const id = car.id, M = meta.cars[id] || meta.cars.roadster26;
    const buf = await decode(M.file);
    if (id !== car.id || !ctx) return;
    if (motor) motor.stop();
    const out = ctx.createGain();
    out.gain.value = 1.6 * (car.motorGain || 1);
    out.connect(bus);
    const d = bank(buf, M.drive, out), r = bank(buf, M.regen, out), idle = M.idle ? loop(buf, M.idle, out) : null;
    motor = { d, r, idle, start: M.start && (() => shot(buf, M.start, 2)), stop() {
      d.stop();
      r.stop();
      if (idle) idle.stop();
      out.disconnect();
    } };
  }
  async function loadFoley() {
    const buf = await decode(meta.foley.file), M = meta.foley.map;
    foley = { buf, M, wind: loop(buf, M.wind, bus, 3e3), buffet: loop(buf, M.buffet, bus, 900), road: loop(buf, M.road, bus, 4e3), squeal: loop(buf, M.squeal, bus), scrub: loop(buf, M.scrub, bus), scrape: loop(buf, M.scrape, bus) };
  }
  const level = () => {
    if (master) master.gain.setTargetAtTime(muted ? 0 : MASTER * volume, ctx.currentTime, 0.05);
  };
  function load() {
    loading = Promise.all([motor || loadMotor(), foley || loadFoley()]).then(() => true, (e) => {
      console.warn("[drive] audio", e);
      loading = null;
      return false;
    });
  }
  const hush = () => {
    live = 0;
    if (bus) bus.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
  };
  function unlock() {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return Promise.resolve(false);
    try {
      if (!ctx) {
        ctx = new AC({ latencyHint: "interactive" });
        master = ctx.createGain();
        master.gain.value = muted ? 0 : MASTER * volume;
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -14;
        comp.knee.value = 10;
        comp.ratio.value = 5;
        comp.attack.value = 5e-3;
        comp.release.value = 0.2;
        bus = ctx.createGain();
        bus.gain.value = 0;
        bus.connect(master);
        master.connect(comp);
        comp.connect(ctx.destination);
        const s = ctx.createBufferSource();
        s.buffer = ctx.createBuffer(1, 1, 22050);
        s.connect(ctx.destination);
        s.start(0);
        watchdog = setInterval(() => {
          if (live && performance.now() - lastUpdate > 500) hush();
        }, 250);
        load();
      } else if (!loading) load();
      unlocked = true;
      const p = ctx.resume && ctx.state !== "running" ? ctx.resume() : null;
      if (p && p.catch) p.catch(() => {
      });
    } catch (e) {
      console.warn("[drive] audio", e);
      return Promise.resolve(false);
    }
    return loading;
  }
  const evs = ["touchend", "pointerup", "click", "keydown"];
  const onTap = () => {
    if (ctx && ctx.state === "running") {
      for (const e of evs) removeEventListener(e, onTap, true);
      return;
    }
    unlock();
  };
  const onVis = () => {
    if (!ctx) return;
    const p = document.hidden ? ctx.suspend() : unlocked ? ctx.resume() : null;
    if (p && p.catch) p.catch(() => {
    });
  };
  if (typeof addEventListener === "function" && typeof document !== "undefined") {
    for (const e of evs) addEventListener(e, onTap, true);
    document.addEventListener("visibilitychange", onVis);
    bytes(meta.foley.file).catch(() => {
    });
    bytes((meta.cars[car.id] || meta.cars.roadster26).file).catch(() => {
    });
  }
  return {
    unlock,
    setMuted(b) {
      muted = !!b;
      level();
    },
    get muted() {
      return muted;
    },
    setPaused(b) {
      paused = !!b;
      if (paused) hush();
    },
    // output level, for tests
    level() {
      if (!ctx) return 0;
      if (!an) {
        an = ctx.createAnalyser();
        an.fftSize = 2048;
        an.buf = new Float32Array(2048);
        master.connect(an);
      }
      an.getFloatTimeDomainData(an.buf);
      let s = 0;
      for (const x of an.buf) s += x * x;
      return Math.sqrt(s / an.buf.length);
    },
    setVolume(x) {
      volume = clamp3(+x || 0, 0, 2);
      level();
    },
    get ready() {
      return !!(motor && foley);
    },
    get context() {
      return ctx;
    },
    setCar(c) {
      car = c;
      if (ctx) loadMotor().catch((e) => console.warn("[drive] audio", e));
    },
    setInside(b) {
      inside = b;
    },
    event(type, e) {
      if (!foley || !ctx || muted || paused || live < 0.1) return;
      const k = Math.random() < 0.5 ? 0 : 1, r = 0.92 + Math.random() * 0.16;
      if (type === "hit") {
        const n = e.dv < 1.3 ? "tap" : e.dv < 3 ? "light" : e.dv < 7.5 ? "med" : "heavy";
        shot(foley.buf, foley.M[n + k], impactGain(e.dv) * 0.8, r);
      } else if (type === "land") shot(foley.buf, foley.M["bump" + k], clamp3(e.dv / 10, 0.15, 0.8), r);
    },
    update(dt, v) {
      if (!ctx || paused) return;
      lastUpdate = performance.now();
      live += dt;
      if (live < 0.1) return;
      if (motor && motor.start) {
        if (Math.abs(v.speed) < 3) motor.start();
        motor.start = null;
      }
      if ((idleT += dt) < 1 / 30) return;
      idleT = 0;
      bus.gain.setTargetAtTime(1, ctx.currentTime, 0.05);
      const sp = Math.abs(v.speed), hs = Math.hypot(v.vx, v.vz);
      if (motor) {
        const on = smooth3(0.5, 4, sp), air = v.grounded ? 1 : 0.5;
        motor.d.set(sp, on * air * (0.12 + 0.88 * Math.pow(v.load, 0.8)) * (1 - 0.7 * v.regen));
        motor.r.set(sp, smooth3(2, 7, sp) * v.regen * 1.3);
        if (motor.idle) motor.idle.set(1.5);
      }
      if (foley) {
        const wg = windGain(hs) * (inside ? 0.7 : 1), wr = clamp3(0.8 + hs / 200, 0.8, 1.25), yaw = clamp3(Math.abs(v.slip) * 2.5, 0, 1) * smooth3(10, 30, hs);
        foley.wind.set(0.6 * wg, wr, 1500 + hs * 130, 0.15);
        foley.buffet.set(0.25 * wg * (1 + 0.6 * yaw), wr, 700 + hs * 30, 0.15);
        const gnd = v.grounded ? 1 : 0;
        foley.road.set(0.3 * rollGain(hs) * gnd * (1 - 0.3 * v.skid), clamp3((Math.max(hs, 2) / 20) ** 0.3, 0.7, 1.4), 1200 + hs * 300, 0.08);
        foley.squeal.set(0.3 * smooth3(0.25, 0.9, v.skid) * gnd, 0.95 + 0.1 * smooth3(5, 40, hs), 0, 0.05);
        foley.scrub.set(0.25 * smooth3(0.05, 0.5, v.skid) * gnd, 1, 0, 0.06);
        foley.scrape.set(0.35 * v.scrape, 0.8 + 0.4 * v.scrape, 0, 0.05);
      }
    },
    dispose() {
      clearInterval(watchdog);
      if (typeof removeEventListener === "function") {
        for (const e of evs) removeEventListener(e, onTap, true);
        document.removeEventListener("visibilitychange", onVis);
      }
      if (ctx) ctx.close();
      ctx = null;
      motor = foley = null;
    }
  };
}

// ../../cursor/stores/bc-ff240138-8372-4223-9327-6912235e230d/internal/sf-racing-vercel/mobile/lite/drive/src/finish.js
var SHADOWED = "#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0";
var PARS = `
attribute float occ; varying float vOcc; varying vec3 vFnP;
${SHADOWED}
varying vec4 vFnS;
#endif`;
var PROBE = `#include <shadowmap_vertex>
${SHADOWED}
vFnS = directionalShadowMatrix[ 0 ] * (worldPosition + vec4(0.0, 2.5, 0.0, 0.0));
#endif`;
var FPARS = `
varying float vOcc; varying vec3 vFnP; uniform vec4 fnA, fnB, fnC, fnD, fnF, fnG, fnJ;
${SHADOWED}
varying vec4 vFnS;
#endif`;
var LUM = "vec3(0.2126, 0.7152, 0.0722)";
var SHAPE = `#include <aomap_fragment>
{
#ifdef TONE_MAPPING
float fnE = toneMappingExposure;
#else
float fnE = 1.0;
#endif
// follow only part of a host's auto exposure
float fnX = pow(fnE, -0.75) * fnD.w;
float fnO = mix(1.0, vOcc, fnB.x);
float fnLit = 1.0;
${SHADOWED}
if (receiveShadow) fnLit = FN_SHADOW;
#endif
float fnAmb = mix(fnJ.x, 1.0, fnLit), fnRef = mix(fnJ.y, 1.0, fnLit);
vec3 fnN = inverseTransformDirection(normal, viewMatrix);
float fnUp = mix(fnD.x, 1.0, smoothstep(-0.2, 0.9, fnN.y));
float fnNV = saturate(dot(normal, geometryViewDir));
vec3 fnI = reflectedLight.indirectDiffuse * fnA.x * fnO * fnUp * fnAmb;
fnI = mix(fnI, vec3(dot(fnI, ${LUM})), fnB.y);
vec3 fnS = reflectedLight.indirectSpecular;
#ifdef USE_ENVMAP
if (fnG.x > 0.0) {
  // a gentle crown across the nearly flat canopy spreads its reflection sideways
  vec3 cn = normalize(normal + vFnP * fnG.x * smoothstep(0.7, 0.95, fnN.y));
  fnS = getIBLRadiance(geometryViewDir, cn, material.roughness);
  fnS *= mix(1.0, fnG.y, pow(1.0 - fnNV, fnG.z));
}
#endif
fnS *= fnA.z * fnO * fnO * fnUp * fnRef;
float fnL = dot(fnS, ${LUM});
fnS = mix(fnS, vec3(fnL), fnB.y);
// contrast about a pivot, then a soft ceiling
float fnK = pow(max(fnL, 1e-5) / fnD.y, fnB.z - 1.0);
fnS *= fnK; fnL *= fnK;
fnS /= 1.0 + fnL / fnB.w;
// bright reflections give up some of the tint
vec3 fnT = mix(fnC.rgb, vec3(dot(fnC.rgb, ${LUM})), fnC.a * smoothstep(0.02, 0.15, dot(fnS, ${LUM})));
fnS *= fnT;
vec3 fnH = reflectedLight.directSpecular * fnA.w * fnO * fnT;
fnH /= 1.0 + dot(fnH, ${LUM}) / fnD.z;
reflectedLight.indirectDiffuse = (fnI + fnF.rgb * fnO * mix(fnJ.z, 1.0, fnLit)) * fnX;
reflectedLight.directDiffuse = reflectedLight.directDiffuse * fnA.y * mix(1.0, fnO, 0.6) * fnX;
reflectedLight.indirectSpecular = fnS * fnX;
reflectedLight.directSpecular = fnH * fnX;
}`;
var FINISH = {
  matte: {
    rough: 0.42,
    metal: 0,
    a: [0.7, 2.25, 0.75, 1.5],
    b: [0.85, 0.9, 1.3, 0.2],
    c: [1.04, 1, 0.96, 0],
    d: [0.85, 0.012, 0.1, 1],
    j: [0.9, 0.45, 1, 0],
    low: { d: [0.85, 0.012, 0.1, 0.8] }
  },
  gloss: {
    rough: 0.25,
    metal: 0,
    a: [0.7, 2, 0.7, 1.5],
    b: [0.9, 0.9, 1.2, 0.2],
    c: [1.04, 1, 0.96, 0],
    d: [0.85, 0.02, 0.15, 1],
    j: [1, 0.45, 1, 0],
    low: { d: [0.85, 0.02, 0.15, 0.8] }
  },
  metal: {
    rough: 0.35,
    metal: 0.8,
    a: [1.2, 1.8, 1.6, 2.2],
    b: [0.6, 0.3, 1, 0.4],
    c: [1.15, 0.97, 0.75, 0],
    d: [0.9, 0.05, 0.4, 1],
    j: [0.9, 0.9, 1, 0],
    low: { d: [0.9, 0.05, 0.4, 0.7] }
  },
  tire: {
    rough: 0.7,
    metal: 0,
    a: [1.4, 2.1, 0.7, 1.4],
    b: [0.8, 0.9, 1, 0.1],
    c: [1.06, 1, 0.93, 0],
    d: [0.9, 0.02, 0.1, 1],
    j: [0.7, 0.5, 1, 0],
    low: { d: [0.9, 0.02, 0.1, 0.6] }
  },
  rim: { rough: 0.38, metal: 0.45, a: [1, 0.8, 0.8, 0.8], b: [0.8, 0.6, 1, 0.4], c: [1, 1, 1, 0], d: [0.9, 0.05, 0.4, 1] },
  glass: {
    rough: 0.08,
    metal: 1,
    a: [0, 0, 0.072, 0.5],
    b: [0, 0.85, 1.6, 0.22],
    c: [1, 0.7, 0.5, 0.35],
    d: [1, 0.06, 0.5, 1],
    f: [0.013, 0.0102, 82e-4, 0],
    g: [0.22, 1.8, 5, 0],
    j: [1, 1.45, 1.2, 0],
    low: { b: [0, 0.85, 1.8, 0.25], d: [1, 0.06, 0.5, 1.7] }
  }
};
var shapes = /* @__PURE__ */ new WeakMap();
function shapeFor(THREE) {
  if (!shapes.has(THREE)) {
    const call = /getShadow\( directionalShadowMap\[ i \][^;]*?vDirectionalShadowCoord\[ i \] \)/.exec(THREE.ShaderChunk.lights_fragment_begin);
    const probe = call ? call[0].replace(/\[ i \]/g, "[ 0 ]").replace("vDirectionalShadowCoord[ 0 ]", "vFnS") : "1.0";
    shapes.set(THREE, SHAPE.replace("FN_SHADOW", probe));
  }
  return shapes.get(THREE);
}
function finishMaterial(THREE, name, env, extra, low) {
  const F = low && FINISH[name].low ? { ...FINISH[name], ...FINISH[name].low } : FINISH[name];
  const m = new THREE.MeshStandardMaterial({ roughness: F.rough, metalness: F.metal, vertexColors: true, side: THREE.DoubleSide, envMap: env, ...extra });
  const U = { fnA: { value: new THREE.Vector4(...F.a) }, fnB: { value: new THREE.Vector4(...F.b) }, fnC: { value: new THREE.Vector4(...F.c) }, fnD: { value: new THREE.Vector4(...F.d) }, fnF: { value: new THREE.Vector4(...F.f || [0, 0, 0, 0]) }, fnG: { value: new THREE.Vector4(...F.g || [0, 0, 1, 0]) }, fnJ: { value: new THREE.Vector4(...F.j || [1, 1, 1, 0]) } };
  m.userData.finish = U;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>" + PARS).replace("#include <begin_vertex>", "#include <begin_vertex>\nvOcc = occ; vFnP = mat3(modelViewMatrix) * vec3(position.x, 0.0, 0.0);").replace("#include <shadowmap_vertex>", PROBE);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>" + FPARS).replace("#include <lights_fragment_end>", () => THREE.ShaderChunk.lights_fragment_end).replace("#include <aomap_fragment>", shapeFor(THREE));
  };
  m.customProgramCacheKey = () => "drive-finish";
  return m;
}

// ../../cursor/stores/bc-ff240138-8372-4223-9327-6912235e230d/internal/sf-racing-vercel/mobile/lite/drive/src/model.js
function makeEnv(THREE) {
  const W = 128, H = 64, d = new Uint16Array(W * H * 4), hf = THREE.DataUtils.toHalfFloat;
  const mix = (a, b, t2) => a + (b - a) * t2;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const el = ((j + 0.5) / H - 0.5) * Math.PI, az = (i + 0.5) / W * 2 * Math.PI, y = Math.sin(el);
    let c;
    if (y >= 0) {
      const t2 = Math.pow(y, 0.55);
      c = [mix(1.25, 0.32, t2), mix(1.35, 0.55, t2), mix(1.45, 1.05, t2)];
      const city = 0.5 + 0.5 * Math.sin(az * 5 + 1) * Math.sin(az * 3 + 0.4);
      const band = Math.exp(-(((y - 0.08) / 0.07) ** 2)) * (city > 0.55 ? 0.55 : 1);
      const sun = Math.max(0, Math.cos(az - 2.2)) ** 24 * Math.exp(-(((y - 0.6) / 0.18) ** 2)) * 6;
      const strip = Math.exp(-(((y - 0.75) / 0.08) ** 2)) * (0.5 + 0.5 * Math.sin(az * 2)) * 0.8;
      c = c.map((q) => q * band + sun + strip);
    } else {
      const t2 = Math.min(1, -y * 5);
      c = [mix(0.5, 0.16, t2), mix(0.5, 0.155, t2), mix(0.5, 0.15, t2)];
    }
    const o = (j * W + i) * 4;
    d[o] = hf(c[0]);
    d[o + 1] = hf(c[1]);
    d[o + 2] = hf(c[2]);
    d[o + 3] = hf(1);
  }
  const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat, THREE.HalfFloatType);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
function blob(THREE, inner) {
  const N = 64, d = new Uint8Array(N * N * 4);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = Math.abs((i + 0.5) / N * 2 - 1), y = Math.abs((j + 0.5) / N * 2 - 1);
    const q = Math.hypot(Math.max(0, x - inner[0]) / (1 - inner[0]), Math.max(0, y - inner[1]) / (1 - inner[1]));
    const a = Math.max(0, 1 - q);
    d[(j * N + i) * 4 + 3] = 255 * a * a * (3 - 2 * a);
  }
  const t = new THREE.DataTexture(d, N, N);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
var noShadow = (o) => Object.defineProperty(o, "castShadow", { get: () => false, set: () => {
}, configurable: true });
function buildModel(THREE, buf, car, env, low) {
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== 826492499) throw new Error("bad car file " + car.id);
  const jl = dv.getUint32(4, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, jl))), o = 8 + jl;
  const S = (p) => new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, envMap: env, ...p });
  const P = car.paint, Gl = car.glass;
  const soft = (k, p) => {
    const m = S(p);
    m.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
      reflectedLight.indirectSpecular *= ${k.toFixed(2)}; reflectedLight.directSpecular *= ${(k * 0.5).toFixed(2)}; reflectedLight.directDiffuse *= 0.7;`);
    };
    m.customProgramCacheKey = () => "soft" + k;
    return m;
  };
  const mats = {
    paint: low ? S({ color: P.color, metalness: P.metal + 0.15, roughness: P.rough * 0.7, vertexColors: true }) : new THREE.MeshPhysicalMaterial({ color: P.color, metalness: P.metal, roughness: P.rough, clearcoat: P.coat, clearcoatRoughness: P.coatRough, vertexColors: true, side: THREE.DoubleSide, envMap: env }),
    gloss: soft(0.7, { vertexColors: true, roughness: 0.3, metalness: 0 }),
    matte: soft(0.3, { vertexColors: true, roughness: 0.6, metalness: 0 }),
    metal: S({ vertexColors: true, roughness: 0.35, metalness: 0.9 }),
    glass: S({ color: Gl.color, metalness: Gl.metal, roughness: Gl.rough, transparent: Gl.opacity < 1, opacity: Gl.opacity, envMapIntensity: 1.3, side: THREE.FrontSide }),
    tire: soft(0.4, { vertexColors: true, roughness: 0.8, metalness: 0 }),
    rim: S({ vertexColors: true, roughness: 0.38, metalness: car.rimMetal ?? 0.6 }),
    head: S({ color: 12567752, emissive: 15266047, emissiveIntensity: 1.6, roughness: 0.2 }),
    tail: S({ color: 4194304, emissive: 16714244, emissiveIntensity: 1.2, roughness: 0.3 }),
    brake: S({ color: 3145728, emissive: 16714244, emissiveIntensity: 0.3, roughness: 0.3 }),
    reverse: S({ color: 7829367, emissive: 16777215, emissiveIntensity: 0, roughness: 0.3 }),
    plate: S({ roughness: 0.5, color: 16777215 })
  };
  if (head.ao) {
    for (const k in FINISH) {
      mats[k].dispose();
      mats[k] = finishMaterial(THREE, k, env, k === "glass" ? { side: THREE.FrontSide } : k === "tire" || k === "rim" ? null : { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4 }, low);
    }
    mats.tail.color.set(1703936);
    mats.tail.roughness = 0.6;
    mats.brake.color.set(1048576);
    mats.brake.roughness = 0.6;
    mats.reverse.color.set(1118481);
    mats.reverse.roughness = 0.5;
  }
  const lamp = car.lamp || [1.1, 3, 0.4, 4];
  const trash = Object.values(mats);
  if (head.plate && typeof createImageBitmap === "function") {
    const b = new Blob([new Uint8Array(buf, o + head.plate[0], head.plate[1])], { type: "image/jpeg" });
    createImageBitmap(b).then((img) => {
      const t = new THREE.Texture(img);
      t.flipY = false;
      t.colorSpace = THREE.SRGBColorSpace;
      t.needsUpdate = true;
      mats.plate.map = t;
      mats.plate.needsUpdate = true;
      trash.push(t);
    }).catch(() => {
    });
  }
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  root.name = car.id;
  const names = ["wheel_FL", "wheel_FR", "wheel_RL", "wheel_RR"];
  const wheels = car.wheels.map((w, i) => {
    const steer = new THREE.Group(), spin = new THREE.Group();
    steer.position.set(w[0], w[1], w[2]);
    steer.name = names[i];
    steer.add(spin);
    root.add(steer);
    return { steer, spin, y: w[1] };
  });
  const lut = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    const c = i / 255;
    lut[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }
  let tris = 0, wing = null;
  if (car.wing) {
    const W = car.wing;
    wing = { o: new THREE.Group(), up: 0, hold: 0, dwell: 0 };
    wing.o.position.fromArray(W.pivot);
    body.add(wing.o);
  }
  for (const m of head.meshes) {
    const g = new THREE.BufferGeometry(), n = m.nv;
    const qp = new Uint16Array(buf, o + m.pos, n * 3), qn = new Int8Array(buf, o + m.nrm, n * 4);
    const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) {
      pos[i * 3 + k] = m.lo[k] + qp[i * 3 + k] * m.sc;
      nrm[i * 3 + k] = qn[i * 4 + k] / 127;
    }
    if (m.part === "wing" && wing) for (let i = 0; i < n * 3; i++) pos[i] -= car.wing.pivot[i % 3];
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(nrm, 3));
    if (m.col !== void 0) {
      const qc = new Uint8Array(buf, o + m.col, n * 4), col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) col[i * 3 + k] = lut[qc[i * 4 + k]];
      g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    }
    if (head.ao && FINISH[m.mat]) {
      const occ = new Float32Array(n).fill(1);
      if (m.col !== void 0) {
        const qc = new Uint8Array(buf, o + m.col, n * 4);
        for (let i = 0; i < n; i++) occ[i] = qc[i * 4 + 3] / 255;
      } else g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
      g.setAttribute("occ", new THREE.BufferAttribute(occ, 1));
    }
    if (m.uv !== void 0) g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(buf, o + m.uv, n * 2), 2));
    g.setIndex(new THREE.BufferAttribute(n < 65536 ? new Uint16Array(buf, o + m.idx, m.ni) : new Uint32Array(buf, o + m.idx, m.ni), 1));
    g.computeBoundingSphere();
    tris += m.ni / 3;
    trash.push(g);
    const mesh = new THREE.Mesh(g, mats[m.mat]);
    mesh.name = m.mat;
    if (["paint", "matte", "tire", "glass", "gloss"].includes(m.mat)) mesh.castShadow = true;
    else noShadow(mesh);
    mesh.receiveShadow = false;
    const wi = names.indexOf(m.part);
    (m.part === "wing" && wing ? wing.o : wi < 0 ? body : wheels[wi].spin).add(mesh);
  }
  const shadow = new THREE.Group();
  for (const [inner, sx, sz, op] of [[[0.45, 0.6], 1.55, 1.25, 0.55], [[0.6, 0.75], 1.12, 1.02, 0.6]]) {
    const t = blob(THREE, inner), g = new THREE.PlaneGeometry(car.width * sx, car.length * sz).rotateX(-Math.PI / 2);
    const mt = new THREE.MeshBasicMaterial({ map: t, color: 0, transparent: true, opacity: op, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, fog: false });
    const s = new THREE.Mesh(g, mt);
    s.renderOrder = 1;
    s.name = "contact-shadow";
    noShadow(s);
    s.userData.op = op;
    shadow.add(s);
    trash.push(t, g, mt);
  }
  let lit = -1;
  return {
    root,
    body,
    wheels,
    shadow,
    mats,
    tris,
    pose(v, dt = 0) {
      const B = v.body;
      body.position.y = B.y;
      body.rotation.set(B.p, 0, B.r);
      const vis = v.steer + v.steerIn * 0.12 * Math.min(1, Math.abs(v.speed) / 20) * (1 - v.drift);
      for (let i = 0; i < 4; i++) {
        const w = wheels[i];
        w.steer.position.y = w.y + v.wheelY[i];
        if (i < 2) w.steer.rotation.y = -vis * (i === 0 === vis < 0 ? 1.08 : 0.94);
        w.spin.rotation.x = -v.spin[i];
      }
      const braking = (v.gear > 0 ? v.brk : v.thr) > 0.1 || v.regen > 0.6 && v.thr < 0.05 ? 1 : 0;
      const key = braking + (v.gear < 0 ? 2 : 0);
      if (key !== lit) {
        lit = key;
        mats.brake.emissiveIntensity = braking ? lamp[3] : lamp[2];
        mats.tail.emissiveIntensity = braking ? lamp[1] : lamp[0];
        mats.reverse.emissiveIntensity = v.gear < 0 ? 2 : 0;
      }
      if (wing) {
        const W = car.wing, ask = v.speed > 20.8 && (Math.abs(v.accT) > 4.4 || v.accL < -5.4 || v.drift > 0.5);
        wing.dwell = ask ? wing.dwell + dt : 0;
        if (wing.dwell > 0.12) wing.hold = 2;
        else wing.hold = v.speed < 8 ? 0 : Math.max(0, wing.hold - dt);
        const to = wing.hold > 0 ? 1 : 0, st = dt / W.seconds;
        wing.up += Math.max(-st, Math.min(st, to - wing.up));
        const e = wing.up * wing.up * (3 - 2 * wing.up);
        wing.o.position.set(W.pivot[0], W.pivot[1] + W.lift[1] * e, W.pivot[2] + W.lift[2] * e);
        wing.o.rotation.x = W.deg * Math.PI / 180 * e;
      }
      const h = Math.max(0, v.y - v.groundY);
      shadow.position.y = 0.06 - h;
      const f = Math.max(0, 1 - h / 4);
      shadow.visible = f > 0.02;
      for (const s of shadow.children) s.material.opacity = s.userData.op * f;
    },
    // e = our own sky, or null to follow the scene's. Maps a host assigned are kept while they match the scene.
    setEnv(e, cur) {
      for (const m of Object.values(mats)) if (m.envMap !== e && !(cur && m.envMap === cur)) {
        m.envMap = e;
        m.needsUpdate = true;
      }
    },
    dispose() {
      root.removeFromParent();
      shadow.removeFromParent();
      for (const t of trash) t.dispose();
    }
  };
}

// ../../cursor/stores/bc-ff240138-8372-4223-9327-6912235e230d/internal/sf-racing-vercel/mobile/lite/drive/src/fx.js
var MAX = 96;
function createFx(THREE, scene) {
  const pos = new Float32Array(MAX * 3), dat = new Float32Array(MAX * 3);
  const P = Array.from({ length: MAX }, () => ({ life: 0, max: 1, vx: 0, vy: 0, vz: 0, s0: 1, s1: 1, a: 1 }));
  const g = new THREE.BufferGeometry();
  const pa = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage), da = new THREE.BufferAttribute(dat, 3).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute("position", pa);
  g.setAttribute("dat", da);
  const mat = new THREE.ShaderMaterial({
    uniforms: { scale: { value: 400 } },
    transparent: true,
    depthWrite: false,
    vertexShader: `attribute vec3 dat; uniform float scale; varying vec2 vD;
      void main(){ vD = dat.yz; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = dat.y > 0.0 ? min(dat.x * scale / max(-mv.z, 0.5), 256.0) : 0.0; }`,
    fragmentShader: `varying vec2 vD;
      void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; float a = smoothstep(1.0, 0.0, r) * vD.x; if (a < 0.004) discard;
        gl_FragColor = vD.y > 0.5 ? vec4(1.0, 0.72, 0.3, a) : vec4(0.86, 0.87, 0.88, a * a * 1.6); }`
  });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  pts.renderOrder = 2;
  pts.name = "drive-fx";
  pts.visible = false;
  const size = new THREE.Vector2();
  pts.onBeforeRender = (r, s, cam) => {
    r.getDrawingBufferSize(size);
    mat.uniforms.scale.value = size.y * cam.projectionMatrix.elements[5] * 0.5;
  };
  if (scene) scene.add(pts);
  let next = 0, emit = 0, alive = 0;
  const rnd = (k) => (Math.random() - 0.5) * 2 * k;
  function add(x, y, z, vx, vy, vz, life, s0, s1, a, kind) {
    const i = next;
    next = (next + 1) % MAX;
    const p = P[i];
    pos[i * 3] = x;
    pos[i * 3 + 1] = y;
    pos[i * 3 + 2] = z;
    dat[i * 3 + 2] = kind;
    Object.assign(p, { life, max: life, vx, vy, vz, s0, s1, a });
    alive = 1;
  }
  return {
    burst(v, e) {
      const { nx, nz, dv: k } = e;
      if (e.x === void 0) return;
      const n = Math.min(24, 6 + k * 2);
      for (let i = 0; i < n; i++) add(e.x, v.y + 0.5, e.z, v.vx * 0.6 + nx * 2 + rnd(4), 1 + Math.random() * 4, v.vz * 0.6 + nz * 2 + rnd(4), 0.25 + Math.random() * 0.35, 0.12, 0.04, 1, 1);
    },
    update(dt, v) {
      const fx = Math.sin(v.h), fz = -Math.cos(v.h);
      if (v.grounded && v.skid > 0.35) {
        emit += dt * 50 * v.skid;
        while (emit > 1) {
          emit -= 1;
          const w = v.car.wheels[2 + (next & 1)];
          add(v.x - fz * w[0] - fx * w[2] + rnd(0.2), v.y + 0.35, v.z + fx * w[0] - fz * w[2] + rnd(0.2), v.vx * 0.45 + rnd(0.8), 0.5 + Math.random() * 0.7, v.vz * 0.45 + rnd(0.8), 0.8 + Math.random() * 0.6, 0.8, 3, 0.6 * v.skid, 0);
        }
      }
      if (v.scrape > 0.25 && v.hitNx !== void 0 && Math.random() < v.scrape) {
        for (let i = 0; i < 2; i++) add(v.hitX, v.y + 0.45, v.hitZ, v.vx * 0.7 + rnd(2), 1 + Math.random() * 2.5, v.vz * 0.7 + rnd(2), 0.2 + Math.random() * 0.25, 0.1, 0.03, 1, 1);
      }
      if (!alive) {
        pts.visible = false;
        return;
      }
      alive = 0;
      for (let i = 0; i < MAX; i++) {
        const p = P[i];
        if (p.life <= 0) {
          dat[i * 3 + 1] = 0;
          continue;
        }
        p.life -= dt;
        alive++;
        const t = 1 - Math.max(0, p.life) / p.max, spark = dat[i * 3 + 2] > 0.5;
        if (spark) p.vy -= 12 * dt;
        else {
          const d = Math.exp(-2 * dt);
          p.vx *= d;
          p.vz *= d;
        }
        pos[i * 3] += p.vx * dt;
        pos[i * 3 + 1] += p.vy * dt;
        pos[i * 3 + 2] += p.vz * dt;
        dat[i * 3] = p.s0 + (p.s1 - p.s0) * Math.sqrt(t);
        dat[i * 3 + 1] = p.life <= 0 ? 0 : p.a * (spark ? 1 - t : Math.min(1, 0.3 + t * 8) * (1 - t));
      }
      pa.needsUpdate = da.needsUpdate = true;
      pts.visible = true;
    },
    clear() {
      for (const p of P) p.life = 0;
      dat.fill(0);
      alive = 0;
      pts.visible = false;
    },
    dispose() {
      pts.removeFromParent();
      g.dispose();
      mat.dispose();
    }
  };
}

// ../../cursor/stores/bc-ff240138-8372-4223-9327-6912235e230d/internal/sf-racing-vercel/mobile/lite/drive/src/audio.json
var audio_default = { cars: { roadster26: { file: "roadster26.mp3", drive: [[4, [0.1, 1.30466, 0.0386]], [8, [1.60466, 1.30466, 0.0845]], [13, [3.10931, 1.30994, 0.1293]], [20, [4.61925, 1.30466, 0.1939]], [29, [6.12391, 1.29756, 0.2729]], [41, [7.62147, 1.29963, 0.3093]], [57, [9.12109, 1.30103, 0.3086]], [78, [10.62213, 1.29937, 0.298]]], regen: [[8, [12.1215, 1.30466, 0.0469]], [14, [13.62616, 1.29484, 0.0895]], [23, [15.121, 1.30169, 0.0959]], [36, [16.62269, 1.29703, 0.1201]], [56, [18.11972, 1.29975, 0.1161]]], idle: [19.61947, 2, 0.025], start: [21.81947, 2, 0.0759] }, models: { file: "models.mp3", drive: [[4, [0.1, 1.32844, 0.0251]], [8, [1.62844, 1.29153, 0.0448]], [13, [3.11997, 1.29438, 0.0766]], [20, [4.61434, 1.29894, 0.1383]], [29, [6.11328, 1.303, 0.2053]], [41, [7.61628, 1.30325, 0.1409]], [57, [9.11953, 1.29997, 0.167]], [78, [10.6195, 1.29816, 0.1537]]], regen: [[8, [12.11766, 1.29153, 0.025]], [14, [13.60919, 1.30734, 0.0273]], [23, [15.11653, 1.29634, 0.033]], [36, [16.61287, 1.30384, 0.0446]], [56, [18.11672, 1.30209, 0.0408]]], idle: [19.61881, 2, 0.025] } }, foley: { file: "foley.mp3", map: { wind: [0.1, 7, 0.529], buffet: [7.3, 5, 0.543], road: [12.5, 6, 0.4606], squeal: [18.7, 4, 0.3779], scrub: [22.9, 3, 0.5832], scrape: [26.1, 3, 0.767], tap0: [29.3, 0.405, 1], tap1: [29.905, 0.405, 1], light0: [30.51, 0.55, 1], light1: [31.26, 0.55, 1], med0: [32.01, 1.4, 1], med1: [33.61, 1.4, 1], heavy0: [35.21, 1.8, 1], heavy1: [37.21, 1.8, 1], bump0: [39.21, 0.5, 1], bump1: [39.91, 0.5, 1] } } };

// ../../cursor/stores/bc-ff240138-8372-4223-9327-6912235e230d/internal/sf-racing-vercel/mobile/lite/drive/src/main.js
var DEG2 = Math.PI / 180;
var DEFAULT = "roadster26";
var SPAWN = { x: 1249, y: 3.6, z: -2442, heading: 260.5 };
var HERE = new URL("./", import.meta.url).href;
async function getBuf(u) {
  const r = await fetch(u);
  if (!r.ok) throw new Error(u + " " + r.status);
  const b = await r.arrayBuffer();
  if (b.byteLength < 8 || new DataView(b).getUint32(0, true) !== 826492499) throw new Error(u + " is not a car file");
  return b;
}
var cars = Object.keys(CARS);
async function createDrive({ THREE, scene, camera, world, base, car, spawn, worldJson, quality } = {}) {
  let id = CARS[car] ? car : DEFAULT;
  const tries = [];
  if (base) {
    const b = new URL(String(base).replace(/\/?$/, "/"), location.href).href;
    if (/drive\/$/.test(b)) tries.push(b);
    else tries.push(b + "drive/", b);
  }
  tries.push(HERE);
  let root = HERE, first = null, err;
  for (const t of [...new Set(tries)]) {
    try {
      first = await getBuf(t + "cars/" + id + ".bin");
      root = t;
      break;
    } catch (e) {
      err = e;
    }
  }
  if (!first) throw err;
  const url = (p) => root + p;
  const cache = { [id]: Promise.resolve(first) };
  const wj = worldJson || world.worldJson || world.json || world.meta || world;
  const sea = world.waterLevel ?? wj.water?.level;
  const phys = { groundAt: (x, z, y) => world.groundAt(x, z, y), collide: world.collide ? (x, y, z, r) => world.collide(x, y, z, r) : null, waterLevel: sea };
  const still = world.collideStatic ? { groundAt: phys.groundAt, collide: (x, y, z, r) => world.collideStatic(x, y, z, r) } : phys;
  const home = spawn || world.spawn || wj.spawn || SPAWN;
  const listeners = {};
  const emit = (e, d) => {
    for (const f of listeners[e] || []) f(d);
  };
  const object = new THREE.Group();
  object.name = "player-car";
  object.rotation.order = "YXZ";
  if (scene) scene.add(object);
  let ownEnv = null, seenEnv = scene && scene.environment || null, useOwn = !seenEnv;
  const envNow = () => useOwn ? ownEnv ||= makeEnv(THREE) : null;
  const low = quality === "low" || quality === 0;
  const fx = low ? null : createFx(THREE, scene);
  const cam = createCamera(THREE, camera, still);
  const audio = createAudio(audio_default, url, CARS[id]);
  const veh = createVehicle(CARS[id], phys, (e, d) => {
    if (e === "reset" || e === "placed") {
      cam.snap();
      if (fx) fx.clear();
      sync();
    }
    if (e === "hit") {
      cam.kick(Math.min(1, d.dv / 15));
      if (fx && d.dv > 3) fx.burst(veh.v, d);
    }
    if (e === "land") cam.kick(Math.min(0.6, d.dv / 15));
    audio.event(e, d);
    emit(e, d);
  });
  const v = veh.v;
  let model = null;
  const mount = (buf) => {
    if (model) model.dispose();
    model = buildModel(THREE, buf, CARS[id], envNow(), low);
    object.add(model.root, model.shadow);
  };
  mount(first);
  const state = { x: 0, y: 0, z: 0, heading: 0, speed: 0, kmh: 0, gear: "D", rpm: 0, throttle: 0, brake: 0, steer: 0, slip: 0, skid: 0, drifting: false, grounded: true, air: 0, car: id, camera: cam.name, vx: 0, vy: 0, vz: 0 };
  function sync(dt = 0) {
    object.position.set(v.x, v.y, v.z);
    object.rotation.set(v.pitch, -v.h, v.roll, "YXZ");
    state.x = v.x;
    state.y = v.y;
    state.z = v.z;
    state.heading = (v.h / DEG2 % 360 + 360) % 360;
    state.speed = v.speed;
    state.kmh = Math.abs(v.speed) * 3.6;
    state.gear = v.gear < 0 ? "R" : "D";
    state.rpm = v.rpm;
    state.throttle = v.thr;
    state.brake = v.brk;
    state.steer = v.steerIn;
    state.slip = v.slip;
    state.skid = v.skid;
    state.drifting = v.drift > 0.5;
    state.grounded = v.grounded;
    state.air = v.air;
    state.car = id;
    state.camera = cam.name;
    state.vx = v.vx;
    state.vy = v.vy;
    state.vz = v.vz;
    if (model) model.pose(v, dt);
  }
  function hintFor(x, z) {
    const near = (s) => s && Number.isFinite(s.y) && Math.hypot(s.x - x, s.z - z) < 30;
    if (near(home)) return home.y;
    for (const s of wj.spawns || world.spawns || []) if (near(s)) return s.y;
    if (Math.hypot(x - v.x, z - v.z) < 60) return v.y;
    if (Math.hypot(x - SPAWN.x, z - SPAWN.z) < 30) return SPAWN.y;
    return 2e3;
  }
  function reset(x, z, heading, y) {
    if (x && typeof x === "object") ({ x, z, heading, y } = x);
    if (!Number.isFinite(x) || !Number.isFinite(z)) veh.recover("manual");
    else {
      const h = Number.isFinite(heading) ? heading * DEG2 : v.h;
      veh.place(x, z, h, Number.isFinite(y) ? y : hintFor(x, z));
      cam.snap();
      if (fx) fx.clear();
    }
    sync();
    cam.update(0, v, object);
    return state;
  }
  veh.place(home.x, home.z, (home.heading || 0) * DEG2, Number.isFinite(home.y) ? home.y : 2e3);
  sync();
  cam.update(0, v, object);
  let want = id;
  const drive = {
    object,
    state,
    audio,
    cars: cars.slice(),
    get car() {
      return id;
    },
    cameras: VIEWS.map((q) => q.name),
    vehicle: v,
    update(dt, input) {
      dt = dt > 0 ? Math.min(dt, 0.1) : 0;
      if (scene && (scene.environment || null) !== seenEnv) {
        seenEnv = scene.environment || null;
        useOwn = !seenEnv;
        model.setEnv(envNow(), seenEnv);
      }
      veh.update(dt, input || {});
      sync(dt);
      cam.update(dt, v, object);
      if (fx) fx.update(dt, v);
      audio.update(dt, v);
    },
    reset,
    nextCamera() {
      const n = cam.next();
      state.camera = n;
      audio.setInside(n === "hood");
      cam.update(0, v, object);
      emit("camera", n);
      return n;
    },
    setCamera(n) {
      n = cam.set(n);
      state.camera = n;
      audio.setInside(n === "hood");
      cam.update(0, v, object);
      return n;
    },
    async setCar(next) {
      if (!CARS[next]) {
        console.warn("[drive] unknown car", next);
        return id;
      }
      want = next;
      if (next === id) return id;
      const buf = await (cache[next] ||= getBuf(url("cars/" + next + ".bin")).catch((e) => {
        delete cache[next];
        throw e;
      }));
      if (want !== next || next === id) return id;
      id = next;
      veh.setCar(CARS[id]);
      mount(buf);
      audio.setCar(CARS[id]);
      sync();
      emit("car", id);
      return id;
    },
    setPaint(color) {
      model.mats.paint.color.set(color);
    },
    on(e, f) {
      (listeners[e] ||= []).push(f);
      return () => {
        listeners[e] = listeners[e].filter((q) => q !== f);
      };
    },
    get info() {
      return { car: id, name: CARS[id].name, tris: model.tris, length: CARS[id].length, width: CARS[id].width };
    },
    dispose() {
      audio.dispose();
      if (fx) fx.dispose();
      model.dispose();
      object.removeFromParent();
      if (ownEnv) ownEnv.dispose();
    }
  };
  return drive;
}
export {
  cars,
  createDrive
};
