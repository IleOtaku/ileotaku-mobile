import { Alert, Pressable } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { verificationBadge, type BadgeSource } from '@/lib/badges';
export function VerificationBadge({
  user,
  size = 17,
}: {
  user: BadgeSource;
  size?: number;
}) {
  const badge = verificationBadge(user);
  if (!badge) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={badge.label}
      hitSlop={12}
      onPress={() =>
        Alert.alert(
          badge.label,
          badge.tier === 'founder'
            ? 'A founding member of IleOtaku.'
            : badge.tier === 'admin'
              ? 'A member of the IleOtaku team.'
              : badge.tier === 'verified'
                ? 'This account has an active member verification.'
                : 'This account was reviewed by the IleOtaku team.',
        )
      }
    >
      <Ionicons name="checkmark-circle" size={size} color={badge.color} />
    </Pressable>
  );
}
