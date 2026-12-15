const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./test-support.cjs');
const badge = load('src/lib/badges.ts');
const access = load('src/lib/adminAccess.ts').adminAccess;
const presentation = load('src/lib/messagePresentation.ts', {
  'emoji-regex': require('emoji-regex'),
});
const links = load('src/lib/appLinks.ts').appDestination;
const pricing = load('src/shared/chapterPricing.ts');

test('Badges follow Founder/Admin/Publisher/Creator/Member priority and only ordinary white verification expires', () => {
  const now = Date.parse('2026-10-18');
  const all = {
    isFounder: true,
    isAdmin: true,
    isVerified: true,
    verifiedType: 'publisher',
  };
  assert.equal(badge.verificationBadge(all, now).color, '#d4a843');
  assert.equal(
    badge.verificationBadge({ ...all, isFounder: false }, now).color,
    '#9ecfef',
  );
  assert.equal(
    badge.verificationBadge(
      { isVerified: true, verifiedType: 'publisher' },
      now,
    ).color,
    '#a855f7',
  );
  assert.equal(
    badge.verificationBadge(
      {
        isVerified: true,
        verifiedType: 'creator',
        verificationExpiresAt: '2020-01-01',
      },
      now,
    ).color,
    '#3b82f6',
  );
  assert.equal(
    badge.verificationBadge(
      { isVerified: true, verificationExpiresAt: '2020-01-01' },
      now,
    ),
    null,
  );
  assert.equal(
    badge.verificationBadge({ isVerified: true }, now).color,
    '#ffffff',
  );
  assert.equal(
    badge.verificationBadge(
      { isVerified: false, verifiedType: 'publisher' },
      now,
    ),
    null,
  );
  assert.equal(
    badge.verificationBadge(
      { isVerified: true, verifiedType: 'creator', isPublisher: true },
      now,
    ).tier,
    'creator',
  );
});
test('Staff capabilities do not grant moderation to accountant/technical/community roles or restricted accounts', () => {
  for (const role of ['accountant', 'technical', 'community']) {
    const result = access({ isAdmin: true, adminType: role }, 0);
    assert.equal(result.active, true);
    assert.equal(result.moderation, false);
    assert.equal(result.superAdmin, false);
  }
  assert.equal(access({ isAdmin: false, adminType: 'super' }, 0).active, false);
  assert.equal(access({ isAdmin: true, isBanned: true }, 0).active, false);
  assert.equal(
    access({ isAdmin: true, suspendedUntil: '2030-01-01' }, 0).active,
    false,
  );
  assert.equal(access({ isAdmin: true }, 0).superAdmin, true);
  assert.equal(access({ isAdmin: true, adminType: 'sub' }, 0).moderation, true);
  assert.equal(access({ isAdmin: true, adminType: 'sub' }, 0).finance, false);
});
test('Animated emoji recognises complete graphemes, skin tones, flags and ZWJ families without animating normal text', () => {
  for (const [text, count] of [
    ['❤️', 1],
    ['👍🏿', 1],
    ['👩🏽‍💻', 1],
    ['🇳🇬 🇯🇵', 2],
    ['👨‍👩‍👧‍👦', 1],
    ['🔥😂👏', 3],
  ])
    assert.equal(presentation.emojiOnly(text).length, count, text);
  for (const text of ['hello ❤️', '🔥🔥🔥🔥', 'abc', '1', '', '  '])
    assert.equal(presentation.emojiOnly(text).length, 0, text);
});
test('Expired, cleared and per-viewer-hidden messages stay hidden; kept messages survive the timer', () => {
  const message = { id: 'm', expiresAt: '2020-01-01', text: 'test' };
  assert.equal(
    presentation.messageVisible(message, 'me', Date.parse('2026-01-01')),
    false,
  );
  assert.equal(
    presentation.messageVisible(
      { ...message, isKept: true },
      'me',
      Date.parse('2026-01-01'),
    ),
    true,
  );
  assert.equal(
    presentation.messageVisible(
      { ...message, isKept: true, deletedFor: ['me'] },
      'me',
      0,
    ),
    false,
  );
  assert.equal(
    presentation.messageVisible(
      { ...message, isKept: true, viewSettings: { hiddenFor: ['me'] } },
      'me',
      0,
    ),
    false,
  );
});
test('Notification links accept only known first-party routes and cannot open another origin or credentialed URL', () => {
  assert.equal(links('/feed/m1'), '/moment/m1');
  assert.equal(links('/manga/a'), '/work/a');
  assert.equal(links('/messages?conversation=abc'), '/chat/abc');
  for (const url of [
    'https://ileotaku.com.evil.test/feed/a',
    '//evil.test/feed/a',
    'javascript:alert(1)',
    'https://user:pass@ileotaku.com/feed/a',
    '/unknown',
  ])
    assert.equal(links(url), null);
});
test('Chapter pricing keeps the first five chapters free and does not give paid-chapter privileges to white badges', () => {
  assert.equal(
    pricing.effectiveCreatorChapterPrice(1, 10, {
      isVerified: true,
      verifiedType: 'publisher',
    }),
    0,
  );
  assert.equal(
    pricing.effectiveCreatorChapterPrice(6, 10, { isVerified: true }),
    0,
  );
  assert.equal(
    pricing.effectiveCreatorChapterPrice(6, 10, {
      isVerified: true,
      verifiedType: 'creator',
    }),
    10,
  );
  assert.equal(
    pricing.effectiveCreatorChapterPrice(6, 16, { isFounder: true }),
    0,
  );
});

function messageHarness() {
  const rows = new Map(),
    auth = { currentUser: { uid: 'alice' } },
    notifications = [],
    db = {},
    transactions = [];
  let serial = Promise.resolve(),
    before = null,
    fail = false,
    auto = 0;
  const key = (...args) =>
    args
      .filter((value) => value !== db)
      .map((value) => (typeof value === 'string' ? value : value.path))
      .join('/');
  const snapshot = (path) => ({
    id: path.split('/').at(-1),
    ref: path,
    exists: () => rows.has(path),
    data: () => structuredClone(rows.get(path)),
  });
  const apply = (ref, data, merge) => {
    const previous = rows.get(ref) || {};
    const result = merge ? { ...previous } : {};
    for (const [field, value] of Object.entries(structuredClone(data)))
      result[field] =
        value?._increment !== undefined
          ? (previous[field] || 0) + value._increment
          : value;
    return result;
  };
  const firestore = {
    doc: (...args) =>
      args.length === 1 ? `${key(...args)}/auto${++auto}` : key(...args),
    collection: (...args) => key(...args),
    query: (path, ...clauses) =>
      typeof path === 'object'
        ? { path: path.path, clauses: [...path.clauses, ...clauses] }
        : { path, clauses },
    orderBy: (field, direction = 'asc') => ({ order: field, direction }),
    where: (field, operator, value) => ({ where: field, operator, value }),
    limit: (take) => ({ take }),
    startAfter: (cursor) => ({ cursor }),
    getDoc: async (ref) => snapshot(ref),
    getDocs: async ({ path, clauses }) => {
      let paths = [...rows.keys()].filter(
        (item) =>
          item.startsWith(path + '/') &&
          item.split('/').length === path.split('/').length + 1,
      );
      for (const clause of [...clauses].sort(
        (a, b) =>
          (a.where ? 0 : a.order ? 1 : a.cursor ? 2 : 3) -
          (b.where ? 0 : b.order ? 1 : b.cursor ? 2 : 3),
      )) {
        if (clause.where)
          paths = paths.filter(
            (item) => rows.get(item)[clause.where] === clause.value,
          );
        if (clause.order)
          paths.sort(
            (a, b) =>
              String(rows.get(a)[clause.order]).localeCompare(
                String(rows.get(b)[clause.order]),
              ) * (clause.direction === 'desc' ? -1 : 1),
          );
        if (clause.cursor)
          paths = paths.slice(paths.indexOf(clause.cursor.ref) + 1);
        if (clause.take) paths = paths.slice(0, clause.take);
      }
      return {
        empty: !paths.length,
        size: paths.length,
        docs: paths.map(snapshot),
      };
    },
    arrayUnion: (...values) => ({ _union: values }),
    increment: (value) => ({ _increment: value }),
    writeBatch: () => {
      const writes = [];
      return {
        update: (ref, data) => writes.push([ref, data]),
        commit: async () => {
          for (const [ref, data] of writes) {
            const previous = rows.get(ref) || {};
            const next = { ...previous };
            for (const [field, value] of Object.entries(data))
              next[field] = value?._union
                ? [...new Set([...(previous[field] || []), ...value._union])]
                : value;
            rows.set(ref, next);
          }
        },
      };
    },
    runTransaction: async (_, action) => {
      const current = serial.then(async () => {
        if (before) {
          const callback = before;
          before = null;
          callback();
        }
        const writes = [];
        const result = await action({
          get: async (ref) => snapshot(ref),
          set: (ref, data) => writes.push([ref, data, false]),
          update: (ref, data) => writes.push([ref, data, true]),
          delete: (ref) => writes.push([ref, null]),
        });
        if (fail) throw Error('Simulated offline commit');
        for (const [ref, data, merge] of writes)
          data === null
            ? rows.delete(ref)
            : rows.set(ref, apply(ref, data, merge));
        transactions.push(writes);
        return result;
      });
      serial = current.catch(() => {});
      return current;
    },
  };
  const mocks = {
    'firebase/firestore': firestore,
    'expo-crypto': { randomUUID: () => 'random-id' },
    './backend': { db, auth },
    './errorLogger': { logError: async () => {} },
    './people': {
      getUserProfile: async (uid) => ({ uid, displayName: uid, photoURL: '' }),
      updateLastActive: async () => {},
      assertCanMessage: async (uid) => {
        if (auth.currentUser?.uid !== uid) throw Error('Wrong session');
      },
    },
    './notifications': {
      createNotification: async (...args) => notifications.push(args),
      notifySeriesSubscribers: async () => {},
      sendPushToUser: async (...args) => notifications.push(args),
    },
    '@/shared/webTypes': load('src/shared/webTypes.ts'),
  };
  const messages = load('src/lib/messages.ts', mocks);
  const conversation = {
    participants: ['alice', 'bob'],
    participantNames: { alice: 'Alice', bob: 'Bob' },
    participantPhotos: {},
    unreadCounts: { alice: 0, bob: 0 },
    lastMessage: '',
    lastMessageAt: '2026-01-01',
    lastSenderId: '',
    createdAt: '2026-01-01',
  };
  rows.set('conversations/alice_bob', structuredClone(conversation));
  rows.set('users/alice', { uid: 'alice' });
  rows.set('users/bob', { uid: 'bob' });
  return {
    messages,
    mocks,
    beforeTransaction: (callback) => {
      before = callback;
    },
    rows,
    auth,
    conversation,
    transactions,
    fail: (value) => {
      fail = value;
    },
  };
}
test('A committed DM succeeds even when presence updating fails, and still notifies its recipient', async () => {
  const h = messageHarness(), notifications = [];
  h.mocks['./people'].updateLastActive = async () => { throw Error('Presence offline'); };
  h.mocks['./notifications'].sendPushToUser = async (...args) => notifications.push(args);
  await h.messages.sendDM('alice_bob', 'alice', 'delivered', undefined, 'presence-draft');
  assert.equal(h.rows.get('conversations/alice_bob/messages/presence-draft').text, 'delivered');
  assert.equal(h.rows.get('conversations/alice_bob').unreadCounts.bob, 1);
  assert.equal(notifications.length, 1);
});
test('Sending a DM commits message and unread preview together, and a lost-response retry never duplicates it', async () => {
  const h = messageHarness();
  await h.messages.sendDM('alice_bob', 'alice', 'hello', undefined, 'draft-1');
  assert.equal(
    h.rows.get('conversations/alice_bob/messages/draft-1').text,
    'hello',
  );
  assert.equal(h.rows.get('conversations/alice_bob').unreadCounts.bob, 1);
  assert.equal(h.transactions[0].length, 2);
  await h.messages.sendDM('alice_bob', 'alice', 'hello', undefined, 'draft-1');
  assert.equal(h.transactions.filter(writes => writes.length).length, 1);
  assert.equal(h.rows.get('conversations/alice_bob').unreadCounts.bob, 1);
});
test('A failed DM commit leaves both message and preview unchanged and the same draft can retry', async () => {
  const h = messageHarness();
  h.fail(true);
  await assert.rejects(
    h.messages.sendDM('alice_bob', 'alice', 'hello', undefined, 'draft-1'),
  );
  assert.equal(h.rows.has('conversations/alice_bob/messages/draft-1'), false);
  assert.equal(h.rows.get('conversations/alice_bob').lastMessage, '');
  h.fail(false);
  await h.messages.sendDM('alice_bob', 'alice', 'hello', undefined, 'draft-1');
  assert.equal(h.rows.get('conversations/alice_bob').unreadCounts.bob, 1);
});
test('Unsolicited messages wait for a first reply and stale-account sends never create messages', async () => {
  const h = messageHarness();
  await h.messages.sendDM('alice_bob', 'alice', 'hello', undefined, 'draft-1');
  await assert.rejects(
    h.messages.sendDM('alice_bob', 'alice', 'again', undefined, 'draft-2'),
    /Wait for them/,
  );
  h.auth.currentUser = { uid: 'bob' };
  await assert.rejects(
    h.messages.sendDM(
      'alice_bob',
      'alice',
      'wrong account',
      undefined,
      'draft-3',
    ),
    /Sign in again/,
  );
  assert.equal(
    [...h.rows.keys()].filter((key) => key.includes('/messages/')).length,
    1,
  );
});
test('Simultaneous reactions retain both people and removing one reaction leaves the other intact', async () => {
  const h = messageHarness();
  const path = 'conversations/alice_bob/messages/m';
  h.rows.set(path, { text: 'Hi', senderId: 'bob', reactions: [] });
  await Promise.all([
    h.messages.addReaction('alice_bob', 'm', 'alice', '❤️'),
    h.messages.addReaction('alice_bob', 'm', 'alice', '🔥'),
  ]);
  assert.equal(h.rows.get(path).reactions.length, 2);
  await h.messages.removeReaction('alice_bob', 'm', 'alice', '❤️');
  assert.equal(h.rows.get(path).reactions[0].emoji, '🔥');
});
test('Starting an already-active direct conversation never resets unread counters or history', async () => {
  const h = messageHarness();
  h.rows.set('conversations/alice_bob', {
    ...h.conversation,
    lastMessage: 'keep this',
    unreadCounts: { alice: 7, bob: 2 },
  });
  assert.equal(await h.messages.startConversation('alice', 'bob'), 'alice_bob');
  assert.equal(h.rows.get('conversations/alice_bob').unreadCounts.alice, 7);
  assert.equal(h.rows.get('conversations/alice_bob').lastMessage, 'keep this');
});

test('Two simultaneous unsolicited openers cannot bypass the first-reply limit', async () => {
  const h = messageHarness();
  const results = await Promise.allSettled([
    h.messages.sendDM('alice_bob', 'alice', 'one', undefined, 'draft-a'),
    h.messages.sendDM('alice_bob', 'alice', 'two', undefined, 'draft-b'),
  ]);
  assert.equal(
    results.filter((result) => result.status === 'fulfilled').length,
    1,
  );
  assert.equal(h.rows.get('conversations/alice_bob').unreadCounts.bob, 1);
});

test('Group sends use the members and disappearing timer from the committed conversation snapshot', async () => {
  const h = messageHarness();
  h.rows.set('conversations/alice_bob', {
    ...h.conversation,
    type: 'group',
    name: 'Readers',
    participants: ['alice', 'bob', 'carol'],
    unreadCounts: { alice: 0, bob: 0, carol: 0 },
  });
  h.beforeTransaction(() => {
    const current = h.rows.get('conversations/alice_bob');
    h.rows.set('conversations/alice_bob', {
      ...current,
      participants: ['alice', 'carol'],
      disappearingMessages: { enabled: true, duration: 3600000 },
    });
  });
  const now = Date.now();
  await h.messages.sendDM(
    'alice_bob',
    'alice',
    'our next chapter',
    undefined,
    'group-draft',
  );
  assert.equal(h.rows.get('conversations/alice_bob').unreadCounts.bob, 0);
  assert.equal(h.rows.get('conversations/alice_bob').unreadCounts.carol, 1);
  assert.ok(
    Date.parse(
      h.rows.get('conversations/alice_bob/messages/group-draft').expiresAt,
    ) >=
      now + 3600000,
  );
});
test('Clearing personal history pages past 500 messages without deleting anyone else’s copies', async () => {
  const h = messageHarness();
  for (let i = 0; i < 601; i++)
    h.rows.set(`conversations/alice_bob/messages/m${i}`, {
      text: 'hello',
      senderId: 'bob',
      createdAt: new Date(1700000000000 + i * 1000).toISOString(),
    });
  await h.messages.clearConversationForUser('alice_bob', 'alice');
  for (const [key, message] of h.rows)
    if (key.includes('/messages/')) {
      assert.deepEqual(message.deletedFor, ['alice']);
      assert.equal(message.text, 'hello');
    }
});
test('Conversation search reaches older pages and excludes deleted, expired and protected messages', async () => {
  const h = messageHarness();
  for (let i = 0; i < 180; i++)
    h.rows.set(`conversations/alice_bob/messages/m${i}`, {
      text: i === 10 ? 'a rare comet' : 'other',
      senderId: 'bob',
      createdAt: new Date(1700000000000 + i * 1000).toISOString(),
    });
  for (const [id, patch] of [
    ['deleted', { isDeleted: true }],
    ['expired', { expiresAt: '2020-01-01' }],
    ['private', { viewSettings: { mode: 'view_once', viewCount: 0 } }],
  ])
    h.rows.set(`conversations/alice_bob/messages/${id}`, {
      text: 'a rare comet',
      senderId: 'bob',
      createdAt: '2026-01-01',
      ...patch,
    });
  const matches = await h.messages.searchConversationMessages(
    'alice_bob',
    'rare comet',
    'alice',
  );
  assert.equal(matches.length, 1);
  assert.equal(matches[0].id, 'm10');
});
function writingHarness() {
  const h = messageHarness();
  h.rows.set('users/alice', {
    uid: 'alice',
    isCreator: true,
    isVerified: true,
    verifiedType: 'creator',
    followers: [],
  });
  h.rows.set('creatorWorks/work', {
    creatorId: 'alice',
    status: 'published',
    chapterCount: 0,
  });
  h.rows.set('publishedSeries/work', {
    id: 'work',
    authorId: 'alice',
    title: 'A world',
    chapterCount: 0,
  });
  h.mocks['./firebase'] = { firebase: () => h.mocks['./backend'] };
  h.mocks['@/shared/chapterPricing'] = pricing;
  return { ...h, studio: load('src/lib/creatorStudio.ts', h.mocks) };
}
test('Private chapter drafts cannot publish before work approval or from a different account', async () => {
  const h = writingHarness(),
    input = {
      chapterNumber: 1,
      title: 'The beginning',
      content: 'Once upon a time',
      images: [],
      coinPrice: 15,
    };
  h.rows.get('creatorWorks/work').status = 'pending';
  await h.studio.saveWritingDraft('alice', 'work', 'draft', input);
  assert.equal(h.rows.get('series/work/draftChapters/draft').coinPrice, 0);
  await assert.rejects(
    h.studio.publishWritingDraft('alice', 'work', 'draft', input),
    /approval/,
  );
  assert.equal(h.rows.has('series/work/chapters/draft'), false);
  h.auth.currentUser = { uid: 'bob' };
  await assert.rejects(
    h.studio.publishWritingDraft('alice', 'work', 'draft', input),
    /Sign in again/,
  );
});
test('Chapter publication preserves the draft on a failed commit and never double-counts a successful retry', async () => {
  const h = writingHarness(),
    input = {
      chapterNumber: 6,
      title: 'The next chapter',
      content: 'This world keeps growing',
      images: [],
      coinPrice: 10,
    };
  await h.studio.saveWritingDraft('alice', 'work', 'draft', input);
  h.fail(true);
  await assert.rejects(
    h.studio.publishWritingDraft('alice', 'work', 'draft', input),
  );
  assert.equal(h.rows.has('series/work/draftChapters/draft'), true);
  assert.equal(h.rows.get('publishedSeries/work').chapterCount, 0);
  h.fail(false);
  await h.studio.publishWritingDraft('alice', 'work', 'draft', input);
  assert.equal(h.rows.get('series/work/chapters/draft').coinPrice, 10);
  assert.equal(h.rows.has('series/work/draftChapters/draft'), false);
  assert.equal(h.rows.get('publishedSeries/work').chapterCount, 1);
  await h.studio.publishWritingDraft('alice', 'work', 'draft', input);
  assert.equal(h.rows.get('publishedSeries/work').chapterCount, 1);
});

test('Native voice delivery converts our public browser recordings while preserving private signatures and local previews', () => {
  const voice = load('src/lib/voiceMedia.ts', {
    '../../config/media.public.json': { cloudName: 'our-cloud' },
  }).voicePlaybackUrl;
  assert.equal(
    voice('https://res.cloudinary.com/our-cloud/video/upload/v1/note.webm'),
    'https://res.cloudinary.com/our-cloud/video/upload/v1/note.m4a',
  );
  for (const uri of [
    'file:///cache/note.m4a',
    'https://elsewhere.test/note.webm',
    'https://res.cloudinary.com/other/video/upload/note.webm',
    'https://res.cloudinary.com/our-cloud/video/upload/s--signature--/note.webm',
    'https://res.cloudinary.com/our-cloud/video/upload/note.webm?__cld_token__=private',
  ])
    assert.equal(voice(uri), uri);
});

test('Circle invitations round-trip between the website and native app and reject third-party links', () => {
  const parse = load('src/lib/appLinks.ts').groupInviteCode;
  for (const input of [
    'abc12345',
    'https://ileotaku.com/invite/abc12345',
    'https://www.ileotaku.com/invite/abc12345/',
    'https://ileotaku.com/messages?join=abc12345',
  ])
    assert.equal(parse(input), 'abc12345');
  for (const input of [
    'https://evil.test/invite/abc12345',
    'https://user:secret@ileotaku.com/invite/abc12345',
    '../abc12345',
    'not a code',
  ])
    assert.equal(parse(input), null);
  assert.equal(links('/messages?open=thread'), '/chat/thread');
  assert.equal(links('/invite/abc12345'), '/invite/abc12345');
});

test('Established DMs skip repeated opener scans but still reject new blocks and account restrictions', async () => {
  const h = messageHarness();
  h.rows.set('conversations/alice_bob/messages/reply', { senderId: 'bob', text: 'Hi', createdAt: '2026-01-01' });
  let queries = 0, standaloneReads = 0;
  const sdk = h.mocks['firebase/firestore'], originalQuery = sdk.getDocs, originalRead = sdk.getDoc;
  sdk.getDocs = async (...args) => { queries++; return originalQuery(...args); };
  sdk.getDoc = async (...args) => { standaloneReads++; return originalRead(...args); };
  await h.messages.sendDM('alice_bob', 'alice', 'one', undefined, 'fast-one');
  const scans = queries;
  await h.messages.sendDM('alice_bob', 'alice', 'two', undefined, 'fast-two');
  assert.equal(queries, scans); assert.equal(standaloneReads, 0);
  h.rows.set('users/bob/blocked/alice', { targetUid: 'alice' });
  await assert.rejects(h.messages.sendDM('alice_bob', 'alice', 'blocked', undefined, 'blocked'), /can’t message/);
  assert.equal(h.rows.has('conversations/alice_bob/messages/blocked'), false);
  h.rows.delete('users/bob/blocked/alice'); h.rows.set('users/alice', { isBanned: true });
  await assert.rejects(h.messages.sendDM('alice_bob', 'alice', 'restricted', undefined, 'restricted'), /cannot send/);
});
test('Already-unread DMs still push each new message and explicit mute still suppresses them', async () => {
  const h = messageHarness(), sent = [];
  h.mocks['./notifications'].sendPushToUser = async (...args) => sent.push(args);
  h.rows.get('conversations/alice_bob').unreadCounts = { bob: 12 };
  h.rows.set('conversations/alice_bob/messages/reply', { senderId: 'bob', text: 'Earlier reply', createdAt: '2026-01-01' });
  await h.messages.sendDM('alice_bob', 'alice', 'A new message', undefined, 'push-exact-id');
  assert.equal(sent.length, 1);
  assert.equal(sent[0].at(-1).messageId, 'push-exact-id');
  h.rows.get('conversations/alice_bob').mutedBy = { bob: { until: 'forever' } };
  await h.messages.sendDM('alice_bob', 'alice', 'Muted message', undefined, 'push-muted');
  assert.equal(sent.length, 1);
});
test('Editing a published chapter updates its words and price without republishing or double-counting it', async () => {
  const h = writingHarness();
  await h.studio.publishWritingDraft('alice', 'work', 'chapter', { chapterNumber: 6, title: 'Before', content: 'One two three', images: [], coinPrice: 10 });
  await h.studio.updateWritingChapter('alice', 'work', 'chapter', { chapterNumber: 6, title: 'After', content: 'One two three four five', images: [], coinPrice: 12 });
  assert.equal(h.rows.get('series/work/chapters/chapter').title, 'After');
  assert.equal(h.rows.get('series/work/chapters/chapter').status, 'published');
  assert.equal(h.rows.get('publishedSeries/work').chapterCount, 1);
  assert.equal(h.rows.get('publishedSeries/work').totalWordCount, 5);
  h.auth.currentUser = { uid: 'bob' };
  await assert.rejects(h.studio.updateWritingChapter('alice', 'work', 'chapter', { chapterNumber: 6, title: 'Bad', content: 'Change', images: [], coinPrice: 12 }), /Sign in again/);
});
test('View-once text commits without its words and previews privately in the list and the push', async () => {
  const h = messageHarness(), sent = [];
  h.mocks['./notifications'].sendPushToUser = async (...args) => sent.push(args);
  const viewSettings = { mode: 'view_once', viewCount: 0 };
  await h.messages.sendDM('alice_bob', 'alice', '', { privateText: true, viewSettings }, 'secret-1');
  const row = h.rows.get('conversations/alice_bob/messages/secret-1');
  assert.equal(row.text, '');
  assert.equal(row.privateText, true);
  assert.equal(row.viewSettings.mode, 'view_once');
  assert.equal(h.rows.get('conversations/alice_bob').lastMessage, '👁 Message');
  assert.equal(sent.length, 1);
  assert.equal(JSON.stringify(sent[0]).includes('👁 Message'), true);
  await assert.rejects(h.messages.sendDM('alice_bob', 'alice', 'leaked words', { privateText: true, viewSettings }, 'secret-2'), /view-once/);
  await assert.rejects(h.messages.sendDM('alice_bob', 'alice', '', { privateText: true }, 'secret-3'), /view-once/);
  assert.equal(h.rows.has('conversations/alice_bob/messages/secret-2'), false);
});
