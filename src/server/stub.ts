// TradingProof Open — features of the full TradingProof product (Proof, broker, alerts, journal,
// order-book heat…) that this open edition does not ship. Their routes answer 204 so the
// chart's leftover calls end quietly instead of 404s in the console.

import { noContent } from './http'

export const privateFeature = (): Response => noContent()
