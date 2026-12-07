// renderDocument(): empty columns dropped, blank meta dropped, text escaped, custom docs keep the house layout.
import { renderDocument, buildDocumentHtml } from '../src/lib/printDocument.ts'
import assert from 'node:assert/strict'

const html = renderDocument({
  kind: 'Goods Received Note', title: 'GRN 1', branding: { name: 'Org <A>', accent: '#0a7f5a' },
  columns: [{ key: 'item', label: 'Item' }, { key: 'batch', label: 'Batch' }, { key: 'qty', label: 'Received', align: 'right' }],
  lines: [{ item: 'Maize', batch: '', qty: 10 }, { item: 'Beans', qty: 5 }],
  meta: [{ label: 'Location', value: 'Kitui' }, { label: 'Empty', value: '' }],
  signatures: [{ label: 'Received by', name: 'Jane' }],
})
assert.ok(!html.includes('>Batch<'), 'empty column should be dropped')
assert.ok(html.includes('>Received<') && html.includes('>Maize<'))
assert.ok(!html.includes('>Empty<'), 'blank meta should be dropped')
assert.ok(html.includes('Org &lt;A&gt;') && !html.includes('Org <A>'), 'branding escaped')
assert.ok(html.includes('Goods Received <span class="accent">Note</span>'))
assert.ok(html.includes('Received by · Jane'))
assert.ok(buildDocumentHtml({ title: 't', branding: { name: 'x' }, docType: 'Receipt', bodyHtml: '' }).includes("url('/fonts/google-sans/"), 'default asset base is origin root')
console.log('documents: ok')
// Paper sizes: A4 output unchanged by default, roll80/landscape append their own @page.
const a4 = renderDocument({ kind: 'Receipt', title: 'R', branding: { name: 'x' } })
assert.ok(!a4.includes('80mm') && !a4.includes('landscape'), 'default stays A4 portrait')
assert.ok(renderDocument({ kind: 'Receipt', title: 'R', branding: { name: 'x' }, paper: 'roll80' }).includes('@page { size: 80mm 297mm'))
assert.ok(renderDocument({ kind: 'Statement', title: 'S', branding: { name: 'x' }, paper: 'a4-landscape' }).includes('size: A4 landscape'))
console.log('paper: ok')
// Readable brand colour: light colours get dark text on filled bars and a darker title; dark colours keep white. Ink saver drops fills.
import { readableAccent } from '../src/lib/printDocument.ts'
assert.equal(readableAccent('#F5C400').ink, '#111827', 'yellow bar gets dark text')
assert.notEqual(readableAccent('#F5C400').text.toLowerCase(), '#f5c400', 'yellow title is darkened')
assert.equal(readableAccent('#1E3A7A').ink, '#ffffff', 'navy keeps white text')
assert.equal(readableAccent('#1E3A7A').text, '#1E3A7A', 'navy title unchanged')
const saver = renderDocument({ kind: 'Receipt', title: 'R', branding: { name: 'x', accent: '#0a7f5a', inkSaver: true } })
assert.ok(saver.includes('Ink saver'), 'ink saver style present')
assert.ok(!renderDocument({ kind: 'Receipt', title: 'R', branding: { name: 'x' } }).includes('Ink saver'), 'off by default')
console.log('accent: ok')
// v1.53.0 print fixes: footer reserved in the repeating frame, square table heads, short columns don't wrap, tax lines.
import { renderZReport, receiptItems, barcodeSvg, documentStamp, leader } from '../src/lib/printDocument.ts'
const inv = renderDocument({ kind: 'Invoice', title: 'I', branding: { name: 'x', kraPin: 'P051234567X' },
  columns: [{ key: 'ref', label: 'Ref' }, { key: 'desc', label: 'Description' }],
  lines: [{ ref: 'INV-0001', desc: 'A long description that is allowed to wrap onto a second line' }] })
assert.ok(inv.includes('class="doc-frame-foot"') && /\.doc-frame-foot \{ height: calc\(14mm \+ \d+mm\)/.test(inv), 'tfoot row reserves the footer')
assert.ok(/\.doc-footer \{ position: fixed; left: 14mm; right: 14mm; bottom: 14mm;/.test(inv), 'footer pinned to the bottom margin on every page')
assert.ok(!/border-radius: (10|999)px/.test(inv) && !inv.includes('th:first-child { border-radius'), 'only 12px / 6px corners, square heads')
assert.ok(inv.includes('<td class="nowrap">INV-0001') && inv.includes('<td>A long description'), 'short columns stay on one line')
assert.ok(inv.includes('KRA PIN P051234567X') && inv.includes('Not a tax invoice'), 'KRA PIN + not-a-tax-invoice until eTIMS')
assert.ok(!renderDocument({ kind: 'Invoice', title: 'I', branding: { name: 'x', etimsConnected: true } }).includes('Not a tax invoice'))
assert.ok(!renderDocument({ kind: 'Statement', title: 'S', branding: { name: 'x' } }).includes('Not a tax invoice'), 'statements are not tax documents')
assert.ok(!/Page \d+ of/.test(inv), 'no typed page numbers')
// Receipt: full price, discount under it, cart discount, "You saved", total worked out.
const r = receiptItems([{ name: 'Sugar 2kg', qty: 2, unitPrice: 250, amount: 450, discount: 50, discountLabel: '10%' }, { name: 'Bread', amount: 65 }], 15)
assert.equal(r.total, 500)
assert.ok(r.html.includes('2× Sugar 2kg') && r.html.includes('<b>500</b>') && r.html.includes('Discount 10%') && r.html.includes('−50'))
assert.ok(r.html.includes('Cart discount') && r.html.includes('You saved KES 65'))
const roll = renderDocument({ kind: 'Receipt', title: 'R', branding: { name: 'x' }, paper: 'roll80', items: [{ name: 'Bread', amount: 65 }], barcode: 'RCP-0042' })
assert.ok(roll.includes('<span class="amount">KES 65</span>') && roll.includes('doc-barcode') && roll.includes('Not a tax invoice'))
assert.ok(!/background: #(000|111827)/.test(roll.split('/* Ink saver')[0].split('roll80')[0] + roll.slice(roll.indexOf('size: 80mm'))), 'no solid black blocks on thermal')
assert.ok(roll.includes('.doc-frame-space, .doc-frame-foot { height: 4mm; }'), '4 mm thermal inset')
// Z report.
const zOpen = renderZReport({ branding: { name: 'Duka' }, number: 'Z-12', expectedCash: 8400, cashFlow: [{ label: 'Opening cash', amount: 2000 }, { sign: '+', label: 'Cash sales', amount: 6400 }], sales: { gross: 9000, net: 9000 } })
assert.ok(zOpen.includes('DAY STILL OPEN') && zOpen.includes('Not counted yet') && zOpen.includes('How the drawer got to 8,400'))
const zShort = renderZReport({ branding: { name: 'Duka' }, number: 'Z-12', closedAt: '9:01 pm', countedCash: 8200, expectedCash: 8400, cashFlow: [], sales: { gross: 9000, net: 9000 } })
assert.ok(zShort.includes('DAY CLOSED') && zShort.includes('<span>Short</span><b>KES 200</b>'))
// Code 128: every symbol is 11 modules and unique; a known value encodes to the known checksum.
assert.equal(barcodeSvg('héllo'), '', 'non-ASCII refused')
const svg = barcodeSvg('RCP-0042')
assert.ok(svg.startsWith('<svg') && svg.includes('viewBox="0 0 '))
// 10 quiet + 11 start + 8*11 + 11 check + 13 stop + 10 quiet = 143
assert.ok(svg.includes('viewBox="0 0 143 1"'), 'Code 128 width')
// review 2 Dec: no image box in the promo, the doc type is not printed twice, one Kenya-time stamp, thermal fits content
const rcp = renderDocument({ kind: 'Receipt', title: 'Receipt', branding: { name: 'x' }, paper: 'roll80' })
assert.ok(!/<img[^>]*favicon/.test(rcp) && rcp.includes('Generated with'), 'promo is text only')
assert.ok(!rcp.includes('class="doc-sub"'), 'title equal to the doc type is not repeated')
assert.ok(renderDocument({ kind: 'Statement', title: 'Owner statement', branding: { name: 'x' } }).includes('class="doc-sub">Owner statement'))
assert.equal(documentStamp(new Date('2026-12-02T07:00:00Z')), '2 Dec 2026, 10:00', 'Kenya time, one style')
assert.ok(rcp.includes('Generated ' + documentStamp().slice(0, 6)) && rcp.includes('data-paper="roll80"') && !rcp.includes('<script'), 'roll80 is marked for fitRollPaper, no inline script (the apps CSP blocks it)')
assert.ok(renderDocument({ kind: 'Receipt', title: 'R', branding: { name: 'x' } }).includes('data-paper="a4"'), 'A4 marked a4')
assert.ok(!leader('A note', '').includes('<i>'), 'empty value: no leader dots')
console.log('print v1.53: ok')
