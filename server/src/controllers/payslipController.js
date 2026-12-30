const PDFDocument = require('pdfkit');
const Payslip = require('../models/Payslip');
const Payroll = require('../models/Payroll');
const Employee = require('../models/Employee');

const isPrivileged = (role) => role === 'admin' || role === 'manager';
const payrollPopulate = {
  path: 'employee',
  select: 'fullName employeeId designation department',
  populate: { path: 'department', select: 'name' },
};

const formatINR = (val) => `INR ${Number(val || 0).toFixed(2)}`;

function streamPayslipPDF(res, payroll) {
  const emp = payroll.employee || {};
  const monthLabel = new Date(payroll.year, payroll.month).toLocaleString('en-US', { month: 'long' });
  const safeCode = String(emp.employeeId || 'EMP').replace(/[^A-Za-z0-9_-]/g, '');
  const filename = `payslip_${safeCode}_${payroll.year}_${payroll.month + 1}.pdf`;

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

  const doc = new PDFDocument({ margin: 48 });
  doc.pipe(res);

  doc.fontSize(20).font('Helvetica-Bold').text('SmartPay', { align: 'center' });
  doc.fontSize(11).font('Helvetica').fillColor('#4b5563').text('SAMPLE PAYSLIP (Illustrative Calculation Only)', { align: 'center' });
  doc.moveDown(1.2);

  doc.fillColor('#111827').fontSize(11);
  doc.text(`Employee Name: ${emp.fullName || 'N/A'}`);
  doc.text(`Employee ID: ${emp.employeeId || 'N/A'}`);
  doc.text(`Department: ${emp.department?.name || 'Unassigned'}`);
  doc.text(`Designation: ${emp.designation || 'Employee'}`);
  doc.text(`Pay Period: ${monthLabel} ${payroll.year}`);
  doc.text(`Status: ${String(payroll.status || 'processed').toUpperCase()}`);
  doc.moveDown();

  doc.fontSize(13).font('Helvetica-Bold').text('Earnings');
  doc.moveDown(0.3).fontSize(11).font('Helvetica');
  doc.text(`Basic Salary: ${formatINR(payroll.basicSalary)}`);
  doc.text(`HRA: ${formatINR(payroll.hra)}`);
  doc.text(`Transport Allowance: ${formatINR(payroll.transportAllowance)}`);
  doc.text(`Other Allowances: ${formatINR(payroll.otherAllowances)}`);
  doc.text(`Overtime: ${formatINR(payroll.overtime)}`);
  doc.text(`Bonus: ${formatINR(payroll.bonus)}`);
  doc.moveDown(0.4).font('Helvetica-Bold').text(`Gross Salary: ${formatINR(payroll.grossSalary)}`);
  doc.moveDown();

  doc.fontSize(13).font('Helvetica-Bold').text('Deductions (Sample)');
  doc.moveDown(0.3).fontSize(11).font('Helvetica');
  doc.text(`Sample Tax Deduction: ${formatINR(payroll.taxDeduction)}`);
  doc.text(`Sample Other Deductions: ${formatINR(payroll.otherDeductions)}`);
  doc.text(`Unpaid Leave Deduction: ${formatINR(payroll.unpaidLeaveDeduction)}`);
  const totalDed = (payroll.taxDeduction || 0) + (payroll.otherDeductions || 0) + (payroll.unpaidLeaveDeduction || 0);
  doc.moveDown(0.4).font('Helvetica-Bold').text(`Total Deductions: ${formatINR(totalDed)}`);
  doc.moveDown();

  doc.fontSize(15).font('Helvetica-Bold').fillColor('#0f766e').text(`Net Salary: ${formatINR(payroll.netSalary)}`);
  doc.moveDown(2);

  doc.fontSize(9).font('Helvetica').fillColor('#6b7280').text(
    'Disclaimer: Figures shown on this payslip are sample calculations generated for demonstration only and do not represent verified legal or statutory payroll compliance.',
    { align: 'center' }
  );
  doc.text(`Generated: ${new Date().toISOString().slice(0, 10)}`, { align: 'center' });
  doc.end();
}

exports.generatePayslip = async (req, res, next) => {
  try {
    const payroll = await Payroll.findById(req.params.payrollId).populate(payrollPopulate);
    if (!payroll) return res.status(404).json({ message: 'Payroll record not found' });

    const existing = await Payslip.findOne({ payroll: payroll._id });
    if (existing) {
      return res.json({ message: 'Payslip already exists', payslip: existing });
    }

    const payslip = await Payslip.create({
      employee: payroll.employee._id,
      payroll: payroll._id,
      month: payroll.month,
      year: payroll.year,
      fileUrl: `/api/payslips/download/${payroll._id}`,
    });
    res.status(201).json({ message: 'Payslip record created', payslip });
  } catch (error) {
    next(error);
  }
};

exports.getPayslips = async (req, res, next) => {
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

    if (req.query.month !== undefined && req.query.month !== '') query.month = parseInt(req.query.month, 10);
    if (req.query.year) query.year = parseInt(req.query.year, 10);

    const payslips = await Payslip.find(query)
      .populate('employee', 'fullName employeeId designation')
      .populate({
        path: 'payroll',
        select: 'basicSalary hra transportAllowance otherAllowances overtime bonus taxDeduction otherDeductions unpaidLeaveDeduction grossSalary netSalary status paymentDate',
      })
      .sort({ year: -1, month: -1 });
    res.json(payslips);
  } catch (error) {
    next(error);
  }
};

exports.downloadPayslip = async (req, res, next) => {
  try {
    const id = req.params.payslipId;
    const payslip = await Payslip.findById(id);
    const payrollId = payslip ? payslip.payroll : id;
    const payroll = await Payroll.findById(payrollId).populate(payrollPopulate);
    if (!payroll) return res.status(404).json({ message: 'Payslip not found' });

    const ownerMatch = req.user.employeeId?.equals(payroll.employee?._id);
    if (!isPrivileged(req.user.role) && !ownerMatch) {
      return res.status(403).json({ message: 'Not authorized to download this payslip' });
    }

    if (payslip) {
      payslip.downloadedAt = new Date();
      await payslip.save();
    }
    streamPayslipPDF(res, payroll);
  } catch (error) {
    next(error);
  }
};
