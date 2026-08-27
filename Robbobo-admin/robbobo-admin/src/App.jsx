import { useEffect, useRef, useState } from 'react'
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import { NotificationsProvider, useNotifications } from './context/NotificationsContext'
import Sidebar from './components/Sidebar'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import Products from './pages/Products'
import ProductForm from './pages/ProductForm'
import Orders from './pages/Orders'
import Contacts from './pages/Contacts'
import BannerManagement from './pages/BannerManagement'
import Customers from './pages/Customers'
import Settings from './pages/Settings'
import Inventory from './pages/Inventory'
import CustomerAnalytics from './pages/CustomerAnalytics'
import Reports from './pages/Reports'
import MenuManagement from './pages/MenuManagement'
import SiteContent from './pages/SiteContent'
import AclManagement from './pages/AclManagement'
import { Bell, Menu, ShoppingBag, Mail, Eye } from 'lucide-react'
import { recordAdminActivity } from './lib/adminActivity'
import { supabase } from './lib/supabase'

const ADMIN_PAGE_LABELS = {
  '/dashboard': 'Dashboard',
  '/products': 'Products',
  '/products/new': 'Upload Product',
  '/menu': 'Store Menu',
  '/site-content': 'Site Content',
  '/orders': 'Orders',
  '/contacts': 'Contacts',
  '/banners': 'Homepage Banners',
  '/customers': 'Customers',
  '/inventory': 'Inventory',
  '/customer-analytics': 'Customer Analytics',
  '/reports': 'Reports',
  '/settings': 'Settings',
  '/acl': 'ACL Management',
}

const resolveAdminPageLabel = (pathname = '') => {
  if (ADMIN_PAGE_LABELS[pathname]) return ADMIN_PAGE_LABELS[pathname]
  if (pathname.startsWith('/products/') && pathname.endsWith('/edit')) return 'Edit Product'
  if (pathname.startsWith('/acl/staff-profile/')) return 'Staff Profile'
  if (pathname.startsWith('/acl/staff')) return 'Staff Directory'
  if (pathname.startsWith('/acl/roles')) return 'Roles'
  if (pathname.startsWith('/acl/')) return 'ACL Management'
  return pathname || 'Admin page'
}

const formatRelativeTime = (value) => {
  const diff = Date.now() - new Date(value || 0).getTime()
  const minutes = Math.max(1, Math.floor(diff / 60000))
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  return `${days}d ago`
}

const NotificationBell = () => {
  const { recentFeed, totalCount, error, markOrdersSeen, markContactsSeen, markVisitsSeen, markAllSeen } = useNotifications()
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const navigate = useNavigate()

  useEffect(() => {
    const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const goTo = (path, markFn) => {
    markFn()
    setOpen(false)
    navigate(path)
  }

  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen((o) => !o)} className="relative p-2 rounded-lg text-gray-500 hover:bg-gray-100 transition">
        <Bell size={20} />
        {totalCount > 0 && <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center px-0.5">{totalCount > 99 ? '99+' : totalCount}</span>}
      </button>

      {open && (
        <div className="absolute right-0 top-10 w-96 bg-white rounded-xl shadow-xl border border-gray-200 z-50 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-gray-800">Notifications</span>
              {totalCount > 0 && <span className="text-[11px] font-bold bg-red-500 text-white px-1.5 py-0.5 rounded-full">{totalCount} new</span>}
            </div>
            {totalCount > 0 && <button onClick={markAllSeen} className="text-xs text-orange-500 hover:underline">Mark all read</button>}
          </div>

          {error ? <div className="border-b border-amber-100 bg-amber-50 px-4 py-2 text-xs text-amber-800">{error}</div> : null}

          <div className="divide-y divide-gray-50">
            {recentFeed.length === 0 && <div className="px-4 py-8 text-center text-sm text-gray-400">No recent activity</div>}
            {recentFeed.map((item) => {
              const isOrder = item._type === 'order'
              const isVisit = item._type === 'visit'
              const Icon = isOrder ? ShoppingBag : isVisit ? Eye : Mail
              const markFn = isOrder ? markOrdersSeen : isVisit ? markVisitsSeen : markContactsSeen
              const path = isOrder ? '/orders' : isVisit ? '/customer-analytics' : '/contacts'

              return (
                <button key={`${item._type}-${item.id}`} onClick={() => goTo(path, markFn)} className={`w-full flex items-start gap-3 px-4 py-3 text-left transition ${item._isRead ? 'opacity-60 hover:opacity-100 hover:bg-gray-50' : 'bg-orange-50/40 hover:bg-orange-50'}`}>
                  <div className="relative mt-0.5 shrink-0">
                    <div className={`w-9 h-9 rounded-full flex items-center justify-center ${isOrder ? 'bg-orange-100' : 'bg-blue-100'}`}>
                      <Icon size={15} className={isOrder ? 'text-orange-500' : 'text-blue-500'} />
                    </div>
                    {!item._isRead && <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-red-500 border-2 border-white" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className={`text-sm truncate ${item._isRead ? 'text-gray-600' : 'font-semibold text-gray-800'}`}>{isOrder ? item.order_number : isVisit ? (item.page_title || item.page_path || 'Website visit') : item.name}</p>
                      <span className="text-[10px] text-gray-400 shrink-0">{formatRelativeTime(item.created_at)}</span>
                    </div>
                    <p className="text-xs text-gray-500 truncate mt-0.5">
                      {isOrder ? `${item.customer_name || item.customer_email || 'Customer'} · GHc${Number(item.total || 0).toFixed(2)}` : isVisit ? `${item.user_email || 'Anonymous visitor'} · ${item.page_path || '/'}` : (item.subject || item.email)}
                    </p>
                  </div>
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

const AccessDenied = () => (
  <div className="rounded-2xl border border-amber-200 bg-amber-50 px-6 py-8 text-center">
    <h2 className="text-xl font-bold text-amber-900">Access restricted</h2>
    <p className="mt-2 text-sm text-amber-800">Your role does not currently have permission to open this page. Ask the Super Admin to update your ACL privileges.</p>
  </div>
)

const GuardedPage = ({ pageKey, action = 'view', children }) => {
  const { hasPermission, isSuperAdmin } = useAuth()
  if (isSuperAdmin || hasPermission(pageKey, action)) return children
  return <AccessDenied />
}

const AdminLayout = () => {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const { currentUser } = useAuth()
  const location = useLocation()
  const lastTrackedPathRef = useRef('')

  useEffect(() => {
    if (!currentUser?.id || currentUser?.authSource !== 'staff') return
    const nextPath = location.pathname
    if (lastTrackedPathRef.current === nextPath) return
    lastTrackedPathRef.current = nextPath
    const pageLabel = resolveAdminPageLabel(nextPath)

    recordAdminActivity(supabase, {
      actorUserId: currentUser.id,
      actorEmail: currentUser.email,
      actorName: currentUser.name,
      roleKey: currentUser.roleKey,
      action: 'viewed page',
      entityType: 'page',
      entityId: nextPath,
      pageKey: nextPath,
      description: `${currentUser.name} opened ${pageLabel}.`,
      metadata: { pathname: nextPath, pageLabel },
    }).catch(() => {})
  }, [currentUser, location.pathname])

  return (
    <div className="h-screen bg-gray-100 flex overflow-hidden">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-gray-200 px-6 py-3 flex items-center justify-between">
          <button onClick={() => setSidebarOpen(true)} className="lg:hidden text-gray-600">
            <Menu size={24} />
          </button>
          <div className="text-sm text-gray-500">Welcome back, <span className="font-semibold text-gray-800">{currentUser?.name}</span></div>
          <div className="flex items-center gap-3">
            <NotificationBell />
            <div className="text-xs text-gray-400">{new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</div>
          </div>
        </header>
        <main className="flex-1 min-h-0 p-6 overflow-y-auto">
          <Routes>
            <Route path="/dashboard" element={<GuardedPage pageKey="dashboard"><Dashboard /></GuardedPage>} />
            <Route path="/products" element={<GuardedPage pageKey="products"><Products /></GuardedPage>} />
            <Route path="/products/new" element={<GuardedPage pageKey="products" action="create"><ProductForm /></GuardedPage>} />
            <Route path="/products/:id/edit" element={<GuardedPage pageKey="products" action="edit"><ProductForm /></GuardedPage>} />
            <Route path="/menu" element={<GuardedPage pageKey="menu"><MenuManagement /></GuardedPage>} />
            <Route path="/site-content" element={<GuardedPage pageKey="siteContent"><SiteContent /></GuardedPage>} />
            <Route path="/orders" element={<GuardedPage pageKey="orders"><Orders /></GuardedPage>} />
            <Route path="/contacts" element={<GuardedPage pageKey="contacts"><Contacts /></GuardedPage>} />
            <Route path="/banners" element={<GuardedPage pageKey="banners"><BannerManagement /></GuardedPage>} />
            <Route path="/customers" element={<GuardedPage pageKey="customers"><Customers /></GuardedPage>} />
            <Route path="/inventory" element={<GuardedPage pageKey="inventory"><Inventory /></GuardedPage>} />
            <Route path="/customer-analytics" element={<GuardedPage pageKey="customerAnalytics"><CustomerAnalytics /></GuardedPage>} />
            <Route path="/reports" element={<GuardedPage pageKey="reports"><Reports /></GuardedPage>} />
            <Route path="/settings" element={<GuardedPage pageKey="settings"><Settings /></GuardedPage>} />
            <Route path="/acl" element={<GuardedPage pageKey="acl"><AclManagement /></GuardedPage>} />
            <Route path="/acl/:section" element={<GuardedPage pageKey="acl"><AclManagement /></GuardedPage>} />
            <Route path="/acl/:section/:staffId" element={<GuardedPage pageKey="acl"><AclManagement /></GuardedPage>} />
            <Route path="*" element={<Navigate to="/dashboard" />} />
          </Routes>
        </main>
      </div>
    </div>
  )
}

const AppRoutes = () => {
  const { currentUser } = useAuth()
  if (!currentUser) return <Routes><Route path="*" element={<Login />} /></Routes>
  return <AdminLayout />
}

function App() {
  return (
    <AuthProvider>
      <Router>
        <NotificationsProvider>
          <AppRoutes />
        </NotificationsProvider>
      </Router>
    </AuthProvider>
  )
}

export default App
