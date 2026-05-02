/**
 * Generates the HTML content for the problem detail webview.
 * Uses VS Code theme CSS variables for native look and feel.
 */

import * as vscode from 'vscode';
import { ProblemDetail, Discussion } from '../api/types';

export function getWebviewContent(
  webview: vscode.Webview,
  extensionUri: vscode.Uri,
  problem: ProblemDetail,
  discussions: Discussion[]
): string {
  const cssUri = webview.asWebviewUri(
    vscode.Uri.joinPath(extensionUri, 'media', 'webview.css')
  );

  const diffClass = problem.difficulty.toLowerCase();
  const tags = problem.topicTags.map(t =>
    `<span class="tag">${escapeHtml(t.name)}</span>`
  ).join('');

  const hintsHtml = problem.hints.length > 0
    ? problem.hints.map((hint, i) => `
      <div class="hint-card">
        <div class="hint-header" data-hint-index="${i}">
          <span class="hint-label">💡 Hint ${i + 1}</span>
          <span class="hint-toggle" id="hint-toggle-${i}">▼</span>
        </div>
        <div class="hint-body" id="hint-body-${i}">
          <p>${hint}</p>
        </div>
      </div>
    `).join('')
    : `<div class="no-hints">
        <div class="no-hints-icon">🤔</div>
        <p>No hints available for this problem.</p>
      </div>`;

  const discussionsHtml = discussions.length > 0
    ? discussions.map(d => `
      <div class="discussion-card">
        <div class="discussion-title">${escapeHtml(d.title)}</div>
        <div class="discussion-meta">
          <span class="votes">▲ ${d.post.voteCount}</span>
          <span>by ${escapeHtml(d.post.author.username)}</span>
        </div>
        <div class="discussion-body">${d.post.content}</div>
      </div>
    `).join('')
    : `<div class="loading-discussions">
        <div class="loading-text">
          <span>No discussions loaded.</span>
        </div>
      </div>`;

  // Parse stats
  let statsInfo = '';
  try {
    const stats = JSON.parse(problem.stats);
    statsInfo = `Acceptance: ${stats.acRate || 'N/A'}`;
  } catch {
    statsInfo = '';
  }

  const nonce = getNonce();

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource} 'unsafe-inline'; script-src ${webview.cspSource} 'unsafe-inline'; img-src ${webview.cspSource} https: data:;">
  <link rel="stylesheet" href="${cssUri}">
  <title>${escapeHtml(problem.title)}</title>
</head>
<body>
  <!-- Header -->
  <div class="problem-header">
    <h1>${escapeHtml(problem.questionId)}. ${escapeHtml(problem.title)}</h1>
    <div class="problem-meta">
      <span class="badge badge-${diffClass}">${problem.difficulty}</span>
      ${statsInfo ? `<span class="tag">${statsInfo}</span>` : ''}
      ${tags}
    </div>
  </div>

  <!-- Tabs -->
  <div class="tabs">
    <div class="tab active" data-tab="description">
      <span class="tab-icon">📝</span> Description
    </div>
    <div class="tab" data-tab="hints">
      <span class="tab-icon">💡</span> Hints (${problem.hints.length})
    </div>
    <div class="tab" data-tab="discussions">
      <span class="tab-icon">💬</span> Discussions
    </div>
  </div>

  <!-- Description Tab -->
  <div class="tab-content active" id="tab-description">
    <div class="description-card">
      ${problem.content}
    </div>
  </div>

  <!-- Hints Tab -->
  <div class="tab-content" id="tab-hints">
    ${hintsHtml}
  </div>

  <!-- Discussions Tab -->
  <div class="tab-content" id="tab-discussions">
    ${discussionsHtml}
  </div>

  <!-- Action Buttons -->
  <div class="actions-bar">
    <button class="btn btn-primary" id="btn-submit">
      ▶ Submit
    </button>
    <button class="btn btn-success" id="btn-test">
      🧪 Run Tests
    </button>
    <button class="btn btn-secondary" id="btn-save">
      💾 Save Locally
    </button>
    <button class="btn btn-secondary" id="btn-browser">
      🌐 Open in Browser
    </button>
  </div>

  <!-- Result Panel (hidden by default) -->
  <div id="result-panel"></div>

  <script>
    (function() {
      const vscode = acquireVsCodeApi();

      // Attach event listeners safely
      window.addEventListener('DOMContentLoaded', () => {
        document.querySelectorAll('.tab').forEach(tab => {
          tab.addEventListener('click', () => {
            const tabName = tab.getAttribute('data-tab');
            if (tabName) switchTab(tabName);
          });
        });

        document.querySelectorAll('.hint-header').forEach(header => {
          header.addEventListener('click', () => {
            const index = header.getAttribute('data-hint-index');
            if (index !== null) toggleHint(index);
          });
        });

        const btnSubmit = document.getElementById('btn-submit');
        if (btnSubmit) btnSubmit.addEventListener('click', submitSolution);
        
        const btnTest = document.getElementById('btn-test');
        if (btnTest) btnTest.addEventListener('click', runTests);
        
        const btnSave = document.getElementById('btn-save');
        if (btnSave) btnSave.addEventListener('click', saveLocally);
        
        const btnBrowser = document.getElementById('btn-browser');
        if (btnBrowser) btnBrowser.addEventListener('click', openInBrowser);
      });

    function switchTab(tabName) {
      // Update tab buttons
      document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
      document.querySelector('[data-tab="' + tabName + '"]').classList.add('active');

      // Update tab content
      document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
      document.getElementById('tab-' + tabName).classList.add('active');

      // Load discussions on first click
      if (tabName === 'discussions') {
        vscode.postMessage({ type: 'loadDiscussions' });
      }
    }

    function toggleHint(index) {
      const body = document.getElementById('hint-body-' + index);
      const toggle = document.getElementById('hint-toggle-' + index);
      const header = toggle.parentElement;

      if (body.classList.contains('visible')) {
        body.classList.remove('visible');
        header.classList.remove('expanded');
      } else {
        body.classList.add('visible');
        header.classList.add('expanded');
      }
    }

    function submitSolution() {
      vscode.postMessage({ type: 'submit' });
    }

    function runTests() {
      vscode.postMessage({ type: 'test' });
    }

    function saveLocally() {
      vscode.postMessage({ type: 'saveLocally' });
    }

    function openInBrowser() {
      vscode.postMessage({ type: 'openInBrowser' });
    }

    // Listen for messages from the extension
    window.addEventListener('message', event => {
      const message = event.data;

      if (message.type === 'submissionResult') {
        showResult(message.result);
      } else if (message.type === 'updateDiscussions') {
        updateDiscussions(message.discussions);
      }
    });

    function showResult(result) {
      const panel = document.getElementById('result-panel');
      const isAccepted = result.status_msg === 'Accepted';
      const cssClass = isAccepted ? 'result-accepted' : 'result-wrong';

      panel.innerHTML = '<div class="result-panel ' + cssClass + '">' +
        '<div class="result-title">' +
          (isAccepted ? '✅' : '❌') + ' ' + (result.status_msg || 'Unknown') +
        '</div>' +
        '<div class="result-stats">' +
          (result.status_runtime ? '<span>⏱ ' + result.status_runtime + '</span>' : '') +
          (result.status_memory ? '<span>💾 ' + result.status_memory + '</span>' : '') +
          (result.total_correct !== undefined ? '<span>✓ ' + result.total_correct + '/' + result.total_testcases + ' test cases</span>' : '') +
        '</div>' +
        (result.compile_error ? '<pre style="margin-top:12px;color:var(--lc-red)">' + result.compile_error + '</pre>' : '') +
        (result.runtime_error ? '<pre style="margin-top:12px;color:var(--lc-red)">' + result.runtime_error + '</pre>' : '') +
      '</div>';

      panel.scrollIntoView({ behavior: 'smooth' });
    }

    function updateDiscussions(discussions) {
      const container = document.getElementById('tab-discussions');
      if (!discussions || discussions.length === 0) {
        container.innerHTML = '<div class="loading-discussions"><div class="loading-text"><span>No discussions found.</span></div></div>';
        return;
      }

      container.innerHTML = discussions.map(function(d) {
        return '<div class="discussion-card">' +
          '<div class="discussion-title">' + escapeForHtml(d.title) + '</div>' +
          '<div class="discussion-meta">' +
            '<span class="votes">▲ ' + d.post.voteCount + '</span>' +
            '<span>by ' + escapeForHtml(d.post.author.username) + '</span>' +
          '</div>' +
          '<div class="discussion-body">' + d.post.content + '</div>' +
        '</div>';
      }).join('');
    }

    function escapeForHtml(text) {
      const div = document.createElement('div');
      div.textContent = text;
      return div.innerHTML;
    }
  })();
  </script>
</body>
</html>`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function getNonce(): string {
  let text = '';
  const possible = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  for (let i = 0; i < 32; i++) {
    text += possible.charAt(Math.floor(Math.random() * possible.length));
  }
  return text;
}
