import { useMemo } from 'react';
import { useVehicleStore } from '@/services/vehicle-store';
import { computeDashboard } from '@/services/dashboard-service';
import type { DashboardData, PriceChange, RiskFlag, MissingInfo } from '@/services/dashboard-service';
import type { Vehicle } from '@/models';

function VehicleCard({ vehicle }: { vehicle: Vehicle }) {
  const removeVehicle = useVehicleStore((s) => s.removeVehicle);
  const title = [vehicle.year, vehicle.make, vehicle.model, vehicle.trim].filter(Boolean).join(' ') || `Lot ${vehicle.sourceId}`;
  return (
    <div className="vehicle-card">
      <div className="vehicle-card-header">
        <span className={`source-badge source-${vehicle.source}`}>{vehicle.source.toUpperCase()}</span>
        <h4>{title}</h4>
      </div>
      <div className="vehicle-card-body">
        <div className="vehicle-detail-row"><span className="label">Lot/Stock:</span><span className="value">{vehicle.sourceId}</span></div>
        {vehicle.odometer !== null && <div className="vehicle-detail-row"><span className="label">Odometer:</span><span className="value">{vehicle.odometer.toLocaleString()} {vehicle.odometerUnit}</span></div>}
        {vehicle.titleType !== 'unknown' && <div className="vehicle-detail-row"><span className="label">Title:</span><span className="value">{vehicle.titleType.replace(/_/g, ' ')}</span></div>}
        {vehicle.primaryDamage && <div className="vehicle-detail-row"><span className="label">Damage:</span><span className="value">{vehicle.primaryDamage}</span></div>}
        {vehicle.currentBid !== null && <div className="vehicle-detail-row"><span className="label">Current Bid:</span><span className="value">${vehicle.currentBid.toLocaleString()}</span></div>}
        {vehicle.buyNowPrice !== null && <div className="vehicle-detail-row"><span className="label">Buy Now:</span><span className="value">${vehicle.buyNowPrice.toLocaleString()}</span></div>}
        {vehicle.auctionDate && <div className="vehicle-detail-row"><span className="label">Auction:</span><span className="value">{vehicle.auctionDate}</span></div>}
        {vehicle.location && <div className="vehicle-detail-row"><span className="label">Location:</span><span className="value">{vehicle.location}</span></div>}
        <div className="vehicle-card-footer">
          <span className="meta">First seen: {new Date(vehicle.firstSeen).toLocaleDateString()}</span>
          {vehicle.listingUrl && <a href={vehicle.listingUrl} target="_blank" rel="noopener noreferrer" className="listing-link">View Listing</a>}
          <button className="remove-btn" onClick={() => removeVehicle(vehicle.id)}>Remove</button>
        </div>
      </div>
    </div>
  );
}

function StatsBar({ data }: { data: DashboardData }) {
  return (
    <div className="stats-bar">
      <div className="stat"><span className="stat-value">{data.totalActive}</span><span className="stat-label">Active Vehicles</span></div>
      <div className="stat"><span className="stat-value">{data.totalCopart}</span><span className="stat-label">Copart</span></div>
      <div className="stat"><span className="stat-value">{data.totalIAA}</span><span className="stat-label">IAA</span></div>
      <div className="stat"><span className="stat-value">{data.newMatches.length}</span><span className="stat-label">New Today</span></div>
      <div className="stat"><span className="stat-value">{data.riskFlags.length}</span><span className="stat-label">Risk Flags</span></div>
    </div>
  );
}

function TopOpportunities({ vehicles }: { vehicles: Vehicle[] }) {
  if (vehicles.length === 0) return (<section className="dashboard-section"><h3>Top Opportunities</h3><p className="empty-state">Import a Copart CSV or add vehicles to see top opportunities.</p></section>);
  return (<section className="dashboard-section"><h3>Top Opportunities</h3><div className="vehicle-grid">{vehicles.map((v) => <VehicleCard key={v.id} vehicle={v} />)}</div></section>);
}

function NewMatches({ vehicles }: { vehicles: Vehicle[] }) {
  if (vehicles.length === 0) return null;
  return (<section className="dashboard-section"><h3>New Matches <span className="badge">{vehicles.length}</span></h3><div className="vehicle-grid">{vehicles.map((v) => <VehicleCard key={v.id} vehicle={v} />)}</div></section>);
}

function PriceChangesSection({ changes }: { changes: PriceChange[] }) {
  if (changes.length === 0) return null;
  return (
    <section className="dashboard-section">
      <h3>Price Changes <span className="badge">{changes.length}</span></h3>
      <div className="changes-list">
        {changes.map((change, idx) => {
          const title = [change.vehicle.year, change.vehicle.make, change.vehicle.model].filter(Boolean).join(' ') || `Lot ${change.vehicle.sourceId}`;
          return (
            <div key={idx} className={`change-item change-${change.direction}`}>
              <span className="change-vehicle">{title}</span>
              <span className="change-field">{change.field === 'currentBid' ? 'Bid' : 'Buy Now'}</span>
              <span className="change-values">${change.oldValue?.toLocaleString() || '0'}<span className={`arrow arrow-${change.direction}`}>{change.direction === 'up' ? ' \u2191 ' : ' \u2193 '}</span>${change.newValue?.toLocaleString() || '0'}</span>
              <span className="change-time">{new Date(change.timestamp).toLocaleString()}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function UpcomingAuctions({ vehicles }: { vehicles: Vehicle[] }) {
  if (vehicles.length === 0) return null;
  return (<section className="dashboard-section"><h3>Upcoming Auctions <span className="badge">{vehicles.length}</span></h3><div className="vehicle-grid">{vehicles.map((v) => <VehicleCard key={v.id} vehicle={v} />)}</div></section>);
}

function RiskFlagsSection({ flags }: { flags: RiskFlag[] }) {
  if (flags.length === 0) return null;
  return (
    <section className="dashboard-section">
      <h3>Risk Flags <span className="badge badge-warning">{flags.length}</span></h3>
      <div className="risk-list">{flags.map((flag, idx) => (<div key={idx} className={`risk-item risk-${flag.severity}`}><span className={`risk-severity severity-${flag.severity}`}>{flag.severity.toUpperCase()}</span><span className="risk-message">{flag.message}</span></div>))}</div>
    </section>
  );
}

function MissingInformationSection({ items }: { items: MissingInfo[] }) {
  if (items.length === 0) return null;
  return (
    <section className="dashboard-section">
      <h3>Missing Information <span className="badge">{items.length}</span></h3>
      <div className="missing-list">
        {items.slice(0, 10).map((item, idx) => {
          const title = [item.vehicle.year, item.vehicle.make, item.vehicle.model].filter(Boolean).join(' ') || `Lot ${item.vehicle.sourceId}`;
          return (<div key={idx} className="missing-item"><div className="missing-header"><span className="missing-vehicle">{title}</span><span className="completeness">{item.completeness}% complete</span></div><div className="missing-fields">{item.missingFields.map((f) => <span key={f} className="missing-field-tag">{f}</span>)}</div></div>);
        })}
      </div>
    </section>
  );
}

function RequiresDecisionSection({ vehicles }: { vehicles: Vehicle[] }) {
  if (vehicles.length === 0) return null;
  return (<section className="dashboard-section"><h3>Vehicles Requiring a Decision <span className="badge badge-action">{vehicles.length}</span></h3><div className="vehicle-grid">{vehicles.map((v) => <VehicleCard key={v.id} vehicle={v} />)}</div></section>);
}

export function Dashboard() {
  const vehicles = useVehicleStore((s) => s.vehicles);
  const interestProfile = useVehicleStore((s) => s.interestProfile);
  const dashboardData = useMemo(() => computeDashboard(vehicles, interestProfile), [vehicles, interestProfile]);
  return (
    <div className="dashboard">
      <StatsBar data={dashboardData} />
      <TopOpportunities vehicles={dashboardData.topOpportunities} />
      <NewMatches vehicles={dashboardData.newMatches} />
      <PriceChangesSection changes={dashboardData.priceChanges} />
      <UpcomingAuctions vehicles={dashboardData.upcomingAuctions} />
      <RiskFlagsSection flags={dashboardData.riskFlags} />
      <MissingInformationSection items={dashboardData.missingInformation} />
      <RequiresDecisionSection vehicles={dashboardData.requiresDecision} />
    </div>
  );
}
