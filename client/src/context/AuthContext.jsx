import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api from '../services/api';

const AuthContext = createContext(null);

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem('smartpay_token')));

  const logout = useCallback(() => {
    localStorage.removeItem('smartpay_token');
    setUser(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    const { data } = await api.get('/auth/profile');
    setUser(data);
    return data;
  }, []);

  useEffect(() => {
    if (!localStorage.getItem('smartpay_token')) return;
    let active = true;
    api.get('/auth/profile')
      .then(({ data }) => { if (active) setUser(data); })
      .catch(() => { if (active) logout(); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [logout]);

  const login = async (email, password) => {
    try {
      const { data } = await api.post('/auth/login', { email, password });
      localStorage.setItem('smartpay_token', data.token);
      const profile = await refreshProfile();
      return profile;
    } catch (err) {
      if (!err.response) throw new Error('Unable to reach server. Please check your connection.');
      throw new Error(err.response?.data?.message || 'Invalid credentials');
    }
  };

  const register = async ({ name, email, password }) => {
    try {
      const { data } = await api.post('/auth/register', { name, email, password });
      localStorage.setItem('smartpay_token', data.token);
      const profile = await refreshProfile();
      return profile;
    } catch (err) {
      if (!err.response) throw new Error('Unable to reach server. Please check your connection.');
      throw new Error(err.response?.data?.message || 'Registration failed');
    }
  };

  const updateProfile = async (payload) => {
    const { data } = await api.put('/auth/profile', payload);
    await refreshProfile();
    return data;
  };

  const changePassword = async (payload) => {
    const { data } = await api.put('/auth/change-password', payload);
    return data;
  };

  const hasRole = (...roles) => Boolean(user && roles.includes(user.role));

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, refreshProfile, updateProfile, changePassword, hasRole }}>
      {children}
    </AuthContext.Provider>
  );
};
