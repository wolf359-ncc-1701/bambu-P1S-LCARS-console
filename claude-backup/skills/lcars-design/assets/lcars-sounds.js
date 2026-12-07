/* lcars-sounds.js: sampled console sounds, mapped onto the moments a console reacts.
   Load after lcars-core.js, then call LCARS.sfx.attach(app, { base: 'sounds/' }).
   The mapping follows how a well-made fan console uses sound:
   - every press gets a short beep, pitch-varied so repeats never sound identical;
   - opening a module answers with an acknowledgement, then a processing sound as it builds;
   - red alert is a sequence: a long warning, then the klaxon loop, rotating through the
     recommended red-alert tracks between activations;
   File choices follow the user's sound library readme (recommended events, responses,
   alarm3 / alert24 for alarms, and the recommended red-alert set).
   - an idle, unmuted console lets out a faint random blip now and then.
   Sound only plays after the user enables it (LCARS.audio.on), and only while the page is visible. */
(function () {
  'use strict';
  const L = window.LCARS;
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const rand = (a, b) => a + Math.random() * (b - a);

  const MAP = {
    press: { files: ['response/computerbeep_4', 'response/computerbeep_21', 'response/computerbeep_34', 'response/computerbeep_44', 'response/computerbeep_46', 'response/computerbeep_54', 'event/keyok1'], vol: .5, rate: [.92, 1.12] },
    toggle: { files: ['response/computerbeep_1', 'event/input_ok_4'], vol: .5, rate: [.95, 1.08] },
    open: { files: ['response/computerbeep_42', 'response/computerbeep_20', 'response/computerbeep_43', 'response/computerbeep_55', 'response/computerbeep_73', 'response/computerbeep_75'], vol: .55 },
    processing: { files: ['event/processing2', 'event/processing4', 'event/processing3'], vol: .35 },
    home: { files: ['event/input_ok_3_clean'], vol: .5 },
    deny: { files: ['response/denybeep3', 'response/denybeep1'], vol: .5 },
    page: { files: ['event/scrshow'], vol: .5 },
    scroll: { files: ['event/scrscroll1'], vol: .4 },
    zoom: { files: ['response/computer_work_beep'], vol: .5 },
    autoOn: { files: ['response/computerbeep_24'], vol: .5 },
    handback: { files: ['response/computerbeep_50', 'response/computerbeep_51'], vol: .5 },
    powerUp: { files: ['response/computer_activate'], vol: .45 },
    warning: { files: ['response/consolewarning'], vol: .4 },
    critical: { files: ['event/critical'], vol: .4 },
    ready: { files: ['event/input_ok_3_clean'], vol: .5 },
    message: { files: ['event/incoming_message'], vol: .45 },
    alertWarn: { files: ['alert/alert24'], vol: .65 },
    alertOff: { files: ['alert/alarm03'], vol: .55 },
    klaxon: { files: ['redalert/tng_red_alert2', 'redalert/voy_redalert', 'redalert/voy_intruder_alert', 'redalert/tng_nemesis_intruder_alert'], vol: .55 },
    blueAlert: { files: ['redalert/voybluealert'], vol: .5 },
    blip: { files: ['event/keyok2', 'event/keyok3', 'event/keyok4', 'response/computerbeep_74'], vol: [.12, .28], rate: [.83, 1.2] },
    'voice:diagnostic': { files: ['voice/diagnosticcomplete_ep'], vol: .7 },
    'voice:library': { files: ['voice/accessinglibrarycomputerdata_clean'], vol: .7 },
    'voice:verified': { files: ['voice/commandcodesverified_ep'], vol: .7 },
    'voice:affirmative': { files: ['voice/affirmative1_ep'], vol: .7 },
    'voice:sif': { files: ['voice/warningstructuralintegrity_ep'], vol: .7 },
    'voice:shields': { files: ['voice/warningprimaryshieldsfailing_ep'], vol: .7 },
    'voice:unable': { files: ['voice/unabletocomply'], vol: .7 },
  };

  const sfx = { base: 'sounds/', ready: false, map: MAP, cache: new Map(), klaxon: null, klaxonIdx: Math.floor(Math.random() * 4), timers: new Set() };
  const can = () => L.audio.on && !document.hidden;

  function src(f) { return `${sfx.base}${f}.mp3`; }
  function preload() { Object.values(MAP).forEach((m) => m.files.forEach((f) => { if (!sfx.cache.has(f)) { const a = new Audio(src(f)); a.preload = 'auto'; sfx.cache.set(f, a); } })); }

  /* Plays one sound of an event. Pitch varies with playback rate (pitch is not preserved, as on
     a real console). Returns the element, or null when sound is off. */
  function play(name, o = {}) {
    if (!can()) return null;
    const m = MAP[name]; if (!m) return null;
    const f = o.file || pick(m.files), base = sfx.cache.get(f);
    const a = base ? base.cloneNode() : new Audio(src(f));
    const v = Array.isArray(m.vol) ? rand(m.vol[0], m.vol[1]) : m.vol ?? .5;
    a.volume = Math.max(0, Math.min(1, v * (o.gain ?? 1)));
    if (m.rate) { a.preservesPitch = false; a.mozPreservesPitch = false; a.playbackRate = rand(m.rate[0], m.rate[1]); }
    a.play().catch(() => {});
    return a;
  }
  const later = (ms, fn) => { const t = setTimeout(() => { sfx.timers.delete(t); fn(); }, ms); sfx.timers.add(t); };

  function alertOn() {
    play('alertWarn');
    later(2300, () => {
      stopKlaxon();
      /* Rotate through the klaxons so consecutive alerts never sound the same */
      const f = MAP.klaxon.files[sfx.klaxonIdx % MAP.klaxon.files.length]; sfx.klaxonIdx++;
      const a = play('klaxon', { file: f }); if (!a) return;
      a.loop = true; sfx.klaxon = a;
    });
  }
  function stopKlaxon() { if (sfx.klaxon) { sfx.klaxon.pause(); sfx.klaxon = null; } }
  function alertOff() { sfx.timers.forEach(clearTimeout); sfx.timers.clear(); stopKlaxon(); play('alertOff'); }

  /* Wires the console's events to sounds. The synthesised chirps in lcars-kit become a fallback
     only, used when a sound file fails to load. */
  function attach(app, opts = {}) {
    sfx.base = opts.base || sfx.base; preload(); sfx.ready = true;
    const synth = L.audio.chirp; L.audio.chirp = () => {}; sfx.synth = synth;
    /* Named cues from a page (LCARS.audio.play('door', seq, len, vol)) use a sample when the map has one;
       anything else goes to the page's own LCARS.audio.load samples or its synthesised tone, so cues without a sample are never silenced.
       'alert' is skipped because the alert sounds are driven by the app's alert event. */
    L.audio.synth = synth; const play0 = L.audio.play;
    L.audio.play = (name, seq, len, vol) => { if (!L.audio.on || name === 'alert') return; if (MAP[name]) play(name); else play0(name, seq, len, vol); };
    let booted = false;
    app.on((e, v) => {
      /* The acknowledgement follows the press after about 0.4 s, then processing as the module builds */
      if (e === 'module') { if (!booted) { booted = true; return; } later(rand(380, 480), () => play('open')); later(rand(1100, 1700), () => play('processing')); }
      else if (e === 'page') play('page');
      else if (e === 'zoom') play('zoom');
      else if (e === 'alert') (v ? alertOn : alertOff)();
    });
    app.auto.on((mode) => { if (mode === 'active') play('autoOn'); });
    document.addEventListener('lc-handback', () => play('handback'));
    /* Presses: any element marked as a button, captured before handlers run */
    (opts.root || app.svg).addEventListener('pointerdown', (e) => { if (e.target.closest && e.target.closest('.btn,[role=button],button')) play('press'); }, true);
    /* System events speak for themselves: cautions warn, alerts sound critical (throttled) */
    let lastWarn = 0;
    if (opts.sys) opts.sys.on((n, s) => { const t = performance.now(); if (t - lastWarn < 6000) return; if (s === 'alert') { play('critical'); lastWarn = t; } else if (s === 'caution') { play('warning'); lastWarn = t; } });
    /* Ambient: a faint random blip every 6-20 s while unmuted and visible */
    const blip = () => { play('blip'); setTimeout(blip, rand(6000, 20000)); };
    setTimeout(blip, rand(6000, 20000));
    document.addEventListener('visibilitychange', () => { if (document.hidden) stopKlaxon(); });
    return sfx;
  }

  Object.assign(sfx, { play, attach, alertOn, alertOff, stopKlaxon });
  L.sfx = sfx;
})();
