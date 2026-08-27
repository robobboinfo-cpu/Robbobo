import rawProducts from '../data/products'
import rawOrders from '../data/orders'

export const fallbackProducts = rawProducts.map((product) => ({
  id: String(product.id),
  name: product.name,
  category: product.category,
  subcategory: product.category,
  price: Number(product.price || 0),
  store_price: Number(product.store_price || 0),
  source_merchant: product.source_merchant || '',
  old_price: null,
  stock: Number(product.stock || 0),
  image: product.image || '',
  images: product.image ? [product.image] : [],
  rating: Number(product.rating || 4.5),
  reviews_count: Number(product.orders || 0),
  status: product.status || 'active',
  tag: null,
  description: '',
  specs: {},
}))

export const fallbackOrders = rawOrders.map((order, index) => ({
  id: `fallback-${index + 1}`,
  order_number: order.id,
  customer_name: order.customer?.name || 'Unknown customer',
  customer_email: order.customer?.email || '',
  user_email: order.customer?.email || '',
  items: (order.items || []).map((item) => ({
    name: item.name,
    qty: Number(item.qty || 1),
    quantity: Number(item.qty || 1),
    price: Number(item.price || 0),
    subtotal: Number(item.qty || 1) * Number(item.price || 0),
  })),
  total: Number(order.total || 0),
  subtotal: Number(order.total || 0),
  shipping: 0,
  tax: 0,
  status: order.status || 'processing',
  payment_status: order.paymentStatus || 'pending',
  payment_method: 'cash_on_delivery',
  shipping_method: 'standard',
  estimated_delivery: null,
  created_at: new Date(order.date || Date.now()).toISOString(),
  shipping_address: {
    country: order.customer?.country || '',
  },
}))
