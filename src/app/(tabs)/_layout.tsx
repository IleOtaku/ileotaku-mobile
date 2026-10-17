import { Tabs } from 'expo-router';
import { WorldsNavigation } from '@/components/WorldsNavigation';
export default function TabsLayout() {
  return <Tabs backBehavior="history" tabBar={props => <WorldsNavigation {...props} />} screenOptions={{ headerShown: false, tabBarStyle: { position: 'absolute', height: 0, borderTopWidth: 0, backgroundColor: 'transparent' } }}>
    <Tabs.Screen name="index" options={{ title: 'Discover' }} />
    <Tabs.Screen name="feed" options={{ title: 'Watch' }} />
    <Tabs.Screen name="library" options={{ title: 'Library' }} />
    <Tabs.Screen name="profile" options={{ title: 'You' }} />
  </Tabs>;
}
