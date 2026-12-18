import Markdown from 'react-markdown';
import rehypeRaw from 'rehype-raw';
import FlipCard from '../interactive/FlipCard';
import Buddy from '../lesson/Buddy';
import QuickCheck from '../lesson/QuickCheck';
import PickWord from '../lesson/PickWord';
import SortIt from '../lesson/SortIt';
import SortBins from '../lesson/SortBins';
import TryIt from '../lesson/TryIt';
import Watch from '../lesson/Watch';

// Custom tags that render as blocks. When one sits alone in a paragraph we
// drop the <p> wrapper so we don't nest a <div> inside a <p>.
const BLOCK_TAGS = new Set(['flipcard', 'buddy', 'quickcheck', 'pickword', 'sortit', 'sortbins', 'tryit', 'watch']);

const isBlank = (child) => child.type === 'text' && !child.value.trim();

// Defined once at module level: an inline object would give React new component
// types on every render, remounting (and resetting) every activity in the lesson.
const COMPONENTS = {
  p: ({ node, children, ...props }) => {
    const kids = node?.children || [];
    const onlyBlocks = kids.length > 0
      && kids.some((c) => c.type === 'element' && BLOCK_TAGS.has(c.tagName))
      && kids.every((c) => isBlank(c) || (c.type === 'element' && BLOCK_TAGS.has(c.tagName)));
    return onlyBlocks ? <>{children}</> : <p {...props}>{children}</p>;
  },
  // Map the custom <flipcard> HTML tag to the React FlipCard component
  flipcard: ({ node, ...props }) => (
    <FlipCard
      frontText={props.front || ''}
      backText={props.back || ''}
      image={props.image || undefined}
    />
  ),
  buddy: ({ node, mood, children }) => <Buddy mood={mood}>{children}</Buddy>,
  quickcheck: ({ node, ...props }) => <QuickCheck {...props} />,
  pickword: ({ node, ...props }) => <PickWord {...props} />,
  sortit: ({ node, ...props }) => <SortIt {...props} />,
  sortbins: ({ node, ...props }) => <SortBins {...props} />,
  tryit: ({ node, title, children }) => <TryIt title={title}>{children}</TryIt>,
  watch: ({ node, id }) => <Watch id={id} />,
};

/**
 * MarkdownRenderer — renders lesson Markdown with support for custom
 * interactive components embedded as HTML tags.
 *
 * Supported custom tags (attribute lists use "|" between items):
 *   <flipcard front="..." back="..." image="..."></flipcard>
 *   <buddy mood="happy|wow|think|cheer|oops">Text from Beta the robot</buddy>
 *   <quickcheck question="..." options="A|B|C" answer="0" hint="..." explain="..."></quickcheck>
 *   <pickword sentence="Fill the ___ gap" options="a|b|c" answer="0" hint="..." explain="..."></pickword>
 *   <sortit prompt="..." items="first|second|third" hint="..." explain="..."></sortit>
 *   <sortbins prompt="..." bins="A|B" items="text::0|text::1" hint="..." explain="..."></sortbins>
 *   <tryit title="...">An optional real-world mission</tryit>
 *   <watch id="VIDEO_ID"></watch>   (approved videos from data/videos.js only)
 *
 * Lessons are split into steps with <!-- step --> (see LessonSteps).
 *
 * Pass allowHtml={false} for untrusted content (e.g. AI output) so raw HTML
 * is never rendered.
 */
export default function MarkdownRenderer({ content, allowHtml = true }) {
  if (!content) return null;

  return (
    <div className="markdown-content">
      <Markdown
        rehypePlugins={allowHtml ? [rehypeRaw] : []}
        components={COMPONENTS}
      >
        {content}
      </Markdown>
    </div>
  );
}
