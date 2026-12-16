import type { Lang } from "../i18n/languages";

/*
 * Drawn here instead of using emoji: Windows has no flag emoji and shows two letters in their place.
 * All of them 3:2, so they line up in the menu whatever the real proportions are.
 */
const FLAGS: Record<Lang, React.ReactNode> = {
  sk: (
    <>
      <path fill="#fff" d="M0 0h60v40H0z" />
      <path fill="#0b4ea2" d="M0 13.3h60v13.4H0z" />
      <path fill="#ee1c25" d="M0 26.7h60V40H0z" />
      {/* the shield: a white double cross on three blue hills */}
      <path fill="#fff" d="M9 7h22v13c0 7-5 11-11 14C14 31 9 27 9 20z" />
      <path fill="#ee1c25" d="M10.7 8.7h18.6V20c0 6-4.2 9.4-9.3 12.1C14.9 29.4 10.7 26 10.7 20z" />
      <path fill="#fff" d="M18.6 11h2.8v3h3.8v2.8h-3.8v2.6h5.2v2.8h-5.2v5h-2.8v-5h-5.2v-2.8h5.2v-2.6h-3.8V14h3.8z" />
      <path
        fill="#0b4ea2"
        d="M12.3 25.5c1.2-1.7 3.3-1.9 4.6-.8 1.3-2 4.9-2 6.2 0 1.3-1.1 3.4-.9 4.6.8-1.7 2.8-4.5 4.8-7.7 6.6-3.2-1.8-6-3.8-7.7-6.6z"
      />
    </>
  ),
  cs: (
    <>
      <path fill="#fff" d="M0 0h60v20H0z" />
      <path fill="#d7141a" d="M0 20h60v20H0z" />
      <path fill="#11457e" d="m0 0 30 20L0 40z" />
    </>
  ),
  de: (
    <>
      <path fill="#000" d="M0 0h60v13.3H0z" />
      <path fill="#d00" d="M0 13.3h60v13.4H0z" />
      <path fill="#ffce00" d="M0 26.7h60V40H0z" />
    </>
  ),
  en: (
    <>
      <path fill="#012169" d="M0 0h60v40H0z" />
      <path stroke="#fff" strokeWidth="8" d="m0 0 60 40M60 0 0 40" />
      <path
        fill="#c8102e"
        d="m0 0 30 20-1.5 2.2-30-20zM60 40 30 20l1.5-2.2 30 20zM60 0 30 20l-1.5-2.2 30-20zM0 40l30-20 1.5 2.2-30 20z"
      />
      <path stroke="#fff" strokeWidth="13" d="M30 0v40M0 20h60" />
      <path stroke="#c8102e" strokeWidth="8" d="M30 0v40M0 20h60" />
    </>
  ),
};

export function Flag({ lang }: { lang: Lang }) {
  return (
    <svg className="flag" viewBox="0 0 60 40" aria-hidden="true">
      {FLAGS[lang]}
    </svg>
  );
}
