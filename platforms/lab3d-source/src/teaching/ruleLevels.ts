/** 软件执行层级；这些不是普适自然规律。 */
export const teachingRuleLevels = {
  capacity: 'hard_constraint', inventory: 'hard_constraint', identity: 'hard_constraint', atomicity: 'hard_constraint',
  referenceTemperature: 'selected_protocol', recipe: 'selected_protocol',
  additionOrder: 'course_sequence', coldRetrieval: 'course_sequence',
  unreportedParameter: 'missing', teacherSchedule: 'teacher_config', fixtureStock: 'teaching_fixture',
} as const
