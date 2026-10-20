import { useMemo , useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { router } from 'expo-router';
import { openBrowserAsync } from 'expo-web-browser';
import {
  reviewAnimation,
  resolveAnimationReport,
  type AnimationReport,
} from '@/lib/animation';
import { readableError, safeMediaUrl } from '@/lib/policy';
import { type Colors, useColors } from '@/lib/theme';
import type {
  AnimationEpisode,
  AnimationSeries,
} from '@/shared/animationTypes';
import { AnimationPlayer } from '../animation/AnimationPlayer';
import { NativeSheet } from '../NativeSheet';
import { Button, Field, Label, type } from '../ui';

export type AnimationModerationData = {
  series: AnimationSeries[];
  episodes: AnimationEpisode[];
  published: AnimationSeries[];
  reports: AnimationReport[];
};
type Target =
  | { kind: 'series'; item: AnimationSeries }
  | { kind: 'episode'; item: AnimationEpisode };
export function AnimationModeration({
  uid,
  data,
  reload,
}: {
  uid: string;
  data: AnimationModerationData | null;
  reload: () => Promise<unknown>;
}) {
  const c = useColors();
  const card = useMemo(() => createCard(c), [c]);

  const [section, setSection] = useState<'Pending' | 'Published' | 'Reports'>(
      'Pending',
    ),
    [search, setSearch] = useState(''),
    [target, setTarget] = useState<Target | null>(null),
    [reason, setReason] = useState(''),
    [busy, setBusy] = useState(false);
  const matches = (value: string) =>
    value.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase());
  const series =
    (section === 'Published' ? data?.published : data?.series)?.filter((item) =>
      matches(`${item.title} ${item.creatorName} ${item.id}`),
    ) ?? [];
  const episodes =
    data?.episodes.filter((item) =>
      matches(`${item.title} ${item.seriesTitle} ${item.seriesId}`),
    ) ?? [];
  const reports =
    data?.reports.filter((item) =>
      matches(`${item.reason} ${item.seriesId} ${item.episodeId}`),
    ) ?? [];
  function open(item: Target) {
    setReason('');
    setTarget(item);
  }
  function moderate(action: 'approve' | 'reject' | 'remove') {
    if (!target || busy) return;
    const current = target,
      seriesId =
        current.kind === 'series' ? current.item.id : current.item.seriesId;
    Alert.alert(
      `${action === 'approve' ? 'Publish' : action === 'reject' ? 'Reject' : 'Remove'} ${current.item.title}?`,
      'This updates the shared animation catalogue.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Confirm',
          style: action === 'approve' ? 'default' : 'destructive',
          onPress: () => {
            setBusy(true);
            void reviewAnimation(uid, {
              kind: current.kind,
              seriesId,
              ...(current.kind === 'episode'
                ? { episodeId: current.item.id }
                : {}),
              action,
              reason,
            })
              .then(() => {
                setTarget(null);
                return reload();
              })
              .catch((e) => Alert.alert('Review failed', readableError(e)))
              .finally(() => setBusy(false));
          },
        },
      ],
    );
  }
  function resolve(report: AnimationReport, status: 'resolved' | 'dismissed') {
    Alert.alert(
      status === 'resolved'
        ? 'Mark this report resolved?'
        : 'Dismiss this report?',
      'A resolution is recorded in the moderation audit.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Confirm',
          onPress: () => {
            setBusy(true);
            void resolveAnimationReport(uid, report.id, status, '')
              .then(reload)
              .catch((e) =>
                Alert.alert('Report update failed', readableError(e)),
              )
              .finally(() => setBusy(false));
          },
        },
      ],
    );
  }
  return (
    <View style={{ gap: 17 }}>
      <Text style={type.heading}>Animation review</Text>
      <Text style={type.body}>
        Review a series before publishing its episodes. Preview submissions and
        check the creator’s permission evidence.
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {(['Pending', 'Published', 'Reports'] as const).map((value) => (
          <Button
            key={value}
            secondary={section !== value}
            title={value}
            onPress={() => setSection(value)}
          />
        ))}
      </View>
      <Field
        label="Search animations, episodes or reports"
        value={search}
        onChangeText={setSearch}
      />
      {section !== 'Reports' &&
        series.map((item) => (
          <View key={item.id} style={card}>
            <Label>
              {section === 'Pending' ? 'SERIES IN REVIEW' : 'PUBLISHED SERIES'}
            </Label>
            <Text style={type.heading}>{item.title}</Text>
            <Text style={type.small}>{item.creatorName}</Text>
            <Text style={type.body} numberOfLines={3}>
              {item.synopsis}
            </Text>
            <Button
              secondary
              title="Review series"
              onPress={() => open({ kind: 'series', item })}
            />
          </View>
        ))}
      {section === 'Pending' &&
        episodes.map((item) => (
          <View key={`${item.seriesId}:${item.id}`} style={card}>
            <Label>EPISODE IN REVIEW</Label>
            <Text style={type.small}>{item.seriesTitle || item.seriesId}</Text>
            <Text style={type.heading}>
              {item.episodeNumber}. {item.title}
            </Text>
            <Button
              secondary
              title="Preview & review episode"
              onPress={() => open({ kind: 'episode', item })}
            />
          </View>
        ))}
      {section === 'Reports' &&
        reports.map((report) => (
          <View key={report.id} style={card}>
            <Label>RIGHTS REPORT</Label>
            <Text style={type.body}>{report.reason}</Text>
            <Text style={type.small}>
              {report.seriesId}
              {report.episodeId ? ` · ${report.episodeId}` : ''}
            </Text>
            <Button
              secondary
              title="Open reported animation"
              onPress={() =>
                router.push({
                  pathname: '/animation/[id]',
                  params: { id: report.seriesId },
                })
              }
            />
            <Text style={type.small}>
              Remove a published series from the Published section when a report
              requires takedown.
            </Text>
            <Button
              secondary
              disabled={busy}
              title="Mark resolved"
              onPress={() => resolve(report, 'resolved')}
            />
            <Button
              secondary
              disabled={busy}
              title="Dismiss report"
              onPress={() => resolve(report, 'dismissed')}
            />
          </View>
        ))}
      {data &&
        (section === 'Reports'
          ? !reports.length
          : !series.length && (section !== 'Pending' || !episodes.length)) && (
          <Text style={[type.body, { textAlign: 'center', padding: 24 }]}>
            Nothing here needs your attention.
          </Text>
        )}
      {target && (
        <NativeSheet
          title={target.item.title}
          close={() => {
            if (!busy) setTarget(null);
          }}
        >
          {target.kind === 'episode' && safeMediaUrl(target.item.videoUrl) && (
            <AnimationPlayer
              key={`${target.item.seriesId}:${target.item.id}`}
              url={safeMediaUrl(target.item.videoUrl)!}
            />
          )}
          {target.kind === 'series' && (
            <>
              <Text style={type.body}>{target.item.synopsis}</Text>
              <Text style={type.small}>
                By {target.item.creatorName} · {target.item.rightsBasis}
              </Text>
              <Text style={type.small}>{target.item.attribution}</Text>
            </>
          )}
          {safeMediaUrl(target.item.rightsEvidenceUrl) && (
            <Button
              secondary
              title="Open permission evidence ↗"
              onPress={() => {
                void openBrowserAsync(
                  safeMediaUrl(target.item.rightsEvidenceUrl)!,
                ).catch((e) =>
                  Alert.alert('Link couldn’t open', readableError(e)),
                );
              }}
            />
          )}
          {target.kind === 'series' && target.item.status === 'approved' && (
            <Button
              secondary
              title="View published animation"
              onPress={() => {
                const id = target.item.id;
                setTarget(null);
                router.push({ pathname: '/animation/[id]', params: { id } });
              }}
            />
          )}
          <Field
            label="Note to creator / moderation reason"
            value={reason}
            onChangeText={setReason}
            multiline
            maxLength={600}
            editable={!busy}
          />
          {target.item.status === 'pending' ? (
            <>
              <Button
                title="Approve & publish"
                loading={busy}
                onPress={() => moderate('approve')}
              />
              <Button
                secondary
                title="Reject with feedback"
                disabled={busy || reason.trim().length < 5}
                onPress={() => moderate('reject')}
              />
            </>
          ) : (
            <Button
              secondary
              title="Remove from public viewing"
              disabled={busy || reason.trim().length < 5}
              onPress={() => moderate('remove')}
            />
          )}
        </NativeSheet>
      )}
    </View>
  );
}
const createCard = (c: Colors) => ({
  backgroundColor: c.surface,
  padding: 20,
  borderRadius: 22,
  gap: 12,
  borderWidth: 1,
  borderColor: c.border,
});
