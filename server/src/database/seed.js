import 'dotenv/config';
import { db } from './schema.js';
import bcrypt from 'bcryptjs';
const categories = ['Kitchen Appliances','Home Furniture','Cleaning Equipment','Bathroom Accessories','Home Decoration','Electrical Appliances','Kitchen Utensils','Bedding Products','Storage Products','Home Safety Products'];
const slug = s => s.toLowerCase().replaceAll(' ','-');
const insert = db.prepare('INSERT OR IGNORE INTO categories(name,slug) VALUES (?,?)');
categories.forEach(name => insert.run(name,slug(name)));
if(process.env.HOMECORE_ADMIN_EMAIL && process.env.HOMECORE_ADMIN_PASSWORD){
  if(process.env.HOMECORE_ADMIN_PASSWORD.length<12) throw new Error('HOMECORE_ADMIN_PASSWORD must be at least 12 characters.');
  db.prepare("INSERT OR IGNORE INTO users(name,email,password_hash,role) VALUES('HOME CORE Admin',?,?, 'ADMIN')").run(process.env.HOMECORE_ADMIN_EMAIL,bcrypt.hashSync(process.env.HOMECORE_ADMIN_PASSWORD,12));
}
console.log(`Initialized HOME CORE with ${categories.length} product categories.`);
