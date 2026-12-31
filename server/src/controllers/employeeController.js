const mongoose = require('mongoose');
const crypto = require('node:crypto');
const Employee = require('../models/Employee');
const User = require('../models/User');
const Attendance = require('../models/Attendance');
const LeaveRequest = require('../models/LeaveRequest');
const Payroll = require('../models/Payroll');

const escapeRegex = (val) => String(val).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const isPrivileged = (role) => role === 'admin' || role === 'manager';

const sanitizeEmployeeForViewer = (employeeDoc, viewer) => {
  const obj = typeof employeeDoc.toObject === 'function' ? employeeDoc.toObject() : { ...employeeDoc };
  const isSelf = Boolean(viewer.employeeId && viewer.employeeId.equals(obj._id));
  if (viewer.role !== 'admin' && !isSelf) {
    delete obj.salary;
  }
  return obj;
};

exports.getEmployees = async (req, res, next) => {
  try {
    const query = {};
    if (req.query.department) query.department = req.query.department;
    if (req.query.designation) query.designation = req.query.designation;
    if (req.query.employmentStatus) query.employmentStatus = req.query.employmentStatus;
    if (req.query.search) {
      const pattern = escapeRegex(req.query.search.trim());
      query.$or = [
        { fullName: { $regex: pattern, $options: 'i' } },
        { employeeId: { $regex: pattern, $options: 'i' } },
        { email: { $regex: pattern, $options: 'i' } },
      ];
    }

    if (!isPrivileged(req.user.role)) {
      if (!req.user.employeeId) return res.json([]);
      query._id = req.user.employeeId;
    }

    const employees = await Employee.find(query)
      .populate('user', 'name email role isActive')
      .populate('department', 'name')
      .sort({ createdAt: -1 });

    res.json(employees.map((emp) => sanitizeEmployeeForViewer(emp, req.user)));
  } catch (error) {
    next(error);
  }
};

exports.getEmployeeById = async (req, res, next) => {
  try {
    const employee = await Employee.findById(req.params.id)
      .populate('user', 'name email role isActive')
      .populate('department', 'name');
    if (!employee) return res.status(404).json({ message: 'Employee not found' });

    if (!isPrivileged(req.user.role) && !req.user.employeeId?.equals(employee._id)) {
      return res.status(403).json({ message: 'Not authorized to view this employee' });
    }
    res.json(sanitizeEmployeeForViewer(employee, req.user));
  } catch (error) {
    next(error);
  }
};

exports.createEmployee = async (req, res, next) => {
  try {
    const fullName = typeof req.body.fullName === 'string' ? req.body.fullName.trim() : '';
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!fullName || !email) {
      return res.status(400).json({ message: 'Full name and email are required' });
    }

    const existingEmail = await Employee.findOne({ email });
    if (existingEmail) {
      return res.status(400).json({ message: 'Employee with this email already exists' });
    }

    // Link existing User with same email or create an employee login account
    let linkedUser = req.body.user ? await User.findById(req.body.user) : await User.findOne({ email });
    if (!linkedUser) {
      const tempPassword = typeof req.body.password === 'string' && req.body.password.length >= 6
        ? req.body.password
        : crypto.randomBytes(12).toString('hex');
      linkedUser = await User.create({
        name: fullName,
        email,
        password: tempPassword,
        role: req.body.role === 'manager' && req.user.role === 'admin' ? 'manager' : 'employee',
      });
    }

    const employeeId = (typeof req.body.employeeId === 'string' && req.body.employeeId.trim())
      || `EMP-${new mongoose.Types.ObjectId().toString().slice(-6).toUpperCase()}`;

    // Only admins may set salary fields on employee creation
    const salary = req.user.role === 'admin' ? (req.body.salary || {}) : {};
    const employee = await Employee.create({
      employeeId,
      user: linkedUser._id,
      fullName,
      email,
      phone: req.body.phone || '',
      dateOfBirth: req.body.dateOfBirth || null,
      gender: req.body.gender || '',
      address: req.body.address || '',
      department: req.body.department || null,
      designation: req.body.designation || 'Employee',
      joiningDate: req.body.joiningDate || new Date(),
      employmentStatus: req.body.employmentStatus || 'active',
      salary: {
        basic: Math.max(0, Number(salary.basic) || 0),
        hra: Math.max(0, Number(salary.hra) || 0),
        transport: Math.max(0, Number(salary.transport) || 0),
        otherAllowances: Math.max(0, Number(salary.otherAllowances) || 0),
      },
    });

    const populated = await Employee.findById(employee._id)
      .populate('user', 'name email role isActive')
      .populate('department', 'name');
    res.status(201).json(sanitizeEmployeeForViewer(populated, req.user));
  } catch (error) {
    next(error);
  }
};

exports.updateEmployee = async (req, res, next) => {
  try {
    const employee = await Employee.findById(req.params.id);
    if (!employee) return res.status(404).json({ message: 'Employee not found' });

    const privileged = isPrivileged(req.user.role);
    const isSelf = req.user.employeeId?.equals(employee._id);
    if (!privileged && !isSelf) {
      return res.status(403).json({ message: 'Not authorized to update this employee' });
    }

    // Self-edit limited to contact fields only
    if (req.body.phone !== undefined) employee.phone = req.body.phone;
    if (req.body.address !== undefined) employee.address = req.body.address;
    if (req.body.dateOfBirth !== undefined) employee.dateOfBirth = req.body.dateOfBirth || null;
    if (req.body.gender !== undefined) employee.gender = req.body.gender;

    if (privileged) {
      if (req.body.fullName !== undefined) employee.fullName = req.body.fullName;
      if (req.body.email !== undefined) employee.email = String(req.body.email).trim().toLowerCase();
      if (req.body.department !== undefined) employee.department = req.body.department || null;
      if (req.body.designation !== undefined) employee.designation = req.body.designation;
      if (req.body.joiningDate !== undefined) employee.joiningDate = req.body.joiningDate;
      if (req.body.employmentStatus !== undefined) employee.employmentStatus = req.body.employmentStatus;
    }

    if (req.user.role === 'admin' && req.body.salary !== undefined) {
      const s = req.body.salary || {};
      employee.salary = {
        basic: Math.max(0, Number(s.basic ?? employee.salary.basic) || 0),
        hra: Math.max(0, Number(s.hra ?? employee.salary.hra) || 0),
        transport: Math.max(0, Number(s.transport ?? employee.salary.transport) || 0),
        otherAllowances: Math.max(0, Number(s.otherAllowances ?? employee.salary.otherAllowances) || 0),
      };
    }

    await employee.save();
    const populated = await Employee.findById(employee._id)
      .populate('user', 'name email role isActive')
      .populate('department', 'name');
    res.json(sanitizeEmployeeForViewer(populated, req.user));
  } catch (error) {
    next(error);
  }
};

exports.deleteEmployee = async (req, res, next) => {
  try {
    const employee = await Employee.findById(req.params.id);
    if (!employee) return res.status(404).json({ message: 'Employee not found' });
    employee.employmentStatus = 'inactive';
    await employee.save();
    if (employee.user) {
      await User.findByIdAndUpdate(employee.user, { isActive: false });
    }
    res.json({ message: 'Employee deactivated' });
  } catch (error) {
    next(error);
  }
};

exports.getEmployeeProfile = async (req, res, next) => {
  try {
    const employee = await Employee.findById(req.params.id)
      .populate('user', 'name email role isActive')
      .populate('department', 'name');
    if (!employee) return res.status(404).json({ message: 'Employee not found' });

    const isSelf = Boolean(req.user.employeeId?.equals(employee._id));
    if (!isPrivileged(req.user.role) && !isSelf) {
      return res.status(403).json({ message: 'Not authorized to view this profile' });
    }

    const canSeePayroll = req.user.role === 'admin' || isSelf;
    const [recentAttendance, recentLeave, recentPayroll] = await Promise.all([
      Attendance.find({ employee: employee._id }).sort({ date: -1 }).limit(10),
      LeaveRequest.find({ employee: employee._id }).sort({ createdAt: -1 }).limit(5),
      canSeePayroll
        ? Payroll.find({ employee: employee._id }).sort({ year: -1, month: -1 }).limit(5)
        : Promise.resolve([]),
    ]);

    res.json({
      employee: sanitizeEmployeeForViewer(employee, req.user),
      recentAttendance,
      recentLeave,
      recentPayroll,
    });
  } catch (error) {
    next(error);
  }
};
