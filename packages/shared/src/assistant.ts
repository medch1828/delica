/**
 * The two assistants are rules, not a language model: they answer from the order's own data,
 * run in the browser and keep working offline.
 */
import { formatDzd, formatNumber } from './format';

export interface BakerOrderFacts {
  item: string;
  quantity: number;
  unit: string;
  amount: number;
  deadlineAt: string;
  area: string;
  requirements: string;
  sampleApproved: boolean;
  started: boolean;
}

const UNITS_DARIJA: Record<string, string> = { pieces: 'haba', boxes: 'boîte', kg: 'kilo', cakes: 'gâteau' };
const count = (o: BakerOrderFacts) => `${formatNumber(o.quantity)} ${UNITS_DARIJA[o.unit] ?? o.unit} ${o.item}`;
const day = (value: string) =>
  new Intl.DateTimeFormat('fr-FR', { timeZone: 'Africa/Algiers', day: 'numeric', month: 'long' }).format(new Date(value));
const hour = (value: string) =>
  new Intl.DateTimeFormat('fr-FR', { timeZone: 'Africa/Algiers', hour: '2-digit', minute: '2-digit' }).format(new Date(value));

export function explainOrder(name: string, o: BakerOrderFacts) {
  return [
    `Salam ${name}! Kayen commande ta3 ${count(o)}.`,
    `Lazem tkoun wajda nhar ${day(o.deadlineAt)} 3la ${hour(o.deadlineAt)}, fi ${o.area}.`,
    o.requirements && `El client talab: ${o.requirements}`,
    `El khlas ${formatDzd(o.amount)}.`,
  ].filter(Boolean).join(' ');
}

export type AnswerMode = 'normal' | 'simple' | 'steps' | 'next';
/** Text between ** ** is shown in bold. */
export function answerBaker(question: string, order: BakerOrderFacts | null, mode: AnswerMode = 'normal'): string {
  if (!order) return 'Ma kayen hatta commande 7ala daba. Ki tji commande jdida, nwerrilek kolchi hna.';
  const q = question.toLowerCase();
  const next = !order.sampleApproved ? 'Sawri **échantillon** w ab3atih lel client.'
    : !order.started ? 'El échantillon mli7. Bdi el khedma w dirri **In Progress**.'
    : 'Kemmli el khedma, w ki tkoun wajda dirri **Ready for Delivery**.';
  if (mode === 'next') return next;
  if (mode === 'steps') {
    return `1. Wajdi **${count(order)}**.\n2. Sawri échantillon w ab3atih.\n3. Ki yqbel el client, kemmli kolchi.\n4. Selmi nhar **${day(order.deadlineAt)}**.`;
  }
  if (mode === 'simple') return `**${count(order)}**. Nhar **${day(order.deadlineAt)}**.`;

  const answers: string[] = [];
  if (/ch7al|chhal|combien|how many|quantit|كم|شحال/.test(q)) answers.push(`Khassek twajdi **${count(order)}**.`);
  if (/wa9t|waqt|wakt|quand|when|date|livraison|nsellem|متى|وقت/.test(q)) answers.push(`El livraison nhar **${day(order.deadlineAt)} 3la ${hour(order.deadlineAt)}** fi ${order.area}.`);
  if (/win|wayn|fin |où|where|adresse|وين/.test(q)) answers.push(`El livraison fi **${order.area}**.`);
  if (/khlas|drahem|prix|price|pay|soum|فلوس|سعر/.test(q)) answers.push(`El khlas **${formatDzd(order.amount)}**.`);
  if (/sucre|sokor|sugar|allerg|halal|gluten|سكر/.test(q)) answers.push(order.requirements ? `El client talab: **${order.requirements}**` : 'El client ma talab walou special.');
  if (/sample|echantillon|échantillon|photo|sora|next|daba|dork/.test(q)) answers.push(next);
  return answers.join(' ')
    || `Khassek twajdi **${count(order)}** nhar **${day(order.deadlineAt)}**. Ila bghiti t3arfi el khlas, el blassa wella el échantillon, sa9sini.`;
}

export interface OrderDraftFacts { item: string; quantity: number | null; guests: number | null; requirements: string }
export interface OrderAdvice { reply: string; change?: { quantity?: number; guests?: number; requirements?: string } }

const PER_GUEST: [RegExp, number, string][] = [
  [/cupcake|muffin/, 2, 'cupcakes'],
  [/baklawa|makrout|makroud|tcharek|mkhabez|dziriate|sweet|griwech/, 4, 'sweets'],
  [/macaron|tartelette|petit|sable|sablé/, 3, 'pieces'],
  [/croissant|brioche|vienn|bun/, 1, 'pieces'],
];

/** Helps a customer describe an order: portions, dietary notes and how splitting works. */
export function adviseCustomer(message: string, draft: OrderDraftFacts): OrderAdvice {
  const q = message.toLowerCase();
  const guests = Number(q.match(/(\d[\d,. ]*)\s*(guest|people|person|invit|personne)/)?.[1]?.replace(/\D/g, '')) || null;
  const rule = PER_GUEST.find(([pattern]) => pattern.test(q) || pattern.test(draft.item.toLowerCase()));

  const diet = q.match(/sugar[- ]?free|gluten[- ]?free|nut[- ]?free|vegan|halal|sans sucre|sans gluten/)?.[0];
  if (diet) {
    const amount = q.match(/\d+/)?.[0];
    const note = amount && !guests ? `${amount} ${draft.item ? 'of them' : 'pieces'} must be ${diet}.` : `Must be ${diet}.`;
    return {
      reply: `I added this to your dietary needs: “${note}” Every matched bakery sees it before accepting.`,
      change: { requirements: [draft.requirements, note].filter(Boolean).join(' ') },
    };
  }
  if (guests || /how many|combien|portion|enough/.test(q)) {
    const people = guests ?? draft.guests;
    if (!people) return { reply: 'How many guests are you expecting? For example: “250 guests”.' };
    if (!rule) return { reply: `For ${formatNumber(people)} guests, tell me the pastry first. For a tiered cake, plan one portion per guest.`, change: { guests: people } };
    const quantity = people * rule[1];
    return {
      reply: `For ${formatNumber(people)} guests I suggest ${formatNumber(quantity)} ${rule[2]} (${rule[1]} per guest). I filled that in for you.`,
      change: { guests: people, quantity },
    };
  }
  if (/split|several|bakeries|share|large/.test(q)) {
    return { reply: 'If one bakery cannot make everything in time, we split the order across up to four. Each one sends you a sample photo, so you can check that they match.' };
  }
  if (/price|cost|budget|prix|dzd/.test(q)) {
    return { reply: 'Set the most you want to pay. Bakeries see their share of it before they accept, and you pay them directly.' };
  }
  if (/deliver|livraison|pickup|when|date/.test(q)) {
    return { reply: 'Choose the date and time you need everything ready. Most bakeries ask for 3 to 7 days, and more for large events.' };
  }
  return { reply: 'I can suggest quantities (“250 guests”), add dietary notes (“50 sugar-free”), and explain budgets, delivery or how large orders are split.' };
}
