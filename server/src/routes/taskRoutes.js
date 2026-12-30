const express = require('express');
const router = express.Router();
const taskController = require('../controllers/taskController');
const { protect, authorize } = require('../middleware/authMiddleware');

// Get tasks (with filtering)
router.get('/', protect, taskController.getTasks);

// Create task
router.post('/', protect, taskController.createTask);

// Update task
router.put('/:id', protect, taskController.updateTask);

// Delete task
router.delete('/:id', protect, taskController.deleteTask);

module.exports = router;
