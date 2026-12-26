'use strict';

function normalizeNewlines(text) {
  return String(text || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
}

function splitMarkdownSections(text) {
  const lines = normalizeNewlines(text).split('\n');
  const sections = [];
  let current = { level: 0, title: 'Preamble', lines: [] };
  let inFence = false;

  for (const line of lines) {
    if (line.trim().startsWith('```')) {
      inFence = !inFence;
      current.lines.push(line);
      continue;
    }
    if (!inFence) {
      const m = line.match(/^(#{1,6})\s+(.+?)\s*$/);
      if (m) {
        if (current.lines.some((l) => l.trim().length > 0) || current.level > 0) {
          sections.push({
            level: current.level,
            title: current.title,
            body: current.lines.join('\n').trim()
          });
        }
        current = { level: m[1].length, title: m[2], lines: [] };
        continue;
      }
    }
    current.lines.push(line);
  }
  if (current.lines.some((l) => l.trim().length > 0) || current.level > 0) {
    sections.push({
      level: current.level,
      title: current.title,
      body: current.lines.join('\n').trim()
    });
  }
  return sections;
}

function parseMarkdownTables(text) {
  const lines = normalizeNewlines(text).split('\n');
  const tables = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i].trim();
    const next = i + 1 < lines.length ? lines[i + 1].trim() : '';
    if (line.startsWith('|') && next.startsWith('|') && /^\|[\s|:-]+\|$/.test(next)) {
      const headers = line
        .slice(1, line.endsWith('|') ? -1 : undefined)
        .split('|')
        .map((h) => h.trim());
      const rows = [];
      i += 2;
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        const raw = lines[i].trim();
        const cells = raw
          .slice(1, raw.endsWith('|') ? -1 : undefined)
          .split('|')
          .map((c) => c.trim());
        const obj = {};
        headers.forEach((h, idx) => {
          obj[h] = cells[idx] !== undefined ? cells[idx] : '';
        });
        rows.push(obj);
        i++;
      }
      tables.push({ headers, rows });
      continue;
    }
    i++;
  }
  return tables;
}

function parseCodeBlocks(text) {
  const blocks = [];
  const regex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
  let match;
  while ((match = regex.exec(normalizeNewlines(text))) !== null) {
    blocks.push({
      lang: (match[1] || 'text').toLowerCase(),
      content: match[2].trim()
    });
  }
  return blocks;
}

function parseBullets(text) {
  const items = [];
  for (const line of normalizeNewlines(text).split('\n')) {
    const m = line.match(/^\s*[-*]\s+(.+?)\s*$/);
    if (m) items.push(m[1].trim());
  }
  return items;
}

function extractListPhraseItems(summaryText) {
  const items = [];
  const regex = /(?:consists of|includes|features|comprises)\s+([^.]+)/gi;
  let match;
  while ((match = regex.exec(summaryText)) !== null) {
    const rawList = match[1]
      .replace(/,\s*and\s+/gi, ', ')
      .replace(/\s+and\s+/gi, ', ');
    for (const part of rawList.split(',')) {
      const cleaned = part
        .replace(/^(?:a|an|the)\s+/i, '')
        .trim();
      if (cleaned.length >= 2 && cleaned.length <= 80 && !items.includes(cleaned)) {
        items.push(cleaned);
      }
    }
  }
  return items;
}

function extractSystemName(summaryText, sections) {
  const m = summaryText.match(
    /\bThe\s+([A-Z][A-Za-z0-9\s-]{1,50}?)\s+(?:system|application|app|platform|service|game|tool)\s+(?:is|provides|allows|helps|manages)\b/
  );
  if (m) return m[1].trim();

  const firstHeading = sections.find((s) => s.level === 1 && !/executive summary|overview/i.test(s.title));
  if (firstHeading) {
    return firstHeading.title.replace(/^[A-Z0-9]+\.\s*/, '').trim();
  }
  return 'Generated Desktop Application';
}

function getSectionByTitle(sections, pattern) {
  return sections.find((s) => pattern.test(s.title));
}

function getSectionSubtree(sections, parentIdx) {
  const parent = sections[parentIdx];
  const children = [];
  for (let i = parentIdx + 1; i < sections.length; i++) {
    if (sections[i].level <= parent.level) break;
    children.push(sections[i]);
  }
  return children;
}

function splitDeliverableFilenames(value) {
  return String(value || '')
    .split(/[,;]+/)
    .map((s) => s.trim())
    .filter((s) => s && !/\s/.test(s) && s.includes('.'));
}

function parseArchitectureDoc(markdownText) {
  const normalized = normalizeNewlines(markdownText);
  const sections = splitMarkdownSections(normalized);

  const execSection = getSectionByTitle(sections, /executive summary/i);
  const executiveSummary = execSection
    ? execSection.body.split('\n').filter((l) => !l.trim().startsWith('|') && !/^(chosen architectural|deployment topology|top \d+|qa coverage)/i.test(l.trim())).join(' ').replace(/\s+/g, ' ').trim()
    : '';

  const systemName = extractSystemName(executiveSummary || normalized, sections);
  const extractedScenes = extractListPhraseItems(executiveSummary);

  const styleMatch = normalized.match(/Chosen architectural style:\s*(.+)/i);
  const topologyMatch = normalized.match(/Deployment topology:\s*(.+)/i);

  const execTables = execSection ? parseMarkdownTables(execSection.body) : [];
  const risks = execTables[0] ? execTables[0].rows : [];
  const qaCoverage = execTables[1] ? execTables[1].rows : [];

  const traceSection = getSectionByTitle(sections, /traceability/i);
  const traceTables = traceSection ? parseMarkdownTables(traceSection.body) : [];
  const traceability = [];
  for (const row of traceTables[0] ? traceTables[0].rows : []) {
    const reqId = row['Requirement ID'] || row['ID'] || '';
    const shortText = row['Short Text'] || row['Requirement'] || row['Description'] || '';
    const diagrams = row['Diagram(s)'] || row['Diagrams'] || '';
    const components = row['Component(s)'] || row['Components'] || '';
    const artifact = row['Artifact filename(s)'] || row['Artifact'] || '';
    const rationale = row['Rationale'] || '';
    if (reqId || shortText) {
      traceability.push({
        requirementId: reqId,
        shortText,
        diagrams,
        components,
        artifactFilename: artifact,
        rationale
      });
    }
  }

  const overviewSection = getSectionByTitle(sections, /architecture overview/i);
  const componentsMap = new Map();
  if (overviewSection) {
    for (const bullet of parseBullets(overviewSection.body)) {
      const m = bullet.match(/^([A-Za-z0-9_.-]+)\s*:\s*(.+)$/);
      if (m) {
        componentsMap.set(m[1], { name: m[1], description: m[2].trim() });
      }
    }
  }

  const techDesignIdx = sections.findIndex((s) => /detailed technical design/i.test(s.title));
  if (techDesignIdx !== -1) {
    for (const sub of getSectionSubtree(sections, techDesignIdx)) {
      if (sub.level === sections[techDesignIdx].level + 1 && !componentsMap.has(sub.title)) {
        componentsMap.set(sub.title, { name: sub.title, description: sub.body.slice(0, 200) });
      }
    }
  }

  const stackSection = getSectionByTitle(sections, /recommended default stack/i);
  const recommendedStack = stackSection ? parseBullets(stackSection.body) : [];

  const deliverablesSet = new Set();
  const embeddedSpecs = [];
  const delivSection = getSectionByTitle(sections, /deliverables/i);
  if (delivSection) {
    const blocks = parseCodeBlocks(delivSection.body);
    for (const block of blocks) {
      if (block.lang === 'markdown' || block.lang === 'text' || block.lang === 'txt') {
        for (const line of block.content.split('\n')) {
          const file = line.trim().replace(/^[-*]\s*/, '');
          if (file && !/\s/.test(file) && file.includes('.')) {
            deliverablesSet.add(file.replace(/\\/g, '/'));
          }
        }
      } else {
        embeddedSpecs.push(block);
      }
    }
  }

  for (const t of traceability) {
    for (const f of splitDeliverableFilenames(t.artifactFilename)) {
      deliverablesSet.add(f.replace(/\\/g, '/'));
    }
  }

  const assumptionsSection = getSectionByTitle(sections, /^assumptions$/i);
  const assumptions = assumptionsSection
    ? assumptionsSection.body.split('\n').map((l) => l.trim()).filter(Boolean)
    : [];

  const openQSection = getSectionByTitle(sections, /open questions|unresolved stakeholder/i);
  const openQuestions = openQSection ? parseBullets(openQSection.body) : [];

  const reviewSection = getSectionByTitle(sections, /how to review/i);
  const reviewChecklist = reviewSection ? parseBullets(reviewSection.body) : [];

  return {
    systemName,
    executiveSummary,
    extractedScenes,
    architecturalStyle: styleMatch ? styleMatch[1].trim() : '',
    deploymentTopology: topologyMatch ? topologyMatch[1].trim() : '',
    risks,
    qaCoverage,
    traceability,
    components: Array.from(componentsMap.values()),
    recommendedStack,
    deliverables: Array.from(deliverablesSet),
    embeddedSpecs,
    assumptions,
    openQuestions,
    reviewChecklist,
    sectionTitles: sections.map((s) => s.title)
  };
}

module.exports = { parseArchitectureDoc };
