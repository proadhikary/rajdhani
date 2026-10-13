import { QRCodeSVG } from 'qrcode.react'
import { Logo } from '../components/Logo'

/** Printable A4 poster with the tracking QR code. */
export default function QRPoster() {
  const url = `${window.location.origin}/track`
  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-8 bg-bg p-8 text-center print:bg-black">
      <Logo className="w-[28rem] max-w-full" />
      <div className="font-display text-5xl font-extrabold uppercase text-brand-2">Track your order live</div>
      <div className="rounded-3xl bg-white p-6"><QRCodeSVG value={url} size={320} level="M" /></div>
      <div className="max-w-md text-xl text-ink/90">Scan with your phone camera, enter the order number from your bill, and we’ll buzz you when it’s ready.</div>
      <div className="text-muted">{url}</div>
      <button className="btn-primary print:hidden" onClick={() => window.print()}>Print</button>
    </div>
  )
}
