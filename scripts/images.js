// Local preparation only. Upload is a separate, explicit staging step.
const sharp = require('sharp');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const folder = path.join(process.env.LOCALAPPDATA || require('node:os').homedir(), 'DhanlaxmiBackups','images');
const allowed = new Set(['cdn.jiostore.online','www.vguard.in','jamesandco.in','havells.com','www.jiomart.com',
  'm.media-amazon.com','rukminim2.flixcart.com','cdn.dotpe.in','cdn.moglix.com','img5.gadgetsnow.com','i.ibb.co','www.lg.com']);

async function variants(bytes, category) {
  if (!/^[a-z0-9_-]{1,64}$/i.test(category)) throw Error('Invalid folder');
  const photo = sharp(bytes,{limitInputPixels:40000000});
  const info = await photo.metadata();
  if (!['jpeg','webp','png','avif','heif'].includes(info.format)) throw Error('Unsupported image');
  const digest = createHash('sha256').update(bytes).digest('hex');
  const results = [];
  for (const width of [360,1200]) {
    const data = await photo.clone().rotate().resize(width,width,{fit:'inside',withoutEnlargement:true})
      .webp({quality:84}).toBuffer();
    results.push({name:category+'/'+digest+'-'+width+'.webp',data});
  }
  return results;
}

async function prepare(snapshot) {
  const all = [...Object.values(require('../../dlxstore/src/data/products.json')).flat(),...require('./backup').readBackup(snapshot).products];
  const sources = new Map();
  for (const item of all) {
    for (const key of ['image','image2','image3','image4','image5']) {
      if (item.id && item[key]) sources.set(item[key].trim(),item.category);
    }
  }
  fs.mkdirSync(folder,{recursive:true});
  const file = path.join(folder,snapshot+'.json');
  const previous = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : {};
  const pending = [...sources];
  const files = new Map();
  const manifest = {};
  let original = 0;
  async function worker() {
    while (pending.length) {
      const [source,category] = pending.pop();
      try {
        const cached = previous[source];
        if (cached && cached.every(name => fs.existsSync(path.join(folder,name)))) {
          manifest[source] = cached;
          for (const name of cached) files.set(name,fs.statSync(path.join(folder,name)).size);
          continue;
        }
        const url = new URL(source);
        if (!allowed.has(url.hostname) || url.protocol !== 'https:' || url.port) throw Error();
        const response = await fetch(url,{redirect:'error',signal:AbortSignal.timeout(15000)});
        if (!response.ok) throw Error();
        const bytes = Buffer.from(await response.arrayBuffer());
        original += bytes.length;
        const images = await variants(bytes,category);
        for (const {name,data} of images) {
          fs.mkdirSync(path.dirname(path.join(folder,name)),{recursive:true});
          fs.writeFileSync(path.join(folder,name),data);
          files.set(name,data.length);
        }
        manifest[source] = images.map(item => item.name);
      } catch {
        manifest[source] = null;
      }
    }
  }
  await Promise.all(Array.from({length:5},worker));
  fs.writeFileSync(path.join(folder,snapshot+'.json'),JSON.stringify(manifest,null,2));
  console.log({sources:sources.size,failed:Object.values(manifest).filter(v=>!v).length,original,
    files:files.size,optimized:[...files.values()].reduce((a,b)=>a+b,0)});
}

module.exports = { variants,folder };
if (require.main === module) prepare(process.argv[2]).catch(error=>{console.error(error.name);process.exitCode=1});
