const { createClient } = require('@supabase/supabase-js');
const { variants } = require('../scripts/images');

async function store(images) {
  // Never send this secret or the storage client to React.
  const client=createClient(process.env.SUPABASE_URL,process.env.SUPABASE_SECRET_KEY,{
    auth:{persistSession:false,autoRefreshToken:false}
  });
  const bucket=client.storage.from('product-images');
  const urls=[];
  for (const {name,data} of images) {
    const {error}=await bucket.upload(name,data,{upsert:false,cacheControl:'31536000',contentType:'image/webp'});
    if (error && error.error!=='Duplicate' && error.code!=='Duplicate') {
      const existing=await bucket.exists(name);
      if (!existing.data) throw error;
    }
    urls.push(bucket.getPublicUrl(name).data.publicUrl);
  }
  return {thumbnail:urls[0], image:urls[1]};
}

async function upload(bytes,category) {
  return store(await variants(bytes,category));
}
module.exports={upload,store};
