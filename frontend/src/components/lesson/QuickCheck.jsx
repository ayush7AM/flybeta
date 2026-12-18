import { useState } from 'react';
import { ActivityShell, ChoiceButton, Feedback } from './ActivityShell';
import { splitList, useActivity } from './lessonContext';

/**
 * <quickcheck question="..." options="A|B|C" answer="1" hint="..." explain="..."></quickcheck>
 *
 * A one-question check. `answer` is the 0-based index of the right option.
 * Answers are checked the moment an option is tapped.
 */
export default function QuickCheck({ question, options, answer, hint, explain }) {
  const choices = splitList(options);
  const correct = Number.parseInt(answer, 10) || 0;
  const complete = useActivity();

  const [picked, setPicked] = useState(null);
  const [status, setStatus] = useState('idle'); // idle | wrong | correct | revealed
  const [attempts, setAttempts] = useState(0);
  const finished = status === 'correct' || status === 'revealed';

  const choose = (index) => {
    if (finished || status === 'wrong') return;
    const tries = attempts + 1;
    setAttempts(tries);
    setPicked(index);
    if (index === correct) {
      setStatus('correct');
      complete(tries === 1);
    } else {
      setStatus('wrong');
    }
  };

  const stateFor = (index) => {
    if (finished) return index === correct ? 'correct' : 'faded';
    if (status === 'wrong' && index === picked) return 'wrong';
    return 'idle';
  };

  return (
    <ActivityShell kind="⚡ Quick check" color="#FDE047" prompt={question}>
      <div className="grid gap-3">
        {choices.map((choice, index) => (
          <ChoiceButton
            key={choice}
            state={stateFor(index)}
            disabled={finished || status === 'wrong'}
            onClick={() => choose(index)}
          >
            <span className="mr-2 font-black">{String.fromCharCode(65 + index)}.</span>
            {choice}
          </ChoiceButton>
        ))}
      </div>
      <Feedback
        status={status}
        attempts={attempts}
        hint={hint}
        explain={explain}
        onRetry={() => { setStatus('idle'); setPicked(null); }}
        onReveal={() => { setStatus('revealed'); complete(false); }}
      />
    </ActivityShell>
  );
}
