let activeOverlays = 0;
const listeners = new Set<() => void>();

export function subscribeLoadingOverlays(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function hasLoadingOverlay() {
  return activeOverlays > 0;
}

export function hasServerLoadingOverlay() {
  return false;
}

export function registerLoadingOverlay() {
  activeOverlays += 1;
  listeners.forEach((listener) => listener());
  return () => {
    activeOverlays -= 1;
    listeners.forEach((listener) => listener());
  };
}
