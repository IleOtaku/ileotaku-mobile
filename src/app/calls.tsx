import { useEffect, useState } from "react";
import { FlatList, Pressable, Text, View } from "react-native";
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  where,
} from "firebase/firestore";
import { router } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { firebase } from "@/lib/firebase";
import { getUserProfile } from "@/lib/people";
import type { DirectCall } from "@/lib/callTypes";
import type { Conversation, UserProfile } from "@/shared/webTypes";
import { useSession } from "@/providers/Session";
import { useCalling } from "@/providers/Calling";
import { useLoad } from "@/hooks/useLoad";
import { Avatar } from "@/components/Avatar";
import { Button, Busy, Notice, type } from "@/components/ui";
import { clock } from "@/lib/messagePresentation";
import { useColors } from "@/lib/theme";
export default function Calls() {
  const { user } = useSession();
  return user ? (
    <History key={user.uid} uid={user.uid} />
  ) : (
    <Notice
      title="Stay close to your people."
      action="Sign in"
      onAction={() => router.push("/auth")}
    />
  );
}
function History({ uid }: { uid: string }) {
  const c = useColors();

  const [incoming, setIncoming] = useState<DirectCall[]>([]),
    [outgoing, setOutgoing] = useState<DirectCall[]>([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [count, setCount] = useState(30),
    calling = useCalling();
  useEffect(() => {
    const fail = () => {
        setLoading(false);
        setError(
          "Your call history couldn’t load. Reopen this screen to try again.",
        );
      },
      watch = (field: string, apply: (calls: DirectCall[]) => void) =>
        onSnapshot(
          query(collection(firebase().db, "calls"), where(field, "==", uid)),
          (snap) => {
            apply(
              snap.docs.map(
                (row) => ({ ...row.data(), callId: row.id }) as DirectCall,
              ),
            );
            setLoading(false);
          },
          fail,
        );
    const a = watch("callerUid", setOutgoing),
      b = watch("calleeUid", setIncoming);
    return () => {
      a();
      b();
    };
  }, [uid]);
  const calls = [
      ...new Map(
        [...incoming, ...outgoing].map((call) => [call.callId, call]),
      ).values(),
    ].sort((a, b) => b.startedAt.localeCompare(a.startedAt)),
    people = [
      ...new Set(
        calls
          .slice(0, count)
          .map((call) =>
            call.callerUid === uid ? call.calleeUid : call.callerUid,
          ),
      ),
    ],
    profiles = useLoad(
      async () =>
        Object.fromEntries(
          (await Promise.all(people.map(getUserProfile)))
            .filter((person): person is UserProfile => !!person)
            .map((person) => [person.uid, person]),
        ),
      people.join(","),
    );
  async function callback(call: DirectCall) {
    const id =
        call.conversationId ||
        [call.callerUid, call.calleeUid].sort().join("_"),
      row = await getDoc(doc(firebase().db, "conversations", id));
    if (row.exists())
      await calling.start(
        { ...row.data(), id } as Conversation,
        call.mode || "audio",
      );
  }
  if (loading) return <Busy />;
  return (
    <FlatList
      data={calls.slice(0, count)}
      keyExtractor={(call) => call.callId}
      contentContainerStyle={{ padding: 24, gap: 16, paddingBottom: 60 }}
      ListHeaderComponent={
        <View style={{ gap: 10 }}>
          <Text style={type.title}>A familiar{"\n"}voice.</Text>
          <Text style={type.body}>
            Recent calls with your people. Circle calls appear in their
            conversation.
          </Text>
          {!!error && <Text style={{ color: c.danger }}>{error}</Text>}
        </View>
      }
      renderItem={({ item }) => {
        const other = item.callerUid === uid ? item.calleeUid : item.callerUid,
          person = profiles.data?.[other],
          missed = !item.answeredAt && item.calleeUid === uid;
        return (
          <View
            style={{
              padding: 17,
              backgroundColor: c.surface,
              borderRadius: 23,
              flexDirection: "row",
              gap: 13,
              alignItems: "center",
            }}
          >
            <Avatar
              name={person?.displayName || item.callerName || "Reader"}
              uri={person?.photoURL}
              size={49}
            />
            <Pressable
              onPress={() =>
                router.push(
                  `/chat/${item.conversationId || [uid, other].sort().join("_")}`,
                )
              }
              style={{ flex: 1, gap: 5 }}
            >
              <Text
                style={[type.heading, { color: missed ? c.danger : c.text }]}
              >
                {person?.displayName || "IleOtaku member"}
              </Text>
              <Text style={type.small}>
                {missed
                  ? "Missed"
                  : item.status === "declined"
                    ? "Declined"
                    : item.answeredAt
                      ? clock(item.duration || 0)
                      : "No answer"}{" "}
                ·{" "}
                {new Date(item.startedAt).toLocaleString([], {
                  month: "short",
                  day: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </Text>
            </Pressable>
            <Pressable
              accessibilityLabel={`Call ${person?.displayName || "this member"} again`}
              onPress={() => {
                void callback(item).catch(() =>
                  setError("This conversation couldn’t open."),
                );
              }}
              style={{ padding: 12 }}
            >
              <Ionicons
                name={
                  item.mode === "video" ? "videocam-outline" : "call-outline"
                }
                size={24}
                color={c.gold}
              />
            </Pressable>
          </View>
        );
      }}
      ListEmptyComponent={
        <Notice
          title="Your first call is a conversation away."
          detail="Open a chat and tap the phone or camera."
        />
      }
      ListFooterComponent={
        count < calls.length ? (
          <Button
            secondary
            title="Earlier calls"
            onPress={() => setCount(count + 30)}
          />
        ) : undefined
      }
    />
  );
}
