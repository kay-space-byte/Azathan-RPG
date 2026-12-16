import type {
  Campaign,
  CampaignJoinRequest,
  CampaignMap,
  Character,
  JournalEntry,
  LibraryEntry,
  Npc,
  Quest,
  SessionRecord,
  UserAccount,
  UserInvite,
  UserRelationship
} from '../../domain/index.ts';
import { createDefaultRolePermissionMatrix } from '../../permissions/index.ts';

export interface MockSeedSnapshot {
  readonly users: readonly UserAccount[];
  readonly invites: readonly UserInvite[];
  readonly relationships: readonly UserRelationship[];
  readonly campaigns: readonly Campaign[];
  readonly joinRequests: readonly CampaignJoinRequest[];
  readonly characters: readonly Character[];
  readonly npcs: readonly Npc[];
  readonly sessions: readonly SessionRecord[];
  readonly journals: readonly JournalEntry[];
  readonly quests: readonly Quest[];
  readonly maps: readonly CampaignMap[];
  readonly libraryEntries: readonly LibraryEntry[];
}

export function createMockSeedSnapshot(): MockSeedSnapshot {
  const now = '2026-12-16T18:00:00.000Z';

  const users: UserAccount[] = [
    {
      id: 'user-owner',
      globalRole: 'owner',
      status: 'active',
      linkedProviders: ['invite_local'],
      profile: {
        displayName: 'Mestre Fundador',
        handle: '@azathan.owner',
        bio: 'Proprietário global da plataforma e mestre principal de Contos de Azathan.',
        visibility: 'campaign_members'
      },
      createdAt: now,
      updatedAt: now
    },
    {
      id: 'user-cogm',
      globalRole: 'delegated_admin',
      status: 'active',
      linkedProviders: ['invite_local'],
      invitedByUserId: 'user-owner',
      profile: {
        displayName: 'Helena (Co-Mestre / Admin)',
        handle: '@helena.guardia',
        bio: 'Administradora delegada e co-mestre auxiliar na organização de sessões e NPCs.',
        visibility: 'campaign_members'
      },
      createdAt: now,
      updatedAt: now
    },
    {
      id: 'user-player-1',
      globalRole: 'member',
      status: 'active',
      linkedProviders: ['invite_local'],
      invitedByUserId: 'user-owner',
      profile: {
        displayName: 'Kaelen (Jogador)',
        handle: '@kaelen.enosis',
        bio: 'Jogador de PF2e em Contos de Azathan.',
        visibility: 'friends_only'
      },
      createdAt: now,
      updatedAt: now
    },
    {
      id: 'user-player-2',
      globalRole: 'member',
      status: 'active',
      linkedProviders: ['invite_local'],
      invitedByUserId: 'user-cogm',
      profile: {
        displayName: 'Mira (Jogadora)',
        handle: '@mira.nevoa',
        bio: 'Exploradora de túneis e arqueotecnologia.',
        visibility: 'private'
      },
      createdAt: now,
      updatedAt: now
    }
  ];

  const invites: UserInvite[] = [
    {
      id: 'invite-1',
      code: 'AZATHAN-EN0SIS-01',
      invitedByUserId: 'user-owner',
      targetRole: 'member',
      status: 'pending',
      expiresAt: '2027-01-31T23:59:59.000Z',
      createdAt: now,
      updatedAt: now
    }
  ];

  const relationships: UserRelationship[] = [
    {
      id: 'rel-1',
      requesterUserId: 'user-owner',
      targetUserId: 'user-player-1',
      kind: 'friend',
      createdAt: now,
      updatedAt: now
    },
    {
      id: 'rel-2',
      requesterUserId: 'user-player-1',
      targetUserId: 'user-player-2',
      kind: 'friend_pending',
      createdAt: now,
      updatedAt: now
    }
  ];

  const campaigns: Campaign[] = [
    {
      id: 'camp-azathan',
      slug: 'contos-de-azathan',
      title: 'Contos de Azathan',
      summary:
        'Campanha principal na Cidade da União (Enosis), enfrentando a Podridão Violeta e segredos da Arqueotecnologia.',
      systemId: 'pf2e',
      scenarioId: 'azathan',
      status: 'active',
      joinPolicy: 'invite_only',
      characterApprovalMode: 'gm_approval_required',
      createdByUserId: 'user-owner',
      members: [
        { userId: 'user-owner', roleId: 'gm', joinedAt: now },
        { userId: 'user-cogm', roleId: 'co_gm', joinedAt: now },
        { userId: 'user-player-1', roleId: 'player', joinedAt: now },
        { userId: 'user-player-2', roleId: 'player', joinedAt: now }
      ],
      rolePermissions: createDefaultRolePermissionMatrix(),
      foundryWorld: {
        worldId: 'azathan-enosis-v13',
        worldTitle: 'Contos de Azathan — Enosis (Foundry V13)',
        foundryMajorVersion: 13,
        connectionStatus: 'sync_unavailable_in_mvp',
        primaryAuthority: 'portal'
      },
      createdAt: now,
      updatedAt: now
    },
    {
      id: 'camp-standalone',
      slug: 'cronicas-sem-foundry',
      title: 'Crônicas de Fronteira (Sem Foundry)',
      summary:
        'Campanha demonstrando funcionamento 100% independente do Foundry VTT, usando apenas o Portal.',
      systemId: 'pf2e',
      status: 'active',
      joinPolicy: 'request_approval',
      characterApprovalMode: 'automatic',
      createdByUserId: 'user-cogm',
      members: [
        { userId: 'user-cogm', roleId: 'gm', joinedAt: now },
        { userId: 'user-player-1', roleId: 'player', joinedAt: now }
      ],
      rolePermissions: createDefaultRolePermissionMatrix(),
      foundryWorld: null,
      createdAt: now,
      updatedAt: now
    },
    {
      id: 'camp-archived',
      slug: 'prologo-enosis',
      title: 'Prólogo da Muralha (Arquivada)',
      summary: 'One-shot introdutório encerrado e mantido em modo somente leitura.',
      systemId: 'pf2e',
      scenarioId: 'azathan',
      status: 'archived',
      joinPolicy: 'invite_only',
      characterApprovalMode: 'automatic',
      createdByUserId: 'user-owner',
      members: [
        { userId: 'user-owner', roleId: 'gm', joinedAt: now },
        { userId: 'user-player-1', roleId: 'player', joinedAt: now }
      ],
      rolePermissions: createDefaultRolePermissionMatrix(),
      foundryWorld: null,
      createdAt: now,
      updatedAt: now
    }
  ];

  const joinRequests: CampaignJoinRequest[] = [
    {
      id: 'req-1',
      campaignId: 'camp-standalone',
      userId: 'user-player-2',
      kind: 'request',
      status: 'pending',
      message: 'Gostaria de entrar como batedora nesta mesa paralela.',
      createdAt: now,
      updatedAt: now
    }
  ];

  const characters: Character[] = [
    {
      id: 'char-kaelen-1',
      campaignId: 'camp-azathan',
      primaryAuthority: 'portal',
      ownerUserId: 'user-player-1',
      controllerUserIds: ['user-player-1'],
      name: 'Varek Dren',
      concept: 'Pistoleiro Arqueotecnólogo (Escavador de Enosis)',
      level: 1,
      approvalStatus: 'approved',
      visibility: 'campaign_party',
      systemId: 'pf2e',
      systemData: {
        systemId: 'pf2e',
        schemaVersion: 1,
        data: {
          ancestry: 'Humano',
          background: 'Escavador de Enosis',
          className: 'Pistoleiro (Gunslinger)',
          keyAttribute: 'Destreza'
        }
      },
      scenarioData: {
        scenarioId: 'azathan',
        data: {
          originDistrict: 'Subterrâneos de Enosis',
          rotExposureStage: 0
        }
      },
      inventory: [
        {
          id: 'item-1',
          name: 'Pistola de Relíquia Restaurada',
          category: 'weapon',
          quantity: 1,
          equipped: true,
          notes: 'Arqueotecnologia adaptada das ruínas.'
        },
        {
          id: 'item-2',
          name: 'Filtro Respiratório de Carvão Alquímico',
          category: 'gear',
          quantity: 2,
          equipped: true
        }
      ],
      progressionLog: [
        {
          id: 'prog-1',
          level: 1,
          summary: 'Criação inicial aprovada pelo Mestre.',
          recordedAt: now,
          approvedByUserId: 'user-owner'
        }
      ],
      foundryActorUuid: 'Actor.mockAzathan001',
      createdAt: now,
      updatedAt: now
    },
    {
      id: 'char-kaelen-2',
      campaignId: 'camp-azathan',
      primaryAuthority: 'portal',
      ownerUserId: 'user-player-1',
      controllerUserIds: ['user-player-1'],
      name: 'Orin Sombra-Cinza',
      concept: 'Personagem secundário em rascunho (Sobrevivente da Névoa)',
      level: 1,
      approvalStatus: 'pending_approval',
      visibility: 'gms_only',
      systemId: 'pf2e',
      systemData: {
        systemId: 'pf2e',
        schemaVersion: 1,
        data: {
          ancestry: 'Fetchling',
          background: 'Sobrevivente da Névoa',
          className: 'Inventor',
          keyAttribute: 'Inteligência'
        }
      },
      inventory: [],
      progressionLog: [],
      createdAt: now,
      updatedAt: now
    },
    {
      id: 'char-mira-1',
      campaignId: 'camp-azathan',
      primaryAuthority: 'portal',
      ownerUserId: 'user-player-2',
      controllerUserIds: ['user-player-2'],
      name: 'Lyra Vesper',
      concept: 'Clériga purificadora (Herdeira de um Eco)',
      level: 1,
      approvalStatus: 'approved',
      visibility: 'private',
      systemId: 'pf2e',
      systemData: {
        systemId: 'pf2e',
        schemaVersion: 1,
        data: {
          ancestry: 'Elfa',
          background: 'Herdeira de um Eco',
          className: 'Clérigo',
          keyAttribute: 'Sabedoria'
        }
      },
      inventory: [],
      progressionLog: [],
      createdAt: now,
      updatedAt: now
    }
  ];

  const npcs: Npc[] = [
    {
      id: 'npc-1',
      campaignId: 'camp-azathan',
      createdByUserId: 'user-owner',
      name: 'Capitã Sera Thorne',
      titleOrFaction: 'Guarda da Muralha Norte de Enosis',
      modelKind: 'simplified',
      visibility: 'revealed_to_players',
      systemId: 'pf2e',
      simplifiedProfile: {
        archetype: 'Comandante Veterana',
        threatOrRole: 'Aliada / Contato de Missão',
        keyTraits: ['Pragmática', 'Desconfia de arcanistas'],
        gmNotes: 'Sabe sobre brechas recentes na névoa próxima ao Setor Oeste.'
      },
      createdAt: now,
      updatedAt: now
    },
    {
      id: 'npc-2',
      campaignId: 'camp-azathan',
      createdByUserId: 'user-cogm',
      name: 'Arquivista Malakor',
      titleOrFaction: 'Círculo Hermético (Segredo dos Mestres)',
      modelKind: 'complete',
      visibility: 'gms_only',
      systemId: 'pf2e',
      completeSheetData: {
        systemId: 'pf2e',
        schemaVersion: 1,
        data: {
          level: 5,
          role: 'Antagonista oculto / Ficha completa planejada'
        }
      },
      createdAt: now,
      updatedAt: now
    }
  ];

  const sessions: SessionRecord[] = [
    {
      id: 'sess-1',
      campaignId: 'camp-azathan',
      sessionNumber: 1,
      title: 'Sessão 01 — Portões da União',
      playedAt: '2026-12-10T20:00:00.000Z',
      summary: 'Os sobreviventes se reúnem no distrito de triagem de Enosis após uma tempestade violeta.',
      highlights: [
        'Contato inicial com a Capitã Sera Thorne',
        'Descoberta de vestígios de Arqueotecnologia nos túneis'
      ],
      authorUserId: 'user-owner',
      visibility: 'campaign',
      createdAt: now,
      updatedAt: now
    }
  ];

  const journals: JournalEntry[] = [
    {
      id: 'jour-1',
      campaignId: 'camp-azathan',
      scope: 'shared',
      visibility: 'campaign',
      visibleToUserIds: [],
      authorUserId: 'user-player-1',
      updatedByUserId: 'user-player-1',
      title: 'Diário de Varek — A Primeira Patrulha',
      body: 'Os túneis dos Kobolds abaixo do setor leste estão mais úmidos que o normal. A cicatriz de Orin reagiu perto da comporta.',
      tags: ['sessao-1', 'enosis'],
      createdAt: now,
      updatedAt: now
    },
    {
      id: 'jour-2',
      campaignId: 'camp-azathan',
      scope: 'gm_only',
      visibility: 'gms_only',
      visibleToUserIds: [],
      authorUserId: 'user-owner',
      updatedByUserId: 'user-owner',
      title: 'Notas Secretas dos Mestres — Origem da Fenda',
      body: 'A atividade sísmica não vem de fora da muralha, mas de uma câmara selada abaixo do distrito central.',
      tags: ['segredo', 'plot'],
      createdAt: now,
      updatedAt: now
    },
    {
      id: 'jour-3',
      campaignId: 'camp-azathan',
      scope: 'personal',
      visibility: 'author_only',
      visibleToUserIds: [],
      authorUserId: 'user-player-1',
      updatedByUserId: 'user-player-1',
      title: 'Anotação Pessoal de Kaelen',
      body: 'Investigar se algum mercador vende munição de liga antiga sem registro.',
      tags: ['pessoal'],
      createdAt: now,
      updatedAt: now
    }
  ];

  const quests: Quest[] = [
    {
      id: 'quest-1',
      campaignId: 'camp-azathan',
      title: 'Sinais na Comporta Oeste',
      summary: 'Verificar o desaparecimento de uma caravana de coleta perto da borda da Névoa.',
      status: 'active',
      visibility: 'campaign',
      giverNpcId: 'npc-1',
      objectives: [
        { id: 'obj-1', description: 'Obter autorização de passagem nos túneis', completed: true },
        { id: 'obj-2', description: 'Rastrear os sinais da caravana perdida', completed: false }
      ],
      authorUserId: 'user-owner',
      createdAt: now,
      updatedAt: now
    }
  ];

  const maps: CampaignMap[] = [
    {
      id: 'map-1',
      campaignId: 'camp-azathan',
      title: 'Distritos da Cidade da União (Enosis)',
      description: 'Mapa tático/narrativo independente do Foundry, com opção futura de vínculo a cena.',
      standalone: true,
      visibility: 'campaign',
      pins: [
        {
          id: 'pin-1',
          label: 'Muralha Norte',
          xPercent: 48,
          yPercent: 18,
          note: 'Posto da Capitã Sera Thorne.',
          visibility: 'campaign'
        },
        {
          id: 'pin-2',
          label: 'Câmara Selada (Oculto)',
          xPercent: 52,
          yPercent: 56,
          note: 'Entrada secreta visível apenas aos Mestres.',
          visibility: 'gms_only'
        }
      ],
      foundrySceneUuid: 'Scene.mockEnosis01',
      createdAt: now,
      updatedAt: now
    }
  ];

  const libraryEntries: LibraryEntry[] = [
    {
      id: 'lib-1',
      scope: 'campaign_shared',
      ownerUserId: 'user-owner',
      campaignId: 'camp-azathan',
      systemId: 'pf2e',
      category: 'lore',
      title: 'Compêndio Inicial: Antecedentes de Azathan',
      content:
        'Sobrevivente da Névoa (Inoculação), Escavador de Enosis (Terrain Stalker) e Herdeiro de um Eco (Conhecimento Duvidoso).',
      tags: ['azathan', 'antecedentes', 'pf2e'],
      createdAt: now,
      updatedAt: now
    },
    {
      id: 'lib-2',
      scope: 'personal',
      ownerUserId: 'user-player-1',
      systemId: 'pf2e',
      category: 'rule_note',
      title: 'Checklist Pessoal de Build — Pistoleiro PF2e',
      content: 'Anotações pessoais para futura progressão assistida no Portal.',
      tags: ['build', 'pessoal'],
      createdAt: now,
      updatedAt: now
    }
  ];

  return {
    users,
    invites,
    relationships,
    campaigns,
    joinRequests,
    characters,
    npcs,
    sessions,
    journals,
    quests,
    maps,
    libraryEntries
  };
}
