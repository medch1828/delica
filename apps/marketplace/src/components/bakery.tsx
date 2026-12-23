import type { BusinessCard } from '@delica/shared';
import { AvailabilityDot, LevelBadge } from '@delica/ui/status';
import { Avatar, ButtonLink, Photo, Rating } from '@delica/ui';

export const BakeryCard = ({ business }: { business: BusinessCard }) => (
  <article className="card flex h-full flex-col overflow-hidden">
    <Photo src={business.coverUrl} alt="" className="h-44 w-full" />
    <div className="flex flex-1 flex-col gap-3 p-5">
      <div className="flex items-start gap-3">
        <Avatar src={business.avatarUrl} name={business.name} />
        <div className="min-w-0 flex-1"><h3 className="font-bold">{business.name}</h3><p className="text-sm text-muted">{business.area}, {business.wilaya}</p></div>
        <LevelBadge level={business.level} />
      </div>
      <p className="text-sm">{business.specialties.slice(0, 3).join(', ')}</p>
      <Rating value={business.ratingAvg} count={business.ratingCount} />
      <div className="mt-auto flex items-center justify-between gap-3 pt-2"><AvailabilityDot value={business.availability} /><ButtonLink href={`/bakeries/${business.slug}`}>View Profile</ButtonLink></div>
    </div>
  </article>
);
export const BakeryRow = ({ business }: { business: BusinessCard }) => (
  <article className="card p-5">
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
      <div className="flex flex-1 items-start gap-4">
        <Avatar src={business.avatarUrl} name={business.name} className="size-16" />
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="flex flex-wrap items-center gap-2 text-xl font-bold">{business.name}<LevelBadge level={business.level} /></h2>
          <p className="text-sm text-muted">{business.specialties.slice(0, 2).join(' & ')} • {business.area}, {business.wilaya}</p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1"><Rating value={business.ratingAvg} count={business.ratingCount} /><AvailabilityDot value={business.availability} label="Available this week" /></div>
        </div>
      </div>
      <ButtonLink href={`/bakeries/${business.slug}`}>View Profile</ButtonLink>
    </div>
    {business.photos.length > 0 && <div className="mt-4 grid grid-cols-3 gap-3">{business.photos.slice(0, 3).map((photo) => <Photo key={photo} src={photo} alt={`Work by ${business.name}`} className="h-24 w-full rounded-field sm:h-32" />)}</div>}
  </article>
);
