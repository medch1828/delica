import type { Metadata } from 'next';
import { Mascot } from '@delica/ui/logo';
import { Container, PageTitle } from '@/components/page';
import { ButtonLink, Icon } from '@delica/ui';

export const metadata: Metadata = { title: 'Help Center' };
const TOPICS: [string, [string, string][]][] = [
  ['Ordering', [
    ['How do I place an order?', 'Describe the pastry, the quantity, the date and your budget. You only need an account when you send the request. We match it with bakeries that can make it in time.'],
    ['Why is my order split between bakeries?', 'Large orders can be more than one bakery can make in a week. We share the quantity across up to four trusted bakeries. You see how many pieces each one makes and why it was chosen.'],
    ['A bakery declined. What happens now?', 'We look for a replacement at once and tell you when one is found. Your price and your date do not change.'],
    ['Can I cancel?', 'Yes, until a bakery starts baking. Open the order and choose “Cancel order”.'],
  ]],
  ['Samples and delivery', [
    ['Do I have to approve every sample?', 'Yes. Each bakery sends a photo of its test batch and only starts full production once you approve it. You can also ask for a change or reject the sample.'],
    ['How do I follow my order?', 'Open “Order Tracking” in your account. Each bakery updates its own part: started, completed and ready for delivery.'],
    ['Something is wrong with my delivery.', 'Open the order and choose “Report a problem”. The bakery answers in the same place, and our team decides within 48 hours if you cannot agree.'],
  ]],
  ['Payments and reviews', [
    ['How do I pay?', 'You pay the bakeries directly, on delivery or pickup. Delica does not take card details and charges nothing online.'],
    ['Who can write a review?', 'Only customers whose order was delivered. That is what “Verified Purchase” means. Nobody can change the text or the stars afterwards, including our team.'],
  ]],
  ['For bakeries', [
    ['How do I join?', 'Create a baker account with your phone number, add your bakery, your register document and your first photo. Our team checks it before you receive orders.'],
    ['How do I reach a higher level?', 'Your level follows your rating, your completed orders and how often you deliver on time. The baker app shows exactly what is missing.'],
  ]],
];
export default function HelpPage() {
  return (
    <Container className="max-w-4xl py-8">
      <div className="flex items-center justify-between gap-6"><PageTitle title="Help Center">Answers about ordering, samples, delivery and reviews.</PageTitle><Mascot className="hidden h-28 sm:block" /></div>
      <div className="flex flex-col gap-8">
        {TOPICS.map(([topic, questions]) => (
          <section key={topic}><h2 className="mb-3 text-xl font-bold">{topic}</h2>
            <div className="card divide-y divide-line/40">
              {questions.map(([question, answer]) => (
                <details key={question} className="group p-5"><summary className="flex list-none items-center justify-between gap-3 font-semibold">{question}<Icon name="keyboard_arrow_down" className="transition-transform group-open:rotate-180" /></summary><p className="mt-2 text-sm text-muted">{answer}</p></details>
              ))}
            </div>
          </section>
        ))}
        <section className="flex flex-col items-start gap-4 rounded-card bg-tonal p-6 sm:flex-row sm:items-center sm:justify-between"><div><h2 className="text-lg font-bold">A problem with an order?</h2><p className="text-sm text-muted">Open the order and report it there, so the bakery and our team see all the details.</p></div><ButtonLink href="/account/orders/active">My orders</ButtonLink></section>
      </div>
    </Container>
  );
}
