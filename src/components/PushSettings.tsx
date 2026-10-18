import { Text, View } from "react-native";
import { usePush } from "@/providers/Push";
import { useSession } from "@/providers/Session";
import { colors as c } from "@/lib/theme";
import { Button, Label, type } from "./ui";
export function PushSettings() {
  const push = usePush(),
    { user } = useSession();
  if (!user) return null;
  return (
    <View
      style={{
        padding: 20,
        borderRadius: 22,
        backgroundColor: c.surface,
        gap: 12,
      }}
    >
      <Label>DON’T MISS YOUR PEOPLE</Label>
      <Text style={type.body}>
        {push.enabled
          ? "Notifications are enabled for this phone."
          : "Get messages, call alerts and activity when you’re away from the app."}
      </Text>
      <Button
        title={
          push.enabled
            ? "Turn off notifications on this phone"
            : "Enable notifications"
        }
        secondary={push.enabled}
        loading={push.busy}
        onPress={() => {
          void (push.enabled ? push.disable() : push.enable());
        }}
      />
      {push.error && (
        <Text
          accessibilityRole="alert"
          style={[type.small, { color: c.danger }]}
        >
          {push.error}
        </Text>
      )}
    </View>
  );
}
