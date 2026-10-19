export function pushError(error: unknown, stage: 'permission' | 'token' | 'registration') {
  const message = error instanceof Error ? error.message : String(error);
  if (/phone settings|your phone|latest IleOtaku/.test(message)) return message;
  if (/FirebaseApp|google.services|google-services|SERVICE_NOT_AVAILABLE|FCM|sender.?id|project.?number/i.test(message))
    return 'Android push setup is missing or unavailable for this build. The Firebase Android configuration and Expo FCM credentials must match IleOtaku. Activity is still available while the app is open.';
  if (/network|fetch|timeout|offline|connection/i.test(message)) return 'Couldn’t reach the notification service. Check your connection, then retry.';
  if (stage === 'registration') return `This phone could not be registered: ${message.slice(0, 180)}`;
  if (stage === 'token') return `The phone could not obtain a push token: ${message.slice(0, 180)}`;
  return 'Notification access was not granted. Open phone settings to allow notifications.';
}
