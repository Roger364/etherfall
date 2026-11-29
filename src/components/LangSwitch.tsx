import { LANGS, type Lang } from '../game/i18nProvider';
import { useI18n } from '../game/i18nProvider';

export function LangSwitch({ compact = false }: { compact?: boolean }) {
  const { lang, setLang, t } = useI18n();
  return (
    <label className={`lang-switch ${compact ? 'compact' : ''}`} title={t('app.lang')}>
      <span className="lang-label" aria-hidden="true">
        LANG
      </span>
      <select
        value={lang}
        onChange={(e) => setLang(e.target.value as Lang)}
        aria-label={t('app.lang')}
      >
        {LANGS.map((entry) => (
          <option key={entry.id} value={entry.id}>
            {compact ? entry.short : `${entry.short} · ${entry.label}`}
          </option>
        ))}
      </select>
    </label>
  );
}
