const path = require('path');
const createNextIntlPlugin = require('next-intl/plugin');
const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');
const nextConfig = {
    reactStrictMode: true,
    poweredByHeader: false,
    webpack(config) {
        config.resolve.alias = {
            ...config.resolve.alias,
            '@tp/types': path.resolve(__dirname, 'packages/types/src/index.ts'),
            '@tp/indicators': path.resolve(__dirname, 'packages/indicators/src/index.ts'),
            '@clerk/nextjs$': path.resolve(__dirname, 'src/open/stubs/clerk.tsx'),
            'socket.io-client$': path.resolve(__dirname, 'src/open/socketShim.ts'),
        };
        return config;
    },
};
module.exports = withNextIntl(nextConfig);
