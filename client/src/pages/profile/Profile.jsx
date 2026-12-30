import { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';

const Profile = () => {
  const { user, updateProfile, changePassword } = useAuth();
  const [form, setForm] = useState({ name: '', email: '' });
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    if (user) setForm({ name: user.name || '', email: user.email || '' });
  }, [user]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setMsg(''); setErr('');
    try {
      await updateProfile(form);
      setMsg('Profile updated.');
    } catch (error) {
      setErr(error.response?.data?.message || error.message || 'Failed to update profile');
    }
  };

  const handlePassword = async (e) => {
    e.preventDefault();
    setMsg(''); setErr('');
    if (pw.newPassword !== pw.confirmPassword) return setErr('New passwords do not match');
    try {
      await changePassword({ currentPassword: pw.currentPassword, newPassword: pw.newPassword });
      setPw({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setMsg('Password changed successfully.');
    } catch (error) {
      setErr(error.response?.data?.message || error.message || 'Failed to change password');
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      {err && <div role="alert" className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">{err}</div>}
      {msg && <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-sm text-emerald-700">{msg}</div>}

      <form onSubmit={handleSaveProfile} className="card-surface p-6 space-y-4">
        <h2 className="text-base font-semibold text-slate-900">Account Details</h2>
        <div className="text-xs text-slate-500">Role: <strong className="capitalize">{user?.role}</strong> {user?.employeeCode ? `· ID: ${user.employeeCode}` : ''}</div>
        <input required value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} placeholder="Full Name" className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" />
        <input required type="email" value={form.email} onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))} placeholder="Email" className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" />
        <button type="submit" className="px-4 py-2 bg-[#1e3a5f] text-white text-sm rounded-lg hover:bg-[#172e4c]">Save Changes</button>
      </form>

      <form onSubmit={handlePassword} className="card-surface p-6 space-y-4">
        <h2 className="text-base font-semibold text-slate-900">Change Password</h2>
        <input required type="password" value={pw.currentPassword} onChange={(e) => setPw((p) => ({ ...p, currentPassword: e.target.value }))} placeholder="Current password" className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" />
        <input required type="password" minLength={6} value={pw.newPassword} onChange={(e) => setPw((p) => ({ ...p, newPassword: e.target.value }))} placeholder="New password (6+ characters)" className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" />
        <input required type="password" value={pw.confirmPassword} onChange={(e) => setPw((p) => ({ ...p, confirmPassword: e.target.value }))} placeholder="Confirm new password" className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" />
        <button type="submit" className="px-4 py-2 bg-slate-800 text-white text-sm rounded-lg hover:bg-slate-900">Update Password</button>
      </form>
    </div>
  );
};

export default Profile;
