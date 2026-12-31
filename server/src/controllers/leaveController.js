const LeaveRequest = require('../models/LeaveRequest');
const Employee = require('../models/Employee');
const Attendance = require('../models/Attendance');

const isPrivileged = (role) => role === 'admin' || role === 'manager';
const employeePopulate = {
  path: 'employee',
  select: 'fullName employeeId department',
  populate: { path: 'department', select: 'name' },
};

const toDayStart = (input) => {
  const d = new Date(input);
  d.setHours(0, 0, 0, 0);
  return d;
};

exports.getLeaveRequests = async (req, res, next) => {
  try {
    const query = {};
    if (isPrivileged(req.user.role)) {
      if (req.query.employeeId) {
        const emp = await Employee.findOne({ employeeId: req.query.employeeId });
        if (!emp) return res.json([]);
        query.employee = emp._id;
      }
    } else {
      if (!req.user.employeeId) return res.json([]);
      query.employee = req.user.employeeId;
    }

    if (req.query.leaveType) query.leaveType = req.query.leaveType;
    if (req.query.status) query.status = req.query.status;
    if (req.query.startDate && req.query.endDate) {
      query.startDate = { $gte: toDayStart(req.query.startDate) };
      query.endDate = { $lte: toDayStart(req.query.endDate) };
    }

    const leaves = await LeaveRequest.find(query)
      .populate(employeePopulate)
      .populate('approvedBy', 'name email')
      .sort({ createdAt: -1 });
    res.json(leaves);
  } catch (error) {
    next(error);
  }
};

exports.createLeaveRequest = async (req, res, next) => {
  try {
    if (!req.user.employeeId) {
      return res.status(400).json({ message: 'No employee profile linked to this account' });
    }
    const { leaveType, startDate, endDate, reason } = req.body;
    const rawStart = new Date(startDate);
    const rawEnd = new Date(endDate);
    if (!Number.isFinite(+rawStart) || !Number.isFinite(+rawEnd)) {
      return res.status(400).json({ message: 'Valid start and end dates are required' });
    }
    const start = toDayStart(rawStart);
    const end = toDayStart(rawEnd);
    if (start > end) {
      return res.status(400).json({ message: 'Start date must be on or before end date' });
    }
    const today = toDayStart(new Date());
    if (start < today) {
      return res.status(400).json({ message: 'Start date cannot be in the past' });
    }
    if (typeof reason !== 'string' || !reason.trim()) {
      return res.status(400).json({ message: 'Reason is required' });
    }

    const overlap = await LeaveRequest.exists({
      employee: req.user.employeeId,
      status: { $in: ['pending', 'approved'] },
      startDate: { $lte: end },
      endDate: { $gte: start },
    });
    if (overlap) {
      return res.status(409).json({
        message: 'Leave request overlaps with an existing pending or approved leave',
      });
    }

    const leave = await LeaveRequest.create({
      employee: req.user.employeeId,
      leaveType,
      startDate: start,
      endDate: end,
      reason: reason.trim(),
    });
    const populated = await LeaveRequest.findById(leave._id).populate(employeePopulate);
    res.status(201).json(populated);
  } catch (error) {
    next(error);
  }
};

const createAttendanceForLeave = async (leaveRequest) => {
  const start = toDayStart(leaveRequest.startDate);
  const end = toDayStart(leaveRequest.endDate);
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    const dayStart = toDayStart(d);
    const dayEnd = new Date(dayStart);
    dayEnd.setDate(dayEnd.getDate() + 1);
    const exists = await Attendance.exists({
      employee: leaveRequest.employee,
      date: { $gte: dayStart, $lt: dayEnd },
    });
    if (!exists) {
      try {
        await Attendance.create({ employee: leaveRequest.employee, date: dayStart, status: 'leave' });
      } catch (err) {
        if (err?.code !== 11000) throw err;
      }
    }
  }
};

exports.updateLeaveRequest = async (req, res, next) => {
  try {
    const { status } = req.body;
    const leave = await LeaveRequest.findById(req.params.id);
    if (!leave) return res.status(404).json({ message: 'Leave request not found' });

    const privileged = isPrivileged(req.user.role);
    const isOwner = req.user.employeeId?.equals(leave.employee);

    if (!privileged && !isOwner) {
      return res.status(403).json({ message: 'Not authorized to update this leave request' });
    }
    if (!privileged) {
      if (leave.status !== 'pending') {
        return res.status(400).json({ message: 'Can only cancel pending leave requests' });
      }
      if (status !== 'rejected') {
        return res.status(403).json({ message: 'Employees can only cancel (reject) their own leave requests' });
      }
    } else if (!['approved', 'rejected'].includes(status)) {
      return res.status(400).json({ message: 'Status must be approved or rejected' });
    }

    if (status === 'approved') {
      const overlap = await LeaveRequest.exists({
        _id: { $ne: leave._id },
        employee: leave.employee,
        status: 'approved',
        startDate: { $lte: leave.endDate },
        endDate: { $gte: leave.startDate },
      });
      if (overlap) {
        return res.status(409).json({ message: 'Overlaps with an already approved leave request' });
      }
    }

    leave.status = status;
    if (privileged) {
      leave.approvedBy = req.user._id;
      leave.approvedAt = new Date();
    }
    await leave.save();

    if (status === 'approved') {
      await createAttendanceForLeave(leave);
    }

    const populated = await LeaveRequest.findById(leave._id)
      .populate(employeePopulate)
      .populate('approvedBy', 'name email');
    res.json(populated);
  } catch (error) {
    next(error);
  }
};

exports.getLeaveBalance = async (req, res, next) => {
  try {
    const annualAllocations = { casual: 12, sick: 10, earned: 15, unpaid: 0 };
    const balance = Object.fromEntries(
      Object.entries(annualAllocations).map(([k, allocated]) => [k, { allocated, used: 0, remaining: allocated }])
    );
    if (!req.user.employeeId) return res.json(balance);

    const parsedYear = req.query.year ? parseInt(req.query.year, 10) : new Date().getFullYear();
    const year = Number.isInteger(parsedYear) && parsedYear >= 2000 && parsedYear <= 2100
      ? parsedYear
      : new Date().getFullYear();
    const yearStart = new Date(year, 0, 1);
    yearStart.setHours(0, 0, 0, 0);
    const yearEnd = new Date(year, 11, 31);
    yearEnd.setHours(0, 0, 0, 0);
    const yearEndInclusive = new Date(year, 11, 31, 23, 59, 59, 999);

    const approved = await LeaveRequest.find({
      employee: req.user.employeeId,
      status: 'approved',
      startDate: { $lte: yearEndInclusive },
      endDate: { $gte: yearStart },
    });

    approved.forEach((leave) => {
      const effStart = Math.max(toDayStart(leave.startDate).getTime(), yearStart.getTime());
      const effEnd = Math.min(toDayStart(leave.endDate).getTime(), yearEnd.getTime());
      if (effStart <= effEnd && balance[leave.leaveType]) {
        const days = Math.round((effEnd - effStart) / 86400000) + 1;
        balance[leave.leaveType].used += Math.max(0, days);
        balance[leave.leaveType].remaining = Math.max(0, balance[leave.leaveType].allocated - balance[leave.leaveType].used);
      }
    });
    res.json(balance);
  } catch (error) {
    next(error);
  }
};
