/** Small preview of a theme for the shop (themes pass designs it). */
export function ThemeSwatch({ theme }: { theme: string }) {
  return <span className="ws-preview" data-theme-swatch={theme} aria-hidden="true" />;
}
