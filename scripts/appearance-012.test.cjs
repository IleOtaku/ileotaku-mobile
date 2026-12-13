const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./test-support.cjs');
const appearance = load('src/lib/dmAppearance.ts');
test('Web bubble IDs retain their distinctive shapes, mirrored tails, and outline treatments', () => {
  assert.equal(appearance.bubbleGeometry(2).borderRadius, 2);
  assert.equal(appearance.bubbleGeometry(3, true).borderBottomRightRadius, 4);
  assert.equal(appearance.bubbleGeometry(3, false).borderBottomLeftRadius, 4);
  assert.equal(appearance.bubbleGeometry(4).borderRadius, 999);
  assert.equal(appearance.bubbleGeometry(5, true).borderTopLeftRadius, appearance.bubbleGeometry(5, false).borderTopRightRadius);
  assert.equal(appearance.bubbleAppearance(6, '#d4a843').style.backgroundColor, 'transparent');
  assert.equal(appearance.bubbleAppearance(10, '#d4a843').style.borderBottomWidth, 2);
  assert.ok(appearance.bubbleAppearance(8, '#d4a843').style.boxShadow);
  assert.ok(appearance.bubbleAppearance(9, '#d4a843').style.boxShadow);
});
test('Solid and gradient previews preserve web values and choose contrasting message text', () => {
  assert.equal(appearance.bubbleColors.filter(item => item.kind === 'solid').length, 30);
  assert.equal(appearance.bubbleColors.filter(item => item.kind === 'gradient').length, 20);
  assert.equal(appearance.bubbleTextColor('#ffffff'), '#090909');
  assert.equal(appearance.bubbleTextColor('#1c1917'), '#ffffff');
  assert.equal(appearance.bubbleTextColor('linear-gradient(135deg,#f5f5f4,#ffffff)'), '#090909');
  assert.equal(appearance.bubbleGradient('linear-gradient(135deg,url(https://bad),#ffffff)'), null);
  assert.equal(appearance.normalizeBubbleColor('linear-gradient(135deg, #FFFfff, #000000)'), 'linear-gradient(135deg,#ffffff,#000000)');
});
test('Pending and delivered appearance resolves chat overrides and the same universal preference', () => {
  const profile = { dmPreferences: { bubbleStyle: 6, bubbleColor: '#ffffff', universalBubble: true } };
  const chat = { participantBubbleStyles: { alpha: 3 }, participantColors: { alpha: '#d4a843' } };
  assert.deepEqual(JSON.parse(JSON.stringify(appearance.messageAppearance(chat, 'alpha', profile, true))), { shape: 3, color: '#d4a843' });
  assert.equal(appearance.messageAppearance({}, 'alpha', profile, true).shape, 6);
  assert.equal(appearance.messageAppearance({}, 'alpha', profile, false).shape, 1);
  profile.dmPreferences.universalBubble = false;
  assert.equal(appearance.messageAppearance({}, 'alpha', profile, true).color, undefined);
});
