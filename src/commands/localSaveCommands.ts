/**
 * Command handlers for saving solutions locally.
 * Creates categorized directory structure with proper file naming and header comments.
 */

import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';
import { ProblemDetail, LANG_EXTENSIONS, LANG_NAMES } from '../api/types';

export class LocalSaveCommands {
  /**
   * Register local save commands.
   */
  registerCommands(context: vscode.ExtensionContext): void {
    context.subscriptions.push(
      vscode.commands.registerCommand('leetcode.saveLocally', () => this.saveFromEditor()),
    );
  }

  /**
   * Save a problem's starter code to the local workspace.
   * Structure: leetcode-solutions/{difficulty}/{id}-{slug}.{ext}
   */
  async saveProblem(problem: ProblemDetail): Promise<void> {
    const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
    if (!workspaceFolder) {
      vscode.window.showErrorMessage('No workspace folder open. Please open a folder first.');
      return;
    }

    const config = vscode.workspace.getConfiguration('leetcode');
    const saveDir = config.get<string>('saveDirectory', 'leetcode-solutions');
    const defaultLang = config.get<string>('defaultLanguage', 'java');

    // Let user pick language if they want something different
    const langSlug = await this.pickLanguage(problem, defaultLang);
    if (!langSlug) { return; }

    const ext = LANG_EXTENSIONS[langSlug] || 'txt';
    const id = problem.questionId.padStart(4, '0');
    const difficulty = problem.difficulty.toLowerCase();
    const fileName = `${id}-${problem.titleSlug}.${ext}`;

    // Create categorized directory: {saveDir}/{difficulty}/
    const dirPath = path.join(workspaceFolder.uri.fsPath, saveDir, difficulty);
    if (!fs.existsSync(dirPath)) {
      fs.mkdirSync(dirPath, { recursive: true });
    }

    const filePath = path.join(dirPath, fileName);

    // Check if file already exists
    if (fs.existsSync(filePath)) {
      const overwrite = await vscode.window.showWarningMessage(
        `File "${fileName}" already exists. Open existing file?`,
        'Open Existing',
        'Overwrite',
        'Cancel'
      );

      if (overwrite === 'Open Existing') {
        const doc = await vscode.workspace.openTextDocument(filePath);
        await vscode.window.showTextDocument(doc, vscode.ViewColumn.One);
        return;
      }
      if (overwrite !== 'Overwrite') {
        return;
      }
    }

    // Find the code snippet for the selected language
    const snippet = problem.codeSnippets.find(s => s.langSlug === langSlug);
    const starterCode = snippet?.code || `// No starter code available for ${LANG_NAMES[langSlug] || langSlug}`;

    // Generate header comment
    const header = this.generateHeader(problem, langSlug);
    const content = header + '\n' + starterCode + '\n';

    fs.writeFileSync(filePath, content, 'utf-8');

    // Open the file
    const doc = await vscode.workspace.openTextDocument(filePath);
    await vscode.window.showTextDocument(doc, vscode.ViewColumn.One);

    vscode.window.showInformationMessage(
      `💾 Saved: ${saveDir}/${difficulty}/${fileName}`
    );
  }

  /**
   * Save from the editor context (command palette).
   * Falls back to prompting for a problem slug.
   */
  private async saveFromEditor(): Promise<void> {
    vscode.window.showInformationMessage(
      'Use the "Save Locally" button in the problem detail view to save a problem.'
    );
  }

  /**
   * Let the user pick a language from available code snippets.
   */
  private async pickLanguage(problem: ProblemDetail, defaultLang: string): Promise<string | undefined> {
    // If default language has a snippet, use it directly
    const hasDefault = problem.codeSnippets.some(s => s.langSlug === defaultLang);
    if (hasDefault) {
      return defaultLang;
    }

    // Otherwise, let the user pick
    const items = problem.codeSnippets.map(s => ({
      label: s.lang,
      description: s.langSlug,
      value: s.langSlug,
    }));

    const selected = await vscode.window.showQuickPick(items, {
      placeHolder: 'Select a programming language',
      title: 'LeetCode: Choose Language',
    });

    return selected?.value;
  }

  /**
   * Generate a header comment with problem metadata.
   */
  private generateHeader(problem: ProblemDetail, langSlug: string): string {
    const commentStyle = this.getCommentStyle(langSlug);
    const tags = problem.topicTags.map(t => t.name).join(', ');

    const lines = [
      `${problem.questionId}. ${problem.title}`,
      ``,
      `Difficulty: ${problem.difficulty}`,
      `Tags: ${tags}`,
      `URL: https://leetcode.com/problems/${problem.titleSlug}/`,
      ``,
      `@leetcode slug: ${problem.titleSlug}`,
    ];

    if (commentStyle.block) {
      return commentStyle.block[0] + '\n' +
        lines.map(l => ` * ${l}`).join('\n') + '\n' +
        commentStyle.block[1];
    } else {
      return lines.map(l => `${commentStyle.line} ${l}`).join('\n');
    }
  }

  private getCommentStyle(langSlug: string): { line: string; block?: [string, string] } {
    switch (langSlug) {
      case 'python3':
      case 'python':
      case 'ruby':
        return { line: '#' };
      default:
        return { line: '//', block: ['/*', ' */'] };
    }
  }
}
