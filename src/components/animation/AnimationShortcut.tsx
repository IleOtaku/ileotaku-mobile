import { Text, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { useColors } from '@/lib/theme';
import { MotionPressable } from '../Motion';
import { type } from '../ui';

export function AnimationShortcut({
  beforeNavigate,
}: {
  beforeNavigate?: () => void;
}) {
  const c = useColors();

  return (
    <MotionPressable
      accessibilityLabel="Open the animation screening room"
      onPress={() => {
        beforeNavigate?.();
        router.push('/animations');
      }}
      style={{
        overflow: 'hidden',
        borderRadius: 23,
        borderWidth: 1,
        borderColor: '#eaa28a30',
      }}
    >
      <LinearGradient
        colors={['#33201e', '#211b29', '#181510']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          padding: 20,
          flexDirection: 'row',
          gap: 15,
          alignItems: 'center',
        }}
      >
        <Ionicons name="film-outline" color="#eaa28a" size={30} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={[type.heading, { fontSize: 18 }]}>
            Worlds in motion.
          </Text>
          <Text style={type.small}>Original animations & official streams</Text>
        </View>
        <Ionicons name="arrow-forward" color={c.goldLight} size={20} />
      </LinearGradient>
    </MotionPressable>
  );
}
