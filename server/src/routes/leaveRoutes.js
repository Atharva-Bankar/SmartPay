const express = require('express');
const router = express.Router();
const leaveController = require('../controllers/leaveController');
const { protect } = require('../middleware/authMiddleware');

router.get('/balance', protect, leaveController.getLeaveBalance);
router.get('/', protect, leaveController.getLeaveRequests);
router.post('/', protect, leaveController.createLeaveRequest);
router.put('/:id', protect, leaveController.updateLeaveRequest);

module.exports = router;
