export const quizIntent =
  /出.{0,12}题|再来一[道题]|考我一[道题]|再考我|给我一[道题]|练习题|小测(?!量)|测验|选择题|单选题|考考我|自测|统一判卷|统一交卷|错题重练|(?:[二两三四五六七八九十几多]|\d+)道题|\b(?:quiz(?:zes)?|(?:another|one more)(?: harder| easier)? (?:question|problem)|practice (?:questions?|problems?|exercises?)|multiple[ -]choice (?:questions?|exercises?|problems?|items?|quizzes)|test me|self[ -]test)\b/i

export function quizFlags(q, image = false) {
  const existingExercise =
    quizIntent.test(q) &&
    (image ||
      /这道|题中|题里|这题|题目|讲解|解释|解答|怎么做|怎么选|\b(?:solve|answer|explain|review) (?:this|the|that)\b/i.test(
        q,
      )) &&
    !/(?:出|给我|来|编|生成|设计).{0,6}(?:一道|两道|几道|练习题|小测|测验|选择题|自测)|考考我|\b(?:quiz me|test me|give me|create|write|make|generate)\b/i.test(
      q,
    )
  const gradingReply =
    /^(?:我选择[A-H]选项，请你判定我的答案|请逐题判定我的选择并分别解析。|Please grade each of my choices and explain the results\.|I choose option [A-H]\. Please grade my answer\.)$/.test(
      q,
    )
  const noQuiz =
    gradingReply ||
    existingExercise ||
    /(?:不必|不要|不用|无需|别|不需要|禁止).{0,5}(?:做题|练习|考我|出题|小测|测验|自测|选择题|quiz)|\b(?:no|without|skip|avoid|omit|do not|don['’]t|no need to) (?:(?:give me|add|include|ask|create|generate|any|a|an|the) ){0,3}(?:quiz(?:zes)?|tests?|exercises?|practice|questions?|test me|multiple[ -]choice)\b/i.test(
      q,
    )
  return { noQuiz, gradingReply }
}
