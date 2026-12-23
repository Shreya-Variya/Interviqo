import { createContext, useContext, useState, useEffect } from "react";
import { authStorage } from "../utils/authStorage";

const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(() => {
    const saved = authStorage.getTheme();
    let initialTheme = "light";
    if (saved === "dark" || saved === "light") {
      initialTheme = saved;
    } else if (
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-color-scheme: dark)").matches
    ) {
      initialTheme = "dark";
    }

    if (typeof document !== "undefined") {
      if (initialTheme === "dark") {
        document.documentElement.classList.add("iq-theme-dark");
        document.documentElement.setAttribute("data-theme", "dark");
        document.body.classList.add("iq-theme-dark");
      } else {
        document.documentElement.classList.remove("iq-theme-dark");
        document.documentElement.setAttribute("data-theme", "light");
        document.body.classList.remove("iq-theme-dark");
      }
    }
    return initialTheme;
  });

  const isDark = theme === "dark";

  useEffect(() => {
    authStorage.setTheme(theme);
    if (theme === "dark") {
      document.documentElement.classList.add("iq-theme-dark");
      document.documentElement.setAttribute("data-theme", "dark");
      document.body.classList.add("iq-theme-dark");
    } else {
      document.documentElement.classList.remove("iq-theme-dark");
      document.documentElement.setAttribute("data-theme", "light");
      document.body.classList.remove("iq-theme-dark");
    }
  }, [theme]);

  // Listen for storage events (e.g. if toggled in another tab or guest site)
  useEffect(() => {
    const handleStorageChange = () => {
      const stored = authStorage.getTheme();
      if (stored && stored !== theme) {
        setTheme(stored);
      }
    };
    window.addEventListener("storage", handleStorageChange);
    return () => window.removeEventListener("storage", handleStorageChange);
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  };

  return (
    <ThemeContext.Provider value={{ theme, isDark, toggleTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    // Graceful fallback if used outside provider
    return {
      theme: "light",
      isDark: false,
      toggleTheme: () => {},
      setTheme: () => {},
    };
  }
  return context;
}
