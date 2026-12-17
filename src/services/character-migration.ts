import type { CodexDataStore } from '../contracts/index.ts';
import type { CharacterId } from '../domain/index.ts';
import { rpgSystemRegistry } from '../systems/registry.ts';

export interface CharacterMigrationNotice {
  readonly characterId: CharacterId;
  readonly reason: string;
}

/**
 * Runs registered system migrations once during application initialization.
 * Valid/current payloads are skipped; incomplete and invalid source payloads stay untouched.
 */
export async function migrateLegacyCharacterPayloads(
  store: CodexDataStore
): Promise<readonly CharacterMigrationNotice[]> {
  const notices: CharacterMigrationNotice[] = [];
  const characters = await store.characters.listAll();

  for (const character of characters) {
    const validation = rpgSystemRegistry.validateCharacterPayload(character.systemId, character.systemData);
    if (validation.valid) continue;

    const migration = rpgSystemRegistry.migrateCharacterPayload(character.systemId, character.systemData);
    if (migration.status === 'migrated') {
      try {
        await store.characters.save({
          ...character,
          systemData: migration.payload as typeof character.systemData,
          updatedAt: new Date().toISOString()
        });
      } catch (error) {
        const detail = error instanceof Error ? error.message : 'falha desconhecida de persistência';
        notices.push({
          characterId: character.id,
          reason: `A ficha legada é migrável, mas a migração não pôde ser salva: ${detail}. Os dados originais foram preservados.`
        });
      }
      continue;
    }

    if (migration.status === 'incomplete' || migration.status === 'invalid') {
      notices.push({ characterId: character.id, reason: migration.reason });
      continue;
    }

    const issue = validation.issues[0];
    if (issue) {
      notices.push({
        characterId: character.id,
        reason: `Ficha indisponível para seleção (${issue.path}): ${issue.message}`
      });
    }
  }

  return notices;
}
