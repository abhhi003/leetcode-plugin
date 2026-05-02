/**
 * HTTP client for interacting with LeetCode's GraphQL and REST APIs.
 * Handles authentication via session cookies and CSRF tokens.
 */

import * as https from 'https';
import {
  LeetCodeCredentials,
  ProblemList,
  ProblemDetail,
  POTDResponse,
  DiscussionList,
  SubmitResponse,
  SubmissionCheckResult,
  RunCodeResponse,
  RunCheckResult,
} from './types';
import {
  PROBLEMSET_QUERY,
  QUESTION_DETAIL_QUERY,
  POTD_QUERY,
  DISCUSSIONS_QUERY,
} from './queries';

const BASE_URL = 'leetcode.com';
const GRAPHQL_PATH = '/graphql';
const RATE_LIMIT_MS = 1200;

export class LeetCodeClient {
  private credentials: LeetCodeCredentials | null = null;
  private lastRequestTime = 0;

  setCredentials(credentials: LeetCodeCredentials | null): void {
    this.credentials = credentials;
  }

  hasCredentials(): boolean {
    return this.credentials !== null && this.credentials.session.length > 0;
  }

  // ── Rate limiter ───────────────────────────────────────────────────────

  private async rateLimit(): Promise<void> {
    const now = Date.now();
    const elapsed = now - this.lastRequestTime;
    if (elapsed < RATE_LIMIT_MS) {
      await new Promise(resolve => setTimeout(resolve, RATE_LIMIT_MS - elapsed));
    }
    this.lastRequestTime = Date.now();
  }

  // ── HTTP helpers ───────────────────────────────────────────────────────

  private getHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Referer': 'https://leetcode.com',
      'Origin': 'https://leetcode.com',
      'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) VSCodeLeetCode/1.0',
    };

    if (this.credentials) {
      headers['Cookie'] = `LEETCODE_SESSION=${this.credentials.session}; csrftoken=${this.credentials.csrfToken}`;
      headers['x-csrftoken'] = this.credentials.csrfToken;
    }

    return headers;
  }

  private request<T>(method: string, path: string, body?: string): Promise<T> {
    return new Promise((resolve, reject) => {
      const options: https.RequestOptions = {
        hostname: BASE_URL,
        port: 443,
        path,
        method,
        headers: this.getHeaders(),
      };

      const req = https.request(options, (res) => {
        let data = '';

        res.on('data', (chunk: Buffer) => {
          data += chunk.toString();
        });

        res.on('end', () => {
          if (res.statusCode === 429) {
            reject(new Error('Rate limited by LeetCode. Please wait a moment and try again.'));
            return;
          }
          if (res.statusCode === 403) {
            reject(new Error('Authentication failed. Please sign in again with valid cookies.'));
            return;
          }
          if (res.statusCode && res.statusCode >= 400) {
            reject(new Error(`LeetCode API error: HTTP ${res.statusCode}`));
            return;
          }

          try {
            const parsed = JSON.parse(data) as T;
            resolve(parsed);
          } catch {
            reject(new Error('Failed to parse LeetCode API response.'));
          }
        });
      });

      req.on('error', (e: Error) => {
        reject(new Error(`Network error: ${e.message}`));
      });

      if (body) {
        req.write(body);
      }
      req.end();
    });
  }

  private async graphql<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
    await this.rateLimit();
    const body = JSON.stringify({ query, variables });
    const response = await this.request<{ data: T; errors?: Array<{ message: string }> }>(
      'POST',
      GRAPHQL_PATH,
      body
    );

    if (response.errors && response.errors.length > 0) {
      throw new Error(`GraphQL error: ${response.errors[0].message}`);
    }

    return response.data;
  }

  // ── Public API ─────────────────────────────────────────────────────────

  /**
   * Fetch paginated problem list with optional filtering.
   */
  async getProblems(
    skip = 0,
    limit = 50,
    difficulty?: string,
    tags?: string[],
    searchKeywords?: string
  ): Promise<ProblemList> {
    const filters: Record<string, unknown> = {};
    if (difficulty) { filters.difficulty = difficulty.toUpperCase(); }
    if (tags && tags.length > 0) { filters.tags = tags; }
    if (searchKeywords) { filters.searchKeywords = searchKeywords; }

    const data = await this.graphql<{
      problemsetQuestionList: ProblemList;
    }>(PROBLEMSET_QUERY, {
      categorySlug: '',
      limit,
      skip,
      filters,
    });

    return data.problemsetQuestionList;
  }

  /**
   * Fetch detailed information for a specific problem.
   */
  async getProblemDetail(titleSlug: string): Promise<ProblemDetail> {
    const data = await this.graphql<{ question: ProblemDetail }>(
      QUESTION_DETAIL_QUERY,
      { titleSlug }
    );
    return data.question;
  }

  /**
   * Fetch today's Problem of the Day.
   */
  async getPOTD(): Promise<POTDResponse> {
    const data = await this.graphql<{
      activeDailyCodingChallengeQuestion: POTDResponse;
    }>(POTD_QUERY);
    return data.activeDailyCodingChallengeQuestion;
  }

  /**
   * Fetch community discussions for a problem.
   */
  async getDiscussions(titleSlug: string, first = 10, skip = 0): Promise<DiscussionList> {
    const data = await this.graphql<{
      questionTopicsList: DiscussionList;
    }>(DISCUSSIONS_QUERY, {
      questionSlug: titleSlug,
      first,
      skip,
    });
    return data.questionTopicsList;
  }

  /**
   * Submit a solution to LeetCode.
   * Returns submission ID for polling.
   */
  async submitSolution(
    titleSlug: string,
    code: string,
    lang: string,
    questionId: string
  ): Promise<SubmitResponse> {
    await this.rateLimit();
    const body = JSON.stringify({
      lang,
      question_id: questionId,
      typed_code: code,
    });

    return this.request<SubmitResponse>(
      'POST',
      `/problems/${titleSlug}/submit/`,
      body
    );
  }

  /**
   * Poll submission status until complete.
   */
  async checkSubmission(submissionId: number): Promise<SubmissionCheckResult> {
    await this.rateLimit();
    return this.request<SubmissionCheckResult>(
      'GET',
      `/submissions/detail/${submissionId}/check/`
    );
  }

  /**
   * Run code against sample test cases.
   */
  async runCode(
    titleSlug: string,
    code: string,
    lang: string,
    questionId: string,
    testCases: string
  ): Promise<RunCodeResponse> {
    await this.rateLimit();
    const body = JSON.stringify({
      lang,
      question_id: questionId,
      typed_code: code,
      data_input: testCases,
    });

    return this.request<RunCodeResponse>(
      'POST',
      `/problems/${titleSlug}/interpret_solution/`,
      body
    );
  }

  /**
   * Poll run-code result status.
   */
  async checkRunResult(interpretId: string): Promise<RunCheckResult> {
    await this.rateLimit();
    return this.request<RunCheckResult>(
      'GET',
      `/submissions/detail/${interpretId}/check/`
    );
  }

  /**
   * Verify that the stored credentials are valid.
   */
  async validateSession(): Promise<boolean> {
    try {
      // A minimal query to check auth status
      await this.graphql<unknown>(`query { user { username } }`);
      return true;
    } catch {
      return false;
    }
  }
}
