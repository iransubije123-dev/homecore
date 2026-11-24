import 'dotenv/config';
import { app } from './app.js';
import './database/schema.js';
if(!process.env.JWT_SECRET || process.env.JWT_SECRET.length<32){console.error('Set JWT_SECRET to a random value of at least 32 characters.');process.exit(1);}
const port=Number(process.env.PORT)||4000;
const host=process.env.HOST||'127.0.0.1';
app.listen(port,host,()=>console.log(`HOME CORE API listening on http://${host}:${port}`));
