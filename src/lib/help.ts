/** The help centre's questions, matching the website's /help page, with the paths written for
 * the app. Keep the facts (prices, splits, limits) in step with the website. */
export interface Faq { q: string; a: string; topic: 'Reading' | 'Coins & membership' | 'Creators' | 'Account' }

export const FAQS: Faq[] = [
  { topic: 'Reading', q: 'How do I unlock a chapter with coins?', a: 'The first five chapters of every series are free. If a later chapter is priced by its creator, tap Unlock to spend coins. Unlocks are permanent, and the creator keeps 70% of what you paid (after VAT and payment fees). Platinum members get 300 chapter credits a month to unlock with instead of coins.' },
  { topic: 'Reading', q: 'How do reading themes and offline downloads work?', a: 'Open the reader’s settings for Dark and Sepia (free) or Midnight, Sakura and Matrix (Platinum). Platinum members can download chapters to read with no connection; they appear under Saved.' },
  { topic: 'Reading', q: 'How do reading lists work?', a: 'Open any work and tap + List to put it on one of your reading lists, or start a new one. Keep a list private, or make it public so anyone can follow it. Find them all under Profile → Reading lists.' },
  { topic: 'Coins & membership', q: 'How do I buy coins?', a: 'Go to Pricing and choose a coin package. Coins unlock chapters, send gifts and tips, boost feed posts and buy profile styles. Bigger packs cost less per coin, and the gifting packs (2,500 to 250,000 coins) are sized for the big gifts.' },
  { topic: 'Coins & membership', q: 'What does Platinum include?', a: 'No ads, 300 chapter credits every month, offline downloads, HD images, five reading themes, early access to new chapters, a custom profile tagline, flair packs and a Platinum badge everywhere.' },
  { topic: 'Coins & membership', q: 'What is Oba?', a: 'Oba is the membership above Platinum: everything in Platinum, 1,000 chapter credits a month, longer stories and voice notes, every premium cover, and presence — an animated name, an aura around your picture, the Oba crown, your own profile entrance and an arrival banner in live comments. Oba is ₦7,500 a month or ₦75,000 a year, or the same in coins.' },
  { topic: 'Coins & membership', q: 'How do gifts work?', a: 'Tap the gold gift button on a post, in comments, on a profile or work, or in a chat. Gifts run from 500 coins (a Kola Nut) to 250,000 coins (the Oba’s Throne), each with its own animation. Small gifts can be sent as combos, with a note, or as a secret admirer. Only creators with monetisation on can receive them, and they keep 80% after VAT and fees.' },
  { topic: 'Coins & membership', q: 'Where do I see my membership and perks?', a: 'Profile → Members hub & credits shows how long your membership runs, the credits you have left this month, and every perk with a way to use it.' },
  { topic: 'Creators', q: 'How do I publish my own series?', a: 'Open your writing room from your profile, start a new work, choose a cover and submit it for review. Our editorial team usually reviews submissions within 5–7 business days. Films and series go through the Animation Studio.' },
  { topic: 'Creators', q: 'What do I need for creator verification?', a: 'A creator or publisher account at least 7 days old, a verified email, a complete profile (name, username, photo and a bio of 30+ characters), good standing, and either one approved published work or three public media posts. There’s no follower minimum or fee. After a rejection you can reapply in 7 days.' },
  { topic: 'Creators', q: 'When can I charge for chapters or receive gifts?', a: 'Publishing is free and your work is free to read until monetisation is on. You can turn it on once you have an approved creator badge, an account at least 30 days old, 100 followers and 100 different people who have read, watched or finished your work.' },
  { topic: 'Creators', q: 'How do earnings and payouts work?', a: 'You earn from chapter unlocks, gifts, tips, sticker and flair pack sales and Platinum readers. Each earning is held for 30 days, then paid monthly to your verified Nigerian bank account once you have ₦1,000 or more. Track it all in Writing room → Earnings & payouts.' },
  { topic: 'Creators', q: 'Can I sell my own flair or sticker packs?', a: 'Monetised creators can design a flair pack (Writing room → Make a flair pack); it sells for 500 coins and you keep 70% of each sale. Platinum and Oba members can upload sticker packs from My stickers. Every pack is checked before it goes on sale.' },
  { topic: 'Creators', q: 'How do I edit clips or import from CapCut or Alight Motion?', a: 'Export the finished video from your editing app first, then open Clip Studio. It trims, joins and reorders up to 8 clips, changes speed, adds text and filters, and lets you pick a cover. Edited exports are limited to 3 minutes and 1080p.' },
  { topic: 'Account', q: 'I forgot my password or can’t sign in.', a: 'Use Forgot password on the sign-in screen to get a reset email. If you signed up with Google, use Continue with Google instead.' },
  { topic: 'Account', q: 'How do I report or block someone?', a: 'Every profile, comment and post has a Report option that goes straight to our Trust & Safety team. You can also block someone from their profile to stop seeing them or hearing from them.' },
  { topic: 'Account', q: 'How do referrals work?', a: 'Share your invite link from Profile → Invite friends. When someone signs up with it, they count as your referral.' },
  { topic: 'Account', q: 'Can I delete my account?', a: 'Yes. Go to Profile → Make yourself at home and scroll to Delete account. Deletion finishes within 30 days, and you can cancel it until the work starts.' },
];

/** Questions matching a search, by words in the question or the answer. */
export function searchFaqs(term: string, faqs: Faq[] = FAQS) {
  const words = term.toLocaleLowerCase().split(/\s+/).filter(w => w.length > 1);
  if (!words.length) return faqs;
  return faqs.filter(f => { const hay = `${f.q} ${f.a}`.toLocaleLowerCase(); return words.every(w => hay.includes(w)); });
}
