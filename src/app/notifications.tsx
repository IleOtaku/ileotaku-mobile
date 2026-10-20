import { useState } from 'react';
import { Alert, FlatList, Text, View } from 'react-native';
import { router } from 'expo-router';
import { openBrowserAsync } from 'expo-web-browser';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSession } from '@/providers/Session';
import { useSocial } from '@/providers/Social';
import {
  deleteNotification,
  markAllAsRead,
  markAsRead,
} from '@/lib/notifications';
import { appDestination } from '@/lib/appLinks';
import { readableError, safeMediaUrl } from '@/lib/policy';
import { useColors } from '@/lib/theme';
import type { AppNotification } from '@/shared/webTypes';
import { Avatar } from '@/components/Avatar';
import { MotionPressable } from '@/components/Motion';
import { Button, Label, Notice, type } from '@/components/ui';
export default function Notifications() {
  const c = useColors();

  const { user } = useSession(),
    social = useSocial(),
    [busy, setBusy] = useState(false),
    [unreadOnly, setUnreadOnly] = useState(false);
  async function open(notification: AppNotification) {
    if (!user) return;
    try {
      await markAsRead(user.uid, notification.id);
      const destination = appDestination(notification.actionURL);
      if (destination) router.push(destination);
      else {
        const url = safeMediaUrl(
          notification.actionURL.startsWith('/')
            ? `https://ileotaku.com${notification.actionURL}`
            : notification.actionURL,
        );
        if (
          url &&
          ['ileotaku.com', 'www.ileotaku.com'].includes(new URL(url).hostname)
        )
          await openBrowserAsync(url);
      }
    } catch (e) {
      Alert.alert('Couldn’t open activity', readableError(e));
    }
  }
  if (!user)
    return (
      <Notice
        title="Your world is waiting."
        detail="Sign in for updates from your people and favourite stories."
        action="Sign in"
        onAction={() => router.push('/auth')}
      />
    );
  return (
    <View style={{ flex: 1, padding: 22, gap: 18 }}>
      <Label>YOUR WORLD, IN MOTION</Label>
      <Text style={type.title}>You’re part of it.</Text>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button
          secondary
          title={unreadOnly ? 'Show all activity' : 'Unread activity'}
          onPress={() => setUnreadOnly(!unreadOnly)}
          style={{ flex: 1 }}
        />
        <Button
          secondary
          title="Mark all read"
          loading={busy}
          onPress={() => {
            setBusy(true);
            void markAllAsRead(user.uid)
              .catch((e) =>
                Alert.alert('Couldn’t mark activity', readableError(e)),
              )
              .finally(() => setBusy(false));
          }}
        />
      </View>
      <FlatList
        data={social.notifications.filter(
          (item) => !unreadOnly || !item.isRead,
        )}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ gap: 13, paddingBottom: 30, flexGrow: 1 }}
        ListEmptyComponent={
          <Notice
            title="All quiet for now."
            detail="The next chapter, reply or little celebration will find you here."
          />
        }
        renderItem={({ item }) => (
          <MotionPressable
            accessibilityLabel={`${item.isRead ? '' : 'Unread: '}${item.title}. ${item.body}`}
            onPress={() => {
              void open(item);
            }}
            onLongPress={() =>
              Alert.alert('Remove activity?', item.title, [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Remove',
                  style: 'destructive',
                  onPress: () => {
                    void deleteNotification(user.uid, item.id).catch((e) =>
                      Alert.alert('Couldn’t remove activity', readableError(e)),
                    );
                  },
                },
              ])
            }
            style={{
              flexDirection: 'row',
              gap: 13,
              borderWidth: 1,
              borderColor: item.isRead ? c.border : c.gold + '60',
              backgroundColor: item.isRead ? c.surface : '#2a2115',
              borderRadius: 22,
              padding: 17,
            }}
          >
            <Avatar
              name={item.title}
              uri={item.imageURL}
              size={42}
              radius={15}
            />
            <View style={{ flex: 1, gap: 6 }}>
              <Text style={[type.heading, { fontSize: 15 }]}>{item.title}</Text>
              <Text style={type.small}>{item.body}</Text>
              <Text style={[type.small, { color: c.dim, fontSize: 9 }]}>
                {new Date(item.createdAt).toLocaleString()}
              </Text>
            </View>
            {!item.isRead && (
              <Ionicons
                name="ellipse"
                size={7}
                color={c.gold}
                style={{ marginTop: 6 }}
              />
            )}
          </MotionPressable>
        )}
      />
    </View>
  );
}
