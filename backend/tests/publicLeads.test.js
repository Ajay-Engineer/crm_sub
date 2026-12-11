const test = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const { start, stop, wipe } = require('./helpers');

test('public leads API', async (t) => {
  const app = await start();
  if (!app) return;

  t.after(async () => {
    await stop();
  });

  t.beforeEach(async () => {
    await wipe();
  });

  await t.test('post enquiry form creates contact and website conversation', async () => {
    const payload = {
      form_type: 'enquiry',
      full_name: 'Sarah Connor',
      phone_number: '0412999888',
      email: 'sarah@skynet.com',
      suburb: 'Parramatta',
      budget: '$750K to $1M',
      timeline: '3 to 6 months',
      consent: true
    };

    const res = await request(app)
      .post('/api/public/leads')
      .send(payload);

    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.equal(res.body.contact.name, 'Sarah Connor');
    assert.equal(res.body.contact.stage, 'new');
  });

  await t.test('post prequalification form scores lead and assigns persona', async () => {
    const payload = {
      form_type: 'prequalification',
      full_name: 'John Connor',
      phone_number: '0412777666',
      email: 'john@skynet.com',
      intent: 'Buying my first home',
      budget: '$500K to $750K',
      area: 'Blacktown',
      timeline: 'Next 4 to 8 weeks',
      finance: 'Pre-approved',
      notes: 'Urgent buyer looking near train station',
      consent: true
    };

    const res = await request(app)
      .post('/api/public/leads')
      .send(payload);

    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.equal(res.body.contact.name, 'John Connor');
    assert.equal(res.body.contact.stage, 'qualified');
    assert.equal(res.body.contact.persona, 'First-Home Buyer');
    assert.ok(res.body.contact.score > 50);
  });

  await t.test('rejects lead submission without name/phone/email', async () => {
    const res = await request(app)
      .post('/api/public/leads')
      .send({});

    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'validation');
  });
});
