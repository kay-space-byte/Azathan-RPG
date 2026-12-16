import type { ScenarioExtension } from '../../domain/index.ts';

/**
 * Extensão isolada do cenário Contos de Azathan.
 * Mantém lore, tema e referências originais separados do núcleo genérico do Codex.
 */
export const azathanScenarioExtension: ScenarioExtension = {
  id: 'azathan',
  title: 'Contos de Azathan',
  subtitle: 'Cidade da União (Enosis), Era da Praga e Arqueotecnologia',
  defaultSystemId: 'pf2e',
  themeId: 'azathan-violet-parchment'
};

export interface PreservedMaterialItem {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly kind: 'pdf' | 'audio' | 'image';
  readonly relativePath: string;
}

export const AZATHAN_PRESERVED_MATERIALS: readonly PreservedMaterialItem[] = [
  {
    id: 'intro-pdf',
    title: 'Guia de Introdução de Azathan (PDF Original)',
    description:
      'Documento original da campanha com lore de Enosis, ancestralidades, antecedentes exclusivos e regras iniciais em PF2e.',
    kind: 'pdf',
    relativePath: './pdfs/PDF Molestado.pdf'
  },
  {
    id: 'audio-weirdo',
    title: 'Trilha Original: Zambolino — Weirdo',
    description: 'Faixa de áudio original preservada para ambiência de Azathan.',
    kind: 'audio',
    relativePath: './media/ZambolinoWeirdo.mp3'
  },
  {
    id: 'audio-tension',
    title: 'Trilha Preservada: Aylex — Tension Rising',
    description: 'Segunda faixa preservada no repositório original para ambiência de sessão.',
    kind: 'audio',
    relativePath: './media/AylexTensionRising.mp3'
  },
  {
    id: 'bg-parchment',
    title: 'Arte de Fundo Original (fundo.jpg)',
    description: 'Pergaminho com vinhas sombrias violetas e rosa dos ventos.',
    kind: 'image',
    relativePath: './fundo.jpg'
  }
];

export const AZATHAN_DISCORD_URL = 'https://discord.gg/2BzMx2Umz3';
