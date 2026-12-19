// Compte renvoye par GET /api/auth/me, /login et /register (roadmap etape 24).
export interface AuthUser {
  id: string
  username: string
  email: string | null
}
