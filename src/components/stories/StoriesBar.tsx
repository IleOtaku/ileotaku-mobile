import { Pressable, ScrollView, Text, View } from "react-native";
import { router } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useStories } from "@/hooks/useStories";
import { useSession } from "@/providers/Session";
import { Avatar } from "../Avatar";
import { useColors, fonts as f } from "@/lib/theme";
export function StoriesBar() {
  const c = useColors();

  const { user, profile } = useSession(),
    { stories } = useStories();
  if (!user) return null;
  const people = [...new Set(stories.map((story) => story.uid))];
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 17, paddingVertical: 5 }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Add to your story"
        onPress={() => router.push("/story-create")}
        style={{ alignItems: "center", width: 68, gap: 8 }}
      >
        <View>
          <Avatar
            uri={profile?.photoURL}
            name={profile?.displayName || "You"}
            size={59}
            radius={23}
          />
          <View
            style={{
              position: "absolute",
              right: -4,
              bottom: -3,
              backgroundColor: c.gold,
              borderRadius: 12,
              padding: 3,
            }}
          >
            <Ionicons name="add" color={c.bg} size={16} />
          </View>
        </View>
        <Text style={{ color: c.muted, fontFamily: f.body, fontSize: 10 }}>
          Your story
        </Text>
      </Pressable>
      {people.map((uid) => {
        const own = stories.filter((story) => story.uid === uid),
          story = own[0]!,
          unseen = own.some((item) => !item.viewedBy.includes(user.uid));
        return (
          <Pressable
            key={uid}
            accessibilityRole="button"
            accessibilityLabel={`View ${uid === user.uid ? "your" : story.displayName + "’s"} stories`}
            onPress={() => router.push(`/stories/${uid}`)}
            style={{ alignItems: "center", gap: 8, width: 68 }}
          >
            <View
              style={{
                borderRadius: 27,
                padding: 3,
                borderWidth: 2,
                borderColor: unseen ? c.gold : c.dim,
              }}
            >
              <Avatar
                name={story.displayName}
                uri={story.photoURL}
                size={53}
                radius={21}
              />
            </View>
            <Text
              numberOfLines={1}
              style={{
                color: unseen ? c.text : c.muted,
                fontFamily: f.body,
                fontSize: 10,
              }}
            >
              {uid === user.uid
                ? "View yours"
                : story.displayName.split(" ")[0]}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
