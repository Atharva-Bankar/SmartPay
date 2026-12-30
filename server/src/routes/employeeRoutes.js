const express = require('express');
const router = express.Router();
const employeeController = require('../controllers/employeeController');
const { protect, authorize } = require('../middleware/authMiddleware');

// Get all employees (with filtering)
router.get('/', protect, employeeController.getEmployees);

// Get employee by ID
router.get('/:id', protect, employeeController.getEmployeeById);

// Create employee (admin/HR only)
router.post('/', protect, authorize('admin', 'manager'), employeeController.createEmployee);

// Update employee
router.put('/:id', protect, employeeController.updateEmployee);

// Delete/deactivate employee
router.delete('/:id', protect, authorize('admin'), employeeController.deleteEmployee);

// Get employee profile with history
router.get('/:id/profile', protect, employeeController.getEmployeeProfile);

module.exports = router;
