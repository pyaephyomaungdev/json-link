// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { ExportModal } from '../ExportModal';
import * as exporterLib from '@/lib/exporter';

vi.mock('@/lib/exporter', () => ({
  exportToExcel: vi.fn().mockResolvedValue(undefined),
  exportToCsv: vi.fn().mockResolvedValue(undefined),
  exportToJsonZip: vi.fn().mockResolvedValue(undefined),
  exportToCombinedJson: vi.fn().mockResolvedValue(undefined),
  exportToYamlZip: vi.fn().mockResolvedValue(undefined),
  exportToAndroidXmlZip: vi.fn().mockResolvedValue(undefined),
  exportToIosStringsZip: vi.fn().mockResolvedValue(undefined),
  exportToArbZip: vi.fn().mockResolvedValue(undefined),
  exportToTypeScriptDts: vi.fn().mockResolvedValue(undefined),
  exportAllAsProjectBundle: vi.fn().mockResolvedValue(undefined),
  exportToViteStarterZip: vi.fn().mockResolvedValue(undefined),
  exportToXliffZip: vi.fn().mockResolvedValue(undefined),
  exportToPoZip: vi.fn().mockResolvedValue(undefined),
  generateXliff: vi.fn(() => '<?xml version="1.0"?><xliff></xliff>'),
  generatePo: vi.fn(() => 'msgid ""\nmsgstr ""\n'),
  generateLanguageJsonData: vi.fn(() => ({ hello: 'Hello' })),
  generateArbData: vi.fn(() => ({ hello: 'Hello' })),
  objectToYaml: vi.fn(() => 'hello: Hello'),
}));

describe('ExportModal', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  const defaultProps = {
    open: true,
    onOpenChange: vi.fn(),
    items: [{ key: 'hello', en: 'Hello', my: 'မင်္ဂလာပါ' }],
    languages: ['en', 'my'],
    defaultFilename: 'test_translations',
  };

  it('renders correctly with export formats and options', () => {
    render(<ExportModal {...defaultProps} />);
    expect(screen.getByRole('heading', { name: 'Export Translations' })).not.toBeNull();
    expect(screen.getAllByText(/Excel \(\.xlsx\)/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Full Bundle/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Flutter ARB/i).length).toBeGreaterThan(0);
  });

  it('calls exportToExcel on Excel format by default', async () => {
    render(<ExportModal {...defaultProps} />);
    const downloadBtn = screen.getByRole('button', { name: /Download EXCEL/i });
    fireEvent.click(downloadBtn);

    await waitFor(() => {
      expect(exporterLib.exportToExcel).toHaveBeenCalledWith(
        defaultProps.items,
        defaultProps.languages,
        'test_translations.xlsx'
      );
      expect(defaultProps.onOpenChange).toHaveBeenCalledWith(false);
    });
  });

  it('switches to Flutter ARB tab and triggers exportToArbZip', async () => {
    render(<ExportModal {...defaultProps} />);
    const arbTab = screen.getByRole('button', { name: /Flutter ARB/i });
    fireEvent.click(arbTab);

    const downloadBtn = screen.getByRole('button', { name: /Download ARB ZIP/i });
    fireEvent.click(downloadBtn);

    await waitFor(() => {
      expect(exporterLib.exportToArbZip).toHaveBeenCalled();
      expect(defaultProps.onOpenChange).toHaveBeenCalledWith(false);
    });
  });

  it('switches to Full Bundle and triggers exportAllAsProjectBundle', async () => {
    render(<ExportModal {...defaultProps} />);
    const bundleTab = screen.getByRole('button', { name: /Full Bundle/i });
    fireEvent.click(bundleTab);

    const downloadBtn = screen.getByRole('button', { name: /Download PROJECT BUNDLE/i });
    fireEvent.click(downloadBtn);

    await waitFor(() => {
      expect(exporterLib.exportAllAsProjectBundle).toHaveBeenCalled();
      expect(defaultProps.onOpenChange).toHaveBeenCalledWith(false);
    });
  });

  it('switches to Vite Starter and triggers exportToViteStarterZip', async () => {
    render(<ExportModal {...defaultProps} />);
    const viteTab = screen.getByRole('button', { name: /Vite Starter/i });
    fireEvent.click(viteTab);

    expect(screen.getByText(/React \+ Vite i18n Starter Kit/i)).not.toBeNull();
    expect(screen.getByText(/Option A: Drop Into Existing Project/i)).not.toBeNull();

    const downloadBtn = screen.getByRole('button', { name: /Download VITE STARTER \(ZIP\)/i });
    fireEvent.click(downloadBtn);

    await waitFor(() => {
      expect(exporterLib.exportToViteStarterZip).toHaveBeenCalledWith(
        defaultProps.items,
        defaultProps.languages,
        expect.objectContaining({ format: 'vite-starter' }),
        'test_translations_vite_starter.zip'
      );
      expect(defaultProps.onOpenChange).toHaveBeenCalledWith(false);
    });
  });

  it('calls onOpenChange(false) when Cancel is clicked', () => {
    render(<ExportModal {...defaultProps} />);
    const cancelBtn = screen.getByRole('button', { name: 'Cancel' });
    fireEvent.click(cancelBtn);

    expect(defaultProps.onOpenChange).toHaveBeenCalledWith(false);
  });

  it('filters export formats when switching category tabs', () => {
    render(<ExportModal {...defaultProps} />);
    // By default 'All Formats' displays Excel and Flutter ARB
    expect(screen.getByText(/Excel \(\.xlsx\)/i)).not.toBeNull();
    expect(screen.getByText(/Flutter ARB/i)).not.toBeNull();

    // Switch to 'Mobile & Platform' category
    const mobileCatBtn = screen.getByRole('button', { name: /Mobile & Platform/i });
    fireEvent.click(mobileCatBtn);

    expect(screen.getByText(/Flutter ARB/i)).not.toBeNull();
    expect(screen.queryByText(/Excel \(\.xlsx\)/i)).toBeNull();
  });

  it('switches to XLIFF 1.2 tab and triggers exportToXliffZip', async () => {
    render(<ExportModal {...defaultProps} />);
    const xliffTab = screen.getByRole('button', { name: /XLIFF 1\.2/i });
    fireEvent.click(xliffTab);

    const downloadBtn = screen.getByRole('button', { name: /Download XLIFF/i });
    fireEvent.click(downloadBtn);

    await waitFor(() => {
      expect(exporterLib.exportToXliffZip).toHaveBeenCalledWith(
        defaultProps.items,
        defaultProps.languages,
        'en',
        'test_translations_xliff.zip'
      );
      expect(defaultProps.onOpenChange).toHaveBeenCalledWith(false);
    });
  });

  it('switches to GNU gettext (.po) tab and triggers exportToPoZip', async () => {
    render(<ExportModal {...defaultProps} />);
    const poTab = screen.getByRole('button', { name: /GNU gettext/i });
    fireEvent.click(poTab);

    const downloadBtn = screen.getByRole('button', { name: /Download GETTEXT/i });
    fireEvent.click(downloadBtn);

    await waitFor(() => {
      expect(exporterLib.exportToPoZip).toHaveBeenCalledWith(
        defaultProps.items,
        defaultProps.languages,
        'en',
        'test_translations_po.zip'
      );
      expect(defaultProps.onOpenChange).toHaveBeenCalledWith(false);
    });
  });

  it('warns on nested key prefix/leaf conflicts and allows switching back to Flat', () => {
    render(
      <ExportModal
        {...defaultProps}
        items={[
          { key: 'checkout', en: 'Checkout' },
          { key: 'checkout.title', en: 'Checkout Title' },
        ]}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /JSON \(ZIP\)/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Nested' }));

    expect(screen.getByText(/Nested key conflict warning \(1\)/i)).not.toBeNull();
    expect(screen.getByText('checkout.title')).not.toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Switch to Flat' }));
    expect(screen.queryByText(/Nested key conflict warning/i)).toBeNull();
  });
});
