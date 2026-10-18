import { useClock } from '@/hooks/useClock';
import { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { useSession } from '@/providers/Session';
import { adminAccess } from '@/lib/adminAccess';
import {
  grantPlatinum,
  liftSuspension,
  revokePlatinum,
  setAccountType,
  suspendUserFor,
  unbanUser,
  unverifyUser,
  verifyCreator,
  verifyPublisher,
} from '@/lib/admin';
import { api } from '@/lib/api';
import { readableError } from '@/lib/policy';
import type { UserProfile } from '@/shared/webTypes';
import { NativeSheet } from '../NativeSheet';
import { Avatar } from '../Avatar';
import { VerificationBadge } from '../VerificationBadge';
import { Button, Field, Label, type } from '../ui';
export function AccountControls({
  target,
  close,
  changed,
}: {
  target: UserProfile;
  close: () => void;
  changed: () => void;
}) {
  const now = useClock();
  const { profile, user } = useSession(),
    access = adminAccess(profile),
    [reason, setReason] = useState(''),
    [busy, setBusy] = useState(false);
  const protectedAccount =
    target.isFounder || target.isAdmin || user?.uid === target.uid;
  async function act(
    title: string,
    operation: () => Promise<unknown>,
    confirm = true,
  ) {
    const run = async () => {
      setBusy(true);
      try {
        await operation();
        changed();
        close();
      } catch (e) {
        Alert.alert('Couldn’t update account', readableError(e));
      } finally {
        setBusy(false);
      }
    };
    if (confirm)
      Alert.alert(
        title,
        `Account: ${target.displayName}\n${reason.trim() || 'This change takes effect on mobile and web.'}`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Apply change',
            onPress: () => {
              void run();
            },
          },
        ],
      );
    else await run();
  }
  return (
    <NativeSheet title="Account controls" close={busy ? () => {} : close}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <Avatar name={target.displayName} uri={target.photoURL} size={56} />
        <View style={{ flex: 1, gap: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={type.heading}>{target.displayName}</Text>
            <VerificationBadge user={target} />
          </View>
          <Text style={type.small}>
            {target.email} · @{target.handle || 'reader'}
          </Text>
        </View>
      </View>
      <Text style={type.small}>
        {target.isBanned
          ? 'Banned'
          : Date.parse(target.suspendedUntil ?? '') > now
            ? 'Suspended'
            : 'Active'}{' '}
        ·{' '}
        {target.isPublisher
          ? 'Publisher'
          : target.isCreator
            ? 'Creator'
            : 'Reader'}
        {target.creatorAccessRevoked ? ' · Creator access restricted' : ''}
      </Text>
      {protectedAccount ? (
        <Text style={type.body}>
          Founder, staff and your own account are protected from these
          moderation controls.
        </Text>
      ) : (
        access.moderation && (
          <>
            <Field
              label="Reason for this change"
              value={reason}
              onChangeText={setReason}
              multiline
              maxLength={500}
              placeholder="Explain the change clearly (at least 10 characters)…"
            />
            <Label>ACCOUNT TYPE</Label>
            {!target.isCreator && (
              <Button
                secondary
                title="Activate creator account"
                disabled={
                  busy || (target.creatorAccessRevoked && !access.superAdmin)
                }
                onPress={() => {
                  void act('Activate creator access?', () =>
                    setAccountType(target.uid, 'creator', reason),
                  );
                }}
              />
            )}
            {!target.isPublisher && (
              <Button
                secondary
                title="Activate publisher account"
                disabled={
                  busy || (target.creatorAccessRevoked && !access.superAdmin)
                }
                onPress={() => {
                  void act('Activate publisher access?', () =>
                    setAccountType(target.uid, 'publisher', reason),
                  );
                }}
              />
            )}
            {access.superAdmin && (target.isCreator || target.isPublisher) && (
              <Button
                secondary
                title="Switch back to normal account"
                disabled={busy || reason.trim().length < 10}
                onPress={() => {
                  void act('Switch to a reader account?', () =>
                    api('/api/admin/creator-account', {
                      targetUid: target.uid,
                      action: 'revert',
                      reason: reason.trim(),
                    }),
                  );
                }}
              />
            )}
            {access.superAdmin && target.creatorAccessRevoked && (
              <Button
                secondary
                title="Restore creator access"
                disabled={busy || reason.trim().length < 10}
                onPress={() => {
                  void act('Restore creator access?', () =>
                    api('/api/admin/creator-account', {
                      targetUid: target.uid,
                      action: 'restore',
                      reason: reason.trim(),
                    }),
                  );
                }}
              />
            )}
            <Label>VERIFICATION</Label>
            <Text style={type.small}>
              The server rechecks the account’s requirements before granting a
              badge.
            </Text>
            {target.isVerified ? (
              <Button
                secondary
                title="Remove verification"
                disabled={busy}
                onPress={() => {
                  void act('Remove verification?', () =>
                    unverifyUser(target.uid),
                  );
                }}
              />
            ) : (
              <Button
                secondary
                title={
                  target.isPublisher
                    ? 'Grant purple Publisher badge'
                    : 'Grant blue Creator badge'
                }
                disabled={busy || !target.isCreator}
                onPress={() => {
                  void act('Grant verification?', () =>
                    target.isPublisher
                      ? verifyPublisher(target.uid)
                      : verifyCreator(target.uid),
                  );
                }}
              />
            )}
            <Label>MODERATION</Label>
            {target.isBanned ? (
              <Button
                secondary
                title="Restore banned account"
                disabled={busy}
                onPress={() => {
                  void act('Restore account?', () => unbanUser(target.uid));
                }}
              />
            ) : (
              <>
                <Button
                  secondary
                  title="Suspend for seven days"
                  disabled={busy || reason.trim().length < 10}
                  onPress={() => {
                    void act('Suspend account for seven days?', () =>
                      suspendUserFor(target.uid, 7),
                    );
                  }}
                />
                {Date.parse(target.suspendedUntil ?? '') > now && (
                  <Button
                    secondary
                    title="Lift current suspension"
                    disabled={busy}
                    onPress={() => {
                      void act('Lift suspension?', () =>
                        liftSuspension(target.uid),
                      );
                    }}
                  />
                )}
              </>
            )}
            {access.superAdmin && (
              <>
                <Label>MEMBERSHIP</Label>
                <Button
                  secondary
                  title={
                    target.isPlatinum
                      ? 'Remove gifted Platinum'
                      : 'Gift Platinum membership'
                  }
                  disabled={busy}
                  onPress={() => {
                    void act('Change Platinum membership?', () =>
                      target.isPlatinum
                        ? revokePlatinum(target.uid)
                        : grantPlatinum(target.uid),
                    );
                  }}
                />
              </>
            )}
          </>
        )
      )}
    </NativeSheet>
  );
}
