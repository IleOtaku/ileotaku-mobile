import { useRef, useState } from "react";
import { FlatList, Pressable, ScrollView, Text, View } from "react-native";
import { Image } from "expo-image";
import { router, Stack, useLocalSearchParams } from "expo-router";
import type { QueryDocumentSnapshot } from "firebase/firestore";
import { useSession } from "@/providers/Session";
import { conversationAssets, type AssetKind } from "@/lib/conversationAssets";
import { useLoad } from "@/hooks/useLoad";
import { readableError, safeMediaUrl } from "@/lib/policy";
import { useColors } from "@/lib/theme";
import type { DMMessage } from "@/shared/webTypes";
import { VoicePlayer } from "@/components/messages/VoicePlayer";
import { MediaViewer } from "@/components/messages/MediaViewer";
import { Button, Busy, Notice, type } from "@/components/ui";
export default function Assets() {
  const { id } = useLocalSearchParams<{ id: string }>(),
    { user } = useSession();
  return user ? (
    <Browser key={`${user.uid}:${id}`} id={id} uid={user.uid} />
  ) : (
    <Notice
      title="Your shared moments are private."
      action="Sign in"
      onAction={() => router.push("/auth")}
    />
  );
}
function Browser({ id, uid }: { id: string; uid: string }) {
  const c = useColors();

  const [kind, setKind] = useState<AssetKind>("Media"),
    [extra, setExtra] = useState<DMMessage[]>([]),
    [cursor, setCursor] = useState<QueryDocumentSnapshot>(),
    [hasMore, setHasMore] = useState(true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [viewer, setViewer] = useState<DMMessage | null>(null);
  const generation = useRef(0);
  const page = useLoad(
      () => conversationAssets(id, uid, kind),
      `${uid}:${id}:${kind}`,
    ),
    items = [...(page.data?.items || []), ...extra];
  async function more() {
    if (busy || !page.data || !(cursor ? hasMore : page.data.hasMore)) return;
    const epoch = generation.current;
    setBusy(true);
    try {
      const result = await conversationAssets(
        id,
        uid,
        kind,
        cursor || page.data.cursor,
      );
      if (epoch !== generation.current) return;
      setExtra((previous) => [...previous, ...result.items]);
      setCursor(result.cursor);
      setHasMore(result.hasMore);
      setError("");
    } catch (error) {
      if (epoch === generation.current) setError(readableError(error));
    } finally {
      if (epoch === generation.current) setBusy(false);
    }
  }
  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        horizontal
        style={{ flexGrow: 0 }}
        contentContainerStyle={{ padding: 18, gap: 8 }}
      >
        {(["Media", "Voice", "Files", "Kept", "Links"] as AssetKind[]).map(
          (tab) => (
            <Button
              key={tab}
              secondary={tab !== kind}
              title={tab}
              onPress={() => {
                generation.current++; setBusy(false);
              setKind(tab);
                setExtra([]);
                setCursor(undefined);
                setHasMore(true);
              }}
            />
          ),
        )}
      </ScrollView>
      {page.loading ? (
        <Busy />
      ) : page.error ? (
        <Notice
          title="Shared moments couldn’t load."
          detail={page.error}
          action="Try again"
          onAction={() => {
            void page.reload();
          }}
        />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => `${item.id}:${item.mediaUrl || ""}`}
          contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 50 }}
          renderItem={({ item }) => (
            <Pressable
              accessibilityLabel={
                item.text ||
                item.mediaFileName ||
                `Open ${item.mediaType || "kept message"}`
              }
              onPress={() => {
                if (item.mediaUrl) setViewer(item);
              }}
              style={{
                padding: 15,
                borderRadius: 22,
                backgroundColor: c.surface,
                gap: 10,
              }}
            >
              {kind === "Media" ? (
                <Image
                  source={safeMediaUrl(item.mediaUrl)}
                  contentFit="cover"
                  style={{ height: 200, borderRadius: 16 }}
                />
              ) : item.mediaType === "voice" && item.mediaUrl ? (
                <VoicePlayer
                  uri={item.mediaUrl}
                  duration={item.mediaDuration}
                  waveform={item.mediaWaveform}
                />
              ) : (
                <Text style={type.body}>
                  {item.text || item.mediaFileName || item.mediaType}
                </Text>
              )}
              {kind === "Media" && !!item.text && (
                <Text style={type.body}>{item.text}</Text>
              )}
              <Text style={type.small}>
                {new Date(item.createdAt).toLocaleDateString()}
              </Text>
            </Pressable>
          )}
          ListEmptyComponent={
            <Notice
              title={`No ${kind.toLowerCase()} here yet.`}
              detail="Protected, expired and removed messages stay out of this browser."
            />
          }
          ListFooterComponent={
            <View style={{ gap: 12 }}>
              {!!error && <Text style={{ color: c.danger }}>{error}</Text>}
              {(cursor ? hasMore : page.data?.hasMore) && (
                <Button
                  secondary
                  title="Earlier shared moments"
                  loading={busy}
                  onPress={() => {
                    void more();
                  }}
                />
              )}
            </View>
          }
        />
      )}
      {/* Private viewers draw inside this screen, so the header steps aside while one is open. */}
      <Stack.Screen options={{ headerShown: !viewer }} />
      {viewer && (
        <MediaViewer message={viewer} uid={uid} close={() => setViewer(null)} />
      )}
    </View>
  );
}
