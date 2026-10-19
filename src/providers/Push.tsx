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
import { Platform } from "react-native";
import * as Notifications from "expo-notifications";
import { AndroidImportance, AndroidNotificationVisibility } from "expo-notifications";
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
  enable(): Promise<void>;
  disable(): Promise<void>;
}
const Context = createContext<PushState>({
  enabled: false,
  busy: false,
  error: "",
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
  const { user } = useSession();
  return <ScopedPush key={user?.uid || "guest"}>{children}</ScopedPush>;
}
function ScopedPush({ children }: PropsWithChildren) {
  const { user } = useSession(),
    social = useSocial(),
    pathname = usePathname(),
    [enabled, setEnabled] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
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
      if (Platform.OS === "android") {
        await Notifications.setNotificationChannelAsync("messages-v2", {
          name: "Messages and activity",
          importance: AndroidImportance.HIGH,
          lockscreenVisibility:
            AndroidNotificationVisibility.PRIVATE,
          sound: "notification.mp3",
        });
        await Notifications.setNotificationChannelAsync("calls-v2", {
          name: "Incoming calls",
          importance: AndroidImportance.MAX,
          vibrationPattern: [0, 300, 800],
          lockscreenVisibility:
            AndroidNotificationVisibility.PRIVATE,
          sound: "ringtone.mp3",
        });
      }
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
      if (!projectId)
        throw Error(
          "Install the latest IleOtaku build to enable notifications.",
        );
      stage = 'token';
      const token = (await Notifications.getExpoPushTokenAsync({ projectId }))
          .data,
        id = await installationId();
      if (!mounted.current) return;
      // Sign-out cleanup must also revoke a registration still awaiting its response.
      registered.current = id;
      stage = 'registration';
      await api("/api/notifications/native/register", {
        installationId: id,
        epoch,
        token,
        platform: Platform.OS,
        enabled: true,
        soundVersion: 2,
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
  const enableRef = useRef(enable);
  useLayoutEffect(() => {
    enableRef.current = enable;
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
    void AsyncStorage.getItem(preference)
      .then(async (value) => {
        if (
          value !== "false" &&
          (await Notifications.getPermissionsAsync()).granted &&
          mounted.current
        )
          void enableRef.current(false);
      })
      .catch(() => {});
    let opening = false;
    async function open(response: Notifications.NotificationResponse) {
      const content = response.notification.request.content,
        target = content.data?.targetUid;
      if (opening || !mounted.current || (target && target !== captured.uid))
        return;
      const id = response.notification.request.identifier,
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
        void open(value);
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
      value={{ enabled, busy, error, enable: () => enable(true), disable }}
    >
      {children}
    </Context.Provider>
  );
}
