import { useState } from 'react';
import { Dashboard } from '@/components/Dashboard';
import { AddVehicleModal } from '@/components/AddVehicleModal';

export function App() {
  const [showAddModal, setShowAddModal] = useState(false);
  return (
    <div className="app">
      <header className="app-header">
        <div className="header-left"><h1 className="app-title">Vehicle Scout</h1><span className="app-subtitle">Vehicle Interest Report</span></div>
        <div className="header-right"><button className="add-vehicle-btn" onClick={() => setShowAddModal(true)}>+ Add Vehicle</button></div>
      </header>
      <main className="app-main"><Dashboard /></main>
      <AddVehicleModal isOpen={showAddModal} onClose={() => setShowAddModal(false)} />
      <footer className="app-footer"><p>Vehicle Scout — Personal vehicle research tool. Data sourced from official Copart sales CSV and user-provided IAA listings. No credentials required.</p></footer>
    </div>
  );
}
