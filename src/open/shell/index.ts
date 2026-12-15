// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — shell components for the integrator.
// Slots of OpenDashboard: header → <Header/>, right → <MarketsPanel/>,
// bottom → <BottomDock codePanel={…}/>, brandBadge → <PoweredBy/>.
// Messages: register `openShellMessages[locale]` under the `openShell`
// namespace of next-intl (see src/i18n/request.ts).
// ═══════════════════════════════════════════════════════════════════
import en from './messages.en.json'
import es from './messages.es.json'

export { Header } from './Header'
export { MarketsPanel } from './MarketsPanel'
export { BottomDock } from './BottomDock'
export { ProTeaser } from './ProTeaser'
export { DonateCard } from './DonateCard'
export { PoweredBy } from './PoweredBy'

export const OPEN_SHELL_NAMESPACE = 'openShell'
export const openShellMessages = { en, es } as const
