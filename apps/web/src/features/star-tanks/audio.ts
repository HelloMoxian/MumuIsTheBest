import { audioFocus } from "../../shared/audio/audio-focus";
import { getAudioSnapshot } from "../../shared/audio/audio-store";
import type { Sound } from "./engine";
import { WIDTH } from "./maps";

// Original one-shots baked once into short mono buffers. Each combines a
// swept resonator and band-limited noise. No decoding or network on a hit.
// start Hz, end Hz, seconds, noise mix, amplitude, noise low-pass
const voices: Record<Sound, [number, number, number, number, number, number]> = {
  shoot: [325, 58, 0.14, 0.44, 0.32, 0.46],
  enemy: [190, 43, 0.14, 0.52, 0.1, 0.33],
  bolt: [1800, 110, 0.24, 0.65, 0.18, 0.83],
  laser: [1400, 95, 0.31, 0.07, 0.17, 0.3],
  fire: [140, 32, 0.38, 0.89, 0.32, 0.38],
  seek: [240, 830, 0.28, 0.4, 0.14, 0.22],
  hit: [184, 94, 0.12, 0.43, 0.22, 0.4],
  boom: [123, 28, 0.68, 0.84, 0.53, 0.24],
  power: [420, 1280, 0.28, 0.04, 0.17, 0.25],
  clear: [300, 1220, 0.57, 0.12, 0.2, 0.17],
  hurt: [220, 49, 0.24, 0.52, 0.28, 0.37],
  fail: [290, 42, 0.55, 0.18, 0.22, 0.18],
  speed: [115, 720, 0.41, 0.3, 0.21, 0.22],
  switch: [670, 370, 0.08, 0.11, 0.12, 0.46],
  heal: [490, 760, 0.36, 0.04, 0.16, 0.1],
  drop: [930, 610, 0.11, 0.14, 0.12, 0.28],
  shield: [800, 1220, 0.18, 0.04, 0.12, 0.24],
  block: [1060, 840, 0.08, 0.28, 0.09, 0.56],
  break: [225, 67, 0.22, 0.87, 0.31, 0.51],
  build: [135, 80, 0.16, 0.6, 0.21, 0.46],
  throw: [570, 180, 0.27, 0.41, 0.12, 0.21],
  jet: [84, 86, 1, 0.8, 0.23, 0.09],
  release: [730, 155, 0.31, 0.32, 0.1, 0.38],
  strike: [96, 22, 0.64, 0.86, 0.47, 0.22],
};
function synth(ctx: AudioContext, id: Sound) {
  const [start, end, seconds, noise, volume, cutoff] = voices[id];
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  const samples = buffer.getChannelData(0);
  let phase = 0,
    low = 0;
  for (let i = 0; i < samples.length; i++) {
    const t = i / samples.length;
    const jet = id === "jet";
    const frequency = jet ? 84 : start * Math.pow(end / start, t ** (start > end ? 0.62 : 1.25));
    phase += (frequency * 2 * Math.PI) / ctx.sampleRate;
    low += (Math.random() * 2 - 1 - low) * cutoff;
    const tone = Math.sin(phase) + 0.24 * Math.sin(phase * 3 + (id === "bolt" ? Math.sin(t * 98) * 6 : 0));
    const envelope = jet
      ? 0.9 + 0.1 * Math.sin(phase * 3)
      : Math.min(1, i / (ctx.sampleRate * 0.004)) * (1 - t) ** (start > end ? 3 : 1.3);
    samples[i] = (tone * (1 - noise) + low * noise * 1.8) * envelope * volume;
  }
  return buffer;
}
export class Effects {
  private ctx?: AudioContext;
  private output?: GainNode;
  private bank = new Map<Sound, AudioBuffer>();
  private last = new Map<Sound, number>();
  private jet?: { source: AudioBufferSourceNode; pan: StereoPannerNode; gain: GainNode };
  async enable() {
    const ctx = (this.ctx ??= new AudioContext());
    this.output = ctx.createGain();
    this.output.connect(ctx.destination);
    if (ctx.state === "suspended") {
      await Promise.race([ctx.resume(), new Promise<void>((_, reject) => setTimeout(reject, 1200))]);
    }
    if (this.ctx !== ctx) return;
    for (const id of Object.keys(voices) as Sound[]) this.bank.set(id, synth(ctx, id));
    this.play(new Set<Sound>(["switch"]));
  }
  quiet() {
    if (this.output && this.ctx) this.output.gain.setTargetAtTime(0, this.ctx.currentTime, 0.012);
    if (this.jet) {
      this.jet.source.stop();
      this.jet = undefined;
    }
  }
  close() {
    this.quiet();
    void this.ctx?.close().catch(() => {});
    this.ctx = undefined;
    this.output = undefined;
    this.last.clear();
    this.bank.clear();
  }
  play(events: Set<Sound>, planeX?: number) {
    const ctx = this.ctx,
      output = this.output;
    if (!ctx || !output || ctx.state !== "running" || !this.bank.size) return;
    const prefs = getAudioSnapshot().preferences;
    if (!prefs.effectsEnabled || !prefs.effectsVolume || audioFocus.isMicrophoneActive() || document.hidden) {
      this.quiet();
      return;
    }
    const now = ctx.currentTime;
    if (output.gain.value !== prefs.effectsVolume) output.gain.setValueAtTime(prefs.effectsVolume, now);
    if (planeX !== undefined) {
      if (!this.jet) {
        const source = ctx.createBufferSource(),
          pan = ctx.createStereoPanner(),
          gain = ctx.createGain();
        source.buffer = this.bank.get("jet")!;
        source.loop = true;
        gain.gain.value = 0;
        source.connect(gain).connect(pan).connect(output);
        source.start();
        this.jet = { source, pan, gain };
      }
      const x = Math.max(-1, Math.min(1, (2 * planeX) / WIDTH - 1));
      this.jet.pan.pan.setTargetAtTime(x, now, 0.05);
      this.jet.gain.gain.setTargetAtTime(1 - 0.85 * Math.abs(x), now, 0.07);
      this.jet.source.playbackRate.setTargetAtTime(1 - x * 0.17, now, 0.05);
    } else if (this.jet) {
      this.jet.source.stop();
      this.jet = undefined;
    }
    for (const id of events) {
      if (id === "jet") continue;
      const spacing = id === "strike" ? 0.19 : id === "enemy" ? 0.14 : 0.075;
      if (now - (this.last.get(id) ?? -1) < spacing) continue;
      this.last.set(id, now);
      const src = ctx.createBufferSource();
      src.buffer = this.bank.get(id)!;
      src.playbackRate.value = 0.96 + Math.random() * 0.08;
      src.connect(output);
      src.start();
    }
  }
}
