import { useEffect, useMemo, useState, useRef } from 'react'
import {
  Eye, Loader, MapPin, Package, Search, ShoppingBag, User, X,
  Check, CheckCheck, Clipboard, ClipboardCheck, Download,
  ChevronRight, Truck, Archive, Mail, RefreshCw, Printer
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { useNotifications } from '../context/NotificationsContext'

const statusColors = {
  delivered: 'bg-green-100 text-green-700',
  shipped: 'bg-purple-100 text-purple-700',
  packed: 'bg-blue-100 text-blue-700',
  processing: 'bg-yellow-100 text-yellow-700',
  pending: 'bg-gray-100 text-gray-700',
  cancelled: 'bg-red-100 text-red-700',
}

const paymentColors = {
  paid: 'bg-green-100 text-green-700',
  pending: 'bg-yellow-100 text-yellow-700',
  failed: 'bg-red-100 text-red-700',
  refunded: 'bg-purple-100 text-purple-700',
}

const formatMoney = (value) => `GHc${Number(value || 0).toFixed(2)}`
const resolveQty = (item) => Number(item?.quantity || item?.qty || 1)
const resolveLineTotal = (item) => Number(item?.subtotal || (resolveQty(item) * Number(item?.price || 0)))

const TIMELINE_STEPS = ['pending', 'processing', 'packed', 'shipped', 'delivered']

const QUICK_FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'today', label: 'Today' },
  { key: 'pending', label: 'Pending' },
  { key: 'processing', label: 'Processing' },
  { key: 'packed', label: 'Packed' },
  { key: 'shipped', label: 'Shipped' },
  { key: 'delivered', label: 'Delivered' },
  { key: 'cancelled', label: 'Cancelled' },
  { key: 'cod', label: 'COD' },
]

function getNextStatus(current) {
  const steps = ['pending', 'processing', 'packed', 'shipped', 'delivered']
  const idx = steps.indexOf(current)
  if (idx === -1 || idx >= steps.length - 1) return null
  return steps[idx + 1]
}

function getNextStatusLabel(current) {
  const next = getNextStatus(current)
  if (!next) return null
  const labels = {
    processing: 'Processing',
    packed: 'Packed',
    shipped: 'Shipped',
    delivered: 'Delivered',
  }
  return labels[next] || null
}

function OrderTimeline({ status }) {
  const isCancelled = status === 'cancelled'
  const activeIndex = isCancelled ? -1 : TIMELINE_STEPS.indexOf(status)

  return (
    <div className="rounded-xl border border-gray-200 p-4">
      <div className="mb-3 font-semibold text-gray-800 text-sm">Order Timeline</div>
      <div className="flex items-center gap-0">
        {TIMELINE_STEPS.map((step, idx) => {
          const isCompleted = !isCancelled && idx <= activeIndex
          const isActive = !isCancelled && idx === activeIndex
          const dotColor = isCancelled
            ? 'bg-gray-200 border-gray-300'
            : isCompleted
              ? 'bg-orange-500 border-orange-500'
              : 'bg-white border-gray-300'
          const textColor = isCancelled
            ? 'text-gray-400'
            : isCompleted
              ? 'text-orange-600 font-semibold'
              : 'text-gray-400'
          const lineColor = !isCancelled && idx < activeIndex ? 'bg-orange-400' : 'bg-gray-200'

          return (
            <div key={step} className="flex items-center flex-1 last:flex-none">
              <div className="flex flex-col items-center">
                <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${dotColor} ${isActive ? 'ring-2 ring-orange-300' : ''}`}>
                  {isCompleted && !isCancelled && idx < activeIndex ? (
                    <Check size={8} className="text-white" />
                  ) : null}
                </div>
                <span className={`text-xs mt-1 capitalize whitespace-nowrap ${textColor}`}>{step}</span>
              </div>
              {idx < TIMELINE_STEPS.length - 1 && (
                <div className={`flex-1 h-0.5 mx-1 mb-4 ${lineColor}`} />
              )}
            </div>
          )
        })}
        {isCancelled && (
          <div className="ml-3 flex flex-col items-center">
            <div className="w-4 h-4 rounded-full border-2 bg-red-100 border-red-300 flex items-center justify-center">
              <X size={8} className="text-red-400" />
            </div>
            <span className="text-xs mt-1 text-red-400 whitespace-nowrap">Cancelled</span>
          </div>
        )}
      </div>
    </div>
  )
}

const Orders = () => {
  const { authMode, hasPermission, isSuperAdmin } = useAuth()
  const { markOrdersSeen, refresh: refreshNotifications } = useNotifications()
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [quickFilter, setQuickFilter] = useState('all')
  const [selectedOrder, setSelectedOrder] = useState(null)
  const [error, setError] = useState('')
  const [savingStatus, setSavingStatus] = useState('')

  // Bulk select
  const [selectedIds, setSelectedIds] = useState([])
  const [bulkStatus, setBulkStatus] = useState('processing')
  const [bulkSaving, setBulkSaving] = useState(false)

  // Admin note
  const [adminNote, setAdminNote] = useState('')
  const [savingNote, setSavingNote] = useState(false)
  const [noteSaved, setNoteSaved] = useState(false)
  const [copiedOrderNum, setCopiedOrderNum] = useState(false)
  const canEdit = isSuperAdmin || hasPermission('orders', 'edit')
  const canExport = isSuperAdmin || hasPermission('orders', 'export')

  useEffect(() => {
    fetchOrders()
    markOrdersSeen()
    const timer = setInterval(fetchOrders, 30000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    if (selectedOrder) {
      setAdminNote(selectedOrder.admin_note || '')
      setNoteSaved(false)
    }
  }, [selectedOrder?.id])

  const fetchOrders = async () => {
    setLoading(true)
    setError('')

    try {
      const { data, error } = await supabase
        .from('orders')
        .select('*')
        .order('created_at', { ascending: false })

      if (error) {
        const modeMessage = authMode !== 'supabase'
          ? 'Live orders require a real Supabase admin session. Sign in with the actual Supabase password for robobboinfo@gmail.com.'
          : (error.message || 'Failed to load orders.')
        setError(modeMessage)
        setOrders([])
      } else {
        setOrders(data || [])
      }
    } catch (caughtError) {
      setOrders([])
      setError(caughtError?.message || 'Failed to load orders.')
    } finally {
      refreshNotifications()
      setLoading(false)
    }
  }

  const filteredOrders = useMemo(() => {
    const todayStr = new Date().toLocaleDateString()
    return orders.filter((order) => {
      const haystack = `${order.order_number || ''} ${order.customer_name || ''} ${order.customer_email || ''}`.toLowerCase()
      const matchSearch = haystack.includes(search.toLowerCase())
      let matchFilter = true
      if (quickFilter === 'today') {
        matchFilter = order.created_at ? new Date(order.created_at).toLocaleDateString() === todayStr : false
      } else if (quickFilter === 'cod') {
        matchFilter = order.payment_method === 'cash_on_delivery'
      } else if (quickFilter !== 'all') {
        matchFilter = order.status === quickFilter
      }
      return matchSearch && matchFilter
    })
  }, [orders, search, quickFilter])

  const updateOrderStatus = async (orderId, newStatus) => {
    if (!canEdit) {
      setError('You do not have permission to update orders.')
      return
    }
    setSavingStatus(orderId)
    const { error } = await supabase.from('orders').update({ status: newStatus, updated_at: new Date().toISOString() }).eq('id', orderId)
    if (error) {
      setError(error.message || 'Failed to update order status.')
      setSavingStatus('')
      return
    }
    setOrders((current) => current.map((order) => order.id === orderId ? { ...order, status: newStatus } : order))
    setSelectedOrder((current) => current?.id === orderId ? { ...current, status: newStatus } : current)
    setSavingStatus('')
  }

  const saveAdminNote = async (orderId, note) => {
    if (!canEdit) {
      setError('You do not have permission to edit admin notes.')
      return
    }
    setSavingNote(true)
    const { error } = await supabase.from('orders').update({ admin_note: note, updated_at: new Date().toISOString() }).eq('id', orderId)
    setSavingNote(false)
    if (!error) {
      setOrders((current) => current.map((o) => o.id === orderId ? { ...o, admin_note: note } : o))
      setSelectedOrder((current) => current?.id === orderId ? { ...current, admin_note: note } : current)
      setNoteSaved(true)
      setTimeout(() => setNoteSaved(false), 2500)
    } else {
      setError(error.message || 'Failed to save note.')
    }
  }

  const bulkUpdateStatus = async () => {
    if (!canEdit) {
      setError('You do not have permission to bulk update orders.')
      return
    }
    if (!selectedIds.length || !bulkStatus) return
    setBulkSaving(true)
    const { error } = await supabase
      .from('orders')
      .update({ status: bulkStatus, updated_at: new Date().toISOString() })
      .in('id', selectedIds)
    setBulkSaving(false)
    if (error) {
      setError(error.message || 'Bulk update failed.')
      return
    }
    setOrders((current) =>
      current.map((o) => selectedIds.includes(o.id) ? { ...o, status: bulkStatus } : o)
    )
    setSelectedIds([])
  }

  const exportCSV = () => {
    if (!canExport) {
      setError('You do not have permission to export orders.')
      return
    }
    const headers = ['Order Number', 'Customer', 'Email', 'Phone', 'Total', 'Status', 'Payment Method', 'Items', 'Date']
    const rows = filteredOrders.map((o) => [
      o.order_number || '',
      o.customer_name || o.user_email || '',
      o.customer_email || o.user_email || '',
      o.shipping_address?.phone || '',
      Number(o.total || 0).toFixed(2),
      o.status || '',
      (o.payment_method || 'cash_on_delivery').replace(/_/g, ' '),
      (o.items?.length || 0) + ' item(s)',
      o.created_at ? new Date(o.created_at).toLocaleString() : '',
    ])
    const csvContent = [headers, ...rows].map((row) =>
      row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')
    ).join('\n')
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `orders-export-${new Date().toISOString().slice(0, 10)}.csv`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  const metrics = useMemo(() => ({
    total: orders.length,
    revenue: orders.reduce((sum, order) => sum + Number(order.total || 0), 0),
    processing: orders.filter((order) => ['processing', 'packed', 'pending'].includes(String(order.status || '').toLowerCase())).length,
  }), [orders])

  const allVisibleSelected = filteredOrders.length > 0 && filteredOrders.every((o) => selectedIds.includes(o.id))
  const someSelected = selectedIds.length > 0

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedIds((ids) => ids.filter((id) => !filteredOrders.some((o) => o.id === id)))
    } else {
      const visibleIds = filteredOrders.map((o) => o.id)
      setSelectedIds((ids) => Array.from(new Set([...ids, ...visibleIds])))
    }
  }

  const toggleSelectOne = (id) => {
    setSelectedIds((ids) => ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id])
  }

  const copyOrderNumber = (num) => {
    navigator.clipboard.writeText(num || '').then(() => {
      setCopiedOrderNum(true)
      setTimeout(() => setCopiedOrderNum(false), 2000)
    })
  }

  const printOrder = (order) => {
    const items = order.items || []
    const addr = order.shipping_address || {}
    const addressLines = [
      addr.firstName && addr.lastName ? `${addr.firstName} ${addr.lastName}` : order.customer_name,
      addr.address, addr.city, addr.state, addr.zipCode, addr.country, addr.phone,
    ].filter(Boolean).join(', ')
    const html = `<!DOCTYPE html><html><head><title>Order ${order.order_number}</title>
<style>body{font-family:Arial,sans-serif;font-size:13px;color:#111;padding:24px;max-width:700px;margin:0 auto}
h1{font-size:18px;margin-bottom:2px}
.meta{color:#666;font-size:11px;margin-bottom:16px}
table{width:100%;border-collapse:collapse;margin:10px 0}
th,td{text-align:left;padding:6px 8px;border-bottom:1px solid #e5e7eb;font-size:12px}
th{background:#f3f4f6;font-weight:600}
.total-row td{font-weight:700;border-top:2px solid #111}
.section{margin-top:14px}
.section h3{font-size:11px;text-transform:uppercase;letter-spacing:0.08em;color:#666;margin:0 0 4px}
@media print{button{display:none}}</style></head><body>
<h1>Order ${order.order_number}</h1>
<div class="meta">Placed: ${order.created_at ? new Date(order.created_at).toLocaleString() : 'N/A'} &bull; Status: ${order.status || 'N/A'} &bull; Payment: ${(order.payment_method || 'cash_on_delivery').replace(/_/g, ' ')}</div>
<div class="section"><h3>Customer</h3><p>${order.customer_name || order.user_email || 'N/A'} &bull; ${order.customer_email || order.user_email || 'N/A'}</p></div>
<div class="section"><h3>Ship To</h3><p>${addressLines || 'N/A'}</p></div>
<div class="section"><h3>Items (${items.length})</h3>
<table><thead><tr><th>Item</th><th>Qty</th><th>Unit Price</th><th>Line Total</th></tr></thead><tbody>
${items.map((i) => `<tr><td>${i.name || ''}</td><td>${resolveQty(i)}</td><td>${formatMoney(i.price)}</td><td>${formatMoney(resolveLineTotal(i))}</td></tr>`).join('')}
</tbody><tfoot>
<tr><td colspan="3" style="text-align:right;padding-right:16px">Subtotal</td><td>${formatMoney(order.subtotal)}</td></tr>
<tr><td colspan="3" style="text-align:right;padding-right:16px">Shipping</td><td>${formatMoney(order.shipping)}</td></tr>
<tr><td colspan="3" style="text-align:right;padding-right:16px">Tax</td><td>${formatMoney(order.tax)}</td></tr>
<tr class="total-row"><td colspan="3" style="text-align:right;padding-right:16px">Total</td><td>${formatMoney(order.total)}</td></tr>
</tfoot></table></div>
${order.admin_note ? `<div class="section"><h3>Admin Note</h3><p>${order.admin_note}</p></div>` : ''}
</body></html>`
    const w = window.open('', '_blank', 'width=760,height=680')
    if (!w) return
    w.document.write(html)
    w.document.close()
    w.focus()
    setTimeout(() => w.print(), 300)
  }

  if (loading) {
    return <div className="flex items-center justify-center py-20"><Loader size={24} className="animate-spin text-orange-500" /></div>
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Orders</h1>
          <p className="text-sm text-gray-500">Review every order, update fulfillment status, and inspect full order details.</p>
        </div>
        {canExport ? (
          <button
            onClick={exportCSV}
            className="inline-flex items-center gap-2 rounded-lg bg-orange-500 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-600 transition shrink-0"
          >
            <Download size={16} />
            Export CSV
          </button>
        ) : null}
      </div>

      {authMode !== 'supabase' ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          You are in local admin mode. Live storefront orders and notification counters only sync when the admin app is signed in with the real Supabase admin account.
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-gray-200 bg-white p-5">
          <p className="text-sm text-gray-500">Total orders</p>
          <p className="mt-2 text-2xl font-bold text-gray-800">{metrics.total}</p>
        </div>
        <div className="rounded-xl border border-gray-200 bg-white p-5">
          <p className="text-sm text-gray-500">Order revenue</p>
          <p className="mt-2 text-2xl font-bold text-gray-800">{formatMoney(metrics.revenue)}</p>
        </div>
        <div className="rounded-xl border border-gray-200 bg-white p-5">
          <p className="text-sm text-gray-500">Needs attention</p>
          <p className="mt-2 text-2xl font-bold text-gray-800">{metrics.processing}</p>
        </div>
      </div>

      {/* Search & Refresh bar */}
      <div className="bg-white rounded-xl border border-gray-200 p-4 flex flex-col gap-3 sm:flex-row">
        <div className="flex items-center gap-2 border border-gray-300 rounded-lg px-3 py-2 flex-1 max-w-md">
          <Search size={18} className="text-gray-400" />
          <input
            type="text"
            placeholder="Search by order ID or customer..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="flex-1 outline-none text-sm"
          />
        </div>
        <button
          onClick={fetchOrders}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
        >
          <RefreshCw size={16} />
          Refresh
        </button>
      </div>

      {/* Quick filter pills */}
      <div className="flex flex-wrap gap-2">
        {QUICK_FILTERS.map((f) => (
          <button
            key={f.key}
            onClick={() => setQuickFilter(f.key)}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold transition border ${
              quickFilter === f.key
                ? 'bg-orange-500 text-white border-orange-500'
                : 'bg-white text-gray-600 border-gray-300 hover:border-orange-400 hover:text-orange-500'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {error ? <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div> : null}

      {/* Bulk action bar */}
      {someSelected && canEdit && (
        <div className="sticky top-4 z-10 flex items-center gap-3 rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 shadow-md flex-wrap">
          <span className="text-sm font-semibold text-orange-700">{selectedIds.length} order{selectedIds.length !== 1 ? 's' : ''} selected</span>
          <select
            value={bulkStatus}
            onChange={(e) => setBulkStatus(e.target.value)}
            className="rounded-lg border border-orange-300 bg-white px-3 py-1.5 text-sm outline-none focus:border-orange-500"
          >
            <option value="pending">Pending</option>
            <option value="processing">Processing</option>
            <option value="packed">Packed</option>
            <option value="shipped">Shipped</option>
            <option value="delivered">Delivered</option>
            <option value="cancelled">Cancelled</option>
          </select>
          <button
            onClick={bulkUpdateStatus}
            disabled={bulkSaving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-orange-500 px-4 py-1.5 text-sm font-semibold text-white hover:bg-orange-600 disabled:opacity-60 transition"
          >
            {bulkSaving ? <Loader size={14} className="animate-spin" /> : <Check size={14} />}
            Apply
          </button>
          <button
            onClick={() => setSelectedIds([])}
            className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-50 transition"
          >
            Clear
          </button>
        </div>
      )}

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 text-left text-gray-500">
                <th className="px-4 py-3">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={toggleSelectAll}
                    className="accent-orange-500 w-4 h-4 cursor-pointer"
                  />
                </th>
                <th className="px-6 py-3 font-semibold">Order</th>
                <th className="px-6 py-3 font-semibold">Customer</th>
                <th className="px-6 py-3 font-semibold">Items</th>
                <th className="px-6 py-3 font-semibold">Total</th>
                <th className="px-6 py-3 font-semibold">Status</th>
                <th className="px-6 py-3 font-semibold">Payment</th>
                <th className="px-6 py-3 font-semibold">Date</th>
                <th className="px-6 py-3 font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-6 py-10 text-center text-gray-400 text-sm">No orders found.</td>
                </tr>
              ) : filteredOrders.map((order) => {
                const nextStatus = getNextStatus(order.status)
                const nextLabel = getNextStatusLabel(order.status)
                const isSelected = selectedIds.includes(order.id)
                return (
                  <tr key={order.id} className={`border-t border-gray-100 hover:bg-gray-50 ${isSelected ? 'bg-orange-50' : ''}`}>
                    <td className="px-4 py-4">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelectOne(order.id)}
                        className="accent-orange-500 w-4 h-4 cursor-pointer"
                      />
                    </td>
                    <td className="px-6 py-4 font-semibold text-gray-800">{order.order_number}</td>
                    <td className="px-6 py-4">
                      <p className="text-gray-800">{order.customer_name || order.user_email || 'Unknown customer'}</p>
                      <p className="text-xs text-gray-400">{order.customer_email || order.user_email || 'No email'}</p>
                    </td>
                    <td className="px-6 py-4 text-gray-600">{order.items?.length || 0} item(s)</td>
                    <td className="px-6 py-4 font-semibold">{formatMoney(order.total)}</td>
                    <td className="px-6 py-4">
                      <select
                        value={order.status || 'processing'}
                        disabled={savingStatus === order.id || !canEdit}
                        onChange={(e) => updateOrderStatus(order.id, e.target.value)}
                        className={`text-xs font-semibold px-2 py-1 rounded-full capitalize border-0 outline-none bg-transparent ${canEdit ? 'cursor-pointer' : 'cursor-not-allowed opacity-70'} ${statusColors[order.status] || statusColors.processing}`}
                      >
                        <option value="pending">Pending</option>
                        <option value="processing">Processing</option>
                        <option value="packed">Packed</option>
                        <option value="shipped">Shipped</option>
                        <option value="delivered">Delivered</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`text-xs font-semibold px-2 py-1 rounded-full capitalize ${paymentColors[order.payment_status] || paymentColors.pending}`}>{order.payment_status || 'pending'}</span>
                      <div className="mt-1 text-xs text-gray-400">{(order.payment_method || 'cash_on_delivery').replace(/_/g, ' ')}</div>
                    </td>
                    <td className="px-6 py-4 text-gray-500">{order.created_at ? new Date(order.created_at).toLocaleDateString() : 'N/A'}</td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <button
                          onClick={() => setSelectedOrder(order)}
                          className="p-1.5 text-gray-400 hover:text-orange-500 hover:bg-orange-50 rounded-lg transition"
                          title="View details"
                        >
                          <Eye size={16} />
                        </button>
                        {canEdit && nextStatus && nextLabel && (
                          <button
                            onClick={() => updateOrderStatus(order.id, nextStatus)}
                            disabled={savingStatus === order.id}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-semibold bg-gray-100 text-gray-600 hover:bg-orange-100 hover:text-orange-700 transition disabled:opacity-50"
                            title={`Mark as ${nextLabel}`}
                          >
                            {savingStatus === order.id ? <Loader size={11} className="animate-spin" /> : null}
                            {nextLabel}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {selectedOrder && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-5xl max-h-[92vh] overflow-y-auto shadow-xl">
            {/* Modal header */}
            <div className="flex items-center justify-between px-6 py-4 border-b">
              <div>
                <h2 className="text-lg font-bold text-gray-800">Order {selectedOrder.order_number}</h2>
                <p className="text-sm text-gray-500">Placed {selectedOrder.created_at ? new Date(selectedOrder.created_at).toLocaleString() : 'N/A'}</p>
              </div>
              <div className="flex items-center gap-2">
                {/* Quick action buttons */}
                <button
                  onClick={() => copyOrderNumber(selectedOrder.order_number)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-300 text-xs font-semibold text-gray-600 hover:bg-gray-50 transition"
                  title="Copy Order #"
                >
                  {copiedOrderNum ? <ClipboardCheck size={14} className="text-green-500" /> : <Clipboard size={14} />}
                  {copiedOrderNum ? 'Copied!' : 'Copy Order #'}
                </button>
                <button
                  onClick={() => printOrder(selectedOrder)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-300 text-xs font-semibold text-gray-600 hover:bg-gray-50 transition"
                  title="Print order summary"
                >
                  <Printer size={14} />
                  Print
                </button>
                {canEdit && selectedOrder.status !== 'packed' && selectedOrder.status !== 'shipped' && selectedOrder.status !== 'delivered' && selectedOrder.status !== 'cancelled' && (
                  <button
                    onClick={() => updateOrderStatus(selectedOrder.id, 'packed')}
                    disabled={savingStatus === selectedOrder.id}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-blue-300 bg-blue-50 text-xs font-semibold text-blue-700 hover:bg-blue-100 transition disabled:opacity-50"
                  >
                    <Archive size={14} />
                    Mark Packed
                  </button>
                )}
                {canEdit && (selectedOrder.status === 'packed' || selectedOrder.status === 'processing' || selectedOrder.status === 'pending') && selectedOrder.status !== 'shipped' && selectedOrder.status !== 'delivered' && (
                  <button
                    onClick={() => updateOrderStatus(selectedOrder.id, 'shipped')}
                    disabled={savingStatus === selectedOrder.id}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-purple-300 bg-purple-50 text-xs font-semibold text-purple-700 hover:bg-purple-100 transition disabled:opacity-50"
                  >
                    <Truck size={14} />
                    Mark Shipped
                  </button>
                )}
                {canEdit && selectedOrder.status !== 'delivered' && selectedOrder.status !== 'cancelled' && (
                  <button
                    onClick={() => updateOrderStatus(selectedOrder.id, 'delivered')}
                    disabled={savingStatus === selectedOrder.id}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-green-300 bg-green-50 text-xs font-semibold text-green-700 hover:bg-green-100 transition disabled:opacity-50"
                  >
                    <CheckCheck size={14} />
                    Mark Delivered
                  </button>
                )}
                <button onClick={() => setSelectedOrder(null)} className="text-gray-400 hover:text-gray-600 ml-1">
                  <X size={20} />
                </button>
              </div>
            </div>

            <div className="px-6 pt-5 pb-2">
              <OrderTimeline status={selectedOrder.status} />
            </div>

            <div className="grid gap-6 p-6 lg:grid-cols-[1.3fr_0.9fr]">
              <div className="space-y-6">
                {/* Items */}
                <section className="rounded-xl border border-gray-200 p-4">
                  <div className="mb-4 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-2 text-gray-800 font-semibold">
                      <ShoppingBag size={18} className="text-orange-500" />
                      Items ordered
                    </div>
                    <div className="text-sm text-gray-500">{selectedOrder.items?.length || 0} items</div>
                  </div>
                  <div className="space-y-3">
                    {selectedOrder.items?.map((item, index) => (
                      <div key={index} className="flex gap-4 rounded-xl border border-gray-200 p-3">
                        <div className="h-16 w-16 overflow-hidden rounded-lg bg-gray-100 shrink-0">
                          {item.image ? <img src={item.image} alt="" className="h-full w-full object-cover" /> : null}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-gray-800">{item.name}</p>
                          <p className="text-sm text-gray-500">Qty: {resolveQty(item)} x {formatMoney(item.price)}</p>
                          {item.category ? <p className="text-xs text-gray-400 mt-1">{item.category}</p> : null}
                        </div>
                        <div className="font-semibold text-gray-800">{formatMoney(resolveLineTotal(item))}</div>
                      </div>
                    ))}
                  </div>
                </section>

                {/* Shipping address */}
                <section className="rounded-xl border border-gray-200 p-4">
                  <div className="mb-4 flex items-center gap-2 text-gray-800 font-semibold">
                    <MapPin size={18} className="text-orange-500" />
                    Shipping address
                  </div>
                  <div className="text-sm text-gray-600 leading-7">
                    {[
                      selectedOrder.shipping_address?.firstName && selectedOrder.shipping_address?.lastName
                        ? `${selectedOrder.shipping_address.firstName} ${selectedOrder.shipping_address.lastName}`
                        : selectedOrder.customer_name,
                      selectedOrder.shipping_address?.address,
                      selectedOrder.shipping_address?.city,
                      selectedOrder.shipping_address?.state,
                      selectedOrder.shipping_address?.zipCode,
                      selectedOrder.shipping_address?.country,
                      selectedOrder.shipping_address?.phone,
                    ].filter(Boolean).map((line) => <div key={line}>{line}</div>)}
                  </div>
                </section>

                {/* Admin note */}
                <section className="rounded-xl border border-gray-200 p-4">
                  <div className="mb-3 flex items-center gap-2 text-gray-800 font-semibold">
                    <Clipboard size={18} className="text-orange-500" />
                    Admin Note
                  </div>
                  <textarea
                    value={adminNote}
                    onChange={(e) => setAdminNote(e.target.value)}
                    disabled={!canEdit}
                    rows={3}
                    placeholder="Add an internal note about this order..."
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-orange-500 resize-none disabled:bg-gray-100"
                  />
                  <div className="mt-2 flex items-center gap-2">
                    {canEdit ? (
                      <button
                        onClick={() => saveAdminNote(selectedOrder.id, adminNote)}
                        disabled={savingNote}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-orange-500 px-4 py-1.5 text-sm font-semibold text-white hover:bg-orange-600 disabled:opacity-60 transition"
                      >
                        {savingNote ? <Loader size={13} className="animate-spin" /> : <Check size={13} />}
                        Save Note
                      </button>
                    ) : null}
                    {noteSaved && (
                      <span className="text-xs text-green-600 font-semibold flex items-center gap-1">
                        <Check size={12} /> Saved
                      </span>
                    )}
                  </div>
                </section>
              </div>

              <div className="space-y-6">
                {/* Fulfillment */}
                <section className="rounded-xl border border-gray-200 p-4">
                  <div className="mb-4 flex items-center gap-2 text-gray-800 font-semibold">
                    <Package size={18} className="text-orange-500" />
                    Fulfillment
                  </div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">Order Status</label>
                  <select
                    value={selectedOrder.status || 'processing'}
                    disabled={savingStatus === selectedOrder.id || !canEdit}
                    onChange={(e) => updateOrderStatus(selectedOrder.id, e.target.value)}
                    className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-sm outline-none focus:border-orange-500 bg-white disabled:bg-gray-100"
                  >
                    <option value="pending">Pending</option>
                    <option value="processing">Processing</option>
                    <option value="packed">Packed</option>
                    <option value="shipped">Shipped</option>
                    <option value="delivered">Delivered</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <span className={`text-xs font-semibold px-2 py-1 rounded-full capitalize ${statusColors[selectedOrder.status] || statusColors.processing}`}>{selectedOrder.status || 'processing'}</span>
                    <span className={`text-xs font-semibold px-2 py-1 rounded-full capitalize ${paymentColors[selectedOrder.payment_status] || paymentColors.pending}`}>{selectedOrder.payment_status || 'pending'}</span>
                  </div>
                </section>

                {/* Customer & Payment */}
                <section className="rounded-xl border border-gray-200 p-4">
                  <div className="mb-4 flex items-center gap-2 text-gray-800 font-semibold">
                    <User size={18} className="text-orange-500" />
                    Customer & Payment
                  </div>
                  <div className="space-y-2 text-sm text-gray-600">
                    <div><span className="font-semibold text-gray-800">Name:</span> {selectedOrder.customer_name || 'N/A'}</div>
                    <div className="flex items-start gap-1">
                      <span className="font-semibold text-gray-800">Email:</span>
                      <span className="break-all">{selectedOrder.customer_email || selectedOrder.user_email || 'N/A'}</span>
                    </div>
                    <div><span className="font-semibold text-gray-800">Payment Method:</span> {(selectedOrder.payment_method || 'cash_on_delivery').replace(/_/g, ' ')}</div>
                    <div><span className="font-semibold text-gray-800">Shipping Method:</span> {(selectedOrder.shipping_method || 'standard').replace(/_/g, ' ')}</div>
                    <div><span className="font-semibold text-gray-800">Estimated Delivery:</span> {selectedOrder.estimated_delivery || 'N/A'}</div>
                  </div>
                </section>

                {/* Order Summary */}
                <section className="rounded-xl border border-gray-200 p-4">
                  <h3 className="mb-4 font-semibold text-gray-800">Order Summary</h3>
                  <div className="space-y-3 text-sm text-gray-600">
                    <div className="flex items-center justify-between">
                      <span>Subtotal</span>
                      <strong className="text-gray-800">{formatMoney(selectedOrder.subtotal)}</strong>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Shipping</span>
                      <strong className="text-gray-800">{formatMoney(selectedOrder.shipping)}</strong>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Tax</span>
                      <strong className="text-gray-800">{formatMoney(selectedOrder.tax)}</strong>
                    </div>
                    <div className="flex items-center justify-between border-t pt-3">
                      <span className="font-semibold text-gray-800">Total</span>
                      <strong className="text-lg text-orange-500">{formatMoney(selectedOrder.total)}</strong>
                    </div>
                  </div>
                </section>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default Orders
