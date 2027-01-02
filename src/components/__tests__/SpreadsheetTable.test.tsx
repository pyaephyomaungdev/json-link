// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { SpreadsheetTable } from '../SpreadsheetTable';
import { TranslationItem } from '@/types';

describe('SpreadsheetTable', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  const mockItems: TranslationItem[] = [
    {
      key: 'auth.login',
      description: 'Login label',
      en: 'Sign In',
      my: 'အကောင့်ဝင်ရန်',
      status: 'approved',
    },
    {
      key: 'auth.logout',
      description: 'Logout label',
      en: 'Sign Out',
      my: 'ထွက်ရန်',
      status: 'draft',
    },
  ];

  const defaultProps = {
    items: mockItems,
    languages: ['en', 'my'],
    onUpdateCell: vi.fn(),
    onUpdateKey: vi.fn(),
    onDeleteRow: vi.fn(),
    onAddRow: vi.fn(),
    onOpenImport: vi.fn(),
    onDuplicateRow: vi.fn(),
    onOpenAiTranslate: vi.fn(),
    onUpdateRowStatus: vi.fn(),
  };

  it('requires confirmation of the external context destination before opening it', () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    render(<SpreadsheetTable {...defaultProps} items={[
      { ...mockItems[0], contextUrl: 'https://Example.org/mock up' },
      { ...mockItems[1], contextUrl: 'file:///example' },
    ]} />);
    const buttons = screen.getAllByRole('button', { name: /Open context link/ });
    expect(buttons).toHaveLength(1);
    fireEvent.click(buttons[0]);
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('https://example.org/mock%20up'));
    expect(open).not.toHaveBeenCalled();
    fireEvent.click(buttons[0]);
    expect(open).toHaveBeenCalledWith('https://example.org/mock%20up', '_blank', 'noopener,noreferrer');
  });

  it('renders spreadsheet headers and row keys', () => {
    render(<SpreadsheetTable {...defaultProps} />);
    expect(screen.getByText('KEY')).not.toBeNull();
    expect(screen.getByText('EN')).not.toBeNull();
    expect(screen.getByText('MY')).not.toBeNull();
    expect(screen.getByText('auth.login')).not.toBeNull();
    expect(screen.getByText('auth.logout')).not.toBeNull();
  });

  it('selects cell on click', () => {
    render(<SpreadsheetTable {...defaultProps} />);
    const cell = screen.getByText('Sign In');
    fireEvent.click(cell);

    expect(cell.closest('td')).not.toBeNull();
  });

  it('renders empty grid state when no items and triggers onOpenImport', () => {
    render(<SpreadsheetTable {...defaultProps} items={[]} />);
    expect(screen.getByRole('heading', { name: 'Empty Translation Grid' })).not.toBeNull();
    expect(screen.getByText('KEY')).not.toBeNull();

    const uploadBtn = screen.getByRole('button', { name: /Upload Translation Files/i });
    fireEvent.click(uploadBtn);
    expect(defaultProps.onOpenImport).toHaveBeenCalledTimes(1);

    const addFirstBtn = screen.getByRole('button', { name: /Add First Key/i });
    fireEvent.click(addFirstBtn);
    expect(defaultProps.onAddRow).toHaveBeenCalledTimes(1);
  });

  it('keeps the formula bar when search or filters match no keys', () => {
    const onClearFilters = vi.fn();
    render(
      <SpreadsheetTable
        {...defaultProps}
        items={[]}
        totalItemCount={12}
        searchQuery="zzz"
        onClearFilters={onClearFilters}
      />
    );
    expect(screen.getByText('fx')).not.toBeNull();
    expect(screen.getByRole('heading', { name: 'No keys match this filter or search' })).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Clear Filters/i }));
    expect(onClearFilters).toHaveBeenCalledTimes(1);
  });

  it('keeps the formula bar when the missing filter finds no gaps', () => {
    render(
      <SpreadsheetTable
        {...defaultProps}
        items={[]}
        totalItemCount={12}
        activeFilter="missing"
        onClearFilters={vi.fn()}
      />
    );
    expect(screen.getByText('fx')).not.toBeNull();
    expect(screen.getByRole('heading', { name: 'All translations complete' })).not.toBeNull();
    expect(
      screen.getByText((_, node) =>
        Boolean(
          node &&
            node.tagName === 'SPAN' &&
            node.className.includes('font-medium') &&
            (node.textContent || '').replace(/\s+/g, ' ').trim() === '12 keys · 0 shown'
        )
      )
    ).not.toBeNull();
  });

  it('triggers onOpenAddLanguage from empty grid when provided', () => {
    const onOpenAddLanguage = vi.fn();
    render(<SpreadsheetTable {...defaultProps} items={[]} onOpenAddLanguage={onOpenAddLanguage} />);
    const addLangBtn = screen.getByRole('button', { name: /Add Language/i });
    fireEvent.click(addLangBtn);
    expect(onOpenAddLanguage).toHaveBeenCalledTimes(1);
  });

  it('renders active filter banner and allows clearing when filterMissingLang is provided', () => {
    const onToggleFilterMissingLang = vi.fn();
    render(
      <SpreadsheetTable
        {...defaultProps}
        filterMissingLang="my"
        totalItemCount={10}
        onToggleFilterMissingLang={onToggleFilterMissingLang}
      />
    );

    expect(screen.getByText(/Filtering missing keys in/i)).not.toBeNull();
    const showAllBtn = screen.getByRole('button', { name: 'Show All Keys' });
    fireEvent.click(showAllBtn);
    expect(onToggleFilterMissingLang).toHaveBeenCalledWith('my');
  });

  it('supports row multi-select and triggers bulk approve and bulk review', () => {
    const onBulkUpdateStatus = vi.fn();
    const onOpenAiTranslate = vi.fn();
    render(
      <SpreadsheetTable
        {...defaultProps}
        onBulkUpdateStatus={onBulkUpdateStatus}
        onOpenAiTranslate={onOpenAiTranslate}
      />
    );

    // Initial state: no bulk actions bar
    expect(screen.queryByTestId('bulk-actions-bar')).toBeNull();

    // Select first row checkbox
    const rowCheckboxes = screen.getAllByRole('checkbox');
    // Index 0 is master checkbox, Index 1 is first row, Index 2 is second row
    expect(rowCheckboxes.length).toBe(3);

    fireEvent.click(rowCheckboxes[1]);
    const bulkBar = screen.getByTestId('bulk-actions-bar');
    expect(bulkBar).not.toBeNull();
    expect(bulkBar.textContent).toContain('1 key selected');

    // Select second row as well
    fireEvent.click(rowCheckboxes[2]);
    expect(bulkBar.textContent).toContain('2 keys selected');

    // Click Approve button in bulk actions bar
    const approveBtn = screen.getByRole('button', { name: /^Approve$/i });
    fireEvent.click(approveBtn);
    expect(onBulkUpdateStatus).toHaveBeenCalledWith(['auth.login', 'auth.logout'], 'approved');

    // Selection should be cleared after bulk action
    expect(screen.queryByTestId('bulk-actions-bar')).toBeNull();
  });

  it('supports select-all master checkbox and bulk AI translate', () => {
    const onOpenAiTranslate = vi.fn();
    render(
      <SpreadsheetTable
        {...defaultProps}
        onOpenAiTranslate={onOpenAiTranslate}
      />
    );

    const masterCheckbox = screen.getByRole('checkbox', { name: /Select all rows/i });
    fireEvent.click(masterCheckbox);

    const bulkBar = screen.getByTestId('bulk-actions-bar');
    expect(bulkBar).not.toBeNull();
    expect(bulkBar.textContent).toContain('2 keys selected');

    // Click AI Translate button
    const aiTranslateBtn = screen.getByRole('button', { name: /AI Translate/i });
    fireEvent.click(aiTranslateBtn);
    expect(onOpenAiTranslate).toHaveBeenCalledWith(undefined, undefined, ['auth.login', 'auth.logout']);

    // Deselect all
    const deselectBtn = screen.getByRole('button', { name: /Deselect all rows/i });
    fireEvent.click(deselectBtn);
    expect(screen.queryByTestId('bulk-actions-bar')).toBeNull();
  });

  it('selects cell text once on start edit, but does not re-select on subsequent keystrokes/deletions', () => {
    const selectSpy = vi.spyOn(HTMLTextAreaElement.prototype, 'select');
    const { container } = render(<SpreadsheetTable {...defaultProps} />);

    // Double click 'Sign In' cell to start editing
    const cell = screen.getByText('Sign In');
    fireEvent.doubleClick(cell);

    // Textarea should appear in the table cell and be selected initially
    const textarea = container.querySelector('table textarea') as HTMLTextAreaElement;
    expect(textarea).not.toBeNull();
    expect(textarea.value).toBe('Sign In');
    expect(selectSpy).toHaveBeenCalledTimes(1);

    // Simulate deleting a character in the middle (typing / backspace)
    fireEvent.change(textarea, { target: { value: 'Sig In' } });
    expect(textarea.value).toBe('Sig In');

    // select() should NOT have been called again on change
    expect(selectSpy).toHaveBeenCalledTimes(1);

    // Simulate deleting another character
    fireEvent.change(textarea, { target: { value: 'Si In' } });
    expect(selectSpy).toHaveBeenCalledTimes(1);
  });

  it('renders peer cursors with color badge and smoothly auto-scrolls when followed peer cursor moves out of view', async () => {
    // Initial render with Alice inside view
    const { container, rerender } = render(
      <SpreadsheetTable
        {...defaultProps}
        followingPeerName="Alice"
        collabPeers={[
          {
            clientID: 1,
            name: 'Alice',
            color: '#10b981',
            pointer: { x: 100, y: 120 },
          },
        ]}
      />
    );

    // Alice cursor and name pill badge should be visible (along with following banner)
    expect(screen.getAllByText('Alice').length).toBeGreaterThanOrEqual(2);

    const scrollContainer = container.querySelector('.overflow-auto') as HTMLDivElement;
    expect(scrollContainer).not.toBeNull();

    Object.defineProperty(scrollContainer, 'clientWidth', { value: 400, configurable: true });
    Object.defineProperty(scrollContainer, 'clientHeight', { value: 400, configurable: true });
    Object.defineProperty(scrollContainer, 'scrollLeft', { value: 0, writable: true, configurable: true });
    Object.defineProperty(scrollContainer, 'scrollTop', { value: 0, writable: true, configurable: true });
    // When Alice moves cursor far off screen (e.g. x: 800, y: 900)
    rerender(
      <SpreadsheetTable
        {...defaultProps}
        followingPeerName="Alice"
        collabPeers={[
          {
            clientID: 1,
            name: 'Alice',
            color: '#10b981',
            pointer: { x: 800, y: 900 },
          },
        ]}
      />
    );

    // Wait for rAF step
    await vi.waitFor(() => {
      expect(scrollContainer.scrollLeft).toBeGreaterThan(0);
      expect(scrollContainer.scrollTop).toBeGreaterThan(0);
    });
  });

  it('notifies onScrollPositionChange when table container is scrolled', () => {
    const onScrollPositionChange = vi.fn();
    const { container } = render(
      <SpreadsheetTable
        {...defaultProps}
        onScrollPositionChange={onScrollPositionChange}
      />
    );

    const scrollContainer = container.querySelector('.overflow-auto') as HTMLDivElement;
    expect(scrollContainer).not.toBeNull();

    fireEvent.scroll(scrollContainer, {
      target: { scrollLeft: 120, scrollTop: 250 },
    });

    expect(onScrollPositionChange).toHaveBeenCalledWith(120, 250);
  });

  it('smoothly aligns to followed peer reported scroll position', async () => {
    const onScrollPositionChange = vi.fn();
    const { container, rerender } = render(
      <SpreadsheetTable
        {...defaultProps}
        followingPeerName="Alice"
        onScrollPositionChange={onScrollPositionChange}
        collabPeers={[
          {
            clientID: 1,
            name: 'Alice',
            color: '#10b981',
            scroll: { left: 0, top: 0 },
          },
        ]}
      />
    );

    const scrollContainer = container.querySelector('.overflow-auto') as HTMLDivElement;
    expect(scrollContainer).not.toBeNull();

    Object.defineProperty(scrollContainer, 'clientWidth', { value: 400, configurable: true });
    Object.defineProperty(scrollContainer, 'clientHeight', { value: 400, configurable: true });
    Object.defineProperty(scrollContainer, 'scrollLeft', { value: 0, writable: true, configurable: true });
    Object.defineProperty(scrollContainer, 'scrollTop', { value: 0, writable: true, configurable: true });

    rerender(
      <SpreadsheetTable
        {...defaultProps}
        followingPeerName="Alice"
        onScrollPositionChange={onScrollPositionChange}
        collabPeers={[
          {
            clientID: 1,
            name: 'Alice',
            color: '#10b981',
            scroll: { left: 250, top: 300 },
          },
        ]}
      />
    );

    await vi.waitFor(() => {
      expect(scrollContainer.scrollLeft).toBeGreaterThan(0);
      expect(scrollContainer.scrollTop).toBeGreaterThan(0);
    });
  });

  it('stops following when user presses Escape key', () => {
    const onStopFollowing = vi.fn();
    render(
      <SpreadsheetTable
        {...defaultProps}
        followingPeerName="Alice"
        onStopFollowing={onStopFollowing}
        collabPeers={[{ clientID: 1, name: 'Alice', color: '#10b981' }]}
      />
    );

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onStopFollowing).toHaveBeenCalledTimes(1);
  });

  it('effortlessly exits follow mode when user manually scrolls container', () => {
    const onStopFollowing = vi.fn();
    const { container } = render(
      <SpreadsheetTable
        {...defaultProps}
        followingPeerName="Alice"
        onStopFollowing={onStopFollowing}
        collabPeers={[{ clientID: 1, name: 'Alice', color: '#10b981' }]}
      />
    );

    const scrollContainer = container.querySelector('.overflow-auto') as HTMLDivElement;
    expect(scrollContainer).not.toBeNull();

    fireEvent.scroll(scrollContainer, {
      target: { scrollLeft: 80, scrollTop: 100 },
    });

    expect(onStopFollowing).toHaveBeenCalledTimes(1);
  });

  it('gracefully exits follow mode when followed peer leaves the room', () => {
    const onStopFollowing = vi.fn();
    const { rerender } = render(
      <SpreadsheetTable
        {...defaultProps}
        followingPeerName="Alice"
        onStopFollowing={onStopFollowing}
        collabPeers={[{ clientID: 1, name: 'Alice', color: '#10b981' }]}
      />
    );

    // Alice left, only Bob remains
    rerender(
      <SpreadsheetTable
        {...defaultProps}
        followingPeerName="Alice"
        onStopFollowing={onStopFollowing}
        collabPeers={[{ clientID: 2, name: 'Bob', color: '#3b82f6' }]}
      />
    );

    expect(onStopFollowing).toHaveBeenCalledTimes(1);
  });

  it('keeps original keys on multi-cell paste so batch merge can apply', () => {
    const onBatchUpdate = vi.fn();
    render(<SpreadsheetTable {...defaultProps} onBatchUpdate={onBatchUpdate} />);

    fireEvent.paste(screen.getByRole('grid'), {
      clipboardData: {
        getData: () => 'auth.signin\nauth.signout',
      },
    });

    expect(onBatchUpdate).toHaveBeenCalled();
    const payload = onBatchUpdate.mock.calls[0][0] as Array<TranslationItem & { __sourceKey?: string }>;
    expect(payload[0].key).toBe('auth.signin');
    expect(payload[0].__sourceKey).toBe('auth.login');
    expect(payload[1].key).toBe('auth.signout');
    expect(payload[1].__sourceKey).toBe('auth.logout');
  });

  it('shows Extra variable badge on cells with extra placeholders unless ignoreExtraVariables is true', () => {
    const itemsWithExtra: TranslationItem[] = [
      {
        key: 'items.found',
        en: 'Found {count} items',
        zh: '找到 {count} 条 {extra}',
      },
    ];

    const { rerender } = render(
      <SpreadsheetTable
        {...defaultProps}
        items={itemsWithExtra}
        languages={['en', 'zh']}
      />
    );

    expect(screen.getByText('Extra {extra}')).not.toBeNull();

    rerender(
      <SpreadsheetTable
        {...defaultProps}
        items={itemsWithExtra}
        languages={['en', 'zh']}
        ignoreExtraVariables={true}
      />
    );

    expect(screen.queryByText('Extra {extra}')).toBeNull();
  });

  it('uses table-fixed layout without w-max wrapper so columns fit viewport without jitter', () => {
    const { container } = render(<SpreadsheetTable {...defaultProps} />);
    const table = container.querySelector('table');
    expect(table).not.toBeNull();
    expect(table!.className).toContain('table-fixed');
    expect(table!.parentElement!.className).not.toContain('w-max');
  });
});
