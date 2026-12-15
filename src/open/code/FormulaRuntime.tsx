'use client'
// TradingProof Open — mount once next to the chart (renders nothing). Keeps formula indicators
// drawn and imports `?ind=` links even while the code panel is closed.
import { useEffect } from 'react'
import { chartFormulaBridge } from './chartLink'
import { startFormulaRuntime } from './runtime'

export default function FormulaRuntime() {
  useEffect(() => startFormulaRuntime(chartFormulaBridge), [])
  return null
}
