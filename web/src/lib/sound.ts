// Optional interface sounds (UI-REDESIGN-PROMPT A.3): a two-note chime when a search finishes
// and a low blip on an error. Off by default, switched on in the menu, synthesised with Web
// Audio (no files), and the audio context only ever starts inside a user gesture.
import { useSyncExternalStore } from "react";

export const SOUND_KEY = "fieldbook.sound";
export type SoundId = "done" | "error";

let ctx: AudioContext | null = null;
const listeners = new Set<() => void>();

function read(): boolean {
  try {
    return localStorage.getItem(SOUND_KEY) === "on";
  } catch {
    return false;
  }
}

let enabled = read();

export function soundEnabled() {
  return enabled;
}

/** Called from the switch's press handler: that press is the gesture that unlocks audio. */
export function setSoundEnabled(next: boolean) {
  enabled = next;
  try {
    localStorage.setItem(SOUND_KEY, next ? "on" : "off");
  } catch {
    // not saved; it still applies to this visit
  }
  if (next) unlockAudio();
  listeners.forEach((listener) => listener());
}

export function unlockAudio() {
  if (typeof window === "undefined" || typeof window.AudioContext !== "function") return;
  ctx ??= new window.AudioContext();
  if (ctx.state === "suspended") void ctx.resume();
}

function tone(at: number, frequency: number, length: number, type: OscillatorType, volume: number) {
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.value = frequency;
  // Soft attack and release: no click, no peak.
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(volume, at + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  osc.connect(gain).connect(ctx.destination);
  osc.start(at);
  osc.stop(at + length + 0.02);
}

/** Plays a sound only when the viewer switched sounds on and audio was unlocked. */
export function playSound(id: SoundId) {
  if (!enabled || !ctx || ctx.state !== "running") return;
  const now = ctx.currentTime;
  if (id === "done") {
    tone(now, 1046.5, 0.16, "sine", 0.08);
    tone(now + 0.11, 1318.5, 0.24, "sine", 0.07);
  } else {
    tone(now, 220, 0.18, "triangle", 0.07);
  }
}

export function useSoundEnabled(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => enabled,
    () => false,
  );
}
