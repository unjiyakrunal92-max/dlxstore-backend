// Local development only. Avoid passing server credentials to the Vite process.
const path=require('node:path');
const {parse}=require('dotenv');
const fs=require('node:fs');
const cfg=parse(fs.readFileSync(path.join(process.env.LOCALAPPDATA,'dlx-mumbai.env')));
if(cfg.SUPABASE_URL!=='https://zqajwxlkwswjqmsspdvi.supabase.co'||!cfg.SUPABASE_SECRET_KEY?.startsWith('sb_secret_')) throw Error('Check local Mumbai configuration');
Object.assign(process.env,{
  SUPABASE_URL:cfg.SUPABASE_URL,SUPABASE_SECRET_KEY:cfg.SUPABASE_SECRET_KEY,
  CATALOGUE_DRIVER:'supabase',DB_DRIVER:'mongo',PORT:'8000',HOST:'127.0.0.1',
  CLIENT_URL:'http://localhost:5174,http://127.0.0.1:5174,http://localhost:5173,http://127.0.0.1:5173'
});
require('./app');
