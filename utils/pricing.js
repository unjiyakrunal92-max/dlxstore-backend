const Product = require('../models/product');
// Server copy of the bundled catalogue while MongoDB remains the default.
// This allows the backend to deploy independently of the React repository.
const bundled = new Map(require('../config/catalogue.json').map(item => [item.id,item]));

async function lookup(ids) {
  if (process.env.CATALOGUE_DRIVER === 'supabase') return require('../routes/mumbai').lookup(ids);
  const current = new Map(bundled);
  const rows = await Product.find({ id: { $in: ids } }).lean();
  for (const item of rows) current.set(item.id,item);
  return current;
}

function validQuantity(value) {
  return Number.isSafeInteger(Number(value)) && Number(value)>=1 && Number(value)<=1000;
}

module.exports={lookup,validQuantity};
