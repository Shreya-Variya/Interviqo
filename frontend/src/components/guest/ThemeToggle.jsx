function ThemeToggle({ isDark, onToggle }) {
  return (
    <button
      type="button"
      className="iq-theme-toggle"
      onClick={onToggle}
      aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
      title={isDark ? "Light theme" : "Dark theme"}
    >
      <span className="iq-theme-toggle-icon">{isDark ? "☀" : "☾"}</span>
      <span className="iq-theme-toggle-label">{isDark ? "Light" : "Dark"}</span>
    </button>
  );
}

export default ThemeToggle;
