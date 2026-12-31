const Attendance = require('../models/Attendance');
const Employee = require('../models/Employee');
const Payroll = require('../models/Payroll');

const employeePopulate = {
  path: 'employee',
  select: 'fullName employeeId department',
  populate: { path: 'department', select: 'name' },
};

const round2 = (n) => Math.round(n * 100) / 100;

exports.getWorkforceAnalytics = async (req, res, next) => {
  try {
    const targetMonth = req.query.month !== undefined && req.query.month !== ''
      ? parseInt(req.query.month, 10)
      : new Date().getMonth();
    const targetYear = req.query.year ? parseInt(req.query.year, 10) : new Date().getFullYear();

    const startDate = new Date(targetYear, targetMonth, 1);
    const endDate = new Date(targetYear, targetMonth + 1, 0, 23, 59, 59, 999);

    const isAdmin = req.user.role === 'admin';
    const [employees, attendanceRecords, payrollRecords] = await Promise.all([
      Employee.find({ employmentStatus: 'active' }).populate('department', 'name'),
      Attendance.find({ date: { $gte: startDate, $lte: endDate } }).populate(employeePopulate),
      isAdmin
        ? Payroll.find({ month: targetMonth, year: targetYear }).populate(employeePopulate)
        : Promise.resolve([]),
    ]);

    const totalEmployees = employees.length;
    const presentCount = attendanceRecords.filter((r) => r.status === 'present').length;
    const lateCount = attendanceRecords.filter((r) => r.status === 'late').length;
    const absentCount = attendanceRecords.filter((r) => r.status === 'absent').length;
    const halfDayCount = attendanceRecords.filter((r) => r.status === 'half day').length;
    const leaveCount = attendanceRecords.filter((r) => r.status === 'leave').length;

    const worked = attendanceRecords.filter((r) => r.workingHours > 0);
    const avgWorkingHours = worked.length
      ? round2(worked.reduce((s, r) => s + r.workingHours, 0) / worked.length)
      : 0;

    const lateTrends = attendanceRecords
      .filter((r) => r.lateMinutes > 0 && r.employee)
      .reduce((acc, r) => {
        const key = `${r.employee.fullName} (${r.employee.employeeId})`;
        acc[key] = (acc[key] || 0) + 1;
        return acc;
      }, {});
    const topLateEmployees = Object.entries(lateTrends)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 5)
      .map(([name, count]) => ({ name, count }));

    const deptAttendance = {};
    employees.forEach((emp) => {
      const dept = emp.department?.name || 'Unassigned';
      if (!deptAttendance[dept]) {
        deptAttendance[dept] = { total: 0, present: 0, late: 0, absent: 0, leave: 0 };
      }
      deptAttendance[dept].total += 1;
    });
    attendanceRecords.forEach((r) => {
      const dept = r.employee?.department?.name || 'Unassigned';
      if (deptAttendance[dept] && Object.hasOwn(deptAttendance[dept], r.status)) {
        deptAttendance[dept][r.status] += 1;
      }
    });

    const totalGross = round2(payrollRecords.reduce((s, p) => s + (p.grossSalary || 0), 0));
    const totalNet = round2(payrollRecords.reduce((s, p) => s + (p.netSalary || 0), 0));
    const totalOvertime = round2(payrollRecords.reduce((s, p) => s + (p.overtime || 0), 0));
    const averageSalary = payrollRecords.length ? round2(totalNet / payrollRecords.length) : 0;

    const departmentPayroll = {};
    payrollRecords.forEach((p) => {
      const dept = p.employee?.department?.name || 'Unassigned';
      if (!departmentPayroll[dept]) {
        departmentPayroll[dept] = { totalGross: 0, totalNet: 0, employeeCount: 0 };
      }
      departmentPayroll[dept].totalGross = round2(departmentPayroll[dept].totalGross + (p.grossSalary || 0));
      departmentPayroll[dept].totalNet = round2(departmentPayroll[dept].totalNet + (p.netSalary || 0));
      departmentPayroll[dept].employeeCount += 1;
    });

    const insights = [];
    if (attendanceRecords.length > 0) {
      const activeRate = round2(((presentCount + lateCount) / attendanceRecords.length) * 100);
      insights.push(`Attendance records show ${activeRate}% present/late across ${attendanceRecords.length} logged day(s).`);
    }
    if (topLateEmployees.length > 0) {
      insights.push(`${topLateEmployees[0].name} recorded the most late check-ins (${topLateEmployees[0].count}).`);
    }
    if (isAdmin && payrollRecords.length > 0) {
      insights.push(`Sample net payroll totals INR ${totalNet.toFixed(2)} across ${payrollRecords.length} employee(s).`);
    }

    res.json({
      month: targetMonth,
      year: targetYear,
      disclaimer: 'Payroll metrics reflect sample calculations only, not verified legal compliance.',
      payrollRestricted: !isAdmin,
      analytics: {
        totalEmployees,
        attendance: {
          present: presentCount,
          late: lateCount,
          absent: absentCount,
          halfDay: halfDayCount,
          leave: leaveCount,
          attendancePercentage: attendanceRecords.length
            ? round2(((presentCount + lateCount) / attendanceRecords.length) * 100)
            : 0,
          avgWorkingHours,
        },
        lateTrends: topLateEmployees,
        departmentAttendance: deptAttendance,
        payroll: isAdmin
          ? {
              totalGross,
              totalNet,
              averageSalary,
              totalOvertime,
            }
          : null,
        departmentPayroll: isAdmin ? departmentPayroll : {},
      },
      insights,
    });
  } catch (error) {
    next(error);
  }
};
