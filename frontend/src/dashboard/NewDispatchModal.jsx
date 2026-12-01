import { useEffect, useState } from 'react';

const defaultInstructions = alert => {
  const agent = alert?.agent;
  const place = agent?.place || agent?.zone;
  return `URGENT float transfer for ${agent?.name || 'the selected agent'}${place ? ` (${place})` : ''}. Please contact the agent now, confirm the amount needed, arrange the transfer as soon as possible, and record the actual amount delivered in the app.`;
};

export function NewDispatchModal({ alerts = [], initialAlertId = '', apiFetch, onClose, onCreated }) {
  const openAlerts = alerts.filter(item => item.state === 'open');
  const first = openAlerts.find(item => item._id === initialAlertId) || openAlerts[0];
  const [alertId, setAlertId] = useState(first?._id || '');
  const [amount, setAmount] = useState('');
  const [instructions, setInstructions] = useState(() => defaultInstructions(first));
  const [options, setOptions] = useState([]);
  const [distributorId, setDistributorId] = useState('');
  const [loadingOptions, setLoadingOptions] = useState(false);
  const [optionsError, setOptionsError] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!alertId) return undefined;
    let cancelled = false;
    setLoadingOptions(true);
    setOptionsError('');
    setOptions([]);
    setDistributorId('');
    apiFetch(`/api/dispatch-options?alertId=${encodeURIComponent(alertId)}`)
      .then(async res => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw Error(data.error || 'Unable to load nearby distributors.');
        if (!cancelled) {
          setOptions(data.options || []);
          if (!(data.options || []).length) setOptionsError('No on-duty distributor is within range right now.');
        }
      })
      .catch(err => { if (!cancelled) setOptionsError(err.message); })
      .finally(() => { if (!cancelled) setLoadingOptions(false); });
    return () => { cancelled = true; };
  }, [alertId, apiFetch]);

  const selectAlert = id => {
    setAlertId(id);
    setInstructions(defaultInstructions(openAlerts.find(item => item._id === id)));
  };

  const submit = async event => {
    event.preventDefault();
    const approved = Number(amount);
    if (!alertId) return setError('Choose a support request to dispatch.');
    if (!Number.isFinite(approved) || approved <= 0 || Math.round(approved * 100) / 100 !== approved) {
      return setError('Enter a positive approved float amount with no more than two decimal places.');
    }
    setSaving(true);
    setError('');
    try {
      const body = { instructions: instructions.trim(), approvedFloatAmount: approved };
      if (distributorId) body.distributorId = distributorId;
      const res = await apiFetch(`/api/alerts/${alertId}/dispatch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw Error(data.error || 'Unable to create dispatch.');
      onCreated(data);
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="New dispatch" onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
      <form className="modal" onSubmit={submit}>
        <button className="modal-close" type="button" aria-label="Close" onClick={onClose}>×</button>
        <h2>New dispatch</h2>
        <p>Choose an open support request, approve a float amount and assign a nearby distributor.</p>
        {!openAlerts.length ? <p>There are no open support requests to dispatch.</p> : <>
          <label htmlFor="nd-alert">Support request</label>
          <select id="nd-alert" value={alertId} onChange={event => selectAlert(event.target.value)}>
            {openAlerts.map(item => <option key={item._id} value={item._id}>{item.agent?.name || 'Agent'}{item.agent?.place || item.agent?.zone ? ` — ${item.agent.place || item.agent.zone}` : ''}</option>)}
          </select>
          <label htmlFor="nd-amount" style={{ marginTop: 12 }}>Approved float amount</label>
          <input id="nd-amount" type="number" min="0" step="0.01" inputMode="decimal" value={amount} onChange={event => setAmount(event.target.value)} placeholder="e.g. 50000" style={{ width: '100%', height: 37, border: '1px solid #e5eae4', borderRadius: 6, padding: '0 9px', fontSize: 12 }} />
          <label htmlFor="nd-distributor" style={{ marginTop: 12 }}>Distributor</label>
          <select id="nd-distributor" value={distributorId} onChange={event => setDistributorId(event.target.value)} disabled={loadingOptions}>
            <option value="">{loadingOptions ? 'Finding nearby distributors…' : 'Nearest available (automatic)'}</option>
            {options.map(option => <option key={option._id} value={option._id}>{option.name} — {Math.round(option.distanceMeters)} m</option>)}
          </select>
          {optionsError && <p style={{ color: '#b4564e', margin: '6px 0 0' }}>{optionsError}</p>}
          <label htmlFor="nd-instructions" style={{ marginTop: 12 }}>Instructions</label>
          <textarea id="nd-instructions" rows={4} maxLength={500} value={instructions} onChange={event => setInstructions(event.target.value)} style={{ width: '100%', border: '1px solid #e5eae4', borderRadius: 6, padding: 9, fontSize: 12, font: 'inherit' }} />
          {error && <p style={{ color: '#b4564e', margin: '8px 0 0' }} role="alert">{error}</p>}
          <button className="primary-button modal-submit" type="submit" disabled={saving || loadingOptions || !options.length}>{saving ? 'Creating…' : 'Create dispatch'}</button>
        </>}
      </form>
    </div>
  );
}
