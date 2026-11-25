import { Fragment, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api, apiErrorMessage } from './api.js';
import { ArrowLeft, ArrowRight, ShoppingBag, Sparkles } from 'lucide-react';

const cash = value => `${new Intl.NumberFormat('en-RW', { maximumFractionDigits: 0 }).format(value || 0)} RWF`;

export function ComparePage() {
  const [params] = useSearchParams();
  const [products, setProducts] = useState([]);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    api.get('/compare', { params: { ids: params.get('ids') } })
      .then(response => {
        if (active) {
          setProducts(response.data);
          setError('');
        }
      })
      .catch(requestError => {
        if (active) setError(apiErrorMessage(requestError, 'Select products to compare.'));
      });
    return () => { active = false; };
  }, [params]);

  return (
    <ToolShell title="A closer look." eyebrow="PRODUCT COMPARISON">
      <button className="dash-back" onClick={() => navigate('/')}><ArrowLeft size={15} /> Back to the collection</button>
      {error && <p className="tool-error" role="alert">{error}</p>}
      {products.length > 0 && (
        <div className="compare-table">
          {products.map(product => (
            <article key={product.id}>
              <img src={product.image_url || '/images/category-living.jpg'} alt={product.name} onError={event => {
                event.currentTarget.onerror = null;
                event.currentTarget.src = '/images/category-living.jpg';
              }} />
              <h2>{product.name}</h2>
              <dl>
                <dt>Price</dt><dd>{cash(product.price_rwf)}</dd>
                <dt>Category</dt><dd>{product.category}</dd>
                <dt>Seller</dt><dd>{product.seller || 'Home Core seller'}</dd>
                <dt>Availability</dt><dd>{product.stock > 0 ? `${product.stock} available` : 'Out of stock'}</dd>
                <dt>Rating</dt><dd>{product.rating || 'New'} {product.review_count ? `(${product.review_count} reviews)` : ''}</dd>
                {(product.specifications || []).map((spec, index) => (
                  <Fragment key={`${spec.name}-${index}`}><dt>{spec.name}</dt><dd>{spec.value}</dd></Fragment>
                ))}
              </dl>
              <p>{product.description}</p>
            </article>
          ))}
        </div>
      )}
    </ToolShell>
  );
}

export function AssistantPage() {
  const [products, setProducts] = useState([]);
  const [info, setInfo] = useState(null);
  const [error, setError] = useState('');
  const [needsSignIn, setNeedsSignIn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [addingProduct, setAddingProduct] = useState(null);
  const [addedProducts, setAddedProducts] = useState(() => new Set());

  const submit = async event => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNeedsSignIn(false);
    const form = new FormData(event.currentTarget);
    try {
      const response = await api.post('/assistant/recommendations', {
        need: form.get('need'),
        budgetRwf: Number(form.get('budgetRwf')),
      });
      setProducts(response.data.products);
      setInfo(response.data);
      if (!response.data.products.length) {
        setError('We could not find a match within that budget yet. Try a broader description or different budget.');
      }
    } catch (requestError) {
      setError(apiErrorMessage(requestError, 'Recommendations are unavailable right now.'));
    } finally {
      setBusy(false);
    }
  };

  const addToBag = async product => {
    setAddingProduct(product.id);
    setError('');
    setNeedsSignIn(false);
    try {
      await api.post('/cart', { productId: product.id, quantity: 1 });
      setAddedProducts(current => new Set(current).add(product.id));
    } catch (requestError) {
      setNeedsSignIn(requestError.response?.status === 401);
      setError(apiErrorMessage(requestError, 'This item could not be added to your bag.'));
    } finally {
      setAddingProduct(null);
    }
  };

  return (
    <ToolShell title={<>Make room for <em>what matters.</em></>} eyebrow="YOUR HOUSEHOLD SHOPPING ASSISTANT">
      <p className="tool-intro">Tell us what you’re planning and your budget. We’ll put together a basket from products currently in the marketplace.</p>
      <form className="assistant-form" onSubmit={submit}>
        <label>What do you need?<textarea name="need" minLength="2" maxLength="300" required placeholder="I want to furnish my bedroom…" rows="3" /></label>
        <label>Your budget (RWF)<input type="number" name="budgetRwf" min="1" step="1" required placeholder="500000" /></label>
        <button className="button-primary" disabled={busy}><Sparkles size={16} />{busy ? 'Finding ideas…' : 'Find thoughtful picks'}<ArrowRight size={15} /></button>
      </form>
      {error && <p className="tool-error" role={needsSignIn ? 'status' : 'alert'}>{error}{needsSignIn && <> <Link to="/account">Sign in to continue.</Link></>}</p>}
      {info && products.length > 0 && (
        <>
          <div className="assistant-total">
            <span>{products.length} suggested finds</span>
            <b>{cash(info.totalRwf)} of {cash(info.budgetRwf)}</b>
            <small>{cash(info.remainingRwf)} left in your budget</small>
          </div>
          <div className="product-grid tool-products">
            {products.map(product => (
              <article className="product-card" key={product.id}>
                <div className="product-image">
                  <img src={product.image_url || '/images/category-living.jpg'} alt={product.name} onError={event => {
                    event.currentTarget.onerror = null;
                    event.currentTarget.src = '/images/category-living.jpg';
                  }} />
                  {product.is_demo && <span className="product-tag">DEMO PREVIEW</span>}
                </div>
                <div className="product-meta">{product.category}</div>
                <h3>{product.name}</h3>
                <div className="product-bottom"><b>{cash(product.price_rwf)}</b><span>{product.is_demo ? 'Preview only' : `${product.stock} available`}</span></div>
                <button className="button-primary assistant-add" disabled={!product.stock || product.is_demo || addingProduct === product.id} onClick={() => addToBag(product)}>
                  <ShoppingBag size={15} />
                  {product.is_demo ? 'Preview only' : !product.stock ? 'Sold out' : addingProduct === product.id ? 'Adding…' : addedProducts.has(product.id) ? 'Add another' : 'Add to bag'}
                </button>
              </article>
            ))}
          </div>
        </>
      )}
    </ToolShell>
  );
}

function ToolShell({ eyebrow, title, children }) {
  return (
    <>
      <header className="topbar"><Link className="brand" to="/"><span className="brand-mark">h</span><span>HOME<span className="brand-light">CORE</span></span></Link></header>
      <main className="tool-page"><div className="eyebrow">{eyebrow}</div><h1>{title}</h1>{children}</main>
    </>
  );
}
