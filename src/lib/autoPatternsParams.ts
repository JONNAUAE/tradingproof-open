export const AUTO_PATTERNS_ID = 'auto_patterns';
export const AUTO_PATTERNS_LABEL_KEYS: Record<string, string> = {
    mode: 'zigzagMode',
    pivot_arm: 'pivotArm',
    sensitivity: 'sensitivity',
    min_accuracy: 'minAccuracy',
    show_in_progress: 'showInProgress',
    show_targets: 'showTargets',
    show_labels: 'showLabels',
    fam_hs: 'families.hs',
    fam_inv_hs: 'families.invHs',
    fam_double: 'families.double',
    fam_triangle: 'families.triangle',
    fam_wedge: 'families.wedge',
    fam_rectangle: 'families.rectangle',
};
export const AUTO_PATTERNS_UNITS: Record<string, string> = {
    min_accuracy: '%',
};
export const AUTO_PATTERNS_FAMILIES = [
    'hs', 'invHs', 'double', 'triangle', 'wedge', 'rectangle',
] as const;
export type AutoPatternFamily = (typeof AUTO_PATTERNS_FAMILIES)[number];
