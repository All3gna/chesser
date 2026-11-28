// Synthesized Web Audio API sound effects for GrandSquare

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContextCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioContextCtor) {
      audioCtx = new AudioContextCtor();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export type ChessSoundType = 'move' | 'capture' | 'check' | 'castle' | 'gameover' | 'puzzle-pass' | 'puzzle-fail';

export function playChessSound(type: ChessSoundType, enabled: boolean): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;

  const playTone = (
    freqStart: number,
    freqEnd: number,
    duration: number,
    oscType: OscillatorType,
    gainPeak: number,
    delay = 0
  ) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = oscType;
    osc.frequency.setValueAtTime(freqStart, now + delay);
    osc.frequency.exponentialRampToValueAtTime(Math.max(freqEnd, 20), now + delay + duration);

    gain.gain.setValueAtTime(0.001, now + delay);
    gain.gain.linearRampToValueAtTime(gainPeak, now + delay + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + delay + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + delay);
    osc.stop(now + delay + duration + 0.02);
  };

  switch (type) {
    case 'move':
      playTone(220, 110, 0.065, 'triangle', 0.14);
      break;
    case 'capture':
      playTone(170, 65, 0.095, 'sawtooth', 0.15);
      playTone(340, 140, 0.05, 'triangle', 0.08);
      break;
    case 'castle':
      playTone(210, 115, 0.06, 'triangle', 0.12, 0);
      playTone(250, 130, 0.06, 'triangle', 0.12, 0.075);
      break;
    case 'check':
      playTone(540, 440, 0.14, 'sine', 0.14);
      playTone(720, 580, 0.12, 'triangle', 0.08, 0.03);
      break;
    case 'puzzle-pass':
      playTone(523.25, 523.25, 0.1, 'sine', 0.12, 0);
      playTone(659.25, 659.25, 0.14, 'sine', 0.14, 0.09);
      break;
    case 'puzzle-fail':
      playTone(210, 150, 0.16, 'sawtooth', 0.1);
      break;
    case 'gameover':
      playTone(392, 392, 0.14, 'sine', 0.12, 0);
      playTone(493.88, 493.88, 0.14, 'sine', 0.12, 0.11);
      playTone(587.33, 587.33, 0.24, 'sine', 0.14, 0.22);
      break;
  }
}
