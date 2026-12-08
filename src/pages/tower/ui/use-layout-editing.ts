import { useCallback, useEffect, useState, type Dispatch, type RefObject, type SetStateAction } from 'react';
import { furnitureDefinition, type FurnitureSprite, type Shop, type WallTool } from '../../../entities/tower';
import type { PlacementOrder } from '../model/types';
import type { Tower } from './scene/scene';
import type { Menu, Overlay } from './types';

type FurnitureEdit = { label: string; returnToCatalog?: Shop };

type Props = {
    tower: RefObject<Tower>;
    floor: number;
    preview: boolean;
    running: boolean;
    sandbox: boolean;
    order: PlacementOrder | null;
    menu: Menu | null;
    layoutEditingDisabled: boolean;
    setOverlay: Dispatch<SetStateAction<Overlay | null>>;
    closeMenu: () => void;
    cancelPlacement: () => void;
};

export function useLayoutEditing({
    tower, floor, preview, running, sandbox, order, menu, layoutEditingDisabled, setOverlay, closeMenu, cancelPlacement
}: Props) {
    const [wallTool, setWallTool] = useState<WallTool | null>(null);
    const [furnitureEdit, setFurnitureEdit] = useState<FurnitureEdit | null>(null);

    const clearFurnitureEdit = useCallback(() => {
        tower.current?.cancelFurniturePlacement();
        setFurnitureEdit(null);
    }, [tower]);

    const clearWallTool = useCallback(() => {
        tower.current?.setWallTool(null);
        setWallTool(null);
    }, [tower]);

    useEffect(() => {
        if (furnitureEdit && (menu || order || layoutEditingDisabled)) clearFurnitureEdit();
    }, [furnitureEdit, menu, order, layoutEditingDisabled, clearFurnitureEdit]);

    useEffect(() => {
        if (wallTool && (order || furnitureEdit)) clearWallTool();
    }, [wallTool, order, furnitureEdit, clearWallTool]);

    useEffect(() => {
        clearWallTool();
    }, [floor, preview, running, sandbox, clearWallTool]);

    const chooseWallTool = useCallback((tool: WallTool) => {
        cancelPlacement();
        clearFurnitureEdit();
        tower.current?.setWallTool(tool);
        setWallTool(tool);
        closeMenu();
    }, [cancelPlacement, clearFurnitureEdit, tower, closeMenu]);

    const startFurnitureEdit = useCallback((shop: Shop, id: string, label: string) => {
        cancelPlacement();
        if (tower.current?.beginFurniturePlacement(shop, id)) {
            setFurnitureEdit({ label });
            setOverlay(null);
        }
    }, [cancelPlacement, tower, setOverlay]);

    const buyFurniture = useCallback((shop: Shop, name: FurnitureSprite, price: number) => {
        cancelPlacement();
        if (!tower.current?.beginFurniturePurchase(shop, name)) return false;

        const cost = price ? `${price} CR` : 'за счёт задания';
        setFurnitureEdit({ label: `${furnitureDefinition(name).label} · ${cost}`, returnToCatalog: shop });
        setOverlay(null);
        return true;
    }, [cancelPlacement, tower, setOverlay]);

    function cancelFurnitureEdit() {
        const shop = furnitureEdit?.returnToCatalog;
        clearFurnitureEdit();
        if (shop) setOverlay({ type: 'venue', shop });
    }

    function confirmFurnitureEdit() {
        if (tower.current?.confirmFurniturePlacement()) setFurnitureEdit(null);
    }

    function confirmWallEdit() {
        if (tower.current?.confirmWallEdit()) setWallTool(null);
    }

    return {
        wallTool, furnitureEdit, clearWallTool, clearFurnitureEdit, chooseWallTool, startFurnitureEdit,
        buyFurniture, cancelFurnitureEdit, confirmFurnitureEdit, confirmWallEdit
    };
}
