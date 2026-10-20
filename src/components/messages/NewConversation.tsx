import { groupInviteCode } from '@/lib/appLinks';
import { useEffect, useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useSession } from '@/providers/Session';
import {
  createGroup,
  joinGroupViaInvite,
  startConversation,
} from '@/lib/messages';
import { searchUsers } from '@/lib/people';
import { readableError } from '@/lib/policy';
import { useColors } from '@/lib/theme';
import type { UserProfile } from '@/shared/webTypes';
import { NativeSheet } from '../NativeSheet';
import { Avatar } from '../Avatar';
import { VerificationBadge } from '../VerificationBadge';
import { Button, Busy, Field, type } from '../ui';
import { MotionPressable } from '../Motion';
export function NewConversation({
  close,
  onPick,
  groupOnly = false,
}: {
  close: () => void;
  onPick?: (uid: string) => Promise<void>;
  groupOnly?: boolean;
}) {
  const c = useColors();

  const { user } = useSession(),
    [term, setTerm] = useState(''),
    [people, setPeople] = useState<UserProfile[]>([]),
    [selected, setSelected] = useState<UserProfile[]>([]),
    [group, setGroup] = useState(groupOnly),
    [name, setName] = useState(''),
    [invite, setInvite] = useState(''),
    [busy, setBusy] = useState(false),
    [searching, setSearching] = useState(false),
    [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    const timer = setTimeout(() => {
      if (term.trim().length < 2) {
        setPeople([]);
        setSearching(false);
        return;
      }
      setSearching(true);
      void searchUsers(term)
        .then((result) => {
          if (alive) {
            setPeople(result.filter((person) => person.uid !== user?.uid));
            setError('');
          }
        })
        .catch((error) => {
          if (alive) setError(readableError(error));
        })
        .finally(() => {
          if (alive) setSearching(false);
        });
    }, 300);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [term, user?.uid]);
  async function pick(person: UserProfile) {
    if (group) {
      setSelected((previous) =>
        previous.some((p) => p.uid === person.uid)
          ? previous.filter((p) => p.uid !== person.uid)
          : previous.length < 49
            ? [...previous, person]
            : previous,
      );
      return;
    }
    if (!user || busy) return;
    setBusy(true);
    try {
      if (onPick) await onPick(person.uid);
      else {
        const id = await startConversation(user.uid, person.uid);
        close();
        router.push({ pathname: '/chat/[id]', params: { id } });
      }
    } catch (e) {
      Alert.alert('Couldn’t open conversation', readableError(e));
    } finally {
      setBusy(false);
    }
  }
  async function makeGroup() {
    if (!user || !selected.length) return;
    setBusy(true);
    try {
      const id = await createGroup(
        user.uid,
        name,
        undefined,
        selected.map((p) => p.uid),
      );
      close();
      router.push({ pathname: '/chat/[id]', params: { id } });
    } catch (e) {
      setError(readableError(e));
    } finally {
      setBusy(false);
    }
  }
  async function join() {
    if (!user) return;
    setBusy(true);
    try {
      const code = groupInviteCode(invite);
      if (!code) throw Error('Paste an IleOtaku invitation link or its code.');
      const result = await joinGroupViaInvite(code, user.uid);
      if (!result.success || !result.conversationId)
        throw Error(result.message || 'This invitation is unavailable.');
      close();
      router.push({
        pathname: '/chat/[id]',
        params: { id: result.conversationId },
      });
    } catch (e) {
      setError(readableError(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <NativeSheet
      title={onPick ? 'Choose a person' : 'Start something good'}
      close={busy ? () => {} : close}
    >
      {!onPick && (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button
            secondary={!group}
            title="Message"
            disabled={busy}
            onPress={() => {
              setGroup(false);
              setSelected([]);
            }}
            style={{ flex: 1 }}
          />
          <Button
            secondary={group}
            title="Create a circle"
            disabled={busy}
            onPress={() => setGroup(true)}
            style={{ flex: 1 }}
          />
        </View>
      )}
      {group && (
        <Field
          label="Circle name"
          value={name}
          onChangeText={setName}
          maxLength={80}
          placeholder="The midnight readers"
        />
      )}
      <Field
        label="Find your people"
        placeholder="Search a name or @username"
        value={term}
        onChangeText={setTerm}
        autoCapitalize="none"
        autoCorrect={false}
      />
      {selected.length > 0 && (
        <ScrollView horizontal contentContainerStyle={{ gap: 12 }}>
          {selected.map((person) => (
            <MotionPressable
              key={person.uid}
              accessibilityLabel={`Remove ${person.displayName}`}
              onPress={() =>
                setSelected((value) =>
                  value.filter((p) => p.uid !== person.uid),
                )
              }
              style={{ alignItems: 'center', gap: 4 }}
            >
              <Avatar
                uri={person.photoURL}
                name={person.displayName}
                size={42}
              />
              <Text style={type.small}>
                {person.displayName.split(' ')[0]} ×
              </Text>
            </MotionPressable>
          ))}
        </ScrollView>
      )}
      {error ? (
        <Text
          accessibilityRole="alert"
          style={[type.small, { color: c.danger }]}
        >
          {error}
        </Text>
      ) : null}
      {searching ? (
        <Busy />
      ) : (
        people.slice(0, 50).map((person) => (
          <MotionPressable
            key={person.uid}
            disabled={busy}
            onPress={() => {
              void pick(person);
            }}
            accessibilityLabel={`Message ${person.displayName}`}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
              paddingVertical: 8,
            }}
          >
            <Avatar uri={person.photoURL} name={person.displayName} size={48} />
            <View style={{ flex: 1, gap: 5 }}>
              <View
                style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}
              >
                <Text style={[type.heading, { fontSize: 15 }]}>
                  {person.displayName}
                </Text>
                <VerificationBadge user={person} />
              </View>
              <Text style={type.small}>@{person.handle || 'reader'}</Text>
            </View>
            {group && (
              <Ionicons
                name={
                  selected.some((p) => p.uid === person.uid)
                    ? 'checkmark-circle'
                    : 'ellipse-outline'
                }
                size={24}
                color={c.gold}
              />
            )}
          </MotionPressable>
        ))
      )}
      {!people.length && !searching && (
        <Text style={[type.body, { paddingVertical: 12 }]}>
          {term.length < 2
            ? 'Find the people you already know, or someone whose stories you love.'
            : 'No people found. Try another name or username.'}
        </Text>
      )}
      {group && (
        <Button
          title={`Create circle · ${selected.length + 1} people`}
          loading={busy}
          disabled={!name.trim() || !selected.length}
          onPress={() => {
            void makeGroup();
          }}
        />
      )}
      {!onPick && !group && (
        <View
          style={{
            marginTop: 14,
            gap: 12,
            borderTopWidth: 1,
            borderColor: c.border,
            paddingTop: 16,
          }}
        >
          <Field
            label="Have a circle invitation?"
            placeholder="Paste its link or code"
            value={invite}
            onChangeText={setInvite}
            autoCapitalize="none"
          />
          <Button
            secondary
            title="Join circle"
            disabled={!invite.trim() || busy}
            onPress={() => {
              void join();
            }}
          />
        </View>
      )}
    </NativeSheet>
  );
}
