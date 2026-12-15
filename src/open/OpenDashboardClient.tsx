'use client'
// The chart is canvas + browser-only state (localStorage, ResizeObserver): it renders on the client only,
// exactly like TradingProof's own chart route. OpenApp mounts every part of the app in the dashboard.
import dynamic from 'next/dynamic'

const OpenApp = dynamic(() => import('./OpenApp').then((m) => ({ default: m.OpenApp })), {
  ssr: false,
  loading: () => <div className="h-[100dvh] w-full bg-bg-primary" aria-busy="true" />,
})

export function OpenDashboardClient() {
  return <OpenApp />
}
