// Compte renvoye par GET /api/auth/me, /login et /register (roadmap etape 24).
export interface AuthUser {
  id: string
  username: string
  email: string | null
  // Roadmap etape 25 : 'admin' modifie et supprime les fiches du catalogue
  // et gere la corbeille. Sert seulement a masquer des boutons : le backend
  // refuse de toute facon (403).
  role: UserRole
  /** Date d'inscription (ISO 8601). */
  createdAt?: string
  /** Administrateur seulement : demandes d'inscription a traiter. */
  pendingSignups?: number
  /** Administrateur seulement : chapitres lus au-dela des chapitres connus. */
  pendingChapterReports?: number
}

/** Demande d'inscription en attente (GET /api/signup-requests). */
export interface SignupRequest {
  id: string
  username: string
  email: string | null
  note: string | null
  requestedAt: string
}

export type UserRole = 'user' | 'admin'
