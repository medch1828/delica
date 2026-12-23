import {
  AVAILABILITY, DISPUTE_STATUSES, LEVELS, OFFER_RESPONSES, ORDER_STAGES, PRODUCTION_STATUSES, SAMPLE_STATUSES,
  type Availability, type DisputeStatus, type Level, type OfferResponse, type OrderStage, type ProductionStatus, type SampleStatus,
} from '@delica/shared';
import { cn } from './utils';
import { Badge, type Tone } from './ui';

/** Every status has a colour and a label, so colour is never the only signal. */
const STAGE: Record<OrderStage, Tone> = {
  matching: 'warning', awaiting_bakeries: 'warning', sampling: 'tonal', approval: 'warning', production: 'success', delivery: 'success', completed: 'success', cancelled: 'danger',
};
const OFFER: Record<OfferResponse, Tone> = { pending: 'warning', accepted: 'success', declined: 'danger', expired: 'danger', replaced: 'tonal' };
const PRODUCTION: Record<ProductionStatus, Tone> = { not_started: 'tonal', in_progress: 'warning', completed: 'success', ready_for_delivery: 'success', delivered: 'success' };
const SAMPLE: Record<SampleStatus, Tone> = { awaiting_review: 'warning', approved: 'success', needs_modification: 'tonal', rejected: 'danger' };
const DISPUTE: Record<DisputeStatus, Tone> = { open: 'warning', under_review: 'warning', escalated: 'danger', resolved: 'success' };

export const StageBadge = ({ stage }: { stage: OrderStage }) => <Badge tone={STAGE[stage]}>{ORDER_STAGES[stage]}</Badge>;
export const OfferBadge = ({ response }: { response: OfferResponse }) => <Badge tone={OFFER[response]}>{OFFER_RESPONSES[response]}</Badge>;
export const ProductionBadge = ({ status }: { status: ProductionStatus }) => <Badge tone={PRODUCTION[status]}>{PRODUCTION_STATUSES[status]}</Badge>;
export const SampleBadge = ({ status }: { status: SampleStatus }) => <Badge tone={SAMPLE[status]}>{SAMPLE_STATUSES[status]}</Badge>;
export const DisputeBadge = ({ status }: { status: DisputeStatus }) => <Badge tone={DISPUTE[status]}>{DISPUTE_STATUSES[status]}</Badge>;
export const LevelBadge = ({ level, icon }: { level: Level; icon?: boolean }) => (
  <Badge tone={level === 'emerging' ? 'tonal' : 'warning'} icon={icon ? 'workspace_premium' : undefined} className="border border-line/40">{LEVELS[level]}</Badge>
);
export const AvailabilityDot = ({ value, label }: { value: Availability; label?: string }) => value === 'available'
  ? <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-green"><span className="size-2 rounded-full bg-green" />{label ?? AVAILABILITY.available}</span>
  : <Badge tone={value === 'limited' ? 'warning' : 'danger'} className="py-0.5">{AVAILABILITY[value]}</Badge>;
export const Code = ({ children, className }: { children: string; className?: string }) => <span className={cn('font-mono text-2sm text-muted', className)}>#{children}</span>;
