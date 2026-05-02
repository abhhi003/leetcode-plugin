/**
 * Authentication manager using VS Code SecretStorage for secure cookie storage.
 * Handles sign-in/sign-out flow and credential validation.
 */

import * as vscode from 'vscode';
import { LeetCodeCredentials } from '../api/types';
import { LeetCodeClient } from '../api/leetcodeClient';

const SESSION_KEY = 'leetcode.session';
const CSRF_KEY = 'leetcode.csrfToken';

export class AuthManager {
  private secrets: vscode.SecretStorage;
  private client: LeetCodeClient;
  private _isSignedIn = false;

  private readonly _onAuthChanged = new vscode.EventEmitter<boolean>();
  readonly onAuthChanged = this._onAuthChanged.event;

  constructor(context: vscode.ExtensionContext, client: LeetCodeClient) {
    this.secrets = context.secrets;
    this.client = client;
  }

  get isSignedIn(): boolean {
    return this._isSignedIn;
  }

  /**
   * Initialize auth state from stored secrets.
   */
  async initialize(): Promise<void> {
    const creds = await this.getStoredCredentials();
    if (creds) {
      this.client.setCredentials(creds);
      this._isSignedIn = true;
      await vscode.commands.executeCommand('setContext', 'leetcode.isSignedIn', true);
      this._onAuthChanged.fire(true);
    }
  }

  /**
   * Interactive sign-in: prompts user for session cookie and CSRF token.
   */
  async signIn(): Promise<boolean> {
    // Show instructions
    const instructions = await vscode.window.showInformationMessage(
      'To sign in, you need your LeetCode session cookies. ' +
      'Open leetcode.com in your browser → DevTools (F12) → Application tab → Cookies → leetcode.com',
      'Continue',
      'Cancel'
    );

    if (instructions !== 'Continue') {
      return false;
    }

    // Prompt for LEETCODE_SESSION
    const session = await vscode.window.showInputBox({
      title: 'LeetCode Sign In (Step 1/2)',
      prompt: 'Paste your LEETCODE_SESSION cookie value',
      placeHolder: 'eyJ0eXAiOiJKV1QiLCJhbGciOi...',
      password: true,
      ignoreFocusOut: true,
      validateInput: (value) => {
        if (!value || value.trim().length === 0) {
          return 'Session cookie is required';
        }
        if (value.trim().length < 20) {
          return 'This doesn\'t look like a valid session cookie';
        }
        return null;
      },
    });

    if (!session) {
      return false;
    }

    // Prompt for csrftoken
    const csrfToken = await vscode.window.showInputBox({
      title: 'LeetCode Sign In (Step 2/2)',
      prompt: 'Paste your csrftoken cookie value',
      placeHolder: 'abc123def456...',
      password: true,
      ignoreFocusOut: true,
      validateInput: (value) => {
        if (!value || value.trim().length === 0) {
          return 'CSRF token is required';
        }
        return null;
      },
    });

    if (!csrfToken) {
      return false;
    }

    const credentials: LeetCodeCredentials = {
      session: session.trim(),
      csrfToken: csrfToken.trim(),
    };

    // Validate the credentials
    this.client.setCredentials(credentials);
    const validating = vscode.window.withProgress(
      {
        location: vscode.ProgressLocation.Notification,
        title: 'Validating LeetCode session...',
        cancellable: false,
      },
      async () => {
        return this.client.validateSession();
      }
    );

    const isValid = await validating;

    if (!isValid) {
      this.client.setCredentials(null);
      vscode.window.showErrorMessage(
        'Invalid credentials. Please check your cookies and try again.'
      );
      return false;
    }

    // Store credentials securely
    await this.secrets.store(SESSION_KEY, credentials.session);
    await this.secrets.store(CSRF_KEY, credentials.csrfToken);

    this._isSignedIn = true;
    await vscode.commands.executeCommand('setContext', 'leetcode.isSignedIn', true);
    this._onAuthChanged.fire(true);

    vscode.window.showInformationMessage('✅ Successfully signed in to LeetCode!');
    return true;
  }

  /**
   * Sign out: clear stored credentials.
   */
  async signOut(): Promise<void> {
    await this.secrets.delete(SESSION_KEY);
    await this.secrets.delete(CSRF_KEY);

    this.client.setCredentials(null);
    this._isSignedIn = false;
    await vscode.commands.executeCommand('setContext', 'leetcode.isSignedIn', false);
    this._onAuthChanged.fire(false);

    vscode.window.showInformationMessage('Signed out from LeetCode.');
  }

  /**
   * Retrieve stored credentials from SecretStorage.
   */
  private async getStoredCredentials(): Promise<LeetCodeCredentials | null> {
    const session = await this.secrets.get(SESSION_KEY);
    const csrfToken = await this.secrets.get(CSRF_KEY);

    if (session && csrfToken) {
      return { session, csrfToken };
    }
    return null;
  }

  dispose(): void {
    this._onAuthChanged.dispose();
  }
}
