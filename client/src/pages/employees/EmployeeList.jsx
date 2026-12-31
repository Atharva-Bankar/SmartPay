import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import api, { formatINR } from '../../services/api';

const EMPTY = { fullName: '', email: '', designation: '', department: '', basic: '', hra: '', transport: '' };

const EmployeeList = () => {
  const { hasRole } = useAuth();
  const isAdmin = hasRole('admin');
  const [employees, setEmployees] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const [empRes, deptRes] = await Promise.all([
        api.get('/employees', { params: search ? { search } : {} }),
        api.get('/departments'),
      ]);
      setEmployees(empRes.data);
      setDepartments(deptRes.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load employees');
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    const t = setTimeout(fetchAll, 200);
    return () => clearTimeout(t);
  }, [fetchAll]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      await api.post('/employees', {
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        designation: form.designation.trim() || 'Employee',
        department: form.department || null,
        ...(isAdmin && {
          salary: {
            basic: Number(form.basic) || 0,
            hra: Number(form.hra) || 0,
            transport: Number(form.transport) || 0,
            otherAllowances: 0,
          },
        }),
      });
      setForm(EMPTY);
      setShowForm(false);
      setSuccess('Employee added and linked to a login account.');
      fetchAll();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to add employee');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <input
          type="text"
          placeholder="Search name, ID, or email..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full sm:w-80 px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
        />
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="px-4 py-2 bg-[#1e3a5f] hover:bg-[#172e4c] text-white text-sm font-medium rounded-lg"
        >
          {showForm ? 'Cancel' : '+ Add Employee'}
        </button>
      </div>

      {error && <div role="alert" className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">{error}</div>}
      {success && <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-sm text-emerald-700">{success}</div>}

      {showForm && (
        <form onSubmit={handleCreate} className="card-surface p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <input required placeholder="Full Name" value={form.fullName} onChange={(e) => setForm((p) => ({ ...p, fullName: e.target.value }))} className="px-3 py-2 border border-slate-300 rounded-lg text-sm" />
          <input required type="email" placeholder="Work Email" value={form.email} onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))} className="px-3 py-2 border border-slate-300 rounded-lg text-sm" />
          <input placeholder="Designation" value={form.designation} onChange={(e) => setForm((p) => ({ ...p, designation: e.target.value }))} className="px-3 py-2 border border-slate-300 rounded-lg text-sm" />
          <select value={form.department} onChange={(e) => setForm((p) => ({ ...p, department: e.target.value }))} className="px-3 py-2 border border-slate-300 rounded-lg text-sm">
            <option value="">Department (optional)</option>
            {departments.map((d) => <option key={d._id} value={d._id}>{d.name}</option>)}
          </select>
          {isAdmin && (
            <>
              <input type="number" min="0" placeholder="Basic Salary (INR)" value={form.basic} onChange={(e) => setForm((p) => ({ ...p, basic: e.target.value }))} className="px-3 py-2 border border-slate-300 rounded-lg text-sm" />
              <input type="number" min="0" placeholder="HRA (INR)" value={form.hra} onChange={(e) => setForm((p) => ({ ...p, hra: e.target.value }))} className="px-3 py-2 border border-slate-300 rounded-lg text-sm" />
            </>
          )}
          <div className="sm:col-span-2 lg:col-span-3 flex justify-end">
            <button type="submit" className="px-4 py-2 bg-[#1e3a5f] text-white text-sm rounded-lg hover:bg-[#172e4c]">Save Employee</button>
          </div>
        </form>
      )}

      <div className="card-surface overflow-x-auto">
        {loading ? (
          <div className="p-6 text-sm text-slate-500">Loading employees...</div>
        ) : employees.length === 0 ? (
          <div className="p-6 text-sm text-slate-500 text-center">No employees found.</div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 text-left">Employee</th>
                <th className="px-4 py-3 text-left">ID</th>
                <th className="px-4 py-3 text-left">Department</th>
                {isAdmin && <th className="px-4 py-3 text-left">Basic</th>}
                <th className="px-4 py-3 text-left">Status</th>
                <th className="px-4 py-3 text-right">Profile</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {employees.map((emp) => (
                <tr key={emp._id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900">{emp.fullName}</div>
                    <div className="text-xs text-slate-500">{emp.email}</div>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-600 whitespace-nowrap">{emp.employeeId}</td>
                  <td className="px-4 py-3 text-slate-700">{emp.department?.name || 'Unassigned'}</td>
                  {isAdmin && <td className="px-4 py-3 text-slate-700">{formatINR(emp.salary?.basic)}</td>}
                  <td className="px-4 py-3">
                    <span className={`px-2 py-0.5 text-xs rounded-full capitalize font-medium ${emp.employmentStatus === 'active' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                      {emp.employmentStatus}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link to={`/employees/${emp._id}`} className="text-[#1e3a5f] font-medium hover:underline">View</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};

export default EmployeeList;
