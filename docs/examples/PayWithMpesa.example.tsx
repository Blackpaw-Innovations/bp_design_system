// PayWithMpesa (v1.57.0): wiring one vertical to the bp_mpesa_base contract (docs/openapi/mpesa-v1.yaml there).
// The dialog never calls an API itself: the app passes its own client calls.
import { useState } from 'react'
import { PayWithMpesa } from '@blackpaw/ui'
import { startMpesaPayment, getMpesaPayment, claimMpesaCode, type PayOptions } from './api' // the app's own client

export function PayInvoiceButton({ invoice, options }: { invoice: { id: number; number: string; due: number }; options: PayOptions }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>Pay with M-Pesa</button>
      <PayWithMpesa
        open={open}
        onClose={() => setOpen(false)}
        amount={invoice.due}
        label={`Invoice ${invoice.number}`}
        partial={options.partialAllowed}
        promptAvailable={options.promptAvailable}
        payTo={options.payTo}
        codeAllowed={options.codeAllowed}
        sandbox={options.environment === 'sandbox'}
        start={(phone, amount) => startMpesaPayment({ payFor: `invoice:${invoice.id}`, phone, amount })}
        poll={(id, signal) => getMpesaPayment(id, signal)}
        claimCode={(code, amount) => claimMpesaCode({ payFor: `invoice:${invoice.id}`, code, amount })}
        onPaid={() => { /* refresh the statement */ }}
      />
    </>
  )
}
