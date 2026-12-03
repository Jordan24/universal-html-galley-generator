import { DocxStyle, DocxRelationship, DocxMedia } from '../types/docxTypes';
import { extractDrawingMediaList } from './docxRunParser';

export interface ParsedTableResult {
  tableHtml: string;
  tableMedia: DocxMedia[];
}

/**
 * Parses word/document.xml table nodes (<w:tbl>) into responsive semantic HTML table markup,
 * while also extracting any embedded drawing media.
 */
export function parseDocxTable(
  tblNode: Element,
  _stylesMap: Map<string, DocxStyle>,
  relsMap: Map<string, DocxRelationship>,
  mediaMap: Map<string, DocxMedia>,
  parseRunFn: (rNode: Element, relsMap: Map<string, DocxRelationship>, mediaMap: Map<string, DocxMedia>) => { runHtml: string; runMedia?: DocxMedia }
): ParsedTableResult {
  const rows = tblNode.getElementsByTagName('w:tr');
  const tableMedia: DocxMedia[] = extractDrawingMediaList(tblNode, mediaMap);
  if (rows.length === 0) return { tableHtml: '', tableMedia };

  let html = '<div class="galley-table-wrapper" style="overflow-x: auto; margin: 1.5rem 0;"><table class="galley-table" style="width: 100%; border-collapse: collapse; margin-bottom: 1rem;">';

  for (let r = 0; r < rows.length; r++) {
    const rowEl = rows[r];
    const isHeaderRow = r === 0;
    const cellTag = isHeaderRow ? 'th' : 'td';
    const cells = rowEl.getElementsByTagName('w:tc');

    html += '<tr>';
    for (let c = 0; c < cells.length; c++) {
      const cellEl = cells[c];
      const pNodes = cellEl.getElementsByTagName('w:p');
      let cellContent = '';
      for (let p = 0; p < pNodes.length; p++) {
        let pText = '';
        const rNodes = pNodes[p].getElementsByTagName('w:r');
        for (let ri = 0; ri < rNodes.length; ri++) {
          const { runHtml } = parseRunFn(rNodes[ri], relsMap, mediaMap);
          pText += runHtml;
        }
        if (pText.trim()) {
          cellContent += (cellContent ? ' ' : '') + pText.trim();
        }
      }
      const cellStyle = isHeaderRow
        ? 'padding: 0.6rem 0.75rem; border-bottom: 2px solid #cbd5e1; font-weight: 700; text-align: left;'
        : 'padding: 0.5rem 0.75rem; border-bottom: 1px solid #e2e8f0; text-align: left;';
      html += `<${cellTag} style="${cellStyle}">${cellContent || '&nbsp;'}</${cellTag}>`;
    }
    html += '</tr>';
  }

  html += '</table></div>';
  return { tableHtml: html, tableMedia };
}
