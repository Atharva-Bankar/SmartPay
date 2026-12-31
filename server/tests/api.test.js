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
  const Attendance = require('../src/models/Attendance');
  const Payroll = require('../src/models/Payroll');
  await Promise.all([Attendance.init(), Payroll.init()]);
  const app = require('../src/app');
  const User = require('../src/models/User');
  const Employee = require('../src/models/Employee');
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
  const mgrUser = await User.create({ name: 'Manager Demo', email: 'manager@smartpay.test', password, role: 'manager' });
  await Employee.create({
    employeeId: 'EMP-MGR001',
    user: mgrUser._id,
    fullName: 'Manager Demo',
    email: 'manager@smartpay.test',
    designation: 'Engineering Manager',
    salary: { basic: 60000, hra: 15000, transport: 3000, otherAllowances: 0 },
  });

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

  await t.test('attendance, leave overlap/year-end, duplicate payroll, salary RBAC, PDF, and analytics', async () => {
    const admin = await login('admin@smartpay.test');
    const manager = await login('manager@smartpay.test');
    const emp1 = await login('riya@smartpay.test');
    const emp2Res = await api('/auth/register', null, { name: 'Arjun Demo', email: 'arjun@smartpay.test', password }, 201);
    const emp2 = emp2Res.token;
    const dept = await Department.create({ name: 'Engineering' });

    const emp1Profile = await api('/auth/profile', emp1);
    const mgrProfile = await api('/auth/profile', manager);
    // Employee cannot edit own salary or other employees
    await api(`/employees/${emp1Profile.employeeId}`, emp1, { salary: { basic: 999999 } }, 200, 'PUT');
    const afterSelf = await api(`/employees/${emp1Profile.employeeId}`, emp1);
    assert.equal(afterSelf.salary.basic, 0);
    await api(`/employees/${emp1Profile.employeeId}`, emp2, undefined, 403);

    // Admin sets dept & salary
    await api(`/employees/${emp1Profile.employeeId}`, admin, {
      department: dept._id, designation: 'Developer', salary: { basic: 40000, hra: 10000, transport: 2000, otherAllowances: 0 },
    }, 200, 'PUT');

    // Manager salary permissions: cannot read or set other employees' salary, can read own
    const mgrList = await api('/employees', manager);
    const emp1InMgrList = mgrList.find((e) => e._id === emp1Profile.employeeId);
    const mgrInMgrList = mgrList.find((e) => e._id === mgrProfile.employeeId);
    assert.equal(emp1InMgrList.salary, undefined);
    assert.equal(mgrInMgrList.salary.basic, 60000);
    const emp1ViewByMgr = await api(`/employees/${emp1Profile.employeeId}`, manager);
    assert.equal(emp1ViewByMgr.salary, undefined);
    const emp1ProfByMgr = await api(`/employees/${emp1Profile.employeeId}/profile`, manager);
    assert.equal(emp1ProfByMgr.employee.salary, undefined);
    assert.equal(emp1ProfByMgr.recentPayroll.length, 0);
    const createdByMgr = await api('/employees', manager, {
      fullName: 'No Salary Emp',
      email: 'nosalary@smartpay.test',
      salary: { basic: 90000 },
    }, 201);
    assert.equal(createdByMgr.salary, undefined);
    const createdByAdminView = await api(`/employees/${createdByMgr._id}`, admin);
    assert.equal(createdByAdminView.salary.basic, 0);

    // Employee profile endpoint works (missing imports fixed)
    const emp1Full = await api(`/employees/${emp1Profile.employeeId}/profile`, admin);
    assert.equal(emp1Full.employee.department.name, 'Engineering');

    // Regex-special search is safe
    assert.equal((await api('/employees?search=' + encodeURIComponent('([.*+?'), admin)).length, 0);

    // Concurrent check-in prevents duplicate attendance records
    const checkInAttempts = await Promise.all([1, 2].map(() => fetch(base + '/attendance/check-in', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${emp1}` },
      body: JSON.stringify({}),
    })));
    const checkInStatuses = checkInAttempts.map((r) => r.status).sort();
    assert.equal(checkInStatuses[0], 201);
    assert.ok([400, 409].includes(checkInStatuses[1]), `Expected 400 or 409, got ${checkInStatuses[1]}`);
    // Verify exactly 1 attendance doc exists for emp1 today
    const attCount = await Attendance.countDocuments({ employee: emp1Profile.employeeId });
    assert.equal(attCount, 1);

    await api('/attendance/check-out', emp1, {});
    const todayAtt = await api('/attendance/today', admin);
    assert.equal(todayAtt.summary.totalEmployees, 4);
    await api('/attendance/today', emp1, undefined, 403);

    // Leave request, overlap rejection, and year-end boundary calculation
    const curYear = new Date().getFullYear();
    const futureYear = curYear + 1;
    const dec30 = `${futureYear}-12-30`;
    const jan2 = `${futureYear + 1}-01-02`;
    const leave = await api('/leaves', emp1, { leaveType: 'casual', startDate: dec30, endDate: jan2, reason: 'Year-end trip' }, 201);
    // Overlapping request blocked
    await api('/leaves', emp1, { leaveType: 'casual', startDate: `${futureYear}-12-31`, endDate: `${futureYear + 1}-01-01`, reason: 'Overlap' }, 409);
    await api(`/leaves/${leave._id}`, emp1, { status: 'approved' }, 403, 'PUT');
    const approved = await api(`/leaves/${leave._id}`, admin, { status: 'approved' }, 200, 'PUT');
    assert.equal(approved.status, 'approved');
    const balYear1 = await api(`/leaves/balance?year=${futureYear}`, emp1);
    const balYear2 = await api(`/leaves/balance?year=${futureYear + 1}`, emp1);
    assert.equal(balYear1.casual.used, 2);
    assert.equal(balYear2.casual.used, 2);

    // Concurrent sample payroll generation creates exactly 1 record per employee
    const now = new Date();
    const genResponses = await Promise.all([1, 2].map(() => fetch(base + '/payroll/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admin}` },
      body: JSON.stringify({ month: now.getMonth(), year: now.getFullYear() }),
    })));
    assert.deepEqual(genResponses.map((r) => r.status), [201, 201]);
    const payrollCount = await Payroll.countDocuments({ month: now.getMonth(), year: now.getFullYear() });
    assert.equal(payrollCount, 4);

    // Payroll & payslip permissions: manager sees only own records, summary is admin-only
    const emp1Payroll = await api('/payroll', emp1);
    assert.equal(emp1Payroll.length, 1);
    const mgrPayroll = await api('/payroll', manager);
    assert.equal(mgrPayroll.length, 1);
    assert.equal(String(mgrPayroll[0].employee._id), mgrProfile.employeeId);
    await api('/payroll/summary', emp1, undefined, 403);
    await api('/payroll/summary', manager, undefined, 403);
    const summary = await api(`/payroll/summary?month=${now.getMonth()}&year=${now.getFullYear()}`, admin);
    assert.equal(summary.summary.totalEmployees, 4);
    assert.match(summary.disclaimer, /Sample calculations/i);

    // Mark paid
    await api(`/payroll/${emp1Payroll[0]._id}/pay`, admin, {}, 200, 'PUT');

    // Payslip generate & PDF streaming ownership check (including blocking manager on emp1's payslip)
    const slip = await api(`/payslips/generate/${emp1Payroll[0]._id}`, admin, {}, 201);
    await api(`/payslips/download/${slip.payslip._id}`, emp2, undefined, 403);
    await api(`/payslips/download/${slip.payslip._id}`, manager, undefined, 403);
    const pdf = await api(`/payslips/download/${slip.payslip._id}`, emp1);
    assert.ok(pdf.length > 500);

    // Analytics: admin sees full metrics, manager sees attendance only (payroll restricted)
    const analytics = await api(`/analytics?month=${now.getMonth()}&year=${now.getFullYear()}`, admin);
    assert.equal(analytics.analytics.totalEmployees, 4);
    assert.ok(analytics.analytics.payroll);
    const mgrAnalytics = await api(`/analytics?month=${now.getMonth()}&year=${now.getFullYear()}`, manager);
    assert.equal(mgrAnalytics.analytics.payroll, null);
    assert.equal(mgrAnalytics.payrollRestricted, true);
    await api('/analytics', emp1, undefined, 403);
  });
});
