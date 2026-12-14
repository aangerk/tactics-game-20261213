// WebAudio synth: every sound is generated here — no audio files.
// A slow ember-drone chord loop under the battle, and short shaped blips
// for select / move / strike / crit / heal / nova / victory / defeat.

let ctx = null, master = null, muted = false, musicTimer = null, chordStep = 0;

function ensure() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);
  return true;
}

function tone(freq, dur, { type = 'sine', vol = 0.2, slide = 0, delay = 0 } = {}) {
  if (!ensure()) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator(), g = ctx.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(master);
  osc.start(t0); osc.stop(t0 + dur + 0.05);
}

function noise(dur, { vol = 0.15, freq = 1200, delay = 0 } = {}) {
  if (!ensure()) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const filter = ctx.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = freq;
  const g = ctx.createGain(); g.gain.value = vol;
  src.connect(filter).connect(g).connect(master);
  src.start(t0);
}

// D-minor ember progression: Dm – Bb – F – A, low strings + a sparse bell.
const CHORDS = [[146.8, 220, 293.7], [116.5, 174.6, 233.1], [174.6, 220, 349.2], [110, 164.8, 277.2]];
function playChord() {
  if (!ctx || muted) return;
  const chord = CHORDS[chordStep++ % CHORDS.length];
  for (const f of chord) tone(f, 3.8, { type: 'triangle', vol: 0.045 });
  tone(chord[2] * 2, 1.6, { type: 'sine', vol: 0.03, delay: 1.1 });
}

export const audio = {
  unlock() { if (ensure() && !musicTimer) { playChord(); musicTimer = setInterval(playChord, 4000); } },
  toggleMute() {
    muted = !muted;
    if (master) master.gain.value = muted ? 0 : 0.5;
    return muted;
  },
  get muted() { return muted; },
  select() { tone(660, 0.08, { type: 'triangle', vol: 0.08 }); },
  move() { noise(0.12, { vol: 0.05, freq: 500 }); },
  swing() { noise(0.14, { vol: 0.12, freq: 2200 }); },
  hit() { tone(150, 0.16, { type: 'square', vol: 0.1, slide: -70 }); noise(0.1, { vol: 0.1, freq: 900 }); },
  crit() { tone(880, 0.22, { type: 'sawtooth', vol: 0.1, slide: 500 }); noise(0.2, { vol: 0.14, freq: 3000 }); },
  miss() { noise(0.16, { vol: 0.07, freq: 3400 }); },
  heal() { [523, 659, 784].forEach((f, i) => tone(f, 0.3, { type: 'sine', vol: 0.09, delay: i * 0.09 })); },
  nova() { noise(0.5, { vol: 0.22, freq: 400 }); tone(90, 0.5, { type: 'sawtooth', vol: 0.12, slide: -40 }); },
  shield() { tone(392, 0.25, { type: 'triangle', vol: 0.1 }); tone(587, 0.3, { type: 'triangle', vol: 0.08, delay: 0.08 }); },
  death() { tone(220, 0.5, { type: 'triangle', vol: 0.12, slide: -140 }); },
  levelup() { [440, 554, 659, 880].forEach((f, i) => tone(f, 0.28, { type: 'triangle', vol: 0.1, delay: i * 0.1 })); },
  turn() { tone(440, 0.14, { type: 'triangle', vol: 0.09 }); tone(587, 0.18, { type: 'triangle', vol: 0.09, delay: 0.12 }); },
  victory() { [293, 370, 440, 587, 740].forEach((f, i) => tone(f, 0.55, { type: 'triangle', vol: 0.12, delay: i * 0.16 })); },
  defeat() { [293, 277, 233, 146].forEach((f, i) => tone(f, 0.7, { type: 'triangle', vol: 0.12, delay: i * 0.24 })); },
};
