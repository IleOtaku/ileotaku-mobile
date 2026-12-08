import { MembershipBadge } from '@/components/flair/MembershipBadge';
import { FlairName } from '@/components/flair/FlairName';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { canReceiveGifts } from '@/lib/gifts';
import { GiftSheet } from '@/components/gifts/GiftSheet';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { getUserProfile } from '@/lib/people';
import { safeMediaUrl } from '@/lib/policy';
import { useLoad } from '@/hooks/useLoad';
import { useColors } from '@/lib/theme';
import { hasPlatinum } from '@/lib/accountPreferences';
import { conversationTitle } from '@/lib/messagePresentation';
import type { Conversation } from '@/shared/webTypes';
import { ProfileAvatar } from '../ProfileAvatar';
import { useFlair } from '@/lib/flair';
import { VerificationBadge } from '../VerificationBadge';
import { Button, type } from '../ui';
export function ThreadIdentity({ conversation: chat, uid, close }: { conversation: Conversation; uid: string; close: () => void }) {
  const [gifting, setGifting] = useState(false);
  const c = useColors(), other = chat.type === 'group' ? undefined : chat.participants.find(id => id !== uid);
  const data = useLoad(() => other ? getUserProfile(other) : Promise.resolve(null), `${uid}:${other}`);
  const person = data.data && !data.data.isBanned ? data.data : null;
  const aura = !!useFlair(other)?.auraOn;
  return <View style={{ borderWidth: 1, borderColor: c.border, borderRadius: 24, overflow: 'hidden', backgroundColor: c.raised }}>
    <View style={{ height: 95, backgroundColor: c.gold + '20' }}>{safeMediaUrl(person?.coverPhotoURL) && <Image source={safeMediaUrl(person?.coverPhotoURL)} contentFit="cover" style={{ width: '100%', height: '100%' }} />}</View>
    <View style={{ padding: 20, paddingTop: 0, gap: 12 }}>
      <View style={aura ? { marginTop: -32, alignSelf: 'flex-start', padding: 8 } : { marginTop: -32, alignSelf: 'flex-start', borderWidth: 4, borderColor: c.raised, borderRadius: 30 }}><ProfileAvatar uid={other} name={conversationTitle(chat, uid)} uri={person?.photoURL || (chat.type === 'group' ? chat.photoURL : chat.participantPhotos?.[other || ''])} size={78} radius={26} /></View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><FlairName uid={chat.type === 'group' ? undefined : other} style={[type.heading, { flexShrink: 1 }]}>{person?.displayName || conversationTitle(chat, uid)}</FlairName>{person && <VerificationBadge user={person} size={20} />}{person && <MembershipBadge profile={person} compact />}</View>
      {person?.handle && <Text style={{ color: c.gold }}>@{person.handle}</Text>}
      <Text style={type.body}>{chat.type === 'group' ? chat.description || 'A circle for your shared moments.' : person?.bio || 'Your shared corner of IleOtaku.'}</Text>
      {person?.platinumTagline && hasPlatinum(person) && <Text style={{ color: c.goldLight }}>{person.platinumTagline}</Text>}
      <View style={{ flexDirection: 'row', gap: 24 }}>{chat.type === 'group' ? <Text style={type.small}>{chat.participants.length} people · {chat.adminUids?.length || 1} admins</Text> : person && <><Text style={type.small}>{person.followers?.length || 0} followers</Text><Text style={type.small}>{person.following?.length || 0} following</Text></>}</View>
      {!!person?.favoriteGenre && <Text style={type.small}>Into {person.favoriteGenre}</Text>}
      {!!other && person && canReceiveGifts(person) && <Button title="🎁 Send a gift" onPress={() => setGifting(true)} />}
      {!!other && <Button secondary title="Open full profile" onPress={() => { close(); router.push(`/creator/${other}`); }} />}
    </View>
    {gifting && other && person && <GiftSheet recipient={{ uid: other, name: person.displayName }} context={{ type: 'dm', conversationId: chat.id }} close={() => setGifting(false)} />}
  </View>;
}
