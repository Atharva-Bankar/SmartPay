import { useEffect, useState } from 'react';
import api from '../../services/api';

const Notifications = () => {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api.get('/notifications')
      .then(({ data }) => { if (active) setItems(Array.isArray(data) ? data : data.notifications || []); })
      .catch(() => { if (active) setError('Failed to load notifications'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  if (loading) return <div className="text-sm text-slate-500 p-4">Loading notifications...</div>;
  if (error) return <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">{error}</div>;

  return (
    <div className="card-surface divide-y divide-slate-100">
      {items.length === 0 ? (
        <div className="p-6 text-sm text-slate-500 text-center">You&apos;re all caught up — no notifications yet.</div>
      ) : (
        items.map((n) => (
          <div key={n._id} className="p-4 flex justify-between items-start gap-4">
            <div>
              <div className="text-sm font-semibold text-slate-900">{n.title || 'Update'}</div>
              <div className="text-sm text-slate-600 mt-0.5">{n.message}</div>
            </div>
            <span className="text-xs text-slate-400 whitespace-nowrap">
              {n.createdAt ? new Date(n.createdAt).toLocaleDateString() : ''}
            </span>
          </div>
        ))
      )}
    </div>
  );
};

export default Notifications;
