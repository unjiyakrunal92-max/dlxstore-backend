// Run against an in-memory database by default. Only --staging uses MIGRATION_DATABASE_URL.
const fs = require('node:fs');
const path = require('node:path');
const { performance } = require('node:perf_hooks');
const { readBackup } = require('./backup');
const { Client } = require('pg');

const fields = ['id','name','brand','category','price','oldPrice','inStock','featured','trending',
  'rating','reviews','badge','description','description2','warranty','EMI','specs','sizes','colors',
  'image','image2','image3','image4','image5','createdAt','updatedAt'];

function productRow(product) {
  const row = Object.fromEntries(fields.map(key => [key, product[key] ?? null]));
  row.price = product.price > 0 ? product.price : null;
  row.featured = product.featured === true;
  row.trending = product.trending === true;
  row.published = true;
  return row;
}

async function schema(db) {
  // Stand-ins for Supabase database roles, only in the isolated rehearsal.
  await db.exec('create role anon; create role authenticated; create role service_role;');
  const dir = path.join(__dirname,'../supabase/migrations');
  for (const file of fs.readdirSync(dir).sort()) {
    if (file.startsWith('004')) continue; // Storage belongs to hosted Supabase
    await db.exec(fs.readFileSync(path.join(dir,file),'utf8'));
  }
}

async function load(db, snapshot, includeLogin = false) {
  const counts = {};
  // Column names come only from code below. Values always use parameters.
  async function insert(table, row) {
    const names = Object.keys(row).map(key => '"' + key + '"').join(',');
    // jsonb_populate_record converts arrays, dates and decimals to the table types.
    const result = await db.query(`insert into ${table} (${names})
      select ${names} from jsonb_populate_record(null::${table}, $1::jsonb)
      on conflict do nothing returning 1`, [JSON.stringify(row)]);
    counts[table] ||= {expected:0, inserted:0};
    counts[table].expected++;
    counts[table].inserted += result.rows.length;
  }
  const groups = require('../../dlxstore/src/data/categories.json');
  const bundled = require('../../dlxstore/src/data/products.json');
  const products = [...groups.flatMap(group => bundled[group.id]),...snapshot.products];
  if (new Set(products.map(p=>p.id)).size !== products.length) throw Error('Duplicate product ID');
  const names = new Map(groups.map(group=>[group.id,group.name]));
  for (const p of products) if (!names.has(p.category)) names.set(p.category,p.category);
  for (const [slug,name] of names) await insert('categories',{slug,name});
  for (const brand of new Set(products.map(p=>p.brand))) await insert('brands',{name:brand});
  for (const p of products) await insert('products',productRow(p));

  await insertPrivateRows(snapshot,includeLogin,insert);
  for (const [table,record] of Object.entries(counts)) {
    const {rows} = await db.query('select count(*) as n from '+table);
    if (Number(rows[0].n) !== record.expected) throw Error('Unexpected row count');
  }
  const {rows} = await db.query(`select count(*) as n from jsonb_populate_recordset(null::products,$1::jsonb) src
    join products dest on dest.id=src.id where dest.price is distinct from src.price
    or dest."inStock" is distinct from src."inStock" or dest.name<>src.name or dest.image<>src.image`,
    [JSON.stringify(products.map(productRow))]);
  if (Number(rows[0].n)) throw Error('Product mismatch');
  for (const order of snapshot.orders) {
    const result = await db.query('select 1 from shop.orders where id=$1 and total=$2 and user_id=$3',
      [String(order._id),order.totalAmount,String(order.user)]);
    if (!result.rows.length) throw Error('Order mismatch');
  }
  return counts;
}

async function insertPrivateRows(snapshot,includeLogin,insert) {
  for (const user of snapshot.users) {
    const { _id, password, email, role, isActive, ...details } = user;
    await insert('shop.profiles',{id:String(_id),email,role,active:isActive,details});
    if (includeLogin) {
      if (!/^\$2[aby]\$\d\d\$[./A-Za-z0-9]{53}$/.test(password)) throw Error('Unrecognized login format');
      await insert('shop.credentials',{user_id:String(_id),password_hash:password});
    }
  }
  for (const order of snapshot.orders) {
    const { _id, user, items, orderNumber, totalAmount, status, createdAt, ...details } = order;
    await insert('shop.orders',{id:String(_id),user_id:String(user),number:orderNumber,total:totalAmount,status,placed_at:createdAt,details});
    for (const [line,item] of items.entries()) {
      await insert('shop.order_items',{order_id:String(_id),line,product_id:item.productId,
        quantity:item.quantity,price:item.price,snapshot:item});
    }
  }
  for (const {user,items,...details} of snapshot.carts) {
    await insert('shop.carts',{user_id:String(user),details});
    for (const item of items) await insert('shop.cart_items',{user_id:String(user),product_id:item.productId,
      quantity:item.quantity,color:item.selectedColor || '',size:item.selectedSize || '',snapshot:item});
  }
  for (const {user,products: saved,...details} of snapshot.wishlists) {
    await insert('shop.wishlists',{user_id:String(user),details});
    for (const product_id of saved) await insert('shop.wishlist_items',{user_id:String(user),product_id});
  }
  for (const {_id,user,...details} of snapshot.contacts) {
    await insert('shop.enquiries',{id:String(_id),user_id:user ? String(user) : null,details});
  }
  for (const {_id,user,product,rating,...details} of snapshot.reviews) {
    await insert('shop.reviews',{id:String(_id),user_id:String(user),product_id:product,rating,details});
  }
}

// Caller supplies a single transaction. Never update or re-import catalogue rows.
async function importPrivate(db,snapshot) {
  const tables=['profiles','credentials','orders','order_items','carts','cart_items','wishlists','wishlist_items','enquiries','reviews'];
  const counts={};
  for(const t of tables) {
    const name='shop.'+t;
    await db.query('lock table '+name+' in share row exclusive mode');
    if((await db.query('select 1 from '+name+' limit 1')).rows.length) throw Error('Private destination is not empty');
    counts[name]=0;
  }
  const known=['users','orders','carts','wishlists','reviews','contacts','products'];
  if(Object.keys(snapshot).some(k=>!known.includes(k))) throw Error('Unexpected collection');
  await insertPrivateRows(snapshot,true,async(table,row)=>{
    if(!Object.hasOwn(counts,table)) throw Error('Unexpected table');
    const cols=Object.keys(row).map(k=>'"'+k+'"').join(',');
    const result=await db.query('insert into '+table+' ('+cols+') select '+cols+' from jsonb_populate_record(null::'+table+',$1::jsonb) returning 1',[JSON.stringify(row)]);
    if(result.rows.length!==1) throw Error('Insert failed');
    counts[table]++;
  });
  for(const [table,n] of Object.entries(counts)){
    if(Number((await db.query('select count(*) n from '+table)).rows[0].n)!==n) throw Error('Count mismatch');
  }
  for (const order of snapshot.orders) {
    const result = await db.query('select 1 from shop.orders where id=$1 and total=$2 and user_id=$3',
      [String(order._id),order.totalAmount,String(order.user)]);
    if (!result.rows.length) throw Error('Order mismatch');
  }

  return counts;
}

async function rehearse(db, snapshot) {
  await schema(db);
  // Small first batch, rolled back before the complete import.
  await db.exec("begin; insert into categories values ('fan','Fans'); insert into brands values ('Test'); insert into products(id,name,category,brand,image) values ('test','Fan','fan','Test','test.webp'); rollback;");
  const first = await db.transaction(tx=>load(tx,snapshot,true));
  console.log('Imported',first);
  const repeat = await db.transaction(tx=>load(tx,snapshot,true));
  if (Object.values(repeat).some(row=>row.inserted)) throw Error('Duplicate rows');
  for (const role of ['anon','authenticated']) {
    await db.exec('set role '+role);
    const {rows} = await db.query(`select count(*) as n from products`);
    console.log(role, rows[0].n, 'visible products');
    for (const sql of ['select * from shop.orders','select * from shop.credentials','update products set price=1 where false']) {
      let denied = false;
      try { await db.query(sql); } catch (error) { denied = error.code === '42501'; }
      if (!denied) throw Error('Permission check failed');
    }
    await db.exec('reset role');
  }
  const queries = ['select id,name,price,image from products where published order by id limit 12',
    'select id,name,price,image from products where published order by id limit 12',
    "select id,name,price,image from products where category='fan'",
    "select id,name,price,image from products where name ilike '%fan%'",
    "select * from products where id='fan1'"];
  for (const sql of queries) {
    const start = performance.now();
    const result = await db.query(sql);
    console.log('Local PG ms, rows, bytes', (performance.now()-start).toFixed(2),result.rows.length,Buffer.byteLength(JSON.stringify(result.rows)));
  }
}

async function main() {
  const snapshot = readBackup(process.argv[2]);
  if (!process.argv.includes('--staging')) {
    const { PGlite } = require('@electric-sql/pglite');
    const db = new PGlite();
    try { await rehearse(db,snapshot); } finally { await db.close(); }
    return;
  }
  const url = new URL(process.env.MIGRATION_DATABASE_URL);
  if (process.env.MIGRATION_TARGET !== 'staging' || url.search || url.protocol !== 'postgresql:') throw Error('Check staging settings');
  const db = new Client({connectionString:url.href, ssl:{rejectUnauthorized:true}});
  await db.connect();
  try {
    await db.query('begin');
    const result = await load(db,snapshot,process.argv.includes('--include-login'));
    await db.query('commit');
    console.log(result);
  } catch (error) {
    await db.query('rollback');
    throw error;
  } finally { await db.end(); }
}
module.exports = {schema,load,fields,importPrivate};
if (require.main === module) main().catch(error => {
  console.error('Migration stopped', error.name, error.code, error.table, error.column, error.constraint);
  process.exitCode=1;
});
