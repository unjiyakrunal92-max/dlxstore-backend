// One pool per Express process. A pool reuses connections instead of reconnecting per request.
const { Pool } = require('pg');

function connect() {
  const url = new URL(process.env.DATABASE_URL);
  if (url.protocol !== 'postgresql:' || url.search) throw Error('Use a PostgreSQL URL without query parameters');
  const pool = new Pool({connectionString:url.href, max:5, ssl:{rejectUnauthorized:true, ...(url.hostname.endsWith('.pooler.supabase.com') && {ca:require('node:fs').readFileSync(require('node:path').join(__dirname,'supabase-ca.crt'),'utf8')})}, connectionTimeoutMillis:10000});
  pool.on('error', () => console.error('A database connection closed.'));
  return {
    close: () => pool.end(),
    query: (sql, values) => pool.query(sql,values),
    async transaction(work) {
      // Every step of an order must use the same connection.
      const client = await pool.connect();
      try {
        await client.query('begin');
        const result = await work(client);
        await client.query('commit');
        return result;
      } catch (error) {
        await client.query('rollback');
        throw error;
      } finally {
        client.release();
      }
    },
  };
}
module.exports = connect;
