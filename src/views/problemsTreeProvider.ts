/**
 * TreeDataProvider for the LeetCode Problems sidebar view.
 * Displays problems organized by difficulty categories with pagination.
 */

import * as vscode from 'vscode';
import { LeetCodeClient } from '../api/leetcodeClient';
import { Problem } from '../api/types';

type TreeItemType = 'category' | 'problem' | 'loadMore';

export class ProblemNode extends vscode.TreeItem {
  public readonly nodeType: TreeItemType;
  public readonly problem?: Problem;
  public readonly difficulty?: string;
  public readonly skip?: number;

  constructor(
    label: string,
    collapsibleState: vscode.TreeItemCollapsibleState,
    nodeType: TreeItemType,
    problem?: Problem,
    difficulty?: string,
    skip?: number
  ) {
    // Build the display label before calling super
    let displayLabel = label;
    if (nodeType === 'problem' && problem) {
      const statusIcon = ProblemNode.getStatusIcon(problem.status);
      const id = problem.frontendQuestionId.padStart(4, '0');
      displayLabel = `${statusIcon} ${id}. ${problem.title}`;
      if (problem.paidOnly) {
        displayLabel += ' 🔒';
      }
    }

    super(displayLabel, collapsibleState);

    this.nodeType = nodeType;
    this.problem = problem;
    this.difficulty = difficulty;
    this.skip = skip;
    this.contextValue = nodeType;

    if (nodeType === 'problem' && problem) {
      this.setupProblemItem(problem);
    } else if (nodeType === 'loadMore') {
      this.iconPath = new vscode.ThemeIcon('more');
      this.command = {
        command: 'leetcode.loadMore',
        title: 'Load More',
        arguments: [this],
      };
    } else if (nodeType === 'category') {
      this.iconPath = this.getCategoryIcon(label);
    }
  }

  private setupProblemItem(problem: Problem): void {
    const diffIcon = ProblemNode.getDifficultyIcon(problem.difficulty);
    const id = problem.frontendQuestionId.padStart(4, '0');

    this.description = `${diffIcon} ${problem.difficulty}`;
    this.tooltip = new vscode.MarkdownString(
      `**${id}. ${problem.title}**\n\n` +
      `Difficulty: ${problem.difficulty}\n\n` +
      `Acceptance: ${problem.acRate.toFixed(1)}%\n\n` +
      `Tags: ${problem.topicTags.map(t => t.name).join(', ') || 'None'}`
    );

    this.command = {
      command: 'leetcode.showProblem',
      title: 'Show Problem',
      arguments: [problem.titleSlug],
    };

    this.iconPath = new vscode.ThemeIcon(
      'circle-filled',
      new vscode.ThemeColor(
        problem.difficulty === 'Easy' ? 'charts.green' :
        problem.difficulty === 'Medium' ? 'charts.yellow' :
        'charts.red'
      )
    );
  }

  private static getDifficultyIcon(difficulty: string): string {
    switch (difficulty) {
      case 'Easy': return '🟢';
      case 'Medium': return '🟡';
      case 'Hard': return '🔴';
      default: return '⚪';
    }
  }

  private static getStatusIcon(status: string | null): string {
    switch (status) {
      case 'ac': return '✅';
      case 'notac': return '❌';
      default: return '⬜';
    }
  }

  private getCategoryIcon(label: string): vscode.ThemeIcon {
    switch (label) {
      case 'All Problems':
        return new vscode.ThemeIcon('list-unordered');
      case '🟢 Easy':
        return new vscode.ThemeIcon('circle-filled', new vscode.ThemeColor('charts.green'));
      case '🟡 Medium':
        return new vscode.ThemeIcon('circle-filled', new vscode.ThemeColor('charts.yellow'));
      case '🔴 Hard':
        return new vscode.ThemeIcon('circle-filled', new vscode.ThemeColor('charts.red'));
      default:
        return new vscode.ThemeIcon('folder');
    }
  }
}

export class ProblemsTreeProvider implements vscode.TreeDataProvider<ProblemNode> {
  private readonly _onDidChangeTreeData = new vscode.EventEmitter<ProblemNode | undefined | null | void>();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

  private problems: Map<string, Problem[]> = new Map();
  private totalCounts: Map<string, number> = new Map();
  private currentFilter: string | undefined;
  private searchKeyword: string | undefined;
  private pageSize = 50;

  constructor(private client: LeetCodeClient) {}

  refresh(): void {
    this.problems.clear();
    this.totalCounts.clear();
    this._onDidChangeTreeData.fire();
  }

  setFilter(difficulty: string | undefined): void {
    this.currentFilter = difficulty;
    this.problems.clear();
    this.totalCounts.clear();
    this._onDidChangeTreeData.fire();
  }

  setSearch(keyword: string | undefined): void {
    this.searchKeyword = keyword;
    this.problems.clear();
    this.totalCounts.clear();
    this._onDidChangeTreeData.fire();
  }

  getTreeItem(element: ProblemNode): vscode.TreeItem {
    return element;
  }

  async getChildren(element?: ProblemNode): Promise<ProblemNode[]> {
    if (!element) {
      // Root level: show categories (or flat list if filtered/searched)
      if (this.currentFilter || this.searchKeyword) {
        return this.loadProblems(this.currentFilter, 0);
      }
      return [
        new ProblemNode('All Problems', vscode.TreeItemCollapsibleState.Collapsed, 'category'),
        new ProblemNode('🟢 Easy', vscode.TreeItemCollapsibleState.Collapsed, 'category', undefined, 'Easy'),
        new ProblemNode('🟡 Medium', vscode.TreeItemCollapsibleState.Collapsed, 'category', undefined, 'Medium'),
        new ProblemNode('🔴 Hard', vscode.TreeItemCollapsibleState.Collapsed, 'category', undefined, 'Hard'),
      ];
    }

    if (element.nodeType === 'category') {
      const diff = element.difficulty;
      return this.loadProblems(diff, 0);
    }

    return [];
  }

  private async loadProblems(difficulty: string | undefined, skip: number): Promise<ProblemNode[]> {
    const key = `${difficulty || 'all'}-${skip}`;

    try {
      if (!this.problems.has(key)) {
        const result = await this.client.getProblems(
          skip,
          this.pageSize,
          difficulty,
          undefined,
          this.searchKeyword
        );
        this.problems.set(key, result.questions);
        this.totalCounts.set(difficulty || 'all', result.total);
      }

      const questions = this.problems.get(key) || [];
      const total = this.totalCounts.get(difficulty || 'all') || 0;
      const nodes: ProblemNode[] = questions.map(
        (p) => new ProblemNode(
          p.title,
          vscode.TreeItemCollapsibleState.None,
          'problem',
          p
        )
      );

      // Add "Load More" node if there are more pages
      if (skip + this.pageSize < total) {
        nodes.push(
          new ProblemNode(
            `Load more... (${skip + this.pageSize}/${total})`,
            vscode.TreeItemCollapsibleState.None,
            'loadMore',
            undefined,
            difficulty,
            skip + this.pageSize
          )
        );
      }

      return nodes;
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unknown error';
      vscode.window.showErrorMessage(`Failed to load problems: ${msg}`);
      return [];
    }
  }

  /**
   * Load more problems for pagination (appends to existing list).
   */
  async loadMore(node: ProblemNode): Promise<void> {
    if (node.skip !== undefined) {
      const key = `${node.difficulty || 'all'}-${node.skip}`;
      try {
        const result = await this.client.getProblems(
          node.skip,
          this.pageSize,
          node.difficulty,
          undefined,
          this.searchKeyword
        );
        this.problems.set(key, result.questions);
        this._onDidChangeTreeData.fire();
      } catch (error) {
        const msg = error instanceof Error ? error.message : 'Unknown error';
        vscode.window.showErrorMessage(`Failed to load more problems: ${msg}`);
      }
    }
  }
}
