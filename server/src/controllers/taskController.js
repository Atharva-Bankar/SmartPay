const Task = require('../models/Task');
const Employee = require('../models/Employee');

// Get tasks (with filtering)
exports.getTasks = async (req, res) => {
  try {
    let query = {};
    
    // Filter by assignedTo
    if (req.query.assignedTo) {
      const employee = await Employee.findOne({ employeeId: req.query.assignedTo });
      if (employee) {
        query.assignedTo = employee._id;
      }
    } else if (req.user.role === 'employee') {
      // Employees can only see their own tasks
      query.assignedTo = req.user.employeeId || req.user.id;
    }
    
    // Filter by status
    if (req.query.status) {
      query.status = req.query.status;
    }
    
    // Filter by priority
    if (req.query.priority) {
      query.priority = req.query.priority;
    }
    
    // Filter by assignedBy (for managers/admin)
    if (req.query.assignedBy && ['admin', 'manager'].includes(req.user.role)) {
      const employee = await Employee.findOne({ employeeId: req.query.assignedBy });
      if (employee) {
        query.assignedBy = employee._id;
      }
    }
    
    const tasks = await Task.find(query)
      .populate('assignedTo', 'fullName employeeId')
      .populate('assignedBy', 'fullName employeeId')
      .sort({ createdAt: -1 });
    
    res.json(tasks);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// Create task
exports.createTask = async (req, res) => {
  try {
    const { title, description, assignedTo, priority, dueDate, relatedTo, relatedModel } = req.body;
    
    // Validate assignedTo employee exists
    let assignedEmployee;
    if (assignedTo) {
      assignedEmployee = await Employee.findOne({ employeeId: assignedTo });
      if (!assignedEmployee) {
        return res.status(400).json({ message: 'Assigned employee not found' });
      }
    } else {
      // Default to assigning to self if not specified
      assignedEmployee = await Employee.findById(req.user.employeeId || req.user.id);
    }
    
    // Validate relatedTo if provided
    if (relatedTo && relatedModel) {
      let relatedEntity;
      if (relatedModel === 'Employee') {
        relatedEntity = await Employee.findById(relatedTo);
      } else if (relatedModel === 'Department') {
        // Would need Department model import
        // For now, skipping validation
      }
      
      if (!relatedEntity && relatedModel === 'Employee') {
        return res.status(400).json({ message: 'Related employee not found' });
      }
    }
    
    // Create task
    const task = await Task.create({
      title,
      description,
      assignedTo: assignedEmployee._id,
      assignedBy: req.user.employeeId || req.user.id,
      priority: priority || 'medium',
      dueDate: dueDate ? new Date(dueDate) : undefined,
      relatedTo: relatedTo || null,
      relatedModel: relatedModel || null
    });
    
    // Populate references for response
    const populatedTask = await Task.findById(task._id)
      .populate('assignedTo', 'fullName employeeId')
      .populate('assignedBy', 'fullName employeeId');
    
    res.status(201).json(populatedTask);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// Update task
exports.updateTask = async (req, res) => {
  try {
    const task = await Task.findById(req.params.id);
    
    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }
    
    // Check permissions: assigned user, assigner, or admin/manager can update
    const isAssigned = task.assignedTo.toString() === (req.user.employeeId || req.user.id).toString();
    const isAssigner = task.assignedBy.toString() === (req.user.employeeId || req.user.id).toString();
    const isAdminManager = ['admin', 'manager'].includes(req.user.role);
    
    if (!isAssigned && !isAssigner && !isAdminManager) {
      return res.status(403).json({ message: 'Not authorized to update this task' });
    }
    
    const { title, description, status, priority, dueDate, assignedTo } = req.body;
    
    if (title !== undefined) task.title = title;
    if (description !== undefined) task.description = description;
    if (status !== undefined) task.status = status;
    if (priority !== undefined) task.priority = priority;
    if (dueDate !== undefined) task.dueDate = dueDate ? new Date(dueDate) : null;
    
    // Handle reassignment (only admin/manager or assigner can reassign)
    if (assignedTo !== undefined && (isAdminManager || isAssigner)) {
      const employee = await Employee.findOne({ employeeId: assignedTo });
      if (employee) {
        task.assignedTo = employee._id;
      } else {
        return res.status(400).json({ message: 'Assigned employee not found' });
      }
    }
    
    const updatedTask = await task.save();
    
    // Populate references for response
    const populatedTask = await Task.findById(updatedTask._id)
      .populate('assignedTo', 'fullName employeeId')
      .populate('assignedBy', 'fullName employeeId');
    
    res.json(populatedTask);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// Delete task
exports.deleteTask = async (req, res) => {
  try {
    const task = await Task.findById(req.params.id);
    
    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }
    
    // Check permissions: assigner or admin/manager can delete
    const isAssigner = task.assignedBy.toString() === (req.user.employeeId || req.user.id).toString();
    const isAdminManager = ['admin', 'manager'].includes(req.user.role);
    
    if (!isAssigner && !isAdminManager) {
      return res.status(403).json({ message: 'Not authorized to delete this task' });
    }
    
    await task.remove();
    
    res.json({ message: 'Task deleted' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};
