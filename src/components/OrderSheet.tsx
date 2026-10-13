import { ArrowLeft, Ban, ChefHat, CheckCircle2, Megaphone, PackageCheck, RotateCcw, Trash2 } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { STATUS_LABEL } from '../lib/orders'
import { fmtDuration, fmtTime } from '../lib/time'
import type { Order, OrderStatus } from '../lib/types'
import { Modal } from './Modal'
import { useToast } from './Toast'

/** "More options" sheet for one order: jump to any status, recall, cancel, delete. */
export function OrderSheet({ order, onClose, onMove, onRecall, canDelete }: {
  order: Order | null
  onClose: () => void
  onMove: (o: Order, to: OrderStatus) => void
  onRecall: (o: Order) => void
  canDelete?: boolean
}) {
  const toast = useToast()
  if (!order) return null
  const s = order.status
  const act = (to: OrderStatus) => {
    onMove(order, to)
    onClose()
  }
  const row = (label: string, value: string) => (
    <div className="flex justify-between py-1 text-sm"><span className="text-muted">{label}</span><span className="font-medium">{value}</span></div>
  )
  const del = async () => {
    const { error } = await supabase.from('orders').delete().eq('id', order.id)
    if (error) toast({ tone: 'error', text: error.message })
    else toast({ tone: 'info', text: `#${order.order_no} deleted` })
    onClose()
  }

  return (
    <Modal open onClose={onClose} title={<span className="flex items-baseline gap-3"><span className="num text-4xl">#{order.order_no}</span><span className="text-sm font-medium text-muted">{STATUS_LABEL[s]}</span></span>}>
      <div className="mb-4 rounded-xl border border-line bg-bg/50 px-4 py-2">
        {row('Entered', fmtTime(order.created_at))}
        {row('Sent to kitchen', fmtTime(order.preparing_at))}
        {row('Ready', `${fmtTime(order.ready_at)}${order.ready_at ? ` · prep ${fmtDuration(order.preparing_at ?? order.created_at, order.ready_at)}` : ''}`)}
        {row('Collected', fmtTime(order.served_at))}
        {order.call_count > 0 && row('Times called', String(order.call_count))}
      </div>
      <div className="grid gap-2">
        {s === 'queued' && <button className="btn-primary h-12" onClick={() => act('preparing')}><ChefHat size={18} /> Send to kitchen</button>}
        {s === 'preparing' && <button className="btn h-12 bg-ready text-black" onClick={() => act('ready')}><CheckCircle2 size={18} /> Mark ready & announce</button>}
        {s === 'ready' && (
          <>
            <button className="btn h-12 bg-ready text-black" onClick={() => act('served')}><PackageCheck size={18} /> Handed over (served)</button>
            <button className="btn-ghost h-12" onClick={() => { onRecall(order); onClose() }}><Megaphone size={18} /> Call again on TV</button>
          </>
        )}
        {s === 'preparing' && <button className="btn-ghost" onClick={() => act('queued')}><ArrowLeft size={18} /> Back to queue</button>}
        {s === 'ready' && <button className="btn-ghost" onClick={() => act('preparing')}><ArrowLeft size={18} /> Back to preparing</button>}
        {(s === 'served' || s === 'cancelled') && <button className="btn-ghost h-12" onClick={() => act(s === 'served' ? 'ready' : 'queued')}><RotateCcw size={18} /> Restore to {s === 'served' ? 'Ready' : 'Queue'}</button>}
        {(s === 'queued' || s === 'preparing' || s === 'ready') && <button className="btn-danger" onClick={() => act('cancelled')}><Ban size={18} /> Cancel order</button>}
        {canDelete && <button className="btn-danger" onClick={del}><Trash2 size={18} /> Delete permanently</button>}
      </div>
    </Modal>
  )
}
