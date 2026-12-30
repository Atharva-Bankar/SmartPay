const Department = require('../models/Department');
const Employee = require('../models/Employee');

// Get all departments
exports.getDepartments = async (req, res) => {
  try {
    const departments = await Department.find()
      .populate('manager', 'fullName')
      .sort({ name: 1 });
    
    res.json(departments);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// Get single department by ID
exports.getDepartmentById = async (req, res) => {
  try {
    const department = await Department.findById(req.params.id)
      .populate('manager', 'fullName');
    
    if (!department) {
      return res.status(404).json({ message: 'Department not found' });
    }
    
    res.json(department);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// Create department (admin/HR only)
exports.createDepartment = async (req, res) => {
  try {
    const { name, description, manager } = req.body;
    
    // Check if department already exists
    const existingDepartment = await Department.findOne({ name });
    if (existingDepartment) {
      return res.status(400).json({ message: 'Department already exists' });
    }
    
    // Create department
    const department = await Department.create({
      name,
      description,
      manager: manager || null
    });
    
    // Populate manager for response
    const populatedDepartment = await Department.findById(department._id)
      .populate('manager', 'fullName');
    
    res.status(201).json(populatedDepartment);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// Update department
exports.updateDepartment = async (req, res) => {
  try {
    const department = await Department.findById(req.params.id);
    
    if (!department) {
      return res.status(404).json({ message: 'Department not found' });
    }
    
    const { name, description, manager } = req.body;
    
    if (name !== undefined) department.name = name;
    if (description !== undefined) department.description = description;
    if (manager !== undefined) department.manager = manager;
    
    const updatedDepartment = await department.save();
    
    // Populate manager for response
    const populatedDepartment = await Department.findById(updatedDepartment._id)
      .populate('manager', 'fullName');
    
    res.json(populatedDepartment);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// Delete department (admin/HR only)
exports.deleteDepartment = async (req, res) => {
  try {
    const department = await Department.findById(req.params.id);
    
    if (!department) {
      return res.status(404).json({ message: 'Department not found' });
    }
    
    // Check if department has employees
    const employeeCount = await Employee.countDocuments({ department: department._id });
    if (employeeCount > 0) {
      return res.status(400).json({ 
        message: 'Cannot delete department with employees. Please reassign or delete employees first.' 
      });
    }
    
    await department.remove();
    
    res.json({ message: 'Department removed' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

// Get employees in a department
exports.getDepartmentEmployees = async (req, res) => {
  try {
    const employees = await Employee.find({ department: req.params.id })
      .populate('user', 'name email role')
      .sort({ fullName: 1 });
    
    res.json(employees);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};
