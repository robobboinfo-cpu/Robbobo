import { useContext, useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { CartContext } from '../context/CartContext'
import { useProducts } from '../context/ProductContext'
import { useSiteContent } from '../context/SiteContentContext'
import ProductCard from '../components/ProductCard'
import { buildMenuTree, defaultStoreMenuItems, fetchStoreMenuItems } from '../lib/storeMenu'
import { supabase } from '../lib/supabase'
import { buildDepartmentSubcategoryMap, productMatchesCategory } from '../lib/productCategories'

const ProductListRow = ({ product, onAddToCart, onOpen }) => {
  const discount = product.oldPrice ? Math.round(((product.oldPrice - product.price) / product.oldPrice) * 100) : null

  return (
    <article className="page-card listing-row" style={{ padding: 18 }}>
      <button type="button" onClick={() => onOpen(product.id)} style={{ padding: 0, border: 'none', background: 'none' }}>
        <img src={product.image} alt={product.name} style={{ width: '100%', aspectRatio: '1 / 1', objectFit: 'cover', borderRadius: 18 }} />
      </button>
      <div>
        <div className="product-meta">{product.category}</div>
        <h3 style={{ margin: '8px 0', color: '#222' }}>{product.name}</h3>
        <p className="section-copy" style={{ marginTop: 0 }}>{product.description}</p>
        <div className="inline-stats" style={{ marginTop: 12 }}>
          <span className="supporting-text">{product.subcategory}</span>
          <span className="supporting-text">{product.rating} rating</span>
          <span className="supporting-text">{product.reviews} reviews</span>
          {product.sold ? <span className="supporting-text">{product.sold}</span> : null}
        </div>
      </div>
      <div className="page-grid" style={{ gap: 12, justifyItems: 'end' }}>
        <div style={{ textAlign: 'right' }}>
          <div className="price-main">GHc{product.price.toFixed(2)}</div>
          {product.oldPrice ? <div className="price-old">GHc{product.oldPrice.toFixed(2)}</div> : null}
          {discount ? <span className="alibaba-badge orange" style={{ marginTop: 8 }}>Save {discount}%</span> : null}
        </div>
        <button type="button" className="btn-primary" onClick={() => onAddToCart(product, 1)}>Add to cart</button>
      </div>
    </article>
  )
}

export default function ProductsPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { addToCart } = useContext(CartContext)
  const { products } = useProducts()
  const { siteContent } = useSiteContent()
  const [menuItems, setMenuItems] = useState(defaultStoreMenuItems)

  const [selectedCategory, setSelectedCategory] = useState(searchParams.get('category') || 'All')
  const [searchTerm, setSearchTerm] = useState(searchParams.get('search') || '')
  const [sortBy, setSortBy] = useState(searchParams.get('sort') || 'popular')
  const [viewMode, setViewMode] = useState('grid')
  const [isMobile, setIsMobile] = useState(() => window.innerWidth <= 760)
  const dealsOnly = searchParams.get('deals') === 'true'
  const menuTree = useMemo(() => buildMenuTree(menuItems), [menuItems])
  const departmentSubcategoryMap = useMemo(() => buildDepartmentSubcategoryMap(menuTree.departments), [menuTree.departments])

  useEffect(() => {
    const loadMenuItems = async () => {
      try {
        const { data } = await fetchStoreMenuItems(supabase)
        setMenuItems(data || defaultStoreMenuItems)
      } catch {
        setMenuItems(defaultStoreMenuItems)
      }
    }

    loadMenuItems()
  }, [])

  useEffect(() => {
    const media = window.matchMedia('(max-width: 760px)')
    const syncMobileState = (event) => {
      const nextIsMobile = event.matches
      setIsMobile(nextIsMobile)
      if (nextIsMobile) {
        setViewMode('grid')
      }
    }

    syncMobileState(media)
    media.addEventListener('change', syncMobileState)

    return () => media.removeEventListener('change', syncMobileState)
  }, [])

  const filteredProducts = useMemo(() => {
    let list = [...products]

    if (selectedCategory !== 'All') list = list.filter((product) => productMatchesCategory(product, selectedCategory, departmentSubcategoryMap))

    if (searchTerm.trim()) {
      const query = searchTerm.trim().toLowerCase()
      list = list.filter((product) => [product.name, product.description, product.category, product.subcategory, ...(product.categories || [])].filter(Boolean).some((field) => field.toLowerCase().includes(query)))
    }

    if (dealsOnly) list = list.filter((product) => product.oldPrice)

    switch (sortBy) {
      case 'price-low':
        list.sort((a, b) => a.price - b.price)
        break
      case 'price-high':
        list.sort((a, b) => b.price - a.price)
        break
      case 'rating':
        list.sort((a, b) => (b.rating || 0) - (a.rating || 0))
        break
      case 'newest':
        list.sort((a, b) => Number(b.id) - Number(a.id))
        break
      default:
        list.sort((a, b) => (b.reviews || 0) - (a.reviews || 0))
    }

    return list
  }, [dealsOnly, departmentSubcategoryMap, products, searchTerm, selectedCategory, sortBy])

  const allCategories = [{ name: 'All' }, ...(siteContent.categories || [])]

  return (
    <div className="page-section">
      <div className="page-shell page-grid">
        <section className="page-card amazon-page-banner">
          <span className="alibaba-badge soft">All products</span>
          <h1 className="section-title" style={{ color: '#fff', marginTop: 12 }}>Browse the full catalog</h1>
          <p className="section-copy" style={{ color: 'rgba(255,255,255,0.78)' }}>
            Search, filter by category, sort by price or rating, and find exactly what you need from Robbobo's full product range.
          </p>
        </section>

        <section className="listing-layout">
          <aside className="filter-panel page-grid">
            <div>
              <p className="alibaba-panel-title">Quick filters</p>
              <div className="category-chip-row">
                <button type="button" className={`filter-chip ${dealsOnly ? 'active' : ''}`} onClick={() => navigate('/products?deals=true')}>Deals</button>
                <button type="button" className="filter-chip" onClick={() => navigate('/products?sort=newest')}>New arrivals</button>
                <button type="button" className="filter-chip" onClick={() => navigate('/category/Electronics')}>Electronics</button>
              </div>
            </div>

            <div>
              <p className="alibaba-panel-title">Categories</p>
              <div className="category-list">
                {allCategories.map((category) => (
                  <button key={category.name} type="button" className={selectedCategory === category.name ? 'active' : ''} onClick={() => setSelectedCategory(category.name)}>
                    {category.name}
                  </button>
                ))}
              </div>
            </div>
          </aside>

          <div className="page-grid">
            <div className="listing-toolbar">
              <div className="toolbar-grid">
                <input className="field" value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} placeholder="Search products, departments, and keywords" />
                <select className="select" value={sortBy} onChange={(event) => setSortBy(event.target.value)}>
                  <option value="popular">Most popular</option>
                  <option value="newest">Newest</option>
                  <option value="rating">Top rated</option>
                  <option value="price-low">Price low to high</option>
                  <option value="price-high">Price high to low</option>
                </select>
                <div className="category-chip-row" style={{ justifyContent: 'flex-end' }}>
                  <button type="button" className={`filter-chip ${viewMode === 'grid' ? 'active' : ''}`} onClick={() => setViewMode('grid')}>Grid</button>
                  {!isMobile ? (
                    <button type="button" className={`filter-chip ${viewMode === 'list' ? 'active' : ''}`} onClick={() => setViewMode('list')}>List</button>
                  ) : null}
                </div>
              </div>
              <div className="category-chip-row" style={{ marginTop: 12 }}>
                <button type="button" className={`filter-chip ${dealsOnly ? 'active' : ''}`} onClick={() => navigate('/products?deals=true')}>Deals</button>
                <button type="button" className="filter-chip" onClick={() => navigate('/products?sort=newest')}>New arrivals</button>
                <button type="button" className="filter-chip" onClick={() => navigate('/category/Electronics')}>Electronics</button>
              </div>
            </div>

            <div className="stack-row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="supporting-text">{filteredProducts.length} results</span>
              {dealsOnly ? <span className="alibaba-badge orange">Deals filter active</span> : null}
            </div>

            {viewMode === 'grid' || isMobile ? (
              <div className="products-grid">
                {filteredProducts.map((product) => <ProductCard key={product.id} product={product} />)}
              </div>
            ) : (
              <div className="page-grid">
                {filteredProducts.map((product) => (
                  <ProductListRow key={product.id} product={product} onAddToCart={addToCart} onOpen={(id) => navigate(`/product/${id}`)} />
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}
