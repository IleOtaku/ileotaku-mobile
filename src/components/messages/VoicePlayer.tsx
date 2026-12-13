import { audioActivity } from "@/lib/audioActivity";
import { voicePlaybackUrl } from "@/lib/voiceMedia";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Alert, AppState, DeviceEventEmitter, Text, View } from "react-native";
import {
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
} from "expo-audio";
import { useFocusEffect } from "expo-router";
import Slider from "@react-native-community/slider";
import Ionicons from "@expo/vector-icons/Ionicons";
import { clock } from "@/lib/messagePresentation";
import { useColors, fonts as f } from "@/lib/theme";
import { MotionPressable } from "../Motion";
export function VoicePlayer({
  uri,
  duration = 0,
  waveform = [],
  active = true,
}: {
  uri: string;
  duration?: number;
  waveform?: number[];
  active?: boolean;
}) {
  const c = useColors();

  const player = useAudioPlayer(voicePlaybackUrl(uri), { updateInterval: 100 }),
    status = useAudioPlayerStatus(player),
    [speed, setSpeed] = useState(1),
    [failedSource, setFailedSource] = useState<string | null>(null),
    [attempt, setAttempt] = useState(0);
  const failed = !!status.error || (failedSource === uri && !status.isLoaded);
  useEffect(() => {
    if (status.isLoaded || status.error) return;
    const timer = setTimeout(() => setFailedSource(uri), 8000);
    return () => clearTimeout(timer);
  }, [uri, status.isLoaded, status.error, attempt]);
  useEffect(() => {
    if (!active) player.pause();
  }, [active, player]);
  useFocusEffect(
    useCallback(
      () => () => {
        try {
          player.pause();
        } catch {}
      },
      [player],
    ),
  );
  useEffect(() => {
    const focus = DeviceEventEmitter.addListener(
      "ileotaku:voice-focus",
      (id) => {
        if (id !== uri) player.pause();
      },
    );
    const event = AppState.addEventListener("change", (state) => {
      if (state !== "active") player.pause();
    });
    return () => {
      event.remove();
      focus.remove();
      player.pause();
    };
  }, [player, uri]);
  return (
    <View style={{ width: 225, gap: 4 }}>
      {failed && <Text accessibilityRole="alert" style={{ color: c.danger, fontSize: 11 }}>{uri.startsWith('file:') ? 'Couldn’t open this recording. Tap to retry, or record it again.' : 'Couldn’t load this voice note. Check your connection and tap to retry.'}</Text>}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <MotionPressable
          accessibilityLabel={
            failed ? "Retry voice note" : status.playing ? "Pause voice note" : "Play voice note"
          }
          disabled={!active || (!status.isLoaded && !failed)}
          onPress={async () => {
            if (failed) { setFailedSource(null); setAttempt(value => value + 1); player.replace(voicePlaybackUrl(uri)); return; }
            if (audioActivity()) { Alert.alert('Audio is busy', 'Finish your recording or call before playing a voice note.'); return; }
            try {
            DeviceEventEmitter.emit("ileotaku:voice-focus", uri);
            await setAudioModeAsync({
              playsInSilentMode: true,
              allowsRecording: false,
              shouldPlayInBackground: false,
            });
            if (status.playing) player.pause();
            else {
              if (
                status.didJustFinish ||
                (status.duration > 0 && status.currentTime >= status.duration - 0.1)
              )
                await player.seekTo(0);
              player.play();
            }
            } catch {
              Alert.alert("Voice note couldn’t play", "Check your connection and try again.");
            }
          }}
          style={{
            width: 42,
            height: 42,
            borderRadius: 21,
            backgroundColor: "#ffffff15",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {!status.isLoaded && !failed ? <ActivityIndicator color={c.goldLight} accessibilityLabel="Loading voice note" /> : <Ionicons
            name={failed ? 'refresh' : status.playing ? 'pause' : 'play'}
            color={c.goldLight}
            size={23}
          />}
        </MotionPressable>
        <View
          pointerEvents="none"
          style={{
            flex: 1,
            height: 35,
            flexDirection: "row",
            alignItems: "center",
            gap: 2,
          }}
        >
          {(waveform.length
            ? waveform.slice(0, 32)
            : Array.from({ length: 28 }, () => 24)
          ).map((value, index, bars) => (
            <View
              key={index}
              style={{
                width: 3,
                borderRadius: 2,
                height: Math.max(4, Math.min(30, value * 0.3)),
                backgroundColor:
                  index / bars.length <
                  status.currentTime / (status.duration || duration || 1)
                    ? c.goldLight
                    : "#ffffff38",
              }}
            />
          ))}
        </View>
      </View>
      <Slider
        accessibilityLabel="Seek voice note"
        disabled={!active || !status.isLoaded}
        style={{ height: 26 }}
        minimumValue={0}
        maximumValue={status.duration || duration || 1}
        value={status.currentTime}
        minimumTrackTintColor={c.gold}
        maximumTrackTintColor="#ffffff20"
        thumbTintColor={c.gold}
        onSlidingComplete={(value) => {
          void player.seekTo(value);
        }}
      />
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Text style={{ color: c.muted, fontFamily: f.body, fontSize: 10 }}>
          {clock(
            status.playing ? status.currentTime : status.duration || duration,
          )}
        </Text>
        <MotionPressable
          accessibilityLabel={`Voice playback ${speed} times speed`}
          disabled={!active || !status.isLoaded}
          onPress={() => {
            const next = speed === 1 ? 1.5 : speed === 1.5 ? 2 : 1;
            player.setPlaybackRate(next);
            setSpeed(next);
          }}
          style={{ minWidth: 44, minHeight: 28, alignItems: "center" }}
        >
          <Text
            style={{ color: c.goldLight, fontFamily: f.semibold, fontSize: 11 }}
          >
            {speed}×
          </Text>
        </MotionPressable>
      </View>
    </View>
  );
}
