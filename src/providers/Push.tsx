import { pushError } from '@/lib/pushErrors';
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PropsWithChildren,
} from "react";
import { AppState, Platform } from "react-native";
import * as Notifications from "expo-notifications";
import { ensureNotificationChannels, handleNotificationAction, isQuickAction, registerNotificationActions, SOUND_VERSION } from "@/lib/notificationActions";
import * as Device from "expo-device";
import Constants from "expo-constants";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { randomUUID } from "expo-crypto";
import { router, usePathname } from "expo-router";
import { firebase } from "@/lib/firebase";
import { api } from "@/lib/api";
import { API_ORIGIN } from "@/lib/config";
import { appDestination } from "@/lib/appLinks";
import { useSession } from "./Session";
import { useSocial } from "./Social";
interface PushState {
  enabled: boolean;
  busy: boolean;
  error: string;
  testResult: string;
  test(): Promise<void>;
  enable(): Promise<void>;
  disable(): Promise<void>;
}
const Context = createContext<PushState>({
  enabled: false,
  busy: false,
  error: "",
  testResult: "",
  test: async () => {},
  enable: async () => {},
  disable: async () => {},
});
export function usePush() {
  return useContext(Context);
}
let lastRegistrationEpoch = 0;
const nextRegistrationEpoch = () => (lastRegistrationEpoch = Math.max(Date.now(), lastRegistrationEpoch + 1));
const INSTALLATION = "ileotaku:push:installation:v1";
async function installationId() {
  const saved = await AsyncStorage.getItem(INSTALLATION);
  if (saved) return saved;
  const id = randomUUID();
  await AsyncStorage.setItem(INSTALLATION, id);
  return id;
}
export function PushProvider({ children }: PropsWithChildren) {
  const { user } = useSession(), previous = useRef(user?.uid);
  useEffect(() => {
    // Signing out (or into another account) clears the last account's notifications, so their
    // Reply buttons can't answer as someone who is no longer signed in.
    if (previous.current && previous.current !== user?.uid && Platform.OS !== "web")
      void Notifications.dismissAllNotificationsAsync().catch(() => {});
    previous.current = user?.uid;
  }, [user?.uid]);
  return <ScopedPush key={user?.uid || "guest"}>{children}</ScopedPush>;
}
function ScopedPush({ children }: PropsWithChildren) {
  const { user } = useSession(),
    social = useSocial(),
    pathname = usePathname(),
    [enabled, setEnabled] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [testResult, setTestResult] = useState("");
  const locked = useRef(false),
    mounted = useRef(true),
    registered = useRef<string | undefined>(undefined),
    currentPath = useRef(pathname);
  useLayoutEffect(() => {
    currentPath.current = pathname;
  }, [pathname]);
  const preference = `ileotaku:push:enabled:${user?.uid}`;
  async function enable(request = true) {
    if (!user || locked.current || Platform.OS === "web") return;
    const epoch = nextRegistrationEpoch();
    locked.current = true;
    setBusy(true);
    setError("");
    let stage: 'permission' | 'token' | 'registration' = 'permission';
    try {
      if (!Device.isDevice)
        throw Error("Use your phone to enable notifications.");
      await ensureNotificationChannels();
      await registerNotificationActions();
      let permission = await Notifications.getPermissionsAsync();
      if (!permission.granted && request)
        permission = await Notifications.requestPermissionsAsync();
      if (!permission.granted)
        throw Error(
          "Allow notifications in your phone settings to stay in the loop.",
        );
      const projectId =
        Constants.expoConfig?.extra?.eas?.projectId ||
        Constants.easConfig?.projectId;
      if (Platform.OS !== 'android' && !projectId)
        throw Error(
          "Install the latest IleOtaku build to enable notifications.",
        );
      stage = 'token';
      const token = Platform.OS === 'android'
          ? (await Notifications.getDevicePushTokenAsync()).data
          : (await Notifications.getExpoPushTokenAsync({ projectId })).data,
        id = await installationId();
      if (!mounted.current) return;
      // Sign-out cleanup must also revoke a registration still awaiting its response.
      registered.current = id;
      stage = 'registration';
      await api("/api/notifications/native/register", {
        installationId: id,
        epoch,
        token,
        provider: Platform.OS === 'android' ? 'fcm' : 'expo',
        platform: Platform.OS,
        enabled: true,
        soundVersion: SOUND_VERSION,
      });
      if (!mounted.current) return;
      await AsyncStorage.setItem(preference, "true");
      setEnabled(true);
    } catch (error) {
      if (mounted.current) {
        setEnabled(false);
        setError(pushError(error, stage));
      }
    } finally {
      locked.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  async function disable() {
    if (!user || locked.current) return;
    const epoch = nextRegistrationEpoch();
    locked.current = true;
    setBusy(true);
    try {
      const id = await installationId();
      await api("/api/notifications/native/register", {
        installationId: id,
        enabled: false,
        epoch,
      });
      await AsyncStorage.setItem(preference, "false");
      registered.current = undefined;
      setEnabled(false);
      setError("");
    } catch {
      setError("Couldn’t update this preference. Try again.");
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  async function refreshDeliveryStatus() {
    if (!user || !mounted.current) return;
    try {
      const id = await installationId();
      const status = await api<{ enabled: boolean; lastTestId: string | null; lastTestAt: string | null; lastDelivery: { status: string; code?: string; dispatchId?: string } | null }>('/api/notifications/native/test?installationId=' + encodeURIComponent(id));
      if (!mounted.current) return;
      const result = status.lastDelivery;
      if (result?.status === 'error') setError('Notification delivery failed: ' + (result.code || 'service unavailable') + '. Retry enabling notifications.');
      if (status.lastTestId && result?.dispatchId === status.lastTestId) setTestResult(result.status === 'accepted'
        ? 'The delivery service accepted the test. Check your phone’s notification tray to confirm it appeared.'
        : 'The background test failed: ' + (result.code || 'delivery unavailable') + '.');
      else if (status.lastTestAt && Date.now() - Date.parse(status.lastTestAt) > 90000) setTestResult('The server did not complete the last background test. Try again.');
    } catch { /* Registration errors have their own visible state. */ }
  }
  async function test() {
    if (!user || locked.current || !enabled) return;
    setBusy(true);
    try {
      const id = await installationId();
      await api('/api/notifications/native/test', { installationId: id });
      if (mounted.current) setTestResult('Close the app now. The server will send a notification to this phone in 15 seconds.');
    } catch (cause) { if (mounted.current) setTestResult(cause instanceof Error ? cause.message : 'Could not start the background test.'); }
    finally { if (mounted.current) setBusy(false); }
  }
  const enableRef = useRef(enable);
  const statusRef = useRef(refreshDeliveryStatus);
  useLayoutEffect(() => {
    enableRef.current = enable;
    statusRef.current = refreshDeliveryStatus;
  });
  useEffect(() => {
    mounted.current = true;
    if (!user || Platform.OS === "web")
      return () => {
        mounted.current = false;
      };
    const captured = user;
    Notifications.setNotificationHandler({
      handleNotification: async (notification) => {
        const data = notification.request.content.data;
        const allowed = mounted.current && (!data?.targetUid || data.targetUid === captured.uid);
        const local = data?.kind === 'notification-test' || data?.kind === 'reading-reminder';
        const destination = appDestination(
            String(notification.request.content.data?.url || "/notifications"),
          ),
          inside = !!destination && currentPath.current === destination;
        return {
          shouldShowBanner: allowed && (local || !inside),
          shouldShowList: allowed,
          // Firestore plays foreground remote-event sounds. Local notifications have
          // no Firestore event, so the OS must play their configured channel sound.
          shouldPlaySound: allowed && local,
          shouldSetBadge: allowed,
        };
      },
    });
    const restore = () => { void AsyncStorage.getItem(preference)
      .then(async (value) => {
        if (
          value !== "false" &&
          (await Notifications.getPermissionsAsync()).granted &&
          mounted.current
        )
          void enableRef.current(false).then(() => statusRef.current());
      })
      .catch(() => {}); };
    restore();
    const appState = AppState.addEventListener('change', state => { if (state === 'active' && mounted.current) restore(); });
    let opening = false;
    const targetOf = (response: Notifications.NotificationResponse) => response.notification.request.content.data?.targetUid;
    async function open(response: Notifications.NotificationResponse, live = false) {
      // Reply and Mark as read happen in place; only the ordinary tap opens a screen. While the app
      // is open the listener acts; otherwise the background task already did, so a replayed
      // response on the next launch must not act again.
      if (isQuickAction(response)) {
        if (live && AppState.currentState === "active" && (!targetOf(response) || targetOf(response) === captured.uid))
          void handleNotificationAction(response);
        return;
      }
      const content = response.notification.request.content,
        target = content.data?.targetUid;
      if (opening || !mounted.current || (target && target !== captured.uid))
        return;
      const id = String(content.data?.eventId || response.notification.request.identifier),
        lastKey = `ileotaku:push:opened:${captured.uid}`;
      opening = true;
      try {
        if ((await AsyncStorage.getItem(lastKey)) === id) return;
        const destination = appDestination(
          String(content.data?.url || "/notifications"),
        );
        if (destination && mounted.current) {
          await AsyncStorage.setItem(lastKey, id);
          router.push(destination);
        }
      } finally {
        opening = false;
      }
    }
    const response = Notifications.addNotificationResponseReceivedListener(
      (value) => {
        void open(value, true);
      },
    );
    void Notifications.getLastNotificationResponseAsync()
      .then((value) => {
        if (value) void open(value);
      })
      .catch(() => {});
    const token = Notifications.addPushTokenListener(() => {
      if (mounted.current && registered.current) void enableRef.current(false);
    });
    return () => {
      mounted.current = false;
      response.remove();
      token.remove();
      appState.remove();
      const id = registered.current;
      if (id && firebase().auth.currentUser?.uid !== captured.uid)
        void captured
          .getIdToken()
          .then((bearer) =>
            fetch(API_ORIGIN + "/api/notifications/native/register", {
              method: "POST",
              headers: {
                Authorization: `Bearer ${bearer}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({ installationId: id, enabled: false, epoch: nextRegistrationEpoch() }),
            }),
          )
          .catch(() => {});
    };
  }, [user, preference]);
  useEffect(() => {
    if (enabled)
      void Notifications.setBadgeCountAsync(
        social.unread + social.alerts,
      ).catch(() => {});
  }, [enabled, social.unread, social.alerts]);
  return (
    <Context.Provider
      value={{ enabled, busy, error, testResult, test, enable: () => enable(true), disable }}
    >
      {children}
    </Context.Provider>
  );
}
