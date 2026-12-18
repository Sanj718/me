// One European starling, built feather by feather from photographs and slow-motion film of birds in flight.
// Shared by the studio (bird.html), which shows one bird, and the flock (index.html), which draws thousands.
// Sizes are in centimetres: about 21 cm from bill to tail, 38 cm across the wings.
//  * upper wing: near-black flight feathers with a faint olive sheen and thin buff edges; coverts glossy with buff tips
//  * under wing: the flight feathers are pale silver-grey and let light through; the coverts are brown with pale fringes
//  * body: black with a green and purple gloss; in winter every feather has a pale tip, white below and buff above
//  * the wing beats about 12 times a second. On the way up the hand folds back and the long feathers part like fingers
//
// makeStarling(cfg) builds one bird and returns it with its controls:
//   cfg.state       { fly: 'flap' | 'glide' | 'turn', speed }  read on every pose, so a page can change it
//   cfg.hold        a point of the wingbeat to hold (0 = wings up), or null to fly
//   cfg.anisotropy  texture filtering, from the renderer
//   cfg.sun         { uSunV, uSunC } uniforms: the sun's direction in view space and its colour, for the glow
//                   of thin feathers against the light
// framePacer() returns step(gap): how much time a frame that came `gap` ms after the last one should move things on:
// whole frames of the screen's own refresh (the median gap of the last half second or so). Some browsers stamp a
// frame a fraction of a millisecond early or late; moved on by that stamp, every bird would wobble by it. What the
// stamps and the whole frames disagree by is paid back a twentieth at a time, so the clock keeps to real time
// without a jolt, and a dropped frame still moves on by two.
function framePacer() {
  const gaps = new Float64Array(31).fill(1000 / 60), sorted = new Float64Array(31);
  let k = 0, per = 1000 / 60, owed = 0;
  return gap => {
    if (!(gap > 0)) return 0;
    if (gap > 250) { owed = 0; return gap; }                  // away a while: no catching up
    gaps[k++ % 31] = gap;
    if (k % 8 === 0) { sorted.set(gaps); sorted.sort(); per = Math.max(4, sorted[15]); }
    const t = Math.round(gap / per) * per;
    owed += gap - t;
    if (Math.abs(owed) > 2 * per) owed = 0;                  // the screen changed pace: start afresh
    const back = owed * .05; owed -= back;
    return Math.max(0, t + back);
  };
}

function makeStarling(cfg = {}) {
  const state = cfg.state || { fly: 'flap', speed: 1 };
  let HOLD = cfg.hold ?? null;
  const ANISO = cfg.anisotropy || 1;
  const SHARED = cfg.sun || { uSunV: { value: new THREE.Vector3(0, 0, -1) }, uSunC: { value: new THREE.Color(1, 1, 1) } };
  let seed = 1;
  const rnd = () => { seed = seed * 16807 % 2147483647; return (seed - 1) / 2147483646; };
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const TAU = Math.PI * 2;

  // ---- drawing helpers ----------------------------------------------------------
  function canvas2d(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
  function texture(c, srgb, wrap) {
    const t = new THREE.CanvasTexture(c);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    if (wrap) t.wrapS = THREE.RepeatWrapping;
    t.anisotropy = ANISO;
    return t;
  }
  // a height picture to a tangent-space normal map
  function normalsFrom(hc, strength, wrapX) {
    const w = hc.width, h = hc.height, src = hc.getContext('2d').getImageData(0, 0, w, h).data;
    const [c, x] = canvas2d(w, h), img = x.createImageData(w, h), d = img.data;
    const H = (i, j) => {
      i = wrapX ? (i + w) % w : clamp(i, 0, w - 1); j = clamp(j, 0, h - 1);
      return src[(j * w + i) * 4] / 255;
    };
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const nx = -(H(i + 1, j) - H(i - 1, j)) * strength, ny = (H(i, j + 1) - H(i, j - 1)) * strength;
      const l = Math.hypot(nx, ny, 1), k = (j * w + i) * 4;
      d[k] = (nx / l * .5 + .5) * 255; d[k + 1] = (ny / l * .5 + .5) * 255; d[k + 2] = (1 / l * .5 + .5) * 255; d[k + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    return c;
  }
  const rgb = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
  const mixc = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

  // ---- the body -------------------------------------------------------------------
  // cross-sections from the tail to the base of the bill:  [z, half width, height above centre, depth below, centre height]
  const RINGS = [
    [-6.7, .30, .26, .22, .55],
    [-5.8, .90, .66, .70, .48],
    [-4.6, 1.55, 1.08, 1.40, .32],
    [-3.1, 2.00, 1.42, 2.05, .16],
    [-1.5, 2.32, 1.62, 2.50, .05],
    [ 0.1, 2.45, 1.76, 2.66, 0],
    [ 1.5, 2.22, 1.70, 2.42, .05],
    [ 2.6, 1.72, 1.48, 1.90, .20],
    [ 3.5, 1.36, 1.28, 1.34, .34],
    [ 4.4, 1.30, 1.32, 1.06, .44],
    [ 5.3, 1.20, 1.20, .90, .47],
    [ 6.1, .92, .84, .64, .42],
    [ 6.8, .38, .30, .30, .33],      // just inside the base of the bill
  ];
  const Z0 = RINGS[0][0], Z1 = RINGS[RINGS.length - 1][0], ZL = Z1 - Z0;
  const cr = (p0, p1, p2, p3, t) => .5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t);
  function ringParams(s) {
    const n = RINGS.length, i = Math.min(n - 2, Math.floor(s)), t = s - i, g = k => RINGS[clamp(k, 0, n - 1)];
    return [0, 1, 2, 3, 4].map(c => cr(g(i - 1)[c], g(i)[c], g(i + 1)[c], g(i + 2)[c], t));
  }
  const RING_TABLE = [];
  for (let i = 0; i <= 400; i++) RING_TABLE.push(ringParams(i / 400 * (RINGS.length - 1)));
  function ringAtZ(z) {
    let lo = 0, hi = RING_TABLE.length - 1;
    if (z <= RING_TABLE[0][0]) return RING_TABLE[0];
    if (z >= RING_TABLE[hi][0]) return RING_TABLE[hi];
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (RING_TABLE[m][0] < z) lo = m; else hi = m; }
    const a = RING_TABLE[lo], b = RING_TABLE[hi], t = (z - a[0]) / (b[0] - a[0]);
    return a.map((v, k) => lerp(v, b[k], t));
  }
  const PW = 2.3;      // a little fuller than an ellipse
  function onRing(r, a) {
    const s = Math.sin(a), c = Math.cos(a);
    return [r[1] * Math.sign(s) * Math.pow(Math.abs(s), 2 / PW), r[4] + (c > 0 ? r[2] : r[3]) * Math.sign(c) * Math.pow(Math.abs(c), 2 / PW), r[0]];
  }
  function circumference(r) {
    let l = 0, p = onRing(r, 0);
    for (let j = 1; j <= 64; j++) { const q = onRing(r, j / 64 * TAU); l += Math.hypot(q[0] - p[0], q[1] - p[1]); p = q; }
    return l;
  }
  function surface(z, a) { return new THREE.Vector3(...onRing(ringAtZ(z), a)); }
  function surfaceNormal(z, a) {
    const e = .02, p = surface(z, a);
    const da = surface(z, a + e).sub(surface(z, a - e)), dz = surface(z + e, a).sub(surface(z - e, a));
    const n = new THREE.Vector3().crossVectors(dz, da).normalize();
    const r = ringAtZ(z); if (n.dot(new THREE.Vector3(p.x, p.y - r[4], 0)) < 0) n.negate();
    return n;
  }
  // The shoulder sits on the side of the body, just under the skin, a little above the widest point.
  // Hinged there, the wing swings up and down past the flank instead of through it.
  const ROOT = (() => {
    const z = 1.2, r = ringAtZ(z), y = r[4] + r[2] * .36;
    let best = null;
    for (let a = 0; a <= Math.PI / 2; a += .002) { const p = onRing(r, a); if (!best || Math.abs(p[1] - y) < Math.abs(best[1] - y)) best = p; }
    return new THREE.Vector3(best[0] - .12, best[1], z);
  })();

  function bodyGeometry(NS = 140, SEG = 96) {
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= NS; i++) {
      const r = ringParams(i / NS * (RINGS.length - 1));
      for (let j = 0; j <= SEG; j++) { pos.push(...onRing(r, j / SEG * TAU)); uv.push(j / SEG, (r[0] - Z0) / ZL); }
    }
    for (let i = 0; i < NS; i++) for (let j = 0; j < SEG; j++) {
      const a = i * (SEG + 1) + j, b = a + SEG + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
    for (const [i, dz, flip] of [[0, -.06, false], [NS, .06, true]]) {
      const r = ringParams(i / NS * (RINGS.length - 1)), c = pos.length / 3;
      pos.push(0, r[4], r[0] + dz); uv.push(.5, i ? 1 : 0);
      for (let j = 0; j < SEG; j++) { const a = i * (SEG + 1) + j; flip ? idx.push(c, a + 1, a) : idx.push(c, a, a + 1); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    // the seam along the back: average the normals of the two copies of each vertex
    const n = g.attributes.normal;
    for (let i = 0; i <= NS; i++) {
      const a = i * (SEG + 1), b = a + SEG;
      const x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z);
      n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l);
    }
    return g;
  }

  // what the plumage looks like at a place on the body (u: 0 the back, .5 the belly; z along the body)
  function featherSize(z) {
    if (z > 4.0) return lerp(.32, .2, smooth(4.0, 6.6, z));       // tiny feathers on the head
    if (z > 2.4) return lerp(.55, .32, smooth(2.4, 4.0, z));      // the neck
    if (z < -4.2) return lerp(.62, .48, smooth(-4.2, -6.4, z));   // rump and vent
    return .62;
  }
  function plumage(u, z, season) {
    const dors = Math.cos(u * TAU), under = smooth(.15, -.4, dors);
    const head = smooth(3.8, 4.6, z), face = smooth(5.9, 6.6, z), vent = smooth(-3.8, -5.0, z) * under;
    const out = { spot: false, size: 0, color: [0, 0, 0], film: lerp(.84, .61, smooth(2.6, 3.8, z)), shade: 0 };
    if (z > .5 && under > .5) out.film = lerp(out.film, .61, .45);          // purple on the head and breast, green on the back and flanks
    let p, size;
    if (season === 'winter') {
      p = .93 * (1 - face * .8);
      size = lerp(lerp(.30, .40, under), .34, head) + vent * .18;
      out.color = mixc(mixc([196, 156, 104], [236, 232, 222], under), [222, 212, 192], head * .6);
    } else {
      p = under * .22 * (1 - head) + vent * .8;
      size = .24 + vent * .2;
      out.color = mixc([186, 150, 100], [226, 220, 205], under);
    }
    out.spot = rnd() < p; out.size = size * (.8 + rnd() * .4);
    out.shade = rnd();
    return out;
  }

  function paintBody(season) {
    const W = 2048, H = 2048;
    const [ca, A] = canvas2d(W, H), [ch, Hh] = canvas2d(W, H), [ci, I] = canvas2d(W, H), [cg, G] = canvas2d(W, H);
    A.fillStyle = 'rgb(12,11,13)'; A.fillRect(0, 0, W, H);
    Hh.fillStyle = 'rgb(80,80,80)'; Hh.fillRect(0, 0, W, H);
    I.fillStyle = 'rgb(70,150,0)'; I.fillRect(0, 0, W, H);       // skin between feathers: hardly any gloss
    G.fillStyle = 'rgb(0,150,0)'; G.fillRect(0, 0, W, H);
    seed = 11;
    let z = Z0 + .1, row = 0;
    while (z < Z1) {
      const r = ringAtZ(z), C = circumference(r), fw = featherSize(z);
      const n = Math.max(6, Math.round(C / (fw * .72)));
      const y0 = (1 - (z - Z0) / ZL) * H, w = fw / C * W, l = fw * 1.35 / ZL * H;
      for (let j = 0; j < n; j++) {
        const u = (j + (row % 2) * .5 + (rnd() - .5) * .35) / n;
        const p = plumage(((u % 1) + 1) % 1, z, season);
        const lw = w * (.95 + rnd() * .2), ll = l * (.9 + rnd() * .25), jy = (rnd() - .5) * l * .15;
        for (const off of [-W, 0, W]) {
          const x = u * W + off;
          if (x < -w || x > W + w) continue;
          const y = y0 + jy;
          const shape = ctx => { ctx.beginPath(); ctx.ellipse(x, y + ll * .5, lw * .5, ll * .5, 0, 0, TAU); };
          const L = 10 + p.shade * 7;
          A.fillStyle = rgb([L, L * .94, L * 1.06]); shape(A); A.fill();
          A.strokeStyle = 'rgba(0,0,0,.55)'; A.lineWidth = Math.max(1, lw * .05);
          A.beginPath(); A.ellipse(x, y + ll * .5, lw * .5, ll * .5, 0, .15 * Math.PI, .85 * Math.PI); A.stroke();
          const hg = Hh.createLinearGradient(0, y, 0, y + ll);
          hg.addColorStop(0, 'rgb(40,40,40)'); hg.addColorStop(.8, 'rgb(205,205,205)'); hg.addColorStop(1, 'rgb(150,150,150)');
          Hh.fillStyle = hg; shape(Hh); Hh.fill();
          I.fillStyle = rgb([255, p.film * 255, 0]); shape(I); I.fill();
          G.fillStyle = 'rgb(0,150,0)'; shape(G); G.fill();
          if (p.spot) {
            // a pale tip: a little arrowhead at the end of the feather
            const sw = lw * p.size * .5, sl = ll * p.size * .55, cy = y + ll * (1 - p.size * .45);
            const tip = ctx => {
              ctx.beginPath(); ctx.moveTo(x, cy - sl);
              ctx.quadraticCurveTo(x + sw * 1.1, cy + sl * .2, x, cy + sl);
              ctx.quadraticCurveTo(x - sw * 1.1, cy + sl * .2, x, cy - sl); ctx.closePath();
            };
            A.fillStyle = rgb(p.color); tip(A); A.fill();
            I.fillStyle = 'rgb(0,0,0)'; tip(I); I.fill();
            G.fillStyle = 'rgb(0,215,0)'; tip(G); G.fill();
          }
        }
      }
      z += fw * .40; row++;
    }
    const [cb, B] = canvas2d(W, H); B.filter = 'blur(1.2px)'; B.drawImage(ch, 0, 0);
    return { map: texture(ca, true, true), normal: texture(normalsFrom(cb, 5, true), false, true), irid: texture(ci, false, true), rough: texture(cg, false, true) };
  }

  // ---- feathers -------------------------------------------------------------------
  // width of a vane along the feather (t: 0 base, 1 tip); tc: where the tip starts to round off; tb: how far the
  // base takes to widen (small coverts and body feathers narrow gently to their base, so no square ends show)
  function vane(t, tc, pw, tb = .1) {
    if (t <= .02) return 0;
    let f = Math.min(1, (t - .02) / tb); f = tb > .1 ? Math.sin(f * Math.PI / 2) : Math.sqrt(f);
    if (t > tc) { const k = Math.min(1, (t - tc) / (1 - tc)); f *= Math.pow(Math.max(0, 1 - k * k), pw); }
    return f;
  }
  // wo, wi: outer (leading) and inner vane, as parts of the full width
  const KIND = {
    primary:   { tw: 96, th: 768, wo: .27, wi: .73, tco: .5, pwo: .9, tci: .72, pwi: .6, col: [44, 39, 34], fringe: [150, 124, 90], fw: .02, ff: .45, outerOnly: true,
                 rachis: .035, notch: 4, normal: true, gloss: .1, film: .8, underCol: [76, 76, 80], trans: 1, camber: .06, curve: -.08 },
    secondary: { tw: 96, th: 512, wo: .42, wi: .58, tco: .86, pwo: .55, tci: .86, pwi: .55, col: [42, 37, 32], fringe: [172, 134, 92], fw: .03, ff: .4,
                 rachis: .03, notch: 3, normal: true, gloss: .1, film: .8, underCol: [80, 80, 84], trans: 1, camber: .07, curve: -.03 },
    tertial:   { tw: 96, th: 384, wo: .5, wi: .5, tco: .68, pwo: .55, tci: .68, pwi: .55, col: [36, 32, 28], fringe: [188, 146, 98], fw: .06, ff: .15,
                 rachis: .03, normal: true, gloss: .3, film: .8, underCol: [70, 66, 64], trans: .6, camber: .06, curve: -.02 },
    covert:    { tb: .3, tw: 64, th: 160, wo: .45, wi: .55, tco: .48, pwo: .55, tci: .48, pwi: .55, col: [15, 14, 14], fringe: [194, 152, 102], fw: .09, ff: .45,
                 rachis: .02, gloss: .6, film: .8, underCol: [40, 36, 34], camber: .05 },
    pcovert:   { tb: .22, tw: 64, th: 256, wo: .34, wi: .66, tco: .58, pwo: .7, tci: .66, pwi: .55, col: [18, 16, 15], fringe: [168, 134, 92], fw: .035, ff: .55,
                 rachis: .03, gloss: .3, film: .8, underCol: [60, 56, 54], camber: .05 },
    lesser:    { tb: .4, tw: 64, th: 96, wo: .5, wi: .5, tco: .32, pwo: .5, tci: .32, pwi: .5, col: [13, 12, 13], spot: .34, spotCol: [200, 160, 108],
                 gloss: 1, film: .8, underCol: [40, 36, 34], camber: .04 },
    under:     { tb: .3, tw: 64, th: 160, wo: .5, wi: .5, tco: .45, pwo: .5, tci: .45, pwi: .5, col: [52, 48, 45], fringe: [128, 120, 110], fw: .1, ff: .45,
                 rachis: .02, gloss: 0, underCol: [44, 40, 38], camber: .04 },
    axillary:  { tb: .3, tw: 64, th: 192, wo: .5, wi: .5, tco: .55, pwo: .5, tci: .55, pwi: .5, col: [78, 74, 72], fringe: [190, 182, 170], fw: .1, ff: .3,
                 rachis: .02, gloss: 0, underCol: [78, 74, 72], camber: .03 },
    rectrix:   { tw: 96, th: 512, wo: .42, wi: .58, tco: .9, pwo: .45, tci: .9, pwi: .45, col: [36, 33, 30], fringe: [176, 138, 94], fw: .03, ff: .35,
                 rachis: .03, notch: 2, normal: true, gloss: .12, film: .8, underCol: [74, 72, 74], trans: .7, camber: .04, curve: .03 },
    utc:       { tb: .3, tw: 64, th: 192, wo: .5, wi: .5, tco: .5, pwo: .55, tci: .5, pwi: .55, col: [16, 15, 15], fringe: [198, 158, 108], fw: .1, ff: .3,
                 rachis: .02, gloss: .6, film: .8, underCol: [40, 36, 34], camber: .05 },
    vent:      { tb: .3, tw: 64, th: 192, wo: .5, wi: .5, tco: .5, pwo: .55, tci: .5, pwi: .55, col: [20, 18, 18], fringe: [232, 225, 210], fw: .24, ff: .15,
                 rachis: .02, gloss: .3, film: .8, underCol: [20, 18, 18], camber: .05 },
    scapular:  { tb: .35, tw: 64, th: 160, wo: .5, wi: .5, tco: .5, pwo: .55, tci: .5, pwi: .55, col: [13, 12, 13], spot: .24, spotCol: [200, 160, 108], fringe: [190, 150, 100], fw: .04, ff: .6,
                 gloss: 1, film: .8, underCol: [40, 36, 34], camber: .05 },
    // body feathers. The film thickness sets the gloss colour (140 + 320 x film, in nm): about 410 nm green on the body
    // and wings, about 335 nm violet-purple on the head and breast
    contour:   { tb: .35, tw: 64, th: 96, wo: .5, wi: .5, tco: .36, pwo: .5, tci: .36, pwi: .5, col: [12, 11, 13], spot: .32, spotCol: [255, 255, 255],
                 gloss: 1, film: .84, underCol: [12, 11, 13], camber: 0 },
    contourPlain: { tb: .35, tw: 64, th: 96, wo: .5, wi: .5, tco: .36, pwo: .5, tci: .36, pwi: .5, col: [12, 11, 13],
                 gloss: 1, film: .84, underCol: [12, 11, 13], camber: 0 },
    contourHead: { tb: .35, tw: 64, th: 96, wo: .5, wi: .5, tco: .36, pwo: .5, tci: .36, pwi: .5, col: [12, 11, 13], spot: .3, spotCol: [255, 255, 255],
                 gloss: 1, film: .61, underCol: [12, 11, 13], camber: 0 },
    contourHeadPlain: { tb: .35, tw: 64, th: 96, wo: .5, wi: .5, tco: .36, pwo: .5, tci: .36, pwi: .5, col: [12, 11, 13],
                 gloss: 1, film: .61, underCol: [12, 11, 13], camber: 0 },
  };

  function paintFeather(k, season) {
    const W = k.tw, H = k.th, m = 3, sx = W - 2 * m, cx = m + k.wo * sx, worn = season === 'summer' ? .45 : 1;
    const Y = t => (1 - t) * (H - 4) + 2;
    const outer = t => vane(t, k.tco, k.pwo, k.tb) * k.wo * sx, inner = t => vane(t, k.tci, k.pwi, k.tb) * k.wi * sx;
    const outline = new Path2D(), outerEdge = new Path2D(), N = 80;
    outline.moveTo(cx, Y(0)); outerEdge.moveTo(cx - outer(0), Y(0));
    for (let i = 0; i <= N; i++) { const t = i / N; outline.lineTo(cx - outer(t), Y(t)); outerEdge.lineTo(cx - outer(t), Y(t)); }
    for (let i = N; i >= 0; i--) { const t = i / N; outline.lineTo(cx + inner(t), Y(t)); }
    outline.closePath();

    const draw = (x, under) => {
      x.save(); x.clip(outline);
      const base = under ? k.underCol : k.col;
      x.fillStyle = rgb(base); x.fillRect(0, 0, W, H);
      if (under) {          // from below: darker along the outer vane, palest near the shaft
        const g = x.createLinearGradient(m, 0, W - m, 0);
        g.addColorStop(0, rgb(mixc(base, [0, 0, 0], .45))); g.addColorStop(k.wo, rgb(mixc(base, [255, 255, 255], .12))); g.addColorStop(1, rgb(mixc(base, [0, 0, 0], .15)));
        x.fillStyle = g; x.fillRect(0, 0, W, H);
      } else {              // the inner vane is a shade browner, hidden under the next feather
        x.fillStyle = 'rgba(120,108,94,.14)'; x.fillRect(cx, 0, W, H);
      }
      // barbs, angled toward the tip
      for (let y = H; y > 0; y -= 1.7) {
        const sh = rnd(), a = sh > .5 ? .07 : .09;
        x.strokeStyle = sh > .5 ? `rgba(255,255,255,${a * (under ? 1.4 : .9)})` : `rgba(0,0,0,${a * 2})`;
        x.lineWidth = 1;
        x.beginPath(); x.moveTo(cx, y); x.lineTo(cx + Math.sin(1.0) * W, y - Math.cos(1.0) * W); x.stroke();
        x.beginPath(); x.moveTo(cx, y); x.lineTo(cx - Math.sin(.6) * W, y - Math.cos(.6) * W); x.stroke();
      }
      // pale fringe along the edge, wider toward the tip
      if (k.fringe && !under) {
        const g = x.createLinearGradient(0, Y(0), 0, Y(1));
        g.addColorStop(0, rgb(k.fringe, 0)); g.addColorStop(clamp(k.ff, 0, .99), rgb(k.fringe, 0)); g.addColorStop(1, rgb(k.fringe, .85));
        // worn barb tips, not a drawn line: soft on the inside, fading into the dark of the vane
        x.strokeStyle = g; x.lineWidth = k.fw * sx * 2 * worn; x.filter = `blur(${Math.max(.6, k.fw * sx * .35).toFixed(2)}px)`;
        x.stroke(k.outerOnly ? outerEdge : outline); x.filter = 'none';
      }
      if (k.spot && !under && (season === 'winter' || k === KIND.contour)) {
        // the pale tip: widest at the end of the feather, coming to a point toward its base
        const s = k.spot, yb = Y(1 - s), yw = Y(.93), yt = Y(.975), w = s * sx * .65;
        x.fillStyle = rgb(k.spotCol);
        x.beginPath(); x.moveTo(cx, yb);
        x.quadraticCurveTo(cx + w * 1.25, yw, cx, yt);
        x.quadraticCurveTo(cx - w * 1.25, yw, cx, yb); x.fill();
      }
      // the shaft
      if (k.rachis) {
        x.fillStyle = under ? 'rgba(200,196,190,.55)' : 'rgba(60,50,40,.9)';
        x.beginPath(); x.moveTo(cx - k.rachis * sx * .5, Y(0)); x.lineTo(cx, Y(.97)); x.lineTo(cx + k.rachis * sx * .5, Y(0)); x.fill();
      }
      x.restore();
    };
    const [cm, M] = canvas2d(W, H), [cu, U] = canvas2d(W, H);
    const s0 = seed; draw(M, false); seed = s0; draw(U, true);
    // splits between barbs, cut right through
    seed = s0 + 7;
    for (let i = 0; i < (k.notch || 0); i++) {
      const t = .3 + rnd() * .62, left = rnd() < .4, y = Y(t), ex = left ? cx - outer(t) : cx + inner(t);
      const len = (left ? outer(t) : inner(t)) * (.25 + rnd() * .35), ang = left ? .6 : 1.0, dir = left ? 1 : -1;
      for (const x of [M, U]) {
        x.save(); x.globalCompositeOperation = 'destination-out'; x.lineWidth = 1.4;
        x.beginPath(); x.moveTo(ex, y - Math.cos(ang) * len * 0.0); x.lineTo(ex + dir * Math.sin(ang) * len, y + Math.cos(ang) * len); x.stroke();
        x.restore();
      }
    }
    const out = { map: texture(cm, true), under: texture(cu, true) };
    if (k.normal) {
      const [ch, Hh] = canvas2d(W, H);
      Hh.fillStyle = 'rgb(110,110,110)'; Hh.fillRect(0, 0, W, H);
      for (let y = H; y > 0; y -= 2.5) {
        Hh.strokeStyle = 'rgba(255,255,255,.12)'; Hh.lineWidth = 1;
        Hh.beginPath(); Hh.moveTo(cx, y); Hh.lineTo(cx + Math.sin(1.0) * W, y - Math.cos(1.0) * W); Hh.stroke();
        Hh.beginPath(); Hh.moveTo(cx, y); Hh.lineTo(cx - Math.sin(.6) * W, y - Math.cos(.6) * W); Hh.stroke();
      }
      Hh.filter = 'blur(1.5px)'; Hh.fillStyle = 'rgb(230,230,230)';
      Hh.beginPath(); Hh.moveTo(cx - k.rachis * sx * .7, Y(0)); Hh.lineTo(cx, Y(.98)); Hh.lineTo(cx + k.rachis * sx * .7, Y(0)); Hh.fill();
      out.normal = texture(normalsFrom(ch, 3), false);
    }
    return out;
  }

  // one shared shape per kind: length 1 along +x, full width 1 across z (outer vane toward +z), pattern side up.
  // A flock asks for coarser ones (fewer points along and across).
  const GEOMS = {};
  function featherGeometry(name, NX = 16, NZ = 6) {
    const key = NX === 16 && NZ === 6 ? name : name + NX + 'x' + NZ;
    if (GEOMS[key]) return GEOMS[key];
    const k = KIND[name], m = 3 / k.tw, pos = [], uv = [], idx = [];
    for (let i = 0; i <= NX; i++) {
      const t = i / NX;
      for (let j = 0; j <= NZ; j++) {
        const q = j / NZ, z = k.wo - q, across = z > 0 ? z / k.wo : -z / k.wi;
        pos.push(t, (k.camber || 0) * (1 - across * across) * Math.sin(Math.PI * Math.min(1, t * 1.6) * .5) + (k.curve || 0) * t * t, z);
        uv.push(m + q * (1 - 2 * m), t * (1 - 4 / k.th) + 2 / k.th);
      }
    }
    for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) {
      const a = i * (NZ + 1) + j, b = a + NZ + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    if (name === 'primary' || name === 'secondary') {
      // one way to bend: the shaft curving up toward the tip, a centimetre at the tip at full strength
      const b = g.clone(), P = b.attributes.position, dp = new Float32Array(P.count * 3);
      for (let i = 0; i < P.count; i++) { const d = P.getX(i) ** 2; P.setY(i, P.getY(i) + d); dp[i * 3 + 1] = d; }
      b.computeVertexNormals();
      const N0 = g.attributes.normal.array, N1 = b.attributes.normal.array, dn = N1.map((v, i) => v - N0[i]);
      g.morphAttributes.position = [new THREE.Float32BufferAttribute(dp, 3)];
      g.morphAttributes.normal = [new THREE.Float32BufferAttribute(dn, 3)];
    }
    return GEOMS[key] = g;
  }

  // The underside shows its own picture, and thin feathers glow when the sun is behind them.
  function patchFeather(mat, k) {
    mat.userData.under = { value: null }; mat.userData.trans = { value: k.trans || 0 };
    mat.onBeforeCompile = sh => {
      sh.uniforms.uUnderMap = mat.userData.under; sh.uniforms.uTrans = mat.userData.trans;
      sh.uniforms.uSunV = SHARED.uSunV; sh.uniforms.uSunC = SHARED.uSunC;
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D uUnderMap; uniform float uTrans; uniform vec3 uSunV, uSunC;')
        .replace('#include <map_fragment>', '#include <map_fragment>\nif (!gl_FrontFacing) diffuseColor.rgb = texture2D(uUnderMap, vMapUv).rgb;')
        .replace('#include <opaque_fragment>', `
          { vec3 Vd = normalize(vViewPosition);
            float behind = step(dot(normal, uSunV) * dot(normal, Vd), 0.);
            float look = pow(max(dot(-Vd, uSunV), 0.), 2.);
            outgoingLight += uSunC * (diffuseColor.rgb * .9 + .002) * look * behind * uTrans; }
          #include <opaque_fragment>`);
    };
  }
  const MATS = {};
  function featherMaterial(name) {
    if (MATS[name]) return MATS[name];
    const k = KIND[name];
    // feathers are matte, with a thin gloss that only shows at some angles: little mirror, little film. Flight and
    // tail feathers are the most matte of all: smoother, they would catch the sun as a pale grey sheen when seen
    // from above looking toward it, where a real starling's wings stay blackish
    const m = new THREE.MeshPhysicalMaterial({
      side: THREE.DoubleSide, alphaTest: .5, roughness: k.gloss >= .5 ? .76 : .88, envMapIntensity: .75,
      iridescence: (k.gloss || 0) * .25, iridescenceIOR: 1.8, iridescenceThicknessRange: [100, 140 + 320 * (k.film ?? .8)],
      sheen: .2, sheenRoughness: .6, sheenColor: new THREE.Color(.1, .09, .08),
    });
    m.alphaToCoverage = true;
    patchFeather(m, k);
    return MATS[name] = m;
  }
  function paintFeathers(season) {
    for (const name in KIND) {
      const m = featherMaterial(name), t = paintFeather(KIND[name], season);
      for (const key of ['map', 'normalMap']) if (m[key]) m[key].dispose();
      if (m.userData.under.value) m.userData.under.value.dispose();
      m.map = t.map; m.normalMap = t.normal || null; m.userData.under.value = t.under;
      m.needsUpdate = true;
    }
  }

  function feather(name, length, width, flip) {
    const pivot = new THREE.Group(); pivot.rotation.order = 'YZX';
    const mesh = new THREE.Mesh(featherGeometry(name), featherMaterial(name));
    mesh.scale.set(length, 1, width); mesh.userData.kind = name;
    if (flip) mesh.rotation.x = Math.PI;      // pattern side facing down
    mesh.castShadow = mesh.receiveShadow = true;
    pivot.add(mesh);
    return pivot;
  }

  // ---- the wing ---------------------------------------------------------------------
  // bones: upper arm, forearm, hand. Spread: the elbow sits back, the wrist forward, the hand straight out.
  const LH = 2.9, LU = 3.5, LM = 3.0;
  const SPREAD = { hum: .45, elb: -.85, wri: .45 }, FOLD = { hum: 1.25, elb: -2.55, wri: 2.75 };
  const ABS = { spread: { hum: .45, elb: -.4, wri: .05 }, fold: { hum: 1.25, elb: -1.3, wri: 1.45 } };
  // where the tips of the flight feathers sit in the spread wing (x out from the shoulder, z forward). A starling's
  // wing is a pointed triangle: the trailing edge runs forward in a nearly straight line to the two longest primaries
  const P_TIPS = [[8.0, -6.4], [9.4, -6.02], [10.8, -5.62], [12.2, -5.18], [13.6, -4.7], [14.9, -4.15], [16.1, -3.5], [17.1, -2.76], [17.65, -2.0]];
  // the leading edge of the spread wing, z at x: square to the body at the shoulder, bowing forward to a rounded
  // bend at the wrist, then sweeping back along the hand into the outer primary
  const WX = 5.83;
  const LEAD = x => x < WX ? .85 + .4 * smooth(0, WX, x) : 1.25 - .78 * Math.pow(Math.min(1, (x - WX) / 3), 1.4);
  // the wing in cross-section, s along the edge (0 shoulder, 1 wrist, 2 hand), r back from the leading edge (0) to
  // behind the bones (1): a rounded nose, the upper side rising to its thickest a fifth of the way back and thinning
  // toward the flight feathers, the under side flatter. The small coverts lie on this curve.
  const WEB_TOP = (s, r) => (s < 1 ? lerp(.3, .36, smooth(0, 1, s)) : lerp(.36, .1, s - 1)) * Math.sqrt(Math.min(1, r / .22)) * (1 - .75 * smooth(.3, .85, r));
  const WEB_BOT = (s, r) => (s < 1 ? .09 : lerp(.09, .04, s - 1)) * Math.sqrt(r) * (1 - r) * 2.6;
  const P_ROOT = [.06, .16, .27, .38, .5, .62, .74, .86, .96];
  const P_WIDTH = [1.3, 1.3, 1.3, 1.3, 1.28, 1.24, 1.16, 1.06, .96];

  const WEB_MAT = (() => {
    const [c, x] = canvas2d(128, 128);
    x.fillStyle = 'rgb(12,11,12)'; x.fillRect(0, 0, 128, 128);
    seed = 21;
    for (let row = -1; row < 6; row++) for (let i = -1; i < 5; i++) {
      const cx = (i + (row % 2) * .5) * 32 + (rnd() - .5) * 6, cy = row * 24 + (rnd() - .5) * 4;
      for (const ox of [0, 128]) for (const oy of [0, 128]) {
        const X = cx + ox - (cx + ox > 140 ? 128 : 0), Y = cy + oy - (cy + oy > 140 ? 128 : 0);
        x.fillStyle = `rgb(${14 + rnd() * 8 | 0},${13 + rnd() * 7 | 0},${14 + rnd() * 7 | 0})`;
        x.beginPath(); x.ellipse(X, Y, 15, 20, 0, 0, TAU); x.fill();
        x.strokeStyle = 'rgba(176,138,94,.55)'; x.lineWidth = 2.5;
        x.beginPath(); x.ellipse(X, Y, 15, 20, 0, .2 * Math.PI, .8 * Math.PI); x.stroke();
      }
    }
    const t = texture(c, true); t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return new THREE.MeshPhysicalMaterial({ map: t, roughness: .82, envMapIntensity: .75, iridescence: .12, iridescenceIOR: 1.8,
      iridescenceThicknessRange: [100, 400], sheen: .2, sheenRoughness: .6, sheenColor: new THREE.Color(.1, .09, .08), side: THREE.DoubleSide });
  })();

  function buildWing(side) {
    const root = new THREE.Group(); root.position.set(ROOT.x * side, ROOT.y, ROOT.z); root.scale.x = side;
    const shoulder = new THREE.Group(); shoulder.rotation.order = 'ZYX';
    const hum = new THREE.Group(), elb = new THREE.Group(), wri = new THREE.Group();
    elb.position.x = LH; wri.position.x = LU; wri.rotation.order = 'YXZ';
    root.add(shoulder); shoulder.add(hum); hum.add(elb); elb.add(wri);
    const W = { root, shoulder, hum, elb, wri, feathers: [], primaries: [] };
    hum.rotation.y = SPREAD.hum; elb.rotation.y = SPREAD.elb; wri.rotation.y = SPREAD.wri;
    root.updateMatrixWorld(true);
    const rootInv = root.matrixWorld.clone().invert();
    const toBone = (bone, x, y, z) => {
      const m = new THREE.Matrix4().multiplyMatrices(rootInv, bone.matrixWorld).invert();
      return new THREE.Vector3(x, y, z).applyMatrix4(m);
    };
    // points along the leading edge, each carried by its own bone, for the skin to run a smooth curve through
    W.lead = [[shoulder, .3, 0], [hum, 1.7, .3], [elb, 3.5, .62], [elb, 5.0, .86], [wri, WX, 1], [wri, 7.3, 1.5], [wri, WX + LM, 2]]
      .map(([bone, x, s]) => ({ bone, s, at: toBone(bone, x, .05 - .007 * x, LEAD(x)) }));
    const bones = { hum, elb, wri };
    const add = (boneName, name, at, phiS, phiF, length, width, o = {}) => {
      const p = feather(name, length, width, o.flip);
      p.position.copy(at); p.rotation.y = phiS; p.rotation.z = o.lift || 0;
      bones[boneName].add(p);
      const f = { pivot: p, mesh: p.children[0], bone: boneName, phiS, phiF, lift: o.lift || 0, k: o.k ?? -1, sec: name === 'secondary' };
      W.feathers.push(f);
      return f;
    };
    const aim = (boneName, at, tx, tz) => {        // angle and length from a root (bone frame) to a tip (wing frame)
      const tip = toBone(bones[boneName], tx, 0, tz), dx = tip.x - at.x, dz = tip.z - at.z;
      return [Math.atan2(-dz, dx), Math.hypot(dx, dz)];
    };
    // flight feathers, stacked so each inner feather lies over the next outer one
    for (let k = 0; k < 9; k++) {
      const at = new THREE.Vector3(P_ROOT[k] * LM, .008 * (8 - k), -.12);
      const [phi, L] = aim('wri', at, ...P_TIPS[k]);
      W.primaries.push(add('wri', 'primary', at, phi, .04 + .012 * (8 - k), L, P_WIDTH[k], { k }));
      // primary covert over its base, and one below
      add('wri', 'pcovert', new THREE.Vector3(P_ROOT[k] * LM * .96, .2 + .006 * (8 - k), .1), phi - .03, .02 + .01 * (8 - k), 3.1 - .05 * (8 - k), .72, { lift: -.03 });
      add('wri', 'under', new THREE.Vector3(P_ROOT[k] * LM, -.1, 0), phi + .04, .05, 2.3, .8, { flip: true, lift: .04 });
    }
    const secs = [];
    for (let k = 0; k < 9; k++) {
      const t = .95 - k * (.87 / 8), at = new THREE.Vector3(t * LU, .072 + .008 * k, -.1);
      const [phi, L] = aim('elb', at, 6.8 - .61 * k, -6.5 + .05 * k);
      secs.push({ t, phi });
      add('elb', 'secondary', at, phi, Math.PI - .22 - .02 * k, L, 1.3);
      add('elb', 'covert', new THREE.Vector3(t * LU, .24, .22), phi + .03, Math.PI - .2, 2.75 - .03 * k, 1.05, { lift: -.04 });      // greater coverts
      add('elb', 'under', new THREE.Vector3(t * LU, -.12, .12), phi + .06, Math.PI - .2, 2.4, 1.0, { flip: true, lift: .04 });
    }
    for (let k = 0; k < 8; k++) {                    // median coverts
      const t = .9 - k * .11, phi = lerp(secs[0].phi, secs[8].phi, k / 7) + .06;
      add('elb', 'covert', new THREE.Vector3(t * LU, .3, .7), phi, Math.PI - .15, 1.6, .85, { lift: -.05 });
    }
    // tertials, near the elbow, reaching back toward the body
    [[2.7, .9, -6.05], [2.35, .2, -5.85], [2.0, -.45, -5.6]].forEach(([x, tx, tz], k) => {
      const at = new THREE.Vector3(x, .15 + .01 * k, -.08 + .04 * k), [phi, L] = aim('hum', at, tx, tz);
      add('hum', 'tertial', at, phi, phi - .6, L, 1.35);
    });
    // alula: three small feathers on the thumb, lying along the curve of the leading edge
    [[.12, 2.1], [.32, 1.8], [.52, 1.45]].forEach(([x, L], k) => {
      const at = toBone(wri, WX + x, 0, LEAD(WX + x) - .3 - .06 * k); at.y = .26 + .01 * k;
      const [phi] = aim('wri', at, WX + x + L, LEAD(WX + x + L) - .3 - .06 * k);
      add('wri', 'pcovert', at, phi, phi, L, .55, { lift: -.02 });
    });
    // small coverts over the skin between shoulder, wrist and hand, in rows back from the leading edge;
    // the front rows lie over the ones behind
    const boneZ = x => x < 2.61 ? -1.26 * x / 2.61 : x < 5.83 ? lerp(-1.26, .1, (x - 2.61) / 3.22) : lerp(.1, -.05, (x - 5.83) / 3);
    const ROWS = [.1, .42, .76, 1.1, 1.45, 1.8, 2.15];
    const topY = (x, z) => {                         // the upper side of the wing's skin, at a point of the spread wing
      const s = x < WX ? x / WX : 1 + (x - WX) / LM, r = clamp((LEAD(x) - z) / (LEAD(x) - boneZ(x) + .35), 0, 1);
      return (.05 - .007 * x) * (1 - r) + .02 + WEB_TOP(s, r);
    };
    ROWS.forEach((d, r) => {
      for (let x = .25 + (r % 2) * .27; x < 8.6; x += .52) {
        const z = LEAD(x) - d;
        if (z < boneZ(x) + (x < 5.83 ? .75 : .35)) continue;
        const boneName = x < 2.61 ? 'hum' : x < 5.83 ? 'elb' : 'wri';
        const at = toBone(bones[boneName], x, 0, z), size = .6 + .3 * d;
        const phiRoot = Math.PI / 2 - .2;
        // on the skin, rising over the rounded front of the wing and sloping down behind its thickest part;
        // each row a hair above the one behind, so it lies over that row's bases
        const y0 = topY(x, z), y1 = topY(x + size * Math.sin(.2), z - size * Math.cos(.2));
        at.y = y0 + .03 + .012 * (ROWS.length - r);
        add(boneName, 'lesser', at, phiRoot - ABS.spread[boneName], phiRoot - ABS.fold[boneName], size, .6 + .1 * d, { lift: clamp(Math.atan2(y1 - y0, size), -.2, .45) });
        const below = at.clone(); below.y = -.16 - .01 * (ROWS.length - r);
        add(boneName, 'under', below, phiRoot - ABS.spread[boneName], phiRoot - ABS.fold[boneName], size * 1.1, .7 + .1 * d, { flip: true, lift: r === 0 ? .12 : .05 });
      }
    });
    // axillaries in the "armpit"
    for (let k = 0; k < 4; k++) add('hum', 'axillary', new THREE.Vector3(.4 + .4 * k, -.14, -.25), 1.6 + .1 * k, 2.2, 2.6 - .1 * k, .8, { flip: true, lift: .05 });

    // skin of the leading edge, between shoulder, wrist and hand: re-shaped every frame
    const C = 36, R = 14, web = new THREE.BufferGeometry();
    web.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array((C + 1) * (R + 1) * 2 * 3), 3));
    const idx = [];
    for (let s = 0; s < 2; s++) for (let i = 0; i < C; i++) for (let j = 0; j < R; j++) {
      const o = s * (C + 1) * (R + 1), a = o + i * (R + 1) + j, b = a + R + 1;
      s ? idx.push(a, a + 1, b, b, a + 1, b + 1) : idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
    web.setIndex(idx);
    // small coverts painted on, so the skin between the real covert rows reads as more feathers
    const uv = [];
    for (let s = 0; s < 2; s++) for (let i = 0; i <= C; i++) for (let j = 0; j <= R; j++) uv.push(i / C * 16, j / R * 2.5);
    web.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const webMesh = new THREE.Mesh(web, WEB_MAT);
    webMesh.castShadow = webMesh.receiveShadow = true; webMesh.frustumCulled = false;
    root.add(webMesh);
    W.web = { geom: web, C, R };
    return W;
  }

  const _m = new THREE.Matrix4(), _inv = new THREE.Matrix4();
  function updateWeb(W, into = W.web) {
    W.root.updateMatrixWorld(true);
    _inv.copy(W.root.matrixWorld).invert();
    const P = (bone, x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(_m.multiplyMatrices(_inv, bone.matrixWorld));
    const LP = W.lead.map(l => P(l.bone, l.at.x, l.at.y, l.at.z)), KS = W.lead.map(l => l.s), n1 = LP.length - 1;
    const T0 = P(W.hum, 0, 0, -.35), T1 = P(W.elb, 0, 0, -.35), T2 = P(W.wri, 0, 0, -.3), T3 = P(W.wri, LM, 0, -.2);
    const { geom, C, R } = into, a = geom.attributes.position.array;
    const at = i => i < 0 ? LP[0].clone().multiplyScalar(2).sub(LP[1]) : i > n1 ? LP[n1].clone().multiplyScalar(2).sub(LP[n1 - 1]) : LP[i];
    const Ls = s => {          // a Catmull-Rom curve through the points: no corners anywhere along the edge
      let i = 0; while (i < n1 - 1 && s > KS[i + 1]) i++;
      const t = clamp((s - KS[i]) / (KS[i + 1] - KS[i]), 0, 1), t2 = t * t, t3 = t2 * t;
      const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
      return new THREE.Vector3(
        .5 * (2 * p1.x + (p2.x - p0.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (3 * p1.x - p0.x - 3 * p2.x + p3.x) * t3),
        .5 * (2 * p1.y + (p2.y - p0.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (3 * p1.y - p0.y - 3 * p2.y + p3.y) * t3),
        .5 * (2 * p1.z + (p2.z - p0.z) * t + (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * t2 + (3 * p1.z - p0.z - 3 * p2.z + p3.z) * t3));
    };
    const Ts = s => s < .5 ? T0.clone().lerp(T1, s * 2) : s < 1 ? T1.clone().lerp(T2, s * 2 - 1) : T2.clone().lerp(T3, s - 1);
    for (let i = 0; i <= C; i++) {
      const s = i / C * 2, l = Ls(s), t = Ts(s);
      const along = Ls(Math.min(2, s + .02)).add(Ts(Math.min(2, s + .02))).sub(Ls(Math.max(0, s - .02))).sub(Ts(Math.max(0, s - .02)));
      const across = t.clone().sub(l), n = new THREE.Vector3().crossVectors(along, across).normalize();
      for (let j = 0; j <= R; j++) {
        const r = Math.pow(j / R, 1.5), p = l.clone().lerp(t, r);        // closer together round the nose
        for (let side = 0; side < 2; side++) {
          const q = p.clone().addScaledVector(n, side ? -WEB_BOT(s, r) : WEB_TOP(s, r)), o = ((side * (C + 1) + i) * (R + 1) + j) * 3;
          a[o] = q.x; a[o + 1] = q.y + .02; a[o + 2] = q.z;
        }
      }
    }
    geom.attributes.position.needsUpdate = true;
    geom.computeVertexNormals();
  }

  // ---- the bird -------------------------------------------------------------------------
  const bird = new THREE.Group();
  const bodyMat = new THREE.MeshPhysicalMaterial({
    roughness: 1, iridescence: .32, iridescenceIOR: 1.8, iridescenceThicknessRange: [140, 460], envMapIntensity: .75,
    sheen: .25, sheenRoughness: .55, sheenColor: new THREE.Color(.1, .09, .085), normalScale: new THREE.Vector2(.6, .6),
  });
  const body = new THREE.Mesh(bodyGeometry(), bodyMat);
  body.castShadow = body.receiveShadow = true;
  bird.add(body);

  // the neck: the head turns, and holds still in the air, on its own; the neck bends between it and the body.
  // Each point of the skin and each small feather follows the head by a weight from 0 (shoulders) to 1 (head).
  const NECK = new THREE.Vector3(0, .55, 2.6), NECK_N = 48;
  const neckLevel = z => Math.round(smooth(2.5, 4.7, z) * NECK_N);
  const head = new THREE.Group(); head.matrixAutoUpdate = false; bird.add(head);
  const headPose = { q: new THREE.Quaternion(), t: new THREE.Vector3() };
  const neckMats = Array.from({ length: NECK_N + 1 }, () => new THREE.Matrix4());
  const bodyBase = (() => {
    const P = body.geometry.attributes.position, N = body.geometry.attributes.normal, list = [];
    for (let i = 0; i < P.count; i++) { const k = neckLevel(P.getZ(i)); if (k > 0) list.push(i, k); }
    return { pos: P.array.slice(), nrm: N.array.slice(), list };
  })();
  body.frustumCulled = false;
  let neckCards = [];          // [instanced mesh, index, resting matrix, weight level], filled in by buildCards
  function bendNeck() {
    const I = new THREE.Quaternion(), q = new THREE.Quaternion(), p = new THREE.Vector3();
    for (let k = 0; k <= NECK_N; k++) {
      const w = k / NECK_N;
      q.slerpQuaternions(I, headPose.q, w);
      p.copy(NECK).applyQuaternion(q).negate().add(NECK).addScaledVector(headPose.t, w);
      neckMats[k].makeRotationFromQuaternion(q).setPosition(p);
    }
    head.matrix.copy(neckMats[NECK_N]);
    const P = body.geometry.attributes.position, Nm = body.geometry.attributes.normal, pa = P.array, na = Nm.array, { pos, nrm, list } = bodyBase;
    for (let i = 0; i < list.length; i += 2) {
      const v = list[i] * 3, e = neckMats[list[i + 1]].elements;
      const x = pos[v], y = pos[v + 1], z = pos[v + 2], nx = nrm[v], ny = nrm[v + 1], nz = nrm[v + 2];
      pa[v] = e[0] * x + e[4] * y + e[8] * z + e[12]; pa[v + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; pa[v + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
      na[v] = e[0] * nx + e[4] * ny + e[8] * nz; na[v + 1] = e[1] * nx + e[5] * ny + e[9] * nz; na[v + 2] = e[2] * nx + e[6] * ny + e[10] * nz;
    }
    P.needsUpdate = Nm.needsUpdate = true;
    const m = new THREE.Matrix4(), touched = new Set();
    for (const [im, i, base, k] of neckCards) { im.setMatrixAt(i, m.multiplyMatrices(neckMats[k], base)); touched.add(im); }
    for (const im of touched) im.instanceMatrix.needsUpdate = true;
  }

  // the bill: long, straight, sharp and a little flattened, in two halves hinged at the corner of the mouth.
  // The upper half is a touch longer and wider and closes over the lower. Fine grain runs along its length.
  const BILL = { z0: 6.45, z1: 9.35 };
  const BILL_MAT = (() => {
    const [c, x] = canvas2d(256, 64);
    x.fillStyle = 'rgb(128,128,128)'; x.fillRect(0, 0, 256, 64);
    seed = 77;
    for (let k = 0; k < 90; k++) {
      const y = rnd() * 64, x0 = rnd() * 200, l = 30 + rnd() * 120, v = 100 + rnd() * 56 | 0;
      x.strokeStyle = `rgba(${v},${v},${v},.6)`; x.lineWidth = .6 + rnd() * 1.2;
      x.beginPath(); x.moveTo(x0, y); x.lineTo(x0 + l, y + (rnd() - .5) * 1.5); x.stroke();
    }
    return new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .4, clearcoat: .45, clearcoatRoughness: .3,
      normalMap: texture(normalsFrom(c, 1.2, false)), normalScale: new THREE.Vector2(.5, .5), side: THREE.DoubleSide });
  })();
  const billGape = s => .30 - .25 * s - .04 * s * s - .045 * smooth(.12, 0, s);   // where the halves meet, dipping at the corner
  function billRing(upper, s) {               // s from the base (0) to the tip of the upper bill (1)
    const q = Math.max(0, 1 - s);
    return { gy: billGape(s), z: BILL.z0 + (BILL.z1 - BILL.z0) * s,
      bw: upper ? .43 * Math.pow(q, .8) + .014 : .405 * Math.pow(q, .8) + .011,
      h: upper ? .38 * Math.pow(q, .92) + .01 : .31 * Math.pow(q, 1.05) + .008 };
  }
  function billPoint(upper, s, a) {           // a from -pi/2 (one cutting edge) over the top (0) to pi/2
    const { gy, z, bw, h } = billRing(upper, s), sn = Math.sin(a), c = Math.cos(a);
    let y = h * Math.pow(c, 2 / 2.6);
    if (upper) y += h * .06 * Math.pow(c, 16);  // a faint ridge along the top
    return new THREE.Vector3(bw * Math.sign(sn) * Math.pow(Math.abs(sn), 2 / 2.6), upper ? gy + y : gy - y, z);
  }
  function billGeometry(upper, NS = 48, OUT = 30, IN = 12) {
    const RN = OUT + IN, pos = [], uv = [], meta = [], idx = [];
    const end = upper ? 1 : 1 - .08 / (BILL.z1 - BILL.z0);       // the lower half stops a little short
    for (let i = 0; i <= NS; i++) {
      const s = i / NS * end, { gy, z, bw } = billRing(upper, s), q = 1 - s;
      for (let j = 0; j <= OUT; j++) {             // the outside, from one cutting edge round to the other
        const a = (j / OUT - .5) * Math.PI, p = billPoint(upper, s, a);
        pos.push(p.x, p.y, p.z); uv.push(s, j / RN); meta.push(s, 0, Math.pow(Math.abs(Math.sin(a)), 8));
      }
      for (let j = 1; j < IN; j++) {               // the inside: the palate, or the floor of the mouth
        const u = 1 - 2 * j / IN, dip = .04 * (1 - u * u) * q;
        pos.push(bw * .96 * u, upper ? gy + dip : gy - dip, z); uv.push(s, (OUT + j) / RN); meta.push(s, 1, 0);
      }
    }
    for (let i = 0; i < NS; i++) for (let j = 0; j < RN; j++) {
      const a = i * RN + j, b = a + RN, a1 = i * RN + (j + 1) % RN, b1 = a1 + RN;
      idx.push(a, b, a1, b, b1, a1);
    }
    const tip = pos.length / 3, last = billRing(upper, end);
    pos.push(0, last.gy, last.z + .012); uv.push(1, .5); meta.push(1, 0, 0);
    for (let j = 0; j < RN; j++) idx.push(NS * RN + j, tip, NS * RN + (j + 1) % RN);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(pos.length), 3));
    g.setIndex(idx); g.computeVertexNormals();
    g.userData = { meta, upper };
    return g;
  }
  function billHalf(upper) {
    const g = billGeometry(upper);
    // hinged at the corner of the mouth
    const hinge = new THREE.Group(); hinge.position.set(0, billGape(0), BILL.z0 + .1);
    const m = new THREE.Mesh(g, BILL_MAT); m.position.copy(hinge.position).negate(); m.castShadow = m.receiveShadow = true;
    hinge.add(m); head.add(hinge);
    return hinge;
  }
  const billUpper = billHalf(true), billLower = billHalf(false);
  // the nostrils: a slit at the base of the upper bill, half covered by a soft flap
  const flapMat = new THREE.MeshPhysicalMaterial({ roughness: .5, clearcoat: .3, clearcoatRoughness: .4 });
  const darkMat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(.006, .004, .003), roughness: .06, clearcoat: 1, clearcoatRoughness: .03 });
  for (const side of [1, -1]) {
    const at = billPoint(true, .19, .95 * side), over = billPoint(true, .19, .8 * side);
    const nostril = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), darkMat);
    nostril.scale.set(.028, .045, .15); nostril.position.copy(at); nostril.rotation.z = -.6 * side;
    const flap = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), flapMat);
    flap.scale.set(.026, .05, .17); flap.position.copy(over).lerp(at, .35); flap.rotation.z = -.75 * side;
    billUpper.children[0].add(nostril, flap);
  }
  // the tongue: narrow and flat, lying along the floor of the lower bill
  {
    const tongue = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(.5, .25, .19), roughness: .45, clearcoat: .4, clearcoatRoughness: .25 }));
    tongue.scale.set(.085, .026, 1.0); tongue.position.set(0, billGape(.3) - .022, BILL.z0 + .87); tongue.rotation.x = .07;
    billLower.children[0].add(tongue);
  }
  function paintBill(season) {
    // winter: blackish brown, a little paler and browner at the worn tip. Summer: lemon yellow, the base of the
    // lower half blue-grey (as on a male; a female's is pink). Inside the mouth: pale flesh.
    for (const hinge of [billUpper, billLower]) {
      const g = hinge.children[0].geometry, { meta, upper } = g.userData, col = g.attributes.color;
      for (let i = 0; i < col.count; i++) {
        const s = meta[i * 3], inside = meta[i * 3 + 1], edge = meta[i * 3 + 2];
        let r, gg, b;
        if (season === 'summer') {
          [r, gg, b] = [lerp(.66, .72, s), lerp(.44, .52, s), lerp(.02, .12, smooth(.7, 1, s))];
          if (!upper) { const base = smooth(.36, .16, s); r = lerp(r, .17, base); gg = lerp(gg, .22, base); b = lerp(b, .32, base); }
        } else {
          const tip = smooth(.6, 1, s) * .035;
          [r, gg, b] = [.03 + tip, .026 + tip * .85, .023 + tip * .7];
        }
        if (inside) {        // soft flesh toward the gape, shadowed deep in the throat; bare horn again toward the tip
          const t = smooth(0, .4, s), horn = smooth(.3, .62, s);
          r = lerp(lerp(.24, .5, t), r, horn); gg = lerp(lerp(.09, .28, t), gg, horn); b = lerp(lerp(.065, .19, t), b, horn);
        } else { const d = 1 - .35 * edge; r *= d; gg *= d; b *= d; }       // darker along the cutting edges
        col.setXYZ(i, r, gg, b);
      }
      col.needsUpdate = true;
    }
    flapMat.color.setRGB(...(season === 'summer' ? [.6, .4, .03] : [.035, .03, .026]));
  }

  // the eyes: dark brown iris round a black pupil, under a glossy cornea, and the third eyelid, a pale see-through
  // membrane that sweeps across from the front corner to the back and returns in a blink
  const EYE_Z = 5.55, EYE_A = 1.2;
  const EYE_MAP = (() => {
    const [c, x] = canvas2d(4, 256);
    const g = x.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#050404'); g.addColorStop(.075, '#070505');
    g.addColorStop(.085, '#2a170d'); g.addColorStop(.12, '#3c2214'); g.addColorStop(.15, '#2c180e');
    g.addColorStop(.158, '#120c09'); g.addColorStop(.2, '#0d0a09'); g.addColorStop(1, '#0d0a09');
    x.fillStyle = g; x.fillRect(0, 0, 4, 256);
    return texture(c, true);
  })();
  const eyeMat = new THREE.MeshPhysicalMaterial({ map: EYE_MAP, roughness: .3, clearcoat: 1, clearcoatRoughness: .02 });
  const eyes = [], rimMat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(.022, .018, .017), roughness: .55, clearcoat: .3, clearcoatRoughness: .4 });
  for (const side of [1, -1]) {
    const p = surface(EYE_Z, EYE_A), n = surfaceNormal(EYE_Z, EYE_A);
    p.x *= side; n.x *= side;
    const eye = new THREE.Mesh(new THREE.SphereGeometry(.27, 32, 24), eyeMat);
    eye.position.copy(p).addScaledVector(n, -.18);           // set into the head, only the cornea showing
    eye.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n.clone().add(new THREE.Vector3(0, 0, .25)).normalize());
    head.add(eye);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(.205, .032, 10, 40), rimMat);    // the thin bare ring of the eyelids
    rim.position.copy(p).addScaledVector(n, -.02); rim.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
    head.add(rim);
    const plane = new THREE.Plane();
    const lid = new THREE.Mesh(new THREE.SphereGeometry(.282, 32, 24), new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(.5, .52, .56), transparent: true, opacity: .62, roughness: .2, clearcoat: 1, clearcoatRoughness: .05,
      depthWrite: false, clippingPlanes: [plane] }));
    lid.position.copy(eye.position); lid.visible = false; head.add(lid);
    eyes.push({ eye, lid, plane });
  }

  // legs: in flight a starling pulls them up into the belly feathers. Only the lower shank shows, slanting back
  // toward the tail, with the toes balled up just in front of the undertail feathers.
  const LEG = (() => {
    // broad plates down the front of the shank and over each toe, small round scales behind and under the toes
    const W = 256, H = 64, [c, x] = canvas2d(W, H), [h, hx] = canvas2d(W, H);
    x.fillStyle = 'rgb(138,84,72)'; x.fillRect(0, 0, W, H);
    hx.fillStyle = 'rgb(150,150,150)'; hx.fillRect(0, 0, W, H);
    seed = 41;
    for (let j = 19; j <= 45; j += 4.5) for (let i = (Math.round(j) % 2) * 2.5; i < W; i += 5) {
      const r = 1.7 + rnd() * .6;
      x.fillStyle = `rgb(${150 + rnd() * 18 | 0},${98 + rnd() * 14 | 0},${86 + rnd() * 12 | 0})`;
      x.beginPath(); x.arc(i, j, r, 0, TAU); x.fill();
      hx.fillStyle = '#ddd'; hx.beginPath(); hx.arc(i, j, r, 0, TAU); hx.fill();
    }
    for (let i = 0; i < W;) {
      const w = 12 + rnd() * 4;
      for (const [y0, y1, bow] of [[0, 17, 3], [64, 47, 3]]) {
        const g = hx.createLinearGradient(i, 0, i + w, 0); g.addColorStop(0, '#fff'); g.addColorStop(1, '#777');
        hx.fillStyle = g; hx.fillRect(i, Math.min(y0, y1), w, 17);
        const t = x.createLinearGradient(i, 0, i + w, 0); t.addColorStop(0, 'rgba(170,114,98,.3)'); t.addColorStop(1, 'rgba(116,68,58,.25)');
        x.fillStyle = t; x.fillRect(i, Math.min(y0, y1), w, 17);
        for (const [ctx, col, lw] of [[x, 'rgba(60,30,26,.5)', 1.1], [hx, '#222', 1.6]]) {
          ctx.strokeStyle = col; ctx.lineWidth = lw;
          ctx.beginPath(); ctx.moveTo(i + w + bow, y0); ctx.quadraticCurveTo(i + w + bow * .4, (y0 + y1) / 2, i + w, y1); ctx.stroke();
        }
      }
      i += w;
    }
    const map = texture(c, true, true), normalMap = texture(normalsFrom(h, 2.2, true), false, true);
    return {
      skin: new THREE.MeshPhysicalMaterial({ map, normalMap, roughness: .55, sheen: .35, sheenRoughness: .5, sheenColor: new THREE.Color(.22, .14, .12),
        clearcoat: .12, clearcoatRoughness: .5, envMapIntensity: .6, side: THREE.DoubleSide }),
      claw: new THREE.MeshPhysicalMaterial({ color: new THREE.Color(.028, .022, .02), roughness: .35, clearcoat: .5, clearcoatRoughness: .3,
        envMapIntensity: .6, side: THREE.DoubleSide }),
    };
  })();
  // a limb along the points: prof(t, cos) gives the half depth (toward `face`) and the half width at t;
  // built for the left side and mirrored for the right
  function limb(pts, prof, face, mat, rep, side) {
    const curve = new THREE.CatmullRomCurve3(pts), SEG = 10 * pts.length, RAD = 16, pos = [], uv = [], idx = [];
    let F = face.clone();
    for (let i = 0; i <= SEG; i++) {
      const t = i / SEG, c = curve.getPointAt(t), T = curve.getTangentAt(t);
      F.addScaledVector(T, -F.dot(T)).normalize();
      const S = new THREE.Vector3().crossVectors(T, F);
      for (let j = 0; j <= RAD; j++) {
        const th = j / RAD * TAU, co = Math.cos(th), si = Math.sin(th), [d, w] = prof(t, co);
        pos.push((c.x + F.x * d * co + S.x * w * si) * side, c.y + F.y * d * co + S.y * w * si, c.z + F.z * d * co + S.z * w * si);
        uv.push(t * rep, j / RAD);
      }
    }
    for (let i = 0; i < SEG; i++) for (let j = 0; j < RAD; j++) { const a = i * (RAD + 1) + j, b = a + RAD + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true;
    return m;
  }
  // a toe: a short bend toward the sole at each joint, a soft pad under each joint, then a thin curved claw
  function toe(from, dir, sole, L, r, curl, side, claw = .34) {
    const axis = new THREE.Vector3().crossVectors(dir, sole).normalize(), v = dir.clone().normalize(), p = from.clone(), pts = [p.clone()];
    const n = 4;
    for (let k = 0; k < n; k++) { v.applyAxisAngle(axis, curl / n); p.addScaledVector(v, L / n); pts.push(p.clone()); }
    const tip = [p.clone()];
    for (let k = 0; k < 3; k++) { v.applyAxisAngle(axis, .3); p.addScaledVector(v, claw / 3); tip.push(p.clone()); }
    const top = v.clone().cross(axis);     // the side away from the sole
    const pads = (t, co) => {
      const rr = lerp(r, r * .72, t), pad = co < 0 ? -co * r * .32 * Math.pow(Math.sin(t * 3 * Math.PI), 2) : 0;
      return [rr + pad, rr * .92];
    };
    return [
      limb(pts, pads, sole.clone().negate(), LEG.skin, L * .45, side),
      limb(tip, t => { const rr = r * .58 * Math.pow(1 - t, .9) + .003; return [rr, rr * .55]; }, top, LEG.claw, 1, side),
    ];
  }
  const legs = [];
  for (const side of [1, -1]) {
    const heel = surface(-2.2, Math.PI - .34).addScaledVector(surfaceNormal(-2.2, Math.PI - .34), -.32);
    const foot = surface(-4.25, Math.PI - .3).addScaledVector(surfaceNormal(-4.25, Math.PI - .3), .1);
    const leg = new THREE.Group(), held = new THREE.Group(); leg.position.set(heel.x * side, heel.y, heel.z); held.position.copy(leg.position).negate();
    leg.add(held); bird.add(leg); legs.push(leg);
    const dS = foot.clone().sub(heel).normalize(), dn = new THREE.Vector3(0, -1, 0).addScaledVector(dS, dS.y).normalize();
    // the shank: deeper than wide, thicker at both joints
    held.add(limb([heel, heel.clone().lerp(foot, .5), foot], t => {
      const j = Math.max(smooth(.2, 0, t), smooth(.8, 1, t));
      return [.15 + .045 * j, .1 + .045 * j];
    }, dn, LEG.skin, .55, side));
    // three toes, pointing down and back off the end of the shank and curled under toward the tail, a little fanned
    const out = dS.clone().multiplyScalar(.45).addScaledVector(dn, .89).normalize(), sole = dS.clone().multiplyScalar(.89).addScaledVector(dn, -.45).normalize();
    for (const [a, L, curl] of [[-.32, 1.05, 2.0], [0, 1.4, 2.1], [.34, 1.15, 2.0]])
      toe(foot, out.clone().applyAxisAngle(dS, a), sole, L, .068, curl, side).forEach(m => held.add(m));
    // and the hind toe on the back of the foot, pressed up into the feathers, its long claw closing toward the others
    const hind = dn.clone().multiplyScalar(-.55).addScaledVector(dS, .83).normalize(), hindSole = dS.clone().multiplyScalar(.55).addScaledVector(dn, .83).normalize();
    toe(foot, hind, hindSole, .8, .075, 1.4, side, .45).forEach(m => held.add(m));
  }

  // small body feathers standing a little off the skin, so the outline is soft
  let cards = [];
  function buildCards(season) {
    for (const c of cards) { bird.remove(c); c.dispose(); }
    seed = 5;
    // four sets: spotted or plain, body (green gloss) or head and neck (purple gloss)
    const sets = { contour: [], contourPlain: [], contourHead: [], contourHeadPlain: [] };
    const eyeR = surface(EYE_Z, EYE_A), shoulderPt = new THREE.Vector3(ROOT.x, ROOT.y, 1.0);
    let z = Z0 + 1.3, row = 0;
    while (z < 6.2) {
      const fw = featherSize(z), r = ringAtZ(z), C = circumference(r), n = Math.round(C / (fw * .8));
      for (let j = 0; j < n; j++) {
        // shuffled a little along and around, so the spots don't line up in rows
        const a = (j + (row % 2) * .5 + (rnd() - .5) * .7) / n * TAU, zj = z + (rnd() - .5) * fw * .45;
        const p = surface(zj, a);
        if (Math.hypot(Math.abs(p.x) - eyeR.x, p.y - eyeR.y, p.z - eyeR.z) < .4) continue;
        if (Math.hypot(Math.abs(p.x) - shoulderPt.x, p.y - shoulderPt.y, p.z - shoulderPt.z) < .8) continue;
        const nrm = surfaceNormal(zj, a), back = surface(zj - .05, a).sub(p);
        back.addScaledVector(nrm, -back.dot(nrm)).normalize();
        const lift = .05 + rnd() * .07, dir = back.clone().multiplyScalar(Math.cos(lift)).addScaledVector(nrm, Math.sin(lift));
        const up = nrm.clone().multiplyScalar(Math.cos(lift)).addScaledVector(back, -Math.sin(lift)), across = new THREE.Vector3().crossVectors(dir, up);
        const L = fw * 1.3 * (.85 + rnd() * .3), Wd = fw * (.85 + rnd() * .2);
        const m = new THREE.Matrix4().makeBasis(dir.multiplyScalar(L), up, across.multiplyScalar(Wd)).setPosition(p.addScaledVector(nrm, -.02));
        const look = plumage(a / TAU, zj, season);
        sets['contour' + (zj > 3.3 ? 'Head' : '') + (look.spot ? '' : 'Plain')].push([m, look.color, zj]);
      }
      z += fw * .5; row++;
    }
    neckCards = [];
    cards = Object.entries(sets).map(([name, list]) => {
      const im = new THREE.InstancedMesh(featherGeometry(name), featherMaterial(name), list.length);
      im.frustumCulled = false;
      list.forEach(([m, , z], i) => { const k = neckLevel(z); if (k > 0) neckCards.push([im, i, m.clone(), k]); });
      const c = new THREE.Color();
      list.forEach(([m, col], i) => { im.setMatrixAt(i, m); im.setColorAt(i, c.setRGB(col[0] / 255, col[1] / 255, col[2] / 255, THREE.SRGBColorSpace)); });
      im.castShadow = im.receiveShadow = true;
      bird.add(im);
      return im;
    });
  }

  // tail: twelve feathers in a short square fan, coverts above and below
  const tail = new THREE.Group(); tail.position.set(0, .5, -5.0); bird.add(tail);
  const tailFeathers = [];
  for (const side of [1, -1]) {
    const half = new THREE.Group(); half.scale.x = side; tail.add(half);
    for (let i = 0; i < 6; i++) {
      const p = feather('rectrix', 6.6 + .08 * i, 1.15);
      p.position.set(.08 + .13 * i, -.015 * i, 0);
      half.add(p); tailFeathers.push({ pivot: p, i });
    }
    for (let j = 0; j < 4; j++) {
      const up = feather('utc', 3.3 - .2 * j, 1.0); up.position.set(.12 + .32 * j, .55 - .03 * j, .9 - .2 * j);
      up.rotation.order = 'YZX'; up.rotation.y = Math.PI / 2 - .12 * j; up.rotation.z = -.14; half.add(up);
      const dn = feather('vent', 3.1 - .2 * j, 1.0, true); dn.position.set(.12 + .32 * j, -.6 + .03 * j, 1.0 - .2 * j);
      dn.rotation.order = 'YZX'; dn.rotation.y = Math.PI / 2 - .14 * j; dn.rotation.z = .1; half.add(dn);
    }
  }
  // scapulars: long feathers that grow from the skin of the back, above the shoulder, and lie back over the base of the wing
  for (const side of [1, -1]) for (let r = 0; r < 3; r++) for (let j = 0; j < 4; j++) {
    const z = 2.4 - .42 * j - .24 * r, a = (.6 + .14 * r + .025 * j + .012 * (r % 2)) * side;
    const p = surface(z, a), nrm = surfaceNormal(z, a);
    const back = surface(z - .05, a).sub(p), out = surface(z, a + .05 * side).sub(p);
    back.addScaledVector(nrm, -back.dot(nrm)).normalize(); out.addScaledVector(nrm, -out.dot(nrm)).normalize();
    const dir = back.multiplyScalar(Math.cos(.3)).addScaledVector(out, Math.sin(.3)).normalize().addScaledVector(nrm, .04).normalize();
    const up = nrm.clone().addScaledVector(dir, -nrm.dot(dir)).normalize(), across = new THREE.Vector3().crossVectors(dir, up);
    const mesh = new THREE.Mesh(featherGeometry('scapular'), featherMaterial('scapular'));
    mesh.matrixAutoUpdate = false; mesh.userData.kind = 'scapular';
    mesh.matrix.makeBasis(dir.multiplyScalar((2.15 - .2 * r) * (1 - .05 * j)), up, across.multiplyScalar(.8)).setPosition(p.addScaledVector(nrm, .02 + .02 * (2 - r)));
    mesh.castShadow = mesh.receiveShadow = true;
    bird.add(mesh);
  }
  const wings = [buildWing(1), buildWing(-1)];
  for (const W of wings) bird.add(W.root);

  function setSeason(season) {
    const t = paintBody(season);
    for (const key of ['map', 'normalMap', 'iridescenceMap', 'roughnessMap']) if (bodyMat[key]) bodyMat[key].dispose();
    bodyMat.map = t.map; bodyMat.normalMap = t.normal; bodyMat.iridescenceMap = t.irid; bodyMat.iridescenceThicknessMap = t.irid; bodyMat.roughnessMap = t.rough;
    bodyMat.needsUpdate = true;
    paintFeathers(season); paintBill(season); buildCards(season);
  }

  // ---- how it moves -------------------------------------------------------------------------
  // one wingbeat, p from 0 (wings up) to 1. The downstroke is a little longer than the upstroke.
  const D = .53;
  function elevAt(p) {
    p = ((p % 1) + 1) % 1;
    if (p < D) return lerp(1.0, -.85, .5 - .5 * Math.cos(Math.PI * p / D));
    return lerp(-.85, 1.0, .5 - .5 * Math.cos(Math.PI * (p - D) / (1 - D)));
  }
  // a soft rise and fall once a beat, centred on phase c: smooth everywhere, so nothing in the wing snaps
  const bump = (p, c, k) => Math.exp(k * (Math.cos(TAU * (p - c)) - 1));
  function stroke(p) {
    // the wing is not stiff: the elbow and then the hand follow the shoulder a moment late, so each beat
    // runs out along the wing like a whip: the hand trails up as the arm pulls down, and down as it lifts
    const e0 = elevAt(p), e1 = elevAt(p - .05), e2 = elevAt(p - .1);
    return {
      // as the downstroke ends the arm slows first and the hand keeps going, so the wing curls down at the tip like
      // an umbrella before it turns to come up
      elev: e0, bendE: (e1 - e0) * .3 - .12 * bump(p, .5, 3), bendW: (e2 - e1) * .55 - .3 * bump(p, .53, 3),
      // on the way up the elbow and wrist bend, about halfway (as starlings do at cruising speed), the arm first
      // and the hand a little after, so the hand is the last to open again, reaching out as the next downstroke begins
      flexA: .04 + .4 * bump(p, .74, 3.2), flexH: .04 + .5 * bump(p, .79, 3.6),
      // seen from the side the tip runs round an oval: down and well forward, the tips reaching level with the head
      // by the end of the downstroke, then back and up close to the body. The wing tilts its leading edge down to
      // pull, up to come back
      sweep: -.38 * bump(p, .44, 2.2) + .22 * bump(p, .84, 2.6), twist: .2 * bump(p, .26, 2.6) - .26 * bump(p, .76, 3),
      // the primaries part like fingers on the way up and close again for the downstroke, which carries the load;
      // and as the hand opens at the top of the beat they fan apart, gaps showing between the tips
      slot: .12 + .55 * bump(p, .8, 3.5), fan: bump(p, .97, 2.6), load: bump(p, .27, 2.8), flutter: 0,
    };
  }
  // the flight feathers are springy. They bend up under the air through the downstroke, and their tips run a moment
  // behind each turn of the wing, so a ripple spreads out across them at the top and the bottom of every beat.
  // One spring per primary (the outer ones longer and softer) and one for the secondaries.
  const FLEX = [0, 1].map(() => ({ q: new Float32Array(10), v: new Float32Array(10) }));
  const FLEX_W = Array.from({ length: 10 }, (_, k) => TAU * (k < 9 ? 31 - 1.3 * k : 34));
  const FLEX_AERO = .55, FLEX_INERT = 1.6, FLEX_Z = .32;
  const elevAcc = p => (elevAt(p + .01) - 2 * elevAt(p) + elevAt(p - .01)) / 1e-4;   // per beat², at phase p
  function flexFeathers(T, p0, p1, g, loads) {
    let dp = p1 - p0; if (dp < -.5) dp += 1;
    const flapping = state.fly === 'flap';
    const force = p => flapping
      ? [lerp(bump(p, .27, 2.8), GLIDE.load, g), (1 - g) * elevAcc(p) * (T > 0 ? (dp / T) ** 2 : FL.rate ** 2)]
      : [null, 0];
    if (T <= 0 && HOLD == null) return;                  // paused: everything stays exactly as it was
    if (T <= 0) {                                        // shown at one point of the beat: the feathers sit where the forces put them
      const [a, acc] = force(p1);
      FLEX.forEach((F, s) => { for (let k = 0; k < 10; k++) { const w = FLEX_W[k]; F.q[k] = FLEX_AERO * (a ?? loads[s]) - FLEX_INERT * acc / (w * w); F.v[k] = 0; } });
      return;
    }
    const n = Math.min(240, Math.ceil(T * 3000)), h = T / n;
    for (let j = 1; j <= n; j++) {
      const [a, acc] = force(((p0 + dp * j / n) % 1 + 1) % 1);
      FLEX.forEach((F, s) => {
        const aero = FLEX_AERO * (a ?? loads[s]);
        for (let k = 0; k < 10; k++) {
          const w = FLEX_W[k];
          F.v[k] += h * (w * w * (aero - F.q[k]) - 2 * FLEX_Z * w * F.v[k] - FLEX_INERT * acc);
          F.q[k] += h * F.v[k];
        }
      });
    }
  }
  const GLIDE = { elev: .08, bendE: .03, bendW: -.05, flexA: .08, flexH: .08, sweep: .04, twist: .04, slot: .15, fan: .35, load: .35, flutter: 1 };
  const mix = (a, b, g) => { const o = {}; for (const k in a) o[k] = lerp(a[k], b[k], g); return o; };
  // slow, smooth wandering, a different one for each k
  const wander = (t, k) => (Math.sin(t * 1.31 + k * 1.7) + .6 * Math.sin(t * 2.73 + k * 3.1) + .3 * Math.sin(t * 5.17 + k * 5.3)) / 1.9;

  function poseWing(W, s, time, F) {
    W.shoulder.rotation.set(s.twist, s.sweep, s.elev);
    const fh = s.flexA * .5, fe = s.flexA, fw = s.flexH * 1.1;
    W.hum.rotation.y = lerp(SPREAD.hum, FOLD.hum, fh);
    W.elb.rotation.y = lerp(SPREAD.elb, FOLD.elb, fe); W.elb.rotation.z = s.bendE;
    W.wri.rotation.y = lerp(SPREAD.wri, FOLD.wri, fw); W.wri.rotation.z = s.bendW;
    W.wri.rotation.x = -s.twist * .6;
    const f = { hum: fh, elb: fe, wri: fw };
    for (const q of W.feathers) {
      q.pivot.rotation.y = lerp(q.phiS, q.phiF, f[q.bone]);
      if (q.k >= 0) {                                   // primaries: fan, part on the way up, bend along their length, tremble in the airflow
        const out = q.k / 8;
        q.pivot.rotation.y -= s.fan * .07 * (out - .45) * Math.max(0, 1 - 1.6 * fw);
        q.pivot.rotation.x = s.slot * (.1 + .45 * out * out);
        q.pivot.rotation.z = s.flutter * .012 * out * Math.sin(time * 31 + q.k * 2.3);
        q.mesh.morphTargetInfluences[0] = F.q[q.k] * (.3 + .7 * out);
      } else if (q.sec) q.mesh.morphTargetInfluences[0] = F.q[9] * .35;
    }
    updateWeb(W);
  }

  // Starlings fly in bursts: a handful of quick beats, then a short glide with the wings held out, then beating again.
  // The last downstroke doesn't brake: from the top of the beat it slows evenly to a stop with the wings out, its
  // speed easing away to nothing (and the flock's birds do the same, in index.html). While it slows, ramp is how far
  // through it is, hold how long it takes, and b0 where it began.
  let beat = HOLD ?? 0, clock = 0, roll = 0;
  const STOP = .32;
  const FL = { mode: 'flap', n: 0, next: 5, hold: 0, ramp: 0, b0: 0, g: 0, rate: 11.5 };
  function flapClock(T) {
    const rate = FL.rate = 11.5 * (1 + .05 * wander(clock * .8, 1));       // about 11 beats a second, never quite steady
    if (FL.mode === 'flap') {
      beat += T * rate;
      if (beat >= 1) {
        beat -= 1; FL.n++;
        if (FL.n >= FL.next) { FL.mode = 'stop'; FL.ramp = 0; FL.b0 = beat; FL.hold = 2 * (STOP - beat) / rate; }
      }
      FL.g = 0;
    } else if (FL.mode === 'stop') {          // the last downstroke slows smoothly and the wings stay out
      const u = FL.ramp = Math.min(1, FL.ramp + T / FL.hold), uu = u * u;
      beat = FL.b0 + (STOP - FL.b0) * (2 * u - 2 * uu * u + uu * uu);   // leaves at full speed, arrives at rest, no jolt either end
      const g = Math.max(0, (u - .3) / .7); FL.g = g * g * g * (g * (g * 6 - 15) + 10);
      if (u >= 1) { FL.mode = 'hold'; FL.hold = .15 + Math.random() * .3; }
    } else if (FL.mode === 'hold') {
      FL.g = 1; FL.hold -= T;
      if (FL.hold <= 0) { FL.mode = 'go'; FL.ramp = 0; }
    } else {                                  // and the beat picks up again
      FL.ramp = Math.min(1, FL.ramp + T * 6);
      const r = FL.ramp * FL.ramp * (3 - 2 * FL.ramp);
      beat += T * rate * r; FL.g = 1 - r;
      if (beat >= 1) { beat -= 1; FL.n++; }
      if (FL.ramp >= 1) { FL.mode = 'flap'; FL.n = 0; FL.next = 6 + (Math.random() * 6 | 0); }
    }
  }

  // the rest of the bird, from slow-motion film and measurements of birds in flight:
  //  * the head holds still in the air while the body heaves and pitches with each beat, and stays level when the
  //    body banks; it turns in quick snaps (saccades) between steady looks, usually as a downstroke ends,
  //    into the turn when turning, and most snaps come with a blink
  //  * the blink is the third eyelid, a pale see-through membrane drawn across from the front corner of the eye
  //  * now and then a short flight call: the bill opens a little and closes
  //  * the tail moves with every beat, spreading a little as the wings reach forward on the downstroke; it fans in
  //    glides and turns, tips down in a turn, and twists against the roll as a bank begins and ends
  //  * the flight path rises a little through each burst of beats and sinks in the glide between
  //  * the folded legs lag each beat and hang a little lower in glides
  let prevBeat = 0, rollVel = 0, yPath = 0, yVel = 0, spreadBase = .12, legBase = 0;
  // a look: the head moves from where it was (y0, p0, t0) to the new look (ty, tp, tt), u from 0 to 1 over len seconds
  const GAZE = { yaw: 0, pitch: 0, tilt: 0, ty: 0, tp: 0, tt: 0, y0: 0, p0: 0, t0: 0, u: 1, len: .07, wait: .8 };
  const minJerk = u => u * u * u * (u * (u * 6 - 15) + 10);
  const BLINK = { t: 0, len: 0, next: 2.5 }, CALL = { t: 0, len: 0, amt: 0, next: 4 };
  const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
  const blink = len => { if (BLINK.t <= 0) BLINK.t = BLINK.len = len; };
  const _euler = new THREE.Euler(0, 0, 0, 'ZXY'), _f = new THREE.Vector3(), _c = new THREE.Vector3();

  function pose(dt) {
    const T = HOLD != null ? 0 : dt * +state.speed, fly = state.fly;
    clock += T; prevBeat = beat;
    if (fly === 'flap' && HOLD == null) flapClock(T);
    const n = k => wander(clock * .9, k);
    let L, R, asym = 0;
    if (fly === 'flap') {
      const st = stroke(beat), amp = 1 + .05 * n(1) + .035 * wander(clock * 3.7, 17);     // some beats a little deeper than others
      st.elev = .07 + (st.elev - .07) * amp;
      asym = .025 * n(16) * (1 - FL.g);                        // and a little uneven, left to right, to hold the balance
      L = mix(st, { ...GLIDE, elev: GLIDE.elev + .03 * n(2) }, FL.g); R = { ...L };
      L.elev += asym; R.elev -= asym;
    } else if (fly === 'glide') {                                // small trims all the time, never frozen
      const gl = { ...GLIDE, elev: GLIDE.elev + .04 * n(2), twist: GLIDE.twist + .03 * n(3), flexA: GLIDE.flexA + .03 * (1 + n(4)),
        flexH: GLIDE.flexH + .04 * (1 + n(5)), bendW: GLIDE.bendW + .03 * n(6) };
      L = { ...gl, elev: gl.elev + .025 * n(7) }; R = { ...gl, elev: gl.elev - .025 * n(7) };
    } else {                                                     // banking: the inner wing a little folded, the outer one reaching
      L = { ...GLIDE, flexA: .18 + .04 * n(4), flexH: .22 + .04 * n(5), elev: .02 + .03 * n(2), bendW: -.08, load: .25 };
      R = { ...GLIDE, flexA: .03, flexH: .03 + .02 * (1 + n(6)), elev: .12 + .03 * n(3), bendW: -.02 + .03 * n(7), load: .5 };
    }
    flexFeathers(T, prevBeat, beat, FL.g, [L.load, R.load]);
    poseWing(wings[0], L, clock, FLEX[0]); poseWing(wings[1], R, clock, FLEX[1]);

    // the body rides each beat: lifted by the downstroke, sinking a little on the way up, nose up as the wings pull
    const beating = fly === 'flap' ? 1 - FL.g : 0, ph = beat * TAU, gliding = fly === 'flap' ? FL.g : fly === 'glide' ? 1 : .5;
    const target = fly === 'turn' ? { roll: -.55, spread: .75 } : fly === 'glide' ? { roll: 0, spread: .28 } : { roll: 0, spread: .12 + .18 * FL.g };
    // roll and the rise and fall of the path move like springs, well damped: they ease in and settle, never kink
    const e = 1 - Math.exp(-dt * 4), rk = 4 * dt, yk = 4 * T;
    rollVel = (rollVel + 4 * rk * (target.roll - roll)) / (1 + 2 * rk + rk * rk); roll += rollVel * dt;
    yVel = (yVel + 4 * yk * ((fly === 'flap' ? (beating > .5 ? .3 : -.35) : 0) - yPath)) / (1 + 2 * yk + yk * yk); yPath += yVel * T;
    const heave = -.3 * Math.cos(ph - .3) * beating, pitchBeat = -.03 * Math.sin(ph - .6) * beating;
    const rollNow = roll + .05 * n(8) + .6 * asym;
    bird.rotation.set(pitchBeat + .02 * n(10) + .025 * gliding * (fly === 'turn' ? 0 : 1), .04 * n(9) + (fly === 'turn' ? .08 : 0), rollNow);
    bird.position.set(.2 * n(11), heave + .3 * n(12) + yPath, 0);

    // the head: steady looks, and quick snaps between them
    GAZE.wait -= T;
    const turnover = fly !== 'flap' || FL.mode !== 'flap' || (prevBeat < D && beat >= D);
    if (GAZE.wait <= 0 && turnover && HOLD == null) {
      GAZE.y0 = GAZE.yaw; GAZE.p0 = GAZE.pitch; GAZE.t0 = GAZE.tilt;
      GAZE.ty = (fly === 'turn' ? .22 : 0) + .16 * gauss(); GAZE.tp = .05 * gauss(); GAZE.tt = (Math.random() < .15 ? .22 : .06) * gauss();
      // quick, but a bigger turn takes a little longer, as a bird's do: speeding up and slowing down smoothly
      GAZE.u = 0; GAZE.len = .06 + .1 * Math.max(Math.abs(GAZE.ty - GAZE.y0), Math.abs(GAZE.tp - GAZE.p0), Math.abs(GAZE.tt - GAZE.t0));
      GAZE.wait = .35 + Math.random() * 1.4;
      if (Math.random() < .75) blink(.045 + Math.random() * .035);
    }
    if (GAZE.u < 1) {
      GAZE.u = Math.min(1, GAZE.u + T / GAZE.len);
      const m = minJerk(GAZE.u);
      GAZE.yaw = GAZE.y0 + (GAZE.ty - GAZE.y0) * m; GAZE.pitch = GAZE.p0 + (GAZE.tp - GAZE.p0) * m; GAZE.tilt = GAZE.t0 + (GAZE.tt - GAZE.t0) * m;
    }
    // held steady and level: the neck takes up most of the body's bob, pitch and roll
    headPose.t.set(0, .85 * (5.5 * pitchBeat - heave), 0);
    headPose.q.setFromEuler(_euler.set(GAZE.pitch - .85 * pitchBeat, GAZE.yaw, GAZE.tilt - .8 * rollNow, 'ZXY'));
    bendNeck();

    // blinks and calls
    BLINK.next -= T;
    if (BLINK.next <= 0) { blink(.05 + Math.random() * .04); BLINK.next = 2 + Math.random() * 5; }
    let cover = 0;
    if (BLINK.t > 0) { BLINK.t = Math.max(0, BLINK.t - T); const u = 1 - BLINK.t / BLINK.len; cover = u < .4 ? smooth(0, .4, u) : 1 - smooth(.4, 1, u); }
    CALL.next -= T;
    if (CALL.next <= 0 && HOLD == null) { CALL.t = CALL.len = .1 + Math.random() * .16; CALL.amt = .08 + Math.random() * .1; CALL.next = 3 + Math.random() * 8; }
    let open = 0;
    if (CALL.t > 0) { CALL.t = Math.max(0, CALL.t - T); open = CALL.amt * Math.sin(Math.PI * (1 - CALL.t / CALL.len)); }
    billLower.rotation.x = open; billUpper.rotation.x = -.2 * open;

    // the tail
    spreadBase += (target.spread + .04 * n(13) - spreadBase) * e;
    tail.userData.spread = spreadBase + (fly === 'flap' ? .07 * Math.max(0, Math.sin(Math.PI * Math.min(1, beat / D))) * beating : 0);
    for (const t of tailFeathers) {
      t.pivot.rotation.y = Math.PI / 2 - (.03 + tail.userData.spread * .16) * (t.i + .3);
      t.pivot.rotation.z = t.i / 5 * (.025 * gliding + .007 * Math.sin(clock * 29 + t.i * 1.9));     // outer feathers lift and tremble
    }
    tail.rotation.x = -.03 + .05 * Math.sin(ph - 1.6) * beating + .03 * n(14) - (fly === 'turn' ? .1 : 0) - .04 * (fly === 'flap' ? FL.g : 0);
    tail.rotation.z = (fly === 'turn' ? .03 : 0) - .12 * rollVel + .03 * n(15);

    // the legs
    legBase += ((fly === 'flap' ? .03 - .09 * FL.g : fly === 'glide' ? -.07 : -.1) - legBase) * e;
    for (const l of legs) l.rotation.x = legBase - .03 * Math.cos(ph - 1.1) * beating;

    // the third eyelid, cut off where its front edge has reached
    bird.updateMatrixWorld();
    for (const { lid, plane } of eyes) {
      lid.visible = cover > .002;
      if (!lid.visible) continue;
      _f.set(0, -.25, 1).normalize().transformDirection(head.matrixWorld);
      lid.getWorldPosition(_c);
      plane.setFromNormalAndCoplanarPoint(_f, _c.addScaledVector(_f, .29 * (1 - 2 * cover)));
    }
  }

  // ---- for a flock --------------------------------------------------------------------------
  // A flock draws thousands of birds, too many to move feather by feather the way the studio does. So bake()
  // records the flight once. Each part is stiff between its joints, so a pose is one matrix per part. The skin
  // of the leading edge bends, so it is kept point by point. The recording has P moments through the wingbeat,
  // then the glide, then a banked glide each way, with the wing on the inside of the turn a little folded.
  // It comes back as a float texture, plus geometry for each level of detail that points into it:
  //   lite  every feather, each a few quads                 (birds near the camera)
  //   low   only the big ones: flight feathers, tertials, greater coverts and tail   (the middle distance)
  //   far   a flat outline, its corners pinned to the same parts   (specks)
  function bake(o = {}) {
    const P = o.phases || 48, FRAMES = P + 3, RATE = 11.5;
    const rel = new THREE.Matrix4(), I4 = new THREE.Matrix4();
    const inner = { ...GLIDE, flexA: .18, flexH: .22, elev: .02, bendW: -.08, load: .25 };
    const outer = { ...GLIDE, flexA: .03, flexH: .05, elev: .12, bendW: -.02, load: .5 };

    // the springs in the flight feathers: run through a few beats until they settle into the rhythm, then record one
    const flapWas = state.fly; state.fly = 'flap'; FL.rate = RATE;
    FLEX.forEach(F => { F.q.fill(0); F.v.fill(0); });
    const T = 1 / (RATE * P), flexRec = [];
    for (let b = 0; b < 10 * P; b++) flexFeathers(T, (b % P) / P, ((b + 1) % P) / P, 0, [0, 0]);
    for (let f = 0; f < P; f++) { flexRec.push(FLEX.map(F => F.q.slice())); flexFeathers(T, f / P, ((f + 1) % P) / P, 0, [0, 0]); }
    state.fly = flapWas;
    const settle = (s, load) => { const F = FLEX[s]; for (let k = 0; k < 10; k++) { F.q[k] = FLEX_AERO * load; F.v[k] = 0; } };

    function poseFrame(f) {
      let L, R, beating = 0, ph = 0;
      const turn = f === P + 1 ? 1 : f === P + 2 ? -1 : 0;
      if (f < P) { L = R = stroke(f / P); beating = 1; ph = f / P * TAU; FLEX[0].q.set(flexRec[f][0]); FLEX[1].q.set(flexRec[f][1]); }
      else if (!turn) { L = R = GLIDE; settle(0, GLIDE.load); settle(1, GLIDE.load); }
      else { [L, R] = turn > 0 ? [inner, outer] : [outer, inner]; settle(0, L.load); settle(1, R.load); }
      poseWing(wings[0], L, 0, FLEX[0]); poseWing(wings[1], R, 0, FLEX[1]);
      const heave = -.3 * Math.cos(ph - .3) * beating, pitchBeat = -.03 * Math.sin(ph - .6) * beating;
      bird.rotation.set(pitchBeat + (f === P ? .025 : 0), 0, 0); bird.position.set(0, heave, 0);
      headPose.q.identity(); headPose.t.set(0, 0, 0); bendNeck();
      billLower.rotation.x = billUpper.rotation.x = 0;
      const spread = f < P ? .12 + .07 * Math.max(0, Math.sin(Math.PI * Math.min(1, f / P / D))) : turn ? .75 : .3;
      const gliding = f < P ? 0 : turn ? .5 : 1;
      for (const t of tailFeathers) { t.pivot.rotation.y = Math.PI / 2 - (.03 + spread * .16) * (t.i + .3); t.pivot.rotation.z = t.i / 5 * .025 * gliding; }
      tail.rotation.x = -.03 + .05 * Math.sin(ph - 1.6) * beating - (turn ? .1 : f === P ? .04 : 0);
      tail.rotation.z = .03 * turn;
      for (const l of legs) l.rotation.x = f < P ? .03 - .03 * Math.cos(ph - 1.1) : turn ? -.1 : -.06;
      bird.updateMatrixWorld(true);
      if (bird.parent) rel.copy(bird.parent.matrixWorld).invert(); else rel.copy(I4);
    }

    // ---- the parts, and what each level of detail draws for each one
    const LONG = new Set(['primary', 'secondary', 'tertial', 'rectrix']);
    const LOW = new Set(['primary', 'secondary', 'tertial', 'covert', 'rectrix']);
    const parts = [], partOf = new Map();
    const addPart = (obj, lite, low, look) => { partOf.set(obj, parts.length); parts.push({ obj, lite, low, look, M: [] }); };
    bird.traverse(obj => {
      const kind = obj.userData.kind;
      if (!obj.isMesh || obj.isInstancedMesh || !kind) return;
      const k = KIND[kind], bends = kind === 'primary' || kind === 'secondary';
      addPart(obj, featherGeometry(kind, LONG.has(kind) ? 4 : 2, 1), LOW.has(kind) ? featherGeometry(kind, bends ? 2 : 1, 1) : null,
        { src: 0, kind, gloss: k.gloss || 0, trans: k.trans || 0 });
    });
    addPart(body, bodyGeometry(36, 24), bodyGeometry(16, 12), { src: 1, gloss: 1, trans: 0 });
    for (const hinge of [billUpper, billLower]) {
      const m = hinge.children[0], upper = m.geometry.userData.upper, col = m.geometry.attributes.color, tint = [0, 0, 0];
      for (let i = 0; i < col.count; i++) { tint[0] += col.getX(i) / col.count; tint[1] += col.getY(i) / col.count; tint[2] += col.getZ(i) / col.count; }
      addPart(m, billGeometry(upper, 8, 8, 0), billGeometry(upper, 3, 4, 0), { src: 2, gloss: .4, trans: 0, tint });
    }
    for (const { eye } of eyes) addPart(eye, new THREE.SphereGeometry(.27, 8, 6), null, { src: 2, gloss: .6, trans: 0, tint: [.012, .009, .008] });
    for (const W of wings) for (const b of [W.shoulder, W.hum, W.elb, W.wri]) addPart(b, null, null, null);   // joints, for the outline

    // the leading edge's skin, coarser than the studio's
    const webC = o.webC || 12, webR = o.webR || 5;
    const webs = wings.map(() => {
      const C = webC, R = webR, g = new THREE.BufferGeometry(), idx = [];
      g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array((C + 1) * (R + 1) * 2 * 3), 3));
      for (let s = 0; s < 2; s++) for (let i = 0; i < C; i++) for (let j = 0; j < R; j++) {
        const q = s * (C + 1) * (R + 1), a = q + i * (R + 1) + j, b = a + R + 1;
        s ? idx.push(a, a + 1, b, b, a + 1, b + 1) : idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
      g.setIndex(idx);
      return { geom: g, C, R };
    });
    const perWeb = (webC + 1) * (webR + 1) * 2, WV = perWeb * 2;

    // ---- record
    const stride = parts.length * 4 + WV * 2, TW = 2048, TH = Math.ceil(FRAMES * stride / TW);
    const data = new Float32Array(TW * TH * 4);
    const put = (texel, a, b, c, d) => { const o4 = texel * 4; data[o4] = a; data[o4 + 1] = b; data[o4 + 2] = c; data[o4 + 3] = d; };
    const flexOf = [];
    for (let f = 0; f < FRAMES; f++) {
      poseFrame(f);
      for (const p of parts) p.M.push(new THREE.Matrix4().multiplyMatrices(rel, p.obj.matrixWorld));
      flexOf.push(parts.map(p => p.obj.morphTargetInfluences ? p.obj.morphTargetInfluences[0] || 0 : 0));
      const v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3();
      wings.forEach((W, w) => {
        updateWeb(W, webs[w]);
        const g = webs[w].geom; g.computeVertexNormals();
        const M = new THREE.Matrix4().multiplyMatrices(rel, W.root.matrixWorld); nm.getNormalMatrix(M);
        const pa = g.attributes.position, na = g.attributes.normal;
        for (let i = 0; i < perWeb; i++) {
          v.fromBufferAttribute(pa, i).applyMatrix4(M); n.fromBufferAttribute(na, i).applyMatrix3(nm).normalize();
          const t = f * stride + parts.length * 4 + (w * perWeb + i) * 2;
          put(t, v.x, v.y, v.z, 0); put(t + 1, n.x, n.y, n.z, 0);
        }
      });
    }
    // each part's matrix splits into a stiff move (written to the texture) and its own fixed stretch (baked into
    // its points), so the card can use one matrix for both the points and their normals
    const G = P;          // the glide: the pose everything else is measured from
    parts.forEach((p, i) => {
      const M = p.M[G], e = M.elements;
      const c0 = new THREE.Vector3(e[0], e[1], e[2]), c1 = new THREE.Vector3(e[4], e[5], e[6]), c2 = new THREE.Vector3(e[8], e[9], e[10]);
      const det = c0.dot(new THREE.Vector3().crossVectors(c1, c2));
      const x = c0.clone().normalize(), y = c1.clone().addScaledVector(x, -c1.dot(x)).normalize(), z = new THREE.Vector3().crossVectors(x, y).multiplyScalar(Math.sign(det));
      const R0 = new THREE.Matrix4().makeBasis(x, y, z).setPosition(e[12], e[13], e[14]);
      p.K = new THREE.Matrix4().multiplyMatrices(R0.clone().invert(), M);
      p.flip = det < 0;
      const Kinv = p.K.clone().invert();
      p.R = p.M.map(m => new THREE.Matrix4().multiplyMatrices(m, Kinv));
      p.R.forEach((m, f) => {
        const r = m.elements, t = f * stride + i * 4;
        for (let row = 0; row < 3; row++) put(t + row, r[row], r[row + 4], r[row + 8], r[row + 12]);
        put(t + 3, flexOf[f][i], 0, 0, 0);
      });
    });

    // ---- the feather pictures, packed into one sheet (and one for the undersides)
    const kinds = [...new Set(parts.filter(p => p.look && p.look.src === 0).map(p => p.look.kind))];
    const AW = 512, PAD = 8, rect = {};
    let ax = PAD, ay = PAD, rowH = 0;
    for (const name of kinds.sort((a, b) => KIND[b].th - KIND[a].th)) {
      const k = KIND[name];
      if (ax + k.tw + PAD > AW) { ax = PAD; ay += rowH + PAD; rowH = 0; }
      rect[name] = [ax, ay, k.tw, k.th]; ax += k.tw + PAD; rowH = Math.max(rowH, k.th);
    }
    const AH = Math.ceil((ay + rowH + PAD) / 64) * 64;
    const [atlasMap, AM] = canvas2d(AW, AH), [atlasUnder, AU] = canvas2d(AW, AH);
    for (const name of kinds) {
      const [x, y] = rect[name], m = featherMaterial(name);
      AM.drawImage(m.map.image, x, y); AU.drawImage(m.userData.under.value.image, x, y);
    }

    // ---- one merged geometry per level of detail
    function merged(which) {
      const pos = [], nrm = [], uv = [], part = [], bendP = [], bendN = [], look = [], tint = [], idx = [];
      const v = new THREE.Vector3(), nm = new THREE.Matrix3(), k3 = new THREE.Matrix3();
      parts.forEach((p, pi) => {
        const g = p[which]; if (!g) return;
        const base = pos.length / 3, K = p.K; nm.getNormalMatrix(K); k3.setFromMatrix4(K);
        const PA = g.attributes.position, NA = g.attributes.normal, UA = g.attributes.uv;
        const MP = g.morphAttributes.position && g.morphAttributes.position[0], MN = g.morphAttributes.normal && g.morphAttributes.normal[0];
        const r = p.look.src === 0 ? rect[p.look.kind] : null, t = p.look.tint || [0, 0, 0];
        for (let i = 0; i < PA.count; i++) {
          v.fromBufferAttribute(PA, i).applyMatrix4(K); pos.push(v.x, v.y, v.z);
          v.fromBufferAttribute(NA, i).applyMatrix3(nm).normalize(); nrm.push(v.x, v.y, v.z);
          if (MP) { v.fromBufferAttribute(MP, i).applyMatrix3(k3); bendP.push(v.x, v.y, v.z); v.fromBufferAttribute(MN, i).applyMatrix3(nm); bendN.push(v.x, v.y, v.z); }
          else { bendP.push(0, 0, 0); bendN.push(0, 0, 0); }
          let u = UA ? UA.getX(i) : 0, w = UA ? UA.getY(i) : 0;
          if (r) { u = (r[0] + u * r[2]) / AW; w = 1 - (r[1] + (1 - w) * r[3]) / AH; }
          uv.push(u, w); part.push(pi); look.push(p.look.src, p.look.gloss, p.look.trans, 0); tint.push(...t);
        }
        const ix = g.index.array;
        for (let i = 0; i < ix.length; i += 3) p.flip ? idx.push(base + ix[i], base + ix[i + 2], base + ix[i + 1]) : idx.push(base + ix[i], base + ix[i + 1], base + ix[i + 2]);
      });
      // the skin: its points come from the texture; position is unused
      const every = which === 'lite' ? 1 : 2, rows = which === 'lite' ? null : [0, 2, webR];
      wings.forEach((W, w) => {
        const C = webC, R = webR, base = pos.length / 3, js = rows || [...Array(R + 1).keys()], is = [];
        for (let i = 0; i <= C; i += every) is.push(i);
        if (is[is.length - 1] !== C) is.push(C);
        const at = {};
        for (let s = 0; s < 2; s++) for (const i of is) for (const j of js) {
          at[s + ',' + i + ',' + j] = pos.length / 3;
          pos.push(0, 0, 0); nrm.push(0, 1, 0); bendP.push(0, 0, 0); bendN.push(0, 0, 0);
          uv.push(i / C * 16, j / R * 2.5); part.push(-1 - (w * perWeb + (s * (C + 1) + i) * (R + 1) + j)); look.push(3, .5, 0, 0); tint.push(0, 0, 0);
        }
        const flip = W.root.scale.x < 0;
        for (let s = 0; s < 2; s++) for (let a = 0; a + 1 < is.length; a++) for (let b = 0; b + 1 < js.length; b++) {
          const A = at[s + ',' + is[a] + ',' + js[b]], B = at[s + ',' + is[a + 1] + ',' + js[b]], A1 = at[s + ',' + is[a] + ',' + js[b + 1]], B1 = at[s + ',' + is[a + 1] + ',' + js[b + 1]];
          const tri = s ? [A, A1, B, B, A1, B1] : [A, B, A1, B, B1, A1];
          for (let q = 0; q < 6; q += 3) flip ? idx.push(tri[q], tri[q + 2], tri[q + 1]) : idx.push(tri[q], tri[q + 1], tri[q + 2]);
        }
      });
      const F = a => new Float32Array(a);
      return { position: F(pos), normal: F(nrm), uv: F(uv), part: F(part), bendP: F(bendP), bendN: F(bendN), look: F(look), tint: F(tint),
        index: pos.length / 3 > 65535 ? new Uint32Array(idx) : new Uint16Array(idx) };
    }

    // ---- the far outline: flat triangles, each corner pinned to a part, so it flaps like the bird it stands for
    function outline() {
      poseFrame(G);
      const pos = [], part = [], v = new THREE.Vector3();
      const pin = (obj, x, y, z) => {                  // a point on obj, in its own frame
        const i = partOf.get(obj);
        v.set(x, y, z).applyMatrix4(obj.matrixWorld).applyMatrix4(rel).applyMatrix4(parts[i].R[G].clone().invert());
        return [v.x, v.y, v.z, i];
      };
      const tip = m => pin(m, 1, 0, 0), along = (m, t, z) => pin(m, t, 0, z);
      const tri = (...c) => { for (const q of c) { pos.push(q[0], q[1], q[2]); part.push(q[3]); } };
      const quad = (a, b, c, d) => { tri(a, b, c); tri(b, d, c); };
      for (const W of wings) {
        const side = W.root.scale.x, fs = W.feathers, kindOf = q => q.mesh.userData.kind;
        const prim = k => W.primaries[k].mesh, sec = fs.filter(q => q.sec).map(q => q.mesh), ter = fs.filter(q => kindOf(q) === 'tertial').map(q => q.mesh);
        const lead = W.lead.map(l => pin(l.bone, l.at.x, l.at.y, l.at.z));
        const trail = [pin(body, ROOT.x * side * .9, ROOT.y, ROOT.z - 2.6), tip(ter[0]), tip(sec[8]), tip(sec[4]), tip(sec[0]), tip(prim(0)), tip(prim(2))];
        for (let i = 0; i + 1 < lead.length; i++) quad(lead[i], lead[i + 1], trail[i], trail[i + 1]);
        const p8 = prim(8);
        quad(lead[6], along(p8, .45, .27), trail[6], tip(prim(4)));
        quad(along(p8, .45, .27), along(p8, .75, .2), tip(prim(4)), tip(prim(6)));
        tri(along(p8, .75, .2), tip(p8), tip(prim(6)));
      }
      // the body from above, bill to tail
      const B = (z, s) => { const r = ringAtZ(z); return pin(body, r[1] * s * .95, r[4], z); };
      const billTip = pin(billUpper.children[0], 0, billGape(1), BILL.z1);
      tri(billTip, B(6.3, -1), B(6.3, 1));
      const Z = [6.3, 4.6, 2.6, .1, -2.5, -4.8];
      for (let i = 0; i + 1 < Z.length; i++) quad(B(Z[i], -1), B(Z[i], 1), B(Z[i + 1], -1), B(Z[i + 1], 1));
      const rx = tailFeathers.filter(t => t.i === 5).map(t => t.pivot.children[0]), rm = tailFeathers.filter(t => t.i === 0).map(t => t.pivot.children[0]);
      quad(B(-4.8, -1), B(-4.8, 1), tip(rx[1]), tip(rx[0]));
      tri(tip(rx[1]), tip(rx[0]), tip(rm[0]));
      return { position: new Float32Array(pos), part: new Float32Array(part) };
    }

    const lite = merged('lite'), low = merged('low'), far = outline();
    poseFrame(G);
    const sp = wings[0].primaries[8].mesh.localToWorld(new THREE.Vector3(1, 0, 0)).applyMatrix4(rel);
    return {
      P, FRAMES, RATE, stride, TW, TH, data, parts: parts.length, webVerts: WV,
      lite, low, far, span: 2 * Math.abs(sp.x),
      atlas: { map: atlasMap, under: atlasUnder }, bodyMap: bodyMat.map, webMap: WEB_MAT.map,
    };
  }

  return {
    bird, pose, setSeason, bake, FL, wings, state, head, tail,
    get beat() { return beat; }, set beat(v) { beat = prevBeat = v; },
  };
}
