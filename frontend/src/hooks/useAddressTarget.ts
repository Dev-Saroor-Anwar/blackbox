import { useEffect, useSyncExternalStore } from "react";

const subscribe = (onChange: () => void) => {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
};
const readHash = () => window.location.hash.slice(1);

/**
 * The id after "#" in the address. Browsers jump to it when the page loads, but our content
 * arrives later, so this scrolls to it once `ready`.
 */
export function useAddressTarget(ready: boolean) {
  const id = useSyncExternalStore(subscribe, readHash, () => "");
  useEffect(() => {
    if (ready && id) document.getElementById(id)?.scrollIntoView({ block: "center" });
  }, [ready, id]);
  return id;
}
