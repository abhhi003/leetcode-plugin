/**
 * Status bar item that displays today's Problem of the Day.
 * Updates daily and opens the POTD on click.
 */

import * as vscode from 'vscode';
import { LeetCodeClient } from '../api/leetcodeClient';
import { POTDResponse } from '../api/types';

export class StatusBarManager {
  private statusBarItem: vscode.StatusBarItem;
  private client: LeetCodeClient;
  private refreshTimer: NodeJS.Timeout | undefined;
  private cachedPOTD: POTDResponse | undefined;

  constructor(client: LeetCodeClient) {
    this.client = client;
    this.statusBarItem = vscode.window.createStatusBarItem(
      vscode.StatusBarAlignment.Left,
      100
    );
    this.statusBarItem.command = 'leetcode.showPOTD';
    this.statusBarItem.tooltip = 'Click to open LeetCode Problem of the Day';
    this.statusBarItem.text = '$(star) LeetCode POTD';
    this.statusBarItem.show();
  }

  /**
   * Fetch and display today's POTD.
   */
  async refresh(): Promise<void> {
    try {
      this.statusBarItem.text = '$(loading~spin) Loading POTD...';
      const potd = await this.client.getPOTD();
      this.cachedPOTD = potd;

      const diffIcon = potd.question.difficulty === 'Easy' ? '🟢' :
                       potd.question.difficulty === 'Medium' ? '🟡' : '🔴';

      this.statusBarItem.text = `$(star-full) POTD: ${potd.question.title} ${diffIcon}`;
      this.statusBarItem.tooltip = new vscode.MarkdownString(
        `**🔥 Problem of the Day — ${potd.date}**\n\n` +
        `**${potd.question.title}**\n\n` +
        `Difficulty: ${potd.question.difficulty}\n\n` +
        `Tags: ${potd.question.topicTags.map(t => t.name).join(', ')}\n\n` +
        `_Click to open_`
      );

      // Schedule next refresh at midnight
      this.scheduleRefresh();
    } catch (error) {
      this.statusBarItem.text = '$(star) LeetCode POTD';
      this.statusBarItem.tooltip = 'Failed to load POTD. Click to retry.';
    }
  }

  getCachedPOTD(): POTDResponse | undefined {
    return this.cachedPOTD;
  }

  private scheduleRefresh(): void {
    if (this.refreshTimer) {
      clearTimeout(this.refreshTimer);
    }

    // Calculate ms until midnight
    const now = new Date();
    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(0, 0, 30, 0); // 30 seconds after midnight
    const msUntilMidnight = tomorrow.getTime() - now.getTime();

    this.refreshTimer = setTimeout(() => {
      this.refresh();
    }, msUntilMidnight);
  }

  dispose(): void {
    this.statusBarItem.dispose();
    if (this.refreshTimer) {
      clearTimeout(this.refreshTimer);
    }
  }
}
