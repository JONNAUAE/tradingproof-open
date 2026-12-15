'use client'
// ═══════════════════════════════════════════════════════════════════
// TradingProof Open — inert stand-in for `@clerk/nextjs` (aliased in next.config.js and tsconfig.json).
//
// Open has no accounts: there is never a signed-in user and nothing is walled. Only the exports the
// chart closure uses exist here; each one behaves like "loaded, signed out".
// ═══════════════════════════════════════════════════════════════════
import type { ReactNode } from 'react'

export interface OpenClerkUser {
  id: string
  publicMetadata: Record<string, unknown>
  primaryEmailAddress?: { emailAddress: string } | null
  [key: string]: unknown
}

export interface UseUserReturn {
  isLoaded: boolean
  isSignedIn: boolean
  user: OpenClerkUser | null | undefined
}

const SIGNED_OUT: UseUserReturn = { isLoaded: true, isSignedIn: false, user: null }

/** Always "loaded, signed out". */
export function useUser(): UseUserReturn {
  return SIGNED_OUT
}

/** Always "loaded, signed out"; `getToken` resolves to null. */
export function useAuth() {
  return { isLoaded: true as const, isSignedIn: false as const, userId: null, getToken: async () => null as string | null }
}

/** Children shown only to a signed-in user: never in Open. */
export function SignedIn(_props: { children?: ReactNode }): null {
  return null
}

/**
 * Children shown to a signed-out user. Open has no accounts at all, so there is nothing to sign in to:
 * the only use in the chart is the «Sign in» link, which is hidden.
 */
export function SignedOut(_props: { children?: ReactNode }): null {
  return null
}

/** Account menu: nothing to show without accounts (its sub-components too). */
function UserButtonBase(_props: Record<string, unknown>): null {
  return null
}
function UserButtonMenuItems(_props: { children?: ReactNode }): null {
  return null
}
function UserButtonLink(_props: Record<string, unknown>): null {
  return null
}
export const UserButton = Object.assign(UserButtonBase, { MenuItems: UserButtonMenuItems, Link: UserButtonLink })

export function ClerkProvider({ children }: { children?: ReactNode; [key: string]: unknown }) {
  return <>{children}</>
}
