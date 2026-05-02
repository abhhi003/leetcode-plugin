/**
 * Manages the webview panel for displaying problem details,
 * handling user actions (submit, test, save), and updating UI.
 */

import * as vscode from 'vscode';
import { LeetCodeClient } from '../api/leetcodeClient';
import { ProblemDetail, Discussion } from '../api/types';
import { getWebviewContent } from './webviewContent';

export class ProblemWebview {
  private panel: vscode.WebviewPanel | undefined;
  private currentProblem: ProblemDetail | undefined;
  private discussions: Discussion[] = [];
  private extensionUri: vscode.Uri;
  private client: LeetCodeClient;
  private onSubmit: (problem: ProblemDetail) => Promise<void>;
  private onTest: (problem: ProblemDetail) => Promise<void>;
  private onSave: (problem: ProblemDetail) => Promise<void>;

  constructor(
    extensionUri: vscode.Uri,
    client: LeetCodeClient,
    callbacks: {
      onSubmit: (problem: ProblemDetail) => Promise<void>;
      onTest: (problem: ProblemDetail) => Promise<void>;
      onSave: (problem: ProblemDetail) => Promise<void>;
    }
  ) {
    this.extensionUri = extensionUri;
    this.client = client;
    this.onSubmit = callbacks.onSubmit;
    this.onTest = callbacks.onTest;
    this.onSave = callbacks.onSave;
  }

  /**
   * Show or update the problem detail webview.
   */
  async show(problem: ProblemDetail): Promise<void> {
    this.currentProblem = problem;
    this.discussions = [];

    // Try to load discussions in background
    this.loadDiscussions(problem.titleSlug);

    if (this.panel) {
      this.panel.reveal(vscode.ViewColumn.Two);
      this.updateContent();
    } else {
      this.panel = vscode.window.createWebviewPanel(
        'leetcodeProblem',
        `LC: ${problem.title}`,
        vscode.ViewColumn.Two,
        {
          enableScripts: true,
          retainContextWhenHidden: true,
          localResourceRoots: [
            vscode.Uri.joinPath(this.extensionUri, 'media'),
          ],
        }
      );

      this.panel.iconPath = vscode.Uri.joinPath(this.extensionUri, 'media', 'leetcode-icon.svg');

      this.panel.onDidDispose(() => {
        this.panel = undefined;
      });

      // Handle messages from the webview
      this.panel.webview.onDidReceiveMessage(
        async (message: { type: string }) => {
          if (!this.currentProblem) { return; }

          switch (message.type) {
            case 'submit':
              await this.onSubmit(this.currentProblem);
              break;
            case 'test':
              await this.onTest(this.currentProblem);
              break;
            case 'saveLocally':
              await this.onSave(this.currentProblem);
              break;
            case 'openInBrowser':
              vscode.env.openExternal(
                vscode.Uri.parse(`https://leetcode.com/problems/${this.currentProblem.titleSlug}/`)
              );
              break;
            case 'loadDiscussions':
              await this.loadDiscussions(this.currentProblem.titleSlug);
              break;
          }
        }
      );

      this.updateContent();
    }
  }

  /**
   * Send submission result back to the webview.
   */
  postResult(result: unknown): void {
    if (this.panel) {
      this.panel.webview.postMessage({
        type: 'submissionResult',
        result,
      });
    }
  }

  private updateContent(): void {
    if (this.panel && this.currentProblem) {
      this.panel.title = `LC: ${this.currentProblem.title}`;
      this.panel.webview.html = getWebviewContent(
        this.panel.webview,
        this.extensionUri,
        this.currentProblem,
        this.discussions
      );
    }
  }

  private async loadDiscussions(titleSlug: string): Promise<void> {
    try {
      const result = await this.client.getDiscussions(titleSlug, 10, 0);
      this.discussions = result.data;

      if (this.panel) {
        this.panel.webview.postMessage({
          type: 'updateDiscussions',
          discussions: this.discussions,
        });
      }
    } catch {
      // Discussions are optional; silently fail
    }
  }

  dispose(): void {
    this.panel?.dispose();
  }
}
