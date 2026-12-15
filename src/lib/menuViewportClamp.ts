export interface MenuBox {
    width: number;
    height: number;
}
export const MENU_VIEWPORT_MARGIN = 8;
export function clampMenuToViewport(x: number, y: number, menu: MenuBox, viewport: MenuBox, margin: number = MENU_VIEWPORT_MARGIN): {
    left: number;
    top: number;
} {
    const maxLeft = viewport.width - menu.width - margin;
    const maxTop = viewport.height - menu.height - margin;
    return {
        left: Math.max(margin, Math.min(x, maxLeft)),
        top: Math.max(margin, Math.min(y, maxTop)),
    };
}
