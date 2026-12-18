import { Octokit } from "@octokit/rest";

const GITHUB_TIMEOUT_MS = 10_000;
const DIFF_CACHE_TTL_MS = 60_000;
const MAX_DIFF_LINES = 45;

export interface GitHubConfig {
  token: string;
  sandboxOwner: string;
  sandboxRepo: string;
}

export interface CommitDiffResult {
  repository: string;
  commitSha: string;
  shortSha: string;
  commitMessage: string;
  author: string;
  committedAt: string;
  commitUrl: string;
  matchedFile: string | null;
  changedFiles: string[];
  diffSnippet: string;
}

export interface CreatedGithubIssue {
  issueUrl: string;
  issueNumber: number;
}

interface DiffCacheEntry {
  expiresAt: number;
  value: CommitDiffResult;
}

const commitDiffCache = new Map<string, DiffCacheEntry>();

function getGitHubConfig(): GitHubConfig {
  const token = process.env.GITHUB_TOKEN?.trim();
  const sandboxOwner = process.env.GITHUB_SANDBOX_OWNER?.trim();
  const sandboxRepo = process.env.GITHUB_SANDBOX_REPO?.trim();

  if (!token || !sandboxOwner || !sandboxRepo) {
    throw new Error(
      "Konfigurasi GitHub belum lengkap. Pastikan GITHUB_TOKEN, GITHUB_SANDBOX_OWNER, dan GITHUB_SANDBOX_REPO sudah diatur.",
    );
  }

  return { token, sandboxOwner, sandboxRepo };
}

function createOctokit(token: string): Octokit {
  return new Octokit({ auth: token });
}

function normalizePathHint(hintPath?: string): string | null {
  const cleaned = hintPath
    ?.trim()
    .replace(/\\/g, "/")
    .replace(/^(\.\/|\/)+/, "")
    .toLowerCase();

  return cleaned || null;
}

function matchesHintPath(filename: string, normalizedHint: string): boolean {
  const normalizedFile = filename.toLowerCase();
  if (normalizedFile.includes(normalizedHint)) {
    return true;
  }

  const basename = normalizedHint.split("/").pop();
  return Boolean(basename && normalizedFile.endsWith(basename));
}

function trimPatchLines(patch: string, maxLines = MAX_DIFF_LINES): string {
  const lines = patch.split("\n");
  if (lines.length <= maxLines) {
    return patch;
  }

  const interestingIndex = lines.findIndex(
    (line) =>
      line.startsWith("+") && !line.startsWith("+++")
        ? /pool|limit|concurrency|timeout|acquire|retry|worker|checkout/i.test(line)
        : false,
  );

  if (interestingIndex === -1) {
    return `${lines.slice(0, maxLines).join("\n")}\n... (diff dipangkas, total ${lines.length} baris)`;
  }

  const start = Math.max(0, interestingIndex - 15);
  const end = Math.min(lines.length, start + maxLines);
  const sliced = lines.slice(start, end).join("\n");
  return `${sliced}\n... (menampilkan baris ${start + 1}-${end} dari ${lines.length} baris)`;
}

export async function fetchRecentCommitDiffs(hintPath?: string): Promise<CommitDiffResult> {
  const config = getGitHubConfig();
  const normalizedHint = normalizePathHint(hintPath);
  const cacheKey = `${config.sandboxOwner}/${config.sandboxRepo}:${normalizedHint ?? "*"}`;
  const cached = commitDiffCache.get(cacheKey);

  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const octokit = createOctokit(config.token);
  const listResponse = await octokit.repos.listCommits({
    owner: config.sandboxOwner,
    repo: config.sandboxRepo,
    per_page: 5,
    request: { signal: AbortSignal.timeout(GITHUB_TIMEOUT_MS) },
  });

  if (listResponse.data.length === 0) {
    throw new Error(
      `Repositori sandbox ${config.sandboxOwner}/${config.sandboxRepo} belum memiliki commit.`,
    );
  }

  const commitDetails = await Promise.all(
    listResponse.data.map(async (entry) => {
      const detail = await octokit.repos.getCommit({
        owner: config.sandboxOwner,
        repo: config.sandboxRepo,
        ref: entry.sha,
        request: { signal: AbortSignal.timeout(GITHUB_TIMEOUT_MS) },
      });
      return detail.data;
    }),
  );

  const selectedCommit =
    (normalizedHint
      ? commitDetails.find((commit) =>
          (commit.files ?? []).some((file) => matchesHintPath(file.filename, normalizedHint)),
        )
      : undefined) ?? commitDetails[0];

  const files = selectedCommit.files ?? [];
  const matchedFile =
    (normalizedHint
      ? files.find((file) => matchesHintPath(file.filename, normalizedHint))
      : undefined) ??
    files.find((file) => Boolean(file.patch)) ??
    files[0];

  const rawDiff = matchedFile?.patch
    ? `--- ${matchedFile.filename}\n${trimPatchLines(matchedFile.patch)}`
    : "Patch diff teks tidak tersedia pada commit ini.";

  const result: CommitDiffResult = {
    repository: `${config.sandboxOwner}/${config.sandboxRepo}`,
    commitSha: selectedCommit.sha,
    shortSha: selectedCommit.sha.slice(0, 7),
    commitMessage: selectedCommit.commit.message.split("\n")[0] ?? "(tanpa pesan commit)",
    author:
      selectedCommit.commit.author?.name ??
      selectedCommit.author?.login ??
      "unknown",
    committedAt: selectedCommit.commit.author?.date ?? new Date().toISOString(),
    commitUrl: selectedCommit.html_url,
    matchedFile: matchedFile?.filename ?? null,
    changedFiles: files.map((file) => file.filename).slice(0, 10),
    diffSnippet: rawDiff,
  };

  commitDiffCache.set(cacheKey, {
    expiresAt: Date.now() + DIFF_CACHE_TTL_MS,
    value: result,
  });

  return result;
}

export async function createSandboxGithubIssue(input: {
  title: string;
  body: string;
  labels?: string[];
}): Promise<CreatedGithubIssue> {
  const config = getGitHubConfig();
  const octokit = createOctokit(config.token);

  const response = await octokit.issues.create({
    owner: config.sandboxOwner,
    repo: config.sandboxRepo,
    title: input.title.trim(),
    body: input.body.trim(),
    labels: input.labels,
    request: { signal: AbortSignal.timeout(GITHUB_TIMEOUT_MS) },
  });

  return {
    issueUrl: response.data.html_url,
    issueNumber: response.data.number,
  };
}
