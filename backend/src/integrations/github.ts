import { Octokit } from "@octokit/rest";

const GITHUB_TIMEOUT_MS = 10_000;
const DIFF_CACHE_TTL_MS = 60_000;
const MAX_TOTAL_DIFF_LINES = 50;
const MAX_FILES_IN_DIFF = 3;
const MAX_HINT_CONTEXT_LINES = 10;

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

function isCoreServiceFile(filename: string): boolean {
  const normalized = filename.replace(/\\/g, "/").toLowerCase();
  return (
    normalized.startsWith("src/workers/") ||
    normalized.startsWith("src/services/") ||
    normalized === "src/db/pool.ts"
  );
}

function trimPatchLines(patch: string, maxLines = MAX_TOTAL_DIFF_LINES): string {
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
    per_page: 10,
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

  // Pilih commit terbaru yang menyentuh file layanan inti agar commit bug tidak tertutup commit lain.
  const selectedCommit =
    commitDetails.find((commit) =>
      (commit.files ?? []).some((file) => isCoreServiceFile(file.filename)),
    ) ?? commitDetails[0];

  const files = selectedCommit.files ?? [];
  const prioritizedFiles = [...files]
    .filter((file) => Boolean(file.patch))
    .sort((a, b) => {
      const aHint = normalizedHint && matchesHintPath(a.filename, normalizedHint) ? 0 : 1;
      const bHint = normalizedHint && matchesHintPath(b.filename, normalizedHint) ? 0 : 1;
      if (aHint !== bHint) return aHint - bHint;

      const aCore = isCoreServiceFile(a.filename) ? 0 : 1;
      const bCore = isCoreServiceFile(b.filename) ? 0 : 1;
      return aCore - bCore;
    })
    .slice(0, MAX_FILES_IN_DIFF);

  const matchedFile =
    prioritizedFiles[0] ??
    files.find((file) => isCoreServiceFile(file.filename)) ??
    files[0];

  let combinedDiff: string;
  if (prioritizedFiles.length === 0) {
    combinedDiff = "Patch diff teks tidak tersedia pada commit ini.";
  } else {
    const perFileBudget = Math.max(12, Math.floor(MAX_TOTAL_DIFF_LINES / prioritizedFiles.length));
    const sections = prioritizedFiles.map(
      (file) => `--- ${file.filename}\n${trimPatchLines(file.patch ?? "", perFileBudget)}`,
    );
    const mergedLines = sections.join("\n\n").split("\n");
    combinedDiff =
      mergedLines.length > MAX_TOTAL_DIFF_LINES
        ? `${mergedLines.slice(0, MAX_TOTAL_DIFF_LINES).join("\n")}\n... (total diff dipangkas menjadi ${MAX_TOTAL_DIFF_LINES} baris)`
        : mergedLines.join("\n");
  }

  // Jika hintPath cocok dengan commit lebih lama, tambahkan konteks singkat tanpa mengganti commit utama.
  if (normalizedHint) {
    const olderHintCommit = commitDetails.find(
      (commit) =>
        commit.sha !== selectedCommit.sha &&
        (commit.files ?? []).some((file) => matchesHintPath(file.filename, normalizedHint)),
    );

    if (olderHintCommit) {
      const olderHintFile = (olderHintCommit.files ?? []).find((file) =>
        matchesHintPath(file.filename, normalizedHint),
      );
      if (olderHintFile) {
        const olderMsg = olderHintCommit.commit.message.split("\n")[0] ?? "(tanpa pesan commit)";
        const olderPatchSummary = olderHintFile.patch
          ? trimPatchLines(olderHintFile.patch, MAX_HINT_CONTEXT_LINES)
          : "Patch teks tidak tersedia.";
        combinedDiff = [
          combinedDiff,
          `\n--- Konteks tambahan (${olderHintFile.filename} pada commit ${olderHintCommit.sha.slice(0, 7)}: ${olderMsg}) ---`,
          olderPatchSummary,
        ].join("\n");
      }
    }
  }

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
    diffSnippet: combinedDiff,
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
