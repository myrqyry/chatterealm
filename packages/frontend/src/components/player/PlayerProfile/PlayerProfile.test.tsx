import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach } from 'vitest';
import PlayerProfileComponent from './PlayerProfile';
import { PlayerClass, PlayerProfile } from '@chatterealm/shared';

const mockProfile: PlayerProfile = {
  id: '1',
  displayName: 'Test Player',
  avatar: '😊',
  class: PlayerClass.MOCHI,
  level: 5,
  bio: 'A test player.',
  achievements: ['Achievement 1', 'Achievement 2'],
  titles: ['Title 1', 'Title 2'],
};

afterEach(cleanup);

describe('PlayerProfileComponent', () => {
  it('renders the player profile information', () => {
    render(<PlayerProfileComponent profile={mockProfile} />);

    expect(screen.getByText('Test Player - Level 5')).toBeInTheDocument();
    expect(screen.getByText('mochi')).toBeInTheDocument();
    expect(screen.getByText('A test player.')).toBeInTheDocument();
    expect(screen.getByText('Achievement 1')).toBeInTheDocument();
    expect(screen.getByText('Title 1')).toBeInTheDocument();
  });

  it('renders an SVG avatar payload as artwork instead of raw markup text', () => {
    const avatar = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path d="M0 0L10 10"/></svg>';
    render(<PlayerProfileComponent profile={{ ...mockProfile, avatar }} />);
    expect(screen.queryByText(avatar)).not.toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Test Player avatar' }).getAttribute('src')).toContain('data:image/svg+xml');
  });
});
