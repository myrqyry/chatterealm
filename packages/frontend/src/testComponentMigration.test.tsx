import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

// Test the core shadcn/ui components we created
import MaterialButton from './components/ui/MaterialButton';
import MaterialCard from './components/ui/MaterialCard';
import MaterialDialog from './components/ui/MaterialDialog';
import MaterialTooltip from './components/ui/MaterialTooltip';
import { Button } from '@/components/ui/ui/button';
import { Card } from '@/components/ui/ui/card';
import { useClientStateStore } from './stores/clientStateStore';
import { useGameStore } from './stores/gameStore';

describe('Component Migration Phase 3', () => {
  test('MaterialButton renders correctly', () => {
    render(<MaterialButton>Test Button</MaterialButton>);
    expect(screen.getByText('Test Button')).toBeInTheDocument();
  });

  test('MaterialCard renders correctly', () => {
    render(<MaterialCard title="Test Card">Card Content</MaterialCard>);
    expect(screen.getByText('Test Card')).toBeInTheDocument();
    expect(screen.getByText('Card Content')).toBeInTheDocument();
  });

  test('MaterialDialog renders correctly', () => {
    render(
      <MaterialDialog open={true} onOpenChange={() => {}} title="Test Dialog">
        Dialog Content
      </MaterialDialog>
    );
    expect(screen.getByText('Test Dialog')).toBeInTheDocument();
    expect(screen.getByText('Dialog Content')).toBeInTheDocument();
  });

  test('MaterialTooltip describes the focused trigger and dismisses on Escape', () => {
    render(
      <MaterialTooltip title="Tooltip text">
        <button>Hover me</button>
      </MaterialTooltip>
    );
    const button = screen.getByRole('button', { name: 'Hover me' });
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    fireEvent.focus(button);
    expect(screen.getByRole('tooltip')).toHaveTextContent('Tooltip text');
    expect(button).toHaveAccessibleDescription('Tooltip text');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });

  test('shadcn/ui Button renders correctly', () => {
    render(<Button>shadcn Button</Button>);
    expect(screen.getByText('shadcn Button')).toBeInTheDocument();
  });

  test('shadcn/ui Card renders correctly', () => {
    render(<Card>shadcn Card</Card>);
    expect(screen.getByText('shadcn Card')).toBeInTheDocument();
  });
});

describe('Zustand Store Refactoring', () => {
  test('Client state store contains only client state', () => {
    const state = useClientStateStore.getState();
    expect(state).toHaveProperty('unifiedSettings');
    expect(state).not.toHaveProperty('gameWorld');
    expect(state).not.toHaveProperty('currentPlayer');
  });

  test('Game store contains only game-related state', () => {
    const state = useGameStore.getState();
    expect(state).toHaveProperty('gameWorld');
    expect(state).toHaveProperty('currentPlayer');
    expect(state).not.toHaveProperty('unifiedSettings');
  });
});