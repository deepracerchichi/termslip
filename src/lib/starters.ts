// Sentences to start from when writing without Claude. Anything only the writer can
// know is left as [TO COMPLETE], which blocks submission until it is filled in.
export const starters: Record<string, string[]> = {
  introduction: [
    "Thank you for taking the time to talk us through [TO COMPLETE: what you discussed].",
    "We understand that the main difficulty today is [TO COMPLETE: the problem].",
    "What matters most to you is [TO COMPLETE: the goal], and this document sets out how we can help.",
  ],
  background: [
    "Today, [TO COMPLETE: how the work is currently done].",
    "This causes [TO COMPLETE: the effect on the business].",
    "The aim of this work is to [TO COMPLETE: the outcome wanted].",
  ],
  scope: [
    "We will deliver [TO COMPLETE: what will be built or done].",
    "This includes [TO COMPLETE: the main parts].",
    "This does not include [TO COMPLETE: what is left out].",
  ],
  approach: [
    "First, we will confirm the requirements with your team.",
    "Next, we will build [TO COMPLETE: the first stage] and review it with you.",
    "Before launch, we will test it together and show your staff how to use it.",
    "After launch, we will support you for [TO COMPLETE: how long].",
  ],
  deliverables: [
    "- [TO COMPLETE: what you will hand over]",
    "- Training for your team",
    "- Support for [TO COMPLETE: how long] after launch",
  ],
  responsibilities: [
    "Koya Talent will [TO COMPLETE: what we are responsible for].",
    "You will provide [TO COMPLETE: access, information or a contact person].",
    "Both sides will agree any change to the scope in writing.",
  ],
  summary: [
    "This quote covers [TO COMPLETE: what is being quoted].",
    "It follows our conversation about [TO COMPLETE: the need].",
  ],
  items: [
    "- [TO COMPLETE: item]",
    "- Setup and configuration",
    "- Training for your team",
  ],
};

/** Adds a sentence to the text. A box holding only its placeholder is replaced. */
export function addStarter(text: string, starter: string) {
  const current = text.trim();
  if (!current || /^\[TO COMPLETE[^\]]*\]$/.test(current)) return starter;
  return `${current}${starter.startsWith("- ") ? "\n" : "\n\n"}${starter}`;
}
