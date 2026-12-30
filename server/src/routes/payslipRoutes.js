const express = require('express');
const router = express.Router();
const payslipController = require('../controllers/payslipController');
const { protect, authorize } = require('../middleware/authMiddleware');

// Generate payslip for a payroll record
router.post('/generate/:payrollId', protect, authorize('admin'), payslipController.generatePayslip);

// Get payslip records (with filtering)
router.get('/', protect, payslipController.getPayslips);

// Download payslip PDF
router.get('/download/:payslipId', protect, payslipController.downloadPayslip);

module.exports = router;
