'use strict';

function detectEducationalGame(parsedDoc, parsedView) {
  const haystack = [
    parsedDoc.systemName || '',
    parsedDoc.executiveSummary || '',
    (parsedDoc.extractedScenes || []).join(' ')
  ].join(' ').toLowerCase();

  const hasGameOrLearning = /\b(learning|educational|education|student|students|grade|quiz|game|puzzle|flashcard|tutor)\b/.test(haystack);
  const hasQuestions =
    (parsedView.classes || []).some((c) => /question|quiz|problem|exercise/i.test(c.name)) ||
    (parsedDoc.extractedScenes || []).some((s) => /question|quiz|problem/i.test(s));

  return Boolean(hasGameOrLearning && hasQuestions);
}

function buildDeliverableChecklist(parsedDoc, parsedView) {
  const systemName = parsedDoc.systemName || 'Generated Desktop Application';
  const uiScenes = Array.isArray(parsedDoc.extractedScenes) && parsedDoc.extractedScenes.length > 0
    ? [...parsedDoc.extractedScenes]
    : [];

  // Map use cases with their linked actors generically from parsed PlantUML
  const useCases = parsedView.useCases.items.map((uc) => {
    const actors = parsedView.useCases.links
      .filter((l) => l.useCaseId === uc.id)
      .map((l) => l.actorLabel);
    return {
      id: uc.id,
      label: uc.label,
      actors: Array.from(new Set(actors))
    };
  });

  if (uiScenes.length === 0 && useCases.length > 0) {
    for (const uc of useCases) {
      uiScenes.push(uc.label);
    }
  }

  const stateMachine = {
    states: [...parsedView.states.items],
    transitions: parsedView.states.transitions.map((t) => ({
      from: t.from,
      to: t.to,
      event: t.event
    }))
  };

  const domainClasses = parsedView.classes.map((cls) => ({
    name: cls.name,
    fields: cls.fields,
    methods: cls.methods
  }));

  const interactionFlows = parsedView.sequences.map((seq) => ({
    name: seq.name,
    participants: seq.participants,
    messages: seq.messages.map((m) => `${m.from} -> ${m.to}: ${m.message}`)
  }));

  const activitySteps = parsedView.activities.flatMap((a) => a.steps);
  const architectureDeliverables = Array.from(new Set(parsedDoc.deliverables || []));
  const isEducationalGame = detectEducationalGame(parsedDoc, parsedView);

  const applicationDeliverables = [
    'package.json',
    'main.js',
    'preload.js',
    'renderer/index.html',
    'renderer/styles.css',
    'renderer/app.js',
    'src/domain.js',
    'src/store.js',
    'data/store.json',
    'tests/app.test.js',
    'Dockerfile',
    'README.md'
  ];

  // Dynamically derive required tests from parsed domain, states, sequences, and deliverables
  const requiredTests = [];

  if (domainClasses.length > 0) {
    requiredTests.push(
      `Domain model tests covering every class, method, and relation: ${domainClasses.map((c) => c.name).join(', ')}.`
    );
  }

  if (stateMachine.states.length > 0) {
    const transDesc = stateMachine.transitions
      .filter((t) => t.from !== '[*]')
      .map((t) => `${t.from} -> ${t.to}${t.event ? ` via ${t.event}` : ''}`)
      .join('; ');
    requiredTests.push(
      `State machine tests verifying states [${stateMachine.states.join(', ')}]${transDesc ? ` and transitions (${transDesc})` : ''}.`
    );
  }

  const mentionsQuestions =
    domainClasses.some((c) => /question|quiz/i.test(c.name)) ||
    uiScenes.some((s) => /question|quiz/i.test(s)) ||
    interactionFlows.some((f) => f.messages.some((m) => /check answer|getprompt/i.test(m)));
  if (mentionsQuestions) {
    requiredTests.push(
      'Question & answer validation tests: verify EVERY seeded question has a non-empty prompt, valid options, difficulty level, hint, and mathematically/logically verified correct answer (wrong answers rejected).'
    );
  }

  const mentionsScore =
    domainClasses.some((c) => c.fields.some((f) => /score/i.test(f.name)) || c.methods.some((m) => /score/i.test(m.name || ''))) ||
    useCases.some((u) => /score/i.test(u.label)) ||
    activitySteps.some((s) => /score/i.test(s));
  if (mentionsScore) {
    requiredTests.push(
      'Score calculation and retrieval tests: verify score increments on correct answers, stays unchanged on wrong answers, and resets cleanly on a new session.'
    );
  }

  const mentionsUpdateOrPersistence =
    useCases.some((u) => /update|add|edit|delete|create|save|manage/i.test(u.label)) ||
    parsedDoc.traceability.some((t) => /durability|persist/i.test(t.shortText));
  if (mentionsUpdateOrPersistence) {
    requiredTests.push(
      'Local JSON persistence tests: verify data loads cleanly from disk, add/edit/delete updates persist, and reloading reads the updated data.'
    );
  }

  if (architectureDeliverables.length > 0) {
    requiredTests.push(
      `Deliverable existence tests: verify all architecture deliverables exist and are non-empty (${architectureDeliverables.join(', ')}).`
    );
  }

  // Generic educational-game quality standards (ONLY applied when parsed input describes an educational/quiz game!)
  const educationalGameStandards = isEducationalGame
    ? {
        minQuestions: 20,
        minDifficultyLevels: 3,
        difficultyLabels: ['easy', 'medium', 'hard'],
        requireHints: true,
        requireOfflineSvgVisuals: true,
        requireProgrammaticAnswerTests: true,
        requireDedicatedScreens: ['intro', 'menu', 'play', 'paused', 'gameover', 'scores', 'help', 'admin'],
        requireAdminCrudForm: true,
        requireHighContrastChildFriendlyUi: true,
        requireOfflineZeroExternalAssets: true
      }
    : null;

  // Generic artifact completeness & consistency standards for any architecture input
  const artifactConsistencyStandards = {
    openapi: 'If an OpenAPI yaml is listed: use OpenAPI 3.0+, >= 4 routes matching the parsed use cases/components, reusable components.schemas, and error responses.',
    proto: 'If a .proto file is listed: use syntax = "proto3", services matching the parsed components, >= 3 RPCs, and >= 4 typed message definitions matching the domain classes.',
    sql: 'If .sql DDL files are listed: write complete PostgreSQL DDL with PRIMARY KEY, >= 3 columns per table, NOT NULL / CHECK / FOREIGN KEY constraints, timestamps, and helpful indexes.',
    k8s: 'If a k8s/*.yaml manifest is listed: include BOTH kind: Deployment (with containerPort, livenessProbe/readinessProbe, resources) AND kind: Service.',
    readme: 'Include architecture adaptation table (cloud -> desktop), exact run/test commands, and an honest security note that tests run model-generated JavaScript.'
  };

  return {
    systemName,
    isEducationalGame,
    summary: parsedDoc.executiveSummary,
    uiScenes,
    useCases,
    stateMachine,
    domainClasses,
    classRelations: parsedView.classRelations,
    interactionFlows,
    activitySteps,
    requirements: parsedDoc.traceability,
    architectureDeliverables,
    applicationDeliverables,
    requiredTests,
    educationalGameStandards,
    artifactConsistencyStandards
  };
}

module.exports = { detectEducationalGame, buildDeliverableChecklist };
