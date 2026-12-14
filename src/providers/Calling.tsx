import { soundSources, useSounds } from './Sounds';
import { useExperience } from './Experience';
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type PropsWithChildren,
} from "react";
import {
  Alert,
  AppState,
  DeviceEventEmitter,
  Modal,
  Pressable,
  ScrollView,
  Text,
  Vibration,
  View,
} from "react-native";
import { useAudioPlayer } from "expo-audio";
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  runTransaction,
  where,
} from "firebase/firestore";
import { randomUUID } from "expo-crypto";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import Ionicons from "@expo/vector-icons/Ionicons";
import { firebase } from "@/lib/firebase";
import { assertCanMessage } from "@/lib/people";
import { isAwaitingFirstReply } from "@/lib/messages";
import { conversationTitle, clock } from "@/lib/messagePresentation";
import { readableError } from "@/lib/policy";
import { createCallEngine, callPermission } from "@/lib/callEngine";
import {
  callMode,
  freshDirectCall,
  type CallEngine,
  type CallUpdate,
  type DirectCall,
} from "@/lib/callTypes";
import {
  declineGroupCall,
  heartbeatGroupCall,
  isGroupCallLive,
  joinGroupCall,
  leaveGroupCall,
  setGroupCallMuted,
  shouldRingFor,
  startGroupCall,
  subscribeToGroupCall,
  subscribeToLiveGroupCalls,
} from "@/lib/groupCalls";
import type { Conversation, GroupCall } from "@/shared/webTypes";
import { useOwnBlocks } from "@/hooks/useOwnBlocks";
import { useSession } from "./Session";
import { Avatar } from "@/components/Avatar";
import { AmbientOrbits } from "@/components/AmbientOrbits";
import { CallVideo } from "@/components/calls/CallVideo";
import { useColors, fonts as f } from "@/lib/theme";
import { Button, type } from "@/components/ui";
interface Session extends CallUpdate {
  id: string;
  conversationId: string;
  title: string;
  photo?: string;
  mode: "audio" | "video";
  group?: GroupCall;
  connectedAt?: number;
  muted: boolean;
  cameraOff: boolean;
  route: string;
}
interface LiveCall {
  session: Session;
  engine?: CallEngine;
  finishing?: boolean;
}
interface Calling {
  session: Session | null;
  groups: GroupCall[];
  start(chat: Conversation, mode?: "audio" | "video"): Promise<void>;
  show(): void;
}
const Context = createContext<Calling>({
  session: null,
  groups: [],
  start: async () => {},
  show: () => {},
});
export function useCalling() {
  return useContext(Context);
}
export function CallingProvider({ children }: PropsWithChildren) {
  const { user } = useSession();
  return <ScopedCalling key={user?.uid || "guest"}>{children}</ScopedCalling>;
}
function ScopedCalling({ children }: PropsWithChildren) {
  const c = useColors();

  const { user, profile } = useSession(),
    uid = user?.uid,
    blocks = useOwnBlocks(uid);
  const [session, setSession] = useState<Session | null>(null),
    [minimized, setMinimized] = useState(false),
    [incoming, setIncoming] = useState<DirectCall[]>([]),
    [groups, setGroups] = useState<GroupCall[]>([]),
    [now, setNow] = useState(() => Date.now()),
    [foreground, setForeground] = useState(AppState.currentState === "active");
  const sound = useSounds();
  const previousStatus = useRef<string | undefined>(undefined);
  useEffect(() => { if (session?.status === 'ended' && previousStatus.current && previousStatus.current !== 'ended') sound('ended'); previousStatus.current = session?.status; }, [session?.status, sound]);
  const ticking = useRef(false);
  useEffect(() => {
    ticking.current =
      !!(session && session.status !== "ended") ||
      incoming.some((call) => freshDirectCall(call, now)) ||
      groups.some((call) => isGroupCallLive(call, now));
  }, [session, incoming, groups, now]);
  const autoPaused = useRef(false);
  const current = useRef<LiveCall | null>(null),
    mounted = useRef(true),
    stopRef = useRef<(leave?: boolean) => Promise<void>>(async () => {});
  const me = () => ({
    uid: uid!,
    displayName: profile?.displayName || "Reader",
    ...(profile?.photoURL ? { photoURL: profile.photoURL } : {}),
  });
  useEffect(() => {
    mounted.current = true;
    const timer = setInterval(() => {
        if (ticking.current) setNow(Date.now());
      }, 1000),
      app = AppState.addEventListener("change", (value) => {
        setForeground(value === "active");
        const live = current.current;
        if (!live || live.session.mode !== "video") return;
        // Android briefly backgrounds the app for the camera permission prompt and the notification
        // shade, so only pause a camera that was on, and switch it back on when the app returns.
        if (value === "background" && !live.session.cameraOff) {
          live.engine?.camera(false);
          autoPaused.current = true;
          live.session = { ...live.session, cameraOff: true };
          setSession(live.session);
        } else if (value === "active" && autoPaused.current) {
          autoPaused.current = false;
          live.engine?.camera(true);
          live.session = { ...live.session, cameraOff: false };
          setSession(live.session);
        }
      });
    if (!uid)
      return () => {
        clearInterval(timer);
        app.remove();
      };
    const direct = onSnapshot(
      query(
        collection(firebase().db, "calls"),
        where("calleeUid", "==", uid),
        where("status", "==", "ringing"),
      ),
      (snap) =>
        setIncoming(
          snap.docs.map(
            (row) => ({ ...row.data(), callId: row.id }) as DirectCall,
          ),
        ),
      () => {},
    );
    const circles = subscribeToLiveGroupCalls(uid, null, setGroups);
    return () => {
      mounted.current = false;
      clearInterval(timer);
      app.remove();
      direct();
      circles();
      void stopRef.current();
    };
  }, [uid]);
  function patch(update: Partial<Session>) {
    const call = current.current;
    if (!call) return;
    call.session = { ...call.session, ...update };
    if (mounted.current) setSession(call.session);
  }
  async function stop(leave = true) {
    const call = current.current;
    if (!call || call.finishing) return;
    call.finishing = true;
    try {
      await call.engine?.end();
      if (leave && call.session.group && uid)
        await leaveGroupCall(call.session.id, uid);
    } catch (error) {
      if (mounted.current) Alert.alert("Call ended", readableError(error));
    } finally {
      await call.engine?.dispose();
      if (current.current === call) {
        current.current = null;
        if (mounted.current)
          setSession((previous) =>
            previous?.id === call.session.id
              ? { ...previous, status: "ended" }
              : previous,
          );
      }
    }
  }
  useEffect(() => {
    stopRef.current = stop;
  });
  useEffect(() => { if (session?.status !== 'ended') return; const timer = setTimeout(() => setSession(value => value?.status === 'ended' ? null : value), 1800); return () => clearTimeout(timer); }, [session?.status]);
  const groupId = session?.group ? session.id : undefined, sessionEnded = session?.status === 'ended';
  useEffect(() => {
    if (!groupId || sessionEnded || !uid) return;
    const id = groupId,
      timer = setInterval(() => {
        void heartbeatGroupCall(id).catch(() => {});
      }, 25000);
    const listener = subscribeToGroupCall(id, (group) => {
      if (!group || group.status === "ended") void stopRef.current(false);
      else {
        const call = current.current;
        if (call?.session.id === id) {
          call.session = { ...call.session, group };
          if (mounted.current) setSession(call.session);
        }
      }
    });
    return () => {
      clearInterval(timer);
      listener();
    };
  }, [groupId, sessionEnded, uid]);
  useEffect(() => {
    if (
      session?.group &&
      session.group.initiatorUid === uid &&
      session.group.status === "ringing" &&
      now - Date.parse(session.group.startedAt) > 45000
    )
      void stopRef.current();
  }, [now, session?.group, uid]);
  async function launch(
    chat: Conversation,
    mode: "audio" | "video",
    direct?: DirectCall,
    group?: GroupCall,
  ) {
    if (!uid || !profile || current.current) {
      if (current.current) setMinimized(false);
      return;
    }
    const other = chat.participants.find((id) => id !== uid),
      seed: Session = {
        id: direct?.callId || group?.callId || randomUUID(),
        conversationId: chat.id,
        title: conversationTitle(chat, uid),
        photo:
          chat.type === "group"
            ? chat.photoURL
            : chat.participantPhotos?.[other || ""],
        mode,
        status: "preparing",
        muted: false,
        cameraOff: false,
        route: "auto",
      };
    const pending: LiveCall = { session: seed };
    current.current = pending;
    setSession(seed);
    setMinimized(false);
    try {
      await assertCanMessage(
        uid,
        chat.participants.filter((id) => id !== uid),
      );
      if (
        !direct &&
        chat.type !== "group" &&
        other &&
        (await isAwaitingFirstReply(chat.id, uid, other))
      )
        throw Error(
          "They need to reply to your first message before you can call.",
        );
      await callPermission(mode === "video");
      if (current.current !== pending || pending.finishing) return;
      if (chat.type === "group") {
        const callId = group?.callId || (await startGroupCall(chat, me()));
        if (current.current !== pending || pending.finishing) {
          await leaveGroupCall(callId, uid);
          return;
        }
        group = await joinGroupCall(callId, me());
        patch({ id: callId, group, mode: "audio" });
      }
      const id = pending.session.id;
      pending.engine = createCallEngine({
        id,
        uid,
        other,
        conversationId: chat.id,
        name: profile.displayName,
        mode,
        incoming: direct,
        group,
        changed: (update) => {
          if (current.current !== pending || pending.finishing) return;
          patch({
            ...update,
            ...(update.status === "connected" && !pending.session.connectedAt
              ? { connectedAt: Date.now() }
              : {}),
          });
          if (update.status === "ended") void stopRef.current();
        },
      });
      await pending.engine.open();
    } catch (error) {
      if (direct) await declineDirect(direct).catch(() => {});
      patch({ error: readableError(error) });
      await stop();
    }
  }
  const ringingDirect = incoming.find(
      (call) => freshDirectCall(call, now) && !blocks.ids.has(call.callerUid),
    ),
    ringingGroup = groups.find(
      (group) =>
        shouldRingFor(group, uid || "", now) &&
        !blocks.ids.has(group.initiatorUid),
    );
  const ring = !session && foreground && (ringingDirect || ringingGroup);
  async function declineDirect(call: DirectCall) { const ref = doc(firebase().db, 'calls', call.callId); await runTransaction(firebase().db, async tx => { const row = await tx.get(ref); if (row.data()?.status === 'ringing' && row.data()?.calleeUid === uid) tx.update(ref, { status: 'declined', endedAt: new Date().toISOString() }); }); }
  async function decline() {
    try {
      if (ringingDirect) await declineDirect(ringingDirect);
      else if (ringingGroup && uid)
        await declineGroupCall(ringingGroup.callId, me());
    } catch (error) {
      Alert.alert("Couldn’t decline call", readableError(error));
    }
  }
  async function answer() {
    const id =
      ringingDirect?.conversationId ||
      (ringingDirect
        ? [ringingDirect.callerUid, ringingDirect.calleeUid].sort().join("_")
        : ringingGroup?.conversationId);
    if (!id || !uid) return;
    try {
      const row = await getDoc(doc(firebase().db, "conversations", id));
      if (!row.exists())
        throw Error("This conversation is no longer available.");
      await launch(
        { ...row.data(), id: row.id } as Conversation,
        ringingDirect ? callMode(ringingDirect) : "audio",
        ringingDirect,
        ringingDirect ? undefined : ringingGroup,
      );
    } catch (error) {
      Alert.alert("Couldn’t answer call", readableError(error));
    }
  }
  async function start(chat: Conversation, mode: "audio" | "video" = "audio") {
    const group = groups.find(
      (call) => call.conversationId === chat.id && isGroupCallLive(call),
    );
    await launch(
      chat,
      chat.type === "group" ? "audio" : mode,
      undefined,
      group,
    );
  }
  async function mute() {
    const call = current.current;
    if (!call?.engine) return;
    const value = !call.session.muted;
    try {
      await call.engine.mute(value);
      if (call.session.group && uid)
        await setGroupCallMuted(call.session.id, uid, value);
      patch({ muted: value });
    } catch (error) {
      Alert.alert("Microphone", readableError(error));
    }
  }
  async function route() {
    const call = current.current;
    if (!call?.engine) return;
    try {
      const routes = await call.engine.routes();
      Alert.alert("Where should the sound go?", undefined, [
        ...routes.map((id) => ({
          text:
            (
              {
                earpiece: "Phone earpiece",
                speaker: "Speaker",
                headset: "Wired headset",
                bluetooth: "Bluetooth",
                default: "Automatic",
                force_speaker: "Speaker",
              } as Record<string, string>
            )[id] || id,
          onPress: () => {
            void call
              .engine!.route(id)
              .then(() => patch({ route: id }))
              .catch((error) =>
                Alert.alert("Audio route", readableError(error)),
              );
          },
        })),
        { text: "Cancel", style: "cancel" },
      ]);
    } catch (error) {
      Alert.alert("Audio route", readableError(error));
    }
  }
  const ended = session?.status === "ended";
  // The website says when its camera is off; hide the black video box and show the avatar then.
  const showRemoteVideo = !!session?.remoteVideo && !session.remoteCameraOff;
  return (
    <Context.Provider
      value={{ session, groups, start, show: () => setMinimized(false) }}
    >
      <OutgoingCallTone ringing={session?.status === "ringing" && foreground} />
      {children}
      {ring && (
        <Incoming
          name={
            ringingDirect?.callerName ||
            ringingGroup?.participants[ringingGroup.initiatorUid]
              ?.displayName ||
            "An IleOtaku member"
          }
          group={!!ringingGroup && !ringingDirect}
          video={callMode(ringingDirect) === "video"}
          answer={() => {
            void answer();
          }}
          decline={() => {
            void decline();
          }}
        />
      )}
      {session && minimized && !ended && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Return to your call"
          onPress={() => setMinimized(false)}
          style={{
            position: "absolute",
            bottom: 100,
            right: 18,
            padding: 17,
            borderRadius: 24,
            backgroundColor: c.gold,
            flexDirection: "row",
            gap: 9,
            alignItems: "center",
            elevation: 10,
          }}
        >
          <Ionicons name="call" color={c.bg} size={20} />
          <Text style={{ color: c.bg, fontFamily: f.semibold }}>
            {session.title} ·{" "}
            {clock(
              session.connectedAt ? (now - session.connectedAt) / 1000 : 0,
            )}
          </Text>
        </Pressable>
      )}
      {session && (
        <Modal
          visible={!minimized || ended}
          animationType="slide"
          onRequestClose={() => (ended ? setSession(null) : setMinimized(true))}
        >
          <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
            <LinearGradient
              colors={["#312519", "#0c0a07"]}
              style={{ flex: 1, padding: 24, gap: 22 }}
            >
              <AmbientOrbits active={!minimized && foreground} />
              <View
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <Text style={{ ...type.label, color: c.gold }}>
                  ILEOTAKU ·{" "}
                  {session.group
                    ? "CIRCLE CALL"
                    : session.mode === "video"
                      ? "VIDEO CALL"
                      : "VOICE CALL"}
                </Text>
                {!ended && (
                  <Pressable
                    accessibilityLabel="Minimize call"
                    onPress={() => setMinimized(true)}
                    style={{ padding: 14 }}
                  >
                    <Ionicons name="chevron-down" color={c.text} size={25} />
                  </Pressable>
                )}
              </View>
              {showRemoteVideo && (
                <CallVideo
                  url={session.remoteVideo!}
                  zOrder={0}
                  style={{ flex: 1, borderRadius: 24, minHeight: 200 }}
                />
              )}
              <View
                style={{
                  flex: showRemoteVideo ? 0 : 1,
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 18,
                }}
              >
                <Avatar
                  name={session.title}
                  uri={session.photo}
                  size={100}
                  radius={38}
                />
                <Text style={[type.title, { textAlign: "center" }]}>
                  {session.title}
                </Text>
                <Text style={[type.body, { color: c.goldLight }]}>
                  {ended
                    ? "Call ended"
                    : session.status === "connected"
                      ? clock(
                          session.connectedAt
                            ? (now - session.connectedAt) / 1000
                            : 0,
                        )
                      : (
                          {
                            preparing: "Getting your microphone ready…",
                            ringing: "Waiting for them to pick up…",
                            connecting: "Connecting your voices…",
                            reconnecting: "Reconnecting…",
                          } as Record<string, string>
                        )[session.status || "preparing"]}
                </Text>
                {session.error && (
                  <Text
                    accessibilityRole="alert"
                    style={[
                      type.small,
                      { color: c.danger, textAlign: "center" },
                    ]}
                  >
                    {session.error}
                  </Text>
                )}
              </View>
              {session.localVideo && !session.cameraOff && (
                <CallVideo
                  url={session.localVideo}
                  mirror
                  zOrder={1}
                  style={{
                    position: "absolute",
                    top: 90,
                    right: 22,
                    height: 150,
                    width: 110,
                    borderRadius: 20,
                  }}
                />
              )}
              {session.group && (
                <ScrollView horizontal contentContainerStyle={{ gap: 14 }}>
                  {Object.values(session.group.participants)
                    .filter((person) => person.status === "joined")
                    .map((person) => (
                      <View
                        key={person.uid}
                        style={{
                          alignItems: "center",
                          gap: 6,
                          borderWidth: 2,
                          borderColor: session.speaking?.includes(person.uid)
                            ? c.gold
                            : c.border,
                          borderRadius: 24,
                          padding: 12,
                        }}
                      >
                        <Avatar
                          name={person.displayName}
                          uri={person.photoURL}
                          size={48}
                        />
                        <Text style={type.small}>
                          {person.displayName}
                          {person.isMuted ? " · muted" : ""}
                        </Text>
                      </View>
                    ))}
                </ScrollView>
              )}
              {ended ? (
                <Button
                  title="Back to my world"
                  onPress={() => {
                    setSession(null);
                    setMinimized(false);
                  }}
                />
              ) : (
                <View style={{ gap: 18 }}>
                  <View
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-evenly",
                    }}
                  >
                    <Control
                      label={session.muted ? "Unmute" : "Mute"}
                      icon={session.muted ? "mic-off" : "mic"}
                      onPress={() => {
                        void mute();
                      }}
                    />
                    <Control
                      label="Audio"
                      icon="volume-high"
                      onPress={() => {
                        void route();
                      }}
                    />
                    <Control
                      label="Message"
                      icon="chatbubble"
                      onPress={() => {
                        setMinimized(true);
                        router.push(`/chat/${session.conversationId}`);
                      }}
                    />
                    {session.mode === "video" && (
                      <Control
                        label={session.cameraOff ? "Camera on" : "Camera off"}
                        icon="videocam"
                        onPress={() => {
                          autoPaused.current = false;
                          current.current?.engine?.camera(session.cameraOff);
                          patch({ cameraOff: !session.cameraOff });
                        }}
                      />
                    )}
                  </View>
                  {session.mode === "video" && (
                    <Button
                      secondary
                      title="Switch camera"
                      onPress={() => current.current?.engine?.flip()}
                    />
                  )}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="End call"
                    onPress={() => {
                      void stop();
                    }}
                    style={{
                      alignSelf: "center",
                      backgroundColor: "#cd4e46",
                      padding: 21,
                      borderRadius: 30,
                    }}
                  >
                    <Ionicons
                      name="call"
                      color="#fff"
                      size={30}
                      style={{ transform: [{ rotate: "135deg" }] }}
                    />
                  </Pressable>
                </View>
              )}
            </LinearGradient>
          </SafeAreaView>
        </Modal>
      )}
    </Context.Provider>
  );
}
function Control({
  label,
  icon,
  onPress,
}: {
  label: string;
  icon: React.ComponentProps<typeof Ionicons>["name"];
  onPress(): void;
}) {
  const c = useColors();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={{ gap: 8, alignItems: "center", padding: 10 }}
    >
      <View
        style={{ backgroundColor: c.raised, borderRadius: 24, padding: 17 }}
      >
        <Ionicons name={icon} size={25} color={c.goldLight} />
      </View>
      <Text style={type.small}>{label}</Text>
    </Pressable>
  );
}
function Incoming({
  name,
  group,
  video,
  answer,
  decline,
}: {
  name: string;
  group?: boolean;
  video?: boolean;
  answer(): void;
  decline(): void;
}) {
  const c = useColors();

  const ringtone = useAudioPlayer(soundSources.ringtone);
  const { preferences } = useExperience();
  useEffect(() => {
    DeviceEventEmitter.emit("ileotaku:media-interruption");
    // The native SharedObject setter configures playback, rather than React state.
    // eslint-disable-next-line react-hooks/immutability
    ringtone.loop = true;
    ringtone.volume = preferences.soundVolume;
    if (preferences.interfaceSounds) ringtone.play();
    Vibration.vibrate([0, 300, 800], true);
    return () => {
      ringtone.pause();
      Vibration.cancel();
    };
  }, [ringtone, preferences.interfaceSounds, preferences.soundVolume]);
  return (
    <Modal transparent animationType="fade" onRequestClose={decline}>
      <SafeAreaView
        style={{
          flex: 1,
          backgroundColor: "#0c0a07f5",
          justifyContent: "center",
          padding: 32,
          gap: 30,
          alignItems: "center",
        }}
      >
        <Text style={{ ...type.label, color: c.gold }}>
          {group
            ? "YOUR CIRCLE IS CALLING"
            : video
              ? "INCOMING VIDEO CALL"
              : "SOMEONE WANTS TO HEAR YOU"}
        </Text>
        <Avatar name={name} size={120} />
        <Text style={[type.title, { textAlign: "center" }]}>{name}</Text>
        <View style={{ flexDirection: "row", gap: 50 }}>
          <Control label="Decline" icon="close" onPress={decline} />
          <Control
            label="Answer"
            icon={video ? "videocam" : "call"}
            onPress={answer}
          />
        </View>
      </SafeAreaView>
    </Modal>
  );
}

function OutgoingCallTone({ ringing }: { ringing: boolean }) {
  const player = useAudioPlayer(soundSources.ringtone), { preferences } = useExperience();
  useEffect(() => {
    // Native AudioPlayer setters configure playback rather than React state.
    // eslint-disable-next-line react-hooks/immutability
    player.loop = true;
    player.volume = preferences.soundVolume;
    if (ringing && preferences.interfaceSounds) player.play(); else player.pause();
    return () => player.pause();
  }, [player, ringing, preferences.interfaceSounds, preferences.soundVolume]);
  return null;
}
