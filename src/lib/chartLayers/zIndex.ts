import type { LayerSlot } from './types';
export const LAYER_Z = {
    under: {
        footprint_style: 0,
        of2_heat: 1,
        sd_vp: 10,
        hvn_lvn: 12,
        tpo: 14,
        liquidations: 30,
        trade_bubbles: 32,
        stop_run: 40,
        sweeps: 42,
        level_flip: 44,
        n3_draw_objects: 90,
    },
    over: {
        alert_markers: 5,
        of2_gamma: 7,
        cluster_magnifier: 10,
        crosshair_echo: 20,
        axis_alert_preview: 30,
        of2_detail: 25,
        of2_lens: 15,
    },
} as const;
export const LAYER_TOOLTIP_Z = 55;
export type UnderLayerId = keyof typeof LAYER_Z.under;
export type OverLayerId = keyof typeof LAYER_Z.over;
export type LayerId = UnderLayerId | OverLayerId;
export interface LayerZEntry {
    slot: LayerSlot;
    id: LayerId;
    z: number;
}
export function layerZ<S extends LayerSlot>(slot: S, id: keyof (typeof LAYER_Z)[S]): number {
    return (LAYER_Z[slot] as Record<string, number>)[id as string];
}
export function layerZTable(): ReadonlyArray<LayerZEntry> {
    const out: LayerZEntry[] = [];
    for (const [id, z] of Object.entries(LAYER_Z.under))
        out.push({ slot: 'under', id: id as LayerId, z });
    for (const [id, z] of Object.entries(LAYER_Z.over))
        out.push({ slot: 'over', id: id as LayerId, z });
    return out;
}
