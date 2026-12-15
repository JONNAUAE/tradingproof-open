import type { V3ToolDef } from './v3Registry';
import { HORIZONTAL_RAY_TOOL } from './horizontalRay';
import { DATE_RANGE_TOOL } from './dateRange';
import { PRICE_RANGE_TOOL } from './priceRange';
import { NOTE_TOOL } from './note';
import { PRICE_LABEL_TOOL } from './priceLabel';
import { HIGHLIGHTER_TOOL } from './highlighter';
export const V3_TOOLS_A: readonly V3ToolDef[] = [
    HORIZONTAL_RAY_TOOL,
    DATE_RANGE_TOOL,
    PRICE_RANGE_TOOL,
    NOTE_TOOL,
    PRICE_LABEL_TOOL,
    HIGHLIGHTER_TOOL,
];
