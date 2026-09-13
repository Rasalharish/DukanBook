import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { usePermission, PERMISSIONS } from '../hooks/usePermission';

const API_BASE = import.meta.env.VITE_API_URL || '';

export default function AuditLogPage() {
  const { token, activeStore } = useAuth();
  const canViewLogs = usePermission(PERMISSIONS.VIEW_AUDIT_LOGS);
  
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (canViewLogs) {
      fetchLogs();
    }
  }, [activeStore]);

  const fetchLogs = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/stores/${activeStore}/audit?limit=100`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setLogs(data);
      }
    } catch (err) {
      console.error('Failed to fetch audit logs', err);
    } finally {
      setLoading(false);
    }
  };

  if (!canViewLogs) {
    return <div className="p-4 text-center text-red-500 mt-10">You do not have permission to view audit logs.</div>;
  }

  if (loading) return <div className="p-4 text-center">Loading audit logs...</div>;

  return (
    <div className="p-4 pb-24 max-w-2xl mx-auto">
      <h1 className="text-2xl font-bold text-[var(--text-primary)] mb-6">Audit Logs</h1>
      
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-color)] bg-[var(--bg-secondary)]">
                <th className="p-3 text-sm font-semibold">Time</th>
                <th className="p-3 text-sm font-semibold">User</th>
                <th className="p-3 text-sm font-semibold">Action</th>
                <th className="p-3 text-sm font-semibold">Entity</th>
                <th className="p-3 text-sm font-semibold">Details</th>
              </tr>
            </thead>
            <tbody>
              {logs.length === 0 ? (
                <tr>
                  <td colSpan="5" className="p-4 text-center text-[var(--text-secondary)]">No logs found</td>
                </tr>
              ) : (
                logs.map(log => (
                  <tr key={log.id} className="border-b border-[var(--border-color)] last:border-0 hover:bg-[var(--bg-secondary)] transition-colors">
                    <td className="p-3 text-xs text-[var(--text-secondary)] whitespace-nowrap">
                      {new Date(log.created_at).toLocaleString()}
                    </td>
                    <td className="p-3 text-sm font-medium">{log.staff_name || 'System'}</td>
                    <td className="p-3 text-sm">
                      <span className={`px-2 py-1 rounded text-xs capitalize ${
                        log.action === 'CREATE' ? 'bg-green-100 text-green-700' :
                        log.action === 'UPDATE' ? 'bg-blue-100 text-blue-700' :
                        log.action === 'DELETE' ? 'bg-red-100 text-red-700' :
                        'bg-gray-100 text-gray-700'
                      }`}>
                        {log.action}
                      </span>
                    </td>
                    <td className="p-3 text-sm capitalize">{log.entity.replace('_', ' ')}</td>
                    <td className="p-3 text-xs text-[var(--text-secondary)] max-w-xs truncate" title={log.details ? JSON.stringify(log.details) : ''}>
                      {log.details ? 'View Details' : '-'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
