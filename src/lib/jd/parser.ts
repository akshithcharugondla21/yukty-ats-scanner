import type { JdRequirement, ParsedJobDescription, RequirementCategory } from '@/lib/types';

const ALIAS_DICTIONARY: Record<string, { aliases: string[]; excludeTerms?: string[] }> = {
  python: { aliases: ['python', 'python3', 'py'] },
  sql: { aliases: ['sql', 'structured query language'], excludeTerms: ['nosql'] },
  java: { aliases: ['java', 'java se', 'java ee', 'jdk'], excludeTerms: ['javascript', 'ecmascript'] },
  javascript: { aliases: ['javascript', 'js', 'ecmascript', 'es6'], excludeTerms: [] },
  'rest apis': { aliases: ['rest apis', 'rest api', 'restful apis', 'restful api', 'rest endpoints', 'rest endpoint'] },
  git: { aliases: ['git', 'github', 'gitlab', 'version control'] },
  debugging: { aliases: ['debugging', 'debugged', 'debug', 'troubleshoot', 'troubleshooting'] },
  'data structures': { aliases: ['data structures', 'data structure', 'dsa'] },
  flask: { aliases: ['flask'] },
  postgresql: { aliases: ['postgresql', 'postgres', 'psql'] },
  'unit testing': { aliases: ['unit testing', 'unit tests', 'unit test', 'pytest', 'unittest'] },
  docker: { aliases: ['docker', 'dockerfile', 'containerization'] },
  aws: { aliases: ['aws', 'amazon web services'], excludeTerms: ['azure', 'gcp', 'google cloud'] },
  'ci/cd': { aliases: ['ci/cd', 'cicd', 'continuous integration', 'continuous deployment', 'github actions'] },
  'api documentation': { aliases: ['api documentation', 'api docs', 'openapi', 'swagger', 'documented endpoints', 'documented endpoint behavior', 'documented endpoints in a readme'] },
  'develop backend features': { aliases: ['develop backend features', 'backend applications', 'backend features', 'backend routes', 'backend development', 'developed a rest api', 'built a backend application', 'built rest api endpoints'] },
  'design and query relational databases': { aliases: ['design and query relational databases', 'relational database design', 'relational database tables', 'designed postgresql database tables', 'designed relational database tables', 'designed postgresql tables', 'implemented sql queries', 'wrote sql queries'] },
  'build and test rest endpoints': { aliases: ['build and test rest endpoints', 'built and tested rest api endpoints', 'built rest api endpoints', 'developed a rest api', 'tested api responses', 'unit tests for api endpoints', 'building and testing rest apis', 'authored unit tests'] },
  'troubleshoot defects': { aliases: ['troubleshoot defects', 'debugged defects', 'debugged software defects', 'debugged application errors', 'debugged api defects', 'investigated and fixed'] },
  'document code': { aliases: ['document code', 'code documentation', 'api documentation', 'technical documentation', 'project documentation', 'documented endpoint behavior', 'documented endpoints in a readme', 'documented api endpoints', 'setup documentation'] },
  'collaborate with a team': { aliases: ['collaborate with a team', 'collaborated with developers', 'participated in code reviews', 'team collaboration', 'cross-functional'] },
  typescript: { aliases: ['typescript', 'ts'] },
  react: { aliases: ['react', 'reactjs', 'react.js'], excludeTerms: ['react native'] },
  'react native': { aliases: ['react native'] },
  'next.js': { aliases: ['next.js', 'nextjs'] },
  node: { aliases: ['node.js', 'nodejs', 'node'] },
  express: { aliases: ['express', 'express.js', 'expressjs'] },
  c: { aliases: ['c'], excludeTerms: ['c++', 'c#', 'ci/cd', 'css'] },
  'c++': { aliases: ['c++', 'cpp'] },
  'c#': { aliases: ['c#', 'csharp', 'c sharp'] },
  '.net': { aliases: ['.net', 'dotnet', 'asp.net'] },
  go: { aliases: ['golang', 'go'], excludeTerms: ['google', 'django', 'mongo', 'mongodb'] },
  django: { aliases: ['django'] },
  fastapi: { aliases: ['fastapi', 'fast api'] },
  'spring boot': { aliases: ['spring boot', 'spring'] },
  graphql: { aliases: ['graphql'] },
  mongodb: { aliases: ['mongodb', 'mongo'] },
  mysql: { aliases: ['mysql'] },
  redis: { aliases: ['redis'] },
  kubernetes: { aliases: ['kubernetes', 'k8s'] },
  terraform: { aliases: ['terraform'] },
  linux: { aliases: ['linux', 'ubuntu', 'unix'] },
  microservices: { aliases: ['microservices', 'microservice architecture'] },
  html: { aliases: ['html', 'html5'] },
  css: { aliases: ['css', 'css3', 'scss', 'sass'] },
  tailwind: { aliases: ['tailwind', 'tailwindcss', 'tailwind css'] },
  pandas: { aliases: ['pandas'] },
  numpy: { aliases: ['numpy'] },
  pytorch: { aliases: ['pytorch'] },
  tensorflow: { aliases: ['tensorflow'] },
  'machine learning': { aliases: ['machine learning', 'ml', 'scikit-learn', 'sklearn'] },
  'power bi': { aliases: ['power bi', 'powerbi'] },
  tableau: { aliases: ['tableau'] },
  excel: { aliases: ['excel', 'microsoft excel', 'spreadsheets'] },
  figma: { aliases: ['figma'] },
  agile: { aliases: ['agile', 'scrum', 'kanban', 'sprint'] },
  jira: { aliases: ['jira'] },
  azure: { aliases: ['azure', 'microsoft azure'], excludeTerms: ['aws'] },
  gcp: { aliases: ['gcp', 'google cloud', 'google cloud platform'], excludeTerms: ['aws'] },
  'problem solving': { aliases: ['problem solving', 'problem-solving', 'analytical skills'] },
  communication: { aliases: ['communication', 'written and verbal communication', 'stakeholder communication'] },
  // Broad multi-domain engineering, data, cloud & product aliases
  vue: { aliases: ['vue', 'vuejs', 'vue.js'] },
  angular: { aliases: ['angular', 'angularjs'] },
  svelte: { aliases: ['svelte', 'sveltekit'] },
  django_rest: { aliases: ['django rest framework', 'drf'] },
  ruby: { aliases: ['ruby', 'ruby on rails', 'rails'] },
  php: { aliases: ['php', 'laravel', 'symfony'] },
  swift: { aliases: ['swift', 'swiftui'] },
  kotlin: { aliases: ['kotlin'] },
  flutter: { aliases: ['flutter', 'dart'] },
  rust: { aliases: ['rust', 'rustlang'] },
  scala: { aliases: ['scala'] },
  spark: { aliases: ['spark', 'apache spark', 'pyspark'] },
  kafka: { aliases: ['kafka', 'apache kafka'] },
  elasticsearch: { aliases: ['elasticsearch', 'elastic search', 'opensearch'] },
  dynamodb: { aliases: ['dynamodb', 'dynamo db'] },
  sqlite: { aliases: ['sqlite'] },
  firebase: { aliases: ['firebase', 'firestore'] },
  supabase: { aliases: ['supabase'] },
  prisma: { aliases: ['prisma', 'prisma orm'] },
  snowflake: { aliases: ['snowflake'] },
  bigquery: { aliases: ['bigquery', 'big query'] },
  dbt: { aliases: ['dbt', 'data build tool'] },
  airflow: { aliases: ['airflow', 'apache airflow'] },
  llm: { aliases: ['llm', 'llms', 'large language models', 'generative ai', 'genai', 'rag'] },
  nlp: { aliases: ['nlp', 'natural language processing'] },
  jest: { aliases: ['jest', 'vitest', 'testing library'] },
  playwright: { aliases: ['playwright', 'cypress', 'selenium'] },
  nginx: { aliases: ['nginx'] },
  jenkins: { aliases: ['jenkins'] },
  oauth: { aliases: ['oauth', 'oauth2', 'jwt', 'sso'] },
  'system design': { aliases: ['system design', 'distributed systems', 'scalability', 'architecture'] },
  'product management': { aliases: ['product management', 'product roadmap', 'product strategy', 'prd'] },
  'data analysis': { aliases: ['data analysis', 'data analytics', 'eda', 'exploratory data analysis'] },
  devops: { aliases: ['devops', 'sre', 'site reliability engineering'] },
  security: { aliases: ['application security', 'cybersecurity', 'owasp', 'security best practices'] },
};

const SOFT_SKILL_PATTERNS = [
  /collaborat/i,
  /communicat/i,
  /team/i,
  /mentoring/i,
  /stakeholder/i,
  /problem[- ]solving/i,
  /leadership/i,
];

function cleanToken(raw: string): string {
  return raw
    .replace(/^[•\-*]\s*/, '')
    .replace(/\.$/, '')
    .trim();
}

function splitItems(text: string): string[] {
  // Split list delimiters and trailing list conjunctions like "document code and collaborate with a team"
  // while keeping compound verb phrases like "design and query relational databases" and "build and test REST endpoints" intact.
  const preSplit = text.replace(
    /\s+and\s+(?=(?:collaborat|document|develop|design|build|troubleshoot|maintain|deploy|review|creat|writ))/gi,
    ', '
  );
  return preSplit
    .split(/,|;|\n|•/g)
    .map(cleanToken)
    .filter((item) => item.length >= 1 && item.length < 85 && /[a-z0-9]/i.test(item));
}

function getAliasesForTerm(term: string): { aliases: string[]; excludeTerms?: string[] } {
  const lower = term.toLowerCase().trim();
  if (ALIAS_DICTIONARY[lower]) {
    return ALIAS_DICTIONARY[lower];
  }
  for (const [key, value] of Object.entries(ALIAS_DICTIONARY)) {
    if (value.aliases.includes(lower)) {
      return value;
    }
  }
  return { aliases: [lower] };
}

function inferWeight(category: RequirementCategory): number {
  switch (category) {
    case 'required_skill':
      return 3;
    case 'preferred_skill':
      return 2;
    case 'responsibility':
      return 2;
    case 'soft_skill':
      return 1;
  }
}

function extractLabeledSection(lines: string[], labels: RegExp[]): string[] {
  const results: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    for (const label of labels) {
      const match = line.match(label);
      if (match) {
        const inlineRest = line.slice(match[0].length).trim();
        if (inlineRest) {
          results.push(inlineRest);
        } else {
          for (let j = i + 1; j < lines.length; j++) {
            const next = lines[j].trim();
            if (!next) continue;
            if (/^[A-Za-z &/]+:\s*/.test(next)) break;
            results.push(next);
          }
        }
      }
    }
  }
  return results;
}

export function parseJobDescription(rawText: string): ParsedJobDescription {
  const normalized = rawText.replace(/\r\n/g, '\n').trim();
  const lines = normalized
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  // Extract Job Title
  let jobTitle: string | null = null;
  const titleMatch = normalized.match(
    /(?:fictional test role|job title|role|position|title)\s*:\s*([^\n.]+)/i
  );
  if (titleMatch) {
    jobTitle = titleMatch[1].trim();
  } else if (lines.length > 0 && lines[0].length < 80) {
    jobTitle = lines[0].replace(/^#+\s*/, '').trim();
  }

  // Seniority & fresher allowance
  const lowerAll = normalized.toLowerCase();
  let seniority: ParsedJobDescription['seniority'] = 'unspecified';
  if (/\bintern\b|\binternship\b/.test(lowerAll) && !/internships and academic projects accepted/i.test(lowerAll)) {
    seniority = 'intern';
  } else if (/\bentry[- ]level\b|\bjunior\b|\bfresher\b|\bgraduate\b/.test(lowerAll)) {
    seniority = 'entry-level';
  } else if (/\bsenior\b|\bstaff\b|\bprincipal\b|\blead\b/.test(lowerAll)) {
    seniority = 'senior';
  } else if (/\bmid[- ]level\b|\bintermediate\b/.test(lowerAll)) {
    seniority = 'mid-level';
  }

  const acceptsInternshipsAndProjects =
    /entry[- ]level|internships?\s+(and|or)\s+academic\s+projects|freshers?|students?|0[-–]2\s+years/i.test(
      normalized
    );

  // Required, Responsibilities, Preferred, Education sections
  const requiredChunks = extractLabeledSection(lines, [
    /^(?:required(?:\s+skills)?|must[- ]have(?:\s+skills)?|qualifications|minimum\s+qualifications|requirements|tech\s+stack|skills)\s*:\s*/i,
  ]);
  const respChunks = extractLabeledSection(lines, [
    /^(?:responsibilities|key\s+responsibilities|duties|what\s+you(?:'ll|\s+will)\s+do)\s*:\s*/i,
  ]);
  const preferredChunks = extractLabeledSection(lines, [
    /^(?:preferred(?:\s+skills)?|nice[- ]to[- ]have(?:\s+skills)?|bonus|preferred\s+qualifications)\s*:\s*/i,
  ]);
  const eduChunks = extractLabeledSection(lines, [/^(?:education|degree)\s*:\s*/i]);
  const certChunks = extractLabeledSection(lines, [/^(?:certifications?|licenses?)\s*:\s*/i]);

  const requirements: JdRequirement[] = [];
  const seenTerms = new Set<string>();

  const pushRequirement = (rawTerm: string, category: RequirementCategory, sourceText: string) => {
    const term = cleanToken(rawTerm);
    const key = term.toLowerCase();
    if (!term || seenTerms.has(key)) return;
    seenTerms.add(key);

    const effectiveCategory: RequirementCategory =
      category === 'responsibility' && SOFT_SKILL_PATTERNS.some((re) => re.test(term))
        ? 'soft_skill'
        : category;

    const aliasMeta = getAliasesForTerm(term);
    requirements.push({
      id: `req_${requirements.length + 1}_${key.replace(/[^a-z0-9]+/g, '_')}`,
      term,
      category: effectiveCategory,
      weight: inferWeight(effectiveCategory),
      aliases: aliasMeta.aliases,
      excludeTerms: aliasMeta.excludeTerms,
      sourceText,
      enabled: true,
    });
  };

  for (const chunk of requiredChunks) {
    for (const item of splitItems(chunk)) {
      pushRequirement(item, 'required_skill', `Required: ${chunk}`);
    }
  }
  for (const chunk of respChunks) {
    for (const item of splitItems(chunk)) {
      pushRequirement(item, 'responsibility', `Responsibilities: ${chunk}`);
    }
  }
  for (const chunk of preferredChunks) {
    for (const item of splitItems(chunk)) {
      pushRequirement(item, 'preferred_skill', `Preferred: ${chunk}`);
    }
  }

  // Fallback extraction if user pastes an unstructured JD without explicit labels
  if (requirements.length === 0) {
    for (const [canonical, meta] of Object.entries(ALIAS_DICTIONARY)) {
      const matched = meta.aliases.some((alias) => {
        const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        return new RegExp(`(?<![a-z0-9+#.])${escaped}(?![a-z0-9+#.])`, 'i').test(normalized);
      });
      if (matched) {
        const isSoft = SOFT_SKILL_PATTERNS.some((re) => re.test(canonical));
        pushRequirement(
          canonical,
          isSoft ? 'soft_skill' : 'required_skill',
          'Extracted from job description text'
        );
      }
    }
  }

  // Education & Certifications
  const eduJoined = eduChunks.join(' ').trim();
  let requiredDegree: string | null = null;
  if (/bachelor|b\.?tech|b\.?s\.?|undergraduate/i.test(eduJoined || normalized)) {
    requiredDegree = "Bachelor's degree";
  } else if (/master|m\.?tech|m\.?s\.?/i.test(eduJoined || normalized)) {
    requiredDegree = "Master's degree";
  }

  const relevantFields: string[] = [];
  if (/computer science/i.test(eduJoined || normalized)) relevantFields.push('Computer Science');
  if (/software engineering/i.test(eduJoined || normalized)) relevantFields.push('Software Engineering');
  if (/information technology/i.test(eduJoined || normalized)) relevantFields.push('Information Technology');
  if (/related field/i.test(eduJoined || normalized)) relevantFields.push('Related technical field');

  const equivalentExperienceAccepted = /equivalent practical experience/i.test(
    eduJoined || normalized
  );

  const requiredCertifications: string[] = [];
  for (const c of certChunks) {
    if (!/^none$/i.test(c.trim())) {
      for (const item of splitItems(c)) {
        if (!/optional|preferred/i.test(item)) requiredCertifications.push(item);
      }
    }
  }

  return {
    rawText: normalized,
    jobTitle,
    seniority,
    acceptsInternshipsAndProjects,
    requiredDegree,
    relevantFields,
    equivalentExperienceAccepted,
    requiredCertifications,
    requirements,
  };
}
