import { useState } from "react";
import { Linking, Text, View } from "react-native";
import * as Notifications from "expo-notifications";
import { CHANNELS, ensureNotificationChannels } from "@/lib/notificationActions";
import { usePush } from "@/providers/Push";
import { useSession } from "@/providers/Session";
import { useColors } from "@/lib/theme";
import { Button, Label, type } from "./ui";
export function PushSettings() {
  const c = useColors();

  const push = usePush(),
    { user } = useSession();
  const [testResult, setTestResult] = useState("");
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
      <Button secondary title="Test notifications with the app closed" disabled={!push.enabled || push.busy} onPress={() => { void push.test(); }} />
      {!!push.testResult && <Text accessibilityLiveRegion="polite" style={type.small}>{push.testResult}</Text>}
      <Button secondary title="Test this phone’s notification sound" disabled={push.busy} onPress={() => {
        void (async () => {
          if (!(await Notifications.requestPermissionsAsync()).granted) throw Error('Allow notifications in phone settings first.');
          await ensureNotificationChannels();
          await Notifications.scheduleNotificationAsync({ content: { title: 'You’re at home with IleOtaku', body: 'This is your IleOtaku notification sound.', sound: 'notification.mp3', data: { kind: 'notification-test', url: '/notifications', targetUid: user.uid } }, trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 1, channelId: CHANNELS.activity } });
          setTestResult('A local test was scheduled. This checks phone permission and sound; background messages also need device registration.');
        })().catch(error => setTestResult(error instanceof Error ? error.message : 'The local test could not be scheduled.'));
      }} />
      <Button secondary title="Open phone notification settings" onPress={() => { void Linking.openSettings(); }} />
      {!!testResult && <Text accessibilityLiveRegion="polite" style={type.small}>{testResult}</Text>}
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
