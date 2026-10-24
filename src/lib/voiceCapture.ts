import type { MessageAttachment } from "./messageMedia";
export type VoicePhase =
  | "idle"
  | "requesting"
  | "recording"
  | "locked"
  | "paused"
  | "finishing"
  | "error";
export interface VoiceState {
  phase: VoicePhase;
  duration: number;
  waveform: number[];
  error: string;
  input: string;
  level: number | null;
  signalDetected: boolean;
}
export const emptyVoice: VoiceState = {
  phase: "idle",
  duration: 0,
  waveform: [],
  error: "",
  input: "",
  level: null,
  signalDetected: false,
};
export interface VoicePort {
  permission(): Promise<boolean>;
  prepare(): Promise<void>;
  record(): void;
  pause(): void;
  status(): { durationMillis: number; isRecording: boolean; metering?: number };
  stop(): Promise<void>;
  uri(): string | null;
  input(): string;
  retain(uri: string): Promise<string>;
  remove(uri: string): void;
  release(): Promise<void>;
}
/** Explicit transitions keep permission prompts, quick releases and stop/upload from racing. */
export class VoiceCapture {
  state = { ...emptyVoice };
  private epoch = 0;
  private prepared = false;
  private mounted = true;
  private starting: Promise<void> | undefined;
  private finishing: Promise<void> | undefined;
  private measuredSamples = 0;
  constructor(
    private port: VoicePort,
    private changed: (state: VoiceState) => void,
    private ready: (attachment: MessageAttachment) => void,
  ) {}
  mount() {
    this.mounted = true;
  }
  private set(patch: Partial<VoiceState>) {
    this.state = { ...this.state, ...patch };
    if (this.mounted) this.changed(this.state);
  }
  begin(locked = false): Promise<void> {
    if (
      !this.mounted ||
      !["idle", "error"].includes(this.state.phase) ||
      this.finishing ||
      this.starting
    )
      return Promise.resolve();
    const epoch = ++this.epoch;
    this.starting = this.start(epoch, locked).finally(() => {
      this.starting = undefined;
    });
    return this.starting;
  }
  private async start(epoch: number, locked: boolean) {
    this.set({ ...emptyVoice, phase: "requesting" });
    this.measuredSamples = 0;
    try {
      if (!(await this.port.permission()))
        throw Error(
          "Microphone access is off. Enable it in your phone settings, then try again.",
        );
      if (epoch !== this.epoch || !this.mounted) return;
      await this.port.prepare();
      this.prepared = true;
      if (epoch !== this.epoch || !this.mounted) {
        await this.discardPrepared();
        return;
      }
      this.port.record();
      if (!this.port.status().isRecording) throw Error('The microphone did not start. Try Phone microphone in Settings.');
      this.set({
        phase: locked ? "locked" : "recording",
        input: this.port.input(),
      });
    } catch (error) {
      await this.discardPrepared();
      if (epoch === this.epoch)
        this.set({
          phase: "error",
          error:
            error instanceof Error
              ? error.message
              : "The microphone couldn’t start. Try again.",
        });
    }
  }
  lock() {
    if (this.state.phase === "recording") this.set({ phase: "locked" });
  }
  pause() {
    if (["recording", "locked"].includes(this.state.phase)) {
      this.sample();
      this.port.pause();
      this.set({ phase: "paused" });
    }
  }
  resume() {
    if (this.state.phase === "paused") {
      this.port.record();
      this.set({ phase: "locked" });
    }
  }
  sample() {
    if (
      !this.prepared ||
      !["recording", "locked", "paused"].includes(this.state.phase)
    )
      return;
    const status = this.port.status();
    const level = typeof status.metering === 'number' && Number.isFinite(status.metering) ? status.metering : null;
    if (level !== null && this.state.phase !== 'paused') this.measuredSamples++;
    const value =
      typeof status.metering === "number"
        ? Math.max(5, Math.min(100, 100 * Math.pow(10, status.metering / 35)))
        : 8;
    this.set({
      duration: Math.max(this.state.duration, status.durationMillis),
      level,
      signalDetected: this.state.signalDetected || (level !== null && level > -90),
      waveform:
        this.state.phase === "paused"
          ? this.state.waveform
          : [...this.state.waveform, value].slice(-1600),
    });
    if (status.durationMillis >= 300000 && !this.finishing) void this.finish();
  }
  finish(): Promise<void> {
    if (this.finishing) return this.finishing;
    if (this.state.phase === "requesting") return this.cancel();
    if (
      !this.prepared ||
      !["recording", "locked", "paused"].includes(this.state.phase)
    )
      return Promise.resolve();
    const epoch = this.epoch;
    const status = this.port.status(),
      duration = Math.max(this.state.duration, status.durationMillis),
      samples = this.state.waveform;
    this.set({ phase: "finishing", duration });
    this.finishing = (async () => {
      try {
        await this.port.stop();
        this.prepared = false;
        const uri = this.port.uri();
        if (duration >= 1500 && this.measuredSamples >= 8 && !this.state.signalDetected) {
          if (uri) this.port.remove(uri);
          throw Error('No microphone signal was detected. Check the phone’s microphone privacy switch, disconnect your headset, or choose Phone microphone in Settings. Nothing was sent.');
        }
        if (!uri || duration < 500) {
          if (uri) this.port.remove(uri);
          throw Error(
            "Hold a little longer—voice notes need at least half a second.",
          );
        }
        const retained = await this.port.retain(uri);
        if (retained !== uri) this.port.remove(uri);
        const count = Math.min(48, samples.length);
        const waveform = Array.from({ length: count }, (_, i) =>
          Math.max(
            5,
            ...samples.slice(
              Math.floor((i * samples.length) / count),
              Math.floor(((i + 1) * samples.length) / count),
            ),
          ),
        );
        await this.port.release();
        if (this.mounted && epoch === this.epoch) {
          this.set({ ...emptyVoice });
          this.ready({
            uri: retained,
            kind: "voice",
            name: `voice-${Date.now()}.m4a`,
            mimeType: "audio/mp4",
            duration: duration / 1000,
            waveform,
          });
        } else this.port.remove(retained);
      } catch (error) {
        await this.discardPrepared();
        this.set({
          phase: "error",
          error:
            error instanceof Error
              ? error.message
              : "Couldn’t prepare the recording. Please try again.",
        });
      } finally {
        this.finishing = undefined;
      }
    })();
    return this.finishing;
  }
  private async discardPrepared() {
    if (this.prepared) {
      await this.port.stop().catch(() => {});
      this.prepared = false;
      const uri = this.port.uri();
      if (uri) this.port.remove(uri);
    }
    await this.port.release().catch(() => {});
  }
  async cancel() {
    ++this.epoch;
    if (this.starting) await this.starting;
    if (this.finishing) {
      await this.finishing;
      return;
    }
    await this.discardPrepared();
    this.set({ ...emptyVoice });
  }
  interrupt() {
    return this.prepared ? this.finish() : this.cancel();
  }
  dispose() {
    this.mounted = false;
    return this.cancel();
  }
}
