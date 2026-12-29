import { Octokit } from "@octokit/rest";
import {
  getIncidentBranchSlug,
  getRegressionTestPath,
  isApprovalPrDraft,
  isSafeRepoPath,
  MAX_SOURCE_FILE_BYTES,
  MAX_TEST_FILE_BYTES,
  MAX_UPDATED_FILE_BYTES,
} from "../lib/pr-draft";
import { isValidUuid } from "../lib/validation";
import type { ApprovalPrDraft, IncidentGithubEvidence, PricingCheck, RecoveryPrStatus } from "../types/incident";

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

export type CommitDiffResult = IncidentGithubEvidence;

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

export interface RepoFileSnapshot {
  path: string;
  content: string;
  sha: string;
}

type SandboxRepo = { owner: string; repo: string };

function githubStatus(error: unknown): number | undefined {
  if (error && typeof error === "object" && "status" in error && typeof error.status === "number") {
    return error.status;
  }
  return undefined;
}

async function readSandboxFile(
  octokit: Octokit,
  repo: SandboxRepo,
  path: string,
  ref: string,
  maxBytes: number,
): Promise<RepoFileSnapshot | null> {
  const directory = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
  const request = () => ({ signal: AbortSignal.timeout(GITHUB_TIMEOUT_MS) });
  try {
    // Contents dapat mengikuti symlink. Periksa entri direktori pada ref yang sama sebelum membaca file.
    const listing = await octokit.repos.getContent({ ...repo, path: directory, ref, request: request() });
    if (!Array.isArray(listing.data)) return null;

    const entry = listing.data.find((item) => item.path === path);
    if (!entry || entry.type !== "file" || entry.size > maxBytes) return null;
    if ("submodule_git_url" in entry && entry.submodule_git_url) return null;

    const { data } = await octokit.repos.getContent({ ...repo, path, ref, request: request() });
    if (
      Array.isArray(data) ||
      data.type !== "file" ||
      data.sha !== entry.sha ||
      data.encoding !== "base64" ||
      data.size > maxBytes
    ) {
      return null;
    }

    const bytes = Buffer.from(data.content, "base64");
    if (bytes.length !== data.size || bytes.includes(0)) return null;

    try {
      const content = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
      return { path, content, sha: data.sha };
    } catch (error) {
      if (error instanceof TypeError) return null;
      throw error;
    }
  } catch (error) {
    if (githubStatus(error) === 404) return null;
    throw error;
  }
}

export async function fetchPricingCheck(prNumber: number, branch: string): Promise<PricingCheck | null> {
  const { token, sandboxOwner: owner, sandboxRepo: repo } = getGitHubConfig();
  const octokit = createOctokit(token);
  const scope = { owner, repo, request: { signal: AbortSignal.timeout(GITHUB_TIMEOUT_MS) } };
  const { data: pr } = await octokit.pulls.get({ ...scope, pull_number: prNumber });
  if (pr.head.ref !== branch || pr.head.repo?.id !== pr.base.repo.id) return null;

  // A branch can receive another push while a previous run is still green.
  const { data } = await octokit.actions.listWorkflowRunsForRepo({
    ...scope,
    head_sha: pr.head.sha,
    event: "pull_request",
    per_page: 100,
  });
  const run = data.workflow_runs
    .filter((item) =>
      item.path === ".github/workflows/checkout-pricing.yml" &&
      item.head_sha === pr.head.sha &&
      item.pull_requests?.some((pull) => pull.number === prNumber && pull.head.sha === pr.head.sha)
    )
    .sort((a, b) => b.run_number - a.run_number)[0];

  const started = run?.run_started_at;
  const finished = run?.status === "completed" && run.conclusion;
  return {
    headSha: pr.head.sha,
    runId: run?.id ?? null,
    runUrl: run?.html_url ?? null,
    attempt: run?.run_attempt ?? null,
    status: run?.status ?? (pr.state === "closed" ? "closed" : "waiting"),
    conclusion: finished || null,
    durationSeconds: started && finished
      ? Math.max(0, Math.round((Date.parse(run.updated_at) - Date.parse(started)) / 1000))
      : null,
    checkedAt: new Date().toISOString(),
  };
}

export async function fetchSandboxPullRequestStatus(
  prNumber: number,
): Promise<RecoveryPrStatus | null> {
  if (!Number.isSafeInteger(prNumber) || prNumber <= 0) return null;

  try {
    const { token, sandboxOwner: owner, sandboxRepo: repo } = getGitHubConfig();
    const octokit = createOctokit(token);
    const { data } = await octokit.pulls.get({
      owner,
      repo,
      pull_number: prNumber,
      request: { signal: AbortSignal.timeout(5_000) },
    });

    let warning: string | null = null;
    if (!data.merged && data.state === "closed") {
      warning = `PR #${prNumber} was closed without being merged.`;
    } else if (data.draft || !data.merged) {
      warning = `PR #${prNumber}${data.draft ? " is a draft and" : ""} has not been merged into the base branch.`;
    }

    return {
      prNumber,
      prUrl: data.html_url,
      headSha: data.head.sha,
      state: data.state,
      draft: Boolean(data.draft),
      merged: data.merged,
      checkedAt: new Date().toISOString(),
      warning,
    };
  } catch {
    return null;
  }
}

// Step 4 records a blob SHA. Reading the current branch would change the review baseline.
export async function fetchDraftBase(repository: string, sha: string) {
  const { token, sandboxOwner: owner, sandboxRepo: repo } = getGitHubConfig();
  if (`${owner}/${repo}`.toLowerCase() !== repository.toLowerCase() || !/^[0-9a-f]{40}$/i.test(sha)) {
    return null;
  }
  const { data } = await createOctokit(token).git.getBlob({
    owner, repo, file_sha: sha, request: { signal: AbortSignal.timeout(GITHUB_TIMEOUT_MS) },
  });
  if (data.sha !== sha || data.encoding !== "base64" || data.size === null || data.size > MAX_SOURCE_FILE_BYTES) return null;
  const bytes = Buffer.from(data.content, "base64");
  if (bytes.length !== data.size || bytes.includes(0)) return null;
  return { sha, content: new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes) };
}

export async function fetchRepoFileContent(filePath: string): Promise<RepoFileSnapshot | null> {
  if (!isSafeRepoPath(filePath)) return null;

  const { token, sandboxOwner: owner, sandboxRepo: repo } = getGitHubConfig();
  const octokit = createOctokit(token);
  const { data: repository } = await octokit.repos.get({
    owner, repo, request: { signal: AbortSignal.timeout(GITHUB_TIMEOUT_MS) },
  });
  const { data: head } = await octokit.git.getRef({
    owner, repo, ref: `heads/${repository.default_branch}`,
    request: { signal: AbortSignal.timeout(GITHUB_TIMEOUT_MS) },
  });
  return readSandboxFile(octokit, { owner, repo }, filePath, head.object.sha, MAX_SOURCE_FILE_BYTES);
}

interface SandboxDraftPrInput extends ApprovalPrDraft {
  incidentCode: string;
  approvalId: string;
  expectedRepository: string;
  expectedSourceSha: string;
}

export async function createSandboxDraftPullRequest(
  input: SandboxDraftPrInput,
): Promise<{ prUrl: string; prNumber: number; branchName: string }> {
  const slug = getIncidentBranchSlug(input.incidentCode);
  if (
    !slug || !isValidUuid(input.approvalId) ||
    !isApprovalPrDraft(input) ||
    input.testFilePath !== getRegressionTestPath(input.incidentCode)
  ) {
    throw new Error("Draf PR berisi path atau isi file yang tidak valid.");
  }

  const { token, sandboxOwner: owner, sandboxRepo: repo } = getGitHubConfig();
  if (`${owner}/${repo}`.toLowerCase() !== input.expectedRepository.toLowerCase()) {
    throw new Error("Repositori sandbox telah berubah. Jalankan kembali investigasi sebelum membuat PR.");
  }

  // UUID approval menjaga suffix tetap unik dan memungkinkan retry melanjutkan branch yang sama.
  const branchName = `fix/triase-${slug}-${input.approvalId.replaceAll("-", "").slice(0, 12)}`;
  const octokit = createOctokit(token);
  const scope = { owner, repo };
  const request = () => ({ signal: AbortSignal.timeout(GITHUB_TIMEOUT_MS) });
  let operation = "mencari Draft PR yang sudah ada";
  let branchStarted = false;

  try {
    const { data: existingPulls } = await octokit.pulls.list({
      ...scope, state: "all", head: `${owner}:${branchName}`, per_page: 1, request: request(),
    });
    const existingPull = existingPulls[0];
    if (existingPull) {
      return { prUrl: existingPull.html_url, prNumber: existingPull.number, branchName };
    }

    operation = "membaca branch default";
    const { data: repository } = await octokit.repos.get({ ...scope, request: request() });
    const base = repository.default_branch;
    const { data: baseHead } = await octokit.git.getRef({
      ...scope, ref: `heads/${base}`, request: request(),
    });

    operation = "memeriksa versi file sumber";
    const original = await readSandboxFile(
      octokit, scope, input.targetFilePath, baseHead.object.sha, MAX_SOURCE_FILE_BYTES,
    );
    if (!original || original.sha !== input.expectedSourceSha) {
      throw new Error("File sumber di branch default sudah berubah atau tidak tersedia. Jalankan kembali investigasi.");
    }
    if (original.content.trim() === input.updatedFileContent.trim()) {
      throw new Error("Isi draf PR tidak mengubah file sumber.");
    }

    operation = "memeriksa path unit test";
    const { data: testDirectory } = await octokit.repos.getContent({
      ...scope, path: "tests", ref: baseHead.object.sha, request: request(),
    }).catch((error: unknown) => {
      if (githubStatus(error) !== 404) throw error;
      return { data: [] };
    });
    if (!Array.isArray(testDirectory) || testDirectory.some((item) => item.path === input.testFilePath)) {
      throw new Error("Path unit test sudah digunakan atau direktori tests tidak valid.");
    }

    operation = "membuat atau melanjutkan branch draf";
    const branchRef = await octokit.git.getRef({
      ...scope, ref: `heads/${branchName}`, request: request(),
    }).catch((error: unknown) => {
      if (githubStatus(error) !== 404) throw error;
      return null;
    });
    let targetOnBranch = original;
    if (branchRef) {
      branchStarted = true;
      const existingTarget = await readSandboxFile(
        octokit, scope, input.targetFilePath, branchRef.data.object.sha, MAX_UPDATED_FILE_BYTES,
      );
      if (!existingTarget ||
          (existingTarget.sha !== original.sha && existingTarget.content !== input.updatedFileContent)) {
        throw new Error("File sumber di branch draf berbeda dari versi yang disetujui.");
      }

      targetOnBranch = existingTarget;
      const existingTest = await octokit.repos.getContent({
        ...scope, path: input.testFilePath, ref: branchRef.data.object.sha, request: request(),
      }).catch((error: unknown) => {
        if (githubStatus(error) !== 404) throw error;
        return null;
      });
      if (existingTest) {
        const savedTest = await readSandboxFile(
          octokit, scope, input.testFilePath, branchRef.data.object.sha, MAX_TEST_FILE_BYTES,
        );
        if (savedTest?.content !== input.testFileContent || targetOnBranch.content !== input.updatedFileContent) {
          throw new Error("Isi branch draf berbeda dari perubahan yang disetujui. Tinjau branch di GitHub.");
        }
        return await openDraftPull();
      }
    } else {
      await octokit.git.createRef({ ...scope, ref: `refs/heads/${branchName}`, sha: baseHead.object.sha, request: request() });
      branchStarted = true;
    }

    operation = "menyimpan perbaikan sumber";
    if (targetOnBranch.content !== input.updatedFileContent) {
      await octokit.repos.createOrUpdateFileContents({
        ...scope, branch: branchName, path: input.targetFilePath, sha: targetOnBranch.sha,
        message: `fix: mitigate incident ${slug}`,
        content: Buffer.from(input.updatedFileContent, "utf8").toString("base64"), request: request(),
      });
    }

    operation = "menyimpan unit test regresi";
    await octokit.repos.createOrUpdateFileContents({
      ...scope, branch: branchName, path: input.testFilePath,
      message: `test: cover incident ${slug}`,
      content: Buffer.from(input.testFileContent, "utf8").toString("base64"), request: request(),
    });

    return await openDraftPull();

    async function openDraftPull() {
      operation = "membuka Draft Pull Request";
      const { data: pull } = await octokit.pulls.create({
        ...scope, head: branchName, base, draft: true, title: input.title.trim(),
        body: input.body.trim(), request: request(),
      });
      return { prUrl: pull.html_url, prNumber: pull.number, branchName };
    }
  } catch (error) {
    const status = githubStatus(error);
    const details = status === 403
      ? "Periksa izin PAT Contents: Read and write dan Pull requests: Read and write pada repositori sandbox."
      : status
        ? `GitHub mengembalikan HTTP ${status}.`
        : error instanceof Error ? error.message : "Operasi GitHub gagal.";
    throw new Error(
      `Gagal ${operation}. ${details}${branchStarted ? ` Branch ${branchName} mungkin berisi sebagian perubahan.` : ""}`,
    );
  }
}
