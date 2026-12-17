import { useApp } from '../context/AppContext';
import { useI18n } from '../context/I18nContext';

export function DemoBanner() {
  const { bundle, demoSlot, profile } = useApp();
  const { t } = useI18n();

  if (!bundle.env.isDemoMode) return null;

  return (
    <div className="demo-banner" data-testid="demo-banner">
      <span className="demo-banner__pill">{t('demoBadge')}</span>
      {profile && (
        <span className="demo-banner__info">
          {profile.displayName}
          {demoSlot && demoSlot !== 'default' ? ` (${demoSlot})` : ''}
        </span>
      )}
    </div>
  );
}
