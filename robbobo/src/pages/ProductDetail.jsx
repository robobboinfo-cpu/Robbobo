import { useContext, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { CheckCircle2, RotateCcw, ShieldCheck, Truck } from 'lucide-react'
import { CartContext } from '../context/CartContext'
import { useSiteContent } from '../context/SiteContentContext'
import { useProducts } from '../context/ProductContext'
import ProductCard from '../components/ProductCard'

const hiddenSpecificationKeys = new Set([
  'stock',
  'stock_count',
  'stocks',
  'inventory',
  'inventory_count',
  'quantity',
  'quantity_left',
  'qty',
  'units_left',
  'remaining',
  'remaining_units',
  'available_stock',
])

const ProductDetail = () => {
  const { id } = useParams()
  const navigate = useNavigate()
  const { addToCart } = useContext(CartContext)
  const { siteContent } = useSiteContent()
  const productPageContent = siteContent.productPageContent
  const { products, getProductById, loading } = useProducts()
  const product = getProductById(id)
  const [quantity, setQuantity] = useState(1)
  const [activeImage, setActiveImage] = useState(0)
  const reasonIcons = [<ShieldCheck size={16} color="#0f9d58" key="secure" />, <Truck size={16} color="#0f9d58" key="truck" />, <RotateCcw size={16} color="#0f9d58" key="rotate" />]

  const related = useMemo(() => {
    if (!product) return []
    return products.filter((item) => item.category === product.category && String(item.id) !== String(product.id)).slice(0, 4)
  }, [product, products])

  if (loading) return <div className="page-section"><div className="page-shell"><div className="empty-shell">Loading product...</div></div></div>
  if (!product) {
    return (
      <div className="page-section">
        <div className="page-shell">
          <div className="empty-shell page-card">
            <h1 style={{ color: '#222' }}>Product not found</h1>
            <p className="section-copy">This listing may have been removed or the link is invalid.</p>
            <button type="button" className="btn-primary" onClick={() => navigate('/products')}>Back to products</button>
          </div>
        </div>
      </div>
    )
  }

  const discount = product.oldPrice ? Math.round(((product.oldPrice - product.price) / product.oldPrice) * 100) : null
  const images = product.images?.length ? product.images : [product.image]
  const visibleSpecs = Object.entries(product.specs || {}).filter(([key]) => !hiddenSpecificationKeys.has(String(key || '').trim().toLowerCase()))

  return (
    <div className="page-section">
      <div className="page-shell page-grid">
        <div className="breadcrumbs">
          <button type="button" onClick={() => navigate('/')}>Home</button>
          <span>/</span>
          <button type="button" onClick={() => navigate(`/category/${encodeURIComponent(product.category)}`)}>{product.category}</button>
          <span>/</span>
          <span>{product.name}</span>
        </div>

        <section className="detail-grid">
          <div className="gallery-grid">
            <div className="gallery-main">
              <img src={images[activeImage]} alt={product.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            </div>
            <div className="gallery-thumbs">
              {images.slice(0, 4).map((image, index) => (
                <button key={`${product.id}-${index}`} type="button" className="gallery-thumb" onClick={() => setActiveImage(index)} style={{ padding: 0, borderColor: index === activeImage ? '#febd69' : undefined }}>
                  <img src={image} alt={`${product.name} ${index + 1}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                </button>
              ))}
            </div>
          </div>

          <div className="detail-summary">
            <div className="page-card" style={{ padding: 24 }}>
              <div className="inline-stats" style={{ marginBottom: 8 }}>
                <span className="supporting-text">{product.category}</span>
                {product.subcategory ? <span className="supporting-text">{product.subcategory}</span> : null}
              </div>
              <h1 className="section-title">{product.name}</h1>
              <div className="inline-stats" style={{ marginTop: 8 }}>
                <span className="supporting-text">â˜… {product.rating}</span>
                <span className="supporting-text">({product.reviews} reviews)</span>
              </div>

              <div className="summary-card" style={{ marginTop: 12, background: '#fff7ed' }}>
                <div className="price-line">
                  <span className="price-main" style={{ fontSize: '1.9rem' }}>GHc{product.price.toFixed(2)}</span>
                  {product.oldPrice ? <span className="price-old">GHc{product.oldPrice.toFixed(2)}</span> : null}
                  {discount ? <span className="alibaba-badge orange">Save {discount}%</span> : null}
                </div>
                <p className="supporting-text" style={{ marginTop: 8 }}>{productPageContent.freeDeliveryText}</p>
              </div>

              <div
                className="section-copy product-description-copy product-description-scroll"
                style={{ marginTop: 10, fontSize: '0.9rem' }}
              >
                {product.description}
              </div>

              <div className="page-grid" style={{ gap: 10, marginTop: 14 }}>
                <div>
                  <div style={{ fontWeight: 700, marginBottom: 8, color: '#222', fontSize: '0.9rem' }}>Quantity</div>
                  <div className="qty-stepper">
                    <button type="button" onClick={() => setQuantity((v) => Math.max(1, v - 1))}>-</button>
                    <strong>{quantity}</strong>
                    <button type="button" onClick={() => setQuantity((v) => v + 1)}>+</button>
                  </div>
                </div>

                <div className="stack-row">
                  <button type="button" className="btn-secondary" onClick={() => addToCart(product, quantity)}>Add to cart</button>
                  <button type="button" className="btn-dark" onClick={() => { addToCart(product, quantity); navigate('/checkout') }}>Buy now</button>
                </div>
              </div>
            </div>

            <div className="page-card" style={{ padding: 20 }}>
              <div style={{ fontWeight: 800, color: '#0f1111', marginBottom: 14, fontSize: '0.86rem', textTransform: 'uppercase', letterSpacing: '0.1em' }}>
                {productPageContent.whyShopTitle}
              </div>
              <div className="page-grid" style={{ gap: 12 }}>
                {productPageContent.reasons.map((item, index) => (
                  <div key={item.title} className="stack-row" style={{ alignItems: 'flex-start', gap: 10 }}>
                    <span style={{ marginTop: 2 }}>{reasonIcons[index] || reasonIcons[0]}</span>
                    <div>
                      <div style={{ fontWeight: 700, color: '#222', fontSize: '0.9rem' }}>{item.title}</div>
                      <div className="supporting-text">{item.copy}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="page-grid sidebar-split">
          <div className="page-card" style={{ padding: 24 }}>
            <h2 style={{ margin: 0, color: '#222' }}>Product specifications</h2>
            <div className="spec-grid" style={{ marginTop: 16 }}>
              {visibleSpecs.map(([key, value]) => (
                <div key={key} className="spec-row">
                  <strong style={{ textTransform: 'capitalize', color: '#222' }}>{key.replace(/_/g, ' ')}</strong>
                  <span className="supporting-text">{value}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="info-card">
            <div style={{ fontWeight: 800, color: '#0f1111', marginBottom: 12, fontSize: '0.86rem', textTransform: 'uppercase', letterSpacing: '0.1em' }}>
              {productPageContent.guaranteesTitle}
            </div>
            <div className="page-grid" style={{ gap: 10 }}>
              {productPageContent.guarantees.map((item) => (
                <div key={item} className="stack-row" style={{ alignItems: 'center', gap: 8 }}>
                  <CheckCircle2 size={16} color="#0f9d58" />
                  <span className="supporting-text">{item}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {related.length > 0 && (
          <section className="page-grid">
            <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800, color: '#0f1111' }}>More from {product.category}</h2>
            <div className="products-grid">
              {related.map((item) => <ProductCard key={item.id} product={item} />)}
            </div>
          </section>
        )}
      </div>
    </div>
  )
}

export default ProductDetail
