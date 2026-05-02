/**
 * GraphQL query strings for all LeetCode API operations.
 */

/** Fetch paginated problem list with optional filters */
export const PROBLEMSET_QUERY = `
query problemsetQuestionList($categorySlug: String, $limit: Int, $skip: Int, $filters: QuestionListFilterInput) {
  problemsetQuestionList: questionList(
    categorySlug: $categorySlug
    limit: $limit
    skip: $skip
    filters: $filters
  ) {
    total: totalNum
    questions: data {
      acRate
      difficulty
      frontendQuestionId: questionFrontendId
      title
      titleSlug
      status
      paidOnly: isPaidOnly
      topicTags {
        name
        slug
      }
    }
  }
}`;

/** Fetch detailed info for a single problem */
export const QUESTION_DETAIL_QUERY = `
query questionDetail($titleSlug: String!) {
  question(titleSlug: $titleSlug) {
    questionId
    title
    titleSlug
    content
    difficulty
    likes
    dislikes
    categoryTitle
    topicTags {
      name
      slug
    }
    codeSnippets {
      lang
      langSlug
      code
    }
    sampleTestCase
    hints
    stats
    similarQuestions
  }
}`;

/** Fetch today's Problem of the Day */
export const POTD_QUERY = `
query {
  activeDailyCodingChallengeQuestion {
    date
    link
    question {
      title
      titleSlug
      difficulty
      topicTags {
        name
      }
      content
    }
  }
}`;

/** Fetch community discussions for a problem */
export const DISCUSSIONS_QUERY = `
query questionTopicsList($questionSlug: String!, $first: Int!, $skip: Int!) {
  questionTopicsList(
    questionSlug: $questionSlug
    first: $first
    skip: $skip
    orderBy: most_votes
  ) {
    totalNum
    data {
      id
      title
      post {
        content
        voteCount
        author {
          username
        }
      }
    }
  }
}`;
