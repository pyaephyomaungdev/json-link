export interface EditingCell {
  key: string;
  field: string; // 'key' or language code
  value: string;
}

export interface SelectedCell {
  key: string;
  field: string;
  colIndex: number;
  rowIndex: number;
}

export interface ContextMenuState {
  x: number;
  y: number;
  key: string;
  field: string;
  rowIndex: number;
  colIndex: number;
}

// Convert column index to Excel column letters (0 -> A, 1 -> B, etc.)
export function getColumnLetter(colIndex: number): string {
  let letter = '';
  while (colIndex >= 0) {
    letter = String.fromCharCode((colIndex % 26) + 65) + letter;
    colIndex = Math.floor(colIndex / 26) - 1;
  }
  return letter;
}
