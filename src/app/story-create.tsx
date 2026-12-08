import { hasPlatinum } from '@/lib/accountPreferences';
import { useEffect, useRef, useState } from "react";
import { Alert, Pressable, ScrollView, Text, View } from "react-native";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { randomUUID } from "expo-crypto";
import { router } from "expo-router";
import { useSession } from "@/providers/Session";
import { createNativeStory, STORY_DURATIONS } from "@/lib/stories";
import { readableError } from "@/lib/policy";
import type { MessageAttachment } from "@/lib/messageMedia";
import { useColors } from "@/lib/theme";
import { Button, Field, Label, Notice, type } from "@/components/ui";
import { FeedVideo } from "@/components/FeedVideo";
export default function CreateStory() {
  const c = useColors();

  const { user, profile } = useSession(),
    [text, setText] = useState(""),
    [color, setColor] = useState("#40331d"),
    [duration, setDuration] = useState(86400000),
    [attachment, setAttachment] = useState<MessageAttachment>(),
    [busy, setBusy] = useState(false),
    [progress, setProgress] = useState(0),
    [error, setError] = useState("");
  const id = useRef(randomUUID()),
    upload = useRef<AbortController | undefined>(undefined),
    lock = useRef(false);
  useEffect(() => () => upload.current?.abort(), []);
  if (!user || !profile)
    return (
      <Notice
        title="Share a piece of your day."
        action="Sign in"
        onAction={() => router.push("/auth")}
      />
    );
  async function pick() {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images", "videos"],
        quality: 1,
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      if (!asset) return;
      setAttachment({
        uri: asset.uri,
        kind: asset.type === "video" ? "video" : "image",
        name:
          asset.fileName ||
          (asset.type === "video" ? "story.mp4" : "story.jpg"),
        mimeType:
          asset.mimeType ||
          (asset.type === "video" ? "video/mp4" : "image/jpeg"),
        ...(asset.duration ? { duration: asset.duration / 1000 } : {}),
        width: asset.width,
        height: asset.height,
      });
      setError("");
    } catch (error) {
      setError(readableError(error));
    }
  }
  async function publish() {
    if (!user || lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    upload.current = new AbortController();
    const signal = upload.current.signal;
    try {
      await createNativeStory(
        user.uid,
        id.current,
        { text, color, duration, attachment },
        signal,
        setProgress,
      );
      if (signal.aborted) return;
      Alert.alert("Your story is live");
      router.replace(`/stories/${user.uid}`);
    } catch (error) {
      if (!signal.aborted) setError(readableError(error));
    } finally {
      lock.current = false;
      if (!signal.aborted) setBusy(false);
    }
  }
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ padding: 24, gap: 20, paddingBottom: 60 }}
    >
      <Label>A SMALL WINDOW INTO YOUR WORLD</Label>
      <Text style={type.title}>Make today{"\n"}a story.</Text>
      <View
        style={{
          backgroundColor: color,
          minHeight: 300,
          borderRadius: 28,
          padding: attachment ? 0 : 25,
          overflow: "hidden",
          justifyContent: "center",
        }}
      >
        {attachment?.kind === "image" ? (
          <Image
            source={attachment.uri}
            contentFit="contain"
            style={{ height: 330 }}
          />
        ) : attachment?.kind === "video" ? (
          <View style={{ height: 330 }}>
            <FeedVideo url={attachment.uri} active muted={false} />
          </View>
        ) : (
          <Text
            style={[
              type.heading,
              {
                fontSize: text.length > 400 ? 16 : 27,
                textAlign: "center",
                color: "#fff",
              },
            ]}
          >
            {text || "A thought. A laugh. A little of you."}
          </Text>
        )}
      </View>
      <Field
        label={attachment ? "Caption" : "Your story"}
        value={text}
        onChangeText={setText}
        maxLength={attachment ? 200 : 1500}
        multiline
        editable={!busy}
        placeholder="What’s on your mind?"
      />
      {!attachment && (
        <View style={{ flexDirection: "row", gap: 12 }}>
          {["#40331d", "#382650", "#1d4239", "#4b2435", "#182b48"].map(
            (value) => (
              <Pressable
                key={value}
                accessibilityLabel={`Story background ${value}`}
                accessibilityState={{ selected: color === value }}
                onPress={() => setColor(value)}
                style={{
                  width: 43,
                  height: 43,
                  borderRadius: 16,
                  backgroundColor: value,
                  borderWidth: 2,
                  borderColor: color === value ? c.gold : c.border,
                }}
              />
            ),
          )}
        </View>
      )}
      <Button
        secondary
        title={attachment ? "Change photo or video" : "Add a photo or video"}
        disabled={busy}
        onPress={() => {
          void pick();
        }}
      />
      {attachment && (
        <Button
          secondary
          title="Make a text story instead"
          disabled={busy}
          onPress={() => setAttachment(undefined)}
        />
      )}
      {hasPlatinum(profile) ? (
        <>
          <Label>HOW LONG SHOULD IT STAY?</Label>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8 }}
          >
            {STORY_DURATIONS.map((option) => (
              <Button
                key={option.ms}
                secondary={duration !== option.ms}
                title={option.label}
                disabled={busy}
                onPress={() => setDuration(option.ms)}
              />
            ))}
          </ScrollView>
        </>
      ) : (
        <Text style={type.small}>
          Your story stays for 24 hours. Videos can be up to 30 seconds.
        </Text>
      )}
      {error && (
        <Text accessibilityRole="alert" style={{ color: c.danger }}>
          {error}
        </Text>
      )}
      <Button
        title={busy ? `Sharing · ${progress}%` : "Share my story"}
        loading={busy}
        disabled={!text.trim() && !attachment}
        onPress={() => {
          void publish();
        }}
      />
    </ScrollView>
  );
}
