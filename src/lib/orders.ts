import { supabase } from './supabase'
import type { Order, OrderStatus } from './types'

export class OrderError extends Error {}

export async function addOrder(orderNo: number): Promise<Order> {
  if (!Number.isInteger(orderNo) || orderNo <= 0 || orderNo >= 100000) throw new OrderError('Invalid order number')
  const { data, error } = await supabase.from('orders').insert({ order_no: orderNo }).select().single()
  if (error) {
    if (error.code === '23505') throw new OrderError(`#${orderNo} is already on the board`)
    throw new OrderError(error.message)
  }
  return data as Order
}

/** Move an order to a new status. `from` guards against two devices racing. */
export async function setStatus(order: Order, to: OrderStatus, from: OrderStatus | null = order.status) {
  let q = supabase.from('orders').update({ status: to }).eq('id', order.id)
  if (from) q = q.eq('status', from)
  const { data, error } = await q.select()
  if (error) {
    if (error.code === '23505') throw new OrderError(`#${order.order_no} is already live again`)
    throw new OrderError(error.message)
  }
  if (!data?.length) throw new OrderError(`#${order.order_no} was already updated on another device`)
  return data[0] as Order
}

export async function callAgain(order: Order) {
  const { error } = await supabase.rpc('call_order', { p_id: order.id })
  if (error) throw new OrderError(error.message)
}

export const NEXT_STATUS: Partial<Record<OrderStatus, OrderStatus>> = {
  queued: 'preparing',
  preparing: 'ready',
  ready: 'served',
}

export const PREV_STATUS: Partial<Record<OrderStatus, OrderStatus>> = {
  preparing: 'queued',
  ready: 'preparing',
  served: 'ready',
  cancelled: 'queued',
}

export const STATUS_LABEL: Record<OrderStatus, string> = {
  queued: 'In queue',
  preparing: 'Preparing',
  ready: 'Ready',
  served: 'Served',
  cancelled: 'Cancelled',
}
