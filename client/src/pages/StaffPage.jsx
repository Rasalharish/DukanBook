import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { usePermission, PERMISSIONS } from '../hooks/usePermission';
import { useToast } from '../hooks/useToast';

const API_BASE = import.meta.env.VITE_API_URL || '';

export default function StaffPage() {
  const { token, activeStore } = useAuth();
  const canManageStaff = usePermission(PERMISSIONS.MANAGE_STAFF);
  const { showToast } = useToast();
  
  const [staff, setStaff] = useState([]);
  const [loading, setLoading] = useState(true);
  
  const [isAdding, setIsAdding] = useState(false);
  const [newStaff, setNewStaff] = useState({ name: '', phone: '', role: 'cashier' });

  useEffect(() => {
    fetchStaff();
  }, [activeStore]);

  const fetchStaff = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/stores/${activeStore}/staff`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setStaff(data);
      }
    } catch (err) {
      console.error('Failed to fetch staff', err);
    } finally {
      setLoading(false);
    }
  };

  const handleAddStaff = async (e) => {
    e.preventDefault();
    try {
      const res = await fetch(`${API_BASE}/api/stores/${activeStore}/staff`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(newStaff)
      });
      
      if (res.ok) {
        showToast('Staff added successfully');
        setIsAdding(false);
        setNewStaff({ name: '', phone: '', role: 'cashier' });
        fetchStaff();
      } else {
        const err = await res.json();
        showToast(err.error || 'Failed to add staff', 'error');
      }
    } catch (err) {
      showToast('Network error', 'error');
    }
  };

  const toggleStaffStatus = async (staffId, currentStatus) => {
    try {
      const res = await fetch(`${API_BASE}/api/stores/${activeStore}/staff/${staffId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ is_active: currentStatus === 1 ? 0 : 1 })
      });
      if (res.ok) {
        fetchStaff();
        showToast(`Staff account ${currentStatus === 1 ? 'disabled' : 'enabled'}`);
      }
    } catch (err) {
      showToast('Failed to update status', 'error');
    }
  };

  if (loading) return <div className="p-4 text-center">Loading staff...</div>;

  if (!canManageStaff) {
    return <div className="p-4 text-center text-red-500 mt-10">You do not have permission to manage staff.</div>;
  }

  return (
    <div className="p-4 pb-24 max-w-lg mx-auto">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-[var(--text-primary)]">Staff</h1>
        <button 
          onClick={() => setIsAdding(true)}
          className="btn btn-primary px-4 py-2 text-sm"
        >
          Add Staff
        </button>
      </div>

      {isAdding && (
        <form onSubmit={handleAddStaff} className="card p-4 mb-6">
          <h3 className="font-semibold mb-4">Add New Staff</h3>
          <div className="space-y-4">
            <div>
              <label className="block text-sm mb-1 text-[var(--text-secondary)]">Name</label>
              <input
                required
                type="text"
                className="input-field w-full"
                value={newStaff.name}
                onChange={e => setNewStaff({ ...newStaff, name: e.target.value })}
                placeholder="e.g. Rahul"
              />
            </div>
            <div>
              <label className="block text-sm mb-1 text-[var(--text-secondary)]">Phone Number</label>
              <input
                required
                type="tel"
                className="input-field w-full"
                value={newStaff.phone}
                onChange={e => setNewStaff({ ...newStaff, phone: e.target.value })}
                placeholder="Required for login"
              />
            </div>
            <div>
              <label className="block text-sm mb-1 text-[var(--text-secondary)]">Role</label>
              <select
                className="input-field w-full"
                value={newStaff.role}
                onChange={e => setNewStaff({ ...newStaff, role: e.target.value })}
              >
                <option value="cashier">Cashier</option>
                <option value="manager">Manager</option>
              </select>
            </div>
            <div className="flex gap-2 justify-end mt-4">
              <button 
                type="button" 
                className="btn px-4"
                onClick={() => setIsAdding(false)}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary px-4">
                Save
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="space-y-3">
        {staff.map(member => (
          <div key={member.id} className={`card p-4 flex items-center justify-between ${member.is_active ? '' : 'opacity-60'}`}>
            <div>
              <h3 className="font-semibold text-lg flex items-center gap-2">
                {member.name}
                <span className="text-xs bg-[var(--bg-secondary)] px-2 py-0.5 rounded capitalize">
                  {member.role}
                </span>
              </h3>
              <p className="text-sm text-[var(--text-secondary)]">{member.phone}</p>
              {member.last_login && (
                <p className="text-xs text-[var(--text-secondary)] mt-1">
                  Last login: {new Date(member.last_login).toLocaleString()}
                </p>
              )}
            </div>
            {member.role !== 'owner' && (
              <button
                onClick={() => toggleStaffStatus(member.id, member.is_active)}
                className={`btn px-3 py-1.5 text-sm ${member.is_active ? 'text-red-500 bg-red-500/10' : 'text-green-500 bg-green-500/10'}`}
              >
                {member.is_active ? 'Disable' : 'Enable'}
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
