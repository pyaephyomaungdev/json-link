// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from '../App';

describe('App E2E Smoke Flows', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/');
    localStorage.clear();
    sessionStorage.clear();
    document.documentElement.classList.remove('dark');
    if (!window.matchMedia) {
      Object.defineProperty(window, 'matchMedia', {
        writable: true,
        value: vi.fn().mockImplementation((query: string) => ({
          matches: false,
          media: query,
          onchange: null,
          addListener: vi.fn(),
          removeListener: vi.fn(),
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
          dispatchEvent: vi.fn(),
        })),
      });
    }
  });

  it('navigates from Landing Page into sample workspace and renders spreadsheet', async () => {
    render(<App />);

    const trySampleBtn = await screen.findByRole('button', { name: /Try with sample data/i });
    fireEvent.click(trySampleBtn);

    await waitFor(() => {
      expect(screen.getByPlaceholderText(/Search keys/i)).not.toBeNull();
    });
  });

  it('renders /docs and /changelog routes cleanly and toggles dark mode', async () => {
    window.history.replaceState(null, '', '/docs');
    const { unmount } = render(<App />);
    expect(await screen.findByRole('heading', { level: 1 }, { timeout: 4000 })).not.toBeNull();
    unmount();

    window.history.replaceState(null, '', '/changelog');
    render(<App />);
    expect(await screen.findByRole('heading', { level: 1, name: /Changelog/i }, { timeout: 4000 })).not.toBeNull();

    const themeBtn = screen.getAllByRole('button', { name: /(Light|Dark) Mode/i })[0];
    const hadDark = document.documentElement.classList.contains('dark');
    fireEvent.click(themeBtn);
    expect(document.documentElement.classList.contains('dark')).toBe(!hadDark);
  });
});
