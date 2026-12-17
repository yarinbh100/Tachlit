/**
 * Every key the app saves on the device, and whether it rides in the cloud backup.
 * `npm test` (scripts/check-sync.mjs) fails when a new 'tachlit/...' key appears in the code
 * without a line here, so nothing new can be saved on the device alone by mistake.
 */
export const SYNCED_KEYS = {
  'tachlit/state/v1': 'tasks, habits, projects, people (with notes), events, settings: column app',
  'tachlit/money/v1': 'money: column money',
  'tachlit/study/v1': 'syllabus, courses, exams, topics: app.study',
  'tachlit/health/v1': 'health: app.health',
  'tachlit/capture/v1': 'private Siri link, so the shortcut keeps working after a reinstall: app.capture',
} as const;

/** Device-only on purpose: nothing a person typed, and each is rebuilt or asked again on a new device. */
export const DEVICE_KEYS = {
  'tachlit/cloud/config': 'which server to sync with (default is built in)',
  'tachlit/cloud/meta': 'when this device last synced',
  'tachlit/cloud/ek': 'key of the old encrypted backups, only to open one',
  'tachlit/gcal/token': 'Google Calendar sign-in of this device (connect again)',
  'tachlit/gcal/state': 'one sign-in round trip',
  'tachlit/gcal/return': 'one sign-in round trip',
  'tachlit/push/v1': 'this device\'s notification registration',
  'tachlit/welcome/done': 'the welcome screen was seen',
  'tachlit/tabbar/seen': 'the tab bar hint was seen',
  'tachlit/install/hidden': 'the install banner was hidden',
  'tachlit/_dek': 'device storage encryption key',
  'tachlit/': 'prefix used to mirror device storage, not a key',
} as const;
