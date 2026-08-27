import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { DollarSign, ShoppingBag, Package, Users, ArrowUpRight, Loader } from 'lucide-react'
import { supabase, supabaseConfigError } from '../lib/supabase'
import { fallbackOrders, fallbackProducts } from '../lib/adminFallbackData'
import { Analytics } from '../components/Analytics'
import { PerformanceMetrics } from '../components/PerformanceMetrics'
import { Notifications } from '../components/Notifications'
import { useAuth } from '../context/AuthContext'

const statusColors = {
  delivered: 'bg-green-100 text-green-700',
  shipped: 'bg-blue-100 text-blue-700',
  processing: 'bg-yellow-100 text-yellow-700',
  pending: 'bg-gray-100 text-gray-700',
  cancelled: 'bg-red-100 text-red-700',
}

const Dashboard = () => {
  const { authMode } = useAuth()
  const [stats, setStats] = useState({ revenue: 0, orders: 0, products: 0, customers: 0, growth: 0, lowStockItems: 0 })
  const [recentOrders, setRecentOrders] = useState([])
  const [topProducts, setTopProducts] = useState([])
  const [orders, setOrders] = useState([])
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    fetchData()
  }, [])

  const fetchData = async () => {
    setLoading(true)
    setError('')

    try {
      const [{ data: productsData, error: productsError }, { data: ordersData, error: ordersError }] = await Promise.all([
        supabase.from('products').select('*').order('created_at', { ascending: false }),
        supabase.from('orders').select('*').order('created_at', { ascending: false }),
      ])

      if (productsError) throw productsError
      if (ordersError) throw ordersError

      setProducts(productsData || [])
      setOrders(ordersData || [])

      const totalRevenue = ordersData?.reduce((sum, o) => o.payment_status === 'paid' ? sum + Number(o.total) : sum, 0) || 0
      const uniqueEmails = new Set(ordersData?.map(o => o.customer_email) || [])
      const lowStockCount = productsData?.filter(p => p.stock < 10).length || 0

      const thirtyDaysAgo = new Date()
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)
      const recentOrders = ordersData?.filter(o => new Date(o.created_at) >= thirtyDaysAgo) || []
      const growth = recentOrders.length > 0 ? ((recentOrders.length / (ordersData?.length || 1)) * 100).toFixed(1) : 0

      setStats({
        revenue: totalRevenue,
        orders: ordersData?.length || 0,
        products: productsData?.length || 0,
        customers: uniqueEmails.size,
        growth,
        lowStockItems: lowStockCount
      })

      setRecentOrders(ordersData?.slice(0, 5) || [])
      setTopProducts(productsData?.slice(0, 3) || [])
    } catch (caughtError) {
      console.error('Error fetching dashboard data:', caughtError)
      setError('Live dashboard data is unavailable right now. Showing fallback admin data.')
      const productsData = fallbackProducts
      const ordersData = fallbackOrders
      const totalRevenue = ordersData.reduce((sum, o) => o.payment_status === 'paid' ? sum + Number(o.total) : sum, 0)
      const uniqueEmails = new Set(ordersData.map(o => o.customer_email))
      const lowStockCount = productsData.filter(p => p.stock < 10).length

      setProducts(productsData)
      setOrders(ordersData)
      setStats({
        revenue: totalRevenue,
        orders: ordersData.length,
        products: productsData.length,
        customers: uniqueEmails.size,
        growth: 0,
        lowStockItems: lowStockCount,
      })
      setRecentOrders(ordersData.slice(0, 5))
      setTopProducts(productsData.slice(0, 3))
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return <div className="flex items-center justify-center py-20"><Loader size={24} className="animate-spin text-orange-500" /></div>
  }

  const statCards = [
    { label: 'Total Revenue', value: `GHc${stats.revenue.toFixed(2)}`, icon: DollarSign, color: 'bg-green-500', trend: '+12%', route: '/reports', helper: 'Open reports' },
    { label: 'Total Orders', value: stats.orders, icon: ShoppingBag, color: 'bg-blue-500', trend: `+${stats.growth}%`, route: '/orders', helper: 'Review orders' },
    { label: 'Products', value: stats.products, icon: Package, color: 'bg-orange-500', trend: 'Active', route: '/products', helper: 'Manage products' },
    { label: 'Customers', value: stats.customers, icon: Users, color: 'bg-purple-500', trend: '+8%', route: '/customers', helper: 'View customers' },
  ]

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-gray-800 mb-2">Dashboard</h1>
        <p className="text-gray-500">Welcome back! Here's your business overview.</p>
      </div>

      {error ? (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-800">
          {error}
        </div>
      ) : null}

      {authMode !== 'supabase' && !supabaseConfigError ? (
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 text-sm text-blue-800">
          You are signed in with the development admin account. Dashboard widgets still read live Supabase data here, but protected write actions may require the full Supabase admin login.
        </div>
      ) : null}

      {/* Main Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map(stat => {
          const Icon = stat.icon
          return (
            <Link
              key={stat.label}
              to={stat.route}
              aria-label={`${stat.helper}: ${stat.label}`}
              className="bg-white rounded-xl border border-gray-200 p-5 hover:shadow-md hover:border-orange-200 transition focus:outline-none focus:ring-2 focus:ring-orange-400"
            >
              <div className="flex items-center justify-between mb-3">
                <div className={`${stat.color} w-10 h-10 rounded-lg flex items-center justify-center`}>
                  <Icon size={20} className="text-white" />
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-green-600 bg-green-50 px-2 py-1 rounded">{stat.trend}</span>
                  <ArrowUpRight size={16} className="text-gray-400" />
                </div>
              </div>
              <p className="text-2xl font-bold text-gray-800">{stat.value}</p>
              <p className="text-sm text-gray-500 mt-1">{stat.label}</p>
              <p className="text-xs text-orange-500 font-semibold mt-3">{stat.helper}</p>
            </Link>
          )
        })}
      </div>

      {/* Analytics & Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <Analytics />
        </div>
        <div>
          <Notifications />
        </div>
      </div>

      {/* Performance Metrics */}
      <PerformanceMetrics orders={orders} products={products} />

      {/* Top Products & Recent Orders */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Top Products */}
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <h2 className="text-lg font-bold text-gray-800 mb-4">Top Products</h2>
          <div className="space-y-3">
            {topProducts.map((product, idx) => (
              <div key={product.id} className="flex items-center gap-3 pb-3 border-b last:border-b-0">
                <div className="bg-gradient-to-br from-orange-400 to-orange-600 w-10 h-10 rounded-lg flex items-center justify-center text-white font-bold">
                  {idx + 1}
                </div>
                <div className="flex-1">
                  <p className="font-semibold text-gray-800 text-sm">{product.name}</p>
                  <p className="text-xs text-gray-500">${product.price}</p>
                </div>
                <p className="text-xs font-bold text-gray-700 bg-blue-50 px-2 py-1 rounded">{product.stock} in stock</p>
              </div>
            ))}
          </div>
        </div>

        {/* Recent Orders */}
        <div className="lg:col-span-2 bg-white rounded-xl border border-gray-200 p-6">
          <h2 className="text-lg font-bold text-gray-800 mb-4">Recent Orders</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-gray-500 border-b">
                  <th className="pb-3 font-semibold">Order</th>
                  <th className="pb-3 font-semibold">Customer</th>
                  <th className="pb-3 font-semibold">Total</th>
                  <th className="pb-3 font-semibold">Status</th>
                  <th className="pb-3 font-semibold">Date</th>
                </tr>
              </thead>
              <tbody>
                {recentOrders.map(order => (
                  <tr key={order.id} className="border-b border-gray-50 hover:bg-gray-50">
                    <td className="py-3 font-semibold text-gray-800">{order.order_number}</td>
                    <td className="py-3">
                      <p className="text-gray-800 text-sm">{order.customer_name}</p>
                      <p className="text-xs text-gray-400">{order.customer_email}</p>
                    </td>
                    <td className="py-3 font-semibold">${Number(order.total).toFixed(2)}</td>
                    <td className="py-3">
                      <span className={`text-xs font-semibold px-2 py-1 rounded-full capitalize ${statusColors[order.status]}`}>
                        {order.status}
                      </span>
                    </td>
                    <td className="py-3 text-gray-500 text-sm">{new Date(order.created_at).toLocaleDateString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  )
}

export default Dashboard
