import { memo, useState } from 'react';
import type { FloorGrid } from '../../../../entities/tower';
import { useGame } from '../../model/store';
import type { TowerMode } from '../types';
import styles from '../tower.module.less';

type Props = {
    hidden: boolean;
    floor: number;
    grid: FloorGrid;
    ready: boolean;
    running: boolean;
    resetting: boolean;
    sandbox: boolean;
    preview: boolean;
    towerPreview: boolean;
    developer: boolean;
    controlsDisabled: boolean;
    layoutEditingDisabled: boolean;
    interiorGrid: boolean;
    showMode: (mode: TowerMode) => void;
    changeDeveloper: (active: boolean) => Promise<void>;
    closeMenu: () => void;
    toggleInteriorGrid: () => void;
    requestReset: () => void;
};

export const SettingsPanel = memo(function SettingsPanel({
    hidden, floor, grid, ready, running, resetting, sandbox, preview, towerPreview, developer,
    controlsDisabled, layoutEditingDisabled, interiorGrid, showMode, changeDeveloper, closeMenu,
    toggleInteriorGrid, requestReset
}: Props) {
    const [gridError, setGridError] = useState('');

    return (
        <section className={styles['control-section']} hidden={hidden}>
            <div className={styles['modes']} role="group" aria-label="Режим просмотра">
                <button type="button" aria-pressed={!preview && !sandbox} disabled={!ready || running || resetting} onClick={() => showMode('game')}>Игра</button>
                <button type="button" aria-pressed={preview && !towerPreview} disabled={!ready || running || resetting || developer} onClick={() => showMode('preview')}>Арт-превью</button>
                <button type="button" aria-pressed={towerPreview} disabled={!ready || running || resetting || developer} onClick={() => showMode('tower')}>Превью башни</button>
                {import.meta.env.DEV && !developer && <button type="button" aria-pressed={sandbox}
                    disabled={!ready || running || resetting} onClick={() => showMode('sandbox')}>Тестовый квартал</button>}
                {import.meta.env.DEV && !developer && <button type="button"
                    disabled={!ready || running || resetting || sandbox || preview} onClick={() => void changeDeveloper(true)}>Режим разработчика</button>}
            </div>
            {!preview && <form className={styles['floor-grid-form']} key={`${floor}:${grid.width}:${grid.height}`} onSubmit={event => {
                event.preventDefault();
                const data = new FormData(event.currentTarget);
                if (useGame.getState().resizeViewedFloor({ width: Number(data.get('width')), height: Number(data.get('height')) })) {
                    setGridError('');
                    closeMenu();
                } else {
                    setGridError('Размер должен вмещать все открытые клетки этажа.');
                }
            }}>
                <fieldset disabled={layoutEditingDisabled} onChange={() => setGridError('')}>
                    <legend>Сетка {floor + 1}-го этажа</legend>
                    <label>Ширина<input name="width" type="number" step="1" min="1" required defaultValue={grid.width} /></label>
                    <label>Глубина<input name="height" type="number" step="1" min="1" required defaultValue={grid.height} /></label>
                    <button type="submit">Применить</button>
                </fieldset>
                {gridError && <small role="alert">{gridError}</small>}
            </form>}
            <div className={styles['settings-actions']}>
                <button type="button" className={styles['grid-toggle']} aria-pressed={interiorGrid} onClick={toggleInteriorGrid}>Сетка интерьера</button>
                {!preview && !developer && <button type="button" className={styles['reset-progress']} disabled={controlsDisabled || running} onClick={requestReset}>Сбросить прогресс</button>}
            </div>
        </section>
    );
});
