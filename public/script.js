let products = [];
const cart = {}; // product id -> quantity
let pendingEditId = null;
let pendingDeleteId = null;

const authSection = $('auth-section');
const authForm = $('auth-form');
const productForm = $('product-form');
const logoutBtn = $('logout-btn');
const loginBtn = $('login-btn');
const registerBtn = $('register-btn');
const roleBadge = $('role-badge');
const togglePasswordBtn = $('toggle-password');
const passwordInput = $('password');
const addProductBtn = $('add-product-btn');
const searchInput = $('search-input');
const orderBtn = $('order-btn');
const statusBanner = $('status-banner');
const editPriceDialog = $('edit-price-dialog');
const editPriceForm = $('edit-price-form');
const editPriceInput = $('edit-price-input');
const editPriceDesc = $('edit-price-desc');
const cancelPriceBtn = $('cancel-price-btn');
const deleteDialog = $('delete-dialog');
const deleteDialogDesc = $('delete-dialog-desc');

let statusTimer;

// Sync ARIA validation state with native :user-invalid
const linkError = (el, shown) => {
  const errorId = el.dataset.error;
  if (!errorId) return;
  const ids = (el.getAttribute('aria-describedby') || '').split(/\s+/).filter((id) => id && id !== errorId);
  if (shown) ids.push(errorId);
  if (ids.length) el.setAttribute('aria-describedby', ids.join(' '));
  else el.removeAttribute('aria-describedby');
};

const announcer = document.createElement('div');
announcer.setAttribute('aria-live', 'polite');
announcer.classList.add('visually-hidden');
document.body.append(announcer);
let announceTimer;
let announcedField;

const spokenText = (node) => {
  const copy = node.cloneNode(true);
  copy.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove());
  copy.querySelectorAll('[role="img"][aria-label]').forEach((n) => n.replaceWith(`${n.getAttribute('aria-label')}: `));
  return copy.textContent.replace(/\s+/g, ' ').trim();
};

const announceError = (el) => {
  const error = document.getElementById(el.dataset.error);
  if (!error) return;
  const label = el.labels?.[0] ? `${spokenText(el.labels[0])}: ` : '';
  clearTimeout(announceTimer);
  announcer.textContent = '';
  announcedField = el;
  announceTimer = setTimeout(() => {
    announcer.textContent = label + spokenText(error);
  }, 500);
};

const flagged = new WeakSet();
const announced = new WeakSet();
const syncAria = (el, announce = false) => {
  if (!el.matches?.('input, select, textarea')) return;
  const invalid = el.matches(':user-invalid');
  if (invalid) {
    if (announce && !announced.has(el)) {
      announceError(el);
      announced.add(el);
    }
    el.setAttribute('aria-invalid', 'true');
    linkError(el, true);
    flagged.add(el);
  } else if (flagged.has(el) || el.getAttribute('aria-invalid') !== 'true') {
    el.setAttribute('aria-invalid', 'false');
    linkError(el, false);
    flagged.delete(el);
    announced.delete(el);
    if (announcedField === el) {
      clearTimeout(announceTimer);
      announcer.textContent = '';
    }
  }
};

document.querySelectorAll('form input').forEach((el) => syncAria(el));
document.addEventListener('blur', (e) => syncAria(e.target, true), true);
document.addEventListener('input', (e) => {
  if (e.target.hasAttribute('aria-invalid')) syncAria(e.target);
});
document.addEventListener('invalid', (e) => {
  announced.add(e.target);
  syncAria(e.target);
}, true);
document.addEventListener('reset', (e) => {
  setTimeout(() => [...(e.target.elements || [])].forEach((el) => syncAria(el)));
}, true);

function showStatus(message) {
  clearTimeout(statusTimer);
  statusBanner.textContent = message;
  statusBanner.hidden = false;
  statusTimer = setTimeout(() => {
    statusBanner.hidden = true;
  }, 4000);
}

function formatMoney(value) {
  const num = Number(value) || 0;
  return num.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

function initials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'P';
  return (parts[0][0] + (parts[1]?.[0] || '')).toUpperCase();
}

function updateAuthUI() {
  const signedIn = Boolean(sessionStorage.token);
  const isAdmin = sessionStorage.isAdmin === 'true';
  authSection.hidden = signedIn;
  logoutBtn.hidden = !signedIn;
  $('admin').hidden = !isAdmin;
  roleBadge.hidden = !signedIn;
  roleBadge.textContent = isAdmin ? 'Admin' : 'Customer';
}

function renderProducts() {
  const isAdmin = sessionStorage.isAdmin === 'true';
  const query = searchInput.value.trim().toLowerCase();
  const filtered = products.filter((p) => !query || String(p.name || '').toLowerCase().includes(query));

  $('stat-products').textContent = products.length;
  $('products-meta').textContent = products.length
    ? `Showing ${filtered.length} of ${products.length} ${products.length === 1 ? 'product' : 'products'}`
    : 'No products in catalog yet';

  if (!filtered.length) {
    $('products').innerHTML = '';
    $('products-empty').hidden = false;
    $('products-empty-title').textContent = products.length ? 'No matching products' : 'No products yet';
    $('products-empty-desc').textContent = products.length
      ? 'Try searching for a different product name.'
      : 'Sign in as admin to add products to the catalog.';
    return;
  }

  $('products-empty').hidden = true;
  $('products').innerHTML = filtered.map((p) => `<article class="product-card">
    <div class="product-top">
      <span class="product-monogram" aria-hidden="true">${safe(initials(p.name))}</span>
      <span class="price-badge">${formatMoney(p.price)}</span>
    </div>
    <h3 class="product-title">${safe(p.name)}</h3>
    <div class="product-actions">
      <button type="button" class="btn btn-primary btn-sm" data-action="add-cart" data-id="${safe(p._id)}">Add to cart</button>
      ${isAdmin ? `<div class="admin-row-actions">
        <button type="button" class="btn btn-secondary btn-sm" data-action="edit-product" data-id="${safe(p._id)}">Edit price</button>
        <button type="button" class="btn btn-ghost-danger btn-sm" data-action="delete-product" data-id="${safe(p._id)}">Delete</button>
      </div>` : ''}
    </div>
  </article>`).join('');
}

function showCart() {
  const entries = Object.entries(cart)
    .map(([id, qty]) => ({ id, qty, product: products.find((x) => x._id === id) }))
    .filter((item) => item.product);

  const itemCount = entries.reduce((sum, item) => sum + item.qty, 0);
  const total = entries.reduce((sum, item) => sum + item.product.price * item.qty, 0);

  $('stat-cart').textContent = itemCount;
  $('cart-meta').textContent = `${itemCount} ${itemCount === 1 ? 'item' : 'items'} selected`;

  if (!entries.length) {
    $('cart').innerHTML = '<div class="empty-state compact"><p>Your cart is empty. Add products from the catalog.</p></div>';
    $('cart-footer').hidden = true;
    return;
  }

  $('cart-footer').hidden = false;
  $('cart-total').textContent = formatMoney(total);
  $('cart').innerHTML = entries.map(({ id, qty, product }) => `<div class="cart-item">
    <div class="cart-item-info">
      <div class="cart-item-name">${safe(product.name)}</div>
      <div class="cart-item-meta">${formatMoney(product.price)} × ${qty} = ${formatMoney(product.price * qty)}</div>
    </div>
    <div class="qty-controls">
      <button type="button" class="btn btn-secondary qty-btn" data-action="cart-dec" data-id="${safe(id)}" aria-label="Decrease quantity of ${safe(product.name)}">−</button>
      <span class="qty-value">${qty}</span>
      <button type="button" class="btn btn-secondary qty-btn" data-action="cart-inc" data-id="${safe(id)}" aria-label="Increase quantity of ${safe(product.name)}">+</button>
    </div>
  </div>`).join('');
}

function change(id, step) {
  cart[id] = (cart[id] || 0) + step;
  if (cart[id] < 1) delete cart[id];
  showCart();
}

function renderOrders(orders) {
  $('orders-guest').hidden = true;
  if (!orders.length) {
    $('orders').innerHTML = '';
    $('orders-empty').hidden = false;
    $('orders-meta').textContent = 'No orders placed yet';
    return;
  }

  const isAdmin = sessionStorage.isAdmin === 'true';
  $('orders-empty').hidden = true;
  $('orders-meta').textContent = `${orders.length} ${orders.length === 1 ? 'order' : 'orders'} found`;
  $('orders').innerHTML = orders.map((o) => {
    const isDelivered = o.status === 'Delivered';
    const itemsText = (o.items || []).map((i) => `${safe(i.name)} × ${i.qty}`).join(', ');
    return `<div class="order-card">
      <div>
        <div class="order-items">${itemsText}</div>
        <div class="order-meta">
          <span class="order-total">Total: ${formatMoney(o.total)}</span>
          <span class="order-status ${isDelivered ? 'is-delivered' : 'is-placed'}">${safe(o.status)}</span>
        </div>
      </div>
      ${isAdmin && o.status === 'Placed'
        ? `<button type="button" class="btn btn-secondary btn-sm" data-action="deliver" data-id="${safe(o._id)}">Mark delivered</button>`
        : ''}
    </div>`;
  }).join('');
}

async function load() {
  updateAuthUI();
  products = await api('/api/products');
  renderProducts();
  showCart();

  if (!sessionStorage.token) {
    $('orders').innerHTML = '';
    $('orders-empty').hidden = true;
    $('orders-guest').hidden = false;
    $('orders-meta').textContent = 'Sign in required to view orders';
    return;
  }

  const orders = await api('/api/orders');
  renderOrders(orders);
}

togglePasswordBtn.addEventListener('click', () => {
  const show = passwordInput.type === 'password';
  passwordInput.type = show ? 'text' : 'password';
  togglePasswordBtn.setAttribute('aria-pressed', String(show));
  togglePasswordBtn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
  togglePasswordBtn.textContent = show ? 'Hide' : 'Show';
});

async function handleAuth(type, btn) {
  if (!authForm.reportValidity()) return;
  btn.disabled = true;
  try {
    await auth(type);
    authForm.reset();
    showStatus(type === 'register' ? 'Account created and signed in.' : 'Signed in successfully.');
  } finally {
    btn.disabled = false;
  }
}

authForm.addEventListener('submit', (e) => {
  e.preventDefault();
  handleAuth('login', loginBtn);
});

registerBtn.addEventListener('click', () => {
  handleAuth('register', registerBtn);
});

logoutBtn.addEventListener('click', () => {
  sessionStorage.removeItem('token');
  sessionStorage.removeItem('isAdmin');
  load();
  showStatus('Signed out.');
});

productForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  addProductBtn.disabled = true;
  try {
    await api('/api/products', 'POST', { name: $('name').value, price: $('price').value });
    productForm.reset();
    await load();
    showStatus('Product added to catalog.');
  } finally {
    addProductBtn.disabled = false;
  }
});

$('products').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-action]');
  if (!btn) return;
  const id = btn.dataset.id;
  const product = products.find((p) => p._id === id);
  if (!product) return;

  if (btn.dataset.action === 'add-cart') {
    change(id, 1);
    showStatus(`Added "${product.name}" to cart.`);
  } else if (btn.dataset.action === 'edit-product') {
    pendingEditId = id;
    editPriceDesc.textContent = `Set a new price for ${product.name}.`;
    editPriceInput.value = product.price;
    syncAria(editPriceInput);
    editPriceDialog.showModal();
  } else if (btn.dataset.action === 'delete-product') {
    pendingDeleteId = id;
    deleteDialogDesc.textContent = `Remove "${product.name}" from the catalog?`;
    deleteDialog.showModal();
  }
});

$('cart').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-action]');
  if (!btn) return;
  if (btn.dataset.action === 'cart-inc') change(btn.dataset.id, 1);
  else if (btn.dataset.action === 'cart-dec') change(btn.dataset.id, -1);
});

$('orders').addEventListener('click', async (e) => {
  const btn = e.target.closest('button[data-action="deliver"]');
  if (!btn) return;
  btn.disabled = true;
  try {
    await api('/api/orders/' + btn.dataset.id, 'PUT');
    await load();
    showStatus('Order marked as delivered.');
  } finally {
    btn.disabled = false;
  }
});

orderBtn.addEventListener('click', async () => {
  orderBtn.disabled = true;
  try {
    await api('/api/orders', 'POST', { cart: Object.entries(cart).map(([id, qty]) => ({ id, qty })) });
    for (const id in cart) delete cart[id];
    await load();
    showStatus('Order placed successfully.');
  } finally {
    orderBtn.disabled = false;
  }
});

editPriceForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!pendingEditId) return;
  const id = pendingEditId;
  pendingEditId = null;
  editPriceDialog.close();
  await api('/api/products/' + id, 'PUT', { price: editPriceInput.value });
  await load();
  showStatus('Product price updated.');
});

cancelPriceBtn.addEventListener('click', () => {
  pendingEditId = null;
  editPriceDialog.close();
});

editPriceDialog.addEventListener('close', () => {
  editPriceDialog.returnValue = '';
});

deleteDialog.addEventListener('close', async () => {
  const choice = deleteDialog.returnValue;
  deleteDialog.returnValue = '';
  const targetId = pendingDeleteId;
  pendingDeleteId = null;
  if (choice !== 'delete' || !targetId) return;

  await api('/api/products/' + targetId, 'DELETE');
  delete cart[targetId];
  await load();
  showStatus('Product deleted.');
});

searchInput.addEventListener('input', renderProducts);

load();
