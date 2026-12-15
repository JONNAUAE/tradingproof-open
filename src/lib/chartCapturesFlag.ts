export function chartCapturesBuildEnabled(): boolean {
    return process.env.NEXT_PUBLIC_CHART_CAPTURES_ENABLED === 'true';
}
