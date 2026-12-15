import { defineOrderFlowSlice } from './types';
export interface SectionSlice {
    sectionExpanded: boolean;
    setSectionExpanded: (expanded: boolean) => void;
    toggleSectionExpanded: () => void;
}
export const sectionSlice = defineOrderFlowSlice<SectionSlice>({
    id: 'section',
    create: (set, get) => ({
        sectionExpanded: true,
        setSectionExpanded: (expanded) => set({ sectionExpanded: expanded }),
        toggleSectionExpanded: () => set({ sectionExpanded: !get().sectionExpanded }),
    }),
    persistKeys: ['sectionExpanded'],
});
