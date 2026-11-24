import jwt from 'jsonwebtoken';
import { db } from '../database/schema.js';
export function authenticate(req,res,next){
  const token = req.cookies?.homecore || req.headers.authorization?.replace(/^Bearer\s+/i,'');
  if(!token) return res.status(401).json({error:'Please sign in to continue.'});
  try { req.user = jwt.verify(token,process.env.JWT_SECRET); const account=db.prepare('SELECT status FROM users WHERE id=?').get(req.user.id); if(!account||account.status!=='ACTIVE')return res.status(403).json({error:'This account is suspended.'}); next(); } catch { return res.status(401).json({error:'Your session has expired. Please sign in again.'}); }
}
export const allow = (...roles) => (req,res,next) => roles.includes(req.user?.role) ? next() : res.status(403).json({error:'You do not have access to this resource.'});
