import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowDownRight, ArrowLeft, ArrowRight, ArrowUpRight, BadgeCheck, Boxes,
  Check, ChevronRight, CircleDollarSign, ClipboardList, Clock3, Heart, Mail,
  LayoutDashboard, LogOut, PackageCheck, PackagePlus, RefreshCw, Search,
  Settings, ShieldCheck, ShoppingBag, Store, Users, X,
} from 'lucide-react';
import { api, apiErrorMessage } from './api.js';

const cash = value => `${new Intl.NumberFormat('en-RW', { maximumFractionDigits: 0 }).format(value || 0)} RWF`;
const parseSpecs = value => String(value || '').split('\n').map(line => {
  const [name, ...parts] = line.split(':');
  return { name: name?.trim(), value: parts.join(':').trim() };
}).filter(spec => spec.name && spec.value).slice(0, 25);

const roleTitles = { ADMIN: 'Administrator', SELLER: 'Seller', CUSTOMER: 'Customer' };
const tabTitles = {
  overview: 'Overview', users: 'Customers & sellers', products: 'Products', orders: 'Orders',
  payments: 'Payment records', reviews: 'Reviews', deliveries: 'Deliveries',
  reports: 'Reports', settings: 'Marketplace settings', categories: 'Categories', support: 'Support inbox',
  audit: 'Audit log', 'new-product': 'Add a product', business: 'Business profile',
  wishlist: 'Wishlist', addresses: 'Delivery addresses', profile: 'My profile',
};

function getNavigation(role) {
  if (role === 'ADMIN') return [
    ['overview', 'Overview', LayoutDashboard], ['users', 'People', Users],
    ['support', 'Support inbox', Mail],
    ['products', 'Products', Boxes], ['orders', 'Orders', ClipboardList],
    ['payments', 'Payments', CircleDollarSign], ['reviews', 'Reviews', Check],
    ['deliveries', 'Deliveries', Store], ['reports', 'Reports', ArrowUpRight],
    ['settings', 'Settings', Settings], ['categories', 'Categories', Boxes],
    ['audit', 'Audit log', ShieldCheck],
  ];
  if (role === 'SELLER') return [
    ['overview', 'Overview', LayoutDashboard], ['products', 'My products', Boxes],
    ['orders', 'Orders', ClipboardList], ['new-product', 'Add a product', PackagePlus],
    ['business', 'Business profile', Store], ['reports', 'Sales reports', ArrowUpRight],
    ['reviews', 'Customer reviews', Heart],
  ];
  return [
    ['overview', 'Overview', LayoutDashboard], ['orders', 'My orders', ClipboardList],
    ['wishlist', 'Wishlist', Heart], ['reviews', 'My reviews', Check],
    ['addresses', 'Delivery addresses', Store], ['profile', 'My profile', Settings],
  ];
}

export default function Dashboard({ user, onLogout, notify }) {
  const location = useLocation();
  const navigate = useNavigate();
  const role = user?.role || 'CUSTOMER';
  const tab = location.pathname.split('/')[2] || 'overview';
  const navItems = getNavigation(role);
  const [accountUser, setAccountUser] = useState(user);
  const [stats, setStats] = useState({});
  const [items, setItems] = useState([]);
  const [categories, setCategories] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [editing, setEditing] = useState(null);
  const [editingCategory, setEditingCategory] = useState(null);
  const [orderDetails, setOrderDetails] = useState(null);
  const [selectedContact, setSelectedContact] = useState(null);
  const requestId = useRef(0);

  const load = useCallback(async (refresh = false) => {
    const request = ++requestId.current;
    setError('');
    setLoading(!refresh);
    setRefreshing(refresh);
    try {
      if (role === 'ADMIN') {
        const [summary, people, products, orders, cats, audit, payments, reviews, deliveries, settings, sales, inventory, recent, support] = await Promise.all([
          api.get('/admin/summary'), api.get('/admin/users'), api.get('/admin/products'),
          api.get('/admin/orders'), api.get('/admin/categories'), api.get('/admin/audit-logs'),
          api.get('/admin/payments'), api.get('/admin/reviews'), api.get('/admin/deliveries'),
          api.get('/admin/settings'), api.get('/admin/reports/sales'),
          api.get('/admin/reports/inventory'), api.get('/admin/recent-transactions'),
          api.get('/admin/contact-messages'),
        ]);
        if (request !== requestId.current) return;
        setStats({
          ...summary.data, settings: settings.data, sales: sales.data,
          inventory: inventory.data, recent: recent.data,
          openSupport: support.data.filter(message => message.status === 'OPEN').length,
        });
        setCategories(cats.data);
        const lists = {
          users: people.data, products: products.data, orders: orders.data,
          categories: cats.data, audit: audit.data, payments: payments.data,
          reviews: reviews.data, deliveries: deliveries.data, support: support.data,
          settings: [settings.data],
        };
        setItems(lists[tab] || []);
      } else if (role === 'SELLER') {
        const [summary, products, orders, cats, profile, reviews, sales] = await Promise.all([
          api.get('/dashboard/seller'), api.get('/seller/products'), api.get('/seller/orders'),
          api.get('/categories'), api.get('/seller/profile'), api.get('/seller/reviews'),
          api.get('/seller/reports/sales'),
        ]);
        if (request !== requestId.current) return;
        setStats({ ...summary.data, sales: sales.data, recentOrders: orders.data });
        setCategories(cats.data);
        const lists = {
          products: products.data, orders: orders.data, business: [profile.data],
          reviews: reviews.data,
        };
        setItems(lists[tab] || []);
      } else {
        const [summary, orders, wishlist, addresses, reviews] = await Promise.all([
          api.get('/dashboard/customer'), api.get('/orders'), api.get('/wishlist'),
          api.get('/addresses'), api.get('/reviews/mine'),
        ]);
        const reviewable = tab === 'reviews'
          ? (await Promise.all(orders.data.filter(order => order.status === 'DELIVERED')
            .map(order => api.get(`/orders/${order.id}/items`)
              .then(response => response.data.map(item => ({ ...item, order_status: order.status })))))).flat()
          : [];
        if (request !== requestId.current) return;
        setStats({ ...summary.data, mineReviews: reviews.data });
        const lists = { orders: orders.data, wishlist: wishlist.data, addresses: addresses.data, reviews: reviewable };
        setItems(lists[tab] || []);
      }
    } catch (requestError) {
      if (request === requestId.current) setError(apiErrorMessage(requestError, 'Could not load this page.'));
    } finally {
      if (request === requestId.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [role, tab]);

  useEffect(() => {
    load();
    return () => { requestId.current += 1; };
  }, [load]);

  const goTab = id => navigate(`/dashboard/${id}`);
  const editProduct = async product => {
    if (role !== 'ADMIN') {
      setEditing(product);
      return;
    }
    try {
      const response = await api.get(`/admin/products/${product.id}`);
      setEditing(response.data);
    } catch (requestError) {
      notify(apiErrorMessage(requestError, 'Product details could not be loaded.'));
    }
  };
  const action = async (url, method, body, success = 'Saved successfully.') => {
    try {
      await api({ url, method, data: body });
      notify(success);
      await load(true);
    } catch (requestError) {
      notify(apiErrorMessage(requestError, 'Could not complete that action.'));
    }
  };

  const addProduct = async event => {
    event.preventDefault();
    const form = event.currentTarget;
    let createdId;
    const values = Object.fromEntries(new FormData(form).entries());
    const file = values.image;
    const body = {
      ...values,
      categoryId: Number(values.categoryId),
      priceRwf: Number(values.priceRwf),
      stock: Number(values.stock),
      specifications: parseSpecs(values.specifications),
    };
    if (!body.imageUrl) delete body.imageUrl;
    delete body.image;
    try {
      const response = await api.post('/products', body);
      createdId = response.data.id;
      if (file?.size) {
        const data = new FormData();
        data.append('image', file);
        await api.post(`/seller/products/${response.data.id}/image`, data);
      }
      notify('Product submitted for approval.');
      form.reset();
      await load(true);
      goTab('products');
    } catch (requestError) {
      if (createdId) {
        notify(`Product #${createdId} was submitted, but its image could not be uploaded: ${apiErrorMessage(requestError, 'Upload failed.')}`);
        await load(true);
        goTab('products');
        return;
      }
      notify(apiErrorMessage(requestError, 'Product could not be submitted.'));
    }
  };

  const saveEdit = async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const file = values.get('image');
    const body = {
      name: values.get('name'),
      description: values.get('description'),
      priceRwf: Number(values.get('priceRwf')),
      stock: Number(values.get('stock')),
      categoryId: Number(values.get('categoryId')),
      specifications: parseSpecs(values.get('specifications')),
    };
    if (role === 'ADMIN') body.status = values.get('status');
    const endpoint = role === 'ADMIN' ? `/admin/products/${editing.id}` : `/seller/products/${editing.id}`;
    let detailsSaved = false;
    try {
      await api.patch(endpoint, body);
      detailsSaved = true;
      if (file?.size) {
        const data = new FormData();
        data.append('image', file);
        await api.post(`${endpoint}/image`, data);
      }
      notify(role === 'ADMIN' ? 'Product updated.' : 'Product changes sent for approval.');
      setEditing(null);
      await load(true);
    } catch (requestError) {
      if (detailsSaved) {
        notify(`Product details were saved, but its image could not be uploaded: ${apiErrorMessage(requestError, 'Upload failed.')}`);
        setEditing(null);
        await load(true);
        return;
      }
      notify(apiErrorMessage(requestError, 'Product could not be updated.'));
    }
  };

  const addCategory = async event => {
    event.preventDefault();
    const form = event.currentTarget;
    try {
      await api.post('/admin/categories', Object.fromEntries(new FormData(form).entries()));
      notify('Category added.');
      form.reset();
      await load(true);
    } catch (requestError) {
      notify(apiErrorMessage(requestError, 'Category could not be added.'));
    }
  };

  const saveCategory = async event => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget).entries());
    try {
      await api.put(`/admin/categories/${editingCategory.id}`, values);
      notify('Category updated.');
      setEditingCategory(null);
      await load(true);
    } catch (requestError) {
      notify(apiErrorMessage(requestError, 'Category could not be updated.'));
    }
  };

  const openOrder = async order => {
    if (role === 'SELLER') {
      try {
        const response = await api.get(`/seller/orders/${order.id}/details`);
        setOrderDetails(response.data);
      } catch (requestError) {
        notify(apiErrorMessage(requestError, 'Order details unavailable.'));
      }
      return;
    }
    try {
      const response = await api.get(`/orders/${order.id}/items`);
      setOrderDetails({ ...order, items: response.data });
    } catch (requestError) {
      notify(apiErrorMessage(requestError, 'Order details unavailable.'));
    }
  };

  const title = tabTitles[tab] || tab.replaceAll('-', ' ').replace(/^./, char => char.toUpperCase());
  const money = cash;

  return (
    <div className={`dashboard dashboard-${role.toLowerCase()}`}>
      <aside className="dash-side">
        <Link to="/" className="brand" aria-label="Home Core storefront">
          <span className="brand-mark">h</span><span>HOME<span className="brand-light">CORE</span></span>
        </Link>
        <div className="dash-hello">
          <span className="eyebrow">YOUR HOME CORE</span>
          <b>{accountUser?.name}</b>
          <small>{roleTitles[role]} account</small>
        </div>
        <div className="dash-nav-label">WORKSPACE</div>
        <nav aria-label="Dashboard navigation">
          {navItems.map(([id, label, Icon]) => (
            <button
              className={tab === id ? 'active' : ''}
              key={id}
              onClick={() => goTab(id)}
              aria-current={tab === id ? 'page' : undefined}
            >
              <Icon size={17} />
              <span>{label}</span>
              {role === 'ADMIN' && id === 'users' && stats.pendingSellers > 0 && <small>{stats.pendingSellers}</small>}
              {role === 'ADMIN' && id === 'products' && stats.pendingProducts > 0 && <small>{stats.pendingProducts}</small>}
              {role === 'ADMIN' && id === 'support' && stats.openSupport > 0 && <small>{stats.openSupport}</small>}
            </button>
          ))}
        </nav>
        <div className="dash-side-bottom">
          <div className="dash-account-card">
            <span className="dash-avatar">{accountUser?.name?.trim()?.[0]?.toUpperCase() || 'H'}</span>
            <span><b>{accountUser?.name}</b><small>{roleTitles[role]}</small></span>
          </div>
          <button className="dash-out" onClick={onLogout}><LogOut size={16} /> Sign out</button>
        </div>
      </aside>

      <main className="dash-main">
        <header className="dash-head">
          <button className="dash-back" onClick={() => navigate('/')}><ArrowLeft size={16} /> Storefront</button>
          <div className="dash-breadcrumb"><span>HOME CORE</span><ChevronRight size={14} /><b>{title}</b></div>
          <button className="dash-refresh" onClick={() => load(true)} disabled={refreshing} aria-label="Refresh dashboard">
            <RefreshCw size={16} className={refreshing ? 'is-spinning' : ''} />
            <span>{refreshing ? 'Refreshing' : 'Refresh'}</span>
          </button>
        </header>

        <div className="dash-content">
          <div className="dash-title">
            <div>
              <div className="eyebrow">{role === 'ADMIN' ? 'MARKETPLACE MANAGEMENT' : role === 'SELLER' ? 'YOUR BUSINESS' : 'YOUR ACCOUNT'}</div>
              <h1>{tab === 'overview' ? `Welcome back, ${accountUser?.name?.split(' ')[0] || 'home'}.` : title}</h1>
              <p>{tab === 'overview' ? overviewSubtitle(role) : sectionSubtitle(role, tab)}</p>
            </div>
            {role === 'SELLER' && ['products', 'overview'].includes(tab) && (
              <button className="dash-cta" onClick={() => goTab('new-product')}><PackagePlus size={16} /> Add product</button>
            )}
          </div>

          {error && (
            <div className="dash-error" role="alert">
              <div><b>We couldn’t load this workspace.</b><span>{error}</span></div>
              <button onClick={() => load(true)} disabled={refreshing}><RefreshCw size={15} /> Try again</button>
            </div>
          )}

          {loading && !error ? <div className="dash-loading"><span className="dash-spinner" /> Loading your workspace…</div> : (
            <>
              {tab === 'overview' && (
                <Overview role={role} stats={stats} navItems={navItems} goTab={goTab} money={money} openOrder={openOrder} />
              )}

              {role === 'SELLER' && tab === 'new-product' && (
                <ProductForm categories={categories} onSubmit={addProduct} />
              )}

              {tab === 'products' && (
                <>
                  {role === 'ADMIN' && <div className="dash-hint"><ShieldCheck size={17} /> Approve a listing only after reviewing its details. Seller edits and images return products to moderation.</div>}
                  <DataTable
                    key={`products-${role}`}
                    items={items}
                    columns={role === 'ADMIN' ? ['name', 'seller', 'category', 'price_rwf', 'stock', 'status'] : ['name', 'category', 'price_rwf', 'stock', 'status']}
                    cash={money}
                    actions={role === 'ADMIN' ? product => (
                      <>
                        {product.status === 'PENDING' && <>
                          <button onClick={() => action(`/admin/products/${product.id}`, 'patch', { status: 'ACTIVE' }, 'Product approved.')}>Approve</button>
                          <button className="is-danger" onClick={() => action(`/admin/products/${product.id}`, 'patch', { status: 'REJECTED' }, 'Product rejected.')}>Reject</button>
                        </>}
                        <button onClick={() => editProduct(product)}>Edit</button>
                        {product.status !== 'ARCHIVED' && <button className="is-danger" onClick={() => action(`/admin/products/${product.id}`, 'patch', { status: 'ARCHIVED' }, 'Product archived.')}>Archive</button>}
                      </>
                    ) : role === 'SELLER' ? product => (
                      <>
                        {product.status !== 'ARCHIVED' && <>
                          <button onClick={() => editProduct(product)}>Edit</button>
                          <button className="is-danger" onClick={() => {
                            if (window.confirm(`Archive “${product.name}”?`)) action(`/seller/products/${product.id}`, 'delete', undefined, 'Product archived.');
                          }}>Archive</button>
                        </>}
                      </>
                    ) : null}
                  />
                  {editing && <EditProductForm product={editing} categories={categories} role={role} onSubmit={saveEdit} onClose={() => setEditing(null)} />}
                </>
              )}

              {tab === 'users' && (
                <DataTable
                  key="users"
                  items={items}
                  columns={['name', 'email', 'role', 'status', 'business_name', 'seller_status']}
                  actions={person => (
                    <>
                      {person.role === 'SELLER' && person.seller_status === 'PENDING' && <>
                        <button onClick={() => action(`/admin/sellers/${person.id}`, 'patch', { status: 'APPROVED' }, 'Seller approved.')}>Approve seller</button>
                        <button className="is-danger" onClick={() => action(`/admin/sellers/${person.id}`, 'patch', { status: 'REJECTED' }, 'Seller rejected.')}>Reject</button>
                      </>}
                      {person.role !== 'ADMIN' && <button className={person.status === 'ACTIVE' ? 'is-danger' : ''} onClick={() => action(`/admin/users/${person.id}`, 'patch', { status: person.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE' }, person.status === 'ACTIVE' ? 'Account suspended.' : 'Account reactivated.')}>{person.status === 'ACTIVE' ? 'Suspend' : 'Reactivate'}</button>}
                    </>
                  )}
                />
              )}

              {tab === 'orders' && (
                <>
                  {role === 'ADMIN' && <div className="dash-hint"><ClipboardList size={17} /> Progress orders in sequence. Payment verification is managed separately in Payment records.</div>}
                  <DataTable
                    key={`orders-${role}`}
                    items={items}
                    columns={role === 'ADMIN' ? ['id', 'customer', 'item_count', 'total_rwf', 'status', 'created_at'] : role === 'SELLER' ? ['id', 'customer', 'item_count', 'total_rwf', 'fulfillment_status', 'created_at'] : ['id', 'status', 'total_rwf', 'created_at']}
                    cash={money}
                    actions={role === 'ADMIN' ? order => {
                      const next = { PENDING: 'CONFIRMED', CONFIRMED: 'PROCESSING', PROCESSING: 'SHIPPED', SHIPPED: 'DELIVERED' }[order.status];
                      return <>
                        <button onClick={() => openOrder(order)}>Details</button>
                        {next && <button onClick={() => action(`/admin/orders/${order.id}`, 'patch', { status: next }, `Order marked ${next.toLowerCase()}.`)}>Mark {next.toLowerCase()}</button>}
                        {['PENDING', 'CONFIRMED', 'PROCESSING'].includes(order.status) && <button className="is-danger" onClick={() => {
                          if (window.confirm(`Cancel order #${order.id} and return its items to stock?`)) action(`/admin/orders/${order.id}`, 'patch', { status: 'CANCELLED' }, 'Order cancelled and stock restored.');
                        }}>Cancel</button>}
                      </>;
                    } : role === 'SELLER' ? order => {
                      const next = { PENDING: 'PROCESSING', CONFIRMED: 'PROCESSING', PROCESSING: 'SHIPPED' }[order.fulfillment_status];
                      return <>
                        <button onClick={() => openOrder(order)}>Delivery details</button>
                        {next && ['CONFIRMED', 'PROCESSING'].includes(order.order_status) && <button onClick={() => action(`/seller/orders/${order.id}`, 'patch', { status: next }, `Fulfillment marked ${next.toLowerCase()}.`)}>Mark {next.toLowerCase()}</button>}
                      </>;
                    } : order => <>
                      <button onClick={() => openOrder(order)}>Details</button>
                      {['PENDING', 'CONFIRMED'].includes(order.status) && <button className="is-danger" onClick={() => {
                        if (window.confirm(`Cancel order #${order.id}? This will return available items to stock.`)) action(`/orders/${order.id}/cancel`, 'patch', {}, 'Order cancelled.');
                      }}>Cancel order</button>}
                    </>}
                  />
                  {role === 'SELLER' && items.length === 0 && <EmptyState title="Your next sale starts here." body="Orders containing your products will appear here once a customer places an order." action={() => goTab('products')} actionLabel="View my products" />}
                </>
              )}

              {role === 'ADMIN' && tab === 'payments' && <>
                <div className="dash-hint"><CircleDollarSign size={17} /> Verify a payment only after confirming receipt in the external provider or bank account. Simulated records cannot be verified.</div>
                <DataTable key="payments" items={items} columns={['id', 'order_id', 'customer', 'method', 'amount_rwf', 'status', 'reference', 'created_at']} cash={money} actions={payment => (
                  <>
                    {payment.status === 'PENDING' && <>
                      <button onClick={() => {
                        if (window.confirm('Have you independently confirmed this payment was received?')) action(`/admin/payments/${payment.id}`, 'patch', { status: 'VERIFIED' }, 'Payment marked received.');
                      }}>Confirm received</button>
                      <button className="is-danger" onClick={() => action(`/admin/payments/${payment.id}`, 'patch', { status: 'FAILED' }, 'Payment marked failed.')}>Mark failed</button>
                    </>}
                    {payment.status === 'VERIFIED' && payment.order_status === 'CANCELLED' && <button onClick={() => {
                      if (window.confirm('Record this refund after you have sent it to the customer?')) action(`/admin/payments/${payment.id}`, 'patch', { status: 'REFUNDED' }, 'Refund recorded.');
                    }}>Record refund</button>}
                  </>
                )} />
              </>}

              {role === 'ADMIN' && tab === 'support' && <DataTable key="support" items={items} columns={['name', 'email', 'subject', 'created_at', 'status']} actions={message => (
                <>
                  <button onClick={() => setSelectedContact(message)}>Read message</button>
                  <button onClick={() => action(`/admin/contact-messages/${message.id}`, 'patch', { status: message.status === 'OPEN' ? 'RESOLVED' : 'OPEN' }, message.status === 'OPEN' ? 'Message marked resolved.' : 'Message reopened.')}>{message.status === 'OPEN' ? 'Mark resolved' : 'Reopen'}</button>
                </>
              )} />}

              {role === 'ADMIN' && tab === 'deliveries' && <DataTable key="deliveries" items={items} columns={['order_id', 'customer', 'order_status', 'status', 'tracking_code', 'fee_rwf']} cash={money} actions={delivery => (
                <>
                  <button onClick={() => {
                    const trackingCode = window.prompt('Carrier tracking code', delivery.tracking_code || '');
                    if (trackingCode !== null) action(`/admin/deliveries/${delivery.id}`, 'patch', { trackingCode }, 'Tracking details saved.');
                  }}>Set tracking</button>
                  <button onClick={() => {
                    const value = window.prompt('Delivery fee in RWF', String(delivery.fee_rwf ?? 0));
                    if (value !== null && value.trim() !== '' && Number.isInteger(Number(value)) && Number(value) >= 0) {
                      action(`/admin/deliveries/${delivery.id}`, 'patch', { feeRwf: Number(value) }, 'Delivery fee updated.');
                    } else if (value !== null) notify('Enter a non-negative whole number for the delivery fee.');
                  }}>Edit fee</button>
                </>
              )} />}

              {tab === 'reviews' && role === 'ADMIN' && <DataTable key="admin-reviews" items={items} columns={['product', 'customer', 'rating', 'comment', 'created_at']} actions={review => (
                <>
                  <button onClick={() => action(`/admin/reviews/${review.id}`, 'patch', { status: 'VISIBLE' }, 'Review approved.')}>Approve</button>
                  <button className="is-danger" onClick={() => action(`/admin/reviews/${review.id}`, 'patch', { status: 'REJECTED' }, 'Review rejected.')}>Reject</button>
                </>
              )} />}

              {tab === 'categories' && role === 'ADMIN' && (
                <>
                  <form className="category-create" onSubmit={addCategory}>
                    <label><span>Category name</span><input name="name" placeholder="e.g. Lighting" required minLength="2" maxLength="80" /></label>
                    <label><span>Short description</span><input name="description" placeholder="Optional description" maxLength="500" /></label>
                    <button className="dash-cta"><Boxes size={16} /> Add category</button>
                  </form>
                  <DataTable key="categories" items={items} columns={['name', 'slug', 'product_count']} actions={category => (
                    <>
                      <button onClick={() => setEditingCategory(category)}>Edit</button>
                      <button className="is-danger" onClick={() => {
                        if (window.confirm(`Remove category “${category.name}”?`)) action(`/admin/categories/${category.id}`, 'delete', undefined, 'Category removed.');
                      }}>Remove</button>
                    </>
                  )} />
                  {editingCategory && <form className="dash-form edit-category-form" onSubmit={saveCategory}>
                    <div className="form-heading"><div><span className="eyebrow">CATEGORY SETTINGS</span><h2>Edit {editingCategory.name}</h2></div><button type="button" className="icon-close" onClick={() => setEditingCategory(null)} aria-label="Close"><X size={18} /></button></div>
                    <label>Name<input name="name" defaultValue={editingCategory.name} required minLength="2" maxLength="80" /></label>
                    <label>Description<input name="description" defaultValue={editingCategory.description} maxLength="500" /></label>
                    <button className="dash-cta">Save category</button>
                  </form>}
                </>
              )}

              {role === 'CUSTOMER' && tab === 'wishlist' && <DataTable key="wishlist" items={items} columns={['name', 'category', 'price_rwf']} cash={money} actions={product => (
                <button className="is-danger" onClick={() => action(`/wishlist/${product.id}`, 'delete', undefined, 'Removed from wishlist.')}>Remove</button>
              )} />}

              {role === 'CUSTOMER' && tab === 'reviews' && <>
                <section className="dash-panel dash-review-panel">
                  <PanelHeading eyebrow="YOUR FEEDBACK" title="Submitted reviews" />
                  <DataTable key="my-reviews" items={stats.mineReviews || []} columns={['product', 'rating', 'comment', 'status', 'created_at']} />
                </section>
                <section className="dash-panel dash-review-panel">
                  <PanelHeading eyebrow="DELIVERED PURCHASES" title="Products you can review" />
                  <ReviewList items={items} notify={notify} reload={() => load(true)} />
                </section>
              </>}

              {role === 'ADMIN' && tab === 'audit' && <DataTable key="audit" items={items} columns={['action', 'entity', 'entity_id', 'actor', 'created_at']} />}
              {role === 'ADMIN' && tab === 'reports' && <Reports role={role} stats={stats} money={money} />}
              {role === 'SELLER' && tab === 'reports' && <Reports role={role} stats={stats} money={money} />}
              {role === 'ADMIN' && tab === 'settings' && <SettingsForm item={items[0]} notify={notify} reload={() => load(true)} />}
              {role === 'SELLER' && tab === 'reviews' && <DataTable key="seller-reviews" items={items} columns={['product', 'customer', 'rating', 'comment', 'created_at']} />}
              {role === 'SELLER' && tab === 'business' && <SellerProfile item={items[0]} notify={notify} reload={() => load(true)} />}
              {role === 'CUSTOMER' && tab === 'addresses' && <AddressBook items={items} action={action} reload={() => load(true)} notify={notify} />}
              {role === 'CUSTOMER' && tab === 'profile' && <Profile user={accountUser} notify={notify} onSaved={setAccountUser} />}
              {role === 'CUSTOMER' && tab === 'orders' && items.length === 0 && <EmptyState title="No orders yet." body="Your next favourite find is waiting in the collection." action={() => navigate('/')} actionLabel="Explore the collection" />}
            </>
          )}
        </div>
      </main>

      {orderDetails && <OrderModal order={orderDetails} role={role} close={() => setOrderDetails(null)} />}
      {selectedContact && <ContactMessageModal message={selectedContact} close={() => setSelectedContact(null)} />}
    </div>
  );
}

function overviewSubtitle(role) {
  if (role === 'ADMIN') return 'A clear view of your marketplace and the work that needs attention.';
  if (role === 'SELLER') return 'Your store performance, listings, and customer orders in one place.';
  return 'Your orders, saved finds, and account details—all together.';
}

function sectionSubtitle(role, tab) {
  if (tab === 'new-product') return 'Share a new find with the HOME CORE community.';
  if (tab === 'orders') return role === 'CUSTOMER' ? 'Follow your purchases and manage eligible orders.' : 'Review and progress orders that include your products.';
  if (tab === 'products') return role === 'ADMIN' ? 'Review product listings and keep the catalog up to date.' : 'Manage availability and submit listing changes for review.';
  if (tab === 'reviews') return role === 'ADMIN' ? 'Keep customer feedback useful, safe, and trustworthy.' : 'Read customer feedback or share your experience.';
  if (tab === 'payments') return 'Record external payment verification and review transaction status.';
  if (tab === 'deliveries') return 'Manage tracking details and delivery fees for customer orders.';
  return 'Manage your HOME CORE workspace.';
}

function Overview({ role, stats, navItems, goTab, money, openOrder }) {
  const cards = role === 'ADMIN' ? [
    ['Customers', stats.customers, 'Registered shoppers', Users],
    ['Sellers', stats.sellers, `${stats.pendingSellers || 0} awaiting approval`, Store],
    ['Products', stats.products, `${stats.pendingProducts || 0} awaiting review`, Boxes],
    ['Orders', stats.orders, 'Across the marketplace', ClipboardList],
    ['Verified revenue', money(stats.revenueRwf), 'Non-cancelled verified payments', CircleDollarSign],
  ] : role === 'SELLER' ? [
    ['Products', stats.total, 'Your catalog listings', Boxes],
    ['Units in stock', stats.stock, 'Available across your catalog', PackageCheck],
    ['Orders', stats.orders, 'Orders containing your products', ClipboardList],
    ['Order value', money(stats.salesRwf), 'Non-cancelled order value', CircleDollarSign],
  ] : [
    ['Orders', stats.total, 'Your purchases', ShoppingBag],
    ['In progress', stats.pending, 'Still on the way', Clock3],
    ['Delivered', stats.completed, 'Ready for a review', PackageCheck],
    ['Saved finds', stats.wishlist, 'Items in your wishlist', Heart],
  ];

  return (
    <div className="dash-overview">
      <section className={`stat-grid stat-grid-${role.toLowerCase()}`}>
        {cards.map(([label, value, note, Icon]) => (
          <article className="stat-card" key={label}>
            <div className="stat-card-top"><span>{label}</span><i><Icon size={18} /></i></div>
            <b>{value ?? '—'}</b>
            <small>{note}</small>
          </article>
        ))}
      </section>

      {role === 'ADMIN' && (
        <>
          <div className="overview-grid">
            <section className="dash-panel">
              <PanelHeading eyebrow="NEEDS ATTENTION" title="Marketplace review queue" />
              <div className="review-queue">
                <button onClick={() => goTab('users')}><span className="queue-icon"><Users size={18} /></span><span><b>Seller applications</b><small>Review new seller profiles</small></span><strong>{stats.pendingSellers || 0}</strong><ChevronRight size={16} /></button>
                <button onClick={() => goTab('products')}><span className="queue-icon"><Boxes size={18} /></span><span><b>Product approvals</b><small>Check listings before publishing</small></span><strong>{stats.pendingProducts || 0}</strong><ChevronRight size={16} /></button>
                <button onClick={() => goTab('payments')}><span className="queue-icon"><CircleDollarSign size={18} /></span><span><b>Payment verification</b><small>Confirm external transactions</small></span><ArrowRight size={16} /></button>
              </div>
            </section>
            <section className="dash-panel">
              <PanelHeading eyebrow="RECENT ACTIVITY" title="Latest payment records" onAction={() => goTab('payments')} actionLabel="View all" />
              <DataTable key="recent-payments" items={stats.recent || []} columns={['customer', 'method', 'amount_rwf', 'status']} cash={money} />
            </section>
          </div>
          <section className="dash-panel overview-lower">
            <PanelHeading eyebrow="QUICK ACCESS" title="Marketplace tools" />
            <QuickLinks navItems={navItems} goTab={goTab} omit={['overview', 'audit']} />
          </section>
        </>
      )}

      {role === 'SELLER' && (
        <>
          <section className={`seller-status-card ${stats.profile?.status === 'APPROVED' ? 'is-approved' : 'is-pending'}`}>
            <span className="seller-status-icon">{stats.profile?.status === 'APPROVED' ? <BadgeCheck size={21} /> : <Clock3 size={21} />}</span>
            <div><b>Your seller account is {stats.profile?.status?.toLowerCase() || 'loading'}</b><p>{stats.profile?.status === 'APPROVED' ? 'You can publish products. Listing edits are reviewed before going live.' : 'The marketplace team must approve your account before you can list products.'}</p></div>
            <button onClick={() => goTab('business')}>Business profile <ArrowRight size={15} /></button>
          </section>
          <div className="overview-grid">
            <section className="dash-panel">
              <PanelHeading eyebrow="PERFORMANCE" title="Sales at a glance" onAction={() => goTab('reports')} actionLabel="Full report" />
              <MiniBars rows={stats.sales || []} valueKey="order_value_rwf" label="Daily order value" money={money} />
            </section>
            <section className="dash-panel">
              <PanelHeading eyebrow="GET STARTED" title="Manage your store" />
              <QuickLinks navItems={navItems} goTab={goTab} omit={['overview', 'reports']} />
            </section>
          </div>
          <section className="dash-panel overview-lower">
            <PanelHeading eyebrow="FULFILLMENT" title="Latest orders" onAction={() => goTab('orders')} actionLabel="View orders" />
            <DataTable key="seller-recent-orders" items={(stats.recentOrders || []).slice(0, 5)} columns={['id', 'customer', 'total_rwf', 'fulfillment_status']} cash={money} actions={openOrder ? order => <button onClick={() => openOrder(order)}>Details</button> : null} />
          </section>
        </>
      )}

      {role === 'CUSTOMER' && (
        <>
          <div className="overview-grid">
            <section className="dash-panel">
              <PanelHeading eyebrow="YOUR ACTIVITY" title="Recent orders" onAction={() => goTab('orders')} actionLabel="All orders" />
              <DataTable key="customer-recent-orders" items={stats.recent || []} columns={['id', 'status', 'total_rwf', 'created_at']} cash={money} actions={order => <button onClick={() => openOrder(order)}>Details</button>} />
            </section>
            <section className="dash-panel customer-shortcuts">
              <PanelHeading eyebrow="MAKE YOURSELF AT HOME" title="Your shortcuts" />
              <button onClick={() => goTab('wishlist')}><Heart size={18} /><span><b>Saved finds</b><small>Keep your favourites close</small></span><ChevronRight size={16} /></button>
              <button onClick={() => goTab('addresses')}><Store size={18} /><span><b>Delivery addresses</b><small>Manage where orders arrive</small></span><ChevronRight size={16} /></button>
              <button onClick={() => goTab('profile')}><Settings size={18} /><span><b>Account details</b><small>Update your contact information</small></span><ChevronRight size={16} /></button>
            </section>
          </div>
          <section className="dash-panel overview-lower">
            <PanelHeading eyebrow="A LITTLE INSPIRATION" title="Find something for your home" />
            <div className="customer-discovery">
              <span className="discovery-icon"><ShoppingBag size={21} /></span>
              <div><b>Explore the considered collection</b><p>Browse thoughtful pieces from Rwanda-based sellers.</p></div>
              <Link to="/" className="dash-cta">Visit the storefront <ArrowUpRight size={15} /></Link>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

function PanelHeading({ eyebrow, title, actionLabel, onAction }) {
  return <div className="panel-heading"><div><span className="eyebrow">{eyebrow}</span><h2>{title}</h2></div>{onAction && <button onClick={onAction}>{actionLabel} <ArrowRight size={14} /></button>}</div>;
}

function QuickLinks({ navItems, goTab, omit = [] }) {
  return <div className="quick-links">{navItems.filter(([id]) => !omit.includes(id)).map(([id, label, Icon]) => (
    <button onClick={() => goTab(id)} key={id}><Icon size={18} /><span>{label}</span><ArrowRight size={14} /></button>
  ))}</div>;
}

function MiniBars({ rows, valueKey, label, money }) {
  const recent = [...rows].slice(0, 10).reverse();
  const peak = Math.max(1, ...recent.map(row => Number(row[valueKey]) || 0));
  if (!recent.length) return <EmptyState title="No sales data yet." body="Daily order activity will appear here as your store grows." />;
  return <div className="mini-chart" role="img" aria-label={label}>
    {recent.map((row, index) => {
      const value = Number(row[valueKey]) || 0;
      return <div className="mini-chart-column" key={`${row.day}-${index}`} title={`${row.day}: ${money(value)}`}>
        <span className="mini-chart-value">{money(value)}</span>
        <i style={{ height: `${Math.max(5, (value / peak) * 100)}%` }} />
        <small>{String(row.day || '').slice(5)}</small>
      </div>;
    })}
  </div>;
}

function Reports({ role, stats, money }) {
  const rows = role === 'ADMIN' ? stats.sales || [] : stats.sales || [];
  const valueKey = role === 'ADMIN' ? 'verified_revenue_rwf' : 'order_value_rwf';
  return <>
    <section className="dash-panel report-panel">
      <PanelHeading eyebrow="SALES PERFORMANCE" title={role === 'ADMIN' ? 'Verified revenue by day' : 'Order value by day'} />
      <p className="report-note">{role === 'ADMIN' ? 'Revenue includes verified payments on non-cancelled orders only.' : 'Order values exclude cancelled orders.'}</p>
      <MiniBars rows={rows} valueKey={valueKey} label="Daily sales" money={money} />
      <DataTable key={`${role}-sales-report`} items={rows} columns={['day', 'orders', valueKey]} cash={money} />
    </section>
    {role === 'ADMIN' && <section className="dash-panel report-panel">
      <PanelHeading eyebrow="INVENTORY HEALTH" title="Low stock · 5 units or fewer" />
      <DataTable key="inventory-report" items={stats.inventory || []} columns={['name', 'category', 'seller', 'stock', 'price_rwf', 'status']} cash={money} />
    </section>}
  </>;
}

function ProductForm({ categories, onSubmit }) {
  return <form className="dash-form product-entry-form" onSubmit={onSubmit}>
    <div className="form-heading"><div><span className="eyebrow">NEW LISTING</span><h2>Tell us about your product</h2><p>Product listings are reviewed before appearing in the collection.</p></div></div>
    <label>Product name<input name="name" required minLength="2" maxLength="120" placeholder="e.g. Handwoven storage basket" /></label>
    <label>Category<select name="categoryId" required defaultValue=""><option value="" disabled>Choose a category</option>{categories.map(category => <option value={category.id} key={category.id}>{category.name}</option>)}</select></label>
    <label className="form-span">Description<textarea name="description" maxLength="3000" rows="4" placeholder="What makes this piece special?" /></label>
    <label className="form-span">Specifications<textarea name="specifications" rows="3" placeholder={'Material: Woven sisal\nDimensions: 35 × 25 cm'} /></label>
    <label>Price (RWF)<input name="priceRwf" type="number" min="1" step="1" required placeholder="75000" /></label>
    <label>Available stock<input name="stock" type="number" min="0" step="1" required placeholder="10" /></label>
    <label className="form-span">Image URL <span className="optional-label">Optional</span><input name="imageUrl" type="url" placeholder="https://…" /></label>
    <label className="form-span">Or upload an image <span className="optional-label">JPEG, PNG, or WebP · up to 5 MB</span><input name="image" type="file" accept="image/jpeg,image/png,image/webp" /></label>
    <div className="form-actions"><button className="dash-cta"><PackagePlus size={16} /> Submit for review <ArrowRight size={15} /></button><span>Changes require administrator approval before going live.</span></div>
  </form>;
}

function EditProductForm({ product, categories, role, onSubmit, onClose }) {
  return <form className="dash-form edit-product-form" onSubmit={onSubmit}>
    <div className="form-heading"><div><span className="eyebrow">PRODUCT EDITOR</span><h2>Edit {product.name}</h2><p>{role === 'ADMIN' ? 'Update listing information and moderation status.' : 'Seller edits return your listing to review.'}</p></div><button type="button" className="icon-close" onClick={onClose} aria-label="Close editor"><X size={18} /></button></div>
    <label>Name<input name="name" defaultValue={product.name} required minLength="2" maxLength="120" /></label>
    <label>Category<select name="categoryId" defaultValue={product.category_id}>{categories.map(category => <option value={category.id} key={category.id}>{category.name}</option>)}</select></label>
    <label className="form-span">Description<textarea name="description" defaultValue={product.description} rows="3" maxLength="3000" /></label>
    <label className="form-span">Specifications<textarea name="specifications" defaultValue={(product.specifications || []).map(spec => `${spec.name}: ${spec.value}`).join('\n')} rows="3" /></label>
    <label>Price (RWF)<input name="priceRwf" type="number" min="1" step="1" defaultValue={product.price_rwf} required /></label>
    <label>Stock<input name="stock" type="number" min="0" step="1" defaultValue={product.stock} required /></label>
    <label className="form-span">Add or replace product image<input name="image" type="file" accept="image/jpeg,image/png,image/webp" /></label>
    {role === 'ADMIN' && <label>Listing status<select name="status" defaultValue={product.status}>{['PENDING', 'ACTIVE', 'REJECTED', 'ARCHIVED'].map(status => <option key={status}>{status}</option>)}</select></label>}
    <div className="form-actions"><button className="dash-cta"><Check size={16} /> Save changes</button><button type="button" className="button-secondary" onClick={onClose}>Cancel</button></div>
  </form>;
}

function DataTable({ items, columns, cash: formatCash, actions }) {
  const [query, setQuery] = useState('');
  const searchable = (items || []).filter(row => {
    const needle = query.trim().toLowerCase();
    return !needle || columns.some(column => String(row[column] ?? '').toLowerCase().includes(needle));
  });
  if (!items?.length) return <EmptyState title="Nothing to show yet." body="New activity will appear here when it is available." />;
  return <div className="table-section">
    <div className="table-toolbar"><span>{searchable.length} {searchable.length === 1 ? 'record' : 'records'}</span><label className="table-search"><Search size={15} /><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search this list" aria-label="Search table" />{query && <button onClick={() => setQuery('')} aria-label="Clear search"><X size={14} /></button>}</label></div>
    {searchable.length ? <div className="table-wrap" role="region" aria-label="Records" tabIndex="0">
      <table><thead><tr>{columns.map(column => <th key={column}>{columnLabel(column)}</th>)}{actions && <th>Actions</th>}</tr></thead>
        <tbody>{searchable.map((row, index) => <tr key={row.id ?? `${row.order_id}-${row.product_id}-${index}`}>
          {columns.map(column => <td key={column}>{renderCell(row[column], column, formatCash)}</td>)}
          {actions && <td><div className="row-actions">{actions(row)}</div></td>}
        </tr>)}</tbody>
      </table>
    </div> : <EmptyState title="No matches found." body="Try another search term or clear your search." />}
  </div>;
}

function columnLabel(column) {
  const labels = {
    id: 'ID', order_id: 'Order', item_count: 'Items', total_rwf: 'Order total',
    amount_rwf: 'Amount', price_rwf: 'Price', fee_rwf: 'Delivery fee',
    verified_revenue_rwf: 'Verified revenue', order_value_rwf: 'Order value',
    created_at: 'Date', seller_status: 'Seller status', business_name: 'Business',
    tracking_code: 'Tracking code', unit_price_rwf: 'Unit price', entity_id: 'Record ID',
  };
  return labels[column] || column.replaceAll('_', ' ').replace(/^./, value => value.toUpperCase());
}

function renderCell(value, column, formatCash) {
  if (value == null || value === '') return <span className="cell-muted">—</span>;
  if (['price_rwf', 'total_rwf', 'fee_rwf', 'amount_rwf', 'verified_revenue_rwf', 'order_value_rwf', 'unit_price_rwf'].includes(column)) return formatCash(value);
  if (column === 'created_at' || column === 'day') return String(value).slice(0, 10);
  if (column === 'status' || column === 'seller_status' || column === 'fulfillment_status' || column === 'order_status') {
    return <span className={`status-pill status-${String(value).toLowerCase()}`}>{String(value).replaceAll('_', ' ')}</span>;
  }
  if (column === 'rating') return <span className="rating-cell">{'★'.repeat(Math.max(0, Math.min(5, Number(value))))}<small> {value}/5</small></span>;
  return String(value);
}

function EmptyState({ title, body, action, actionLabel }) {
  return <div className="dash-empty-state"><span className="empty-state-icon"><ArrowDownRight size={20} /></span><div><b>{title}</b><p>{body}</p></div>{action && <button onClick={action}>{actionLabel} <ArrowRight size={15} /></button>}</div>;
}

function OrderModal({ order, role, close }) {
  const address = order.address || {};
  const isSeller = role === 'SELLER';
  return <div className="modal-backdrop" onClick={close}>
    <section className="account-modal order-details-modal" role="dialog" aria-modal="true" aria-labelledby="order-modal-title" onClick={event => event.stopPropagation()}>
      <button className="modal-close" onClick={close} aria-label="Close order details"><X size={19} /></button>
      <div className="eyebrow">ORDER #{order.id} · {isSeller ? order.fulfillment_status : order.status}</div>
      <h2 id="order-modal-title">Order details</h2>
      {isSeller && <div className="order-address"><b>Delivery information</b><p>{order.customer}<br />{address.label}<br />{address.phone}<br />{address.street}<br />{address.sector}{address.sector && address.district ? ', ' : ''}{address.district}<br />{address.province}</p>{order.tracking_code && <p>Tracking: {order.tracking_code}</p>}</div>}
      {role === 'CUSTOMER' && <div className="order-address order-tracking"><b>Delivery tracking</b>{order.delivery_status && <span className={`status-pill status-${order.delivery_status.toLowerCase()}`}>{order.delivery_status.replaceAll('_', ' ')}</span>}<p>{order.tracking_code ? <>Tracking code: <strong>{order.tracking_code}</strong></> : 'A tracking code will appear here once your order is dispatched.'}</p></div>}
      <div className="table-wrap"><table><thead><tr><th>Product</th><th>Qty</th><th>Unit price</th></tr></thead><tbody>{(order.items || []).map((item, index) => <tr key={item.id || `${item.product_id}-${index}`}><td>{item.name_snapshot || item.name || 'Product'}</td><td>{item.quantity}</td><td>{cash(item.unit_price_rwf)}</td></tr>)}</tbody></table></div>
      <div className="order-total"><span>{isSeller ? 'Seller subtotal' : 'Order total'}</span><b>{cash(isSeller ? order.subtotalRwf : order.total_rwf)}</b></div>
      <button className="dash-cta modal-done" onClick={close}>Done</button>
    </section>
  </div>;
}

function ContactMessageModal({ message, close }) {
  return <div className="modal-backdrop" onClick={close}>
    <section className="account-modal order-details-modal" role="dialog" aria-modal="true" aria-labelledby="contact-message-title" onClick={event => event.stopPropagation()}>
      <button className="modal-close" onClick={close} aria-label="Close contact message"><X size={19} /></button>
      <div className="eyebrow">SUPPORT REQUEST #{message.id} · {message.status}</div>
      <h2 id="contact-message-title">{message.subject}</h2>
      <div className="contact-message-meta">
        <b>{message.name}</b>
        <a href={`mailto:${message.email}`}>{message.email}</a>
        {message.phone && <span>{message.phone}</span>}
        <time>{String(message.created_at).slice(0, 16)}</time>
      </div>
      <p className="contact-message-body">{message.message}</p>
      <button className="dash-cta modal-done" onClick={close}>Done</button>
    </section>
  </div>;
}

function SettingsForm({ item, notify, reload }) {
  const [saving, setSaving] = useState(false);
  const save = async event => {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    setSaving(true);
    try {
      await api.patch('/admin/settings', {
        deliveryFeeRwf: Number(values.get('deliveryFeeRwf')),
        cashOnDeliveryEnabled: values.get('cashOnDeliveryEnabled') === 'on',
        mtnMomoInstructions: values.get('mtnMomoInstructions'),
        airtelMoneyInstructions: values.get('airtelMoneyInstructions'),
        bankTransferInstructions: values.get('bankTransferInstructions'),
      });
      notify('Marketplace settings saved.');
      reload();
    } catch (requestError) {
      notify(apiErrorMessage(requestError, 'Settings could not be saved.'));
    } finally {
      setSaving(false);
    }
  };
  if (!item) return <EmptyState title="Settings unavailable." body="Refresh the workspace to try loading marketplace settings again." />;
  return <form className="dash-form settings-form" onSubmit={save}>
    <div className="form-heading"><div><span className="eyebrow">CHECKOUT & DELIVERY</span><h2>Marketplace settings</h2><p>These settings affect new checkouts. Existing order totals are unchanged.</p></div></div>
    <label>Standard delivery fee (RWF)<input name="deliveryFeeRwf" type="number" min="0" max="1000000" step="1" defaultValue={item.deliveryFeeRwf} required /></label>
    <label className="toggle-field"><span><b>Cash on Delivery</b><small>Allow customers to pay when their order arrives.</small></span><input type="checkbox" name="cashOnDeliveryEnabled" defaultChecked={item.cashOnDeliveryEnabled} /></label>
    <label className="form-span">MTN MoMo payment instructions<input name="mtnMomoInstructions" maxLength="300" defaultValue={item.mtnMomoInstructions} placeholder="Merchant number and payment steps" /></label>
    <label className="form-span">Airtel Money payment instructions<input name="airtelMoneyInstructions" maxLength="300" defaultValue={item.airtelMoneyInstructions} placeholder="Merchant number and payment steps" /></label>
    <label className="form-span">Bank transfer instructions<input name="bankTransferInstructions" maxLength="300" defaultValue={item.bankTransferInstructions} placeholder="Bank, account name, and account number" /></label>
    <div className="dash-hint"><ShieldCheck size={17} /> Digital payments are not processed automatically. Verify received transfers before marking them paid.</div>
    <div className="form-actions"><button className="dash-cta" disabled={saving}>{saving ? 'Saving…' : 'Save settings'} <Check size={15} /></button></div>
  </form>;
}

function SellerProfile({ item, notify, reload }) {
  const save = async event => {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    try {
      await api.patch('/seller/profile', {
        businessName: values.get('businessName'), phone: values.get('phone'), district: values.get('district'),
      });
      notify('Business profile updated.');
      reload();
    } catch (requestError) {
      notify(apiErrorMessage(requestError, 'Profile could not be saved.'));
    }
  };
  if (!item) return <EmptyState title="Business profile unavailable." body="Refresh the page to try again." />;
  return <form className="dash-form seller-profile-form" onSubmit={save}>
    <div className="form-heading"><div><span className="eyebrow">YOUR BUSINESS</span><h2>Business profile</h2><p>Keep your store information current for the marketplace team.</p></div><span className={`status-pill status-${String(item.status).toLowerCase()}`}>{item.status}</span></div>
    <label>Business name<input name="businessName" defaultValue={item.business_name} required minLength="2" maxLength="100" /></label>
    <label>Business phone<input name="phone" defaultValue={item.phone} maxLength="30" /></label>
    <label>District<input name="district" defaultValue={item.district} maxLength="80" /></label>
    <div className="form-actions"><button className="dash-cta">Save business profile <Check size={15} /></button></div>
  </form>;
}

function AddressBook({ items, action, reload, notify }) {
  const save = async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const body = Object.fromEntries(new FormData(form).entries());
    body.isDefault = body.isDefault === 'on';
    try {
      await api.post('/addresses', body);
      notify('Delivery address saved.');
      form.reset();
      reload();
    } catch (requestError) {
      notify(apiErrorMessage(requestError, 'Address could not be saved.'));
    }
  };
  return <>
    <form className="dash-form address-form" onSubmit={save}>
      <div className="form-heading"><div><span className="eyebrow">DELIVERY DETAILS</span><h2>Save an address</h2><p>Choose an address at checkout to make placing your order quicker.</p></div></div>
      <label>Address label<input name="label" required minLength="2" maxLength="50" placeholder="Home" /></label>
      <label>Phone<input name="phone" required minLength="7" maxLength="30" placeholder="+250 7xx xxx xxx" /></label>
      <label>Province<input name="province" required minLength="2" maxLength="80" placeholder="Kigali City" /></label>
      <label>District<input name="district" required minLength="2" maxLength="80" placeholder="Gasabo" /></label>
      <label>Sector<input name="sector" maxLength="80" /></label>
      <label>Street / directions<input name="street" maxLength="200" /></label>
      <label className="toggle-field"><span><b>Make default address</b><small>Use this address first at checkout.</small></span><input type="checkbox" name="isDefault" /></label>
      <div className="form-actions"><button className="dash-cta">Save address <Check size={15} /></button></div>
    </form>
    <div className="address-book-grid">{items.map(address => <article className="address-card" key={address.id}>
      <span className="address-card-icon"><Store size={18} /></span>
      <div><div className="address-card-title"><b>{address.label}</b>{address.is_default === 1 && <span className="status-pill status-active">Default</span>}</div>
        <p>{address.phone}<br />{address.district}, {address.province}{address.sector ? ` · ${address.sector}` : ''}<br />{address.street}</p></div>
      <button className="is-danger" onClick={() => {
        if (window.confirm(`Remove the “${address.label}” address?`)) action(`/addresses/${address.id}`, 'delete', undefined, 'Address removed.');
      }}>Remove</button>
    </article>)}</div>
    {!items.length && <EmptyState title="No saved addresses." body="Add your first delivery address using the form above." />}
  </>;
}

function ReviewList({ items, notify, reload }) {
  const submit = async (event, item) => {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    try {
      await api.post(`/products/${item.product_id}/reviews`, {
        orderId: item.order_id, rating: Number(values.get('rating')), comment: values.get('comment'),
      });
      notify('Your review has been submitted for moderation.');
      reload();
    } catch (requestError) {
      notify(apiErrorMessage(requestError, 'Review could not be submitted.'));
    }
  };
  const pending = items.filter(item => !item.review_id);
  if (!pending.length) return <EmptyState title="No products waiting for a review." body="You can review products after their order has been delivered." />;
  return <div className="review-list">{pending.map(item => <form className="review-form" key={`${item.order_id}-${item.product_id}`} onSubmit={event => submit(event, item)}>
    <div className="review-product"><span className="review-product-icon"><PackageCheck size={18} /></span><span><b>{item.name_snapshot}</b><small>Order #{item.order_id} · Delivered</small></span></div>
    <label>Rating<select name="rating" defaultValue="5">{[5, 4, 3, 2, 1].map(rating => <option value={rating} key={rating}>{rating} stars</option>)}</select></label>
    <label className="form-span">Your review<textarea name="comment" minLength="3" maxLength="1500" required placeholder="Share what you think about this product" /></label>
    <div className="form-actions"><button className="dash-cta">Submit review <ArrowRight size={15} /></button><small>Your review is visible after administrator moderation.</small></div>
  </form>)}</div>;
}

function Profile({ user, notify, onSaved }) {
  const [saving, setSaving] = useState(false);
  const save = async event => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget).entries());
    setSaving(true);
    try {
      const response = await api.patch('/auth/me', values);
      onSaved(response.data);
      notify('Profile updated.');
    } catch (requestError) {
      notify(apiErrorMessage(requestError, 'Profile could not be updated.'));
    } finally {
      setSaving(false);
    }
  };
  return <form className="dash-form profile-form" onSubmit={save}>
    <div className="form-heading"><div><span className="eyebrow">ACCOUNT DETAILS</span><h2>Personal information</h2><p>Use an email address you can access for account updates.</p></div></div>
    <label>Full name<input name="name" defaultValue={user?.name} required minLength="2" maxLength="80" /></label>
    <label>Email address<input name="email" type="email" defaultValue={user?.email} required maxLength="150" /></label>
    <div className="form-actions"><button className="dash-cta" disabled={saving}>{saving ? 'Saving…' : 'Save profile'} <Check size={15} /></button></div>
  </form>;
}
