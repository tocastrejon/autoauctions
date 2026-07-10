import { useState, useRef } from 'react';
import { useVehicleStore } from '@/services/vehicle-store';

type AddMode = 'url' | 'manual' | 'csv' | 'paste' | null;

interface Props { isOpen: boolean; onClose: () => void; }

export function AddVehicleModal({ isOpen, onClose }: Props) {
  const [mode, setMode] = useState<AddMode>(null);
  const [url, setUrl] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const addCopartFromUrl = useVehicleStore((s) => s.addCopartFromUrl);
  const addIAAFromUrl = useVehicleStore((s) => s.addIAAFromUrl);
  const importCopartCsv = useVehicleStore((s) => s.importCopartCsv);
  const addIAAFromPastedContent = useVehicleStore((s) => s.addIAAFromPastedContent);
  const [pasteContent, setPasteContent] = useState('');
  const [manualData, setManualData] = useState({
    source: 'iaa' as 'copart' | 'iaa', stockNumber: '', year: '', make: '', model: '', trim: '',
    odometer: '', titleType: '', primaryDamage: '', secondaryDamage: '', runAndDrive: '',
    keyStatus: '', currentBid: '', buyNowPrice: '', auctionDate: '', branch: '', location: '', userNotes: '',
  });

  if (!isOpen) return null;

  const reset = () => { setMode(null); setUrl(''); setMessage(''); setError(''); setManualData({ source: 'iaa', stockNumber: '', year: '', make: '', model: '', trim: '', odometer: '', titleType: '', primaryDamage: '', secondaryDamage: '', runAndDrive: '', keyStatus: '', currentBid: '', buyNowPrice: '', auctionDate: '', branch: '', location: '', userNotes: '' }); };
  const handleClose = () => { reset(); onClose(); };

  const handleUrlSubmit = () => {
    setError(''); setMessage('');
    if (!url.trim()) { setError('Please enter a URL'); return; }
    try {
      if (url.includes('copart.com')) { const v = addCopartFromUrl(url.trim()); setMessage(`Added Copart vehicle (Lot ${v.sourceId}).`); setUrl(''); }
      else if (url.includes('iaai.com')) { const v = addIAAFromUrl(url.trim()); setMessage(`Added IAA vehicle (Stock ${v.sourceId}).`); setUrl(''); }
      else { setError('URL must be from copart.com or iaai.com'); }
    } catch (err) { setError(err instanceof Error ? err.message : 'Failed to add vehicle'); }
  };

  const handleManualSubmit = () => {
    setError(''); setMessage('');
    if (!manualData.make && !manualData.stockNumber) { setError('Please enter at least a make or stock number'); return; }
    try {
      const store = useVehicleStore.getState();
      if (manualData.source === 'iaa') {
        store.addIAAFromManualEntry({ stockNumber: manualData.stockNumber, year: manualData.year, make: manualData.make, model: manualData.model, trim: manualData.trim, odometer: manualData.odometer, titleType: manualData.titleType, primaryDamage: manualData.primaryDamage, secondaryDamage: manualData.secondaryDamage, runAndDrive: manualData.runAndDrive, keyStatus: manualData.keyStatus, currentBid: manualData.currentBid, buyNowPrice: manualData.buyNowPrice, auctionDate: manualData.auctionDate, branch: manualData.branch, location: manualData.location, userNotes: manualData.userNotes });
      } else { store.addCopartFromUrl(`https://www.copart.com/lot/${manualData.stockNumber || 'unknown'}`); }
      setMessage('Vehicle added successfully!'); reset();
    } catch (err) { setError(err instanceof Error ? err.message : 'Failed to add vehicle'); }
  };

  const handleCsvImport = (event: React.ChangeEvent<HTMLInputElement>) => {
    setError(''); setMessage('');
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const content = e.target?.result as string;
      if (!content) { setError('Could not read file'); return; }
      try {
        const result = importCopartCsv(content);
        setMessage(`Import complete: ${result.added} new, ${result.updated} updated, ${result.unchanged} unchanged${result.errors.length > 0 ? `, ${result.errors.length} errors` : ''}`);
      } catch (err) { setError(err instanceof Error ? err.message : 'Failed to import CSV'); }
    };
    reader.onerror = () => setError('Failed to read file');
    reader.readAsText(file);
  };

  return (
    <div className="modal-overlay" onClick={handleClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header"><h2>Add Vehicle</h2><button className="modal-close" onClick={handleClose}>&times;</button></div>
        {message && <div className="message success">{message}</div>}
        {error && <div className="message error">{error}</div>}

        {mode === null && (
          <div className="add-mode-selector">
            <button className="mode-btn" onClick={() => setMode('url')}><span className="mode-icon">&#128279;</span><span className="mode-label">Paste URL</span><span className="mode-desc">Copart or IAA listing URL</span></button>
            <button className="mode-btn" onClick={() => setMode('manual')}><span className="mode-icon">&#9998;</span><span className="mode-label">Enter Details</span><span className="mode-desc">Manually enter vehicle information</span></button>
            <button className="mode-btn" onClick={() => setMode('csv')}><span className="mode-icon">&#128196;</span><span className="mode-label">Import CSV</span><span className="mode-desc">Import Copart sales CSV file</span></button>
            <button className="mode-btn" onClick={() => setMode('paste')}><span className="mode-icon">&#128203;</span><span className="mode-label">Paste Page Content</span><span className="mode-desc">Paste IAA or Copart search results</span></button>
          </div>
        )}

        {mode === 'url' && (
          <div className="add-form">
            <button className="back-btn" onClick={() => setMode(null)}>&larr; Back</button>
            <h3>Paste Vehicle URL</h3><p className="form-desc">Paste a Copart or IAA vehicle listing URL</p>
            <input type="url" className="form-input" placeholder="https://www.copart.com/lot/12345678 or https://www.iaai.com/VehicleDetail/12345678" value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && handleUrlSubmit()} />
            <button className="submit-btn" onClick={handleUrlSubmit}>Add Vehicle</button>
          </div>
        )}

        {mode === 'manual' && (
          <div className="add-form manual-form">
            <button className="back-btn" onClick={() => setMode(null)}>&larr; Back</button>
            <h3>Enter Vehicle Details</h3>
            <div className="form-grid">
              <div className="form-group"><label>Source</label><select className="form-input" value={manualData.source} onChange={(e) => setManualData({ ...manualData, source: e.target.value as 'copart' | 'iaa' })}><option value="iaa">IAA</option><option value="copart">Copart</option></select></div>
              <div className="form-group"><label>Stock/Lot Number</label><input className="form-input" placeholder="e.g. 12345678" value={manualData.stockNumber} onChange={(e) => setManualData({ ...manualData, stockNumber: e.target.value })} /></div>
              <div className="form-group"><label>Year</label><input className="form-input" placeholder="e.g. 2019" value={manualData.year} onChange={(e) => setManualData({ ...manualData, year: e.target.value })} /></div>
              <div className="form-group"><label>Make</label><input className="form-input" placeholder="e.g. Toyota" value={manualData.make} onChange={(e) => setManualData({ ...manualData, make: e.target.value })} /></div>
              <div className="form-group"><label>Model</label><input className="form-input" placeholder="e.g. Camry" value={manualData.model} onChange={(e) => setManualData({ ...manualData, model: e.target.value })} /></div>
              <div className="form-group"><label>Trim</label><input className="form-input" placeholder="e.g. SE" value={manualData.trim} onChange={(e) => setManualData({ ...manualData, trim: e.target.value })} /></div>
              <div className="form-group"><label>Odometer</label><input className="form-input" placeholder="e.g. 45000" value={manualData.odometer} onChange={(e) => setManualData({ ...manualData, odometer: e.target.value })} /></div>
              <div className="form-group"><label>Title Type</label><select className="form-input" value={manualData.titleType} onChange={(e) => setManualData({ ...manualData, titleType: e.target.value })}><option value="">Unknown</option><option value="clean">Clean</option><option value="salvage">Salvage</option><option value="rebuilt">Rebuilt</option><option value="flood">Flood</option><option value="parts_only">Parts Only</option><option value="certificate_of_destruction">Certificate of Destruction</option></select></div>
              <div className="form-group"><label>Primary Damage</label><input className="form-input" placeholder="e.g. Front End" value={manualData.primaryDamage} onChange={(e) => setManualData({ ...manualData, primaryDamage: e.target.value })} /></div>
              <div className="form-group"><label>Secondary Damage</label><input className="form-input" placeholder="e.g. Rear End" value={manualData.secondaryDamage} onChange={(e) => setManualData({ ...manualData, secondaryDamage: e.target.value })} /></div>
              <div className="form-group"><label>Run & Drive</label><select className="form-input" value={manualData.runAndDrive} onChange={(e) => setManualData({ ...manualData, runAndDrive: e.target.value })}><option value="">Unknown</option><option value="yes">Yes</option><option value="no">No</option></select></div>
              <div className="form-group"><label>Keys</label><select className="form-input" value={manualData.keyStatus} onChange={(e) => setManualData({ ...manualData, keyStatus: e.target.value })}><option value="">Unknown</option><option value="present">Present</option><option value="missing">Missing</option></select></div>
              <div className="form-group"><label>Current Bid ($)</label><input className="form-input" placeholder="e.g. 2500" value={manualData.currentBid} onChange={(e) => setManualData({ ...manualData, currentBid: e.target.value })} /></div>
              <div className="form-group"><label>Buy Now Price ($)</label><input className="form-input" placeholder="e.g. 5000" value={manualData.buyNowPrice} onChange={(e) => setManualData({ ...manualData, buyNowPrice: e.target.value })} /></div>
              <div className="form-group"><label>Auction Date</label><input className="form-input" type="date" value={manualData.auctionDate} onChange={(e) => setManualData({ ...manualData, auctionDate: e.target.value })} /></div>
              <div className="form-group"><label>Branch/Facility</label><input className="form-input" placeholder="e.g. Dallas" value={manualData.branch} onChange={(e) => setManualData({ ...manualData, branch: e.target.value })} /></div>
              <div className="form-group"><label>Location</label><input className="form-input" placeholder="e.g. TX - Dallas" value={manualData.location} onChange={(e) => setManualData({ ...manualData, location: e.target.value })} /></div>
              <div className="form-group full-width"><label>Notes</label><textarea className="form-input" placeholder="Any additional notes..." value={manualData.userNotes} onChange={(e) => setManualData({ ...manualData, userNotes: e.target.value })} /></div>
            </div>
            <button className="submit-btn" onClick={handleManualSubmit}>Add Vehicle</button>
          </div>
        )}

        {mode === 'csv' && (
          <div className="add-form">
            <button className="back-btn" onClick={() => setMode(null)}>&larr; Back</button>
            <h3>Import Copart CSV</h3><p className="form-desc">Select the official Copart sales CSV file. No login credentials required.</p>
            <div className="file-upload-area">
              <input ref={fileInputRef} type="file" accept=".csv,.txt" onChange={handleCsvImport} className="file-input" />
              <button className="upload-btn" onClick={() => fileInputRef.current?.click()}>Choose CSV File</button>
            </div>
          </div>
        )}
        {mode === 'paste' && (
          <div className="add-form">
            <button className="back-btn" onClick={() => setMode(null)}>&larr; Back</button>
            <h3>Paste Page Content</h3>
            <p className="form-desc">Copy all text from an IAA or Copart search results page (Cmd+A, Cmd+C) and paste it below.</p>
            <textarea
              className="form-input"
              style={{ minHeight: '200px', fontFamily: 'monospace', fontSize: '0.8rem' }}
              placeholder="Paste the full page content here..."
              value={pasteContent}
              onChange={(e) => setPasteContent(e.target.value)}
            />
            <button className="submit-btn" onClick={() => {
              setError(''); setMessage('');
              if (!pasteContent.trim()) { setError('Please paste some content'); return; }
              try {
                const result = addIAAFromPastedContent(pasteContent);
                if (result.added > 0) { setMessage('Found and added ' + result.added + ' vehicle' + (result.added > 1 ? 's' : '') + '!'); setPasteContent(''); }
                else { setError('Could not find vehicles. Try pasting the full page text.'); }
              } catch (err) { setError(err instanceof Error ? err.message : 'Failed to parse'); }
            }}>Parse Vehicles</button>
          </div>
        )}
      </div>
    </div>
  );
}
