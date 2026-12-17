import type {
  Campaign,
  CharacterVisibility,
  Character,
  SystemExtensionPayload,
  SystemValidationIssue
} from '../../domain/index.ts';
import type { UpdateCharacterInput } from '../../services/characters.ts';
import { rpgSystemRegistry } from '../../systems/registry.ts';
import {
  PF2E_ABILITIES,
  PF2E_ARMOR_CATEGORIES,
  PF2E_CHARACTER_SCHEMA_VERSION,
  PF2E_PROFICIENCY_RANKS,
  PF2E_SAVING_THROWS,
  PF2E_STANDARD_SKILLS,
  PF2E_WEAPON_CATEGORIES,
  type Pf2eCharacterPayload
} from '../../systems/pf2e/character.ts';
import { escapeHtml } from '../html.ts';
import { renderBadge, renderModal } from './components.ts';

export type CharacterFormValues = Readonly<Record<string, string>>;

export interface CharacterFormState {
  readonly values?: CharacterFormValues;
  readonly issues?: readonly SystemValidationIssue[];
  readonly error?: string;
  readonly skillRowCount?: number;
}

type RecordValue = Record<string, unknown>;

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

const SAVING_THROW_LABELS: Readonly<Record<string, string>> = {
  fortitude: 'Fortitude',
  reflex: 'Reflexos',
  will: 'Vontade'
};

const ARMOR_LABELS: Readonly<Record<string, string>> = {
  unarmored: 'Sem armadura',
  light: 'Leve',
  medium: 'Média',
  heavy: 'Pesada'
};

const WEAPON_LABELS: Readonly<Record<string, string>> = {
  unarmed: 'Desarmadas',
  simple: 'Simples',
  martial: 'Marciais',
  advanced: 'Avançadas',
  other: 'Outras'
};

function asRecord(value: unknown): RecordValue | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as RecordValue
    : null;
}

function nestedRecord(value: unknown, key: string): RecordValue {
  return asRecord(asRecord(value)?.[key]) ?? {};
}

function formValue(values: CharacterFormValues | undefined, name: string, fallback = ''): string {
  return values && Object.hasOwn(values, name) ? values[name] ?? '' : fallback;
}

function fieldErrors(path: string, issues: readonly SystemValidationIssue[] = []): readonly SystemValidationIssue[] {
  return issues.filter((issue) =>
    issue.path === path ||
    issue.path.startsWith(`${path}.`) ||
    issue.path.startsWith(`${path}[`)
  );
}

function renderFieldErrors(path: string, issues: readonly SystemValidationIssue[] = []): string {
  const matches = fieldErrors(path, issues);
  if (!matches.length) return '';
  return `<div class="az-form-field-errors" role="alert">${matches.map((issue) =>
    `<p>${escapeHtml(issue.path)}: ${escapeHtml(issue.message)}</p>`
  ).join('')}</div>`;
}

function renderTopErrors(state: CharacterFormState): string {
  const issues = state.issues ?? [];
  const messages = [
    ...(state.error ? [`<p>${escapeHtml(state.error)}</p>`] : []),
    ...(issues.length ? [`<ul>${issues.map((issue) =>
      `<li>${escapeHtml(issue.path)}: ${escapeHtml(issue.message)}</li>`
    ).join('')}</ul>`] : [])
  ];
  return messages.length
    ? `<div class="az-notice" role="alert"><strong>Não foi possível salvar a ficha</strong>${messages.join('')}</div>`
    : '';
}

function renderInput(params: {
  readonly name: string;
  readonly label: string;
  readonly value?: string;
  readonly type?: 'text' | 'number';
  readonly required?: boolean;
  readonly min?: number;
  readonly max?: number;
  readonly step?: number;
  readonly schemaPath?: string;
  readonly issues?: readonly SystemValidationIssue[];
  readonly help?: string;
}): string {
  const {
    name, label, value = '', type = 'text', required = true,
    min, max, step, schemaPath, issues = [], help
  } = params;
  const errors = schemaPath ? fieldErrors(schemaPath, issues) : [];
  const id = `character-field-${name.replace(/[^a-zA-Z0-9_-]/g, '-')}`;
  const bounds = [
    min !== undefined ? `min="${min}"` : '',
    max !== undefined ? `max="${max}"` : '',
    step !== undefined ? `step="${step}"` : ''
  ].filter(Boolean).join(' ');
  return `
    <div class="az-field">
      <label for="${id}">${escapeHtml(label)}</label>
      <input class="az-input" id="${id}" name="${escapeHtml(name)}" type="${type}" value="${escapeHtml(value)}" ${required ? 'required' : ''} ${bounds}
        ${errors.length ? 'aria-invalid="true"' : ''}
        ${help ? `aria-describedby="${id}-help${errors.length ? ` ${id}-error` : ''}"` : errors.length ? `aria-describedby="${id}-error"` : ''} />
      ${help ? `<small id="${id}-help">${escapeHtml(help)}</small>` : ''}
      ${schemaPath && errors.length ? `<div id="${id}-error">${renderFieldErrors(schemaPath, issues)}</div>` : ''}
    </div>
  `;
}

function renderTextarea(params: {
  readonly name: string;
  readonly label: string;
  readonly value?: string;
  readonly rows?: number;
  readonly required?: boolean;
  readonly schemaPath?: string;
  readonly issues?: readonly SystemValidationIssue[];
  readonly help?: string;
}): string {
  const { name, label, value = '', rows = 3, required = false, schemaPath, issues = [], help } = params;
  const errors = schemaPath ? fieldErrors(schemaPath, issues) : [];
  const id = `character-field-${name.replace(/[^a-zA-Z0-9_-]/g, '-')}`;
  return `
    <div class="az-field">
      <label for="${id}">${escapeHtml(label)}</label>
      <textarea class="az-textarea" id="${id}" name="${escapeHtml(name)}" rows="${rows}" ${required ? 'required' : ''}
        ${errors.length ? 'aria-invalid="true"' : ''}
        ${help ? `aria-describedby="${id}-help${errors.length ? ` ${id}-error` : ''}"` : errors.length ? `aria-describedby="${id}-error"` : ''}>${escapeHtml(value)}</textarea>
      ${help ? `<small id="${id}-help">${escapeHtml(help)}</small>` : ''}
      ${schemaPath && errors.length ? `<div id="${id}-error">${renderFieldErrors(schemaPath, issues)}</div>` : ''}
    </div>
  `;
}

function renderSelect(params: {
  readonly name: string;
  readonly label: string;
  readonly value?: string;
  readonly options: readonly (readonly [string, string])[];
  readonly required?: boolean;
  readonly schemaPath?: string;
  readonly issues?: readonly SystemValidationIssue[];
  readonly optionalLabel?: string;
}): string {
  const { name, label, value = '', options, required = true, schemaPath, issues = [], optionalLabel } = params;
  const errors = schemaPath ? fieldErrors(schemaPath, issues) : [];
  const id = `character-field-${name.replace(/[^a-zA-Z0-9_-]/g, '-')}`;
  return `
    <div class="az-field">
      <label for="${id}">${escapeHtml(label)}</label>
      <select class="az-select" id="${id}" name="${escapeHtml(name)}" ${required ? 'required' : ''}
        ${errors.length ? 'aria-invalid="true"' : ''}
        ${errors.length ? `aria-describedby="${id}-error"` : ''}>
        <option value="" ${value ? '' : 'selected'}>${escapeHtml(optionalLabel ?? 'Selecione uma opção')}</option>
        ${options.map(([optionValue, optionLabel]) =>
          `<option value="${escapeHtml(optionValue)}" ${value === optionValue ? 'selected' : ''}>${escapeHtml(optionLabel)}</option>`
        ).join('')}
      </select>
      ${schemaPath && errors.length ? `<div id="${id}-error">${renderFieldErrors(schemaPath, issues)}</div>` : ''}
    </div>
  `;
}

function valueFromRecord(record: RecordValue, key: string): string {
  const value = record[key];
  return typeof value === 'string' || typeof value === 'number' ? String(value) : '';
}

function renderPf2eSections(params: {
  readonly systemData?: unknown;
  readonly values?: CharacterFormValues;
  readonly issues?: readonly SystemValidationIssue[];
  readonly skillRowCount?: number;
}): string {
  const data = nestedRecord(params.systemData, 'data');
  const identity = nestedRecord(data, 'identity');
  const attributes = nestedRecord(data, 'abilityModifiers');
  const proficiencies = nestedRecord(data, 'proficiencies');
  const saves = nestedRecord(proficiencies, 'savingThrows');
  const armor = nestedRecord(proficiencies, 'armor');
  const weapons = nestedRecord(proficiencies, 'weapons');
  const defenses = nestedRecord(data, 'defenses');
  const hitPoints = nestedRecord(defenses, 'hitPoints');
  const issues = params.issues ?? [];
  const values = params.values;
  const field = (path: string, fallback: string): string => formValue(values, `pf2e.${path}`, fallback);
  const rankOptions = PF2E_PROFICIENCY_RANKS.map((rank) => [rank, PROFICIENCY_LABELS[rank] ?? rank] as const);
  const abilityOptions = PF2E_ABILITIES.map((ability) => [ability, ABILITY_LABELS[ability] ?? ability] as const);
  const rawSkills = Array.isArray(proficiencies['skills']) ? proficiencies['skills'] : [];
  const skillCount = Math.max(1, params.skillRowCount ?? rawSkills.length + 1);
  const skillOptions = [
    ...PF2E_STANDARD_SKILLS.map((skill) => [skill, SKILL_LABELS[skill] ?? skill] as const),
    ['lore', 'Conhecimento (Lore)'] as const
  ];
  const specialMovement = Array.isArray(defenses['specialMovement'])
    ? defenses['specialMovement'].map((value) => {
        const movement = asRecord(value) ?? {};
        return `${valueFromRecord(movement, 'name')}|${valueFromRecord(movement, 'speedFeet')}`;
      }).join('\n')
    : '';
  const listValue = (value: unknown): string => Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === 'string').join('\n')
    : '';

  const skillsRows = Array.from({ length: skillCount }, (_, index) => {
    const existing = asRecord(rawSkills[index]) ?? {};
    const skill = valueFromRecord(existing, 'skill');
    const lore = skill === 'lore';
    const skillName = `pf2e.skill.${index}.skill`;
    const loreName = `pf2e.skill.${index}.loreName`;
    const abilityName = `pf2e.skill.${index}.governingAbility`;
    const rankName = `pf2e.skill.${index}.rank`;
    const bonusName = `pf2e.skill.${index}.itemBonus`;
    const currentSkill = formValue(values, skillName, skill);
    const currentLoreName = formValue(values, loreName, valueFromRecord(existing, 'loreName'));
    const currentAbility = formValue(values, abilityName, valueFromRecord(existing, 'governingAbility'));
    const currentRank = formValue(values, rankName, valueFromRecord(existing, 'rank'));
    const currentBonus = formValue(values, bonusName, valueFromRecord(existing, 'itemBonus'));
    return `
      <div class="az-list-item">
        <div class="az-grid-3">
          ${renderSelect({ name: skillName, label: `Perícia ${index + 1}`, value: currentSkill, options: skillOptions, required: false, optionalLabel: 'Não adicionar perícia' })}
          ${renderInput({ name: loreName, label: 'Nome do Lore', value: currentLoreName, required: false })}
          ${renderSelect({ name: abilityName, label: 'Atributo da perícia', value: currentAbility, options: abilityOptions, required: false, optionalLabel: 'Selecione se for perícia padrão' })}
          ${renderSelect({ name: rankName, label: 'Proficiência', value: currentRank, options: rankOptions, required: false, optionalLabel: 'Selecione a proficiência' })}
          ${renderInput({ name: bonusName, label: 'Bônus de item (opcional)', value: currentBonus, type: 'number', min: 1, step: 1, required: false })}
        </div>
      </div>
    `;
  }).join('');

  return `
    <section class="az-character-form-section" aria-labelledby="pf2e-identity-heading">
      <h3 id="pf2e-identity-heading">Identidade PF2e</h3>
      <div class="az-grid-2">
        ${renderInput({ name: 'pf2e.identity.ancestry', label: 'Ancestralidade', value: field('identity.ancestry', valueFromRecord(identity, 'ancestry')), schemaPath: 'identity.ancestry', issues })}
        ${renderInput({ name: 'pf2e.identity.heritage', label: 'Herança (opcional)', value: field('identity.heritage', valueFromRecord(identity, 'heritage')), required: false, schemaPath: 'identity.heritage', issues })}
        ${renderInput({ name: 'pf2e.identity.background', label: 'Antecedente', value: field('identity.background', valueFromRecord(identity, 'background')), schemaPath: 'identity.background', issues })}
        ${renderInput({ name: 'pf2e.identity.className', label: 'Classe', value: field('identity.className', valueFromRecord(identity, 'className')), schemaPath: 'identity.className', issues })}
        ${renderSelect({ name: 'pf2e.identity.keyAttribute', label: 'Atributo-chave', value: field('identity.keyAttribute', valueFromRecord(identity, 'keyAttribute')), options: abilityOptions, schemaPath: 'identity.keyAttribute', issues })}
      </div>
    </section>

    <section class="az-character-form-section" aria-labelledby="pf2e-attributes-heading">
      <h3 id="pf2e-attributes-heading">Modificadores de atributos</h3>
      <p>Informe os valores da ficha. O Codex não calcula nem preenche modificadores.</p>
      <div class="az-grid-3">
        ${PF2E_ABILITIES.map((ability) => renderInput({
          name: `pf2e.abilityModifiers.${ability}`,
          label: ABILITY_LABELS[ability] ?? ability,
          value: field(`abilityModifiers.${ability}`, valueFromRecord(attributes, ability)),
          type: 'number', min: -1, max: 7, step: 1,
          schemaPath: `abilityModifiers.${ability}`, issues
        })).join('')}
      </div>
    </section>

    <section class="az-character-form-section" aria-labelledby="pf2e-proficiencies-heading">
      <h3 id="pf2e-proficiencies-heading">Proficiências</h3>
      <div class="az-grid-2">
        ${renderSelect({ name: 'pf2e.proficiencies.perception', label: 'Percepção', value: field('proficiencies.perception', valueFromRecord(proficiencies, 'perception')), options: rankOptions, schemaPath: 'proficiencies.perception', issues })}
        ${PF2E_SAVING_THROWS.map((save) => renderSelect({
          name: `pf2e.proficiencies.savingThrows.${save}`,
          label: `Salvamento: ${SAVING_THROW_LABELS[save] ?? save}`,
          value: field(`proficiencies.savingThrows.${save}`, valueFromRecord(saves, save)),
          options: rankOptions,
          schemaPath: `proficiencies.savingThrows.${save}`,
          issues
        })).join('')}
        ${PF2E_ARMOR_CATEGORIES.map((category) => renderSelect({
          name: `pf2e.proficiencies.armor.${category}`,
          label: `Armadura: ${ARMOR_LABELS[category] ?? category}`,
          value: field(`proficiencies.armor.${category}`, valueFromRecord(armor, category)),
          options: rankOptions,
          schemaPath: `proficiencies.armor.${category}`,
          issues
        })).join('')}
        ${PF2E_WEAPON_CATEGORIES.map((category) => renderSelect({
          name: `pf2e.proficiencies.weapons.${category}`,
          label: `Armas: ${WEAPON_LABELS[category] ?? category}`,
          value: field(`proficiencies.weapons.${category}`, valueFromRecord(weapons, category)),
          options: rankOptions,
          schemaPath: `proficiencies.weapons.${category}`,
          issues
        })).join('')}
      </div>
      <div class="az-character-form-subsection" data-schema-path="proficiencies.skills">
        <h4>Perícias e Lore</h4>
        <p>Deixe linhas sem seleção para não incluir perícias. Cada linha pode ser completada ou apagada sem alterar as demais.</p>
        ${renderFieldErrors('proficiencies.skills', issues)}
        ${skillsRows}
        <button type="button" class="az-btn az-btn--secondary az-btn--sm" data-action="add-character-skill">Adicionar perícia</button>
      </div>
    </section>

    <section class="az-character-form-section" aria-labelledby="pf2e-defenses-heading">
      <h3 id="pf2e-defenses-heading">Defesas e deslocamento</h3>
      <div class="az-grid-3">
        ${renderInput({ name: 'pf2e.defenses.armorClass', label: 'Classe de Armadura', value: field('defenses.armorClass', valueFromRecord(defenses, 'armorClass')), type: 'number', min: 1, step: 1, schemaPath: 'defenses.armorClass', issues })}
        ${renderInput({ name: 'pf2e.defenses.hitPoints.maximum', label: 'Pontos de vida máximos', value: field('defenses.hitPoints.maximum', valueFromRecord(hitPoints, 'maximum')), type: 'number', min: 1, step: 1, schemaPath: 'defenses.hitPoints.maximum', issues })}
        ${renderInput({ name: 'pf2e.defenses.hitPoints.current', label: 'Pontos de vida atuais', value: field('defenses.hitPoints.current', valueFromRecord(hitPoints, 'current')), type: 'number', min: 0, step: 1, schemaPath: 'defenses.hitPoints.current', issues })}
        ${renderInput({ name: 'pf2e.defenses.hitPoints.temporary', label: 'Pontos de vida temporários', value: field('defenses.hitPoints.temporary', valueFromRecord(hitPoints, 'temporary')), type: 'number', min: 0, step: 1, schemaPath: 'defenses.hitPoints.temporary', issues })}
        ${renderInput({ name: 'pf2e.defenses.speedFeet', label: 'Deslocamento (pés)', value: field('defenses.speedFeet', valueFromRecord(defenses, 'speedFeet')), type: 'number', min: 0, step: 1, schemaPath: 'defenses.speedFeet', issues })}
      </div>
      ${renderTextarea({
        name: 'pf2e.defenses.specialMovement', label: 'Movimentos especiais (opcional)',
        value: field('defenses.specialMovement', specialMovement), rows: 3,
        help: 'Uma opção por linha, no formato nome|deslocamento em pés. Deixe vazio se não houver.',
        schemaPath: 'defenses.specialMovement', issues
      })}
    </section>

    <section class="az-character-form-section" aria-labelledby="pf2e-characteristics-heading">
      <h3 id="pf2e-characteristics-heading">Idiomas e sentidos</h3>
      <div class="az-grid-2">
        ${renderTextarea({
          name: 'pf2e.languages', label: 'Idiomas',
          value: field('languages', listValue(data['languages'])), rows: 3,
          help: 'Um idioma por linha. A lista pode ficar vazia.',
          schemaPath: 'languages', issues
        })}
        ${renderTextarea({
          name: 'pf2e.senses', label: 'Sentidos',
          value: field('senses', listValue(data['senses'])), rows: 3,
          help: 'Um sentido por linha. A lista pode ficar vazia.',
          schemaPath: 'senses', issues
        })}
      </div>
    </section>
  `;
}

function renderCommonFields(params: {
  readonly values?: CharacterFormValues;
  readonly character?: Character;
  readonly maximumLevel?: number;
}): string {
  const { values, character, maximumLevel } = params;
  const value = (key: string, fallback = '') => formValue(values, key, fallback);
  const name = value('name', character?.name ?? '');
  const concept = value('concept', character?.concept ?? '');
  const level = value('level', character ? String(character.level) : '');
  const visibility = value('visibility', character?.visibility ?? '');
  const visibilityOptions = [
    ['private', 'Privado'],
    ['gms_only', 'Somente Mestres'],
    ['campaign_party', 'Participantes da campanha']
  ] as const;
  return `
    <section class="az-character-form-section" aria-labelledby="character-common-heading">
      <h3 id="character-common-heading">Dados do personagem</h3>
      <div class="az-grid-2">
        ${renderInput({ name: 'name', label: 'Nome', value: name })}
        ${renderInput({ name: 'concept', label: 'Conceito', value: concept })}
        ${renderInput({ name: 'level', label: 'Nível', value: level, type: 'number', min: 1, max: maximumLevel, step: 1 })}
        ${renderSelect({ name: 'visibility', label: 'Visibilidade', value: visibility, options: visibilityOptions })}
      </div>
    </section>
  `;
}

export function supportsCharacterCreation(systemId: string): boolean {
  const adapter = rpgSystemRegistry.get(systemId);
  return systemId === 'pf2e' && adapter?.id === 'pf2e';
}

export function renderCreateCharacterModal(params: {
  readonly campaigns: readonly Campaign[];
  readonly initialCampaignId: string;
  readonly state?: CharacterFormState;
}): string {
  const { campaigns, initialCampaignId, state = {} } = params;
  if (!campaigns.length) {
    return renderModal({
      title: 'Criar personagem PF2e',
      subtitle: 'A criação depende de uma campanha ativa com permissão e adaptador compatível.',
      bodyHtml: `
        ${renderTopErrors(state)}
        <div class="az-notice" role="status">Não há campanhas disponíveis para criar personagens neste perfil. Os valores preenchidos permanecem visíveis nesta janela.</div>
        <form class="az-form az-character-form" data-action="create-character" data-skill-row-count="${state.skillRowCount ?? 1}">
          ${renderCommonFields({ values: state.values, maximumLevel: 20 })}
          ${renderPf2eSections({ values: state.values, issues: state.issues, skillRowCount: state.skillRowCount })}
          <button type="submit" class="az-btn az-btn--primary" disabled>Criar personagem</button>
        </form>
      `
    });
  }
  const selectedCampaignId = formValue(state.values, 'campaignId', initialCampaignId);
  const campaignOptions = campaigns.map((campaign) => [
    campaign.id,
    `${campaign.title} — ${campaign.characterApprovalMode === 'automatic' ? 'aprovação automática' : 'aprovação do Mestre'}`
  ] as const);
  return renderModal({
    title: 'Criar personagem PF2e',
    subtitle: 'Preencha os dados da ficha. Nenhum atributo ou valor de combate será calculado automaticamente.',
    bodyHtml: `
      ${renderTopErrors(state)}
      <form class="az-form az-character-form" data-action="create-character" data-skill-row-count="${state.skillRowCount ?? 1}">
        <section class="az-character-form-section">
          <h3>Campanha</h3>
          ${renderSelect({ name: 'campaignId', label: 'Associar à campanha', value: selectedCampaignId, options: campaignOptions })}
          <p>O status inicial seguirá a política de aprovação escolhida para a campanha.</p>
        </section>
        ${renderCommonFields({ values: state.values, maximumLevel: 20 })}
        ${renderPf2eSections({ values: state.values, issues: state.issues, skillRowCount: state.skillRowCount })}
        <div class="az-actions">
          ${renderBadge('Ficha PF2e v2', 'blue')}
          <button type="submit" class="az-btn az-btn--primary">Criar personagem</button>
        </div>
      </form>
    `
  });
}

export function renderEditCharacterModal(params: {
  readonly campaign: Campaign;
  readonly character: Character;
  readonly state?: CharacterFormState;
  readonly migrationReason?: string;
}): string {
  const { campaign, character, state = {}, migrationReason } = params;
  const sameSystem = character.systemId === campaign.systemId;
  const adapter = sameSystem ? rpgSystemRegistry.get(character.systemId) : null;
  const validation = adapter?.validateCharacterPayload(character.systemData);
  const canEditPf2eData = character.systemId === 'pf2e' && Boolean(adapter) && validation?.valid === true;
  const systemNotice = canEditPf2eData
    ? ''
    : migrationReason ?? (sameSystem
      ? validation && !validation.valid
        ? `Os dados de sistema não estão válidos para edição (${validation.issues[0]?.path ?? 'schema'}). Os dados existentes foram preservados; campos ausentes não serão preenchidos.`
        : 'Este sistema não possui um formulário de edição compatível nesta etapa.'
      : 'O sistema desta ficha não corresponde ao sistema da campanha; os dados de sistema não podem ser editados.');
  const systemIssues = state.issues ?? [];
  const stateSkillCount = state.skillRowCount ?? (() => {
    const data = nestedRecord(character.systemData, 'data');
    const proficiencies = nestedRecord(data, 'proficiencies');
    const skills = Array.isArray(proficiencies['skills']) ? proficiencies['skills'] : [];
    return Math.max(1, skills.length + 1);
  })();

  return renderModal({
    title: `Editar ${character.name}`,
    subtitle: `${campaign.title} • ${character.systemId.toUpperCase()} — campanha, sistema, proprietário e controladores são protegidos.`,
    bodyHtml: `
      ${renderTopErrors(state)}
      ${systemNotice ? `<div class="az-notice" role="status"><span>${escapeHtml(systemNotice)}</span></div>` : ''}
      <form class="az-form az-character-form" data-action="update-character"
        data-campaign-id="${escapeHtml(campaign.id)}"
        data-character-id="${escapeHtml(character.id)}"
        data-system-editable="${canEditPf2eData ? 'true' : 'false'}"
        data-skill-row-count="${stateSkillCount}">
        ${renderCommonFields({ values: state.values, character, maximumLevel: character.systemId === 'pf2e' ? 20 : undefined })}
        ${canEditPf2eData
          ? renderPf2eSections({ systemData: character.systemData, values: state.values, issues: systemIssues, skillRowCount: stateSkillCount })
          : ''}
        <div class="az-actions">
          ${renderBadge('Sistema: somente ficha válida do adaptador registrado', 'neutral')}
          <button type="submit" class="az-btn az-btn--primary">Salvar alterações</button>
        </div>
      </form>
    `
  });
}

function parseInteger(value: string): unknown {
  const normalized = value.trim();
  return normalized ? Number(normalized) : undefined;
}

function parseLines(value: string): readonly string[] {
  return value.split(/\r?\n/).filter((line) => line.trim().length > 0);
}

function parseSkills(values: CharacterFormValues, rowCount: number, existingSkills: readonly unknown[]): readonly unknown[] {
  const skills: unknown[] = [];
  for (let index = 0; index < rowCount; index += 1) {
    const prefix = `pf2e.skill.${index}.`;
    const existingValue = existingSkills[index];
    const existing = asRecord(existingValue) ?? {};
    const existingSkill = valueFromRecord(existing, 'skill');
    const existingLoreName = valueFromRecord(existing, 'loreName');
    const existingAbility = valueFromRecord(existing, 'governingAbility');
    const existingRank = valueFromRecord(existing, 'rank');
    const existingBonus = valueFromRecord(existing, 'itemBonus');
    const skill = formValue(values, `${prefix}skill`, existingSkill);
    const loreName = formValue(values, `${prefix}loreName`, existingLoreName);
    const governingAbility = formValue(values, `${prefix}governingAbility`, existingAbility);
    const rank = formValue(values, `${prefix}rank`, existingRank);
    const itemBonusText = formValue(values, `${prefix}itemBonus`, existingBonus);
    if (
      existingValue !== undefined && skill === existingSkill && loreName === existingLoreName &&
      governingAbility === existingAbility && rank === existingRank && itemBonusText === existingBonus
    ) {
      skills.push(existingValue);
      continue;
    }
    if (!skill.trim()) continue;
    const itemBonus = itemBonusText.trim() ? Number(itemBonusText) : undefined;
    if (skill === 'lore') {
      skills.push({
        skill,
        loreName,
        rank,
        ...(itemBonus !== undefined ? { itemBonus } : {})
      });
    } else {
      skills.push({
        skill,
        governingAbility,
        rank,
        ...(itemBonus !== undefined ? { itemBonus } : {})
      });
    }
  }
  return skills;
}

function parseSpecialMovement(value: string): readonly unknown[] {
  return parseLines(value).map((line) => {
    const parts = line.split('|');
    const [name = '', speed = ''] = parts;
    return {
      name,
      speedFeet: parseInteger(speed),
      ...(parts.length > 2 ? { unexpectedFields: parts.slice(2) } : {})
    };
  });
}

/** Builds only from explicitly entered values; the registered system adapter remains the validator. */
export function buildPf2eCharacterFormPayload(
  values: CharacterFormValues,
  existingPayload?: unknown,
  skillRowCount = 1
): unknown {
  const previous = asRecord(existingPayload);
  const previousData = asRecord(previous?.['data']);
  const previousExtensions = previousData?.['extensions'];
  const previousProficiencies = asRecord(previousData?.['proficiencies']) ?? {};
  const previousDefenses = asRecord(previousData?.['defenses']) ?? {};
  const previousHitPoints = asRecord(previousDefenses['hitPoints']) ?? {};
  const previousSkills = Array.isArray(previousProficiencies['skills']) ? previousProficiencies['skills'] : [];
  const preserveOrParse = (name: string, oldValue: unknown, parse: (value: string) => unknown): unknown => {
    const oldText = typeof oldValue === 'string' || typeof oldValue === 'number' ? String(oldValue) : '';
    const value = formValue(values, name, oldText);
    return value === oldText ? oldValue : parse(value);
  };
  const identity: RecordValue = {
    ancestry: preserveOrParse('pf2e.identity.ancestry', nestedRecord(previousData, 'identity')['ancestry'], (value) => value),
    background: preserveOrParse('pf2e.identity.background', nestedRecord(previousData, 'identity')['background'], (value) => value),
    className: preserveOrParse('pf2e.identity.className', nestedRecord(previousData, 'identity')['className'], (value) => value),
    keyAttribute: preserveOrParse('pf2e.identity.keyAttribute', nestedRecord(previousData, 'identity')['keyAttribute'], (value) => value)
  };
  const previousIdentity = nestedRecord(previousData, 'identity');
  const previousHeritage = previousIdentity['heritage'];
  const heritageText = formValue(values, 'pf2e.identity.heritage', valueFromRecord(previousIdentity, 'heritage'));
  const heritage = heritageText === valueFromRecord(previousIdentity, 'heritage')
    ? previousHeritage
    : heritageText.trim() ? heritageText : undefined;
  if (heritage !== undefined) identity['heritage'] = heritage;

  const savingThrows: RecordValue = {};
  const previousSaves = asRecord(previousProficiencies['savingThrows']) ?? {};
  for (const save of PF2E_SAVING_THROWS) {
    savingThrows[save] = preserveOrParse(`pf2e.proficiencies.savingThrows.${save}`, previousSaves[save], (value) => value);
  }
  const armor: RecordValue = {};
  const previousArmor = asRecord(previousProficiencies['armor']) ?? {};
  for (const category of PF2E_ARMOR_CATEGORIES) {
    armor[category] = preserveOrParse(`pf2e.proficiencies.armor.${category}`, previousArmor[category], (value) => value);
  }
  const weapons: RecordValue = {};
  const previousWeapons = asRecord(previousProficiencies['weapons']) ?? {};
  for (const category of PF2E_WEAPON_CATEGORIES) {
    weapons[category] = preserveOrParse(`pf2e.proficiencies.weapons.${category}`, previousWeapons[category], (value) => value);
  }
  const abilityModifiers: RecordValue = {};
  for (const ability of PF2E_ABILITIES) {
    const oldValue = nestedRecord(previousData, 'abilityModifiers')[ability];
    abilityModifiers[ability] = preserveOrParse(`pf2e.abilityModifiers.${ability}`, oldValue, parseInteger);
  }

  const previousMovement = previousDefenses['specialMovement'];
  const previousMovementText = Array.isArray(previousMovement)
    ? previousMovement.map((entry) => {
        const movement = asRecord(entry) ?? {};
        return `${valueFromRecord(movement, 'name')}|${valueFromRecord(movement, 'speedFeet')}`;
      }).join('\n')
    : '';
  const enteredMovement = formValue(values, 'pf2e.defenses.specialMovement', previousMovementText);
  const movement = enteredMovement === previousMovementText
    ? previousMovement ?? []
    : parseSpecialMovement(enteredMovement);
  const preserveList = (key: string): readonly unknown[] => {
    const oldValue = previousData?.[key];
    const oldText = Array.isArray(oldValue)
      ? oldValue.filter((entry): entry is string => typeof entry === 'string').join('\n')
      : '';
    const entered = formValue(values, `pf2e.${key}`, oldText);
    return entered === oldText ? (Array.isArray(oldValue) ? oldValue : []) : parseLines(entered);
  };

  const data: RecordValue = {
    identity,
    abilityModifiers,
    proficiencies: {
      perception: preserveOrParse('pf2e.proficiencies.perception', previousProficiencies['perception'], (value) => value),
      savingThrows,
      skills: parseSkills(values, Math.max(0, skillRowCount), previousSkills),
      armor,
      weapons
    },
    defenses: {
      armorClass: preserveOrParse('pf2e.defenses.armorClass', previousDefenses['armorClass'], parseInteger),
      hitPoints: {
        maximum: preserveOrParse('pf2e.defenses.hitPoints.maximum', previousHitPoints['maximum'], parseInteger),
        current: preserveOrParse('pf2e.defenses.hitPoints.current', previousHitPoints['current'], parseInteger),
        temporary: preserveOrParse('pf2e.defenses.hitPoints.temporary', previousHitPoints['temporary'], parseInteger)
      },
      speedFeet: preserveOrParse('pf2e.defenses.speedFeet', previousDefenses['speedFeet'], parseInteger),
      specialMovement: movement
    },
    languages: preserveList('languages'),
    senses: preserveList('senses'),
    ...(previousExtensions !== undefined ? { extensions: previousExtensions } : {})
  };

  return {
    systemId: 'pf2e',
    schemaVersion: PF2E_CHARACTER_SCHEMA_VERSION,
    data
  };
}

function areEqual(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true;
  if (Array.isArray(left) || Array.isArray(right)) {
    return Array.isArray(left) && Array.isArray(right) && left.length === right.length &&
      left.every((entry, index) => areEqual(entry, right[index]));
  }
  const leftRecord = asRecord(left);
  const rightRecord = asRecord(right);
  if (leftRecord || rightRecord) {
    if (!leftRecord || !rightRecord) return false;
    const leftKeys = Object.keys(leftRecord).filter((key) => leftRecord[key] !== undefined).sort();
    const rightKeys = Object.keys(rightRecord).filter((key) => rightRecord[key] !== undefined).sort();
    return leftKeys.length === rightKeys.length &&
      leftKeys.every((key, index) => key === rightKeys[index] && areEqual(leftRecord[key], rightRecord[key]));
  }
  return false;
}

export function characterSystemPayloadChanged(nextPayload: unknown, existingPayload: SystemExtensionPayload): boolean {
  return !areEqual(nextPayload, existingPayload);
}

export function buildCharacterUpdatePatch(
  values: CharacterFormValues,
  existingSystemData: SystemExtensionPayload,
  nextSystemData?: Pf2eCharacterPayload
): UpdateCharacterInput {
  const systemData = nextSystemData && characterSystemPayloadChanged(nextSystemData, existingSystemData)
    ? nextSystemData
    : undefined;
  return {
    name: values['name'] ?? '',
    concept: values['concept'] ?? '',
    level: Number(values['level']),
    visibility: (values['visibility'] ?? '') as CharacterVisibility,
    ...(systemData ? { systemData } : {})
  };
}

export function toPf2ePayload(value: unknown): Pf2eCharacterPayload {
  return value as Pf2eCharacterPayload;
}
