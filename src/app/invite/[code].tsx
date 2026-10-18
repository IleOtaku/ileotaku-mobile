import { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSession } from '@/providers/Session';
import { groupInviteCode } from '@/lib/appLinks';
import { joinGroupViaInvite } from '@/lib/messages';
import { readableError } from '@/lib/policy';
import { BrandMark } from '@/components/BrandMark';
import { Busy, Button, Label, Notice, type } from '@/components/ui';
export default function Invite() {
  const params = useLocalSearchParams<{ code: string }>(),
    code = groupInviteCode(params.code || ''),
    { user, loading } = useSession(),
    [busy, setBusy] = useState(false);
  async function join() {
    if (!user || !code || busy) return;
    setBusy(true);
    try {
      const result = await joinGroupViaInvite(code, user.uid);
      if (!result.success || !result.conversationId)
        throw Error(result.message || 'This invitation has expired.');
      router.replace({
        pathname: '/chat/[id]',
        params: { id: result.conversationId },
      });
    } catch (error) {
      Alert.alert('Couldn’t join this circle', readableError(error));
    } finally {
      setBusy(false);
    }
  }
  if (loading) return <Busy />;
  if (!code)
    return (
      <Notice
        title="This invitation isn’t valid."
        detail="Ask a circle admin for a fresh invitation link."
        action="Your messages"
        onAction={() => router.replace('/messages')}
      />
    );
  return (
    <View
      style={{
        flex: 1,
        padding: 30,
        gap: 24,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <BrandMark size={65} />
      <Label>A PLACE WITH YOUR PEOPLE</Label>
      <Text style={[type.title, { textAlign: 'center' }]}>
        Your circle is waiting.
      </Text>
      <Text style={[type.body, { textAlign: 'center' }]}>
        You’ve been invited to an IleOtaku group conversation. Join to see the
        people, stories and moments they’re sharing.
      </Text>
      {user ? (
        <Button
          title="Join this circle"
          loading={busy}
          onPress={() => {
            void join();
          }}
        />
      ) : (
        <Button title="Sign in to join" onPress={() => router.push('/auth')} />
      )}
      <Text style={type.small}>
        You can leave the circle from its conversation settings.
      </Text>
    </View>
  );
}
