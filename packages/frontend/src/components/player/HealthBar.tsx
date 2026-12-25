import React from 'react';
import { HealthBarProps } from '../../types/playerStatus';
import { calculateHealthStatus } from '../../utils/player/StatusUtils'; // Adjusted import path

export const HealthBar: React.FC<HealthBarProps> = ({ currentHealth, maxHealth }) => {
  const healthPercentage = Number.isFinite(currentHealth) && Number.isFinite(maxHealth) && maxHealth > 0 ? Math.max(0, Math.min(100, currentHealth / maxHealth * 100)) : 0;
  const healthStatus = calculateHealthStatus(healthPercentage); // Uses the new utility function

  return (
    <div role="progressbar" aria-label="Health" aria-valuemin={0} aria-valuemax={100} aria-valuenow={healthPercentage} className="relative w-full h-4 rounded-md bg-[var(--color-surface-variant)] overflow-hidden">
      <div
        className={`absolute left-0 top-0 h-full rounded-md health-status-${healthStatus} bg-[var(--color-health)]`}
        style={{ width: `${healthPercentage}%` }}
      />
      <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-xs text-[var(--color-text-primary)]">{currentHealth}/{maxHealth}</span>
    </div>
  );
};