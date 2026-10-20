import { Text, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSocial } from '@/providers/Social';
import { useColors, fonts as f } from '@/lib/theme';
import { MotionPressable } from './Motion';
export function SocialShortcuts({
  beforeNavigate,
}: {
  beforeNavigate?: () => void;
}) {
  const c = useColors();

  const { unread, alerts } = useSocial();
  return (
    <View style={{ flexDirection: 'row', gap: 12 }}>
      {[
        {
          icon: 'chatbubbles-outline' as const,
          route: '/messages' as const,
          title: 'Your people',
          detail: unread ? `${unread} unread moments` : 'Messages & circles',
          count: unread,
        },
        {
          icon: 'notifications-outline' as const,
          route: '/notifications' as const,
          title: 'Your world',
          detail: alerts ? `${alerts} new updates` : 'Activity & little wins',
          count: alerts,
        },
      ].map((item) => (
        <MotionPressable
          key={item.route}
          accessibilityLabel={`${item.title}. ${item.detail}`}
          onPress={() => {
            beforeNavigate?.();
            router.push(item.route);
          }}
          style={{
            flex: 1,
            padding: 17,
            borderRadius: 22,
            backgroundColor: c.surface,
            borderWidth: 1,
            borderColor: item.count ? c.gold + '60' : c.border,
            gap: 10,
          }}
        >
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <Ionicons name={item.icon} color={c.gold} size={25} />
            {item.count > 0 && (
              <View
                style={{
                  borderRadius: 12,
                  backgroundColor: c.gold,
                  paddingHorizontal: 7,
                  paddingVertical: 2,
                }}
              >
                <Text
                  style={{ color: c.bg, fontFamily: f.semibold, fontSize: 10 }}
                >
                  {item.count > 99 ? '99+' : item.count}
                </Text>
              </View>
            )}
          </View>
          <View style={{ gap: 4 }}>
            <Text style={{ fontFamily: f.title, color: c.text, fontSize: 14 }}>
              {item.title}
            </Text>
            <Text style={{ fontFamily: f.body, color: c.muted, fontSize: 10 }}>
              {item.detail}
            </Text>
          </View>
        </MotionPressable>
      ))}
    </View>
  );
}
