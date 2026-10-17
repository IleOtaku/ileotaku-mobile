import { useEffect } from 'react';
import { View } from 'react-native';
import { Tabs } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useExperience } from '@/providers/Experience';
import { colors as c, fonts as f } from '@/lib/theme';
const icons = { index: ['compass-outline', 'compass'], feed: ['play-circle-outline', 'play-circle'], library: ['bookmarks-outline', 'bookmarks'], profile: ['person-circle-outline', 'person-circle'] } as const;
function TabIcon({ route, focused, color }: { route: string; focused: boolean; color: string }) {
  const { reducedMotion } = useExperience(), scale = useSharedValue(1);
  useEffect(() => { scale.set(reducedMotion ? 1 : withSpring(focused ? 1.12 : 1, { damping: 12, stiffness: 260, reduceMotion: ReduceMotion.System })); }, [focused, reducedMotion, scale]);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  const pair = icons[route as keyof typeof icons] ?? ['ellipse-outline', 'ellipse'];
  return <View style={{ alignItems: 'center', justifyContent: 'center', width: 54, height: 33 }}><View style={{ position: 'absolute', width: 48, height: 30, borderRadius: 16, backgroundColor: focused ? c.raised : 'transparent' }} /><Animated.View style={animated}><Ionicons name={pair[focused ? 1 : 0]} color={color} size={23} /></Animated.View></View>;
}
export default function TabsLayout() {
  const { haptic } = useExperience();
  return <Tabs screenListeners={{ tabPress: () => haptic() }} screenOptions={({ route }) => ({ headerShown: false, tabBarActiveTintColor: c.goldLight, tabBarInactiveTintColor: c.dim, tabBarStyle: { backgroundColor: c.bg, borderTopColor: c.border, minHeight: 72, paddingTop: 8 }, tabBarLabelStyle: { fontFamily: f.semibold, fontSize: 10, marginTop: 2 }, tabBarIcon: ({ color, focused }) => <TabIcon route={route.name} focused={focused} color={typeof color === 'string' ? color : c.gold} /> })}><Tabs.Screen name="index" options={{ title: 'Explore' }} /><Tabs.Screen name="feed" options={{ title: 'Feed' }} /><Tabs.Screen name="library" options={{ title: 'Library' }} /><Tabs.Screen name="profile" options={{ title: 'You' }} /></Tabs>;
}
