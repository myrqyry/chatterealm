import React from 'react';
import { COMBAT_CONSTANTS } from '@chatterealm/shared';
import { ExperienceBarProps } from '../../types/playerStatus';

export const ExperienceBar: React.FC<ExperienceBarProps> = ({ currentExperience, level }) => {
  const maxExperience = COMBAT_CONSTANTS.EXPERIENCE_PER_LEVEL * Math.pow(COMBAT_CONSTANTS.LEVEL_SCALING_FACTOR, Math.max(1,level) - 1);
  const experiencePercentage = Number.isFinite(currentExperience) && Number.isFinite(maxExperience) && maxExperience > 0 ? Math.max(0, Math.min(100, currentExperience/maxExperience*100)) : 0;

  return (
    <div role="progressbar" aria-label="Experience" aria-valuemin={0} aria-valuemax={100} aria-valuenow={experiencePercentage} className="relative w-full h-3 rounded-md bg-[var(--color-surface-variant)] overflow-hidden">
      <div className="absolute left-0 top-0 h-full bg-[var(--color-accent)]" style={{ width: `${experiencePercentage}%` }} />
      <span className="absolute left-2 top-1/2 -translate-y-1/2 text-xs text-[var(--color-text-secondary)]">LVL {level} - EXP {currentExperience}/{Math.ceil(maxExperience)}</span>
    </div>
  );
};