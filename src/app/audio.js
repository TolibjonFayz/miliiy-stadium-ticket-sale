// Stadium sound from real crowd recordings only (no synthesis).
// Recordings: "Free Crowd Cheering Sounds" by Gregor Quendel, CC-BY 4.0 (see public/audio/README.txt).
//  - ambience + chatter: two endless layers, crossfaded so the loop point is never heard
//  - rhythmic cheering: fades in while the home side attacks
//  - strong cheering: the goal roar, loud
const FILES = ['crowd_ambience', 'crowd_chatter', 'crowd_rhythm', 'goal_roar', 'goal_roar2'];

export function createCrowdAudio() {
  let ctx, master, bed, started = false, muted = true, level = 0.3;
  const buf = {};
  let rhythmGain = null, rhythmOn = false;

  const now = () => ctx.currentTime;

  /** Endless layer from one recording: overlapping copies with 3 s crossfades. */
  function loopLayer(b, gainValue, offset = 0) {
    const out = ctx.createGain(); out.gain.value = gainValue; out.connect(bed);
    const X = 3;
    let t = now() + 0.05, first = true;
    const schedule = () => {
      const s = ctx.createBufferSource(); s.buffer = b;
      const g = ctx.createGain(); s.connect(g).connect(out);
      const off = first ? offset % (b.duration - 2 * X) : 0, len = b.duration - off;
      g.gain.setValueAtTime(first ? 1 : 0.0001, t);
      if (!first) g.gain.linearRampToValueAtTime(1, t + X);
      g.gain.setValueAtTime(1, t + len - X); g.gain.linearRampToValueAtTime(0.0001, t + len);
      s.start(t, off); first = false;
      t += len - X;
      setTimeout(schedule, Math.max(0, (t - now() - 6) * 1000)); // schedule well ahead (background tabs throttle timers)
    };
    schedule();
    return out;
  }

  async function load(name) {
    const r = await fetch(`audio/${name}.mp3`);
    return ctx.decodeAudioData(await r.arrayBuffer());
  }

  async function start() {
    if (started) return; started = true;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 2.5; comp.attack.value = 0.05; comp.release.value = 0.4;
    master.connect(comp).connect(ctx.destination);
    bed = ctx.createGain(); bed.connect(master);
    apply();
    await Promise.all(FILES.map(async (f) => { try { buf[f] = await load(f); } catch (e) { console.warn('[milliy] audio', f, e); } }));
    if (buf.crowd_ambience) loopLayer(buf.crowd_ambience, 0.85);
    if (buf.crowd_chatter) loopLayer(buf.crowd_chatter, 0.55, 11);
    if (buf.crowd_rhythm) { rhythmGain = loopLayer(buf.crowd_rhythm, 0.0001); }
  }

  function apply() {
    if (!ctx) return;
    master.gain.cancelScheduledValues(now());
    master.gain.setTargetAtTime(muted ? 0 : level, now(), 0.5);
    if (!muted && ctx.state === 'suspended') ctx.resume();
  }

  return {
    get muted() { return muted; },
    setMuted(m) { muted = m; if (!m) start(); apply(); },
    setLevel(l) { level = l; apply(); },
    /** home side attacking: rhythmic cheering rises */
    attack(on) {
      if (!rhythmGain || on === rhythmOn) return; rhythmOn = on;
      rhythmGain.gain.cancelScheduledValues(now());
      rhythmGain.gain.setTargetAtTime(on ? 0.7 : 0.0001, now(), on ? 1.5 : 2.5);
    },
    /** Mexican wave passing: the rhythmic cheering rises for a while (real recording) */
    swell(amount = 0.6, dur = 6) {
      if (!ctx || !rhythmGain || rhythmOn) return;
      const g = rhythmGain.gain, t = now();
      g.cancelScheduledValues(t); g.setTargetAtTime(amount, t, 0.8); g.setTargetAtTime(0.0001, t + dur, 1.5);
    },
    goal() {
      if (!ctx) return;
      const b = Math.random() < 0.5 ? buf.goal_roar : buf.goal_roar2 || buf.goal_roar;
      if (!b) return;
      const s = ctx.createBufferSource(); s.buffer = b;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, now()); g.gain.linearRampToValueAtTime(1.6, now() + 0.25);
      g.gain.setValueAtTime(1.6, now() + b.duration - 4); g.gain.linearRampToValueAtTime(0.0001, now() + b.duration);
      s.connect(g).connect(master); s.start();
      // the bed dips under the roar, then comes back
      bed.gain.cancelScheduledValues(now()); bed.gain.setTargetAtTime(0.35, now(), 0.3); bed.gain.setTargetAtTime(1, now() + b.duration - 5, 2);
      if (rhythmGain) { rhythmOn = false; rhythmGain.gain.setTargetAtTime(0.0001, now(), 1); }
    },
  };
}
