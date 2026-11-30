// Prove committed generated packs work after being copied into a clean
// consumer repository. Source modules and repository node_modules are
// deliberately unavailable from every executed entrypoint.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, isAbsolute, join, relative, resolve} from 'node:path';
import {pathToFileURL, fileURLToPath} from 'node:url';
import {PACK_ORDER, packPluginName} from '../tools/lib/pack-plan.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const fixtureRoot = join(root, 'test', 'fixtures', 'schema6-consumer');
const scratchRoot = mkdtempSync(join(tmpdir(), 'kai-consumer-install-'));
const fixtureNames = ['all-packs'];
const publicationSkills = {
  core: 'kai-core-workspace-publication',
  'project-management': 'project-management-workspace-publication',
  engineering: 'engineering-workspace-publication',
  creative: 'creative-workspace-publication',
};
let failures = 0;
const ok = (condition, message, detail = '') => {
  if (condition) {
    console.log(`  ok ${message}`);
    return true;
  }
  failures += 1;
  console.log(`  FAIL ${message}${detail ? `\n      ${detail}` : ''}`);
  return false;
};

function nativePath(base, relativePath) {
  return join(base, ...relativePath.split('/'));
}

function parsePublicationContract(installedRoot, pack) {
  const path = join(installedRoot, packPluginName(pack), 'publication.json');
  const declaration = JSON.parse(readFileSync(path, 'utf8'));
  assert.equal(declaration.pack, pack, `${pack}: publication declaration pack mismatch`);
  assert.equal(declaration.skill, publicationSkills[pack],
    `${pack}: publication declaration entrypoint mismatch`);
  assert.ok(declaration.entries.length > 0,
    `${pack}: publication declaration must contain live entries`);
  return {
    declaration,
    rows: declaration.entries.map(entry => ({
      namespace: pack,
      type: entry.type,
      subtype: entry.subtype ?? '-',
      'private form': entry.privateForm,
      'public form': entry.publicForm,
      formats: entry.formats,
      privacy: entry.privacy,
    })),
  };
}

function selectRoute(contract, {pack, type, subtype}) {
  return contract.rows.find(row =>
    row.namespace === pack
    && row.type === type
    && (row.subtype === '-' ? subtype == null : row.subtype === subtype)) ?? null;
}

function privateDirectory(row, id, lifecycle) {
  return row['private form']
    .replace('<id>', id)
    .replace('{drafts,evidence,scratch}', lifecycle);
}

function publicationDirectory(row, id) {
  return row['public form'].replace('<id>', id).replace(/\/$/, '');
}

function createPrivateArtifact({projectRoot, contract, artifact, lifecycle, file, content}) {
  const row = selectRoute(contract, artifact);
  if (!row || !new Set(['drafts', 'evidence', 'scratch']).has(lifecycle)) {
    return {ok: false, row};
  }
  const directory = privateDirectory(row, artifact.id, lifecycle);
  const path = nativePath(projectRoot, `${directory}/${file}`);
  mkdirSync(dirname(path), {recursive: true});
  writeFileSync(path, content);
  return {ok: true, row, directory, path};
}

function publishArtifact({projectRoot, contract, artifact, source, lifecycle, accepted, file}) {
  const row = selectRoute(contract, artifact);
  if (!row) return {ok: false, reason: 'unknown route'};
  if (lifecycle === 'scratch') {
    return {ok: false, reason: 'scratch'};
  }
  if (lifecycle === 'evidence' && row.privacy === 'evidence-private') {
    return {ok: false, reason: 'private evidence'};
  }
  if (!accepted) {
    return {ok: false, reason: 'unaccepted'};
  }
  const directory = publicationDirectory(row, artifact.id);
  const target = nativePath(projectRoot, `${directory}/${file}`);
  mkdirSync(dirname(target), {recursive: true});
  cpSync(source, target);
  return {ok: true, directory, target};
}

function copyGeneratedPacks(installedRoot, packs) {
  for (const pack of packs) {
    cpSync(
      join(root, 'plugins', packPluginName(pack)),
      join(installedRoot, packPluginName(pack)),
      {recursive: true},
    );
  }
}

function pathContains(parent, candidate) {
  const rel = relative(parent, candidate);
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
}

function checkoutAncestorsWithNodeModules() {
  const ancestors = [];
  let current = resolve(root);
  while (true) {
    if (existsSync(join(current, 'node_modules'))) ancestors.push(current);
    const parent = dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return ancestors;
}

function probeEntrypoints(installedRoot, packs, consumerRoot) {
  const narrationPlan = join(consumerRoot, 'narration-plan.json');
  const narrationVideo = join(consumerRoot, 'render.mp4');
  const narrationOutput = join(consumerRoot, 'narrated.mp4');
  writeFileSync(narrationPlan, JSON.stringify({
    ok: true,
    beats: [{path: 'clip.wav', start: 0}],
  }));
  writeFileSync(narrationVideo, '');
  const statusDescriptor = join(consumerRoot, 'status-descriptor.json');
  const statusReceipts = join(consumerRoot, 'status-receipts.json');
  writeFileSync(statusDescriptor, JSON.stringify({
    schema: 'kai.demo-production-descriptor/v1',
    stages: [{stage: 'smoke', output: narrationPlan}],
  }));
  const bundleScreenplay = join(consumerRoot, 'bundle-screenplay.json');
  const bundleTake = join(consumerRoot, 'bundle-take.json');
  const bundlePlan = join(consumerRoot, 'bundle-plan.json');
  const bundleRender = join(consumerRoot, 'bundle-render.mp4');
  const bundleClip = join(consumerRoot, 'bundle-clip.wav');
  writeFileSync(bundleScreenplay, JSON.stringify({
    schema: 'kai.demo-screenplay/v1',
    title: 'Smoke demo',
    capture: {region: '0,0 1256x784', fps: 30},
    steps: [{id: 'hold', action: 'hold', seconds: 1}],
    narration: [{id: 'n-1', text: 'hi', visual_span: {from_step: 'hold'}}],
  }));
  writeFileSync(bundleTake, JSON.stringify({
    schema: 'kai.demo-take/v1',
    take_id: 'take-1',
    recording: 'raw.mp4',
    capture: {region: [0, 0, 1256, 784], fps: 30},
    steps: [{id: 'hold', start: 0, end: 1, status: 'ok'}],
  }));
  writeFileSync(bundleClip, '');
  writeFileSync(bundlePlan, JSON.stringify({
    schema: 'kai.demo-narration-plan/v1',
    take_id: 'take-1',
    recording: 'raw.mp4',
    ok: true,
    rejections: [],
    beats: [{beat: 'n-1', path: bundleClip, start: 0, end: 1, durationSec: 1, text: 'hi'}],
  }));
  writeFileSync(bundleRender, '');
  const musicCue = join(consumerRoot, 'music-cue.json');
  writeFileSync(join(consumerRoot, 'candidate.wav'), 'smoke-candidate-bytes');
  const musicAcceptance = join(consumerRoot, 'music-acceptance.json');
  writeFileSync(musicCue, JSON.stringify({
    schema: 'kai.demo-music-cue/v1',
    path: 'candidate.wav',
    title: 'Smoke candidate',
    source: 'supplied',
    rights: 'Smoke-test fixture, not a real licensed track.',
    duration_sec: 30,
  }));
  const invocations = new Map([
    ['kai-core/scripts/activity.mjs', ['--help']],
    ['kai-core/scripts/coordinate.mjs', ['direct']],
    ['kai-core/scripts/observe.mjs', ['--help']],
    ['kai-core/scripts/work-status.mjs', ['--root', consumerRoot, '--json']],
    ['kai-core/scripts/workspace-doctor.mjs', ['--root', consumerRoot, '--json']],
    ['kai-project-management/scripts/project.mjs', ['inspect', '--root', consumerRoot]],
    ['kai-engineering/scripts/nightshift.mjs', ['--help']],
    ['kai-creative/scripts/demo-format.mjs', ['--placements']],
    [
      'kai-creative/scripts/demo-narrate.mjs',
      ['--mix', narrationPlan, '--video', narrationVideo, '--out', narrationOutput],
    ],
    ['kai-creative/scripts/demo-zoom.mjs', ['--example']],
    [
      'kai-creative/scripts/demo-status.mjs',
      ['--report', statusDescriptor, '--receipts', statusReceipts],
    ],
    [
      'kai-creative/scripts/demo-bundle.mjs',
      ['--inspect', '--screenplay', bundleScreenplay, '--take', bundleTake, '--plan', bundlePlan, '--render', bundleRender, '--variant', 'draft'],
    ],
    [
      'kai-creative/scripts/demo-music.mjs',
      ['--accept', musicCue, '--operator', 'smoke-test', '--out', musicAcceptance],
    ],
  ]);
  let executed = 0;
  for (const pack of packs) {
    const pluginName = packPluginName(pack);
    const scriptsDir = join(installedRoot, packPluginName(pack), 'scripts');
    if (!existsSync(scriptsDir)) continue;
    for (const name of readdirSync(scriptsDir)
      .filter(value =>
        value.endsWith('.mjs')
        && !value.startsWith('chunk-')
        && !value.startsWith('runtime-'))
      .sort()) {
      const path = join(scriptsDir, name);
      const entrypoint = `${pluginName}/scripts/${name}`;
      const args = invocations.get(entrypoint);
      ok(Boolean(args), `${entrypoint} has a command-specific smoke invocation`);
      if (!args) continue;
      const result = spawnSync(process.execPath, [path, ...args], {
        encoding: 'utf8',
        timeout: 120_000,
        cwd: consumerRoot,
      });
      ok(result.status === 0,
        `${entrypoint} exits zero from copied generated files`,
        `status=${result.status}\nstdout:\n${result.stdout}\nstderr:\n${result.stderr}`);
      executed += 1;
    }
  }
  ok(executed > 0, `executed ${executed} generated entry point(s) from copied packs`);
}

function generatedDirect(coordinate, projectRoot) {
  const result = spawnSync(process.execPath, [coordinate, 'direct'], {
    cwd: projectRoot,
    encoding: 'utf8',
    env: {...process.env, KAI_TEST_REPORT_COORDINATION_ENTRYPOINT: '1'},
  });
  let json = null;
  try {
    json = JSON.parse(result.stdout);
  } catch {
    // Report the malformed output through the ordinary matrix assertion.
  }
  return {result, json};
}

function git(projectRoot, args) {
  return spawnSync('git', args, {cwd: projectRoot, encoding: 'utf8'});
}

function assertPathMutationParity({doctor, projectRoot}) {
  const manifestPath = join(projectRoot, '.kai', 'manifest.json');
  const original = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const decisions = [];
  for (const candidate of ['C:\\definitely-missing-kai', '/definitely-missing-kai']) {
    writeFileSync(manifestPath, `${JSON.stringify({
      ...original,
      projects: [{...original.projects[0], path: candidate}],
    }, null, 2)}\n`);
    const report = doctor.checkWorkspace(projectRoot);
    decisions.push({
      accepted: report.errors.length === 0,
      pathRefusal: /must be "\."|absolute|UNC|device|network/i.test(report.errors.join('\n')),
    });
  }
  writeFileSync(manifestPath, `${JSON.stringify(original, null, 2)}\n`);
  ok(decisions.every(decision => !decision.accepted && decision.pathRefusal)
    && decisions[0].accepted === decisions[1].accepted,
  'Windows and POSIX absolute project-path mutations return equivalent refusal decisions',
  JSON.stringify(decisions));
}

async function runFixture(fixtureName) {
  const fixture = JSON.parse(readFileSync(join(fixtureRoot, fixtureName, 'fixture.json'), 'utf8'));
  const caseRoot = mkdtempSync(join(scratchRoot, `${fixtureName}-`));
  const projectRoot = join(caseRoot, 'project');
  const installedRoot = join(caseRoot, 'installed-plugins');
  mkdirSync(projectRoot, {recursive: true});
  mkdirSync(installedRoot, {recursive: true});
  console.log(`\n${fixture.name}:`);
  try {
    const exposedAncestors = checkoutAncestorsWithNodeModules()
      .filter(ancestor => pathContains(ancestor, caseRoot));
    ok(exposedAncestors.length === 0,
      'clean consumer is outside every checkout ancestor containing node_modules',
      exposedAncestors.join(', '));
    copyGeneratedPacks(installedRoot, fixture.packs);
    ok(!existsSync(join(projectRoot, 'node_modules')),
      'clean consumer repository has no node_modules');
    for (const pack of fixture.packs) {
      ok(!existsSync(join(installedRoot, packPluginName(pack), 'node_modules')),
        `${packPluginName(pack)} has no installed dependencies`);
    }

    const coordinate = join(installedRoot, 'kai-core', 'scripts', 'coordinate.mjs');
    const direct = generatedDirect(coordinate, projectRoot);
    ok(direct.result.status === 0
      && direct.json?.coordinationRequired === false
      && resolve(direct.json?.entrypoint ?? '') === resolve(coordinate),
    'direct generated Core work needs no workspace and reports its executing entrypoint',
    `${direct.result.stderr}${direct.result.stdout}`);
    ok(!existsSync(join(projectRoot, '.kai'))
      && !existsSync(join(projectRoot, 'docs', 'kai')),
    'direct code work creates no pack directory');

    git(projectRoot, ['init', '--quiet']);
    writeFileSync(join(projectRoot, '.gitignore'), '/.kai/\n');
    mkdirSync(join(projectRoot, 'docs', 'kai'), {recursive: true});

    const doctorPath = join(installedRoot, 'kai-core', 'scripts', 'workspace-doctor.mjs');
    const doctor = await import(`${pathToFileURL(doctorPath).href}?fixture=${fixtureName}`);
    if (!ok(typeof doctor.initializeWorkspace === 'function',
      'generated Core exports the schema-6 standalone initializer',
      `exports: ${Object.keys(doctor).sort().join(', ')}`)) {
      return;
    }
    const plugin = JSON.parse(readFileSync(join(installedRoot, 'kai-core', 'plugin.json'), 'utf8'));
    const initialized = doctor.initializeWorkspace({
      root: projectRoot,
      confirm: true,
      manifest: {
        plugin: 'kai-core',
        version: plugin.version,
        schema_version: 6,
        scaffolded: '2026-10-02',
        workspace_id: `consumer-${fixtureName}`,
        placement: 'repo-local',
        workspace_root: '.',
        private_root: '.kai',
        projects: [{id: 'default', path: '.', publication_root: 'docs/kai'}],
      },
    });
    if (!ok(initialized.ok === true,
      'generated Core initializes a schema-6 consumer workspace',
      JSON.stringify(initialized))) {
      return;
    }
    ok(existsSync(join(projectRoot, '.kai', 'core', 'runtime', 'coordination.sqlite')),
      'initialization creates only the fixed Core runtime store');
    ok(!existsSync(join(projectRoot, '.kai', 'project-management'))
      && !existsSync(join(projectRoot, '.kai', 'contributor'))
      && !existsSync(join(projectRoot, '.kai', 'engineering'))
      && !existsSync(join(projectRoot, '.kai', 'creative')),
    'initialization creates no optional package directories');
    probeEntrypoints(installedRoot, fixture.packs, projectRoot);
    assertPathMutationParity({doctor, projectRoot});

    const knowledge = parsePublicationContract(installedRoot, 'core');
    const decision = selectRoute(knowledge, {pack: 'core', type: 'decisions'});
    ok(decision && !decision['private form'].includes('drafts')
      && decision['public form'].startsWith('docs/kai/core/decisions/'),
    'installed knowledge has a canonical repository home, not a private authoring lane');

    const contract = parsePublicationContract(installedRoot, fixture.artifact.pack);
    const row = selectRoute(contract, fixture.artifact);
    if (!ok(Boolean(row), 'installed pack exposes the fixture publication route')) return;
    ok(privateDirectory(row, fixture.artifact.id, 'drafts') === fixture.artifact.privateDirectory,
      'canonical private route matches the hand-checked fixture path');
    ok(publicationDirectory(row, fixture.artifact.id) === fixture.artifact.publicationDirectory,
      'canonical publication route mirrors the hand-checked fixture path');
    if (fixture.artifact.pack === 'creative' && fixture.artifact.type === 'media') {
      ok(row.formats.includes('markdown-destination-record'),
        'creative media accepts an approved external-destination record');
    }

    const created = createPrivateArtifact({
      projectRoot,
      contract,
      artifact: fixture.artifact,
      lifecycle: 'drafts',
      file: fixture.artifact.file,
      content: fixture.artifact.pack === 'creative'
        ? '# Approved durable destination\n\nhttps://example.invalid/media/consumer-media\n'
        : `# ${fixture.name} accepted artifact\n`,
    });
    ok(created.ok && created.directory === fixture.artifact.privateDirectory,
      'first private write creates only the selected pack/type/id/drafts path');
    for (const pack of PACK_ORDER.filter(pack => pack !== fixture.artifact.pack && pack !== 'core')) {
      ok(!existsSync(join(projectRoot, '.kai', pack)),
        `${pack}: installed but unused pack stays absent after first write`);
    }

    const beforeInvalid = existsSync(join(projectRoot, '.kai', fixture.artifact.pack, 'misc'));
    const invalidType = createPrivateArtifact({
      projectRoot,
      contract,
      artifact: {...fixture.artifact, type: 'misc', subtype: null},
      lifecycle: 'drafts',
      file: 'invalid.md',
      content: 'must not exist',
    });
    const invalidSubtype = createPrivateArtifact({
      projectRoot,
      contract,
      artifact: {...fixture.artifact, subtype: 'invalid-subtype'},
      lifecycle: 'drafts',
      file: 'invalid.md',
      content: 'must not exist',
    });
    ok(!beforeInvalid && !invalidType.ok && !invalidSubtype.ok
      && !existsSync(join(projectRoot, '.kai', fixture.artifact.pack, 'misc')),
    'invalid type and subtype create nothing and have no fallback');

    const scratch = createPrivateArtifact({
      projectRoot,
      contract,
      artifact: fixture.artifact,
      lifecycle: 'scratch',
      file: 'scratch.md',
      content: 'disposable',
    });
    const rejectedScratch = publishArtifact({
      projectRoot,
      contract,
      artifact: fixture.artifact,
      source: scratch.path,
      lifecycle: 'scratch',
      accepted: true,
      file: 'scratch.md',
    });
    const rejectedDraft = publishArtifact({
      projectRoot,
      contract,
      artifact: fixture.artifact,
      source: created.path,
      lifecycle: 'drafts',
      accepted: false,
      file: 'unaccepted.md',
    });
    ok(!rejectedScratch.ok && !rejectedDraft.ok
      && !existsSync(nativePath(projectRoot, `${fixture.artifact.publicationDirectory}/scratch.md`))
      && !existsSync(nativePath(projectRoot, `${fixture.artifact.publicationDirectory}/unaccepted.md`)),
    'scratch and unaccepted drafts cannot publish');

    const evidence = createPrivateArtifact({
      projectRoot,
      contract,
      artifact: fixture.artifact,
      lifecycle: 'evidence',
      file: 'private-evidence.txt',
      content: 'consumer-private-evidence',
    });
    const ignored = git(projectRoot, ['check-ignore', '--quiet', '--',
      `${privateDirectory(row, fixture.artifact.id, 'evidence')}/private-evidence.txt`]);
    const status = git(projectRoot, ['status', '--porcelain', '--untracked-files=all']);
    ok(evidence.ok && ignored.status === 0 && !status.stdout.includes('.kai/'),
      'private evidence stays ignored and untracked',
      status.stdout);

    const published = publishArtifact({
      projectRoot,
      contract,
      artifact: fixture.artifact,
      source: created.path,
      lifecycle: 'drafts',
      accepted: true,
      file: fixture.artifact.file,
    });
    ok(published.ok
      && published.directory === fixture.artifact.publicationDirectory
      && readFileSync(published.target, 'utf8') === readFileSync(created.path, 'utf8'),
    'first accepted publication mirrors only the selected artifact');

    const privateManifest = join(projectRoot, '.kai', 'manifest.json');
    const publicArtifact = published.target;
    rmSync(installedRoot, {recursive: true, force: true});
    ok(existsSync(privateManifest) && existsSync(publicArtifact),
      'uninstall simulation leaves both .kai and docs/kai content intact');
  } finally {
    rmSync(caseRoot, {recursive: true, force: true});
  }
}

try {
  for (const fixtureName of fixtureNames) await runFixture(fixtureName);
} finally {
  rmSync(scratchRoot, {recursive: true, force: true});
}

console.log(`\nconsumer-install self-test: ${failures ? `${failures} FAILED` : 'all checks passed'}`);
process.exit(failures ? 1 : 0);
