const {randomUUID} = require('node:crypto');

module.exports = function orders(api,db,{signed,staff,check,first}) {
  async function cart(tx,user) {
    // Re-read prices from products even when the browser saved an older price.
    const {rows} = await tx.query(`select c.snapshot || jsonb_build_object(
      'price',p.price,'name',p.name,'brand',p.brand,'image',p.image,'quantity',c.quantity) as item,
      sum(p.price*c.quantity) over () as total, sum(c.quantity) over () as count
      from shop.cart_items c join products p on p.id=c.product_id
      where c.user_id=$1 order by c.product_id`,[user]);
    return {success:true,items:rows.map(r=>r.item),totalPrice:Number(rows[0]?.total || 0),itemCount:Number(rows[0]?.count || 0)};
  }

  api.get('/cart',signed,async(req,res)=>res.json(await cart(db,req.user.id)));
  // Lock the customer's cart first so checkout and quantity edits cannot interleave.
  async function lock(tx,user) {
    check(user!=='admin','Please sign in as a customer',403);
    await tx.query('insert into shop.carts(user_id) values($1) on conflict do nothing',[user]);
    await tx.query('select user_id from shop.carts where user_id=$1 for update',[user]);
  }

  async function edit(req,res) {
    const user = req.user.id;
    const id = req.params.productId || req.body?.productId;
    const result = await db.transaction(async tx=>{
      await lock(tx,user);
      if (req.method==='DELETE') {
        await tx.query('delete from shop.cart_items where user_id=$1 and ($2::text is null or product_id=$2)',
          [user,req.params.productId || null]);
      } else {
        const {quantity=1,selectedColor='',selectedSize=''}=req.body;
        const qty=Number(quantity);
        check(typeof id==='string' && Number.isSafeInteger(qty) && qty>=1 && qty<=1000,'Invalid product or quantity');
        const product = await first(tx,'select * from products where id=$1 and published for share',[id]);
        check(product?.inStock && Number(product.price)>0,'Product unavailable. Contact the store.',409);
        if (req.method==='POST') {
          for(const [value,options] of [[selectedColor,product.colors],[selectedSize,product.sizes]]) {
            check(!value || (typeof value==='string' && options?.includes(value)),'Invalid variant');
          }
          const snapshot = {productId:id,selectedColor,selectedSize};
          await tx.query(`insert into shop.cart_items(user_id,product_id,color,size,quantity,snapshot)
            values ($1,$2,$3,$4,$5,$6) on conflict(user_id,product_id,color,size)
            do update set quantity=shop.cart_items.quantity+excluded.quantity`,
            [user,id,selectedColor || '',selectedSize || '',qty,JSON.stringify(snapshot)]);
        } else {
          const updated=await first(tx,`update shop.cart_items set quantity=$1 where user_id=$2 and product_id=$3
            and (color,size)=(select color,size from shop.cart_items where user_id=$2 and product_id=$3 order by color,size limit 1)
            returning product_id`,[qty,user,id]);
          check(updated,'Item not found',404);
        }
        const {n}=await first(tx,'select sum(quantity) as n from shop.cart_items where user_id=$1 and product_id=$2',[user,id]);
        check(Number(n)<=Math.min(1000,product.stock ?? 1000),'Requested quantity unavailable',409);
      }
      return cart(tx,user);
    });
    res.json(result);
  }
  api.post('/cart',signed,edit);
  api.put('/cart/:productId',signed,edit);
  api.delete(['/cart','/cart/:productId'],signed,edit);

  api.post('/orders',signed,async(req,res)=>{
    const user=req.user.id;
    const {shippingAddress,notes='',paymentMethod='COD'}=req.body;
    check(paymentMethod==='COD','Only cash on delivery is available');
    check(['fullName','mobile','street','city','state','pincode'].every(key=>
      typeof shippingAddress?.[key]==='string' && shippingAddress[key].trim() && shippingAddress[key].length<=300),
      'Complete shipping address is required');
    const id=randomUUID();
    // All writes commit together or all roll back, including stock changes.
    await db.transaction(async tx=>{
      await lock(tx,user);
      const {rows}=await tx.query(`select p.*,c.quantity,c.color,c.size from shop.cart_items c
        join products p on p.id=c.product_id where c.user_id=$1 order by p.id for update of p`,[user]);
      check(rows.length,'Your cart is empty');
      for (const p of rows) {
        check(p.published && p.inStock && Number(p.price)>0,'A product is unavailable',409);
        check((!p.color || p.colors?.includes(p.color)) && (!p.size || p.sizes?.includes(p.size)),'Variant unavailable',409);
        if (p.stock!==null) {
          const changed=await first(tx,`update products set stock=stock-$2,"inStock"=(stock>$2)
            where id=$1 and stock>=$2 returning id`,[p.id,p.quantity]);
          check(changed,'Stock changed. Check your cart.',409);
        }
      }
      const shippingCharge=/^(ahmedabad|ahemdabad|ahemdabda|amdavad|amdabad)$/i.test(shippingAddress.city.trim()) ? 0 : 80;
      const details={stockDebits:rows.filter(p=>p.stock!==null).map(p=>[p.id,p.quantity]),shippingAddress,notes,paymentMethod,paymentStatus:'pending',shippingCharge,discount:0,
        statusHistory:[{status:'pending',updatedAt:new Date()}]};
      // NUMERIC arithmetic happens inside PostgreSQL. Ignore any client total.
      await tx.query(`insert into shop.orders(id,user_id,number,total,status,details)
        select $1,$2,$3,sum(p.price*c.quantity)+$4::numeric,'pending',
          $5::jsonb || jsonb_build_object('itemsTotal',sum(p.price*c.quantity))
        from shop.cart_items c join products p on p.id=c.product_id where c.user_id=$2`,
        [id,user,'DLX-'+id.toUpperCase(),shippingCharge,JSON.stringify(details)]);
      await tx.query(`insert into shop.order_items(order_id,line,product_id,quantity,price,snapshot)
        select $1,row_number() over(order by p.id,c.color,c.size),p.id,c.quantity,p.price,
          c.snapshot || jsonb_build_object('name',p.name,'image',p.image,'brand',p.brand,'quantity',c.quantity,'price',p.price)
        from shop.cart_items c join products p on p.id=c.product_id where c.user_id=$2`,[id,user]);
      await tx.query('delete from shop.cart_items where user_id=$1',[user]);
    });
    res.status(201).json({success:true,order:await lookup(id,user)});
  });

  const selectOrders = `select o.details || jsonb_build_object('_id',o.id,'orderNumber',o.number,
    'user',jsonb_build_object('_id',u.id,'fullName',u.details->>'fullName','email',u.email,'mobile',u.details->>'mobile'),
    'totalAmount',o.total,'createdAt',o.placed_at,'status',o.status,
    'items',(select jsonb_agg(snapshot order by line) from shop.order_items where order_id=o.id)) as data
    from shop.orders o join shop.profiles u on u.id=o.user_id`;
  async function lookup(id,user) {
    const row=await first(db,selectOrders+' where o.id=$1 and ($2::text is null or o.user_id=$2)',[id,user]);
    check(row,'Order not found',404);
    return row.data;
  }
  async function list(req,res) {
    const page=Math.max(1,parseInt(req.query.page)||1);
    const limit=Math.min(100,Math.max(1,parseInt(req.query.limit)||20));
    const user=req.path==='/orders/my'?req.user.id:null;
    const filters=' where ($1::text is null or o.user_id=$1) and ($2::text is null or o.status=$2)';
    const values=[user,req.query.status || null];
    const {rows}=await db.query(selectOrders+filters+' order by o.placed_at desc limit $3 offset $4',[...values,limit,(page-1)*limit]);
    const total=Number((await first(db,'select count(*) n from shop.orders o'+filters,values)).n);
    res.json({success:true,orders:rows.map(r=>r.data),total,page,pages:Math.ceil(total/limit)});
  }
  api.get('/orders/my',signed,list);
  api.get('/orders',staff,list);
  api.get('/orders/:id',signed,async(req,res)=>{
    const user=req.user.role==='admin'?null:req.user.id;
    res.json({success:true,order:await lookup(req.params.id,user)});
  });
  async function change(req,res) {
    const owner=req.path.endsWith('/cancel') ? req.user.id : null;
    const status=owner?'cancelled':req.body.status;
    check(['processing','pending','shipped','delivered','cancelled'].includes(status),'Invalid order status');
    const id=req.params.id;
    await db.transaction(async tx=>{
      const order=await first(tx,'select * from shop.orders where id=$1 and ($2::text is null or user_id=$2) for update',[id,owner]);
      check(order,'Order not found',404);
      if (order.status===status) return;
      check(order.status!=='cancelled' && (!owner || ['pending','processing'].includes(order.status)),'Status change unavailable',409);
      const data=order.details;
      const now=new Date();
      data.statusHistory ||= [];
      data.statusHistory.push({status,updatedAt:now,note:req.body?.reason || req.body?.note || ''});
      data.updatedAt=now;
      if (status==='delivered') {
        data.deliveredAt=now;
        data.paymentStatus='paid';
        data.paidAt ??= now;
      }
      if (status==='cancelled') {
        data.cancelledAt=now;
        if (data.stockDebits) {
          for (const [product,qty] of data.stockDebits) {
            await tx.query('update products set stock=stock+$2,"inStock"=true where id=$1 and stock is not null',[product,qty]);
          }
        }
      }
      await tx.query('update shop.orders set status=$1,details=$2 where id=$3',[status,JSON.stringify(data),id]);
    });
    res.json({success:true,order:await lookup(id,owner)});
  }
  api.put('/orders/:id/cancel',signed,change);
  api.put('/orders/:id/status',staff,change);
};
