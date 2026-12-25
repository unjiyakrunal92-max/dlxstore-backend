const express = require('express');
const bcrypt = require('bcryptjs');
const { protect, adminOnly } = require('../middleware/Auth.middleware');
const generateToken = require('../utils/generateToken');

function check(condition, message, status=400) {
  if (!condition) throw Object.assign(new Error(message), {safeStatus:status});
}

// SQL uses $1, $2 for values. Never paste form text into the SQL itself.
async function first(db, sql, values=[]) {
  return (await db.query(sql,values)).rows[0];
}

function profile(row) {
  return {...row.details, _id:row.id, id:row.id, email:row.email, isActive:row.active, role:row.role};
}

function router(db) {
  const api = express.Router();
  const admin = {id:'admin',role:'admin',fullName:'Admin',email:process.env.ADMIN_USERNAME};
  // Re-check active status and role even when the signed token hasn't expired.
  async function current(req,res,next) {
    if (req.user.id === 'admin' && req.user.role === 'admin') req.user = admin;
    else {
      const row = await first(db,'select * from shop.profiles where id=$1 and active',[req.user.id]);
      check(row,'Sign in again',401);
      req.user = profile(row);
    }
    next();
  }
  const signed = [protect,current];
  const staff = [...signed,adminOnly];
  const passwordOK = value => typeof value === 'string' && value.length >= 6 && Buffer.byteLength(value) <= 72;
  function session(res,user) {
    res.json({success:true,user,token:generateToken(user.id,user.role)});
  }

  api.post('/auth/register',async (req,res)=>{
    const {fullName,email,password,mobile} = req.body;
    check(typeof fullName === 'string' && fullName.trim() && typeof email==='string' &&
      /^\S+@\S+\.\S+$/.test(email) && passwordOK(password),'Check name, email and password length');
    const hash = await bcrypt.hash(password,12);
    const row = await db.transaction(async tx=>{
      const customer = await first(tx,`insert into shop.profiles(email,role,details)
        values ($1,'user',$2) returning *`,[email.trim().toLowerCase(),JSON.stringify({fullName,mobile,createdAt:new Date()})]);
      await tx.query('insert into shop.credentials values ($1,$2)',[customer.id,hash]);
      return customer;
    });
    session(res.status(201),profile(row));
  });

  api.post('/auth/login',async (req,res)=>{
    const {email,password} = req.body;
    check(typeof email==='string' && email && typeof password==='string' && password,'Enter email and password');
    if (email===admin.email && password===process.env.ADMIN_PASSWORD) return session(res,admin);
    const row = await first(db,`select p.*,c.password_hash from shop.profiles p
      join shop.credentials c on c.user_id=p.id where email=$1 and active`,[email.trim().toLowerCase()]);
    check(row && await bcrypt.compare(password,row.password_hash),'Invalid email or password',401);
    session(res,profile(row));
  });
  api.get('/auth/me',signed,(req,res)=>res.json({success:true,user:req.user}));
  api.put('/auth/profile',signed,async(req,res)=>{
    const {fullName,mobile,avatar,address} = req.body;
    check(!avatar || /^https:\/\//.test(avatar),'Use an HTTPS avatar URL');
    const row = await first(db,'update shop.profiles set details=details || $1::jsonb where id=$2 returning *',
      [JSON.stringify({fullName,mobile,avatar,address,updatedAt:new Date()}),req.user.id]);
    check(row,'Manage the administrator account on the server',403);
    res.json({success:true,user:profile(row)});
  });
  api.put('/auth/change-password',signed,async(req,res)=>{
    const {currentPassword,newPassword} = req.body;
    const row = await first(db,'select password_hash from shop.credentials where user_id=$1',[req.user.id]);
    check(row && passwordOK(newPassword) && typeof currentPassword==='string' &&
      await bcrypt.compare(currentPassword,row.password_hash),'Check the current and new passwords');
    const result = await first(db,'update shop.credentials set password_hash=$1 where user_id=$2 and password_hash=$3 returning user_id',
      [await bcrypt.hash(newPassword,12),req.user.id,row.password_hash]);
    check(result,'Please retry',409);
    res.json({success:true,message:'Password changed'});
  });
  api.post('/contact',async(req,res)=>{
    const {name,email,mobile,subject,message}=req.body;
    check([name,email,message].every(value=>typeof value==='string' && value.trim() && value.length<=5000)
      && /^\S+@\S+\.\S+$/.test(email),'Check name, email and message');
    await db.query('insert into shop.enquiries(details) values($1)',
      [JSON.stringify({name,email,mobile,subject,message,isRead:false,createdAt:new Date()})]);
    res.status(201).json({success:true,message:'Message received'});
  });
  require('./products')(api,db,{staff,check,first});
  require('./orders')(api,db,{signed,staff,check,first});
  require('./account')(api,db,{signed,staff,check,first,profile});
  api.use((error,req,res,next)=>{
    // PostgreSQL errors may contain personal data. Send only safe messages.
    if (error.safeStatus) return res.status(error.safeStatus).json({success:false,message:error.message});
    if (error.code==='23505') return res.status(409).json({success:false,message:'Record already exists'});
    console.error('Database request failed',error.code || error.name);
    res.status(500).json({success:false,message:'Request failed. Please try again.'});
  });
  return api;
}
module.exports = router;
