const test = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { act, create } = require('react-test-renderer');
const { load } = require('./test-support.cjs');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const contract = load('src/shared/animationTypes.ts');
const policy = load('src/lib/policy.ts');
class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
function domain(handler) {
  let account = 'me';
  const requests = [];
  const module = load('src/lib/animation.ts', {
    './api': {
      ApiError,
      api: async (...args) => {
        requests.push(args);
        return handler(...args);
      },
    },
    './firebase': {
      firebase: () => ({
        auth: { currentUser: account ? { uid: account } : null },
      }),
    },
    './policy': policy,
    '@/shared/animationTypes': contract,
  });
  return {
    ...module,
    requests,
    switchAccount: (uid) => {
      account = uid;
    },
  };
}
const draft = {
  title: 'A new world',
  synopsis: 'An animated adventure beyond the familiar world.',
  rightsBasis: 'original',
  rightsEvidenceUrl: 'https://creator.example/portfolio',
  rightsAccepted: true,
  license: '',
  licenseUrl: '',
  attribution: 'My studio',
};
test('Animation reads expose approved content only and private project reads reject switched accounts', async () => {
  const h = domain((path) =>
    path.includes('episodes')
      ? {
          episodes: [
            {
              id: 'two',
              seriesId: 'series',
              episodeNumber: 2,
              status: 'approved',
            },
            {
              id: 'draft',
              seriesId: 'series',
              episodeNumber: 3,
              status: 'pending',
            },
            {
              id: 'one',
              seriesId: 'series',
              episodeNumber: 1,
              status: 'approved',
            },
            {
              id: 'wrong-parent',
              seriesId: 'other',
              episodeNumber: 0,
              status: 'approved',
            },
          ],
        }
      : {
          series: [
            {
              id: 'ok',
              status: 'approved',
              authorId: 'me',
              updatedAt: '2026-10-18',
            },
            {
              id: 'pending',
              status: 'pending',
              authorId: 'another',
              updatedAt: '2026-10-17',
            },
          ],
        },
  );
  assert.deepEqual(
    Array.from(await h.animationCatalog(), (x) => x.id),
    ['ok'],
  );
  assert.equal(h.requests[0][2], false);
  assert.deepEqual(
    Array.from(await h.animationEpisodes('series'), (x) => x.id),
    ['one', 'two'],
  );
  assert.deepEqual(
    Array.from(await h.animationEpisodes('series', 'me'), (x) => x.id),
    ['one', 'two', 'draft'],
  );
  assert.deepEqual(
    Array.from(await h.myAnimations('me'), (x) => x.id),
    ['ok'],
  );
  const count = h.requests.length;
  h.switchAccount('another');
  await assert.rejects(h.myAnimations('me'), /account changed/);
  assert.equal(h.requests.length, count);
  let finish;
  const late = domain(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  const pending = late.myAnimations('me');
  late.switchAccount('another');
  finish({ series: [] });
  await assert.rejects(pending, /account changed/);
  await assert.rejects(h.animationEpisodes('../foreign'), /could not be found/);
});
test('Series creation validates the shared rights/title contract before making a request', async () => {
  const h = domain(() => ({ id: 'new-series', status: 'pending' }));
  for (const invalid of [
    { rightsAccepted: false },
    { rightsBasis: 'pirated' },
    { synopsis: 'short' },
    { rightsEvidenceUrl: 'http://untrusted.example/license' },
    { rightsEvidenceUrl: 'https://localhost/license' },
    { licenseUrl: 'javascript:alert(1)' },
  ]) {
    await assert.rejects(h.createAnimation('me', { ...draft, ...invalid }));
  }
  assert.equal(h.requests.length, 0);
  const result = await h.createAnimation('me', draft);
  assert.equal(result.status, 'pending');
  assert.equal(h.requests[0][0], '/api/animation');
  assert.equal(h.requests[0][1].rightsAccepted, true);
});
test('Episode retries recognise only the same accepted upload and never auto-replay a rejected mutation', async () => {
  const input = {
    seriesId: 'series',
    title: 'First light',
    episodeNumber: 1,
    videoUrl:
      'https://res.cloudinary.com/otja4ste/video/upload/animations/me/series/a.mp4',
    publicId: 'animations/me/series/a',
    durationSeconds: 90,
    rightsAccepted: true,
  };
  let acceptedUrl = input.videoUrl;
  const h = domain((path, body) => {
    if (body) throw new ApiError(409, 'This episode number is already used.');
    return {
      episodes: [
        {
          id: 'episode-00001',
          seriesId: 'series',
          episodeNumber: 1,
          status: 'pending',
          videoUrl: acceptedUrl,
        },
      ],
    };
  });
  assert.equal(
    (await h.submitAnimationEpisode('me', input)).id,
    'episode-00001',
  );
  assert.equal(h.requests.filter((request) => request[1]).length, 1);
  acceptedUrl = 'https://elsewhere.example/another.mp4';
  await assert.rejects(h.submitAnimationEpisode('me', input), /already used/);
  const before = h.requests.length;
  await assert.rejects(
    h.submitAnimationEpisode('me', { ...input, episodeNumber: 1.5 }),
  );
  await assert.rejects(
    h.submitAnimationEpisode('me', {
      ...input,
      publicId: 'animations/another/series/a',
    }),
  );
  assert.equal(h.requests.length, before);
  const fail = domain(() => {
    throw new ApiError(503, 'Video verification unavailable.');
  });
  await assert.rejects(
    fail.submitAnimationEpisode('me', input),
    /verification/,
  );
  assert.equal(fail.requests.length, 1);
});
test('Animation moderation and report resolution use the authenticated server and PATCH without direct database writes', async () => {
  const h = domain(() => ({ status: 'approved' }));
  await h.reviewAnimation('me', {
    kind: 'episode',
    seriesId: 'series',
    episodeId: 'episode-00001',
    action: 'approve',
    reason: 'Reviewed',
  });
  await h.resolveAnimationReport('me', 'report_1', 'resolved', 'Removed');
  assert.equal(h.requests[0][0], '/api/animation/review');
  assert.equal(h.requests[1][0], '/api/animation/report');
  assert.equal(h.requests[1][4], 'PATCH');
  const count = h.requests.length;
  h.switchAccount('another');
  await assert.rejects(
    h.reviewAnimation('me', {
      kind: 'series',
      seriesId: 'series',
      action: 'remove',
      reason: 'Rights',
    }),
  );
  assert.equal(h.requests.length, count);
});

function media() {
  let size = 2048,
    response = {
      status: 200,
      body: JSON.stringify({
        secure_url:
          'https://res.cloudinary.com/otja4ste/video/upload/v123/animations/me/series/a.mp4',
        resource_type: 'video',
        public_id: 'animations/me/series/a',
        duration: 70,
        width: 1920,
        height: 1080,
        bytes: 2048,
      }),
    };
  let failure = null,
    options,
    released = 0,
    creates = 0;
  const h = domain(() => ({}));
  class File {
    get size() {
      return size;
    }
    createUploadTask(url, opts) {
      creates++;
      options = { url, ...opts };
      return {
        uploadAsync: async () => {
          if (failure) throw failure;
          return response;
        },
        release: () => {
          released++;
        },
      };
    }
  }
  return {
    ...load(
      'src/lib/animationMedia.ts',
      {
        'expo-file-system': { File, UploadType: { MULTIPART: 'multipart' } },
        '../../config/media.public.json': {
          cloudName: 'otja4ste',
          uploadPreset: 'preset',
        },
        './studio': load('src/lib/studio.ts'),
        './uploadGrant': { signedUpload: async (folder, resourceType, cloud) => ({ cloud, parameters: { api_key: 'k', timestamp: '1', signature: 'sig', folder } }) },
        './animation': h,
        '@/shared/animationTypes': contract,
      },
      { process: { env: {} } },
    ),
    setSize: (value) => {
      size = value;
    },
    setResponse: (value) => {
      response = value;
    },
    fail: (value) => {
      failure = value;
    },
    options: () => options,
    released: () => released,
    creates: () => creates,
    switchAccount: h.switchAccount,
  };
}
const source = {
  uri: 'file:///episode.mp4',
  name: 'episode.mp4',
  mimeType: 'video/mp4',
  size: 10,
};
test('Native animation uploads enforce the real file size and the exact creator/series folder, releasing every task', async () => {
  const h = media(),
    signal = new AbortController().signal,
    progress = [];
  const uploaded = await h.uploadAnimationEpisode(
    'me',
    'series',
    source,
    signal,
    (value) => progress.push(value),
  );
  assert.equal(uploaded.durationSeconds, 70);
  assert.equal(h.options().parameters.folder, 'animations/me/series');
  assert.equal(h.options().parameters.signature, 'sig');
  assert.equal(h.options().mimeType, 'video/mp4');
  assert.equal(h.options().signal, signal);
  h.options().onProgress({ bytesSent: 512, totalBytes: 1024 });
  assert.deepEqual(progress, [50]);
  assert.equal(h.released(), 1);
  h.setSize(501 * 1024 * 1024);
  await assert.rejects(
    h.uploadAnimationEpisode('me', 'series', source, signal, () => {}),
    /500 MB/,
  );
  assert.equal(h.creates(), 1);
  h.setSize(2048);
  h.setResponse({
    status: 200,
    body: JSON.stringify({ secure_url: 'https://attacker.example/video.mp4' }),
  });
  await assert.rejects(
    h.uploadAnimationEpisode('me', 'series', source, signal, () => {}),
  );
  assert.equal(h.released(), 2);
  h.fail(Error('connection lost'));
  await assert.rejects(
    h.uploadAnimationEpisode('me', 'series', source, signal, () => {}),
    /connection lost/,
  );
  assert.equal(h.released(), 3);
  h.switchAccount('another');
  await assert.rejects(
    h.uploadAnimationEpisode('me', 'series', source, signal, () => {}),
    /account changed/,
  );
  assert.equal(h.creates(), 3);
  const cancelled = new AbortController();
  cancelled.abort();
  h.switchAccount('me');
  await assert.rejects(
    h.uploadAnimationEpisode(
      'me',
      'series',
      source,
      cancelled.signal,
      () => {},
    ),
    /cancelled/,
  );
  assert.equal(h.creates(), 3);
});
test('A watch receipt counts twenty seconds of real playback once; seeks, pauses and disposal do not manufacture receipts', async () => {
  const { createWatchTracker } = domain(() => ({})),
    calls = [];
  const tracker = createWatchTracker(async (action) => {
    calls.push(action);
  });
  await tracker.start();
  await tracker.start();
  tracker.progress(0, true, 0);
  tracker.progress(100, true, 500); // seek
  tracker.progress(120, false, 1000);
  tracker.progress(130, true, 2000);
  for (let i = 1; i <= 19; i++)
    tracker.progress(130 + i, true, 2000 + i * 1000);
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(calls, ['start']);
  tracker.progress(150, true, 22000);
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(calls, ['start', 'complete']);
  tracker.progress(151, true, 23000);
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(calls, ['start', 'complete']);
  tracker.dispose();
  tracker.progress(500, true, 24000);
  await tracker.start();
  assert.equal(calls.length, 2);
});
test('Failed watch starts and completions can retry without parallel duplicate receipts', async () => {
  const { createWatchTracker } = domain(() => ({}));
  let starts = 0,
    completes = 0;
  const tracker = createWatchTracker(async (action) => {
    if (action === 'start') {
      if (++starts === 1) throw Error('offline');
    } else if (++completes === 1) throw Error('offline');
  });
  await tracker.start();
  await tracker.start();
  assert.equal(starts, 2);
  for (let i = 0; i <= 20; i++) tracker.progress(i, true, i * 1000);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(completes, 1);
  tracker.progress(21, true, 21000);
  tracker.progress(21.1, true, 21100);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(completes, 2);
  tracker.progress(22, true, 22000);
  assert.equal(completes, 2);
  tracker.dispose();
});

test('Episode playback pauses on blur/background, never auto-resumes and sends no receipts for creator/staff previews', async () => {
  let focused = true,
    foreground = true;
  const events = {},
    requests = [];
  const player = {
    currentTime: 0,
    playing: false,
    plays: 0,
    pauses: 0,
    pause() {
      this.pauses++;
      this.playing = false;
    },
    addListener(name, callback) {
      events[name] = callback;
      return { remove: () => delete events[name] };
    },
    replaceAsync: async () => {},
  };
  const h = domain(() => ({}));
  const { AnimationPlayer } = load(
    'src/components/animation/AnimationPlayer.tsx',
    {
      react: React,
      'react/jsx-runtime': require('react/jsx-runtime'),
      'react-native': {
        ActivityIndicator: 'Busy',
        StyleSheet: { absoluteFill: {} },
        Text: 'Text',
        View: 'View',
      },
      'expo-router': { useIsFocused: () => focused },
      'expo-video': { useVideoPlayer: () => player, VideoView: 'Video' },
      '@/hooks/useAppActive': { useAppActive: () => foreground },
      '@/lib/api': {
        api: async (...args) => {
          requests.push(args);
        },
      },
      '@/lib/animation': h,
      '@/lib/animationLibrary': { saveEpisodeProgress: async () => {} },
      '@/lib/theme': load('src/lib/theme.ts'),
      '../ui': { Button: 'Button', type: {} },
    },
  );
  let root;
  const props = { url: 'https://media.example/episode.mp4' };
  await act(async () => {
    root = create(React.createElement(AnimationPlayer, props));
  });
  player.playing = true;
  await act(async () => events.playingChange({ isPlaying: true }));
  assert.equal(requests.length, 0);
  focused = false;
  await act(async () =>
    root.update(React.createElement(AnimationPlayer, props)),
  );
  assert.ok(player.pauses > 0);
  const pauses = player.pauses;
  focused = true;
  await act(async () =>
    root.update(React.createElement(AnimationPlayer, props)),
  );
  assert.equal(player.plays, 0);
  foreground = false;
  await act(async () =>
    root.update(React.createElement(AnimationPlayer, props)),
  );
  assert.ok(player.pauses > pauses);
  player.playing = true;
  await act(async () => events.playingChange({ isPlaying: true }));
  assert.equal(player.playing, false);
  await act(async () => root.unmount());
  assert.equal(Object.keys(events).length, 0);
});

function uploadForm(upload, submit) {
  const { EpisodeUpload } = load(
    'src/components/animation/AnimationForms.tsx',
    {
      react: React,
      'react/jsx-runtime': require('react/jsx-runtime'),
      'react-native': {
        Alert: { alert: () => {} },
        Text: 'Text',
        View: 'View',
        Switch: 'Switch',
      },
      'expo-router': { router: { push: () => {} } },
      'expo-document-picker': {
        getDocumentAsync: async () => ({
          canceled: false,
          assets: [
            {
              uri: source.uri,
              name: source.name,
              mimeType: source.mimeType,
              size: 2048,
            },
          ],
        }),
      },
      '@/lib/animation': { submitAnimationEpisode: submit },
      '@/lib/animationMedia': {
        uploadAnimationEpisode: upload,
        validateAnimationVideo: () => {},
      },
      '@/lib/policy': policy,
      '@/lib/theme': load('src/lib/theme.ts'),
      '../NativeSheet': { NativeSheet: 'Sheet' },
      './EpisodeCheck': { EpisodeCheck: 'EpisodeCheck' },
      '@/lib/animationChecks': load('src/lib/animationChecks.ts'),
      'expo-image-picker': { launchImageLibraryAsync: async () => ({ canceled: true, assets: [] }) },
      '../Motion': { MotionPressable: 'Button' },
      '../ui': { Button: 'Button', Field: 'Field', Label: 'Label', type: {} },
    },
  );
  return EpisodeUpload;
}
async function readyForm(Component, done = () => {}) {
  let root;
  await act(async () => {
    root = create(
      React.createElement(Component, {
        uid: 'me',
        series: { id: 'series', title: 'My film' },
        nextNumber: 1,
        close: () => {},
        done,
      }),
    );
  });
  await act(async () =>
    root.root
      .findAllByType('Field')
      .find((node) => node.props.label === 'Episode title')
      .props.onChangeText('First light'),
  );
  await act(async () =>
    root.root.findByType('Switch').props.onValueChange(true),
  );
  await act(async () =>
    root.root
      .findAllByType('Button')
      .find((node) => node.props.title === 'Choose from Files')
      .props.onPress(),
  );
  return root;
}
test('Leaving an in-flight upload aborts it and never submits a late episode', async () => {
  let finish,
    signal,
    submissions = 0;
  const Component = uploadForm(
    (_uid, _id, _source, pending) => {
      signal = pending;
      return new Promise((resolve) => {
        finish = resolve;
      });
    },
    async () => {
      submissions++;
    },
  );
  const root = await readyForm(Component);
  await act(async () =>
    root.root
      .findAllByType('Button')
      .find((node) => node.props.title === 'Upload & submit for review')
      .props.onPress(),
  );
  assert.equal(signal.aborted, false);
  await act(async () => root.unmount());
  assert.equal(signal.aborted, true);
  await act(async () =>
    finish({
      videoUrl: 'https://media.example/episode.mp4',
      publicId: 'animations/me/series/a',
      durationSeconds: 90,
    }),
  );
  assert.equal(submissions, 0);
});
test('A failed episode submission retains its uploaded file for retry and suppresses rapid duplicate taps', async () => {
  let uploads = 0,
    submissions = 0,
    completed = 0;
  const Component = uploadForm(
    async () => {
      uploads++;
      return {
        videoUrl: 'https://media.example/episode.mp4',
        publicId: 'animations/me/series/a',
        durationSeconds: 90,
      };
    },
    async () => {
      if (++submissions === 1) throw Error('verification unavailable');
    },
  );
  const root = await readyForm(Component, () => {
    completed++;
  });
  await act(async () => {
    const onPress = root.root
      .findAllByType('Button')
      .find((node) => node.props.title === 'Upload & submit for review')
      .props.onPress;
    onPress();
    onPress();
  });
  assert.equal(uploads, 1);
  assert.equal(submissions, 1);
  assert.equal(completed, 0);
  await act(async () =>
    root.root
      .findAllByType('Button')
      .find((node) => node.props.title === 'Submit uploaded episode')
      .props.onPress(),
  );
  assert.equal(uploads, 1);
  assert.equal(submissions, 2);
  assert.equal(completed, 1);
  await act(async () => root.unmount());
});
test('Animation report PATCH requests are never automatically replayed after an authentication error', async () => {
  const calls = [];
  const { api } = load(
    'src/lib/api.ts',
    {
      './config': { API_ORIGIN: 'https://ileotaku.com', firebaseReady: true },
      './firebase': {
        firebase: () => ({
          auth: { currentUser: { getIdToken: async () => 'fixture-token' } },
        }),
      },
      './policy': policy,
    },
    {
      fetch: async (_url, init) => {
        calls.push(init);
        return {
          status: 401,
          ok: false,
          json: async () => ({ message: 'Sign in again.' }),
        };
      },
    },
  );
  await assert.rejects(
    api(
      '/api/animation/report',
      { id: 'report', status: 'resolved' },
      true,
      undefined,
      'PATCH',
    ),
    /Sign in again/,
  );
  assert.equal(calls.length, 1);
  assert.equal(calls[0].method, 'PATCH');
  const { appDestination } = load('src/lib/appLinks.ts');
  assert.equal(
    appDestination('https://ileotaku.com/animation/series'),
    '/animation/series',
  );
  assert.equal(appDestination('/animation'), '/animations');
});
