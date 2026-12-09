import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { CheckCircle2, Smartphone, X, XCircle } from 'lucide-react'
import { formatMoney } from '../lib/format'
import { Button } from './Guarded'
import { Field, Input, NumberInput } from './Form'
import { Banner } from './Feedback'
import { useEscape, useFocusTrap, useReturnFocus, useScrollLock } from './Overlay'

/**
 * PayWithMpesa (v1.57.0): the one M-Pesa dialog for every Hakiqa vertical (central engines register row 7,
 * bp_mpesa_base ADR-002 §10, contract docs/openapi/mpesa-v1.yaml). Lifted from Properties' tenant PayWithMpesa.tsx and
 * the 27 Oct M-Pesa dialog brief. It knows no vertical and no provider: the app passes start / poll / claimCode,
 * which call its own API.
 *
 *   phone      the amount and who it goes to, the phone number, one button: "Send the prompt"
 *   waiting    "Check your phone"; polls every 4 s; after 30 s "No prompt? Send again"
 *   paid       amount and M-Pesa code, "Done"
 *   failed     the plain reason from the server ("You have not been charged"), "Try again" or "Pay another way"
 *   another    the paybill/till steps, and (when allowed) the typed-code fallback
 *
 * Desktop: the 400 px dialog. Phone: the bottom sheet (same CSS as FormDialog). Tokens only, so Light, Warm and Dark
 * come from the theme. No Safaricom logo or green (brief: M-Pesa is their brand).
 */

/** openapi MpesaPayment */
export interface MpesaPayment {
  id: number
  state: 'pending' | 'paid' | 'failed' | 'expired'
  reason?: string | null
  amount?: { amount: number; currency?: string } | null
  phone?: string | null
  receipt?: string | null
  canResend?: boolean
  message?: string
}

/** openapi PayTo: what to type when paying without the prompt. */
export interface MpesaPayTo {
  name?: string | null
  kind: 'paybill' | 'till'
  number: string | null
  accountReference?: string | null
}

export interface PayWithMpesaProps {
  open: boolean
  onClose: () => void
  /** Whole shillings owed now. */
  amount: number
  /** What is being paid: "Invoice INV/2026/0042". */
  label?: string
  /** The payer may change the amount (whole shillings, up to `amount`). */
  partial?: boolean
  /** Prefills the phone box (the payer's own number, never someone else's). */
  defaultPhone?: string
  /** False: the prompt is off for this business; the dialog opens on the paybill steps. Default true. */
  promptAvailable?: boolean
  payTo?: MpesaPayTo | null
  /** Shows "Enter the M-Pesa code" (staff desks, usually not customer portals). */
  codeAllowed?: boolean
  /** Sandbox: a quiet "Test mode, no real money moves" line. */
  sandbox?: boolean
  /** Sends the prompt. Resolve with the new payment; reject with the API error (its message and field errors show). */
  start: (phone: string, amount: number) => Promise<MpesaPayment>
  /** Reads the payment; called every 4 s while it is pending. */
  poll: (id: number, signal: AbortSignal) => Promise<MpesaPayment>
  /** Records a typed M-Pesa code. Required when codeAllowed. */
  claimCode?: (code: string, amount: number) => Promise<unknown>
  /** Called once when the money is in (paid, or a code recorded). */
  onPaid?: (receipt: string | null) => void
}

type Step = 'phone' | 'waiting' | 'paid' | 'failed' | 'another' | 'coded'

const POLL_MS = 4000
const RESEND_AFTER_MS = 30000

/** 07XX / 01XX / 2547 / +2547 → 2547XXXXXXXX, or null. Same rule as bp_mpesa_base normalise_phone. */
export function normaliseKenyanPhone(raw: string): string | null {
  let d = raw.replace(/\D/g, '')
  if (d.length === 10 && d.startsWith('0')) d = '254' + d.slice(1)
  else if (d.length === 9 && /^[71]/.test(d)) d = '254' + d
  return /^254[17]\d{8}$/.test(d) ? d : null
}

/** The API error's plain message and field errors, whatever envelope the app's client throws. */
function readError(e: unknown): { message: string; fields: Record<string, string> } {
  const any = e as { message?: string; fieldErrors?: Record<string, string | string[]>; details?: { fields?: Record<string, string[]> } } | null
  const raw = any?.fieldErrors ?? any?.details?.fields ?? {}
  const fields: Record<string, string> = {}
  for (const [k, v] of Object.entries(raw)) fields[k] = Array.isArray(v) ? v[0] : v
  return { message: any?.message || 'Something went wrong. You have not been charged. Try again.', fields }
}

export function PayWithMpesa(props: PayWithMpesaProps) {
  const { open, onClose, amount, label, partial, defaultPhone = '', promptAvailable = true, payTo, codeAllowed, sandbox, start, poll, claimCode, onPaid } = props
  const titleId = useId()
  const layer = useRef<HTMLDivElement>(null)
  const [step, setStep] = useState<Step>(promptAvailable ? 'phone' : 'another')
  const [phone, setPhone] = useState(defaultPhone)
  const [pay, setPay] = useState<number | null>(amount)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<{ message: string; fields: Record<string, string> } | null>(null)
  const [payment, setPayment] = useState<MpesaPayment | null>(null)
  const [sentAt, setSentAt] = useState(0)
  const [canResend, setCanResend] = useState(false)
  const paidOnce = useRef(false)

  useEscape(open, onClose)
  useReturnFocus(open)
  useFocusTrap(layer, open)
  useScrollLock(open)

  // Fresh start each time it opens.
  useEffect(() => {
    if (!open) return
    setStep(promptAvailable ? 'phone' : 'another'); setPay(amount); setError(null); setPayment(null); setCode(''); setBusy(false)
    paidOnce.current = false
  }, [open, amount, promptAvailable])

  // Poll while waiting. A failed read keeps waiting: the money's state lives on the server.
  useEffect(() => {
    if (!open || step !== 'waiting' || !payment) return
    const ctrl = new AbortController()
    const timer = window.setInterval(() => {
      poll(payment.id, ctrl.signal).then((p) => {
        if (p.state === 'pending') return
        setPayment(p)
        if (p.state === 'paid') { setStep('paid'); if (!paidOnce.current) { paidOnce.current = true; onPaid?.(p.receipt ?? null) } }
        else setStep('failed')
      }).catch(() => { /* next tick tries again */ })
    }, POLL_MS)
    const resend = window.setTimeout(() => setCanResend(true), Math.max(0, sentAt + RESEND_AFTER_MS - Date.now()))
    return () => { ctrl.abort(); window.clearInterval(timer); window.clearTimeout(resend) }
  }, [open, step, payment, poll, onPaid, sentAt])

  if (!open) return null

  const shown = partial ? (pay ?? 0) : amount
  const money = formatMoney(shown, 'KES', { decimals: 0 })
  const to = payTo?.name ? ` to ${payTo.name}` : ''

  const send = async () => {
    setError(null)
    const number = normaliseKenyanPhone(phone)
    if (!number) { setError({ message: '', fields: { phone: 'Enter a Safaricom number like 0712 345 678.' } }); return }
    if (partial && (!pay || pay < 1 || pay > amount)) { setError({ message: '', fields: { amount: `Enter whole shillings from 1 to ${formatMoney(amount, 'KES', { decimals: 0 })}.` } }); return }
    setBusy(true)
    try {
      const p = await start(number, shown)
      setPayment(p); setSentAt(Date.now()); setCanResend(false); setStep('waiting')
    } catch (e) {
      setError(readError(e))
    } finally {
      setBusy(false)
    }
  }

  const confirmCode = async () => {
    setError(null)
    const clean = code.replace(/\s/g, '').toUpperCase()
    if (!/^[A-Z0-9]{10}$/.test(clean)) { setError({ message: '', fields: { code: 'An M-Pesa code is 10 letters and numbers, like QK7X9ABC12.' } }); return }
    if (!claimCode) return
    setBusy(true)
    try {
      await claimCode(clean, shown)
      setCode(clean); setStep('coded')
      if (!paidOnce.current) { paidOnce.current = true; onPaid?.(clean) }
    } catch (e) {
      setError(readError(e))
    } finally {
      setBusy(false)
    }
  }

  const masked = payment?.phone ?? phone
  const anotherWay = (payTo?.number || (codeAllowed && claimCode)) ? () => { setError(null); setStep('another') } : undefined
  const body = (() => {
    switch (step) {
      case 'phone': return (
        <>
          <div className="bp-mpesa-sum">
            <span className="bp-mpesa-figure">{money}</span>
            <span className="bp-mpesa-for">{[label, payTo?.name && `to ${payTo.name}`].filter(Boolean).join(' · ')}</span>
          </div>
          {sandbox && <p className="bp-mpesa-note">Test mode: no real money moves.</p>}
          {error?.message && <Banner tone="crit" title={error.message} />}
          <Field label="M-Pesa phone number" help="We send a payment prompt to this phone." error={error?.fields.phone}>
            <Input type="tel" inputMode="tel" autoComplete="tel" placeholder="0712 345 678" value={phone} onChange={(e) => setPhone(e.target.value)} data-autofocus />
          </Field>
          {partial && (
            <Field label="Amount" help={`Whole shillings, up to ${formatMoney(amount, 'KES', { decimals: 0 })}.`} error={error?.fields.amount}>
              <NumberInput prefix="KES" value={pay} onChange={setPay} />
            </Field>
          )}
          <p className="bp-mpesa-how">After you tap <b>Send the prompt</b>, check your phone and enter your M-Pesa PIN.</p>
          {anotherWay && <button type="button" className="bp-mpesa-link" onClick={anotherWay}>{codeAllowed ? 'Already paid? Enter the code' : 'Pay another way'}</button>}
        </>
      )
      case 'waiting': return (
        <div className="bp-mpesa-state" role="status" aria-live="polite">
          <span className="bp-mpesa-pulse" aria-hidden="true"><Smartphone size={28} /></span>
          <p className="bp-mpesa-big">Check your phone</p>
          <p className="bp-mpesa-line">Enter your M-Pesa PIN on <b>{masked}</b> to pay <b>{money}</b>{to}.</p>
          {canResend && <p className="bp-mpesa-line">No prompt yet? It can take a minute. You can send it again.</p>}
        </div>
      )
      case 'paid': return (
        <div className="bp-mpesa-state" data-tone="pos" role="status">
          <span className="bp-mpesa-mark" aria-hidden="true"><CheckCircle2 size={36} /></span>
          <p className="bp-mpesa-big">Paid {formatMoney(payment?.amount?.amount ?? shown, 'KES', { decimals: 0 })}</p>
          {payment?.receipt ? <p className="bp-mpesa-line">Your M-Pesa code is <b className="bp-mpesa-code">{payment.receipt}</b>.</p> : <p className="bp-mpesa-line">Thank you. Your receipt follows by SMS.</p>}
        </div>
      )
      case 'failed': return (
        <div className="bp-mpesa-state" data-tone="crit" role="alert">
          <span className="bp-mpesa-mark" aria-hidden="true"><XCircle size={36} /></span>
          <p className="bp-mpesa-big">{payment?.state === 'expired' ? 'No answer from the phone' : 'Not paid'}</p>
          <p className="bp-mpesa-line">{payment?.message || 'The payment did not go through. You have not been charged.'}</p>
        </div>
      )
      case 'another': return (
        <>
          <div className="bp-mpesa-sum">
            <span className="bp-mpesa-figure">{money}</span>
            {label && <span className="bp-mpesa-for">{label}</span>}
          </div>
          {payTo?.number ? (
            <ol className="bp-mpesa-steps">
              <li>Open M-Pesa on your phone and choose <b>{payTo.kind === 'till' ? 'Buy Goods' : 'Pay Bill'}</b>.</li>
              <li>{payTo.kind === 'till' ? 'Till number' : 'Business number'} <b className="bp-mpesa-code">{payTo.number}</b>{payTo.name ? ` (${payTo.name})` : ''}.</li>
              {payTo.kind === 'paybill' && payTo.accountReference && <li>Account number <b className="bp-mpesa-code">{payTo.accountReference}</b>.</li>}
              <li>Amount <b>{money}</b>, then your PIN.</li>
            </ol>
          ) : <p className="bp-mpesa-line">Ask for the paybill or till number to pay to.</p>}
          {codeAllowed && claimCode && (
            <>
              {error?.message && <Banner tone="crit" title={error.message} />}
              <Field label="M-Pesa code" help="From the M-Pesa message: 10 letters and numbers." error={error?.fields.code}>
                <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={12} autoCapitalize="characters" autoComplete="off" placeholder="QK7X9ABC12" width="short" />
              </Field>
            </>
          )}
        </>
      )
      case 'coded': return (
        <div className="bp-mpesa-state" data-tone="pos" role="status">
          <span className="bp-mpesa-mark" aria-hidden="true"><CheckCircle2 size={36} /></span>
          <p className="bp-mpesa-big">Payment recorded</p>
          <p className="bp-mpesa-line">{money} with code <b className="bp-mpesa-code">{code}</b>. It is checked against the M-Pesa statement.</p>
        </div>
      )
    }
  })()

  const foot = (() => {
    switch (step) {
      case 'phone': return (
        <>
          <Button variant="quiet" onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={busy} onClick={() => void send()}>Send the prompt</Button>
        </>
      )
      case 'waiting': return (
        <>
          <Button variant="quiet" onClick={onClose}>Close</Button>
          {canResend && <Button variant="secondary" loading={busy} onClick={() => void send()}>Send again</Button>}
        </>
      )
      case 'paid': case 'coded': return <Button variant="primary" onClick={onClose}>Done</Button>
      case 'failed': return (
        <>
          {anotherWay && <Button variant="quiet" onClick={anotherWay}>Pay another way</Button>}
          {payment?.canResend !== false && promptAvailable && <Button variant="primary" onClick={() => { setError(null); setStep('phone') }}>Try again</Button>}
          {(payment?.canResend === false || !promptAvailable) && !anotherWay && <Button variant="primary" onClick={onClose}>Close</Button>}
        </>
      )
      case 'another': return (
        <>
          {promptAvailable && <Button variant="quiet" onClick={() => { setError(null); setStep('phone') }}>Back</Button>}
          {codeAllowed && claimCode
            ? <Button variant="primary" loading={busy} onClick={() => void confirmCode()}>Confirm the code</Button>
            : <Button variant="primary" onClick={onClose}>Done</Button>}
        </>
      )
    }
  })()

  const title = step === 'paid' || step === 'coded' ? 'Payment received' : 'Pay with M-Pesa'
  return createPortal(
    <div className="bp-confirm-layer" onMouseDown={(e) => { if (e.target === e.currentTarget && step !== 'waiting') onClose() }}>
      <div ref={layer} tabIndex={-1} className="bp-dialog bp-mpesa" data-size="sm" data-step={step} role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className="bp-sheet-grip bp-dialog-grip" aria-hidden="true" />
        <div className="bp-dialog-head"><h2 id={titleId} data-autofocus={step !== 'phone' || undefined} tabIndex={-1} style={{ flex: 1, margin: 0, font: 'inherit', outline: 'none' }}>{title}</h2><button type="button" className="bp-icon-btn" aria-label="Close" onClick={onClose}><X size={20} /></button></div>
        <div className="bp-dialog-body">{body}</div>
        <div className="bp-dialog-foot">{foot}</div>
      </div>
    </div>,
    document.body,
  )
}
