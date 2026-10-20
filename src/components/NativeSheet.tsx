import type { PropsWithChildren } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useExperience } from '@/providers/Experience';
import { useColors, fonts as f } from '@/lib/theme';
import { MotionPressable } from './Motion';
export function NativeSheet({
  title,
  close,
  children,
  scroll = true,
}: PropsWithChildren<{ title: string; close: () => void; scroll?: boolean }>) {
  const c = useColors();

  const { reducedMotion } = useExperience(),
    insets = useSafeAreaInsets();
  return (
    <Modal
      transparent
      animationType={reducedMotion ? 'none' : 'slide'}
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={close}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1, justifyContent: 'flex-end' }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close panel"
          onPress={close}
          style={{ position: 'absolute', inset: 0, backgroundColor: '#0009' }}
        />
        <View
          accessibilityViewIsModal
          style={{
            maxHeight: '88%',
            backgroundColor: c.surface,
            borderTopLeftRadius: 32,
            borderTopRightRadius: 32,
            borderWidth: 1,
            borderColor: c.border,
            paddingBottom: Math.max(insets.bottom, 16),
            overflow: 'hidden',
          }}
        >
          <View
            style={{
              alignSelf: 'center',
              width: 40,
              height: 4,
              backgroundColor: c.dim,
              borderRadius: 4,
              marginTop: 10,
            }}
          />
          <View
            style={{
              padding: 20,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
            }}
          >
            <Text
              accessibilityRole="header"
              style={{
                fontFamily: f.title,
                fontSize: 21,
                color: c.text,
                flex: 1,
              }}
            >
              {title}
            </Text>
            <MotionPressable
              accessibilityLabel="Close panel"
              onPress={close}
              style={{ padding: 10 }}
            >
              <Ionicons name="close" color={c.muted} size={23} />
            </MotionPressable>
          </View>
          {scroll ? (
            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{
                paddingHorizontal: 20,
                paddingBottom: 16,
                gap: 14,
              }}
            >
              {children}
            </ScrollView>
          ) : (
            children
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
