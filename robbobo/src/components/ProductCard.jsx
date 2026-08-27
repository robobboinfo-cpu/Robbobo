import { Link } from 'react-router-dom'
import { Star } from 'lucide-react'

const ProductCard = ({ product }) => {
  const rating = product.rating || 4.5

  return (
    <Link to={`/product/${product.id}`} className="product-card amazon-product-card">
      <div className="product-media amazon-product-media">
        <img src={product.image} alt={product.name} onError={(e) => { e.target.style.display = 'none' }} />
      </div>

      <div className="product-body amazon-product-body">
        <h3 className="product-title amazon-product-title">{product.name}</h3>
        <div className="amazon-rating-row">
          <span className="amazon-stars">
            <Star size={14} fill="#de7921" color="#de7921" />
            <span>{rating}</span>
          </span>
          <span className="supporting-text">({product.reviews || 0})</span>
        </div>
        <div className="price-line" style={{ marginTop: 6 }}>
          <span className="amazon-price-symbol">GHc</span>
          <span className="price-main amazon-price-main">{product.price.toFixed(2)}</span>
        </div>
        {product.oldPrice ? <div className="supporting-text">List: <span className="price-old">GHc{product.oldPrice.toFixed(2)}</span></div> : null}
        <div className="supporting-text" style={{ marginTop: 8 }}>FREE delivery available</div>
        <div className="supporting-text">Ships from {product.category}</div>
      </div>
    </Link>
  )
}

export default ProductCard
