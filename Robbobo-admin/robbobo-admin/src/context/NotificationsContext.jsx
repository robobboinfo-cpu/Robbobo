import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { supabase, supabaseConfigError } from '../lib/supabase'
import { useAuth } from './AuthContext'

const NotificationsContext = createContext(null)

const STORAGE_KEY_ORDERS = 'rbb_admin_orders_seen_at'
const STORAGE_KEY_CONTACTS = 'rbb_admin_contacts_seen_at'
const STORAGE_KEY_VISITS = 'rbb_admin_visits_seen_at'
const MAX_RECENT = 20
const RECENT_FEED_SIZE = 5
const POLL_INTERVAL = 30_000

const sortDesc = (items) =>
  [...items].sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0))

const dedupeById = (items) => {
  const seen = new Set()
  return items.filter((item) => {
    if (seen.has(item.id)) return false
    seen.add(item.id)
    return true
  })
}

export const NotificationsProvider = ({ children }) => {
  const { authMode } = useAuth()
  const [recentOrders, setRecentOrders] = useState([])
  const [recentContacts, setRecentContacts] = useState([])
  const [recentVisits, setRecentVisits] = useState([])
  const [error, setError] = useState('')

  // State (not ref) so unread memos recompute when seenAt changes
  const [seenOrdersAt, setSeenOrdersAt] = useState(
    () => localStorage.getItem(STORAGE_KEY_ORDERS) || new Date(0).toISOString()
  )
  const [seenContactsAt, setSeenContactsAt] = useState(
    () => localStorage.getItem(STORAGE_KEY_CONTACTS) || new Date(0).toISOString()
  )
  const [seenVisitsAt, setSeenVisitsAt] = useState(
    () => localStorage.getItem(STORAGE_KEY_VISITS) || new Date(0).toISOString()
  )

  const fetchNotifications = async () => {
    if (supabaseConfigError) {
      setRecentOrders([])
      setRecentContacts([])
      setError('Live notifications are unavailable until Supabase is configured.')
      return
    }

    const [ordersRes, contactsRes, visitsRes] = await Promise.all([
      supabase
        .from('orders')
        .select('id, order_number, customer_name, customer_email, total, status, payment_status, items, created_at')
        .order('created_at', { ascending: false })
        .limit(MAX_RECENT),
      supabase
        .from('contacts')
        .select('id, name, email, subject, category, created_at')
        .order('created_at', { ascending: false })
        .limit(MAX_RECENT),
      supabase
        .from('storefront_visits')
        .select('id, page_path, page_title, user_email, visitor_token, created_at')
        .order('created_at', { ascending: false })
        .limit(MAX_RECENT),
    ])

    if (ordersRes.error || contactsRes.error || visitsRes.error) {
      setError(ordersRes.error?.message || contactsRes.error?.message || visitsRes.error?.message || 'Unable to load notifications.')
    } else {
      setError('')
    }

    if (!ordersRes.error) setRecentOrders(ordersRes.data || [])
    if (!contactsRes.error) setRecentContacts(contactsRes.data || [])
    if (!visitsRes.error) setRecentVisits(visitsRes.data || [])
  }

  useEffect(() => {
    fetchNotifications()
    const timer = setInterval(fetchNotifications, POLL_INTERVAL)

    if (supabaseConfigError) {
      return () => clearInterval(timer)
    }

    // Realtime: new order/contact inserted → prepend immediately (no refresh needed)
    const channel = supabase
      .channel('admin-live-notifications')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'orders' }, (payload) => {
        setRecentOrders((prev) =>
          sortDesc(dedupeById([payload.new, ...prev])).slice(0, MAX_RECENT)
        )
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'contacts' }, (payload) => {
        setRecentContacts((prev) =>
          sortDesc(dedupeById([payload.new, ...prev])).slice(0, MAX_RECENT)
        )
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'storefront_visits' }, (payload) => {
        setRecentVisits((prev) =>
          sortDesc(dedupeById([payload.new, ...prev])).slice(0, MAX_RECENT)
        )
      })
      .subscribe()

    return () => {
      clearInterval(timer)
      supabase.removeChannel(channel)
    }
  }, [authMode])

  // Unread = items newer than seenAt. Recomputes when seenAt state changes.
  const unreadOrders = useMemo(
    () => recentOrders.filter((o) => new Date(o.created_at || 0) > new Date(seenOrdersAt)),
    [recentOrders, seenOrdersAt]
  )

  const unreadContacts = useMemo(
    () => recentContacts.filter((c) => new Date(c.created_at || 0) > new Date(seenContactsAt)),
    [recentContacts, seenContactsAt]
  )

  const unreadVisits = useMemo(
    () => recentVisits.filter((visit) => new Date(visit.created_at || 0) > new Date(seenVisitsAt)),
    [recentVisits, seenVisitsAt]
  )

  // Latest RECENT_FEED_SIZE across orders+contacts with read/unread flag
  // Always visible even after marking read — used by bell dropdown
  const recentFeed = useMemo(() => {
    const orders = recentOrders.map((o) => ({
      ...o,
      _type: 'order',
      _isRead: new Date(o.created_at || 0) <= new Date(seenOrdersAt),
    }))
    const contacts = recentContacts.map((c) => ({
      ...c,
      _type: 'contact',
      _isRead: new Date(c.created_at || 0) <= new Date(seenContactsAt),
    }))
    const visits = recentVisits.map((visit) => ({
      ...visit,
      _type: 'visit',
      _isRead: new Date(visit.created_at || 0) <= new Date(seenVisitsAt),
    }))
    return sortDesc([...orders, ...contacts, ...visits]).slice(0, RECENT_FEED_SIZE)
  }, [recentOrders, recentContacts, recentVisits, seenOrdersAt, seenContactsAt, seenVisitsAt])

  const markOrdersSeen = () => {
    const ts = recentOrders[0]?.created_at || new Date().toISOString()
    setSeenOrdersAt(ts)
    localStorage.setItem(STORAGE_KEY_ORDERS, ts)
  }

  const markContactsSeen = () => {
    const ts = recentContacts[0]?.created_at || new Date().toISOString()
    setSeenContactsAt(ts)
    localStorage.setItem(STORAGE_KEY_CONTACTS, ts)
  }

  const markVisitsSeen = () => {
    const ts = recentVisits[0]?.created_at || new Date().toISOString()
    setSeenVisitsAt(ts)
    localStorage.setItem(STORAGE_KEY_VISITS, ts)
  }

  const markAllSeen = () => {
    markOrdersSeen()
    markContactsSeen()
    markVisitsSeen()
  }

  return (
    <NotificationsContext.Provider
      value={{
        recentOrders,
        recentContacts,
        recentVisits,
        recentFeed,
        newOrders: unreadOrders,
        newContacts: unreadContacts,
        newVisits: unreadVisits,
        totalCount: unreadOrders.length + unreadContacts.length + unreadVisits.length,
        error,
        markOrdersSeen,
        markContactsSeen,
        markVisitsSeen,
        markAllSeen,
        refresh: fetchNotifications,
      }}
    >
      {children}
    </NotificationsContext.Provider>
  )
}

export const useNotifications = () => useContext(NotificationsContext)
