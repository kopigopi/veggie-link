let context: AudioContext | null = null;
export function playSound(kind: 'match' | 'win' | 'tap', enabled: boolean) {
  if (!enabled) return;
  try {
    context ??= new AudioContext();
    if (context.state === 'suspended') void context.resume().catch(() => {});
    const notes = kind === 'win' ? [523, 659, 784, 1047] : kind === 'match' ? [659, 880] : [440];
    notes.forEach((frequency, i) => {
      const oscillator = context!.createOscillator(), gain = context!.createGain();
      const start = context!.currentTime + i * 0.08;
      oscillator.type = 'sine'; oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.09, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.18);
      oscillator.connect(gain); gain.connect(context!.destination);
      oscillator.start(start); oscillator.stop(start + 0.2);
    });
  } catch { /* Audio is optional. */ }
}
