export function pwaBuildEnabled(): boolean {
    return process.env.NEXT_PUBLIC_PWA_ENABLED === 'true';
}
export function mobileSpace0303BuildEnabled(): boolean {
    return process.env.NEXT_PUBLIC_MOBILE_SPACE_0303_ENABLED === 'true';
}
export function mobileWelcomeBuildEnabled(): boolean {
    return process.env.NEXT_PUBLIC_MOBILE_WELCOME_ENABLED === 'true';
}
