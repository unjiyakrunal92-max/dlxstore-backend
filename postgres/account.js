module.exports = function account(api,db,{signed,staff,check,first,profile}) {
  async function saved(user) {
    const {rows}=await db.query(`select p.* from products p join shop.wishlist_items w on p.id=w.product_id
      where w.user_id=$1 and p.published`,[user]);
    return rows;
  }
  api.get('/wishlist',signed,async(req,res)=>res.json({success:true,products:await saved(req.user.id)}));
  api.get('/wishlist/check/:productId',signed,async(req,res)=>{
    const row=await first(db,'select 1 from shop.wishlist_items where user_id=$1 and product_id=$2',[req.user.id,req.params.productId]);
    res.json({success:true,isInWishlist:Boolean(row)});
  });
  api.post('/wishlist',signed,async(req,res)=>{
    const user=req.user.id;
    check(user!=='admin' && typeof req.body.productId==='string','Invalid wishlist request');
    await db.transaction(async tx=>{
      await tx.query('insert into shop.wishlists(user_id) values($1) on conflict do nothing',[user]);
      const row=await first(tx,'insert into shop.wishlist_items select $1,id from products where id=$2 and published returning product_id',
        [user,req.body.productId]);
      check(row,'Product unavailable',404);
    });
    res.json({success:true,products:await saved(user),message:'Product added to wishlist'});
  });
  api.delete('/wishlist/:productId',signed,async(req,res)=>{
    await db.query('delete from shop.wishlist_items where user_id=$1 and product_id=$2',[req.user.id,req.params.productId]);
    res.json({success:true,products:await saved(req.user.id)});
  });

  // Public reviews contain display names, never a customer's email or address.
  api.get('/reviews/:productId',async(req,res)=>{
    const {rows}=await db.query(`select r.id as "_id",r.rating,r.details->>'title' as title,
      r.details->>'comment' as comment,r.details->>'createdAt' as "createdAt",
      jsonb_build_object('_id',p.id,'fullName',p.details->>'fullName','avatar',p.details->>'avatar') as "user"
      from shop.reviews r join shop.profiles p on p.id=r.user_id where product_id=$1 order by "createdAt" desc`,[req.params.productId]);
    const distribution={1:0,2:0,3:0,4:0,5:0};
    let total=0;
    for (const row of rows) {
      distribution[row.rating]++;
      total+=row.rating;
    }
    res.json({success:true,reviews:rows,total:rows.length,distribution,avgRating:rows.length?Math.round(total*10/rows.length)/10:0});
  });
  api.post('/reviews/:productId',signed,async(req,res)=>{
    const {rating,comment,title=''}=req.body;
    check(req.user.id!=='admin' && [1,2,3,4,5].includes(Number(rating)) &&
      typeof comment==='string' && comment.trim() && comment.length<=1000,'Invalid review');
    const review=await first(db,`insert into shop.reviews(user_id,product_id,rating,details)
      values ($1,$2,$3,$4) on conflict(product_id,user_id) do update set rating=excluded.rating,
      details=excluded.details returning id as "_id",rating,details`,
      [req.user.id,req.params.productId,rating,JSON.stringify({comment,title,createdAt:new Date()})]);
    res.json({success:true,review});
  });
  api.delete('/reviews/:id',signed,async(req,res)=>{
    const row=await first(db,'delete from shop.reviews where id=$1 and (user_id=$2 or $3) returning id',
      [req.params.id,req.user.id,req.user.role==='admin']);
    check(row,'Review not found',404);
    res.json({success:true});
  });

  api.get('/admin/stats',staff,async(req,res)=>{
    const stats=await first(db,`select
      (select count(*)::int from shop.profiles) as "totalUsers",
      (select count(*)::int from products where published) as "totalProducts",
      (select count(*)::int from shop.enquiries where details->>'isRead'='false') as "unreadContacts",
      count(*)::int as "totalOrders",coalesce(sum(total) filter(where status='delivered'),0) as "totalRevenue"
      from shop.orders`);
    stats.totalRevenue=Number(stats.totalRevenue);
    stats.ordersByStatus={pending:0,processing:0,shipped:0,delivered:0,cancelled:0};
    const {rows}=await db.query('select status,count(*)::int as n from shop.orders group by status');
    for (const row of rows) stats.ordersByStatus[row.status]=row.n;
    const recent=await db.query(`select o.id as "_id",o.status,o.total as "totalAmount",o.number as "orderNumber",
      o.placed_at as "createdAt",jsonb_build_object('fullName',p.details->>'fullName','email',p.email) as "user"
      from shop.orders o join shop.profiles p on p.id=o.user_id order by placed_at desc limit 5`);
    res.json({success:true,stats,recentOrders:recent.rows});
  });

  api.get(['/admin/users','/admin/contacts'],staff,async(req,res)=>{
    const users=req.path==='/admin/users';
    const limit=Math.max(1,Math.min(100,parseInt(req.query.limit)||20));
    const page=Math.max(1,parseInt(req.query.page)||1);
    const filter=users ? req.query.search || '' : req.query.unread==='true';
    const source=users ?
      "shop.profiles where concat(email,' ',details->>'fullName') ilike '%' || $1 || '%'" :
      "shop.enquiries where not $1::boolean or details->>'isRead'='false'";
    const total=Number((await first(db,'select count(*) n from '+source,[filter])).n);
    const {rows}=await db.query("select * from "+source+" order by details->>'createdAt' desc limit $2 offset $3",[filter,limit,(page-1)*limit]);
    const result=users ? {users:rows.map(profile)} : {contacts:rows.map(row=>({...row.details,_id:row.id}))};
    res.json({success:true,total,page,pages:Math.ceil(total/limit),...result});
  });
  api.get('/admin/users/:id',staff,async(req,res)=>{
    const row=await first(db,'select * from shop.profiles where id=$1',[req.params.id]);
    check(row,'User not found',404);
    res.json({success:true,user:profile(row)});
  });
  api.put('/admin/users/:id/toggle',staff,async(req,res)=>{
    const row=await first(db,"update shop.profiles set active=not active where id=$1 and role='user' returning active",[req.params.id]);
    check(row,'User not found',404);
    res.json({success:true,isActive:row.active});
  });
  api.delete('/admin/users/:id',staff,async(req,res)=>{
    // Keep historical orders and their customer link intact.
    await db.query("update shop.profiles set active=false where id=$1 and role='user'",[req.params.id]);
    res.json({success:true,message:'Account deactivated'});
  });
  api.put('/admin/contacts/:id/read',staff,async(req,res)=>{
    const row=await first(db,`update shop.enquiries set details=details || '{"isRead":true}'::jsonb where id=$1 returning *`,[req.params.id]);
    check(row,'Message not found',404);
    res.json({success:true,contact:{...row.details,_id:row.id}});
  });
};
