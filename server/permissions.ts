import type { Permission, UserRole } from '../src/types/mms.ts';

/** Permissions from the primary role plus any staff roles. Super admins hold every permission. */
export function permissionsFor(role: UserRole, extra: readonly string[]): Permission[] {
  if (role === 'admin') return ['admin', 'moderation', 'finance', 'support'];
  const p = new Set<Permission>();
  if (extra.includes('editor')) {
    p.add('moderation');
    p.add('support');
  }
  if (extra.includes('finance')) {
    p.add('finance');
    p.add('support');
  }
  return [...p];
}
