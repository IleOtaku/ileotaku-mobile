import { useState, type PropsWithChildren } from 'react';
import { Alert, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, router } from 'expo-router';
import { openBrowserAsync } from 'expo-web-browser';
import {
  collection,
  doc,
  getDocs,
  query,
  updateDoc,
  where,
} from 'firebase/firestore';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSession } from '@/providers/Session';
import { useLoad } from '@/hooks/useLoad';
import { adminAccess } from '@/lib/adminAccess';
import { getAllUsers } from '@/lib/people';
import { firebase } from '@/lib/firebase';
import { api } from '@/lib/api';
import {
  approveMaintenanceRequest,
  approveWork,
  deactivateMaintenance,
  getApprovedSeriesForAdmin,
  getBugReports,
  getErrorLogs,
  getFinanceSummary,
  getMaintenanceRequests,
  getMaintenanceState,
  getReports,
  getWorksByStatus,
  rejectMaintenanceRequest,
  rejectWork,
  requestWorkChanges,
  resolveErrorLog,
  restoreSeries,
  sendAnnouncement,
  submitMaintenanceRequest,
  suspendSeries,
  updateBugReportStatus,
} from '@/lib/admin';
import { readableError, safeMediaUrl } from '@/lib/policy';
import { useColors } from '@/lib/theme';
import type {
  AnnouncementTarget,
  CreatorWork,
  PublishedSeries,
  Report,
  UserProfile,
  VerificationApplication,
} from '@/shared/webTypes';
import { BrandMark } from '@/components/BrandMark';
import { Avatar } from '@/components/Avatar';
import { VerificationBadge } from '@/components/VerificationBadge';
import { AccountControls } from '@/components/admin/AccountControls';
import { AnimationModeration } from '@/components/admin/AnimationModeration';
import { animationCatalog, animationReports, animationReviewQueue } from '@/lib/animation';
import { NativeSheet } from '@/components/NativeSheet';
import { MotionPressable } from '@/components/Motion';
import { Busy, Button, Field, Label, Notice, type } from '@/components/ui';
type Tab =
  | 'People'
  | 'Verification'
  | 'Reports'
  | 'Works'
  | 'Animation'
  | 'Diagnostics'
  | 'Maintenance'
  | 'Finance'
  | 'Broadcast';
export default function Admin() {
  const c = useColors();

  const { profile, user, loading } = useSession(),
    access = adminAccess(profile),
    tabs: Tab[] = [
      ...(access.moderation
        ? (['People', 'Verification', 'Reports', 'Works', 'Animation'] as Tab[])
        : []),
      ...(access.community ? (['Reports'] as Tab[]) : []),
      ...(access.technical ? (['Diagnostics', 'Maintenance'] as Tab[]) : []),
      ...(access.finance ? (['Finance'] as Tab[]) : []),
      ...(access.superAdmin ? (['Broadcast'] as Tab[]) : []),
    ],
    [tab, setTab] = useState<Tab>('People'),
    selectedTab = tabs.includes(tab) ? tab : tabs[0],
    [search, setSearch] = useState(''),
    [target, setTarget] = useState<UserProfile | null>(null),
    [review, setReview] = useState<VerificationApplication | null>(null),
    [work, setWork] = useState<CreatorWork | null>(null),
    [reason, setReason] = useState(''),
    [busy, setBusy] = useState(false),
    [count, setCount] = useState(50),
    [ageRating, setAgeRating] = useState<'G' | 'PG' | 'PG-13' | 'R'>('PG-13');
  const people = useLoad(
    () =>
      access.moderation && selectedTab === 'People'
        ? getAllUsers()
        : Promise.resolve([]),
    `${user?.uid}:${access.role}:${selectedTab}:people`,
  );
  const verification = useLoad(async () => {
    if (!access.moderation || selectedTab !== 'Verification') return [];
    const snap = await getDocs(
      query(
        collection(firebase().db, 'verificationApplications'),
        where('status', '==', 'pending'),
      ),
    );
    return snap.docs.map(
      (row) => ({ ...row.data(), uid: row.id }) as VerificationApplication,
    );
  }, `${user?.uid}:${selectedTab}:verification:${access.moderation}`);
  const reports = useLoad(
    () =>
      (access.moderation || access.community) && selectedTab === 'Reports'
        ? getReports({ status: 'pending' })
        : Promise.resolve([]),
    `${user?.uid}:${selectedTab}:reports:${access.active}`,
  );
  const works = useLoad(
    async () =>
      access.moderation && selectedTab === 'Works'
        ? {
            pending: await getWorksByStatus('pending'),
            published: await getApprovedSeriesForAdmin(),
          }
        : { pending: [], published: [] },
    `${user?.uid}:${selectedTab}:works:${access.moderation}`,
  );
  const diagnostics = useLoad(
    async () =>
      access.technical && selectedTab === 'Diagnostics'
        ? {
            errors: await getErrorLogs('open'),
            bugs: await getBugReports('open'),
          }
        : { errors: [], bugs: [] },
    `${user?.uid}:${selectedTab}:diagnostics:${access.technical}`,
  );
  const maintenance = useLoad(
    async () =>
      access.technical && selectedTab === 'Maintenance'
        ? {
            requests: await getMaintenanceRequests('pending'),
            state: await getMaintenanceState(),
          }
        : { requests: [], state: null },
    `${user?.uid}:${selectedTab}:maintenance:${access.technical}`,
  );
  const finance = useLoad(
    () =>
      access.finance && selectedTab === 'Finance'
        ? getFinanceSummary()
        : Promise.resolve(null),
    `${user?.uid}:${selectedTab}:finance:${access.finance}`,
  );
  const animations = useLoad(async signal => {
    if (!user || !access.moderation || selectedTab !== 'Animation') return null;
    const [queue, published, reports] = await Promise.all([animationReviewQueue(user.uid, signal), animationCatalog(signal), animationReports(user.uid, signal)]);
    return { ...queue, published, reports };
  }, `${user?.uid}:${selectedTab}:animation:${access.moderation}`);
  const loads = {
      People: people,
      Verification: verification,
      Reports: reports,
      Works: works,
      Animation: animations,
      Diagnostics: diagnostics,
      Maintenance: maintenance,
      Finance: finance,
      Broadcast: people,
    },
    load = selectedTab ? loads[selectedTab] : people;
  async function act(
    title: string,
    operation: () => Promise<unknown>,
    destructive = false,
  ) {
    Alert.alert(title, 'This updates the shared IleOtaku service.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Confirm',
        style: destructive ? 'destructive' : 'default',
        onPress: () => {
          setBusy(true);
          void operation()
            .then(() => {
              setReview(null);
              setWork(null);
              setReason('');
              void load.reload();
            })
            .catch((e) => Alert.alert('Action failed', readableError(e)))
            .finally(() => setBusy(false));
        },
      },
    ]);
  }
  function openReport(report: Report) {
    if (report.targetType === 'post')
      router.push({
        pathname: '/moment/[id]',
        params: { id: report.targetId },
      });
    else if (report.targetType === 'series')
      router.push({ pathname: '/work/[id]', params: { id: report.targetId } });
    else if (report.targetUserId)
      router.push({
        pathname: '/creator/[uid]',
        params: { uid: report.targetUserId },
      });
  }
  if (loading) return <Busy />;
  if (!access.active || !user)
    return (
      <Notice
        title="Staff access required."
        detail="Sign in with an active IleOtaku staff account to open the control room."
        action="Your profile"
        onAction={() => router.replace('/(tabs)/profile')}
      />
    );
  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: c.bg }}
      edges={['top', 'left', 'right']}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <View style={{ padding: 22, gap: 20 }}>
        <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
          <MotionPressable
            accessibilityLabel="Go back"
            onPress={() => router.back()}
            style={{ padding: 8 }}
          >
            <Ionicons name="arrow-back" size={24} color={c.text} />
          </MotionPressable>
          <BrandMark size={35} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={type.heading}>The control room.</Text>
            <Text style={type.small}>
              {access.role.toUpperCase()} · {profile?.displayName}
            </Text>
          </View>
          <VerificationBadge user={profile!} size={22} />
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 9 }}
        >
          {tabs.map((item) => (
            <Button
              key={item}
              title={item}
              secondary={selectedTab !== item}
              onPress={() => {
                setTab(item);
                setSearch('');
                setCount(50);
              }}
            />
          ))}
        </ScrollView>
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={load.loading}
            onRefresh={() => {
              void load.reload();
            }}
            tintColor={c.gold}
          />
        }
        contentContainerStyle={{
          paddingHorizontal: 22,
          paddingBottom: 50,
          gap: 15,
        }}
      >
        {load.error && (
          <Notice
            title="This queue couldn’t load."
            detail={load.error}
            action="Try again"
            onAction={() => {
              void load.reload();
            }}
          />
        )}
        {load.loading && !load.data && <Busy />}
        {selectedTab === 'Animation' && <AnimationModeration key={user.uid} uid={user.uid} data={animations.data} reload={animations.reload} />}
        {selectedTab === 'People' && (
          <>
            <Field
              label="Find an account"
              value={search}
              onChangeText={setSearch}
              placeholder="Name, username or email"
              autoCapitalize="none"
            />
            <Text style={type.small}>
              {people.data?.length ?? 0} accounts in the shared directory
            </Text>
            {people.data
              ?.filter((person) =>
                `${person.displayName} ${person.handle} ${person.email}`
                  .toLowerCase()
                  .includes(search.toLowerCase()),
              )
              .slice(0, count)
              .map((person) => (
                <MotionPressable
                  key={person.uid}
                  onPress={() => setTarget(person)}
                  accessibilityLabel={`Manage ${person.displayName}`}
                  style={{
                    paddingVertical: 13,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 13,
                    borderBottomWidth: 1,
                    borderColor: c.border,
                  }}
                >
                  <Avatar
                    name={person.displayName}
                    uri={person.photoURL}
                    size={47}
                  />
                  <View style={{ flex: 1, gap: 4 }}>
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 6,
                      }}
                    >
                      <Text style={[type.heading, { fontSize: 15 }]}>
                        {person.displayName}
                      </Text>
                      <VerificationBadge user={person} />
                    </View>
                    <Text style={type.small}>
                      @{person.handle || 'reader'} ·{' '}
                      {person.isBanned
                        ? 'Banned'
                        : person.isPublisher
                          ? 'Publisher'
                          : person.isCreator
                            ? 'Creator'
                            : 'Reader'}
                    </Text>
                  </View>
                  <Ionicons name="options-outline" color={c.gold} size={23} />
                </MotionPressable>
              ))}
            {(people.data?.length ?? 0) > count && (
              <Button
                secondary
                title="More accounts"
                onPress={() => setCount((value) => value + 50)}
              />
            )}
          </>
        )}
        {selectedTab === 'Verification' && (
          <>
            <Label>
              VERIFICATION REQUESTS · {verification.data?.length ?? 0}
            </Label>
            {verification.data?.map((application) => (
              <Card key={application.uid}>
                <View style={{ flexDirection: 'row', gap: 12 }}>
                  <Avatar
                    uri={application.photoURL}
                    name={application.displayName}
                    size={46}
                  />
                  <View style={{ flex: 1, gap: 5 }}>
                    <Text style={type.heading}>{application.displayName}</Text>
                    <Text style={type.small}>
                      {application.category} · @{application.handle || 'reader'}
                    </Text>
                  </View>
                </View>
                <Text style={type.body} numberOfLines={3}>
                  {application.reason}
                </Text>
                <Button
                  secondary
                  title="Review application"
                  onPress={() => {
                    setReview(application);
                    setReason('');
                  }}
                />
              </Card>
            ))}
          </>
        )}
        {selectedTab === 'Reports' && (
          <>
            <Label>
              REPORTS NEEDING ATTENTION · {reports.data?.length ?? 0}
            </Label>
            {reports.data?.map((report) => (
              <Card key={report.id}>
                <Text style={type.heading}>
                  {report.reason} · {report.targetType}
                </Text>
                <Text style={type.small}>
                  From {report.reporterName}
                  {report.reporterIsPlatinum ? ' · Platinum' : ''}
                </Text>
                <Text style={type.body}>
                  {report.details || 'No additional details.'}
                </Text>
                <Button
                  secondary
                  title="Open reported content"
                  onPress={() => openReport(report)}
                />
                <Button
                  secondary
                  title="Mark reviewed"
                  disabled={busy}
                  onPress={() => {
                    void act('Resolve this report?', () =>
                      updateDoc(doc(firebase().db, 'reports', report.id), {
                        status: 'resolved',
                      }),
                    );
                  }}
                />
              </Card>
            ))}
          </>
        )}
        {selectedTab === 'Works' && (
          <>
            <Label>AWAITING REVIEW · {works.data?.pending.length ?? 0}</Label>
            {works.data?.pending.map((item) => (
              <Card key={item.id}>
                <Text style={type.heading}>{item.title}</Text>
                <Text style={type.body} numberOfLines={3}>
                  {item.description}
                </Text>
                <Button
                  secondary
                  title="Review submission"
                  onPress={() => {
                    setWork(item);
                    setAgeRating(
                      item.contentRating === 'G' ||
                        item.contentRating === 'PG' ||
                        item.contentRating === 'R'
                        ? item.contentRating
                        : 'PG-13',
                    );
                    setReason('');
                  }}
                />
              </Card>
            ))}
            <Label>
              PUBLISHED LIBRARY · {works.data?.published.length ?? 0}
            </Label>
            <Field
              label="Find a published work"
              value={search}
              onChangeText={setSearch}
              placeholder="Search all titles and authors"
            />
            {works.data?.published
              .filter((item) =>
                `${item.title} ${item.authorName}`
                  .toLowerCase()
                  .includes(search.toLowerCase()),
              )
              .slice(0, count)
              .map((item) => (
                <PublishedControl
                  key={item.id}
                  item={item}
                  busy={busy}
                  act={act}
                />
              ))}
            {(works.data?.published.length ?? 0) > count && (
              <Button
                secondary
                title="More works"
                onPress={() => setCount((value) => value + 50)}
              />
            )}
          </>
        )}
        {selectedTab === 'Diagnostics' && (
          <>
            <Label>ERROR LOGS · {diagnostics.data?.errors.length ?? 0}</Label>
            {diagnostics.data?.errors.slice(0, count).map((error) => (
              <Card key={error.id}>
                <Text selectable style={[type.body, { color: c.text }]}>
                  {error.message}
                </Text>
                <Text style={type.small}>{error.createdAt}</Text>
                <Button
                  secondary
                  title="Resolve error"
                  disabled={busy}
                  onPress={() => {
                    void act('Resolve error?', () => resolveErrorLog(error.id));
                  }}
                />
              </Card>
            ))}
            <Label>BUG REPORTS · {diagnostics.data?.bugs.length ?? 0}</Label>
            {diagnostics.data?.bugs.map((bug) => (
              <Card key={bug.id}>
                <Text style={type.heading}>{bug.title}</Text>
                <Text style={type.body}>{bug.description}</Text>
                <Button
                  secondary
                  title="Mark fixed"
                  disabled={busy}
                  onPress={() => {
                    void act('Mark this bug fixed?', () =>
                      updateBugReportStatus(bug.id, 'resolved'),
                    );
                  }}
                />
              </Card>
            ))}
            <Button
              secondary
              title="Load more errors"
              onPress={() => setCount((value) => value + 50)}
            />
          </>
        )}
        {selectedTab === 'Maintenance' && (
          <>
            <Label>PLATFORM OPERATIONS</Label>
            <Text style={type.body}>
              {maintenance.data?.state?.isActive
                ? 'Maintenance is active.'
                : 'No active maintenance window.'}
            </Text>
            <Field
              label="Maintenance reason"
              value={reason}
              onChangeText={setReason}
              multiline
            />
            <Button
              secondary
              title="Request one hour of maintenance"
              disabled={busy || reason.trim().length < 10}
              onPress={() => {
                void act('Submit maintenance request?', () =>
                  submitMaintenanceRequest({
                    requestedBy: user.uid,
                    requestedByName: profile?.displayName || 'Staff',
                    reason,
                    startTime: new Date().toISOString(),
                    endTime: new Date(Date.now() + 3600000).toISOString(),
                    affectedSystems: ['all'],
                  }),
                );
              }}
            />
            {maintenance.data?.requests.map((request) => (
              <Card key={request.id}>
                <Text style={type.heading}>{request.reason}</Text>
                <Text style={type.small}>
                  {request.requestedByName} ·{' '}
                  {request.affectedSystems.join(', ')}
                </Text>
                {access.moderation && (
                  <>
                    <Button
                      secondary
                      title="Approve window"
                      disabled={busy}
                      onPress={() => {
                        void act(
                          'Activate maintenance?',
                          () => approveMaintenanceRequest(request),
                          true,
                        );
                      }}
                    />
                    <Button
                      secondary
                      title="Reject request"
                      disabled={busy}
                      onPress={() => {
                        void act('Reject this window?', () =>
                          rejectMaintenanceRequest(request.id),
                        );
                      }}
                    />
                  </>
                )}
              </Card>
            ))}
            {access.moderation && maintenance.data?.state?.isActive && (
              <Button
                title="End maintenance"
                disabled={busy}
                onPress={() => {
                  void act('End maintenance?', deactivateMaintenance);
                }}
              />
            )}
          </>
        )}
        {selectedTab === 'Finance' && finance.data && (
          <>
            <Label>SERVER VERIFIED REVENUE</Label>
            {[
              { title: 'All time', value: finance.data.totalAllTimeNGN },
              { title: 'This month', value: finance.data.totalThisMonthNGN },
              { title: 'Last month', value: finance.data.totalLastMonthNGN },
            ].map((item) => (
              <Card key={item.title}>
                <Text style={type.small}>{item.title}</Text>
                <Text style={type.title}>₦{item.value.toLocaleString()}</Text>
              </Card>
            ))}
            <Text style={type.small}>
              These totals come from verified payment records.
            </Text>
          </>
        )}
        {selectedTab === 'Broadcast' && access.superAdmin && (
          <Broadcast uid={user.uid} />
        )}
      </ScrollView>
      {target && (
        <AccountControls
          target={target}
          close={() => setTarget(null)}
          changed={() => {
            void people.reload();
          }}
        />
      )}
      {review && (
        <NativeSheet
          title="Review verification"
          close={busy ? () => {} : () => setReview(null)}
        >
          <Text style={type.heading}>{review.displayName}</Text>
          <Text style={type.body}>{review.reason}</Text>
          <Text style={type.small}>
            Category: {review.category} · Original work confirmed:{' '}
            {review.originalWorkConfirmed ? 'Yes' : 'Not recorded'}
          </Text>
          {review.links.map((link) => (
            <Button
              key={link}
              secondary
              title={link}
              onPress={() => {
                const url = safeMediaUrl(link);
                if (url) void openBrowserAsync(url);
              }}
            />
          ))}
          <Field
            label="Review note"
            value={reason}
            onChangeText={setReason}
            multiline
            maxLength={1000}
          />
          <Button
            title="Approve blue Creator badge"
            disabled={busy}
            onPress={() => {
              void act('Approve Creator verification?', () =>
                api('/api/admin/verification', {
                  targetUid: review.uid,
                  action: 'approve',
                  verifiedType: 'creator',
                }),
              );
            }}
          />
          <Button
            secondary
            title="Approve purple Publisher badge"
            disabled={busy}
            onPress={() => {
              void act('Approve Publisher verification?', () =>
                api('/api/admin/verification', {
                  targetUid: review.uid,
                  action: 'approve',
                  verifiedType: 'publisher',
                }),
              );
            }}
          />
          <Button
            secondary
            title="Reject with this explanation"
            disabled={busy || reason.trim().length < 10}
            onPress={() => {
              void act('Reject this application?', () =>
                api('/api/admin/verification', {
                  targetUid: review.uid,
                  action: 'reject',
                  reason: reason.trim(),
                }),
              );
            }}
          />
        </NativeSheet>
      )}
      {work && (
        <NativeSheet
          title="Review submission"
          close={busy ? () => {} : () => setWork(null)}
        >
          <Text style={type.heading}>{work.title}</Text>
          <Text style={type.body}>{work.description}</Text>
          <Button
            secondary
            title="Preview work & private chapters"
            onPress={() => {
              const id = work.id;
              setWork(null);
              router.push({ pathname: '/writing/[id]', params: { id } });
            }}
          />
          <Field
            label="Feedback for the creator"
            value={reason}
            onChangeText={setReason}
            multiline
          />
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            {(['G', 'PG', 'PG-13', 'R'] as const).map((rating) => (
              <Button
                key={rating}
                secondary={rating !== ageRating}
                title={rating}
                onPress={() => setAgeRating(rating)}
              />
            ))}
          </View>
          <Button
            title={`Approve & publish · ${ageRating}`}
            disabled={busy}
            onPress={() => {
              void act('Publish this work?', () =>
                approveWork(work.id, work.creatorId, work.title, ageRating),
              );
            }}
          />
          <Button
            secondary
            title="Request changes"
            disabled={busy || reason.trim().length < 10}
            onPress={() => {
              void act('Request these changes?', () =>
                requestWorkChanges(work.id, work.creatorId, work.title, reason),
              );
            }}
          />
          <Button
            secondary
            title="Reject submission"
            disabled={busy || reason.trim().length < 10}
            onPress={() => {
              void act('Reject submission?', () =>
                rejectWork(work.id, work.creatorId, work.title, reason),
              );
            }}
          />
        </NativeSheet>
      )}
    </SafeAreaView>
  );
}
function Card({ children }: PropsWithChildren) {
  const c = useColors();

  return (
    <View
      style={{
        borderRadius: 22,
        borderWidth: 1,
        borderColor: c.border,
        padding: 20,
        backgroundColor: c.surface,
        gap: 13,
      }}
    >
      {children}
    </View>
  );
}
function PublishedControl({
  item,
  busy,
  act,
}: {
  item: PublishedSeries;
  busy: boolean;
  act: (
    title: string,
    operation: () => Promise<unknown>,
    destructive?: boolean,
  ) => Promise<void>;
}) {
  return (
    <Card>
      <Text style={type.heading}>{item.title}</Text>
      <Text style={type.small}>
        {item.authorName}
        {item.isHidden ? ' · Hidden' : ''}
      </Text>
      <Button
        secondary
        title="Open work"
        onPress={() =>
          router.push({ pathname: '/work/[id]', params: { id: item.id } })
        }
      />
      <Button
        secondary
        title={
          item.isHidden ? 'Restore to library' : 'Suspend from public library'
        }
        disabled={busy}
        onPress={() => {
          void act(
            item.isHidden ? 'Restore this work?' : 'Suspend this work?',
            () =>
              item.isHidden ? restoreSeries(item.id) : suspendSeries(item.id),
            !item.isHidden,
          );
        }}
      />
    </Card>
  );
}
function Broadcast({ uid }: { uid: string }) {
  const [title, setTitle] = useState(''),
    [body, setBody] = useState(''),
    [target, setTarget] = useState<AnnouncementTarget>('everyone'),
    [busy, setBusy] = useState(false),
    [progress, setProgress] = useState('');
  function send() {
    Alert.alert(
      'Send platform announcement?',
      `${title}\nAudience: ${target}`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Send announcement',
          onPress: () => {
            setBusy(true);
            void sendAnnouncement(
              {
                title: title.trim(),
                body: body.trim(),
                target,
                sentBy: uid,
                sentByName: 'IleOtaku',
                deliverInApp: true,
                deliverHomeBanner: false,
                deliverCriticalModal: false,
              },
              (sent, total) => setProgress(`${sent} / ${total}`),
            )
              .then((count) => {
                Alert.alert(
                  'Announcement sent',
                  `${count} people received it.`,
                );
                setTitle('');
                setBody('');
              })
              .catch((error) =>
                Alert.alert('Announcement failed', readableError(error)),
              )
              .finally(() => setBusy(false));
          },
        },
      ],
    );
  }
  return (
    <Card>
      <Label>SUPER ADMIN BROADCAST</Label>
      <Field
        label="Announcement title"
        value={title}
        onChangeText={setTitle}
        maxLength={120}
      />
      <Field
        label="Message"
        value={body}
        onChangeText={setBody}
        multiline
        maxLength={1500}
      />
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        {(['everyone', 'platinum', 'creators', 'publishers'] as const).map(
          (option) => (
            <Button
              key={option}
              secondary={target !== option}
              title={option}
              disabled={busy}
              onPress={() => setTarget(option)}
            />
          ),
        )}
      </View>
      <Button
        title={busy ? `Sending ${progress}` : 'Send announcement'}
        disabled={!title.trim() || !body.trim()}
        loading={busy}
        onPress={send}
      />
    </Card>
  );
}

