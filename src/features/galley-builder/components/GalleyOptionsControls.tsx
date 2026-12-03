import React from 'react';
import { RotateCcw } from 'lucide-react';
import { GalleyDisplayOptions } from '../../../shared/types/galleyTypes';
import { getDefaultGalleyOptions } from '../services/galleyOptionsStorage';
import { HeaderVisibilityCard } from './cards/HeaderVisibilityCard';
import { TypographyCard } from './cards/TypographyCard';
import { HeadingStyleCard } from './cards/HeadingStyleCard';
import { AbstractStyleCard } from './cards/AbstractStyleCard';
import { FootnoteStyleCard } from './cards/FootnoteStyleCard';
import { ContainerWidthCard } from './cards/ContainerWidthCard';
import styles from './GalleyOptionsControls.module.css';

interface GalleyOptionsControlsProps {
  options: GalleyDisplayOptions;
  onOptionsChange: (newOptions: GalleyDisplayOptions) => void;
  hasScrapedTemplate?: boolean;
}

export const GalleyOptionsControls: React.FC<GalleyOptionsControlsProps> = ({
  options,
  onOptionsChange,
  hasScrapedTemplate = false,
}) => {
  const handleResetDefaults = () => {
    onOptionsChange(getDefaultGalleyOptions(hasScrapedTemplate));
  };

  return (
    <>
      {/* Card 1: Header Elements Visibility */}
      <HeaderVisibilityCard options={options} onOptionsChange={onOptionsChange} />

      {/* Card 2: Typography & Alignment */}
      <TypographyCard options={options} onOptionsChange={onOptionsChange} />

      {/* Card 3: Headings & Hierarchy */}
      <HeadingStyleCard options={options} onOptionsChange={onOptionsChange} />

      {/* Card 4: Abstract Presentation */}
      <AbstractStyleCard options={options} onOptionsChange={onOptionsChange} />

      {/* Card 5: Footnotes & References */}
      <FootnoteStyleCard options={options} onOptionsChange={onOptionsChange} />

      {/* Card 6: Reading Container Width */}
      <ContainerWidthCard options={options} onOptionsChange={onOptionsChange} />

      {/* Reset Preferences to Defaults */}
      <div className={styles.resetRow}>
        <button
          type="button"
          className={styles.resetBtn}
          onClick={handleResetDefaults}
          title="Reset all display options back to publisher defaults"
          aria-label="Reset display options to defaults"
        >
          <RotateCcw size={14} />
          Reset Options to Defaults
        </button>
      </div>
    </>
  );
};


