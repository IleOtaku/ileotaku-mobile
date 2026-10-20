import { useClock } from '@/hooks/useClock';
import { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSession } from '@/providers/Session';
import { votePoll } from '@/lib/feedActions';
import { readableError } from '@/lib/policy';
import { useColors, fonts as f } from '@/lib/theme';
import type { CreatorPost } from '@/shared/webTypes';
import { MotionPressable } from './Motion';
import { type } from './ui';
export function FeedPoll({ post }: { post: CreatorPost }) {
  const c = useColors();

  const now = useClock();
  const { user } = useSession(),
    [busy, setBusy] = useState(false),
    options = post.options ?? [],
    total = options.reduce((sum, option) => sum + option.votes, 0),
    chosen = options.findIndex(
      (option) => !!user && option.votedBy.includes(user.uid),
    ),
    expired = !!post.expiresAt && Date.parse(post.expiresAt) < now,
    results = chosen >= 0 || expired;
  async function vote(index: number) {
    if (!user) {
      router.push('/auth');
      return;
    }
    if (busy || expired) return;
    setBusy(true);
    try {
      await votePoll(post.id, index);
    } catch (e) {
      Alert.alert('Couldn’t cast your vote', readableError(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <View style={{ gap: 22 }}>
      <Ionicons name="stats-chart-outline" color={c.gold} size={31} />
      <Text style={[type.title, { fontSize: 26, lineHeight: 35 }]}>
        {post.content}
      </Text>
      <View style={{ gap: 10 }}>
        {options.map((option, index) => {
          const percent = total ? Math.round((option.votes / total) * 100) : 0;
          return (
            <MotionPressable
              key={index}
              accessibilityLabel={`${option.text}${results ? `, ${percent} percent` : ''}`}
              accessibilityState={{
                selected: chosen === index,
                disabled: busy || expired,
              }}
              disabled={busy || expired}
              onPress={() => {
                void vote(index);
              }}
              style={{
                borderRadius: 17,
                minHeight: 54,
                overflow: 'hidden',
                borderWidth: 1,
                borderColor: chosen === index ? c.gold : '#ffffff28',
                padding: 15,
                backgroundColor: '#ffffff08',
              }}
            >
              {results && (
                <View
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    left: 0,
                    top: 0,
                    bottom: 0,
                    width: `${percent}%`,
                    backgroundColor:
                      chosen === index ? c.gold + '40' : '#ffffff14',
                  }}
                />
              )}
              <View
                style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}
              >
                <Text
                  style={{
                    fontFamily: f.semibold,
                    fontSize: 13,
                    color: c.text,
                    flex: 1,
                  }}
                >
                  {option.text}
                </Text>
                {chosen === index && (
                  <Ionicons name="checkmark-circle" size={17} color={c.gold} />
                )}
                {results && (
                  <Text
                    style={{
                      fontFamily: f.semibold,
                      color: c.goldLight,
                      fontSize: 12,
                    }}
                  >
                    {percent}%
                  </Text>
                )}
              </View>
            </MotionPressable>
          );
        })}
      </View>
      <Text style={type.small}>
        {total.toLocaleString()} votes ·{' '}
        {expired
          ? 'Poll closed'
          : results
            ? 'Tap another answer to change your vote'
            : 'Your take matters. Choose an answer.'}
      </Text>
    </View>
  );
}
