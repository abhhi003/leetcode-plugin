/**
 * LeetCode Solver — VS Code Extension Entry Point
 *
 * Activates the extension by initializing:
 * - LeetCode API client
 * - Authentication manager (cookie-based)
 * - Problem tree view (sidebar)
 * - Problem detail webview
 * - Status bar POTD indicator
 * - All command handlers
 */

import * as vscode from 'vscode';
import { LeetCodeClient } from './api/leetcodeClient';
import { AuthManager } from './auth/authManager';
import { ProblemsTreeProvider } from './views/problemsTreeProvider';
import { ProblemWebview } from './views/problemWebview';
import { StatusBarManager } from './views/statusBarManager';
import { ProblemCommands } from './commands/problemCommands';
import { SubmissionCommands } from './commands/submissionCommands';
import { LocalSaveCommands } from './commands/localSaveCommands';

export async function activate(context: vscode.ExtensionContext): Promise<void> {
  console.log('LeetCode Solver extension is now active!');

  // ── Core services ────────────────────────────────────────────────────

  const client = new LeetCodeClient();
  const authManager = new AuthManager(context, client);

  // ── UI components ────────────────────────────────────────────────────

  const treeProvider = new ProblemsTreeProvider(client);
  const statusBar = new StatusBarManager(client);
  const localSave = new LocalSaveCommands();
  const submissionCommands = new SubmissionCommands(client);

  const webview = new ProblemWebview(
    context.extensionUri,
    client,
    {
      onSubmit: async (problem) => submissionCommands.submitSolution(problem),
      onTest: async (problem) => submissionCommands.runTests(problem),
      onSave: async (problem) => localSave.saveProblem(problem),
    }
  );

  // Wire up the webview to submission commands
  submissionCommands.setWebview(webview);

  const problemCommands = new ProblemCommands(client, treeProvider, webview, statusBar);

  // ── Register tree view ───────────────────────────────────────────────

  const treeView = vscode.window.createTreeView('leetcodeProblems', {
    treeDataProvider: treeProvider,
    showCollapseAll: true,
  });

  // ── Register all commands ────────────────────────────────────────────

  // Auth commands
  context.subscriptions.push(
    vscode.commands.registerCommand('leetcode.signin', async () => {
      const success = await authManager.signIn();
      if (success) {
        treeProvider.refresh();
        statusBar.refresh();
      }
    }),
    vscode.commands.registerCommand('leetcode.signout', async () => {
      await authManager.signOut();
      treeProvider.refresh();
    }),
  );

  // Hints and discussions shortcuts
  context.subscriptions.push(
    vscode.commands.registerCommand('leetcode.showHints', () => {
      vscode.window.showInformationMessage(
        'Open a problem and switch to the "Hints" tab to view hints.'
      );
    }),
    vscode.commands.registerCommand('leetcode.showDiscussions', () => {
      vscode.window.showInformationMessage(
        'Open a problem and switch to the "Discussions" tab to view community solutions.'
      );
    }),
  );

  // Register feature command groups
  problemCommands.registerCommands(context);
  submissionCommands.registerCommands(context);
  localSave.registerCommands(context);

  // ── Disposables ──────────────────────────────────────────────────────

  context.subscriptions.push(
    treeView,
    statusBar,
    webview,
    authManager,
  );

  // ── Initialize ───────────────────────────────────────────────────────

  // Restore auth state from secrets
  await authManager.initialize();

  // Refresh POTD on startup if configured
  const config = vscode.workspace.getConfiguration('leetcode');
  if (config.get<boolean>('showPOTDOnStartup', true)) {
    statusBar.refresh();
  }

  // Listen for auth changes to refresh UI
  authManager.onAuthChanged((isSignedIn) => {
    if (isSignedIn) {
      treeProvider.refresh();
    }
  });
}

export function deactivate(): void {
  console.log('LeetCode Solver extension deactivated.');
}
