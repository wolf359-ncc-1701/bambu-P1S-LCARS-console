/* lcars-motion.js: motion primitives for LCARS consoles. Load after lcars-core.js.
   What a mature display teaches: continuous motion (rotation, sweeps, scans, pulses) belongs to the compositor, as CSS or Web
   Animations on transform, opacity and filter, so it stays smooth at 60+ Hz and costs the main thread nothing. JavaScript is for
   discrete state changes (a light flips, a row refreshes, a panel opens) and for sequencing. Everything here returns the
   animation or a duration in ms, takes an optional scope `sc` (ctx.sc of a module) and cancels with it, and honours
   prefers-reduced-motion (final states are applied, nothing loops).

   LCARS.motion
     Continuous, per node:
       spin(node, { period = 6, axis = 'Y', from = 0, to = 360, delay })   loop a rotation; on flat SVG, axis 'Y' reads as a
                                                                          flip (width = |cos|), which is how a helix rung turns
       sway(node, { tx, ty, rx, ry, rz, scale, period = 12, ease, delay })  slow back-and-forth between two poses (3D on HTML)
       scan(node, { dx, dy, period = 12, delay })                          linear back-and-forth travel
       pulse(node, { from = .35, to = 1, period = 2.4, ease, delay })       opacity breathing
     Staged reveal:
       ghost(nodes, { opacity = .2 })              dim and desaturate at once (no transition)
       ignite(node, { flare = 2, ms = 420 })        snap to full with a brightness flare that decays
       powerOn(nodes, { step = [60, 160], order = 'sequence' | 'random' | 'center', ghost = true, sc }) -> total ms
       draw(paths, { dur = [500, 1400], stagger = [0, 900], order = 'random', fill = false, sc }) -> total ms
                                                  stroke-draw reveal using pathLength; filled shapes fade their fill in
     3D hero:
       hero(parent, x, y, w, h, { perspective = 1100, origin }) -> { fo, root, box, svg, g }
                                                  an SVG-in-HTML box inside the stage; draw into `g`, animate `box`
       tilt(box, from, to, { ms = 3200, ease, sc }) -> ms     pose = { x, y, z, rx, ry, rz, s }
     Misc: glow(node, color, px), stagger(n, [min, max], order) -> delays */
(function () {
  'use strict';
  const L = window.LCARS, R = L.R, REDUCED = L.REDUCED;
  const live = new Set();

  document.addEventListener('visibilitychange', () => live.forEach((a) => { try { document.hidden ? a.pause() : a.play(); } catch (e) { /* finished */ } }));

  /* Keeps the animation registered (paused while the page is hidden) and cancels it with its scope. */
  function own(anim, sc) {
    if (!anim) return anim;
    live.add(anim);
    const done = () => live.delete(anim);
    anim.addEventListener('finish', done); anim.addEventListener('cancel', done);
    if (sc && sc.onClear) sc.onClear(() => { try { anim.cancel(); } catch (e) { /* gone */ } });
    return anim;
  }
  const ok = (n) => n && typeof n.animate === 'function' && !REDUCED;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const box = (n) => { n.style.transformBox = 'fill-box'; n.style.transformOrigin = n.style.transformOrigin || 'center'; };
  const list = (x) => (Array.isArray(x) ? x : x instanceof NodeList || x instanceof HTMLCollection ? [...x] : [x]).filter(Boolean);

  function spin(node, o = {}) {
    if (!ok(node)) return null;
    box(node);
    const per = (o.period ?? 6) * 1000, ax = o.axis || 'Y';
    return own(node.animate([{ transform: `rotate${ax}(${o.from ?? 0}deg)` }, { transform: `rotate${ax}(${o.to ?? 360}deg)` }], { duration: per, iterations: Infinity, easing: 'linear', delay: o.delay ?? -rnd(0, per) }), o.sc);
  }
  const pose = (p, s) => `translate3d(${s * (p.tx || 0)}px, ${s * (p.ty || 0)}px, 0) rotateX(${s * (p.rx || 0)}deg) rotateY(${s * (p.ry || 0)}deg) rotateZ(${s * (p.rz || 0)}deg) scale(${1 + s * (p.scale || 0)})`;
  function sway(node, o = {}) {
    if (!ok(node)) return null;
    if (node instanceof SVGElement) box(node);
    const per = (o.period ?? 12) * 1000;
    return own(node.animate([{ transform: pose(o, -1) }, { transform: pose(o, 1) }], { duration: per, iterations: Infinity, direction: 'alternate', easing: o.ease || 'ease-in-out', delay: o.delay ?? -rnd(0, per) }), o.sc);
  }
  function scan(node, o = {}) {
    if (!ok(node)) return null;
    const per = (o.period ?? 12) * 1000;
    return own(node.animate([{ transform: 'translate(0, 0)' }, { transform: `translate(${o.dx || 0}px, ${o.dy || 0}px)` }], { duration: per, iterations: Infinity, direction: 'alternate', easing: 'linear', delay: o.delay ?? -rnd(0, per) }), o.sc);
  }
  function pulse(node, o = {}) {
    if (!ok(node)) return null;
    const per = (o.period ?? 2.4) * 1000;
    return own(node.animate([{ opacity: o.from ?? .35 }, { opacity: o.to ?? 1 }], { duration: per, iterations: Infinity, direction: 'alternate', easing: o.ease || 'ease-in-out', delay: o.delay ?? -rnd(0, per) }), o.sc);
  }

  function ghost(nodes, o = {}) {
    if (REDUCED) return;                                  // reduced motion: content stays in its final state
    list(nodes).forEach((n) => { n.style.transition = 'none'; n.style.opacity = String(o.opacity ?? .2); n.style.filter = 'saturate(.2) brightness(.85)'; });
  }
  function ignite(node, o = {}) {
    if (!node) return 0;
    const ms = o.ms || 420;
    node.style.transition = 'none'; node.style.opacity = ''; node.style.filter = '';
    if (ok(node)) own(node.animate([{ filter: `brightness(${o.flare || 2}) saturate(1.5)` }, { filter: 'brightness(1) saturate(1)' }], { duration: ms, easing: 'ease-out' }), o.sc);
    return ms;
  }
  function stagger(n, [a, b] = [60, 160], order = 'sequence') {
    const idx = [...Array(n).keys()];
    if (order === 'random') idx.sort(() => Math.random() - .5);
    if (order === 'center') idx.sort((i, j) => Math.abs(i - (n - 1) / 2) - Math.abs(j - (n - 1) / 2));
    let t = 0; const out = new Array(n);
    idx.forEach((i) => { out[i] = t; t += rnd(a, b); });
    return out;
  }
  function powerOn(nodes, o = {}) {
    const ns = list(nodes), delays = stagger(ns.length, o.step, o.order);
    if (o.ghost !== false) ghost(ns, o);
    const sc = o.sc;
    ns.forEach((n, i) => { const f = () => ignite(n, o); sc ? sc.after(delays[i], f) : setTimeout(f, REDUCED ? 0 : delays[i]); });
    return Math.max(0, ...delays) + (o.ms || 420);
  }

  function draw(paths, o = {}) {
    const ps = list(paths), [d0, d1] = o.dur || [500, 1400], [s0, s1] = o.stagger || [0, 900], delays = stagger(ps.length, [s0 / Math.max(1, ps.length / 6), s1 / Math.max(1, ps.length / 6)], o.order || 'random');
    let total = 0;
    ps.forEach((p, i) => {
      if (!ok(p) || !p.setAttribute) return;
      const dur = rnd(d0, d1);
      p.setAttribute('pathLength', '1'); p.style.strokeDasharray = '1 2'; p.style.strokeDashoffset = '1';
      const filled = o.fill && p.getAttribute('fill') && p.getAttribute('fill') !== 'none';
      if (filled) p.style.fillOpacity = '0';
      const a = p.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: dur, delay: delays[i], easing: 'ease-out', fill: 'forwards' });
      own(a, o.sc);
      a.addEventListener('finish', () => { p.style.strokeDasharray = ''; p.style.strokeDashoffset = ''; if (filled) own(p.animate([{ fillOpacity: 0 }, { fillOpacity: 1 }], { duration: 500, easing: 'ease-out' }), o.sc); p.style.fillOpacity = ''; });
      total = Math.max(total, delays[i] + dur);
    });
    return total;
  }

  /* A box in the stage that can be turned in 3D. Draw into result.g (an svg group in a w x h coordinate system with its
     origin at the box's top left); animate result.box. */
  function hero(parent, x, y, w, h, o = {}) {
    const fo = L.el('foreignObject', { x, y, width: w, height: h, style: 'overflow:visible;pointer-events:none' }, parent);
    const root = document.createElement('div');
    root.style.cssText = `width:${w}px;height:${h}px;perspective:${o.perspective || 1100}px;perspective-origin:50% 50%;overflow:visible`;
    const bx = document.createElement('div');
    bx.style.cssText = `width:${w}px;height:${h}px;transform-style:preserve-3d;will-change:transform;transform-origin:${o.origin || '50% 50%'}`;
    const svg = document.createElementNS(L.NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`); svg.setAttribute('width', w); svg.setAttribute('height', h);
    svg.style.cssText = 'display:block;overflow:visible;pointer-events:none';
    bx.appendChild(svg); root.appendChild(bx); fo.appendChild(root);
    return { fo, root, box: bx, svg, g: L.g(svg) };
  }
  const T = (p = {}) => `translate3d(${p.x || 0}px, ${p.y || 0}px, ${p.z || 0}px) rotateX(${p.rx || 0}deg) rotateY(${p.ry || 0}deg) rotateZ(${p.rz || 0}deg) scale(${p.s ?? 1})`;
  function tilt(node, from, to, o = {}) {
    const ms = o.ms || 3200;
    node.style.transform = T(to);
    if (ok(node)) own(node.animate([{ transform: T(from) }, { transform: T(to) }], { duration: ms, easing: o.ease || 'cubic-bezier(.3,0,.1,1)' }), o.sc);
    return ms;
  }
  function glow(node, color = 'var(--c4)', px = 6) { node.style.filter = `drop-shadow(0 0 ${px}px ${color})`; return node; }

  L.motion = { spin, sway, scan, pulse, ghost, ignite, powerOn, draw, hero, tilt, glow, stagger, own };
})();
