import { useEffect } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { load, useGame } from './store';

export function useTowerSession() {
    const state = useGame(useShallow(({
        game, floor, order, running, reservedEntrance, ready, resetting, sandbox, developer, error, shift
    }) => ({
        game, floor, order, running, reservedEntrance, ready, resetting, sandbox, developer, error, entry: shift?.entry
    })));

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
