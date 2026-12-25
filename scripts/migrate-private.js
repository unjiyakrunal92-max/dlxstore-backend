// Invoke locally after pausing writes on the old service and taking a fresh backup.
// Defaults to transaction rollback. Only --commit enables the one-time import.
const {readBackup}=require('./backup');
const {importPrivate}=require('./migrate');
const assert=require('node:assert/strict');
async function migrate(){
  const url=new URL(process.env.DATABASE_URL);
  assert.equal(url.hostname,'aws-1-ap-south-1.pooler.supabase.com');
  assert.equal(url.username,'dlx_api.zqajwxlkwswjqmsspdvi');
  const snapshot=readBackup(process.argv[2]);
  const groups=require('../../dlxstore/src/data/categories.json');
  const catalogue=require('../../dlxstore/src/data/products.json');
  const products=[...groups.flatMap(g=>catalogue[g.id]),...snapshot.products];
  const db=require('../postgres/db')();
  const trial=new Error('trial');
  try {
    await db.transaction(async tx=>{
      await tx.query("set local lock_timeout='5s'");
      const {rows}=await tx.query('select * from public.products where published order by id for share');
      assert.equal(rows.length,products.length);
      assert.equal(new Set(products.map(p=>p.id)).size,rows.length);
      for (const p of products){
        const row=rows.find(r=>r.id===p.id);
        assert.ok(row);
        for(const key of ['name','inStock','image','image2','image3','image4','image5'])assert.equal(row[key]??null,p[key]??null);
        assert.equal(Number(row.price||0),Number(p.price||0));
      }
      console.log('Verified product IDs, prices, availability and images',rows.length);
      const counts=await importPrivate(tx,snapshot);
      for(const u of snapshot.users){
        const check=await tx.query('select 1 from shop.profiles p join shop.credentials c on p.id=c.user_id where p.id=$1 and p.email=$2 and c.password_hash=$3',[String(u._id),u.email,u.password]);
        assert.equal(check.rows.length,1);
      }
      console.log(counts);
      if(process.argv[3]!=='--commit')throw trial;
    });
    console.log('Committed private records');
  }catch(err){if(err!==trial)throw err; console.log('Trial rolled back');}
  finally{await db.close();}
}
migrate().catch(e=>{console.error('Import stopped',e.code||e.name);process.exitCode=1});
