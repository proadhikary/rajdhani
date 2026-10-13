import { useEffect, useState } from 'react'
import { Delete } from 'lucide-react'

/** Large numeric keypad for entering an order number on a touch screen. */
export function Keypad({ onSubmit, busy, submitLabel = 'Add order' }: {
  onSubmit: (n: number) => void | Promise<void>
  busy?: boolean
  submitLabel?: string
}) {
  const [value, setValue] = useState('')

  const press = (d: string) => setValue((v) => (v.length >= 5 ? v : (v + d).replace(/^0+/, '')))
  const back = () => setValue((v) => v.slice(0, -1))
  const submit = async () => {
    if (!value || busy) return
    await onSubmit(Number(value))
    setValue('')
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key)
      else if (e.key === 'Backspace') back()
      else if (e.key === 'Enter') submit()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const key = 'num flex h-16 items-center justify-center rounded-2xl border border-line bg-surface-2 text-3xl font-bold transition active:scale-95 active:bg-line'
  return (
    <div className="space-y-3">
      <div className="num flex h-20 items-center justify-center rounded-2xl border-2 border-brand-2/50 bg-bg text-5xl font-bold tracking-wider">
        {value || <span className="text-muted/40">— — —</span>}
      </div>
      <div className="grid grid-cols-3 gap-2">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
          <button key={d} className={key} onClick={() => press(d)}>{d}</button>
        ))}
        <button className={`${key} text-base text-muted`} onClick={() => setValue('')}>Clear</button>
        <button className={key} onClick={() => press('0')}>0</button>
        <button className={key} onClick={back} aria-label="Backspace"><Delete /></button>
      </div>
      <button className="btn-primary h-14 w-full text-lg" disabled={!value || busy} onClick={submit}>
        {busy ? 'Adding…' : `${submitLabel}${value ? ` #${value}` : ''}`}
      </button>
    </div>
  )
}
