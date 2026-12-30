const express = require('express');
const router = express.Router();
const payrollController = require('../controllers/payrollController');
const { protect, authorize } = require('../middleware/authMiddleware');

router.post('/generate', protect, authorize('admin'), payrollController.generatePayroll);
router.get('/summary', protect, authorize('admin', 'manager'), payrollController.getPayrollSummary);
router.get('/', protect, payrollController.getPayroll);
router.put('/:id/pay', protect, authorize('admin'), payrollController.markAsPaid);

module.exports = router;
