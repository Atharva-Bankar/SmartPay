import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { useAuth } from '../context/AuthContext';
import api, { formatINR, MONTHS } from '../services/api';

const StatCard = ({ label, value, sub, tone = 'text-slate-900' }) => (
  <div className="card-surface p-5">
    <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</div>
    <div className={`text-2xl font-bold mt-1.5 ${tone}`}>{value}</div>
    {sub && <div className="text-xs text-slate-500 mt-1">{sub}</div>}
  </div>
);

const Dashboard = () => {
  const { user, hasRole } = useAuth();
  const isAdmin = hasRole('admin');
  const isPrivileged = hasRole('admin', 'manager');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [todayAtt, setTodayAtt] = useState(null);
  const [payrollSummary, setPayrollSummary] = useState(null);
  const [leaveBalance, setLeaveBalance] = useState(null);
  const [myPayroll, setMyPayroll] = useState([]);
  const [myAtt, setMyAtt] = useState([]);

  useEffect(() => {
    let active = true;
    const now = new Date();
    const load = async () => {
      try {
        if (isPrivileged) {
          const [attRes, payRes] = await Promise.all([
            api.get('/attendance/today'),
            isAdmin
              ? api.get('/payroll/summary', { params: { month: now.getMonth(), year: now.getFullYear() } })
              : Promise.resolve({ data: null }),
          ]);
          if (active) {
            setTodayAtt(attRes.data);
            setPayrollSummary(payRes.data);
          }
        } else {
          const [balRes, payRes, attRes] = await Promise.all([
            api.get('/leaves/balance'),
            api.get('/payroll'),
            api.get('/attendance'),
          ]);
          if (active) {
            setLeaveBalance(balRes.data);
            setMyPayroll(payRes.data);
            setMyAtt(attRes.data);
          }
        }
      } catch (err) {
        if (active) setError(err.response?.data?.message || 'Failed to load dashboard data');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => { active = false; };
  }, [isAdmin, isPrivileged]);

  if (loading) return <div className="text-sm text-slate-500 p-4">Loading dashboard...</div>;
  if (error) return <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">{error}</div>;

  if (isPrivileged) {
    const attSum = todayAtt?.summary || {};
    const paySum = payrollSummary?.summary || {};
    const deptData = Object.entries(payrollSummary?.departmentBreakdown || {}).map(([name, d]) => ({
      department: name,
      Net: d.totalNet,
      Gross: d.totalGross,
    }));

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap justify-between items-center gap-3">
          <div>
            <h2 className="text-xl font-bold text-slate-900">Welcome back, {user?.name?.split(' ')[0]}</h2>
            <p className="text-sm text-slate-500">Live workforce overview for {MONTHS[new Date().getMonth()]} {new Date().getFullYear()}</p>
          </div>
          <div className="flex gap-2">
            <Link to="/employees" className="px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50">
              Manage Employees
            </Link>
            <Link to="/payroll" className="px-3.5 py-2 text-sm bg-[#1e3a5f] text-white rounded-lg hover:bg-[#172e4c]">
              Sample Payroll
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard label="Active Employees" value={attSum.totalEmployees ?? 0} sub="Linked HR directory" />
          <StatCard label="Present / Late Today" value={(attSum.presentToday || 0) + (attSum.lateToday || 0)} sub={`${attSum.attendancePercentage || 0}% attendance`} tone="text-emerald-700" />
          {isAdmin ? (
            <>
              <StatCard label="Sample Net Payroll" value={formatINR(paySum.totalNetSalary)} sub={`${paySum.totalEmployees || 0} employee(s) this month`} tone="text-[#1e3a5f]" />
              <StatCard label="Paid Payrolls" value={`${paySum.totalPaid || 0} / ${paySum.totalEmployees || 0}`} sub={`Deductions: ${formatINR(paySum.totalDeductions)}`} />
            </>
          ) : (
            <>
              <StatCard label="On Leave Today" value={attSum.onLeaveToday || 0} sub="Approved leave entries" tone="text-[#1e3a5f]" />
              <StatCard label="Avg Working Hours" value={`${attSum.avgWorkingHours || 0}h`} sub="Logged shifts today" />
            </>
          )}
        </div>

        <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800">
          Payroll figures shown are <strong>sample calculations</strong> for demonstration only and do not represent verified legal or statutory payroll compliance.
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {isAdmin && (
            <div className="lg:col-span-2 card-surface p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-4">Department Sample Payroll Breakdown</h3>
              {deptData.length === 0 ? (
                <div className="h-56 flex items-center justify-center text-sm text-slate-500">
                  No payroll records generated for this month yet.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height={240}>
                  <BarChart data={deptData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e4e8ee" />
                    <XAxis dataKey="department" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} tickFormatter={(v) => v >= 1000 ? `₹${Math.round(v / 1000)}k` : `₹${v}`} />
                    <Tooltip formatter={(v) => formatINR(v)} />
                    <Bar dataKey="Gross" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Net" fill="#1e3a5f" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          )}

          <div className={`${isAdmin ? '' : 'lg:col-span-3'} card-surface p-5 space-y-3`}>
            <h3 className="text-sm font-semibold text-slate-900">Today&apos;s Attendance</h3>
            {(todayAtt?.attendance || []).length === 0 ? (
              <p className="text-sm text-slate-500">No check-ins recorded yet today.</p>
            ) : (
              <div className="space-y-2">
                {todayAtt.attendance.slice(0, 6).map((a) => (
                  <div key={a._id} className="flex justify-between items-center text-sm py-2 border-b border-slate-100 last:border-0">
                    <div>
                      <div className="font-medium text-slate-800">{a.employee?.fullName || 'Employee'}</div>
                      <div className="text-xs text-slate-500">{a.employee?.department?.name || 'Unassigned'}</div>
                    </div>
                    <span className={`px-2 py-0.5 text-xs rounded-full capitalize font-medium ${
                      a.status === 'present' ? 'bg-emerald-50 text-emerald-700'
                        : a.status === 'late' ? 'bg-amber-50 text-amber-700'
                        : 'bg-slate-100 text-slate-600'
                    }`}>
                      {a.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Employee Dashboard
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Welcome, {user?.name?.split(' ')[0]}</h2>
          <p className="text-sm text-slate-500">
            Employee ID: {user?.employeeCode || 'Pending assignment'} · {user?.employee?.designation || 'Employee'}
          </p>
        </div>
        <div className="flex gap-2">
          <Link to="/attendance" className="px-3.5 py-2 text-sm bg-[#1e3a5f] text-white rounded-lg hover:bg-[#172e4c]">Check In / Out</Link>
          <Link to="/leave" className="px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50">Apply Leave</Link>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Casual Leave Left" value={leaveBalance?.casual?.remaining ?? 0} sub={`Used ${leaveBalance?.casual?.used ?? 0} of ${leaveBalance?.casual?.allocated ?? 12}`} />
        <StatCard label="Sick Leave Left" value={leaveBalance?.sick?.remaining ?? 0} sub={`Used ${leaveBalance?.sick?.used ?? 0} of ${leaveBalance?.sick?.allocated ?? 10}`} />
        <StatCard label="Logged Days" value={myAtt.length} sub="Recent attendance records" />
        <StatCard label="Latest Net (Sample)" value={myPayroll[0] ? formatINR(myPayroll[0].netSalary) : '—'} sub={myPayroll[0] ? `${MONTHS[myPayroll[0].month]} ${myPayroll[0].year}` : 'No payslip yet'} tone="text-[#1e3a5f]" />
      </div>

      <div className="card-surface p-5">
        <h3 className="text-sm font-semibold text-slate-900 mb-3">Recent Sample Payslips</h3>
        {myPayroll.length === 0 ? (
          <p className="text-sm text-slate-500">No payroll records available yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs uppercase text-slate-500 border-b border-slate-100">
                <tr>
                  <th className="py-2 text-left">Period</th>
                  <th className="py-2 text-left">Gross</th>
                  <th className="py-2 text-left">Net (Sample)</th>
                  <th className="py-2 text-left">Status</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {myPayroll.slice(0, 5).map((p) => (
                  <tr key={p._id}>
                    <td className="py-3 font-medium">{MONTHS[p.month]} {p.year}</td>
                    <td className="py-3">{formatINR(p.grossSalary)}</td>
                    <td className="py-3 font-semibold text-[#1e3a5f]">{formatINR(p.netSalary)}</td>
                    <td className="py-3 capitalize">{p.status}</td>
                    <td className="py-3 text-right">
                      <Link to={`/payslip/${p._id}`} className="text-[#1e3a5f] font-medium hover:underline">View</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default Dashboard;
