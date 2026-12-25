import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react';
import CharacterBuilder from './CharacterBuilder';
import { renderWithProviders } from '@/test/utils';
import { PlayerClass } from '@chatterealm/shared';
import { CLASS_INFO, GAME_CONFIG } from '@chatterealm/shared';
import { assetConverter } from '../services/assetConverter';
vi.mock('../services/assetConverter',()=>({assetConverter:{convertFile:vi.fn(async()=>({originalSvg:'<svg data-original="custom"/>',svg:'<svg data-rough="custom"/>'})),fetchEmojiSvg:vi.fn(async(emoji,preset,options)=>'<svg xmlns="http://www.w3.org/2000/svg" data-preset="'+(options?.preset??'default')+'"><path d="M0 0L10 10"/></svg>')},artworkImageUrl:(svg:string)=>'data:image/svg+xml,'+encodeURIComponent(svg)}));

describe('CharacterBuilder Component', () => {
  const mockOnClose = vi.fn();
  const mockOnJoinGame = vi.fn();

  const defaultProps = {
    isOpen: true,
    onClose: mockOnClose,
    onJoinGame: mockOnJoinGame,
    currentPlayer: {
      displayName: 'TestPlayer',
      class: PlayerClass.MOCHI,
      avatar: '👤',
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    // Mock localStorage
    const localStorageMock = (() => {
      let store: Record<string, string> = {};
      return {
        getItem: (key: string) => store[key] || null,
        setItem: (key: string, value: string) => {
          store[key] = value.toString();
        },
        removeItem: (key: string) => {
          delete store[key];
        },
        clear: () => {
          store = {};
        },
      };
    })();
    Object.defineProperty(window, 'localStorage', {
      value: localStorageMock,
    });
  });

  describe('Initial Rendering', () => {
    it('should render the character builder dialog when isOpen is true', () => {
      renderWithProviders(<CharacterBuilder {...defaultProps} />);
      expect(screen.getByText('🧸 Create Your Character')).toBeInTheDocument();
    });

    it('should not render when isOpen is false', () => {
      const { container } = renderWithProviders(<CharacterBuilder {...defaultProps} isOpen={false} />);
      expect(container.querySelector('.character-builder')).not.toBeInTheDocument();
    });
  });

  describe('Name Input', () => {
    it('should display current player name in input', () => {
      renderWithProviders(<CharacterBuilder {...defaultProps} />);
      const nameInput = screen.getByPlaceholderText('Enter your character name');
      expect(nameInput).toHaveValue('TestPlayer');
    });

    it('should validate name length correctly', () => {
      renderWithProviders(<CharacterBuilder {...defaultProps} currentPlayer={{ ...defaultProps.currentPlayer, displayName: '' }} />);

      const nameInput = screen.getByPlaceholderText('Enter your character name');
      fireEvent.change(nameInput, { target: { value: 'A' } });
      expect(screen.getByText('Name must be at least 2 characters')).toBeInTheDocument();

      fireEvent.change(nameInput, { target: { value: 'ValidName' } });
      expect(screen.queryByText('Name must be at least 2 characters')).not.toBeInTheDocument();
    });

    it('should show character count correctly', () => {
      renderWithProviders(<CharacterBuilder {...defaultProps} currentPlayer={{ ...defaultProps.currentPlayer, displayName: '' }} />);

      const nameInput = screen.getByPlaceholderText('Enter your character name');
      fireEvent.change(nameInput, { target: { value: 'Test' } });

      expect(screen.getByText('4/20 characters')).toBeInTheDocument();
    });
  });

  describe('Class Selection', () => {
    it('should render all available player classes', () => {
      renderWithProviders(<CharacterBuilder {...defaultProps} />);

      Object.values(PlayerClass).forEach((playerClass) => {
        const info = CLASS_INFO[playerClass];
        expect(screen.getByRole('button',{name:info.name,exact:true})).toBeInTheDocument();
      });
    });

    it('should highlight the selected class', () => {
      renderWithProviders(<CharacterBuilder {...defaultProps} />);

      const knightClass = screen.getByRole('button',{name:CLASS_INFO[PlayerClass.MOCHI].name,exact:true});
      expect(knightClass).toHaveAttribute('aria-pressed','true');
    });

    it('should allow class selection', () => {
      renderWithProviders(<CharacterBuilder {...defaultProps} />);

      const mageButton = screen.getByRole('button',{name:CLASS_INFO[PlayerClass.KIKO].name,exact:true});
      fireEvent.click(mageButton);

      const updatedMageButton = screen.getByRole('button',{name:CLASS_INFO[PlayerClass.KIKO].name,exact:true});
      expect(updatedMageButton).toHaveAttribute('aria-pressed','true');
      expect(screen.getByRole('img',{name:'Avatar preview'})).toHaveTextContent(CLASS_INFO[PlayerClass.KIKO].emoji);

      fireEvent.click(screen.getByRole('button',{name:CLASS_INFO[PlayerClass.BAO].name,exact:true}));
      expect(screen.getByRole('img',{name:'Avatar preview'})).toHaveTextContent(CLASS_INFO[PlayerClass.BAO].emoji);
    });
    it('preserves a custom emoji when changing classes', () => {
      renderWithProviders(<CharacterBuilder {...defaultProps} />);

      fireEvent.change(screen.getByPlaceholderText('Type emoji here...'), { target: { value: '😀' } });
      fireEvent.click(screen.getByRole('button', { name: CLASS_INFO[PlayerClass.KIKO].name, exact: true }));

      expect(screen.getByRole('img', { name: 'Avatar preview' })).toHaveTextContent('😀');
      expect(screen.getByRole('button', { name: CLASS_INFO[PlayerClass.KIKO].name, exact: true }))
        .toHaveAttribute('aria-pressed', 'true');
    });

    it('preserves an uploaded SVG when reselecting and changing classes', async () => {
      renderWithProviders(<CharacterBuilder {...defaultProps} />);

      fireEvent.click(screen.getByRole('button', { name: 'Upload Custom SVG' }));
      const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
      expect(fileInput).not.toBeNull();
      fireEvent.change(fileInput, {
        target: { files: [new File(['<svg/>'], 'avatar.svg', { type: 'image/svg+xml' })] },
      });
      const useButton = await screen.findByRole('button', { name: /Use This/ });
      await waitFor(() => expect(useButton).toBeEnabled());
      fireEvent.click(useButton);

      fireEvent.click(screen.getByRole('button', { name: CLASS_INFO[PlayerClass.MOCHI].name, exact: true }));
      fireEvent.click(screen.getByRole('button', { name: CLASS_INFO[PlayerClass.KIKO].name, exact: true }));
      expect(screen.getByRole('img', { name: 'Custom avatar' })).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Join Adventure' }));
      expect(mockOnJoinGame).toHaveBeenLastCalledWith(expect.objectContaining({
        class: PlayerClass.KIKO,
        avatar: expect.stringContaining('data-rough="custom"'),
      }));
    });
  });

  describe('Avatar Selection', () => {
    it('should display the current avatar', () => {
      renderWithProviders(<CharacterBuilder {...defaultProps} />);
      expect(screen.getByRole('img',{name:'Avatar preview'})).toHaveTextContent('👤');
    });

    it('should allow selecting quick emoji avatars', () => {
      renderWithProviders(<CharacterBuilder {...defaultProps} />);

      const smileyButton = screen.getByLabelText('Select 😀');
      fireEvent.click(smileyButton);

      expect(screen.getByRole('img',{name:'Avatar preview'})).toHaveTextContent('😀');
    });

    it('should allow typing custom emoji', () => {
      renderWithProviders(<CharacterBuilder {...defaultProps} />);

      const emojiInput = screen.getByPlaceholderText('Type emoji here...');
      fireEvent.change(emojiInput, { target: { value: '👑' } });

      expect(screen.getByRole('img',{name:'Avatar preview'})).toHaveTextContent('👑');
    });
  });

  describe('Hand-drawn Toggle', () => {
    it('should toggle hand-drawn mode', () => {
      renderWithProviders(<CharacterBuilder {...defaultProps} />);

      const toggle = screen.getByLabelText('Hand-drawn Style');
      fireEvent.click(toggle);

      expect(toggle).toBeChecked();
    });

    it('should show preset options when hand-drawn is enabled', () => {
      renderWithProviders(<CharacterBuilder {...defaultProps} />);

      const toggle = screen.getByLabelText('Hand-drawn Style');
      fireEvent.click(toggle);

      expect(screen.getByText('Sketch')).toBeInTheDocument();
      expect(screen.getByText('Cartoon')).toBeInTheDocument();
      expect(screen.getByText('Technical')).toBeInTheDocument();
      expect(screen.getByText('Wild')).toBeInTheDocument();
    });
  });

  describe('Class Stats Display', () => {
    it('should display correct stats for selected class', () => {
      renderWithProviders(<CharacterBuilder {...defaultProps} />);

      const knightStats = CLASS_INFO[PlayerClass.MOCHI];
      expect(within(screen.getByRole('region',{name:'Character preview'})).getByText(knightStats.name)).toBeInTheDocument();
      expect(within(screen.getByRole('region',{name:'Character preview'})).getByText(knightStats.description)).toBeInTheDocument();
      expect(screen.getByLabelText('Base HP')).toHaveTextContent(String(GAME_CONFIG.baseStats[PlayerClass.MOCHI].hp));
    });

    it('should update stats when class changes', () => {
      renderWithProviders(<CharacterBuilder {...defaultProps} />);

      const mageButton = screen.getByRole('button',{name:CLASS_INFO[PlayerClass.KIKO].name,exact:true});
      fireEvent.click(mageButton);

      const mageStats = CLASS_INFO[PlayerClass.KIKO];
      expect(within(screen.getByRole('region',{name:'Character preview'})).getByText(mageStats.description)).toBeInTheDocument();
      expect(screen.getByLabelText('Base HP')).toHaveTextContent(String(GAME_CONFIG.baseStats[PlayerClass.KIKO].hp));
    });
  });

  describe('Form Validation', () => {
    it('should disable join button when name is empty', () => {
      renderWithProviders(<CharacterBuilder {...defaultProps} currentPlayer={{ ...defaultProps.currentPlayer, displayName: '' }} />);

      const joinButton = screen.getByRole('button',{name:'Join Adventure'});
      expect(joinButton).toBeDisabled();
    });

    it('should disable join button when name has validation error', () => {
      renderWithProviders(<CharacterBuilder {...defaultProps} />);

      const nameInput = screen.getByPlaceholderText('Enter your character name');
      fireEvent.change(nameInput, { target: { value: 'A' } });

      const joinButton = screen.getByRole('button',{name:'Join Adventure'});
      expect(joinButton).toBeDisabled();
    });

    it('should enable join button when name is valid', () => {
      renderWithProviders(<CharacterBuilder {...defaultProps} />);

      const joinButton = screen.getByRole('button',{name:'Join Adventure'});
      expect(joinButton).not.toBeDisabled();
    });
  });

  describe('Form Submission', () => {
    it('should call onJoinGame when form is submitted', () => {
      renderWithProviders(<CharacterBuilder {...defaultProps} />);

      const joinButton = screen.getByRole('button',{name:'Join Adventure'});
      fireEvent.click(joinButton);

      expect(mockOnJoinGame).toHaveBeenCalledWith({
        displayName: 'TestPlayer',
        class: PlayerClass.MOCHI,
        avatar: '👤',
      });
    });

    it('should call onClose when cancel is clicked', () => {
      renderWithProviders(<CharacterBuilder {...defaultProps} />);

      const cancelButton = screen.getByText('Cancel');
      fireEvent.click(cancelButton);

      expect(mockOnClose).toHaveBeenCalled();
    });
  });

  describe('Local Storage Integration', () => {
    it('should persist hand-drawn preference to localStorage', () => {
      renderWithProviders(<CharacterBuilder {...defaultProps} />);

      const toggle = screen.getByLabelText('Hand-drawn Style');
      fireEvent.click(toggle);

      expect(window.localStorage.getItem('chatterealm:handdrawn')).toBe('true');
    });

    it('should persist rough preset to localStorage when selected', async () => {
      renderWithProviders(<CharacterBuilder {...defaultProps} />);

      const toggle = screen.getByLabelText('Hand-drawn Style');
      fireEvent.click(toggle);

      const sketchButton = screen.getByText('Sketch');
      fireEvent.click(sketchButton);

      expect(window.localStorage.getItem('chatterealm:handdrawn:preset')).toBe('sketch');
      await waitFor(()=>expect(assetConverter.fetchEmojiSvg).toHaveBeenLastCalledWith('👤','svgmoji',{rough:true,preset:'sketch'}));
    });
  });

  describe('Error Handling', () => {
    it('should handle invalid emoji input gracefully', () => {
      renderWithProviders(<CharacterBuilder {...defaultProps} />);

      const emojiInput = screen.getByPlaceholderText('Type emoji here...');
      fireEvent.change(emojiInput, { target: { value: 'invalid-emoji' } });

      // Should not crash and maintain current avatar
      expect(screen.getByRole('img',{name:'Avatar preview'})).toHaveTextContent('👤');
    });

    it('should show error for invalid character names', () => {
      renderWithProviders(<CharacterBuilder {...defaultProps} currentPlayer={{ ...defaultProps.currentPlayer, displayName: '' }} />);

      const nameInput = screen.getByPlaceholderText('Enter your character name');
      fireEvent.change(nameInput, { target: { value: 'Invalid@Name!' } });

      expect(screen.getByText('Name can only contain letters, numbers, spaces, hyphens, and underscores')).toBeInTheDocument();
    });
  });

  describe('Edge Cases', () => {
    it('should handle missing currentPlayer gracefully', () => {
      expect(() => {
        renderWithProviders(<CharacterBuilder
          isOpen={true}
          onClose={mockOnClose}
          onJoinGame={mockOnJoinGame}
          currentPlayer={null}
        />);
      }).not.toThrow();
    });

    it('uses the default mascot avatar without a current player', () => {
      renderWithProviders(<CharacterBuilder
        isOpen={true}
        onClose={mockOnClose}
        onJoinGame={mockOnJoinGame}
        currentPlayer={null}
      />);
      expect(screen.getByRole('img',{name:'Avatar preview'})).toHaveTextContent(CLASS_INFO[PlayerClass.MOCHI].emoji);
    });

    it('should handle empty avatar selection', () => {
      renderWithProviders(<CharacterBuilder {...defaultProps} />);

      const emojiInput = screen.getByPlaceholderText('Type emoji here...');
      fireEvent.change(emojiInput, { target: { value: '' } });

      // Should fall back to the selected class mascot
      expect(screen.getByRole('img',{name:'Avatar preview'})).toHaveTextContent(CLASS_INFO[PlayerClass.MOCHI].emoji);
    });
  });
  it('retains the emoji source when changing drawing presets and submits the current drawing',async()=>{
    renderWithProviders(<CharacterBuilder {...defaultProps}/>);
    fireEvent.click(screen.getByLabelText('Hand-drawn Style'));
    await waitFor(()=>expect(screen.getByRole('button',{name:'Join Adventure'})).toBeEnabled());
    fireEvent.click(screen.getByRole('button',{name:/Cartoon/}));
    await waitFor(()=>expect(assetConverter.fetchEmojiSvg).toHaveBeenLastCalledWith('👤','svgmoji',{rough:true,preset:'cartoon'}));
    await waitFor(()=>expect(screen.getByRole('button',{name:'Join Adventure'})).toBeEnabled());
    fireEvent.click(screen.getByRole('button',{name:'Join Adventure'}));
    expect(mockOnJoinGame).toHaveBeenLastCalledWith(expect.objectContaining({avatar:expect.stringContaining('data-preset="cartoon"')}));
  });
  it('submits the default avatar after clearing the emoji field',()=>{
    renderWithProviders(<CharacterBuilder {...defaultProps}/>);
    fireEvent.change(screen.getByPlaceholderText('Type emoji here...'),{target:{value:''}});
    fireEvent.click(screen.getByRole('button',{name:'Join Adventure'}));
    expect(mockOnJoinGame).toHaveBeenLastCalledWith(expect.objectContaining({avatar:CLASS_INFO[PlayerClass.MOCHI].emoji}));
  });
});