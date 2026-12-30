// Safe disposable in-memory demo launcher for SmartPay.
// Never loads .env or touches any live MongoDB database.
const { randomBytes } = require('node:crypto');
const mongoose = require('mongoose');

async function start(password, port = 5007) {
  if (!password || password.length < 12) throw new Error('Set DEMO_PASSWORD (at least 12 characters)');
  const { MongoMemoryServer } = require('mongodb-memory-server-core');
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  process.env.SERVE_UI = 'true';
  process.env.NODE_ENV = 'production';
  const mongod = await MongoMemoryServer.create({ instance: { ip: '127.0.0.1' } });
  await mongoose.connect(mongod.getUri('smartpay_demo'));

  const User = require('./src/models/User');
  const Department = require('./src/models/Department');
  const Employee = require('./src/models/Employee');
  const Attendance = require('./src/models/Attendance');
  const LeaveRequest = require('./src/models/LeaveRequest');
  const Payroll = require('./src/models/Payroll');
  const Payslip = require('./src/models/Payslip');
  const Notification = require('./src/models/Notification');

  const [eng, design, ops] = await Department.create([
    { name: 'Engineering' }, { name: 'Design' }, { name: 'Operations' },
  ]);

  const adminUser = await User.create({ name: 'Morgan Admin', email: 'admin@smartpay.test', password, role: 'admin' });
  const mgrUser = await User.create({ name: 'Robin Manager', email: 'manager@smartpay.test', password, role: 'manager' });
  const emp1User = await User.create({ name: 'Riya Sharma', email: 'riya@smartpay.test', password, role: 'employee' });
  const emp2User = await User.create({ name: 'Arjun Mehta', email: 'arjun@smartpay.test', password, role: 'employee' });

  const [mgrEmp, emp1, emp2] = await Employee.create([
    { employeeId: 'EMP-1001', user: mgrUser._id, fullName: 'Robin Manager', email: mgrUser.email, department: ops._id, designation: 'Operations Lead', salary: { basic: 55000, hra: 15000, transport: 3000, otherAllowances: 2000 } },
    { employeeId: 'EMP-1002', user: emp1User._id, fullName: 'Riya Sharma', email: emp1User.email, department: eng._id, designation: 'Software Developer', salary: { basic: 42000, hra: 12000, transport: 2500, otherAllowances: 1500 } },
    { employeeId: 'EMP-1003', user: emp2User._id, fullName: 'Arjun Mehta', email: emp2User.email, department: design._id, designation: 'Product Designer', salary: { basic: 36000, hra: 9000, transport: 2000, otherAllowances: 1000 } },
  ]);

  const today = new Date();
  const checkIn = new Date(today);
  checkIn.setHours(9, 5, 0, 0);
  const checkOut = new Date(today);
  checkOut.setHours(18, 0, 0, 0);
  await Attendance.create([
    { employee: emp1._id, date: today, checkIn, checkOut, workingHours: 8.9, lateMinutes: 5, status: 'present' },
    { employee: emp2._id, date: today, checkIn: new Date(new Date(today).setHours(9, 25, 0, 0)), workingHours: 0, lateMinutes: 25, status: 'late' },
  ]);

  const nextWeek = new Date(Date.now() + 5 * 86400000);
  await LeaveRequest.create({
    employee: emp2._id, leaveType: 'casual', startDate: nextWeek, endDate: nextWeek, reason: 'Personal appointment', status: 'pending',
  });

  const m = today.getMonth();
  const y = today.getFullYear();
  for (const emp of [mgrEmp, emp1, emp2]) {
    const gross = emp.salary.basic + emp.salary.hra + emp.salary.transport + emp.salary.otherAllowances;
    const tax = gross > 50000 ? gross * 0.1 : gross > 30000 ? gross * 0.05 : 0;
    const other = gross * 0.08;
    const net = Math.round((gross - tax - other) * 100) / 100;
    const p = await Payroll.create({
      employee: emp._id, month: m, year: y,
      basicSalary: emp.salary.basic, hra: emp.salary.hra,
      transportAllowance: emp.salary.transport, otherAllowances: emp.salary.otherAllowances,
      taxDeduction: Math.round(tax * 100) / 100, otherDeductions: Math.round(other * 100) / 100,
      grossSalary: gross, netSalary: net, status: emp._id.equals(emp1._id) ? 'paid' : 'processed',
      generatedBy: adminUser._id,
    });
    await Payslip.create({ employee: emp._id, payroll: p._id, month: m, year: y, fileUrl: `/api/payslips/download/${p._id}` });
  }
  await Notification.create({
    recipient: adminUser._id, type: 'payroll_generated', title: 'Sample Payroll Ready',
    message: 'Fictional demo payroll has been generated (sample calculations only).',
  });

  const app = require('./src/app');
  const server = await new Promise((resolve) => {
    const s = app.listen(port, '127.0.0.1', () => resolve(s));
  });
  async function close() {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
    await mongod.stop();
  }
  return { server, base: `http://127.0.0.1:${server.address().port}`, close };
}

if (require.main === module) {
  start(process.env.DEMO_PASSWORD, Number(process.env.PORT || 5007)).then(({ base, close }) => {
    console.log(`SmartPay disposable demo: ${base} — press Ctrl+C to stop`);
    process.once('SIGINT', close);
    process.once('SIGTERM', close);
  }).catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  });
}

module.exports = start;
