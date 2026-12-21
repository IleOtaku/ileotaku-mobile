import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  Alert,
  AppState,
  DeviceEventEmitter,
  Pressable,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { Image } from "expo-image";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useVideoPlayer, VideoView } from "expo-video";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useStories } from "@/hooks/useStories";
import { useLoad } from "@/hooks/useLoad";
import { useAppActive } from "@/hooks/useAppActive";
import { useSession } from "@/providers/Session";
import { deleteStory, viewStory } from "@/lib/stories";
import { shouldRecordStoryView } from "@/lib/accountPreferences";
import { sendDM, startConversation } from "@/lib/messages";
import { getUserProfile } from "@/lib/people";
import { readableError, safeMediaUrl } from "@/lib/policy";
import { useColors, fonts as f } from "@/lib/theme";
import type { Story } from "@/shared/webTypes";
import { Avatar } from "@/components/Avatar";
import { VerificationBadge } from "@/components/VerificationBadge";
import { NativeSheet } from "@/components/NativeSheet";
import { Busy, Button, Field, Notice, type } from "@/components/ui";
export default function Stories() {
  const { uid } = useLocalSearchParams<{ uid: string }>(),
    { user } = useSession(),
    data = useStories();
  if (data.loading) return <Busy />;
  const own = data.stories.filter((story) => story.uid === uid),
    authors = [...new Set(data.stories.map((story) => story.uid))];
  if (!own.length)
    return (
      <Notice
        title="This story has ended."
        detail={data.error || "Stories disappear when their time is up."}
        action="Go back"
        onAction={() => router.back()}
      />
    );
  return (
    <Sequence
      key={`${user?.uid}:${uid}`}
      stories={own}
      nextAuthor={authors[authors.indexOf(uid) + 1]}
      previousAuthor={authors[authors.indexOf(uid) - 1]}
    />
  );
}
function Sequence({
  stories,
  nextAuthor,
  previousAuthor,
}: {
  stories: Story[];
  nextAuthor?: string;
  previousAuthor?: string;
}) {
  const c = useColors();

  const { user, profile } = useSession(),
    foreground = useAppActive(),
    { width, height } = useWindowDimensions();
  const [index, setIndex] = useState(() =>
      Math.max(
        0,
        stories.findIndex((story) => !story.viewedBy.includes(user?.uid || "")),
      ),
    ),
    [paused, setPaused] = useState(false),
    [progress, setProgress] = useState(0),
    [reply, setReply] = useState(""),
    [replyFocused, setReplyFocused] = useState(false),
    [sending, setSending] = useState(false),
    [viewers, setViewers] = useState(false);
  const story = stories[Math.min(index, stories.length - 1)]!,
    own = story.uid === user?.uid,
    elapsed = useRef(0),
    latest = useRef(() => {}),
    replyLock = useRef(false),
    alive = useRef(true);
  function next() {
    setProgress(0);
    if (index + 1 < stories.length) setIndex(index + 1);
    else if (nextAuthor) router.replace(`/stories/${nextAuthor}`);
    else router.back();
  }
  function previous() {
    setProgress(0);
    if (index > 0) setIndex(index - 1);
    else if (previousAuthor) router.replace(`/stories/${previousAuthor}`);
  }
  useLayoutEffect(() => {
    latest.current = next;
  });
  const playing = foreground && !paused && !replyFocused && !viewers;
  useEffect(() => {
    elapsed.current = 0;
  }, [story.id]);
  useEffect(() => {
    if (user && !own && foreground && shouldRecordStoryView(profile))
      void viewStory(story.id, user.uid).catch(() => {});
  }, [story.id, user, own, foreground, profile]);
  useEffect(() => {
    alive.current = true;
    const event = DeviceEventEmitter.addListener(
      "ileotaku:media-interruption",
      () => setPaused(true),
    );
    return () => {
      alive.current = false;
      event.remove();
    };
  }, []);
  useEffect(() => {
    if (!playing || story.mediaType === "video") return;
    let last = Date.now();
    const duration = Math.max(5000, Math.min(15000, story.duration || 7000));
    const timer = setInterval(() => {
      const now = Date.now();
      elapsed.current += now - last;
      last = now;
      setProgress(Math.min(1, elapsed.current / duration));
      if (elapsed.current >= duration) {
        clearInterval(timer);
        latest.current();
      }
    }, 60);
    return () => clearInterval(timer);
  }, [playing, story.id, story.mediaType, story.duration]);
  async function respond() {
    if (!user || !reply.trim() || replyLock.current) return;
    replyLock.current = true;
    setSending(true);
    try {
      const chat = await startConversation(user.uid, story.uid);
      await sendDM(chat, user.uid, `${reply.trim()}\n↪ Reply to your story`);
      if (alive.current) {
        setReply("");
        Alert.alert("Reply sent");
      }
    } catch (error) {
      Alert.alert("Couldn’t send reply", readableError(error));
    } finally {
      replyLock.current = false;
      if (alive.current) setSending(false);
    }
  }
  function remove() {
    Alert.alert("Remove this story?", "It will disappear for everyone.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: () => {
          void deleteStory(story.id, user!.uid).catch((error) =>
            Alert.alert("Couldn’t remove story", readableError(error)),
          );
        },
      },
    ]);
  }
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#090807" }}>
      <Stack.Screen options={{ headerShown: false }} />
      <View
        style={{
          flexDirection: "row",
          gap: 4,
          paddingHorizontal: 14,
          paddingTop: 9,
        }}
      >
        {stories.map((item, i) => (
          <View
            key={item.id}
            style={{
              flex: 1,
              height: 3,
              backgroundColor: "#ffffff35",
              borderRadius: 3,
              overflow: "hidden",
            }}
          >
            <View
              style={{
                width: `${(i < index ? 1 : i === index ? progress : 0) * 100}%`,
                height: 3,
                backgroundColor: c.goldLight,
              }}
            />
          </View>
        ))}
      </View>
      <View
        style={{
          flexDirection: "row",
          padding: 16,
          gap: 10,
          alignItems: "center",
        }}
      >
        <Pressable
          accessibilityLabel={`Visit ${story.displayName}'s profile`}
          onPress={() => router.push(`/creator/${story.uid}`)}
        >
          <Avatar name={story.displayName} uri={story.photoURL} size={40} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
            <Text style={type.heading}>{story.displayName}</Text>
            <VerificationBadge user={story} size={14} />
          </View>
          <Text style={type.small}>
            {new Date(story.createdAt).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            })}
          </Text>
        </View>
        <Pressable
          accessibilityLabel={paused ? "Resume story" : "Pause story"}
          onPress={() => setPaused(!paused)}
          style={{ padding: 12 }}
        >
          <Ionicons name={paused ? "play" : "pause"} color={c.text} size={20} />
        </Pressable>
        <Pressable
          accessibilityLabel="Close stories"
          onPress={() => router.back()}
          style={{ padding: 12 }}
        >
          <Ionicons name="close" size={26} color={c.text} />
        </Pressable>
      </View>
      <Pressable
        accessibilityLabel="Story. Tap the left side for previous, right side for next. Hold to pause."
        onPressIn={() => setPaused(true)}
        onPressOut={() => setPaused(false)}
        onLongPress={() => {}}
        onPress={(event) =>
          event.nativeEvent.locationX < width * 0.35 ? previous() : next()
        }
        style={{
          flex: 1,
          borderRadius: 24,
          overflow: "hidden",
          backgroundColor:
            story.mediaType === "text" &&
            /^#[0-9a-f]{6}$/i.test(story.backgroundColor || "")
              ? story.backgroundColor
              : "#15110e",
          justifyContent: "center",
        }}
      >
        {story.mediaType === "image" ? (
          <Image
            source={safeMediaUrl(story.mediaUrl)}
            contentFit="contain"
            style={{ width: "100%", height: "100%" }}
          />
        ) : story.mediaType === "video" ? (
          <StoryVideo
            key={story.id}
            url={safeMediaUrl(story.mediaUrl)}
            active={playing}
            ended={() => latest.current()}
            progress={setProgress}
          />
        ) : (
          <ScrollView
            contentContainerStyle={{
              padding: 30,
              minHeight: height * 0.48,
              justifyContent: "center",
            }}
          >
            <Text
              style={{
                color: "#fff",
                fontFamily: f.title,
                textAlign: "center",
                fontSize: (story.textContent?.length || 0) > 400 ? 18 : 29,
                lineHeight: (story.textContent?.length || 0) > 400 ? 28 : 40,
              }}
            >
              {story.textContent}
            </Text>
          </ScrollView>
        )}
        {story.caption && (
          <View
            style={{
              position: "absolute",
              bottom: 0,
              left: 0,
              right: 0,
              padding: 20,
              maxHeight: "35%",
              backgroundColor: "#000b",
            }}
          >
            <ScrollView>
              <Text style={type.body}>{story.caption}</Text>
            </ScrollView>
          </View>
        )}
      </Pressable>
      {own ? (
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-around",
            padding: 12,
          }}
        >
          <Button
            secondary
            title={`${story.viewedBy.length} views`}
            onPress={() => setViewers(true)}
          />
          <Button
            secondary
            title="Add another"
            onPress={() => router.push("/story-create")}
          />
          <Button secondary title="Remove" onPress={remove} />
        </View>
      ) : (
        <View
          style={{
            flexDirection: "row",
            padding: 14,
            alignItems: "flex-end",
            gap: 10,
          }}
        >
          <View style={{ flex: 1 }}>
            <Field
              label="Reply privately"
              value={reply}
              onChangeText={setReply}
              placeholder="Say something…"
              maxLength={600}
              onFocus={() => setReplyFocused(true)}
              onBlur={() => setReplyFocused(false)}
              editable={!sending}
            />
          </View>
          <Button
            title="Send"
            disabled={!reply.trim()}
            loading={sending}
            onPress={() => {
              void respond();
            }}
          />
        </View>
      )}
      {viewers && (
        <NativeSheet title="Who stopped by" close={() => setViewers(false)}>
          <Viewers uids={story.viewedBy} />
        </NativeSheet>
      )}
    </SafeAreaView>
  );
}
function StoryVideo({
  url,
  active,
  ended,
  progress,
}: {
  url?: string;
  active: boolean;
  ended(): void;
  progress(value: number): void;
}) {
  const player = useVideoPlayer(url || null, (instance) => {
      instance.loop = false;
      instance.timeUpdateEventInterval = 0.1;
    }),
    callbacks = useRef({ ended, progress });
  useLayoutEffect(() => {
    callbacks.current = { ended, progress };
  }, [ended, progress]);
  useEffect(() => {
    if (active) player.play();
    else player.pause();
    return () => player.pause();
  }, [active, player]);
  useEffect(() => {
    const end = player.addListener("playToEnd", () =>
        callbacks.current.ended(),
      ),
      time = player.addListener("timeUpdate", (event) =>
        callbacks.current.progress(
          player.duration > 0 ? event.currentTime / player.duration : 0,
        ),
      ),
      app = AppState.addEventListener("change", (value) => {
        if (value !== "active") player.pause();
      });
    return () => {
      end.remove();
      time.remove();
      app.remove();
    };
  }, [player]);
  return (
    <VideoView
      player={player}
      nativeControls={false}
      contentFit="contain"
      style={{ width: "100%", height: "100%" }}
    />
  );
}
function Viewers({ uids }: { uids: string[] }) {
  const [count, setCount] = useState(30),
    result = useLoad(
      () => Promise.all(uids.slice(0, count).map(getUserProfile)),
      uids.join(",") + count,
    );
  return (
    <>
      {result.loading ? (
        <Busy />
      ) : result.error ? (
        <Text style={type.small}>{result.error}</Text>
      ) : !uids.length ? (
        <Text style={type.body}>
          Your story is waiting for its first visitor.
        </Text>
      ) : (
        result.data?.map(
          (person) =>
            person && (
              <Pressable
                key={person.uid}
                onPress={() => router.push(`/creator/${person.uid}`)}
                style={{
                  flexDirection: "row",
                  gap: 12,
                  alignItems: "center",
                  padding: 9,
                }}
              >
                <Avatar
                  name={person.displayName}
                  uri={person.photoURL}
                  size={38}
                />
                <Text style={type.body}>{person.displayName}</Text>
                <VerificationBadge user={person} size={14} />
              </Pressable>
            ),
        )
      )}
      {count < uids.length && (
        <Button
          secondary
          title="More viewers"
          onPress={() => setCount(count + 30)}
        />
      )}
    </>
  );
}
