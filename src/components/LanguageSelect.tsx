import { useI18n } from '../context/I18nContext';
import type { Language } from '../types/models';

interface LanguageSelectProps {
  id?: string;
  value: Language;
  onChange: (lang: Language) => void;
  testId?: string;
}

export function LanguageSelect({ id, value, onChange, testId }: LanguageSelectProps) {
  const { t } = useI18n();

  return (
    <select
      id={id}
      className="select"
      value={value}
      data-testid={testId ?? 'language-select'}
      onChange={(e) => onChange(e.target.value as Language)}
    >
      <option value="zh-TW">{t('langZhTW')}</option>
      <option value="en">{t('langEn')}</option>
      <option value="vi">{t('langVi')}</option>
    </select>
  );
}
