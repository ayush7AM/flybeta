"""
Level 10 guided projects for young learners.

Keep in step with frontend/src/components/capstone/projects.js: the project ids,
question ids and question wording must match. The server uses its own copy of
the questions, so the AI never sees question text sent by the browser.
"""
MIN_ANSWER = 40   # characters
MAX_ANSWER = 800
MIN_TITLE = 3
MAX_TITLE = 80

PROJECTS = {
    'ai': {
        'badge': 'AI Builder',
        'projects': {
            'recycling': 'Recycling Sorter',
            'rps': 'Rock-Paper-Scissors Referee',
            'pet': 'Pet Spotter',
            'own': 'My own idea',
        },
        'questions': [
            ('what', 'What does your AI recognise, and what are its classes?'),
            ('data', 'How did you collect your examples, and how did you add variety?'),
            ('test', 'How did you test it? What went wrong, and what did you change?'),
            ('impact', 'Who could your AI help, and how would you make it fair and safe?'),
        ],
    },
    'cloud': {
        'badge': 'Cloud Architect',
        'projects': {
            'webpage': 'My Web Page Plan',
            'backup': 'Family Backup & Safety Plan',
            'automation': 'Smart Home Automation',
            'own': 'My own idea',
        },
        'questions': [
            ('what', 'What did you design, and who is it for?'),
            ('cloud', 'Which cloud ideas does it use, and how?'),
            ('safety', 'How does your design keep people and their data safe?'),
            ('next', 'What could go wrong, and what would you improve next?'),
        ],
    },
    'data': {
        'badge': 'Data Detective',
        'projects': {
            'survey': 'The Class Survey',
            'tracker': 'The One-Week Tracker',
            'traps': 'The Trap Hunter Report',
            'own': 'My own idea',
        },
        'questions': [
            ('question', 'What question did you investigate?'),
            ('collect', 'How did you collect and clean your data? How many people or measurements?'),
            ('found', 'What did you find? Use real numbers and describe your chart.'),
            ('traps', 'What might fool someone here, and what would you check next?'),
        ],
    },
}


class ProjectValidationError(ValueError):
    """The submitted project is incomplete or malformed; the message is shown to the learner."""


def clean_project_submission(track, data):
    """
    Validate a guided-project submission for `track`.
    Returns (project_choice, project_title, answers) where answers is a list of
    {id, question, answer} using the server's own question wording.
    """
    config = PROJECTS.get(track)
    if config is None:
        raise ProjectValidationError('This track does not have a guided project.')

    choice = str(data.get('project_choice') or '').strip()
    if choice not in config['projects']:
        raise ProjectValidationError('Pick one of the projects for this track.')

    title = ' '.join(str(data.get('project_title') or '').split())
    if not MIN_TITLE <= len(title) <= MAX_TITLE:
        raise ProjectValidationError(f'Give your project a name between {MIN_TITLE} and {MAX_TITLE} characters.')

    raw = data.get('answers')
    if not isinstance(raw, list):
        raise ProjectValidationError('Answer all the project questions.')
    by_id = {}
    for item in raw:
        if isinstance(item, dict) and isinstance(item.get('id'), str):
            by_id[item['id']] = str(item.get('answer') or '').strip()

    answers = []
    for qid, question in config['questions']:
        answer = by_id.get(qid, '')
        if len(answer) < MIN_ANSWER:
            raise ProjectValidationError(f'Write a little more for: "{question}"')
        if len(answer) > MAX_ANSWER:
            raise ProjectValidationError(f'Keep each answer under {MAX_ANSWER} characters.')
        answers.append({'id': qid, 'question': question, 'answer': answer})

    return choice, title, answers
