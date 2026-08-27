import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useNotifications } from '../context/NotificationsContext'
import {
  LayoutDashboard,
  Package,
  ShoppingBag,
  Users,
  Settings,
  LogOut,
  X,
  ExternalLink,
  BarChart3,
  Boxes,
  TrendingUp,
  Mail,
  Image,
  Menu as MenuIcon,
  FileText,
  Shield,
} from 'lucide-react'

const Sidebar = ({ open, onClose }) => {
  const location = useLocation()
  const { currentUser, logout, hasPermission, isSuperAdmin } = useAuth()
  const { newOrders, newContacts, markOrdersSeen, markContactsSeen } = useNotifications()

  const links = [
    { name: 'Dashboard', path: '/dashboard', icon: LayoutDashboard, pageKey: 'dashboard' },
    { name: 'Products', path: '/products', icon: Package, pageKey: 'products' },
    { name: 'Store Menu', path: '/menu', icon: MenuIcon, pageKey: 'menu' },
    { name: 'Site Content', path: '/site-content', icon: FileText, pageKey: 'siteContent' },
    { name: 'Homepage Banners', path: '/banners', icon: Image, pageKey: 'banners' },
    { name: 'Inventory', path: '/inventory', icon: Boxes, pageKey: 'inventory' },
    { name: 'Orders', path: '/orders', icon: ShoppingBag, pageKey: 'orders', badge: newOrders.length, onActivate: markOrdersSeen },
    { name: 'Contacts', path: '/contacts', icon: Mail, pageKey: 'contacts', badge: newContacts.length, onActivate: markContactsSeen },
    { name: 'Customers', path: '/customers', icon: Users, pageKey: 'customers' },
    { name: 'Customer Analytics', path: '/customer-analytics', icon: TrendingUp, pageKey: 'customerAnalytics' },
    { name: 'Reports', path: '/reports', icon: BarChart3, pageKey: 'reports' },
    { name: 'Settings', path: '/settings', icon: Settings, pageKey: 'settings' },
    { name: 'ACL Management', path: '/acl', icon: Shield, pageKey: 'acl' },
  ].filter((link) => (isSuperAdmin ? true : hasPermission(link.pageKey)))

  return (
    <>
      {open && <div className="fixed inset-0 bg-black/50 z-40 lg:hidden" onClick={onClose} />}
      <aside className={`fixed lg:sticky lg:top-0 inset-y-0 left-0 z-50 w-64 h-screen shrink-0 bg-gray-900 text-white transform transition-transform duration-200 ${open ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}>
        <div className="flex flex-col h-full overflow-hidden">
          <div className="px-6 py-5 border-b border-gray-800 flex items-center justify-between">
            <div>
              <h1 className="text-xl font-black text-orange-500">ROBBOBO</h1>
              <p className="text-[10px] text-gray-600 uppercase tracking-widest mt-0.5">Admin Panel</p>
            </div>
            <button onClick={onClose} className="lg:hidden text-gray-400 hover:text-white">
              <X size={20} />
            </button>
          </div>

          <nav className="sidebar-scroll flex-1 px-3 py-4 overflow-y-auto">
            <div className="flex flex-col gap-1">
              {links.map((link) => {
                const Icon = link.icon
                const isActive = location.pathname === link.path || location.pathname.startsWith(`${link.path}/`)
                return (
                  <Link
                    key={link.path}
                    to={link.path}
                    onClick={() => { onClose(); link.onActivate?.() }}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition ${isActive ? 'bg-orange-500 text-white font-semibold' : 'text-gray-400 hover:text-white hover:bg-gray-800'}`}
                  >
                    <Icon size={18} />
                    <span className="flex-1">{link.name}</span>
                    {link.badge > 0 && <span className="min-w-[20px] h-5 rounded-full bg-red-500 text-white text-[11px] font-bold flex items-center justify-center px-1">{link.badge > 99 ? '99+' : link.badge}</span>}
                  </Link>
                )
              })}
            </div>
          </nav>

          <div className="px-3 py-4 border-t border-gray-800">
            <div className="flex items-center gap-3 px-3 mb-3">
              <div className="w-9 h-9 bg-orange-500 rounded-full flex items-center justify-center text-sm font-bold">{currentUser?.name?.charAt(0)}</div>
              <div>
                <p className="text-sm font-semibold">{currentUser?.name}</p>
                <p className="text-xs text-gray-500">{currentUser?.email}</p>
              </div>
            </div>

            <a href="http://localhost:5173" target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-gray-400 hover:text-white hover:bg-gray-800 transition">
              <ExternalLink size={18} />
              View Store
            </a>

            <button onClick={logout} className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-gray-400 hover:text-red-400 hover:bg-gray-800 transition w-full mt-1">
              <LogOut size={18} />
              Logout
            </button>
          </div>
        </div>
      </aside>
    </>
  )
}

export default Sidebar
