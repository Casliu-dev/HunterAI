'use client'

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { useMe, useLogout } from '../hooks/useApi'
import type { User } from '../types/api'

interface AuthContextType {
  user: User | null
  isLoading: boolean
  isAuthenticated: boolean
  login: (tokens: { access_token: string; refresh_token: string }) => void
  logout: () => void
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [hydrated, setHydrated] = useState(false)
  const { data: user, isLoading, refetch } = useMe()
  const logoutMutation = useLogout()

  // Hydration: wait for initial query to settle (either runs or skipped via enabled)
  useEffect(() => {
    if (!isLoading) {
      setHydrated(true)
    }
  }, [isLoading])

  const login = async (tokens: { access_token: string; refresh_token: string }) => {
    localStorage.setItem('access_token', tokens.access_token)
    localStorage.setItem('refresh_token', tokens.refresh_token)
    await refetch()
  }

  const logout = () => {
    logoutMutation.mutate()
  }

  // Always render Provider to avoid "useAuth must be used within AuthProvider" errors
  // during brief hydration windows. Children that need auth state can check isLoading.
  return (
    <AuthContext.Provider value={{
      user: hydrated ? (user ?? null) : null,
      isLoading: !hydrated || isLoading,
      isAuthenticated: hydrated && !!user,
      login,
      logout,
    }}>
      {!hydrated && (
        <div className="min-h-screen flex items-center justify-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
        </div>
      )}
      {hydrated && children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}