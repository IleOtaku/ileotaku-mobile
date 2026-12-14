import type { GroupCall } from "@/shared/webTypes";
export interface DirectCall {
  callId: string;
  callerUid: string;
  calleeUid: string;
  status: "ringing" | "active" | "ended" | "declined";
  startedAt: string;
  answeredAt?: string;
  endedAt?: string;
  duration?: number;
  conversationId?: string;
  callerName?: string;
  callerPhoto?: string;
  mode?: "audio" | "video";
  /** What the website writes (web lib/webrtc.ts). Read through callMode(). */
  kind?: "voice" | "video";
  offer?: { type: "offer"; sdp: string };
  answer?: { type: "answer"; sdp: string };
}
export interface CallUpdate {
  status?:
    | "preparing"
    | "ringing"
    | "connecting"
    | "connected"
    | "reconnecting"
    | "ended";
  localVideo?: string;
  remoteVideo?: string;
  /** The other side said its camera is off (website control channel). */
  remoteCameraOff?: boolean;
  speaking?: string[];
  error?: string;
}
export interface CallEngine {
  open(): Promise<void>;
  mute(value: boolean): Promise<void>;
  route(id: string): Promise<void>;
  routes(): Promise<string[]>;
  camera(value: boolean): void;
  flip(): void;
  end(): Promise<void>;
  dispose(): Promise<void>;
}
export interface CallOptions {
  id: string;
  uid: string;
  other?: string;
  conversationId: string;
  name: string;
  mode: "audio" | "video";
  incoming?: DirectCall;
  group?: GroupCall;
  changed(update: CallUpdate): void;
}
export function freshDirectCall(call: DirectCall, now = Date.now()) {
  const age = now - Date.parse(call.startedAt);
  return (
    call.status === "ringing" &&
    Number.isFinite(age) &&
    age >= -30000 &&
    age < 60000
  );
}

/** A direct call's media type, whichever app wrote it: the app writes `mode`, the website `kind`. */
export function callMode(call: Pick<DirectCall, "mode" | "kind"> | null | undefined): "audio" | "video" {
  return call?.mode === "video" || call?.kind === "video" ? "video" : "audio";
}
