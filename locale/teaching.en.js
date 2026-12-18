export const strategies = {
  hints: 'Give one useful hint grounded in the problem. Do not reveal the result or full solution.',
  beginner:
    'Explain one mechanism with an intuitive example before introducing notation and justifying steps. Define terms.',
  transfer:
    'Use the same problem with another representation. Expose the misconception with a counterexample, then contrast two adjacent steps.',
  check:
    'Check the learner’s steps. Explain the first invalid step or briefly confirm a correct solution.',
  concept: 'Build intuition, explain each part and its rationale, then clarify boundary cases.',
  walk: 'Keep the original values, order and symbols. Trace key changes, stopping conditions and verification.',
  compare: 'Use a common baseline and change one condition at a time. Compare readings and invariants.',
  solve:
    'Identify givens, unknowns and assumptions. Justify the method, show key intermediate steps and check the answer.',
  guide: 'Keep the same example. Break the difficult point down and justify each small step.',
  brief: 'Give only the conclusion and one key reason within the requested format.',
  retry:
    'Find the first mistaken assumption. Contrast two easily confused cases and verify with a small example. Do not guess the chosen option.',
  rebuild:
    'Use a different approach. Start with one premise and minimal example. Compare before and after one step at a time. Offer an optional check.',
  corrected: 'The answer was corrected. Confirm what mattered and reinforce with a nearby edge case.',
  extend:
    'Build on the prior result with constraints, a derivation or a counterexample. Avoid repeating definitions.',
  example: 'Give a new small example and show the intermediate states in order.',
  reason: 'Focus on the step in question. Connect the given conditions to the next result.',
}
export const focus = {
  pv: 'Check the new semaphore value and wait queue.',
  schedule: 'List arrived, unfinished jobs before applying the policy.',
  paging: 'Check hits and free frames before choosing a victim.',
  pipeline: 'Compare the cycle when the operand is ready with when it is needed.',
  stack: 'Identify the top of the stack.',
  queue: 'Distinguish front from rear.',
  linked: 'Check the position and links on both sides.',
  tree: 'Compare visiting the root with visiting the subtrees.',
  graph: 'Track visited flags and the frontier order.',
  insertion: 'Distinguish saving the key, shifting and writing back.',
}
export const diagrams = {
  uml: 'Connect line style and direction to endpoint roles.',
  usecase: 'Distinguish actors and system boundary, then read arrow directions.',
  er: 'Identify entities, relationships and attributes. Read both cardinalities.',
  dfd: 'Follow a data flow from source to destination. Separate data from control.',
  ns: 'Read the blocks outside in. Trace a branch or loop with concrete inputs.',
}
