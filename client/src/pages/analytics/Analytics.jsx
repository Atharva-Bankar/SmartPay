import { useEffect, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, PieChart, Pie, Cell, Legend } from 'recharts';
import api, { formatINR, MONTHS } from '../../services/api';

const COLORS = ['#1e3a5f', '#0f766e', '#d97706', '#64748b', '#dc2626'];

const Analytics = () => {
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth());
  const [year, setYear] = useState(now.getFullYear());
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api.get('/analytics', { params: { month, year } })
      .then((res) => { if (active) setData(res.data); })
      .catch((err) => { if (active) setError(err.response?.data?.message || 'Failed to load analytics'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [month, year]);

  if (loading) return <div className="text-sm text-slate-500 p-4">Loading analytics...</div>;
  if (error) return <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">{error}</div>;

  const att = data?.analytics?.attendance || {};
  const pay = data?.analytics?.payroll || null;
  const pieData = [
    { name: 'Present', value: att.present || 0 },
    { name: 'Late', value: att.late || 0 },
    { name: 'Absent', value: att.absent || 0 },
    { name: 'Half Day', value: att.halfDay || 0 },
    { name: 'Leave', value: att.leave || 0 },
  ].filter((x) => x.value > 0);

  const deptPayroll = Object.entries(data?.analytics?.departmentPayroll || {}).map(([name, v]) => ({
    name,
    Net: v.totalNet,
    Gross: v.totalGross,
  }));

  return (
    <div className="space-y-6">
      <div className="card-surface p-4 flex flex-wrap justify-between items-center gap-3">
        <p className="text-sm text-slate-600">Real-time aggregations from MongoDB attendance &amp; sample payroll records.</p>
        <div className="flex gap-2">
          <select value={month} onChange={(e) => setMonth(Number(e.target.value))} className="px-3 py-2 border border-slate-300 rounded-lg text-sm">
            {MONTHS.map((m, idx) => <option key={m} value={idx}>{m}</option>)}
          </select>
          <input type="number" value={year} onChange={(e) => setYear(Number(e.target.value))} className="w-24 px-3 py-2 border border-slate-300 rounded-lg text-sm" />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card-surface p-5"><div className="text-xs uppercase text-slate-500">Active Employees</div><div className="text-2xl font-bold mt-1">{data?.analytics?.totalEmployees || 0}</div></div>
        <div className="card-surface p-5"><div className="text-xs uppercase text-slate-500">Attendance Rate</div><div className="text-2xl font-bold mt-1 text-emerald-700">{att.attendancePercentage || 0}%</div></div>
        <div className="card-surface p-5"><div className="text-xs uppercase text-slate-500">Avg Working Hours</div><div className="text-2xl font-bold mt-1">{att.avgWorkingHours || 0}h</div></div>
        <div className="card-surface p-5"><div className="text-xs uppercase text-slate-500">Sample Avg Net</div><div className="text-2xl font-bold mt-1 text-[#1e3a5f]">{pay ? formatINR(pay.averageSalary) : 'Restricted'}</div></div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card-surface p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-4">Attendance Distribution</h3>
          {pieData.length === 0 ? <div className="h-60 flex items-center justify-center text-sm text-slate-500">No attendance logged this month.</div> : (
            <ResponsiveContainer width="100%" height={260}>
              <PieChart>
                <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={55} outerRadius={90}>
                  {pieData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>
        <div className="card-surface p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-4">Department Sample Payroll</h3>
          {!pay ? (
            <div className="h-60 flex items-center justify-center text-sm text-slate-500 text-center px-4">
              Department payroll metrics are restricted to administrators.
            </div>
          ) : deptPayroll.length === 0 ? <div className="h-60 flex items-center justify-center text-sm text-slate-500">No payroll records this month.</div> : (
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={deptPayroll}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e4e8ee" />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} tickFormatter={(v) => v >= 1000 ? `₹${Math.round(v / 1000)}k` : `₹${v}`} />
                <Tooltip formatter={(v) => formatINR(v)} />
                <Bar dataKey="Gross" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Net" fill="#1e3a5f" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {data?.insights?.length > 0 && (
        <div className="card-surface p-5 space-y-2">
          <h3 className="text-sm font-semibold text-slate-900">Data-Driven Summary</h3>
          <ul className="list-disc list-inside text-sm text-slate-700 space-y-1">
            {data.insights.map((line, i) => <li key={i}>{line}</li>)}
          </ul>
          <p className="text-xs text-slate-500 pt-2">{data.disclaimer}</p>
        </div>
      )}
    </div>
  );
};

export default Analytics;
