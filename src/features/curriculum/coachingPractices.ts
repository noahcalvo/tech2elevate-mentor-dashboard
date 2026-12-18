export const coachingPractices: readonly {
  title: string
  detail: string
  prompt: string
}[] = [
  {
    title: 'Ask them to explain it',
    detail:
      'Finished work shows what a student built, not what they understand. Have them walk you through one part in their own words.',
    prompt: 'Walk me through how this part works. What would you change?',
  },
  {
    title: 'Let them drive',
    detail:
      'Ask before you tell, and keep their hands on the keyboard. Working through a problem builds more understanding than watching a fix.',
    prompt: 'What have you tried so far? What do you think is happening?',
  },
  {
    title: 'Welcome them back after a missed session',
    detail:
      'Absence is about schedules, not ability. Start from where their project is today.',
    prompt: 'Good to see you. Show me where your project is now.',
  },
  {
    title: 'End with one specific next step',
    detail:
      'Name something they did well and one concrete thing to try next. Compare their work with their own earlier work, never with other students.',
    prompt: 'Your layout is solid. Next, try connecting it to real data.',
  },
]
