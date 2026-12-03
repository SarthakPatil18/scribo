# Scribo

Write. Explore. Understand.

A whiteboard where Scribo solves a maths question in place. Upload a PDF or write on the canvas, mark the question, then ask out loud or by typing.

## Run

```bash
npm install
```

Create `.env.local` in the project root:

```bash
GEMINI_API_KEY=your_key_here
```

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The canvas is at `/canvas`.

Voice input uses the browser Web Speech API and works in Chrome and Edge. The text field at the bottom of the canvas works in every browser. If `GEMINI_API_KEY` is missing, the app still loads and shows a red banner: “Scribo is offline: add GEMINI_API_KEY”.

A three-page worksheet is included at `public/sample-math.pdf`. Regenerate it with `npm run sample-pdf`.

## Ask Scribo

1. Upload a PDF, or write an equation with the draw tool.
2. Drag a selection around one question. A rough box is enough. You can also draw a rectangle around the question and select that rectangle.
3. Say “Scribo, help me solve this question”, or type it and press Enter.

Scribo writes the steps to the right of a printed question and below handwriting. Say “explain this” or “what is this” for a short explanation instead of a full solution. “Scribo” on its own drops a listening note and does not call the model.

The mic is on when the canvas opens. Mute it with the mic button. Typing still works while muted. Scribo answers in a natural voice as soon as it has one. Turn that off with Read aloud.

Stop at an equals sign and Scribo fills in the value beside it. Write `2 + 3 =`, draw the equals mark, or say “two plus three is equal to”.

The agent name is `AGENT_NAME` in `lib/agent-name.ts`.
