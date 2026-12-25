const express = require('express');
const { upload } = require('./storage');

module.exports = function products(api,db,{staff,check,first}) {
  async function list(req,res) {
    const {category,brand,search,featured,trending}=req.query;
    const {rows}=await db.query(`select * from products where published
      and ($1::text is null or category=$1)
      and ($2::text is null or brand ilike '%' || $2 || '%')
      and ($3::text is null or name ilike '%' || $3 || '%')
      and (not $4::boolean or featured) and (not $5::boolean or trending)
      order by "createdAt" desc nulls last,id`,
      [req.params.category || category || null,brand || null,search || null,featured==='true',trending==='true']);
    res.json({count:rows.length,products:rows});
  }
  api.get(['/products','/products/category/:category'],list);
  api.get('/products/:id',async(req,res)=>{
    const product=await first(db,'select * from products where id=$1 and published',[req.params.id]);
    check(product,'Product not found',404);
    res.json(product);
  });
  api.post('/product-images',staff,express.raw({type:['image/jpeg','image/png','image/webp'],limit:'5mb'}),async(req,res)=>{
    check(Buffer.isBuffer(req.body),'Choose a JPEG, PNG or WebP file');
    res.json(await upload(req.body,req.query.category || 'products'));
  });

  async function save(req,res) {
    const id=req.params.id || req.body.id;
    check(typeof id==='string' && /^[a-z0-9_-]{1,150}$/i.test(id),'Invalid product ID');
    const product=await db.transaction(async tx=>{
      const existing=req.params.id ? await first(tx,'select * from products where id=$1 for update',[id]) : null;
      check(!req.params.id || existing,'Product not found',404);
      if (existing && req.body.version) {
        check(new Date(req.body.version).getTime()===new Date(existing.updatedAt).getTime(),'Product changed. Refresh before editing.',409);
      }
      const p={...existing,...req.body,id};
      check([p.name,p.brand,p.category].every(x=>typeof x==='string' && x.trim()),'Name, brand and category required');
      check(/^[a-z0-9_-]{1,64}$/i.test(p.category),'Use a category slug');
      check(p.image && [p.image,p.image2,p.image3,p.image4,p.image5,p.thumbnail].every(src=>
        !src || (typeof src==='string' && /^https:\/\//i.test(src))),'Use HTTPS image URLs');
      if (existing && p.image!==existing.image && !req.body.thumbnail) p.thumbnail=null;
      if (p.price===0 || p.price==='0' || p.price==='') p.price=null;
      for (const money of [p.price,p.oldPrice]) {
        check(money==null || /^\d{1,12}(\.\d{1,2})?$/.test(String(money)),'Use a rupee amount with up to two decimals');
      }
      check(p.stock==null || (Number.isInteger(p.stock) && p.stock>=0),'Stock must be a whole number');
      if (p.stock===0) p.inStock=false;
      await tx.query('insert into categories values($1,$2) on conflict do nothing',[p.category,p.category.replaceAll('_',' ')]);
      await tx.query('insert into brands values($1) on conflict do nothing',[p.brand]);
      // Only the following known columns are writable. The values are bound parameters.
      const keys=['name','category','brand','price','oldPrice','stock','inStock','featured','trending','badge','rating','reviews',
        'description','description2','image','image2','image3','image4','image5','thumbnail','specs','sizes','colors','warranty','EMI'];
      const columns=keys.filter(key=>p[key]!==undefined).map(key=>'"'+key+'"').join(',');
      const sql=existing ?
        `update products set (${columns},"updatedAt")=(select ${columns},now() from jsonb_populate_record(null::products,$1::jsonb))
          where id=$2 returning *` :
        `insert into products(id,published,${columns}) select $2,true,${columns} from jsonb_populate_record(null::products,$1::jsonb) returning *`;
      return first(tx,sql,[JSON.stringify(p),id]);
    });
    res.status(req.params.id?200:201).json({success:true,product});
  }
  api.post('/products',staff,save);
  api.put('/products/:id',staff,save);
  api.delete('/products/:id',staff,async(req,res)=>{
    const row=await first(db,'update products set published=false where id=$1 returning id',[req.params.id]);
    check(row,'Product not found',404);
    res.json({success:true,message:'Product archived'});
  });
};
