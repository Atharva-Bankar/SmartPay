const LeaveRequest = require('../models/LeaveRequest');
const Employee = require('../models/Employee');
const Attendance = require('../models/Attendance');

const isPrivileged = (role) => role === 'admin' || role === 'manager';
const employeePopulate = {
  path: 'employee',
  select: 'fullName employeeId department',
  populate: { path: 'department', select: 'name' },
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
      query.startDate = { $gte: new Date(req.query.startDate) };
      query.endDate = { $lte: new Date(req.query.endDate) };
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
    const start = new Date(startDate);
    const end = new Date(endDate);
    if (!Number.isFinite(+start) || !Number.isFinite(+end)) {
      return res.status(400).json({ message: 'Valid start and end dates are required' });
    }
    if (start > end) {
      return res.status(400).json({ message: 'Start date must be on or before end date' });
    }
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (start < today) {
      return res.status(400).json({ message: 'Start date cannot be in the past' });
    }
    if (typeof reason !== 'string' || !reason.trim()) {
      return res.status(400).json({ message: 'Reason is required' });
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
  const start = new Date(leaveRequest.startDate);
  const end = new Date(leaveRequest.endDate);
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    const dayStart = new Date(d);
    dayStart.setHours(0, 0, 0, 0);
    const dayEnd = new Date(dayStart);
    dayEnd.setDate(dayEnd.getDate() + 1);
    const exists = await Attendance.exists({
      employee: leaveRequest.employee,
      date: { $gte: dayStart, $lt: dayEnd },
    });
    if (!exists) {
      await Attendance.create({ employee: leaveRequest.employee, date: dayStart, status: 'leave' });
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

    const year = new Date().getFullYear();
    const approved = await LeaveRequest.find({
      employee: req.user.employeeId,
      status: 'approved',
      startDate: { $lte: new Date(year, 11, 31, 23, 59, 59, 999) },
      endDate: { $gte: new Date(year, 0, 1) },
    });

    approved.forEach((leave) => {
      const days = Math.floor((new Date(leave.endDate) - new Date(leave.startDate)) / 86400000) + 1;
      if (balance[leave.leaveType]) {
        balance[leave.leaveType].used += Math.max(0, days);
        balance[leave.leaveType].remaining = Math.max(0, balance[leave.leaveType].allocated - balance[leave.leaveType].used);
      }
    });
    res.json(balance);
  } catch (error) {
    next(error);
  }
};
