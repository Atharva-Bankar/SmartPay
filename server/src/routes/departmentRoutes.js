const express = require('express');
const router = express.Router();
const departmentController = require('../controllers/departmentController');
const { protect, authorize } = require('../middleware/authMiddleware');

// Get all departments
router.get('/', protect, departmentController.getDepartments);

// Get department by ID
router.get('/:id', protect, departmentController.getDepartmentById);

// Create department (admin/HR only)
router.post('/', protect, authorize('admin'), departmentController.createDepartment);

// Update department
router.put('/:id', protect, authorize('admin'), departmentController.updateDepartment);

// Delete department (admin/HR only)
router.delete('/:id', protect, authorize('admin'), departmentController.deleteDepartment);

// Get employees in a department
router.get('/:id/employees', protect, departmentController.getDepartmentEmployees);

module.exports = router;
