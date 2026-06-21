import React, { useState, useEffect } from 'react';
import { db, addToSyncQueue } from '../../db';
import { useToast } from '../../Components/Toast';

const EXPENSE_CATEGORIES = [
  'Labour Wages',
  'Caretaker Salary',
  'Tree Purchase',
  'Courier & Postage',
  'Tools & Equipment',
  'Contracts & Legal',
  'Food & Water',
  'Hotel & Accommodation',
  'Travel & Transport',
  'Generator & Fuel',
  'Other',
];

export default function Expenses() {
  const { showToast } = useToast();
  const [entryType, setEntryType] = useState('expense'); // expense | other_expense | transaction
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [category, setCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [saving, setSaving] = useState(false);
  const [recentExpenses, setRecentExpenses] = useState([]);

  const loadRecentExpenses = async () => {
    try {
      const queue = await db.syncQueue.where('type').equals('expense').toArray();
      const history = await db.activityLog.where('type').equals('expense').toArray();

      const combined = [
        ...queue.map(q => ({ ...q, source: 'queue' })),
        ...history.map(h => ({ ...h, source: 'history' }))
      ];

      combined.sort((a, b) => b.timestamp - a.timestamp);
      setRecentExpenses(combined.slice(0, 5));
    } catch (err) {
      console.error('Failed to load recent expenses:', err);
    }
  };

  useEffect(() => {
    loadRecentExpenses();
    const interval = setInterval(loadRecentExpenses, 3000);
    return () => clearInterval(interval);
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!amount || parseFloat(amount) <= 0) {
      showToast('Please enter a valid amount', 'error');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        date,
        description: entryType === 'transaction' 
          ? `Credit: ${description}`
          : `${category} - ${description}`,
        type: entryType,
        amount: parseFloat(amount)
      };

      await addToSyncQueue('expense', payload);
      showToast('Expense queued offline successfully!', 'success');

      // Reset form
      setDescription('');
      setAmount('');
      loadRecentExpenses();
    } catch (err) {
      console.error(err);
      showToast('Failed to queue expense', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fade-in px-4">
      {/* Balance Summary Card */}
      <div className="expense-summary mt-4">
        <div className="expense-total-label">PLANTATION BALANCE LEDGER</div>
        <div className="expense-total">৳ Cash</div>
        <p className="text-[11px] text-text-secondary mt-1">
          Appended rows will automatically calculate the running balance.
        </p>
      </div>

      {/* Entry Type selector pills */}
      <div className="flex gap-1 bg-bg-secondary p-1 rounded-lg border border-border mt-3">
        <button
          type="button"
          className={`flex-1 py-2 text-xs rounded-md font-semibold transition-all ${entryType === 'expense' ? 'bg-green-primary text-text-primary' : 'text-text-muted'}`}
          onClick={() => setEntryType('expense')}
        >
          Plot Expense
        </button>
        <button
          type="button"
          className={`flex-1 py-2 text-xs rounded-md font-semibold transition-all ${entryType === 'other_expense' ? 'bg-green-primary text-text-primary' : 'text-text-muted'}`}
          onClick={() => setEntryType('other_expense')}
        >
          Other Cost
        </button>
        <button
          type="button"
          className={`flex-1 py-2 text-xs rounded-md font-semibold transition-all ${entryType === 'transaction' ? 'bg-gold text-bg-primary' : 'text-text-muted'}`}
          onClick={() => setEntryType('transaction')}
        >
          Credit / Income
        </button>
      </div>

      {/* Expense Form */}
      <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-3">
        <div className="flex gap-2">
          <div className="flex-1">
            <label className="input-label">Date</label>
            <input
              type="date"
              className="input"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
            />
          </div>
          <div className="flex-1">
            <label className="input-label">Amount (BDT)</label>
            <input
              type="number"
              step="0.01"
              className="input"
              placeholder="e.g. 5000"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />
          </div>
        </div>

        {entryType !== 'transaction' && (
          <div className="input-group mb-0">
            <label className="input-label">Category</label>
            <select
              className="input"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              {EXPENSE_CATEGORIES.map(cat => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>
        )}

        <div className="input-group mb-0">
          <label className="input-label">Description / Details</label>
          <textarea
            className="input"
            rows="2"
            placeholder={
              entryType === 'transaction' 
                ? 'e.g. Investment from Partner, Courier payout' 
                : 'e.g. wages paid to 5 workers for weeding RS plot'
            }
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            required
          />
        </div>

        <button
          type="submit"
          className="btn btn-gold w-full h-12 font-bold"
          disabled={saving}
        >
          {saving ? <div className="spinner"></div> : 'Log Expense to Offline Queue'}
        </button>
      </form>

      {/* Recent expenses log list */}
      <div className="activity-list mt-4 px-0">
        <div className="section-header">
          <span className="section-title">Recent Expense Entries</span>
        </div>

        {recentExpenses.length === 0 ? (
          <div className="card text-center py-8 text-text-muted">
            <p className="text-xs">No recent expenses logged. Complete the form above to record costs.</p>
          </div>
        ) : (
          <div className="card p-0 overflow-hidden mb-6">
            {recentExpenses.map((log, idx) => (
              <div key={idx} className="activity-item px-4">
                <div className="activity-item-icon expense">
                  ৳
                </div>
                <div className="activity-item-info">
                  <div className="activity-item-name">{log.payload.description}</div>
                  <div className="activity-item-id">Date: {log.payload.date}</div>
                </div>
                <div className="text-right flex flex-col items-end gap-1">
                  <span className={`font-semibold ${log.payload.type === 'transaction' ? 'text-green-bright' : 'text-red'}`}>
                    {log.payload.type === 'transaction' ? '+' : '-'} ৳{log.payload.amount}
                  </span>
                  <span className={`badge ${log.source === 'history' ? 'badge-green' : 'badge-amber'}`}>
                    {log.source === 'history' ? 'synced' : 'pending'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
