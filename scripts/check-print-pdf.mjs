// Prints a short and a slightly long A4 document to PDF in headless Chromium and checks the page count and that the
// footer is pinned to the bottom margin (v1.53.0). Needs `playwright` + Chromium (CI installs them; not a dependency).
// Optional: OUT=dir writes short.pdf, long.pdf and receipt.pdf there for a look.
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { chromium } from 'playwright'
import { renderDocument, fitRollPaper } from '../src/lib/printDocument.ts'

const branding = { name: 'Kilimani Heights Ltd', address: 'Argwings Kodhek Rd, Nairobi', phone: '0712 345 678', email: 'accounts@example.co.ke', kraPin: 'P051234567X', accent: '#1E3A7A' }
const row = (i) => ({ date: `${(i % 28) + 1} Nov 2026`, ref: `INV-${String(1000 + i)}`, desc: `Rent and service charge, unit ${i + 1}`, amount: `KES ${(25000 + i * 150).toLocaleString('en-KE')}` })
const doc = (n) => renderDocument({
  kind: 'Statement', title: 'Owner statement', branding, number: 'ST-2026-11', issuedDate: '2 Dec 2026',
  party: { name: 'Jane Wanjiru', lines: ['Owner, Block B'] },
  columns: [{ key: 'date', label: 'Date' }, { key: 'ref', label: 'Ref' }, { key: 'desc', label: 'Description' }, { key: 'amount', label: 'Amount', align: 'right' }],
  lines: Array.from({ length: n }, (_, i) => row(i)), grandTotal: { label: 'Balance', value: 'KES 120,000' },
  signatures: [{ label: 'Prepared by', name: 'Accounts' }, { label: 'Approved by' }],
})
const SHORT = 4, LONG = 26 // LONG is tuned to just spill onto a second page

let lastHeightMm = 0
const browser = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {})
const page = await browser.newPage({ viewport: { width: 794, height: 1123 } }) // A4 at 96 dpi
const pages = async (html, name) => {
  await page.setContent(html, { waitUntil: 'load' })
  await page.evaluate(() => document.fonts.ready)
  // what printDocument() does in the print window; under the apps' CSP only the app's own script can do it
  await page.evaluate(`(${fitRollPaper.toString()})(document)`)
  const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true })
  if (process.env.OUT) writeFileSync(`${process.env.OUT}/${name}.pdf`, pdf)
  const raw = pdf.toString('latin1')
  lastHeightMm = Number(raw.match(/\/MediaBox\s*\[\s*0 0 [\d.]+ ([\d.]+)/)?.[1] ?? 0) * 25.4 / 72
  return (raw.match(/\/Type\s*\/Page[^s]/g) ?? []).length
}
try {
  assert.equal(await pages(doc(SHORT), 'short'), 1, 'short report fits one page (footer does not spill onto its own page)')
  assert.equal(await pages(doc(LONG), 'long'), 2, 'slightly long report takes exactly two pages')
  await pages(renderDocument({ kind: 'Receipt', title: 'Receipt', branding, paper: 'roll80', number: 'RCP-0042',
    items: [{ name: 'Sugar 2kg', qty: 2, unitPrice: 250, amount: 450, discount: 50, discountLabel: '10%' }, { name: 'Bread', amount: 65 }],
    cartDiscount: 15, payments: [{ label: 'M-Pesa QKX12AB34 · Till 123456', value: '500' }], barcode: 'RCP-0042' }), 'receipt') === 1 || assert.fail('receipt prints on one slip')
  assert.ok(lastHeightMm > 80 && lastHeightMm < 200, `80 mm slip is sized to its content, not a 297 mm page (${lastHeightMm.toFixed(0)} mm)`)
  // Footer geometry under print media: bottom edge 14 mm (52.9 px) above the page foot, and the frame reserves its height.
  await page.setContent(doc(SHORT), { waitUntil: 'load' })
  await page.emulateMedia({ media: 'print' })
  const g = await page.evaluate(() => {
    const f = document.querySelector('.doc-footer').getBoundingClientRect()
    const reserve = document.querySelector('.doc-frame-foot').getBoundingClientRect().height
    return { bottom: f.bottom, height: f.height, reserve, pos: getComputedStyle(document.querySelector('.doc-footer')).position }
  })
  assert.equal(g.pos, 'fixed', 'footer repeats on every printed page')
  const keep = await page.evaluate(() => [getComputedStyle(document.querySelector('h2')).breakAfter, getComputedStyle(document.querySelector('.page thead')).display])
  assert.deepEqual(keep, ['avoid', 'table-header-group'], 'a section heading stays with its table, and the table header repeats on every page (v1.56.2)')
  assert.ok(Math.abs(1123 - g.bottom - 52.9) < 1.5, `footer sits on the 14 mm bottom margin (bottom=${g.bottom})`)
  assert.ok(Math.abs(g.reserve - (g.height + 52.9)) < 1.5, `frame reserves footer + margin (${g.reserve} vs ${g.height}+52.9)`)
  console.log('print pdf: ok')
} finally {
  await browser.close()
}
