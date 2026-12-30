import { useEffect, useState, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';

const Attendance = () => {
  const { user } = useAuth();
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const fetchRecords = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/attendance');
      setRecords(data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load attendance');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchRecords(); }, [fetchRecords]);

  const act = async (endpoint, label) => {
    setError('');
    setMessage('');
    try {
      await api.post(endpoint, {});
      setMessage(label);
      fetchRecords();
    } catch (err) {
      setError(err.response?.data?.message || 'Action failed');
    }
  };

  return (
    <div className="space-y-5">
      <div className="card-surface p-5 flex flex-wrap justify-between items-center gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Daily Attendance</h2>
          <p className="text-xs text-slate-500">
            {user?.employeeId ? 'Record your check-in and check-out for today.' : 'Admin account has no linked employee record; showing team logs.'}
          </p>
        </div>
        {user?.employeeId && (
          <div className="flex gap-2">
            <button type="button" onClick={() => act('/attendance/check-in', 'Checked in successfully.')} className="px-4 py-2 bg-[#1e3a5f] text-white text-sm rounded-lg hover:bg-[#172e4c]">
              Check In
            </button>
            <button type="button" onClick={() => act('/attendance/check-out', 'Checked out successfully.')} className="px-4 py-2 bg-white border border-slate-300 text-slate-700 text-sm rounded-lg hover:bg-slate-50">
              Check Out
            </button>
          </div>
        )}
      </div>

      {error && <div role="alert" className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">{error}</div>}
      {message && <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-sm text-emerald-700">{message}</div>}

      <div className="card-surface overflow-x-auto">
        {loading ? (
          <div className="p-6 text-sm text-slate-500">Loading attendance...</div>
        ) : records.length === 0 ? (
          <div className="p-6 text-sm text-slate-500 text-center">No attendance logs yet.</div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 text-left">Employee</th>
                <th className="px-4 py-3 text-left">Date</th>
                <th className="px-4 py-3 text-left">Check In</th>
                <th className="px-4 py-3 text-left">Check Out</th>
                <th className="px-4 py-3 text-left">Hours</th>
                <th className="px-4 py-3 text-left">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {records.map((r) => (
                <tr key={r._id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-medium">{r.employee?.fullName || 'Employee'}</td>
                  <td className="px-4 py-3">{new Date(r.date).toLocaleDateString()}</td>
                  <td className="px-4 py-3">{r.checkIn ? new Date(r.checkIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}</td>
                  <td className="px-4 py-3">{r.checkOut ? new Date(r.checkOut).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}</td>
                  <td className="px-4 py-3">{r.workingHours ? `${r.workingHours}h` : '—'}</td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-0.5 text-xs rounded-full capitalize font-medium ${
                      r.status === 'present' ? 'bg-emerald-50 text-emerald-700'
                        : r.status === 'late' ? 'bg-amber-50 text-amber-700'
                        : r.status === 'leave' ? 'bg-sky-50 text-sky-700'
                        : 'bg-slate-100 text-slate-600'
                    }`}>{r.status}</span>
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

export default Attendance;
