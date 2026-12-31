const Payroll = require('../models/Payroll');
const Employee = require('../models/Employee');
const Attendance = require('../models/Attendance');
const LeaveRequest = require('../models/LeaveRequest');

const employeePopulate = {
  path: 'employee',
  select: 'fullName employeeId department designation',
  populate: { path: 'department', select: 'name' },
};

const round2 = (n) => Math.round(n * 100) / 100;
const toDayStart = (input) => {
  const d = new Date(input);
  d.setHours(0, 0, 0, 0);
  return d;
};

// Sample payroll calculation only — not verified legal/statutory payroll compliance.
exports.generatePayroll = async (req, res, next) => {
  try {
    const month = Number(req.body.month);
    const year = Number(req.body.year);
    const { departmentId } = req.body;

    if (!Number.isInteger(month) || month < 0 || month > 11) {
      return res.status(400).json({ message: 'Invalid month (use 0–11)' });
    }
    if (!Number.isInteger(year) || year < 2000 || year > 2100) {
      return res.status(400).json({ message: 'Invalid year' });
    }

    const employeeQuery = { employmentStatus: 'active' };
    if (departmentId) employeeQuery.department = departmentId;
    const employees = await Employee.find(employeeQuery);
    if (!employees.length) {
      return res.status(404).json({ message: 'No active employees found' });
    }

    const startDate = new Date(year, month, 1);
    const endDate = new Date(year, month + 1, 0, 23, 59, 59, 999);
    const endDayStart = new Date(year, month + 1, 0);
    endDayStart.setHours(0, 0, 0, 0);
    const created = [];

    for (const employee of employees) {
      if (await Payroll.exists({ employee: employee._id, month, year })) continue;

      const [attendanceRecords, approvedLeaves] = await Promise.all([
        Attendance.find({ employee: employee._id, date: { $gte: startDate, $lte: endDate } }),
        LeaveRequest.find({
          employee: employee._id,
          status: 'approved',
          leaveType: 'unpaid',
          startDate: { $lte: endDate },
          endDate: { $gte: startDate },
        }),
      ]);

      const basicSalary = Math.max(0, employee.salary?.basic || 0);
      const hra = Math.max(0, employee.salary?.hra || 0);
      const transportAllowance = Math.max(0, employee.salary?.transport || 0);
      const otherAllowances = Math.max(0, employee.salary?.otherAllowances || 0);

      let overtimeHours = 0;
      attendanceRecords.forEach((r) => {
        if (r.workingHours && r.workingHours > 8) overtimeHours += r.workingHours - 8;
      });
      const overtime = round2(overtimeHours * (basicSalary / 160));
      const bonus = 0;
      const grossSalary = round2(basicSalary + hra + transportAllowance + otherAllowances + overtime + bonus);

      // Sample deductions (illustrative only, not statutory compliance)
      const taxDeduction = grossSalary > 50000
        ? round2(grossSalary * 0.1)
        : grossSalary > 30000
        ? round2(grossSalary * 0.05)
        : 0;

      let leaveDeduction = 0;
      approvedLeaves.forEach((leave) => {
        const effStart = Math.max(toDayStart(leave.startDate).getTime(), startDate.getTime());
        const effEnd = Math.min(toDayStart(leave.endDate).getTime(), endDayStart.getTime());
        if (effStart <= effEnd) {
          const days = Math.round((effEnd - effStart) / 86400000) + 1;
          leaveDeduction += days * (grossSalary / 30);
        }
      });
      const unpaidLeaveDeduction = round2(leaveDeduction);
      const otherDeductions = round2(grossSalary * 0.08);
      const netSalary = round2(Math.max(0, grossSalary - taxDeduction - unpaidLeaveDeduction - otherDeductions));

      try {
        const record = await Payroll.create({
          employee: employee._id,
          month,
          year,
          basicSalary,
          hra,
          transportAllowance,
          otherAllowances,
          overtime,
          bonus,
          taxDeduction,
          otherDeductions,
          unpaidLeaveDeduction,
          grossSalary,
          netSalary,
          status: 'processed',
          generatedBy: req.user._id,
        });
        created.push(record);
      } catch (err) {
        if (err?.code === 11000) continue;
        throw err;
      }
    }

    res.status(201).json({
      message: `Sample payroll generated for ${created.length} employee(s)`,
      note: 'Sample calculations only — not verified legal/statutory payroll compliance.',
      payroll: created,
    });
  } catch (error) {
    next(error);
  }
};

exports.getPayroll = async (req, res, next) => {
  try {
    const query = {};
    if (req.user.role === 'admin') {
      if (req.query.employeeId) {
        const emp = await Employee.findOne({ employeeId: req.query.employeeId });
        if (!emp) return res.json([]);
        query.employee = emp._id;
      } else if (req.query.department) {
        const emps = await Employee.find({ department: req.query.department }).select('_id');
        query.employee = { $in: emps.map((e) => e._id) };
      }
    } else {
      // Managers and employees may only view their own payroll records
      if (!req.user.employeeId) return res.json([]);
      query.employee = req.user.employeeId;
    }

    if (req.query.month !== undefined && req.query.month !== '') query.month = parseInt(req.query.month, 10);
    if (req.query.year) query.year = parseInt(req.query.year, 10);
    if (req.query.status) query.status = req.query.status;

    const payroll = await Payroll.find(query)
      .populate(employeePopulate)
      .sort({ year: -1, month: -1 });
    res.json(payroll);
  } catch (error) {
    next(error);
  }
};

exports.markAsPaid = async (req, res, next) => {
  try {
    const payroll = await Payroll.findById(req.params.id);
    if (!payroll) return res.status(404).json({ message: 'Payroll record not found' });
    if (payroll.status === 'paid') {
      return res.status(400).json({ message: 'Payroll is already marked as paid' });
    }
    payroll.status = 'paid';
    payroll.paymentDate = new Date();
    await payroll.save();
    res.json({ message: 'Payroll marked as paid', payroll });
  } catch (error) {
    next(error);
  }
};

exports.getPayrollSummary = async (req, res, next) => {
  try {
    const targetMonth = req.query.month !== undefined && req.query.month !== ''
      ? parseInt(req.query.month, 10)
      : new Date().getMonth();
    const targetYear = req.query.year ? parseInt(req.query.year, 10) : new Date().getFullYear();

    const payrollRecords = await Payroll.find({ month: targetMonth, year: targetYear })
      .populate(employeePopulate);

    const totalEmployees = payrollRecords.length;
    const totalProcessed = payrollRecords.filter((p) => p.status === 'processed' || p.status === 'paid').length;
    const totalPaid = payrollRecords.filter((p) => p.status === 'paid').length;
    const totalPending = payrollRecords.filter((p) => p.status === 'pending').length;

    const totalGrossSalary = round2(payrollRecords.reduce((s, r) => s + (r.grossSalary || 0), 0));
    const totalNetSalary = round2(payrollRecords.reduce((s, r) => s + (r.netSalary || 0), 0));
    const totalDeductions = round2(totalGrossSalary - totalNetSalary);
    const totalOvertime = round2(payrollRecords.reduce((s, r) => s + (r.overtime || 0), 0));

    const departmentBreakdown = {};
    payrollRecords.forEach((record) => {
      const deptName = record.employee?.department?.name || 'Unassigned';
      if (!departmentBreakdown[deptName]) {
        departmentBreakdown[deptName] = { employees: 0, totalGross: 0, totalNet: 0 };
      }
      departmentBreakdown[deptName].employees += 1;
      departmentBreakdown[deptName].totalGross = round2(departmentBreakdown[deptName].totalGross + (record.grossSalary || 0));
      departmentBreakdown[deptName].totalNet = round2(departmentBreakdown[deptName].totalNet + (record.netSalary || 0));
    });

    res.json({
      month: targetMonth,
      year: targetYear,
      disclaimer: 'Sample calculations only — not verified legal/statutory payroll compliance.',
      summary: {
        totalEmployees,
        totalProcessed,
        totalPaid,
        totalPending,
        totalGrossSalary,
        totalNetSalary,
        totalDeductions,
        totalOvertime,
      },
      departmentBreakdown,
      payrollRecords,
    });
  } catch (error) {
    next(error);
  }
};
