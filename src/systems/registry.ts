import type { RpgSystemAdapter, RpgSystemId } from '../domain/index.ts';
import { pf2eSystemAdapter } from './pf2e/adapter.ts';

class RpgSystemRegistry {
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
}

export const rpgSystemRegistry = new RpgSystemRegistry();
rpgSystemRegistry.register(pf2eSystemAdapter);
