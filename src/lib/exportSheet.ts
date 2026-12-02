// One "Export to Excel" for every Hakiqa list (v1.54.0, EXCEL_EXPORT_ENGINE_PROPOSAL_2026-12-01.md, approved 1 Dec).
// No dependencies: an .xlsx is a zip of a few small XML files. Import it lazily so it loads only when someone presses
// Export:  const { exportSheet } = await import('@blackpaw/ui/export-sheet')
//
// One look everywhere: rows 1-4 are the business, the report title, the period and filters, and who generated it when.
// The header row is filled in the tenant colour (the only colour in the file), frozen, with a filter, widths fitted.
// Real cell types: money is a number formatted #,##0.00 with the currency in the header; totals are SUBTOTAL(9, ...) so
// they still add up after filtering in Excel; dates are real dates; ids stay text so leading zeros survive. Every text
// value is written as an inline string, never a formula, so a cell that starts with "=" can't run anything.

/** Same kinds as the DataTable `Column<T>`, so a table's own columns export as they are. */
export type SheetColumnKind = 'text' | 'id' | 'money' | 'number' | 'date' | 'status'

/** Structurally the DataTable `Column<T>` (key, header, kind, value, currency) plus `total`. */
export interface SheetColumn<T> {
  key: string
  header: string
  kind?: SheetColumnKind
  value?: (row: T) => unknown
  currency?: (row: T) => string | undefined
  /** Add a SUBTOTAL row for this column. Default: on for money, off for everything else. */
  total?: boolean
}

export interface SheetTab<T = any> { name: string; columns: SheetColumn<T>[]; rows: T[] }

export interface SheetSpec<T = any> {
  /** The report title, e.g. "Receivables". Also the file name and the first tab's name. */
  title: string
  business?: string
  /** e.g. "1 Nov 2026 to 30 Nov 2026". */
  period?: string
  /** The filters on screen, in words ("Status: Overdue", "Property: Kilimani Heights"). */
  filters?: string[]
  generatedBy?: string
  generatedAt?: Date
  /** Header fill. #rrggbb; default navy. Text on it turns dark when white would be hard to read. */
  accent?: string
  /** One tab: columns + rows. Several tabs: `tabs` (the first wins when both are given). */
  columns?: SheetColumn<T>[]
  rows?: T[]
  tabs?: SheetTab[]
  /** File name without extension. Default: title + date. */
  fileName?: string
}

export const MAX_SHEET_ROWS = 10_000

const XML_BAD = /[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g
const esc = (v: unknown) => String(v ?? '').replace(XML_BAD, '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string))
const col = (i: number): string => (i >= 26 ? col(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26))
const pad2 = (n: number) => String(n).padStart(2, '0')

/** Excel's date number for a value, or null. Date-only strings ("2026-09-04") are local dates, like format.ts. */
function excelDate(v: unknown): number | null {
  if (v == null || v === '') return null
  let d: Date
  const m = typeof v === 'string' ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(v) : null
  if (m) d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  else d = v instanceof Date ? v : new Date(v as string | number)
  if (Number.isNaN(d.getTime())) return null
  const local = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds())
  return (local - Date.UTC(1899, 11, 30)) / 86_400_000
}

const num = (v: unknown): number | null => {
  if (v == null || v === '') return null
  const n = typeof v === 'number' ? v : Number(String(v).replace(/[−–]/g, '-').replace(/[^0-9.\-]/g, ''))
  return Number.isFinite(n) ? n : null
}

/** Header text ink for the fill: dark when white falls under 4.5:1 (same rule as printDocument's readableAccent). */
function headerInk(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return 'FFFFFF'
  const n = parseInt(m[1], 16)
  const lin = (c: number) => { const x = c / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4 }
  const l = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255)
  return 1.05 / (l + 0.05) < 4.5 ? '111827' : 'FFFFFF'
}

// Cell styles (cellXfs index): 0 plain, 1 business, 2 title, 3 muted, 4 header, 5 money, 6 date, 7 id (text),
// 8 total label, 9 total money, 10 total number, 11 number.
const S = { business: 1, title: 2, muted: 3, head: 4, money: 5, date: 6, id: 7, totalLabel: 8, totalMoney: 9, totalNum: 10, number: 11 }

function stylesXml(accent: string): string {
  const fill = (/^#?([0-9a-f]{6})$/i.exec(accent.trim())?.[1] ?? '1E3A7A').toUpperCase()
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="1"><numFmt numFmtId="164" formatCode="d mmm yyyy"/></numFmts>
<fonts count="5"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="14"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><sz val="10"/><color rgb="FF6B7280"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FF${headerInk(accent)}"/><name val="Calibri"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF${fill}"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="2"><border/><border><top style="thin"/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="12">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="4" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
<xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="0" fontId="2" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1"/>
<xf numFmtId="4" fontId="2" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyNumberFormat="1"/>
<xf numFmtId="3" fontId="2" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyNumberFormat="1"/>
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`
}

const HEAD_ROW = 6 // rows 1-4 header block, row 5 blank, row 6 column headers

function sheetXml(spec: SheetSpec, tab: SheetTab): string {
  const all = tab.rows
  const rows = all.slice(0, MAX_SHEET_ROWS)
  const cols = tab.columns
  const text = (ref: string, v: unknown, s = 0) => `<c r="${ref}" t="inlineStr"${s ? ` s="${s}"` : ''}><is><t xml:space="preserve">${esc(v)}</t></is></c>`
  const number = (ref: string, n: number, s: number) => `<c r="${ref}" s="${s}"><v>${n}</v></c>`
  const raw = (row: any, c: SheetColumn<any>) => (c.value ? c.value(row) : row?.[c.key])
  const widths = cols.map((c) => c.header.length + 6)
  const fit = (i: number, v: unknown) => { widths[i] = Math.max(widths[i], Math.min(50, String(v ?? '').length + 2)) }

  const at = spec.generatedAt ?? new Date()
  // Same Kenya-time stamp as printed documents (printDocument's documentStamp, inlined so node scripts import this file alone).
  const stamp = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Nairobi', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(at)
  const scope = [spec.period, ...(spec.filters ?? []), all.length > rows.length ? `First ${MAX_SHEET_ROWS.toLocaleString('en-KE')} of ${all.length.toLocaleString('en-KE')} rows` : ''].filter(Boolean).join(' · ')
  const block = [
    `<row r="1">${text('A1', spec.business || spec.title, S.business)}</row>`,
    `<row r="2">${text('A2', tab.name === spec.title ? spec.title : `${spec.title}: ${tab.name}`, S.title)}</row>`,
    scope ? `<row r="3">${text('A3', scope, S.muted)}</row>` : '',
    `<row r="4">${text('A4', `Generated ${stamp}${spec.generatedBy ? ` by ${spec.generatedBy}` : ''}`, S.muted)}</row>`,
  ]
  const isTotal = (c: SheetColumn<any>) => c.total ?? c.kind === 'money'
  const header = cols.map((c, i) => {
    const cur = c.kind === 'money' ? (rows.length && c.currency?.(rows[0])) || 'KES' : ''
    return text(`${col(i)}${HEAD_ROW}`, cur ? `${c.header} (${cur.toUpperCase().replace(/^KSHS?$/, 'KES')})` : c.header, S.head)
  }).join('')

  const body = rows.map((row, ri) => {
    const r = HEAD_ROW + 1 + ri
    const cells = cols.map((c, i) => {
      const ref = `${col(i)}${r}`, v = raw(row, c)
      if (v == null || v === '') return ''
      if (c.kind === 'money' || c.kind === 'number') {
        const n = num(v)
        if (n !== null) { fit(i, n.toFixed(2) + '   '); return number(ref, n, c.kind === 'money' ? S.money : S.number) }
      }
      if (c.kind === 'date') {
        const d = excelDate(v)
        if (d !== null) { fit(i, '00 Mmm 0000'); return number(ref, d, S.date) }
      }
      fit(i, v)
      return text(ref, v, c.kind === 'id' ? S.id : 0)
    }).join('')
    return `<row r="${r}">${cells}</row>`
  }).join('')

  const last = HEAD_ROW + rows.length
  const totalRow = rows.length && cols.some(isTotal)
    ? `<row r="${last + 1}">${cols.map((c, i) => {
        const ref = `${col(i)}${last + 1}`
        if (isTotal(c)) return `<c r="${ref}" s="${c.kind === 'money' ? S.totalMoney : S.totalNum}"><f>SUBTOTAL(9,${col(i)}${HEAD_ROW + 1}:${col(i)}${last})</f></c>`
        return i === 0 ? text(ref, 'Total', S.totalLabel) : `<c r="${ref}" s="${S.totalLabel}"/>`
      }).join('')}</row>`
    : ''

  const lastCol = col(Math.max(0, cols.length - 1))
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheetViews><sheetView workbookViewId="0"><pane ySplit="${HEAD_ROW}" topLeftCell="A${HEAD_ROW + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>
<sheetData>${block.join('')}<row r="${HEAD_ROW}">${header}</row>${body}${totalRow}</sheetData>
${rows.length ? `<autoFilter ref="A${HEAD_ROW}:${lastCol}${last}"/>` : ''}
</worksheet>`
}

/** Tab names: 31 characters, none of []:*?/\, unique. */
function tabNames(tabs: SheetTab[]): string[] {
  const seen = new Set<string>()
  return tabs.map((t, i) => {
    let n = (t.name || `Sheet ${i + 1}`).replace(/[[\]:*?/\\]/g, ' ').trim().slice(0, 31) || `Sheet ${i + 1}`
    for (let k = 2; seen.has(n.toLowerCase()); k++) n = `${n.slice(0, 28)} ${k}`
    seen.add(n.toLowerCase())
    return n
  })
}

// ---- zip (stored, no compression) ----
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0 } return t })()
const crc32 = (b: Uint8Array) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }

// ponytail: stored zip, no deflate; a 10,000-row sheet is a few MB. Swap in CompressionStream('deflate-raw') if size bites.
function zip(files: [string, string][]): Uint8Array {
  const enc = new TextEncoder()
  const parts: Uint8Array[] = [], central: Uint8Array[] = []
  let offset = 0
  for (const [name, content] of files) {
    const nameB = enc.encode(name), data = enc.encode(content), crc = crc32(data)
    const local = new DataView(new ArrayBuffer(30))
    local.setUint32(0, 0x04034b50, true); local.setUint16(4, 20, true); local.setUint16(6, 0x0800, true)
    local.setUint32(14, crc, true); local.setUint32(18, data.length, true); local.setUint32(22, data.length, true); local.setUint16(26, nameB.length, true)
    const cd = new DataView(new ArrayBuffer(46))
    cd.setUint32(0, 0x02014b50, true); cd.setUint16(4, 20, true); cd.setUint16(6, 20, true); cd.setUint16(8, 0x0800, true)
    cd.setUint32(16, crc, true); cd.setUint32(20, data.length, true); cd.setUint32(24, data.length, true); cd.setUint16(28, nameB.length, true); cd.setUint32(42, offset, true)
    parts.push(new Uint8Array(local.buffer), nameB, data)
    central.push(new Uint8Array(cd.buffer), nameB)
    offset += 30 + nameB.length + data.length
  }
  const cdSize = central.reduce((a, b) => a + b.length, 0)
  const end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true)
  end.setUint32(12, cdSize, true); end.setUint32(16, offset, true)
  const all = [...parts, ...central, new Uint8Array(end.buffer)]
  const out = new Uint8Array(all.reduce((a, b) => a + b.length, 0))
  let p = 0
  for (const a of all) { out.set(a, p); p += a.length }
  return out
}

/** The .xlsx file's bytes. Pure: no DOM, so tests and servers can call it. */
export function buildSheet(spec: SheetSpec): Uint8Array {
  const tabs: SheetTab[] = spec.columns ? [{ name: spec.title, columns: spec.columns, rows: spec.rows ?? [] }] : spec.tabs ?? []
  if (!tabs.length) throw new Error('exportSheet: give columns and rows, or tabs')
  const names = tabNames(tabs)
  const wb = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${names.map((n, i) => `<sheet name="${esc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>
<definedNames>${tabs.map((t, i) => (t.rows.length ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${esc(names[i].replace(/'/g, "''"))}'!$A$${HEAD_ROW}:$${col(Math.max(0, t.columns.length - 1))}$${HEAD_ROW + Math.min(t.rows.length, MAX_SHEET_ROWS)}</definedName>` : '')).join('')}</definedNames></workbook>`
  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${names.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${names.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`
  const types = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${names.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`
  return zip([
    ['[Content_Types].xml', types],
    ['_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', wb],
    ['xl/_rels/workbook.xml.rels', rels],
    ['xl/styles.xml', stylesXml(spec.accent || '#1E3A7A')],
    ...tabs.map((t, i): [string, string] => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(spec, { ...t, name: names[i] })]),
  ])
}

export const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

/** File name: "Receivables 2026-12-02.xlsx" (no characters a phone or Windows refuses). */
export function sheetFileName(spec: Pick<SheetSpec, 'title' | 'fileName' | 'generatedAt'>): string {
  const d = spec.generatedAt ?? new Date()
  const base = spec.fileName ?? `${spec.title} ${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
  return `${base.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim() || 'Export'}.xlsx`
}

/** Builds the workbook and hands it over: the share sheet on a phone (WhatsApp, Drive, email), a download elsewhere.
 * Resolves 'shared', 'downloaded' or 'cancelled' (the person closed the share sheet). */
export async function exportSheet(spec: SheetSpec): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const bytes = buildSheet(spec)
  const name = sheetFileName(spec)
  const file = new File([bytes as BlobPart], name, { type: XLSX_TYPE })
  const phone = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
  if (phone && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: spec.title })
      return 'shared'
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') return 'cancelled'
      // Share failed for another reason (permissions, size): fall through to a download.
    }
  }
  const url = URL.createObjectURL(file)
  const a = Object.assign(document.createElement('a'), { href: url, download: name })
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30_000)
  return 'downloaded'
}
