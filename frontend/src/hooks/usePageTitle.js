import { useEffect } from "react";

/**
 * FIX: Sets the browser tab title per route.
 * Usage: usePageTitle("Company Management");
 * Result: "Company Management — Interviqo"
 */
function usePageTitle(pageTitle) {
  useEffect(() => {
    const prev = document.title;
    document.title = pageTitle
      ? `${pageTitle} — Interviqo`
      : "Interviqo — Interview Platform";

    return () => {
      document.title = prev;
    };
  }, [pageTitle]);
}

export default usePageTitle;
