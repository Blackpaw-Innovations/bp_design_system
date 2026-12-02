// exportSheet (v1.54.0): builds a workbook with every cell type, writes it to OUT (default: the OS temp dir), and the
// Python round trip (scripts/check_export_sheet.py, openpyxl) opens it and checks what Excel will see.
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { buildSheet, sheetFileName, MAX_SHEET_ROWS } from '../src/lib/exportSheet.ts'

type Inv = { ref: string; tenant: string; due: string; amount: number | string; status: string }
const rows: Inv[] = [
  { ref: '000123', tenant: '=HYPERLINK("http://x","click")', due: '2026-11-05', amount: 25000, status: 'Overdue' },
  { ref: '000124', tenant: 'Wanjiru & Sons <Ltd>', due: '2026-11-30', amount: 'KES 1,250.50', status: 'Paid' },
  { ref: '000125', tenant: '+254 712 345 678', due: '', amount: '−350', status: 'Credit' },
]
const columns = [
  { key: 'ref', header: 'Invoice', kind: 'id' as const },
  { key: 'tenant', header: 'Tenant' },
  { key: 'due', header: 'Due', kind: 'date' as const },
  { key: 'amount', header: 'Amount', kind: 'money' as const, currency: () => 'KSh' },
  { key: 'status', header: 'Status', kind: 'status' as const },
]
const at = new Date('2026-12-02T07:05:00Z') // 10:05 Kenya time
const bytes = buildSheet({
  title: 'Receivables', business: 'Kilimani Heights Ltd', period: '1 Nov 2026 to 30 Nov 2026', filters: ['Status: All'],
  generatedBy: 'Jane Wanjiru', generatedAt: at, accent: '#F5C400',
  tabs: [{ name: 'Summary', columns, rows }, { name: 'Charges: Nov/Dec?', columns, rows: rows.slice(0, 1) }, { name: 'Summary', columns, rows: [] }],
})
assert.equal(String.fromCharCode(bytes[0], bytes[1]), 'PK', 'a zip')
assert.equal(sheetFileName({ title: 'Owner statement: Unit 4/B', generatedAt: at }), 'Owner statement Unit 4 B 2026-12-02.xlsx')
assert.throws(() => buildSheet({ title: 'x' }))
const big = buildSheet({ title: 'Big', columns: [{ key: 'n', header: 'N', kind: 'number' }], rows: Array.from({ length: MAX_SHEET_ROWS + 5 }, (_, n) => ({ n })) })
assert.ok(big.length > 0)
const out = process.env.OUT ?? tmpdir()
writeFileSync(join(out, 'export-check.xlsx'), bytes)
writeFileSync(join(out, 'export-big.xlsx'), big)
console.log(`export sheet: ok (${join(out, 'export-check.xlsx')})`)
