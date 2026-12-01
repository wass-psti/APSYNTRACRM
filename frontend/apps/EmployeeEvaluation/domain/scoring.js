// Versioned assessment arithmetic. Legacy stored scores are never recalculated here.
export const FRAMEWORKS = Object.freeze({
  'staff-v3': 10,
  'leadership-v3': 15,
  'quick-v3': 7
});

export function calculateScore(framework, ratings) {
  if (!Object.hasOwn(FRAMEWORKS, framework)) {
    throw new Error('Unknown assessment framework.');
  }
  const count = FRAMEWORKS[framework];
  if (!Array.isArray(ratings) || ratings.length !== count) {
    throw new Error('Complete all required ratings.');
  }
  let total = 0;
  for (const rating of ratings) {
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      throw new Error('Ratings must be integers from 1 to 5.');
    }
    total += rating;
  }
  return Math.round(total * 100 / count) / 100;
}

export function classifyScore(score) {
  if (!Number.isFinite(score) || score < 0 || score > 5) {
    throw new Error('Invalid evaluation score.');
  }
  if (score === 0) return 'Not Evaluated';
  if (score >= 4.5) return 'Excellent';
  if (score >= 3.5) return 'Good';
  if (score >= 2.5) return 'Fair';
  return 'Needs Improvement';
}
