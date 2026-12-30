const test = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const mongoose = require('mongoose');

async function connectTestDB() {
  if (process.env.TEST_MONGO_URI) {
    await mongoose.connect(process.env.TEST_MONGO_URI, { dbName: 'smartpay_test' });
    return { close: () => mongoose.disconnect() };
  }
  const { MongoMemoryServer } = require('mongodb-memory-server-core');
  const mongod = await MongoMemoryServer.create({ instance: { ip: '127.0.0.1' } });
  await mongoose.connect(mongod.getUri('smartpay_test'));
  return {
    close: async () => {
      await mongoose.disconnect();
      await mongod.stop();
    },
  };
}

test('SmartPay API integration tests', async (t) => {
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  process.env.NODE_ENV = 'test';
  const db = await connectTestDB();
  const app = require('../src/app');
  const User = require('../src/models/User');
  const Department = require('../src/models/Department');
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const base = `http://127.0.0.1:${server.address().port}/api`;
  t.after(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    await db.close();
  });

  const password = randomBytes(16).toString('hex');
  await User.create({ name: 'Admin Demo', email: 'admin@smartpay.test', password, role: 'admin' });

  async function api(path, token, body, expected = 200, method = body !== undefined ? 'POST' : 'GET') {
    const res = await fetch(base + path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    });
    assert.equal(res.status, expected, `${method} ${path} returned ${res.status}, expected ${expected}`);
    if (res.headers.get('content-type')?.includes('application/pdf')) {
      const buf = Buffer.from(await res.arrayBuffer());
      assert.equal(buf.toString('ascii', 0, 5), '%PDF-');
      return buf;
    }
    return res.json();
  }

  const login = async (email, pw = password) => (await api('/auth/login', null, { email, password: pw })).token;

  await t.test('auth blocks role self-promotion, creates linked employee, and protects profile', async () => {
    await api('/auth/profile', null, undefined, 401);
    const emp1 = await api('/auth/register', null, {
      name: 'Riya Demo', email: 'riya@smartpay.test', password, role: 'admin',
    }, 201);
    assert.equal(emp1.role, 'employee');
    assert.ok(emp1.employeeId);

    const profile = await api('/auth/profile', emp1.token);
    assert.equal(profile.email, 'riya@smartpay.test');
    assert.ok(profile.employee);

    // Updating profile name must NOT double-hash password
    await api('/auth/profile', emp1.token, { name: 'Riya Updated' }, 200, 'PUT');
    const relogin = await login('riya@smartpay.test');
    assert.ok(relogin);
  });

  await t.test('attendance, leave approval, sample payroll, PDF ownership, and real analytics', async () => {
    const admin = await login('admin@smartpay.test');
    const emp1 = await login('riya@smartpay.test');
    const emp2Res = await api('/auth/register', null, { name: 'Arjun Demo', email: 'arjun@smartpay.test', password }, 201);
    const emp2 = emp2Res.token;
    const dept = await Department.create({ name: 'Engineering' });

    const emp1Profile = await api('/auth/profile', emp1);
    // Employee cannot edit own salary or other employees
    await api(`/employees/${emp1Profile.employeeId}`, emp1, { salary: { basic: 999999 } }, 200, 'PUT');
    const afterSelf = await api(`/employees/${emp1Profile.employeeId}`, emp1);
    assert.equal(afterSelf.salary.basic, 0);
    await api(`/employees/${emp1Profile.employeeId}`, emp2, undefined, 403);

    // Admin sets dept & salary
    await api(`/employees/${emp1Profile.employeeId}`, admin, {
      department: dept._id, designation: 'Developer', salary: { basic: 40000, hra: 10000, transport: 2000, otherAllowances: 0 },
    }, 200, 'PUT');

    // Employee profile endpoint works (missing imports fixed)
    const emp1Full = await api(`/employees/${emp1Profile.employeeId}/profile`, admin);
    assert.equal(emp1Full.employee.department.name, 'Engineering');

    // Regex-special search is safe
    assert.equal((await api('/employees?search=' + encodeURIComponent('([.*+?'), admin)).length, 0);

    // Check-in / check-out
    await api('/attendance/check-in', emp1, {}, 201);
    await api('/attendance/check-out', emp1, {});
    const todayAtt = await api('/attendance/today', admin);
    assert.equal(todayAtt.summary.totalEmployees, 2);
    await api('/attendance/today', emp1, undefined, 403);

    // Leave request + admin approval
    const tomorrow = new Date(Date.now() + 86400000).toISOString();
    const leave = await api('/leaves', emp1, { leaveType: 'casual', startDate: tomorrow, endDate: tomorrow, reason: 'Family event' }, 201);
    await api(`/leaves/${leave._id}`, emp1, { status: 'approved' }, 403, 'PUT');
    const approved = await api(`/leaves/${leave._id}`, admin, { status: 'approved' }, 200, 'PUT');
    assert.equal(approved.status, 'approved');
    const balance = await api('/leaves/balance', emp1);
    assert.equal(balance.casual.used, 1);

    // Sample payroll generation
    const now = new Date();
    const gen = await api('/payroll/generate', admin, { month: now.getMonth(), year: now.getFullYear() }, 201);
    assert.equal(gen.payroll.length, 2);
    assert.match(gen.note, /Sample calculations/i);

    const emp1Payroll = (await api('/payroll', emp1));
    assert.equal(emp1Payroll.length, 1);
    await api('/payroll/summary', emp1, undefined, 403);
    const summary = await api(`/payroll/summary?month=${now.getMonth()}&year=${now.getFullYear()}`, admin);
    assert.equal(summary.summary.totalEmployees, 2);

    // Mark paid
    await api(`/payroll/${emp1Payroll[0]._id}/pay`, admin, {}, 200, 'PUT');

    // Payslip generate & PDF streaming ownership check
    const slip = await api(`/payslips/generate/${emp1Payroll[0]._id}`, admin, {}, 201);
    await api(`/payslips/download/${slip.payslip._id}`, emp2, undefined, 403);
    const pdf = await api(`/payslips/download/${slip.payslip._id}`, emp1);
    assert.ok(pdf.length > 500);

    // Analytics endpoint works with real MongoDB data
    const analytics = await api(`/analytics?month=${now.getMonth()}&year=${now.getFullYear()}`, admin);
    assert.equal(analytics.analytics.totalEmployees, 2);
    await api('/analytics', emp1, undefined, 403);
  });
});
