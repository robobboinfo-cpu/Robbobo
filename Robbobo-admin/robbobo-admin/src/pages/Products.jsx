import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Download, Loader, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { adminCategories } from '../data/categories'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'
import { deleteAdminProduct } from '../lib/adminProducts'
import { recordAdminActivity } from '../lib/adminActivity'

const money = (value) => `GHc${Number(value || 0).toFixed(2)}`
const profitFor = (product) => (
  product.store_price == null || product.store_price === ''
    ? null
    : Number(product.price || 0) - Number(product.store_price || 0)
)

const csvEscape = (value) => {
  const text = String(value ?? '')
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

const Products = () => {
  const location = useLocation()
  const { hasPermission, isSuperAdmin, authMode, currentUser } = useAuth()
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(location.state?.message || '')

  useEffect(() => {
    fetchProducts()
  }, [])

  useEffect(() => {
    if (!location.state?.message) return
    window.history.replaceState({}, document.title)
  }, [location.state])

  const fetchProducts = async () => {
    setLoading(true)
    setError('')
    const { data, error } = await supabase
      .from('products')
      .select('*')
      .order('created_at', { ascending: false })

    if (error) {
      setError(error.message || 'Failed to load products.')
      setProducts([])
    } else {
      setProducts(data || [])
    }
    setLoading(false)
  }

  const productCategories = useMemo(() => {
    const counts = products.reduce((acc, product) => {
      const key = product.category || 'Uncategorized'
      acc[key] = (acc[key] || 0) + 1
      return acc
    }, {})
    const names = [...new Set([...adminCategories, ...Object.keys(counts)])]
    return names.map((name) => ({ name, count: counts[name] || 0 }))
  }, [products])

  const filteredProducts = useMemo(() => {
    return products.filter((product) => {
      const text = `${product.name || ''} ${product.category || ''} ${product.subcategory || ''}`.toLowerCase()
      const matchSearch = text.includes(search.toLowerCase())
      const matchCategory = categoryFilter === 'all' || product.category === categoryFilter
      return matchSearch && matchCategory
    })
  }, [categoryFilter, products, search])

  const totalInventoryItems = useMemo(() => products.length, [products])
  const totalProjectedProfit = useMemo(
    () => products.reduce((sum, product) => sum + Math.max(profitFor(product) ?? 0, 0), 0),
    [products]
  )

  const exportRows = useMemo(() => filteredProducts.map((product) => ({
    id: product.id || '',
    name: product.name || '',
    sourceMerchant: product.source_merchant || '',
    category: product.category || '',
    subcategory: product.subcategory || '',
    price: Number(product.price || 0).toFixed(2),
    oldPrice: product.old_price != null && product.old_price !== '' ? Number(product.old_price).toFixed(2) : '',
    storePrice: product.store_price != null && product.store_price !== '' ? Number(product.store_price).toFixed(2) : '',
    profit: profitFor(product) != null ? Number(profitFor(product)).toFixed(2) : '',
    stock: product.stock ?? '',
    rating: Number(product.rating || 4.5).toFixed(1),
    reviewsCount: product.reviews_count || 0,
    status: product.status || 'draft',
    description: product.description || '',
    createdAt: product.created_at || '',
  })), [filteredProducts])

  const deleteProduct = async (id) => {
    if (!window.confirm('Delete this product?')) return
    const product = products.find((item) => item.id === id)
    try {
      await deleteAdminProduct({
        productId: id,
        actor: currentUser,
        authMode,
      })
      await recordAdminActivity(supabase, {
        actorUserId: currentUser?.id,
        actorEmail: currentUser?.email,
        actorName: currentUser?.name,
        roleKey: currentUser?.roleKey,
        action: 'deleted product',
        entityType: 'product',
        entityId: id,
        pageKey: 'products',
        description: `${currentUser?.name || 'Admin'} deleted product "${product?.name || 'Untitled product'}".`,
        metadata: {
          name: product?.name || '',
          category: product?.category || '',
          sourceMerchant: product?.source_merchant || '',
        },
      }).catch(() => {})
    } catch (error) {
      setError(error.message || 'Failed to delete product.')
      return
    }
    fetchProducts()
  }

  const downloadFile = (content, filename, type) => {
    const blob = new Blob([content], { type })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  const exportProductsCsv = () => {
    const headers = ['ID', 'Name', 'Source Merchant', 'Category', 'Subcategory', 'Price', 'Old Price', 'Store Price', 'Profit', 'Stock', 'Rating', 'Reviews Count', 'Status', 'Description', 'Created At']
    const rows = exportRows.map((row) => [
      row.id,
      row.name,
      row.sourceMerchant,
      row.category,
      row.subcategory,
      row.price,
      row.oldPrice,
      row.storePrice,
      row.profit,
      row.stock,
      row.rating,
      row.reviewsCount,
      row.status,
      row.description,
      row.createdAt,
    ].map(csvEscape).join(','))

    downloadFile(
      [headers.join(','), ...rows].join('\n'),
      `robbobo-products-${new Date().toISOString().slice(0, 10)}.csv`,
      'text/csv;charset=utf-8;'
    )
  }

  const exportProductsExcel = () => {
    const headers = ['ID', 'Name', 'Source Merchant', 'Category', 'Subcategory', 'Price', 'Old Price', 'Store Price', 'Profit', 'Stock', 'Rating', 'Reviews Count', 'Status', 'Description', 'Created At']
    const head = headers.map((label) => `<th>${label}</th>`).join('')
    const body = exportRows.map((row) => `
      <tr>
        <td>${row.id}</td>
        <td>${row.name}</td>
        <td>${row.sourceMerchant}</td>
        <td>${row.category}</td>
        <td>${row.subcategory}</td>
        <td>${row.price}</td>
        <td>${row.oldPrice}</td>
        <td>${row.storePrice}</td>
        <td>${row.profit}</td>
        <td>${row.stock}</td>
        <td>${row.rating}</td>
        <td>${row.reviewsCount}</td>
        <td>${row.status}</td>
        <td>${row.description}</td>
        <td>${row.createdAt}</td>
      </tr>
    `).join('')

    const workbook = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
        <head><meta charset="utf-8" /></head>
        <body>
          <table>
            <thead><tr>${head}</tr></thead>
            <tbody>${body}</tbody>
          </table>
        </body>
      </html>
    `

    downloadFile(
      workbook,
      `robbobo-products-${new Date().toISOString().slice(0, 10)}.xls`,
      'application/vnd.ms-excel;charset=utf-8;'
    )
  }

  const statusColors = {
    active: 'bg-green-100 text-green-700',
    out_of_stock: 'bg-red-100 text-red-700',
    draft: 'bg-gray-100 text-gray-700',
  }

  const canCreate = isSuperAdmin || hasPermission('products', 'create')
  const canEdit = isSuperAdmin || hasPermission('products', 'edit')
  const canDelete = isSuperAdmin || hasPermission('products', 'delete')
  const canExport = isSuperAdmin || hasPermission('products', 'export')

  if (loading) {
    return <div className="flex items-center justify-center py-20"><Loader size={24} className="animate-spin text-orange-500" /></div>
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Products</h1>
          <p className="text-sm text-gray-500">Manage the storefront catalog from the separate Robbobo admin app.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {canExport ? (
            <>
              <button
                type="button"
                onClick={exportProductsCsv}
                className="border border-gray-300 bg-white text-gray-700 font-semibold px-4 py-2.5 rounded-lg hover:border-orange-400 hover:text-orange-600 transition inline-flex items-center gap-2 text-sm"
              >
                <Download size={18} /> Export CSV
              </button>
              <button
                type="button"
                onClick={exportProductsExcel}
                className="border border-gray-300 bg-white text-gray-700 font-semibold px-4 py-2.5 rounded-lg hover:border-orange-400 hover:text-orange-600 transition inline-flex items-center gap-2 text-sm"
              >
                <Download size={18} /> Export Excel
              </button>
            </>
          ) : null}
          {canCreate ? (
            <Link to="/products/new" className="bg-orange-500 text-white font-semibold px-4 py-2.5 rounded-lg hover:bg-orange-600 transition inline-flex items-center gap-2 text-sm">
              <Plus size={18} /> Upload Product
            </Link>
          ) : null}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <p className="text-sm text-gray-500">Catalog size</p>
          <p className="mt-2 text-2xl font-bold text-gray-800">{products.length}</p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <p className="text-sm text-gray-500">Inventory items</p>
          <p className="mt-2 text-2xl font-bold text-gray-800">{totalInventoryItems}</p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <p className="text-sm text-gray-500">Projected profit</p>
          <p className="mt-2 text-2xl font-bold text-green-700">{money(totalProjectedProfit)}</p>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 p-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-2 border border-gray-300 rounded-lg px-3 py-2 w-full lg:max-w-md">
            <Search size={18} className="text-gray-400" />
            <input type="text" placeholder="Search products..." value={search} onChange={(e) => setSearch(e.target.value)} className="flex-1 outline-none text-sm" />
          </div>
          <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none focus:border-orange-500 bg-white">
            <option value="all">All categories</option>
            {productCategories.map((item) => <option key={item.name} value={item.name}>{item.name}</option>)}
          </select>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {productCategories.map((item) => (
            <span key={item.name} className="rounded-full bg-gray-100 px-3 py-1 text-xs font-semibold text-gray-600">
              {item.name}: {item.count}
            </span>
          ))}
        </div>
      </div>

      {error ? <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div> : null}
      {success ? <div className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">{success}</div> : null}

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 text-left text-gray-500">
                <th className="px-6 py-3 font-semibold">Product</th>
                <th className="px-6 py-3 font-semibold">Source Merchant</th>
                <th className="px-6 py-3 font-semibold">Category</th>
                <th className="px-6 py-3 font-semibold">Price</th>
                <th className="px-6 py-3 font-semibold">Store Price</th>
                <th className="px-6 py-3 font-semibold">Profit</th>
                <th className="px-6 py-3 font-semibold">Stock</th>
                <th className="px-6 py-3 font-semibold">Rating</th>
                <th className="px-6 py-3 font-semibold">Status</th>
                <th className="px-6 py-3 font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredProducts.map((product) => (
                <tr key={product.id} className="border-t border-gray-100 hover:bg-gray-50">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <img src={product.image} alt="" className="w-12 h-12 rounded-lg object-cover bg-gray-100" />
                      <div>
                        <p className="font-semibold text-gray-800 line-clamp-1">{product.name}</p>
                        <p className="text-xs text-gray-400">{product.subcategory || 'General'}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4 text-gray-600">{product.source_merchant || '-'}</td>
                  <td className="px-6 py-4 text-gray-600">{product.category}</td>
                  <td className="px-6 py-4">
                    <span className="font-semibold">{money(product.price)}</span>
                    {product.old_price && <span className="text-xs text-gray-400 line-through ml-2">{money(product.old_price)}</span>}
                  </td>
                  <td className="px-6 py-4 text-gray-600">{product.store_price != null ? money(product.store_price) : '-'}</td>
                  <td className="px-6 py-4">
                    <span className={
                      profitFor(product) == null
                        ? 'font-semibold text-gray-500'
                        : profitFor(product) < 0
                          ? 'font-semibold text-red-600'
                          : 'font-semibold text-green-700'
                    }>
                      {profitFor(product) == null ? '-' : money(profitFor(product))}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <span className={Number(product.stock) === 0 ? 'text-red-500 font-semibold' : 'text-gray-600'}>{product.stock}</span>
                  </td>
                  <td className="px-6 py-4 text-gray-600">{Number(product.rating || 4.5).toFixed(1)} ({product.reviews_count || 0})</td>
                  <td className="px-6 py-4">
                    <span className={`text-xs font-semibold px-2 py-1 rounded-full capitalize ${statusColors[product.status] || statusColors.draft}`}>
                      {String(product.status || 'draft').replace('_', ' ')}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-2">
                      {canEdit ? <Link to={`/products/${product.id}/edit`} className="p-1.5 text-gray-400 hover:text-blue-500 hover:bg-blue-50 rounded-lg transition"><Pencil size={16} /></Link> : null}
                      {canDelete ? <button onClick={() => deleteProduct(product.id)} className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition"><Trash2 size={16} /></button> : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

export default Products
