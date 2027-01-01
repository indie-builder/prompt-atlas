export const SOUND_STORAGE_KEY = "prompt-atlas-sound";

let audioContext: AudioContext | null = null;
let soundEnabledCache: boolean | null = null;

export function loadSoundEnabled(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const enabled = window.localStorage.getItem(SOUND_STORAGE_KEY) === "true";
    soundEnabledCache = enabled;
    return enabled;
  } catch {
    soundEnabledCache = false;
    return false;
  }
}

export function isSoundEnabled(): boolean {
  if (soundEnabledCache === null) {
    return loadSoundEnabled();
  }
  return soundEnabledCache;
}

export function saveSoundEnabled(enabled: boolean): void {
  soundEnabledCache = enabled;
  if (typeof window === "undefined") return;
  try {
    if (enabled) {
      window.localStorage.setItem(SOUND_STORAGE_KEY, "true");
    } else {
      window.localStorage.removeItem(SOUND_STORAGE_KEY);
    }
  } catch {
    return;
  }
}

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined" || !("AudioContext" in window)) return null;
  try {
    if (!audioContext) {
      audioContext = new window.AudioContext();
    }
    if (audioContext.state === "suspended") {
      void audioContext.resume().catch(() => {});
    }
    return audioContext;
  } catch {
    return null;
  }
}

function scheduleTone(
  ctx: AudioContext,
  options: {
    type: OscillatorType;
    startFreq: number;
    endFreq: number;
    startOffset: number;
    duration: number;
    peakGain: number;
  },
): void {
  const now = ctx.currentTime + options.startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = options.type;
  osc.frequency.setValueAtTime(options.startFreq, now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(40, options.endFreq), now + options.duration);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(
    options.peakGain,
    now + Math.min(0.008, options.duration * 0.25),
  );
  gain.gain.exponentialRampToValueAtTime(0.0001, now + options.duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + options.duration + 0.01);
}

export function playTick(force = false): void {
  if (!force && !isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  scheduleTone(ctx, {
    type: "triangle",
    startFreq: 760,
    endFreq: 420,
    startOffset: 0,
    duration: 0.036,
    peakGain: 0.035,
  });
}

export function playCopy(): void {
  if (!isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  scheduleTone(ctx, {
    type: "sine",
    startFreq: 587,
    endFreq: 659,
    startOffset: 0,
    duration: 0.055,
    peakGain: 0.04,
  });
  scheduleTone(ctx, {
    type: "sine",
    startFreq: 880,
    endFreq: 988,
    startOffset: 0.048,
    duration: 0.07,
    peakGain: 0.038,
  });
}

export function playHeart(): void {
  if (!isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  scheduleTone(ctx, {
    type: "sine",
    startFreq: 523,
    endFreq: 784,
    startOffset: 0,
    duration: 0.085,
    peakGain: 0.048,
  });
  scheduleTone(ctx, {
    type: "triangle",
    startFreq: 1046,
    endFreq: 1175,
    startOffset: 0.052,
    duration: 0.065,
    peakGain: 0.024,
  });
}

export function playBoop(): void {
  if (!isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  scheduleTone(ctx, {
    type: "square",
    startFreq: 340,
    endFreq: 620,
    startOffset: 0,
    duration: 0.07,
    peakGain: 0.022,
  });
}

export function playLucky(): void {
  if (!isSoundEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  const notes = [523, 659, 784, 1046];
  notes.forEach((freq, idx) => {
    scheduleTone(ctx, {
      type: "sine",
      startFreq: freq,
      endFreq: freq * 1.02,
      startOffset: idx * 0.045,
      duration: 0.085,
      peakGain: 0.036,
    });
  });
}
