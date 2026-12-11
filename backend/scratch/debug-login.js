const { start, stop, wipe } = require('../tests/helpers');
const request = require('supertest');
const bcrypt = require('bcryptjs');

async function run() {
  const app = await start();
  if (!app) {
    console.error('App could not start');
    return;
  }
  const M = require('../src/models');
  await wipe();
  
  const Group = M.Group;
  const User = M.User;
  
  const GROUPS = [
    { key:'g1', name:'Administrators', system:true, perms:{} },
    { key:'g2', name:'Buyers agents', perms:{ dashboard:'view', myday:'edit', inbox:'edit',
        contacts:'edit', duplicates:'edit', pipeline:'edit', reports:'view', builder:'view' } },
    { key:'g4', name:'Compliance', perms:{ dashboard:'view', contacts:'view', privacy:'edit', audit:'view' } }
  ];
  for (const g of GROUPS) await Group.create(g);
  
  const passwordHash = await bcrypt.hash('CorrectHorse2026!', 10);
  const admin = await User.create({
    name:'Admin',
    email:'admin@suburbexperts.com.au',
    passwordHash,
    groups:['g1']
  });
  
  console.log('Created Admin:', admin);
  
  const a = await request(app)
    .post('/api/auth/login')
    .send({ email:'admin@suburbexperts.com.au', password:'CorrectHorse2026!' });
    
  console.log('Login Response Status:', a.status);
  console.log('Login Response Body:', a.body);
  
  await stop();
}

run().catch(console.error);
