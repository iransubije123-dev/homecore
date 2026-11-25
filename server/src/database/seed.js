import 'dotenv/config';
import { db } from './schema.js';
import { ensureDemoCatalog } from './demo-catalog.js';
import bcrypt from 'bcryptjs';
ensureDemoCatalog(db);
if(process.env.HOMECORE_ADMIN_EMAIL && process.env.HOMECORE_ADMIN_PASSWORD){
  if(process.env.HOMECORE_ADMIN_PASSWORD.length<12) throw new Error('HOMECORE_ADMIN_PASSWORD must be at least 12 characters.');
  db.prepare("INSERT OR IGNORE INTO users(name,email,password_hash,role) VALUES('HOME CORE Admin',?,?, 'ADMIN')").run(process.env.HOMECORE_ADMIN_EMAIL,bcrypt.hashSync(process.env.HOMECORE_ADMIN_PASSWORD,12));
}
console.log('Initialized HOME CORE categories and demo preview products.');
