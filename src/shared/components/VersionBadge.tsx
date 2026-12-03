import React from 'react';
import styles from './VersionBadge.module.css';

export const VersionBadge: React.FC = () => {
  const version = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '0.0.0';
  const commitSha = typeof __APP_COMMIT_SHA__ !== 'undefined' ? __APP_COMMIT_SHA__ : '';
  const displayLabel = commitSha ? `v${version} (${commitSha})` : `v${version}`;

  return (
    <div
      className={styles.versionBadge}
      aria-label={`Application version ${displayLabel}`}
    >
      {displayLabel}
    </div>
  );
};
