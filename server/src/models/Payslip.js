const mongoose = require('mongoose');

const payslipSchema = new mongoose.Schema({
  employee: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Employee',
    required: true
  },
  payroll: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Payroll',
    required: true
  },
  month: {
    type: Number,
    required: true
  },
  year: {
    type: Number,
    required: true
  },
  fileUrl: {
    type: String, // URL to generated PDF
    required: true
  },
  generatedAt: {
    type: Date,
    default: Date.now
  },
  downloadedAt: {
    type: Date
  }
});

// Index for faster queries
payslipSchema.index({ employee: 1, month: 1, year: 1 });

module.exports = mongoose.model('Payslip', payslipSchema);
