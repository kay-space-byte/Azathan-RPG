import type {
  RpgSystemAdapter,
  RpgSystemId,
  SystemCharacterPayloadMigrationResult,
  SystemValidationResult
} from '../domain/index.ts';
import { pf2eSystemAdapter } from './pf2e/adapter.ts';

export class RpgSystemRegistry {
  private readonly adapters = new Map<RpgSystemId, RpgSystemAdapter>();

  register(adapter: RpgSystemAdapter): void {
    this.adapters.set(adapter.id, adapter);
  }

  get(systemId: RpgSystemId): RpgSystemAdapter | null {
    return this.adapters.get(systemId) ?? null;
  }

  listAll(): readonly RpgSystemAdapter[] {
    return Array.from(this.adapters.values());
  }

  validateCharacterPayload(
    systemId: RpgSystemId,
    payload: unknown
  ): SystemValidationResult {
    const adapter = this.get(systemId);
    if (!adapter) {
      return {
        valid: false,
        issues: [{ path: 'systemId', code: 'unsupported_system', message: 'No validator is registered for this RPG system.' }]
      };
    }
    return adapter.validateCharacterPayload(payload);
  }

  migrateCharacterPayload(
    systemId: RpgSystemId,
    payload: unknown
  ): SystemCharacterPayloadMigrationResult {
    const adapter = this.get(systemId);
    return adapter?.migrateCharacterPayload?.(payload) ?? { status: 'not_applicable' };
  }

  validateInventoryItemPayload(systemId: RpgSystemId, payload: unknown): SystemValidationResult {
    const adapter = this.get(systemId);
    if (!adapter) {
      return {
        valid: false,
        issues: [{ path: 'systemId', code: 'unsupported_system', message: 'No item validator is registered for this RPG system.' }]
      };
    }
    return adapter.validateInventoryItemPayload(payload);
  }

  validateCharacterLevel(systemId: RpgSystemId, level: unknown): SystemValidationResult {
    const adapter = this.get(systemId);
    if (!adapter) {
      return {
        valid: false,
        issues: [{ path: 'systemId', code: 'unsupported_system', message: 'No level validator is registered for this RPG system.' }]
      };
    }
    return adapter.validateCharacterLevel(level);
  }
}

export const rpgSystemRegistry = new RpgSystemRegistry();
rpgSystemRegistry.register(pf2eSystemAdapter);
