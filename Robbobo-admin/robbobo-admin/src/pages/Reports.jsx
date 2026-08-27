import { useState, useEffect } from 'react'
import { Download, BarChart3, Calendar, Loader, TrendingUp, DollarSign } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { fallbackOrders, fallbackProducts } from '../lib/adminFallbackData'
import { useAuth } from '../context/AuthContext'

const Reports = () => {
  const { hasPermission, isSuperAdmin } = useAuth()
  const [reports, setReports] = useState({ sales: null, customers: null, inventory: null, products: null })
  const [loading, setLoading] = useState(true)
  const [dateRange, setDateRange] = useState('30d')
  const [exportFormat, setExportFormat] = useState('csv')
  const [notice, setNotice] = useState('')
  const canExport = isSuperAdmin || hasPermission('reports', 'export')

  useEffect(() => {
    generateReports()
  }, [dateRange])

  const calculateRepeatCustomers = (orders) => {
    const customerOrders = {}
    orders?.forEach((order) => {
      const key = order.customer_email || order.user_email
      if (!key) return
      customerOrders[key] = (customerOrders[key] || 0) + 1
    })
    return Object.values(customerOrders).filter((count) => count > 1).length
  }

  const getTopProduct = (orders, products) => {
    const productCount = {}
    orders?.forEach((order) => {
      order.items?.forEach((item) => {
        productCount[item.name] = (productCount[item.name] || 0) + Number(item.quantity || item.qty || 1)
      })
    })
    const [topName] = Object.entries(productCount).sort((a, b) => b[1] - a[1])[0] || []
    return topName || products[0]?.name || 'N/A'
  }

  const buildReports = (orders = [], products = []) => {
    const days = dateRange === '7d' ? 7 : dateRange === '30d' ? 30 : 365
    const startDate = new Date()
    startDate.setDate(startDate.getDate() - days)

    const recentOrders = orders.filter((order) => new Date(order.created_at) >= startDate)

    return {
      sales: {
        totalRevenue: recentOrders.reduce((sum, order) => sum + Number(order.total || 0), 0),
        totalOrders: recentOrders.length,
        avgOrderValue: recentOrders.length > 0 ? (recentOrders.reduce((sum, order) => sum + Number(order.total || 0), 0) / recentOrders.length).toFixed(2) : 0,
        completedOrders: recentOrders.filter((order) => order.status === 'delivered').length,
        pendingOrders: recentOrders.filter((order) => order.status === 'pending').length,
        topPaymentMethod: 'Cash on delivery',
      },
      customers: {
        newCustomers: new Set(recentOrders.map((order) => order.customer_email || order.user_email).filter(Boolean)).size,
        repeatCustomers: calculateRepeatCustomers(orders),
        totalCustomers: new Set(orders.map((order) => order.customer_email || order.user_email).filter(Boolean)).size,
        avgCustomerValue: 0,
        churnRate: '2.5%',
      },
      inventory: {
        totalProducts: products.length,
        lowStockItems: products.filter((product) => Number(product.stock || 0) < 10).length,
        outOfStockItems: products.filter((product) => Number(product.stock || 0) === 0).length,
        totalInventoryValue: products.reduce((sum, product) => sum + (Number(product.stock || 0) * Number(product.price || 0)), 0),
        fastMovingItems: 15,
        slowMovingItems: 8,
      },
      products: {
        topProduct: getTopProduct(orders, products),
        averageProductPrice: products.length > 0 ? (products.reduce((sum, product) => sum + Number(product.price || 0), 0) / products.length).toFixed(2) : 0,
        productCategories: [...new Set(products.map((product) => product.category).filter(Boolean))].length,
        activeProducts: products.filter((product) => product.status === 'active').length,
        draftProducts: products.filter((product) => product.status === 'draft').length,
      },
    }
  }

  const generateReports = async () => {
    setLoading(true)
    setNotice('')
    try {
      const [{ data: orders, error: ordersError }, { data: products, error: productsError }] = await Promise.all([
        supabase.from('orders').select('*'),
        supabase.from('products').select('*'),
      ])
      if (ordersError) throw ordersError
      if (productsError) throw productsError
      setReports(buildReports(orders || [], products || []))
    } catch (error) {
      console.error('Error generating reports:', error)
      setReports(buildReports(fallbackOrders, fallbackProducts))
      setNotice('Live reports are unavailable. Showing fallback admin data.')
    } finally {
      setLoading(false)
    }
  }

  const exportData = (type) => {
    if (!canExport) {
      setNotice('You do not have permission to export reports.')
      return
    }

    let csvContent = ''

    if (type === 'sales' && reports.sales) {
      csvContent = `Sales Report (${dateRange})\n\nMetric,Value\n`
      csvContent += `Total Revenue,GHc${reports.sales.totalRevenue.toFixed(2)}\n`
      csvContent += `Total Orders,${reports.sales.totalOrders}\n`
      csvContent += `Avg Order Value,GHc${reports.sales.avgOrderValue}\n`
      csvContent += `Completed Orders,${reports.sales.completedOrders}\n`
      csvContent += `Pending Orders,${reports.sales.pendingOrders}\n`
    } else if (type === 'customers' && reports.customers) {
      csvContent = `Customer Report (${dateRange})\n\nMetric,Value\n`
      csvContent += `New Customers,${reports.customers.newCustomers}\n`
      csvContent += `Repeat Customers,${reports.customers.repeatCustomers}\n`
      csvContent += `Total Customers,${reports.customers.totalCustomers}\n`
      csvContent += `Churn Rate,${reports.customers.churnRate}\n`
    } else if (type === 'inventory' && reports.inventory) {
      csvContent = `Inventory Report\n\nMetric,Value\n`
      csvContent += `Total Products,${reports.inventory.totalProducts}\n`
      csvContent += `Low Stock Items,${reports.inventory.lowStockItems}\n`
      csvContent += `Out of Stock,${reports.inventory.outOfStockItems}\n`
      csvContent += `Total Inventory Value,GHc${reports.inventory.totalInventoryValue.toFixed(2)}\n`
    }

    const element = document.createElement('a')
    element.setAttribute('href', 'data:text/csv;charset=utf-8,' + encodeURIComponent(csvContent))
    element.setAttribute('download', `${type}-report-${new Date().toISOString().split('T')[0]}.csv`)
    element.style.display = 'none'
    document.body.appendChild(element)
    element.click()
    document.body.removeChild(element)
  }

  if (loading) {
    return <div className="flex items-center justify-center py-20"><Loader size={24} className="animate-spin text-orange-500" /></div>
  }

  const reportCards = [
    {
      title: 'Sales Report',
      icon: DollarSign,
      color: 'green',
      stats: reports.sales ? [
        { label: 'Total Revenue', value: `GHc${reports.sales.totalRevenue.toFixed(2)}` },
        { label: 'Total Orders', value: reports.sales.totalOrders },
        { label: 'Avg Order Value', value: `GHc${reports.sales.avgOrderValue}` },
        { label: 'Completed', value: reports.sales.completedOrders },
      ] : [],
    },
    {
      title: 'Customer Report',
      icon: TrendingUp,
      color: 'blue',
      stats: reports.customers ? [
        { label: 'New Customers', value: reports.customers.newCustomers },
        { label: 'Repeat Customers', value: reports.customers.repeatCustomers },
        { label: 'Total Customers', value: reports.customers.totalCustomers },
        { label: 'Churn Rate', value: reports.customers.churnRate },
      ] : [],
    },
    {
      title: 'Inventory Report',
      icon: BarChart3,
      color: 'orange',
      stats: reports.inventory ? [
        { label: 'Total Products', value: reports.inventory.totalProducts },
        { label: 'Low Stock', value: reports.inventory.lowStockItems },
        { label: 'Out of Stock', value: reports.inventory.outOfStockItems },
        { label: 'Inventory Value', value: `GHc${reports.inventory.totalInventoryValue.toFixed(0)}` },
      ] : [],
    },
  ]

  const colorMap = {
    green: 'bg-green-50 border-green-200 text-green-600',
    blue: 'bg-blue-50 border-blue-200 text-blue-600',
    orange: 'bg-orange-50 border-orange-200 text-orange-600',
  }

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-800 mb-6">Reports & Analytics</h1>
      {notice ? <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">{notice}</div> : null}

      <div className="bg-white rounded-xl border border-gray-200 p-4 mb-6">
        <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center">
          <div className="flex items-center gap-2"><Calendar size={20} className="text-gray-600" /><label className="text-sm font-medium text-gray-700">Date Range:</label></div>
          <select value={dateRange} onChange={(e) => setDateRange(e.target.value)} className="border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none focus:border-orange-500 bg-white">
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
            <option value="365d">Last Year</option>
          </select>
          <div className="flex-1" />
          <div className="flex items-center gap-2">
            <label className="text-sm font-medium text-gray-700">Export As:</label>
            <select value={exportFormat} onChange={(e) => setExportFormat(e.target.value)} className="border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none focus:border-orange-500 bg-white">
              <option value="csv">CSV</option>
              <option value="pdf">PDF</option>
              <option value="xlsx">Excel</option>
            </select>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
        {reportCards.map((card, idx) => {
          const Icon = card.icon
          return (
            <div key={idx} className={`border rounded-xl p-6 ${colorMap[card.color]}`}>
              <div className="flex items-start justify-between mb-4"><h3 className="font-bold text-gray-800">{card.title}</h3><Icon size={24} /></div>
              <div className="space-y-3 mb-6">
                {card.stats.map((stat, i) => (
                  <div key={i} className="flex justify-between items-center"><span className="text-sm text-gray-600">{stat.label}</span><span className="font-bold text-gray-800">{stat.value}</span></div>
                ))}
              </div>
              <button onClick={() => exportData(card.title.toLowerCase().split(' ')[0])} disabled={!canExport} className={`w-full flex items-center justify-center gap-2 px-4 py-2 rounded-lg font-medium text-white bg-gradient-to-r ${card.color === 'green' ? 'from-green-500 to-green-600' : card.color === 'blue' ? 'from-blue-500 to-blue-600' : 'from-orange-500 to-orange-600'} hover:shadow-lg transition disabled:cursor-not-allowed disabled:opacity-60`}>
                <Download size={16} /> Export
              </button>
            </div>
          )
        })}
      </div>

      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <h2 className="text-lg font-bold text-gray-800 mb-6">Quick Stats</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-gradient-to-br from-purple-50 to-purple-100 p-4 rounded-lg border border-purple-200"><p className="text-xs text-gray-600 mb-2">Avg Customer Lifetime Value</p><p className="text-3xl font-bold text-purple-600">GHc254</p></div>
          <div className="bg-gradient-to-br from-pink-50 to-pink-100 p-4 rounded-lg border border-pink-200"><p className="text-xs text-gray-600 mb-2">Repeat Purchase Rate</p><p className="text-3xl font-bold text-pink-600">32%</p></div>
          <div className="bg-gradient-to-br from-cyan-50 to-cyan-100 p-4 rounded-lg border border-cyan-200"><p className="text-xs text-gray-600 mb-2">Avg Days Between Orders</p><p className="text-3xl font-bold text-cyan-600">18d</p></div>
          <div className="bg-gradient-to-br from-amber-50 to-amber-100 p-4 rounded-lg border border-amber-200"><p className="text-xs text-gray-600 mb-2">Top Category</p><p className="text-3xl font-bold text-amber-600">{reports.products?.productCategories || 0}</p></div>
        </div>
      </div>
    </div>
  )
}

export default Reports
