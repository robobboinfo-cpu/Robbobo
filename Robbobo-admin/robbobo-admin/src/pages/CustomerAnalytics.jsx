import { useState, useEffect, useMemo } from 'react'
import { Download, Heart, Loader, ShoppingCart, TrendingUp, Users } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { fallbackOrders } from '../lib/adminFallbackData'
import { useAuth } from '../context/AuthContext'

const CustomerAnalytics = () => {
  const { hasPermission, isSuperAdmin } = useAuth()
  const [customers, setCustomers] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [sortBy, setSortBy] = useState('orders')
  const [selectedCustomer, setSelectedCustomer] = useState(null)
  const [notice, setNotice] = useState('')
  const canExport = isSuperAdmin || hasPermission('customerAnalytics', 'export')

  useEffect(() => {
    fetchCustomerAnalytics()
  }, [])

  useEffect(() => {
    setSelectedCustomer(null)
  }, [search, sortBy])

  const buildCustomers = (orders = []) => {
    const customerMap = {}

    orders.forEach((order) => {
      const email = order.customer_email || order.user_email || 'unknown@example.com'
      if (!customerMap[email]) {
        customerMap[email] = {
          email,
          name: order.customer_name || 'Customer',
          orders: 0,
          totalSpent: 0,
          avgOrderValue: 0,
          lastOrderDate: order.created_at,
          orderDates: [],
        }
      }
      customerMap[email].orders += 1
      customerMap[email].totalSpent += Number(order.total || 0)
      customerMap[email].orderDates.push(order.created_at)
    })

    return Object.values(customerMap)
      .map((customer) => ({
        ...customer,
        avgOrderValue: parseFloat((customer.totalSpent / customer.orders).toFixed(2)),
        lastOrderDate: new Date(customer.orderDates[customer.orderDates.length - 1]),
        frequency: calculateFrequency(customer.orderDates),
      }))
  }

  const fetchCustomerAnalytics = async () => {
    setLoading(true)
    setNotice('')
    try {
      const { data, error } = await supabase
        .from('orders')
        .select('customer_email, customer_name, total, status, created_at, user_email')

      if (error) throw error
      setCustomers(buildCustomers(data || []))
    } catch (error) {
      console.error('Error fetching customer analytics:', error)
      setCustomers(buildCustomers(fallbackOrders))
      setNotice('Live customer analytics are unavailable. Showing fallback admin data.')
    } finally {
      setLoading(false)
    }
  }

  const calculateFrequency = (dates) => {
    if (dates.length < 2) return 'New'
    const sortedDates = [...dates].sort((a, b) => new Date(a) - new Date(b))
    const intervals = []
    for (let i = 1; i < sortedDates.length; i += 1) {
      const diff = (new Date(sortedDates[i]) - new Date(sortedDates[i - 1])) / (1000 * 60 * 60 * 24)
      intervals.push(diff)
    }
    const avgInterval = intervals.reduce((a, b) => a + b, 0) / intervals.length
    if (avgInterval < 7) return 'Weekly'
    if (avgInterval < 30) return 'Monthly'
    if (avgInterval < 90) return 'Quarterly'
    return 'Occasional'
  }

  const filteredCustomers = useMemo(() => customers.filter((customer) =>
    customer.name.toLowerCase().includes(search.toLowerCase()) ||
    customer.email.toLowerCase().includes(search.toLowerCase())
  ).sort((a, b) => {
    if (sortBy === 'spent') return b.totalSpent - a.totalSpent
    if (sortBy === 'recent') return new Date(b.lastOrderDate) - new Date(a.lastOrderDate)
    return b.orders - a.orders
  }), [customers, search, sortBy])

  const stats = {
    totalCustomers: customers.length,
    totalRevenue: customers.reduce((sum, customer) => sum + customer.totalSpent, 0),
    avgOrderValue: customers.length > 0
      ? (customers.reduce((sum, customer) => sum + customer.totalSpent, 0) / Math.max(customers.reduce((sum, customer) => sum + customer.orders, 0), 1)).toFixed(2)
      : 0,
    topCustomer: filteredCustomers[0] || null,
  }

  const getCustomerSegment = (customer) => {
    if (!customer || customers.length === 0) return 'New'
    if (customer.totalSpent > (stats.totalRevenue / Math.max(customers.length, 1)) * 3) return 'VIP'
    if (customer.orders > 5) return 'Loyal'
    if (customer.orders === 1) return 'New'
    return 'Regular'
  }

  const getSegmentColor = (segment) => {
    switch (segment) {
      case 'VIP': return 'bg-purple-100 text-purple-700'
      case 'Loyal': return 'bg-green-100 text-green-700'
      case 'New': return 'bg-blue-100 text-blue-700'
      default: return 'bg-gray-100 text-gray-700'
    }
  }

  const exportCsv = () => {
    if (!canExport) {
      setNotice('You do not have permission to export customer analytics.')
      return
    }

    const headers = ['Name', 'Email', 'Orders', 'Total Spent', 'Average Order Value', 'Frequency', 'Segment', 'Last Order']
    const rows = filteredCustomers.map((customer) => [
      customer.name,
      customer.email,
      customer.orders,
      customer.totalSpent.toFixed(2),
      customer.avgOrderValue,
      customer.frequency,
      getCustomerSegment(customer),
      customer.lastOrderDate.toLocaleDateString(),
    ])
    const csv = [headers, ...rows].map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `customer-analytics-${new Date().toISOString().slice(0, 10)}.csv`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  if (loading) {
    return <div className="flex items-center justify-center py-20"><Loader size={24} className="animate-spin text-orange-500" /></div>
  }

  return (
    <div>
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-2xl font-bold text-gray-800">Customer Analytics</h1>
        {canExport ? (
          <button type="button" onClick={exportCsv} className="inline-flex items-center gap-2 rounded-lg bg-orange-500 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-600">
            <Download size={16} />
            Export CSV
          </button>
        ) : null}
      </div>
      {notice ? <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">{notice}</div> : null}

      <div className="grid grid-cols-1 gap-4 mb-8 sm:grid-cols-2 lg:grid-cols-4">
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <div className="flex items-center justify-between mb-3"><div className="bg-blue-500 w-10 h-10 rounded-lg flex items-center justify-center"><Users size={20} className="text-white" /></div></div>
          <p className="text-2xl font-bold text-gray-800">{stats.totalCustomers}</p>
          <p className="text-sm text-gray-500 mt-1">Total Customers</p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <div className="flex items-center justify-between mb-3"><div className="bg-green-500 w-10 h-10 rounded-lg flex items-center justify-center"><ShoppingCart size={20} className="text-white" /></div></div>
          <p className="text-2xl font-bold text-gray-800">GHc{stats.totalRevenue.toFixed(0)}</p>
          <p className="text-sm text-gray-500 mt-1">Total Revenue</p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <div className="flex items-center justify-between mb-3"><div className="bg-orange-500 w-10 h-10 rounded-lg flex items-center justify-center"><TrendingUp size={20} className="text-white" /></div></div>
          <p className="text-2xl font-bold text-gray-800">GHc{stats.avgOrderValue}</p>
          <p className="text-sm text-gray-500 mt-1">Avg Order Value</p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <div className="flex items-center justify-between mb-3"><div className="bg-purple-500 w-10 h-10 rounded-lg flex items-center justify-center"><Heart size={20} className="text-white" /></div></div>
          <p className="text-2xl font-bold text-gray-800">{stats.topCustomer?.orders || 0}</p>
          <p className="text-sm text-gray-500 mt-1">Top Customer Orders</p>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 p-4 mb-6">
        <div className="flex flex-col gap-3 sm:flex-row">
          <input type="text" placeholder="Search customers by name or email..." value={search} onChange={(e) => setSearch(e.target.value)} className="flex-1 border border-gray-300 rounded-lg px-4 py-2 text-sm outline-none focus:border-orange-500" />
          <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} className="border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none focus:border-orange-500 bg-white">
            <option value="orders">Sort by Orders</option>
            <option value="spent">Sort by Spending</option>
            <option value="recent">Sort by Recent</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {filteredCustomers.map((customer) => {
            const segment = getCustomerSegment(customer)
            return (
              <div key={customer.email} onClick={() => setSelectedCustomer(customer)} className="bg-white rounded-xl border border-gray-200 p-4 hover:shadow-md cursor-pointer transition">
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-2">
                      <h3 className="font-bold text-gray-800">{customer.name}</h3>
                      <span className={`text-xs font-semibold px-2 py-1 rounded-full ${getSegmentColor(segment)}`}>{segment}</span>
                    </div>
                    <p className="text-sm text-gray-600 mb-3">{customer.email}</p>
                    <div className="grid grid-cols-3 gap-4">
                      <div><p className="text-xs text-gray-500">Orders</p><p className="text-lg font-bold text-gray-800">{customer.orders}</p></div>
                      <div><p className="text-xs text-gray-500">Total Spent</p><p className="text-lg font-bold text-gray-800">GHc{customer.totalSpent.toFixed(0)}</p></div>
                      <div><p className="text-xs text-gray-500">Frequency</p><p className="text-lg font-bold text-gray-800">{customer.frequency}</p></div>
                    </div>
                  </div>
                </div>
              </div>
            )
          })}
        </div>

        {selectedCustomer && (
          <div className="bg-white rounded-xl border border-gray-200 p-6 h-fit sticky top-6">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-bold text-gray-800">Customer Details</h3>
              <button onClick={() => setSelectedCustomer(null)} className="text-gray-400 hover:text-gray-600">X</button>
            </div>

            <div className="space-y-4">
              <div><p className="text-xs text-gray-500 mb-1">Name</p><p className="text-sm font-semibold text-gray-800">{selectedCustomer.name}</p></div>
              <div><p className="text-xs text-gray-500 mb-1">Email</p><p className="text-sm font-semibold text-gray-800 break-all">{selectedCustomer.email}</p></div>
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-blue-50 p-3 rounded-lg"><p className="text-xs text-gray-600">Total Orders</p><p className="text-2xl font-bold text-blue-600">{selectedCustomer.orders}</p></div>
                <div className="bg-green-50 p-3 rounded-lg"><p className="text-xs text-gray-600">Total Spent</p><p className="text-2xl font-bold text-green-600">GHc{selectedCustomer.totalSpent.toFixed(2)}</p></div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-orange-50 p-3 rounded-lg"><p className="text-xs text-gray-600">Avg Order</p><p className="text-2xl font-bold text-orange-600">GHc{selectedCustomer.avgOrderValue}</p></div>
                <div className="bg-purple-50 p-3 rounded-lg"><p className="text-xs text-gray-600">Segment</p><p className="text-2xl font-bold text-purple-600">{getCustomerSegment(selectedCustomer)}</p></div>
              </div>
              <div><p className="text-xs text-gray-500 mb-1">Last Order</p><p className="text-sm font-semibold text-gray-800">{selectedCustomer.lastOrderDate.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}</p></div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default CustomerAnalytics
