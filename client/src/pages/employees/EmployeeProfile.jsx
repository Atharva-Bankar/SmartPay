import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import api, { formatINR, MONTHS } from '../../services/api';

const EmployeeProfile = () => {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    api.get(`/employees/${id}/profile`)
      .then((res) => { if (active) setData(res.data); })
      .catch((err) => { if (active) setError(err.response?.data?.message || 'Failed to load profile'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id]);

  if (loading) return <div className="text-sm text-slate-500 p-4">Loading profile...</div>;
  if (error) return <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">{error}</div>;
  const { employee, recentAttendance = [], recentLeave = [], recentPayroll = [] } = data;

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-xl font-bold text-slate-900">{employee.fullName}</h2>
          <p className="text-sm text-slate-500">
            {employee.employeeId} · {employee.designation} · {employee.department?.name || 'Unassigned'}
          </p>
        </div>
        <Link to="/employees" className="text-sm text-[#1e3a5f] hover:underline">Back to directory</Link>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="card-surface p-5 space-y-1 text-sm">
          <div className="text-xs font-semibold uppercase text-slate-500 mb-2">Contact</div>
          <div>{employee.email}</div>
          <div className="text-slate-600">{employee.phone || 'Phone not added'}</div>
          <div className="text-slate-600">{employee.address || 'Address not added'}</div>
        </div>
        <div className="card-surface p-5 space-y-1 text-sm">
          <div className="text-xs font-semibold uppercase text-slate-500 mb-2">Sample Salary Structure</div>
          {employee.salary ? (
            <>
              <div>Basic: {formatINR(employee.salary.basic)}</div>
              <div>HRA: {formatINR(employee.salary.hra)}</div>
              <div>Transport: {formatINR(employee.salary.transport)}</div>
            </>
          ) : (
            <div className="text-slate-500 text-xs">Restricted to administrators and the employee.</div>
          )}
        </div>
        <div className="card-surface p-5 space-y-1 text-sm">
          <div className="text-xs font-semibold uppercase text-slate-500 mb-2">Employment</div>
          <div className="capitalize">Status: <strong>{employee.employmentStatus}</strong></div>
          <div>Joined: {employee.joiningDate ? new Date(employee.joiningDate).toLocaleDateString() : '—'}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card-surface p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">Recent Attendance</h3>
          {recentAttendance.length === 0 ? <p className="text-sm text-slate-500">No records.</p> : (
            <div className="space-y-2 text-sm">
              {recentAttendance.map((a) => (
                <div key={a._id} className="flex justify-between py-1.5 border-b border-slate-100 last:border-0">
                  <span>{new Date(a.date).toLocaleDateString()}</span>
                  <span className="capitalize font-medium">{a.status} ({a.workingHours || 0}h)</span>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="card-surface p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">Recent Leave &amp; Sample Payroll</h3>
          {recentPayroll.map((p) => (
            <div key={p._id} className="flex justify-between py-1.5 text-sm border-b border-slate-100">
              <span>{MONTHS[p.month]} {p.year}</span>
              <span className="font-semibold text-[#1e3a5f]">{formatINR(p.netSalary)} ({p.status})</span>
            </div>
          ))}
          {recentLeave.map((l) => (
            <div key={l._id} className="flex justify-between py-1.5 text-sm border-b border-slate-100 last:border-0">
              <span className="capitalize">{l.leaveType} ({new Date(l.startDate).toLocaleDateString()})</span>
              <span className="capitalize text-slate-600">{l.status}</span>
            </div>
          ))}
          {recentPayroll.length === 0 && recentLeave.length === 0 && <p className="text-sm text-slate-500">No records.</p>}
        </div>
      </div>
    </div>
  );
};

export default EmployeeProfile;
