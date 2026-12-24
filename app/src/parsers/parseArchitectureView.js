'use strict';

function normalizeNewlines(text) {
  return String(text || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
}

function classifyDiagramType(name, content) {
  const n = name.toLowerCase();
  if (n.includes('usecase') || /\busecase\b/i.test(content)) return 'usecase';
  if (n.includes('class') || /^\s*class\s+\w+\s*\{/m.test(content)) return 'class';
  if (n.includes('state') || /^\s*state\s+\w+/m.test(content)) return 'state';
  if (n.includes('activity') || (/^\s*start\s*$/m.test(content) && /:[^;]+;/.test(content))) return 'activity';
  if (n.includes('sequence') || /->>/.test(content)) return n.includes('collab') ? 'collaboration' : 'sequence';
  if (n.includes('collab')) return 'collaboration';
  if (n.includes('package') || /^\s*package\s+\w+/m.test(content)) return 'package';
  if (n.includes('component')) return 'component';
  if (n.includes('deployment') || /^\s*node\s+\w+/m.test(content)) return 'deployment';
  if (n.includes('container')) return 'container';
  if (n.includes('object')) return 'object';
  return 'unknown';
}

function parseUseCaseBlock(content) {
  const actors = [];
  const actorMap = new Map();
  const useCases = [];
  const useCaseMap = new Map();
  const links = [];

  for (const rawLine of content.split('\n')) {
    const line = rawLine.trim();
    if (!line || line.startsWith('@') || line.startsWith("'")) continue;

    let m = line.match(/^actor\s+([A-Za-z0-9_]+)(?:\s+as\s+"([^"]+)")?/i);
    if (m) {
      const actor = { id: m[1], label: m[2] || m[1] };
      actors.push(actor);
      actorMap.set(actor.id, actor);
      continue;
    }

    m = line.match(/^usecase\s+"([^"]+)"\s+as\s+\(?([A-Za-z0-9_]+)\)?/i);
    if (m) {
      const uc = { id: m[2], label: m[1] };
      useCases.push(uc);
      useCaseMap.set(uc.id, uc);
      continue;
    }

    m = line.match(/^usecase\s+([A-Za-z0-9_]+)\s+as\s+"([^"]+)"/i);
    if (m) {
      const uc = { id: m[1], label: m[2] };
      useCases.push(uc);
      useCaseMap.set(uc.id, uc);
      continue;
    }

    m = line.match(/^([A-Za-z0-9_]+)\s*-+>*\s*\(?([A-Za-z0-9_]+)\)?$/);
    if (m && (actorMap.has(m[1]) || useCaseMap.has(m[2]))) {
      const actor = actorMap.get(m[1]);
      const uc = useCaseMap.get(m[2]);
      links.push({
        actorId: m[1],
        actorLabel: actor ? actor.label : m[1],
        useCaseId: m[2],
        useCaseLabel: uc ? uc.label : m[2]
      });
    }
  }

  return { actors, useCases, links };
}

function parseClassBlock(content) {
  const classes = [];
  const relations = [];
  const lines = content.split('\n');
  let currentClass = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('@') || line.startsWith("'")) continue;

    if (currentClass) {
      if (line === '}') {
        classes.push(currentClass);
        currentClass = null;
        continue;
      }
      const visMatch = line.match(/^([+\-#~])?\s*(.+)$/);
      if (visMatch) {
        const visibility = visMatch[1] || '+';
        const body = visMatch[2].trim();
        if (body.includes('(') && body.includes(')')) {
          const methodMatch = body.match(/^([A-Za-z0-9_]+)\s*\(([^)]*)\)(?:\s*:\s*(.+))?$/);
          if (methodMatch) {
            currentClass.methods.push({
              visibility,
              name: methodMatch[1],
              params: methodMatch[2].trim(),
              returnType: (methodMatch[3] || 'void').trim()
            });
          } else {
            currentClass.methods.push({ visibility, signature: body });
          }
        } else {
          const fieldMatch = body.match(/^([A-Za-z0-9_]+)(?:\s*:\s*(.+))?$/);
          if (fieldMatch) {
            currentClass.fields.push({
              visibility,
              name: fieldMatch[1],
              type: (fieldMatch[2] || 'any').trim()
            });
          }
        }
      }
      continue;
    }

    const classStart = line.match(/^class\s+([A-Za-z0-9_]+)\s*\{$/i);
    if (classStart) {
      currentClass = { name: classStart[1], fields: [], methods: [] };
      continue;
    }

    const relMatch = line.match(/^([A-Za-z0-9_]+)\s+(--\*|\*--|--o|o--|-->|<--|-->|--\|>|<\|--|\.\.>|<\.\.|--)\s+([A-Za-z0-9_]+)(?:\s*:\s*(.+))?$/);
    if (relMatch) {
      relations.push({
        from: relMatch[1],
        type: relMatch[2],
        to: relMatch[3],
        label: relMatch[4] ? relMatch[4].trim() : ''
      });
    }
  }

  if (currentClass) classes.push(currentClass);
  return { classes, relations };
}

function parseStateBlock(content) {
  const states = new Set();
  const transitions = [];

  for (const rawLine of content.split('\n')) {
    const line = rawLine.trim();
    if (!line || line.startsWith('@') || line.startsWith("'")) continue;

    let m = line.match(/^state\s+"?([^"{]+?)"?(?:\s+as\s+([A-Za-z0-9_]+))?$/i);
    if (m) {
      states.add((m[2] || m[1]).trim());
      continue;
    }

    m = line.match(/^(\[\*\]|[A-Za-z0-9_]+)\s*-+>\s*(\[\*\]|[A-Za-z0-9_]+)(?:\s*:\s*(.+))?$/);
    if (m) {
      if (m[1] !== '[*]') states.add(m[1]);
      if (m[2] !== '[*]') states.add(m[2]);
      transitions.push({
        from: m[1],
        to: m[2],
        event: m[3] ? m[3].trim() : ''
      });
    }
  }

  return { states: Array.from(states), transitions };
}

function parseActivityBlock(content) {
  const steps = [];
  const decisions = [];

  for (const rawLine of content.split('\n')) {
    const line = rawLine.trim();
    const actionMatch = line.match(/^:(.+?);$/);
    if (actionMatch) {
      steps.push(actionMatch[1].trim());
      continue;
    }
    const ifMatch = line.match(/^if\s*\((.+?)\)\s*then\s*\((.+?)\)$/i);
    if (ifMatch) {
      decisions.push({ condition: ifMatch[1].trim(), branch: ifMatch[2].trim() });
    }
  }

  return { steps, decisions };
}

function parseSequenceOrCollabBlock(name, content) {
  const participants = new Set();
  const messages = [];
  const notes = [];

  for (const rawLine of content.split('\n')) {
    const line = rawLine.trim();
    if (!line || line.startsWith('@') || line.startsWith("'")) continue;

    let m = line.match(/^participant\s+"?([^"]+)"?(?:\s+as\s+([A-Za-z0-9_]+))?$/i);
    if (m) {
      participants.add((m[2] || m[1]).trim());
      continue;
    }

    m = line.match(/^([A-Za-z0-9_]+)\s*(->>|-->|->|<-|<<-)\s*([A-Za-z0-9_]+)\s*:\s*(.+)$/);
    if (m) {
      participants.add(m[1]);
      participants.add(m[3]);
      messages.push({
        from: m[1],
        arrow: m[2],
        to: m[3],
        message: m[4].trim()
      });
      continue;
    }

    m = line.match(/^note\s+(?:left|right|over)\s+(?:of\s+)?([A-Za-z0-9_,\s]+)\s*:\s*(.+)$/i);
    if (m) {
      notes.push({ target: m[1].trim(), text: m[2].trim() });
    }
  }

  return {
    name,
    participants: Array.from(participants),
    messages,
    notes
  };
}

function parsePackageBlock(content) {
  const packages = [];
  const relations = [];
  let current = null;

  for (const rawLine of content.split('\n')) {
    const line = rawLine.trim();
    if (!line || line.startsWith('@') || line.startsWith("'")) continue;

    if (current) {
      if (line === '}') {
        packages.push(current);
        current = null;
        continue;
      }
      const cm = line.match(/^class\s+([A-Za-z0-9_]+)/i);
      if (cm) current.classes.push(cm[1]);
      continue;
    }

    let m = line.match(/^package\s+([A-Za-z0-9_]+)\s*\{$/i);
    if (m) {
      current = { name: m[1], classes: [] };
      continue;
    }

    m = line.match(/^([A-Za-z0-9_]+)\s*(--|-->|\.\.>)\s*([A-Za-z0-9_]+)$/);
    if (m) {
      relations.push({ from: m[1], type: m[2], to: m[3] });
    }
  }

  if (current) packages.push(current);
  return { packages, relations };
}

function parseEntityLinkBlock(content, keywordPattern) {
  const items = new Set();
  const links = [];

  for (const rawLine of content.split('\n')) {
    const line = rawLine.trim();
    if (!line || line.startsWith('@') || line.startsWith("'")) continue;

    const im = line.match(keywordPattern);
    if (im) {
      items.add(im[1]);
      continue;
    }

    const lm = line.match(/^([A-Za-z0-9_]+)\s*(--|-->|<--|\.\.>)\s*([A-Za-z0-9_]+)$/);
    if (lm) {
      items.add(lm[1]);
      items.add(lm[3]);
      links.push({ from: lm[1], type: lm[2], to: lm[3] });
    }
  }

  return { items: Array.from(items), links };
}

function parseArchitectureView(markdownText) {
  const normalized = normalizeNewlines(markdownText);
  const blockRegex = /```plantuml\s*\n([\s\S]*?)```/gi;
  const diagrams = [];

  const result = {
    diagramCount: 0,
    diagrams,
    useCases: { actors: [], items: [], links: [] },
    classes: [],
    classRelations: [],
    objects: { items: [], links: [] },
    states: { items: [], transitions: [] },
    activities: [],
    sequences: [],
    collaborations: [],
    packages: { items: [], relations: [] },
    components: { items: [], links: [] },
    deployments: { nodes: [], links: [] },
    containers: { items: [], links: [] }
  };

  let blockMatch;
  while ((blockMatch = blockRegex.exec(normalized)) !== null) {
    const raw = blockMatch[1].trim();
    const startMatch = raw.match(/@startuml\s+([A-Za-z0-9_-]+)?/i);
    const name = startMatch && startMatch[1] ? startMatch[1] : `Diagram${diagrams.length + 1}`;
    const type = classifyDiagramType(name, raw);

    diagrams.push({ name, type });

    if (type === 'usecase') {
      const parsed = parseUseCaseBlock(raw);
      result.useCases.actors.push(...parsed.actors);
      result.useCases.items.push(...parsed.useCases);
      result.useCases.links.push(...parsed.links);
    } else if (type === 'class') {
      const parsed = parseClassBlock(raw);
      result.classes.push(...parsed.classes);
      result.classRelations.push(...parsed.relations);
    } else if (type === 'object') {
      const parsed = parseEntityLinkBlock(raw, /^(?:participant|object)\s+([A-Za-z0-9_]+)/i);
      result.objects.items.push(...parsed.items);
      result.objects.links.push(...parsed.links);
    } else if (type === 'state') {
      const parsed = parseStateBlock(raw);
      for (const s of parsed.states) {
        if (!result.states.items.includes(s)) result.states.items.push(s);
      }
      result.states.transitions.push(...parsed.transitions);
    } else if (type === 'activity') {
      result.activities.push({ name, ...parseActivityBlock(raw) });
    } else if (type === 'sequence') {
      result.sequences.push(parseSequenceOrCollabBlock(name, raw));
    } else if (type === 'collaboration') {
      result.collaborations.push(parseSequenceOrCollabBlock(name, raw));
    } else if (type === 'package') {
      const parsed = parsePackageBlock(raw);
      result.packages.items.push(...parsed.packages);
      result.packages.relations.push(...parsed.relations);
    } else if (type === 'component') {
      const parsed = parseEntityLinkBlock(raw, /^(?:artifact|component)\s+([A-Za-z0-9_]+)/i);
      result.components.items.push(...parsed.items);
      result.components.links.push(...parsed.links);
    } else if (type === 'deployment') {
      const parsed = parseEntityLinkBlock(raw, /^node\s+([A-Za-z0-9_]+)/i);
      result.deployments.nodes.push(...parsed.items);
      result.deployments.links.push(...parsed.links);
    } else if (type === 'container') {
      const parsed = parseEntityLinkBlock(raw, /^(?:artifact|container)\s+([A-Za-z0-9_]+)/i);
      result.containers.items.push(...parsed.items);
      result.containers.links.push(...parsed.links);
    }
  }

  result.diagramCount = diagrams.length;
  return result;
}

module.exports = { parseArchitectureView };
