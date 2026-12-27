import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import {fileURLToPath} from 'node:url';
import {SLOTS,today,validDate,validateReading,validateCredentials,reportRanges} from './validation.js';
const cookieName='sweety_session';
const order = "CASE slot WHEN 'fasting' THEN 0 WHEN 'after_breakfast' THEN 1 WHEN 'after_lunch' THEN 2 ELSE 3 END";
const cols = 'id, reading_date::text AS date, slot, value';
const fail = (res,status,message)=>res.status(status).json({error:message});
const asyncRoute = fn => (req,res,next)=>Promise.resolve(fn(req,res,next)).catch(next);
export function createApp({db,secret,secureCookies=false,serveClient=false}) {
  if (!secret || secret.length < 32) throw new Error('JWT_SECRET must contain at least 32 characters');
  const app=express();
  app.disable('x-powered-by');
  app.use(helmet({contentSecurityPolicy:serveClient?undefined:false}));
  app.use(express.json({limit:'32kb'}));
  app.use(cookieParser());
  app.use('/api',(req,res,next)=>{
    res.set('Cache-Control','no-store');
    if (['POST','PUT','PATCH'].includes(req.method) && !req.is('application/json')) return fail(res,415,'Send JSON data.');
    next();
  });
  function setSession(res,user) {
    const token=jwt.sign({sub:String(user.id)},secret,{algorithm:'HS256',expiresIn:'12h',issuer:'sweety',audience:'sweety'});
    res.cookie(cookieName,token,{httpOnly:true,sameSite:'strict',secure:secureCookies,maxAge:12*60*60*1000,path:'/'});
  }
  const auth=asyncRoute(async(req,res,next)=>{
    let claims;
    try {claims=jwt.verify(req.cookies[cookieName]??'',secret,{algorithms:['HS256'],issuer:'sweety',audience:'sweety'});}
    catch {return fail(res,401,'Please sign in first.');}
    const {rows}=await db.query('SELECT id,name,email FROM users WHERE id=$1',[claims.sub]);
    if(!rows[0]) return fail(res,401,'Please sign in first.');
    req.user=rows[0]; next();
  });
  app.get('/api/health',asyncRoute(async(_req,res)=>{await db.query('SELECT 1');res.json({ok:true});}));
  app.post('/api/auth/register',asyncRoute(async(req,res)=>{
    const data=req.body??{}; const error=validateCredentials(data);
    if(error)return fail(res,400,error);
    const hash=await bcrypt.hash(data.password,12);
    try {
      const {rows}=await db.query('INSERT INTO users(name,email,password_hash) VALUES ($1,$2,$3) RETURNING id,name,email',[data.name.trim(),data.email.trim().toLowerCase(),hash]);
      setSession(res,rows[0]);res.status(201).json({user:rows[0]});
    } catch(err){if(err.code==='23505')return fail(res,409,'An account with this email already exists.');throw err;}
  }));
  app.post('/api/auth/login',asyncRoute(async(req,res)=>{
    const data=req.body??{};const error=validateCredentials(data,false);
    if(error)return fail(res,400,error);
    const {rows}=await db.query('SELECT id,name,email,password_hash FROM users WHERE email=$1',[data.email.trim().toLowerCase()]);
    const user=rows[0];
    if(!user || !(await bcrypt.compare(data.password,user.password_hash)))return fail(res,401,'Email or password is incorrect.');
    const {password_hash,...safeUser}=user;
    setSession(res,safeUser);res.json({user:safeUser});
  }));
  app.post('/api/auth/logout',(_req,res)=>{res.clearCookie(cookieName,{httpOnly:true,sameSite:'strict',secure:secureCookies,path:'/'});res.json({ok:true});});
  app.get('/api/auth/me',auth,(req,res)=>res.json({user:req.user}));
  app.get('/api/readings',auth,asyncRoute(async(req,res)=>{
    const {date}=req.query;
    if(date!==undefined && !validDate(date))return fail(res,400,'Invalid date.');
    const page=Number(req.query.page??1),limit=Number(req.query.limit??20);
    if(!Number.isSafeInteger(page)||page<1||page>100000||!Number.isInteger(limit)||limit<1||limit>100)return fail(res,400,'Invalid pagination.');
    const values=[req.user.id],where=['user_id=$1'];
    if(date){values.push(date);where.push('reading_date=$2');}
    const predicate=where.join(' AND ');
    const {rows:count}=await db.query('SELECT count(*)::int AS count FROM readings WHERE '+predicate,values);
    const {rows}=await db.query('SELECT '+cols+' FROM readings WHERE '+predicate+' ORDER BY reading_date DESC, '+order+', id LIMIT $'+(values.length+1)+' OFFSET $'+(values.length+2),[...values,limit,(page-1)*limit]);
    res.json({readings:rows,total:count[0].count,page,limit});
  }));
  function duplicate(res,slot){return fail(res,409,'You already have a reading for '+SLOTS[slot]+' on this date.');}
  app.post('/api/readings',auth,asyncRoute(async(req,res)=>{
    const error=validateReading(req.body);if(error)return fail(res,400,error);
    const {date,slot,value}=req.body;
    try{
      const {rows}=await db.query('INSERT INTO readings(user_id,reading_date,slot,value) VALUES($1,$2,$3,$4) RETURNING '+cols,[req.user.id,date,slot,value]);
      res.status(201).json({reading:rows[0]});
    }catch(err){
      if(err.code==='23505'){
        const {rows:[{count}]}=await db.query('SELECT count(*)::int AS count FROM readings WHERE user_id=$1 AND reading_date=$2',[req.user.id,date]);
        if(count>=4)return fail(res,409,'You can add only 4 readings per day.');
        return duplicate(res,slot);
      }
      throw err;
    }
  }));
  function validId(req,res,next){if(!/^[1-9]\d{0,17}$/.test(req.params.id))return fail(res,400,'Invalid reading ID.');next();}
  app.put('/api/readings/:id',auth,validId,asyncRoute(async(req,res)=>{
    const error=validateReading(req.body);if(error)return fail(res,400,error);
    const {date,slot,value}=req.body;
    try{
      const {rows}=await db.query('UPDATE readings SET reading_date=$1,slot=$2,value=$3,updated_at=now() WHERE id=$4 AND user_id=$5 RETURNING '+cols,[date,slot,value,req.params.id,req.user.id]);
      if(!rows[0])return fail(res,404,'Reading not found.');
      res.json({reading:rows[0]});
    }catch(err){if(err.code==='23505')return duplicate(res,slot);throw err;}
  }));
  app.delete('/api/readings/:id',auth,validId,asyncRoute(async(req,res)=>{
    const result=await db.query('DELETE FROM readings WHERE id=$1 AND user_id=$2',[req.params.id,req.user.id]);
    if(!result.rowCount)return fail(res,404,'Reading not found.');
    res.status(204).end();
  }));
  app.get('/api/reports',auth,asyncRoute(async(req,res)=>{
    const date=req.query.date??today();if(!validDate(date)||date>today())return fail(res,400,'Select a valid date that is not in the future.');
    const ranges=reportRanges(date);
    const reports=await Promise.all(Object.entries(ranges).map(async([name,[start,end]])=>{
      const {rows:[stats]}=await db.query('SELECT count(*)::int AS count, MIN(value)::int AS lowest, MAX(value)::int AS highest, ROUND(AVG(value),1)::float AS average FROM readings WHERE user_id=$1 AND reading_date BETWEEN $2 AND $3',[req.user.id,start,end]);
      return [name,{start,end,...stats}];
    }));
    const {rows:dailyReadings}=await db.query('SELECT '+cols+' FROM readings WHERE user_id=$1 AND reading_date=$2 ORDER BY '+order,[req.user.id,date]);
    const {rows:trend}=await db.query('SELECT reading_date::text AS date, ROUND(AVG(value),1)::float AS average, COUNT(*)::int AS count FROM readings WHERE user_id=$1 AND reading_date BETWEEN $2 AND $3 GROUP BY reading_date ORDER BY reading_date',[req.user.id,...ranges.monthToDate]);
    res.json({date,...Object.fromEntries(reports),dailyReadings,trend});
  }));
  app.use('/api',(_req,res)=>fail(res,404,'Endpoint not found.'));
  if(serveClient){
    const dist=fileURLToPath(new URL('../dist/',import.meta.url));
    app.use(express.static(dist));app.get('/{*path}',(_req,res)=>res.sendFile('index.html',{root:dist}));
  }
  app.use((err,_req,res,_next)=>{
    if(err.type==='entity.parse.failed')return fail(res,400,'Invalid JSON.');
    if(err.type==='entity.too.large')return fail(res,413,'Request is too large.');
    console.error('Request failed',err.code??err.name);
    return fail(res,500,'Something went wrong. Please try again.');
  });
  return app;
}
