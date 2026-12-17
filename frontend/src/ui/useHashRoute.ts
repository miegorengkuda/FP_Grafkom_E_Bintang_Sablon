import { useCallback, useEffect, useState } from "react";
import { parseRoute, type Route } from "./routing";

/** Keep React in sync with the location hash and expose a navigate helper. */
export function useHashRoute(): readonly [Route, (route: Route) => void] {
  const [route, setRoute] = useState<Route>(() =>
    parseRoute(window.location.hash),
  );

  useEffect(() => {
    const handleHashChange = () => {
      setRoute(parseRoute(window.location.hash));
    };
    window.addEventListener("hashchange", handleHashChange);
    return () => window.removeEventListener("hashchange", handleHashChange);
  }, []);

  const navigate = useCallback((next: Route) => {
    if (parseRoute(window.location.hash) === next) {
      window.scrollTo({ top: 0 });
      return;
    }
    window.location.hash = next;
  }, []);

  return [route, navigate] as const;
}
