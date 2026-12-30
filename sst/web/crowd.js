// The spectators' voices, made in code with Web Audio: a low murmur through the
// round, a roar with clapping and whistles for a goal and a groan for a miss.
function createCrowdSound(audio, out = audio.destination) {
  const master = audio.createGain();
  master.gain.value = 0;  // silent until the round is running
  master.connect(out);

  // Soft noise is the raw material: many voices together sound much like it.
  const noise = audio.createBuffer(1, audio.sampleRate * 3, audio.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0, last = 0; i < data.length; i++) {
    last = last * 0.82 + (Math.random() * 2 - 1) * 0.18;
    data[i] = last * 2.6;
  }

  const gain = (value, to = master) => {
    const node = audio.createGain();
    node.gain.value = value;
    node.connect(to);
    return node;
  };
  const filter = (type, frequency, q, to) => {
    const node = audio.createBiquadFilter();
    node.type = type;
    node.frequency.value = frequency;
    node.Q.value = q;
    node.connect(to);
    return node;
  };
  function play(to, at = audio.currentTime, seconds = null, rate = 1) {
    const source = audio.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    source.playbackRate.value = rate;
    source.connect(to);
    source.start(at, Math.random() * 2);
    if (seconds) source.stop(at + seconds);
    return source;
  }

  // The murmur: two bands of voices that slowly swell and fade.
  for (const [frequency, level, speed] of [[420, 0.07, 0.23], [1100, 0.035, 0.37]]) {
    const band = gain(level);
    play(filter("bandpass", frequency, 0.8, band), audio.currentTime, null, 0.9);
    const swell = audio.createOscillator(), depth = audio.createGain();
    swell.frequency.value = speed;
    depth.gain.value = level * 0.35;
    swell.connect(depth).connect(band.gain);
    swell.start();
  }

  // A rise and fall in loudness.
  function shape(node, peak, rise, hold, fall) {
    const now = audio.currentTime;
    node.gain.setValueAtTime(0.001, now);
    node.gain.exponentialRampToValueAtTime(peak, now + rise);
    node.gain.setValueAtTime(peak, now + rise + hold);
    node.gain.exponentialRampToValueAtTime(0.001, now + rise + hold + fall);
  }

  function cheer(strength = 1) {
    const now = audio.currentTime, roar = gain(0.001);
    shape(roar, 0.45 * strength, 0.25, 0.9 * strength, 2.2);
    for (const [frequency, q] of [[750, 0.7], [1500, 1.1], [2600, 1.6]]) {
      const band = filter("bandpass", frequency, q, roar);
      play(band, now, 4);
      band.frequency.setValueAtTime(frequency * 0.8, now);  // the pitch of a shout rises
      band.frequency.linearRampToValueAtTime(frequency * 1.12, now + 0.5);
    }
    const hands = filter("highpass", 1800, 0.7, master);
    for (let i = 0; i < 110 * strength; i++) {  // separate claps
      const at = now + 0.3 + Math.random() * 2.4, clap = gain(0.001, hands);
      clap.gain.setValueAtTime(0.14 * strength, at);
      clap.gain.exponentialRampToValueAtTime(0.001, at + 0.04);
      play(clap, at, 0.05, 1.6);
    }
    for (const [delay, pitch] of [[0.35, 2100], [0.9, 2450]]) {  // whistles
      const whistle = audio.createOscillator(), level = gain(0.001);
      whistle.frequency.setValueAtTime(pitch, now + delay);
      whistle.frequency.linearRampToValueAtTime(pitch * 1.25, now + delay + 0.18);
      whistle.frequency.linearRampToValueAtTime(pitch * 0.95, now + delay + 0.45);
      level.gain.setValueAtTime(0.001, now + delay);
      level.gain.exponentialRampToValueAtTime(0.035 * strength, now + delay + 0.05);
      level.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.5);
      whistle.connect(level);
      whistle.start(now + delay);
      whistle.stop(now + delay + 0.55);
    }
  }

  function groan() {
    const now = audio.currentTime, level = gain(0.001);
    shape(level, 0.3, 0.2, 0.2, 1.1);
    const band = filter("bandpass", 520, 1.4, level);
    play(band, now, 1.6, 0.85);
    band.frequency.setValueAtTime(620, now);
    band.frequency.linearRampToValueAtTime(260, now + 1.4);  // a falling "ohh"
  }

  let level = 0;
  function set(value) {
    if (value === level) return;
    level = value;
    master.gain.setTargetAtTime(value, audio.currentTime, 0.12);
  }

  return { cheer, groan, set };
}
