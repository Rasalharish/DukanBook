import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { usePermission, PERMISSIONS } from '../hooks/usePermission';
import { useToast } from '../hooks/useToast';

const API_BASE = import.meta.env.VITE_API_URL || '';

export default function StoresPage() {
  const { token, activeStore, switchStore } = useAuth();
  const canManageStores = usePermission(PERMISSIONS.MANAGE_STORES);
  const { showToast } = useToast();
  
  const [stores, setStores] = useState([]);
  const [loading, setLoading] = useState(true);
  
  const [isAdding, setIsAdding] = useState(false);
  const [newStoreName, setNewStoreName] = useState('');
  const [newStorePhone, setNewStorePhone] = useState('');

  useEffect(() => {
    fetchStores();
  }, []);

  const fetchStores = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/stores`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setStores(data);
      }
    } catch (err) {
      console.error('Failed to fetch stores', err);
    } finally {
      setLoading(false);
    }
  };

  const handleAddStore = async (e) => {
    e.preventDefault();
    try {
      const res = await fetch(`${API_BASE}/api/stores`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ name: newStoreName, phone: newStorePhone })
      });
      
      if (res.ok) {
        showToast('Store created successfully');
        setIsAdding(false);
        setNewStoreName('');
        setNewStorePhone('');
        fetchStores();
      } else {
        const err = await res.json();
        showToast(err.error || 'Failed to create store', 'error');
      }
    } catch (err) {
      showToast('Network error', 'error');
    }
  };

  if (loading) return <div className="p-4 text-center">Loading stores...</div>;

  return (
    <div className="p-4 pb-24 max-w-lg mx-auto">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-[var(--text-primary)]">Stores</h1>
        {canManageStores && (
          <button 
            onClick={() => setIsAdding(true)}
            className="btn btn-primary px-4 py-2 text-sm"
          >
            Add Store
          </button>
        )}
      </div>

      {isAdding && (
        <form onSubmit={handleAddStore} className="card p-4 mb-6">
          <h3 className="font-semibold mb-4">Add New Store</h3>
          <div className="space-y-4">
            <div>
              <label className="block text-sm mb-1 text-[var(--text-secondary)]">Store Name</label>
              <input
                required
                type="text"
                className="input-field w-full"
                value={newStoreName}
                onChange={e => setNewStoreName(e.target.value)}
                placeholder="e.g. Branch 2"
              />
            </div>
            <div>
              <label className="block text-sm mb-1 text-[var(--text-secondary)]">Phone Number</label>
              <input
                type="tel"
                className="input-field w-full"
                value={newStorePhone}
                onChange={e => setNewStorePhone(e.target.value)}
                placeholder="Optional"
              />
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
        {stores.map(store => (
          <div key={store.id} className={`card p-4 flex items-center justify-between ${store.id === activeStore ? 'border-2 border-[var(--primary)]' : ''}`}>
            <div>
              <h3 className="font-semibold text-lg">{store.name}</h3>
              <p className="text-sm text-[var(--text-secondary)]">{store.phone || 'No phone set'}</p>
              {store.id === activeStore && (
                <span className="text-xs bg-[var(--primary-light)] text-[var(--primary)] px-2 py-1 rounded mt-2 inline-block font-medium">
                  Current Store
                </span>
              )}
            </div>
            {store.id !== activeStore && (
              <button
                onClick={() => switchStore(store.id)}
                className="btn px-4 py-2 text-sm"
              >
                Switch
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
