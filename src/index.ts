// Layout shell
export {
  AppShell, useAppShell,
  SidebarHeader, SidebarNav, SidebarFooter,
  TopBar,
} from './components/AppShell'

// Olympus sky: seeded stars and constellations (night.py stars(), byte-identical)
export { stars } from './lib/stars'
export type { StarsOptions } from './lib/stars'

// Olympus component kit (Wave 0b, 12 Nov 2026): docs/OLYMPUS_KIT.md, tokens/olympus-kit.css
export {
  Mast, Hero, Card, CardTitle, Row, Pills, FilterPills, Chip, OlAvatar, HermesMark, NeedsYou, Ring, Bar, Callout, AppTile,
} from './components/Olympus'
export type {
  Kpi, MastProps, HeroProps, HeroFigure, CardProps, RowProps, PillItem, PillsProps, FilterPillsProps, OlChipTone,
  OlAvatarProps, HermesMarkProps, NeedsYouProps, RingProps, BarProps, CalloutProps, AppTileProps,
} from './components/Olympus'

// Command palette
export { CommandPalette, useCommandPalette } from './components/CommandPalette'
export type { CommandItem } from './components/CommandPalette'

// Data display
export { Skeleton, MetricCardSkeleton, TableRowSkeleton, ListItemSkeleton } from './components/Skeleton'
export { MetricCard } from './components/MetricCard'
/** @deprecated 10 Oct 2026: icon-only and 28 px. Use <Segmented>. Removed after callers move. */
export { ViewToggle } from './components/ViewToggle'
export type { ViewMode } from './components/ViewToggle'
export { StatusChip, STATUS_TONE_MAP, CountBadge, FlagPill, UrgencyPill, WhoPill, TagPill } from './components/StatusChip'
export type { ChipTone, StatusChipProps, UrgencyLevel } from './components/StatusChip'
export { ToastProvider, useToast } from './components/Toast'
export type { ToastIntent, ToastOptions, ToastSupportEscalation, ToastAction } from './components/Toast'
export { Select, MultiSelect } from './components/Select'
export type { SelectOption, SelectProps, MultiSelectProps } from './components/Select'
export { KpiStat, fmtKM } from './components/KpiStat'
export type { KpiStatProps, KpiSize, KpiHeroColor, FmtKmOptions } from './components/KpiStat'

// Components §17 (proposed 10 Oct 2026, round 2): docs/HAKIQA_COMPONENTS.md, styles tokens/components.v17.css
export { Field, Input, Textarea, CharCount, MoneyInput, parseMoney, QuantityInput, NumberInput, ExampleTag, SplitPercentInput, Checkbox, RadioGroup, Switch, Segmented } from './components/Form'
export type { FieldProps, InputProps, TextareaProps, MoneyInputProps, NumberInputProps, CheckboxProps, ChoiceOption } from './components/Form'
export { DatePicker, DateRangePicker, formatRange, parseTypedDate, presetRange, timeSlots, toISO, fromISO } from './components/DatePicker'
export type { DatePickerProps, DateRangePickerProps, PresetKey, ISODate } from './components/DatePicker'
export { Sheet, FormDialog, SlideOver, RecordPager, Menu, useIsPhone, usePopover } from './components/Overlay'
export type { SheetProps, FormDialogProps, SlideOverProps, SlideOverPager, RecordPagerProps, MenuProps, MenuItem, MenuGroup } from './components/Overlay'
export { Activity, ContactActions } from './components/Activity'
export type { ActivityEntry, ActivityKind, ActivityProps } from './components/Activity'
export { Banner, EmptyState, ErrorState, InlineError, ErrorSummary, Tooltip, HakiTip, HAKI_STATE } from './components/Feedback'
export type { BannerProps, BannerTone, EmptyStateProps, ErrorStateProps, HakiTipProps, HakiState } from './components/Feedback'
export { AppErrorBoundary, OfflineBanner } from './components/Stability'
export type { AppErrorBoundaryProps, OfflineBannerProps } from './components/Stability'
export { TableFoot, BulkBar, SortHeader, SelectCell, ColumnFilter, QuickViews, FilterChips, FilterBar, Comparison, SplitBar, CHART_SERIES, Steps, ProgressBar, Avatar, AvatarGroup, PersonRow, Plate, AVATAR_PAIRS, initials, Ledger, TermBar } from './components/Data'
export type { BulkAction, SortDir, ColumnFilterOption, QuickView, ActiveFilter, FilterButton, Step, StepState, AvatarSize, LedgerProps, LedgerColumn, LedgerView, LedgerPhoneRow, LedgerGroupBy } from './components/Data'
export { Board, MoveToSheet, LaneBoard, laneFor } from './components/Board'
export type { BoardProps, BoardStage, BoardCard, Lane, LaneCard, LaneTone } from './components/Board'
export { SettingsCard, SettingsGroup, SettingRow, StatePill, NumberedPills, SaveBar, useSettingsDraft, TextSizeRow, TextSizeControl } from './components/Settings'
export type { StateTone, SettingToggle } from './components/Settings'
export { ResourceDay, Agenda, MonthCell } from './components/Calendar'
export type { Booking, BookingTone, Resource, ResourceDayProps } from './components/Calendar'
export { Schedule, useScheduleView } from './components/Schedule'
export type { ScheduleView, ScheduleItem, ScheduleType, ScheduleProps } from './components/Schedule'
export { FileUpload, resizeImage } from './components/FileUpload'
export type { FileUploadProps, UploadItem, UploadState } from './components/FileUpload'
export { SignaturePad } from './components/SignaturePad'
export type { SignaturePadProps, SignatureValue } from './components/SignaturePad'
export { DangerZone, HoldToConfirm, TypeToConfirmDialog } from './components/Danger'
// M-Pesa (v1.57.0, engines register row 7): the one pay dialog, gateway-neutral (bp_mpesa_base contract)
export { PayWithMpesa, normaliseKenyanPhone } from './components/PayWithMpesa'
export type { PayWithMpesaProps, MpesaPayment, MpesaPayTo } from './components/PayWithMpesa'

// Badges
export { BadgeMedal } from './components/BadgeMedal'
export type { BadgeMedalProps, MedalSize } from './components/BadgeMedal'
export { BadgeProgressCard } from './components/BadgeProgressCard'
export type { BadgeProgressCardProps, RingProgressCardProps, TrendProgressCardProps, ProgressCardVariant } from './components/BadgeProgressCard'
export { CompletionBadge, CompletionList } from './components/CompletionBadge'
export type { CompletionBadgeProps, CompletionListProps } from './components/CompletionBadge'
// Gym track (HAKIQA_GYM_STANDARDS.md, 10 Oct 2026)
export { BadgeMedal3D } from './components/BadgeMedal3D'
export type { BadgeMedal3DProps } from './components/BadgeMedal3D'
export { StreakProgress } from './components/StreakProgress'
export type { StreakProgressProps, LadderRung } from './components/StreakProgress'
export { TIER_ORDER, TIER_META, CATEGORY_LABEL, progressFraction, nextTier } from './badges/tokens'
export type { BadgeTier, BadgeCategory, TierMeta } from './badges/tokens'

// Utilities
export { ActionBar } from './components/Page'
export type { ActionBarAction } from './components/Page'
export { BarTitleProvider, useBarTitle, useOwnTitle, sameWords } from './lib/barTitle'
export { cn } from './lib/utils'
export { installErrorReporting, reportError, createReportLimiter, scrub as scrubErrorText } from './lib/errorReporting'
export type { ErrorReportingOptions, ErrorReport } from './lib/errorReporting'
export { BLACKPAW_SUPPORT_PHONE, buildWhatsAppUrl, whatsAppLink } from './lib/whatsapp'
export { formatMoney, moneyParts, formatDate, formatDateTime, formatPeriod, normaliseCurrency, isDateOnly } from './lib/format'
export { applyTextSize, setTextSize, getTextSize, getSavedTextSize, textSizeFromPhone, TEXT_SIZES, TEXT_SIZE_KEY, TEXT_SIZE_BOOT_SCRIPT } from './lib/textSize'
export type { TextSize } from './lib/textSize'
export type { MoneyOptions, MoneyParts } from './lib/format'
// Print/PDF documents (v1.29.0): one house layout for Receipt, Invoice, Quote, Delivery Note, Statement, GRN
export { printDocument, renderDocument, renderZReport, receiptItems, leader, barcodeSvg, documentStamp, fitRollPaper, buildDocumentHtml, documentTable, escapeDoc, darkenHex, readableAccent } from './lib/printDocument'
export type { DocumentSpec, DocumentKind, DocumentBranding, DocumentParty, DocumentField, DocumentColumn, DocumentLine, DocumentSignature, DocumentStatusTone, DocumentPaper, ReceiptItem, ZReportSpec } from './lib/printDocument'
// exportSheet itself loads on click: await import('@blackpaw/ui/export-sheet'). Types only here, so the index stays light.
export type { SheetSpec, SheetColumn, SheetTab, SheetColumnKind } from './lib/exportSheet'

// Premium set (2026-10-08): page structure + ledgers + sealed surfaces
export { PageHeader, MetricLedger, MetricProportion, SealedCard, Dock, DockSection, Facts } from './components/Premium'
export type { PageHeaderProps, MetricItem, MetricNoteTone, ProportionSegment, ProportionTone, FactItem } from './components/Premium'

// Guarded set (2026-10-09): the rules live in the props
export { Button, ButtonLink, IconButton, ConfirmDialog, PageTitle, DecisionPanel, StatGroup, DataTable, Money, RecordId } from './components/Guarded'
export { Journey, RecordPanel, RecordGroup, RecordRow, RecordHead, Quote, NoteCard, WhenCard, Timeline } from './components/Record'
export type { JourneyStep, RecordSection, RecordPanelProps, ActorKind, WhenItem, TimelineEntry } from './components/Record'
// Round 3 helpers (v1.46.0, 26 Nov 2026): readable times, day-grouped histories, paged lists, term bars, carousel de-dupe
export { formatDayTime, dayWords, dayHeading, groupByDay, ledgerPage, ledgerGroups, amountBand, amountBandOrder, termProgress, notShownBelow } from './lib/patterns'
export type { DayBucket, LedgerQuery, LedgerPage, LedgerGroup, SortDirection } from './lib/patterns'
export type { ButtonProps, ButtonLinkProps, ButtonVariant, ButtonSize, IconButtonProps, ConfirmDialogProps, PageTitleProps, DecisionPanelProps, PanelAction, StatGroupProps, StatItem, StatTone, DataTableProps, Column, ColumnKind } from './components/Guarded'

// Home snapshot (2026-10-09, standards §5a)
export { SnapshotCarousel } from './components/SnapshotCarousel'
export type { SnapshotCarouselProps, SnapshotPage, SnapshotCard, SnapshotChart, SnapshotTone } from './components/SnapshotCarousel'

// Premium patterns (v1.25.0, 3 Nov 2026; v1.25.1 text hierarchy; v1.25.2 SelectableRow; v1.25.3 HubCard; v1.25.4 FilterFold): the phone look for every vertical. docs/PREMIUM_PATTERNS.md, tokens/premium-kit.css
export {
  useCountUp, useArrivals, MoneyFigure, StatStrip, MoneyHero, CountHero, DoneCard, DoneNote, DangerAction, InitialsTile,
  NeedsYouCard, DayGroup, RowGroup, CardSection, CodeChip, ReceiptRow, TapRow, PersonCard, TintChip, CheckBurst, FigureRow,
  DayCloseCard, ReceiptCard, CaredEmpty, SettingsList, SettingsItem, SwitchRow, TimeRow, greetingFor, Greeting, ProfileHero, SelectableRow, HubCard, HeroColumns, FilterFold,
} from './components/PremiumKit'
export type { RenderLink, StatStripItem, HeroComparison, SlipLine, NeedsYouAlso, HubChip } from './components/PremiumKit'

// Spotlight (v1.32.0, 17 Nov 2026): coloured craft cards for what needs you, one per waiting thing. tokens/spotlight.css
export { SpotlightCard, SpotlightCarousel, byUrgency } from './components/Spotlight'
export type { SpotlightTone, SpotlightCardProps, SpotlightItem } from './components/Spotlight'

// Report kit (v1.37.0, 17 Nov 2026 audit rows 04/05/15): docs/REPORT_KIT.md, tokens/report-kit.css
export {
  ReportRangePicker, reportRange, reportPresetDates, compareDates, comparisonOf, compareWords, percentChange, rangeDays, rangeText, daysOf,
  rangeFromSearch, rangeToSearch, REPORT_PRESET_LABEL, COMPARE_LABEL,
  GhostColumns, ShareBars, HeatGrid, Sparkline, ReportKpi, ReportKpis, HakiBrief, FlowBars, RankBars, ReportCard,
} from './components/ReportKit'
export type { ReportRange, ReportPreset, CompareMode, ReportRangePickerProps, GhostPoint, ShareRow, KpiDelta } from './components/ReportKit'
