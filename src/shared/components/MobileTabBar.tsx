import React from 'react';
import { SlidersHorizontal, Eye } from 'lucide-react';
import styles from './MobileTabBar.module.css';

export type MobileTab = 'controls' | 'preview';

interface MobileTabBarProps {
  activeTab: MobileTab;
  onTabChange: (tab: MobileTab) => void;
  hasPaper: boolean;
  hasEdits?: boolean;
}

export const MobileTabBar: React.FC<MobileTabBarProps> = ({
  activeTab,
  onTabChange,
  hasPaper,
  hasEdits = false,
}) => {
  const isReady = hasPaper;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const nextTab: MobileTab = activeTab === 'controls' ? 'preview' : 'controls';
      onTabChange(nextTab);
      document.getElementById(`tab-${nextTab}`)?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      onTabChange('controls');
      document.getElementById('tab-controls')?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      onTabChange('preview');
      document.getElementById('tab-preview')?.focus();
    }
  };

  return (
    <nav
      className={styles.tabNav}
      aria-label="Mobile View Navigation"
      role="tablist"
      onKeyDown={handleKeyDown}
    >
      <button
        type="button"
        role="tab"
        id="tab-controls"
        aria-selected={activeTab === 'controls'}
        aria-controls="panel-controls"
        tabIndex={activeTab === 'controls' ? 0 : -1}
        className={`${styles.tabBtn} ${activeTab === 'controls' ? styles.tabBtnActive : ''}`}
        onClick={() => onTabChange('controls')}
      >
        <SlidersHorizontal size={16} />
        <span className={styles.tabLabelFull}>Document & Options</span>
        <span className={styles.tabLabelShort}>Options</span>
      </button>

      <button
        type="button"
        role="tab"
        id="tab-preview"
        aria-selected={activeTab === 'preview'}
        aria-controls="panel-preview"
        tabIndex={activeTab === 'preview' ? 0 : -1}
        className={`${styles.tabBtn} ${activeTab === 'preview' ? styles.tabBtnActive : ''}`}
        onClick={() => onTabChange('preview')}
      >
        <div className={styles.previewLabelWrapper}>
          <Eye size={16} />
          <span className={styles.tabLabelFull}>Live Preview</span>
          <span className={styles.tabLabelShort}>Preview</span>
          {isReady && (
            <span
              className={`${styles.badge} ${hasEdits ? styles.badgeEdited : styles.badgeReady}`}
              title={hasEdits ? 'Preview has custom edits' : 'Galley rendered and ready'}
            >
              {hasEdits ? 'Edited' : 'Ready'}
            </span>
          )}
        </div>
      </button>
    </nav>
  );
};
