import { useState, useEffect } from 'react'
import { TrendingUp, TrendingDown, Calendar } from 'lucide-react'
import { supabase } from '../lib/supabase'

export const Analytics = () => {
  const [chartData, setChartData] = useState([])
  const [timeRange, setTimeRange] = useState('7d')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetchAnalyticsData()
  }, [timeRange])

  const fetchAnalyticsData = async () => {
    setLoading(true)
    try {
      const { data: orders } = await supabase
        .from('orders')
        .select('total, created_at, status')
        .order('created_at', { ascending: true })

      const data = processChartData(orders || [], timeRange)
      setChartData(data)
    } catch (error) {
      console.error('Error fetching analytics:', error)
    }
    setLoading(false)
  }

  const processChartData = (orders, range) => {
    const days = range === '7d' ? 7 : range === '30d' ? 30 : 365
    const data = {}

    const startDate = new Date()
    startDate.setDate(startDate.getDate() - days)

    for (let i = 0; i < days; i++) {
      const date = new Date(startDate)
      date.setDate(date.getDate() + i)
      const dateStr = date.toISOString().split('T')[0]
      data[dateStr] = 0
    }

    orders.forEach(order => {
      const dateStr = new Date(order.created_at).toISOString().split('T')[0]
      if (data.hasOwnProperty(dateStr)) {
        data[dateStr] += Number(order.total)
      }
    })

    return Object.entries(data).map(([date, revenue]) => ({
      date: new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      revenue: parseFloat(revenue.toFixed(2))
    }))
  }

  const totalRevenue = chartData.reduce((sum, d) => sum + d.revenue, 0)
  const avgRevenue = totalRevenue / chartData.length
  const maxRevenue = Math.max(...chartData.map(d => d.revenue))
  const trend = chartData.length > 1 ? chartData[chartData.length - 1].revenue - chartData[0].revenue : 0

  const getMaxHeight = () => {
    return maxRevenue > 0 ? maxRevenue : 1000
  }

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-lg font-bold text-gray-800">Revenue Trends</h2>
          <p className="text-sm text-gray-500">Track your sales performance over time</p>
        </div>
        <select
          value={timeRange}
          onChange={(e) => setTimeRange(e.target.value)}
          className="border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none focus:border-orange-500"
        >
          <option value="7d">Last 7 days</option>
          <option value="30d">Last 30 days</option>
          <option value="365d">Last year</option>
        </select>
      </div>

      {loading ? (
        <div className="h-64 bg-gray-50 rounded-lg flex items-center justify-center">
          <span className="text-gray-500">Loading chart...</span>
        </div>
      ) : (
        <>
          <div className="mb-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <p className="text-sm text-gray-500">Total Revenue</p>
                <p className="text-3xl font-bold text-gray-800">${totalRevenue.toFixed(2)}</p>
              </div>
              <div className="text-right">
                <p className="text-sm text-gray-500">Average Daily</p>
                <p className="text-2xl font-bold text-blue-600">${avgRevenue.toFixed(2)}</p>
              </div>
            </div>
          </div>

          <div className="bg-gray-50 p-4 rounded-lg">
            <div className="flex items-end justify-between h-64 gap-1">
              {chartData.map((item, idx) => (
                <div
                  key={idx}
                  className="flex-1 flex flex-col items-center group"
                >
                  <div
                    className="w-full bg-gradient-to-t from-orange-500 to-orange-400 rounded-t transition-opacity hover:opacity-75"
                    style={{
                      height: `${(item.revenue / getMaxHeight()) * 100}%`,
                      minHeight: item.revenue > 0 ? '4px' : '0'
                    }}
                    title={`$${item.revenue}`}
                  />
                  <p className="text-xs text-gray-500 mt-2">{item.date}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4 mt-6">
            <div className="bg-gradient-to-br from-green-50 to-green-100 p-4 rounded-lg border border-green-200">
              <div className="flex items-center gap-2 mb-2">
                <TrendingUp size={16} className="text-green-600" />
                <p className="text-xs text-gray-600">Trend</p>
              </div>
              <p className="text-2xl font-bold text-green-700">${trend.toFixed(2)}</p>
            </div>
            <div className="bg-gradient-to-br from-blue-50 to-blue-100 p-4 rounded-lg border border-blue-200">
              <p className="text-xs text-gray-600 mb-2">Peak Day</p>
              <p className="text-2xl font-bold text-blue-700">${Math.max(...chartData.map(d => d.revenue)).toFixed(0)}</p>
            </div>
            <div className="bg-gradient-to-br from-purple-50 to-purple-100 p-4 rounded-lg border border-purple-200">
              <p className="text-xs text-gray-600 mb-2">Days Active</p>
              <p className="text-2xl font-bold text-purple-700">{chartData.filter(d => d.revenue > 0).length}</p>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
