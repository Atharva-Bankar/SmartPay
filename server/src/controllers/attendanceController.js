const Attendance = require('../models/Attendance');
const Employee = require('../models/Employee');

const isPrivileged = (role) => role === 'admin' || role === 'manager';
const employeePopulate = {
  path: 'employee',
  select: 'fullName employeeId department',
  populate: { path: 'department', select: 'name' },
};

const dayBounds = (input = new Date()) => {
  const start = new Date(input);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  return { start, end };
};

exports.checkIn = async (req, res, next) => {
  try {
    let employee = null;
    if (req.body.employeeId && req.user.role === 'admin') {
      employee = await Employee.findOne({ employeeId: req.body.employeeId });
    } else if (req.user.employeeId) {
      employee = await Employee.findById(req.user.employeeId);
    }
    if (!employee) return res.status(404).json({ message: 'No employee profile linked to this account' });

    const { start, end } = dayBounds();
    const existing = await Attendance.findOne({ employee: employee._id, date: { $gte: start, $lt: end } });
    if (existing) {
      if (existing.checkIn) return res.status(400).json({ message: 'Already checked in today' });
      existing.checkIn = new Date();
      existing.status = 'present';
      await existing.save();
      return res.json(existing);
    }

    const now = new Date();
    const shiftStart = new Date(now);
    shiftStart.setHours(9, 0, 0, 0);
    const lateMinutes = now > shiftStart ? Math.floor((now - shiftStart) / 60000) : 0;

    const attendance = await Attendance.create({
      employee: employee._id,
      date: start,
      checkIn: now,
      lateMinutes,
      status: lateMinutes > 15 ? 'late' : 'present',
    });
    res.status(201).json(attendance);
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({ message: 'Already checked in today' });
    }
    next(error);
  }
};

exports.checkOut = async (req, res, next) => {
  try {
    let employee = null;
    if (req.body.employeeId && req.user.role === 'admin') {
      employee = await Employee.findOne({ employeeId: req.body.employeeId });
    } else if (req.user.employeeId) {
      employee = await Employee.findById(req.user.employeeId);
    }
    if (!employee) return res.status(404).json({ message: 'No employee profile linked to this account' });

    const { start, end } = dayBounds();
    const attendance = await Attendance.findOne({ employee: employee._id, date: { $gte: start, $lt: end } });
    if (!attendance || !attendance.checkIn) {
      return res.status(400).json({ message: 'No check-in record found for today' });
    }
    if (attendance.checkOut) {
      return res.status(400).json({ message: 'Already checked out today' });
    }

    const checkOutTime = new Date();
    const workingHours = Math.max(0, (checkOutTime - new Date(attendance.checkIn)) / 3600000);
    const shiftEnd = new Date(checkOutTime);
    shiftEnd.setHours(18, 0, 0, 0);
    const earlyLeaveMinutes = checkOutTime < shiftEnd ? Math.floor((shiftEnd - checkOutTime) / 60000) : 0;

    attendance.checkOut = checkOutTime;
    attendance.workingHours = parseFloat(workingHours.toFixed(2));
    attendance.earlyLeaveMinutes = earlyLeaveMinutes;
    if (workingHours < 4 && attendance.status !== 'late') {
      attendance.status = 'half day';
    }
    await attendance.save();
    res.json(attendance);
  } catch (error) {
    next(error);
  }
};

exports.getAttendance = async (req, res, next) => {
  try {
    const query = {};
    if (isPrivileged(req.user.role)) {
      if (req.query.employeeId) {
        const emp = await Employee.findOne({ employeeId: req.query.employeeId });
        if (!emp) return res.json([]);
        query.employee = emp._id;
      } else if (req.query.department) {
        const emps = await Employee.find({ department: req.query.department }).select('_id');
        query.employee = { $in: emps.map((e) => e._id) };
      }
    } else {
      if (!req.user.employeeId) return res.json([]);
      query.employee = req.user.employeeId;
    }

    if (req.query.startDate && req.query.endDate) {
      query.date = { $gte: new Date(req.query.startDate), $lte: new Date(req.query.endDate) };
    } else if (req.query.date) {
      const { start, end } = dayBounds(req.query.date);
      query.date = { $gte: start, $lt: end };
    }
    if (req.query.status) query.status = req.query.status;

    const attendance = await Attendance.find(query)
      .populate(employeePopulate)
      .sort({ date: -1, checkIn: -1 });
    res.json(attendance);
  } catch (error) {
    next(error);
  }
};

exports.getTodayAttendance = async (req, res, next) => {
  try {
    const { start, end } = dayBounds();
    const [attendance, totalEmployees] = await Promise.all([
      Attendance.find({ date: { $gte: start, $lt: end } }).populate(employeePopulate),
      Employee.countDocuments({ employmentStatus: 'active' }),
    ]);

    const presentToday = attendance.filter((a) => a.status === 'present').length;
    const lateToday = attendance.filter((a) => a.status === 'late').length;
    const absentToday = attendance.filter((a) => a.status === 'absent').length;
    const onLeaveToday = attendance.filter((a) => a.status === 'leave').length;
    const worked = attendance.filter((a) => a.workingHours > 0);
    const avgWorkingHours = worked.length
      ? parseFloat((worked.reduce((s, r) => s + r.workingHours, 0) / worked.length).toFixed(2))
      : 0;

    res.json({
      attendance,
      summary: {
        totalEmployees,
        presentToday,
        absentToday,
        lateToday,
        onLeaveToday,
        attendancePercentage: totalEmployees > 0
          ? parseFloat((((presentToday + lateToday) / totalEmployees) * 100).toFixed(2))
          : 0,
        avgWorkingHours,
      },
    });
  } catch (error) {
    next(error);
  }
};
