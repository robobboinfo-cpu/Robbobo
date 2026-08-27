import { useNavigate } from 'react-router-dom'
import { Bell, Eye, Mail, Package, RefreshCw } from 'lucide-react'
import { useNotifications } from '../context/NotificationsContext'

const formatRelativeTime = (value) => {
  const diff = Date.now() - new Date(value || 0).getTime()
  const minutes = Math.max(1, Math.floor(diff / 60000))
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  return `${days}d ago`
}

export const Notifications = () => {
  const { recentFeed, totalCount, error, refresh, markOrdersSeen, markContactsSeen, markVisitsSeen, markAllSeen } = useNotifications()
  const navigate = useNavigate()

  const goTo = (path, markFn) => {
    markFn()
    navigate(path)
  }

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-6">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <h2 className="text-lg font-bold text-gray-800">Recent Activity</h2>
          {totalCount > 0 && (
            <span className="text-xs font-bold bg-red-500 text-white px-2 py-0.5 rounded-full">{totalCount} new</span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button onClick={refresh} className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs font-semibold text-gray-600 hover:bg-gray-50">
            <RefreshCw size={13} />
            Refresh
          </button>
          {totalCount > 0 && (
            <button onClick={markAllSeen} className="inline-flex items-center gap-1 rounded-lg border border-orange-200 bg-orange-50 px-2.5 py-1.5 text-xs font-semibold text-orange-600 hover:bg-orange-100">
              Mark all read
            </button>
          )}
        </div>
      </div>

      {error ? (
        <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">{error}</div>
      ) : null}

      <div className="space-y-2">
        {recentFeed.length === 0 ? (
          <div className="flex flex-col items-center py-8 text-gray-400">
            <Bell size={24} className="mb-2 text-gray-300" />
            <p className="text-sm">No recent activity</p>
          </div>
        ) : (
          recentFeed.map((item) => {
            const isOrder = item._type === 'order'
            const isVisit = item._type === 'visit'
            const Icon = isOrder ? Package : isVisit ? Eye : Mail
            const markFn = isOrder ? markOrdersSeen : isVisit ? markVisitsSeen : markContactsSeen
            const path = isOrder ? '/orders' : isVisit ? '/customer-analytics' : '/contacts'

            return (
              <div
                key={`${item._type}-${item.id}`}
                onClick={() => goTo(path, markFn)}
                className={`flex items-start gap-3 rounded-xl border p-4 cursor-pointer transition ${
                  item._isRead
                    ? 'border-gray-100 bg-gray-50 opacity-70 hover:opacity-100 hover:bg-gray-100'
                    : isOrder
                    ? 'border-orange-200 bg-orange-50 hover:bg-orange-100'
                    : isVisit
                    ? 'border-emerald-200 bg-emerald-50 hover:bg-emerald-100'
                    : 'border-blue-200 bg-blue-50 hover:bg-blue-100'
                }`}
              >
                <div className="relative mt-0.5 shrink-0">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white/80 shadow-sm">
                    <Icon size={17} className={item._isRead ? 'text-gray-400' : isOrder ? 'text-orange-500' : isVisit ? 'text-emerald-600' : 'text-blue-500'} />
                  </div>
                  {!item._isRead && (
                    <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-red-500 border-2 border-white" />
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-3">
                    <p className={`text-sm truncate ${item._isRead ? 'text-gray-600' : 'font-semibold text-gray-800'}`}>
                      {isOrder ? `Order ${item.order_number}` : isVisit ? `Visit: ${item.page_title || item.page_path || 'Website page'}` : `Message from ${item.name}`}
                    </p>
                    <span className="text-[11px] font-medium opacity-60 whitespace-nowrap">{formatRelativeTime(item.created_at)}</span>
                  </div>
                  <p className="text-xs opacity-75 mt-1 truncate">
                    {isOrder
                      ? `${item.customer_name || item.customer_email || 'Customer'} · ${item.items?.length || 0} item(s) · GHc${Number(item.total || 0).toFixed(2)}`
                      : isVisit
                      ? `${item.user_email || 'Anonymous visitor'} · ${item.page_path || '/'}`
                      : (item.subject || item.email)}
                  </p>
                  <div className="flex items-center gap-2 mt-2">
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                      item._isRead ? 'bg-gray-200 text-gray-500' : isOrder ? 'bg-orange-200 text-orange-700' : isVisit ? 'bg-emerald-200 text-emerald-700' : 'bg-blue-200 text-blue-700'
                    }`}>
                      {isOrder ? (item.status || 'processing') : isVisit ? 'visit' : (item.category || 'support')}
                    </span>
                    {item._isRead
                      ? <span className="text-[10px] text-gray-400">Read</span>
                      : <span className="text-[10px] font-semibold text-red-500">New</span>
                    }
                  </div>
                </div>
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
