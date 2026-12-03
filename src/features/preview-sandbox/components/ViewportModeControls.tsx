import React from 'react';
import { Monitor, Tablet, Smartphone, RefreshCw } from 'lucide-react';
import styles from './PreviewSandbox.module.css';

export type ViewportMode = 'desktop' | 'tablet' | 'mobile';

export function getViewportWidth(viewport: ViewportMode): string {
  switch (viewport) {
    case 'mobile':
      return '390px';
    case 'tablet':
      return '768px';
    case 'desktop':
    default:
      return '100%';
  }
}

interface ViewportModeControlsProps {
  viewport: ViewportMode;
  onViewportChange: (mode: ViewportMode) => void;
  onRefresh?: () => void;
  isSpinning?: boolean;
}

export const ViewportModeControls: React.FC<ViewportModeControlsProps> = ({
  viewport,
  onViewportChange,
  onRefresh,
  isSpinning = false,
}) => {
  return (
    <div className={styles.deviceControls}>
      <div className={styles.devicePresetGroup}>
        <button
          type="button"
          className={`${styles.deviceBtn} ${styles.devicePresetBtn} ${viewport === 'desktop' ? styles.deviceBtnActive : ''}`}
          onClick={() => onViewportChange('desktop')}
          aria-label="Desktop Viewport Mode"
          title="Desktop View"
        >
          <Monitor size={15} /> <span className={styles.deviceBtnText}>Desktop</span>
        </button>
        <button
          type="button"
          className={`${styles.deviceBtn} ${styles.devicePresetBtn} ${viewport === 'tablet' ? styles.deviceBtnActive : ''}`}
          onClick={() => onViewportChange('tablet')}
          aria-label="Tablet Viewport Mode"
          title="Tablet View"
        >
          <Tablet size={15} /> <span className={styles.deviceBtnText}>Tablet</span>
        </button>
        <button
          type="button"
          className={`${styles.deviceBtn} ${styles.devicePresetBtn} ${viewport === 'mobile' ? styles.deviceBtnActive : ''}`}
          onClick={() => onViewportChange('mobile')}
          aria-label="Mobile Viewport Mode"
          title="Mobile View"
        >
          <Smartphone size={15} /> <span className={styles.deviceBtnText}>Mobile</span>
        </button>
      </div>

      {onRefresh && (
        <button
          type="button"
          className={`${styles.deviceBtn} ${styles.refreshBtn}`}
          onClick={onRefresh}
          aria-label="Refresh live preview sandbox"
          title="Refresh preview"
        >
          <RefreshCw size={14} className={isSpinning ? 'animate-spin' : ''} />
        </button>
      )}
    </div>
  );
};
