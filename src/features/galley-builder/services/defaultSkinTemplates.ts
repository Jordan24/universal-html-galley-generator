import { escapeHtml } from '../../../shared/utils/stringUtils';

export function toRomanNumeral(num: number): string {
  const map: [number, string][] = [
    [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']
  ];
  let result = '';
  for (const [val, roman] of map) {
    while (num >= val) {
      result += roman;
      num -= val;
    }
  }
  return result;
}

export function generateDefaultHeader(targetUrl?: string): string {
  const domain = targetUrl ? new URL(targetUrl).hostname : 'Academic Journal';
  const jaLogoSvg = `<svg viewBox="0 0 143.02 164.9" style="width: 16px; height: 16px; fill: #ffffff; vertical-align: middle;" aria-hidden="true"><path d="M87.38,68.45l-5.62-12.23-32.83,16.11,22.58-43.23,23.76,45.22,21.64,37.82,2.16,3.78s7.5,14.07,9.33,14.07l14.62-.04-34.99-60.68c-4.1-7.58-31.81-60.3-36.54-69.26l-37.5,71.11c-2.93,5.55-7.36,9.99-12.15,13.79C15.36,89.57,7.99,92.24,0,92.22v13.54c7.13.03,14.1-1.36,20.62-4.33l44.38-21.92.08-.04c-.02,6.14.87,14.72.86,16.48l-.09,30.35c-.02,8.04-4.3,15.05-10.45,19.74-16.69,12.92-41.46.39-41.57-20.55H0c.45,35.77,44.9,53.1,69.2,26.46,6.42-7.06,10.39-15.93,10.42-25.58l-1.21-52.83"/></svg>`;
  return `
    <header class="galley-default-header" style="background: #0f172a; color: #ffffff; padding: 1.5rem 2rem; border-bottom: 3px solid #3b82f6; font-family: system-ui, -apple-system, sans-serif; box-sizing: border-box; width: 100%;">
      <div style="max-width: 860px; margin: 0 auto; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.5rem;">
        <span style="font-size: 1.15rem; font-weight: 700; color: #f8fafc; overflow-wrap: break-word; word-break: break-word; min-width: 0;">${escapeHtml(domain)}</span>
        <span style="font-size: 0.8rem; background: #3b82f6; color: #fff; padding: 0.25rem 0.6rem; border-radius: 4px; font-weight: 600; text-transform: uppercase; display: inline-flex; align-items: center; gap: 0.4rem; flex-shrink: 0;">
          ${jaLogoSvg} HTML Galley
        </span>
      </div>
    </header>
  `;
}

export function generateDefaultFooter(targetUrl?: string): string {
  const domain = targetUrl ? new URL(targetUrl).hostname : 'Academic Journal';
  const year = new Date().getFullYear();
  return `
    <footer class="galley-default-footer" style="background: #0b0f19; color: #94a3b8; padding: 2.5rem 1.5rem; text-align: center; border-top: 1px solid #1e293b; font-size: 0.875rem; font-family: system-ui, -apple-system, sans-serif; box-sizing: border-box; width: 100%;">
      <p style="margin: 0; overflow-wrap: break-word; word-break: break-word;">&copy; ${year} ${escapeHtml(domain)}. All rights reserved.</p>
      <p style="margin-top: 0.5rem; font-size: 0.775rem; color: #64748b; overflow-wrap: break-word; word-break: break-word;">Rendered via Universal HTML Galley Generator • Open Source (Apache 2.0)</p>
    </footer>
  `;
}

export function hexToRgba(hex: string, alpha: number): string {
  let cleanHex = hex.replace(/^#/, '');
  if (cleanHex.length === 3) {
    cleanHex = cleanHex.split('').map(char => char + char).join('');
  }
  if (cleanHex.length !== 6) {
    return `rgba(59, 130, 246, ${alpha})`;
  }
  const num = parseInt(cleanHex, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
