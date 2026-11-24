import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { db } from '../src/database/schema.js';

const base = process.env.API_URL || 'http://127.0.0.1:4000/api';
const adminEmail = process.env.HOMECORE_ADMIN_EMAIL;
const adminPassword = process.env.HOMECORE_ADMIN_PASSWORD;
if (!adminEmail || !adminPassword) throw new Error('Set HOMECORE_ADMIN_EMAIL and HOMECORE_ADMIN_PASSWORD for smoke checks.');
const tag = `${Date.now()}-${Math.random().toString(36).slice(2,7)}`;
const sellerEmail = `hc-seller-${tag}@test.invalid`;
const buyerEmail = `hc-buyer-${tag}@test.invalid`;
const newsletterEmail = `hc-news-${tag}@test.invalid`;
const ids = {admin:null,seller:null,buyer:null,products:[],orders:[],reviews:[],uploads:[],categories:[]};
const initialSettings={delivery:db.prepare("SELECT value FROM marketplace_settings WHERE key='delivery_fee_rwf'").get()?.value||'0',cod:db.prepare("SELECT value FROM marketplace_settings WHERE key='cash_on_delivery_enabled'").get()?.value||'1'};
const check = (ok,message) => { if(!ok) throw new Error(`Smoke check failed: ${message}`); };
async function call(route,{method='GET',body,jar}={}) {
  const response=await fetch(base+route,{method,headers:{...(body?{'content-type':'application/json'}:{}),...(jar?{cookie:jar}:{})},body:body?JSON.stringify(body):undefined});
  const cookie=response.headers.get('set-cookie')?.split(';')[0]||jar;
  const text=await response.text();let data=null;try{data=text?JSON.parse(text):null}catch{data=text;}
  if(!response.ok)throw new Error(`${method} ${route} returned ${response.status}: ${JSON.stringify(data)}`);
  return {data,cookie,status:response.status};
}
function cleanup(){
  db.prepare("UPDATE marketplace_settings SET value=?,updated_at=CURRENT_TIMESTAMP WHERE key='delivery_fee_rwf'").run(initialSettings.delivery);db.prepare("UPDATE marketplace_settings SET value=?,updated_at=CURRENT_TIMESTAMP WHERE key='cash_on_delivery_enabled'").run(initialSettings.cod);
  const people=[ids.seller,ids.buyer].filter(Boolean);if(!people.length)return;const productIds=[...new Set([...ids.products,...(ids.seller?db.prepare('SELECT id FROM products WHERE seller_id=?').all(ids.seller).map(x=>x.id):[])])];const orderIds=[...new Set([...ids.orders,...(ids.buyer?db.prepare('SELECT id FROM orders WHERE user_id=?').all(ids.buyer).map(x=>x.id):[])])];const productMarks=productIds.map(()=>'?').join(',');const orderMarks=orderIds.map(()=>'?').join(',');const userMarks=people.map(()=>'?').join(',');
  for(const file of ids.uploads)try{fs.unlinkSync(file)}catch{}
  db.transaction(()=>{
    if(productIds.length&&orderIds.length){db.prepare(`DELETE FROM reviews WHERE product_id IN (${productMarks}) OR order_id IN (${orderMarks})`).run(...productIds,...orderIds)}
    if(orderIds.length){db.prepare(`DELETE FROM order_items WHERE order_id IN (${orderMarks})`).run(...orderIds);db.prepare(`DELETE FROM seller_orders WHERE order_id IN (${orderMarks})`).run(...orderIds);db.prepare(`DELETE FROM deliveries WHERE order_id IN (${orderMarks})`).run(...orderIds);db.prepare(`DELETE FROM payments WHERE order_id IN (${orderMarks})`).run(...orderIds);db.prepare(`DELETE FROM inventory_transactions WHERE order_id IN (${orderMarks})`).run(...orderIds);db.prepare(`DELETE FROM orders WHERE id IN (${orderMarks})`).run(...orderIds)}
    db.prepare(`DELETE FROM audit_logs WHERE actor_id IN (${userMarks})`).run(...people);if(ids.admin){if(ids.seller)db.prepare("DELETE FROM audit_logs WHERE actor_id=? AND ((entity='seller' AND entity_id=?) OR (entity='user' AND entity_id=?))").run(ids.admin,ids.seller,ids.buyer||-1);if(productIds.length)db.prepare(`DELETE FROM audit_logs WHERE actor_id=? AND entity='product' AND entity_id IN (${productMarks})`).run(ids.admin,...productIds);if(orderIds.length)db.prepare(`DELETE FROM audit_logs WHERE actor_id=? AND entity='order' AND entity_id IN (${orderMarks})`).run(ids.admin,...orderIds);if(ids.reviews.length)db.prepare(`DELETE FROM audit_logs WHERE actor_id=? AND entity='review' AND entity_id IN (${ids.reviews.map(()=>'?').join(',')})`).run(ids.admin,...ids.reviews);if(ids.categories.length){db.prepare(`DELETE FROM audit_logs WHERE actor_id=? AND entity='category' AND entity_id IN (${ids.categories.map(()=>'?').join(',')})`).run(ids.admin,...ids.categories);db.prepare(`DELETE FROM categories WHERE id IN (${ids.categories.map(()=>'?').join(',')})`).run(...ids.categories)}db.prepare("DELETE FROM audit_logs WHERE actor_id=? AND action='SETTINGS_UPDATED' AND details=?").run(ids.admin,JSON.stringify({deliveryFeeRwf:2000,cashOnDeliveryEnabled:true}))}
    db.prepare(`DELETE FROM inventory_transactions WHERE product_id IN (SELECT id FROM products WHERE seller_id IN (${userMarks}))`).run(...people);
    db.prepare(`DELETE FROM wishlist_items WHERE wishlist_id IN (SELECT id FROM wishlists WHERE user_id IN (${userMarks}))`).run(...people);db.prepare(`DELETE FROM wishlists WHERE user_id IN (${userMarks})`).run(...people);
    db.prepare(`DELETE FROM cart_items WHERE cart_id IN (SELECT id FROM carts WHERE user_id IN (${userMarks}))`).run(...people);db.prepare(`DELETE FROM carts WHERE user_id IN (${userMarks})`).run(...people);
    db.prepare(`DELETE FROM addresses WHERE user_id IN (${userMarks})`).run(...people);
    if(productIds.length){db.prepare(`DELETE FROM product_images WHERE product_id IN (${productMarks})`).run(...productIds);db.prepare(`DELETE FROM product_variants WHERE product_id IN (${productMarks})`).run(...productIds);db.prepare(`DELETE FROM products WHERE id IN (${productMarks})`).run(...productIds)}
    db.prepare(`DELETE FROM seller_profiles WHERE user_id IN (${userMarks})`).run(...people);db.prepare(`DELETE FROM users WHERE id IN (${userMarks})`).run(...people);db.prepare('DELETE FROM newsletter_subscribers WHERE email=?').run(newsletterEmail);
  })();
}
try {
  check((await call('/health')).data.status==='ok','health endpoint');
  const admin=await call('/auth/login',{method:'POST',body:{email:adminEmail,password:adminPassword}});const aj=admin.cookie;ids.admin=admin.data.user.id;check(admin.data.user.role==='ADMIN'&&aj,'HTTP-only admin login');await call('/admin/settings',{method:'PATCH',jar:aj,body:{deliveryFeeRwf:2000,cashOnDeliveryEnabled:true}});check((await call('/admin/settings',{jar:aj})).data.deliveryFeeRwf===2000,'admin marketplace settings');
  const categories=(await call('/categories')).data;check(categories.length>=10,'category seed');
  await call('/auth/register',{method:'POST',body:{name:'Smoke Seller',email:sellerEmail,password:'SmokeSellerPass-2026',role:'SELLER',businessName:'Smoke Home'}});
  const seller=await call('/auth/login',{method:'POST',body:{email:sellerEmail,password:'SmokeSellerPass-2026'}});const sj=seller.cookie;
  let denied=false;try{await call('/products',{method:'POST',jar:sj,body:{name:'Smoke Kettle',categoryId:categories[0].id,priceRwf:75000,stock:4}})}catch(e){denied=String(e).includes('403');}check(denied,'pending seller cannot list products');
  const sellerRow=(await call('/admin/users?role=SELLER',{jar:aj})).data.find(x=>x.email===sellerEmail);ids.seller=sellerRow.id;
  await call(`/admin/sellers/${ids.seller}`,{method:'PATCH',jar:aj,body:{status:'APPROVED'}});
  const products=[];
  for(const [name,categoryId,priceRwf] of [['Smoke kitchen kettle',categories[0].id,75000],['Smoke reading lamp',categories[5].id,50000]]){
    const p=(await call('/products',{method:'POST',jar:sj,body:{name,categoryId,description:'Smoke test product for a home.',priceRwf,stock:4,specifications:[{name:'Material',value:'Steel'}]}})).data;ids.products.push(p.id);products.push(p);if(name==='Smoke reading lamp')await call(`/admin/products/${p.id}`,{method:'PATCH',jar:aj,body:{priceRwf:52000,stock:6,specifications:[{name:'Light source',value:'LED'}]}});await call(`/admin/products/${p.id}`,{method:'PATCH',jar:aj,body:{status:'ACTIVE'}});
  }
  await call('/auth/register',{method:'POST',body:{name:'Smoke Buyer',email:buyerEmail,password:'SmokeBuyerPass-2026'}});
  const buyer=await call('/auth/login',{method:'POST',body:{email:buyerEmail,password:'SmokeBuyerPass-2026'}});const bj=buyer.cookie;
  ids.buyer=db.prepare('SELECT id FROM users WHERE email=?').get(buyerEmail).id;
  await call(`/admin/users/${ids.buyer}`,{method:'PATCH',jar:aj,body:{status:'SUSPENDED'}});let suspended=false;try{await call('/auth/me',{jar:bj})}catch(e){suspended=String(e).includes('403')}check(suspended,'suspension revokes existing session');await call(`/admin/users/${ids.buyer}`,{method:'PATCH',jar:aj,body:{status:'ACTIVE'}});
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j8WQAAAAASUVORK5CYII=','base64');const fd=new FormData();fd.append('image',new Blob([png],{type:'image/png'}),'tiny.png');const image=await fetch(`${base}/seller/products/${products[0].id}/image`,{method:'POST',headers:{cookie:sj},body:fd});check(image.ok,'seller image upload');const uploaded=await image.json();ids.uploads.push(path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../uploads',uploaded.imageUrl.split('/').pop()));await call(`/admin/products/${products[0].id}`,{method:'PATCH',jar:aj,body:{status:'ACTIVE'}});
  check((await call('/products?q=kettle')).data.products.some(p=>p.id===products[0].id),'catalog search');
  await call(`/wishlist/${products[0].id}`,{method:'POST',jar:bj});check((await call('/wishlist',{jar:bj})).data.length===1,'wishlist write/read');
  await call('/cart',{method:'POST',jar:bj,body:{productId:products[0].id,quantity:2}});await call(`/cart/${products[0].id}`,{method:'PUT',jar:bj,body:{quantity:1}});check((await call('/cart',{jar:bj})).data.subtotal===75000,'cart quantity and total');check((await call('/checkout/quote',{jar:bj})).data.totalRwf===77000,'checkout quote calculates configured delivery fee');
  const comparison=(await call(`/compare?ids=${products.map(p=>p.id).join(',')}`)).data;check(comparison.length===2&&comparison.every(p=>p.specifications.length===1)&&comparison.find(p=>p.id===products[1].id).price_rwf===52000,'comparison uses current admin-edited product data');
  check((await call('/assistant/recommendations',{method:'POST',body:{need:'kitchen kettle',budgetRwf:100000}})).data.products.length>0,'budget assistant');
  const order=(await call('/checkout',{method:'POST',jar:bj,body:{method:'Cash on Delivery',address:{label:'Home',phone:'+250700000000',province:'Kigali City',district:'Gasabo'}}})).data;ids.orders.push(order.orderId);check(order.totalRwf===77000&&order.deliveryFeeRwf===2000,'checkout records delivery fee');const saved=(await call('/addresses',{jar:bj})).data;check(saved.length===1,'checkout saved delivery address');
  await call(`/admin/orders/${order.orderId}`,{method:'PATCH',jar:aj,body:{status:'CONFIRMED'}});const sellerDetails=(await call(`/seller/orders/${order.orderId}/details`,{jar:sj})).data;check(sellerDetails.address.phone==='+250700000000'&&sellerDetails.items.length===1,'seller only sees authorized fulfillment details');await call(`/seller/orders/${order.orderId}`,{method:'PATCH',jar:sj,body:{status:'PROCESSING'}});await call(`/seller/orders/${order.orderId}`,{method:'PATCH',jar:sj,body:{status:'SHIPPED'}});
  await call('/cart',{method:'POST',jar:bj,body:{productId:products[1].id,quantity:1}});const simulated=(await call('/checkout',{method:'POST',jar:bj,body:{method:'MTN MoMo',simulated:true,addressId:saved[0].id,address:{label:'Home',phone:'+250700000000',province:'Kigali City',district:'Gasabo'}}})).data;ids.orders.push(simulated.orderId);check(simulated.message.includes('no payment was sent'), 'simulated payment is clearly unverified');check((await call('/admin/payments',{jar:aj})).data.some(p=>p.order_id===simulated.orderId&&p.status==='SIMULATED'),'simulation payment record');await call(`/orders/${simulated.orderId}/cancel`,{method:'PATCH',jar:bj,body:{}});check((await call('/admin/deliveries',{jar:aj})).data.some(d=>d.order_id===order.orderId),'delivery record created');
  for(const status of ['PROCESSING','SHIPPED','DELIVERED'])await call(`/admin/orders/${order.orderId}`,{method:'PATCH',jar:aj,body:{status}});
  await call(`/products/${products[0].id}/reviews`,{method:'POST',jar:bj,body:{orderId:order.orderId,rating:5,comment:'Works well for home use.'}});
  const review=(await call('/admin/reviews',{jar:aj})).data.find(x=>x.product_id===products[0].id);check(review,'verified buyer review is queued');ids.reviews.push(review.id);
  await call(`/admin/reviews/${review.id}`,{method:'PATCH',jar:aj,body:{status:'VISIBLE'}});check((await call(`/products/${products[0].id}`)).data.review_count===1,'moderated review appears');
  const category=(await call('/admin/categories',{method:'POST',jar:aj,body:{name:`Smoke Category ${tag}`,description:'Temporary category'}})).data;ids.categories.push(category.id);await call(`/admin/categories/${category.id}`,{method:'PUT',jar:aj,body:{name:`Smoke Category Updated ${tag}`,description:'Updated'}});await call(`/admin/categories/${category.id}`,{method:'DELETE',jar:aj});await call('/newsletter',{method:'POST',body:{email:newsletterEmail}});check((await call('/admin/reports/sales',{jar:aj})).data.length>=0,'sales report');check((await call('/admin/reports/inventory',{jar:aj})).data.length>=0,'inventory report');
  console.log('HOME CORE smoke checks passed: authentication and suspension, approval gates, fee settings and quotes, reports, image upload, product admin editing and approval/search, category CRUD, wishlist, cart/checkout, seller fulfillment, delivery records, review moderation, compare, recommendations, newsletter.');
} finally { try { cleanup(); } catch (cleanupError) { console.error('Smoke cleanup issue:',cleanupError.message); } db.close(); }
