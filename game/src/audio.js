// Generated sound only — no audio files. A low engine oscillator tracks
// the player's speed, filtered noise hisses while drifting, and short
// beeps mark the countdown, the start and the finish.

export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let skidGain = null;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch {
      return false;
    }
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
    engineOsc.start();

    const noiseLen = ctx.sampleRate;
    const buffer = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 900;
    skidGain = ctx.createGain();
    skidGain.gain.value = 0;
    noise.connect(band).connect(skidGain).connect(ctx.destination);
    noise.start();
    return true;
  }

  function beep(freq, seconds, gain = 0.12, delay = 0) {
    if (!ensure() || muted) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'square';
    osc.frequency.value = freq;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + seconds);
    osc.connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + seconds);
  }

  return {
    unlock() {
      if (ensure() && ctx.state === 'suspended') ctx.resume();
    },
    setMuted(m) {
      muted = m;
      if (engineGain) engineGain.gain.value = 0;
      if (skidGain) skidGain.gain.value = 0;
    },
    get muted() {
      return muted;
    },
    engine(speedRatio, drifting, racing) {
      if (!ctx || muted) return;
      const t = ctx.currentTime;
      engineOsc.frequency.setTargetAtTime(55 + speedRatio * 190, t, 0.05);
      engineGain.gain.setTargetAtTime(racing ? 0.035 + speedRatio * 0.03 : 0, t, 0.08);
      skidGain.gain.setTargetAtTime(drifting ? 0.05 : 0, t, 0.06);
    },
    countdownBeep(final) {
      beep(final ? 880 : 440, final ? 0.35 : 0.16, 0.14);
    },
    scrape() {
      beep(120, 0.09, 0.1);
    },
    finishJingle() {
      beep(523, 0.14, 0.12, 0);
      beep(659, 0.14, 0.12, 0.13);
      beep(784, 0.22, 0.12, 0.26);
      beep(1046, 0.34, 0.12, 0.4);
    },
  };
}
