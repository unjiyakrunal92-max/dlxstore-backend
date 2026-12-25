// Catalogue only. User accounts, orders and carts still use their original database.
const express = require('express');
const { createClient } = require('@supabase/supabase-js');
const { protect, adminOnly } = require('../middleware/Auth.middleware');
const { upload } = require('../postgres/storage');
const staff = [protect, adminOnly];
const fields = ('name brand category price oldPrice stock inStock featured trending badge description description2 warranty EMI specs sizes colors image image2 image3 image4 image5 thumbnail').split(' ');
let connection;

function client() {
  if (!connection) {
    const {SUPABASE_URL, SUPABASE_SECRET_KEY} = process.env;
    if (!SUPABASE_SECRET_KEY?.startsWith('sb_secret_') || !SUPABASE_URL) throw Error('Missing server configuration');
    connection = createClient(SUPABASE_URL,SUPABASE_SECRET_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
  }
  return connection;
}
function check(ok,message,status=400) {
  if (!ok) throw Object.assign(Error(message),{safeStatus:status});
}
function validate(input,previous) {
  const patch=Object.fromEntries(fields.filter(k=>Object.hasOwn(input,k)).map(k=>[k,input[k]]));
  const row={...previous,...patch};
  for (const key of ['name','brand','category']) check(typeof row[key]==='string' && row[key].trim(),'Enter name, brand and category.');
  check(/^[a-z0-9_-]{1,64}$/i.test(row.category),'Invalid category.');
  for(const key of ['price','oldPrice']) {
    if (patch[key]!=null) check(/^\d{1,12}(\.\d{1,2})?$/.test(String(patch[key])) && (key==='oldPrice'||Number(patch[key])>0),'Enter a positive price or leave it blank for enquiries.');
  }
  check(row.stock==null || (Number.isSafeInteger(row.stock)&&row.stock>=0),'Use a whole number for stock.');
  if(row.stock===0) patch.inStock=false;
  check(row.image,'Choose a main image.');
  for(const key of ['image','image2','image3','image4','image5','thumbnail']) {
    const value=patch[key];
    if(value==null || value===previous?.[key]) continue;
    check(typeof value==='string' && value.length<=8192 && URL.canParse(value),'Invalid image URL.');
    const url=new URL(value);
    check(url.protocol==='https:' && !url.username && !url.password,'Use an HTTPS image URL.');
  }
  if(previous && row.image!==previous.image && !Object.hasOwn(patch,'thumbnail')) patch.thumbnail=null;
  return patch;
}
async function lookup(ids) {
  const {data}=await client().from('products').select('id,name,price,inStock,stock,image,brand').eq('published',true).in('id',ids).throwOnError();
  return new Map(data.map(row=>[row.id,row]));
}
function routes() {
  const router=express.Router();
  const db=client();
  router.get(['/products','/products/category/:category'],async(req,res)=>{
    const category=req.params.category || req.query.category;
    let query=db.from('products').select('*').eq('published',true).order('updatedAt',{ascending:false}).order('id');
    if(category && category!=='all') query=query.eq('category',category);
    if(req.query.search) query=query.ilike('name','%'+req.query.search+'%');
    const {data}=await query.throwOnError();
    res.json({count:data.length,products:data});
  });
  router.get('/products/:id',async(req,res)=>{
    const {data}=await db.from('products').select('*').eq('published',true).eq('id',req.params.id).maybeSingle().throwOnError();
    check(data,'Unknown product.',404);
    res.json(data);
  });
  router.post('/product-images',...staff,express.raw({type:['image/jpeg','image/png','image/webp'],limit:'5mb'}),async(req,res)=>{
    const category=req.query.category || 'products';
    check(/^[a-z0-9_-]{1,64}$/i.test(category) && Buffer.isBuffer(req.body),'Choose a JPEG, PNG or WebP up to 5 MB.');
    try {res.json(await upload(req.body,category));}
    catch {res.status(422).json({message:'Could not process or store the image. Check the file and try again.'});}
  });
  async function save(req,res) {
    const id=req.params.id || req.body.id;
    check(typeof id==='string' && /^[a-z0-9_-]{1,150}$/i.test(id),'Invalid product ID.');
    let before;
    if(req.params.id){
      before=(await db.from('products').select('*').eq('id',id).eq('published',true).maybeSingle().throwOnError()).data;
      check(before,'Product no longer available.',404);
      check(!req.body.version || req.body.version===before.updatedAt,'Product changed. Refresh before saving.',409);
    }
    const patch=validate(req.body,before);
    if(patch.category && patch.category!==before?.category) {
      await db.from('categories').upsert({slug:patch.category,name:patch.category.replaceAll('_',' ')},{ignoreDuplicates:true}).throwOnError();
    }
    if(patch.brand && patch.brand!==before?.brand) await db.from('brands').upsert({name:patch.brand},{ignoreDuplicates:true}).throwOnError();
    const query=before
      ? db.from('products').update({...patch,updatedAt:new Date().toISOString()}).eq('id',id).eq('published',true).eq('updatedAt',before.updatedAt)
      : db.from('products').insert({...patch,id,published:true});
    const {data}=await query.select().maybeSingle().throwOnError();
    check(data,'Product changed. Refresh before saving.',409);
    res.status(before?200:201).json({success:true,product:data});
  }
  router.post('/products',...staff,save);
  router.put('/products/:id',...staff,save);
  router.delete('/products/:id',...staff,async(req,res)=>{
    const {data}=await db.from('products').update({published:false,updatedAt:new Date().toISOString()}).eq('id',req.params.id).eq('published',true).select('id').maybeSingle().throwOnError();
    check(data,'Product not found.',404);
    res.json({success:true,message:'Product archived'});
  });
  router.use((err,req,res,next)=>{
    if(err.safeStatus) return res.status(err.safeStatus).json({message:err.message});
    if(err.code==='23505') return res.status(409).json({message:'This product ID already exists. Choose another ID.'});
    if(err.status===413) return res.status(413).json({message:'Choose a file up to 5 MB.'});
    console.error('Catalogue operation failed',err.code || err.name);
    res.status(502).json({message:'Catalogue request failed. Check the server and retry.'});
  });
  return router;
}
module.exports={routes,lookup};

