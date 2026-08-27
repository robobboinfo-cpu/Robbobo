const orders = [
  {
    id: "ORD-001",
    customer: { name: "John Smith", email: "john@example.com", country: "United States" },
    items: [
      { name: "Wireless Bluetooth Earbuds Pro", qty: 100, price: 12.50 },
    ],
    total: 1250.00,
    status: "delivered",
    paymentStatus: "paid",
    date: "2026-02-20",
  },
  {
    id: "ORD-002",
    customer: { name: "Sarah Johnson", email: "sarah@example.com", country: "United Kingdom" },
    items: [
      { name: "Men's Casual Cotton T-Shirt", qty: 500, price: 3.20 },
    ],
    total: 1600.00,
    status: "shipped",
    paymentStatus: "paid",
    date: "2026-02-19",
  },
  {
    id: "ORD-003",
    customer: { name: "Mike Chen", email: "mike@example.com", country: "Canada" },
    items: [
      { name: "Smart Home LED Bulb RGB WiFi", qty: 200, price: 2.80 },
      { name: "Organic Face Serum Vitamin C", qty: 50, price: 4.50 },
    ],
    total: 785.00,
    status: "processing",
    paymentStatus: "paid",
    date: "2026-02-19",
  },
  {
    id: "ORD-004",
    customer: { name: "Emma Wilson", email: "emma@example.com", country: "Australia" },
    items: [
      { name: "Portable Camping Tent 4-Person", qty: 20, price: 28.00 },
    ],
    total: 560.00,
    status: "pending",
    paymentStatus: "pending",
    date: "2026-02-18",
  },
  {
    id: "ORD-005",
    customer: { name: "Ahmed Hassan", email: "ahmed@example.com", country: "Ghana" },
    items: [
      { name: "Kids Educational Building Blocks", qty: 100, price: 5.60 },
    ],
    total: 560.00,
    status: "delivered",
    paymentStatus: "paid",
    date: "2026-02-17",
  },
  {
    id: "ORD-006",
    customer: { name: "Lisa Park", email: "lisa@example.com", country: "South Korea" },
    items: [
      { name: "Wireless Bluetooth Earbuds Pro", qty: 200, price: 12.50 },
      { name: "Men's Casual Cotton T-Shirt", qty: 300, price: 3.20 },
    ],
    total: 3460.00,
    status: "shipped",
    paymentStatus: "paid",
    date: "2026-02-16",
  },
]

export default orders