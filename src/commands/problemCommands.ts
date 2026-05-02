/**
 * Command handlers for problem browsing, filtering, and POTD.
 */

import * as vscode from 'vscode';
import { LeetCodeClient } from '../api/leetcodeClient';
import { ProblemsTreeProvider } from '../views/problemsTreeProvider';
import { ProblemWebview } from '../views/problemWebview';
import { StatusBarManager } from '../views/statusBarManager';

export class ProblemCommands {
  constructor(
    private client: LeetCodeClient,
    private treeProvider: ProblemsTreeProvider,
    private webview: ProblemWebview,
    private statusBar: StatusBarManager
  ) {}

  /**
   * Register all problem-related commands.
   */
  registerCommands(context: vscode.ExtensionContext): void {
    context.subscriptions.push(
      vscode.commands.registerCommand('leetcode.fetchProblems', () => this.refreshProblems()),
      vscode.commands.registerCommand('leetcode.showProblem', (slug: string) => this.showProblem(slug)),
      vscode.commands.registerCommand('leetcode.showPOTD', () => this.showPOTD()),
      vscode.commands.registerCommand('leetcode.filterByDifficulty', () => this.filterByDifficulty()),
      vscode.commands.registerCommand('leetcode.searchProblem', () => this.searchProblem()),
      vscode.commands.registerCommand('leetcode.loadMore', (node) => this.treeProvider.loadMore(node)),
    );
  }

  private refreshProblems(): void {
    this.treeProvider.refresh();
    vscode.window.showInformationMessage('LeetCode problems refreshed.');
  }

  private async showProblem(titleSlug: string): Promise<void> {
    try {
      await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: 'Loading problem...',
          cancellable: false,
        },
        async () => {
          const problem = await this.client.getProblemDetail(titleSlug);
          await this.webview.show(problem);
        }
      );
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unknown error';
      vscode.window.showErrorMessage(`Failed to load problem: ${msg}`);
    }
  }

  private async showPOTD(): Promise<void> {
    try {
      await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: 'Loading Problem of the Day...',
          cancellable: false,
        },
        async () => {
          // Use cached POTD if available, otherwise fetch
          let potd = this.statusBar.getCachedPOTD();
          if (!potd) {
            potd = await this.client.getPOTD();
          }

          const problem = await this.client.getProblemDetail(potd.question.titleSlug);
          await this.webview.show(problem);
        }
      );
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unknown error';
      vscode.window.showErrorMessage(`Failed to load POTD: ${msg}`);
    }
  }

  private async filterByDifficulty(): Promise<void> {
    const selected = await vscode.window.showQuickPick(
      [
        { label: '$(list-unordered) All', description: 'Show all problems', value: undefined },
        { label: '🟢 Easy', description: 'Easy problems only', value: 'Easy' },
        { label: '🟡 Medium', description: 'Medium problems only', value: 'Medium' },
        { label: '🔴 Hard', description: 'Hard problems only', value: 'Hard' },
      ],
      {
        placeHolder: 'Filter problems by difficulty',
        title: 'LeetCode: Filter by Difficulty',
      }
    );

    if (selected !== undefined) {
      this.treeProvider.setFilter(selected.value);
    }
  }

  private async searchProblem(): Promise<void> {
    const keyword = await vscode.window.showInputBox({
      placeHolder: 'e.g., two sum, binary tree',
      title: 'LeetCode: Search Problems',
      prompt: 'Enter a keyword to search problems (leave empty to clear)',
    });

    if (keyword !== undefined) {
      this.treeProvider.setSearch(keyword.length > 0 ? keyword : undefined);
    }
  }
}
