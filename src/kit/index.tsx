/**
 * @blackpaw/ui/kit: the one page kit every Hakiqa vertical builds its screens from (central engines register row 3,
 * 1 Dec 2026). Lifted from Hakiqa Studio's kit, which Stock already uses, with the better behaviour of the Properties
 * kit folded in (breadcrumb markup, loading that also covers a query not started yet, an empty state, and data that
 * stays on screen when a background refresh fails).
 *
 * The rest of the page set is already central and is not repeated here: forms (Field, Input, Select...), drawers and
 * dialogs (SlideOver, Sheet, FormDialog), tables (DataTable, BulkBar, FilterBar), ErrorState / EmptyState / skeletons.
 *
 * No router and no app data: links go through `renderLink` (the DataTable convention); the craft picture and the
 * page's follow-up card come from the app as props. Colours are tokens only, so every piece works in Light, Warm and Dark.
 */
import { Fragment, useState, type ReactNode } from 'react'
import { ArrowRight, ChevronRight } from 'lucide-react'
import { CountHero, type RenderLink } from '../components/PremiumKit'
import { DataTable, type DataTableProps } from '../components/Guarded'
import { BulkBar, type BulkAction } from '../components/Data'
import { EmptyState, ErrorState } from '../components/Feedback'
import { ListItemSkeleton, Skeleton } from '../components/Skeleton'
import { CountBadge } from '../components/StatusChip'
import { useOwnTitle } from '../lib/barTitle'

export type { RenderLink }

/** The page body: padding, 20 px between blocks, and the app shell's page-enter animation hook (`hq-page-enter`).
 *  `flow`: plain block flow with no gap, for pages whose blocks set their own spacing (mb-*, space-y-*). */
export function Page({ children, flow }: { children: ReactNode; flow?: boolean }) {
  return <div className="bp-kit-page hq-page-enter" data-flow={flow || undefined}>{children}</div>
}

export interface Crumb { label: string; href?: string }

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

/** Where the page sits. Drawn only with two crumbs or more (one crumb repeats the top bar), the last crumb is dropped
 *  when it repeats the title, and the current place is marked for screen readers. Apps hide it on a phone (D12). */
export function Breadcrumbs({ crumbs, title, renderLink }: { crumbs?: Crumb[]; title?: string; renderLink?: RenderLink }) {
  const trail = crumbs && crumbs.length >= 2 ? crumbs.filter((c, i) => !(i === crumbs.length - 1 && title && same(c.label, title))) : []
  if (trail.length === 0) return null
  return (
    <nav aria-label="Breadcrumb" className="bp-kit-crumbs">
      <ol>
        {trail.map((c, i) => {
          const last = i === trail.length - 1
          return (
            <Fragment key={`${c.label}-${i}`}>
              {i > 0 && <li aria-hidden="true"><ChevronRight size={12} /></li>}
              <li>{c.href && !last
                ? (renderLink ? renderLink({ href: c.href, children: c.label }) : <a href={c.href}>{c.label}</a>)
                : <span aria-current={last ? 'page' : undefined}>{c.label}</span>}</li>
            </Fragment>
          )
        })}
      </ol>
    </nav>
  )
}

/** The page's follow-up (its top spotlight), carried inside the header card: one navy card, not two. */
export interface Follow { eyebrow: string; title: string; body: string; action: string; to: string; onAct?: () => void }

export interface PageTitleProps {
  title: string
  /** The status sentence under the title (the look-ahead line). */
  context?: string
  crumbs?: Crumb[]
  /** Small line above the headline: the record or company the page is about. */
  entity?: string
  /** The page's one main action. It sits on navy, so make it the primary. */
  actions?: ReactNode
  /** Anything else: a quiet row under the card, right-aligned. */
  aside?: ReactNode
  /** Craft picture URL for the card (the app picks it by route). */
  craft?: string
  follow?: Follow | null
  renderLink?: RenderLink
}

/** Every page header as the craft card (Studio audit round 2, screen 14, approved 17 Nov 2026). On a list screen the
 *  top bar already names the page, so the card does not repeat it (phone rule D5). */
export function PageTitle({ title, context, crumbs, entity, actions, aside, craft, follow, renderLink }: PageTitleProps) {
  const ownTitle = useOwnTitle(title)
  const go = follow && (
    <>{follow.action}<ArrowRight size={18} aria-hidden="true" /></>
  )
  return (
    <>
      <Breadcrumbs crumbs={crumbs} title={title} renderLink={renderLink} />
      <CountHero title={entity} headline={ownTitle} tick={false} caption={context ?? ''} craft={craft} action={actions} renderLink={renderLink}>
        {follow && (
          <div className="bp-kit-follow" data-tour="page-spotlight">
            <span className="eyebrow" data-keep-ink>{follow.eyebrow}</span>
            <div className="bp-kit-follow-row">
              <div className="min-w-0">
                <p className="title">{follow.title}</p>
                <p className="body">{follow.body}</p>
              </div>
              <span className="go" onClick={follow.onAct}>
                {renderLink ? renderLink({ href: follow.to, className: 'bp-kit-follow-go', children: go }) : <a href={follow.to} className="bp-kit-follow-go">{go}</a>}
              </span>
            </div>
          </div>
        )}
      </CountHero>
      {aside && <div className="bp-kit-aside">{aside}</div>}
    </>
  )
}

/** A list with tick boxes and the navy batch bar: DataTable plus BulkBar in one piece. Only rows still shown count as
 *  picked. `actions` gets the picked rows and a `clear` to call when the batch went through; leave it out where this
 *  person may not act (no tick boxes then). */
export function PickTable<T>({ noun, actions, ...table }: Omit<DataTableProps<T>, 'selected' | 'onSelectedChange'> & {
  noun: string; selectLabel: (row: T) => string; actions?: (picked: T[], clear: () => void) => BulkAction[]
}) {
  const [ticked, setTicked] = useState<Set<string | number>>(new Set())
  const picked = table.rows.filter((r) => ticked.has(table.rowKey(r)))
  const clear = () => setTicked(new Set())
  if (!actions) return <DataTable {...table} />
  return (
    <>
      <BulkBar tone="navy" count={picked.length} noun={noun} onClear={clear} actions={actions(picked, clear)} />
      <DataTable {...table} selected={ticked} onSelectedChange={setTicked} />
    </>
  )
}

/** The slice of a react-query result Loaded reads (no dependency on react-query itself). */
export interface LoadedQuery<T> { data?: T; isLoading: boolean; isError: boolean; isFetching?: boolean; error?: unknown; refetch: () => unknown }

const bar = (h: number, w: string | number = '100%', r?: number) => <div style={{ height: h, width: w, borderRadius: r, overflow: r ? 'hidden' : undefined }}><Skeleton className="h-full w-full" /></div>

function LoadingShape({ skeleton }: { skeleton: 'list' | 'table' | 'cards' | 'detail' }) {
  if (skeleton === 'list') return <div className="bp-kit-load" aria-busy="true" aria-label="Loading">{[1, 2, 3].map((n) => <ListItemSkeleton key={n} />)}</div>
  if (skeleton === 'cards') return <div className="bp-kit-load-cards" aria-busy="true" aria-label="Loading">{[1, 2, 3, 4].map((n) => <Fragment key={n}>{bar(112, '100%', 16)}</Fragment>)}</div>
  if (skeleton === 'detail') return <div className="bp-kit-load-stack" data-detail aria-busy="true" aria-label="Loading">{bar(32, 256)}{bar(160, '100%', 16)}{bar(224, '100%', 16)}</div>
  return <div className="bp-kit-load bp-kit-load-stack" aria-busy="true" aria-label="Loading">{bar(20, 160)}{[1, 2, 3, 4, 5, 6].map((n) => <Fragment key={n}>{bar(40)}</Fragment>)}</div>
}

/**
 * Loading, error and empty states around one query's content.
 * - A query that has not started yet (waiting on something it depends on) counts as loading, never as empty.
 * - A failed first load stands in for the content with a retry; `errorView` lets an app show its own error panel.
 * - Data already on screen stays when a background refresh fails, with the error above it, so a flaky connection
 *   never blanks a list someone is working from.
 * - `isEmpty` + `empty` show a plain empty card instead of an empty list.
 * - `block`: the content sits in one block box (a single child of the parent's flex/grid gap), not spread into it.
 */
export function Loaded<T>({ query, what, children, isEmpty, empty, skeleton = 'list', errorView, block }: {
  query: LoadedQuery<T>
  what: string
  children: (data: T) => ReactNode
  isEmpty?: (data: T) => boolean
  empty?: { title: string; description?: string; action?: { label: string; onClick: () => void } }
  skeleton?: 'list' | 'table' | 'cards' | 'detail'
  errorView?: (error: unknown, retry: () => void, stale: boolean) => ReactNode
  block?: boolean
}) {
  const retry = () => void query.refetch()
  if (query.isLoading || (query.data === undefined && !query.isError)) return <LoadingShape skeleton={skeleton} />
  if (query.data === undefined) {
    return <>{errorView ? errorView(query.error, retry, false) : <ErrorState title={`We couldn't load ${what}`} description="Nothing was lost. Try again in a moment." onRetry={retry} />}</>
  }
  const data = query.data
  if (empty && isEmpty?.(data)) return <EmptyState size="card" title={empty.title} description={empty.description} action={empty.action} />
  return (
    <div className="bp-kit-loaded" data-block={block || undefined} aria-busy={query.isFetching || undefined}>
      {query.isError && (errorView ? errorView(query.error, retry, true)
        : <ErrorState size="inline" title={`We couldn't refresh ${what}`} description="What is shown below is the last that loaded." onRetry={retry} />)}
      {children(data)}
    </div>
  )
}

/** A section heading with its count and one action, then the content. */
export function Section({ title, count, action, children }: { title: string; count?: number; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="bp-kit-section" aria-label={title}>
      <div className="head">
        <h2>{title}{count != null && <CountBadge n={count} />}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}
