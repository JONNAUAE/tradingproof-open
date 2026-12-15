import { chartCapturesBuildEnabled } from '@/lib/chartCapturesFlag';
export function chartCameraBuildEnabled(): boolean {
    return process.env.NEXT_PUBLIC_CHART_CAMERA_JOURNAL_ENABLED === 'true' && chartCapturesBuildEnabled();
}
