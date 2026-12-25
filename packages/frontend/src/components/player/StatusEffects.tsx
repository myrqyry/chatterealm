import React from 'react';
import { PlayerEffect } from '../../types/playerStatus';
import { getEffectDescription, getEffectDetails } from '../../utils/player/EffectUtils';

export interface StatusEffectsProps {
  effects: PlayerEffect[];
}

export const StatusEffects: React.FC<StatusEffectsProps> = ({ effects }) => {
  return (
    <div className="status-effects">
      <h4>Effects:</h4>
      {effects.length === 0 ? (
        <p>No active effects.</p>
      ) : (
        <ul>
          {effects.map((effect, index) => {
            const details = getEffectDetails(effect);
            return (
              <li key={index}>
                <span>{getEffectDescription(effect)}</span>
                {details ? <span> — {details}</span> : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};
