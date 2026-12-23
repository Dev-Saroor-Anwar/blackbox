/** The score in words. It ranks changes by how well they fit; it isn't a probability. */
export function describeScore(score: number) {
  if (score >= 80) return "Very strong match";
  if (score >= 50) return "Possible match";
  return "Weak match";
}
