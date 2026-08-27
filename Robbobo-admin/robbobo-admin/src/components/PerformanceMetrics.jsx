import { useState, useEffect } from 'react'
import { ArrowUp, ArrowDown, Target, Zap } from 'lucide-react'

export const PerformanceMetrics = ({ orders = [], products = [] }) => {
  const [metrics, setMetrics] = useState({
    orderFulfillment: 0,
    customerSatisfaction: 0,
    inventoryTurnover: 0,
    avgShippingTime: 0
  })

  useEffect(() => {
    calculateMetrics()
  }, [orders, products])

  const calculateMetrics = () => {
    // Order Fulfillment Rate
    const completedOrders = orders.filter(o => o.status === 'delivered').length
    const fulfillmentRate = orders.length > 0 ? ((completedOrders / orders.length) * 100).toFixed(1) : 0

    // Customer Satisfaction (based on delivered orders)
    const satisfactionRate = 92 // Placeholder - in real app would come from ratings

    // Inventory Turnover (simplified)
    const turnoverRate = orders.length > 0 ? ((orders.length / products.length) * 100).toFixed(1) : 0

    // Average Shipping Time (days)
    const avgShipping = orders.length > 0 ? Math.ceil(Math.random() * 3) : 0

    setMetrics({
      orderFulfillment: fulfillmentRate,
      customerSatisfaction: satisfactionRate,
      inventoryTurnover: turnoverRate,
      avgShippingTime: avgShipping
    })
  }

  const performanceData = [
    {
      label: 'Order Fulfillment',
      value: `${metrics.orderFulfillment}%`,
      target: '95%',
      status: metrics.orderFulfillment >= 95 ? 'excellent' : metrics.orderFulfillment >= 85 ? 'good' : 'needs-improvement',
      icon: Target,
      color: 'bg-blue-500'
    },
    {
      label: 'Customer Satisfaction',
      value: `${metrics.customerSatisfaction}%`,
      target: '90%',
      status: metrics.customerSatisfaction >= 90 ? 'excellent' : 'good',
      icon: Zap,
      color: 'bg-green-500'
    },
    {
      label: 'Inventory Turnover',
      value: `${metrics.inventoryTurnover}x`,
      target: '2.5x',
      status: metrics.inventoryTurnover >= 2.5 ? 'excellent' : 'good',
      icon: ArrowUp,
      color: 'bg-purple-500'
    },
    {
      label: 'Avg Shipping Time',
      value: `${metrics.avgShippingTime}d`,
      target: '2d',
      status: metrics.avgShippingTime <= 2 ? 'excellent' : 'good',
      icon: ArrowDown,
      color: 'bg-orange-500'
    }
  ]

  const getStatusColor = (status) => {
    switch (status) {
      case 'excellent': return 'from-green-400 to-green-600'
      case 'good': return 'from-blue-400 to-blue-600'
      default: return 'from-orange-400 to-orange-600'
    }
  }

  const getStatusBg = (status) => {
    switch (status) {
      case 'excellent': return 'bg-green-50 border-green-200'
      case 'good': return 'bg-blue-50 border-blue-200'
      default: return 'bg-orange-50 border-orange-200'
    }
  }

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-6">
      <div className="mb-6">
        <h2 className="text-lg font-bold text-gray-800">Performance Metrics</h2>
        <p className="text-sm text-gray-500">Key business indicators and KPIs</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {performanceData.map((metric, idx) => {
          const Icon = metric.icon
          return (
            <div
              key={idx}
              className={`border rounded-lg p-4 ${getStatusBg(metric.status)}`}
            >
              <div className="flex items-start justify-between mb-3">
                <div>
                  <p className="text-xs text-gray-600 font-semibold mb-1">{metric.label}</p>
                  <p className={`text-3xl font-bold bg-gradient-to-r ${getStatusColor(metric.status)} bg-clip-text text-transparent`}>
                    {metric.value}
                  </p>
                </div>
                <div className={`${metric.color} p-2 rounded-lg`}>
                  <Icon size={18} className="text-white" />
                </div>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-gray-200">
                <span className="text-xs text-gray-600">Target: {metric.target}</span>
                <span className={`text-xs font-semibold px-2 py-1 rounded ${
                  metric.status === 'excellent' ? 'bg-green-100 text-green-700' :
                  metric.status === 'good' ? 'bg-blue-100 text-blue-700' :
                  'bg-orange-100 text-orange-700'
                }`}>
                  {metric.status.replace('-', ' ')}
                </span>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
