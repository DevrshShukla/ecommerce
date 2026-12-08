const { app, mongoose, start, wrap } = require('../shared/app')(__dirname, 'shop');
const { User, hash, routes, protect } = require('../shared/auth');

const Product = mongoose.model('Product', new mongoose.Schema({
  name: { type: String, required: true },
  price: { type: Number, required: true, min: 1 }
}));
const Order = mongoose.model('Order', new mongoose.Schema({
  userId: String, items: Array, total: Number, status: { type: String, default: 'Placed' }
}, { timestamps: true }));
routes(app, wrap);

const adminOnly = (req, res, next) => req.user.isAdmin ? next() : res.status(403).json({ error: 'Admin only' });

app.get('/api/products', wrap(async (req, res) => res.json(await Product.find())));
app.post('/api/products', protect, adminOnly, wrap(async (req, res) => res.json(await Product.create(req.body))));
app.put('/api/products/:id', protect, adminOnly, wrap(async (req, res) =>
  res.json(await Product.findByIdAndUpdate(req.params.id, req.body, { runValidators: true }))));
app.delete('/api/products/:id', protect, adminOnly, wrap(async (req, res) =>
  res.json(await Product.findByIdAndDelete(req.params.id))));

// Prices come from the database, so a user cannot change them
app.post('/api/orders', protect, wrap(async (req, res) => {
  const items = [];
  for (const { id, qty } of req.body.cart || []) {
    const p = await Product.findById(id);
    if (!p || !Number.isInteger(qty) || qty < 1) throw new Error('Invalid cart item');
    items.push({ name: p.name, price: p.price, qty });
  }
  if (!items.length) throw new Error('Cart is empty');
  const total = items.reduce((sum, i) => sum + i.price * i.qty, 0);
  res.json(await Order.create({ userId: req.user.id, items, total }));
}));
// Admin sees all orders, users see their own
app.get('/api/orders', protect, wrap(async (req, res) =>
  res.json(await Order.find(req.user.isAdmin ? {} : { userId: req.user.id }))));
app.put('/api/orders/:id', protect, adminOnly, wrap(async (req, res) =>
  res.json(await Order.findByIdAndUpdate(req.params.id, { status: 'Delivered' }))));

// Create the admin account once, using values from .env
start().then(async () => {
  const email = process.env.ADMIN_EMAIL.toLowerCase();
  if (!(await User.findOne({ email })))
    await User.create({ email, password: hash(process.env.ADMIN_PASSWORD), isAdmin: true });
});
