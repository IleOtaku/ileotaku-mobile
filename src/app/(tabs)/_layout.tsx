import { Tabs } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors as c, fonts as f } from '@/lib/theme';
const icons = { index: 'compass-outline', feed: 'play-circle-outline', library: 'bookmarks-outline', profile: 'person-circle-outline' } as const;
export default function TabsLayout() {
  return <Tabs screenOptions={({ route }) => ({ headerShown: false, tabBarActiveTintColor: c.gold, tabBarInactiveTintColor: c.dim, tabBarStyle: { backgroundColor: c.bg, borderTopColor: c.border, minHeight: 68, paddingTop: 8 }, tabBarLabelStyle: { fontFamily: f.semibold, fontSize: 10 }, tabBarIcon: ({ color, size }) => <Ionicons name={icons[route.name as keyof typeof icons] ?? 'ellipse-outline'} size={size} color={typeof color === "string" ? color : c.gold} /> })}><Tabs.Screen name="index" options={{ title: 'Explore' }} /><Tabs.Screen name="feed" options={{ title: 'Feed' }} /><Tabs.Screen name="library" options={{ title: 'Library' }} /><Tabs.Screen name="profile" options={{ title: 'You' }} /></Tabs>;
}
