import type { Insights } from '@delica/shared';

/** What reviews talk about, found by keyword. A mention is positive unless its sentence contains a complaint. */
const ASPECTS: Record<string, string[]> = {
  Taste: ['taste', 'tasty', 'delicious', 'flavor', 'flavour', 'melted', 'sweet', 'yummy', 'bnin', 'délicieux'],
  Quality: ['quality', 'perfect', 'excellent', 'amazing', 'beautiful', 'consistent', 'top'],
  Freshness: ['fresh', 'crispy', 'crunchy', 'soft', 'dry', 'stale'],
  Decoration: ['decorat', 'design', 'elegant', 'gold', 'flower', 'color', 'colour', 'looked'],
  Packaging: ['packag', 'box', 'wrapped', 'ribbon'],
  Communication: ['communicat', 'answered', 'replied', 'message', 'sample', 'listened', 'kind'],
  Delivery: ['deliver', 'arrived', 'courier', 'transport'],
  Punctuality: ['on time', 'late', 'early', 'punctual', 'delay', 'exactly when'],
};
const COMPLAINT = /\b(not(?! too| only)|late|dry|stale|broken|damaged|missing|wrong|bad|poor|cold|melted in|disappoint\w*|delay\w*|smaller|less than|never|unfortunately|crushed|leak\w*)\b/i;

export function analyse(reviews: { body: string }[]): Insights {
  const sentences = reviews.flatMap((r) => r.body.split(/[.!?\n]+/)).map((s) => s.toLowerCase());
  const aspects = Object.entries(ASPECTS).flatMap(([label, words]) => {
    const mentions = sentences.filter((s) => words.some((word) => s.includes(word)));
    if (!mentions.length) return [];
    const positive = mentions.filter((s) => !COMPLAINT.test(s)).length;
    return [{ label, mentions: mentions.length, positive: Math.round((positive / mentions.length) * 100) }];
  }).sort((a, b) => b.mentions - a.mentions);

  const list = (labels: string[]) => new Intl.ListFormat('en', { type: 'conjunction' }).format(labels.map((l) => l.toLowerCase()));
  const liked = aspects.filter((a) => a.positive >= 80).slice(0, 3).map((a) => a.label);
  const weak = aspects.filter((a) => a.positive < 70).slice(0, 2).map((a) => a.label);
  const summary = !aspects.length ? 'There is not enough feedback yet. Insights appear after your first reviews.'
    : [liked.length && `Customers love your ${list(liked)}.`, weak.length ? `Some reviews ask for better ${list(weak)}.` : 'No repeated complaints.']
      .filter(Boolean).join(' ');
  return { reviews: reviews.length, summary, aspects };
}
