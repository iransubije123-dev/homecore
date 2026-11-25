import { useEffect, useRef, useState } from 'react';
import { ArrowRight, LoaderCircle, ShoppingBag, X } from 'lucide-react';
import { api, apiErrorMessage } from './api.js';

const addressFields = ['label', 'phone', 'province', 'district', 'sector', 'street'];

export default function CartModal({ money, notify, onClose, onCount }) {
  const [cart, setCart] = useState(null);
  const [cartLoading, setCartLoading] = useState(true);
  const [cartError, setCartError] = useState('');
  const [busyItems, setBusyItems] = useState(() => new Set());
  const [checkout, setCheckout] = useState(false);
  const [savedAddresses, setSavedAddresses] = useState([]);
  const [addressError, setAddressError] = useState('');
  const [quote, setQuote] = useState(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState('');
  const [method, setMethod] = useState('Cash on Delivery');
  const [simulated, setSimulated] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const onCountRef = useRef(onCount);
  onCountRef.current = onCount;

  const refreshCart = async () => {
    setCartError('');
    try {
      const response = await api.get('/cart');
      setCart(response.data);
      onCount(response.data.items.reduce((total, item) => total + item.quantity, 0));
    } catch (error) {
      setCartError(apiErrorMessage(error, 'Your basket could not be refreshed.'));
      throw error;
    }
  };

  useEffect(() => {
    let active = true;
    Promise.all([
      api.get('/cart'),
      api.get('/addresses').catch(error => {
        if (active) setAddressError(apiErrorMessage(error, 'Saved addresses could not be loaded.'));
        return null;
      }),
    ]).then(([cartResponse, addressResponse]) => {
      if (!active) return;
      setCart(cartResponse.data);
      onCountRef.current(cartResponse.data.items.reduce((total, item) => total + item.quantity, 0));
      if (addressResponse) setSavedAddresses(addressResponse.data);
    }).catch(error => {
      if (active) setCartError(apiErrorMessage(error, 'Your basket could not be loaded.'));
    }).finally(() => {
      if (active) setCartLoading(false);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!checkout) return undefined;
    let active = true;
    setQuote(null);
    setQuoteError('');
    setCheckoutError('');
    setQuoteLoading(true);
    api.get('/checkout/quote').then(response => {
      if (!active) return;
      setQuote(response.data);
      if (!response.data.cashOnDeliveryEnabled) {
        setMethod(current => current === 'Cash on Delivery' ? 'MTN MoMo' : current);
      }
    }).catch(error => {
      if (active) setQuoteError(apiErrorMessage(error, 'The checkout total could not be calculated.'));
    }).finally(() => {
      if (active) setQuoteLoading(false);
    });
    return () => { active = false; };
  }, [checkout]);

  const updateQuantity = async (productId, quantity) => {
    setBusyItems(current => new Set(current).add(productId));
    try {
      await api.put(`/cart/${productId}`, { quantity });
      await refreshCart();
    } catch (error) {
      notify(apiErrorMessage(error, 'Basket quantity could not be updated.'));
    } finally {
      setBusyItems(current => {
        const next = new Set(current);
        next.delete(productId);
        return next;
      });
    }
  };

  const removeItem = async productId => {
    setBusyItems(current => new Set(current).add(productId));
    try {
      await api.delete(`/cart/${productId}`);
      await refreshCart();
      notify('Item removed from your basket.');
    } catch (error) {
      notify(apiErrorMessage(error, 'Item could not be removed.'));
    } finally {
      setBusyItems(current => {
        const next = new Set(current);
        next.delete(productId);
        return next;
      });
    }
  };

  const selectAddress = event => {
    const address = savedAddresses.find(item => String(item.id) === event.target.value);
    const form = event.currentTarget.form;
    if (!form) return;
    addressFields.forEach(field => {
      const input = form.elements.namedItem(field);
      if (input) input.value = address?.[field] || '';
    });
  };

  const submitOrder = async event => {
    event.preventDefault();
    if (submitting || !quote) return;
    setSubmitting(true);
    setCheckoutError('');
    const formData = new FormData(event.currentTarget);
    const values = Object.fromEntries(formData.entries());
    const { method: paymentMethod, simulated: simulate, savedAddressId, paymentReference, ...address } = values;
    try {
      const response = await api.post('/checkout', {
        address,
        addressId: Number(savedAddressId) || undefined,
        method: paymentMethod,
        paymentReference,
        simulated: simulate === 'true',
      });
      notify(`#${response.data.orderId}: ${response.data.message}`);
      onCount(0);
      onClose();
    } catch (error) {
      setCheckoutError(apiErrorMessage(error, 'Checkout could not be completed. Review your details and try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  const paymentReady = method === 'Cash on Delivery'
    || Boolean(quote?.paymentInstructions?.[method]?.trim())
    || simulated;
  const hasDemoItems = Boolean(cart?.items?.some(item => item.is_demo));

  return (
    <section className="cart-modal" role="dialog" aria-modal="true" aria-labelledby="cart-title" onClick={event => event.stopPropagation()}>
      <div className="cart-head">
        <div>
          <div className="eyebrow">YOUR LITTLE CORNER OF HOME</div>
          <h2 id="cart-title">{checkout ? 'Delivery details' : 'Your bag'}</h2>
        </div>
        <button className="modal-close" onClick={onClose} aria-label="Close basket"><X size={19} /></button>
      </div>

      {cartLoading ? (
        <div className="cart-loading" role="status"><LoaderCircle size={20} /> Loading your basket…</div>
      ) : cartError ? (
        <div className="cart-inline-error" role="alert">
          <p>{cartError}</p>
          <button type="button" className="button-secondary" onClick={() => {
            setCartLoading(true);
            refreshCart().catch(error => setCartError(apiErrorMessage(error, 'Your basket could not be loaded.')))
              .finally(() => setCartLoading(false));
          }}>Try again</button>
        </div>
      ) : checkout ? (
        <form className="checkout-form" onSubmit={submitOrder}>
          {addressError && <p className="cart-inline-note" role="status">{addressError} You can still enter a new address below.</p>}
          {savedAddresses.length > 0 && (
            <label className="saved-address-select">Use a saved address
              <select name="savedAddressId" defaultValue="" onChange={selectAddress}>
                <option value="">Enter a new address</option>
                {savedAddresses.map(address => <option value={address.id} key={address.id}>{address.label} · {address.district}, {address.province}</option>)}
              </select>
            </label>
          )}
          <label>Address label<input name="label" required minLength="2" maxLength="50" placeholder="Home" /></label>
          <label>Phone<input name="phone" required minLength="7" maxLength="30" placeholder="+250 7xx xxx xxx" /></label>
          <label>Province<input name="province" required minLength="2" maxLength="80" placeholder="Kigali City" /></label>
          <label>District<input name="district" required minLength="2" maxLength="80" placeholder="Gasabo" /></label>
          <label>Sector<input name="sector" maxLength="80" /></label>
          <label>Street / directions<input name="street" maxLength="200" /></label>
          <label className="payment-select">Payment method
            <select name="method" value={method} onChange={event => setMethod(event.target.value)}>
              {quote?.cashOnDeliveryEnabled && <option>Cash on Delivery</option>}
              <option>MTN MoMo</option><option>Airtel Money</option><option>Bank transfer</option>
            </select>
          </label>
          {method !== 'Cash on Delivery' && (
            <div className="payment-instructions" role="note">
              {quote?.paymentInstructions?.[method]?.trim() || 'This payment option is not configured yet. Choose another method or contact support.'}
            </div>
          )}
          {import.meta.env.DEV && method !== 'Cash on Delivery' && (
            <label className="simulation-check">
              <input type="checkbox" name="simulated" value="true" checked={simulated} onChange={event => setSimulated(event.target.checked)} />
              Development-only payment simulation (no money is moved)
            </label>
          )}
          {method !== 'Cash on Delivery' && (
            <label>Payment transaction reference
              <input name="paymentReference" minLength="3" maxLength="100" required={!simulated} placeholder="Reference from your payment receipt" />
              <small>Payments are not processed by this website. Your order stays pending until Home Core manually verifies the reference.</small>
            </label>
          )}
          {import.meta.env.DEV && <div className="simulation-note">Simulated payments are not real charges and are never treated as verified.</div>}
          {quoteError && <p className="cart-inline-error" role="alert">{quoteError}</p>}
          {checkoutError && <p className="cart-inline-error" role="alert">{checkoutError}</p>}
          <div className="quote-line"><span>Subtotal</span><b>{money(quote?.subtotalRwf ?? cart.subtotal)}</b></div>
          <div className="quote-line"><span>Delivery</span><b>{money(quote?.deliveryFeeRwf ?? 0)}</b></div>
          <div className="cart-total"><span>Total</span><b>{money(quote?.totalRwf ?? cart.subtotal)}</b></div>
          <button className="button-primary" disabled={quoteLoading || !quote || !paymentReady || submitting}>
            {submitting ? 'Placing order…' : 'Place order'} <ArrowRight size={16} />
          </button>
          <button type="button" className="back-link" disabled={submitting} onClick={() => setCheckout(false)}>Back to bag</button>
        </form>
      ) : !cart?.items.length ? (
        <div className="cart-empty">
          <ShoppingBag size={30} />
          <p>Your bag is waiting for its first good thing.</p>
          <button className="button-primary" onClick={onClose}>Explore the collection <ArrowRight size={16} /></button>
        </div>
      ) : (
        <>
          <div className="cart-items">
            {cart.items.map(item => {
              const busy = busyItems.has(item.product_id);
              return <div className={`cart-line${busy ? ' is-updating' : ''}`} key={item.product_id}>
                <img src={item.image_url || `/images/category-living.jpg`} alt={item.name} onError={event => { event.currentTarget.onerror = null; event.currentTarget.src = '/images/category-living.jpg'; }} />
                <div>
                  <b>{item.name}</b>
                  {item.is_demo && <small>DEMO PREVIEW · checkout disabled</small>}
                  <small>{money(item.price_rwf)}</small>
                  <div className="quantity-control">
                    <button disabled={busy || item.quantity <= 1} onClick={() => updateQuantity(item.product_id, item.quantity - 1)} aria-label={`Decrease ${item.name} quantity`}>−</button>
                    <span aria-live="polite">{item.quantity}</span>
                    <button disabled={busy || item.quantity >= Math.min(item.stock, 50)} onClick={() => updateQuantity(item.product_id, item.quantity + 1)} aria-label={`Increase ${item.name} quantity`}>+</button>
                  </div>
                </div>
                <b>{money(item.price_rwf * item.quantity)}</b>
                <button disabled={busy} onClick={() => removeItem(item.product_id)} aria-label={`Remove ${item.name}`}><X size={16} /></button>
              </div>;
            })}
          </div>
          {hasDemoItems && <p className="cart-inline-note" role="status">Demo items can be added to your bag, but sample pricing and stock cannot be ordered. Remove demo items to continue to checkout.</p>}
          <div className="cart-total"><span>Subtotal</span><b>{money(cart.subtotal)}</b></div>
          <p className="delivery-note">Delivery costs are shown before you place the order.</p>
          <button className="button-primary checkout-button" disabled={hasDemoItems} onClick={() => setCheckout(true)}>{hasDemoItems ? 'Remove demo items to continue' : 'Continue to delivery'} <ArrowRight size={16} /></button>
        </>
      )}
    </section>
  );
}
