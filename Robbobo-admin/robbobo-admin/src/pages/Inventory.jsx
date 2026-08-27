import { useState, useEffect } from 'react'
import { AlertCircle, CheckCircle, Clock, TrendingDown, Loader } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { fallbackProducts } from '../lib/adminFallbackData'
import { useAuth } from '../context/AuthContext'

const money = (value) => `GHc${Number(value || 0).toFixed(2)}`
const profitPerUnit = (product) => (
  product.store_price == null || product.store_price === ''
    ? null
    : Number(product.price || 0) - Number(product.store_price || 0)
)

const Inventory = () => {
  const { hasPermission, isSuperAdmin } = useAuth()
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [filterStock, setFilterStock] = useState('all')
  const [showRestockModal, setShowRestockModal] = useState(false)
  const [selectedProduct, setSelectedProduct] = useState(null)
  const [restockQty, setRestockQty] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const canEdit = isSuperAdmin || hasPermission('inventory', 'edit')

  useEffect(() => {
    fetchInventory()
  }, [])

  const fetchInventory = async () => {
    setLoading(true)
    setError('')
    setNotice('')
    try {
      const { data, error } = await supabase
        .from('products')
        .select('*')
        .order('stock', { ascending: true })

      if (error) throw error
      setProducts(data || [])
    } catch (caughtError) {
      console.error('Error fetching inventory:', caughtError)
      setProducts(fallbackProducts)
      setNotice('Live inventory is unavailable. Showing fallback admin data.')
    } finally {
      setLoading(false)
    }
  }

  const filteredProducts = products.filter((p) => {
    const matchSearch = String(p.name || '').toLowerCase().includes(search.toLowerCase())
    const matchFilter =
      filterStock === 'all' ||
      (filterStock === 'critical' && p.stock < 5) ||
      (filterStock === 'low' && p.stock >= 5 && p.stock < 10) ||
      (filterStock === 'medium' && p.stock >= 10 && p.stock < 50) ||
      (filterStock === 'high' && p.stock >= 50)
    return matchSearch && matchFilter
  })

  const handleRestock = async () => {
    if (!canEdit) {
      setNotice('You do not have permission to restock inventory.')
      return
    }

    if (!(selectedProduct && restockQty)) return

    try {
      const nextStock = Number(selectedProduct.stock || 0) + Number(restockQty)
      const { error } = await supabase
        .from('products')
        .update({ stock: nextStock })
        .eq('id', selectedProduct.id)

      if (error) throw error
      setNotice('Stock updated successfully.')
      fetchInventory()
    } catch (caughtError) {
      console.error('Error restocking product:', caughtError)
      setProducts((current) => current.map((product) => product.id === selectedProduct.id ? { ...product, stock: Number(product.stock || 0) + Number(restockQty) } : product))
      setNotice('Live inventory update failed. Applied a local fallback update for this session.')
    } finally {
      setShowRestockModal(false)
      setRestockQty('')
      setSelectedProduct(null)
    }
  }

  const getStockStatus = (stock) => {
    if (stock < 5) return { label: 'Critical', color: 'bg-red-100 text-red-700', icon: AlertCircle }
    if (stock < 10) return { label: 'Low', color: 'bg-orange-100 text-orange-700', icon: TrendingDown }
    if (stock < 50) return { label: 'Medium', color: 'bg-yellow-100 text-yellow-700', icon: Clock }
    return { label: 'Adequate', color: 'bg-green-100 text-green-700', icon: CheckCircle }
  }

  const stats = {
    totalInventoryItems: products.length,
    lowStock: products.filter(p => p.stock < 10).length,
    outOfStock: products.filter(p => p.stock === 0).length,
    totalValue: products.reduce((sum, p) => sum + (Number(p.stock || 0) * Number(p.price || 0)), 0),
    totalProfit: products.reduce((sum, p) => sum + ((profitPerUnit(p) ?? 0) * Number(p.stock || 0)), 0),
  }

  if (loading) {
    return <div className="flex items-center justify-center py-20"><Loader size={24} className="animate-spin text-orange-500" /></div>
  }

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-800 mb-6">Inventory Management</h1>

      {error ? <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div> : null}
      {notice ? <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">{notice}</div> : null}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 mb-8">
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <p className="text-sm text-gray-500 mb-1">Inventory Items</p>
          <p className="text-3xl font-bold text-gray-800">{stats.totalInventoryItems}</p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <p className="text-sm text-gray-500 mb-1">Low Stock</p>
          <p className="text-3xl font-bold text-orange-600">{stats.lowStock}</p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <p className="text-sm text-gray-500 mb-1">Out of Stock</p>
          <p className="text-3xl font-bold text-red-600">{stats.outOfStock}</p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <p className="text-sm text-gray-500 mb-1">Inventory Value</p>
          <p className="text-3xl font-bold text-green-600">GHc{stats.totalValue.toFixed(0)}</p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <p className="text-sm text-gray-500 mb-1">Projected Profit</p>
          <p className="text-3xl font-bold text-emerald-700">GHc{stats.totalProfit.toFixed(0)}</p>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 p-4 mb-6">
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            placeholder="Search products..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="flex-1 border border-gray-300 rounded-lg px-4 py-2 text-sm outline-none focus:border-orange-500"
          />
          <select
            value={filterStock}
            onChange={(e) => setFilterStock(e.target.value)}
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none focus:border-orange-500 bg-white"
          >
            <option value="all">All Stock Levels</option>
            <option value="critical">Critical (&lt;5)</option>
            <option value="low">Low (5-9)</option>
            <option value="medium">Medium (10-49)</option>
            <option value="high">High (50+)</option>
          </select>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 text-left text-gray-500 border-b">
                <th className="px-6 py-4 font-semibold">Product</th>
                <th className="px-6 py-4 font-semibold">Source Merchant</th>
                <th className="px-6 py-4 font-semibold">Category</th>
                <th className="px-6 py-4 font-semibold">Price</th>
                <th className="px-6 py-4 font-semibold">Store Price</th>
                <th className="px-6 py-4 font-semibold">Profit</th>
                <th className="px-6 py-4 font-semibold">Stock</th>
                <th className="px-6 py-4 font-semibold">Status</th>
                <th className="px-6 py-4 font-semibold">Value</th>
                <th className="px-6 py-4 font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredProducts.map(product => {
                const status = getStockStatus(Number(product.stock || 0))
                const StatusIcon = status.icon
                return (
                  <tr key={product.id} className="border-t border-gray-100 hover:bg-gray-50">
                    <td className="px-6 py-4">
                      <p className="font-semibold text-gray-800">{product.name}</p>
                      <p className="text-xs text-gray-500">ID: {String(product.id).slice(0, 8)}</p>
                    </td>
                    <td className="px-6 py-4 text-gray-700">{product.source_merchant || '-'}</td>
                    <td className="px-6 py-4 text-gray-700">{product.category}</td>
                    <td className="px-6 py-4 font-semibold text-gray-800">{money(product.price)}</td>
                    <td className="px-6 py-4 text-gray-700">{product.store_price != null ? money(product.store_price) : '-'}</td>
                    <td className="px-6 py-4">
                      <span className={
                        profitPerUnit(product) == null
                          ? 'font-semibold text-gray-500'
                          : profitPerUnit(product) < 0
                            ? 'font-semibold text-red-600'
                            : 'font-semibold text-emerald-700'
                      }>
                        {profitPerUnit(product) == null ? '-' : money(profitPerUnit(product))}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <p className="text-lg font-bold text-gray-800">{product.stock}</p>
                      <p className="text-xs text-gray-500">units</p>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-medium ${status.color}`}>
                        <StatusIcon size={14} />
                        {status.label}
                      </span>
                    </td>
                    <td className="px-6 py-4 font-semibold text-gray-800">{money(Number(product.stock || 0) * Number(product.price || 0))}</td>
                    <td className="px-6 py-4">
                      <button
                        onClick={() => {
                          if (!canEdit) return
                          setSelectedProduct(product)
                          setShowRestockModal(true)
                        }}
                        disabled={!canEdit}
                        className="text-orange-600 hover:text-orange-700 text-sm font-medium disabled:cursor-not-allowed disabled:text-gray-400"
                      >
                        Restock
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {showRestockModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl shadow-lg p-6 w-full max-w-md">
            <h3 className="text-lg font-bold text-gray-800 mb-4">Restock Product</h3>
            {selectedProduct && (
              <>
                <p className="text-sm text-gray-600 mb-4">
                  Product: <span className="font-semibold">{selectedProduct.name}</span>
                </p>
                <p className="text-sm text-gray-600 mb-4">
                  Current Stock: <span className="font-semibold text-lg">{selectedProduct.stock} units</span>
                </p>
                <input
                  type="number"
                  placeholder="Quantity to add"
                  value={restockQty}
                  onChange={(e) => setRestockQty(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-4 py-2 mb-4 outline-none focus:border-orange-500"
                />
                <div className="flex gap-3">
                  <button
                    onClick={() => {
                      setShowRestockModal(false)
                      setRestockQty('')
                    }}
                    className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 font-medium"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleRestock}
                    disabled={!canEdit}
                    className="flex-1 px-4 py-2 bg-orange-500 text-white rounded-lg hover:bg-orange-600 font-medium disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    Confirm Restock
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default Inventory
