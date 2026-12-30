import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import api, { formatINR, MONTHS } from '../../services/api';

const Payroll = () => {
  const { hasRole } = useAuth();
  const isAdmin = hasRole('admin');
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth());
  const [year, setYear] = useState(now.getFullYear());
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const fetchPayroll = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/payroll', { params: { month, year } });
      setRecords(data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load payroll');
    } finally {
      setLoading(false);
    }
  }, [month, year]);

  useEffect(() => { fetchPayroll(); }, [fetchPayroll]);

  const handleGenerate = async () => {
    setError('');
    setMessage('');
    try {
      const { data } = await api.post('/payroll/generate', { month, year });
      setMessage(data.message);
      fetchPayroll();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to generate payroll');
    }
  };

  const handleMarkPaid = async (id) => {
    setError('');
    try {
      await api.put(`/payroll/${id}/pay`, {});
      setMessage('Payroll marked as paid.');
      fetchPayroll();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update status');
    }
  };

  return (
    <div className="space-y-5">
      <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800">
        <strong>Sample Calculations Only:</strong> Tax (5%/10%) and other deductions (8%) are illustrative demo formulas and do not represent verified legal or statutory payroll compliance.
      </div>

      <div className="card-surface p-4 flex flex-wrap justify-between items-center gap-3">
        <div className="flex flex-wrap gap-2">
          <select value={month} onChange={(e) => setMonth(Number(e.target.value))} className="px-3 py-2 border border-slate-300 rounded-lg text-sm">
            {MONTHS.map((m, idx) => <option key={m} value={idx}>{m}</option>)}
          </select>
          <input type="number" min="2000" max="2100" value={year} onChange={(e) => setYear(Number(e.target.value))} className="w-24 px-3 py-2 border border-slate-300 rounded-lg text-sm" />
        </div>
        {isAdmin && (
          <button type="button" onClick={handleGenerate} className="px-4 py-2 bg-[#1e3a5f] text-white text-sm font-medium rounded-lg hover:bg-[#172e4c]">
            Generate Sample Payroll
          </button>
        )}
      </div>

      {error && <div role="alert" className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">{error}</div>}
      {message && <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-sm text-emerald-700">{message}</div>}

      <div className="card-surface overflow-x-auto">
        {loading ? <div className="p-6 text-sm text-slate-500">Loading payroll...</div> : records.length === 0 ? (
          <div className="p-6 text-sm text-slate-500 text-center">No payroll records for {MONTHS[month]} {year}.</div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 text-left">Employee</th>
                <th className="px-4 py-3 text-left">Gross</th>
                <th className="px-4 py-3 text-left">Deductions</th>
                <th className="px-4 py-3 text-left">Net (Sample)</th>
                <th className="px-4 py-3 text-left">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {records.map((r) => {
                const deductions = (r.taxDeduction || 0) + (r.otherDeductions || 0) + (r.unpaidLeaveDeduction || 0);
                return (
                  <tr key={r._id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <div className="font-medium">{r.employee?.fullName || 'Employee'}</div>
                      <div className="text-xs text-slate-500">{r.employee?.department?.name || 'Unassigned'}</div>
                    </td>
                    <td className="px-4 py-3">{formatINR(r.grossSalary)}</td>
                    <td className="px-4 py-3 text-slate-600">{formatINR(deductions)}</td>
                    <td className="px-4 py-3 font-semibold text-[#1e3a5f]">{formatINR(r.netSalary)}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 text-xs rounded-full capitalize font-medium ${r.status === 'paid' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                        {r.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right space-x-3 whitespace-nowrap">
                      <Link to={`/payslip/${r._id}`} className="inline-block text-xs font-medium text-[#1e3a5f] hover:underline whitespace-nowrap">Payslip / PDF</Link>
                      {isAdmin && r.status !== 'paid' && (
                        <button type="button" onClick={() => handleMarkPaid(r._id)} className="inline-block text-xs font-medium text-emerald-700 hover:underline whitespace-nowrap">Mark Paid</button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};

export default Payroll;
