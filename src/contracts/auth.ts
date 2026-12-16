import type { AuthProviderKind, UserAccount, UserId } from '../domain/index.ts';

export type SessionAuthMode = 'mvp_mock_profile_switch' | 'remote_authenticated';

export interface SessionContext {
  readonly mode: SessionAuthMode;
  readonly activeUser: UserAccount | null;
  readonly supportedFutureProviders: readonly AuthProviderKind[];
}

/**
 * Contrato para abstrair a sessão atual (modo mock local no MVP)
 * do futuro serviço de autenticação com backend real.
 */
export interface SessionServiceContract {
  getCurrentSession(): Promise<SessionContext>;
  selectMockUser(userId: UserId | null): Promise<SessionContext>;
}
