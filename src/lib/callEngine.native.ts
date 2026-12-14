import { DeviceEventEmitter, PermissionsAndroid, Platform } from "react-native";
import { AudioSession, registerGlobals } from "@livekit/react-native";
import {
  mediaDevices,
  MediaStream,
  RTCPeerConnection,
  RTCSessionDescription,
  type RTCIceCandidate,
} from "@livekit/react-native-webrtc";
import { AudioPresets, Room, RoomEvent } from "livekit-client";
import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  runTransaction,
  setDoc,
  updateDoc,
  type Unsubscribe,
} from "firebase/firestore";
import { AudioModule } from "expo-audio";
import { api } from "./api";
import { claimAudio } from "./audioActivity";
import { firebase } from "./firebase";
import { addSystemMessage } from "./messages";
import { createNotification } from "./notifications";
import { NotificationType } from "@/shared/webTypes";
import type { CallEngine, CallOptions, DirectCall } from "./callTypes";
registerGlobals();
let bluetoothAllowed = Platform.OS !== "android" || Number(Platform.Version) < 31;
export async function callPermission(video = false) {
  if (Platform.OS === "android") {
    const permissions = [
      PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
      ...(video ? [PermissionsAndroid.PERMISSIONS.CAMERA] : []),
    ];
    const result = await PermissionsAndroid.requestMultiple(permissions);
    if (
      permissions.some(
        (key) => result[key] !== PermissionsAndroid.RESULTS.GRANTED,
      )
    )
      throw Error(
        "Enable microphone access in phone settings to call. Video calls also need camera access.",
      );
    if (Number(Platform.Version) >= 31) bluetoothAllowed = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT).catch(() => PermissionsAndroid.RESULTS.DENIED) === PermissionsAndroid.RESULTS.GRANTED;
  } else if (!(await AudioModule.requestRecordingPermissionsAsync()).granted)
    throw Error("Enable microphone access in phone settings to call.");
}
class NativeCall implements CallEngine {
  private pc?: RTCPeerConnection;
  // The website's call engine (web lib/webrtc.ts) shares camera/mute state over a negotiated data
  // channel ("control", id 0) and only shows the other person's video once they say the camera is on.
  private control?: { readyState: string; send(data: string): void; close(): void; onopen: unknown; onmessage: unknown };
  private local?: MediaStream;
  private remote = new MediaStream();
  private room?: Room;
  private disposed = false;
  private release?: () => void;
  private listeners: Unsubscribe[] = [];
  private timer?: ReturnType<typeof setTimeout>;
  private pending: object[] = [];
  private localPending: object[] = [];
  private committed = false;
  private answered = false;
  private summaryPosted = false;
  private ref;
  constructor(private options: CallOptions) {
    this.ref = doc(firebase().db, "calls", options.id);
  }
  private check() {
    if (this.disposed) throw Error("Call was cancelled.");
  }
  async open() {
    try { await this.openInternal(); } catch (error) { await this.dispose(); throw error; }
  }
  private async openInternal() {
    this.release = claimAudio("call");
    DeviceEventEmitter.emit("ileotaku:voice-focus", "call");
    DeviceEventEmitter.emit("ileotaku:media-interruption");
    await AudioSession.configureAudio({
      android: {
        preferredOutputList: bluetoothAllowed ? ["bluetooth", "headset", "earpiece", "speaker"] : ["headset", "earpiece", "speaker"],
        audioTypeOptions: {
          manageAudioFocus: true,
          audioMode: "inCommunication",
          audioAttributesUsageType: "voiceCommunication",
          audioAttributesContentType: "speech",
        },
      },
      ios: { defaultOutput: "earpiece" },
    });
    this.check();
    await AudioSession.startAudioSession();
    this.check();
    if (this.options.group) {
      await this.openGroup();
      return;
    }
    const config = await api<{
      iceServers: {
        urls: string | string[];
        username?: string;
        credential?: string;
      }[];
    }>("/api/calls/config");
    this.check();
    this.pc = new RTCPeerConnection({
      iceServers: config.iceServers,
      iceCandidatePoolSize: 4,
    });
    this.openControl();
    this.pc.addEventListener("icecandidate", (event) => {
      if (!event.candidate) return;
      const candidate = (event.candidate as RTCIceCandidate).toJSON();
      if (this.committed) void this.postCandidate(candidate);
      else this.localPending.push(candidate);
    });
    this.pc.addEventListener("track", (event) => {
      const tracks = event.streams[0]?.getTracks() ?? [];
      for (const track of tracks.length ? tracks : [event.track])
        if (
          track &&
          !this.remote.getTracks().some((existing) => existing.id === track.id)
        )
          this.remote.addTrack(track);
      if (this.remote.getVideoTracks().length)
        this.options.changed({ remoteVideo: this.remote.toURL() });
    });
    this.pc.addEventListener("connectionstatechange", () => {
      const status = this.pc?.connectionState;
      if (status === "connected") {
        clearTimeout(this.timer);
        this.options.changed({ status: "connected" });
      } else if (status === "disconnected") {
        this.options.changed({ status: "reconnecting" });
      } else if (status === "failed") {
        this.options.changed({
          error:
            "The media connection failed. Check your connection and call again.",
        });
        void this.end();
      }
    });
    const stream = await mediaDevices.getUserMedia({
      // The native WebRTC audio source enables echo cancellation, noise suppression and automatic gain by default.
      audio: true,
      video:
        this.options.mode === "video"
          ? { facingMode: "user", width: 640, height: 480, frameRate: 24 }
          : false,
    });
    if (this.disposed) {
      stream.getTracks().forEach((track) => track.stop());
      this.check();
    }
    this.local = stream;
    stream.getTracks().forEach((track) => this.pc!.addTrack(track, stream));
    if (stream.getVideoTracks().length)
      this.options.changed({ localVideo: stream.toURL() });
    if (this.options.incoming) await this.answer();
    else await this.offer();
    this.check();
    this.committed = true;
    for (const candidate of this.localPending.splice(0))
      await this.postCandidate(candidate);
    this.watch();
    if (this.pc.connectionState !== "connected")
      this.timer = setTimeout(() => {
        this.options.changed({ error: "The call couldn’t connect in time." });
        void this.end();
      }, 45000);
  }
  private async openGroup() {
    const result = await api<{ token: string; url: string }>(
      "/api/livekit/token",
      { callId: this.options.id },
    );
    this.check();
    if (!result.url?.startsWith("wss://"))
      throw Error("The group call server isn’t configured.");
    const room = new Room({
      adaptiveStream: true,
      dynacast: true,
      audioCaptureDefaults: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        channelCount: 1,
      },
      publishDefaults: {
        audioPreset: AudioPresets.speech,
        dtx: false,
        red: true,
      },
    });
    this.room = room;
    room.on(RoomEvent.Reconnecting, () =>
      this.options.changed({ status: "reconnecting" }),
    );
    room.on(RoomEvent.Reconnected, () =>
      this.options.changed({ status: "connected" }),
    );
    room.on(RoomEvent.ActiveSpeakersChanged, (speakers) =>
      this.options.changed({
        speaking: speakers.map((person) => person.identity),
      }),
    );
    room.on(RoomEvent.Disconnected, () => {
      if (!this.disposed) {
        this.options.changed({ status: "ended" });
        void this.dispose();
      }
    });
    await room.connect(result.url, result.token);
    if (this.disposed) await room.disconnect();
    this.check();
    await room.localParticipant.setMicrophoneEnabled(true);
    this.check();
    this.options.changed({ status: "connected" });
  }
  private postCandidate(candidate: object) {
    return addDoc(
      collection(
        this.ref,
        this.options.incoming ? "calleeCandidates" : "callerCandidates",
      ),
      candidate,
    ).catch(() => {});
  }
  private async offer() {
    const offer = await this.pc!.createOffer();
    this.check();
    await this.pc!.setLocalDescription(offer);
    this.check();
    await setDoc(this.ref, {
      // The website reads `kind` ("voice" | "video"); the app reads `mode`. Write both.
      kind: this.options.mode === "video" ? "video" : "voice",
      callId: this.options.id,
      callerUid: this.options.uid,
      calleeUid: this.options.other,
      conversationId: this.options.conversationId,
      callerName: this.options.name,
      mode: this.options.mode,
      status: "ringing",
      startedAt: new Date().toISOString(),
      offer: { type: "offer", sdp: offer.sdp },
    });
    this.committed = true;
    if (this.disposed) {
      await updateDoc(this.ref, {
        status: "ended",
        endedAt: new Date().toISOString(),
        duration: 0,
      });
      throw Error("Call was cancelled.");
    }
    this.options.changed({ status: "ringing" });
    void createNotification(
      this.options.other!,
      NotificationType.INCOMING_CALL,
      `${this.options.name} is calling`,
      "Open IleOtaku to answer.",
      `/messages?open=${encodeURIComponent(this.options.conversationId)}`,
    ).catch(() => {});
  }
  private async answer() {
    const incoming = this.options.incoming!;
    if (!incoming.offer)
      throw Error("This call has no media offer. Ask them to call again.");
    await this.pc!.setRemoteDescription(
      new RTCSessionDescription(incoming.offer),
    );
    this.check();
    const answer = await this.pc!.createAnswer();
    await this.pc!.setLocalDescription(answer);
    this.check();
    await runTransaction(firebase().db, async (tx) => {
      const snapshot = await tx.get(this.ref),
        data = snapshot.data() as DirectCall | undefined;
      if (
        !data ||
        data.status !== "ringing" ||
        data.calleeUid !== this.options.uid ||
        Date.now() - Date.parse(data.startedAt) > 60000
      )
        throw Error("This call has already ended.");
      tx.update(this.ref, {
        status: "active",
        answeredAt: new Date().toISOString(),
        answer: { type: "answer", sdp: answer.sdp },
      });
    });
    this.committed = true;
    if (this.disposed) {
      await updateDoc(this.ref, {
        status: "ended",
        endedAt: new Date().toISOString(),
        duration: 0,
      });
      throw Error("Call was cancelled.");
    }
    this.options.changed({ status: "connecting" });
  }
  private watch() {
    this.listeners.push(
      onSnapshot(
        this.ref,
        (snapshot) => {
          const call = snapshot.data() as DirectCall | undefined;
          if (!call || this.disposed) return;
          if (call.answer && !this.options.incoming && !this.answered) {
            this.answered = true;
            this.options.changed({ status: "connecting" });
            void this.pc!.setRemoteDescription(
              new RTCSessionDescription(call.answer),
            )
              .then(async () => {
                for (const candidate of this.pending.splice(0))
                  await this.pc!.addIceCandidate(candidate);
              })
              .catch(() => {
                this.options.changed({ error: "Couldn’t connect the call." });
                void this.end();
              });
          }
          if (call.status === "ended" || call.status === "declined") {
            void this.summary(call);
            this.options.changed({ status: "ended" });
            void this.dispose();
          }
        },
        () => {
          this.options.changed({ error: "Call signaling was interrupted." });
          void this.end();
        },
      ),
    );
    this.listeners.push(
      onSnapshot(
        collection(
          this.ref,
          this.options.incoming ? "callerCandidates" : "calleeCandidates",
        ),
        (snapshot) => {
          for (const change of snapshot.docChanges())
            if (change.type === "added") {
              const candidate = change.doc.data();
              if (!this.pc?.remoteDescription) this.pending.push(candidate);
              else void this.pc.addIceCandidate(candidate).catch(() => {});
            }
        },
        () => {},
      ),
    );
  }
  private async summary(call: DirectCall) {
    if (this.options.incoming || this.summaryPosted) return;
    this.summaryPosted = true;
    const duration = call.duration ?? 0,
      text =
        call.status === "declined"
          ? "Call declined"
          : call.answeredAt
            ? `${call.mode === "video" ? "Video" : "Voice"} call · ${Math.floor(duration / 60)}:${String(duration % 60).padStart(2, "0")}`
            : `Missed call from ${this.options.name}`;
    await addSystemMessage(this.options.conversationId, `📞 ${text}`).catch(
      () => {},
    );
  }
  async mute(value: boolean) {
    if (this.room)
      await this.room.localParticipant.setMicrophoneEnabled(!value);
    else
      this.local?.getAudioTracks().forEach((track) => {
        track.enabled = !value;
      });
    this.sendState();
  }
  async routes() {
    return AudioSession.getAudioOutputs();
  }
  async route(id: string) {
    await AudioSession.selectAudioOutput(id);
  }
  camera(value: boolean) {
    this.local?.getVideoTracks().forEach((track) => {
      track.enabled = value;
    });
    this.sendState();
  }
  private openControl() {
    try {
      const channel = (this.pc as unknown as { createDataChannel?: (label: string, init: object) => NonNullable<NativeCall["control"]> })
        .createDataChannel?.("control", { negotiated: true, id: 0 });
      if (!channel) return;
      this.control = channel;
      channel.onopen = () => this.sendState();
      channel.onmessage = (event: { data?: unknown }) => {
        try {
          const data = JSON.parse(String(event.data)) as { t?: string; camera?: unknown };
          if (data.t === "state") this.options.changed({ remoteCameraOff: data.camera !== true });
        } catch {
          // Ignore malformed control messages.
        }
      };
    } catch {
      // Calls still work without the control channel; the website then can't tell the camera is on.
    }
  }
  private sendState() {
    if (this.control?.readyState !== "open") return;
    const video = this.local?.getVideoTracks() ?? [];
    const audio = this.local?.getAudioTracks() ?? [];
    try {
      this.control.send(JSON.stringify({
        t: "state",
        camera: video.some((track) => track.enabled),
        muted: audio.length > 0 && audio.every((track) => !track.enabled),
      }));
    } catch {
      // Channel closing.
    }
  }
  flip() {
    this.local?.getVideoTracks().forEach((track) => track._switchCamera());
  }
  async end() {
    // Stop the microphone immediately, even if signaling is slow or offline.
    await this.dispose();
    try {
      if (!this.options.group && this.committed) {
        const ended = await runTransaction(firebase().db, async (tx) => {
          const snap = await tx.get(this.ref),
            call = snap.data() as DirectCall | undefined;
          if (!call) return;
          if (["ended", "declined"].includes(call.status)) return call;
          const update = {
            status: "ended" as const,
            endedAt: new Date().toISOString(),
            duration: call.answeredAt
              ? Math.max(
                  0,
                  Math.floor((Date.now() - Date.parse(call.answeredAt)) / 1000),
                )
              : 0,
          };
          tx.update(this.ref, update);
          return { ...call, ...update };
        });
        if (ended) await this.summary(ended);
      }
    } finally {
      await this.dispose();
      this.options.changed({ status: "ended" });
    }
  }
  async dispose() {
    if (this.disposed) return;
    this.disposed = true;
    clearTimeout(this.timer);
    try {
      this.listeners.splice(0).forEach((stop) => stop());
      for (const track of [...(this.local?.getTracks() || []), ...this.remote.getTracks()]) {
        try { track.stop(); } catch {}
      }
      try { this.control?.close(); } catch {}
      try { this.pc?.close(); } catch {}
      await this.room?.disconnect().catch(() => {});
    } finally {
      if (this.release) {
        await AudioSession.stopAudioSession().catch(() => {});
        this.release();
        this.release = undefined;
      }
    }
  }
}
export function createCallEngine(options: CallOptions): CallEngine {
  return new NativeCall(options);
}
