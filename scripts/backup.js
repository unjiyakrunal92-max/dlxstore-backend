// Run with Node on Windows. Only your Windows account can open this snapshot.
// No customer details or credentials are printed or placed in a Git folder.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { MongoClient, BSON } = require('mongoose').mongo;
require('dotenv').config({ quiet: true });

function protect(bytes, operation) {
  // Windows Data Protection keeps the encryption key outside the project.
  const command = `
    $ErrorActionPreference = 'Stop'
    Add-Type -AssemblyName System.Security
    $data = [Convert]::FromBase64String([Console]::In.ReadToEnd())
    $result = [Security.Cryptography.ProtectedData]::${operation}($data,$null,'CurrentUser')
    [Console]::Write([Convert]::ToBase64String($result))
  `;
  const result = spawnSync('powershell.exe', ['-NoProfile','-NonInteractive','-Command',command], {
    windowsHide: true, input: bytes.toString('base64'), maxBuffer: 128 * 1024 * 1024
  });
  if (result.status !== 0) throw new Error('Windows protection unavailable');
  return Buffer.from(result.stdout.toString(), 'base64');
}

const directory = path.join(process.env.LOCALAPPDATA || '', 'DhanlaxmiBackups');

function readBackup(name) {
  if (!/^shop-\d+\.dpapi$/.test(name)) throw new Error('Invalid snapshot filename');
  const bytes = fs.readFileSync(path.join(directory, name));
  return BSON.deserialize(protect(bytes, 'Unprotect'));
}

async function backup() {
  const client = new MongoClient(process.env.MONGO_URI, {serverSelectionTimeoutMS:15000});
  try {
    await client.connect();
    const db = client.db();
    const snapshot = {};
    const collections = await db.listCollections({type:'collection'}).toArray();
    // Read a consistent point in time, even if a cart changes during export.
    const session = client.startSession({snapshot:true});
    for (const {name} of collections) {
      if (name.startsWith('system.')) continue;
      snapshot[name] = await db.collection(name).find({}, {session}).toArray();
    }
    await session.endSession();
    const name = 'shop-' + Date.now() + '.dpapi';
    fs.mkdirSync(directory, {recursive:true});
    const bytes = BSON.serialize(snapshot);
    fs.writeFileSync(path.join(directory, name), protect(bytes, 'Protect'), {flag:'wx'});
    if (!bytes.equals(BSON.serialize(readBackup(name)))) throw new Error('Backup verification failed');
    console.log('Verified', name);
    for (const [key, rows] of Object.entries(snapshot)) console.log(key, rows.length);
  } finally {
    await client.close();
  }
}

module.exports = { readBackup };
if (require.main === module) backup().catch(error => {
  console.error('Backup failed', error.name, error.code);
  process.exitCode = 1;
});
