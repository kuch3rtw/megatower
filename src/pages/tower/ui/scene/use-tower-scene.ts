import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { useGame } from '../../model/store';
import type { Overlay } from '../types';
import { mountTowerScene } from './mount-tower-scene';
import { Tower } from './scene';

export function useTowerScene(ready: boolean, setOverlay: Dispatch<SetStateAction<Overlay | null>>) {
    const parent = useRef<HTMLDivElement>(null);
    const labels = useRef<HTMLDivElement>(null);
    const tower = useRef<Tower | null>(null);
    const previewMode = useRef(false);
    const [loadingProgress, setLoadingProgress] = useState<number | null>(null);
    const [firstFrame, setFirstFrame] = useState(false);
    const [furnitureChoice, setFurnitureChoice] = useState({ valid: false, reason: '' });
    const [wallChoice, setWallChoice] = useState({ valid: false, selected: false });

    useEffect(() => {
        if (!ready || !parent.current || !labels.current) return;

        let active = true;
        const canInspect = () => active && !useGame.getState().game.story?.active;
        const scene = new Tower(
            useGame.getState,
            previewMode,
            labels.current,
            shop => {
                if (canInspect()) setOverlay({ type: 'venue', shop });
            },
            (valid, reason = '') => {
                if (active) setFurnitureChoice(current =>
                    current.valid === valid && current.reason === reason ? current : { valid, reason });
            },
            (shop, id, name, footprint, image, flipped) => {
                if (canInspect()) setOverlay({ type: 'furniture', shop, id, name, footprint, image, flipped });
            },
            (valid, selected) => {
                if (active) setWallChoice(current =>
                    current.valid === valid && current.selected === selected ? current : { valid, selected });
            },
            progress => { if (active) setLoadingProgress(progress); },
            () => { if (active) setFirstFrame(true); }
        );
        tower.current = scene;
        const unmount = mountTowerScene(parent.current, scene, () => useGame.getState().running);

        return () => {
            active = false;
            tower.current = null;
            unmount();
        };
    }, [ready, setOverlay]);

    return { parent, labels, tower, previewMode, loadingProgress, firstFrame, furnitureChoice, wallChoice };
}
