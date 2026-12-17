import type { SystemExtensionPayload } from '../../domain/common.ts';
import type { SystemValidationResult } from '../../domain/systems.ts';

export const PF2E_CHARACTER_SCHEMA_VERSION = 2 as const;
export const PF2E_LEGACY_CHARACTER_SCHEMA_VERSION = 1 as const;
export const PF2E_MAX_CHARACTER_LEVEL = 20 as const;

export const PF2E_ABILITIES = [
  'strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma'
] as const;
export type Pf2eAbility = (typeof PF2E_ABILITIES)[number];

export const PF2E_PROFICIENCY_RANKS = [
  'untrained', 'trained', 'expert', 'master', 'legendary'
] as const;
export type Pf2eProficiencyRank = (typeof PF2E_PROFICIENCY_RANKS)[number];

export const PF2E_SAVING_THROWS = ['fortitude', 'reflex', 'will'] as const;
export type Pf2eSavingThrow = (typeof PF2E_SAVING_THROWS)[number];

export const PF2E_STANDARD_SKILLS = [
  'acrobatics', 'arcana', 'athletics', 'crafting', 'deception', 'diplomacy',
  'intimidation', 'medicine', 'nature', 'occultism', 'performance', 'religion',
  'society', 'stealth', 'survival', 'thievery'
] as const;
export type Pf2eStandardSkill = (typeof PF2E_STANDARD_SKILLS)[number];

export const PF2E_ARMOR_CATEGORIES = ['unarmored', 'light', 'medium', 'heavy'] as const;
export type Pf2eArmorCategory = (typeof PF2E_ARMOR_CATEGORIES)[number];

export const PF2E_WEAPON_CATEGORIES = ['unarmed', 'simple', 'martial', 'advanced', 'other'] as const;
export type Pf2eWeaponCategory = (typeof PF2E_WEAPON_CATEGORIES)[number];

export interface Pf2eStandardSkillProficiency {
  readonly skill: Pf2eStandardSkill;
  readonly governingAbility: Pf2eAbility;
  readonly rank: Pf2eProficiencyRank;
  readonly itemBonus?: number;
}

export interface Pf2eLoreProficiency {
  readonly skill: 'lore';
  readonly loreName: string;
  readonly rank: Pf2eProficiencyRank;
  readonly itemBonus?: number;
}

export type Pf2eSkillProficiency = Pf2eStandardSkillProficiency | Pf2eLoreProficiency;

export interface Pf2eLegacyV1Extension {
  readonly sourceSchemaVersion: typeof PF2E_LEGACY_CHARACTER_SCHEMA_VERSION;
  /** Full source envelope is retained for audit/recovery, including fields not understood by v2. */
  readonly originalEnvelope: Readonly<Record<string, unknown>>;
}

/** PF2e-only data. Name, concept, campaign, level and inventory stay in generic domain entities. */
export interface Pf2eCharacterData {
  /** Structural compatibility with the generic domain envelope; runtime validation still closes v2 keys. */
  readonly [key: string]: unknown;
  readonly identity: {
    readonly ancestry: string;
    readonly heritage?: string;
    readonly background: string;
    readonly className: string;
    readonly keyAttribute: Pf2eAbility;
  };
  /** Baseline modifiers across a standard character's progression; the Codex does not derive them. */
  readonly abilityModifiers: Record<Pf2eAbility, number>;
  readonly proficiencies: {
    readonly perception: Pf2eProficiencyRank;
    readonly savingThrows: Record<Pf2eSavingThrow, Pf2eProficiencyRank>;
    readonly skills: readonly Pf2eSkillProficiency[];
    readonly armor: Record<Pf2eArmorCategory, Pf2eProficiencyRank>;
    readonly weapons: Record<Pf2eWeaponCategory, Pf2eProficiencyRank>;
  };
  readonly defenses: {
    readonly armorClass: number;
    readonly hitPoints: {
      readonly maximum: number;
      readonly current: number;
      readonly temporary: number;
    };
    readonly speedFeet: number;
    readonly specialMovement: readonly { readonly name: string; readonly speedFeet: number }[];
  };
  readonly languages: readonly string[];
  readonly senses: readonly string[];
  /** Explicit extension point; v2 validates known fields and keeps legacy source opaque. */
  readonly extensions?: {
    readonly legacyV1?: Pf2eLegacyV1Extension;
  };
}

export type Pf2eCharacterPayload = SystemExtensionPayload<Pf2eCharacterData> & {
  readonly systemId: 'pf2e';
  readonly schemaVersion: typeof PF2E_CHARACTER_SCHEMA_VERSION;
};

export type Pf2eValidationIssueCode =
  | 'invalid_type'
  | 'missing_value'
  | 'invalid_value'
  | 'duplicate_value'
  | 'unknown_field'
  | 'inconsistent_value';

export interface Pf2eValidationIssue {
  readonly path: string;
  readonly code: Pf2eValidationIssueCode;
  readonly message: string;
}

export type Pf2eValidationResult<TValue> =
  | { readonly valid: true; readonly value: TValue; readonly issues: readonly [] }
  | { readonly valid: false; readonly issues: readonly Pf2eValidationIssue[] };

export type Pf2eCharacterMigrationResult =
  | {
      readonly status: 'migrated';
      readonly payload: Pf2eCharacterPayload;
      readonly preservedSourceData: true;
    }
  | {
      readonly status: 'incomplete';
      readonly source: unknown;
      readonly partialData: Readonly<Record<string, unknown>>;
      readonly missingPaths: readonly string[];
    }
  | {
      readonly status: 'invalid';
      readonly source: unknown;
      readonly issues: readonly Pf2eValidationIssue[];
    };

const ABILITY_SET = new Set<string>(PF2E_ABILITIES);
const PROFICIENCY_SET = new Set<string>(PF2E_PROFICIENCY_RANKS);
const STANDARD_SKILL_SET = new Set<string>(PF2E_STANDARD_SKILLS);
const V2_IDENTITY_KEYS = ['ancestry', 'heritage', 'background', 'className', 'keyAttribute'] as const;
const V2_DATA_KEYS = ['identity', 'abilityModifiers', 'proficiencies', 'defenses', 'languages', 'senses', 'extensions'] as const;
const LEGACY_V1_KNOWN_KEYS = [
  'ancestry', 'heritage', 'background', 'className', 'keyAttribute',
  'abilityModifiers', 'proficiencies', 'defenses', 'languages', 'senses'
] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function addIssue(
  issues: Pf2eValidationIssue[],
  path: string,
  code: Pf2eValidationIssueCode,
  message: string
): void {
  issues.push({ path, code, message });
}

function readRecord(
  value: unknown,
  path: string,
  issues: Pf2eValidationIssue[]
): Record<string, unknown> {
  if (isRecord(value)) return value;
  addIssue(issues, path, value === undefined ? 'missing_value' : 'invalid_type', 'Expected an object.');
  return {};
}

function rejectUnknownKeys(
  record: Record<string, unknown>,
  allowed: readonly string[],
  path: string,
  issues: Pf2eValidationIssue[]
): void {
  const known = new Set(allowed);
  for (const key of Object.keys(record)) {
    if (!known.has(key)) addIssue(issues, `${path}.${key}`, 'unknown_field', 'Field is not part of this PF2e schema version.');
  }
}

function validateText(
  record: Record<string, unknown>,
  key: string,
  path: string,
  issues: Pf2eValidationIssue[],
  optional = false
): void {
  const value = record[key];
  if (optional && value === undefined) return;
  if (typeof value !== 'string') {
    addIssue(issues, path, value === undefined ? 'missing_value' : 'invalid_type', 'Expected a string.');
  } else if (!value.trim()) {
    addIssue(issues, path, 'invalid_value', 'Value cannot be empty.');
  }
}

function validateInteger(
  value: unknown,
  path: string,
  issues: Pf2eValidationIssue[],
  minimum?: number,
  maximum?: number
): void {
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) {
    addIssue(issues, path, value === undefined ? 'missing_value' : 'invalid_type', 'Expected a safe integer.');
    return;
  }
  if (minimum !== undefined && value < minimum) {
    addIssue(issues, path, 'invalid_value', `Value must be at least ${minimum}.`);
  }
  if (maximum !== undefined && value > maximum) {
    addIssue(issues, path, 'invalid_value', `Value must be at most ${maximum}.`);
  }
}

function validateEnum(
  value: unknown,
  values: ReadonlySet<string>,
  path: string,
  issues: Pf2eValidationIssue[]
): void {
  if (typeof value !== 'string') {
    addIssue(issues, path, value === undefined ? 'missing_value' : 'invalid_type', 'Expected a string value.');
  } else if (!values.has(value)) {
    addIssue(issues, path, 'invalid_value', 'Value is not supported by this PF2e schema.');
  }
}

function validateStringList(value: unknown, path: string, issues: Pf2eValidationIssue[]): void {
  if (!Array.isArray(value)) {
    addIssue(issues, path, value === undefined ? 'missing_value' : 'invalid_type', 'Expected a list of strings.');
    return;
  }
  const seen = new Set<string>();
  value.forEach((item, index) => {
    const itemPath = `${path}[${index}]`;
    if (typeof item !== 'string' || !item.trim()) {
      addIssue(issues, itemPath, 'invalid_type', 'Expected a non-empty string.');
      return;
    }
    const normalized = item.trim().toLocaleLowerCase();
    if (seen.has(normalized)) addIssue(issues, itemPath, 'duplicate_value', 'Value is duplicated.');
    seen.add(normalized);
  });
}

function validateRankRecord(
  value: unknown,
  keys: readonly string[],
  path: string,
  issues: Pf2eValidationIssue[]
): void {
  const record = readRecord(value, path, issues);
  rejectUnknownKeys(record, keys, path, issues);
  for (const key of keys) validateEnum(record[key], PROFICIENCY_SET, `${path}.${key}`, issues);
}

function validateSkills(value: unknown, issues: Pf2eValidationIssue[]): void {
  const path = 'proficiencies.skills';
  if (!Array.isArray(value)) {
    addIssue(issues, path, value === undefined ? 'missing_value' : 'invalid_type', 'Expected a list of skill proficiencies.');
    return;
  }

  const seen = new Set<string>();
  value.forEach((entry, index) => {
    const entryPath = `${path}[${index}]`;
    const skill = readRecord(entry, entryPath, issues);
    const skillName = skill['skill'];
    const allowedKeys = skillName === 'lore'
      ? ['skill', 'loreName', 'rank', 'itemBonus']
      : ['skill', 'governingAbility', 'rank', 'itemBonus'];
    rejectUnknownKeys(skill, allowedKeys, entryPath, issues);

    let uniqueName: string | null = null;
    if (typeof skillName !== 'string') {
      addIssue(issues, `${entryPath}.skill`, skillName === undefined ? 'missing_value' : 'invalid_type', 'Expected a skill name.');
    } else if (skillName === 'lore') {
      validateText(skill, 'loreName', `${entryPath}.loreName`, issues);
      const loreName = skill['loreName'];
      if (typeof loreName === 'string' && loreName.trim()) uniqueName = `lore:${loreName.trim().toLocaleLowerCase()}`;
    } else if (STANDARD_SKILL_SET.has(skillName)) {
      uniqueName = skillName;
      validateEnum(skill['governingAbility'], ABILITY_SET, `${entryPath}.governingAbility`, issues);
    } else {
      addIssue(issues, `${entryPath}.skill`, 'invalid_value', 'Unknown PF2e skill. Use a standard skill or a named Lore.');
    }

    validateEnum(skill['rank'], PROFICIENCY_SET, `${entryPath}.rank`, issues);
    if (skill['itemBonus'] !== undefined) {
      // PF2e item bonuses are positive typed bonuses. Their ceiling depends on the item/content.
      validateInteger(skill['itemBonus'], `${entryPath}.itemBonus`, issues, 1);
    }
    if (uniqueName && seen.has(uniqueName)) {
      addIssue(issues, `${entryPath}.skill`, 'duplicate_value', 'Skill is duplicated.');
    }
    if (uniqueName) seen.add(uniqueName);
  });
}

function validateLegacyExtension(value: unknown, issues: Pf2eValidationIssue[]): void {
  if (value === undefined) return;
  const extensions = readRecord(value, 'extensions', issues);
  rejectUnknownKeys(extensions, ['legacyV1'], 'extensions', issues);
  if (extensions['legacyV1'] === undefined) return;

  const legacy = readRecord(extensions['legacyV1'], 'extensions.legacyV1', issues);
  rejectUnknownKeys(legacy, ['sourceSchemaVersion', 'originalEnvelope'], 'extensions.legacyV1', issues);
  if (legacy['sourceSchemaVersion'] !== PF2E_LEGACY_CHARACTER_SCHEMA_VERSION) {
    addIssue(issues, 'extensions.legacyV1.sourceSchemaVersion', 'invalid_value', 'Expected legacy schema version 1.');
  }
  if (!isRecord(legacy['originalEnvelope'])) {
    addIssue(issues, 'extensions.legacyV1.originalEnvelope', legacy['originalEnvelope'] === undefined ? 'missing_value' : 'invalid_type', 'Expected the preserved v1 envelope.');
  }
}

function validateCharacterData(value: unknown): Pf2eValidationResult<Pf2eCharacterData> {
  const issues: Pf2eValidationIssue[] = [];
  if (!isRecord(value)) {
    return {
      valid: false,
      issues: [{ path: 'data', code: 'invalid_type', message: 'Expected a PF2e character data object.' }]
    };
  }
  rejectUnknownKeys(value, V2_DATA_KEYS, 'data', issues);

  const identity = readRecord(value['identity'], 'identity', issues);
  rejectUnknownKeys(identity, V2_IDENTITY_KEYS, 'identity', issues);
  validateText(identity, 'ancestry', 'identity.ancestry', issues);
  validateText(identity, 'heritage', 'identity.heritage', issues, true);
  validateText(identity, 'background', 'identity.background', issues);
  validateText(identity, 'className', 'identity.className', issues);
  validateEnum(identity['keyAttribute'], ABILITY_SET, 'identity.keyAttribute', issues);

  const attributes = readRecord(value['abilityModifiers'], 'abilityModifiers', issues);
  rejectUnknownKeys(attributes, PF2E_ABILITIES, 'abilityModifiers', issues);
  for (const ability of PF2E_ABILITIES) {
    // -1 is the standard character-creation floor; +7 is reachable at level 20 with an apex item.
    validateInteger(attributes[ability], `abilityModifiers.${ability}`, issues, -1, 7);
  }

  const proficiencies = readRecord(value['proficiencies'], 'proficiencies', issues);
  rejectUnknownKeys(proficiencies, ['perception', 'savingThrows', 'skills', 'armor', 'weapons'], 'proficiencies', issues);
  validateEnum(proficiencies['perception'], PROFICIENCY_SET, 'proficiencies.perception', issues);
  const savingThrows = readRecord(proficiencies['savingThrows'], 'proficiencies.savingThrows', issues);
  rejectUnknownKeys(savingThrows, PF2E_SAVING_THROWS, 'proficiencies.savingThrows', issues);
  for (const savingThrow of PF2E_SAVING_THROWS) {
    validateEnum(savingThrows[savingThrow], PROFICIENCY_SET, `proficiencies.savingThrows.${savingThrow}`, issues);
  }
  validateSkills(proficiencies['skills'], issues);
  validateRankRecord(proficiencies['armor'], PF2E_ARMOR_CATEGORIES, 'proficiencies.armor', issues);
  validateRankRecord(proficiencies['weapons'], PF2E_WEAPON_CATEGORIES, 'proficiencies.weapons', issues);

  const defenses = readRecord(value['defenses'], 'defenses', issues);
  rejectUnknownKeys(defenses, ['armorClass', 'hitPoints', 'speedFeet', 'specialMovement'], 'defenses', issues);
  validateInteger(defenses['armorClass'], 'defenses.armorClass', issues, 1);
  validateInteger(defenses['speedFeet'], 'defenses.speedFeet', issues, 0);
  const hitPoints = readRecord(defenses['hitPoints'], 'defenses.hitPoints', issues);
  rejectUnknownKeys(hitPoints, ['maximum', 'current', 'temporary'], 'defenses.hitPoints', issues);
  validateInteger(hitPoints['maximum'], 'defenses.hitPoints.maximum', issues, 1);
  validateInteger(hitPoints['current'], 'defenses.hitPoints.current', issues, 0);
  validateInteger(hitPoints['temporary'], 'defenses.hitPoints.temporary', issues, 0);
  if (
    Number.isSafeInteger(hitPoints['maximum']) && Number.isSafeInteger(hitPoints['current']) &&
    Number(hitPoints['current']) > Number(hitPoints['maximum'])
  ) {
    addIssue(issues, 'defenses.hitPoints.current', 'inconsistent_value', 'Current hit points cannot exceed maximum hit points.');
  }

  const movement = defenses['specialMovement'];
  if (!Array.isArray(movement)) {
    addIssue(issues, 'defenses.specialMovement', movement === undefined ? 'missing_value' : 'invalid_type', 'Expected a list of movement modes.');
  } else {
    const movementNames = new Set<string>();
    movement.forEach((entry, index) => {
      const entryPath = `defenses.specialMovement[${index}]`;
      const mode = readRecord(entry, entryPath, issues);
      rejectUnknownKeys(mode, ['name', 'speedFeet'], entryPath, issues);
      validateText(mode, 'name', `${entryPath}.name`, issues);
      validateInteger(mode['speedFeet'], `${entryPath}.speedFeet`, issues, 0);
      if (typeof mode['name'] === 'string' && mode['name'].trim()) {
        const normalized = mode['name'].trim().toLocaleLowerCase();
        if (movementNames.has(normalized)) addIssue(issues, `${entryPath}.name`, 'duplicate_value', 'Movement mode is duplicated.');
        movementNames.add(normalized);
      }
    });
  }

  validateStringList(value['languages'], 'languages', issues);
  validateStringList(value['senses'], 'senses', issues);
  validateLegacyExtension(value['extensions'], issues);

  if (issues.length) return { valid: false, issues };
  return { valid: true, value: value as unknown as Pf2eCharacterData, issues: [] };
}

/** Validates only the PF2e payload variant of the existing generic system envelope. */
export function validatePf2eCharacterPayload(value: unknown): Pf2eValidationResult<Pf2eCharacterPayload> {
  if (!isRecord(value)) {
    return {
      valid: false,
      issues: [{ path: 'payload', code: 'invalid_type', message: 'Expected a system data envelope.' }]
    };
  }

  const issues: Pf2eValidationIssue[] = [];
  for (const key of Object.keys(value)) {
    if (!['systemId', 'schemaVersion', 'data'].includes(key)) {
      addIssue(issues, key, 'unknown_field', 'Field is not part of the generic system-data envelope.');
    }
  }
  if (value['systemId'] !== 'pf2e') {
    addIssue(issues, 'systemId', 'invalid_value', 'Expected the pf2e system id.');
  }
  if (value['schemaVersion'] !== PF2E_CHARACTER_SCHEMA_VERSION) {
    addIssue(issues, 'schemaVersion', 'invalid_value', `Unsupported PF2e character schema version; expected ${PF2E_CHARACTER_SCHEMA_VERSION}.`);
  }

  const dataResult = validateCharacterData(value['data']);
  if (!dataResult.valid) issues.push(...dataResult.issues);
  if (issues.length) return { valid: false, issues };
  if (!dataResult.valid) return { valid: false, issues: dataResult.issues };

  return { valid: true, value: value as unknown as Pf2eCharacterPayload, issues: [] };
}

/** PF2e supports character levels 1 through 20; this rule stays in the PF2e adapter. */
export function validatePf2eCharacterLevel(level: unknown): SystemValidationResult {
  if (typeof level !== 'number' || !Number.isSafeInteger(level)) {
    return {
      valid: false,
      issues: [{ path: 'level', code: 'invalid_type', message: 'O nível PF2e deve ser um inteiro seguro.' }]
    };
  }
  if (level < 1 || level > PF2E_MAX_CHARACTER_LEVEL) {
    return {
      valid: false,
      issues: [{ path: 'level', code: 'invalid_value', message: `O nível do personagem PF2e deve estar entre 1 e ${PF2E_MAX_CHARACTER_LEVEL}.` }]
    };
  }
  return { valid: true, issues: [] };
}

/**
 * Inventory data has no structured PF2e item schema yet. The adapter validates its
 * versioned envelope and system identity while leaving item-specific data opaque.
 */
export function validatePf2eInventoryItemPayload(value: unknown): SystemValidationResult {
  if (!isRecord(value)) {
    return { valid: false, issues: [{ path: 'systemData', code: 'invalid_type', message: 'Expected a PF2e item-data envelope.' }] };
  }

  const issues: Array<{ path: string; code: string; message: string }> = [];
  for (const key of Object.keys(value)) {
    if (!['systemId', 'schemaVersion', 'data'].includes(key)) {
      issues.push({ path: key, code: 'unknown_field', message: 'Field is not part of the system-data envelope.' });
    }
  }
  if (value['systemId'] !== 'pf2e') {
    issues.push({ path: 'systemId', code: 'invalid_value', message: 'Expected the pf2e system id.' });
  }
  if (typeof value['schemaVersion'] !== 'number' || !Number.isSafeInteger(value['schemaVersion']) || value['schemaVersion'] < 1) {
    issues.push({ path: 'schemaVersion', code: value['schemaVersion'] === undefined ? 'missing_value' : 'invalid_value', message: 'Expected a positive item schema version.' });
  }
  if (!isRecord(value['data'])) {
    issues.push({ path: 'data', code: value['data'] === undefined ? 'missing_value' : 'invalid_type', message: 'Expected item data to be an object.' });
  }
  return issues.length ? { valid: false, issues } : { valid: true, issues: [] };
}

function normalizeLegacyAttribute(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const normalized = value.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase();
  const aliases: Readonly<Record<string, Pf2eAbility>> = {
    str: 'strength', strength: 'strength', forca: 'strength', força: 'strength',
    dex: 'dexterity', dexterity: 'dexterity', destreza: 'dexterity',
    con: 'constitution', constitution: 'constitution', constituicao: 'constitution',
    int: 'intelligence', intelligence: 'intelligence', inteligencia: 'intelligence',
    wis: 'wisdom', wisdom: 'wisdom', sabedoria: 'wisdom',
    cha: 'charisma', charisma: 'charisma', carisma: 'charisma'
  };
  return aliases[normalized] ?? value;
}

/** Explicitly upgrades the project's flat v1 payload shape to the structured v2 envelope. */
export function migratePf2eCharacterV1ToV2(value: unknown): Pf2eCharacterMigrationResult {
  if (!isRecord(value)) {
    return { status: 'invalid', source: value, issues: [{ path: 'payload', code: 'invalid_type', message: 'Expected a v1 system-data envelope.' }] };
  }
  if (value['systemId'] !== 'pf2e' || value['schemaVersion'] !== PF2E_LEGACY_CHARACTER_SCHEMA_VERSION) {
    return {
      status: 'invalid',
      source: value,
      issues: [{ path: 'schemaVersion', code: 'invalid_value', message: 'Migration accepts only PF2e schema version 1.' }]
    };
  }
  if (!isRecord(value['data'])) {
    return {
      status: 'invalid',
      source: value,
      issues: [{ path: 'data', code: 'invalid_type', message: 'Expected the legacy v1 data object.' }]
    };
  }

  const oldData = value['data'];
  const identity: Record<string, unknown> = {};
  for (const key of V2_IDENTITY_KEYS) {
    if (Object.hasOwn(oldData, key)) {
      identity[key] = key === 'keyAttribute' ? normalizeLegacyAttribute(oldData[key]) : oldData[key];
    }
  }
  const migratedData: Record<string, unknown> = {
    identity,
    extensions: {
      legacyV1: {
        sourceSchemaVersion: PF2E_LEGACY_CHARACTER_SCHEMA_VERSION,
        originalEnvelope: value
      }
    }
  };
  for (const key of ['abilityModifiers', 'proficiencies', 'defenses', 'languages', 'senses'] as const) {
    if (Object.hasOwn(oldData, key)) migratedData[key] = oldData[key];
  }

  const candidate = {
    systemId: 'pf2e',
    schemaVersion: PF2E_CHARACTER_SCHEMA_VERSION,
    data: migratedData
  };
  const validation = validatePf2eCharacterPayload(candidate);
  if (validation.valid) {
    return { status: 'migrated', payload: validation.value, preservedSourceData: true };
  }

  const structuralIssues = validation.issues.filter((issue) => issue.code !== 'missing_value');
  if (structuralIssues.length) {
    return { status: 'invalid', source: value, issues: structuralIssues };
  }
  return {
    status: 'incomplete',
    source: value,
    partialData: migratedData,
    missingPaths: validation.issues.map((issue) => issue.path)
  };
}
