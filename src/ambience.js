export function installAmbience(button) {
  let context;
  button.onclick = async () => {
    button.disabled = true;
    try {
      if (!context) {
        context = new AudioContext();
        const buffer = context.createBuffer(1, context.sampleRate * 5, context.sampleRate);
        const samples = buffer.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
        const wind = context.createBufferSource();
        wind.buffer = buffer;
        wind.loop = true;
        const filter = context.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 390;
        const gain = context.createGain();
        gain.gain.value = .13;
        wind.connect(filter).connect(gain).connect(context.destination);
        wind.start();
      }
      if (button.getAttribute('aria-pressed') === 'true') await context.suspend();
      else await context.resume();
      button.setAttribute('aria-pressed', String(context.state === 'running'));
    } catch {
      button.textContent = 'Ambience unavailable';
    } finally {
      button.disabled = false;
    }
  };
}
