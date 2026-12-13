import { useRef, useState } from 'react';
import { Alert, Text } from 'react-native';
import { router } from 'expo-router';
import { addDoc, collection } from 'firebase/firestore';
import { firebase } from '@/lib/firebase';
import { readableError } from '@/lib/policy';
import { hasPlatinum } from '@/lib/accountPreferences';
import { useSession } from '@/providers/Session';
import type { ReportReason, ReportTargetType } from '@/shared/webTypes';
import { NativeSheet } from './NativeSheet';
import { Button, Field, type } from './ui';
const reasons: [ReportReason, string][] = [['spam', 'Spam'], ['harassment', 'Harassment'], ['inappropriate', 'Inappropriate content'], ['copyright', 'Copyright violation'], ['underage', 'Underage or age-restricted content'], ['other', 'Something else']];
export function ReportContent({ targetType, targetId, targetUserId, title = 'Report content' }: { targetType: ReportTargetType; targetId: string; targetUserId?: string; title?: string }) {
  const { user, profile } = useSession(), [open, setOpen] = useState(false), [reason, setReason] = useState<ReportReason>('inappropriate'), [details, setDetails] = useState(''), [busy, setBusy] = useState(false), lock = useRef(false);
  async function report() {
    if (!user || lock.current) return;
    lock.current = true; setBusy(true);
    try {
      if (firebase().auth.currentUser?.uid !== user.uid) throw Error('Your account changed. Sign in again.');
      await addDoc(collection(firebase().db, 'reports'), { reporterId: user.uid, reporterName: profile?.displayName || user.displayName || 'A reader', reporterIsPlatinum: hasPlatinum(profile), targetType, targetId, ...(targetUserId ? { targetUserId } : {}), reason, ...(details.trim() ? { details: details.trim().slice(0, 1500) } : {}), status: 'pending', createdAt: new Date().toISOString() });
      setOpen(false); setDetails(''); Alert.alert('Report received', 'Our moderation team will review it. You can also block an account from its profile.');
    } catch (error) { Alert.alert('Couldn’t report this', readableError(error)); }
    finally { lock.current = false; setBusy(false); }
  }
  return <><Button secondary title={title} onPress={() => user ? setOpen(true) : router.push('/auth')} />{open && <NativeSheet title={title} close={() => { if (!busy) setOpen(false); }}><Text style={type.small}>Tell the moderation team what needs attention.</Text>{reasons.map(([value, label]) => <Button key={value} secondary title={`${reason === value ? '✓ ' : ''}${label}`} disabled={busy} onPress={() => setReason(value)} />)}<Field label="Details (optional)" multiline maxLength={1500} value={details} onChangeText={setDetails} editable={!busy} /><Button title="Send report" loading={busy} onPress={() => { void report(); }} /></NativeSheet>}</>;
}
