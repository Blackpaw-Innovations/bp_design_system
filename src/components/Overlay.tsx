import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { ChevronDown, ChevronLeft, ChevronRight, X } from 'lucide-react'
import { cn, type IconComponent } from '../lib/utils'
import { Button } from './Guarded'

/**
 * Overlays (standards §17.6, §17.7, W1, W5).
 *   useIsPhone        phones only: below 600 px wide, or a short touch screen (a phone on its side). Tablets (600+) keep
 *                     popovers and side panels; a 7" tablet used to get phone sheets (Hakiqa UAT, 23 Nov 2026)
 *   Sheet             bottom sheet with grip, title, close; full height when it holds a search
 *   usePopover        fixed-position list directly under its field; short of room it scrolls the field up first,
 *                     and flips above only when nothing can scroll
 *   FormDialog        sm 400 / md 560; footer fixed; Enter submits; dirty close asks first. Phone: the bottom sheet
 *   SlideOver         right side, 480 / 720; record id, facts, header menu, pinned footer, dirty guard, optional pager.
 *                     Phone: the bottom sheet with a one-line header; pager, facts and quick actions lead the body
 *   RecordPager       the same Previous · "2 of 3" · Next on a full record page (keys and swipe on the page)
 *   Menu              Actions menu: verbs grouped, destructive last in red. Never a Select of actions.
 */

export function useIsPhone() {
  const q = '(max-width: 599px), (max-height: 479px) and (pointer: coarse)'
  const [phone, setPhone] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches)
  useEffect(() => {
    const m = window.matchMedia(q)
    const on = () => setPhone(m.matches)
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [])
  return phone
}

/** Open layers, newest last: Escape closes only the top one (a Select's sheet before the SlideOver it sits in). */
const escapeStack: symbol[] = []

export function useEscape(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return
    const id = Symbol('layer')
    escapeStack.push(id)
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && escapeStack[escapeStack.length - 1] === id) onClose() }
    window.addEventListener('keydown', k)
    return () => { window.removeEventListener('keydown', k); escapeStack.splice(escapeStack.indexOf(id), 1) }
  }, [open, onClose])
}

/** Returns focus to whatever opened the layer (§14). */
export function useReturnFocus(open: boolean) {
  const prev = useRef<HTMLElement | null>(null)
  useEffect(() => {
    if (open) prev.current = document.activeElement as HTMLElement
    else prev.current?.focus?.()
  }, [open])
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/** Keeps keyboard focus inside an open dialog layer (§14, WCAG 2.4.3): on open, focus moves to the layer's heading so
 * screen readers announce it and keyboard users start inside; Tab and Shift+Tab wrap within the layer. Focus that has
 * moved to a layer opened from inside (a Select's popover, a ConfirmDialog, both portalled to <body>) is left alone. */
export function useFocusTrap(ref: RefObject<HTMLElement | null>, open: boolean) {
  useEffect(() => {
    const layer = ref.current
    if (!open || !layer) return
    const start = layer.querySelector<HTMLElement>('[data-autofocus]') ?? layer
    // After the opening transition starts, so the browser does not scroll the off-screen panel into view.
    const timer = window.setTimeout(() => { if (!layer.contains(document.activeElement)) start.focus({ preventScroll: true }) }, 0)
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || !layer.contains(document.activeElement)) return
      const items = Array.from(layer.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.offsetParent !== null || el === document.activeElement)
      if (!items.length) { e.preventDefault(); return }
      const first = items[0], last = items[items.length - 1]
      const active = document.activeElement as HTMLElement
      // Focus on something that is not a tab stop (the layer, its heading, a listbox) moves to the first or last stop.
      if (e.shiftKey && (active === first || !items.includes(active))) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && (active === last || !items.includes(active))) { e.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', onKey)
    return () => { window.clearTimeout(timer); document.removeEventListener('keydown', onKey) }
  }, [ref, open])
}

/** v1.23: while a sheet or panel is open the page behind it does not scroll (it moved under the thumb on phones). */
export function useScrollLock(open: boolean) {
  useEffect(() => {
    if (!open) return
    const root = document.documentElement
    const before = root.style.overflow
    root.style.overflow = 'hidden'
    return () => { root.style.overflow = before }
  }, [open])
}

export interface SheetProps {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
  /** Opens at full height (use when the sheet holds a search, so the keyboard never hides rows). */
  full?: boolean
  footer?: ReactNode
}

export function Sheet({ open, title, onClose, children, full, footer }: SheetProps) {
  useEscape(open, onClose)
  useReturnFocus(open)
  const sheet = useRef<HTMLElement>(null)
  useFocusTrap(sheet, open)
  useScrollLock(open)
  if (!open) return null
  return createPortal(
    <>
      <div className="bp-scrim" onClick={onClose} aria-hidden="true" />
      <section ref={sheet} tabIndex={-1} className="bp-sheet" data-full={full || undefined} role="dialog" aria-modal="true" aria-label={title}>
        <div className="bp-sheet-grip" aria-hidden="true" />
        <div className="bp-sheet-head"><span data-autofocus tabIndex={-1} style={{ flex: 1, outline: 'none' }}>{title}</span><button type="button" className="bp-icon-btn" aria-label="Close" onClick={onClose}><X size={20} /></button></div>
        <div style={{ flex: 1, overflow: 'auto' }}>{children}</div>
        {footer && <div style={{ padding: '12px 16px 16px' }}>{footer}</div>}
      </section>
    </>,
    document.body,
  )
}

/** The nearest ancestors that can still scroll down, innermost first (a SlideOver body, then the page). */
function scrollers(el: HTMLElement) {
  const out: HTMLElement[] = []
  for (let p = el.parentElement; p; p = p.parentElement) {
    const oy = getComputedStyle(p).overflowY
    if ((oy === 'auto' || oy === 'scroll') && p.scrollHeight > p.clientHeight) out.push(p)
  }
  const page = document.scrollingElement as HTMLElement | null
  if (page && !out.includes(page)) out.push(page)
  return out
}

export function usePopover(anchor: RefObject<HTMLElement | null>, open: boolean, opts: { width?: number | 'anchor'; maxHeight?: number; align?: 'start' | 'end' } = {}) {
  const [style, setStyle] = useState<CSSProperties>({})
  const place = useCallback((opening = false) => {
    const el = anchor.current
    if (!el) return
    const gap = 6
    const want = opts.maxHeight ?? 340
    let r = el.getBoundingClientRect()
    // The visible height: on a phone the on-screen keyboard shrinks it, and the list must stay above the keyboard.
    const vv = window.visualViewport
    const viewH = vv ? vv.height + vv.offsetTop : window.innerHeight
    // Opening near the bottom: scroll the field up so the list fits under it, instead of jumping above (tablets, long forms).
    if (opening && viewH - r.bottom - gap < want) {
      let need = want - (viewH - r.bottom - gap)
      for (const box of scrollers(el)) {
        if (need <= 0) break
        const room = box.scrollHeight - box.clientHeight - box.scrollTop
        const by = Math.min(need, room, Math.max(0, r.top - 72)) // never push the field under a sticky header
        if (by > 0) { box.scrollTop += by; need -= by; r = el.getBoundingClientRect() }
      }
    }
    const below = viewH - r.bottom - gap
    const above = r.top - gap
    const up = below < 160 && above > below // last resort: nothing left to scroll
    // Never wider than the screen less a 16 px gutter on each side (a 340 px calendar on a 360 px phone).
    const width = Math.min(opts.width === 'anchor' || opts.width == null ? r.width : opts.width, window.innerWidth - 32)
    const left = opts.align === 'end' ? Math.max(8, r.right - width) : Math.max(16, Math.min(r.left, window.innerWidth - width - 16))
    setStyle({ position: 'fixed', left, width, maxHeight: Math.max(160, Math.min(want, up ? above : below)), ...(up ? { bottom: window.innerHeight - r.top + gap } : { top: r.bottom + gap }) })
  }, [anchor, opts.width, opts.maxHeight, opts.align])
  useLayoutEffect(() => {
    if (!open) return
    place(true)
    const follow = () => place()
    window.addEventListener('resize', follow)
    window.addEventListener('scroll', follow, true)
    window.visualViewport?.addEventListener('resize', follow)
    return () => { window.removeEventListener('resize', follow); window.removeEventListener('scroll', follow, true); window.visualViewport?.removeEventListener('resize', follow) }
  }, [open, place])
  return style
}

export function useOutside(refs: RefObject<HTMLElement | null>[], open: boolean, onOutside: () => void) {
  useEffect(() => {
    if (!open) return
    const h = (e: PointerEvent) => { if (!refs.some((r) => r.current?.contains(e.target as Node))) onOutside() }
    document.addEventListener('pointerdown', h)
    return () => document.removeEventListener('pointerdown', h)
  }, [open, onOutside, refs])
}

/* ── FormDialog ────────────────────────────────────────────── */
export interface FormDialogProps {
  open: boolean
  /** The task, sentence case: "Record payment". */
  title: string
  /** One line under the title: the record it acts on. */
  context?: string
  size?: 'sm' | 'md'
  /** Primary label, verb first: "Record payment". */
  submitLabel: string
  onSubmit: () => void | Promise<void>
  onClose: () => void
  /** When true, closing asks "Discard changes?" first, and the backdrop never closes it. */
  dirty?: boolean
  busy?: boolean
  children: ReactNode
}

export function FormDialog({ open, title, context, size = 'md', submitLabel, onSubmit, onClose, dirty, busy, children }: FormDialogProps) {
  const id = useId()
  const [asking, setAsking] = useState(false)
  const tryClose = useCallback(() => (dirty ? setAsking(true) : onClose()), [dirty, onClose])
  useEscape(open && !asking, tryClose)
  useReturnFocus(open)
  if (!open) return null
  return createPortal(
    <div className="bp-confirm-layer" onMouseDown={(e) => { if (e.target === e.currentTarget && !dirty) onClose() }}>
      <form className="bp-dialog" data-size={size} role="dialog" aria-modal="true" aria-labelledby={id} onSubmit={(e) => { e.preventDefault(); void onSubmit() }}>
        {/* v1.44: on a phone the dialog is the bottom sheet, with the same grip (CSS shows it only there). */}
        <div className="bp-sheet-grip bp-dialog-grip" aria-hidden="true" />
        <div className="bp-dialog-head"><h2 id={id} style={{ flex: 1, margin: 0, font: 'inherit' }}>{title}</h2><button type="button" className="bp-icon-btn" aria-label="Close" onClick={tryClose}><X size={20} /></button></div>
        <div className="bp-dialog-body">{context && <p className="bp-help" style={{ margin: 0, fontSize: '0.9375rem' }}>{context}</p>}{children}</div>
        <div className="bp-dialog-foot">
          {asking ? (
            <>
              <span style={{ flex: 1, fontWeight: 700 }}>Discard your changes?</span>
              <Button variant="quiet" onClick={() => setAsking(false)}>Keep editing</Button>
              <Button variant="destructive" onClick={() => { setAsking(false); onClose() }}>Discard</Button>
            </>
          ) : (
            <>
              <Button variant="quiet" onClick={tryClose}>Cancel</Button>
              <Button variant="primary" type="submit" loading={busy}>{submitLabel}</Button>
            </>
          )}
        </div>
      </form>
    </div>,
    document.body,
  )
}

/* ── SlideOver v2 ──────────────────────────────────────────── */
export interface SlideOverProps {
  open: boolean
  title: ReactNode
  /** "Work order WO-2291 · opened 8 Oct 2026". 15 px muted, above the title. */
  recordId?: ReactNode
  /** One line under the title: the StatusChip and up to 3 key facts. The status appears only here. */
  facts?: ReactNode
  /** Contact or record shortcuts (WhatsApp, Call, Job card) under the facts. */
  quickActions?: ReactNode
  /** The ⋯ menu: secondary actions, Delete last. */
  menu?: MenuGroup[]
  onClose: () => void
  children: ReactNode
  /** Pinned: the one next step for this stage first, Cancel as text, "Open full page" on the right. */
  footer?: ReactNode
  /** 480 default; 720 when the panel holds a table or line items; 960 for all-day records with a side activity column. */
  /** 480 / 560 / 720 / 960. A legacy CSS width ("440px") snaps up to the next allowed width. */
  width?: 480 | 560 | 720 | 960 | string
  /** @deprecated Use recordId. */
  subtitle?: ReactNode
  dirty?: boolean
  /** Shows a back arrow instead of replacing the panel when a related record opened inside it. */
  onBack?: () => void
  /** v1.26: Previous · "2 of 3" · Next through the list the panel was opened from, in the order shown. */
  pager?: SlideOverPager
}

export interface SlideOverPager {
  /** 0-based position of the open record in the list as shown. */
  index: number
  total: number
  onPrev: () => void
  onNext: () => void
  /** What one record is called, lower case: "order" reads "Previous order". Default "record". */
  label?: string
}

/** Arrow keys belong to these while they have focus; the pager only takes them elsewhere in the panel. */
const OWNS_ARROWS = 'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="slider"], [role="spinbutton"], [role="listbox"], [role="option"], [role="tab"], [role="radio"], [role="menuitem"], [role="grid"] *'

function PagerRow({ pager, move }: { pager: SlideOverPager; move: (step: -1 | 1) => void }) {
  const label = pager.label ?? 'record'
  return (
    <nav className="bp-pager" aria-label="Move through the list">
      <button type="button" className="bp-btn" data-variant="quiet" data-size="md" aria-label={`Previous ${label}`} disabled={pager.index <= 0} onClick={() => move(-1)}><ChevronLeft size={18} aria-hidden="true" />Previous</button>
      <span className="bp-pager-count" aria-live="polite">{pager.index + 1} of {pager.total}</span>
      <button type="button" className="bp-btn" data-variant="quiet" data-size="md" aria-label={`Next ${label}`} disabled={pager.index >= pager.total - 1} onClick={() => move(1)}>Next<ChevronRight size={18} aria-hidden="true" /></button>
    </nav>
  )
}

/** Wires arrow keys and a sideways swipe on `root` to `move`. `skip` says when another layer owns the input. */
function usePagerInput(target: RefObject<HTMLElement | null> | Document | null, on: boolean, move: (step: -1 | 1) => void, skip: () => boolean = () => false) {
  const moveRef = useRef(move)
  moveRef.current = move
  const skipRef = useRef(skip)
  skipRef.current = skip
  useEffect(() => {
    const root = target && 'current' in target ? target.current : target
    if (!on || !root) return
    const stop = root instanceof Document ? root.documentElement : root
    let start: { x: number; y: number } | null = null
    const onKey = (e: Event) => {
      const k = e as KeyboardEvent
      if ((k.key !== 'ArrowLeft' && k.key !== 'ArrowRight') || k.defaultPrevented || k.altKey || k.ctrlKey || k.metaKey || k.shiftKey || skipRef.current()) return
      if ((k.target as Element | null)?.closest?.(OWNS_ARROWS)) return
      k.preventDefault()
      moveRef.current(k.key === 'ArrowLeft' ? -1 : 1)
    }
    const onStart = (e: Event) => {
      const t = (e as TouchEvent).touches, target = e.target as Element | null
      start = t.length === 1 && !skipRef.current() && !target?.closest?.(OWNS_ARROWS) && !scrollsSideways(target, stop) ? { x: t[0].clientX, y: t[0].clientY } : null
    }
    const onEnd = (e: Event) => {
      if (!start) return
      const c = (e as TouchEvent).changedTouches[0]
      const dx = c.clientX - start.x, dy = c.clientY - start.y
      start = null
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) moveRef.current(dx < 0 ? 1 : -1)
    }
    root.addEventListener('keydown', onKey)
    root.addEventListener('touchstart', onStart, { passive: true })
    root.addEventListener('touchend', onEnd)
    return () => { root.removeEventListener('keydown', onKey); root.removeEventListener('touchstart', onStart); root.removeEventListener('touchend', onEnd) }
  }, [target, on])
}

export interface RecordPagerProps {
  /** Same shape as SlideOver's pager. Nothing renders without it or with one record. */
  pager?: SlideOverPager
  className?: string
}

/**
 * v1.27: Previous · "2 of 3" · Next at the top of a full record page opened from a list. Arrow keys and a sideways
 * swipe work anywhere on the page, except in fields and while a sheet, dialog or panel is open on top.
 */
export function RecordPager({ pager, className }: RecordPagerProps) {
  const move = (step: -1 | 1) => {
    if (!pager) return
    if (step < 0 && pager.index > 0) pager.onPrev()
    if (step > 0 && pager.index >= 0 && pager.index < pager.total - 1) pager.onNext()
  }
  const on = !!pager && pager.total > 1
  usePagerInput(typeof document === 'undefined' ? null : document, on, move, () => escapeStack.length > 0 || !!document.querySelector('[aria-modal="true"]'))
  if (!on) return null
  return <div className={className}><PagerRow pager={pager} move={move} /></div>
}

/** A touch that starts in something that scrolls sideways (a wide table) belongs to it, not to the pager. */
function scrollsSideways(from: Element | null, stop: Element) {
  for (let el = from; el && el !== stop; el = el.parentElement) {
    if (el.scrollWidth > el.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(el).overflowX)) return true
  }
  return false
}

export function SlideOver({ open, title, recordId: recordIdProp, subtitle, facts, quickActions, menu, onClose, children, footer, width: widthProp = 480, dirty, onBack, pager }: SlideOverProps) {
  const recordId = recordIdProp ?? subtitle
  const width = typeof widthProp === 'number' ? widthProp : ([480, 560, 720, 960].find((w) => w >= (parseInt(widthProp, 10) || 480)) ?? 960)
  // What runs after "Discard" when the panel is dirty: closing, or moving to the previous/next record.
  const [asking, setAsking] = useState<(() => void) | null>(null)
  const guard = useCallback((go: () => void) => (dirty ? setAsking(() => go) : go()), [dirty])
  const tryClose = useCallback(() => guard(onClose), [guard, onClose])
  useEscape(open && !asking, tryClose)
  useReturnFocus(open)
  const panel = useRef<HTMLElement>(null)
  const body = useRef<HTMLDivElement>(null)
  useFocusTrap(panel, open)
  const titleId = useId()
  useScrollLock(open)
  // v1.44: on a phone the pinned header is one line (grip, title, menu, close); the pager, facts and quick actions lead
  // the scrolling body instead (a 240 px header took 28 % of a 844 px screen, sweep 25 Nov). Tablets and desktops unchanged.
  const phone = useIsPhone()
  const hasPrev = !!pager && pager.index > 0
  const hasNext = !!pager && pager.index >= 0 && pager.index < pager.total - 1
  const move = (step: -1 | 1) => {
    if (!pager) return
    if (step < 0 && hasPrev) guard(pager.onPrev)
    if (step > 0 && hasNext) guard(pager.onNext)
  }
  // Native listeners on the panel: React events bubble out of portals (a Select's sheet); these see only its own DOM.
  usePagerInput(panel, open && !!pager, move)
  // The next record starts at its top, not where the last one was scrolled to. At either end the pressed button
  // turns disabled and the browser drops focus to <body>; put it back on the heading so the arrow keys keep working.
  useEffect(() => {
    body.current?.scrollTo?.({ top: 0 })
    const el = panel.current
    const active = document.activeElement as HTMLButtonElement | null
    if (open && el && (!el.contains(active) || active?.disabled)) el.querySelector<HTMLElement>('[data-autofocus]')?.focus({ preventScroll: true })
  }, [pager?.index]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <div className={`overlay${open ? ' open' : ''}`} onClick={() => { if (!dirty) onClose() }} aria-hidden={!open} {...(!open ? { inert: true } : {})} />
      <aside ref={panel} tabIndex={-1} aria-labelledby={titleId} className={`slide-over${open ? ' open' : ''}`} style={{ width, maxWidth: '100vw' }} role="dialog" aria-modal={open || undefined} aria-hidden={!open} {...(!open ? { inert: true } : {})}>
        <div className="dh" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 10 }}>
          {!phone && pager && pager.total > 1 && <PagerRow pager={pager} move={move} />}
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 6 }}>
            {onBack && <button type="button" className="bp-icon-btn" aria-label="Back" onClick={onBack}>←</button>}
            <div style={{ flex: 1, minWidth: 0 }}>
              <h2 id={titleId} data-autofocus tabIndex={-1} className="t-h2" style={{ margin: 0, outline: 'none' }}>{title}</h2>
              {/* v1.23: the record id sits under the title, small, so the title leads (on a phone it was a grey sentence above a wrapped title). */}
              {recordId && <p className="bp-panel-id" style={{ margin: 0 }}>{recordId}</p>}
            </div>
            {menu && <Menu label="More actions" groups={menu} align="end" trigger="icon" />}
            <button type="button" onClick={tryClose} aria-label="Close" className="dh-close"><X size={18} /></button>
          </div>
          {!phone && facts && <div className="bp-panel-facts">{facts}</div>}
          {!phone && quickActions && <div style={{ display: 'flex', gap: 8 }}>{quickActions}</div>}
        </div>
        <div ref={body} className="db">
          {phone && (pager?.total ?? 0) > 1 && <PagerRow pager={pager!} move={move} />}
          {phone && facts && <div className="bp-panel-facts">{facts}</div>}
          {phone && quickActions && <div className="bp-panel-quick">{quickActions}</div>}
          {children}
        </div>
        {(footer || asking) && (
          <div className="df bp-panel-foot">
            {asking ? (
              <>
                <span style={{ flex: 1, fontWeight: 700 }}>Discard your changes?</span>
                <Button variant="quiet" onClick={() => setAsking(null)}>Keep editing</Button>
                <Button variant="destructive" onClick={() => { const go = asking; setAsking(null); go() }}>Discard</Button>
              </>
            ) : footer}
          </div>
        )}
      </aside>
    </>
  )
}

/* ── Menu (Actions) ───────────────────────────────────────── */
export interface MenuItem {
  label: string
  onSelect: () => void
  icon?: IconComponent
  /** Keyboard hint or short note, right-aligned. */
  hint?: string
  /** Red, always the last group. Opens a ConfirmDialog or type-to-confirm from onSelect. */
  danger?: boolean
  disabled?: boolean
}
export type MenuGroup = MenuItem[]

export interface MenuProps {
  /** Button text ("Actions") or, for trigger="icon", the accessible name ("More actions"). */
  label: string
  groups: MenuGroup[]
  trigger?: 'button' | 'icon'
  align?: 'start' | 'end'
}

export function Menu({ label, groups, trigger = 'button', align = 'end' }: MenuProps) {
  const [open, setOpen] = useState(false)
  const btn = useRef<HTMLButtonElement>(null)
  const pop = useRef<HTMLDivElement>(null)
  // v1.47: on a phone too the menu opens next to its button, never as a bottom sheet (Marvin, 28 Nov).
  const style = usePopover(btn, open, { width: 280, align })
  const close = useCallback(() => setOpen(false), [])
  useOutside([btn, pop], open, close)
  useEscape(open, close)
  const dangerLast = [...groups.map((g) => g.filter((i) => !i.danger)).filter((g) => g.length), groups.flat().filter((i) => i.danger)].filter((g) => g.length)
  const items = (
    <>
      {dangerLast.map((g, gi) => (
        <div key={gi} className="bp-menu-group" role="group">
          {g.map((it) => (
            <button key={it.label} type="button" role="menuitem" className="bp-menu-item" data-danger={it.danger || undefined} disabled={it.disabled} onClick={() => { setOpen(false); it.onSelect() }}>
              {it.icon && <it.icon size={18} />}{it.label}{it.hint && <span className="bp-menu-hint">{it.hint}</span>}
            </button>
          ))}
        </div>
      ))}
    </>
  )
  return (
    <>
      {trigger === 'icon'
        ? <button ref={btn} type="button" className="bp-icon-btn" aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>⋯</button>
        : <button ref={btn} type="button" className="bp-btn" data-variant="quiet" data-size="md" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>{label}<ChevronDown size={16} aria-hidden="true" /></button>}
      {open && createPortal(<div ref={pop} className={cn('bp-pop', 'bp-menu')} role="menu" aria-label={label} style={style}>{items}</div>, document.body)}
    </>
  )
}
