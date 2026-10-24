import {
  useEffect,
  useLayoutEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type Ref,
} from "react";
import {
  AppState,
  DeviceEventEmitter,
  Keyboard,
  Linking,
  PanResponder,
  PermissionsAndroid,
  Platform,
  Pressable,
  Text,
  View,
} from "react-native";
import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioRecorder,
} from "expo-audio";
import { File, Paths } from "expo-file-system";
import Ionicons from "@expo/vector-icons/Ionicons";
import { claimAudio } from "@/lib/audioActivity";
import { VoiceCapture, emptyVoice } from "@/lib/voiceCapture";
import { copyReadyFile } from "@/lib/localFiles";
import { useColors, fonts as f } from "@/lib/theme";
import { clock } from "@/lib/messagePresentation";
import type { MessageAttachment } from "@/lib/messageMedia";
import { useExperience } from "@/providers/Experience";
export interface VoiceRecorderHandle {
  startLocked(): void;
}
export function VoiceRecorder({
  ready,
  disabled,
  capturing,
  hidden,
  ref,
}: {
  ready: (attachment: MessageAttachment) => void;
  disabled?: boolean;
  capturing?: (value: boolean) => void;
  hidden?: boolean;
  ref?: Ref<VoiceRecorderHandle>;
}) {
  const c = useColors();

  const recorder = useAudioRecorder({
    ...RecordingPresets.HIGH_QUALITY,
    numberOfChannels: 1,
    sampleRate: 48000,
    bitRate: 128000,
    isMeteringEnabled: true,
    android: {
      ...RecordingPresets.HIGH_QUALITY.android,
      audioSource: "mic",
    },
  });
  const [state, setState] = useState(emptyVoice),
    [cancelHint, setCancelHint] = useState(false);
  const callbacks = useRef({ ready, capturing }),
    release = useRef<(() => void) | undefined>(undefined),
    input = useRef(""),
    permissionPrompt = useRef(false);
  useLayoutEffect(() => {
    callbacks.current = { ready, capturing };
  }, [ready, capturing]);
  const { haptic, preferences } = useExperience();
  const preferredInput = useRef(preferences.microphoneInput);
  useLayoutEffect(() => { preferredInput.current = preferences.microphoneInput; }, [preferences.microphoneInput]);
  const haptics = useRef(haptic);
  useLayoutEffect(() => {
    haptics.current = haptic;
  }, [haptic]);
  const controller = useRef<VoiceCapture | null>(null);
  useEffect(() => {
    const capture = new VoiceCapture(
        {
          permission: async () => {
            permissionPrompt.current = true;
            try {
              const permission = await AudioModule.requestRecordingPermissionsAsync();
              if (permission.granted && preferredInput.current === 'automatic' && Platform.OS === 'android' && Number(Platform.Version) >= 31)
                await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT).catch(() => PermissionsAndroid.RESULTS.DENIED);
              return permission.granted;
            } finally {
              permissionPrompt.current = false;
            }
          },
          prepare: async () => {
            release.current = claimAudio("recording");
            DeviceEventEmitter.emit("ileotaku:voice-focus", "recording");
            DeviceEventEmitter.emit("ileotaku:media-interruption");
            await setAudioModeAsync({
              playsInSilentMode: true,
              allowsRecording: true,
              shouldPlayInBackground: false,
              interruptionMode: "doNotMix",
            });
            await recorder.prepareToRecordAsync();
            try {
              const devices = recorder.getAvailableInputs();
              const phone = devices.find(device => /built.?in|microphone|mic/i.test(`${device.name} ${device.type}`) && !/bluetooth|headset|headphone|usb/i.test(`${device.name} ${device.type}`));
              let selected = preferredInput.current === 'device' ? phone : devices.find(device => /wired|headset|usb/i.test(`${device.name} ${device.type}`) && !/bluetooth/i.test(`${device.name} ${device.type}`));
              if (!selected && preferredInput.current === 'automatic') {
                const bluetooth = devices.find(device => /bluetooth/i.test(`${device.name} ${device.type}`));
                if (bluetooth && (Platform.OS !== 'android' || Number(Platform.Version) < 31 || await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT))) selected = bluetooth;
              }
              selected ??= phone;
              if (selected) recorder.setInput(selected.uid);
              input.current = selected?.name || 'System microphone';
            } catch {
              input.current = "System microphone";
            }
          },
          record: () => recorder.record(),
          pause: () => recorder.pause(),
          status: () => recorder.getStatus(),
          stop: () => recorder.stop(),
          uri: () => recorder.uri,
          input: () => input.current,
          retain: async (uri) => {
            const source = new File(uri);
            if (!source.exists || source.size <= 0)
              throw Error(
                "The microphone produced an empty recording. Please try again.",
              );
            const target = new File(
              Paths.cache,
              `ileotaku-voice-${Date.now()}.m4a`,
            );
            await copyReadyFile(source, target);
            return target.uri;
          },
          remove: (uri) => {
            try {
              const file = new File(uri);
              if (file.exists) file.delete();
            } catch {}
          },
          release: async () => {
            if (release.current) {
              await setAudioModeAsync({ allowsRecording: false }).catch(
                () => {},
              );
              release.current();
              release.current = undefined;
            }
          },
        },
        (next) => {
          setState(next);
          callbacks.current.capturing?.(
            !["idle", "error"].includes(next.phase),
          );
        },
        (attachment) => {
          haptics.current("success");
          callbacks.current.ready(attachment);
        },
      );
    controller.current = capture;
    const app = AppState.addEventListener("change", value => { if (value === "background" && !permissionPrompt.current) void capture.interrupt(); });
    const timer = setInterval(() => capture.sample(), 120);
    return () => { clearInterval(timer); app.remove(); if (controller.current === capture) controller.current = null; void capture.dispose(); };
  }, [recorder]);
  useImperativeHandle(
    ref,
    () => ({
      startLocked: () => {
        Keyboard.dismiss();
        void controller.current?.begin(true);
      },
    }),
    [controller],
  );
  const blocked = useRef(disabled);
  useLayoutEffect(() => { blocked.current = disabled; }, [disabled]);
  const gesture = useMemo(
    () =>
      // PanResponder stores these callbacks and invokes them only for native touch events.
      // eslint-disable-next-line react-hooks/refs
      PanResponder.create({
        onStartShouldSetPanResponder: () => !blocked.current,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: () => {
          if (blocked.current) return;
          Keyboard.dismiss();
          setCancelHint(false);
          haptics.current();
          void controller.current?.begin();
        },
        onPanResponderMove: (_, move) => {
          const capture = controller.current; if (!capture) return;
          if (capture.state.phase === "recording" && move.dy < -65) {
            capture.lock();
            haptics.current();
          }
          setCancelHint(move.dx < -65 && capture.state.phase !== "locked");
        },
        onPanResponderRelease: (_, move) => {
          const capture = controller.current; if (!capture) return;
          setCancelHint(false);
          if (capture.state.phase === "locked") return;
          if (move.dx < -65) void capture.cancel();
          else void capture.finish();
        },
        onPanResponderTerminate: () => {
          if (controller.current?.state.phase !== "locked")
            void controller.current?.cancel();
        },
        onPanResponderTerminationRequest: () => false,
      }),
    [],
  );
  const active = !["idle", "error"].includes(state.phase),
    locked = ["locked", "paused"].includes(state.phase);
  return (
    <View style={{ position: "relative" }}>
      {(active || state.error) && (
        <View
          accessibilityLiveRegion="polite"
          style={{
            position: "absolute",
            bottom: 62,
            right: 0,
            width: 300,
            padding: 18,
            borderRadius: 24,
            backgroundColor: "#211c14",
            borderWidth: 1,
            borderColor: c.gold,
            gap: 13,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <Ionicons
              name={locked ? "lock-closed" : "radio"}
              color={c.gold}
              size={20}
            />
            <Text style={{ fontFamily: f.title, color: c.text, flex: 1 }}>
              {state.phase === "requesting"
                ? "Opening your microphone…"
                : state.phase === "finishing"
                  ? "Preparing your voice…"
                  : state.error
                    ? "Let’s try again"
                    : state.phase === "paused"
                      ? "Take a breath"
                      : "Your voice, in the moment"}
            </Text>
            <Text style={{ fontFamily: f.semibold, color: c.goldLight }}>
              {clock(state.duration / 1000)}
            </Text>
          </View>
          <View
            style={{
              height: 34,
              flexDirection: "row",
              gap: 3,
              alignItems: "center",
            }}
          >
            {Array.from({ length: 36 }, (_, i) => (
              <View
                key={i}
                style={{
                  width: 4,
                  height: Math.max(
                    3,
                    (state.waveform.slice(-36)[i] || 5) * 0.32,
                  ),
                  borderRadius: 3,
                  backgroundColor: cancelHint ? c.danger : c.gold,
                }}
              />
            ))}
          </View>
          <Text
            style={{
              color: cancelHint ? c.danger : c.muted,
              fontFamily: f.body,
              fontSize: 11,
            }}
          >
            {state.error ||
              (locked
                ? `${state.input} · ${state.signalDetected ? 'Voice detected' : state.duration > 2000 ? 'No voice detected — check your microphone' : 'Speak to check your microphone'}`
                : cancelHint
                  ? "Release to discard"
                  : "Release to preview · slide left to discard · ↑ lock")}
          </Text>
          {(locked || state.error) && (
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <Pressable
                accessibilityLabel="Discard recording"
                onPress={() => {
                  void controller.current?.cancel();
                }}
                style={{ padding: 12 }}
              >
                <Ionicons name="trash-outline" color={c.danger} size={22} />
              </Pressable>
              {locked && (
                <>
                  <Pressable
                    accessibilityLabel={
                      state.phase === "paused"
                        ? "Resume recording"
                        : "Pause recording"
                    }
                    onPress={() => {
                      if (state.phase === "paused") controller.current?.resume();
                      else controller.current?.pause();
                    }}
                    style={{ padding: 12 }}
                  >
                    <Ionicons
                      name={state.phase === "paused" ? "mic" : "pause"}
                      color={c.text}
                      size={23}
                    />
                  </Pressable>
                  <Pressable
                    accessibilityLabel="Preview voice note"
                    onPress={() => {
                      void controller.current?.finish();
                    }}
                    style={{
                      padding: 12,
                      backgroundColor: c.gold,
                      borderRadius: 18,
                    }}
                  >
                    <Text style={{ color: c.bg, fontFamily: f.semibold }}>
                      Preview →
                    </Text>
                  </Pressable>
                </>
              )}
              {state.error && (
                <Pressable
                  accessibilityLabel="Open microphone settings"
                  onPress={() => {
                    void Linking.openSettings();
                  }}
                  style={{ padding: 12 }}
                >
                  <Text style={{ color: c.gold }}>Phone settings</Text>
                </Pressable>
              )}
            </View>
          )}
        </View>
      )}
      <View
        {...gesture.panHandlers}
        accessible
        accessibilityRole="button"
        accessibilityLabel="Hold to record. Slide up to lock. Double tap with a screen reader to record hands free."
        accessibilityActions={[
          { name: "activate", label: "Record hands free" },
        ]}
        onAccessibilityAction={() => {
          void controller.current?.begin(true);
        }}
        style={{
          display: hidden && !active ? "none" : "flex",
          width: 46,
          height: 46,
          borderRadius: 19,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: active ? c.danger : c.gold,
          opacity: disabled ? 0.4 : 1,
        }}
      >
        <Ionicons
          name={locked ? "lock-closed" : "mic"}
          color={c.bg}
          size={24}
        />
      </View>
    </View>
  );
}
