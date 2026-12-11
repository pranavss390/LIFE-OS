/**
 * Ambient soundscapes synthesised with the Web Audio API — no audio files needed.
 * Each layer returns a stop() function.
 */

export type AmbientKind = "rain" | "hearth" | "ocean" | "drone";

let ctx: AudioContext | null = null;

export function audioCtx() {
  if (!ctx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new AC();
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

function noiseBuffer(c: AudioContext, kind: "white" | "pink" | "brown") {
  const len = c.sampleRate * 4;
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  let b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    if (kind === "white") data[i] = w * 0.4;
    else if (kind === "brown") {
      last = (last + 0.02 * w) / 1.02;
      data[i] = last * 3.2;
    } else {
      b0 = 0.99765 * b0 + w * 0.099046;
      b1 = 0.963 * b1 + w * 0.2965164;
      b2 = 0.57 * b2 + w * 1.0526913;
      data[i] = (b0 + b1 + b2 + w * 0.1848) * 0.12;
    }
  }
  return buf;
}

function loopSource(c: AudioContext, buf: AudioBuffer) {
  const s = c.createBufferSource();
  s.buffer = buf;
  s.loop = true;
  return s;
}

export function startAmbient(kind: AmbientKind, volume: number) {
  const c = audioCtx();
  const out = c.createGain();
  out.gain.value = 0;
  out.gain.linearRampToValueAtTime(volume, c.currentTime + 1.5);
  out.connect(c.destination);
  const nodes: AudioScheduledSourceNode[] = [];
  let timer: ReturnType<typeof setInterval> | null = null;

  if (kind === "rain") {
    const src = loopSource(c, noiseBuffer(c, "pink"));
    const hp = c.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 600;
    const lp = c.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 7000;
    src.connect(hp).connect(lp).connect(out);
    nodes.push(src);
  }

  if (kind === "ocean") {
    const src = loopSource(c, noiseBuffer(c, "brown"));
    const lp = c.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 900;
    const swell = c.createGain();
    swell.gain.value = 0.55;
    const lfo = c.createOscillator();
    lfo.frequency.value = 0.09;
    const lfoDepth = c.createGain();
    lfoDepth.gain.value = 0.45;
    lfo.connect(lfoDepth).connect(swell.gain);
    src.connect(lp).connect(swell).connect(out);
    nodes.push(src, lfo);
  }

  if (kind === "hearth") {
    const src = loopSource(c, noiseBuffer(c, "brown"));
    const lp = c.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 400;
    src.connect(lp).connect(out);
    nodes.push(src);
    // Crackles: tiny bursts of bandpassed white noise at random intervals
    const crackleBuf = noiseBuffer(c, "white");
    timer = setInterval(() => {
      if (Math.random() > 0.55) return;
      const s = c.createBufferSource();
      s.buffer = crackleBuf;
      const bp = c.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 1500 + Math.random() * 3000;
      const g = c.createGain();
      const t = c.currentTime;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.6 + Math.random() * 0.8, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04 + Math.random() * 0.06);
      s.connect(bp).connect(g).connect(out);
      s.start(t, Math.random() * 3, 0.12);
    }, 120);
  }

  if (kind === "drone") {
    // Soft singing-bowl drone on a low F with gentle beating partials
    [87.3, 174.6, 175.4, 261.9, 349.2].forEach((f, i) => {
      const o = c.createOscillator();
      o.type = "sine";
      o.frequency.value = f;
      const g = c.createGain();
      g.gain.value = [0.35, 0.22, 0.18, 0.08, 0.05][i];
      o.connect(g).connect(out);
      nodes.push(o);
    });
  }

  nodes.forEach((n) => n.start());

  return {
    setVolume(v: number) {
      out.gain.setTargetAtTime(v, c.currentTime, 0.2);
    },
    stop() {
      if (timer) clearInterval(timer);
      const t = c.currentTime;
      out.gain.cancelScheduledValues(t);
      out.gain.setValueAtTime(out.gain.value, t);
      out.gain.linearRampToValueAtTime(0, t + 0.8);
      setTimeout(() => {
        nodes.forEach((n) => {
          try {
            n.stop();
          } catch {}
        });
        out.disconnect();
      }, 900);
    },
  };
}

/** A struck bell — used at the start/end of sessions and on Pomodoro transitions. */
export function chime(strength = 1) {
  const c = audioCtx();
  const t = c.currentTime;
  const master = c.createGain();
  master.gain.value = 0.25 * strength;
  master.connect(c.destination);
  [[528, 1], [1056, 0.4], [1584, 0.18], [2640, 0.08]].forEach(([f, a]) => {
    const o = c.createOscillator();
    o.frequency.value = f;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(a, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 4);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + 4.1);
  });
}
