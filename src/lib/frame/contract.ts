import { createContext } from 'react';
export const TOUR_ATTR = 'data-tour' as const;
export type TourZone = 'proof' | 'top' | 'views' | 'draw' | 'legend' | 'rail' | 'range' | 'dock';
export const TOUR_ZONES: readonly TourZone[] = ['proof', 'top', 'views', 'draw', 'legend', 'rail', 'range', 'dock'];
export const UI_ATTR = 'data-ui' as const;
export const FRAME_EVENTS = {
    tourStart: 'tp:tour-start',
    paletteOpen: 'tp:palette-open',
} as const;
export const DrawingRailContext = createContext<boolean>(false);
export const BottomBarContext = createContext<boolean>(false);
