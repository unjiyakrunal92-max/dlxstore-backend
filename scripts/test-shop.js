// Synthetic data only. Express listens on loopback and PostgreSQL lives in memory.
const {PGlite}=require('@electric-sql/pglite');
const express=require('express');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {schema}=require('./migrate');
const router=require('../postgres/routes');
process.env.JWT_SECRET=randomUUID();
process.env.ADMIN_USERNAME='staff@example.test';
process.env.ADMIN_PASSWORD=randomUUID();

async function run() {
  const db=new PGlite();
  await schema(db);
  await db.exec('set role shop_server');
  const app=express();
  app.use(express.json());
  app.use('/api',router(db));
  const server=app.listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  async function call(method,path,body,token,status=200) {
    const result=await fetch('http://127.0.0.1:'+server.address().port+'/api'+path,{
      method,headers:{'Content-Type':'application/json',Authorization:token?'Bearer '+token:''},body:JSON.stringify(body)
    });
    assert.equal(result.status,status,method+' '+path+' '+result.status);
    return result.json();
  }
  try {
    const email='customer@example.test';
    const password=randomUUID();
    const admin=(await call('POST','/auth/login',{email:process.env.ADMIN_USERNAME,password:process.env.ADMIN_PASSWORD})).token;
    const a=(await call('POST','/auth/register',{email,password,fullName:'Customer'},null,201)).token;
    const b=(await call('POST','/auth/register',{email:'other@example.test',password,fullName:'Other'},null,201)).token;
    await call('POST','/auth/login',{email,password});
    await call('GET','/admin/stats',undefined,a,403);
    await call('GET','/orders/my',undefined,null,401);
    await call('POST','/products',{},a,403);
    await call('POST','/product-images',{},a,403);
    const product={id:'test-fan',name:'Test Fan',category:'fan',brand:'Example',price:500,inStock:true,stock:2,image:'https://example.test/demo.webp'};
    await call('POST','/products',product,admin,201);
    await call('PUT','/products/test-fan',{price:499.25},admin);
    await call('GET','/products/test-fan');
    await call('POST','/wishlist',{productId:product.id},a);
    assert.equal((await call('GET','/wishlist',undefined,b)).products.length,0);
    await call('POST','/cart',{productId:product.id,quantity:3},a,409);
    const cart=await call('POST','/cart',{productId:product.id,quantity:2,price:1},a);
    assert.equal(cart.totalPrice,998.5);
    const shippingAddress={fullName:'Demo',mobile:'0000000000',city:'Ahmedabad',street:'Demo',state:'Gujarat',pincode:'000000'};
    const {order}=await call('POST','/orders',{shippingAddress,totalAmount:1},a,201);
    assert.equal(order.totalAmount,998.5);
    await call('GET','/orders/'+order._id,undefined,b,404);
    await call('PUT','/orders/'+order._id+'/cancel',{},b,404);
    assert.equal((await call('GET','/products/test-fan')).stock,0);
    await call('PUT','/orders/'+order._id+'/cancel',{},a);
    assert.equal((await call('GET','/products/test-fan')).stock,2);
    await call('POST','/contact',{name:'Demo',email,message:'test'},null,201);
    await call('GET','/admin/contacts',undefined,admin);
    await call('GET','/admin/stats',undefined,admin);
    await call('DELETE','/products/test-fan',undefined,admin);
    await db.exec('set role anon');
    assert.equal((await db.query('select * from products')).rows.length,0);
    console.log('PASS Express, auth, roles, catalogue, wishlist, stock, order ownership, totals, cancellation and enquiries');
  } finally {
    server.close();
    await db.close();
  }
}
run().catch(error=>{console.error(error.message);process.exitCode=1});
