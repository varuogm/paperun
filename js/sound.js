const sound = (() => {
  let audio, master, engine, wind, noise;
  const buffers = new Map();
  let voice;
  let running = false;
  let beat = 0;
  let nextBeat = 0;
  let nextUpdate = 0;
  const melody = [293.66, 369.99, 440, 554.37, 493.88, 440, 369.99, 329.63];

  function initialize() {
    audio = new AudioContext();
    master = audio.createGain();
    master.gain.value = 0;
    master.connect(audio.destination);
    noise = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
    const samples = noise.getChannelData(0);
    for (let index = 0; index < samples.length; index++) samples[index] = Math.random() * 2 - 1;
    const filter = audio.createBiquadFilter();
    filter.frequency.value = 155;
    const level = audio.createGain();
    level.gain.value = .037;
    engine = audio.createOscillator();
    engine.type = 'sawtooth';
    engine.frequency.value = 46;
    engine.connect(filter).connect(level).connect(master);
    engine.start();
    const air = audio.createBufferSource();
    air.buffer = noise;
    air.loop = true;
    const cutoff = audio.createBiquadFilter();
    cutoff.frequency.value = 670;
    wind = audio.createGain();
    wind.gain.value = .02;
    air.connect(cutoff).connect(wind).connect(master);
    air.start();
  }

  function unlock() {
    if (!window.AudioContext) return Promise.resolve(false);
    if (!audio) initialize();
    if (!audio) return Promise.resolve(false);
    return audio.state === 'suspended' ? audio.resume() : Promise.resolve();
  }

  function play(enabled, restart = false) {
    if (!enabled || restart) silenceVoice();
    if (!window.AudioContext) return;
    if (restart) beat = 0;
    if (enabled && !audio) initialize();
    if (!audio) return;
    running = enabled;
    if (enabled && audio.state === 'suspended') void audio.resume();
    master.gain.setTargetAtTime(enabled ? .82 : 0, audio.currentTime, .016);
    nextBeat = audio.currentTime + .06;
    nextUpdate = 0;
  }

  function voiceBuffer(resident, mood) {
    const key = `${resident}/${mood}`;
    if (buffers.has(key)) return buffers.get(key);
    const pcm = atob(reactions[resident.toLowerCase()][mood]);
    const buffer = audio.createBuffer(1, pcm.length / 2, reactions.sampleRate);
    const data = buffer.getChannelData(0);
    for (let sample = 0; sample < data.length; sample++) {
      const value = pcm.charCodeAt(sample * 2) | (pcm.charCodeAt(sample * 2 + 1) << 8);
      data[sample] = (value >= 32768 ? value - 65536 : value) / 32768;
    }
    buffers.set(key, buffer);
    return buffer;
  }

  function silenceVoice() {
    if (!voice) return;
    const previous = voice;
    voice = null;
    const now = audio.currentTime;
    previous.level.gain.setTargetAtTime(0, now, .008);
    previous.source.stop(now + .04);
    previous.onEnd?.();
    if (running) master.gain.setTargetAtTime(.82, now, .09);
  }

  function say(resident, mood, onEnd) {
    if (!window.AudioContext) return 0;
    if (!audio) initialize();
    if (!audio) return 0;
    silenceVoice();
    const source = audio.createBufferSource();
    source.buffer = voiceBuffer(resident, mood);
    const level = audio.createGain();
    level.gain.value = .93;
    source.connect(level).connect(audio.destination);
    const start = audio.currentTime + (running ? .06 : 0);
    if (running) master.gain.setTargetAtTime(.36, start, .04);
    voice = {source, start, level, onEnd};
    source.onended = () => {
      source.disconnect();
      level.disconnect();
      if (voice?.source !== source) return;
      voice = null;
      if (running) master.gain.setTargetAtTime(.82, audio.currentTime, .09);
      onEnd?.();
    };
    source.start(start);
    return source.buffer.duration;
  }

  function sayAsync(resident, mood, onEnd) {
    return unlock().then(() => {
      if (!audio) return 0;
      return say(resident, mood, onEnd);
    }).catch(() => 0);
  }

  function voiceLevel() {
    if (!voice) return 0;
    const data = voice.source.buffer.getChannelData(0);
    const first = Math.floor((audio.currentTime - voice.start) * reactions.sampleRate);
    if (first < 0 || first >= data.length) return 0;
    const end = Math.min(data.length, first + Math.floor(reactions.sampleRate * .04));
    let sum = 0;
    for (let sample = first; sample < end; sample++) sum += data[sample] ** 2;
    return Math.min(1, Math.sqrt(sum / (end - first)) * 6);
  }

  function envelope(volume, at, duration) {
    const gain = audio.createGain();
    gain.gain.setValueAtTime(.0001, at);
    gain.gain.exponentialRampToValueAtTime(volume, at + .009);
    gain.gain.exponentialRampToValueAtTime(.0001, at + duration);
    gain.connect(master);
    return gain;
  }

  function note(start, end, volume, length, delay = 0, type = 'sine') {
    const at = audio.currentTime + delay;
    const voice = audio.createOscillator();
    voice.type = type;
    voice.frequency.setValueAtTime(start, at);
    voice.frequency.exponentialRampToValueAtTime(end, at + length * .8);
    voice.connect(envelope(volume, at, length));
    voice.start(at);
    voice.stop(at + length);
  }

  function rustle(low, high, volume, length, delay = 0) {
    const at = audio.currentTime + delay;
    const source = audio.createBufferSource();
    source.buffer = noise;
    const filter = audio.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(low, at);
    filter.frequency.exponentialRampToValueAtTime(high, at + length);
    source.connect(filter).connect(envelope(volume, at, length));
    source.start(at, Math.random());
    source.stop(at + length);
  }

  function ride(velocity, chain) {
    if (!running || audio.currentTime < nextUpdate) return;
    const now = audio.currentTime;
    nextUpdate = now + .04;
    const rush = chain >= 3;
    engine.frequency.setTargetAtTime(32 + velocity * 6.2 + 2 * Math.sin(now * 13), now, .1);
    wind.gain.setTargetAtTime(.009 + velocity ** 2 * .00086, now, .1);
    if (nextBeat < now) nextBeat = now;
    while (nextBeat <= now + .115) {
      const delay = nextBeat - now;
      const tick = beat % 16;
      if (tick === 0 || tick === 10 || (rush && tick === 6)) note(144, 48, .113, .22, delay);
      if (tick === 4 || tick === 12) {
        note(310, 178, .058, .135, delay);
        rustle(1250, 450, .066, .09, delay);
      }
      if (chain > 0 && tick % 4 === 2) rustle(7000, 4300, .029, .085, delay);
      const pluck = chain > 0 && (tick === 0 || tick === 7 || tick === 12);
      if (pluck || (rush && tick % 4 === 2)) {
        const pitch = melody[(Math.floor(beat / 16) * 3 + Math.floor(tick / 2)) % melody.length];
        note(pitch * 1.014, pitch, .044, .38, delay, 'triangle');
        note(pitch * 2, pitch * 2, .013, .19, delay);
      }
      beat++;
      nextBeat += rush ? .12 : .15;
    }
  }

  function eventCue(id) {
    if (!running) return;
    if (id === 'dog') {
      for (const delay of [0, .205]) {
        note(398, 119, .092, .145, delay, 'sawtooth');
        rustle(660, 220, .14, .15, delay);
      }
    } else if (id === 'auto') {
      for (const pitch of [395,495]) note(pitch, pitch * .95, .038, .26, 0, 'triangle');
    } else {
      const pitch = id === 'spray' ? 4900 : 1170;
      rustle(pitch, pitch * .42, .13, .8);
      rustle(pitch * .78, pitch * .6, .11, .83, .38);
    }
  }

  function launch(cinematic) {
    if (!running) return;
    rustle(2600, 5400, .2, .09);
    rustle(1900, 310, .29, .28, .075);
    if (cinematic) {
      note(132, 48, .16, .72, .11);
      rustle(390, 3300, .17, 1.1, .18);
    }
  }

  function passBy() {
    if (!running) return;
    note(133, 73, .046, .84, 0, 'triangle');
    rustle(530, 1440, .066, .46);
    rustle(1250, 340, .096, .69, .32);
  }

  function streetCue(district) {
    if (!running) return;
    if (district % 2) {
      for (const delay of [0, .15]) note(508, 480, .04, .18, delay, 'triangle');
    } else {
      note(2400, 3450, .023, .16);
      note(3150, 2150, .02, .22, .18);
    }
  }

  function landing(paper, chain, complete) {
    if (!running) return;
    if (!paper?.hit) {
      note(210, 82, .1, .32, 0, 'triangle');
      rustle(610, 240, .17, .26);
    } else {
      if (paper.special || paper.streetBonus) {
        note(1046.5, 1046.5, .066, .23, .24);
        note(1568, 1568, .056, .36, .34);
      }
      if (paper.kind === 'hook' || paper.kind === 'rail') {
        note(1590, 1390, .088, .21);
        note(2230, 2150, .066, .16, .04);
      } else {
        note(175, 62, .14, .13);
        rustle(2800, 630, .18, paper.kind === 'slide' ? .38 : .16, .06);
      }
      const pitch = [440, 554.37, 659.25, 880][Math.min(chain, 3)];
      note(pitch, pitch, .085, .31, .075, 'triangle');
      if (chain) note(pitch * 1.5, pitch * 1.5, .068, .35, .165);
      if (chain === 3) note(pitch * 2, pitch * 2, .052, .51, .265);
    }
    if (complete) [440, 554.37, 659.25, 880, 1108.73].forEach((pitch, index) => {
      note(pitch, pitch, .092, .43, .39 + index * .104, 'triangle');
    });
  }

  return {play, unlock, ride, launch, eventCue, streetCue, landing, passBy, say, sayAsync, silenceVoice, voiceLevel};
})();
