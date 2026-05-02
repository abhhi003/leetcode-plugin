/**
 * Command handlers for submitting solutions and running test cases.
 * Handles code extraction from active editor, submission, and result polling.
 */

import * as vscode from 'vscode';
import { LeetCodeClient } from '../api/leetcodeClient';
import { ProblemDetail, LANG_EXTENSIONS } from '../api/types';
import { ProblemWebview } from '../views/problemWebview';

const POLL_INTERVAL_MS = 2000;
const MAX_POLL_ATTEMPTS = 30;

export class SubmissionCommands {
  private webview: ProblemWebview | undefined;

  constructor(
    private client: LeetCodeClient,
  ) { }

  setWebview(webview: ProblemWebview): void {
    this.webview = webview;
  }

  /**
   * Register submission-related commands.
   */
  registerCommands(context: vscode.ExtensionContext): void {
    context.subscriptions.push(
      vscode.commands.registerCommand('leetcode.submit', () => this.submitFromEditor()),
      vscode.commands.registerCommand('leetcode.test', () => this.testFromEditor()),
    );
  }

  /**
   * Submit the current solution from the active editor.
   */
  async submitSolution(problem: ProblemDetail): Promise<void> {
    const code = this.getActiveEditorCode();
    if (!code) { return; }

    const lang = this.detectLanguage();
    if (!lang) { return; }

    try {
      await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: 'Submitting solution to LeetCode...',
          cancellable: false,
        },
        async (progress) => {
          progress.report({ message: 'Uploading code...' });

          const submitResponse = await this.client.submitSolution(
            problem.titleSlug,
            code,
            lang,
            problem.questionId
          );

          progress.report({ message: 'Waiting for result...' });

          const result = await this.pollSubmission(submitResponse.submission_id);

          // Show result
          this.webview?.postResult(result);
          this.showResultNotification(result);
        }
      );
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unknown error';
      vscode.window.showErrorMessage(`Submission failed: ${msg}`);
    }
  }

  /**
   * Run code against sample test cases.
   */
  async runTests(problem: ProblemDetail): Promise<void> {
    const code = this.getActiveEditorCode();
    if (!code) { return; }

    const lang = this.detectLanguage();
    if (!lang) { return; }

    try {
      await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: 'Running test cases...',
          cancellable: false,
        },
        async (progress) => {
          progress.report({ message: 'Sending code...' });

          const runResponse = await this.client.runCode(
            problem.titleSlug,
            code,
            lang,
            problem.questionId,
            problem.sampleTestCase
          );

          progress.report({ message: 'Waiting for result...' });

          const result = await this.pollRunResult(runResponse.interpret_id);

          this.webview?.postResult(result);
          this.showResultNotification(result);
        }
      );
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unknown error';
      vscode.window.showErrorMessage(`Test run failed: ${msg}`);
    }
  }

  /**
   * Submit from the active editor (triggered via command palette / keybinding).
   */
  private async submitFromEditor(): Promise<void> {
    const problem = this.extractProblemFromEditor();
    if (!problem) {
      vscode.window.showWarningMessage(
        'Could not determine which problem this file belongs to. ' +
        'Please open a problem via the LeetCode sidebar first.'
      );
      return;
    }

    try {
      const detail = await this.client.getProblemDetail(problem.slug);
      await this.submitSolution(detail);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unknown error';
      vscode.window.showErrorMessage(`Submission failed: ${msg}`);
    }
  }

  private async testFromEditor(): Promise<void> {
    const problem = this.extractProblemFromEditor();
    if (!problem) {
      vscode.window.showWarningMessage(
        'Could not determine which problem this file belongs to. ' +
        'Please open a problem via the LeetCode sidebar first.'
      );
      return;
    }

    try {
      const detail = await this.client.getProblemDetail(problem.slug);
      await this.runTests(detail);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unknown error';
      vscode.window.showErrorMessage(`Test run failed: ${msg}`);
    }
  }

  private getActiveEditorCode(): string | null {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
      vscode.window.showWarningMessage('No active editor. Please open your solution file.');
      return null;
    }
    return editor.document.getText();
  }

  /**
   * Detect language from the active editor's file extension.
   */
  private detectLanguage(): string | null {
    const editor = vscode.window.activeTextEditor;
    if (!editor) { return null; }

    const fileName = editor.document.fileName;
    const ext = fileName.split('.').pop()?.toLowerCase();

    // Reverse lookup: extension → langSlug
    for (const [slug, extension] of Object.entries(LANG_EXTENSIONS)) {
      if (extension === ext) {
        return slug;
      }
    }

    // Fallback to configured default
    const config = vscode.workspace.getConfiguration('leetcode');
    return config.get<string>('defaultLanguage', 'java');
  }

  /**
   * Extract problem slug from file name or header comment.
   * Expected format: 0001-two-sum.java → slug = "two-sum"
   */
  private extractProblemFromEditor(): { slug: string } | null {
    const editor = vscode.window.activeTextEditor;
    if (!editor) { return null; }

    const fileName = editor.document.fileName.split('/').pop() || '';

    // Try pattern: 0001-problem-slug.ext
    const match = fileName.match(/^\d{4}-(.+)\.\w+$/);
    if (match) {
      return { slug: match[1] };
    }

    // Try to find slug in header comment: @leetcode slug: two-sum
    const text = editor.document.getText();
    const slugMatch = text.match(/@leetcode\s+slug:\s*(\S+)/);
    if (slugMatch) {
      return { slug: slugMatch[1] };
    }

    return null;
  }

  /**
   * Poll submission status until completion.
   */
  private async pollSubmission(submissionId: number): Promise<Record<string, unknown>> {
    for (let i = 0; i < MAX_POLL_ATTEMPTS; i++) {
      await new Promise(resolve => setTimeout(resolve, POLL_INTERVAL_MS));
      const result = await this.client.checkSubmission(submissionId);

      if (result.state === 'SUCCESS') {
        return result as unknown as Record<string, unknown>;
      }
    }

    throw new Error('Submission timed out. Please check the LeetCode website for results.');
  }

  /**
   * Poll run-code result status.
   */
  private async pollRunResult(interpretId: string): Promise<Record<string, unknown>> {
    for (let i = 0; i < MAX_POLL_ATTEMPTS; i++) {
      await new Promise(resolve => setTimeout(resolve, POLL_INTERVAL_MS));
      const result = await this.client.checkRunResult(interpretId);

      if (result.state === 'SUCCESS') {
        return result as unknown as Record<string, unknown>;
      }
    }

    throw new Error('Test run timed out. Please try again.');
  }

  private showResultNotification(result: Record<string, unknown>): void {
    const statusMsg = result.status_msg as string || 'Unknown';
    const runtime = result.status_runtime as string || '';
    const memory = result.status_memory as string || '';

    if (statusMsg === 'Accepted') {
      vscode.window.showInformationMessage(
        `✅ Accepted! Runtime: ${runtime}, Memory: ${memory}`
      );
    } else {
      const totalCorrect = result.total_correct as number;
      const totalTestcases = result.total_testcases as number;
      const detail = totalCorrect !== undefined
        ? ` (${totalCorrect}/${totalTestcases} test cases passed)`
        : '';
      vscode.window.showErrorMessage(`❌ ${statusMsg}${detail}`);
    }
  }
}
