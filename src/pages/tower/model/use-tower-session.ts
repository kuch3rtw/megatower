import { useEffect } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { selectedPlacement } from './placement';
import { load, useGame } from './store';

export function useTowerSession() {
    const state = useGame(useShallow(session => {
        const { game, floor, order, running, ready, resetting, sandbox, developer, error } = session;
        return { game, floor, order, running, ready, resetting, sandbox, developer, error, placement: selectedPlacement(session) };
    }));

    useEffect(() => {
        void load();
        const { syncDay } = useGame.getState();
        window.addEventListener('focus', syncDay);
        document.addEventListener('visibilitychange', syncDay);
        const interval = window.setInterval(syncDay, 1000);

        return () => {
            window.clearInterval(interval);
            window.removeEventListener('focus', syncDay);
            document.removeEventListener('visibilitychange', syncDay);
        };
    }, []);

    return state;
}
