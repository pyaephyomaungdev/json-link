// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { ChangelogPage } from '../ChangelogPage';

describe('ChangelogPage', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  const defaultProps = {
    onBack: vi.fn(),
    isDark: false,
    onToggleTheme: vi.fn(),
    onOpenDocs: vi.fn(),
    onOpenAbout: vi.fn(),
    onOpenLegal: vi.fn(),
  };

  it('renders Changelog heading, releases from CHANGELOG.md, and contributor credits', () => {
    render(<ChangelogPage {...defaultProps} />);

    expect(screen.getByRole('heading', { level: 1, name: 'Changelog' })).not.toBeNull();
    expect(screen.getAllByText('v1.2.4').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('v1.2.3').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('v1.2.2').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('v1.2.1').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('v1.2.0').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('2026-12-17').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('2026-12-07').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('2026-12-06').length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByText('Unreleased')).toBeNull();
    expect(screen.getByRole('link', { name: '@JonathanOwenTJ' })).not.toBeNull();
    expect(screen.getByRole('link', { name: '@chcbz' })).not.toBeNull();
    // Nested inline code inside bold heading renders as <code> without literal backticks
    expect(screen.queryByText(/`npm audit`/)).toBeNull();
  });

  it('filters entries by category when clicking a category pill', () => {
    render(<ChangelogPage {...defaultProps} />);

    fireEvent.click(screen.getByRole('button', { name: 'Security' }));

    expect(screen.getByText(/Dependabot &/i)).not.toBeNull();
    expect(screen.queryByText(/Optional Extra-Placeholder Variable Warnings/i)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'All' }));
    expect(screen.getByText(/Optional Extra-Placeholder Variable Warnings/i)).not.toBeNull();
  });

  it('calls onBack on Back button click and Escape key, and calls onToggleTheme', () => {
    render(<ChangelogPage {...defaultProps} />);

    fireEvent.click(screen.getByRole('button', { name: /Back/i }));
    expect(defaultProps.onBack).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(defaultProps.onBack).toHaveBeenCalledTimes(2);

    fireEvent.click(screen.getByRole('button', { name: /Dark Mode/i }));
    expect(defaultProps.onToggleTheme).toHaveBeenCalledTimes(1);
  });
});
