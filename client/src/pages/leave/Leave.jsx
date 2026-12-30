import { useEffect, useState, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';

const Leave = () => {
  const { user, hasRole } = useAuth();
  const isPrivileged = hasRole('admin', 'manager');
  const [leaves, setLeaves] = useState([]);
  const [balance, setBalance] = useState(null);
  const [form, setForm] = useState({ leaveType: 'casual', startDate: '', endDate: '', reason: '' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const [leaveRes, balRes] = await Promise.all([api.get('/leaves'), api.get('/leaves/balance')]);
      setLeaves(leaveRes.data);
      setBalance(balRes.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load leaves');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  const handleApply = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      await api.post('/leaves', form);
      setForm({ leaveType: 'casual', startDate: '', endDate: '', reason: '' });
      setMessage('Leave request submitted.');
      fetchAll();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to submit leave request');
    }
  };

  const handleAction = async (id, status) => {
    setError('');
    try {
      await api.put(`/leaves/${id}`, { status });
      fetchAll();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update leave request');
    }
  };

  return (
    <div className="space-y-5">
      {balance && user?.employeeId && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {['casual', 'sick', 'earned', 'unpaid'].map((k) => (
            <div key={k} className="card-surface p-4">
              <div className="text-xs uppercase font-medium text-slate-500">{k}</div>
              <div className="text-xl font-bold text-slate-900 mt-1">{balance[k]?.remaining ?? 0}</div>
              <div className="text-xs text-slate-500">Used {balance[k]?.used ?? 0}</div>
            </div>
          ))}
        </div>
      )}

      {error && <div role="alert" className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">{error}</div>}
      {message && <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-sm text-emerald-700">{message}</div>}

      {user?.employeeId && (
        <form onSubmit={handleApply} className="card-surface p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Type</label>
            <select value={form.leaveType} onChange={(e) => setForm((p) => ({ ...p, leaveType: e.target.value }))} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
              <option value="casual">Casual</option>
              <option value="sick">Sick</option>
              <option value="earned">Earned</option>
              <option value="unpaid">Unpaid</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Start</label>
            <input type="date" required value={form.startDate} onChange={(e) => setForm((p) => ({ ...p, startDate: e.target.value }))} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">End</label>
            <input type="date" required value={form.endDate} onChange={(e) => setForm((p) => ({ ...p, endDate: e.target.value }))} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Reason</label>
            <input type="text" required placeholder="Brief reason" value={form.reason} onChange={(e) => setForm((p) => ({ ...p, reason: e.target.value }))} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" />
          </div>
          <button type="submit" className="px-4 py-2 bg-[#1e3a5f] text-white text-sm rounded-lg hover:bg-[#172e4c]">Apply</button>
        </form>
      )}

      <div className="card-surface overflow-x-auto">
        {loading ? <div className="p-6 text-sm text-slate-500">Loading requests...</div> : leaves.length === 0 ? (
          <div className="p-6 text-sm text-slate-500 text-center">No leave requests found.</div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 text-left">Employee</th>
                <th className="px-4 py-3 text-left">Type</th>
                <th className="px-4 py-3 text-left">Dates</th>
                <th className="px-4 py-3 text-left">Reason</th>
                <th className="px-4 py-3 text-left">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {leaves.map((l) => (
                <tr key={l._id}>
                  <td className="px-4 py-3 font-medium">{l.employee?.fullName || 'Employee'}</td>
                  <td className="px-4 py-3 capitalize">{l.leaveType}</td>
                  <td className="px-4 py-3 text-xs">{new Date(l.startDate).toLocaleDateString()} – {new Date(l.endDate).toLocaleDateString()}</td>
                  <td className="px-4 py-3 text-slate-600">{l.reason}</td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-0.5 text-xs rounded-full capitalize font-medium ${
                      l.status === 'approved' ? 'bg-emerald-50 text-emerald-700'
                        : l.status === 'rejected' ? 'bg-red-50 text-red-700'
                        : 'bg-amber-50 text-amber-700'
                    }`}>{l.status}</span>
                  </td>
                  <td className="px-4 py-3 text-right space-x-2">
                    {isPrivileged && l.status === 'pending' && (
                      <>
                        <button type="button" onClick={() => handleAction(l._id, 'approved')} className="text-xs font-medium text-emerald-700 hover:underline">Approve</button>
                        <button type="button" onClick={() => handleAction(l._id, 'rejected')} className="text-xs font-medium text-red-700 hover:underline">Reject</button>
                      </>
                    )}
                    {!isPrivileged && l.status === 'pending' && (
                      <button type="button" onClick={() => handleAction(l._id, 'rejected')} className="text-xs font-medium text-red-700 hover:underline">Cancel</button>
                    )}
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

export default Leave;
