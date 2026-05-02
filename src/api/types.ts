/**
 * Type definitions for the LeetCode API integration.
 */

export interface Problem {
  acRate: number;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  frontendQuestionId: string;
  title: string;
  titleSlug: string;
  status: string | null; // 'ac', 'notac', null
  paidOnly: boolean;
  topicTags: TopicTag[];
}

export interface TopicTag {
  name: string;
  slug: string;
}

export interface ProblemList {
  total: number;
  questions: Problem[];
}

export interface CodeSnippet {
  lang: string;
  langSlug: string;
  code: string;
}

export interface ProblemDetail {
  questionId: string;
  title: string;
  titleSlug: string;
  content: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  likes: number;
  dislikes: number;
  categoryTitle: string;
  topicTags: TopicTag[];
  codeSnippets: CodeSnippet[];
  sampleTestCase: string;
  hints: string[];
  stats: string;
  similarQuestions: string;
}

export interface POTDResponse {
  date: string;
  link: string;
  question: {
    title: string;
    titleSlug: string;
    difficulty: 'Easy' | 'Medium' | 'Hard';
    topicTags: TopicTag[];
    content: string;
  };
}

export interface Discussion {
  id: number;
  title: string;
  post: {
    content: string;
    voteCount: number;
    author: {
      username: string;
    };
  };
}

export interface DiscussionList {
  totalNum: number;
  data: Discussion[];
}

export interface SubmitResponse {
  submission_id: number;
}

export interface SubmissionCheckResult {
  state: string; // 'PENDING' | 'STARTED' | 'SUCCESS'
  status_code?: number;
  status_msg?: string;
  status_runtime?: string;
  status_memory?: string;
  runtime_percentile?: number;
  memory_percentile?: number;
  total_correct?: number;
  total_testcases?: number;
  input_formatted?: string;
  expected_output?: string;
  code_output?: string;
  compile_error?: string;
  runtime_error?: string;
  lang?: string;
}

export interface RunCodeResponse {
  interpret_id: string;
  test_case: string;
}

export interface RunCheckResult {
  state: string;
  status_code?: number;
  status_msg?: string;
  code_answer?: string[];
  expected_code_answer?: string[];
  status_runtime?: string;
  status_memory?: string;
  compile_error?: string;
  runtime_error?: string;
  total_correct?: number;
  total_testcases?: number;
}

export interface LeetCodeCredentials {
  session: string;
  csrfToken: string;
}

/** Language slug to file extension mapping */
export const LANG_EXTENSIONS: Record<string, string> = {
  'java': 'java',
  'python3': 'py',
  'python': 'py',
  'cpp': 'cpp',
  'c': 'c',
  'csharp': 'cs',
  'javascript': 'js',
  'typescript': 'ts',
  'golang': 'go',
  'rust': 'rs',
  'swift': 'swift',
  'kotlin': 'kt',
  'scala': 'scala',
  'ruby': 'rb',
  'php': 'php',
};

/** Language slug to display name mapping */
export const LANG_NAMES: Record<string, string> = {
  'java': 'Java',
  'python3': 'Python 3',
  'python': 'Python',
  'cpp': 'C++',
  'c': 'C',
  'csharp': 'C#',
  'javascript': 'JavaScript',
  'typescript': 'TypeScript',
  'golang': 'Go',
  'rust': 'Rust',
  'swift': 'Swift',
  'kotlin': 'Kotlin',
  'scala': 'Scala',
  'ruby': 'Ruby',
  'php': 'PHP',
};
