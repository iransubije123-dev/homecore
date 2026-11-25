import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const dbPath = process.env.DATABASE_PATH || path.join(here, '../../data/home-core.db');
fs.mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
export const db = new Database(dbPath);
db.pragma('foreign_keys = ON');
db.pragma('journal_mode = WAL');
db.exec(`
CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE COLLATE NOCASE, password_hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'CUSTOMER' CHECK(role IN ('CUSTOMER','SELLER','ADMIN')), status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE','SUSPENDED')), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS seller_profiles (user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, business_name TEXT NOT NULL, phone TEXT, district TEXT, status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','APPROVED','REJECTED')));
CREATE TABLE IF NOT EXISTS categories (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE, slug TEXT NOT NULL UNIQUE, description TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS products (id INTEGER PRIMARY KEY, seller_id INTEGER REFERENCES users(id), category_id INTEGER NOT NULL REFERENCES categories(id), name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', price_rwf INTEGER NOT NULL CHECK(price_rwf >= 0), stock INTEGER NOT NULL DEFAULT 0 CHECK(stock >= 0), image_url TEXT, is_demo INTEGER NOT NULL DEFAULT 0 CHECK(is_demo IN (0,1)), status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('PENDING','ACTIVE','REJECTED','ARCHIVED')), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS product_images (id INTEGER PRIMARY KEY, product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE, image_url TEXT NOT NULL, alt_text TEXT);
CREATE TABLE IF NOT EXISTS product_variants (id INTEGER PRIMARY KEY, product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE, name TEXT NOT NULL, value TEXT NOT NULL, UNIQUE(product_id,name));
CREATE TABLE IF NOT EXISTS carts (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS cart_items (id INTEGER PRIMARY KEY, cart_id INTEGER NOT NULL REFERENCES carts(id) ON DELETE CASCADE, product_id INTEGER NOT NULL REFERENCES products(id), quantity INTEGER NOT NULL CHECK(quantity > 0), UNIQUE(cart_id,product_id));
CREATE TABLE IF NOT EXISTS wishlists (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE);
CREATE TABLE IF NOT EXISTS wishlist_items (id INTEGER PRIMARY KEY, wishlist_id INTEGER NOT NULL REFERENCES wishlists(id) ON DELETE CASCADE, product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE, UNIQUE(wishlist_id,product_id));
CREATE TABLE IF NOT EXISTS addresses (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, label TEXT NOT NULL, phone TEXT NOT NULL, province TEXT NOT NULL, district TEXT NOT NULL, sector TEXT, street TEXT, is_default INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS orders (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), address_id INTEGER REFERENCES addresses(id), status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','CONFIRMED','PROCESSING','SHIPPED','DELIVERED','CANCELLED')), subtotal_rwf INTEGER NOT NULL, delivery_fee_rwf INTEGER NOT NULL DEFAULT 0, total_rwf INTEGER NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS order_items (id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE, product_id INTEGER REFERENCES products(id), seller_id INTEGER REFERENCES users(id), name_snapshot TEXT NOT NULL, unit_price_rwf INTEGER NOT NULL, quantity INTEGER NOT NULL CHECK(quantity > 0));
CREATE TABLE IF NOT EXISTS seller_orders (id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE, seller_id INTEGER NOT NULL REFERENCES users(id), status TEXT NOT NULL DEFAULT 'PENDING', UNIQUE(order_id,seller_id));
CREATE TABLE IF NOT EXISTS payments (id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL REFERENCES orders(id), method TEXT NOT NULL, amount_rwf INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','SIMULATED','VERIFIED','FAILED','REFUNDED')), reference TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS deliveries (id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL UNIQUE REFERENCES orders(id), address_snapshot TEXT NOT NULL, fee_rwf INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'PENDING', tracking_code TEXT);
CREATE TABLE IF NOT EXISTS reviews (id INTEGER PRIMARY KEY, product_id INTEGER NOT NULL REFERENCES products(id), user_id INTEGER NOT NULL REFERENCES users(id), order_id INTEGER NOT NULL REFERENCES orders(id), rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5), comment TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'VISIBLE', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(product_id,user_id,order_id));
CREATE TABLE IF NOT EXISTS notifications (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), title TEXT NOT NULL, body TEXT NOT NULL, read_at TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS inventory_transactions (id INTEGER PRIMARY KEY, product_id INTEGER NOT NULL REFERENCES products(id), order_id INTEGER REFERENCES orders(id), change_qty INTEGER NOT NULL, note TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS audit_logs (id INTEGER PRIMARY KEY, actor_id INTEGER REFERENCES users(id), action TEXT NOT NULL, entity TEXT NOT NULL, entity_id INTEGER, details TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS newsletter_subscribers (id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE COLLATE NOCASE, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS contact_messages (id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL, phone TEXT NOT NULL DEFAULT '', subject TEXT NOT NULL, message TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'OPEN' CHECK(status IN ('OPEN','RESOLVED')), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS marketplace_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id,status);
CREATE INDEX IF NOT EXISTS idx_products_name ON products(name);
CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id,created_at);
CREATE INDEX IF NOT EXISTS idx_order_items_seller ON order_items(seller_id);
CREATE INDEX IF NOT EXISTS idx_contact_messages_status ON contact_messages(status,created_at);
`);
db.prepare('INSERT OR IGNORE INTO marketplace_settings(key,value) VALUES(?,?)').run('delivery_fee_rwf','0');
db.prepare('INSERT OR IGNORE INTO marketplace_settings(key,value) VALUES(?,?)').run('cash_on_delivery_enabled','1');
db.prepare('INSERT OR IGNORE INTO marketplace_settings(key,value) VALUES(?,?)').run('mtn_momo_instructions','MTN MoMo recipient: 0791892655 · FILLETTE IRANSUBIJE. This app does not initiate transfers; development checkout simulation moves no money.');
db.prepare('INSERT OR IGNORE INTO marketplace_settings(key,value) VALUES(?,?)').run('airtel_money_instructions','');
db.prepare('INSERT OR IGNORE INTO marketplace_settings(key,value) VALUES(?,?)').run('bank_transfer_instructions','');
if (!db.pragma('table_info(users)').some(column => column.name === 'status')) {
  db.exec("ALTER TABLE users ADD COLUMN status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE','SUSPENDED'))");
}
if (!db.pragma('table_info(products)').some(column => column.name === 'is_demo')) {
  db.exec('ALTER TABLE products ADD COLUMN is_demo INTEGER NOT NULL DEFAULT 0 CHECK(is_demo IN (0,1))');
}
db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_demo_products_name ON products(name) WHERE is_demo=1');
db.exec(`
CREATE TRIGGER IF NOT EXISTS prevent_demo_product_orders
BEFORE INSERT ON order_items
WHEN NEW.product_id IS NOT NULL AND EXISTS (SELECT 1 FROM products WHERE id=NEW.product_id AND is_demo=1)
BEGIN
  SELECT RAISE(ABORT, 'Demo preview products are for display only and cannot be purchased.');
END;
CREATE TRIGGER IF NOT EXISTS prevent_demo_product_order_updates
BEFORE UPDATE OF product_id ON order_items
WHEN NEW.product_id IS NOT NULL AND EXISTS (SELECT 1 FROM products WHERE id=NEW.product_id AND is_demo=1)
BEGIN
  SELECT RAISE(ABORT, 'Demo preview products are for display only and cannot be purchased.');
END;
`);
