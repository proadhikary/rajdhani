import { useCallback, useState, type Dispatch, type SetStateAction } from 'react'
import { callAgain, setStatus, STATUS_LABEL } from '../lib/orders'
import type { Order, OrderStatus } from '../lib/types'
import { useToast } from './Toast'

/** Optimistic status changes with an Undo toast. */
export function useMove(setOrders: Dispatch<SetStateAction<Order[]>>, refetch: () => void) {
  const toast = useToast()
  const [busy, setBusy] = useState<Set<number>>(new Set())

  const mark = (id: number, on: boolean) =>
    setBusy((prev) => {
      const next = new Set(prev)
      if (on) next.add(id)
      else next.delete(id)
      return next
    })

  const move = useCallback(
    async (order: Order, to: OrderStatus, opts: { undo?: boolean; quiet?: boolean } = {}) => {
      const from = order.status
      mark(order.id, true)
      setOrders((prev) => prev.map((o) => (o.id === order.id ? { ...o, status: to, updated_at: new Date().toISOString() } : o)))
      try {
        const updated = await setStatus(order, to, from)
        setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)))
        if (!opts.quiet) {
          toast({
            tone: 'info',
            text: `#${order.order_no} → ${STATUS_LABEL[to]}`,
            action: opts.undo === false ? undefined : {
              label: 'Undo',
              run: () => {
                setStatus(updated, from, to)
                  .then((o) => setOrders((prev) => prev.map((x) => (x.id === o.id ? o : x))))
                  .catch((e) => toast({ tone: 'error', text: e.message }))
              },
            },
          }, 5000)
        }
      } catch (e) {
        toast({ tone: 'error', text: (e as Error).message })
        refetch()
      } finally {
        mark(order.id, false)
      }
    },
    [setOrders, refetch, toast],
  )

  const recall = useCallback(
    async (order: Order) => {
      try {
        await callAgain(order)
        toast({ tone: 'ok', text: `Calling #${order.order_no} on the TV` }, 2500)
      } catch (e) {
        toast({ tone: 'error', text: (e as Error).message })
      }
    },
    [toast],
  )

  return { move, recall, busy }
}
