// A heading that arrives one word at a time. Screen readers get the sentence as normal.
export function Words({ text }: { text: string }) {
  return (
    <span className="words">
      {text.split(" ").map((word, i) => (
        <span key={i} style={{ animationDelay: `${i * 70}ms` }}>{word}&nbsp;</span>
      ))}
    </span>
  );
}
