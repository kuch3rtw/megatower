import { useSyncExternalStore } from 'react';
import { shallow } from 'zustand/shallow';

// The simulation mutates in place. Publish only immutable UI values.
export function createSnapshot<T extends object>(initial: T) {
  let current = initial;
  const listeners = new Set<() => void>();
  const read = () => current;
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  };
  return {
    read, subscribe,
    publish(next: T) {
      if (shallow(current, next)) return;
      current = next;
      listeners.forEach(listener => listener());
    },
    useSnapshot() {
      return useSyncExternalStore(subscribe, read, read);
    },
  };
}
