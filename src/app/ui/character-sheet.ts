import { migratePf2eCharacterV1ToV2, validatePf2eCharacterPayload } from '../../systems/pf2e/character.ts';
import { escapeHtml } from '../html.ts';
import { flattenCharacterSystemData, renderStatGrid } from './rpg-components.ts';

type StatRow = { readonly label: string; readonly value: string };

const ABILITY_LABELS: Readonly<Record<string, string>> = {
  strength: 'Força',
  dexterity: 'Destreza',
  constitution: 'Constituição',
  intelligence: 'Inteligência',
  wisdom: 'Sabedoria',
  charisma: 'Carisma'
};

const PROFICIENCY_LABELS: Readonly<Record<string, string>> = {
  untrained: 'Sem treinamento',
  trained: 'Treinado',
  expert: 'Especialista',
  master: 'Mestre',
  legendary: 'Lendário'
};

const SKILL_LABELS: Readonly<Record<string, string>> = {
  acrobatics: 'Acrobacia',
  arcana: 'Arcanismo',
  athletics: 'Atletismo',
  crafting: 'Ofício',
  deception: 'Enganação',
  diplomacy: 'Diplomacia',
  intimidation: 'Intimidação',
  medicine: 'Medicina',
  nature: 'Natureza',
  occultism: 'Ocultismo',
  performance: 'Atuação',
  religion: 'Religião',
  society: 'Sociedade',
  stealth: 'Furtividade',
  survival: 'Sobrevivência',
  thievery: 'Ladinagem'
};

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function isPf2eV1Payload(value: unknown): boolean {
  return asRecord(value)?.['schemaVersion'] === 1;
}

function renderSheetSection(title: string, rows: readonly StatRow[], emptyMessage = 'Nenhum dado registrado nesta seção.'): string {
  return `
    <section class="az-character-sheet-section">
      <h3>${escapeHtml(title)}</h3>
      ${rows.length ? renderStatGrid(rows) : `<p class="az-character-sheet-empty">${escapeHtml(emptyMessage)}</p>`}
    </section>
  `;
}

function formatAbility(value: unknown): string {
  return typeof value === 'string' ? ABILITY_LABELS[value] ?? value : '';
}

function formatRank(value: unknown): string {
  return typeof value === 'string' ? PROFICIENCY_LABELS[value] ?? value : '';
}

function renderPf2eSections(data: unknown): string {
  const root = asRecord(data) ?? {};
  const identity = asRecord(root['identity']) ?? {};
  const identityRows: StatRow[] = [];
  const identityFields: ReadonlyArray<readonly [string, string]> = [
    ['ancestry', 'Ancestralidade'],
    ['heritage', 'Herança'],
    ['background', 'Antecedente'],
    ['className', 'Classe']
  ];
  for (const [key, label] of identityFields) {
    const value = identity[key];
    if (typeof value === 'string' && value.trim()) identityRows.push({ label, value });
  }
  if (identity['keyAttribute'] !== undefined) {
    identityRows.push({ label: 'Atributo-chave', value: formatAbility(identity['keyAttribute']) });
  }

  const abilities = asRecord(root['abilityModifiers']) ?? {};
  const attributeRows = Object.entries(ABILITY_LABELS)
    .filter(([ability]) => typeof abilities[ability] === 'number')
    .map(([ability, label]) => ({ label, value: String(abilities[ability]) }));

  const proficiencies = asRecord(root['proficiencies']) ?? {};
  const proficiencyRows: StatRow[] = [];
  if (proficiencies['perception'] !== undefined) {
    proficiencyRows.push({ label: 'Percepção', value: formatRank(proficiencies['perception']) });
  }
  const savingThrows = asRecord(proficiencies['savingThrows']) ?? {};
  const savingThrowLabels: Readonly<Record<string, string>> = {
    fortitude: 'Fortitude',
    reflex: 'Reflexos',
    will: 'Vontade'
  };
  for (const [key, label] of Object.entries(savingThrowLabels)) {
    if (savingThrows[key] !== undefined) proficiencyRows.push({ label, value: formatRank(savingThrows[key]) });
  }

  const skills = proficiencies['skills'];
  if (Array.isArray(skills)) {
    for (const skillValue of skills) {
      const skill = asRecord(skillValue);
      if (!skill) continue;
      const skillType = skill['skill'];
      const label = skillType === 'lore'
        ? `Conhecimento: ${typeof skill['loreName'] === 'string' ? skill['loreName'] : 'Lore'}`
        : typeof skillType === 'string' ? SKILL_LABELS[skillType] ?? skillType : 'Perícia';
      const details = [formatRank(skill['rank'])];
      if (skill['governingAbility'] !== undefined) {
        details.push(`Atributo: ${formatAbility(skill['governingAbility'])}`);
      }
      if (typeof skill['itemBonus'] === 'number') details.push(`Bônus de item +${skill['itemBonus']}`);
      proficiencyRows.push({ label, value: details.filter(Boolean).join(' · ') });
    }
  }

  const armor = asRecord(proficiencies['armor']) ?? {};
  const armorLabels: Readonly<Record<string, string>> = {
    unarmored: 'Sem armadura', light: 'Armadura leve', medium: 'Armadura média', heavy: 'Armadura pesada'
  };
  for (const [key, label] of Object.entries(armorLabels)) {
    if (armor[key] !== undefined) proficiencyRows.push({ label, value: formatRank(armor[key]) });
  }
  const weapons = asRecord(proficiencies['weapons']) ?? {};
  const weaponLabels: Readonly<Record<string, string>> = {
    unarmed: 'Desarmado', simple: 'Armas simples', martial: 'Armas marciais', advanced: 'Armas avançadas', other: 'Outras armas'
  };
  for (const [key, label] of Object.entries(weaponLabels)) {
    if (weapons[key] !== undefined) proficiencyRows.push({ label, value: formatRank(weapons[key]) });
  }

  const defenses = asRecord(root['defenses']) ?? {};
  const defenseRows: StatRow[] = [];
  if (typeof defenses['armorClass'] === 'number') defenseRows.push({ label: 'Classe de Armadura', value: String(defenses['armorClass']) });
  const hitPoints = asRecord(defenses['hitPoints']) ?? {};
  if (typeof hitPoints['current'] === 'number' && typeof hitPoints['maximum'] === 'number') {
    defenseRows.push({
      label: 'Pontos de Vida',
      value: `${hitPoints['current']} / ${hitPoints['maximum']}${typeof hitPoints['temporary'] === 'number' ? ` · Temporários: ${hitPoints['temporary']}` : ''}`
    });
  }
  if (typeof defenses['speedFeet'] === 'number') defenseRows.push({ label: 'Deslocamento', value: `${defenses['speedFeet']} pés` });
  const specialMovement = defenses['specialMovement'];
  if (Array.isArray(specialMovement)) {
    for (const movementValue of specialMovement) {
      const movement = asRecord(movementValue);
      if (movement && typeof movement['name'] === 'string' && typeof movement['speedFeet'] === 'number') {
        defenseRows.push({ label: movement['name'], value: `${movement['speedFeet']} pés` });
      }
    }
  }

  const languages = root['languages'];
  const senses = root['senses'];
  const characteristicRows: StatRow[] = [];
  if (Array.isArray(languages)) characteristicRows.push({ label: 'Idiomas', value: languages.length ? languages.join(', ') : 'Nenhum informado' });
  if (Array.isArray(senses)) characteristicRows.push({ label: 'Sentidos', value: senses.length ? senses.join(', ') : 'Nenhum informado' });

  return [
    renderSheetSection('Identidade', identityRows),
    renderSheetSection('Atributos', attributeRows),
    renderSheetSection('Proficiências', proficiencyRows),
    renderSheetSection('Defesas', defenseRows),
    renderSheetSection('Idiomas e sentidos', characteristicRows)
  ].join('');
}

function renderRawSystemData(data: unknown): string {
  const rows = flattenCharacterSystemData(data);
  return rows.length
    ? renderStatGrid(rows)
    : '<p class="az-character-sheet-empty">Nenhum dado de sistema disponível.</p>';
}

function renderPf2eCharacterSheet(payload: unknown, migrationReason?: string): string {
  const validation = validatePf2eCharacterPayload(payload);
  if (validation.valid) return renderPf2eSections(validation.value.data);

  const migration = isPf2eV1Payload(payload) ? migratePf2eCharacterV1ToV2(payload) : null;
  if (migration?.status === 'incomplete') {
    const reason = migrationReason ?? `Ficha PF2e legada incompleta. Campos indisponíveis: ${migration.missingPaths.join(', ')}.`;
    return `
      <div class="az-notice az-character-sheet-notice" role="status">
        <strong>Ficha PF2e incompleta</strong>
        <p>${escapeHtml(reason)}</p>
      </div>
      ${renderPf2eSections(migration.partialData)}
    `;
  }

  const rawData = asRecord(payload) ? asRecord((payload as Record<string, unknown>)['data']) : null;
  const issueSummary = migration?.status === 'invalid'
    ? migration.issues.map((issue) => `${issue.path}: ${issue.message}`).join(' · ')
    : validation.issues.map((issue) => `${issue.path}: ${issue.message}`).join(' · ');
  const isV1 = isPf2eV1Payload(payload);
  const message = isV1 && migrationReason
    ? migrationReason
    : `Dados PF2e indisponíveis ou incompatíveis com o schema atual: ${issueSummary || 'estrutura inválida'}.${migrationReason ? ` Aviso de disponibilidade: ${migrationReason}` : ''}`;
  return `
    <div class="az-notice az-character-sheet-notice" role="status">
      <strong>Dados PF2e indisponíveis</strong>
      <p>${escapeHtml(message)}</p>
    </div>
    <section class="az-character-sheet-section">
      <h3>${isPf2eV1Payload(payload) ? 'Dados legados disponíveis' : 'Dados PF2e disponíveis'}</h3>
      ${renderRawSystemData(rawData)}
    </section>
  `;
}

function renderPf2eCardSummary(data: unknown): string {
  const root = asRecord(data) ?? {};
  const identity = asRecord(root['identity']) ?? {};
  const rows: StatRow[] = [];
  const identityLabels: ReadonlyArray<readonly [string, string]> = [
    ['ancestry', 'Ancestralidade'],
    ['background', 'Antecedente'],
    ['className', 'Classe']
  ];
  for (const [key, label] of identityLabels) {
    if (typeof identity[key] === 'string') rows.push({ label, value: identity[key] as string });
  }
  if (typeof identity['keyAttribute'] === 'string') {
    rows.push({ label: 'Atributo-chave', value: formatAbility(identity['keyAttribute']) });
  }

  const abilities = asRecord(root['abilityModifiers']) ?? {};
  const attributeSummary = Object.entries(ABILITY_LABELS)
    .filter(([ability]) => typeof abilities[ability] === 'number')
    .map(([ability, label]) => `${label} ${Number(abilities[ability]) > 0 ? '+' : ''}${String(abilities[ability])}`)
    .join(' · ');
  if (attributeSummary) rows.push({ label: 'Atributos', value: attributeSummary });

  const proficiencies = asRecord(root['proficiencies']) ?? {};
  const proficiencySummary: string[] = [];
  if (proficiencies['perception'] !== undefined) {
    proficiencySummary.push(`Percepção: ${formatRank(proficiencies['perception'])}`);
  }
  const skills = proficiencies['skills'];
  if (Array.isArray(skills)) {
    for (const skillValue of skills) {
      const skill = asRecord(skillValue);
      if (!skill) continue;
      const skillName = skill['skill'] === 'lore'
        ? `Conhecimento (${String(skill['loreName'] ?? 'Lore')})`
        : typeof skill['skill'] === 'string' ? SKILL_LABELS[skill['skill']] ?? skill['skill'] : 'Perícia';
      proficiencySummary.push(`${skillName}: ${formatRank(skill['rank'])}`);
    }
  }
  if (proficiencySummary.length) rows.push({ label: 'Proficiências', value: proficiencySummary.join(' · ') });

  const defenses = asRecord(root['defenses']) ?? {};
  const defenseSummary: string[] = [];
  if (typeof defenses['armorClass'] === 'number') defenseSummary.push(`CA ${defenses['armorClass']}`);
  const hitPoints = asRecord(defenses['hitPoints']) ?? {};
  if (typeof hitPoints['current'] === 'number' && typeof hitPoints['maximum'] === 'number') {
    defenseSummary.push(`PV ${hitPoints['current']}/${hitPoints['maximum']}`);
  }
  if (typeof defenses['speedFeet'] === 'number') defenseSummary.push(`Deslocamento ${defenses['speedFeet']} pés`);
  if (defenseSummary.length) rows.push({ label: 'Defesas', value: defenseSummary.join(' · ') });

  const characteristics: string[] = [];
  if (Array.isArray(root['languages']) && root['languages'].length) characteristics.push(`Idiomas: ${root['languages'].join(', ')}`);
  if (Array.isArray(root['senses']) && root['senses'].length) characteristics.push(`Sentidos: ${root['senses'].join(', ')}`);
  if (characteristics.length) rows.push({ label: 'Idiomas e sentidos', value: characteristics.join(' · ') });

  return rows.length ? `<div class="az-character-card-summary">${renderStatGrid(rows)}</div>` : '';
}

export function renderCharacterSystemSummary(
  systemId: string,
  payload: unknown,
  migrationReason?: string
): string {
  if (systemId !== 'pf2e') {
    const data = asRecord(payload) ? (payload as Record<string, unknown>)['data'] : payload;
    return renderStatGrid(flattenCharacterSystemData(data));
  }

  const validation = validatePf2eCharacterPayload(payload);
  if (validation.valid) return renderPf2eCardSummary(validation.value.data);

  const migration = isPf2eV1Payload(payload) ? migratePf2eCharacterV1ToV2(payload) : null;
  if (migration?.status === 'incomplete') {
    const reason = migrationReason ?? `Ficha PF2e incompleta. Campos indisponíveis: ${migration.missingPaths.join(', ')}.`;
    return `
      <div class="az-notice az-character-sheet-notice" role="status"><strong>Ficha PF2e incompleta</strong><p>${escapeHtml(reason)}</p></div>
      ${renderPf2eCardSummary(migration.partialData)}
    `;
  }

  const issueSummary = migration?.status === 'invalid'
    ? migration.issues.map((issue) => `${issue.path}: ${issue.message}`).join(' · ')
    : validation.issues.map((issue) => `${issue.path}: ${issue.message}`).join(' · ');
  const isV1 = isPf2eV1Payload(payload);
  const reason = isV1 && migrationReason
    ? migrationReason
    : `Dados PF2e indisponíveis: ${issueSummary || 'estrutura inválida'}.${migrationReason ? ` Aviso de disponibilidade: ${migrationReason}` : ''}`;
  return `<div class="az-notice az-character-sheet-notice" role="status"><strong>Dados PF2e indisponíveis</strong><p>${escapeHtml(reason)}</p></div>`;
}

export function renderCharacterSystemSections(
  systemId: string,
  payload: unknown,
  systemLabel: string,
  migrationReason?: string
): string {
  if (systemId === 'pf2e') return renderPf2eCharacterSheet(payload, migrationReason);
  const data = asRecord(payload) ? (payload as Record<string, unknown>)['data'] : payload;
  return `
    <section class="az-character-sheet-section">
      <h3>Dados de ${escapeHtml(systemLabel)}</h3>
      ${renderRawSystemData(data)}
    </section>
  `;
}
