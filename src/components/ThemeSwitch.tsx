import { useI18n } from "../i18n";
import { useTheme } from "../logic/theme";

/** Shows what a click brings: the moon in the light, the sun in the dark. */
export function ThemeSwitch() {
  const { t } = useI18n();
  const [theme, toggle] = useTheme();
  const label = theme === "dark" ? t.theme.toLight : t.theme.toDark;
  return (
    <button type="button" className="icon theme-switch" aria-label={label} title={label} onClick={toggle}>
      <svg viewBox="0 0 20 20" aria-hidden="true">
        {theme === "dark" ? (
          <>
            <circle cx="10" cy="10" r="3.4" />
            <path d="M10 2.2v2M10 15.8v2M2.2 10h2M15.8 10h2M4.5 4.5l1.4 1.4M14.1 14.1l1.4 1.4M15.5 4.5l-1.4 1.4M5.9 14.1l-1.4 1.4" />
          </>
        ) : (
          <path d="M16.4 12.1A7 7 0 0 1 7.9 3.6a7 7 0 1 0 8.5 8.5Z" />
        )}
      </svg>
    </button>
  );
}
